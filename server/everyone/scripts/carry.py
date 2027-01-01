# start the new layout from the old one: everyone stays put, new groups open beside the relative they hang from
import json,math
def read(b):
  t=open(b).read().split('\n');N=int(t[0].split()[0]);T=' '.join(t[2:]).split();q=0;C=[]
  for k in range(N):
    p=int(T[q+3]);cu=int(T[q+2]);q+=4;C.append((cu,[(int(T[q+4*j]),float(T[q+4*j+1]),float(T[q+4*j+2]),int(T[q+4*j+3])) for j in range(p)]));q+=4*p
  return C
D=json.load(open('d.json'));D0=json.load(open('prev/d.json'));id1=[p[0] for p in D['P']]+[f[0] for f in D['F']];id0=[p[0] for p in D0['P']]+[f[0] for f in D0['F']]
A=read('prev/b0.txt');B=read('b0.txt');g0=json.load(open('prev/b0.txt.fam'));g1=json.load(open('b0.txt.fam'));at0={x:i for i,x in enumerate(id0)}
R=[l.split() for l in open('prev/li1.pos')];S={int(l.split()[0]):list(map(float,l.split()[1:])) for l in open('prev/li1.pos.sh')};pos=json.load(open('prev/li1.json'))['pos'];col0=[int(x) for x in open('prev/col.txt')]
mem1=[[] for _ in B]
for i,g in enumerate(g1):
  if g:mem1[g[0]].append(i)
n=len(B);X=[None]*n;out=[None]*n;SH={};col=[0]*n;same=0;news=[];mods=[]
# the length a line was first drawn with, 0 for one that is new
LEN=['0']*n;rest=lambda r:r[6] if len(r)>6 else '0'
for k,(cu,ps) in enumerate(B):
  old=[(p,at0[id1[p[0]]]) for p in ps if id1[p[0]] in at0 and g0[at0[id1[p[0]]]]]
  if not ps: # a family with no known parents
    f=[i for i in mem1[k] if id1[i] in at0 and g0[at0[id1[i]]]]
    if f:q=g0[at0[id1[f[0]]]][0];r=R[q];X[k]=(float(r[0]),float(r[1]));out[k]=[float(r[2]),r[3]];LEN[k]=rest(r);col[k]=col0[q];same+=1;continue
    news.append(k);continue
  if not old:news.append(k);continue
  q=g0[old[0][1]][0];col[k]=col0[q];o=A[q][1]
  if len(o)==len(ps) and [id0[p[0]] for p in o]==[id1[p[0]] for p in ps] and all(abs(a[1]-b[1])+abs(a[2]-b[2])<.01 for a,b in zip(o,ps)):
    r=R[q];X[k]=(float(r[0]),float(r[1]));out[k]=[float(r[2]),r[3]];same+=1
    LEN[k]=rest(r)
    if q in S:SH[k]=S[q]
    continue
  mods.append(k);LEN[k]=rest(R[q]);T=[pos[j] for _,j in old];cx=sum(t[0] for t in T)/len(T);cy=sum(t[1] for t in T)/len(T);mx=sum(p[1] for p,_ in old)/len(old);my=sum(p[2] for p,_ in old)/len(old);best=None
  for f in(1,-1):
    a=b=0
    for (p,_),t in zip(old,T):x,y=(p[1]-mx)*f,p[2]-my;u,v=t[0]-cx,t[1]-cy;a+=x*u+y*v;b+=x*v-y*u
    if best is None or math.hypot(a,b)>best[0]+1e-6:best=(math.hypot(a,b),math.atan2(b,a),f)
  _,t,f=best;c,s=math.cos(t),math.sin(t);X[k]=(cx-(c*mx*f-s*my),cy-(s*mx*f+c*my));out[k]=[t,str(f)]
par=[c for c,_ in B];ch=[[] for _ in B]
for k,p in enumerate(par):
  if p>=0:ch[p].append(k)
sz=[1]*n;order=[k for k in range(n) if par[k]<0]
for k in order:order+=ch[k]
for k in reversed(order):
  if par[k]>=0:sz[par[k]]+=sz[k]
pts=[X[k] for k in range(n) if X[k]];isnew=set(news);cell={}
def add(p):cell.setdefault((int(p[0]//200),int(p[1]//200)),[]).append(p)
for k in range(n):
  if X[k]:
    add(X[k]);p=par[k]
    if p>=0 and X[p]:
      m=int(math.dist(X[k],X[p])/60)
      for j in range(1,m+1):t=j/(m+1);add((X[k][0]+(X[p][0]-X[k][0])*t,X[k][1]+(X[p][1]-X[k][1])*t))
def room(x,y,lim=600):
  b=lim;a,c=int(x//200),int(y//200)
  for i in range(-3,4):
    for j in range(-3,4):
      for q in cell.get((a+i,c+j),()):b=min(b,math.hypot(q[0]-x,q[1]-y))
  return b
def lay(k,a,w):# children fan out in the wedge w around direction a
  K=sorted((c for c in ch[k] if X[c] is None),key=lambda c:sz[c]);tot=sum(math.sqrt(sz[c]) for c in K);u=a-w/2
  for c in K:
    s=w*math.sqrt(sz[c])/tot;t=u+s/2;u+=s;d=70+16*math.sqrt(sz[c]);X[c]=(X[k][0]+d*math.cos(t),X[k][1]+d*math.sin(t));out[c]=[t,'1'];col[c]=col[k];lay(c,t,min(2.6,s*1.6+.6))
roots=[k for k in order if k in isnew and par[k] not in isnew];rp=[]
for k in sorted(roots,key=lambda k:-sz[k]):
  p=par[k];r=45*math.sqrt(sz[k]);best=None
  nb=[math.atan2(X[j][1]-X[p][1],X[j][0]-X[p][0]) for j in ch[p]+([par[p]] if par[p]>=0 else []) if X[j]]
  for i in range(48):
    t=i*math.pi/24;g=min([abs(math.remainder(t-z,2*math.pi)) for z in nb] or [3])
    for d in(80,120,180,260,360,500,700,950):
      x,y=X[p][0]+d*math.cos(t),X[p][1]+d*math.sin(t);way=min(room(X[p][0]+d*q*math.cos(t),X[p][1]+d*q*math.sin(t)) for q in(.5,.75))
      s=min(room(x+r*math.cos(t),y+r*math.sin(t))/r,1.3)*3+min(way/60,1)*2+min(g,.6)*2-d/600
      if best is None or s>best[0]:best=(s,t,d)
  _,t,d=best;X[k]=(X[p][0]+d*math.cos(t),X[p][1]+d*math.sin(t));out[k]=[t,'1'];col[k]=col[p];lay(k,t,2.4);rp.append((sz[k],round(d)))
  st=[k]
  while st:u=st.pop();add(X[u]);st+=ch[u]
print('groups',n,'unchanged',same,'changed',len(mods),'new',len(news),'in',len(roots),'places; sizes',rp[:14])
# a couple that hangs from other people than before is placed again, with everyone beyond it
def ids(C,g,I,q):return {I[p[0]] for p in C[q][1]} if q>=0 else set()
old_k=[None]*n
for k,(cu,ps) in enumerate(B):
  for p in ps:
    i=at0.get(id1[p[0]])
    if i is not None and g0[i]:old_k[k]=g0[i][0];break
isn=set(news);par0=[int(r[5]) for r in R];moved=[]
for k in order:
  q=old_k[k]
  if k in isn or q is None or par[k]<0 or par0[q]<0 or par[k] in isn:continue
  a=ids(B,g1,id1,par[k]);b=ids(A,g0,id0,par0[q])
  if a and b and not a&b:moved.append(k)
print('hanging elsewhere',len(moved),'with',sum(sz[k] for k in moved));news+=moved
for k in moved:LEN[k]='0'
open('new.txt','w').write(' '.join(map(str,news+[~k for k in mods]))+'\n')
open('c0.pos','w').write(''.join('%.6f %.6f %.8f %s %d %d %s\n'%(X[k][0],X[k][1],out[k][0],out[k][1],sz[k],par[k],LEN[k]) for k in range(n)))
open('c0.pos.sh','w').write(''.join(str(k)+' '+' '.join('%.8f'%v for v in s)+'\n' for k,s in sorted(SH.items())));open('col.txt','w').write('\n'.join(map(str,col))+'\n')
