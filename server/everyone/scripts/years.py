# /// script
# dependencies=["numpy","scipy"]
# ///
import json,random,statistics as st,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
D=json.load(open('d.json'));P=D['P'];F=D['F'];n=len(P)
AN=json.load(open('anchor.json'));known={i:p[4] or AN[p[0]] for i,p in enumerate(P) if p[4] or p[0] in AN}
bad={x[1] for x in F for c in x[3] if x[1] in known and c[0] in known and known[c[0]]-known[x[1]]<12}|{x[2] for x in F for c in x[3] if x[2] in known and c[0] in known and known[c[0]]-known[x[2]]<12}
print('left out',[P[i][:5] for i in bad]);
for i in bad: del known[i]
# typical gaps in this tree
f=[known[c[0]]-known[x[1]] for x in F for c in x[3] if x[1] in known and c[0] in known]
m=[known[c[0]]-known[x[2]] for x in F for c in x[3] if x[2] in known and c[0] in known]
s=[known[x[2]]-known[x[1]] for x in F if x[1] in known and x[2] in known]
gf,gm,gs=st.median(f),st.median(m),st.median(s);print('father, mother, wife gaps',gf,gm,gs,len(f),len(m),len(s))
life=st.median([p[5]-p[4] for p in P if p[4] and p[5]]);print('lifespan',life)
E=[]  # a,b,gap(b-a),weight
for x in F:
  h,w,ch=x[1],x[2],[c[0] for c in x[3]]
  if h is not None and w is not None:E.append((h,w,gs,1))
  for c in ch:
    if h is not None:E.append((h,c,gf,.6))
    if w is not None:E.append((w,c,gm,.8))
  for a,b in zip(ch,ch[1:]):E.append((a,b,2,1.2))
def solve(K):
  r,c,v=[],[],[];rhs=np.zeros(n);d=np.zeros(n)
  for a,b,g,w in E:
    d[a]+=w;d[b]+=w;r+=[a,b];c+=[b,a];v+=[-w,-w];rhs[a]-=w*g;rhs[b]+=w*g
  for i,p in enumerate(P):
    if i not in K and p[5]: d[i]+=.15;rhs[i]+=.15*(p[5]-life)
    if i in K: d[i]+=1e7;rhs[i]+=1e7*K[i]
  y=spsolve(coo_matrix((np.r_[v,d],(np.r_[r,range(n)],np.r_[c,range(n)]))).tocsr(),rhs)
  for i,p in enumerate(P):
    if i not in K and p[5]: y[i]=min(y[i],p[5]-1)
  return y
random.seed(1);er=[]
for t in range(10):
  h=set(random.sample(sorted(known),len(known)//10));y=solve({k:v for k,v in known.items() if k not in h});er+=[abs(y[i]-known[i]) for i in h]
er.sort();print('test error median',er[len(er)//2],'80%',er[int(len(er)*.8)],'90%',er[int(len(er)*.9)],'known',len(known),'est',n-len(known))
y=solve(known);print(min(y),max(y))
print('children older than parent, estimated:',sum(1 for x in F for c in x[3] for q in x[1:3] if q is not None and y[c[0]]-y[q]<12 and not(q in known and c[0] in known)),'both known',[(P[q][:3],known[q],P[c[0]][:3],known[c[0]]) for x in F for c in x[3] for q in x[1:3] if q in known and c[0] in known and known[c[0]]-known[q]<12])
A=set(json.load(open('lay.json'))['anc']);print('ancestors estimated',sum(i not in known for i in A))
print('estimated after 2000',sorted((round(y[i]),P[i][1]+' '+P[i][2]) for i in range(n) if y[i]>2005)[-8:])
y=[v if i in known else min(v,2022-(i%7)) for i,v in enumerate(y)]
for _ in range(6):
  for x in F:
    for c in x[3]:
      for q in x[1:3]:
        if q is not None and q not in known and y[c[0]]-y[q]<16: y[q]=y[c[0]]-16
json.dump([round(float(v),1) for v in y],open('years.json','w'))
