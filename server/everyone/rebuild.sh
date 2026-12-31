#!/bin/bash
# Draw everyone in the tree again, starting from the last drawing, so that
# people already in it keep their place and new ones are added beside them.
#   rebuild.sh SNAPSHOT.sqlite CHILD_LINKS.json OUT.json
# STATE: the folder with the last drawing; without it, the tree is drawn from
# nothing. SETTINGS: see README.md.
# CXX: a C++ compiler with OpenMP. SECS: how long to improve the layout (45).
# The state folder is replaced only when everything has worked.
set -euo pipefail; PY=${PY:-uv run -q --no-project --with numpy --with scipy python}
HERE=$(cd "$(dirname "$0")" && pwd); W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
STATE=${STATE:-$HERE/state}; SETTINGS=${SETTINGS:-$HERE/settings.json}; SECS=${SECS:-45}; CXX=${CXX:-g++}
cp "$1" "$W/snap.sqlite"; cp "$2" "$W/child-links.json"; cp "$HERE"/scripts/* "$W/"; cp "$SETTINGS" "$W/settings.json"; if [ -d "$STATE" ];then cp -R "$STATE" "$W/prev"; else FRESH=1; fi
OUT=$(cd "$(dirname "$3")" && pwd)/$(basename "$3")
[ -d "$HERE/node_modules" ] || (cd "$HERE" && npm install --no-audit --no-fund >&2); ln -s "$HERE/node_modules" "$W/node_modules"
cd "$W"; mkdir old site
{
[ -x "$HERE/grow" ] && [ "$HERE/grow" -nt "$HERE/scripts/grow.cpp" ] || $CXX -O3 -fopenmp -std=c++17 -o "$HERE/grow" grow.cpp
$PY imp.py | cut -c1-300
T=0 node lay.mjs 7 -9 150 lay0.json > lay.log; if [ "${FRESH:-}" ];then cp lay0.json lay.json; else $PY seedpos.py; fi
$PY years.py > years.log; cp years.json old/years_before.json
node treecore.mjs > core.log; node ftree.mjs > ftree.log; cp layf.json layf_premove.json
if [ "${FRESH:-}" ];then cp layf.json F3.json; else $PY hang.py | cut -c1-300; fi
if [ "${FRESH:-}" ];then node bstart.mjs lay.json b0.txt; else node bstart.mjs prev/li1.json b0.txt; fi; node rows.mjs > rows.log; node ord.mjs; node couples.mjs; if [ "${FRESH:-}" ];then $PY fresh.py | tee carry.log; else $PY carry.py | tee carry.log; fi
if [ -z "${AGAIN:-}" ] && grep -q 'changed 0 new 0 ' carry.log;then cp prev/li1.pos p0.pos; cp prev/li1.pos.sh p0.pos.sh; BEST='nobody new, everyone stays put 0'; else
START=c0.pos
# how much longer lines are than normal: for each tenfold of people beyond them, and around the middle
read -r LG LC <<< "$($PY -c "import json;print(*json.load(open('settings.json')).get('long_lines',[1.5,3]))")"
if [ "${FRESH:-}" ];then START=g0.pos
  # grow the tree from its middle; a smaller tree gets a smaller field
  RT=$($PY -c "n=int(open('b0.txt').readline().split()[0]);print(round(9500*(n/10580)**.5))")
  TH=1.5 P=3.2 LG=$LG BD=3 DT=.12 LC=$LC SPR=1.5 SW=1.5 BR=2 SMAX=700 AL=.35 BCAP=8 GR=.3 RT=$RT AX=1.2 "$HERE/grow" b0.txt g0.pos ${GROW:-120} 3 > g0.log 2>&1
fi
export OMP_NUM_THREADS=1 CW=10 CR=800 SF=.4 LR=320 LG=$LG LC=$LC TH=1.15 AN=.01 TW=80 TZ=600 WB=30 GAP=50 FA=12 T=.02 LB=60 LS=.06 XC=600 SWP=$SECS SZ=600 REP=100 ORI=6
for s in 1 2 3 4;do FROM=$START SEED=$((140+s)) "$HERE/grow" b0.txt p$s.pos 0 4 > p$s.log 2>&1 & done; wait
# the one with the fewest crossings, then the most room between branches
BEST=$(for s in 1 2 3 4;do echo "$(grep -oE 'crossings [0-9]+' p$s.log | tail -1 | cut -d' ' -f2) $(grep -oE 'than 400: [0-9]+' p$s.log | tail -1 | cut -d' ' -f3) $s";done | sort -n -k1,1 -k2,2 | head -1); fi; echo "crossings, tight spots, try: $BEST"
P=p${BEST##* }.pos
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
cp new.json next/li1.json; cp $P next/li1.pos; cp $P.sh next/li1.pos.sh; cp site/branching.json next/
cp everyone.json "$OUT.tmp"; mv "$OUT.tmp" "$OUT"
rm -rf "$STATE.old" "$STATE.new"; cp -R next "$STATE.new"; [ ! -d "$STATE" ] || mv "$STATE" "$STATE.old"; mv "$STATE.new" "$STATE"
