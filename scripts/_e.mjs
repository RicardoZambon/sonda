import fs from 'fs'
const ed=(f,...r)=>{let t=fs.readFileSync(f,'utf8');for(const [a,b] of r){if(typeof a==='string'?!t.includes(a):!a.test(t)){console.log('MISS',f,String(a).slice(0,70));continue}t=t.replace(a,b)}fs.writeFileSync(f,t)}
ed('src/sim/players.ts',["(plan(s, d, 'normal')?.fuel ?? 99) < s.res.fuel * 0.85 ?","(plan(s, d, 'normal')?.fuel ?? 99) <= s.res.fuel ?"],["? f : plan(s, id, 'eco') }","? f : plan(s, id, 'eco') }".replace('0.9','1')])
