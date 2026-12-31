# /// script
# dependencies=["numpy","scipy"]
# ///
# range of likely birth years for everyone whose birth year isn't recorded: relatives' dates, marriages, baptisms, deaths and other dated events,
# checked against people whose birth year is known
import json,random,sqlite3,sys,numpy as np
from collections import defaultdict
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import splu
from scipy.stats import norm
D=json.load(open('d.json'));P=D['P'];F=D['F'];n=len(P);at={p[0]:i for i,p in enumerate(P)}
c=sqlite3.connect('file:snap.sqlite?mode=ro',uri=True)
def yr(d,k=3):
  s=d[k:k+4];return int(s) if s.isdigit() and int(s) else None
known={i:p[4] for i,p in enumerate(P) if p[4]}
about={};before={};after={};bapt={};alive=defaultdict(list);wed=defaultdict(list);death={i:p[5] for i,p in enumerate(P) if p[5]}
for o,t,ot,d in c.execute('select OwnerID,EventType,OwnerType,Date from EventTable'):
  if not d or len(d)<13 or d[0]!='D':continue
  y=yr(d);y2=yr(d,14) if len(d)>18 else None
  if not y:continue
  if ot==0:
    i=at.get('I%04d'%o)
    if i is None:continue
    if t==1:
      if d[1]=='B':before[i]=y
      elif d[1]=='A':after[i]=y
      elif d[1] in 'RS' and y2:about[i]=((y+y2)/2,max(1,(y2-y)/2))
      elif d[1] in '.TF':about.setdefault(i,(y,2.0 if d[12]=='A' else 1))
    elif t in(3,7) and d[1]=='.':bapt[i]=min(y,bapt.get(i,9999))
    elif t==2:
      if d[1] in'.B':death.setdefault(i,y)
    elif t in(18,29,19,20) and d[1]=='.':alive[i].append(y)
  elif t==300 and d[1] in '.B':wed['F%04d'%o].append((y,d[1]))
for i in known:about.pop(i,None);before.pop(i,None);after.pop(i,None)
print('known',len(known),'about',len(about),'before',len(before),'after',len(after),'baptized, birth unknown',sum(i not in known for i in bapt))
b=sorted(bapt[i]-known[i] for i in bapt if i in known);print('baptism after birth, percentiles',[b[int(len(b)*q)] for q in(.02,.05,.5,.8,.9,.95)],len(b))
step=[];par=[];cpl=[];sib=[];wd=[]
for x in F:
  h,w=x[1],x[2];ch=x[3]
  for a in ch:
    if h is not None and a[1]==1:par.append((h,a[0],0))
    if w is not None and a[2]==1:par.append((w,a[0],1))
    for q,t,s in((h,a[1],0),(w,a[2],1)):
      if q is not None and t!=1:step.append((q,a[0],s))
  if h is not None and w is not None:cpl.append((h,w))
  k=[a[0] for a in ch if a[1]==1 or a[2]==1];sib+=list(zip(k,k[1:]))
  for y,m in wed[x[0]]:
    for q,s in((h,0),(w,1)):
      if q is not None:wd.append((q,y,m,s))
first={}
for q,y,m,s in wd:first[q]=min(y,first.get(q,9999))
kidsof=defaultdict(list)
for a,b,s in par:kidsof[a].append(b)
def later(K,q,y,ab): # a remarriage says little about the birth year
  if y>first[q]:return True
  return any((K.get(b) or (ab[b][0] if b in ab else 9999))<y-1 for b in kidsof[q]) or any(K.get(o,9999)<y-38 for f in[0] for o in mate[q])
mate=defaultdict(list)
for h,w in cpl:mate[h].append(w);mate[w].append(h)
bad=set()
for a,ch,s in par:
  if a in known and ch in known and not (12<=known[ch]-known[a]<=(55 if s else 80)):bad|={a,ch}
print('known pairs that contradict each other, people',len(bad))
sdv=lambda v:(float(np.median(v)),float(np.percentile(v,84)-np.percentile(v,16))/2)
G={};G['f']=sdv([known[b]-known[a] for a,b,s in par if s==0 and a in known and b in known]);G['m']=sdv([known[b]-known[a] for a,b,s in par if s and a in known and b in known])
G['c']=sdv([known[b]-known[a] for a,b in cpl if a in known and b in known]);G['s']=sdv([known[b]-known[a] for a,b in sib if a in known and b in known])
for s in(0,1):G['w%d'%s]=sdv([y-known[q] for q,y,m,t in wd if t==s and m=='.' and q in known])
G['l']=sdv([death[i]-known[i] for i in death if i in known]);print({k:(v[0],round(v[1],1)) for k,v in G.items()})
R,C,W,Q=[],[],[],[]
def model(K,ab,bp):
  # center, spread
  r,c2,v=[],[],[];rhs=np.zeros(n);d=np.full(n,1e-7);rhs+=1750*1e-7
  def link(a,b,g,sd,f=1):
    w=f/max(sd,2)**2;d[a]+=w;d[b]+=w;r.extend((a,b));c2.extend((b,a));v.extend((-w,-w));rhs[a]-=w*g;rhs[b]+=w*g
  for a,b,s in par:link(a,b,*G['m' if s else 'f'],.6)
  for a,b,s in step:link(a,b,G['m' if s else 'f'][0],12)
  for a,b in cpl:link(a,b,*G['c'])
  for a,b in sib:link(a,b,*G['s'],.6)
  def obs(i,y,sd):
    w=1/sd**2;d[i]+=w;rhs[i]+=w*y
  for q,y,m,s in wd:
    if m=='.' and q not in K and not later(K,q,y,ab):obs(q,y-G['w%d'%s][0],max(4,G['w%d'%s][1]))
  for i in death:
    if i not in K:obs(i,death[i]-G['l'][0],G['l'][1])
  for i,y in K.items():obs(i,y,.05)
  for i,(y,s) in ab.items():
    if i not in K:obs(i,y,s)
  for i,y in bp.items():
    if i not in K:obs(i,y-.7,1.5)
  A=coo_matrix((np.r_[v,d],(np.r_[r,range(n)],np.r_[c2,range(n)]))).tocsc();return A,rhs
def solve(K,ab,bp,want):
  A,rhs=model(K,ab,bp);L=splu(A);y=L.solve(rhs);sd=np.zeros(n)
  for a in range(0,len(want),400):
    w=want[a:a+400];B=np.zeros((n,len(w)));B[w,range(len(w))]=1;X=L.solve(B);sd[w]=np.sqrt(np.maximum(X[w,range(len(w))],1e-6))
  return y,sd
def bounds(K,bf,af,ab,bp):
  lo=np.full(n,-1e4);hi=np.full(n,2026.)
  for i in range(n):
    if i in K:lo[i]=hi[i]=K[i];continue
    if i in ab:lo[i]=ab[i][0]-3*ab[i][1]-2;hi[i]=ab[i][0]+3*ab[i][1]+2
    if i in bf:hi[i]=min(hi[i],bf[i])
    if i in af:lo[i]=max(lo[i],af[i])
    if i in bp:hi[i]=min(hi[i],bp[i])
    if i in death:hi[i]=min(hi[i],death[i]);lo[i]=max(lo[i],death[i]-103)
    for y in alive.get(i,()):hi[i]=min(hi[i],y);lo[i]=max(lo[i],y-103)
  for q,y,m,s in wd:
    if q not in K:
      hi[q]=min(hi[q],y-14)
      if m=='.':lo[q]=max(lo[q],y-75)
  for _ in range(12):
    for a,b,s in par:
      g1,g2=(14,50) if s else (15,72)
      if b not in K:
        lo[b]=max(lo[b],lo[a]+g1);hi[b]=min(hi[b],hi[a]+g2)
        if a in death:hi[b]=min(hi[b],death[a]+(0 if s else 1))
      if a not in K:hi[a]=min(hi[a],hi[b]-g1);lo[a]=max(lo[a],lo[b]-g2)
  return lo,hi
def inter(m,s,l,h,p=.9):
  if h-l<1:return m-1,m+1
  a,b=norm.cdf((l-m)/s),norm.cdf((h+1-m)/s)
  if b-a<1e-6:return (l,min(h,l+2*s)) if m<l else (max(l,h-2*s),h)
  q=lambda u:m+s*norm.ppf(a+(b-a)*u);return max(l,q((1-p)/2)),min(h,q((1+p)/2))
# hide known people, in small and large numbers, and see how often the range holds the real year
random.seed(3);pool=[i for i in known if i not in bad];rec=[]
for fr in(.15,.15,.5,.5,.75):
  H=set(random.sample(pool,int(len(pool)*fr)));K={i:y for i,y in known.items() if i not in H and i not in bad};bp={i:y for i,y in bapt.items() if i not in H}
  hs=sorted(H);hs=random.sample(hs,min(len(hs),900));y,sd=solve(K,about,bp,hs);lo,hi=bounds(K,before,after,about,bp);rec+=[(sd[i],y[i],lo[i],hi[i],known[i],fr) for i in hs]
rec.sort();N=len(rec);print('tested',N);cut=[rec[int(N*q)][0] for q in(.2,.4,.6,.8)];fac=[]
def cover(rs,f):return np.mean([(lambda ab:ab[0]-.5<=t<=ab[1]+.5)(inter(m,s*f,l,h)) for s,m,l,h,t,_ in rs])
for j in range(5):
  rs=rec[int(N*j/5):int(N*(j+1)/5)];f=.4
  while min(cover(rs[::2],f),cover(rs[1::2],f))<.9 and f<5:f*=1.08
  fac.append(f);w=[(lambda ab:ab[1]-ab[0])(inter(m,s*f,l,h)) for s,m,l,h,t,_ in rs];print('group',j,'spread %.1f-%.1f'%(rs[0][0],rs[-1][0]),'factor %.2f'%f,'holds the real year %.3f'%cover(rs,f),'range width median %.0f'%np.median(w),'real year outside the hard limits %.3f'%np.mean([not l<=t<=h for s,m,l,h,t,_ in rs]))
K={i:y for i,y in known.items() if i not in bad};U=[i for i in range(n) if i not in known]
print('all tests together %.3f'%np.mean([cover(rec[int(N*j/5):int(N*(j+1)/5)],fac[j]) for j in range(5)]));y,sd=solve(K,about,bapt,U);lo,hi=bounds({**K,**{i:known[i] for i in bad}},before,after,about,bapt)
old=json.load(open('old/years_before.json'));out={};new=list(old);inc=0
for i in U:
  s=sd[i]*fac[int(np.searchsorted(cut,sd[i]))];l,h=lo[i],hi[i]
  if h<l:inc+=1;l,h=-1e4,min(2026,death.get(i,2026))
  a,b=inter(y[i],s,l,h)
  if i in bapt:a,b=max(a,min(b,bapt[i]-3)),min(b,bapt[i])
  out[i]=[float(a),float(b)]
json.dump({'r':out,'about':{str(i):v for i,v in about.items()},'before':before,'after':after},open('ranges.json','w'))
w=np.array([b-a for a,b in out.values()]);print('people',len(out),'width percentiles 10,25,50,75,90,99',np.percentile(w,[10,25,50,75,90,99]).round(),'limits that clash',inc)
print('old estimate outside the new range',sum(not out[i][0]-1<=old[i]<=out[i][1]+1 for i in U),'by more than 10',sum(old[i]<out[i][0]-10 or old[i]>out[i][1]+10 for i in U))
if len(sys.argv)>1:
  for k in sys.argv[1:]:
    i=at[k];print(k,P[i][1:6],'center %.0f spread %.1f limits %.0f-%.0f'%(y[i],sd[i],lo[i],hi[i]),out.get(i),'death',death.get(i),'alive',alive.get(i),'wed',[w for w in wd if w[0]==i],'bapt',bapt.get(i))
    for x in F:
      if i in x[1:3]:print('   family',[(P[q][1],known.get(q),death.get(q)) for q in x[1:3] if q is not None],'kids',[(P[c[0]][1],known.get(c[0]),bapt.get(c[0]),about.get(c[0])) for c in x[3]])
      if any(c[0]==i for c in x[3]):print('   parents',[(P[q][1],known.get(q),death.get(q)) for q in x[1:3] if q is not None])
  nb=[i for i in U if hi[i]-lo[i]<8];print('hard limits under 8 years apart',len(nb))
