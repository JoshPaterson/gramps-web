import fs from 'fs';const CT=JSON.parse(fs.readFileSync('center.json'));const L=JSON.parse(fs.readFileSync('lay.json'));const F=JSON.parse(fs.readFileSync('d.json')).F;const {n,gen,up,J}=L;const N=gen.length;
const kids=Array.from({length:N},()=>[]);up.forEach((u,i)=>{if(u>=0)kids[u].push(i)});
// left to right in the order the branches come round the circle of the branching view, starting where the fewest lines cross
const spr=L.pos,TAU=2*Math.PI,A0=spr.map(p=>Math.atan2(p[0]/1.25,-p[1])),hit=new Float64Array(360);up.forEach((u,i)=>{if(u<0)return;let a=A0[i],d=Math.atan2(Math.sin(A0[u]-a),Math.cos(A0[u]-a));if(d<0){a+=d;d=-d}for(let q=Math.ceil(a*57.29578);q<=(a+d)*57.29578;q++)hit[((q%360)+360)%360]++});
// it has to start between the father's side and the mother's side
let cut=0;{const F=kids[J].map(k=>kids[k]).flat(),sd=new Int8Array(N);F.slice(0).filter(x=>x===CT.father||x===CT.mother).forEach(r=>{const o=[r];for(const u of o){sd[u]=r===7?1:-1;o.push(...kids[u])}});const h=[new Float64Array(360),new Float64Array(360)];for(let i=0;i<n;i++)if(sd[i])h[sd[i]>0?0:1][((Math.round(A0[i]*57.29578)%360)+360)%360]++;
 const T=h.map(x=>x.reduce((a,b)=>a+b));let m=1e9;for(let q=0;q<360;q++){let a=0,b=0,w=1e9;for(let d=0;d<360;d++){a+=h[0][(q+d)%360];b+=h[1][(q+d)%360];w=Math.min(w,T[0]-a+b,a+T[1]-b)}let s=0;for(let d=-4;d<=4;d++)s+=hit[(q+d+360)%360];w+=s*.2;if(w<m){m=w;cut=q}}console.log('starts at',cut,'score',m,'lines there',hit[cut])}
const ang=A0.map(a=>(((a-cut/57.29578)%TAU)+TAU)%TAU),mean=new Float64Array(N),cnt=new Float64Array(N);{const o=[J];for(const u of o)o.push(...kids[u]);for(const u of o.reverse()){if(u<n){mean[u]+=ang[u];cnt[u]++}if(up[u]>=0){mean[up[u]]+=mean[u];cnt[up[u]]+=cnt[u]}}}
kids.forEach(k=>k.sort((a,b)=>mean[a]/(cnt[a]||1)-mean[b]/(cnt[b]||1)));
const YR=JSON.parse(fs.readFileSync('years.json')),BIN=+process.argv[2]||8;const yf=[...YR];for(let f=n;f<N;f++){const[,a,m,ch]=F[f-n];const p=[a,m].filter(x=>x!=null).map(x=>YR[x]),c=ch.map(q=>YR[q[0]]);yf[f]=p.length&&c.length?Math.max(...p)*.45+Math.min(...c)*.55:p.length?Math.max(...p)+12:c.length?Math.min(...c)-12:0}
const size=u=>{let c=0;const st=[u];while(st.length){const i=st.pop();if(i<n)c++;st.push(...kids[i])}return c};
const g=i=>Math.floor(yf[i]/BIN);
// fill the years between a block's people, so nothing slides in between them
const fill=b=>{const k=[...b.c.keys()].sort((x,y)=>x-y);for(let i=1;i<k.length;i++){const a=b.c.get(k[i-1]),z=b.c.get(k[i]);for(let q=k[i-1]+1;q<k[i];q++){const t=(q-k[i-1])/(k[i]-k[i-1]);b.c.set(q,[a[0]+(z[0]-a[0])*t,a[1]+(z[1]-a[1])*t])}}return b};
// block: {m:[[id,x]], c:Map gen->[l,r]}
const shift=(b,d)=>{b.m.forEach(q=>q[1]+=d);for(const v of b.c.values()){v[0]+=d;v[1]+=d}};
function join(bs,gap){if(!bs.length)return null;const a=bs[0];for(const b of bs.slice(1)){let d=-1e9;for(const[k,v]of b.c){const w=a.c.get(k);if(w)d=Math.max(d,w[1]+gap-v[0])}
 if(d<-1e8){let al=0,bl=0;for(const v of a.c.values())al=Math.max(al,v[1]);for(const v of b.c.values())bl=Math.min(bl,v[0]);d=al-bl-0}
 shift(b,d);for(const q of b.m)a.m.push(q);for(const[k,v]of b.c){const w=a.c.get(k);if(w){w[0]=Math.min(w[0],v[0]);w[1]=Math.max(w[1],v[1])}else a.c.set(k,v)}}return a}
const xo=(b,i)=>b.m.find(q=>q[0]==i)[1];
const one=i=>({m:[[i,0]],c:new Map([[g(i),[0,0]]])});
function P(i){const fs=kids[i];const me=one(i);const upF=fs.filter(f=>F[f-n][3].some(c=>c[0]==i)),dn=fs.filter(f=>!upF.includes(f));
 const h=upF.length?dn.filter(f=>fs.indexOf(f)<fs.indexOf(upF[0])).length:dn.length>>1;const bs=[...dn.slice(0,h).map(Fm),me,...dn.slice(h).map(Fm)];let b=join(bs,1);
 for(const f of upF){const q=Fm(f);const x=xo(b,i);// place above, centred if free, else nearest side
  let lo=1e9,hi=-1e9,need=[ -1e9, 1e9];const t=xo(q,f);let s0=x-t,ok=true;let r=-1e9,l=1e9;for(const[k,v]of q.c){const w=b.c.get(k);if(w){r=Math.max(r,w[1]+1-v[0]);l=Math.min(l,w[0]-1-v[1]);if(v[0]+s0<w[1]+1&&v[1]+s0>w[0]-1)ok=false}}
  const s=ok?s0:(Math.abs(r-s0)<Math.abs(l-s0)?r:l);shift(q,s);for(const z of q.m)b.m.push(z);for(const[k,v]of q.c){const w=b.c.get(k);if(w){w[0]=Math.min(w[0],v[0]);w[1]=Math.max(w[1],v[1])}else b.c.set(k,v)}}
 return fill(b)}
function Fm(f){const[,a,m,ch]=F[f-n];const K=kids[f];const cs=ch.map(c=>c[0]).filter(c=>K.includes(c));const sp=[a,m].filter(s=>s!=null&&K.includes(s));let b;
 if(sp.length==2){const s=K.filter(k=>sp.includes(k)),c=K.filter(k=>!sp.includes(k)),lg=k=>size(k)>100,at=k=>K.indexOf(k),A=c.filter(k=>lg(k)&&at(k)<at(s[0])),Z=c.filter(k=>lg(k)&&at(k)>at(s[1]));b=join([...A,s[0],...c.filter(k=>!A.includes(k)&&!Z.includes(k)),s[1],...Z].map(P),1)}else b=join(K.map(P),1);
 const xs=(b?b.m:[]).filter(q=>K.includes(q[0])).map(q=>q[1]);const x=xs.length?(Math.min(...xs)+Math.max(...xs))/2:0;if(!b)b={m:[],c:new Map()};b.m.push([f,x]);{const k=g(f),w=b.c.get(k);if(w){w[0]=Math.min(w[0],x);w[1]=Math.max(w[1],x)}else b.c.set(k,[x,x])}return fill(b)}
const b=P(J);
// The center and their own family sit in the nearest free place under the center's parents
{const pf=kids[J].find(f=>F[f-n][3].some(c=>c[0]==J)),S=new Set([J]),st=kids[J].filter(f=>f!==pf);while(st.length){const i=st.pop();S.add(i);st.push(...kids[i])}
 // brothers and sisters stay beside the center
 {const sb=F[pf-n][3].map(c=>c[0]).filter(i=>i!==J&&!kids[i].length),xs=b.m.filter(q=>S.has(q[0])).map(q=>q[1]),lo=Math.min(...xs);for(const q of b.m)if(sb.includes(q[0]))q[1]=lo-2*(sb.indexOf(q[0])+1);sb.forEach(i=>S.add(i))}
 const at=new Map(b.m),rowsOf=new Map();for(const[i,x]of b.m)if(!S.has(i)){const k=g(i);if(!rowsOf.has(k))rowsOf.set(k,[]);rowsOf.get(k).push(x)}
 const d0=at.get(pf)-at.get(J);let d=0;for(let t=0;t<4000;t++){const e=d0+(t%2?1:-1)*(t>>1)*.5;if([...S].every(i=>!(rowsOf.get(g(i))||[]).some(x=>Math.abs(x-at.get(i)-e)<1.5))){d=e;break}}
 for(const q of b.m)if(S.has(q[0]))q[1]+=d;console.log('center moved',d)}const pos=Array(N).fill(0).map(()=>[0,0]);const w=Math.max(...[...b.c.values()].map(v=>v[1]))-Math.min(...[...b.c.values()].map(v=>v[0]));console.log('width',w);
const x0=Math.min(...b.m.map(q=>q[1]));const V=w*.62/(Math.max(...YR)-Math.min(...YR));b.m.forEach(([i,x])=>pos[i]=[+(x-x0).toFixed(3),+((yf[i]-1750)*V).toFixed(3)]);
fs.writeFileSync('yearpos.json',JSON.stringify({pos,V,w}));L.yr=pos;fs.writeFileSync('yv.json',JSON.stringify(L));