import { BODIES } from './bodies'
import { alive, change, halt, log } from './core'
import { count, ready, SPEC, TECH } from './modules'
import { len } from './orbits'
import { chained } from './skies'
import type { Kind, State } from './types'

/** `way` marks a stop on the way out. It is an idea, not a duty: a later stop passes over it. */
export interface Goal { id: string; way?: boolean; done: (s: State) => boolean; know: number; gift?: Partial<Record<'parts' | 'metals' | 'food' | 'water' | 'fuel', number>>; part: 0 | 1 | 2 }
const group = (s: State, g: string) => s.visited.some((b) => BODIES[b].group === g)
export const GOALS: Goal[] = [
  { id: 'moon', part: 0, know: 4, done: (s) => s.visited.includes('moon') },
  { id: 'bay', part: 0, know: 2, gift: { metals: 24, parts: 10 }, done: (s) => count(s, 'probes') > 0 },
  { id: 'probe', part: 0, know: 4, done: (s) => Object.values(s.sites).some((l) => l.some((x) => x.cert >= 0.5)) },
  { id: 'mine', part: 0, know: 4, gift: { metals: 20, parts: 8, fuel: 20 }, done: (s) => s.stats.mined >= 20 },
  { id: 'medbay', part: 1, know: 4, done: (s) => count(s, 'medbay') > 0 },
  { id: 'mars', way: true, part: 1, know: 12, gift: { food: 150, parts: 10 }, done: (s) => group(s, 'mars') },
  { id: 'lab', part: 1, know: 6, done: (s) => count(s, 'lab') > 0 },
  { id: 'reactor', part: 1, know: 8, done: (s) => ready(s, 'reactor').length > 0 },
  { id: 'belt', way: true, part: 1, know: 14, done: (s) => group(s, 'belt') },
  { id: 'jupiter', way: true, part: 1, know: 20, done: (s) => group(s, 'jupiter') },
  { id: 'saturn', way: true, part: 1, know: 25, done: (s) => group(s, 'saturn') },
  { id: 'needle', part: 2, know: 10, done: (s) => count(s, 'needle') > 0 },
  { id: 'edge', way: true, part: 2, know: 20, done: (s) => s.sys !== 'sol' || len(s.pos) >= 19.5 },
  { id: 'star', part: 2, know: 40, done: (s) => s.stats.jumps > 0 && s.sys !== 'sol' && !(s.flight?.kind === 'needle') },
  { id: 'world', part: 2, know: 40, done: (s) => s.sys !== 'sol' && !!s.at && BODIES[s.at]?.kind === 'planet' },
  { id: 'page', part: 2, know: 20, done: (s) => s.pages.length > 0 },
  { id: 'light', part: 2, know: 20, done: (s) => s.lights.length > 0 },
  { id: 'chain', part: 2, know: 40, done: (s) => chained(s) >= 2 },
  { id: 'harbour', part: 2, know: 60, done: (s) => !!s.harbour },
  { id: 'atlas', part: 2, know: 60, done: (s) => s.pages.length >= 8 },
]
export const reached = (s: State, id: string) => s.goalsDone.some((g) => g.id === id)
/** The first goal that is still open. Stops that the ship has left behind do not count. */
export const nextGoal = (s: State) => { const i = GOALS.findIndex((g, i) => !reached(s, g.id) && !(g.way && GOALS.some((q, j) => j > i && (q.way || q.part === 2) && reached(s, q.id)))); return i < 0 ? GOALS.length : i }
/** Says once what new knowledge makes possible. */
export function learnStep(s: State) {
  const had = s.flags.known ?? s.knowledge; s.flags.known = s.knowledge; if (had >= s.knowledge) return
  for (const k in SPEC) { const n = SPEC[k as Kind].know; if (n > had && n <= s.knowledge) log(s, 'unlocked', { mod: '@mod.' + k }, 1) }
  for (const k in TECH) { const n = TECH[k as keyof typeof TECH]; if (n > had && n <= s.knowledge) log(s, 'learned', { tech: '@tech.' + k }, 1) }
}
/** Goals may be reached in any order, so no route is the only right one. */
export function goalStep(s: State) {
  const g = GOALS.find((g) => !reached(s, g.id) && g.done(s))
  if (!g) return
  s.goalsDone.push({ id: g.id, t: s.t }); s.knowledge += g.know; s.goal = nextGoal(s)
  for (const r in g.gift ?? {}) change(s, r as 'parts', 'gift', g.gift![r as 'parts']!)
  for (const p of alive(s)) p.boost += 5
  log(s, 'goal', { goal: '@goal.' + g.id }, 1); halt(s, 'goal:' + g.id)
  if (g.id === 'world') s.won = s.t
}
