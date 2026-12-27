import { ambient, landingCost } from './bodies'
import { alive, daysLeft, worst } from './core'
import { canGoOut, openTasks } from './crew'
import { batteryCap, capacity, isOuter, mod, NEEDLE_KWH, works } from './modules'
import { callError, eveningError, helpError } from './game'
import type { Res, State } from './types'

export interface Alert { id: string; k: string; lv: 1 | 2 | 3; p: Record<string, string | number>; mod?: number; who?: number; by: number[]; part?: number; act?: 'shelter' | 'unshelter' | 'help' | 'saving' | 'nosaving' | 'rations' | 'call' | 'evening' | 'map' | 'build' | 'duty'; area?: string }

/** Everything that is wrong or will be wrong soon, worst first, with the people who work on it. */
export function alerts(s: State): Alert[] {
  const a: Alert[] = [], crew = alive(s), n = crew.length, weak = crew.filter((p) => p.critical), help = helpError(s) ? undefined : 'help' as const
  for (const m of s.mods) if (m.fault) {
    const f = m.fault, by = crew.filter((p) => p.task.k === 'fix' && p.task.mod === m.id).map((p) => p.id), vital = m.k === 'air' || m.k === 'water'
    a.push({ id: 'f' + m.id, k: isOuter(m) && !canGoOut(s) ? 'faultLocked' : 'fault.' + f.k, lv: f.k === 'fire' || f.k === 'breach' || vital ? 3 : 2, p: { mod: '@mod.' + m.k }, mod: m.id, by, part: f.done / f.need })
  }
  for (const p of crew) {
    const by = crew.filter((q) => (q.task.k === 'treat' || q.task.k === 'talk') && q.task.who === p.id).map((q) => q.id), base = { who: p.id, by }
    if (p.critical) { if (weak.length < 3) a.push({ id: 'c' + p.id, k: 'critical', lv: 3, p: { who: p.name, g: p.g, hours: Math.max(1, 72 - p.critical) }, ...base }) }
    else if (worst(p) > 15) { const c = p.conds.slice().sort((x, y) => y.sev - x.sev)[0]; a.push({ id: 's' + p.id, k: 'sick', lv: worst(p) > 45 ? 3 : 2, p: { who: p.name, g: p.g, cond: '@cond.' + c.k }, ...base }) }
    if (p.fatigue > 86) a.push({ id: 't' + p.id, k: 'tired', lv: 1, p: { who: p.name, g: p.g }, who: p.id, by: [] })
    if (p.mood < 36) a.push({ id: 'm' + p.id, k: 'sad', lv: p.mood < 22 ? 2 : 1, p: { who: p.name, g: p.g }, ...base, act: !eveningError(s) ? 'evening' : !callError(s) ? 'call' : undefined })
  }
  if (weak.length > 2) a.push({ id: 'weak', k: 'criticalMany', lv: 3, p: { n: weak.length }, by: crew.filter((p) => p.task.k === 'treat').map((p) => p.id) })
  const out = s.shelter ? crew.filter((p) => p.task.k !== 'shelter' && p.task.k !== 'sleep') : []
  if (s.storm?.warn === 0 && out.length) a.push({ id: 'storm', k: 'stormSome', lv: 3, p: { list: out.map((p) => p.name).join(', ') }, by: [] })
  else if (s.storm) a.push(s.storm.warn > 0 ? { id: 'storm', k: s.flags.autoShelter ? 'stormAuto' : 'stormSoon', lv: 3, p: { hours: s.storm.warn }, by: [], act: s.shelter || s.flags.autoShelter ? undefined : 'shelter' } : { id: 'storm', k: s.shelter ? 'stormSafe' : 'stormNow', lv: s.shelter ? 2 : 3, p: { hours: s.storm.left }, by: [], act: s.shelter ? undefined : 'shelter' })
  else if (s.shelter) a.push({ id: 'storm', k: 'shelterIdle', lv: 1, p: {}, by: [], act: 'unshelter' })
  const glow = ambient(s), dose = Math.max(0, ...crew.map((p) => p.acute))
  if (glow > 0.3 && dose > 25) a.push({ id: 'glow', k: 'glow', lv: dose > 90 ? 3 : 2, p: { body: '@body.' + s.at, days: Math.max(0, Math.round((150 - dose) / (glow * 24 * 0.7))) }, by: [], act: 'map' })
  if (s.co2 > 40) a.push({ id: 'co2', k: 'co2', lv: 3, p: { co2: Math.round(s.co2) }, by: [] })
  const cap = capacity(s)
  for (const [r, bad, soon] of [['oxygen', 12, 30], ['water', 25, 60], ['food', 30, 70]] as [Res, number, number][]) {
    const d = daysLeft(s, r), extra = r === 'water' ? s.res.ice * 100 / Math.max(1, s.res.water) + 1 : 1, days = d * extra, share = s.res[r] / cap[r]
    if (s.res[r] < 1) a.push({ id: r, k: 'out.' + r, lv: 3, p: {}, by: [], act: help })
    else if (days < soon && s.flowT > 40) a.push({ id: r, k: 'days.' + r, lv: days < bad ? 3 : 2, p: { days: Math.floor(days) }, by: [], act: days < bad ? help : r === 'food' && !s.policy.rations ? 'rations' : undefined })
    else if (share < 0.12) a.push({ id: r, k: 'little.' + r, lv: 2, p: { n: Math.round(s.res[r]) }, by: [], act: help })
  }
  const gap = s.power.demand - s.power.supply, bc = batteryCap(s)
  if (gap > 0.5) {
    const h = Math.max(0, s.battery - bc * 0.12) / gap
    if (s.power.short) a.push({ id: 'power', k: 'dark', lv: 3, p: { gap: Math.ceil(gap) }, by: [], act: s.policy.saving ? 'build' : 'saving' })
    else if (h < 96) a.push({ id: 'power', k: 'drain', lv: 2, p: { gap: Math.ceil(gap), hours: Math.round(h) }, by: [], act: s.policy.saving ? 'build' : 'saving' })
  } else if (s.policy.saving && s.battery > bc * 0.6) a.push({ id: 'power', k: 'savingOff', lv: 1, p: {}, by: [], act: 'nosaving' })
  if (s.res.parts < 4 && s.mods.some((m) => m.k === 'workshop')) a.push({ id: 'parts', k: s.res.metals < 1 ? 'noMetals' : 'noParts', lv: 2, p: {}, by: crew.filter((p) => p.task.k === 'craft').map((p) => p.id) })
  const drive = s.mods.find((m) => m.k === 'drive')
  if (s.flight?.kind === 'cruise' && drive && !drive.fault && !works(drive)) a.push({ id: 'drift', k: 'drift', lv: 2, p: {}, mod: drive.id, by: [] })
  const dig = s.at && s.mining !== null ? s.sites[s.at]?.[s.mining] : undefined
  if (dig && dig.left > 0 && s.res.fuel < 0.04 && landingCost(s.at!, dig.k)) a.push({ id: 'land', k: 'noLanding', lv: 2, p: {}, by: [] })
  if (s.flight && s.nav < 35 && s.flight.kind === 'cruise') a.push({ id: 'nav', k: 'nav', lv: 1, p: {}, by: crew.filter((p) => p.task.k === 'pilot').map((p) => p.id), area: 'fly', act: 'duty' })
  // Work that nobody takes: the player forgot a duty.
  const open = openTasks(s)
  for (const [k, duty] of [['tend', 'grow'], ['fix', 'repair'], ['treat', 'care'], ['pilot', 'fly']] as const)
    if (open.some((o) => o.k === k) && !crew.some((p) => p.duty[duty] > 0)) a.push({ id: 'n' + duty, k: 'nobody', lv: 2, p: { duty: '@duty.' + duty }, by: [], act: 'duty', area: duty })
  const old = s.mods.filter((m) => !m.fault && !m.build && m.cond < 45 && (m.k !== 'drive' || s.flight))
  if (old.length) a.push({ id: 'old', k: 'old', lv: 1, p: { mod: '@mod.' + old[0].k, n: old.length }, mod: old[0].id, by: crew.filter((p) => p.task.k === 'maintain').map((p) => p.id) })
  if (n > 0 && n > 5 * s.mods.filter((m) => m.k === 'quarters' && !m.build).length) a.push({ id: 'crowd', k: 'crowd', lv: 1, p: {}, by: [], act: 'build' })
  const nd = s.mods.find((m) => m.k === 'needle' && works(m))
  if (nd && nd.charge < NEEDLE_KWH && gap > -2 && s.sys === 'sol') a.push({ id: 'needle', k: 'needleNoPower', lv: 1, p: {}, mod: nd.id, by: [], act: 'build' })
  // The cause comes before the people who suffer from it.
  const late = (x: Alert) => x.k === 'dark' ? 0 : x.k.startsWith('critical') || x.k === 'sick' ? 2 : 1
  return a.sort((x, y) => y.lv - x.lv || late(x) - late(y))
}
export { mod }
