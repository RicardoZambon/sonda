import { bond, tie } from './core'
import { count, near, SPEC, works } from './modules'
import type { Kind, Module, Person, Skill, State } from './types'

/** At this skill a person becomes a master and chooses one of two talents. */
export const MASTER = 7.5
export const TALENTS: Record<Skill, [string, string]> = {
  pilot: ['gentle', 'lookout'], engineer: ['thrifty', 'tuner'], botany: ['harvest', 'cook'], medicine: ['healer', 'mediator'], science: ['teacher', 'surveyor'], eva: ['miner', 'steady'],
}
export const talent = (s: State, k: string) => s.crew.some((p) => p.alive && p.talent === k)
/** Each custom helps in one way and costs in another. */
export const CUSTOMS = ['school', 'table', 'watch', 'garden'] as const

/** All rules about neighbours stand here. The engine and the screen read the same table. */
export interface Link { k: string; of: Kind; by: Kind | 'noisy'; good: boolean }
export const LINKS: Link[] = [
  { k: 'noise', of: 'quarters', by: 'noisy', good: false }, { k: 'garden', of: 'quarters', by: 'greenhouse', good: true },
  { k: 'leafy', of: 'common', by: 'greenhouse', good: true }, { k: 'wet', of: 'greenhouse', by: 'water', good: true },
  { k: 'ward', of: 'medbay', by: 'quarters', good: true }, { k: 'moans', of: 'medbay', by: 'noisy', good: false },
  { k: 'shaken', of: 'lab', by: 'noisy', good: false }, { k: 'lens', of: 'lab', by: 'probes', good: true },
  { k: 'supply', of: 'workshop', by: 'storage', good: true }, { k: 'short', of: 'airlock', by: 'storage', good: true }, { k: 'pipe', of: 'refinery', by: 'drive', good: true },
]
export const loud = (m: Module) => !!SPEC[m.k].noisy && !m.mute && works(m)
const fits = (l: Link, q: Module) => l.by === 'noisy' ? loud(q) : q.k === l.by && !q.build
export const linksOf = (s: State, m: Module) => LINKS.filter((l) => l.of === m.k && near(s, m).some((q) => fits(l, q)))
const BY_KEY = Object.fromEntries(LINKS.map((l) => [l.k, l]))
export const linked = (s: State, m: Module | undefined, k: string) => !!m && m.k === BY_KEY[k].of && near(s, m).some((q) => fits(BY_KEY[k], q))

const beds0 = new WeakMap<State, { key: number; map: Map<number, Module> }>()
/** Who sleeps where. A wish for a room counts while the room has a free bed. The answer is kept until the crew or the ship changes. */
export function rooms(s: State, beds: number): Map<number, Module> {
  let key = s.rev * 64 + s.mods.length; for (const p of s.crew) key = (key * 31 + (p.alive ? (p.room ?? -1) + 2 : 0)) % 2147483647
  const old = beds0.get(s); if (old?.key === key) return old.map
  const map = share(s, beds); beds0.set(s, { key, map }); return map
}
function share(s: State, beds: number): Map<number, Module> {
  const q = s.mods.filter((m) => m.k === 'quarters' && !m.build && m.fault?.k !== 'breach'), free = new Map(q.map((m) => [m.id, beds])), r = new Map<number, Module>()
  const list = s.crew.filter((p) => p.alive)
  for (const p of list) if (p.room !== undefined && (free.get(p.room) ?? 0) > 0) { r.set(p.id, q.find((m) => m.id === p.room)!); free.set(p.room, free.get(p.room)! - 1) }
  let i = 0
  for (const p of list) if (!r.has(p.id)) { const m = q.find((m) => free.get(m.id)! > 0) ?? q[i++ % Math.max(1, q.length)]; if (m) { r.set(p.id, m); free.set(m.id, free.get(m.id)! - 1) } }
  return r
}
export const partnerOf = (s: State, p: Person) => p.partner === undefined ? undefined : s.crew.find((q) => q.id === p.partner && q.alive)
export const bondAll = (s: State, d: number, one?: Person) => { const l = s.crew.filter((p) => p.alive); for (const a of l) for (const b of l) if (a.id < b.id && (!one || a === one || b === one)) bond(s, a.id, b.id, d) }
export const crowdedTable = (s: State) => s.crew.filter((p) => p.alive).length > 6 * count(s, 'common')
export const closest = (s: State, p: Person) => s.crew.filter((q) => q.alive && q !== p).sort((a, b) => tie(s, b.id, p.id) - tie(s, a.id, p.id))[0] as Person | undefined

/** What a new module at this place would bring to itself and to its neighbours. */
export function preview(s: State, k: Kind, x: number, y: number): { k: string; good: boolean }[] {
  const n = s.mods.filter((m) => !m.build && Math.abs(m.x - x) + Math.abs(m.y - y) === 1), r: { k: string; good: boolean }[] = []
  for (const l of LINKS) {
    if (l.of === k && n.some((q) => fits(l, q))) r.push(l)
    if ((l.by === k || (l.by === 'noisy' && SPEC[k].noisy)) && n.some((q) => q.k === l.of && !linked(s, q, l.k))) r.push(l)
  }
  if (k === 'reactor' && n.some((q) => !SPEC[q.k].outer)) r.push({ k: 'hot', good: false })
  return r
}
export const goodNext = (k: Kind) => [...new Set(LINKS.filter((l) => l.good && (l.of === k || l.by === k)).map((l) => (l.of === k ? l.by : l.of) as Kind))]
export const badNext = (k: Kind): (Kind | 'noisy')[] => [...new Set(LINKS.filter((l) => !l.good && (l.of === k || (SPEC[k].noisy && l.by === 'noisy'))).map((l) => l.of === k ? 'noisy' as const : l.of))]
