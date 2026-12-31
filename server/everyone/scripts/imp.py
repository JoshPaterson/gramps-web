# people and families from the shared copy of the tree, in the same order as before with new ones after
import sqlite3,json,os,sys
from collections import Counter
c=sqlite3.connect('file:snap.sqlite?mode=ro',uri=True);O=json.load(open('prev/d.json')) if os.path.exists('prev/d.json') else {'P':[],'F':[]};olP={p[0]:p for p in O['P']}
nm={o:(g or '',s or '',b or None,d or None) for o,s,g,b,d in c.execute('select OwnerID,Surname,Given,BirthYear,DeathYear from NameTable where IsPrimary=1')}
pid=lambda i:'I%04d'%i
fid=lambda i:'F%04d'%i
# birth: an exact or ranged date counts as recorded; an approximate one is used for placing the dot but shown as an estimate, unless the earlier export had it as recorded
B={}
for o,d in c.execute("select OwnerID,Date from EventTable where EventType=1 and OwnerType=0"):
  if d and len(d)>12 and d[1] in '.R' and d[3:7].isdigit() and int(d[3:7]):
    y=int(d[3:7]);r=0 if d[12]!='A' else 1
    if o not in B or r<B[o][1]:B[o]=(y,r)
anchor={}
def birth(i):
  b=B.get(i);p=olP.get(pid(i))
  if not b:return None
  if b[1]==0 or p and p[4]==b[0]:return b[0]
  anchor[pid(i)]=b[0];return None
sex=dict(c.execute('select PersonID,Sex from PersonTable'))
P={pid(i):[pid(i),nm[i][0],nm[i][1],sex[i],birth(i),nm[i][3],olP.get(pid(i),[0]*6+[''])[6]] for i in sex}
F={fid(f):[fid(f),pid(a) if a else None,pid(b) if b else None,[]] for f,a,b in c.execute('select FamilyID,FatherID,MotherID from FamilyTable')}
oP=O['P'];non={(f[0],oP[k[0]][0]):k[1:3] for f in O['F'] for k in f[3] if k[1]!=1 or k[2]!=1}
R={'Birth':1};J=json.load(open('child-links.json'));J=J if isinstance(J,list) else next(v for v in J.values() if isinstance(v,list))
ix=lambda v,k:v if isinstance(v,str) and v[0]==k else k+'%04d'%int(v)
print('earlier non-birth',non);non={(ix(r.get('family',r.get('family_id')),'F'),ix(r.get('child',r.get('child_id')),'I')):(R.get(r['father_rel'],3),R.get(r['mother_rel'],3)) for r in J};print('now',non)
for ch,f in c.execute('select ChildID,FamilyID from ChildTable order by FamilyID,ChildOrder,RecID'):F[fid(f)][3].append([pid(ch),*non.get((fid(f),pid(ch)),(1,1))])
diff=[(p,olP[p][4],P[p][4]) for p in olP if p in P and olP[p][4]!=P[p][4]];print('people',len(P),'families',len(F),'gone',[p for p in olP if p not in P],'birth year differs',len(diff),diff[:12],'known now',sum(bool(p[4]) for p in P.values()),'was',sum(bool(p[4]) for p in oP))
s=[p[0] for p in oP if p[0] in P];q=set(s);s+=[p for p in P if p not in q];fo=[f[0] for f in O['F'] if f[0] in F];q=set(fo);fo+=[f for f in F if f not in q]
at={p:i for i,p in enumerate(s)};m=lambda x:None if x is None else at[x]
D={'asof':'snapshot','P':[P[p] for p in s],'F':[[f,m(F[f][1]),m(F[f][2]),[[m(k[0]),k[1],k[2]] for k in F[f][3]],None] for f in fo]}
C=at[json.load(open('settings.json'))['center']];pf=next(f for f in D['F'] if any(k[0]==C and k[1]==1 and k[2]==1 for k in f[3]))
ST=json.load(open('settings.json'))
json.dump({'id':D['P'][C][0],'center':C,'also':[at[x] for x in ST.get('also_center',[]) if x in at],'father':pf[1],'mother':pf[2]},open('center.json','w'));json.dump(D,open('d.json','w'))
json.dump(anchor,open('anchor.json','w'));print('approximate, used for placing only',len(anchor))
