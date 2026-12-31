import fs from 'fs';const L=JSON.parse(fs.readFileSync('lay.json')),{up,gen,n,J}=L;
// tree only: each link that is not the next step toward the center is a loop
const ch=up.map(()=>[]);up.forEach((u,i)=>{if(u>=0)ch[u].push(i)});const o=[J];for(const u of o)o.push(...ch[u]);
const w={};for(const u of[...o].reverse())w[u]=1+ch[u].reduce((s,c)=>s+w[c],0);
// the biggest sub-branches make the skeleton that is placed first
const units=o.slice(1).map(v=>({r:up[v],v:{[v]:[1,0]},core:w[v]>25}));
const isT=(a,b)=>up[a]===b||up[b]===a;
fs.writeFileSync('tcore.json',JSON.stringify({units,w,edges:o.slice(1).map(v=>[up[v],v]),cut:L.links.filter(([a,b])=>gen[a]!=null&&!isT(a,b)).map(l=>l.slice(0,2))}));
