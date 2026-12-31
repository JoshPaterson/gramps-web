"""fromgramps.py GRAMPS.db OUT.sqlite CHILD_LINKS.json

Read a Gramps 6.0 SQLite database, opened read-only and only briefly, into the
small tables the other steps use. Records tagged owner-only or not-for-web are
left out, since the drawing is one file for everyone."""
import json
import re
import sqlite3
import sys

# Gramps EventType value -> fact number; anything else is 9999
EVENT_TYPES = {12: 1, 13: 2, 22: 3, 19: 4, 24: 5, 15: 7, 21: 18, 39: 19, 44: 20, 42: 29, 1: 300, 7: 302}
EVENT_NAMES = {"Birth": 1, "Death": 2, "Christening": 3, "Burial": 4, "Cremation": 5, "Baptism": 7, "Census": 18,
               "Probate": 19, "Will": 20, "Residence": 29, "Marriage": 300, "Divorce": 302}
MODS = {1: "B", 2: "A", 4: "R", 5: "S", 7: "F", 8: "T"}
CHILD_REL = {0: "None", 1: "Birth", 2: "Adopted", 3: "Stepchild", 4: "Sponsored", 5: "Foster", 6: "Unknown"}
HIDDEN_TAGS = {"owneronly", "notforweb"}


def num(gramps_id):
    m = re.search(r"(\d+)$", gramps_id or "")
    return int(m.group(1)) if m else 0


def year(date):
    return date["dateval"][2] if date and date.get("dateval") else 0


def fact_date(date):
    if not year(date):
        return "."
    val = date["dateval"]
    d, m, y = val[:3]
    mod = MODS.get(date["modifier"], ".")
    about = "A" if date["modifier"] == 3 or date["quality"] == 1 else "."
    d2, m2, y2 = val[4:7] if mod in ("R", "S") and len(val) >= 8 else (0, 0, 0)
    return f"D{mod}+{y:04d}{m:02d}{d:02d}.{about}+{y2:04d}{m2:02d}{d2:02d}.."


def event_type(t):
    return EVENT_NAMES.get(t["string"], 9999) if t["value"] == 0 else EVENT_TYPES.get(t["value"], 9999)


def surname(name):
    parts = []
    for s in name["surname_list"]:
        text = f"{s['prefix']} {s['surname']}" if s["prefix"] else s["surname"]
        parts.append(f"{text} {s['connector']}" if s["connector"] else text)
    return " ".join(parts).strip()


def convert(source, target, links_file):
    con = sqlite3.connect(f"file:{source}?mode=ro", uri=True, timeout=30)
    con.execute("BEGIN")  # one consistent view of all tables
    raw = {t: [r[0] for r in con.execute(f"SELECT json_data FROM {t}")] for t in ("tag", "person", "family", "event")}
    con.close()
    hidden = {t["handle"] for t in map(json.loads, raw["tag"])
              if re.sub(r"[\W_]+", "", t["name"] or "").lower() in HIDDEN_TAGS}
    load = lambda t: {o["handle"]: o for o in map(json.loads, raw[t]) if not hidden & set(o.get("tag_list") or [])}
    people, families, events = load("person"), load("family"), load("event")
    out = sqlite3.connect(target)
    out.executescript("""CREATE TABLE PersonTable(PersonID, Sex);
        CREATE TABLE NameTable(OwnerID, Surname, Given, IsPrimary, BirthYear, DeathYear);
        CREATE TABLE EventTable(EventID, EventType, OwnerType, OwnerID, Date);
        CREATE TABLE FamilyTable(FamilyID, FatherID, MotherID);
        CREATE TABLE ChildTable(RecID INTEGER PRIMARY KEY, ChildID, FamilyID, ChildOrder);""")
    pid = lambda h: num(people[h]["gramps_id"]) if h in people else None
    links = []

    def add_events(obj, owner_type):
        for ref in obj["event_ref_list"]:
            e = events.get(ref["ref"])
            if e and (owner_type or ref["role"]["value"] == 1):
                out.execute("INSERT INTO EventTable VALUES(?,?,?,?,?)", (
                    num(e["gramps_id"]), event_type(e["type"]), owner_type, num(obj["gramps_id"]), fact_date(e.get("date"))))

    for p in sorted(people.values(), key=lambda p: num(p["gramps_id"])):
        refs, n, name = p["event_ref_list"], num(p["gramps_id"]), p["primary_name"]
        at = lambda i: year((events.get(refs[i]["ref"]) or {}).get("date")) if 0 <= i < len(refs) else 0
        out.execute("INSERT INTO PersonTable VALUES(?,?)", (n, {1: 0, 0: 1}.get(p["gender"], 2)))
        out.execute("INSERT INTO NameTable VALUES(?,?,?,1,?,?)",
                    (n, surname(name), name["first_name"], at(p["birth_ref_index"]), at(p["death_ref_index"])))
        add_events(p, 0)
    for f in sorted(families.values(), key=lambda f: num(f["gramps_id"])):
        n, father, mother = num(f["gramps_id"]), pid(f["father_handle"]), pid(f["mother_handle"])
        children = [c for c in f["child_ref_list"] if c["ref"] in people]
        if father is None and mother is None and not children:
            continue
        out.execute("INSERT INTO FamilyTable VALUES(?,?,?)", (n, father, mother))
        add_events(f, 1)
        for i, c in enumerate(children, 1):
            out.execute("INSERT INTO ChildTable(ChildID,FamilyID,ChildOrder) VALUES(?,?,?)", (pid(c["ref"]), n, i))
            rel = [r["string"] or CHILD_REL.get(r["value"], "Unknown") for r in (c["frel"], c["mrel"])]
            if rel != ["Birth", "Birth"]:
                links.append({"child": people[c["ref"]]["gramps_id"], "family": f["gramps_id"],
                              "father_rel": rel[0], "mother_rel": rel[1]})
    out.commit()
    with open(links_file, "w", encoding="utf-8") as file:
        json.dump(links, file)
    print("people", len(people), "families", len(families), "not by birth", len(links))


if __name__ == "__main__":
    convert(*sys.argv[1:4])
