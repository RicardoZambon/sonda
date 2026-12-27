import { BODIES } from './bodies'
import { alive, bond, chance, change, hurt, log, tie, who, worst, halt, hour } from './core'
import { bedOf, hasTech, makePerson, POOL_SIZE } from './crew'
import { BEDS, count, has, mod, ready } from './modules'
import { between, pick, rand } from './rng'
import type { GameEvent, Person, Skill, State } from './types'

type P = Record<string, string | number>
export interface Choice { k: string; can?: (s: State, e: GameEvent) => boolean; run: (s: State, e: GameEvent) => string | void }
export interface EventSpec { id: string; w: number; gap: number; when: (s: State) => Partial<GameEvent> | null; choices: Choice[] }

export const best = (s: State, k: Skill, not: number[] = []): Person | undefined =>
  alive(s).filter((p) => !not.includes(p.id) && !p.critical && worst(p) < 45).sort((a, b) => b.skills[k] - a.skills[k])[0]
const P0 = (s: State, e: GameEvent) => s.crew.find((p) => p.id === e.who[0])!
const all = (s: State, d: number) => { for (const p of alive(s)) p.boost += d }
const ANY = (s: State) => ({ who: alive(s).length ? [pick(s, alive(s)).id] : [] })
const delay = (s: State, h: number) => { if (s.flight) s.flight.delay += h }
export function join(s: State, sev: number): Person | null {
  const i = Array.from({ length: POOL_SIZE }, (_, i) => i).find((i) => !s.crew.some((p) => p.look === i))
  if (i === undefined) return null
  const p = makePerson(s, i, (s.mods.find((m) => m.k === 'airlock' && !m.build) ?? s.mods[0]).id)
  p.mood = 55; p.boost = 12; p.fatigue = 70; if (sev) hurt(s, p, 'injury', sev)
  s.crew.push(p); s.stats.rescued++
  log(s, 'joined', { ...who(p), job: '@skill.' + p.job }, 1)
  return p
}

export const EVENTS: EventSpec[] = [
  { id: 'adrift', w: 0, gap: 0, when: () => null, choices: [
    { k: 'line', can: (s, e) => !!best(s, 'eva', e.who), run: (s, e) => {
      const r = best(s, 'eva', e.who)!, p = P0(s, e); bond(s, r.id, p.id, 25); e.who = [p.id, r.id]
      if (chance(s, 0.6 + r.skills.eva * 0.05)) { p.boost += 6; r.boost += 8; r.skills.eva += 0.3; return 'good' }
      hurt(s, p, 'injury', 38); hurt(s, r, 'injury', 22); return 'bad'
    } },
    { k: 'ship', can: (s) => s.res.fuel >= 6, run: (s, e) => { change(s, 'fuel', 'event', -6); delay(s, 12); hurt(s, P0(s, e), 'injury', 12); all(s, 3); return 'ok' } },
    { k: 'probe', can: (s) => ready(s, 'probes').length > 0 && s.res.parts >= 4, run: (s, e) => { change(s, 'parts', 'event', -4); P0(s, e).boost += 5; all(s, 3); s.knowledge += 2; return 'ok' } },
    { k: 'wait', run: (s, e) => { hurt(s, P0(s, e), 'injury', 55); all(s, -6); return 'bad' } },
  ] },
  { id: 'signal', w: 3, gap: 420, when: (s) => s.flight?.kind === 'cruise' && s.flight.total > 700 && alive(s).length < 11 && s.crew.length < POOL_SIZE ? { who: [], n: Math.floor(rand(s) * 100) } : null, choices: [
    { k: 'go', can: (s) => s.res.fuel >= 5, run: (s, e) => { change(s, 'fuel', 'event', -5); delay(s, 72); return found(s, e) } },
    { k: 'probe', can: (s) => ready(s, 'probes').length > 0 && s.res.parts >= 4, run: (s, e) => { change(s, 'parts', 'event', -4); s.event = { id: e.n! < 74 ? 'signalLife' : 'signalNone', t: s.t, who: [], n: e.n }; return } },
    { k: 'leave', run: (s) => { all(s, -7); return 'ok' } },
  ] },
  { id: 'signalLife', w: 0, gap: 0, when: () => null, choices: [
    { k: 'go', can: (s) => s.res.fuel >= 5, run: (s, e) => { change(s, 'fuel', 'event', -5); delay(s, 60); return found(s, e) } },
    { k: 'leave', run: (s) => { all(s, -14); return 'ok' } },
  ] },
  { id: 'signalNone', w: 0, gap: 0, when: () => null, choices: [
    { k: 'go', can: (s) => s.res.fuel >= 5, run: (s) => { change(s, 'fuel', 'event', -5); delay(s, 60); change(s, 'parts', 'event', 10); change(s, 'metals', 'event', 8); return 'ok' } },
    { k: 'leave', run: () => 'ok' },
  ] },
  { id: 'capsule', w: 0, gap: 0, when: () => null, choices: [
    { k: 'open', run: (s) => { const p = join(s, 34); if (p && chance(s, 0.3)) { const q = pick(s, alive(s)); hurt(s, q, 'illness', 30); return 'sick' } all(s, 8); return 'ok' } },
    { k: 'careful', can: (s) => ready(s, 'medbay').length > 0, run: (s) => { const p = join(s, 26); if (p) p.at = ready(s, 'medbay')[0].id; all(s, 8); delay(s, 12); return 'ok' } },
    { k: 'feed', can: (s) => s.sys === 'sol' && s.res.food >= 80 && s.res.oxygen >= 25, run: (s) => { change(s, 'food', 'event', -80); change(s, 'oxygen', 'event', -25); s.stats.rescued++; s.knowledge += 6; all(s, 4); return 'ok' } },
  ] },
  { id: 'feud', w: 4, gap: 150, when: (s) => { const l = alive(s); for (const a of l) for (const b of l) if (a.id < b.id && tie(s, a.id, b.id) < -18) return { who: [a.id, b.id] }; return null }, choices: [
    { k: 'apart', run: (s, e) => { const [a, b] = e.who.map((i) => s.crew.find((p) => p.id === i)!); b.shift = a.shift ? 0 : 1; bond(s, a.id, b.id, 12); return 'ok' } },
    { k: 'talk', can: (s, e) => !!best(s, 'medicine', e.who), run: (s, e) => { const m = best(s, 'medicine', e.who)!; const ok = chance(s, 0.45 + m.skills.medicine * 0.06); bond(s, e.who[0], e.who[1], ok ? 40 : -4); if (ok) for (const i of e.who) s.crew.find((p) => p.id === i)!.boost += 6; e.who.push(m.id); return ok ? 'good' : 'bad' } },
    { k: 'leave', run: (s, e) => { bond(s, e.who[0], e.who[1], -10); all(s, -3); return 'ok' } },
  ] },
  { id: 'birthday', w: 0, gap: 170, when: ANY, choices: [
    { k: 'party', can: (s) => s.res.food >= 12, run: (s, e) => { change(s, 'food', 'event', -10); s.gather = 4; s.lastEvening = s.t; P0(s, e).boost += 10; all(s, 5); return 'ok' } },
    { k: 'gift', can: (s) => s.res.parts >= 1, run: (s, e) => { change(s, 'parts', 'event', -1); P0(s, e).boost += 9; return 'ok' } },
    { k: 'later', run: (s, e) => { P0(s, e).boost -= 6; return 'ok' } },
  ] },
  { id: 'blight', w: 2, gap: 260, when: (s) => count(s, 'greenhouse') ? { who: best(s, 'botany') ? [best(s, 'botany')!.id] : [], n: ready(s, 'greenhouse')[0]?.id ?? 0 } : null, choices: [
    { k: 'cut', run: (s, e) => { const m = mod(s, e.n ?? 0); if (m) m.tend = 0; change(s, 'food', 'event', -15); return 'ok' } },
    { k: 'treat', can: (_s, e) => e.who.length > 0, run: (s, e) => { const ok = chance(s, 0.4 + P0(s, e).skills.botany * 0.07); if (!ok) { for (const m of s.mods) if (m.k === 'greenhouse') m.tend = 0; change(s, 'food', 'event', -45); return 'bad' } P0(s, e).skills.botany += 0.3; s.knowledge += 3; return 'good' } },
    { k: 'leave', run: (s) => { for (const m of s.mods) if (m.k === 'greenhouse') m.tend = 0; change(s, 'food', 'event', -90); return 'ok' } },
  ] },
  { id: 'dust', w: 2, gap: 200, when: (s) => s.flight?.kind === 'cruise' && s.t > 1500 ? { who: [] } : null, choices: [
    { k: 'slow', run: (s) => { delay(s, 72); return 'ok' } },
    { k: 'around', can: (s) => s.res.fuel >= 4, run: (s) => { change(s, 'fuel', 'event', -4); return 'ok' } },
    { k: 'through', run: (s) => { let n = 0; for (const m of s.mods) if (!m.build && chance(s, 0.35)) { m.cond = Math.max(12, m.cond - between(s, 8, 26)); n++ } return n > 3 ? 'bad' : 'good' } },
  ] },
  { id: 'wreck', w: 2, gap: 300, when: (s) => s.sys === 'sol' && s.flight?.kind === 'cruise' && s.t > 2000 ? { who: best(s, 'eva') ? [best(s, 'eva')!.id] : [] } : null, choices: [
    { k: 'salvage', can: (s, e) => e.who.length > 0 && ready(s, 'airlock').length > 0, run: (s, e) => { delay(s, 48); change(s, 'parts', 'event', 12); change(s, 'metals', 'event', 10); P0(s, e).fatigue = Math.min(95, P0(s, e).fatigue + 25); if (chance(s, 0.18)) { hurt(s, P0(s, e), 'injury', 24); return 'bad' } return 'good' } },
    { k: 'study', run: (s) => { delay(s, 12); s.knowledge += 6; return 'ok' } },
    { k: 'leave', run: () => 'ok' },
  ] },
  { id: 'news', w: 2, gap: 320, when: (s) => s.sys === 'sol' && s.t > 900 ? ANY(s) : null, choices: [
    { k: 'now', run: (s, e) => { P0(s, e).boost -= 14; for (const q of alive(s)) bond(s, q.id, P0(s, e).id, 8); return 'ok' } },
    { k: 'friend', can: (s, e) => !!friend(s, P0(s, e)), run: (s, e) => { const f = friend(s, P0(s, e))!; P0(s, e).boost -= 7; bond(s, f.id, P0(s, e).id, 14); e.who.push(f.id); return 'ok' } },
    { k: 'hide', run: (s, e) => { if (chance(s, 0.6)) { P0(s, e).boost -= 22; for (const q of alive(s)) bond(s, q.id, P0(s, e).id, -9); return 'bad' } P0(s, e).boost -= 10; return 'good' } },
  ] },
  { id: 'window', w: 6, gap: 1e6, when: (s) => s.at && s.at !== 'earth' && s.at !== 'moon' && ['gas', 'icegiant'].includes(BODIES[s.at].kind === 'moon' ? BODIES[BODIES[s.at].parent!].kind : BODIES[s.at].kind) ? { who: [], body: BODIES[s.at].parent ?? s.at } : null, choices: [
    { k: 'look', run: (s) => { s.gather = 4; s.lastEvening = s.t; all(s, 8); return 'ok' } },
    { k: 'study', run: (s) => { s.knowledge += 8; return 'ok' } },
  ] },
  { id: 'badwater', w: 2, gap: 280, when: (s) => has(s, 'water') && s.t > 1200 ? { who: [] } : null, choices: [
    { k: 'flush', can: (s) => s.res.water >= 150, run: (s) => { change(s, 'water', 'event', -120); return 'ok' } },
    { k: 'boil', can: (s) => s.battery >= 150, run: (s) => { s.battery -= 150; return 'ok' } },
    { k: 'drink', run: (s) => { let n = 0; for (const p of alive(s)) if (chance(s, 0.4)) { hurt(s, p, 'illness', between(s, 18, 34)); n++ } return n ? 'bad' : 'good' } },
  ] },
  { id: 'idea', w: 2, gap: 240, when: (s) => best(s, 'science') && s.t > 800 ? { who: [best(s, 'science')!.id] } : null, choices: [
    { k: 'yes', can: (s) => s.battery >= 180, run: (s, e) => { s.battery -= 180; s.knowledge += 9; P0(s, e).boost += 7; return 'ok' } },
    { k: 'small', run: (s, e) => { s.knowledge += 3; P0(s, e).boost += 1; return 'ok' } },
    { k: 'no', run: (s, e) => { P0(s, e).boost -= 6; return 'ok' } },
  ] },
  { id: 'gecko', w: 1, gap: 1e6, when: (s) => count(s, 'greenhouse') && s.t > 600 ? ANY(s) : null, choices: [
    { k: 'keep', run: (s, e) => { all(s, 6); P0(s, e).boost += 5; s.flags.gecko = 1; return 'ok' } },
    { k: 'study', run: (s) => { s.knowledge += 4; all(s, 2); s.flags.gecko = 1; return 'ok' } },
  ] },
  { id: 'plume', w: 9, gap: 1e6, when: (s) => s.at === 'enceladus' ? { who: [], body: 'enceladus' } : null, choices: [
    { k: 'fly', run: (s) => { change(s, 'ice', 'event', 18); s.knowledge += 14; const m = pick(s, s.mods.filter((m) => m.k === 'solar' && !m.build).concat(s.mods.filter((m) => m.k === 'airlock' && !m.build)).concat(s.mods[0])); m.cond = Math.max(15, m.cond - 22); return 'ok' } },
    { k: 'far', run: (s) => { s.knowledge += 6; return 'ok' } },
  ] },
  { id: 'overwork', w: 4, gap: 200, when: (s) => { const p = alive(s).find((p) => p.fatigue > 86 && !p.critical); return p ? { who: [p.id] } : null }, choices: [
    { k: 'rest', run: (s, e) => { P0(s, e).order = { k: 'rest', why: 'order' }; P0(s, e).boost += 5; return 'ok' } },
    { k: 'push', run: (s, e) => { P0(s, e).boost -= 7; if (chance(s, 0.35)) { hurt(s, P0(s, e), 'illness', 28); return 'bad' } return 'good' } },
  ] },
  { id: 'station', w: 3, gap: 500, when: (s) => s.sys === 'sol' && s.at && ['belt', 'mars', 'jupiter'].includes(BODIES[s.at].group) ? { who: [], body: s.at } : null, choices: [
    { k: 'water', can: (s) => s.res.water >= 350, run: (s) => { change(s, 'water', 'event', -200); change(s, 'metals', 'event', 24); all(s, 4); return 'ok' } },
    { k: 'food', can: (s) => s.res.food >= 250, run: (s) => { change(s, 'food', 'event', -120); change(s, 'parts', 'event', 20); all(s, 4); return 'ok' } },
    { k: 'no', run: (s) => { all(s, -3); return 'ok' } },
  ] },
  { id: 'letters', w: 9, gap: 1e6, when: (s) => s.sys !== 'sol' ? { who: [] } : null, choices: [
    { k: 'read', run: (s) => { s.gather = 5; s.lastEvening = s.t; s.lastCall = s.t; all(s, 9); return 'ok' } },
    { k: 'keep', run: (s) => { s.flags.letters = 1; s.lastCall = s.t - 24 * 20; return 'ok' } },
  ] },
  { id: 'farewell', w: 0, gap: 0, when: () => null, choices: [
    { k: 'together', run: (s) => { s.gather = 5; all(s, 7); for (const a of alive(s)) for (const b of alive(s)) if (a.id < b.id) bond(s, a.id, b.id, 6); return 'ok' } },
    { k: 'quiet', run: (s) => { all(s, 2); return 'ok' } },
  ] },
  { id: 'dream', w: 1, gap: 400, when: (s) => { const p = alive(s).find((p) => p.mood < 48); return p ? { who: [p.id] } : null }, choices: [
    { k: 'free', run: (s, e) => { P0(s, e).order = { k: 'rest', why: 'order' }; P0(s, e).boost += 9; return 'ok' } },
    { k: 'task', run: (s, e) => { const p = P0(s, e), a = pick(s, alive(s)); p.boost += 4; if (a.id !== p.id) bond(s, a.id, p.id, 10); s.knowledge += 1; return 'ok' } },
  ] },
]
export const EVENT: Record<string, EventSpec> = Object.fromEntries(EVENTS.map((e) => [e.id, e]))
const friend = (s: State, p: Person) => alive(s).filter((q) => q !== p).sort((a, b) => tie(s, b.id, p.id) - tie(s, a.id, p.id)).find((q) => tie(s, q.id, p.id) > 5)
function found(s: State, e: GameEvent): string | void {
  const n = e.n ?? 0
  if (n < 74) { s.event = { id: 'capsule', t: s.t, who: [] }; return }
  if (n < 88) { change(s, 'food', 'event', 60); change(s, 'parts', 'event', 10); return 'empty' }
  s.knowledge += 8; return 'old'
}
export function eventParams(s: State, e: GameEvent): P {
  const a = s.crew.find((p) => p.id === e.who[0]), b = s.crew.find((p) => p.id === e.who[1]), c = s.crew.find((p) => p.id === e.who[2])
  return { ...(a ? who(a) : {}), ...(b ? { other: b.name } : {}), ...(c ? { third: c.name } : {}), ...(e.body ? { body: '@body.' + e.body } : {}) }
}
export const canChoose = (s: State, k: string) => { const c = s.event && EVENT[s.event.id].choices.find((c) => c.k === k); return !!c && (c.can?.(s, s.event!) ?? true) }
/** Runs a choice. Returns the outcome text key, or null when a new event follows. */
export function answer(s: State, k: string): { k: string; p: P } | null {
  const e = s.event
  if (!e || !canChoose(s, k)) return null
  s.event = null; s.pause = null
  const out = EVENT[e.id].choices.find((c) => c.k === k)!.run(s, e)
  if (s.event) halt(s, 'event')
  if (!out) return null
  const r = { k: `ev.${e.id}.${k}.${out}`, p: eventParams(s, e) }
  log(s, r.k, r.p, 1)
  return r
}
/** Everyone has one fixed day in the year of Earth. */
export const birthday = (p: Person) => [...p.name].reduce((n, c) => n + c.charCodeAt(0) * 37, p.look * 61) % 365
export function eventStep(s: State, freq: number) {
  if (!s.event && hour(s) === 9 && (s.seen.birthday === undefined || s.t - s.seen.birthday > 170 * 24)) {
    const p = alive(s).find((p) => birthday(p) === Math.floor((s.t / 24) % 365.25))
    if (p) { s.event = { id: 'birthday', t: s.t, who: [p.id] }; s.seen.birthday = s.t; halt(s, 'event'); return }
  }
  if (s.event || s.t < s.nextEvent) return
  s.nextEvent = s.t + Math.round(between(s, 16, 40) * 24 / freq)
  const list: [EventSpec, Partial<GameEvent>][] = []
  let sum = 0
  for (const e of EVENTS) {
    if (!e.w || (s.seen[e.id] !== undefined && s.t - s.seen[e.id] < e.gap * 24)) continue
    const c = e.when(s); if (!c) continue
    list.push([e, c]); sum += e.w
  }
  let r = rand(s) * sum
  for (const [e, c] of list) { r -= e.w; if (r <= 0) { s.event = { id: e.id, t: s.t, who: [], ...c }; s.seen[e.id] = s.t; halt(s, 'event'); return } }
}
export { bedOf, hasTech, BEDS }
