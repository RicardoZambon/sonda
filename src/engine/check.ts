import { BODIES, STAR } from './bodies'
import { EDGE } from './flight'
import { EVENT } from './events'
import { GOALS } from './goals'
import { H, SPEC, W } from './modules'
import { DUTIES, RES, SKILLS, type State } from './types'

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const list = (v: unknown, max: number): v is unknown[] => Array.isArray(v) && v.length <= max
const strings = (v: unknown, max: number, ok: (x: string) => boolean = () => true) => list(v, max) && v.every((x) => typeof x === 'string' && ok(x))
const obj = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v)
const own = (o: object, k: unknown) => typeof k === 'string' && Object.hasOwn(o, k)
const nums = (v: unknown, keys?: readonly string[]) => obj(v) && Object.values(v as object).every(num) && (keys ?? []).every((k) => num((v as Record<string, number>)[k]))
const vec = (v: unknown) => list(v, 3) && v.length === 3 && v.every(num)
const unique = (l: unknown[]) => new Set(l).size === l.length
const plain = (v: unknown) => obj(v) && Object.values(v as object).every((x) => typeof x === 'string' || num(x))
const maybe = (v: unknown, ok: (v: unknown) => boolean) => v === null || v === undefined || ok(v)
const place = (v: unknown) => own(BODIES, v), star = (v: unknown) => own(STAR, v), goal = (v: unknown) => place(v) || v === EDGE
const TASKS = ['fix', 'maintain', 'build', 'craft', 'tend', 'treat', 'talk', 'pilot', 'study', 'mine', 'light', 'sleep', 'meal', 'rest', 'bed', 'shelter', 'gather']
const task = (v: unknown) => obj(v) && TASKS.includes((v as { k: string }).k) && [(v as State['crew'][0]['task']).mod, (v as State['crew'][0]['task']).who, (v as State['crew'][0]['task']).site].every((x) => maybe(x, num))

/** Is this the shape of a voyage? A file can be cut, edited or made by another program. `blank` is a fresh voyage. */
export function sound(s: State, blank: State): boolean {
  for (const k in blank) { const a = blank[k as 't'] as unknown, b = s[k as 't'] as unknown; if (b === undefined || (a !== null && k !== 'at' && (typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b) || b === null)) || (typeof a === 'number' && !num(b))) return false }
  if (!['calm', 'normal', 'hard'].includes(s.level) || !star(s.sys) || !maybe(s.at, place) || !vec(s.pos)) return false
  if (!nums(s.res, RES) || !nums(s.ties) || !nums(s.seen) || !nums(s.flags) || !nums(s.survey) || !nums(s.stats, Object.keys(blank.stats))) return false
  if (RES.some((r) => s.res[r] < 0) || s.battery < 0 || s.t < 0) return false
  for (const k in blank.policy) if (typeof s.policy[k as 'craft'] !== typeof blank.policy[k as 'craft']) return false
  if (Object.values(s.flow).some((f) => !nums(f)) || Object.keys(blank.power).some((k) => typeof s.power[k as 'used'] !== typeof blank.power[k as 'used'])) return false
  // The ship
  if (!list(s.mods, W * H) || !s.mods.every((m) => obj(m) && own(SPEC, m.k) && [m.id, m.x, m.y, m.cond, m.tend, m.charge].every(num) && Number.isInteger(m.x) && Number.isInteger(m.y) && m.x >= 0 && m.y >= 0 && m.x < W && m.y < H
    && maybe(m.fault, (f) => ['fault', 'leak', 'fire', 'breach'].includes((f as { k: string }).k) && [m.fault!.need, m.fault!.done, m.fault!.age].every(num)) && maybe(m.build, (b) => nums(b, ['need', 'done'])))) return false
  if (!unique(s.mods.map((m) => m.id)) || !unique(s.mods.map((m) => m.x + ',' + m.y)) || ['drive', 'bridge'].some((k) => s.mods.filter((m) => m.k === k && !m.build).length !== 1)) return false
  // The people
  if (!list(s.crew, 60) || !s.crew.length || !s.crew.every((p) => obj(p) && [p.id, p.look, p.shift, p.health, p.fatigue, p.mood, p.hunger, p.dose, p.acute, p.critical, p.at, p.joined, p.boost].every(num)
    && typeof p.name === 'string' && p.name.length < 60 && ['f', 'm'].includes(p.g) && SKILLS.includes(p.job) && nums(p.skills, SKILLS) && nums(p.duty, DUTIES) && task(p.task) && maybe(p.order, task)
    && list(p.conds, 20) && p.conds.every((c) => obj(c) && ['injury', 'illness', 'radiation'].includes(c.k) && num(c.sev)))) return false
  if (!unique(s.crew.map((p) => p.id)) || Math.max(...s.crew.map((p) => p.id), ...s.mods.map((m) => m.id)) > 1e9) return false
  if (!s.over && !s.crew.some((p) => p.alive)) return false
  // The way
  const f = s.flight
  if (f && !(['cruise', 'needle'].includes(f.kind) && (f.kind === 'needle' ? star(f.dest) : goal(f.dest)) && star(f.sys) && star(f.toSys) && ['eco', 'normal', 'fast', 'drift'].includes(f.mode) && [f.total, f.prog, f.ta].every(num) && obj(f.from) && maybe(f.from.id, place) && vec(f.from.pos) && [f.from.t, f.from.to, f.from.turn, f.from.spin].every(num) && maybe(f.edge, vec))) return false
  if (!Object.entries(s.sites).every(([b, l]) => place(b) && list(l, 12) && l.every((x) => obj(x) && ['ice', 'metals', 'fuel', 'helium'].includes(x.k) && [x.amount, x.left, x.rich, x.cert].every(num)))) return false
  if (!strings(s.visited, 2000, place) || !strings(s.lights, 200, star) || !strings(s.pages, 200, star) || !Object.keys(s.survey).every(star)) return false
  if (!list(s.probes, 60) || !s.probes.every((p) => obj(p) && place(p.target) && [p.id, p.t0, p.t1, p.q].every(num) && vec(p.from) && vec(p.to))) return false
  if (!maybe(s.mining, num) || !maybe(s.storm, (x) => nums(x, ['warn', 'left', 'power'])) || !maybe(s.drone, (x) => nums(x, ['t']))) return false
  if (!maybe(s.lamp, (x) => star((x as { at: string }).at) || place((x as { at: string }).at)) || !maybe(s.harbour, (x) => place((x as { body: string }).body))) return false
  if (!maybe(s.custom, (x) => ['school', 'table', 'watch', 'garden'].includes(x as string))) return false
  // The story
  const e = s.event
  if (e && !(obj(e) && own(EVENT, e.id) && num(e.t) && list(e.who, 60) && e.who.every((i) => s.crew.some((p) => p.id === i)) && maybe(e.body, place) && maybe(e.n, num))) return false
  if (!maybe(s.over, (x) => typeof (x as { cause: string }).cause === 'string' && num((x as { t: number }).t)) || !maybe(s.won, num) || !maybe(s.pause, (x) => typeof x === 'string')) return false
  if (!list(s.goalsDone, GOALS.length) || !s.goalsDone.every((g) => obj(g) && GOALS.some((q) => q.id === g.id) && num(g.t))) return false
  return list(s.log, 5000) && s.log.every((l) => obj(l) && num(l.t) && typeof l.k === 'string' && plain(l.p))
}
