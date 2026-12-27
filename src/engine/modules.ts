import type { Kind, Module, Res, State } from './types'

export const W = 11, H = 5
export interface Spec {
  metals: number; parts: number; hours: number
  /** Knowledge needed before it can be built. */ know: number
  /** Steady use in kW. */ kw: number
  /** Lower is kept longer when power is short. */ shed: number
  outer?: boolean; wall?: boolean; noisy?: boolean; fixed?: boolean; wear?: number
}
export const SPEC: Record<Kind, Spec> = {
  drive: { metals: 0, parts: 0, hours: 0, know: 0, kw: 1, shed: 4, noisy: true, fixed: true, wear: 1.2 },
  bridge: { metals: 0, parts: 0, hours: 0, know: 0, kw: 2, shed: 3, fixed: true, wear: 0.8 },
  air: { metals: 14, parts: 10, hours: 40, know: 0, kw: 4, shed: 0, noisy: true, wear: 1.3 },
  water: { metals: 14, parts: 10, hours: 40, know: 0, kw: 3, shed: 1, noisy: true, wear: 1.3 },
  quarters: { metals: 16, parts: 5, hours: 40, know: 0, kw: 1.5, shed: 2, wear: 0.6 },
  common: { metals: 14, parts: 6, hours: 36, know: 0, kw: 1, shed: 6, wear: 0.6 },
  greenhouse: { metals: 14, parts: 7, hours: 40, know: 0, kw: 5, shed: 5, wear: 0.9 },
  solar: { metals: 9, parts: 5, hours: 24, know: 0, kw: 0, shed: 9, outer: true, wall: true, wear: 0.9 },
  battery: { metals: 12, parts: 5, hours: 24, know: 0, kw: 0, shed: 9, wear: 0.8 },
  storage: { metals: 14, parts: 2, hours: 30, know: 0, kw: 0.3, shed: 7, wear: 0.4 },
  workshop: { metals: 16, parts: 6, hours: 40, know: 0, kw: 2, shed: 7, noisy: true, wear: 0.9 },
  airlock: { metals: 14, parts: 8, hours: 36, know: 0, kw: 0.5, shed: 5, wall: true, wear: 0.9 },
  medbay: { metals: 14, parts: 10, hours: 40, know: 0, kw: 2, shed: 2, wear: 0.6 },
  probes: { metals: 14, parts: 8, hours: 36, know: 0, kw: 0.5, shed: 8, wall: true, wear: 0.7 },
  lab: { metals: 16, parts: 12, hours: 48, know: 0, kw: 3, shed: 9, wear: 0.8 },
  refinery: { metals: 20, parts: 12, hours: 60, know: 15, kw: 0.5, shed: 10, noisy: true, wear: 1.3 },
  reactor: { metals: 40, parts: 25, hours: 120, know: 40, kw: 0, shed: 9, noisy: true, wear: 1 },
  needle: { metals: 80, parts: 40, hours: 320, know: 200, kw: 1, shed: 11, wear: 0.5 },
}
export const TECH = { probe2: 70, solar2: 100, water2: 130, grow2: 400, shield2: 700, needle2: 1200 }
export const SOLAR_KW = 12, SOLAR_MAX = 26, REACTOR_KW = 34, BATTERY_KWH = 420, BEDS = 5
export const NEEDLE_KWH = 2400, NEEDLE_LY = 10, NEEDLE_DAYS = 12

export const at = (s: State, x: number, y: number) => s.mods.find((m) => m.x === x && m.y === y)
export const mod = (s: State, id: number) => s.mods.find((m) => m.id === id)
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const find = (s: State, m: { x: number; y: number }) => N4.map(([a, b]) => at(s, m.x + a, m.y + b)).filter((n): n is Module => !!n)
export const near = (s: State, m: Module) => paths(s).near.get(m) ?? find(s, m)
export const works = (m: Module) => m.on && !m.fault && !m.build
export const ready = (s: State, k: Kind) => s.mods.filter((m) => m.k === k && works(m))
export const has = (s: State, k: Kind) => s.mods.some((m) => m.k === k && !m.build)

/** True when nothing stands between the cell and space, upward or downward. */
export function openWall(s: State, x: number, y: number, skip = -1): boolean {
  const free = (dy: number) => { for (let v = y + dy; v >= 0 && v < H; v += dy) { const m = at(s, x, v); if (m && m.id !== skip) return false } return true }
  return free(-1) || free(1)
}
/** Why a module cannot stand here, or null when it can. */
export function placeError(s: State, k: Kind, x: number, y: number): string | null {
  if (x < 0 || y < 0 || x >= W || y >= H || at(s, x, y)) return 'cellTaken'
  const drive = s.mods.find((m) => m.k === 'drive')!, bridge = s.mods.find((m) => m.k === 'bridge')!
  if (y === drive.y && x < drive.x) return 'exhaust'
  if (y === bridge.y && x > bridge.x) return 'view'
  if (!find(s, { x, y }).some((n) => !SPEC[n.k].outer && !n.build)) return 'notAttached'
  if (SPEC[k].wall && !openWall(s, x, y)) return 'needsWall'
  // Do not lock in a module that needs open space.
  for (const m of s.mods) if (SPEC[m.k].wall && m.x === x && openWall(s, m.x, m.y)) {
    s.mods.push({ x, y } as Module)
    const ok = openWall(s, m.x, m.y); s.mods.pop()
    if (!ok) return 'blocksWall'
  }
  return null
}
export const isOuter = (m: Module) => !!SPEC[m.k].outer

export interface Map2 { dist: Map<number, Map<number, number>>; live: Set<number>; rev: number; near: Map<Module, Module[]>; cap: Record<Res, number>; batt: number; n: number }
const cache = new WeakMap<State, Map2>()
/** Walking distances and the set of modules joined to the bridge. A breached module lets nobody and no power through. */
export function paths(s: State): Map2 {
  const c = cache.get(s)
  if (c && c.rev === s.rev && c.n === s.mods.length) return c
  const open = (m: Module) => !isOuter(m) && !m.build && m.fault?.k !== 'breach'
  const nb = new Map(s.mods.map((m) => [m, find(s, m)]))
  const dist = new Map<number, Map<number, number>>()
  for (const a of s.mods) {
    const d = new Map<number, number>([[a.id, 0]]), q = [a]
    // A person can reach the edge of a closed module (to repair it), but not go through it.
    while (q.length) { const m = q.shift()!; if (m !== a && !open(m)) continue; for (const n of nb.get(m)!) if (!d.has(n.id)) { d.set(n.id, d.get(m.id)! + 1); q.push(n) } }
    dist.set(a.id, d)
  }
  const root = s.mods.find((m) => m.k === 'bridge' && open(m)) ?? s.mods.find((m) => m.k === 'drive' && open(m)) ?? s.mods.find(open)
  const live = new Set<number>()
  if (root) for (const [id] of dist.get(root.id)!) { const m = mod(s, id)!; if (open(m) || isOuter(m)) live.add(id) }
  const r: Map2 = { dist, live, rev: s.rev, near: nb, cap: caps(s), batt: 60 + BATTERY_KWH * s.mods.filter((m) => m.k === 'battery' && !m.build && !m.fault && live.has(m.id)).length, n: s.mods.length }
  cache.set(s, r)
  return r
}
export const walk = (s: State, a: number, b: number) => paths(s).dist.get(a)?.get(b) ?? 99

export const count = (s: State, k: Kind) => s.mods.filter((m) => m.k === k && !m.build).length
export const capacity = (s: State) => paths(s).cap
function caps(s: State) {
  const n = s.mods.filter((m) => m.k === 'storage' && !m.build && m.fault?.k !== 'breach').length
  return { oxygen: 120 + 50 * n, water: 700 + 500 * n, food: 300 + 400 * n, parts: 30 + 30 * n, metals: 40 + 50 * n, ice: 30 + 40 * n, fuel: 60 + 35 * n, helium: 12 + 6 * n }
}
export const batteryCap = (s: State) => paths(s).batt
