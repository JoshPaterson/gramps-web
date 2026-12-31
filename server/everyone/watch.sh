#!/bin/bash
# Redraw everyone after the tree on this server has changed, and has then been
# left alone for a while, as after a sync. DB: the tree's SQLite file, read
# only. DATA: the folder with <TREE>.json and the state of the last drawing.
set -u
HERE=$(cd "$(dirname "$0")" && pwd); QUIET=${QUIET:-300}; EVERY=${EVERY:-60}
stamp(){ stat -c '%Y %s' "$DB" 2>/dev/null; }
content(){ python3 - "$DB" <<'P'
import hashlib,sqlite3,sys
c=sqlite3.connect(f'file:{sys.argv[1]}?mode=ro',uri=True);h=hashlib.sha256()
for t in('person','family','event','tag'):
  for r in c.execute(f'select json_data from {t} order by handle'):h.update(r[0].encode())
print(h.hexdigest())
P
}
export STATE="$DATA/state"
export SETTINGS="$DATA/settings.json"
if [ ! -d "$STATE" ] || [ ! -f "$SETTINGS" ];then echo "Missing $STATE or $SETTINGS, see README.md"; sleep 600; exit 1; fi
SEEN="" TRIED=$(cat "$DATA/drawn-from" 2>/dev/null)
while :;do
  NOW=$(stamp)
  if [ -n "$NOW" ] && [ "$NOW" != "$SEEN" ] && [ $(($(date +%s) - ${NOW% *})) -ge "$QUIET" ];then
    # empty while the site is writing: try again on the next round
    C=$(content); [ -n "$C" ] && SEEN=$NOW
    if [ -n "$C" ] && [ "$C" != "$TRIED" ];then
      TRIED=$C; echo "$(date -Is) the tree has changed, drawing it"
      if (T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; set -e; python3 "$HERE/scripts/fromgramps.py" "$DB" "$T/tree.sqlite" "$T/links.json"; "$HERE/rebuild.sh" "$T/tree.sqlite" "$T/links.json" "$DATA/$TREE.json");then
        echo "$C" > "$DATA/drawn-from"; echo "$(date -Is) done"
      else echo "$(date -Is) FAILED, the last drawing stays"; fi
    fi
  fi
  [ "${ONCE:-}" ] && exit; sleep "$EVERY"
done
