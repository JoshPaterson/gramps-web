// Families view: every couple at exactly the distance its birth years say; only the angle is free. Search for few crossings and even spacing
import fs from 'fs';const [,,IN,OUT,SEC='50',T0='.6',T1='.03',SEED='1']=process.argv,env=process.env;
let sd=+SEED*7919+1;const rnd=()=>{sd=(sd*1664525+1013904223)>>>0;return sd/4294967296};
const ST=JSON.parse(fs.readFileSync('settings.json')),LL=Object.fromEntries([...(ST.left_partner||[]).map(i=>[i,1]),...(ST.right_partner||[]).map(i=>[i,-1])]);
const L=JSON.parse(fs.readFileSync('layf.json')),D=JSON.parse(fs.readFileSync('d.json')),YR=JSON.parse(fs.readFileSync('years.json')),n=L.n,N=L.up.length,up=L.up,J=L.J,NOW=2026.99,PY=1;
const pos=JSON.parse(fs.readFileSync(IN)),AS=pos.polar?1:1.25,p0=pos.pos,anc=new Set(L.anc);anc.add(J);const inT=i=>L.gen[i]!==null,rad=i=>anc.has(i)?15:10;
const cl=new Int32Array(N).map((_,i)=>i),root=i=>{while(cl[i]!==i)i=cl[i]=cl[cl[i]];return i};
const lk=(a,b)=>up[a]===b||up[b]===a,fams=[];D.F.forEach((f,j)=>{const F=n+j;if(!inT(F))return;const p=[f[1],f[2]].filter(x=>x!=null&&lk(x,F)),c=f[3].map(q=>q[0]).filter(x=>lk(x,F));fams.push({f:F,p,c});for(const x of p)cl[root(x)]=root(F)});
const G=new Map();for(let i=0;i<N;i++)if(inT(i)){const q=root(i);(G.get(q)||G.set(q,[]).get(q)).push(i)}
// each clump: its people, and where each sits from the middle (along the ring, and out from it)
const AG=[];const BW0=10,cb={};for(let i=0;i<n;i++)if(inT(i)){const b=(NOW-YR[i])/BW0|0;cb[b]=(cb[b]||0)+1}
// first guess at the rate: enough ring area for the people born in each ten years, never less than the minimum
const SM=+env.SM||3.2,AP=+env.AP||4200,sl=[],cum=[0];for(let b=0;b<90;b++){let m=0;for(let d=-2;d<=2;d++)m+=(3-Math.abs(d))/9*(cb[b+d]||0);const r=Math.max(150,cum[b]);sl.push(Math.max(SM,AP*m/BW0/(2*Math.PI*r)));cum.push(cum[b]+sl[b]*BW0)}
const prof=a=>{a=Math.max(0,a);const b=Math.min(89,a/BW0|0);return cum[b]+sl[b]*(a-b*BW0)};
const CL=[...G.values()],ci=new Int32Array(N).fill(-1);CL.forEach((q,k)=>q.forEach(i=>ci[i]=k));const nc=CL.length,R=new Float64Array(nc),TH=new Float64Array(nc),ofs=[];const famOf=new Map(fams.map(F=>[F.f,F]));
CL.forEach((q,k)=>{const P=q.filter(i=>i<n),Fs=q.filter(i=>i>=n).map(f=>famOf.get(f));let x=0,y=0;for(const i of P.length?P:q){x+=p0[i][0]/AS;y+=p0[i][1]}TH[k]=Math.atan2(y,x);
 const age=i=>NOW-YR[i];AG[k]=P.length?P.reduce((s,i)=>s+age(i),0)/P.length:(NOW-Math.min(...Fs[0].c.map(c=>YR[c]))+25);R[k]=prof(AG[k]);const o=new Map();
 if(P.length){const left=(b,a)=>{const q=LL[D.P[b][0]];return q?q>0:D.P[b][3]===0},deg=i=>Fs.filter(F=>F.p.includes(i)).length,h=[...P].sort((a,b)=>deg(b)-deg(a))[0];o.set(h,[0,0]);const used=new Map(),st=[h];
  while(st.length){const a=st.shift(),mine=Fs.filter(F=>F.p.includes(a)&&F.p.length===2&&!o.has(F.p[0]===a?F.p[1]:F.p[0])),tan=i=>{const t=TH[k];return-(p0[i][0]/AS)*Math.sin(t)+p0[i][1]*Math.cos(t)};
   mine.forEach((F,m)=>{const b=F.p[0]===a?F.p[1]:F.p[0],d=rad(a)+rad(b),s=used.get(a)||[];let g;if(!s.length){g=left(b,a)?Math.PI:0}else{const c=s[0]+Math.PI;g=c;for(const v of[0,.55,-.55,1.05,-1.05,1.5,-1.5,.3,-.3])if(s.every(z=>Math.abs(Math.atan2(Math.sin(c+v-z),Math.cos(c+v-z)))>=(s.length>4?.7:1.04))){g=c+v;break}}
    s.push(g);used.set(a,s);used.set(b,[g+Math.PI]);const w=o.get(a);o.set(b,[w[0]+Math.cos(g)*d,w[1]+Math.sin(g)*d]);o.set(F.f,[w[0]+Math.cos(g)*rad(a),w[1]+Math.sin(g)*rad(a)]);st.push(b)})}
  for(const F of Fs)if(!o.has(F.f)){const w=o.get(F.p[0]);o.set(F.f,[w[0],w[1]-.2])}
  let mx=0,my=0;for(const i of P){mx+=o.get(i)[0]/P.length;my+=o.get(i)[1]/P.length}for(const v of o.values()){v[0]-=mx;v[1]-=my}}else o.set(q[0],[0,0]);
 ofs.push(q.map(i=>o.get(i)))});
const X=new Float64Array(N),Y=new Float64Array(N);const place=k=>{const c=Math.cos(TH[k]),s=Math.sin(TH[k]),q=CL[k],o=ofs[k];for(let j=0;j<q.length;j++){const r=R[k]+o[j][1],t=o[j][0];X[q[j]]=r*c-t*s;Y[q[j]]=r*s+t*c}};for(let k=0;k<nc;k++)place(k);
// widen the crowded sectors, narrow the empty ones, keeping everyone's order around the circle
if(env.WARP){const B=360,h=new Float64Array(B),cut=env.CUT?+env.CUT/57.2958:0,tau=2*Math.PI,m=t=>((t-cut)%tau+tau)%tau;const c={};for(let k=0;k<nc;k++){const y=R[k]/PY/20|0;c[y]=(c[y]||0)+1}for(let k=0;k<nc;k++){const b=m(TH[k])/tau*B|0,y=R[k]/PY;h[b]+=1/Math.max(12,y)}
 const g=new Float64Array(B);let t=0;for(let b=0;b<B;b++){let s=0,w=0;for(let d=-6;d<=6;d++)if(b+d>=0&&b+d<B){s+=h[b+d]*(7-Math.abs(d));w+=7-Math.abs(d)}g[b]=s/w;t+=g[b]}const al=+env.WARP,cu=[0];for(let b=0;b<B;b++)cu.push(cu[b]+(1-al)/B+al*g[b]/t);for(let k=0;k<nc;k++){const x=m(TH[k])/tau*B,b=Math.min(B-1,x|0);TH[k]=cut+tau*(cu[b]+(cu[b+1]-cu[b])*(x-b))}for(let k=0;k<nc;k++)place(k)}
// clump tree
const cu=new Int32Array(nc).fill(-1),ck=Array.from({length:nc},()=>[]);for(let i=0;i<N;i++)if(inT(i)&&up[i]>=0&&ci[i]!==ci[up[i]]){cu[ci[i]]=ci[up[i]];ck[ci[up[i]]].push(ci[i])}
const sz=new Int32Array(nc).fill(1);{const o=[ci[J]];for(let i=0;i<o.length;i++)o.push(...ck[o[i]]);for(const k of o.reverse())if(cu[k]>=0)sz[cu[k]]+=sz[k]}
const sub=k=>{const o=[k];for(let i=0;i<o.length;i++)for(const c of ck[o[i]])o.push(c);return o};
// a clean start: pack the branches side by side by angle, each with an outline of how wide it is in every stretch of years
if(1){const BW=3,bin=k=>Math.round(AG[k]/BW),cnt={};for(let k=0;k<nc;k++)for(const i of CL[k])if(i<n){const b=bin(k);cnt[b]=(cnt[b]||0)+1}
 const top=new Float64Array(nc);{const o=[ci[J]];for(let i=0;i<o.length;i++)o.push(...ck[o[i]]);for(const k of o.reverse()){top[k]=Math.max(top[k],AG[k]);if(cu[k]>=0)top[cu[k]]=Math.max(top[cu[k]],top[k])}}
 const GP=+env.GP||24,CAP=+env.CAP||.12,half=k=>{let w=0;for(const o of ofs[k])w=Math.max(w,Math.abs(o[0]));return(w+GP/2)/Math.max(120,R[k])};
 const shift=(b,d)=>{b.x.forEach((v,k)=>b.x.set(k,v+d));for(const v of b.c.values()){v[0]+=d;v[1]+=d}};
 const cover=(A,q,l,r)=>{const v=A.c.get(q);if(v){v[0]=Math.min(v[0],l);v[1]=Math.max(v[1],r)}else A.c.set(q,[l,r])};
 const edge=(A,k,m)=>{const a=bin(k),b=bin(m),u=A.x.get(k),v=A.x.get(m),s=a<b?1:-1;for(let q=a+s;q!==b&&a!==b;q+=s){const t=u+(v-u)*(q-a)/(b-a);cover(A,q,t,t)}};
 const merge=(A,b)=>{b.x.forEach((v,k)=>A.x.set(k,v));for(const[q,v]of b.c)cover(A,q,v[0],v[1])};
 // put block b (hanging from k by its clump m) on one side of what is there: side 1 right, -1 left
 function beside(A,b,k,m,side,ref=A){let d=-1e9;for(const[q,v]of b.c){const w=ref.c.get(q);if(w)d=Math.max(d,side>0?w[1]-v[0]:v[1]-w[0])}const x0=A.x.get(k),xm=b.x.get(m);if(d<-1e8)d=side>0?x0-xm:xm-x0;
  const ka=bin(k),ma=bin(m),need0=d;let e=d;for(let q=Math.min(ka,ma)+1;q<Math.max(ka,ma);q++){const w=ref.c.get(q),t=(q-ka)/(ma-ka);if(w&&t>.12)e=Math.max(e,side>0?x0+(w[1]-x0)/t-xm:xm-(x0+(w[0]-x0)/t))}
  d=Math.min(e,need0+CAP);shift(b,side*d);merge(A,b);edge(A,k,m)}
 // side: where the line back toward the center leaves, 1 means everything else hanging down goes left of it
 function pack(k,side){const A={x:new Map([[k,0]]),c:new Map()},h=half(k);cover(A,bin(k),-h,h);const upK=[],dn=[];for(const m of ck[k]){const isUp=CL[k].some(i=>i<n&&up.some&&((up[i]>=0&&ci[up[i]]===m||[...CL[m]].some(f=>f>=n&&up[f]===i))&&CL[m].some(f=>f>=n&&famOf.get(f).c.includes(i))));if(isUp){const i=CL[k].find(i=>i<n&&CL[m].some(f=>f>=n&&famOf.get(f).c.includes(i)));upK.push([ofs[k][CL[k].indexOf(i)][0],m])}else dn.push(m)}
  upK.sort((a,b)=>a[0]-b[0]);const rise=dn.filter(m=>top[m]>AG[k]+4).sort((a,b)=>sz[a]-sz[b]),low=dn.filter(m=>!rise.includes(m)).sort((a,b)=>top[a]-top[b]||sz[a]-sz[b]);let s=side||1;const bal=()=>{if(side)return -side;s=-s;return s};
  if(side){}for(const m of low){const z=bal();const b=pack(m,0);beside(A,b,k,m,z)}
  if(upK.length){const base={x:new Map(A.x),c:new Map([...A.c].map(([q,v])=>[q,v.slice()]))};const nu=upK.length;upK.forEach(([t,m],j)=>{const only=nu===1,z=only?(side?-side:t<0?-1:1):j<nu/2?-1:1;const b=pack(m,only?(side||0):-z);
    if(only){ // straight above when that is free
     const d0=-b.x.get(m);let ok=true;for(const[q,v]of b.c){const w=A.c.get(q);if(w&&v[0]+d0<w[1]&&v[1]+d0>w[0])ok=false}if(ok){shift(b,d0);merge(A,b);edge(A,k,m)}else beside(A,b,k,m,z)}
    else beside(A,b,k,m,z,j===0||j===nu-1&&nu===2&&false?A:A)})}
  for(const m of rise)beside(A,pack(m,0),k,m,bal());
  return A}
 const A=pack(ci[J],0);let l=1e9,r=-1e9;for(const v of A.c.values()){l=Math.min(l,v[0]);r=Math.max(r,v[1])}console.log('width',(r-l).toFixed(2),'rad');const f=Math.min(+env.MAXF||1.3,6.1/(r-l));A.x.forEach((v,k)=>TH[k]=(v-l)*f+.09);for(let k=0;k<nc;k++)place(k)}

const gp=[];CL.forEach((q,k)=>q.forEach((i,j)=>{gp[i]=[k,...ofs[k][j]]}));
const o=[nc+' '+sl.length+' '+BW0];o.push(sl.join(' '));
CL.forEach((q,k)=>{const P=q.filter(i=>i<n);o.push([AG[k],TH[k],cu[k],P.length,...P.flatMap(i=>[i,gp[i][1],gp[i][2],anc.has(i)?1:0])].join(' '))});
const ed=[];for(let i=0;i<N;i++)if(inT(i)&&up[i]>=0&&ci[i]!==ci[up[i]]){const f=i>=n?i:up[i],c=i>=n?up[i]:i,F=famOf.get(f),hv=anc.has(c)&&F.p.some(x=>anc.has(x));ed.push([ci[f],gp[f][1],gp[f][2],ci[c],gp[c][1],gp[c][2],hv?1:0])}
o.push(ed.length);for(const e of ed)o.push(e.join(' '));fs.writeFileSync(OUT,o.join('\n')+'\n');
fs.writeFileSync(OUT+'.fam',JSON.stringify(gp.map(x=>x||null)));console.log('clumps',nc,'lines',ed.length,'outer',prof(Math.max(...AG)).toFixed(0),'oldest',Math.max(...AG).toFixed(0));
