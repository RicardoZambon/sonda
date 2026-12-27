// Usage: npm run sim [-- runs years]   or   npm run sim -- watch style route seed
import { jumpError, newGame, tick } from '../engine/game'
import type { Level, State } from '../engine/types'
import { GOALS } from '../engine/goals'
import { act, describe, newPlayer, ROUTES, type Player, type Style } from './players'

const args = process.argv.slice(2)
export interface Run { s: State; p: Player; err: string | null; helium: number; dose: number }
export function play(style: Style, route: string, layout: Player['layout'], seed: number, level: Level, years: number, watch = 0): Run {
  const s = newGame(seed, level), p = newPlayer(style, route, layout, seed), end = years * 365 * 24
  let lastAt = s.at, trace: string[] = [], helium = 0
  while (s.t < end && !s.over) {
    if (s.t % 24 === 0 || s.event || s.pause) act(s, p)
    tick(s)
    if (s.sys === 'sol') helium = s.res.helium
    if (s.at !== lastAt) { lastAt = s.at; if (s.at) p.arrived = s.t }
    if (watch < 0 && s.t % 1200 === 0) { trace.push(String(Math.round(s.t / 24)).padStart(5) + (s.flight ? ' fly ' + s.flight.mode + ' ' : ' at ') + describe(s) + ' ch ' + (s.mods.find((m) => m.k === 'needle')?.charge ?? 0).toFixed(0) + ' err ' + jumpError(s, 'proxima') + ' leg ' + p.leg + ' building ' + s.mods.filter((m) => m.build).map((m) => m.k + m.build!.done.toFixed(0))); if (trace.length > 8) trace.shift() }
    if (watch > 0 && s.t % (24 * watch) === 0) console.log(String(Math.round(s.t / 24)).padStart(5), describe(s))
  }
  if (watch < 0 && (s.over || !s.won)) console.log(`seed ${seed} ${s.over?.cause ?? 'no star'}\n` + trace.join('\n'))
  const dose = s.crew.length ? Math.max(...s.crew.map((c) => c.dose)) : 0
  for (const v of [...Object.values(s.res), s.battery, s.co2]) if (!Number.isFinite(v) || v < 0) return { s, p, err: 'bad number', helium, dose }
  return { s, p, err: null, helium, dose }
}
if (args[0] === 'why') for (let i = 1; i <= Number(args[5] ?? 6); i++) play(args[1] as Style, args[2], (args[4] ?? 'near') as Player['layout'], i, 'normal', Number(args[3] ?? 11), -1)
else if (args[0] === 'watch') {
  const { s } = play(args[1] as Style, args[2] ?? 'classic', 'near', Number(args[3] ?? 1), (args[4] ?? 'normal') as Level, Number(args[5] ?? 8), Number(args[6] ?? 60))
  console.log(s.over, s.goalsDone.map((g) => g.id + '@' + Math.round(g.t / 24)).join(' '), s.stats)
  console.log(s.crew.filter((c) => c.died).map((c) => c.name + ' ' + c.died!.cause + ' day ' + Math.round(c.died!.t / 24)))
} else {
  const only = args.find((a) => a.startsWith('only='))?.slice(5)
  const runs = Number(args[0] ?? 12), years = Number(args[1] ?? 10), out: string[] = []
  const [part, of] = (args.find((a) => a.includes('/')) ?? '0/1').split('/').map(Number); let nth = 0
  const row = (name: string, make: () => ReturnType<typeof play>[]) => {
    if (only && !name.includes(only)) return
    if (nth++ % of !== part) return
    const list = make()
    const n = list.length, won = list.filter((r) => r.s.won), avg = (f: (r: State) => number) => list.reduce((a, r) => a + f(r.s), 0) / n, causes: Record<string, number> = {}
    for (const { s } of list) for (const c of s.crew) if (c.died) causes[c.died.cause] = (causes[c.died.cause] ?? 0) + 1
    out.push(`| ${name} | ${n} | ${Math.round(100 * list.filter((r) => !r.s.over).length / n)}% | ${avg((s) => s.stats.lost).toFixed(1)} | ${avg((s) => s.goalsDone.length).toFixed(1)} | ${Math.round(100 * list.filter((r) => r.s.won).length / n)}% | ${won.length ? (won.reduce((a, r) => a + r.s.won!, 0) / won.length / 8760).toFixed(1) : '-'} | ${won.length ? (won.reduce((a, r) => a + r.helium, 0) / won.length).toFixed(0) : '-'} | ${Math.round(list.reduce((a, r) => a + r.dose, 0) / n)} | ${avg((s) => s.stats.mined).toFixed(0)} | ${avg((s) => s.pages.length).toFixed(1)} | ${(list.reduce((a, r) => a + r.p.calledHelp, 0) / n).toFixed(1)} | ${Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || '-'} |`)
    const e = list.find((r) => r.err); if (e) out.push('ERROR ' + e.err)
  }
  if (part === 0) out.push(`| Player | Runs | Ship alive | Deaths | Goals of ${GOALS.length} | Reached a new world | Year of it | Helium left then | Largest dose, mSv | Metals and ice mined | Atlas pages | Help calls | Causes of death |`, '|---|---|---|---|---|---|---|---|---|---|---|---|---|')
  const seeds = Array.from({ length: runs }, (_, i) => i + 1)
  for (const lv of ['calm', 'normal', 'hard'] as Level[]) for (const st of ['careful', 'greedy', 'careless', 'idle'] as Style[]) row(`${st}, ${lv}`, () => seeds.map((i) => play(st, 'classic', 'near', i, lv, st === 'idle' ? Math.min(3, years) : years)))
  for (const r of Object.keys(ROUTES)) if (r !== 'classic') row(`careful, route ${r}`, () => seeds.map((i) => play('careful', r, 'near', i, 'normal', years)))
  for (const r of Object.keys(ROUTES)) if (r !== 'classic') row(`careful, hard, route ${r}`, () => seeds.map((i) => play('careful', r, 'near', i, 'hard', years)))
  for (const l of ['spread', 'random'] as const) row(`careful, layout ${l}`, () => seeds.map((i) => play('careful', 'classic', l, i, 'normal', years)))
  console.log(out.join('\n'))
}
