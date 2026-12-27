import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { alive } from '../src/engine/core'
import { bedOf, moodTarget } from '../src/engine/crew'
import { answer, canChoose, EVENT, EVENTS } from '../src/engine/events'
import { plan, starDistance } from '../src/engine/flight'
import * as G from '../src/engine/game'
import { SKY, STARS } from '../src/engine/bodies'
import { GOALS, goalStep } from '../src/engine/goals'
import { chain, chained, foundHarbour, HARBOUR, jumpCost, knows, LESSONS, lessonOf, lightWork, PAGE_HOURS, reachOf, settlers, survey } from '../src/engine/skies'
import { LINKS, linksOf, preview, rooms, TALENTS } from '../src/engine/village'
import type { Kind, State } from '../src/engine/types'

const quiet = (seed = 1) => { const s = G.newGame(seed, 'calm'); s.nextEvent = s.nextStorm = s.nextHit = 1e9; return s }
const put = (s: State, k: Kind, x: number, y: number) => { s.res.metals = s.res.parts = 90; s.knowledge = Math.max(s.knowledge, 300); const e = G.build(s, k, x, y); expect(e).toBeNull(); const m = s.mods.at(-1)!; m.build = null; m.on = true; s.rev++; return m }
/** Free places for a module, with what each one would bring. */
const places = (s: State, k: Kind) => { const r: { x: number; y: number; l: string[] }[] = []; for (let x = 0; x < G.W; x++) for (let y = 0; y < G.H; y++) if (!G.placeError(s, k, x, y)) r.push({ x, y, l: preview(s, k, x, y).map((q) => q.k) }); return r }

describe('village', () => {
  it('shows before building what the neighbours will do afterwards', () => {
    let seen = 0
    for (const k of ['greenhouse', 'medbay', 'lab', 'quarters', 'workshop', 'refinery', 'storage', 'water', 'common'] as Kind[]) for (const p of places(quiet(), k)) {
      const s = quiet(); s.res.metals = s.res.parts = 90; const before = s.mods.flatMap((m) => linksOf(s, m).map((l) => m.id + l.k)); const m = put(s, k, p.x, p.y)
      const after = s.mods.flatMap((q) => linksOf(s, q).map((l) => q.id + l.k)).filter((q) => !before.includes(q)).map((q) => q.replace(/^\d+/, ''))
      expect([...new Set(after)].sort(), k + p.x + p.y).toEqual([...new Set(p.l.filter((q) => q !== 'hot'))].sort()); seen += after.length; expect(m.k).toBe(k)
    }
    expect(seen).toBeGreaterThan(5)
  })
  it('has at least one good or bad neighbour for most rooms', () => { expect(new Set(LINKS.map((l) => l.of)).size).toBeGreaterThan(7) })
  it('gives a couple one room and a better mood', () => {
    const s = quiet(), [a, b] = alive(s); a.partner = b.id; b.partner = a.id; put(s, 'quarters', places(s, 'quarters')[0].x, places(s, 'quarters')[0].y)
    const q = s.mods.filter((m) => m.k === 'quarters'); a.room = b.room = q[1].id
    expect(bedOf(s, a)).toBe(q[1]); expect(bedOf(s, b)).toBe(q[1]); expect(moodTarget(s, a).partner).toBeGreaterThan(0)
    b.room = q[0].id; expect(moodTarget(s, a).partner).toBeLessThan(0)
  })
  it('never puts more people in a room than it has beds while another is free', () => {
    const s = quiet(); const p = places(s, 'quarters')[0]; put(s, 'quarters', p.x, p.y); const q = s.mods.filter((m) => m.k === 'quarters'); for (const c of s.crew) c.room = q[0].id
    const count = new Map<number, number>(); for (const m of rooms(s, 3).values()) count.set(m.id, (count.get(m.id) ?? 0) + 1); expect(Math.max(...count.values())).toBeLessThanOrEqual(3)
  })
  it('lets a master choose one of two talents, and each talent changes something', () => {
    const s = quiet(), p = alive(s)[0]; p.skills[p.job] = 8; const e = EVENT.mastery.when!(s)!; expect(e.who).toEqual([p.id])
    s.event = { id: 'mastery', t: 0, who: e.who!, n: e.n }; answer(s, 'second'); expect(p.talent).toBe(TALENTS[p.job][1]); expect(EVENT.mastery.when!(s)?.who?.[0]).not.toBe(p.id)
  })
  it('ends no choice of an event in an error', () => {
    for (const e of EVENTS) for (const c of e.choices) for (let seed = 1; seed < 4; seed++) {
      const s = quiet(seed); s.res.parts = 60; s.res.fuel = 60; s.battery = 400;
      const w = e.when(s) ?? { who: [alive(s)[0].id, alive(s)[1].id, alive(s)[2].id], n: s.mods[3].id % 6 }; s.event = { id: e.id, t: 0, who: w.who ?? [], n: w.n, body: 'mars' }; if (e.id === 'harbour') s.at = 'mars'
      if (!canChoose(s, c.k)) continue
      expect(() => answer(s, c.k), e.id + '.' + c.k).not.toThrow(); for (const v of Object.values(s.res)) expect(v).toBeGreaterThanOrEqual(0); s.pause = null; s.event = null; expect(() => G.tick(s)).not.toThrow()
    }
  })
})

describe('other stars', () => {
  const there = (sys = 'proxima', at = 'proxima/b') => { const s = quiet(); s.sys = sys; s.at = at; s.visited.push(at); s.knowledge = 300; return s }
  it('gives every star a lesson and uses every lesson', () => { expect(new Set(STARS.slice(1).map((x) => lessonOf(x.id)))).toEqual(new Set(LESSONS)); for (const k in SKY) expect(STARS.some((x) => x.id === k), k).toBe(true) })
  it('fills a page with study, once per star', () => {
    const s = there(); survey(s, PAGE_HOURS - 1); expect(s.pages).toEqual([]); survey(s, 2); expect(s.pages).toEqual(['proxima']); expect(s.event?.id).toBe('page'); expect(knows(s, 'flare')).toBe(true); s.event = null; survey(s, 1e5); expect(s.pages.length).toBe(1)
  })
  it('joins lighthouses to the Sun only within ten light-years', () => {
    const s = there(); expect(chain(s)).toBeNull(); expect(G.callHome(s)).toBe('tooFarHome'); s.lights.push('proxima'); expect(chain(s)).toBeCloseTo(starDistance('sol', 'proxima'), 6); s.lastCall = -1e6; s.battery = 500; expect(G.callHome(s)).toBeNull()
    const far = STARS.find((x) => starDistance('sol', x.id) > 10 && starDistance('proxima', x.id) > 10)!; s.lights.push(far.id); expect(chain(s, far.id)).toBeNull(); expect(chained(s)).toBe(1)
  })
  it('halves the helium of a stitch to a lighthouse', () => { const s = there(), d = jumpCost(s, 'barnard'); s.lights.push('barnard'); expect(jumpCost(s, 'barnard')).toBe(Math.ceil(d / 2)) })
  it('builds a lighthouse with materials and work, and loses the work on departure', () => {
    const s = there(); s.res.metals = 60; s.res.parts = 30; expect(G.startLight(s)).toBeNull(); expect(s.res.metals).toBe(20); G.depart(s, 'proxima/x', 'eco'); expect(s.lamp).toBeNull()
    s.at = 'proxima/b'; s.flight = null; s.res.metals = 60; s.res.parts = 30; G.startLight(s); lightWork(s, 1e4); expect(s.lights).toEqual(['proxima'])
  })
  it('lets three people found a second village without counting them as lost', () => {
    const s = there(); while (s.crew.length < 9) s.crew.push({ ...structuredClone(s.crew[0]), id: 50 + s.crew.length }); s.lights = ['proxima']; s.pages = ['proxima', 'barnard', 'eri']
    for (const m of ['storage', 'storage', 'storage'] as Kind[]) { const p = places(s, m)[0]; put(s, m, p.x, p.y) }
    s.res.metals = 100; s.res.parts = 60; s.res.food = 900; expect(G.harbourError(s)).toBeNull(); expect(G.askHarbour(s)).toBeNull(); const n = alive(s).length; answer(s, 'found')
    expect(alive(s).length).toBe(n - 3); expect(s.stats.lost).toBe(0); expect(s.harbour?.body).toBe('proxima/b'); expect(s.res.food).toBeCloseTo(900 - HARBOUR.food, 5); for (let i = 0; i < 48; i++) { s.pause = null; G.tick(s) } expect(s.event?.id).not.toBe('farewell'); expect(foundHarbour).toBeTruthy()
  })
  it('makes the Needle reach farther with knowledge', () => { const s = there(); expect(reachOf(s)).toBe(10); s.knowledge = 1300; expect(reachOf(s)).toBe(12) })
  it('gives a push outward from Jupiter only', () => {
    const s = quiet(); s.at = 'callisto'; s.pos = [5, 0, 0]; expect(plan(s, 'saturn', 'normal')!.push).toBe(true); expect(plan(s, 'mars', 'normal')!.push).toBe(false); expect(plan(s, 'ganymede', 'normal')!.push).toBe(false); s.at = 'mars'; expect(plan(s, 'saturn', 'normal')!.push).toBe(false)
  })
})

describe('saves', () => {
  const old = JSON.parse(readFileSync(new URL('./old-saves.json', import.meta.url), 'utf8')) as Record<string, State>
  it('opens saves of both older versions and plays on', () => {
    expect(new Set(Object.values(old).map((s) => s.v))).toEqual(new Set([1, 2]))
    for (const k in old) { const r = G.read(JSON.stringify(old[k])); expect(r.err, k).toBeNull(); const s = r.s!; expect(s.v).toBe(G.VERSION); for (let i = 0; i < 24 * 60 && !s.over; i++) { if (s.event) answer(s, EVENT[s.event.id].choices.find((c) => canChoose(s, c.k))!.k); s.pause = null; G.tick(s) } for (const v of [...s.pos, s.battery, ...Object.values(s.res)]) expect(Number.isFinite(v)).toBe(true) }
  })
  it('says why a text is not a save', () => {
    const s = G.save(quiet()); expect(G.read(s).err).toBeNull(); expect(G.read(s).s).toEqual(JSON.parse(s))
    for (const x of ['', 'hello', '[]', 'null', '{"v":2}', '{"a":1}', s.slice(0, 900)]) expect(G.read(x).err, x.slice(0, 9)).toBe('notSave')
    expect(G.read(s.replace(/"v":\d+/, '"v":99')).err).toBe('newer')
    for (const f of [(q: State) => { (q as Partial<State>).res = undefined }, (q: State) => { q.crew[0].skills = null as never }, (q: State) => { q.mods = [] }, (q: State) => { q.at = 'nowhere' }, (q: State) => { q.battery = 'x' as never }]) { const q = JSON.parse(s) as State; f(q); expect(G.read(JSON.stringify(q)).err, f.toString()).toBe('broken') }
  })
})

describe('goals', () => {
  it('counts a world of another star on any route', () => {
    const s = quiet(); s.sys = 'proxima'; s.at = 'proxima/b'; s.stats.jumps = 1; s.visited.push('proxima/b'); for (let i = 0; i < 12; i++) { s.pause = null; goalStep(s) }
    expect(s.won).toBe(s.t); expect(s.goalsDone.map((g) => g.id)).not.toContain('belt'); expect(GOALS[s.goal].id).toBe('moon'); expect(s.goalsDone.length).toBe(new Set(s.goalsDone.map((g) => g.id)).size)
  })
})

describe('found in the second review', () => {
  it('gives back what a building took, not more', () => {
    const s = quiet(); s.pages = ['barnard']; s.knowledge = 100; s.res.metals = 60; s.res.parts = 60; const a = s.res.metals; const spot = () => { for (let x = 0; x < G.W; x++) for (let y = 0; y < G.H; y++) if (!G.placeError(s, 'reactor', x, y)) return [x, y]; return [0, 0] }
    for (let i = 0; i < 5; i++) { const [x, y] = spot(); expect(G.build(s, 'reactor', x, y)).toBeNull(); expect(G.scrap(s, s.mods.at(-1)!.id)).toBeNull() }
    expect(s.res.metals).toBeCloseTo(a)
  })
  it('refuses damaged saves with a decision open or in the details', () => {
    const base = G.save(quiet()), bad: ((q: State) => void)[] = [
      (q) => { q.event = { id: 'zzz', t: 0, who: [] } }, (q) => { q.event = { id: 'birthday', t: 0, who: [99] } }, (q) => { q.event = { id: 'birthday', t: 0, who: [1] }; q.mods = [] },
      (q) => { q.event = { id: 'birthday', t: 0, who: [1] }; q.level = 'x' as never }, (q) => { q.pages = ['zzz'] }, (q) => { q.log = [null as never] }, (q) => { q.mods = q.mods.filter((m) => m.k !== 'bridge') },
      (q) => { q.crew[0] = {} as never }, (q) => { q.crew[0].mood = 'x' as never }, (q) => { q.knowledge = 'x' as never }, (q) => { q.crew[1].id = q.crew[0].id }, (q) => { q.mods[1].x = q.mods[0].x; q.mods[1].y = q.mods[0].y },
      (q) => { q.harbour = { body: 'zzz', t: 1 } }, (q) => { q.mods[3].k = 'castle' as never }, (q) => { q.mods = Array.from({ length: 1500 }, () => q.mods[0]) }, (q) => { q.crew[0].conds = null as never }, (q) => { q.ties = null as never }]
    for (const f of bad) { const q = JSON.parse(base) as State; f(q); expect(G.read(JSON.stringify(q)).err, f.toString()).toBe('broken') }
  })
  it('leaves nobody tied to a person who stayed behind', () => {
    const s = quiet(); s.sys = 'proxima'; s.at = 'proxima/b'; const [a, b, c, d] = s.crew; a.partner = b.id; b.partner = a.id; c.partner = d.id; d.partner = c.id; c.mood = 100
    const ids = settlers(s); expect(ids).toEqual(expect.arrayContaining([a.id, b.id])); expect(ids).not.toContain(c.id); expect(ids).not.toContain(d.id)
    foundHarbour(s, [a.id, b.id, c.id]); expect(d.partner).toBeUndefined()
  })
})
