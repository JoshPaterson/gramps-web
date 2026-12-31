# the first drawing of a tree: which color each group has, for keeping the colors apart; there is no earlier layout to start from
import json
L=json.load(open('layf.json'));g=json.load(open('b0.txt.fam'));D=json.load(open('d.json'));S=json.load(open('settings.json'));n=L['n'];up=L['up'];br=L['br']
at={p[0]:i for i,p in enumerate(D['P'])};kin={at[k[0]]:4+j for j,k in enumerate(S.get('kin',[])) if k[0] in at}
col={}
for i,q in enumerate(g):
  if not q or i>=n and q[0] in col: continue
  b=br[i] if br[i]<4 else 8;j=i
  while j>=0:
    if j in kin:b=kin[j];break
    j=up[j]
  # a group takes the color of the person closest to the center
  d=0;j=i
  while up[j]>=0:j=up[j];d+=1
  if q[0] not in col or d<col[q[0]][0]:col[q[0]]=(d,b)
m=max(col)+1;open('col.txt','w').write('\n'.join(str(col[k][1]) if k in col else '0' for k in range(m))+'\n');print('groups',m)
