import fs from 'fs';import {forceSimulation,forceLink,forceManyBody,forceCollide} from 'd3-force';import {hierarchy,tree as T} from 'd3-hierarchy';
const [,,LD='6',CH='-26',DM='900',OUT='lay.json']=process.argv;const D=JSON.parse(fs.readFileSync('d.json'));const P=D.P,F=D.F,n=P.length,N=n+F.length;
const adj=Array.from({length:N},()=>[]),links=[];
const par=P.map(()=>null);
F.forEach((f,i)=>{const k=n+i;for(const s of[f[1],f[2]])if(s!=null){adj[k].push([s,0]);adj[s].push([k,0]);links.push([s,k,0])}
 for(const[c,a,b]of f[3]){adj[k].push([c,-1]);adj[c].push([k,1]);links.push([k,c,1]);if(a==1||b==1){if(par[c]==null||(a==1&&b==1))par[c]=[a==1?f[1]:null,b==1?f[2]:null,k]}}});
const CT=JSON.parse(fs.readFileSync('center.json')),J=CT.center,gen=Array(N).fill(null),up=Array(N).fill(-1);
// direct ancestors
const AL=CT.also||[],anc=new Set(AL);{const q=[J,...AL];while(q.length){const u=q.pop();const p=par[u];if(p)for(const x of[p[0],p[1]])if(x!=null&&!anc.has(x)){anc.add(x);q.push(x)}}}
// spanning tree by BFS, generation 0 = the center
const kids=Array.from({length:N},()=>[]),order=[];
gen[J]=0;{const dep=Array(N).fill(0),take=(u,v,d)=>{gen[v]=u<n?(d==1?gen[u]+1:gen[u]):(d==-1?gen[u]-1:gen[u]);up[v]=u;kids[u].push(v);dep[v]=dep[u]+1};
 // direct ancestors first, each hanging from the child they are an ancestor through, so blood lines decide the branch and the generation
 {const q=[J];for(let h=0;h<q.length;h++){const u=q[h],p=par[u];if(!p)continue;const f=p[2];if(gen[f]==null){take(u,f,1)}for(const x of[p[0],p[1]])if(x!=null&&gen[x]==null){take(f,x,0);q.push(x)}}}
 // half brothers and sisters who share the middle, from the parent they have in common, with their own direct ancestors
 for(const h of AL){const p=par[h];if(!p||gen[h]!=null)continue;const f=p[2],s=[p[0],p[1]].find(x=>x!=null&&gen[x]!=null);if(s==null)continue;if(gen[f]==null)take(s,f,0);take(f,h,-1);
  const q=[h];for(let i=0;i<q.length;i++){const u=q[i],p=par[u];if(!p)continue;const f=p[2];if(gen[f]==null)take(u,f,1);for(const x of[p[0],p[1]])if(x!=null&&gen[x]==null){take(f,x,0);q.push(x)}}}
 // then everyone else, from the nearest person already placed
 const lv=[];for(let i=0;i<N;i++)if(gen[i]!=null)(lv[dep[i]]??=[]).push(i);for(let h=0;h<lv.length;h++)for(const u of lv[h]||[]){order.push(u);for(const[v,d]of adj[u])if(gen[v]==null){take(u,v,d);(lv[h+1]??=[]).push(v)}}
 const rank=new Map([[J,0]]);order.length=0;order.push(J);for(const u of order)order.push(...kids[u])}
const rootFam=par[J][2],dad=CT.father,mom=CT.mother;const gp=[dad,mom].flatMap(x=>x!=null&&par[x]?[par[x][0],par[x][1]]:[null,null]).map(x=>x??-9);
const br=Array(N).fill(4);for(const u of order){const g=gp.indexOf(u);br[u]=g>=0?g:(up[u]>=0?br[up[u]]:4)}
console.log('ancestors',anc.size,'gps',gp.map(g=>g<0?'none':P[g][1]+' '+P[g][2]),'connected people',order.filter(u=>u<n).length);
console.log('branches',[0,1,2,3,4].map(b=>order.filter(u=>u<n&&br[u]==b).length));
const gc={};order.filter(u=>u<n).forEach(u=>gc[gen[u]]=(gc[gen[u]]||0)+1);console.log(gc);
let bad=0;for(const[a,b,t]of links)if(gen[a]!=null){const fam=a>=n?a:b,p=a>=n?b:a;if(gen[p]!=gen[fam]-(t?1:0))bad++}console.log('inconsistent links',bad,'extra links',links.length-(order.length-1));
// order: keep four branches in sequence round the circle
const h=hierarchy(J,u=>kids[u].length?kids[u]:null);h.sum(()=>1);
// organic
T().size([2*Math.PI,1]).separation((a,b)=>(a.parent==b.parent?1:1.5)/Math.max(1,a.depth))(h);
const nodes=Array.from({length:N},(_,i)=>({i,x:0,y:0}));
h.each(d=>{const o=nodes[d.data];o.x=Math.cos(d.x)*d.depth*45;o.y=Math.sin(d.x)*d.depth*45});
const act=nodes.filter(o=>gen[o.i]!=null);const anc2=u=>u<n&&(anc.has(u)||u==J);
const L=links.filter(l=>gen[l[0]]!=null).map(l=>({source:l[0],target:l[1],tree:up[l[0]]==l[1]||up[l[1]]==l[0]}));
const byI=new Map(act.map(o=>[o.i,o]));
const sim=forceSimulation(act).force('l',forceLink(L).id(o=>o.i).distance(+LD).strength(l=>l.tree?1:.02).iterations(3))
 .force('c',forceManyBody().strength(o=>o.i<n?+CH:+CH*.5).distanceMax(+DM).theta(1)).force('k',forceCollide(o=>o.i<n?4.6:1.5).iterations(1)).alphaDecay(.02).velocityDecay(.35).stop();
const t=Date.now();for(let i=0;i<+(process.env.T??300);i++)sim.tick();console.log('sim',Date.now()-t,'ms');
fs.writeFileSync(OUT,JSON.stringify({n,gp,J,anc:[...anc],gen,up,br,links,pos:nodes.map(o=>[+o.x.toFixed(1),+o.y.toFixed(1)])}));
