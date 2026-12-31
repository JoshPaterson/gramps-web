// the Families view's own tree: every marriage stays joined; where that makes a loop, a parent-child line is left out instead
import fs from 'fs';const L=JSON.parse(fs.readFileSync('lay.json')),D=JSON.parse(fs.readFileSync('d.json')),C=JSON.parse(fs.readFileSync('tcore.json')),n=L.n,up=L.up.slice();
const A=new Set(L.anc);A.add(L.J);const lk=(a,b)=>up[a]===b||up[b]===a;const cuts=[],left=[],adds=[];
const nm=i=>i<n?D.P[i].slice(1,3).join(' ')+' '+(D.P[i][4]||''):'F'+(i-n);
const flip=(q,to)=>{let prev=to,c=q;while(true){const nx=up[c];up[c]=prev;if(nx<0||c===flip.end)break;prev=c;c=nx}};
D.F.forEach((f,j)=>{const F=n+j;if(L.gen[F]===null)return;for(const q of[f[1],f[2]]){if(q==null||lk(q,F))continue;
  const chain=x=>{const o=[x];while(up[x]>=0){x=up[x];o.push(x)}return o};const a=chain(q),b=chain(F),sb=new Set(b),m=a.find(x=>sb.has(x));
  const side=(c)=>{const o=[];for(let i=0;c[i]!==m;i++){const x=c[i],u=up[x],fam=x>=n?x:u,per=x>=n?u:x,child=D.F[fam-n][3].some(z=>z[0]===per);if(child)o.push({x,i,fam,per,heavy:A.has(per)&&D.F[fam-n][3].some(z=>z[0]===per)&&[D.F[fam-n][1],D.F[fam-n][2]].some(z=>A.has(z))})}return o};
  const s=[...side(a).map(z=>({...z,s:0})),...side(b).map(z=>({...z,s:1}))];if(!s.length){left.push([nm(q),F-n]);continue}
  s.sort((x,y)=>x.heavy-y.heavy||x.i-y.i);const c=s[0];const start=c.s?F:q,to=c.s?q:F;
  // hang the cut-off part from the marriage: turn round the links from the start up to the cut
  let prev=to,x=start;for(;;){const nx=up[x];up[x]=prev;if(x===c.x)break;prev=x;x=nx}
  cuts.push([nm(q),'cut',nm(c.per),'steps',c.i,c.heavy?'HEAVY':'']);adds.push([q,F])}});
// check: one tree, everyone still reaches the center
let bad=0;for(let i=0;i<up.length;i++){if(L.gen[i]===null)continue;let x=i,k=0;while(up[x]>=0&&k++<900)x=up[x];if(x!==L.J)bad++}
console.log('joined',adds.length,'not possible',left.length,'unreachable',bad);console.log(cuts.filter(c=>c[4]>0||c[5]).map(c=>c.join(' ')).join('\n'));console.log(left);
const E=[];up.forEach((u,i)=>{if(u>=0)E.push([i,u])});fs.writeFileSync('layf.json',JSON.stringify({...L,up}));fs.writeFileSync('tcoref.json',JSON.stringify({...C,edges:E,cut:[]}));
let split=0;D.F.forEach((f,j)=>{const F=n+j;if(L.gen[F]!==null)for(const q of[f[1],f[2]])if(q!=null&&!lk(q,F))split++});console.log('partners still split',split,'edges',C.edges.length,E.length);
