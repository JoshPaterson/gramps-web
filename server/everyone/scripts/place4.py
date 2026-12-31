# turn each round layout so it opens where the rows begin and end, and write the site files
import json,math,sys,os
import statistics as st
L=json.load(open('lay.json'));g=L['gen'];n=L['n'];ok=[i for i in range(len(g)) if g[i] is not None]
def loose(p):
  x=min(p[i][0] for i in ok)+60;y=max(p[i][1] for i in ok)-40;k=0
  for i in range(len(p)):
    if g[i] is None:p[i]=[x+k*16,y];k+=1
  return p
w=lambda o,f:json.dump(o,open('site/'+f,'w'),separators=(',',':'))
B=json.load(open('new.json'));K=json.load(open('F3.json'));up=L['up']
# keep the way the page was already turned
all_ok=ok
def keep(q):
  o0=json.load(open('prev/branching.json'))['xy'];I=lambda f:[p[0] for p in f['P']]+[p[0] for p in f['F']];a0={x:i for i,x in enumerate(I(json.load(open('prev/d.json'))))};a1=I(json.load(open('d.json')));o={i:o0[a0[x]] for i,x in enumerate(a1) if x in a0};ok=[i for i in all_ok if i in o]
  mx=lambda p:(sum(p[i][0] for i in ok)/len(ok),sum(p[i][1] for i in ok)/len(ok))
  A,C=mx(q),mx(o);a=b=0
  for i in ok:
    x,y=q[i][0]-A[0],q[i][1]-A[1];u,v=o[i][0]-C[0],o[i][1]-C[1];a+=x*u+y*v;b+=x*v-y*u
  t=math.atan2(b,a);c,s=math.cos(t),math.sin(t);print('kept turn',round(math.degrees(t)))
  return[[round((x*c-y*s)*.4,5),round((x*s+y*c)*.4,5)] for x,y in q]
first=lambda q:[[round(x*.4,5),round(y*.4,5)] for x,y in q]
w({'xy':loose((keep if os.path.exists('prev/branching.json') else first)(B['pos'])),'up':[[i,K['up'][i]] for i in ok if K['up'][i]!=up[i]]},'branching.json')
