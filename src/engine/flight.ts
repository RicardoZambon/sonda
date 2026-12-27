import { AU_KM, BODIES, STAR } from './bodies'
import { add, len, mul, needleEdge, posAU, sub, type Vec } from './orbits'
import type { Flight, Mode, State } from './types'
import { NEEDLE_DAYS } from './modules'

export const START_JD = 2466793.5 // 2041-10-01
export const jd = (s: { t: number }) => START_JD + s.t / 24
/** Acceleration in mm/s², top speed in km/s, fuel factor. Estimated values for a strong plasma drive. */
export const MODES: Record<Mode, { a: number; v: number; f: number }> = {
  eco: { a: 2, v: 38, f: 0.62 }, normal: { a: 5, v: 60, f: 1 }, fast: { a: 9, v: 85, f: 1.55 }, drift: { a: 0.4, v: 14, f: 0 },
}
/** Hours for a distance in AU: speed up, cruise, slow down. */
export function flightTime(au: number, a: number, v: number): { hours: number; ta: number; peak: number } {
  const km = au * AU_KM, acc = a / 1e6, tFull = v / acc
  if (acc * tFull * tFull >= km) { const ta = Math.sqrt(km / acc); return { hours: 2 * ta / 3600, ta: ta / 3600, peak: acc * ta } }
  return { hours: (tFull + km / v) / 3600, ta: tFull / 3600, peak: v }
}
/** Share of the way done after `h` of `total` hours. */
export function share(h: number, total: number, ta: number): number {
  if (h >= total) return 1
  const cruise = total - 2 * ta, d = ta * ta + ta * cruise
  if (h < ta) return h * h / 2 / d
  if (h < total - ta) return (ta * ta / 2 + ta * (h - ta)) / d
  return 1 - (total - h) ** 2 / 2 / d
}
export const massFactor = (s: State) => 0.6 + 0.028 * s.mods.length
export const EDGE = 'edge'
export interface Plan { dest: string; mode: Mode; hours: number; ta: number; fuel: number; au: number; minSun: number; maxSun: number; light: number; peak: number; from: From; edge?: Vec }
/** Where a flight begins: a body, or a free place that goes round the star. */
export type From = { id: string | null; pos: Vec; t: number }

/** A free ship goes round the star like any body at that distance. */
function drift(p: Vec, sys: string, days: number): Vec {
  const r = Math.max(len(p), 0.01), a = 2 * Math.PI * days / (365.25 * Math.sqrt(r ** 3 / STAR[sys].mass)), c = Math.cos(a), n = Math.sin(a)
  return [p[0] * c - p[1] * n, p[0] * n + p[1] * c, p[2]]
}
const free = (sys: string, f: From, t: number): Vec => f.id ? posAU(f.id, jd({ t })) : drift(f.pos, sys, (t - f.t) / 24)
/** The first moment when the ship can be where the target is. Without thrust the ship would stay on the orbit of its start, so only the difference between the two orbits must be flown. */
export function meet(sys: string, from: From, target: (t: number) => Vec, a: number, v: number) {
  const gap = (h: number) => Math.max(len(sub(target(from.t + h), free(sys, from, from.t + h))), 1e-6)
  const late = (h: number) => flightTime(gap(h), a, v).hours - h
  const step = Math.max(1, late(0) / 40)
  let lo = 0, hi = step
  while (late(hi) > 0 && hi < 5e6) { lo = hi; hi += step }
  for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (late(m) > 0) lo = m; else hi = m }
  return { ...flightTime(gap(hi), a, v), au: gap(hi) }
}
const targetOf = (sys: string, dest: string, edge: Vec | undefined, t0: number) => (t: number): Vec => edge ? drift(edge, sys, (t - t0) / 24) : posAU(dest, jd({ t }))
/** The place on the way: the start orbit changes smoothly into the target orbit, with the right speed at both ends. */
export function wayPoint(sys: string, from: From, dest: string, edge: Vec | undefined, part: number, t: number): Vec {
  const a = free(sys, from, t), b = targetOf(sys, dest, edge, from.t)(t)
  // The way bends round the star instead of going through it. The bend grows with the angle between the two ends, so a short hop stays straight.
  const la = len(a) || 1, lb = len(b) || 1, turn = len(sub(mul(a, 1 / la), mul(b, 1 / lb))) / 2
  const p = add(mul(a, 1 - part), mul(b, part)), r = len(p), keep = 0.5 * Math.min(la, lb) * turn
  return r > 1e-9 ? mul(p, Math.sqrt(r * r + keep * keep * 4 * part * (1 - part)) / r) : p
}
export function plan(s: State, dest: string, mode: Mode): Plan | null {
  if (dest === s.at && !s.flight) return null
  const m = MODES[mode], from: From = { id: s.flight ? null : s.at, pos: s.pos, t: s.t }
  let edge: Vec | undefined
  if (dest === EDGE) {
    const e = needleEdge(s.sys) * 1.01, d = len(s.pos) || 1
    if (d >= e) return null
    edge = mul(s.pos, e / d)
  } else if (BODIES[dest]?.sys !== s.sys) return null
  const r = meet(s.sys, from, targetOf(s.sys, dest, edge, s.t), m.a, m.v)
  let minSun = Infinity, maxSun = 0
  for (let k = 0; k <= 16; k++) { const h = r.hours * k / 16, d = len(wayPoint(s.sys, from, dest, edge, share(h, r.hours, r.ta), s.t + h)); minSun = Math.min(minSun, d); maxSun = Math.max(maxSun, d) }
  const end = len(wayPoint(s.sys, from, dest, edge, 1, s.t + r.hours))
  return { dest, mode, from, edge, hours: r.hours, ta: r.ta, peak: r.peak, au: r.au, fuel: mode === 'drift' ? 0 : Math.max(0.5, Math.ceil(r.peak * m.f * massFactor(s) * 10) / 10), minSun, maxSun, light: STAR[s.sys].lum / end ** 2 }
}
export const shipPos = (f: Flight, t: number): Vec => f.kind === 'needle' ? f.from.pos : wayPoint(f.sys, f.from, f.dest, f.edge, share(f.prog, f.total, f.ta), t)
export const starDistance = (a: string, b: string) => len(sub(STAR[a].p as Vec, STAR[b].p as Vec))
export const needleHelium = (ly: number) => Math.ceil(ly * 1.2)
export const needleHours = (ly: number) => ly * NEEDLE_DAYS * 24
/** One-way signal delay to Earth in minutes, inside the Solar System. */
export const signalDelay = (s: State) => s.sys !== 'sol' ? null : len(sub(s.pos, posAU('earth', jd(s)))) * 8.3168
