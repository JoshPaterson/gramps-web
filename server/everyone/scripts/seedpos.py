# order round the circle: old people keep their place, new ones start beside the relative they hang from
import json,math
L=json.load(open('lay0.json'));I=json.load(open('prev/li1.json'))['pos'];O=json.load(open('prev/lay.json'));N0=json.load(open('d.json'));D0=json.load(open('prev/d.json'))
old={p[0]:I[i] for i,p in enumerate(D0['P']) if O['gen'][i] is not None};old.update({f[0]:I[O['n']+i] for i,f in enumerate(D0['F']) if O['gen'][O['n']+i] is not None})
ids=[p[0] for p in N0['P']]+[f[0] for f in N0['F']];up=L['up'];pos=[None]*len(ids);kid={}
for i,u in enumerate(up):
  if u>=0:kid.setdefault(u,[]).append(i)
_C=json.load(open('center.json'));pos[_C['center']]=old[_C['id']];q=[_C['center']];new=0
for u in q:
  K=kid.get(u,[]);m=[k for k in K if ids[k] not in old]
  for k in K:
    if ids[k] in old: pos[k]=old[ids[k]]
    else:
      new+=1;b=pos[up[u]] if up[u]>=0 else [pos[u][0],pos[u][1]+1];t=math.atan2(pos[u][1]-b[1],pos[u][0]-b[0])+(m.index(k)+1)/(len(m)+1)*1.6-.8;pos[k]=[pos[u][0]+5*math.cos(t),pos[u][1]+5*math.sin(t)]
    q.append(k)
L['pos']=[[p[0]*1.25,p[1]] if p else [0,0] for p in pos];json.dump(L,open('lay.json','w'));print('new nodes',new,'of',len(q))
