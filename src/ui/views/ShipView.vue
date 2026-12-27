<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { build, SPEC } from '../../engine/game'
import { isOuter, mod, near, paths, W, H, placeError } from '../../engine/modules'
import { preview } from '../../engine/village'
import type { Kind, Person, State, TaskKind } from '../../engine/types'
import { t } from '../i18n'
import { blocked, game, toast, touch, ui } from '../store'
import { CH, CW, drawMarks, drawShip, drawSky, type Actor, type View } from '../art/ship'
import Icon from '../Icon.vue'
import * as sound from '../sound'

const box = ref<HTMLDivElement>(), canvas = ref<HTMLCanvasElement>(), actors = new Map<number, Actor>()
const cam = { k: 1, ox: 0, oy: 0, tk: 1, tx: 0, ty: 0, free: false }
let hover: string | null = null, raf = 0, last = 0, watchSize: ResizeObserver, sample = new Map<number, Seen & { until: number }>()
interface Seen { at: number; k: TaskKind; outside: boolean }

function fit(jump = false) {
  const s = game(), el = box.value; if (!s || !el) return
  const cells = s.mods.map((m) => [m.x, m.y])
  if (ui.place) for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (!placeError(s, ui.place, x, y)) cells.push([x, y])
  const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]), x0 = Math.min(...xs) * CW - 46, x1 = (Math.max(...xs) + 1) * CW + 58, y0 = Math.min(...ys) * CH - 16, y1 = (Math.max(...ys) + 1) * CH + 22
  const w = el.clientWidth, h = el.clientHeight
  cam.tk = Math.min(2.1, w / (x1 - x0), h / (y1 - y0)); cam.tx = w / 2 - (x0 + x1) / 2 * cam.tk; cam.ty = h / 2 - (y0 + y1) / 2 * cam.tk
  cam.free = false
  if (jump || ui.calm) { cam.k = cam.tk; cam.ox = cam.tx; cam.oy = cam.ty }
}
/** A place on the floor of the room. Beds and tables have their own places. */
function spot(s: State, p: Person): [number, number] {
  const g = goal(s, p), id = g.at, m = mod(s, id) ?? s.mods[0], here = s.crew.filter((q) => q.alive && goal(s, q).at === id), i = here.indexOf(p), n = here.length
  if (isOuter(m)) return [m.x * CW + 30 + i * 34, m.y * CH + 20]
  if (g.outside && g.k === 'mine') return [m.x * CW + 34 + i * 30, (m.y + (near(s, m).some((q) => q.y > m.y) ? -0.12 : 1.42)) * CH]
  if (m.k === 'quarters' && g.k === 'sleep') return [m.x * CW + (i % 2 ? 78 : 32), m.y * CH + (i > 3 ? 69 : i < 2 ? 40 : 62)]
  if (m.k === 'medbay' && g.k === 'bed') return [m.x * CW + 42, m.y * CH + 52]
  return [m.x * CW + (n === 1 ? (m.k === 'bridge' ? 46 : 60) : 20 + (i * 60) / Math.max(1, n - 1)), m.y * CH + 70]
}
/** At high speed a person changes room many times a second. The picture then follows more slowly. */
function goal(s: State, p: Person): Seen {
  const real = { at: p.at, k: p.task.k, outside: p.outside }
  if (!ui.running || ui.speed < 3) return real
  const q = sample.get(p.id), now = performance.now()
  if (!q || now > q.until || !mod(s, q.at)) { sample.set(p.id, { ...real, until: now + 1300 + (p.id * 173) % 500 }); return real }
  return q
}
function move(s: State, dt: number) {
  const d = paths(s).dist
  for (const p of s.crew) if (p.alive) {
    const see = goal(s, p), g = see.at; let a = actors.get(p.id)
    if (!a) { const [x, y] = spot(s, p); actors.set(p.id, a = { x, y, path: [], at: g, dir: 1, moving: false, out: see.outside, k: see.k }); continue }
    if (a.at !== g) {
      const path: number[] = []; let c = a.path[0] ?? a.at, guard = 0; const back = d.get(g)
      while (c !== g && back && guard++ < 40) { const m = mod(s, c); if (!m) break; const n = near(s, m).filter((q) => (back.get(q.id) ?? 99) < (back.get(c) ?? 99)).sort((x, y) => back.get(x.id)! - back.get(y.id)!)[0]; if (!n) break; path.push(n.id); c = n.id }
      a.path = path; a.at = g
    }
    a.k = see.k; a.out = see.outside && a.path.length < 1
    const [tx, ty] = a.path.length > 1 ? (() => { const m = mod(s, a.path[0]); return m ? [m.x * CW + 50, m.y * CH + 70] : spot(s, p) })() : spot(s, p)
    const dx = tx - a.x, dy = ty - a.y, far = Math.hypot(dx, dy), v = (ui.speed >= 3 && ui.running ? 520 : ui.speed === 2 && ui.running ? 330 : 130) * dt
    if (far <= v || (ui.calm && far > 0)) { a.x = tx; a.y = ty; if (a.path.length > 1) a.path.shift(); else { a.path = []; a.moving = false } }
    else { a.x += dx / far * v; a.y += dy / far * v; a.moving = true; if (Math.abs(dx) > 2) a.dir = dx > 0 ? 1 : -1 }
  } else actors.delete(p.id)
}
function draw(now: number) {
  raf = requestAnimationFrame(draw)
  const el = canvas.value, s = game(); if (!el || !s || !box.value) return
  const dt = Math.min(0.06, (now - last) / 1000); last = now
  const w = box.value.clientWidth, h = box.value.clientHeight, dpr = Math.min(2, devicePixelRatio || 1)
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); fit(true) }
  const e = 1 - Math.exp(-dt * 7); cam.k += (cam.tk - cam.k) * e; cam.ox += (cam.tx - cam.ox) * e; cam.oy += (cam.ty - cam.oy) * e
  move(s, dt)
  if (at.value !== (hover ?? '')) at.value = hover ?? ''
  const c = el.getContext('2d')!, v: View = { w, h, k: cam.k, ox: cam.ox, oy: cam.oy, t: now / 1000, calm: ui.calm, mod: ui.mod, person: ui.person, hover, place: ui.place, dpr, nobody: t('nobody'), names }
  c.setTransform(dpr, 0, 0, dpr, 0, 0); drawSky(c, s, v); drawShip(c, s, v, actors); drawMarks(c, s, v, actors)
}
let names: Record<string, string> = {}
const rename = () => { names = Object.fromEntries((Object.keys(SPEC) as Kind[]).map((k) => [k, t('mod.' + k)])) }
watch(() => [ui.place, game()?.mods.length], () => { if (!cam.free || ui.place) fit() })
watch(() => t('mod.air'), rename, { immediate: true })
onMounted(() => { addEventListener('keydown', key); fit(true); raf = requestAnimationFrame(draw); watchSize = new ResizeObserver(() => fit(true)); watchSize.observe(box.value!) })
onBeforeUnmount(() => { removeEventListener('keydown', key); cancelAnimationFrame(raf); watchSize.disconnect() })

// Touch and mouse: drag moves, two fingers or the wheel zoom, a tap selects.
const fingers = new Map<number, { x: number; y: number }>(); let moved = 0, pinch = 0
const pos = (e: PointerEvent | WheelEvent) => { const r = canvas.value!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
const world = (p: { x: number; y: number }) => ({ x: (p.x - cam.ox) / cam.k, y: (p.y - cam.oy) / cam.k })
function down(e: PointerEvent) { canvas.value!.setPointerCapture(e.pointerId); fingers.set(e.pointerId, pos(e)); if (fingers.size === 1) moved = 0; pinch = 0 }
function drag(e: PointerEvent) {
  const p = pos(e), w = world(p); hover = e.pointerType === 'touch' ? null : Math.floor(w.x / CW) + ',' + Math.floor(w.y / CH)
  const f = fingers.get(e.pointerId); if (!f) return
  const dx = p.x - f.x, dy = p.y - f.y; moved += Math.hypot(dx, dy); fingers.set(e.pointerId, p)
  if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom(d / pinch, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); pinch = d }
  else if (moved > 6) { cam.tx += dx; cam.ty += dy; cam.ox += dx; cam.oy += dy; cam.free = true }
}
function zoom(f: number, at?: { x: number; y: number }) {
  const w = box.value!.clientWidth, h = box.value!.clientHeight, p = at ?? { x: w / 2, y: h / 2 }, k = Math.max(0.3, Math.min(3.5, cam.tk * f)), q = k / cam.tk
  cam.tx = p.x - (p.x - cam.tx) * q; cam.ty = p.y - (p.y - cam.ty) * q; cam.tk = k; cam.free = true
}
/** Does any free place touch a room that cares? */
const signs = computed(() => { void ui.v; const s = game(), k = ui.place; if (!k) return false; for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (!placeError(s, k, x, y) && preview(s, k, x, y).length) return true; return false })
const at = ref('')
const say = computed(() => { void ui.v; const c = at.value.split(',').map(Number); return ui.place && c.length === 2 && !placeError(game(), ui.place, c[0], c[1]) ? preview(game(), ui.place, c[0], c[1]) : [] })
function put(x: number, y: number) {
  const s = game()
  const err = build(s, ui.place!, x, y)
  if (err) { if (x >= 0 && y >= 0 && x < W && y < H) toast(t('err.' + err)); return }
  sound.play('tap'); toast(t('placed')); ui.fresh = s.mods.at(-1)!.id; ui.mod = ui.fresh; ui.person = null; ui.place = null; touch()
}
/** Arrow keys move from room to room, or from place to place while building. Enter chooses. */
function key(e: KeyboardEvent) {
  const on = document.activeElement
  if (blocked() || e.ctrlKey || e.metaKey || e.altKey || !(ui.place || on === document.body || on === canvas.value)) return
  const s = game(), dir = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key], cur = hover?.split(',').map(Number)
  if (dir) {
    e.preventDefault(); if (on instanceof HTMLElement && on !== canvas.value) on.blur()
    const cells: number[][] = []
    if (ui.place) { for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (!placeError(s, ui.place, x, y)) cells.push([x, y]) } else for (const m of s.mods) cells.push([m.x, m.y])
    if (!cur || !cells.some((c) => c[0] === cur[0] && c[1] === cur[1])) { const c = cells[0]; if (c) hover = c.join(','); return }
    const cost = (c: number[]) => { const dx = c[0] - cur[0], dy = c[1] - cur[1], along = dx * dir[0] + dy * dir[1], side = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]); return along > 0 ? along + side * 2 : 99 }
    const best = cells.slice().sort((a, b) => cost(a) - cost(b))[0]; if (cost(best) < 99) hover = best.join(',')
  } else if (e.key === 'Enter' && cur && (ui.place || on === document.body || on === canvas.value)) {
    e.preventDefault(); if (ui.place) return put(cur[0], cur[1])
    const m = s.mods.find((m) => m.x === cur[0] && m.y === cur[1]); if (m) { ui.mod = m.id; ui.person = null; sound.play('tap') }
  }
}
function up(e: PointerEvent) {
  const f = fingers.get(e.pointerId); fingers.delete(e.pointerId)
  if (!f || moved > 6 || e.type === 'pointercancel') return
  const s = game(), w = world(f), x = Math.floor(w.x / CW), y = Math.floor(w.y / CH)
  sound.wake()
  if (ui.place) return put(x, y)
  let best: number | null = null, d = 20
  for (const [id, a] of actors) { const q = Math.hypot(a.x - w.x, a.y - 17 - w.y); if (q < d) { d = q; best = id } }
  if (best !== null) { ui.person = best; ui.mod = null; sound.play('tap'); return }
  const m = s.mods.find((m) => m.x === x && m.y === y)
  ui.mod = m ? m.id : null; ui.person = null; if (m) sound.play('tap')
}
</script>
<template>
  <div ref="box" class="ship">
    <canvas ref="canvas" :aria-label="t('tab.ship')" role="img" tabindex="0" @pointerdown="down" @pointermove="drag" @pointerup="up" @pointercancel="up" @pointerleave="hover = null" @wheel.prevent="(e) => zoom(e.deltaY < 0 ? 1.15 : 0.87, pos(e))" />
    <div class="tools">
      <button :aria-label="t('zoomIn')" @click="zoom(1.3)"><Icon n="plus" /></button>
      <button :aria-label="t('zoomOut')" @click="zoom(0.77)"><Icon n="minus" /></button>
      <button :aria-label="t('center')" @click="fit()"><Icon n="center" /></button>
    </div>
    <div v-if="ui.place" class="placing"><span>{{ t('placeHelp', { mod: '@mod.' + ui.place }) }} <small v-if="say.length"><template v-for="x in say" :key="x.k">{{ x.good ? '+' : '−' }} {{ t('nb.' + x.k) }}. </template></small><small v-else>{{ t(signs ? 'placeSigns' : 'placeNear') }}</small></span><button @click="ui.place = null">{{ t('cancel') }}</button></div>
  </div>
</template>
