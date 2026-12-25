"""Let only the owner see Private records.

Run once while the image is built, after the upstream Web API is installed:

    python3 owner_only.py /app/static

Upstream, every role from Member up may view Private records. This appends a
few lines to gramps_webapi/auth/const.py that take that permission from all
roles below Owner. All of the server's own filtering (pages, lists, search,
files, exports, history) then treats a Member like a Guest for these records.
Other permissions stay. Contributors and Editors could then no longer save,
because the server refuses writes without this permission.

The result is checked in a fresh Python process, and any surprise ends the
build. Only then is owner-only.txt written to the static folder; the sync tool
sends owner-only records only to a server that serves this file.
"""

import importlib.util
import os
import subprocess
import sys

START = "# --- owner_only.py: only the owner sees Private records ---"
PATCH = f"""

{START}
for _role in PERMISSIONS:
    if _role < ROLE_OWNER:
        PERMISSIONS[_role] = PERMISSIONS[_role] - {{PERM_VIEW_PRIVATE}}
del _role
"""
CHECK = """
from gramps_webapi.auth import const as c
can = {r for r, p in c.PERMISSIONS.items() if c.PERM_VIEW_PRIVATE in p}
assert can == {c.ROLE_OWNER, c.ROLE_ADMIN}, f"roles that see Private records: {can}"
assert c.ROLE_MEMBER < c.ROLE_OWNER and c.PERM_EDIT_OWN_USER in c.PERMISSIONS[c.ROLE_MEMBER]
"""
MARKER = "owner-only.txt"
MARKER_TEXT = "private records: owner only\n"


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: owner_only.py STATIC_FOLDER")
    package = importlib.util.find_spec("gramps_webapi").submodule_search_locations[0]
    path = os.path.join(package, "auth", "const.py")
    with open(path, encoding="utf-8") as f:
        source = f.read()
    if START not in source:
        with open(path, "a", encoding="utf-8") as f:
            f.write(PATCH)
    subprocess.run([sys.executable, "-c", CHECK], check=True)
    with open(os.path.join(sys.argv[1], MARKER), "w", encoding="utf-8") as f:
        f.write(MARKER_TEXT)
    print("Private records: owner only")


if __name__ == "__main__":
    main()
