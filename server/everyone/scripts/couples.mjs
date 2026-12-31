// couples.txt: which people in each group of partners are drawn next to each other, the way index.html does it
import fs from 'fs';const E=JSON.parse(fs.readFileSync('lay.json')).links;
const f={},of={};for(const e of E)if(!e[2]){(f[e[1]]??=[]).push(e[0]);(of[e[0]]??=[]).push(e[1])}const seen=new Set(),r=[];
for(const p of Object.keys(of).map(Number).sort((a,b)=>of[b].length-of[a].length)){if(seen.has(p))continue;const st=[p];seen.add(p);while(st.length){const a=st.shift();for(const j of of[a]){if(seen.has('f'+j))continue;seen.add('f'+j);const b=f[j].find(x=>x!==a);if(b!==undefined&&!seen.has(b)){r.push([a,b]);seen.add(b);st.push(b)}}}}
fs.writeFileSync('couples.txt',r.length+'\n'+r.map(q=>q.join(' ')).join('\n')+'\n');console.log('couples',r.length);
