import { newGame, tick } from '../src/engine/game'
import { act, newPlayer, describe } from '../src/sim/players'
import { walk } from '../src/engine/modules'
const s = newGame(1), p = newPlayer('careful','classic','spread',1); let last=s.at
while(s.t<24*820&&!s.over){ if(s.t%24===0||s.event||s.pause) act(s,p); tick(s); if(s.at!==last){last=s.at;if(s.at)p.arrived=s.t} if(s.t%(24*100)===0){console.log(s.t/24,describe(s)); console.log(' gh',s.mods.filter(m=>m.k==='greenhouse').map(m=>[m.x,m.y,m.build?'b'+m.build.done.toFixed(0):'',m.tend.toFixed(0),m.on,m.fault?.k].join(',')).join(' | '),'build',s.mods.filter(m=>m.build).map(m=>m.k+m.x+m.y+' '+m.build!.done.toFixed(0)+' dist'+walk(s,s.mods[0].id,m.id)).join(' '), 'food',JSON.stringify(s.flow.food), s.crew.map(c=>c.task.k).join())}}
