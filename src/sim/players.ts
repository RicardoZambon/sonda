import { BODIES } from '../engine/bodies'
import { alive, daysLeft, net, worst } from '../engine/core'
import { EVENT } from '../engine/events'
import { EDGE, needleHelium, plan, starDistance } from '../engine/flight'
import { answer, batteryCapOf as batteryCap, build, callHelp, callHome, capacity, count, depart, evening, H, jump, launchProbe, light, MINE_CERT, placeError, demandAt, ready, scrap, supplyAt, setMining, setPolicy, setShelter, sitesOf, SPEC, W } from '../engine/game'
import { NEEDLE_KWH } from '../engine/modules'
import { askHarbour, harbourError, jumpCost, lightError, startLight } from '../engine/skies'
import { needleEdge, len } from '../engine/orbits'
import type { Kind, Mode, State } from '../engine/types'
import { rand } from '../engine/rng'

export type Style = 'careful' | 'greedy' | 'careless' | 'idle'
export interface Player { style: Style; layout: 'near' | 'spread' | 'random'; route: string[]; mode: Mode; rng: number; leg: number; arrived: number; calledHelp: number }
export const ROUTES: Record<string, string[]> = {
  classic: ['moon', 'mars', 'psyche', 'ceres', 'callisto', 'titan', 'saturn', 'edge', 'proxima', 'proxima/b', 'proxima/x', 'edge', 'barnard', 'barnard/x', 'barnard/e'],
  belt: ['moon', 'vesta', 'ceres', 'psyche', 'hygiea', 'saturn', 'titan', 'edge', 'proxima', 'proxima/b', 'proxima/x', 'edge', 'barnard', 'barnard/x', 'barnard/e'],
  sunward: ['moon', 'mercury', 'mars', 'titan', 'saturn', 'edge', 'proxima', 'proxima/b', 'proxima/x', 'edge', 'barnard', 'barnard/x', 'barnard/e'],
  jupiter: ['moon', 'mars', 'callisto', 'ganymede', 'saturn', 'edge', 'proxima', 'proxima/b', 'proxima/x', 'edge', 'barnard', 'barnard/x', 'barnard/e'],
  outer: ['moon', 'mars', 'callisto', 'titania', 'uranus', 'edge', 'barnard', 'barnard/e', 'barnard/x', 'edge', 'proxima', 'proxima/b'],
  rush: ['moon', 'callisto', 'saturn', 'titan', 'edge', 'proxima', 'proxima/b', 'proxima/x', 'edge', 'barnard', 'barnard/x', 'barnard/e'],
}
export const newPlayer = (style: Style, route: string, layout: Player['layout'], seed: number): Player => ({ style, layout, route: ROUTES[route], mode: 'normal', rng: seed * 7919 + 13, leg: 0, arrived: 0, calledHelp: 0 })

const LIKE: Record<string, string[]> = {
  adrift: ['ship', 'probe', 'line'], signal: ['go', 'leave'], signalLife: ['go'], capsule: ['careful', 'open'], feud: ['talk', 'apart'], birthday: ['party', 'gift'], blight: ['treat', 'cut'], dust: ['slow', 'around'], wreck: ['salvage'],
  news: ['friend', 'now'], window: ['look'], badwater: ['boil', 'flush'], idea: ['yes', 'small'], overwork: ['rest'], station: ['water', 'food'], letters: ['read'], farewell: ['together'], mastery: ['first', 'second'], council: ['watch', 'garden', 'same'], couple: ['party', 'room'], noise: ['pad', 'swap'], lesson: ['teach'], wall: ['paint'], music: ['make'], theft: ['quiet'], dark: ['stories'], creak: ['overhaul', 'patch'], memory: ['light'],
  twoPods: ['both', 'air', 'near'], miners: ['fix', 'tow', 'air'], sleeper: ['slow', 'wake'], blamed: ['trust'], pastLife: ['search', 'call'], sunStar: ['toast'], page: ['name'], harbour: ['found'], dream: ['free'], plume: ['fly'], gecko: ['keep'],
}
const BAD: Record<string, string[]> = { adrift: ['line'], blight: ['leave'], dust: ['through'], badwater: ['drink'], overwork: ['push'], feud: ['leave'], signal: ['leave'], birthday: ['later'], news: ['hide'], twoPods: ['none'], miners: ['none'], creak: ['wait'], noise: ['bear'], lesson: ['no'], theft: ['open'], blamed: ['rules'], pastLife: ['no'], couple: ['later'] }

function cell(s: State, p: Player, k: Kind): [number, number] | null {
  let b: [number, number] | null = null, v = -1e9
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
    if (placeError(s, k, x, y)) continue
    const q = s.mods.find((m) => m.k === 'quarters')!, d = Math.abs(x - q.x) + Math.abs(y - q.y)
    let c = p.layout === 'near' ? -d : p.layout === 'spread' ? d : rand(p) * 10
    // A panel at the outer rows leaves the inner cells to rooms.
    if (SPEC[k].outer) c += (y === 0 || y === H - 1 ? 4 : 0)
    else if (p.layout !== 'random') { let n = 0; for (const m of s.mods) if (SPEC[m.k].wall && m.x === x) n++; c -= n * 0.5 }
    if (SPEC[k].noisy && s.mods.some((m) => m.k === 'quarters' && Math.abs(m.x - x) + Math.abs(m.y - y) === 1)) c -= p.layout === 'random' ? 0 : 5
    if (c > v) { v = c; b = [x, y] }
  }
  return b
}
function wants(s: State, p: Player): Kind[] {
  const n = alive(s).length, w: Kind[] = [], c = (k: Kind) => s.mods.filter((m) => m.k === k).length
  if (!c('probes')) w.push('probes')
  if (p.style === 'greedy') { if (!c('lab')) w.push('lab'); if (c('storage') < 4) w.push('storage'); if (!c('reactor') && s.knowledge >= 40) w.push('reactor'); if (!c('refinery') && s.knowledge >= 15) w.push('refinery'); if (!c('needle') && s.knowledge >= 200) w.push('needle'); if (c('solar') < 5) w.push('solar'); return w }
  if (c('solar') < 5) w.push('solar')
  if (!c('medbay')) w.push('medbay')
  if (c('greenhouse') < Math.ceil(n / 2.6)) w.push('greenhouse')
  if (!c('lab')) w.push('lab')
  if (s.knowledge >= 15 && !c('refinery')) w.push('refinery')
  if (s.knowledge >= 40 && !c('reactor')) w.push('reactor')
  if (n > 5 * c('quarters')) w.push('quarters')
  if (n > 7 * c('air')) w.push('air')
  if (n > 7 * c('water')) w.push('water')
  const far = s.flight ? null : p.route[p.leg] in BODIES ? plan(s, p.route[p.leg], "normal") : null
  if (far && s.knowledge < 40 && c('solar') < 10 && light(s) > 0.3 && supplyAt(s, far.light) < demandAt(s, far.light)) w.push('solar')
  if (far && s.knowledge >= 40 && c('reactor') < 3 && supplyAt(s, far.light) < demandAt(s, far.light) * 1.1) w.push('reactor')
  if (c('battery') < 2) w.push('battery')
  if (c('storage') < (n > 9 ? 6 : n > 7 ? 5 : 4)) w.push('storage')
  if (c('needle') && supplyAt(s, 0) < demandAt(s, 0) * 1.15) w.unshift('reactor')
  if (!c('needle') && s.knowledge >= 200) w.push('needle')
  return w
}
/** One decision round. The simulator calls it once a day and at every pause. */
export function act(s: State, p: Player) {
  const good = p.style === 'careful'
  let guard = 0
  while (s.event && guard++ < 6) {
    const e = EVENT[s.event.id], order = (good || p.style === 'greedy' ? LIKE : BAD)[e.id] ?? []
    const can = e.choices.filter((c) => c.can?.(s, s.event!) ?? true).map((c) => c.k)
    answer(s, order.find((k) => can.includes(k)) ?? (good ? can[0] : can[Math.floor(rand(p) * can.length)]))
  }
  s.pause = null
  if (p.style === 'idle' || s.over) return
  if (s.storm && good && !s.shelter) setShelter(s, true)
  if (good) {
    setPolicy(s, { fuelGoal: s.res.ice > 70 || (s.at && sitesOf(s, s.at).some((x) => x.k === 'ice' && x.left > 40)) ? Math.min(200, capacity(s).fuel) : 60, autoCall: true, autoEvening: true, partsGoal: s.knowledge > 150 && !count(s, 'needle') && (s.res.metals > 90 || s.res.parts < 30) ? 60 : 36, rations: daysLeft(s, 'food') < 60, saving: s.power.short && s.battery < 60 && s.power.supply < s.power.demand * 0.7 })
    if (daysLeft(s, 'water') < 40 || daysLeft(s, 'food') < 45 || daysLeft(s, 'oxygen') < 20 || (s.res.parts < 2 && s.res.metals < 2)) if (!callHelp(s)) p.calledHelp++
  } else if (s.res.water < 80 || s.res.food < 60 || s.res.oxygen < 20) if (!callHelp(s)) p.calledHelp++
  if (p.style === 'greedy' && s.t % 480 === 0) { callHome(s); evening(s) }
  const list = wants(s, p), saveUp = list[0] === 'needle'
  // Panels may close every wall. Food or a reactor is worth more than one of them.
  const stuck = (k: Kind) => list.includes(k) && !cell(s, p, k)
  if (good && s.power.supply > s.power.demand * 1.3 && (stuck('reactor') || (stuck('greenhouse') && count(s, 'solar') > 5))) { const old = s.mods.find((m) => m.k === 'solar' && s.mods.some((q) => !SPEC[q.k].outer && q.k !== 'drive' && q.x === m.x && Math.abs(q.y - m.y) === 1)); if (old) scrap(s, old.id) }
  // The first wish that still finds a place.
  const k = list.find((q) => cell(s, p, q)) ?? list[0]
  // Panels bring almost nothing far away: do not build them there.
  if (k && s.mods.filter((m) => m.build).length < 2) {
    const kk = k === 'solar' && light(s) < 0.15 ? list[1] : k
    if (kk) { const c = cell(s, p, kk); if (c) build(s, kk, c[0], c[1]); else { const old = s.mods.find((m) => m.k === 'solar'); if (old && s.knowledge >= 200 && light(s) < 0.1) scrap(s, old.id) } }
  }
  if (s.flight) return
  // A detour may already have brought the ship to the next place.
  if (s.at && p.route[p.leg] === s.at) p.leg++
  const next = p.route[p.leg]
  if (good && s.at !== 'earth' && !(next in SYS && len(s.pos) >= needleEdge(s.sys)) && detour(s, (s.t - p.arrived) / 24)) return
  if (!next) return
  if (s.at) {
    const site = sitesOf(s, s.at)
    if (site.length && site.some((x) => x.cert < MINE_CERT) && !s.probes.length) launchProbe(s, s.at)
    const cap = capacity(s), need = (kind: string) => { const r = kind as 'ice'; return s.res[r] < cap[r] - 1 ? (1 - s.res[r] / cap[r]) * (kind === 'ice' && s.res.water < cap.water * 0.5 ? 2 : kind === 'helium' || (saveUp && kind === 'metals') ? 1.6 : 1) : 0 }
    let b = -1, v = 0.05
    site.forEach((x, i) => { if (x.cert >= MINE_CERT && x.left > 0 && need(x.k) > v) { v = need(x.k); b = i } })
    setMining(s, b >= 0 ? b : null)
  }
  // At another star: a lighthouse, the page of the atlas, and one day a second village.
  if (good && s.sys !== 'sol' && s.at) { if (!lightError(s) && s.res.metals > 55) startLight(s); if (!harbourError(s)) askHarbour(s) }
  const stay = (s.t - p.arrived) / 24, sick = alive(s).some((q) => worst(q) > 40), broken = s.mods.some((m) => m.fault || m.build)
  const minStay = s.at === 'earth' ? 2 : !s.at ? 0 : good ? 45 : p.style === 'greedy' ? 20 : 8
  let ok = stay >= minStay && !(good && (sick || broken))
  // Strong radiation: take what is there and leave in time.
  const hot = !!s.at && BODIES[s.at].rad > 0.3 && good && alive(s).some((q) => q.acute > 70)
  if (good && s.at !== 'earth' && s.mining !== null && stay < 200) ok = false
  if (good && s.sys !== 'sol' && s.at && stay < 260 && (s.lamp || !s.pages.includes(s.sys))) ok = false
  if (good && s.at && list.length && stay < 260 && s.at !== 'earth' && (list[0] !== 'needle' || stay < 400) && s.mining !== null) ok = false
  if (next === 'edge' && len(s.pos) >= needleEdge(s.sys)) { p.leg++; return }
  if (p.leg > 0 && next in SYS && ok) {
    const n = s.mods.find((m) => m.k === 'needle')
    if (n && !n.build && n.charge >= NEEDLE_KWH * 0.99 && s.res.helium >= jumpCost(s, next)) { if (!jump(s, next)) p.leg++ }
    return
  }
  if (next === 'edge' && ok) {
    // Without the Needle and its helium the edge is only cold and dark: gather more first.
    if (!s.mods.some((m) => m.k === 'needle' && !m.build) || s.res.helium < needleHelium(starDistance(s.sys, p.route[p.leg + 1])) || supplyAt(s, 0) < demandAt(s, 0) * 1.12 || (waterDays(s) < plan(s, EDGE, 'normal')!.hours / 24 + 330 && (s.res.ice < capacity(s).ice - 6 || waterDays(s) < plan(s, EDGE, 'normal')!.hours / 24 + 150)) || foodDays(s) < 400) { if (stay > 60) shuttle(s); return }
  }
  if (hot && next !== 'edge') ok = true
  if (!ok) return
  const go = (d: string) => { const mode: Mode = good ? pickPlan(s, d)?.mode ?? 'eco' : p.style === 'greedy' ? 'fast' : 'normal'; let e = depart(s, d, mode); if (e === 'noFuel') e = depart(s, d, 'eco'); if (e === 'noFuel' && stay > 200) { if (!callHelp(s)) p.calledHelp++; if (stay > 500) e = depart(s, d, 'drift') } return !e }
  if (good && !hot && next !== 'edge' && next !== 'moon') { const f = pickPlan(s, next); if (f && (foodDays(s) < f.hours / 24 + 50 || waterDays(s) < f.hours / 24 + (sitesOf(s, next).some((x) => x.k === 'ice' && x.left > 40) ? 90 : 330))) return }
  if (good && !hot && next !== 'edge' && next !== 'moon') { const f = plan(s, next, 'normal'); if (f && supplyAt(s, f.light) < demandAt(s, f.light) * 0.95 && stay < 500) return }
  if (go(next === 'edge' ? EDGE : next)) p.leg++
}
const pickPlan = (s: State, d: string) => { const n = plan(s, d, 'normal'); return n && n.fuel <= s.res.fuel ? n : plan(s, d, 'eco') }
const waterDays = (s: State) => (s.res.water + s.res.ice * 95) / (alive(s).length * (10.1 * (s.knowledge >= 400 ? 0.02 : s.knowledge >= 130 ? 0.06 : 0.1) + 0.45) + count(s, 'greenhouse') * (s.res.food > capacity(s).food * 0.95 ? 0.35 : 1.1))
const foodDays = (s: State) => { const n = -(net(s, 'food')); return n > 0.2 ? s.res.food / n : 999 }
/** Water, parts or food run low and this place has nothing: go to the nearest place that has it. */
const best = (s: State, id: string) => { const f = plan(s, id, 'normal'); if (f && f.fuel <= s.res.fuel * 0.9) return f; const e = plan(s, id, 'eco'); return e && e.fuel <= s.res.fuel ? e : plan(s, id, 'drift') }
function detour(s: State, stay: number): boolean {
  const here = s.at ? sitesOf(s, s.at) : [], ice = waterDays(s) < 500, metal = s.res.metals + s.res.parts < 22
  // Take what this place has before going for the other thing.
  if (stay < 60 && here.some((x) => x.left > 5 && (x.k === 'ice' ? ice : x.k === 'metals' && metal))) return false
  for (const [bad, k] of [[ice, 'ice'], [metal, 'metals']] as const) {
    if (!bad || here.some((x) => x.k === k && x.left > 5)) continue
    const d = Object.values(BODIES).filter((b) => b.sys === s.sys && b.id !== s.at && b.rad < 1 && sitesOf(s, b.id).some((x) => x.k === k && x.left > 25)).map((b) => ({ id: b.id, f: best(s, b.id) })).filter((x) => x.f && x.f.fuel <= s.res.fuel && (k === 'ice' || x.f.hours / 24 < waterDays(s) - 60)).sort((a, b) => a.f!.hours - b.f!.hours)[0]
    // Leave while the water still lasts for the way.
    if (k === 'ice' && d && waterDays(s) > Math.max(170, d.f!.hours / 24 + 100)) continue
    if (d && !depart(s, d.id, d.f!.mode)) return true
  }
  return false
}
const SYS: Record<string, 1> = { proxima: 1, barnard: 1 }
/** Goes between the metal and helium places until the Needle is ready. */
function shuttle(s: State) {
  if (s.sys !== 'sol') return
  if (supplyAt(s, 0) < demandAt(s, 0) * 1.12 && s.res.metals > 40) return
  const needHe = s.res.helium < needleHelium(5.96), dry = waterDays(s) < 850 && s.res.ice < capacity(s).ice - 6, want = needHe ? ['saturn', 'uranus'] : dry ? ['enceladus', 'tethys', 'dione', 'rhea', 'callisto', 'ceres'] : ['psyche', 'vesta', 'callisto', 'iapetus', 'rhea']
  const d = want.filter((id) => id !== s.at && sitesOf(s, id).some((x) => x.k === (needHe ? 'helium' : dry ? 'ice' : 'metals') && x.left > 5)).map((id) => ({ id, f: plan(s, id, 'eco') })).filter((x) => x.f && x.f.fuel < s.res.fuel).sort((a, b) => a.f!.hours - b.f!.hours)[0]
  if (d && (dry || waterDays(s) > d.f!.hours / 24 + 90)) depart(s, d.id, 'eco')
}
export const describe = (s: State) => `${s.at ? BODIES[s.at].id : s.flight?.dest ?? 'space'} crew ${alive(s).length} know ${s.knowledge.toFixed(0)} mods ${s.mods.length} ` + Object.entries(s.res).map(([k, v]) => k + ' ' + v.toFixed(0)).join(' ') + ` bat ${s.battery.toFixed(0)}/${batteryCap(s).toFixed(0)} sup ${s.power.supply.toFixed(0)} dem ${s.power.demand.toFixed(0)} he ${count(s, 'needle')} mood ${(alive(s).reduce((n, p) => n + p.mood, 0) / alive(s).length).toFixed(0)} hp ${(alive(s).reduce((n, p) => n + p.health, 0) / alive(s).length).toFixed(0)} cond ${(s.mods.reduce((n, m) => n + m.cond, 0) / s.mods.length).toFixed(0)} faults ${s.mods.filter((m) => m.fault).length} air ${ready(s, 'air').length}`
