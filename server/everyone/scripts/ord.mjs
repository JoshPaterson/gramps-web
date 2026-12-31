import fs from 'fs';const CT=JSON.parse(fs.readFileSync('center.json'));const R=JSON.parse(fs.readFileSync('rows.json')).rows,g=JSON.parse(fs.readFileSync('b0.txt.fam'));
const s=[],c=[];g.forEach((q,i)=>{if(!q||!R[i])return;s[q[0]]=(s[q[0]]||0)+R[i][0];c[q[0]]=(c[q[0]]||0)+1});
fs.writeFileSync('ord.txt',[...s].map((v,i)=>c[i]?v/c[i]:0).join('\n')+'\n'+g[CT.father][0]+' '+g[CT.center][0]+'\n');console.log(s.length);
