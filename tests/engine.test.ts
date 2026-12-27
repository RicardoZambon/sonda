import { describe, expect, it } from 'vitest'
import { alerts } from '../src/engine/alerts'
import { alive, change, daysLeft } from '../src/engine/core'
import { openTasks } from '../src/engine/crew'
import { answer, canChoose, EVENT, EVENTS } from '../src/engine/events'
import { needleHelium, plan, share, starDistance, wayPoint } from '../src/engine/flight'
import * as G from '../src/engine/game'
import { NEEDLE_KWH, NEEDLE_LY, paths, SPEC, walk } from '../src/engine/modules'
import { len, lightAt, posAU, sub } from '../src/engine/orbits'
import { BODIES, STARS } from '../src/engine/bodies'
import type { Kind, State } from '../src/engine/types'

const run = (s: State, h: number) => { for (let i = 0; i < h && !s.over; i++) { if (s.event) answer(s, EVENT[s.event.id].choices.find((c) => canChoose(s, c.k))!.k); s.pause = null; G.tick(s) } return s }
const first = (s: State, k: Kind) => s.mods.find((m) => m.k === k)!
/** A ship where nothing breaks by chance. */
const quiet = (seed = 1) => { const s = G.newGame(seed, 'calm'); s.nextEvent = s.nextStorm = s.nextHit = 1e9; return s }

describe('light and power', () => {
  it('falls with the square of the distance', () => {
    expect(lightAt('sol', [1, 0, 0])).toBeCloseTo(1, 6); expect(lightAt('sol', [2, 0, 0])).toBeCloseTo(0.25, 6); expect(lightAt('sol', [0, 5.2, 0])).toBeCloseTo(1 / 27.04, 6)
  })
  it('gives less solar power far away and none inside a stitch', () => {
    const s = quiet(), m = first(s, 'solar'); expect(G.solarOut(s, m, 1)).toBeCloseTo(4 * G.solarOut(s, m, 0.25), 6); expect(G.solarOut(s, m, 0)).toBe(0)
  })
  it('keeps air on the longest when power runs out', () => {
    const s = quiet(); s.battery = 0; for (const m of s.mods) if (m.k === 'solar') m.off = true
    first(s, 'solar').off = false; s.pos = [1.1, 0, 0]; s.at = null
    G.powerStep(s); expect(s.power.short).toBe(true); expect(first(s, 'air').on).toBe(true); expect(first(s, 'workshop').on).toBe(false)
  })
})

describe('resources', () => {
  it('explains each change: the stock equals the sum of its causes', () => {
    const s = quiet(); s.pause = null
    for (const r of ['water', 'food', 'oxygen', 'parts'] as const) {
      s.res[r] = 20; const before = 20; s.flowT = 1e9; s.flow = {}; change(s, r, 'crew', -5); change(s, r, 'gift', 3)
      expect(s.res[r]).toBeCloseTo(before - 2, 6); expect(Object.keys(s.flow[r]).sort()).toEqual(['crew', 'gift'])
    }
  })
  it('never goes below zero or above the room on board', () => {
    const s = quiet(); change(s, 'food', 'crew', -1e6); expect(s.res.food).toBe(0); change(s, 'food', 'gift', 1e6); expect(s.res.food).toBe(G.capacity(s).food)
  })
  it('knows how many days a stock lasts', () => {
    const s = run(quiet(), 24 * 5); G.depart(s, 'mars', 'normal'); run(s, 24 * 20)
    const d = daysLeft(s, 'food'), f = s.res.food; expect(d).toBeGreaterThan(30); run(s, 24 * 10)
    expect(f - s.res.food).toBeGreaterThan(f / d * 10 * 0.6); expect(f - s.res.food).toBeLessThan(f / d * 10 * 1.6)
  })
  it('turns ice into water, and the refinery leaves a reserve', () => {
    const s = quiet(); s.res.ice = 20; s.res.water = 300; s.at = null; run(s, 48); expect(s.res.ice).toBeLessThan(20); expect(s.res.water).toBeGreaterThan(300)
  })
})

describe('faults and repair', () => {
  it('sends the person in charge, uses parts and brings the module back', () => {
    const s = run(quiet(), 3), m = first(s, 'air'), parts = s.res.parts
    G.breakMod(s, m, 'fault'); expect(m.fault).toBeTruthy()
    run(s, 2); const who = alive(s).filter((p) => p.task.k === 'fix'); expect(who.length).toBeGreaterThan(0)
    expect(alerts(s)[0]).toMatchObject({ mod: m.id, lv: 3 }); expect(alerts(s)[0].by).toEqual(who.map((p) => p.id))
    run(s, 60); expect(m.fault).toBeNull(); expect(s.stats.fixed).toBe(1); expect(s.res.parts).toBeLessThan(parts)
  })
  it('without parts makes a slow patch instead of a dead end', () => {
    const s = run(quiet(), 3), m = first(s, 'water'); s.res.parts = 0; s.res.metals = 0; G.breakMod(s, m, 'fault')
    run(s, 24 * 8); expect(m.fault).toBeNull(); expect(s.log.some((l) => l.k === 'patched')).toBe(true)
  })
  it('a breach closes the way', () => {
    const s = quiet(), m = first(s, 'quarters'); const a = first(s, 'storage').id, b = first(s, 'common').id, was = walk(s, a, b)
    G.breakMod(s, m, 'breach'); expect(walk(s, a, b)).toBeGreaterThan(was)
  })
  it('worn modules break more often', () => {
    const faults = (cond: number) => { let n = 0; for (let seed = 1; seed <= 6; seed++) { const s = quiet(seed); for (const p of s.crew) p.duty.repair = 0; for (let h = 0; h < 24 * 60; h++) { for (const m of s.mods) { m.cond = cond; if (m.fault) { n++; m.fault = null; s.rev++ } } run(s, 1) } } return n }
    expect(faults(25)).toBeGreaterThan(faults(95))
  })
})

describe('crew', () => {
  it('works by duty and says why', () => {
    const s = quiet(); let duty = 0; for (let h = 0; h < 48; h++) { run(s, 1); for (const p of s.crew) { expect(p.task.why).toBeTruthy(); if (p.task.why === 'duty') duty++ } } expect(duty).toBeGreaterThan(12)
  })
  it('a person with no dots never takes that work', () => {
    const s = quiet(); for (const p of s.crew) p.duty.grow = p.id === 3 ? 0 : 1
    for (let h = 0; h < 24 * 6; h++) { run(s, 1); expect(s.crew.find((p) => p.id === 3)!.task.k).not.toBe('tend') }
  })
  it('follows a direct order and then goes back to its own work', () => {
    const s = run(quiet(), 4), p = s.crew[0], m = first(s, 'air'); p.fatigue = 5; m.cond = 70
    expect(G.order(s, p.id, { k: 'maintain', mod: m.id })).toBeNull(); run(s, 1); expect(p.task).toMatchObject({ k: 'maintain', mod: m.id, why: 'order' })
    run(s, 72); expect(p.order).toBeNull()
  })
  it('sleeps when tired and heals when treated', () => {
    const s = run(quiet(), 2), p = s.crew[1]; p.fatigue = 95; run(s, 1); expect(p.task.k).toBe('sleep')
    p.conds.push({ k: 'illness', sev: 40, seen: false }); run(s, 24 * 12); expect(p.conds.length).toBe(0); expect(p.alive).toBe(true)
  })
  it('dies only after a warning with time to act', () => {
    const s = quiet(); s.at = null; s.lastHelp = 0; s.res.food = 0; for (const m of s.mods) if (m.k === 'greenhouse') m.off = true
    let warned = -1; const keep = () => { s.res.food = 0 }
    for (let h = 0; h < 24 * 200 && !s.stats.lost; h++) { keep(); if (warned < 0 && s.crew.some((p) => p.critical)) warned = s.t; run(s, 1) }
    expect(warned).toBeGreaterThan(24 * 10); expect(s.t - warned).toBeGreaterThan(48); expect(s.crew.find((p) => !p.alive)!.died!.cause).toBe('hunger')
  })
  it('puts the cause before the people who suffer from it', () => {
    const s = run(quiet(), 5); s.res.food = 0; for (const p of s.crew) p.critical = 5
    const k = alerts(s).map((a) => a.k); expect(k.indexOf('out.food')).toBeLessThan(k.indexOf('criticalMany')); expect(k).not.toContain('critical')
  })
  it('half of the food keeps everyone alive', () => {
    const s = quiet(); s.res.food = 0; s.at = null; s.pos = [1, 0, 0]; run(s, 24 * 90); expect(s.stats.lost).toBe(0)
  })
})

describe('ship plan', () => {
  it('refuses bad places and accepts good ones', () => {
    const s = quiet(), b = first(s, 'bridge'), d = first(s, 'drive')
    expect(G.placeError(s, 'lab', b.x + 1, b.y)).toBe('view'); expect(G.placeError(s, 'lab', d.x - 1, d.y)).toBe('exhaust'); expect(G.placeError(s, 'lab', b.x, b.y)).toBe('cellTaken')
    let n = 0; for (let x = 0; x < G.W; x++) for (let y = 0; y < G.H; y++) if (!G.placeError(s, 'lab', x, y)) n++; expect(n).toBeGreaterThan(4)
  })
  it('builds with material, time and people', () => {
    const s = run(quiet(), 2); s.res.metals = 90
    let spot: [number, number] | null = null; for (let x = 0; x < G.W; x++) for (let y = 0; y < G.H; y++) if (!spot && !G.placeError(s, 'medbay', x, y)) spot = [x, y]
    const cap = s.res.metals; expect(G.build(s, 'medbay', ...spot!)).toBeNull(); expect(s.res.metals).toBe(cap - SPEC.medbay.metals); expect(openTasks(s).some((o) => o.k === 'build')).toBe(true)
    run(s, 24 * 14); expect(G.count(s, 'medbay')).toBe(1)
  })
  it('does not split the ship', () => {
    const s = quiet(); for (const m of [...s.mods]) if (!G.scrapError(s, m.id)) { const c = structuredClone(s); G.scrap(c, m.id); expect(paths(c).live.size).toBe(c.mods.length) }
  })
})

describe('exploration', () => {
  it('flies to the Moon in days and stays near Earth', () => {
    const s = run(quiet(), 2); expect(G.depart(s, 'moon', 'normal')).toBeNull(); let far = 0; for (let h = 0; h < 24 * 20 && !s.at; h++) { run(s, 1); far = Math.max(far, Math.abs(G.light(s) - 1)) }
    expect(s.at).toBe('moon'); expect(s.t / 24).toBeLessThan(14); expect(far).toBeLessThan(0.05)
  })
  it('a route to the far side bends round the Sun', () => { const s = quiet(); for (const id of ['mercury', 'venus', 'mars', 'psyche', 'ceres']) { const p = plan(s, id, 'normal')!; expect(p.minSun, id).toBeGreaterThan(0.2) } })
  it('a probe raises certainty, and the true amount is inside the range', () => {
    const s = run(quiet(), 2); s.mods.push({ ...first(s, 'airlock'), id: s.nextId++, k: 'probes', x: 3, y: 3 }); s.rev++
    expect(G.launchProbe(s, 'moon')).toBeNull(); run(s, 24 * 12);
    const x = G.sitesOf(s, 'moon')[0], [lo, hi] = G.siteRange(s, 'moon', 0); expect(x.cert).toBeGreaterThanOrEqual(0.5); expect(lo).toBeLessThanOrEqual(x.left); expect(hi).toBeGreaterThanOrEqual(Math.floor(x.left))
  })
  it('the Needle asks for charge, helium and distance', () => {
    const s = quiet(); expect(G.jumpError(s, 'proxima')).toBe('noNeedle')
    s.mods.push({ ...first(s, 'lab') ?? first(s, 'bridge'), id: s.nextId++, k: 'needle', x: 7, y: 3, charge: NEEDLE_KWH }); for (const m of s.mods) if (m.k === 'solar') m.k = 'reactor'; s.rev++; s.at = null; expect(G.jumpError(s, 'proxima')).toBe('tooNear')
    s.pos = [25, 0, 0]; expect(G.jumpError(s, 'proxima')).toBe('noHelium'); s.res.helium = needleHelium(starDistance('sol', 'proxima')); expect(starDistance('sol', 'proxima')).toBeLessThan(NEEDLE_LY)
    expect(G.jump(s, 'proxima')).toBeNull(); run(s, 24 * 60); expect(s.sys).toBe('proxima')
  })
})

describe('events and saves', () => {
  it('each choice of each event runs and leaves a sound state', () => {
    for (const e of EVENTS) for (const c of e.choices) for (let seed = 1; seed <= 4; seed++) {
      const s = run(G.newGame(seed), 30); s.event = { id: e.id, t: s.t, who: [1, 2, 3], body: 'moon', n: seed * 24 }
      if (!canChoose(s, c.k)) continue
      answer(s, c.k); for (const v of [...Object.values(s.res), s.battery, s.knowledge]) { expect(Number.isFinite(v), e.id + c.k).toBe(true); expect(v).toBeGreaterThanOrEqual(0) } run(s, 5)
    }
  })
  it('a rescue brings a new person on board', () => { const s = run(quiet(), 5), n = alive(s).length; s.event = { id: 'capsule', t: s.t, who: [] }; answer(s, 'open'); expect(alive(s).length).toBe(n + 1); expect(s.stats.rescued).toBe(1) })
  it('a saved voyage goes on exactly as the unsaved one', () => {
    const a = run(G.newGame(9), 24 * 3); G.depart(a, 'mars', 'normal'); run(a, 24 * 30); const b = G.load(G.save(a))!; expect(b).toEqual(a); run(a, 24 * 60); run(b, 24 * 60); expect(G.save(b)).toBe(G.save(a))
  })
  it('refuses a broken file', () => { expect(G.load('{')).toBeNull(); expect(G.load('{"v":1}')).toBeNull(); expect(G.load('null')).toBeNull() })
})
describe('found in review', () => {
  it('commands move no energy', () => {
    const s = run(quiet(), 5), b = s.battery; for (let i = 0; i < 50; i++) { G.setPolicy(s, {}); G.toggle(s, first(s, 'workshop').id) } expect(s.battery).toBe(b)
  })
  it('a dark ship still arrives', () => {
    const s = run(quiet(), 5); G.depart(s, 'mars', 'normal')
    for (let h = 0; h < 24 * 500 && !s.at; h++) { s.battery = 0; for (const m of s.mods) if (m.k === 'solar') m.off = true; for (const p of s.crew) { p.health = 100; p.conds = []; p.critical = 0 } s.co2 = 0; s.res.food = s.res.water = s.res.oxygen = 200; run(s, 1); if (h === 200) expect(alerts(s).some((a) => a.k === 'drift')).toBe(true) }
    expect(s.at).toBe('mars')
  })
  it('people sleep during a long shelter order', () => {
    const s = run(quiet(), 5); G.setShelter(s, true); run(s, 24 * 12); expect(Math.max(...s.crew.map((p) => p.fatigue))).toBeLessThan(95)
  })
  it('birthdays keep their date', () => {
    const s = quiet(), days: Record<number, number[]> = {}; s.nextEvent = 1e9
    for (let h = 0; h < 24 * 1500 && !s.over; h++) { s.res.food = 500; if (s.event?.id === 'birthday') (days[s.event.who[0]] ??= []).push(Math.floor((s.t / 24) % 365.25)); run(s, 1) }
    expect(Object.keys(days).length).toBeGreaterThan(0); for (const d of Object.values(days)) expect(new Set(d).size).toBe(1)
  })
  it('stock fits the ship after a store is taken apart', () => {
    const s = quiet(); s.res.water = G.capacity(s).water; const m = s.mods.find((m) => m.k === 'storage' && !G.scrapError(s, m.id))!; G.scrap(s, m.id); expect(s.res.water).toBeLessThanOrEqual(G.capacity(s).water)
  })
  it('offers help only when help can come', () => { const s = quiet(); s.sys = 'proxima'; s.res.food = 0; expect(alerts(s).some((a) => a.act === 'help' || a.act === 'call')).toBe(false) })
  it('each star can be reached, and its ice field pays for the way out', () => {
    const seen = new Set(['sol']); for (let n = 0; n < seen.size + 1; n++) for (const a of [...seen]) for (const b of STARS) if (starDistance(a, b.id) <= NEEDLE_LY) seen.add(b.id)
    expect(STARS.filter((x) => !seen.has(x.id)).map((x) => x.id)).toEqual([])
    for (const x of STARS.slice(1)) { const min = Math.min(...STARS.filter((y) => y.id !== x.id).map((y) => needleHelium(starDistance(x.id, y.id)))); expect(BODIES[x.id + '/x'].sites.find((q) => q.k === 'helium')!.lo).toBeGreaterThanOrEqual(min) }
  })
  it('a flight never jumps from side to side, for any start day', () => {
    for (let day = 0; day < 1500; day += 97) for (const id of ['mercury', 'venus', 'mars', 'eros', 'ceres', 'callisto', 'titan']) for (const mode of ['eco', 'normal', 'fast'] as const) {
      const s = G.newGame(1); s.t = 6 + day * 24; s.pos = posAU('earth', 2466793.5 + s.t / 24)
      const p = plan(s, id, mode)!, at = (h: number) => wayPoint('sol', p.from, id, undefined, share(h, p.hours, p.ta), s.t + h)
      expect(len(sub(at(0), s.pos))).toBeLessThan(1e-6)
      expect(len(sub(at(p.hours), posAU(id, 2466793.5 + (s.t + p.hours) / 24)))).toBeLessThan(1e-6)
      let last = at(0), most = 0
      for (let h = 12; h <= p.hours; h += 12) { const q = at(h); most = Math.max(most, len(sub(q, last)) * 149597870.7 / 43200); last = q }
      expect(most, `${id} ${mode} day ${day}, km/s`).toBeLessThan(220)
    }
  })
})
