import { AU_KM, BODIES, STAR } from './bodies'
import { len, mul, needleEdge, posAU, sub, type Vec } from './orbits'
import type { Flight, Mode, State } from './types'
import { NEEDLE_DAYS } from './modules'
import { talent } from './village'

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
export interface Plan { dest: string; mode: Mode; hours: number; ta: number; fuel: number; au: number; minSun: number; maxSun: number; light: number; peak: number; from: From; edge?: Vec; push: boolean }
/** Where a flight begins: a body, or a free place that goes round the star. */
type Start = { id: string | null; pos: Vec; t: number }
/** `turn` is the angle flown round the star, `to` the arrival, `spin` how fast the two orbits turn against each other. */
export type From = Start & { to: number; turn: number; spin: number }

/** A free ship goes round the star like any body at that distance. */
function drift(p: Vec, sys: string, days: number): Vec {
  const r = Math.max(len(p), 0.01), a = 2 * Math.PI * days / (365.25 * Math.sqrt(r ** 3 / STAR[sys].mass)), c = Math.cos(a), n = Math.sin(a)
  return [p[0] * c - p[1] * n, p[0] * n + p[1] * c, p[2]]
}
const free = (sys: string, f: Start, t: number): Vec => f.id ? posAU(f.id, jd({ t })) : drift(f.pos, sys, (t - f.t) / 24)
/** The first moment when the ship can be where the target is. Without thrust the ship would stay on the orbit of its start, so only the difference between the two orbits must be flown. */
export function meet(sys: string, from: Start, target: (t: number) => Vec, a: number, v: number) {
  const gap = (h: number) => Math.max(len(sub(target(from.t + h), free(sys, from, from.t + h))), 1e-6)
  const late = (h: number) => flightTime(gap(h), a, v).hours - h
  const step = Math.max(1, late(0) / 40)
  let lo = 0, hi = step
  while (late(hi) > 0 && hi < 5e6) { lo = hi; hi += step }
  for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (late(m) > 0) lo = m; else hi = m }
  return { ...flightTime(gap(hi), a, v), au: gap(hi) }
}
const targetOf = (sys: string, dest: string, edge: Vec | undefined, t0: number) => (t: number): Vec => edge ? drift(edge, sys, (t - t0) / 24) : posAU(dest, jd({ t }))
const angle = (p: Vec) => Math.atan2(p[1], p[0])
const wrap = (x: number) => x - 2 * Math.PI * Math.round(x / 2 / Math.PI)
/** Fixes the side on which the flight goes round the star: the short one at the planned arrival. Then it walks back in time to learn how fast the two ends turn against each other. */
export function aim(sys: string, from: From, dest: string, edge: Vec | undefined, hours: number): From {
  const to = from.t + hours, target = targetOf(sys, dest, edge, from.t), raw = (t: number) => angle(target(t)) - angle(free(sys, from, t))
  const turn = wrap(raw(to)), n = Math.max(2, Math.ceil(hours / 120))
  let back = turn
  for (let k = 1; k <= n; k++) back += wrap(raw(to - hours * k / n) - back)
  return { ...from, to, turn, spin: (turn - back) / hours }
}
/** The place on the way: the start orbit changes smoothly into the target orbit, with the right speed at both ends. Angle and distance change apart from each other, so the way goes round the star and never jumps from side to side. */
export function wayPoint(sys: string, from: From, dest: string, edge: Vec | undefined, part: number, t: number): Vec {
  const a = free(sys, from, t), b = targetOf(sys, dest, edge, from.t)(t), la = len(a) || 1e-9, lb = len(b) || 1e-9
  const raw = wrap(angle(b) - angle(a)), about = from.turn + from.spin * (t - from.to), turn = raw + 2 * Math.PI * Math.round((about - raw) / 2 / Math.PI)
  // On a flight to the far side the way cuts a part of the corner and comes nearer to the star.
  const dip = 0.4 * (1 - Math.cos(from.turn)) / 2, line = la + (lb - la) * part, r = line * (1 - dip * 4 * part * (1 - part))
  // The angle follows a spiral: fast near the star, slow far out.
  const w = Math.abs(lb / la - 1) < 0.01 ? part : Math.log(line / la) / Math.log(lb / la)
  const at = angle(a) + turn * w, up = Math.asin(a[2] / la) * (1 - part) + Math.asin(b[2] / lb) * part
  return [r * Math.cos(up) * Math.cos(at), r * Math.cos(up) * Math.sin(at), r * Math.sin(up)]
}
/** Jupiter throws a ship outward, as it did with real probes. The size of the gain is chosen for the game. */
export const PUSH = { v: 1.35, f: 0.7 }
const pushed = (s: State, start: Start, dest: string) => !!start.id && (start.id === 'jupiter' || BODIES[start.id].parent === 'jupiter') && (dest === EDGE || len(posAU(dest, jd(s))) > 6.5)
export function plan(s: State, dest: string, mode: Mode): Plan | null {
  if (dest === s.at && !s.flight) return null
  const start: From = { id: s.flight ? null : s.at, pos: s.pos, t: s.t, to: s.t, turn: 0, spin: 0 }, push = pushed(s, start, dest), base = MODES[mode], m = push ? { a: base.a, v: base.v * PUSH.v, f: base.f / PUSH.v * PUSH.f } : base
  let edge: Vec | undefined
  if (dest === EDGE) {
    const e = needleEdge(s.sys) * 1.01, d = len(s.pos) || 1
    if (d >= e) return null
    edge = mul(s.pos, e / d)
  } else if (BODIES[dest]?.sys !== s.sys) return null
  const r = meet(s.sys, start, targetOf(s.sys, dest, edge, s.t), m.a, m.v), from = aim(s.sys, start, dest, edge, r.hours)
  let minSun = Infinity, maxSun = 0
  for (let k = 0; k <= 16; k++) { const h = r.hours * k / 16, d = len(wayPoint(s.sys, from, dest, edge, share(h, r.hours, r.ta), s.t + h)); minSun = Math.min(minSun, d); maxSun = Math.max(maxSun, d) }
  const end = len(wayPoint(s.sys, from, dest, edge, 1, s.t + r.hours))
  return { push, dest, mode, from, edge, hours: r.hours, ta: r.ta, peak: r.peak, au: r.au, fuel: mode === 'drift' ? 0 : Math.max(0.5, Math.ceil(r.peak * m.f * massFactor(s) * (talent(s, 'gentle') ? 0.88 : 1) * 10) / 10), minSun, maxSun, light: STAR[s.sys].lum / end ** 2 }
}
export const shipPos = (f: Flight, t: number): Vec => f.kind === 'needle' ? f.from.pos : wayPoint(f.sys, f.from, f.dest, f.edge, share(f.prog, f.total, f.ta), t)
export const starDistance = (a: string, b: string) => len(sub(STAR[a].p as Vec, STAR[b].p as Vec))
export const needleHelium = (ly: number) => Math.ceil(ly * 1.2)
export const needleHours = (ly: number) => ly * NEEDLE_DAYS * 24
/** One-way signal delay to Earth in minutes, inside the Solar System. */
export const signalDelay = (s: State) => s.sys !== 'sol' ? null : len(sub(s.pos, posAU('earth', jd(s)))) * 8.3168
