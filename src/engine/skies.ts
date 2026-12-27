import { BODIES, SKY, STAR, type SkyKind } from './bodies'
import { alive, change, halt, log } from './core'
import { needleHelium, starDistance } from './flight'
import { ready } from './modules'
import { bondAll } from './village'
import type { State } from './types'

/** Reach of the Needle in light-years. Knowledge makes it longer. */
export const reachOf = (s: State) => s.knowledge >= 1200 ? 12 : 10
/** What a study of a star can teach. The first reason that fits decides, so each kind of star has its own lesson. All lessons are invented. */
export const LESSONS = ['dead', 'flare', 'dust', 'rich', 'poor', 'bright', 'quiet', 'plain'] as const
export type Lesson = typeof LESSONS[number]
export const lessonOf = (sys: string): Lesson => LESSONS.find((k) => k !== 'plain' && SKY[sys]?.includes(k as SkyKind)) ?? 'plain'
export const knows = (s: State, k: Lesson) => s.pages.some((p) => lessonOf(p) === k)
export const PAGE_HOURS = 900
/** One more hour of study of the star that shines outside. */
export function survey(s: State, e: number) {
  if (s.sys === 'sol' || s.flight?.kind === 'needle' || s.pages.includes(s.sys)) return
  if (!s.visited.some((b) => BODIES[b].sys === s.sys)) return
  const v = s.survey[s.sys] = (s.survey[s.sys] ?? 0) + e
  if (v < PAGE_HOURS || s.event) return
  s.pages.push(s.sys); s.knowledge += 25
  log(s, 'page', { star: STAR[s.sys].name }, 1)
  s.event = { id: 'page', t: s.t, who: [], n: s.pages.length }; halt(s, 'event')
}

export const LIGHT = { metals: 40, parts: 20, hours: 160 }
/** Light-years of the way from the Sun over lit stars, or null when the chain does not reach. */
export function chain(s: State, sys = s.sys): number | null {
  if (sys === 'sol') return 0
  const lit = ['sol', ...s.lights], best: Record<string, number> = { sol: 0 }, open = ['sol']
  if (!lit.includes(sys)) return null
  while (open.length) {
    open.sort((a, b) => best[a] - best[b]); const a = open.shift()!
    if (a === sys) return best[a]
    for (const b of lit) { const d = starDistance(a, b); if (b !== a && d <= 10 && best[a] + d < (best[b] ?? 1e9)) { best[b] = best[a] + d; open.push(b) } }
  }
  return null
}
export const chained = (s: State) => s.lights.filter((x) => chain(s, x) !== null).length
export function lightError(s: State): string | null {
  if (s.sys === 'sol') return 'lightSol'
  if (s.lights.includes(s.sys)) return 'lightDone'
  if (s.lamp) return 'lightNow'
  if (!s.at || s.flight) return 'lightOrbit'
  if (s.res.metals < LIGHT.metals) return 'noMetals'
  if (s.res.parts < LIGHT.parts) return 'noParts'
  return null
}
/** Starts a lighthouse. People finish it with work outside. */
export function startLight(s: State): string | null {
  const e = lightError(s); if (e) return e
  change(s, 'metals', 'light', -LIGHT.metals); change(s, 'parts', 'light', -LIGHT.parts)
  s.lamp = { at: s.at!, done: 0, need: LIGHT.hours }; log(s, 'lightGo', { body: '@body.' + s.at }, 1); return null
}
export function lightWork(s: State, e: number) {
  if (!s.lamp) return
  s.lamp.done += e
  if (s.lamp.done < s.lamp.need) return
  s.lamp = null; s.lights.push(s.sys); for (const p of alive(s)) p.boost += 10
  log(s, chain(s) === null ? 'lightAlone' : 'lightUp', { star: STAR[s.sys].name }, 1); halt(s, 'light')
}
/** A lighthouse at the other end holds the thread, so the stitch needs half of the helium. */
export const jumpCost = (s: State, to: string) => { const h = needleHelium(starDistance(s.sys, to)); return to === 'sol' || s.lights.includes(to) ? Math.ceil(h / 2) : h }

export const HARBOUR = { crew: 8, metals: 80, parts: 40, food: 500, pages: 3 }
/** Why no second village can start here, or null when it can. */
export function harbourError(s: State): string | null {
  if (s.harbour) return 'harbourDone'
  if (!s.at || s.sys === 'sol' || BODIES[s.at].kind !== 'planet') return 'harbourPlace'
  if (chain(s) === null) return 'harbourChain'
  if (s.pages.length < HARBOUR.pages) return 'harbourPages'
  if (alive(s).filter((p) => !p.critical).length < HARBOUR.crew) return 'harbourCrew'
  if (s.res.metals < HARBOUR.metals) return 'noMetals'
  if (s.res.parts < HARBOUR.parts) return 'noParts'
  if (s.res.food < HARBOUR.food) return 'noFood'
  return ready(s, 'airlock').length ? null : 'noAirlock'
}
/** The three who wish to stay: a couple first, then those who feel at home far away. */
export function settlers(s: State): number[] {
  const partnerIn = (p: { partner?: number }) => p.partner !== undefined && alive(s).some((q) => q.id === p.partner)
  const l = alive(s).filter((p) => !p.critical), pair = l.filter((p) => p.partner !== undefined && l.some((q) => q.id === p.partner)).slice(0, 2)
  if (pair.length === 2 && pair[0].partner !== pair[1].id) pair[1] = l.find((q) => q.id === pair[0].partner)!
  return [...pair, ...l.filter((p) => !pair.includes(p)).sort((a, b) => Number(!!partnerIn(a)) - Number(!!partnerIn(b)) || b.mood - a.mood || a.id - b.id)].slice(0, 3).map((p) => p.id)
}
export function askHarbour(s: State): string | null { const e = harbourError(s); if (e) return e; s.event = { id: 'harbour', t: s.t, who: settlers(s), body: s.at! }; return null }
export function foundHarbour(s: State, ids: number[]) {
  for (const r of ['metals', 'parts', 'food'] as const) change(s, r, 'light', -HARBOUR[r])
  for (const p of s.crew) if (ids.includes(p.id)) { p.alive = false; p.left = { t: s.t, body: s.at! }; p.order = null; p.outside = false }
  for (const p of alive(s)) if (p.partner !== undefined && ids.includes(p.partner)) p.partner = undefined
  s.harbour = { body: s.at!, t: s.t }; bondAll(s, 10); for (const p of alive(s)) p.boost += 12
}
