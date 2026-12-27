import type { Level, Log, Person, Res, State } from './types'
import { capacity } from './modules'
import { rand } from './rng'

export const LEVEL: Record<Level, { fail: number; harm: number; event: number }> = {
  calm: { fail: 0.5, harm: 0.55, event: 0.7 }, normal: { fail: 1, harm: 1, event: 1 }, hard: { fail: 1.5, harm: 1.4, event: 1.3 },
}
export const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v))
/** Change a stock and note the cause. Returns the change that really happened. */
export function change(s: State, r: Res, cause: string, amount: number): number {
  const before = s.res[r], cap = capacity(s)[r]
  s.res[r] = amount > 0 ? Math.max(before, Math.min(cap, before + amount)) : Math.max(0, before + amount)
  const d = s.res[r] - before
  if (d) { const f = (s.flow[r] ??= {}); f[cause] = (f[cause] ?? 0) + d * 24 / s.flowT }
  return d
}
export function decayFlow(s: State) {
  s.flowT = Math.min(72, s.flowT + 1)
  const k = 1 - 1 / s.flowT
  for (const r in s.flow) for (const c in s.flow[r]) { const v = s.flow[r][c] * k; if (Math.abs(v) < 1e-4) delete s.flow[r][c]; else s.flow[r][c] = v }
}
/** Net change per day at the present rate, without single deliveries. */
export function net(s: State, r: Res): number {
  let n = 0
  for (const c in s.flow[r] ?? {}) if (!ONCE.has(c)) n += s.flow[r][c]
  return n
}
const ONCE = new Set(['gift', 'build', 'depart', 'probe', 'event', 'needle', 'breach', 'scrap', 'light'])
export const daysLeft = (s: State, r: Res) => { const n = net(s, r); return n < -1e-3 ? s.res[r] / -n : Infinity }
export function log(s: State, k: string, p: Log['p'] = {}, lv: Log['lv'] = 0) {
  s.log.push({ t: s.t, k, p, lv })
  if (s.log.length > 240) s.log.splice(0, 40)
}
export function halt(s: State, why: string) { s.pause ??= why }
export const alive = (s: State) => s.crew.filter((p) => p.alive)
export const who = (p: Person) => ({ who: p.name, g: p.g })
export const tieKey = (a: number, b: number) => a < b ? `${a}:${b}` : `${b}:${a}`
export const tie = (s: State, a: number, b: number) => s.ties[tieKey(a, b)] ?? 0
export function bond(s: State, a: number, b: number, d: number) { if (a !== b) s.ties[tieKey(a, b)] = clamp((s.ties[tieKey(a, b)] ?? 0) + d, -100, 100) }
export const chance = (s: State, p: number) => rand(s) < p
export function hurt(s: State, p: Person, k: 'injury' | 'illness' | 'radiation', sev: number) {
  const c = p.conds.find((c) => c.k === k)
  if (c) c.sev = clamp(c.sev + sev * 0.7); else p.conds.push({ k, sev: clamp(sev), seen: false })
}
export const worst = (p: Person) => p.conds.reduce((m, c) => Math.max(m, c.sev), 0)
export const hour = (s: State) => s.t % 24
