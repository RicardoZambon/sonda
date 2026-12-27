import { computed, reactive, watch } from 'vue'
import { alerts } from '../engine/alerts'
import { newGame, read, save as dump, tick, VERSION } from '../engine/game'
import type { Kind, Level, State } from '../engine/types'
import { lang, t } from './i18n'
import * as sound from './sound'

export type Tab = 'now' | 'crew' | 'build' | 'map' | 'log'
export const RATE = [0, 1, 8, 24, 120, 240]
/** The engine state is a plain object outside of Vue. `v` changes when the screen must look again. */
let S: State | null = null
export const ui = reactive({
  v: 0, running: false, speed: 2, tab: 'now' as Tab, mod: null as number | null, person: null as number | null, place: null as Kind | null, body: null as string | null, star: null as string | null, stars: false,
  res: null as string | null, modal: null as null | 'menu' | 'codex' | 'welcome' | 'won' | 'won2', sound: true, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, halt: '' as string, toast: '' as string, result: null as null | { k: string; p: Record<string, string | number>; fx?: string[] }, fresh: null as number | null,
})
export const game = (): State => { void ui.v; return S! }
export const playing = computed(() => { void ui.v; return !!S })
export const list = computed(() => { void ui.v; return S ? alerts(S) : [] })
export const touch = () => { ui.v++ }

const KEY = 'sonda.', slots = ['auto', '1', '2', '3']
const store = { get: (k: string) => { try { return localStorage.getItem(KEY + k) } catch { return null } }, set: (k: string, v: string) => { try { localStorage.setItem(KEY + k, v); return true } catch { return false } } }
export function readSlots() { void ui.v; return slots.map((id) => { const x = store.get('save.' + id), r = x ? read(x) : { s: null, err: null }; return { id, ...r, old: !!r.s && !x!.includes(`"v":${VERSION}`) } }) }
export function saveTo(id: string) { if (!S || S.over) return false; const ok = store.set('save.' + id, dump(S)); touch(); return ok }
function enter(s: State) { S = s; told0 = s.t; ui.toast = ''; ui.running = false; ui.halt = ''; ui.mod = ui.person = ui.fresh = null; ui.place = null; ui.body = ui.star = null; ui.stars = s.sys !== 'sol' && false; ui.tab = 'now'; ui.modal = null; ui.result = null; ui.res = null; touch() }
/** Opens a save. Returns null, or the reason why it does not open. */
export function loadText(text: string) { const r = read(text); if (r.s) enter(r.s); return r.err }
export const loadFrom = (id: string) => loadText(store.get('save.' + id) ?? '')
export const told = (err: string | null) => { if (err) toast(t('load.' + err), 6000) }
export function exportText() { return S ? dump(S) : '' }
export function start(level: Level, ship: string) { enter(newGame(Math.floor(Math.random() * 2 ** 31), level, ship.trim() || 'Andorinha')); ui.modal = 'welcome' }
export function leave() { saveTo('auto'); S = null; ui.running = false; ui.modal = null; touch() }

export function toast(text: string, ms = 2600) { ui.toast = text; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => (ui.toast = ''), ms) }
let toastTimer = 0
export const blocked = () => !S || !!S.over || !!S.event || !!ui.result || !!ui.modal
export function run(on: boolean) { if (on && blocked()) return; ui.running = on; if (on) { ui.halt = ''; if (S) S.pause = null } touch() }
/** After a decision time goes on, if it ran before and nothing urgent waits. */
export function resume() { if (flowing && !blocked() && !list.value.some((a) => a.lv > 2)) run(true) }
let flowing = false
export function setSpeed(n: number) { ui.speed = n; if (!ui.running) run(true) }

let last = 0, debt = 0, seen = 0, saved = 0, told0 = 0
function frame(now: number) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.25, (now - last) / 1000); last = now
  if (!S || !ui.running || blocked()) { debt = 0; return }
  debt += dt * RATE[ui.speed]
  const t0 = performance.now()
  while (debt >= 1) {
    const won = S.won; debt--; tick(S)
    if (S.won !== won) { stop('goal:world'); break }
    if (S.pause) { stop(S.pause); break }
    if (performance.now() - t0 > 14) { debt = Math.min(debt, 2); break }
  }
  if (S.log.length && S.t !== told0) { for (let i = S.log.length - 1; i >= 0 && S.log[i].t > told0; i--) if (S.log[i].k === 'unlocked' || S.log[i].k === 'learned') toast(t('log.' + S.log[i].k, S.log[i].p), 6000); told0 = S.t }
  if (now - seen > 125) { seen = now; touch() }
  if (S.t - saved > 240 || S.t < saved) { saved = S.t; saveTo('auto') }
}
function stop(why: string) {
  if (!S) return
  flowing = why.split(':')[0] === 'event'
  S.pause = null; ui.running = false; ui.halt = why.split(':')[0]
  const bad = ['fault', 'storm', 'low', 'critical', 'death', 'accident', 'radSick', 'over'].includes(ui.halt)
  sound.play(bad ? 'alarm' : ui.halt === 'event' ? 'bell' : 'good')
  if (why === 'goal:world') ui.modal = 'won'; if (why === 'goal:harbour') ui.modal = 'won2'
  if (ui.halt === 'arriveStar') { ui.stars = false; ui.body = null }
  saveTo('auto'); touch()
}
requestAnimationFrame((t) => { last = t; frame(t) })
/** Part of the hour that has passed, for smooth drawing. */
export const between = () => ui.running ? Math.min(1, debt) : 0

const pref = JSON.parse(store.get('prefs') ?? '{}')
if (typeof pref.lang === 'number') lang.value = pref.lang ? 1 : 0; else lang.value = navigator.language.startsWith('pt') ? 0 : 1
if (typeof pref.sound === 'boolean') ui.sound = pref.sound
if (typeof pref.calm === 'boolean') ui.calm = pref.calm
watch(() => [lang.value, ui.sound, ui.calm], () => { store.set('prefs', JSON.stringify({ lang: lang.value, sound: ui.sound, calm: ui.calm })); document.documentElement.lang = lang.value ? 'en' : 'pt-BR'; sound.enable(ui.sound) }, { immediate: true })
