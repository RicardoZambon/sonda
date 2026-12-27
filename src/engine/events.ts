import { BODIES, STAR } from './bodies'
import { alive, bond, chance, change, hurt, log, tie, who, worst, halt, hour } from './core'
import { bedOf, hasTech, makePerson, POOL_SIZE } from './crew'
import { BEDS, count, has, isOuter, mod, near, ready } from './modules'
import { chain, foundHarbour, lessonOf } from './skies'
import { bondAll, closest, CUSTOMS, linked, loud, MASTER, partnerOf, TALENTS } from './village'
import { between, pick, rand } from './rng'
import { starDistance } from './flight'
import { SKILLS, type GameEvent, type Person, type Skill, type State } from './types'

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
  p.rescued = true; p.mood = 55; p.boost = 12; p.fatigue = 70; if (sev) hurt(s, p, 'injury', sev)
  s.crew.push(p); s.stats.rescued++; s.flags.joined = s.t
  log(s, 'joined', { ...who(p), job: '@skill.' + p.job }, 1)
  return p
}

export const EVENTS: EventSpec[] = [
  { id: 'adrift', w: 0, gap: 0, when: () => null, choices: [
    { k: 'line', can: (s, e) => !!best(s, 'eva', e.who), run: (s, e) => {
      const r = best(s, 'eva', e.who)!, p = P0(s, e); bond(s, r.id, p.id, 25); e.who = [p.id, r.id]
      if (chance(s, 0.6 + r.skills.eva * 0.05)) { p.boost += 6; r.boost += 8; r.skills.eva = Math.min(10, r.skills.eva + 0.3); return 'good' }
      hurt(s, p, 'injury', 38); hurt(s, r, 'injury', 22); return 'bad'
    } },
    { k: 'ship', can: (s) => s.res.fuel >= 6, run: (s, e) => { change(s, 'fuel', 'event', -6); delay(s, 12); hurt(s, P0(s, e), 'injury', 12); all(s, 3); return 'ok' } },
    { k: 'probe', can: (s) => ready(s, 'probes').length > 0 && s.res.parts >= 4, run: (s, e) => { change(s, 'parts', 'event', -4); P0(s, e).boost += 5; all(s, 3); s.knowledge += 2; return 'ok' } },
    { k: 'wait', run: (s, e) => { hurt(s, P0(s, e), 'injury', 55); all(s, -6); return 'bad' } },
  ] },
  { id: 'signal', w: 3, gap: 420, when: (s) => s.flight?.kind === 'cruise' && s.flight.total > 700 && alive(s).length < 11 && s.t - (s.flags.joined ?? -1e6) > 120 * 24 && s.crew.length < POOL_SIZE ? { who: [], n: Math.floor(rand(s) * 100) } : null, choices: [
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
    { k: 'move', can: (s) => count(s, 'quarters') > 1, run: (s, e) => { const [a, b] = e.who.map((i) => s.crew.find((p) => p.id === i)!), q = s.mods.filter((m) => m.k === 'quarters' && !m.build); a.room = q[0].id; b.room = q[1].id; bond(s, a.id, b.id, 15); b.boost -= 2; return 'ok' } },
    { k: 'leave', run: (s, e) => { bond(s, e.who[0], e.who[1], -10); all(s, -3); return 'ok' } },
  ] },
  { id: 'birthday', w: 0, gap: 170, when: ANY, choices: [
    { k: 'party', can: (s) => s.res.food >= 12, run: (s, e) => { change(s, 'food', 'event', -10); s.gather = 4; s.lastEvening = s.t; P0(s, e).boost += 10; all(s, 5); return 'ok' } },
    { k: 'gift', can: (s) => s.res.parts >= 1, run: (s, e) => { change(s, 'parts', 'event', -1); P0(s, e).boost += 9; return 'ok' } },
    { k: 'later', run: (s, e) => { P0(s, e).boost -= 6; return 'ok' } },
  ] },
  { id: 'blight', w: 2, gap: 260, when: (s) => count(s, 'greenhouse') ? { who: best(s, 'botany') ? [best(s, 'botany')!.id] : [], n: ready(s, 'greenhouse')[0]?.id ?? 0 } : null, choices: [
    { k: 'cut', run: (s, e) => { const m = mod(s, e.n ?? 0); if (m) m.tend = 0; change(s, 'food', 'event', -15); return 'ok' } },
    { k: 'treat', can: (_s, e) => e.who.length > 0, run: (s, e) => { const ok = chance(s, 0.4 + P0(s, e).skills.botany * 0.07); if (!ok) { for (const m of s.mods) if (m.k === 'greenhouse') m.tend = 0; change(s, 'food', 'event', -45); return 'bad' } P0(s, e).skills.botany = Math.min(10, P0(s, e).skills.botany + 0.3); s.knowledge += 3; return 'good' } },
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
  { id: 'news', w: 2, gap: 320, when: (s) => s.sys === 'sol' && s.flight?.kind !== 'needle' && s.t > 900 ? ANY(s) : null, choices: [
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
  // --- The village -------------------------------------------------------
  { id: 'mastery', w: 14, gap: 12, when: (s) => { const p = alive(s).find((p) => !p.talent && !p.critical && p.skills[p.job] >= MASTER); return p ? { who: [p.id], n: SKILLS.indexOf(p.job) } : null }, choices: [
    { k: 'first', run: (s, e) => { P0(s, e).talent = TALENTS[P0(s, e).job][0]; P0(s, e).boost += 8; return 'ok' } },
    { k: 'second', run: (s, e) => { P0(s, e).talent = TALENTS[P0(s, e).job][1]; P0(s, e).boost += 8; return 'ok' } },
  ] },
  { id: 'council', w: 9, gap: 330, when: (s) => s.t > 120 * 24 && alive(s).length > 2 ? { who: [] } : null, choices: [
    ...CUSTOMS.map((k): Choice => ({ k, can: (s) => s.custom !== k, run: (s) => { s.custom = k; all(s, 4); return 'ok' } })),
    { k: 'same', run: (s) => { all(s, 2); return 'ok' } },
  ] },
  { id: 'couple', w: 5, gap: 160, when: (s) => { const l = alive(s).filter((p) => p.partner === undefined && !p.critical); for (const a of l) for (const b of l) if (a.id < b.id && tie(s, a.id, b.id) > 58) return { who: [a.id, b.id] }; return null }, choices: [
    { k: 'room', run: (s, e) => { const [a, b] = pair(s, e), m = s.mods.find((m) => m.k === 'quarters' && !m.build)?.id; a.partner = b.id; b.partner = a.id; a.room = b.room = m; a.boost += 10; b.boost += 10; return 'ok' } },
    { k: 'party', can: (s) => s.res.food >= 16, run: (s, e) => { const [a, b] = pair(s, e); change(s, 'food', 'event', -14); a.partner = b.id; b.partner = a.id; a.room = b.room = s.mods.find((m) => m.k === 'quarters' && !m.build)?.id; a.boost += 8; b.boost += 8; all(s, 6); s.gather = 4; s.lastEvening = s.t; return 'ok' } },
    { k: 'later', run: (s, e) => { const [a, b] = pair(s, e); a.boost -= 6; b.boost -= 6; bond(s, a.id, b.id, -12); return 'ok' } },
  ] },
  { id: 'noise', w: 4, gap: 200, when: (s) => { const q = s.mods.find((m) => m.k === 'quarters' && !m.build && linked(s, m, 'noise')); if (!q) return null; const p = alive(s).find((p) => bedOf(s, p) === q); return p ? { who: [p.id], n: near(s, q).find(loud)!.id } : null }, choices: [
    { k: 'pad', can: (s) => s.res.parts >= 6, run: (s, e) => { change(s, 'parts', 'event', -6); const m = mod(s, e.n!); if (m) m.mute = true; P0(s, e).boost += 6; return 'ok' } },
    { k: 'swap', can: (s) => count(s, 'quarters') > 1, run: (s, e) => { const p = P0(s, e), q = s.mods.find((m) => m.k === 'quarters' && !m.build && m !== bedOf(s, p)); p.room = q?.id; const love = partnerOf(s, p); if (love) love.room = q?.id; p.boost += 3; return 'ok' } },
    { k: 'bear', run: (s, e) => { P0(s, e).boost -= 6; return 'ok' } },
  ] },
  { id: 'lesson', w: 4, gap: 90, when: (s) => { const o: Partial<GameEvent>[] = []; for (const [i, k] of SKILLS.entries()) { const m = best(s, k); if (!m || m.skills[k] < 5.5) continue; for (const p of alive(s)) if (p !== m && !p.critical && p.skills[k] < 4 && tie(s, p.id, m.id) > 0) o.push({ who: [p.id, m.id], n: i }) } return o.length ? pick(s, o) : null }, choices: [
    { k: 'teach', run: (s, e) => { const [a, b] = pair(s, e), k = SKILLS[e.n!]; a.skills[k] += 1; b.fatigue = Math.min(90, b.fatigue + 20); a.boost += 4; bond(s, a.id, b.id, 12); return 'ok' } },
    { k: 'watch', run: (s, e) => { P0(s, e).skills[SKILLS[e.n!]] += 0.4; return 'ok' } },
    { k: 'no', run: (s, e) => { P0(s, e).boost -= 5; return 'ok' } },
  ] },
  { id: 'wall', w: 3, gap: 1e6, when: (s) => ready(s, 'common').length && s.t > 90 * 24 ? ANY(s) : null, choices: [
    { k: 'paint', can: (s) => s.res.parts >= 2, run: (s, e) => { change(s, 'parts', 'event', -2); s.flags.mural = 1; P0(s, e).boost += 6; return 'ok' } },
    { k: 'chart', run: (s) => { s.knowledge += 8; return 'ok' } },
  ] },
  { id: 'music', w: 3, gap: 500, when: (s) => !s.flags.music && ready(s, 'workshop').length && s.t > 150 * 24 ? ANY(s) : null, choices: [
    { k: 'make', can: (s) => s.res.parts >= 3, run: (s, e) => { change(s, 'parts', 'event', -3); s.flags.music = 1; P0(s, e).boost += 6; return 'ok' } },
    { k: 'no', run: (s, e) => { P0(s, e).boost -= 3; return 'ok' } },
  ] },
  { id: 'theft', w: 6, gap: 180, when: (s) => s.policy.rations || s.res.food < alive(s).length * 1.8 * 30 ? ANY(s) : null, choices: [
    { k: 'quiet', run: (s, e) => { const f = closest(s, P0(s, e)); if (f) { bond(s, f.id, e.who[0], 12); e.who.push(f.id) } P0(s, e).boost += 2; return 'ok' } },
    { k: 'open', run: (s, e) => { bondAll(s, -9, P0(s, e)); P0(s, e).boost -= 8; all(s, 1); return 'ok' } },
    { k: 'share', can: (s) => s.res.food >= 40, run: (s) => { change(s, 'food', 'event', -20); s.policy.rations = false; all(s, 6); return 'ok' } },
  ] },
  { id: 'dark', w: 9, gap: 120, when: (s) => s.power.short ? { who: best(s, 'engineer') ? [best(s, 'engineer')!.id] : [] } : null, choices: [
    { k: 'stories', run: (s) => { bondAll(s, 5); all(s, 4); return 'ok' } },
    { k: 'rig', can: (_s, e) => e.who.length > 0, run: (s, e) => { s.battery += 90; P0(s, e).fatigue = Math.min(95, P0(s, e).fatigue + 30); return 'ok' } },
  ] },
  { id: 'creak', w: 6, gap: 110, when: (s) => { const m = s.mods.filter((m) => !m.fault && !m.build && !isOuter(m) && m.cond < 58).sort((a, b) => a.cond - b.cond)[0], p = best(s, 'engineer'); return m && p ? { who: [p.id], n: m.id } : null }, choices: [
    { k: 'overhaul', can: (s) => s.res.parts >= 6, run: (s, e) => { change(s, 'parts', 'event', -6); const m = mod(s, e.n!); if (m) m.cond = 95; P0(s, e).fatigue = Math.min(92, P0(s, e).fatigue + 25); P0(s, e).skills.engineer = Math.min(10, P0(s, e).skills.engineer + 0.2); return 'ok' } },
    { k: 'patch', run: (s, e) => { const m = mod(s, e.n!); if (m) m.cond += 12; return 'ok' } },
    { k: 'wait', run: (s, e) => { const m = mod(s, e.n!); if (m) m.cond = Math.max(10, m.cond - 8); P0(s, e).boost -= 4; return 'ok' } },
  ] },
  { id: 'memory', w: 6, gap: 300, when: (s) => { const p = s.crew.find((p) => p.died && s.t - p.died.t > 300 * 24); return p ? { who: [p.id] } : null }, choices: [
    { k: 'light', run: (s) => { s.gather = 4; s.lastEvening = s.t; all(s, 4); bondAll(s, 4); return 'ok' } },
    { k: 'work', run: (s) => { all(s, -3); return 'ok' } },
  ] },
  // --- Rescues -----------------------------------------------------------
  { id: 'twoPods', w: 3, gap: 480, when: (s) => far(s) && room(s, 2) ? { who: best(s, 'pilot') ? [best(s, 'pilot')!.id] : [] } : null, choices: [
    { k: 'near', can: (s) => s.res.fuel >= 5, run: (s) => { change(s, 'fuel', 'event', -5); delay(s, 72); const p = join(s, 12); if (p) p.boost -= 25; all(s, -5); return 'ok' } },
    { k: 'both', can: (s) => s.res.fuel >= 14, run: (s) => { change(s, 'fuel', 'event', -14); delay(s, 130); const a = join(s, 12), b = join(s, 44); if (a && b) bond(s, a.id, b.id, 40); all(s, 9); return 'ok' } },
    { k: 'air', can: (s, e) => e.who.length > 0 && ready(s, 'probes').length > 0 && s.res.parts >= 8 && s.res.fuel >= 5, run: (s, e) => { change(s, 'parts', 'event', -8); change(s, 'fuel', 'event', -5); delay(s, 130); const a = join(s, 12); if (chance(s, 0.35 + P0(s, e).skills.pilot * 0.07)) { const b = join(s, 40); if (a && b) bond(s, a.id, b.id, 40); all(s, 9); return 'good' } if (a) a.boost -= 25; all(s, -8); return 'bad' } },
    { k: 'none', run: (s) => { all(s, -16); return 'ok' } },
  ] },
  { id: 'miners', w: 3, gap: 520, when: (s) => far(s) && s.t > 200 * 24 ? { who: best(s, 'engineer') ? [best(s, 'engineer')!.id] : [] } : null, choices: [
    { k: 'fix', can: (s, e) => e.who.length > 0 && s.res.parts >= 12, run: (s, e) => { change(s, 'parts', 'event', -12); delay(s, 96); if (chance(s, 0.4 + P0(s, e).skills.engineer * 0.07)) { s.stats.rescued += 3; s.lastHelp = -1e6; change(s, 'metals', 'event', 25); all(s, 8); return 'good' } const came = room(s, 1) && join(s, 20); s.stats.rescued += came ? 2 : 3; all(s, 2); return came ? 'bad' : 'wait' } },
    { k: 'tow', can: (s) => s.res.fuel >= 9 && room(s, 1), run: (s) => { change(s, 'fuel', 'event', -9); delay(s, 72); join(s, 0); s.stats.rescued += 2; all(s, 5); return 'ok' } },
    { k: 'air', can: (s) => s.res.oxygen >= 70 && s.res.food >= 90, run: (s) => { change(s, 'oxygen', 'event', -50); change(s, 'food', 'event', -70); s.stats.rescued += 3; all(s, 4); return 'ok' } },
    { k: 'none', run: (s) => { all(s, -16); return 'ok' } },
  ] },
  { id: 'sleeper', w: 3, gap: 600, when: (s) => far(s) && room(s, 1) && s.t > 150 * 24 ? { who: best(s, 'medicine') ? [best(s, 'medicine')!.id] : [] } : null, choices: [
    { k: 'wake', can: (_s, e) => e.who.length > 0, run: (s, e) => { delay(s, 48); if (chance(s, 0.35 + P0(s, e).skills.medicine * 0.06)) { join(s, 15); P0(s, e).skills.medicine = Math.min(10, P0(s, e).skills.medicine + 0.3); all(s, 6); return 'good' } join(s, 58); return 'bad' } },
    { k: 'slow', can: (s) => s.battery >= 220, run: (s) => { s.battery -= 220; delay(s, 48); s.flags.sleeper = s.t + 20 * 24; return 'ok' } },
    { k: 'none', run: (s) => { all(s, -9); return 'ok' } },
  ] },
  { id: 'sleeperUp', w: 0, gap: 0, when: () => null, choices: [
    { k: 'welcome', run: (s, e) => { const p = join(s, 6); if (p) e.who = [p.id]; all(s, 7); return 'ok' } },
  ] },
  { id: 'blamed', w: 2, gap: 1e6, when: (s) => far(s) && room(s, 1) && s.t > 250 * 24 ? { who: [] } : null, choices: [
    { k: 'trust', run: (s) => { const p = join(s, 10); if (p) { p.skills[p.job] = Math.min(10, p.skills[p.job] + 1.5); bondAll(s, -14, p) } return 'ok' } },
    { k: 'rules', run: (s) => { const p = join(s, 10); if (p) { p.boost -= 14; bondAll(s, -4, p); for (const q of alive(s)) q.fatigue = Math.min(90, q.fatigue + 10) } return 'ok' } },
    { k: 'earth', can: (s) => s.battery >= 100 && s.res.food >= 40, run: (s) => { s.battery -= 80; change(s, 'food', 'event', -30); s.stats.rescued++; return 'ok' } },
  ] },
  { id: 'pastLife', w: 7, gap: 1e6, when: (s) => { const p = alive(s).find((p) => p.rescued && s.t - p.joined > 40 * 24); return p && far(s) && room(s, 1) ? { who: [p.id] } : null }, choices: [
    { k: 'search', can: (s) => s.res.fuel >= 7, run: (s, e) => { change(s, 'fuel', 'event', -7); delay(s, 110); if (chance(s, 0.65)) { const q = join(s, 36); if (q) bond(s, q.id, e.who[0], 45); P0(s, e).boost += 22; return 'good' } P0(s, e).boost -= 12; bondAll(s, 8, P0(s, e)); return 'bad' } },
    { k: 'call', can: (s) => s.battery >= 120, run: (s, e) => { s.battery -= 100; if (chance(s, 0.3)) { const q = join(s, 30); if (q) bond(s, q.id, e.who[0], 45); P0(s, e).boost += 18; return 'good' } P0(s, e).boost += 2; return 'bad' } },
    { k: 'no', run: (s, e) => { P0(s, e).boost -= 14; bondAll(s, -5, P0(s, e)); return 'ok' } },
  ] },
  // --- Other stars -------------------------------------------------------
  { id: 'sunStar', w: 12, gap: 1e6, when: (s) => s.sys !== 'sol' ? ANY(s) : null, choices: [
    { k: 'toast', can: (s) => s.res.food >= 12, run: (s) => { change(s, 'food', 'event', -8); s.gather = 4; s.lastEvening = s.t; all(s, 8); return 'ok' } },
    { k: 'measure', run: (s) => { s.knowledge += 12; return 'ok' } },
  ] },
  { id: 'page', w: 0, gap: 0, when: () => null, choices: [
    { k: 'name', run: (s, e) => { const p = alive(s).slice().sort((a, b) => a.mood - b.mood)[0]; if (p) { p.boost += 14; e.who = [p.id] } all(s, 4); return 'ok' } },
    { k: 'send', can: (s) => chain(s) !== null, run: (s) => { s.lastCall = s.t; all(s, 9); return 'ok' } },
    { k: 'more', run: (s) => { s.knowledge += 15; return 'ok' } },
  ] },
  { id: 'harbour', w: 0, gap: 0, when: () => null, choices: [
    { k: 'found', run: (s, e) => { foundHarbour(s, e.who); log(s, 'harbour', { body: '@body.' + s.at }, 1); return 'ok' } },
    { k: 'wait', run: () => 'ok' },
  ] },
]
const pair = (s: State, e: GameEvent) => e.who.slice(0, 2).map((i) => s.crew.find((p) => p.id === i)!) as [Person, Person]
/** People get lost only where people travel: in the Solar System, on longer flights. */
const far = (s: State) => s.sys === 'sol' && s.flight?.kind === 'cruise' && s.flight.total > 700 && s.flight.total - s.flight.prog > 200
/** After a rescue the next one waits: people need time to find a place on board. */
const room = (s: State, n: number) => s.t - (s.flags.joined ?? -1e6) > 220 * 24 && alive(s).length + n <= 11 && s.crew.length + n <= POOL_SIZE
/** Brightness of the Sun in the sky, from its absolute magnitude of 4.83. */
export const sunMag = (sys: string) => 4.83 + 5 * Math.log10(Math.max(0.1, starDistance('sol', sys)) / 32.616)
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
  return { ...(a ? who(a) : {}), ...(b ? { other: b.name } : {}), ...(c ? { third: c.name } : {}), ...(e.body ? { body: '@body.' + e.body } : {}), ...extra(s, e, a) }
}
function extra(s: State, e: GameEvent, a?: Person): P {
  if (e.id === 'mastery' && a) return { skill: '@skill.' + a.job, a: '@talent.' + TALENTS[a.job][0], b: '@talent.' + TALENTS[a.job][1], aboutA: '@talentAbout.' + TALENTS[a.job][0], aboutB: '@talentAbout.' + TALENTS[a.job][1] }
  if (e.id === 'lesson') return { skill: '@skill.' + SKILLS[e.n ?? 0] }
  if (e.id === 'noise' || e.id === 'creak') { const m = mod(s, e.n ?? -1); return { mod: m ? '@mod.' + m.k : '' } }
  if (e.id === 'council') return { now: s.custom ? '@custom.' + s.custom : '@custom.none' }
  if (e.id === 'page') return { star: STAR[s.sys].name, find: '@page.' + lessonOf(s.sys), gain: '@gain.' + lessonOf(s.sys) }
  if (e.id === 'sunStar') return { star: STAR[s.sys].name, mag: Math.round(sunMag(s.sys) * 10) / 10, ly: Math.round(starDistance('sol', s.sys) * 10) / 10, year: new Date(Date.UTC(2041, 9, 1) + s.t * 3600e3 - starDistance('sol', s.sys) * 365.25 * 864e5).getUTCFullYear().toString() }
  return {}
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
  if (!s.event && s.flags.sleeper && s.t >= s.flags.sleeper) { delete s.flags.sleeper; s.event = { id: 'sleeperUp', t: s.t, who: [] }; halt(s, 'event'); return }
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
