import json,sqlite3,statistics as st
S=json.load(open('settings.json'))
L=json.load(open('rows.json'));D=json.load(open('d.json'));P=D['P'];F=D['F'];n=L['n'];g=L['gen'];A=set(L['anc'])
pos=L['pos'];R=L['rows'];N=len(g)
ok=[i for i in range(N) if g[i] is not None]
mx=lambda q,k:max(q[i][k] for i in ok);mn=lambda q,k:min(q[i][k] for i in ok)
R=[[x*9,y*9] for x,y in R];x0=mn(R,0);R=[[x-x0,y] for x,y in R]
# people with no link to the main tree: small groups placed apart
adj={}
for i,f in enumerate(F):
  for x in [f[1],f[2]]+[c[0] for c in f[3]]:
    if x is not None and g[x] is None: adj.setdefault(x,[]).append(n+i);adj.setdefault(n+i,[]).append(x)
seen=set();groups=[]
for i in range(N):
  if g[i] is None and i not in seen:
    q=[i];seen.add(i)
    for u in q:
      for v in adj.get(u,[]):
        if v not in seen: seen.add(v);q.append(v)
    groups.append(q)
groups.sort(key=len,reverse=True)
import math
for tgt,cx,cy in((pos,mx(pos,0)-60,mx(pos,1)-40),(R,mx(R,0)*.42,mn(R,1)*.72)):
  k=0;x=cx
  for q in groups:
    if len(q)>1:
      for j,u in enumerate(q): a=j*2.4;r=6*math.sqrt(j);tgt[u]=[x+r*math.cos(a),cy+r*math.sin(a)]
      x+=80
    else:
      tgt[q[0]]=[cx-20+k*16,cy+55];k+=1
for q in groups: print([' '.join(map(str,P[u][:3]+P[u][4:6])) for u in q if u<n])
nm=lambda p:' '.join(x for x in(p[1],p[2]) if x) or 'Name unknown'
YP=json.load(open('yearpos.json'));Y=[[x*9,y*9] for x,y in YP['pos']];YS=json.load(open('years.json'));print('years per unit',9*YP['V'])
xr=max(p[0] for i,p in enumerate(Y) if g[i] is not None)
for q in groups:
  for m,u in enumerate(q):
    if u<n: Y[u]=[xr*.33+m*12,(YS[u]-1750)*9*YP['V']]
# parents' brothers and sisters, with their families, belong to their parents' branch; families of people who married in keep their own
_B=list(L['br']);_id=[p[0] for p in P]+[f[0] for f in F];_KIN={k[0] for k in S.get('kin',[])};_MOM=_id[json.load(open('center.json'))['mother']]
for i in range(N):
  if _B[i]!=4: continue
  c=[i]
  while L['up'][c[-1]]>=0: c.append(L['up'][c[-1]])
  ids=[_id[x] for x in c]
  if _KIN&set(ids): continue
  L['br'][i]=2 if _MOM in ids else 0  # the center, brothers and sisters belong to the father's branch
# children of a man who married in take his color, as the center and siblings take their father's
_fa=[_id.index(x) for x in S.get('children_take_color_of',[]) if x in _id]
_ff={l[1] for l in L['links'] if l[0] in _fa and l[1]>=n}|{l[0] for l in L['links'] if l[1] in _fa and l[0]>=n and L['up'][l[1]]==l[0]}
_took=set()
for i in range(n):
  if L['up'][i] in _ff and i not in _fa and _id[i] not in S.get('keep_own_color',[]) and any((l[0]==L['up'][i] and l[1]==i) for l in L['links']): L['br'][i]=4;print('father color',_id[i],P[i][1]);_took.add(i)
# and so do their partners and descendants
for i in range(N):
  c=i
  while c>=0 and c not in _took: c=L['up'][c]
  if c>=0 and i!=c: L['br'][i]=4;print('with them',_id[i])
# likely range of an estimated birth year, or the year when the tree records it as approximate
_RG=json.load(open('ranges_show.json'))
# before a year of death: about, before or after, as recorded
_c=sqlite3.connect('file:snap.sqlite?mode=ro',uri=True);_DY={}
for o,d in _c.execute('select OwnerID,Date from EventTable where EventType=2 and OwnerType=0'):
  if d and len(d)>12 and d[0]=='D': _DY.setdefault(('I%04d'%o,int(d[3:7])),{'B':'before ','A':'after '}.get(d[1],'')+('c. ' if d[12]=='A' else ''))
rows=[]
for i in range(N):
  if i<n: rows.append([P[i][0],nm(P[i]),P[i][4],P[i][5],g[i],L['br'][i] if g[i] is not None else 5,1 if i in A or i==L['J'] else 0,L['up'][i]]+[round(YS[i]),_RG.get(P[i][0],''),P[i][2] or '',_DY.get((P[i][0],P[i][5]),'')])
  else: rows.append([L['br'][i] if g[i] is not None else 5,L['up'][i]])
for name,r in(('people',rows[:n]),('families',rows[n:]),('links',[[l[0],l[1],l[2],0 if g[l[0]] is None or L['up'][l[0]]==l[1] or L['up'][l[1]]==l[0] else 1] for l in L['links']])):
  open(f'site/{name}.json','w').write('[\n'+',\n'.join(json.dumps(x,ensure_ascii=False,separators=(',',':')) for x in r)+'\n]')
gens={}
for i in range(n):
  if g[i] is not None and P[i][4]: gens.setdefault(g[i],[]).append(P[i][4])
print({k:(round(st.median(v),-1),len(v)) for k,v in sorted(gens.items())})
lk=[l for l in L['links'] if g[l[0]] is not None and not(L['up'][l[0]]==l[1] or L['up'][l[1]]==l[0])]
from collections import Counter;print('loops by branch',Counter(L['br'][l[0]] for l in lk), 'cross', sum(L['br'][l[0]]!=L['br'][l[1]] for l in lk))
print('anc by branch',Counter(L['br'][a] for a in A)); print(max((g[a],nm(P[a])) for a in A))
