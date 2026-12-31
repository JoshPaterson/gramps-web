# what the info box says for each estimated birth year, and dots moved into their range
import json,math
D=json.load(open('d.json'));P=D['P'];R=json.load(open('ranges.json'));old=json.load(open('old/years_before.json'));AN=json.load(open('anchor.json'))
new=list(old);show={};m=0
for k,(a,b) in R['r'].items():
    i=int(k);p=P[i]
    if p[0] in AN and k in R['about'] and R['about'][k][1]>=2 and abs(R['about'][k][0]-AN[p[0]])<1:show[p[0]]=AN[p[0]];continue
    lo,hi=math.floor(a+.3),math.ceil(b-.3);cap=min(p[5] or 2026,R['before'].get(k,2026))
    if hi-lo>=14:lo=lo//5*5;hi=-(-hi//5)*5
    hi=min(hi,cap);lo=min(lo,hi-2);show[p[0]]=[lo,hi]
    c=min(max(old[i],lo),hi);m+=abs(c-old[i])>.5;new[i]=round(c,1)
json.dump(show,open('ranges_show.json','w'));json.dump(new,open('years.json','w'))
w=sorted(v[1]-v[0] for v in show.values() if isinstance(v,list));print('shown',len(show),'recorded as about',len(show)-len(w),'dots moved into range',m,'range width p10,50,90,max',[w[int(len(w)*q)] for q in(.1,.5,.9)],w[-1])
