#!/bin/bash
# Draw everyone in the tree again, starting from the last drawing, so that
# people already in it keep their place and new ones are added beside them.
#   rebuild.sh SNAPSHOT.sqlite CHILD_LINKS.json OUT.json
# STATE: the folder with the last drawing; without it, the tree is drawn from
# nothing. SETTINGS: see README.md.
# CXX: a C++ compiler with OpenMP. SECS: how long to spread the
# whole tree (240), ADDSECS: how long to fit in new people (60).
# The state folder is replaced only when everything has worked.
set -euo pipefail; PY=${PY:-uv run -q --no-project --with numpy --with scipy python}
HERE=$(cd "$(dirname "$0")" && pwd); W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
STATE=${STATE:-$HERE/state}; SETTINGS=${SETTINGS:-$HERE/settings.json}; SECS=${SECS:-240}; CXX=${CXX:-g++}
cp "$1" "$W/snap.sqlite"; cp "$2" "$W/child-links.json"; cp "$HERE"/scripts/* "$W/"; cp "$SETTINGS" "$W/settings.json"; if [ -d "$STATE" ];then cp -R "$STATE" "$W/prev"; else FRESH=1; fi
OUT=$(cd "$(dirname "$3")" && pwd)/$(basename "$3")
[ -d "$HERE/node_modules" ] || (cd "$HERE" && npm install --no-audit --no-fund >&2); ln -s "$HERE/node_modules" "$W/node_modules"
cd "$W"; mkdir old site
{
for p in grow relax;do [ -x "$HERE/$p" ] && [ "$HERE/$p" -nt "$HERE/scripts/$p.cpp" ] || $CXX -O3 -ffast-math -fopenmp -std=c++17 -o "$HERE/$p" $p.cpp; done
$PY imp.py | cut -c1-300
T=0 node lay.mjs 7 -9 150 lay0.json > lay.log; if [ "${FRESH:-}" ];then cp lay0.json lay.json; else $PY seedpos.py; fi
$PY years.py > years.log; cp years.json old/years_before.json
node treecore.mjs > core.log; node ftree.mjs > ftree.log; cp layf.json layf_premove.json
if [ "${FRESH:-}" ];then cp layf.json F3.json; else $PY hang.py | cut -c1-300; fi
if [ "${FRESH:-}" ];then node bstart.mjs lay.json b0.txt; else node bstart.mjs prev/li1.json b0.txt; fi; node rows.mjs > rows.log; node ord.mjs; node couples.mjs; if [ "${FRESH:-}" ];then $PY fresh.py | tee carry.log; else $PY carry.py | tee carry.log; fi
[ ! -f prev/li1.pos.size ] || cp prev/li1.pos.size c0.pos.size
# state/shape says which way of spreading made the last drawing; one made another way is spread again even if nobody is new.
SHAPE=limbs-3; SPREAD=1; WAS=$(cat prev/shape 2>/dev/null || true); export OMP_NUM_THREADS=${THREADS:-3}
if [ "${FRESH:-}" ];then
  # how much longer lines are than normal: for each tenfold of people beyond them, and around the middle
  read -r LG LC <<< "$($PY -c "import json;print(*json.load(open('settings.json')).get('long_lines',[1.5,3]))")"
  # grow the tree from its middle; a smaller tree gets a smaller field
  RT=$($PY -c "n=int(open('b0.txt').readline().split()[0]);print(round(9500*(n/10580)**.5))")
  TH=1.5 P=3.2 LG=$LG BD=3 DT=.12 LC=$LC SPR=1.5 SW=1.5 BR=2 SMAX=700 AL=.35 BCAP=8 GR=.3 RT=$RT AX=1.2 "$HERE/grow" b0.txt p0.pos ${GROW:-120} 3 > g0.log 2>&1
elif [ "$WAS" = $SHAPE ] && grep -q 'changed 0 new 0 ' carry.log && grep -q 'elsewhere 0 ' carry.log;then cp prev/li1.pos p0.pos; [ ! -f prev/li1.pos.size ] || cp prev/li1.pos.size p0.pos.size; cp prev/li1.pos.sh p0.pos.sh; SPREAD=""; echo 'nobody new, everyone stays put'
else ADD=new.txt "$HERE/relax" b0.txt c0.pos p0.pos ${ADDSECS:-60} > add.log 2>&1; tail -2 add.log; fi
P=p0.pos
# then everyone makes room, keeping to the angles and lengths of the last drawing where there is no need to give way
if [ "$SPREAD" ] || [ "${AGAIN:-}" ];then P=p1.pos; [ -z "${FRESH:-}" ] || export HA=0; "$HERE/relax" b0.txt p0.pos p1.pos $SECS > relax.log 2>&1; tail -1 relax.log; fi
node gconv.mjs $P new.json; $PY ranges.py > ranges.log; $PY show_ranges.py; node rows.mjs > rows.log; node yrows.mjs 8 > yrows.log
$PY place4.py; $PY build.py > build.log
$PY - settings.json <<'P'
import json,sys
L=lambda f:json.load(open(f'site/{f}.json'));s=json.load(open(sys.argv[1]));d={k:s[k] for k in('center','branches','kin')}
d.update(people=L('people'),families=L('families'),links=L('links'),layout=L('branching'))
n=len(d['people']);assert len(d['layout']['xy'])==n+len(d['families']) and any(p[0]==d['center'] for p in d['people'])
json.dump(d,open('everyone.json','w'),ensure_ascii=False,separators=(',',':'));print('people',n)
P
} >&2
mkdir next; cp anchor.json b0.txt b0.txt.fam col.txt couples.txt d.json F3.json lay.json layf.json ranges_show.json rows.json years.json layf_premove.json next/
cp new.json next/li1.json; cp $P next/li1.pos; cp $P.sh next/li1.pos.sh; [ ! -f $P.size ] || cp $P.size next/li1.pos.size; cp site/branching.json next/; echo $SHAPE > next/shape
cp everyone.json "$OUT.tmp"; mv "$OUT.tmp" "$OUT"
rm -rf "$STATE.old" "$STATE.new"; cp -R next "$STATE.new"; [ ! -d "$STATE" ] || mv "$STATE" "$STATE.old"; mv "$STATE.new" "$STATE"
