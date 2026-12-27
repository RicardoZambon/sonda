import type { SiteKind } from './bodies'
import type { Vec } from './orbits'

export type Res = 'oxygen' | 'water' | 'food' | 'parts' | 'metals' | 'ice' | 'fuel' | 'helium'
export const RES: Res[] = ['oxygen', 'water', 'food', 'parts', 'metals', 'ice', 'fuel', 'helium']
export type Kind = 'drive' | 'bridge' | 'quarters' | 'common' | 'solar' | 'battery' | 'reactor' | 'greenhouse' | 'water' | 'air' | 'workshop' | 'medbay' | 'storage' | 'probes' | 'airlock' | 'lab' | 'refinery' | 'needle'
export type FaultKind = 'fault' | 'leak' | 'fire' | 'breach'
export interface Fault { k: FaultKind; need: number; done: number; age: number; parts: boolean | null }
export interface Module { id: number; k: Kind; x: number; y: number; cond: number; on: boolean; off: boolean; fault: Fault | null; build: { need: number; done: number; /** Metals that went in. */ paid?: number } | null; tend: number; charge: number; /** Padded walls: nobody hears it. */ mute?: boolean }

export type Skill = 'pilot' | 'engineer' | 'botany' | 'medicine' | 'science' | 'eva'
export const SKILLS: Skill[] = ['pilot', 'engineer', 'botany', 'medicine', 'science', 'eva']
export type Duty = 'repair' | 'build' | 'grow' | 'care' | 'fly' | 'study' | 'outside'
export const DUTIES: Duty[] = ['repair', 'build', 'grow', 'care', 'fly', 'study', 'outside']
export const DUTY_SKILL: Record<Duty, Skill> = { repair: 'engineer', build: 'engineer', grow: 'botany', care: 'medicine', fly: 'pilot', study: 'science', outside: 'eva' }
export type TaskKind = 'fix' | 'maintain' | 'build' | 'craft' | 'tend' | 'treat' | 'talk' | 'pilot' | 'study' | 'mine' | 'light' | 'sleep' | 'meal' | 'rest' | 'bed' | 'shelter' | 'gather'
export type Why = 'duty' | 'danger' | 'order' | 'need' | 'idle' | 'help' | 'ship'
export interface Task { k: TaskKind; mod?: number; who?: number; site?: number; why: Why }
export type Trait = 'calm' | 'restless' | 'cheerful' | 'stubborn' | 'caring' | 'curious'
export type CondKind = 'injury' | 'illness' | 'radiation'
export interface Cond { k: CondKind; sev: number; seen: boolean }
export interface Person {
  id: number; name: string; g: 'f' | 'm'; job: Skill; home: string; look: number; trait: Trait
  skills: Record<Skill, number>; duty: Record<Duty, number>; shift: 0 | 1
  health: number; fatigue: number; mood: number; hunger: number
  /** Lifetime dose in mSv. */ dose: number
  /** Recent dose that the body has not yet recovered from. */ acute: number
  conds: Cond[]; critical: number; alive: boolean; died?: { t: number; cause: string }
  at: number; task: Task; order: Task | null; asleep: boolean; joined: number; outside: boolean; boost: number
  talent?: string; partner?: number; /** The quarters they wish to sleep in. */ room?: number; rescued?: boolean; /** Stayed behind in the second village. */ left?: { t: number; body: string }
}
export type Mode = 'eco' | 'normal' | 'fast' | 'drift'
export interface Flight { kind: 'cruise' | 'needle'; dest: string; from: { id: string | null; pos: Vec; t: number; to: number; turn: number; spin: number }; edge?: Vec; total: number; prog: number; mode: Mode; sys: string; toSys: string; ta: number; delay: number }
export interface Site { k: SiteKind; amount: number; left: number; rich: number; cert: number }
export interface Probe { id: number; target: string; t0: number; t1: number; q: number; from: Vec; to: Vec }
export interface Log { t: number; k: string; p: Record<string, string | number>; lv: 0 | 1 | 2 | 3 }
export interface GameEvent { id: string; t: number; who: number[]; body?: string; n?: number }
export type Level = 'calm' | 'normal' | 'hard'
export interface Policy { rations: boolean; saving: boolean; autoCall: boolean; autoEvening: boolean; autoShelter: boolean; partsGoal: number; fuelGoal: number; craft: boolean; refine: boolean }
export interface State {
  v: number; seed: number; rng: number; level: Level; ship: string; t: number; rev: number; nextId: number
  mods: Module[]; crew: Person[]; ties: Record<string, number>
  res: Record<Res, number>; battery: number; co2: number
  /** Hours without enough water. */ dry: number
  /** Share of the food need that was missing in the last hour. */ unfed: number
  power: { supply: number; demand: number; used: number; solar: number; short: boolean }
  /** Mean change per day: resource -> cause -> amount. */ flow: Record<string, Record<string, number>>; flowT: number
  sys: string; at: string | null; pos: Vec; flight: Flight | null; nav: number
  sites: Record<string, Site[]>; mining: number | null; visited: string[]; probes: Probe[]
  knowledge: number; policy: Policy
  storm: { warn: number; left: number; power: number } | null; nextStorm: number; nextHit: number
  shelter: boolean; gather: number; lastCall: number; lastEvening: number; lastHelp: number; drone: { t: number } | null
  event: GameEvent | null; nextEvent: number; seen: Record<string, number>; flags: Record<string, number>
  /** The custom that the last council chose. */ custom: string | null
  /** Stars with a lighthouse, the one in work, hours of study for each star, and finished pages of the atlas. */
  lights: string[]; lamp: { at: string; done: number; need: number } | null; survey: Record<string, number>; pages: string[]; harbour: { body: string; t: number } | null
  goal: number; goalsDone: { id: string; t: number }[]; log: Log[]; over: null | { t: number; cause: string }; won: number | null
  pause: string | null; stats: { fixed: number; mined: number; built: number; rescued: number; lost: number; km: number; jumps: number; crafted: number }
}
