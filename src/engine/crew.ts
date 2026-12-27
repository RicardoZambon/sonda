import { landingCost, STAR } from './bodies'
import { len } from './orbits'
import { lightWork, knows, survey } from './skies'
import { crowdedTable, linked, loud, partnerOf, rooms, talent } from './village'
import { alive, bond, chance, change, clamp, halt, hour, hurt, LEVEL, log, tie, who, worst } from './core'
import { BEDS, count, has, isOuter, mod, near, paths, ready, TECH, walk, works } from './modules'
import { between, rand } from './rng'
import { capacity } from './modules'
import type { Duty, Module, Person, Skill, State, Task, TaskKind } from './types'
import { DUTIES, DUTY_SKILL, SKILLS } from './types'

export const WAKE = [6, 18]
const POOL: [string, 'f' | 'm', Skill, string, Person['trait']][] = [
  ['Iara', 'f', 'pilot', 'Belém', 'calm'], ['Tomé', 'm', 'engineer', 'Luanda', 'stubborn'], ['Lena', 'f', 'botany', 'Curitiba', 'cheerful'], ['Ravi', 'm', 'medicine', 'Kochi', 'caring'], ['Mei', 'f', 'science', 'Chengdu', 'curious'],
  ['Osvaldo', 'm', 'eva', 'Valparaíso', 'calm'], ['Signe', 'f', 'engineer', 'Bergen', 'curious'], ['Dario', 'm', 'botany', 'Oaxaca', 'cheerful'], ['Amara', 'f', 'medicine', 'Accra', 'calm'], ['Jonas', 'm', 'pilot', 'Riga', 'restless'],
  ['Noor', 'f', 'science', 'Amã', 'stubborn'], ['Caetano', 'm', 'engineer', 'Recife', 'cheerful'], ['Yuki', 'f', 'eva', 'Sendai', 'restless'], ['Emre', 'm', 'botany', 'Izmir', 'caring'], ['Wanjiru', 'f', 'pilot', 'Nakuru', 'curious'], ['Pavel', 'm', 'science', 'Brno', 'calm'],
]
const SECOND: Record<Skill, Skill> = { pilot: 'eva', engineer: 'eva', botany: 'medicine', medicine: 'science', science: 'pilot', eva: 'engineer' }
const MAIN: Record<Skill, Duty[]> = { pilot: ['fly'], engineer: ['repair', 'build'], botany: ['grow'], medicine: ['care'], science: ['study'], eva: ['outside'] }

export function makePerson(s: State, i: number, at: number): Person {
  const [name, g, job, home, trait] = POOL[i % POOL.length]
  const skills = Object.fromEntries(SKILLS.map((k) => [k, Math.round(between(s, 0.8, 2.6) * 10) / 10])) as Record<Skill, number>
  skills[job] = Math.round(between(s, 5, 6.5) * 10) / 10
  skills[SECOND[job]] = Math.round(between(s, 3, 4.4) * 10) / 10
  const duty = Object.fromEntries(DUTIES.map((d) => [d, MAIN[job].includes(d) ? 3 : DUTY_SKILL[d] === SECOND[job] ? 2 : 1])) as Record<Duty, number>
  return { id: i + 1, name, g, job, home, look: i, trait, skills, duty, shift: (i % 2) as 0 | 1, health: 100, fatigue: 20, mood: 72, hunger: 0, dose: 0, acute: 0, conds: [], critical: 0, alive: true, at, task: { k: 'rest', why: 'idle' }, order: null, asleep: false, joined: s.t, outside: false, boost: 8 }
}
export const POOL_SIZE = POOL.length

interface Open { k: TaskKind; duty: Duty; urg: number; cap: number; mod?: number; who?: number; site?: number; danger?: boolean }
const VITAL = new Set(['air', 'water', 'battery', 'reactor'])
export const canGoOut = (s: State) => ready(s, 'airlock').length > 0

/** All work that waits on the ship now. */
export function openTasks(s: State): Open[] {
  const o: Open[] = [], live = paths(s).live
  for (const m of s.mods) {
    if (m.build) { o.push({ k: 'build', duty: 'build', urg: 34, cap: 2, mod: m.id }); continue }
    if (m.fault) {
      if (isOuter(m) && !canGoOut(s)) continue
      const f = m.fault.k, danger = f === 'fire' || f === 'breach' || (VITAL.has(m.k) && (m.k === 'air' || m.k === 'water' || s.power.short)) || (m.k === 'airlock')
      o.push({ k: 'fix', duty: 'repair', urg: f === 'fire' ? 190 : f === 'breach' ? 130 : m.k === 'air' ? 120 : danger ? 95 : f === 'leak' ? 85 : 58, cap: 2, mod: m.id, danger })
    } else if (m.cond < 80 && !(isOuter(m) && !canGoOut(s)) && live.has(m.id)) o.push({ k: 'maintain', duty: 'repair', urg: (86 - m.cond) * 1.1, cap: 1, mod: m.id })
    if (m.k === 'greenhouse' && works(m) && m.tend < 86) o.push({ k: 'tend', duty: 'grow', urg: (100 - m.tend) * 0.9, cap: 1, mod: m.id })
  }
  /** The one with the good neighbour comes first. */
  const best = (k: 'workshop' | 'airlock', link: string) => { const l = ready(s, k); return l.find((m) => linked(s, m, link)) ?? l[0] }
  const shop = best('workshop', 'supply')
  if (shop && s.policy.craft && s.res.parts < Math.min(s.policy.partsGoal, capacity(s).parts) && s.res.metals >= 1) o.push({ k: 'craft', duty: 'build', urg: s.res.parts < 8 ? 45 : 22, cap: 1, mod: shop.id })
  for (const p of s.crew) if (p.alive) {
    const w = worst(p)
    if (w > 8) o.push({ k: 'treat', duty: 'care', urg: 30 + w + (p.critical ? 60 : 0), cap: 1, who: p.id, danger: p.critical > 0 })
    else if (p.mood < 40) o.push({ k: 'talk', duty: 'care', urg: 60 - p.mood, cap: 1, who: p.id })
  }
  if (s.flight?.kind === 'cruise' && s.nav < 82) { const b = ready(s, 'bridge')[0]; if (b) o.push({ k: 'pilot', duty: 'fly', urg: (100 - s.nav) * 0.9, cap: 1, mod: b.id }) }
  const lab = ready(s, 'lab')
  for (const l of lab) o.push({ k: 'study', duty: 'study', urg: 12, cap: 2, mod: l.id })
  if (s.mining != null && s.at && !s.flight && canGoOut(s)) {
    const site = s.sites[s.at]?.[s.mining]
    if (site && site.left > 0 && !(s.res.fuel < 0.04 && landingCost(s.at!, site.k)) && s.res[site.k] < capacity(s)[site.k] - 0.5) o.push({ k: 'mine', duty: 'outside', urg: 40, cap: 3, site: s.mining, mod: best('airlock', 'short').id })
  }
  if (s.lamp && s.at === s.lamp.at && !s.flight && canGoOut(s)) o.push({ k: 'light', duty: 'outside', urg: 46, cap: 2, mod: ready(s, 'airlock')[0].id })
  return o
}
const place = (s: State, t: { mod?: number; who?: number }) => t.mod ?? s.crew.find((p) => p.id === t.who)?.at ?? -1
const same = (a: Task, b: Open) => a.k === b.k && a.mod === b.mod && a.who === b.who && a.site === b.site

export function bedOf(s: State, p: Person): Module {
  return rooms(s, BEDS).get(p.id) ?? s.mods.find((m) => m.k === 'common' && !m.build) ?? s.mods.find((m) => m.k === 'bridge')!
}
const reach = (s: State, p: Person, list: Module[]) => list.filter((m) => walk(s, p.at, m.id) < 99).sort((a, b) => walk(s, p.at, a.id) - walk(s, p.at, b.id))[0]
/** The best place in a storm: a store, then a room next to a store. */
export const shelterMod = (s: State, p: Person) => reach(s, p, s.mods.filter((m) => m.k === 'storage' && !m.build && m.fault?.k !== 'breach')) ?? bedOf(s, p)
export function shield(s: State, p: Person): number {
  const m = mod(s, p.at)
  if (!m || p.outside) return 3
  if (m.k === 'storage') return p.task.k === 'shelter' || (s.shelter && p.task.k === 'sleep') ? 0.12 : 0.2
  const n = near(s, m).filter((q) => !isOuter(q) && !q.build), stores = n.filter((q) => q.k === 'storage').length
  return Math.max(0.25, 1 - 0.35 * stores - 0.06 * n.length)
}
export const inDayHour = (s: State, p: Person) => (hour(s) - WAKE[p.shift] + 24) % 24

function efficiency(s: State, p: Person, skill: Skill, t: Task): number {
  let e = 0.5 + p.skills[skill] * 0.1
  e *= 0.65 + 0.45 * p.mood / 100
  e *= p.fatigue > 70 ? 1 - (p.fatigue - 70) * 0.014 : 1
  e *= 0.5 + 0.5 * p.health / 100
  if (s.co2 > 40) e *= 1 - (s.co2 - 40) * 0.006
  const m = place(s, t)
  e *= 1 - 0.03 * Math.min(8, walk(s, bedOf(s, p).id, m) === 99 ? 8 : walk(s, bedOf(s, p).id, m))
  if (t.k === 'fix' || t.k === 'maintain' || t.k === 'build') {
    const d = Math.min(9, ...s.mods.filter((q) => (q.k === 'workshop' || q.k === 'storage') && !q.build).map((q) => walk(s, q.id, m)))
    e *= d <= 1 ? 1.1 : 1 / (1 + 0.07 * d)
  }
  if (p.trait === 'curious' && t.k === 'study') e *= 1.15
  if (p.trait === 'caring' && (t.k === 'treat' || t.k === 'talk')) e *= 1.2
  if (p.trait === 'stubborn' && t.k === 'fix') e *= 1.12
  return Math.max(0.12, e)
}

function choose(s: State, p: Person, open: Open[], used: Map<Open, number>): Task {
  const go = (k: TaskKind, m: Module | undefined, why: Task['why']): Task => ({ k, mod: m?.id ?? p.at, why })
  const rest = () => reach(s, p, s.mods.filter((m) => m.k === 'common' && works(m))) ?? bedOf(s, p)
  if (p.critical || worst(p) > 45 || p.health < 25) return go('bed', reach(s, p, s.mods.filter((m) => m.k === 'medbay' && works(m))) ?? bedOf(s, p), 'need')
  const h = inDayHour(s, p), tired = p.fatigue > 88 || (p.asleep && p.fatigue > 12 && h >= 14) || (h >= 16 && p.fatigue > 25)
  const score = (o: Open, base: number) => {
    const d = walk(s, p.at, place(s, o)); if (d >= 99) return -1
    if ((used.get(o) ?? 0) >= o.cap) return -1
    return base + o.urg + p.skills[DUTY_SKILL[o.duty]] * 4 - d * 1.5 + (same(p.task, o) ? 14 : 0) - 25 * (used.get(o) ?? 0)
  }
  const best = (list: Open[], base: (o: Open) => number): Open | null => {
    let b: Open | null = null, v = 0
    for (const o of list) { if (o.who === p.id) continue; const c = base(o); if (c < 0) continue; const x = score(o, c); if (x > v) { v = x; b = o } }
    return b
  }
  const take = (o: Open, why: Task['why']): Task => { used.set(o, (used.get(o) ?? 0) + 1); return { k: o.k, mod: o.mod, who: o.who, site: o.site, why } }
  if (p.order && p.fatigue < 96) {
    const r = p.order
    if (r.k === 'rest' || r.k === 'sleep') { if (p.fatigue > 6) return { ...go('sleep', bedOf(s, p), 'order') }; p.order = null }
    else {
      const o = open.find((o) => o.k === r.k && (r.mod === undefined || o.mod === r.mod) && (r.who === undefined || o.who === r.who) && (r.site === undefined || o.site === r.site))
        ?? (r.k === 'maintain' && r.mod !== undefined && !mod(s, r.mod)?.fault && (mod(s, r.mod)?.cond ?? 100) < 97 && !mod(s, r.mod)?.build && (canGoOut(s) || !mod(s, r.mod) || !isOuter(mod(s, r.mod)!)) ? { k: 'maintain' as const, duty: 'repair' as const, urg: 50, cap: 2, mod: r.mod } : undefined)
        ?? (r.k === 'tend' && r.mod !== undefined && (mod(s, r.mod)?.tend ?? 100) < 98 ? { k: 'tend' as const, duty: 'grow' as const, urg: 50, cap: 2, mod: r.mod } : undefined)
      if (o && walk(s, p.at, place(s, o)) < 99) return take(o, 'order')
      p.order = null
    }
  }
  const danger = open.filter((o) => o.danger && !(s.shelter && s.storm?.warn === 0 && o.mod !== undefined && isOuter(mod(s, o.mod)!)))
  if (danger.length && p.fatigue < 88) {
    // In danger all help, but a sleeping person gets up only when the work has nobody.
    const o = best(danger, (o) => (p.asleep || h >= 16) && (used.get(o) ?? 0) > 0 ? -1 : p.duty[o.duty] * 28 + 10)
    if (o) return take(o, p.duty[o.duty] >= 2 ? 'danger' : 'help')
  }
  // Tired people sleep on the floor of the shelter.
  if (s.shelter) return go(tired ? 'sleep' : 'shelter', shelterMod(s, p), 'ship')
  if (tired) return go('sleep', bedOf(s, p), 'need')
  if (s.gather > 0) return go('gather', rest(), 'ship')
  if (hour(s) === 19 || h === 0) return go('meal', rest(), 'need')
  if (h > 10 || p.fatigue > 78 || (p.mood < 25 && h > 6)) return go('rest', rest(), 'need')
  const o = best(open, (o) => p.duty[o.duty] ? p.duty[o.duty] * 28 : -1)
  if (o) return take(o, 'duty')
  // Continue until the job is really done, not only below the threshold.
  if (p.task.mod !== undefined && p.task.why !== 'idle') {
    const m = mod(s, p.task.mod)
    if (m && !m.fault && works(m) && ((p.task.k === 'maintain' && m.cond < 96) || (p.task.k === 'tend' && m.tend < 98))) return { ...p.task }
  }
  return go('rest', rest(), 'idle')
}

/** Near a star there is more to see, so a laboratory learns faster. */
export const closeStar = (s: State) => STAR[s.sys].lum / Math.max(0.01, len(s.pos)) ** 2 > 1.7
/** Radiation of a whole life on board weakens the body. The limit and the size are chosen for the game. */
export const WORN = 1500
export const worn = (p: Person) => 1 + Math.max(0, p.dose - WORN) / 1000
/** Work teaches. Beside a better colleague people learn faster. */
function learn(s: State, p: Person, k: Skill) {
  const old = p.skills[k], mate = s.crew.some((q) => q !== p && q.alive && q.at === p.at && q.task.k === p.task.k && q.skills[k] > old + 1)
  p.skills[k] = Math.min(10, old + 0.0035 / (1 + old * 0.45) * (p.trait === 'curious' ? 1.3 : 1) * (mate ? 1.6 : 1) * (talent(s, 'teacher') ? 1.4 : 1) * (s.custom === 'school' ? 1.5 : 1))
  if (old >= 3 && Math.floor(p.skills[k]) > Math.floor(old)) log(s, 'skill', { ...who(p), skill: '@skill.' + k, n: Math.floor(p.skills[k]) }, 1)
}
export const PART_COST = { fault: 2, leak: 2, fire: 1, breach: 4 }

function work(s: State, p: Person, t: Task) {
  const m = t.mod !== undefined ? mod(s, t.mod) : undefined
  const use = (k: Skill) => { const e = efficiency(s, p, k, t); learn(s, p, k); return e * (s.custom === 'school' ? 0.95 : 1) }
  switch (t.k) {
    case 'fix': {
      const f = m?.fault; if (!m || !f) return
      if (f.parts !== true) { const c = Math.ceil(PART_COST[f.k] * (talent(s, 'thrifty') ? 0.5 : 1)); if (s.res.parts >= c) { change(s, 'parts', 'fix', -c); f.parts = true } else f.parts = false }
      f.done += use('engineer') * (f.parts ? 1 : 0.4)
      if (isOuter(m)) { p.outside = true; learn(s, p, 'eva'); accident(s, p, 0.5) }
      if (f.done >= f.need) {
        m.cond = f.parts ? Math.max(m.cond, 66) : clamp(m.cond, 30, 44)
        m.fault = null; s.rev++; s.stats.fixed++; p.boost += 2
        log(s, f.parts ? 'fixed' : 'patched', { ...who(p), mod: '@mod.' + m.k }, 1)
      }
      return
    }
    case 'maintain': {
      if (!m) return
      const e = use('engineer'), got = -change(s, 'parts', 'maintain', -0.028 * e * (talent(s, 'thrifty') ? 0.5 : 1))
      m.cond = Math.min(100, m.cond + 1.7 * e * (got > 0.005 ? 1 : 0.45))
      if (isOuter(m)) { p.outside = true; learn(s, p, 'eva'); accident(s, p, 0.4) }
      return
    }
    case 'build': {
      if (!m?.build) return
      m.build.done += use('engineer')
      if (m.build.done >= m.build.need) { m.build = null; m.cond = 100; m.on = true; s.rev++; s.stats.built++; for (const q of alive(s)) q.boost += 3; log(s, 'built', { ...who(p), mod: '@mod.' + m.k }, 1) }
      return
    }
    case 'craft': { const e = use('engineer') * (linked(s, m, 'supply') ? 1.15 : 1), got = -change(s, 'metals', 'craft', -0.2 * e); change(s, 'parts', 'craft', got * 1.4); s.stats.crafted += got * 1.4; return }
    case 'tend': if (m) m.tend = Math.min(100, m.tend + 7 * use('botany') * (s.custom === 'garden' ? 1.3 : 1)); return
    case 'treat': case 'talk': {
      const q = s.crew.find((c) => c.id === t.who); if (!q) return
      const e = use('medicine')
      if (t.k === 'talk') { q.boost = Math.min(30, q.boost + 1.6 * e); bond(s, p.id, q.id, 0.4); return }
      const c = q.conds.reduce((a, b) => b.sev > a.sev ? b : a, q.conds[0]); if (!c) return
      c.seen = true; c.sev -= 1.15 * e * (talent(s, 'healer') ? 1.4 : 1) * (mod(s, q.at)?.k === 'medbay' ? 1.8 * (linked(s, mod(s, q.at), 'ward') ? 1.15 : 1) * (linked(s, mod(s, q.at), 'moans') ? 0.85 : 1) : 1)
      if (c.sev <= 3) { q.conds = q.conds.filter((x) => x !== c); log(s, 'healed', { ...who(q), cond: '@cond.' + c.k, by: p.name }, 1) }
      bond(s, p.id, q.id, 0.2); return
    }
    case 'pilot': s.nav = Math.min(100, s.nav + 13 * use('pilot')); return
    case 'study': { const e = use('science') * (closeStar(s) ? 1.5 : 1) * (linked(s, m, 'shaken') ? 0.85 : 1) * (linked(s, m, 'lens') ? 1.15 : 1); s.knowledge += 0.014 * e; survey(s, e); return }
    case 'light': lightWork(s, use('eva')); p.outside = true; accident(s, p, 0.7); return
    case 'mine': {
      const site = s.at && t.site !== undefined ? s.sites[s.at]?.[t.site] : undefined; if (!site || !s.at || site.left <= 0) return
      if (landingCost(s.at, site.k) && change(s, 'fuel', 'landing', -0.04) === 0) return
      const got = change(s, site.k, 'mine', Math.min(site.left, 0.38 * (linked(s, m, 'short') ? 1.15 : 1) * (talent(s, 'miner') ? 1.25 : 1) * use('eva') * site.rich * (site.k === 'helium' ? 0.35 : 1)))
      site.left -= got; s.stats.mined += got; p.outside = true
      if (site.left <= 0.05) { site.left = 0; log(s, 'siteEmpty', { res: '@res.' + site.k, body: '@body.' + s.at }, 2); halt(s, 'siteEmpty') }
      accident(s, p, 1); return
    }
  }
}
function accident(s: State, p: Person, k: number) {
  if (!chance(s, k * (talent(s, 'steady') ? 0.4 : 1) * LEVEL[s.level].harm * (1.5 - p.skills.eva * 0.12) * (p.fatigue > 75 ? 2.5 : 1) / 3200)) return
  if (!s.event && chance(s, 0.35)) { s.event = { id: 'adrift', t: s.t, who: [p.id] }; halt(s, 'event'); return }
  hurt(s, p, 'injury', between(s, 22, 48)); p.order = null
  log(s, 'accident', who(p), 3); halt(s, 'accident')
}

export function moodTarget(s: State, p: Person): Record<string, number> {
  const f: Record<string, number> = { base: 46 }, others = alive(s).filter((q) => q !== p)
  if (p.trait === 'cheerful') f.trait = 6
  if (p.trait === 'restless') { if (s.flight) f.moving = 4; else if (s.t - (s.flags.arrived ?? 0) > 120 * 24) f.still = -7 }
  if (p.fatigue > 70) f.tired = -10
  if (p.hunger > 10) f.hunger = -Math.min(30, p.hunger * 0.5); else if (s.policy.rations) f.rations = -9
  if (count(s, 'greenhouse') > 0) f.fresh = 4
  if (talent(s, 'cook')) f.cook = 4
  const hall = ready(s, 'common')
  if (hall.length) { f.common = 5; if (hall.some((m) => linked(s, m, 'leafy'))) f.leafy = 3; if (crowdedTable(s)) f.table = -5 }
  if (s.custom === 'table') f.custom = 4; else if (s.custom === 'garden') f.custom = 2; else if (s.custom === 'watch') f.custom = -2
  if (s.flags.mural) f.mural = 2; if (s.flags.music) f.music = 2
  const beds = BEDS * count(s, 'quarters'); if (alive(s).length > beds) f.crowd = -10
  const all = rooms(s, BEDS), bed = all.get(p.id) ?? bedOf(s, p); if (linked(s, bed, 'noise')) f.noise = -5
  if (linked(s, bed, 'garden')) f.garden = 4
  const mates = others.filter((q) => all.get(q.id) === bed); if (mates.length) f.room = clamp(mates.reduce((n, q) => n + tie(s, p.id, q.id), 0) / mates.length * 0.14, -8, 6)
  const love = partnerOf(s, p); if (love) f.partner = all.get(love.id) === bed ? 6 : -3
  const days = (s.t - s.lastCall) / 24; f.home = -Math.min(p.trait === 'calm' ? 8 : 14, days / 6)
  const eve = (s.t - s.lastEvening) / 24; if (eve < 20) f.evening = 6 * (1 - eve / 20)
  if (others.length) f.ties = clamp(others.reduce((n, q) => n + tie(s, p.id, q.id), 0) / others.length * 0.25, -16, 16); else f.alone = -20
  if (worst(p) > 15) f.pain = -8
  if (s.policy.saving) f.dark = -8
  if (p.boost) f.recent = p.boost
  return f
}

export function crewStep(s: State) {
  const lv = LEVEL[s.level], open = openTasks(s), used = new Map<Open, number>(), list = alive(s)
  // The best placed person chooses first: orders, then those who hold the task now.
  for (const p of list) {
    const old = p.task
    p.outside = false
    const m = mod(s, p.at)
    if (!m || m.fault?.k === 'breach' || isOuter(m)) p.at = (m && near(s, m).find((n) => !isOuter(n) && !n.build && n.fault?.k !== 'breach')?.id) ?? s.mods.find((n) => n.k === 'bridge')!.id
    p.task = choose(s, p, open, used)
    const to = place(s, p.task)
    if (to >= 0 && mod(s, to)) p.at = to
    if (old.k === 'sleep' && p.task.k !== 'sleep') p.asleep = false
    p.asleep = p.task.k === 'sleep'
  }
  for (const p of list) {
    const t = p.task
    if (t.k === 'sleep' || t.k === 'bed') {
      const bed = mod(s, p.at)!, noise = near(s, bed).filter(loud).length, crowd = list.length > BEDS * count(s, 'quarters')
      p.fatigue = clamp(p.fatigue - 9.5 * (knows(s, 'quiet') ? 1.12 : 1) * (s.custom === 'watch' ? 0.93 : 1) * Math.max(0.5, 1 - 0.13 * noise - (crowd ? 0.15 : 0)))
      if (t.k === 'bed') for (const c of p.conds) c.sev -= 0.12
    } else if (t.k === 'rest' || t.k === 'meal' || t.k === 'gather' || t.k === 'shelter') p.fatigue = clamp(p.fatigue + 1.6)
    else { p.fatigue = clamp(p.fatigue + (p.outside ? 5.5 : 4)); work(s, p, t); if (t.k === 'mine') p.fatigue = clamp(p.fatigue + 1.2) }
  }
  // Life together.
  if (hour(s) === 19) for (const a of list) for (const b of list) if (a.id < b.id && a.task.k === 'meal' && b.task.k === 'meal' && a.at === b.at) bond(s, a.id, b.id, (tie(s, a.id, b.id) < 45 ? 0.22 : 0.05) * (s.custom === 'table' ? 2 : 1))
  if (s.gather > 0) { s.gather--; for (const a of list) for (const b of list) if (a.id < b.id && a.task.k === 'gather' && b.task.k === 'gather') bond(s, a.id, b.id, s.flags.music ? 2.2 : 1.6) }
  // Work side by side brings people together.
  for (const a of list) for (const b of list) if (a.id < b.id && a.at === b.at && a.task.k === b.task.k && a.task.mod === b.task.mod && ['fix', 'build', 'study', 'mine', 'light'].includes(a.task.k) && tie(s, a.id, b.id) < 60) bond(s, a.id, b.id, 0.06)
  if (hour(s) === 3) for (const a of list) for (const b of list) if (a.id < b.id) {
    const v = tie(s, a.id, b.id); bond(s, a.id, b.id, -v * 0.002)
    if (a.mood < 46 && b.mood < 46 && chance(s, 0.03 * (talent(s, 'mediator') ? 0.5 : 1) * (a.trait === 'stubborn' || b.trait === 'stubborn' ? 1.8 : 1))) { bond(s, a.id, b.id, -14); a.boost -= 4; b.boost -= 4; log(s, 'quarrel', { who: a.name, g: a.g, other: b.name }, 2) }
  }
  for (const p of list) {
    if ((s.t + p.id) % 4 === 0) { let sum = 0; const f = moodTarget(s, p); for (const k in f) sum += f[k]; p.mood = clamp(p.mood + (clamp(sum) - p.mood) * 0.047) }
    p.boost *= 0.9955; if (Math.abs(p.boost) < 0.05) p.boost = 0
    // Body.
    // A harvest that covers half of the need keeps people weak, but alive.
    const starve = clamp((s.unfed - 0.2) * 170)
    p.hunger = p.hunger < starve ? Math.min(starve, p.hunger + 0.15 * lv.harm) : Math.max(starve, p.hunger - 2)
    p.acute *= 0.99711 // half-life of ten days
    if (p.acute > 160 && chance(s, 0.02)) { const fresh = !p.conds.some((c) => c.k === 'radiation'); hurt(s, p, 'radiation', clamp((p.acute - 120) * 0.12, 6, 50) * lv.harm); if (fresh) { log(s, 'radSick', who(p), 3); halt(s, 'radSick') } }
    if (chance(s, worn(p) * (0.00011 + (p.mood < 35 ? 0.0001 : 0) + (p.fatigue > 80 ? 0.0002 : 0)) * lv.harm)) { hurt(s, p, 'illness', between(s, 14, 40)); log(s, 'illness', who(p), 2) }
    for (const c of p.conds) c.sev = clamp(c.sev + (c.k === 'illness' ? (c.sev > 25 ? 0.07 : -0.08) : c.sev > 45 ? 0.04 : -0.07) * (c.seen ? 0.4 : 1) * (c.sev > 45 ? lv.harm : 1))
    p.conds = p.conds.filter((c) => c.sev > 1)
    let goal = 100 - worst(p) * 0.85 - p.conds.length * 2, rate = 0.6
    if (p.hunger > 30) goal -= (p.hunger - 30) * 1.4
    if (s.co2 > 60) { goal -= (s.co2 - 60) * 2.2; rate = 1.2 }
    if (s.res.oxygen <= 0) { goal = 0; rate = 2.2 }
    // Bodies differ. The first death is a loss, not the end: fewer people need less.
    if (s.dry > 12) { goal = Math.min(goal, 0); rate = Math.max(rate, 1) }
    const tough = 0.7 + ((p.id * 37) % 11) / 18
    p.health = clamp(p.health + clamp(goal - p.health, -rate / tough, rate * 0.7))
    if (p.health < 20) {
      if (!p.critical) { log(s, 'critical', who(p), 3); halt(s, 'critical') }
      p.critical++
      if (p.critical > 72 * tough && p.health < 9) die(s, p)
    } else if (p.critical && p.health > 26) { p.critical = 0; log(s, 'stable', who(p), 1) }
  }
}
export function deathCause(s: State, p: Person): string {
  if (s.res.oxygen <= 0) return 'oxygen'
  if (s.co2 > 60) return 'co2'
  if (s.dry > 12) return 'thirst'
  if (p.hunger > 60) return 'hunger'
  return p.conds.slice().sort((a, b) => b.sev - a.sev)[0]?.k ?? 'illness'
}
export function die(s: State, p: Person, cause = deathCause(s, p)) {
  p.alive = false; p.died = { t: s.t, cause }; p.order = null; p.outside = false; s.stats.lost++
  for (const q of alive(s)) { q.boost -= 14 + Math.max(0, tie(s, p.id, q.id)) * 0.2 + (q.partner === p.id ? 12 : 0); if (q.partner === p.id) q.partner = undefined }
  log(s, 'death', { ...who(p), cause: '@cause.' + cause }, 3); halt(s, 'death')
}
export const hasTech = (s: State, k: keyof typeof TECH) => s.knowledge >= TECH[k]
export { has, rand }
