import { sound } from './check'
import { ambient, BODIES, SKY, STAR } from './bodies'
import { alive, change, chance, clamp, decayFlow, halt, hour, hurt, LEVEL, log, who } from './core'
import { crewStep, hasTech, makePerson, openTasks, shield } from './crew'
import { answer, eventStep } from './events'
import { askHarbour, chain, HARBOUR, harbourError, jumpCost, knows, LIGHT, lightError, reachOf, startLight, survey } from './skies'
import { linked, talent } from './village'
import { aim, EDGE, flightTime, jd, meet, needleHours, plan, shipPos, starDistance } from './flight'
import { goalStep, learnStep, nextGoal } from './goals'
import { batteryCap, capacity, count, H, isOuter, mod, near, NEEDLE_KWH, paths, placeError, REACTOR_KW, ready, SOLAR_KW, SOLAR_MAX, SPEC, W, works } from './modules'
import { len, lightAt, needleEdge, posAU, sub } from './orbits'
import { between, pick, rand, seeded } from './rng'
import type { Duty, FaultKind, Kind, Level, Mode, Module, Policy, Site, State, Task } from './types'

export const VERSION = 3
const LAYOUT: [Kind, number, number][] = [
  ['drive', 2, 2], ['workshop', 3, 2], ['storage', 4, 2], ['quarters', 5, 2], ['common', 6, 2], ['bridge', 7, 2],
  ['battery', 3, 1], ['air', 4, 1], ['greenhouse', 5, 1], ['water', 6, 1], ['airlock', 4, 3], ['storage', 5, 3],
  ['solar', 4, 0], ['solar', 5, 0], ['solar', 6, 0],
]
export function newGame(seed = 1, level: Level = 'normal', ship = 'Andorinha'): State {
  const s: State = {
    v: VERSION, seed, rng: seed | 0, level, ship, t: 6, rev: 1, nextId: 1, mods: [], crew: [], ties: {},
    res: { oxygen: 190, water: 1250, food: 850, parts: 34, metals: 34, ice: 0, fuel: 75, helium: 0 }, battery: 380, co2: 4, dry: 0, unfed: 0,
    power: { supply: 0, demand: 0, used: 0, solar: 0, short: false }, flow: {}, flowT: 1,
    sys: 'sol', at: 'earth', pos: [1, 0, 0], flight: null, nav: 100, sites: {}, mining: null, visited: ['earth'], probes: [], knowledge: 0,
    policy: { rations: false, saving: false, autoCall: false, autoEvening: false, autoShelter: false, partsGoal: 30, fuelGoal: 60, craft: true, refine: true },
    storm: null, nextStorm: 0, nextHit: 0, shelter: false, gather: 0, lastCall: 0, lastEvening: -480, lastHelp: -1e6, drone: null,
    event: null, nextEvent: 0, seen: {}, flags: {}, custom: null, lights: [], lamp: null, survey: {}, pages: [], harbour: null, goal: 0, goalsDone: [], log: [], over: null, won: null, pause: null,
    stats: { fixed: 0, mined: 0, built: 0, rescued: 0, lost: 0, km: 0, jumps: 0, crafted: 0 },
  }
  rand(s)
  for (const [k, x, y] of LAYOUT) s.mods.push(newMod(s, k, x, y, Math.round(between(s, 86, 99))))
  const q = s.mods.find((m) => m.k === 'quarters')!.id
  for (let i = 0; i < 5; i++) s.crew.push(makePerson(s, i, q))
  for (const a of s.crew) for (const b of s.crew) if (a.id < b.id) s.ties[`${a.id}:${b.id}`] = Math.round(between(s, 0, 22))
  if (level === 'calm') { s.res.food = 1100; s.res.water = 1600; s.res.parts = 50; s.res.metals = 44 }
  if (level === 'hard') { s.res.food = 680; s.res.water = 1000; s.res.parts = 24 }
  s.pos = posAU('earth', jd(s))
  s.nextStorm = Math.round(between(s, 40, 90) * 24); s.nextHit = Math.round(between(s, 80, 180) * 24); s.nextEvent = Math.round(between(s, 14, 24) * 24)
  log(s, 'start', { ship }, 1)
  powerStep(s)
  return s
}
const newMod = (s: State, k: Kind, x: number, y: number, cond = 100): Module => ({ id: s.nextId++, k, x, y, cond, on: true, off: false, fault: null, build: null, tend: 80, charge: 0 })
export const light = (s: State) => s.flight?.kind === 'needle' ? 0 : lightAt(s.sys, s.pos)

// --- Power -----------------------------------------------------------------
const panel = (s: State) => (hasTech(s, 'solar2') ? 1.35 : 1) * (knows(s, 'bright') ? 1.25 : 1)
/** One new panel at this amount of light. */
export const panelKw = (s: State, l: number) => Math.min(SOLAR_MAX, SOLAR_KW * l) * panel(s)
export const reactorKw = (s: State) => REACTOR_KW * (knows(s, 'dead') ? 1.2 : 1)
export const solarOut = (s: State, m: Module, l = light(s)) => m.k !== 'solar' || m.build || m.fault || m.off || !paths(s).live.has(m.id) ? 0 : panelKw(s, l) * (0.4 + 0.6 * m.cond / 100)
export function loadOf(s: State, m: Module, l = light(s)): number {
  if (isOuter(m) || m.build || m.off || m.fault || m.k === 'battery' || m.k === 'reactor') return 0
  let kw = SPEC[m.k].kw + 0.35 * (1 - Math.min(1, l))
  if (m.k === 'drive') kw = s.flight?.kind === 'cruise' ? 3 : 0.3
  if (m.k === 'refinery' && refining(s)) kw += 14
  return kw
}
/** Ice is also the water of tomorrow: away from an ice site the refinery leaves a reserve. */
export const ICE_KEPT = 40
const iceKept = (s: State) => s.at && !s.flight && s.mining !== null && s.sites[s.at]?.[s.mining]?.k === 'ice' ? 0.3 : ICE_KEPT
const refining = (s: State) => s.policy.refine && s.res.fuel < Math.min(s.policy.fuelGoal, capacity(s).fuel) - 0.2 && s.res.ice >= iceKept(s) && s.battery > batteryCap(s) * 0.4
/** Decides what is on. With `flow` one hour of energy also moves. A command must not move energy, because no time passes. */
export function powerStep(s: State, flow = true) {
  const l = light(s), live = paths(s).live, cap = batteryCap(s)
  let solar = 0, supply = 0
  for (const m of s.mods) { if (isOuter(m)) solar += solarOut(s, m, l); if (m.k === 'reactor' && live.has(m.id) && !m.fault && !m.build && !m.off) supply += reactorKw(s) * (0.5 + 0.5 * m.cond / 100) }
  supply += solar
  s.battery = Math.min(s.battery, cap)
  const loads = s.mods.filter((m) => !isOuter(m)).sort((a, b) => SPEC[a.k].shed - SPEC[b.k].shed || a.id - b.id)
  let left = supply + s.battery, used = 0, demand = 0, short = false
  const low = s.battery < cap * 0.12
  for (const m of loads) {
    const kw = loadOf(s, m, l), idle = m.k === 'battery' || m.k === 'reactor'
    if (idle) { m.on = live.has(m.id) && !m.off && !m.build; continue }
    if (m.build || m.off || m.fault?.k === 'breach' || !live.has(m.id)) { m.on = false; continue }
    if (s.policy.saving && SPEC[m.k].shed > 4 && m.k !== 'airlock') { m.on = false; continue }
    demand += kw
    if (kw <= left && !(low && SPEC[m.k].shed >= 7 && used + kw > supply)) { left -= kw; used += kw; m.on = true } else { m.on = false; short = true }
  }
  s.power = { supply, demand, used, solar, short }
  if (!flow) return
  let rest = supply - used
  const n = s.mods.find((m) => m.k === 'needle' && works(m))
  if (n && rest > 0 && n.charge < NEEDLE_KWH && s.battery > cap * 0.6) { const c = Math.min(rest, 60, NEEDLE_KWH - n.charge); n.charge += c; rest -= c }
  s.battery = clamp(s.battery + rest, 0, cap)
}

/** Power that the ship would make at another amount of light. */
export function supplyAt(s: State, l: number): number {
  let kw = 0
  for (const m of s.mods) if (!m.build && !m.off) { if (m.k === 'solar') kw += Math.min(SOLAR_MAX, SOLAR_KW * l) * (0.4 + 0.6 * m.cond / 100) * panel(s); if (m.k === 'reactor') kw += reactorKw(s) * (0.5 + 0.5 * m.cond / 100) }
  return kw
}
/** Power at another amount of light, with everything that is being built already in place. */
export function planned(s: State, l: number) {
  let a = supplyAt(s, l), b = demandAt(s, l)
  for (const m of s.mods) if (m.build) { if (m.k === 'solar') a += panelKw(s, l); else if (m.k === 'reactor') a += reactorKw(s); else if (m.k !== 'battery') b += SPEC[m.k].kw + 0.35 * (1 - Math.min(1, l)) }
  return { a, b }
}
/** What saving mode turns off. */
export const savedMods = (s: State) => s.mods.filter((m) => !isOuter(m) && !m.build && !m.off && !['battery', 'reactor', 'airlock'].includes(m.k) && SPEC[m.k].shed > 4)
export const demandAt = (s: State, l: number) => s.mods.reduce((n, m) => n + (m.k === 'refinery' ? SPEC.refinery.kw : loadOf(s, m, l)), 0)

// --- Air, water, food ------------------------------------------------------
function resourceStep(s: State) {
  const n = alive(s).length, eff = (m: Module) => 0.45 + 0.55 * m.cond / 100
  change(s, 'oxygen', 'crew', -0.035 * n)
  s.co2 += 0.25 * n
  const cap = capacity(s)
  for (const m of ready(s, 'air')) {
    s.co2 -= Math.min(s.co2, 2.6 * eff(m))
    if (s.res.oxygen < cap.oxygen * 0.92 && s.res.water > 0.2) { const o = Math.min(0.32 * eff(m), cap.oxygen - s.res.oxygen); change(s, 'oxygen', 'air', o); change(s, 'water', 'air', -o * 0.5) }
  }
  s.co2 = clamp(s.co2)
  // People save water by themselves when the tank is almost empty.
  const use = (s.res.water < cap.water * 0.08 ? 0.2 : s.policy.rations ? 0.32 : 0.42) * n; let back = 0
  const used = -change(s, 'water', 'crew', -use)
  s.dry = clamp(s.dry + (used < use * 0.7 ? 1 : -2), 0, 200)
  for (const m of ready(s, 'water')) back += 8 * 0.42 * eff(m)
  change(s, 'water', 'water', Math.min(used, back) * (hasTech(s, 'loop') ? 0.98 : hasTech(s, 'water2') ? 0.94 : 0.9))
  for (const m of s.mods) if (m.k === 'greenhouse' && !m.build) {
    if (!works(m)) { m.tend = Math.max(0, m.tend - 0.7); continue }
    m.tend = Math.max(0, m.tend - 1.3)
    if (s.res.water <= 0) continue
    const wet = (linked(s, m, 'wet') ? 1.1 : 1) * (talent(s, 'harvest') ? 1.15 : 1) * (knows(s, 'plain') ? 1.15 : 1), g = m.tend / 100 * eff(m)
    change(s, 'food', 'greenhouse', 0.22 * g * wet); change(s, 'oxygen', 'greenhouse', 0.03 * g); change(s, 'water', 'greenhouse', s.res.food >= capacity(s).food * 0.98 ? -0.01 : s.custom === 'garden' ? -0.052 : -0.04) // With a full store the gardener keeps the plants small.
    s.co2 = clamp(s.co2 - 0.2 * g)
  }
  const eat = 0.075 * n * (s.policy.rations ? 0.7 : 1) * (s.custom === 'table' ? 1.08 : 1)
  s.unfed = 1 + change(s, 'food', 'crew', -eat) / Math.max(eat, 1e-9)
  if (s.res.ice > 0 && s.res.water < cap.water * 0.7 && ready(s, 'water').length) { const i = Math.min(s.res.ice, 0.15); change(s, 'ice', 'melt', -i); change(s, 'water', 'melt', i * 100) }
  const r = ready(s, 'refinery')[0]
  if (r && refining(s)) { const i = -change(s, 'ice', 'refine', -0.24 * eff(r)); change(s, 'fuel', 'refine', i * (linked(s, r, 'pipe') ? 0.96 : 0.8)); change(s, 'oxygen', 'refine', i * 2) }
}

// --- Wear and faults -------------------------------------------------------
const NEED: Record<FaultKind, number> = { fault: 10, leak: 12, fire: 3, breach: 16 }
export function breakMod(s: State, m: Module, k: FaultKind) {
  if (m.fault || m.build) return
  m.fault = { k, need: NEED[k] * between(s, 0.8, 1.35), done: 0, age: 0, parts: null }; s.rev++
  const mp = { mod: '@mod.' + m.k }
  if (k === 'breach') {
    change(s, 'oxygen', 'breach', -7)
    for (const p of alive(s)) if (p.at === m.id) { hurt(s, p, 'injury', between(s, 15, 38)); log(s, 'hurtBreach', { ...who(p), ...mp }, 3) }
  }
  log(s, 'fault.' + k, mp, 3); halt(s, 'fault')
}
function kindOf(s: State, m: Module): FaultKind {
  const r = rand(s)
  if (m.k === 'water') return r < 0.5 ? 'leak' : 'fault'
  if (m.k === 'air' || m.k === 'airlock' || m.k === 'refinery') return r < 0.3 ? 'leak' : 'fault'
  if (['battery', 'workshop', 'greenhouse', 'reactor', 'lab', 'common'].includes(m.k)) return r < 0.22 ? 'fire' : 'fault'
  return isOuter(m) || r < 0.85 ? 'fault' : 'leak'
}
function faultStep(s: State) {
  const lv = LEVEL[s.level], l = light(s), heat = Math.max(1, 1 + (l - 1.7) * 0.36), slow = (talent(s, 'tuner') ? 0.85 : 1) * (knows(s, 'rich') ? 0.85 : 1), eyes = s.custom === 'watch' ? 0.7 : 1
  for (const m of s.mods) {
    if (m.build) continue
    if (m.fault) {
      const f = m.fault; f.age++
      if (f.k === 'fire') {
        m.cond = Math.max(4, m.cond - 2); change(s, 'oxygen', 'fire', -0.4)
        if (f.age > 5 && chance(s, 0.1)) { const n = near(s, m).filter((q) => !isOuter(q) && !q.fault && !q.build); if (n.length) breakMod(s, pick(s, n), 'fire') }
        if (m.cond <= 4) { m.fault = null; s.rev++; breakMod(s, m, 'fault') }
      } else if (f.k === 'leak') { if (m.k === 'water') change(s, 'water', 'leak', -2.6); else change(s, 'oxygen', 'leak', -0.45) }
      continue
    }
    const busy = m.k !== 'drive' || s.flight?.kind === 'cruise'
    if (!busy) continue
    m.cond = Math.max(2, m.cond - 0.0145 * (SPEC[m.k].wear ?? 1) * slow * lv.fail * (isOuter(m) ? heat : 1 + (heat - 1) * 0.45))
    if (s.t > 400 && chance(s, 3.6e-5 * eyes * lv.fail * Math.exp((85 - m.cond) / 22))) breakMod(s, m, kindOf(s, m))
  }
  // The first fault comes on the first flight, so that the player learns it on a safe day.
  if (!s.flags.first && s.flight && s.t > 60) { s.flags.first = 1; const m = s.mods.find((m) => m.k === 'water' && !m.fault); if (m) { breakMod(s, m, 'fault'); m.fault!.need = 6 } }
  if (s.t >= s.nextHit) {
    s.nextHit = s.t + Math.round(between(s, 120, 330) * 24 / lv.fail * (SKY[s.sys]?.includes('dust') ? 0.45 : 1) * (talent(s, 'lookout') ? 1.6 : 1) * (knows(s, 'dust') ? 1.5 : 1))
    const list = s.mods.filter((m) => !m.build && !m.fault && m.k !== 'drive'), edge = list.filter((m) => near(s, m).length < 4)
    if (edge.length) { const m = pick(s, edge); breakMod(s, m, isOuter(m) ? 'fault' : 'breach') }
  }
}

// --- Radiation -------------------------------------------------------------
function stormStep(s: State) {
  const lv = LEVEL[s.level], l = light(s)
  if (!s.storm && s.t >= s.nextStorm) {
    const sky = SKY[s.sys] ?? [], wild = sky.includes('flare')
    s.nextStorm = s.t + Math.round(between(s, 70, 190) * 24 / lv.event * (wild ? 0.4 : sky.includes('quiet') ? 1.8 : 1) * (l > 1.7 ? 0.5 : 1))
    // Flares of a red dwarf carry much more than its faint light suggests.
    const power = between(s, 4, 11) * Math.max(wild ? 0.5 : 0, Math.min(6, l)) * (hasTech(s, 'shield2') ? 0.65 : 1) * (knows(s, 'flare') ? 0.75 : 1) * lv.harm
    if (power > 0.9) { s.storm = { warn: 12, left: Math.round(between(s, 14, 34)), power }; log(s, 'stormSoon', {}, 3); halt(s, 'storm'); if (s.policy.autoShelter) s.flags.autoShelter = 1 }
  }
  if (s.storm) {
    if (s.storm.warn > 0) { s.storm.warn--; if (s.storm.warn === 1 && s.flags.autoShelter) s.shelter = true }
    else if (--s.storm.left <= 0) { s.storm = null; if (s.shelter) s.shelter = false; delete s.flags.autoShelter; log(s, 'stormEnd', {}, 1) }
  }
  const storm = s.storm && s.storm.warn === 0 ? s.storm.power : 0, base = ambient(s) + storm, hot = new Set<number>()
  for (const m of s.mods) if (m.k === 'reactor' && works(m)) for (const n of near(s, m)) hot.add(n.id)
  for (const p of alive(s)) { const d = base * shield(s, p) + (hot.has(p.at) ? 0.05 : 0); p.dose += d; p.acute += d }
}

// --- Flight ----------------------------------------------------------------
const COAST = 0.4
function moveStep(s: State) {
  const f = s.flight
  if (!f) {
    if (s.at && s.t % 6 === 0) s.pos = posAU(s.at, jd(s))
    // The crew also looks from orbit. It is slow, but it needs no probe.
    if (s.at && s.t % 24 === 0) for (const x of sitesOf(s, s.at)) if (x.cert < 0.56) { const old = x.cert; x.cert = Math.min(0.56, x.cert + (talent(s, 'surveyor') ? 0.016 : 0.008)); if (old < MINE_CERT && x.cert >= MINE_CERT) { log(s, 'surveyed', { res: '@res.' + x.k, body: '@body.' + s.at }, 1); halt(s, 'surveyed') } }
    // Without a laboratory the crew still looks out of the window.
    if (s.at && s.t % 24 === 0) survey(s, 1.5)
    return
  }
  if (f.kind === 'needle') { if (++f.prog >= f.total) arriveStar(s, f.toSys); return }
  // Without the drive the ship still coasts. It never stops for good in a dark place.
  const push = s.mods.some((m) => m.k === 'drive' && works(m)) ? 1 : COAST
  if (f.delay > 0) { f.delay--; return }
  s.nav = Math.max(0, s.nav - 1.6)
  const before = s.pos
  f.prog += (0.7 + 0.3 * Math.min(1, s.nav / 55)) * push
  s.pos = shipPos(f, s.t); s.stats.km += len(sub(s.pos, before)) * 149597870.7
  if (f.prog >= f.total) arrive(s, f.dest)
}
function arrive(s: State, dest: string) {
  s.flight = null; s.flags.arrived = s.t
  if (dest === EDGE) { s.at = null; log(s, 'atEdge', {}, 1); halt(s, 'arrive'); return }
  s.at = dest; s.pos = posAU(dest, jd(s)); s.mining = null
  const first = !s.visited.includes(dest), b = BODIES[dest]
  for (const x of sitesOf(s, dest)) x.cert = Math.max(x.cert, 0.4)
  if (first) { s.visited.push(dest); s.knowledge += b.kind === 'moon' ? 5 : 7; for (const p of alive(s)) p.boost += 6 }
  log(s, first ? 'arriveFirst' : 'arrive', { body: '@body.' + dest }, 1); halt(s, 'arrive')
  if (dest === 'earth' && s.t - (s.flags.supply ?? -1e5) > 300 * 24) {
    s.flags.supply = s.t; const c = capacity(s)
    change(s, 'water', 'gift', c.water * 0.8 - s.res.water > 0 ? c.water * 0.8 - s.res.water : 0); change(s, 'food', 'gift', Math.max(0, c.food * 0.8 - s.res.food)); change(s, 'oxygen', 'gift', 200); change(s, 'fuel', 'gift', Math.max(0, 70 - s.res.fuel)); change(s, 'parts', 'gift', 20); change(s, 'metals', 'gift', 30)
    log(s, 'resupply', {}, 1)
  }
}
function arriveStar(s: State, to: string) {
  const f = s.flight!, e = needleEdge(to) * 1.01, a = rand(s) * Math.PI * 2
  s.sys = to; s.flight = null; s.at = null; s.pos = [Math.cos(a) * e, Math.sin(a) * e, 0]; s.stats.jumps++
  s.nextStorm = s.t + Math.round(between(s, 60, 150) * 24)
  s.knowledge += 15; for (const p of alive(s)) p.boost += 10
  log(s, 'arriveStar', { star: STAR[to].name, from: STAR[f.sys].name }, 1); halt(s, 'arriveStar')
}
/** Deposits come from the seed, so they are the same whenever they are looked at. */
export function sitesOf(s: State, id: string): Site[] {
  return (s.sites[id] ??= BODIES[id].sites.map((x, i) => {
    const r = seeded(s.seed, id + i), amount = Math.round(between(r, x.lo, x.hi))
    return { k: x.k, amount, left: amount, rich: Math.round(x.rich * between(r, 0.75, 1.25) * 100) / 100, cert: x.mark === 'known' ? 0.3 : x.mark === 'estimated' ? 0.18 : 0.1 }
  }))
}
export const MINE_CERT = 0.5
/** The range that the crew believes. It narrows with certainty and always holds the truth. */
export function siteRange(s: State, id: string, i: number): [number, number] {
  const x = sitesOf(s, id)[i], off = between(seeded(s.seed, id + 'o' + i), -0.6, 0.6), w = (1 - x.cert) * 0.75, used = x.amount - x.left
  const mid = x.amount * (1 + off * w)
  return [Math.max(0, Math.round(mid - x.amount * w - used)), Math.max(0, Math.round(mid + x.amount * w - used))]
}
function probeStep(s: State) {
  for (const p of s.probes) if (s.t >= p.t1) {
    const b = { body: '@body.' + p.target }
    if (s.goal > 2 && !talent(s, 'surveyor') && chance(s, 0.06)) { log(s, 'probeLost', b, 2); continue }
    for (const x of sitesOf(s, p.target)) x.cert = 1 - (1 - x.cert) * (1 - p.q)
    s.knowledge += 3; log(s, 'probeDone', b, 1); halt(s, 'probe:' + p.target)
  }
  if (s.probes.some((p) => s.t >= p.t1)) s.probes = s.probes.filter((p) => s.t < p.t1)
  if (s.drone && s.t >= s.drone.t) {
    s.drone = null
    change(s, 'water', 'gift', 500); change(s, 'food', 'gift', 350); change(s, 'oxygen', 'gift', 120); change(s, 'parts', 'gift', 25); change(s, 'metals', 'gift', 15); change(s, 'fuel', 'gift', 30)
    log(s, 'droneHere', {}, 1); halt(s, 'drone')
  }
}
function habitStep(s: State) {
  // Near Earth, supply ships keep the crew fed.
  if (s.at === 'earth' && s.t % 240 === 0) { const c = capacity(s); for (const r of ['water', 'food', 'oxygen'] as const) if (s.res[r] < c[r] * 0.55) change(s, r, 'gift', c[r] * 0.55 - s.res[r]) }
  if (hour(s) !== 18) return
  if (s.policy.autoCall && s.t - s.lastCall >= 14 * 24 && s.battery > batteryCap(s) * 0.5) callHome(s)
  if (s.policy.autoEvening && s.t - s.lastEvening >= 15 * 24 && s.res.food > 60 && !s.shelter) evening(s)
}

export function tick(s: State) {
  if (s.over || s.event) return
  s.t++
  decayFlow(s); moveStep(s); powerStep(s); resourceStep(s); faultStep(s); stormStep(s); probeStep(s); habitStep(s)
  const before = s.stats.lost
  crewStep(s)
  if (!alive(s).length) { s.over = { t: s.t, cause: s.crew.slice().sort((a, b) => (b.died?.t ?? 0) - (a.died?.t ?? 0))[0]?.died?.cause ?? 'illness' }; log(s, 'over', {}, 3); halt(s, 'over'); s.event = null; return }
  if (s.stats.lost > before) s.event = { id: 'farewell', t: s.t, who: [s.crew.filter((p) => p.died).sort((a, b) => b.died!.t - a.died!.t)[0].id] }
  eventStep(s, LEVEL[s.level].event)
  goalStep(s); learnStep(s)
  warnStep(s)
}
/** Early warnings that stop the clock once, not every hour. */
function warnStep(s: State) {
  if (s.t % 6) return
  const w = (k: string, bad: boolean, ok: boolean) => { if (bad && !s.flags['w' + k]) { s.flags['w' + k] = 1; log(s, 'low.' + k, {}, 3); halt(s, 'low') } else if (ok) delete s.flags['w' + k] }
  const c = capacity(s)
  w('oxygen', s.res.oxygen < c.oxygen * 0.25, s.res.oxygen > c.oxygen * 0.4)
  w('water', s.res.water < c.water * 0.15, s.res.water > c.water * 0.28)
  w('food', s.res.food < alive(s).length * 1.8 * 20, s.res.food > alive(s).length * 1.8 * 35)
  w('co2', s.co2 > 45, s.co2 < 25)
  w('power', s.battery < batteryCap(s) * 0.12 && s.power.supply < s.power.demand, s.battery > batteryCap(s) * 0.3)
}

// --- Commands: each returns an error key or null ---------------------------
type Err = string | null
export function depart(s: State, dest: string, mode: Mode): Err {
  if (s.flight?.kind === 'needle') return 'inNeedle'
  if (!s.mods.some((m) => m.k === 'drive' && !m.fault)) return 'noDrive'
  if (!ready(s, 'bridge').length) return 'noBridge'
  const p = plan(s, dest, mode); if (!p) return 'noPlan'
  if (p.fuel > s.res.fuel) return 'noFuel'
  change(s, 'fuel', 'depart', -p.fuel)
  s.flight = { kind: 'cruise', dest, from: p.from, edge: p.edge, total: p.hours, prog: 0, mode, sys: s.sys, toSys: s.sys, ta: p.ta, delay: 0 }
  s.at = null; s.mining = null; s.lamp = null; s.nav = Math.max(s.nav, 60)
  log(s, 'depart', dest === EDGE ? { body: '@edge' } : { body: '@body.' + dest }, 1)
  return null
}
export function jumpError(s: State, to: string): Err {
  const n = s.mods.find((m) => m.k === 'needle' && works(m)), ly = starDistance(s.sys, to)
  if (!n) return 'noNeedle'
  if (s.flight) return 'flying'
  if (to === s.sys) return 'noPlan'
  if (ly > reachOf(s)) return 'tooFar'
  if (len(s.pos) < needleEdge(s.sys)) return 'tooNear'
  if (n.charge < NEEDLE_KWH * 0.99) return 'noCharge'
  if (s.res.helium < jumpCost(s, to)) return 'noHelium'
  return null
}
export function jump(s: State, to: string): Err {
  const e = jumpError(s, to); if (e) return e
  const ly = starDistance(s.sys, to), n = s.mods.find((m) => m.k === 'needle')!
  change(s, 'helium', 'needle', -jumpCost(s, to)); n.charge = 0
  s.flight = { kind: 'needle', dest: to, from: { id: null, pos: s.pos, t: s.t, to: s.t, turn: 0, spin: 0 }, total: needleHours(ly), prog: 0, mode: 'normal', sys: s.sys, toSys: to, ta: 0, delay: 0 }
  s.at = null; s.mining = null; s.lamp = null; s.probes = []; s.drone = null; s.storm = null
  log(s, 'jump', { star: STAR[to].name }, 1)
  return null
}
export const PROBE = { parts: 4, fuel: 1 }
export function probeTime(s: State, id: string) {
  return Math.max(12, Math.ceil(meet(s.sys, { id: s.flight ? null : s.at, pos: s.pos, t: s.t }, (t) => posAU(id, jd({ t })), 30, 130).hours))
}
export function launchProbe(s: State, id: string): Err {
  if (!ready(s, 'probes').length) return 'noBay'
  if (BODIES[id]?.sys !== s.sys || s.flight?.kind === 'needle') return 'noPlan'
  if (s.res.parts < PROBE.parts) return 'noParts'
  if (s.res.fuel < PROBE.fuel) return 'noFuel'
  if (s.probes.length >= ready(s, 'probes').length * 2) return 'bayBusy'
  if (s.probes.some((p) => p.target === id)) return 'bayBusy'
  change(s, 'parts', 'probe', -PROBE.parts); change(s, 'fuel', 'probe', -PROBE.fuel)
  const h = probeTime(s, id)
  s.probes.push({ id: s.nextId++, target: id, t0: s.t, t1: s.t + h, q: hasTech(s, 'probe2') ? 0.75 : 0.5, from: s.pos, to: posAU(id, jd(s) + h / 24) })
  log(s, 'probeGo', { body: '@body.' + id }, 0)
  return null
}
export function setMining(s: State, i: number | null): Err {
  if (i === null) { s.mining = null; return null }
  const x = s.at && sitesOf(s, s.at)[i]
  if (!x) return 'noPlan'
  if (x.cert < MINE_CERT) return 'needProbe'
  if (x.left <= 0) return 'empty'
  s.mining = i; return null
}
export const metalsFor = (s: State, k: Kind) => Math.ceil(SPEC[k].metals * (knows(s, 'poor') ? 0.8 : 1))
export function build(s: State, k: Kind, x: number, y: number): Err {
  const sp = SPEC[k]
  if (sp.fixed) return 'cellTaken'
  if (s.knowledge < sp.know) return 'locked'
  if (k === 'needle' && s.mods.some((m) => m.k === 'needle')) return 'onlyOne'
  const e = placeError(s, k, x, y); if (e) return e
  if (s.res.metals < metalsFor(s, k)) return 'noMetals'
  if (s.res.parts < sp.parts) return 'noParts'
  change(s, 'metals', 'build', -metalsFor(s, k)); change(s, 'parts', 'build', -sp.parts)
  s.mods.push({ ...newMod(s, k, x, y), on: false, tend: 30, build: { need: sp.hours, done: 0, paid: metalsFor(s, k) } }); s.rev++
  log(s, 'buildGo', { mod: '@mod.' + k })
  return null
}
/** Takes a module apart. Half of the material comes back. */
export function scrapError(s: State, id: number): Err {
  const m = mod(s, id); if (!m || SPEC[m.k].fixed) return 'fixed'
  if (m.build) return null
  if (['air', 'water', 'quarters'].includes(m.k) && count(s, m.k) < 2) return 'lastOne'
  const rest = s.mods.filter((q) => q !== m), seen = new Set<Module>(), q = [rest.find((r) => r.k === 'bridge')!]
  while (q.length) { const c = q.pop()!; if (seen.has(c)) continue; seen.add(c); if (isOuter(c)) continue; for (const r of rest) if (Math.abs(r.x - c.x) + Math.abs(r.y - c.y) === 1) q.push(r) }
  return seen.size < rest.length ? 'wouldSplit' : null
}
export function scrap(s: State, id: number): Err {
  const e = scrapError(s, id); if (e) return e
  const m = mod(s, id)!, k = m.build ? 1 : 0.5
  s.mods = s.mods.filter((q) => q !== m); s.rev++
  change(s, 'metals', 'scrap', m.build ? m.build.paid ?? metalsFor(s, m.k) : SPEC[m.k].metals * k); change(s, 'parts', 'scrap', SPEC[m.k].parts * k)
  const b = s.mods.find((q) => q.k === 'bridge')!.id
  for (const p of s.crew) { if (p.at === id) p.at = b; if (p.order?.mod === id) p.order = null; if (p.task.mod === id) p.task = { k: 'rest', mod: b, why: 'idle' } }
  const cap = capacity(s); for (const r in cap) { const over = s.res[r as 'water'] - cap[r as 'water']; if (over > 0) change(s, r as 'water', 'scrap', -over) }
  log(s, 'scrapped', { mod: '@mod.' + m.k })
  return null
}
export function toggle(s: State, id: number) { const m = mod(s, id); if (m && !m.build) { m.off = !m.off; powerStep(s, false) } }
export function setDuty(s: State, id: number, d: Duty, v: number) { const p = s.crew.find((p) => p.id === id); if (p) p.duty[d] = ((v % 4) + 4) % 4 }
export function order(s: State, id: number, t: Omit<Task, 'why'> | null): Err {
  const p = s.crew.find((p) => p.id === id && p.alive); if (!p) return 'noPlan'
  if (p.critical) return 'tooSick'
  p.order = t && { ...t, why: 'order' }; return null
}
export function setPolicy(s: State, p: Partial<Policy>) { Object.assign(s.policy, p); powerStep(s, false) }
export function callError(s: State): Err { return chain(s) === null || s.flight?.kind === 'needle' ? 'tooFarHome' : s.battery < 60 ? 'noPower' : s.t - s.lastCall < 7 * 24 && s.lastCall > 0 ? 'tooSoon' : null }
export function callHome(s: State): Err {
  const e = callError(s); if (e) return e
  s.battery -= 40; s.lastCall = s.t; for (const p of alive(s)) p.boost += 5
  log(s, 'called', {}, 0); return null
}
export const eveningError = (s: State): Err => s.res.food < 12 ? 'noFood' : s.t - s.lastEvening < 10 * 24 ? 'tooSoon' : s.shelter ? 'inShelter' : null
export function evening(s: State): Err { const e = eveningError(s); if (e) return e; change(s, 'food', 'evening', -6); s.gather = 4; s.lastEvening = s.t; log(s, 'evening', {}, 0); return null }
export function setShelter(s: State, on: boolean) { s.shelter = on }
export function helpError(s: State): Err { return chain(s) === null || s.flight?.kind === 'needle' ? 'tooFarHome' : s.drone ? 'onWay' : s.t - s.lastHelp < 400 * 24 ? 'tooSoon' : null }
export const helpTime = (s: State) => s.sys !== 'sol' ? Math.round(24 * (30 + 12 * (chain(s) ?? 0))) : Math.round(48 + flightTime(Math.max(0.003, len(sub(s.pos, posAU('earth', jd(s))))), 25, 140).hours)
export function callHelp(s: State): Err { const e = helpError(s); if (e) return e; s.lastHelp = s.t; s.drone = { t: s.t + helpTime(s) }; log(s, 'helpGo', {}, 1); return null }

export { askHarbour, HARBOUR, harbourError, LIGHT, lightError, startLight }
export { ambient, answer, openTasks, W, H, batteryCap as batteryCapOf, capacity, count, placeError, ready, SPEC }
export const save = (s: State) => JSON.stringify(s)
export function load(text: string): State | null {
  return read(text).s
}
/** Reads a save. Older versions are brought up to date. `err` says why a text cannot be opened. */
export function read(text: string): { s: State | null; err: 'notSave' | 'newer' | 'broken' | null } {
  let s: State
  try { s = JSON.parse(text) } catch { return { s: null, err: 'notSave' } }
  if (!s || typeof s !== 'object' || typeof s.v !== 'number' || !Array.isArray(s.mods) || !Array.isArray(s.crew)) return { s: null, err: 'notSave' }
  if (s.v > VERSION) return { s: null, err: 'newer' }
  if (s.mods.length > W * H || s.crew.length > 60) return { s: null, err: 'broken' }
  try {
    const blank = newGame(1)
    if (s.v < 3) { s.custom = null; s.lights = []; s.lamp = null; s.survey = {}; s.pages = []; s.harbour = null; s.goal = nextGoal(s) }
    for (const k in blank) if (!(k in s)) return { s: null, err: 'broken' }
    if (s.v < 2 && s.flight?.kind === 'needle') { const f = s.flight; f.from = { ...f.from, to: f.from.t, turn: 0, spin: 0 }; f.ta ??= 0; f.delay ??= 0 }
    if (s.v < 2 && s.flight?.kind === 'cruise') { const f = s.flight; f.from = aim(f.sys, { ...f.from, to: f.from.t, turn: 0, spin: 0 }, f.dest, f.edge, f.total) }
    s.v = VERSION
    if (!sound(s, blank)) return { s: null, err: 'broken' }
    // A damaged save shows itself in the first hours. Try them on a copy.
    const c = structuredClone(s); c.event = null; if (!c.over) for (let i = 0; i < 24; i++) { c.pause = null; tick(c) } alive(c).forEach((p) => p.name.length)
    for (const v of [...Object.values(c.res), c.battery, c.t, ...c.pos]) if (!Number.isFinite(v)) return { s: null, err: 'broken' }
  } catch { return { s: null, err: 'broken' } }
  return { s, err: null }
}
