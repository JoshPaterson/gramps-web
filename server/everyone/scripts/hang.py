# keep the lines that were moved by hand to another branch, and report any other change of direction
import json
L=json.load(open('layf.json'));n=L['n'];D=json.load(open('d.json'));D0=json.load(open('prev/d.json'));A=json.load(open('prev/layf_premove.json'))['up'];B=json.load(open('prev/layf.json'))['up']
i0=[p[0] for p in D0['P']]+[f[0] for f in D0['F']];i1=[p[0] for p in D['P']]+[f[0] for f in D['F']];at={x:i for i,x in enumerate(i1)}
lk={frozenset(l[:2]) for l in L['links']};up=L['up'];mv=[(i0[i],i0[b]) for i,(a,b) in enumerate(zip(A,B)) if a!=b];save=up[:]
ok=all(x in at and y in at and frozenset((at[x],at[y])) in lk for x,y in mv)
if ok:
  for x,y in mv: up[at[x]]=at[y]
  for i in range(len(up)):
    k=i;c=0
    while up[k]>=0 and c<900:k=up[k];c+=1
    if L['gen'][i] is not None and k!=L['J']: ok=False;break
if not ok: up[:]=save
print('moved by hand',mv if ok else 'NOT APPLIED')
ch=[(i0[i],i0[b],i1[up[at[i0[i]]]] if up[at[i0[i]]]>=0 else None) for i,b in enumerate(B) if b>=0 and i0[i] in at and (up[at[i0[i]]]<0 or i1[up[at[i0[i]]]]!=i0[b])]
print('lines that now run another way',len(ch),ch[:12]);json.dump(L,open('layf.json','w'));json.dump(L,open('F3.json','w'))
