#!/bin/bash
# Redraw everyone after a tree on this server has changed, and has then been
# left alone for a while, as after a sync. DB: the folder with a folder for each
# tree, or one tree's SQLite file; read only. TREE: the IDs of the trees. DATA:
# the folder for the drawings. See README.md.
set -u
HERE=$(cd "$(dirname "$0")" && pwd); QUIET=${QUIET:-300}; EVERY=${EVERY:-60}
# a new version that spreads another way draws every tree again
SHAPE=$(sed -n 's/^SHAPE=\([^;]*\);.*/\1/p' "$HERE/rebuild.sh")
declare -A SEEN TRIED
stamp(){ stat -c '%Y %s' "$1" 2>/dev/null; }
content(){ python3 - "$1" <<'P'
import hashlib,sqlite3,sys
c=sqlite3.connect(f'file:{sys.argv[1]}?mode=ro',uri=True);h=hashlib.sha256()
for t in('person','family','event','tag'):
  for r in c.execute(f'select json_data from {t} order by handle'):h.update(r[0].encode())
print(h.hexdigest())
P
}
look(){ # look at tree $1, whose database is $2 and whose settings are in folder $3
  local now c; now=$(stamp "$2")
  [ -n "$now" ] && [ "$now" != "${SEEN[$1]:-}" ] && [ $(($(date +%s) - ${now% *})) -ge "$QUIET" ] || return 0
  # empty while the site is writing: try again on the next round
  c=$(content "$2"); [ -n "$c" ] || return 0; c="$c $SHAPE"
  SEEN[$1]=$now; [ "$c" != "${TRIED[$1]:-$(cat "$3/drawn-from" 2>/dev/null)}" ] || return 0
  TRIED[$1]=$c; echo "$(date -Is) $1 is not drawn like this yet, drawing it"
  if (T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; set -e; export STATE="$3/state" SETTINGS="$3/settings.json"
      python3 "$HERE/scripts/fromgramps.py" "$2" "$T/tree.sqlite" "$T/links.json"; "$HERE/rebuild.sh" "$T/tree.sqlite" "$T/links.json" "$DATA/$1.json");then
    echo "$c" > "$3/drawn-from"; echo "$(date -Is) $1 done"
  else echo "$(date -Is) $1 FAILED, the last drawing stays"; fi
}
FOUND=""
for t in $TREE;do for d in "$DATA/$t" "$DATA";do [ -f "$d/settings.json" ] && FOUND=1; done; done
if [ -z "$FOUND" ];then echo "Missing settings.json in $DATA, see README.md"; sleep 600; exit 1; fi
while :;do
  for t in $TREE;do
    d="$DATA/$t"
    # with a single database file, everything can be in DATA itself
    [ -f "$d/settings.json" ] || { [ -f "$DB" ] && d=$DATA; }
    [ -f "$d/settings.json" ] || continue
    [ -d "$DB" ] && db="$DB/$t/sqlite.db" || db=$DB
    look "$t" "$db" "$d"
  done
  [ "${ONCE:-}" ] && exit; sleep "$EVERY"
done
