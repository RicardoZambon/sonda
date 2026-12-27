<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { bodiesOf, BODIES, STAR, STARS } from '../../engine/bodies'
import { jd, plan, share, wayPoint, EDGE, starDistance } from '../../engine/flight'
import { add, len, needleEdge, posAU, sub, type Vec } from '../../engine/orbits'
import { reachOf } from '../../engine/skies'
import type { Mode, State } from '../../engine/types'
import { bodyName, num, t } from '../i18n'
import { game, ui } from '../store'
import { FONT, icon, INK, starColor } from '../art/ship'
import Icon from '../Icon.vue'

const props = defineProps<{ mode: Mode }>()
const box = ref<HTMLDivElement>(), canvas = ref<HTMLCanvasElement>()
/** px per AU, centre in AU; for the stars: px per light-year, yaw and pitch. */
const cam = { k: 90, x: 0, y: 0, tk: 90, tx: 0, ty: 0 }, sky = { k: 22, tk: 22, yaw: 0.6, pitch: 0.45 }
/** The engine moves a ship in orbit only every few hours. The map shows it at its world. */
const shipAt = (s: State) => s.at ? posAU(s.at, jd(s)) : s.pos
let raf = 0, last = 0, hits: { id: string; x: number; y: number; r: number }[] = [], orbits = new Map<string, Vec[]>(), sizer: ResizeObserver
function ring(id: string, now: number): Vec[] {
  let o = orbits.get(id); if (o) return o
  const b = BODIES[id], n = b.a > 60 ? 220 : 128; o = []
  // A long orbit is drawn only near its place now.
  const per = Math.abs(b.per), part = Math.min(1, 300000 / per)
  // Near the star a body moves fast: more points where the line turns.
  const at = (q: number) => posAU(id, now + per * part * q)
  const cut = (q0: number, p0: Vec, q1: number, p1: Vec, depth: number) => { if (depth && len(sub(p1, p0)) > 0.12 * Math.min(len(p0), len(p1))) { const q = (q0 + q1) / 2, p = at(q); cut(q0, p0, q, p, depth - 1); cut(q, p, q1, p1, depth - 1) } else o!.push(p1) }
  let last = at(-0.5); o.push(last)
  for (let i = 1; i <= n; i++) { const p = at(i / n - 0.5); cut((i - 1) / n - 0.5, last, i / n - 0.5, p, 7); last = p }
  orbits.set(id, o); return o
}
/** A close view travels with the planet in its middle. */
let hold: { id: string; v: Vec } | null = null
const SHIP = 'ship', holdAt = (s: State, id: string) => id === SHIP ? shipAt(s) : posAU(id, jd(s))
function follow(s: State) { if (!hold || (hold.id !== SHIP && BODIES[hold.id].sys !== s.sys)) return; const v = holdAt(s, hold.id), dx = v[0] - hold.v[0], dy = v[1] - hold.v[1]; hold.v = v; cam.x += dx; cam.y += dy; cam.tx += dx; cam.ty += dy }
function home(jump = false) {
  hold = null
  const s = game(), el = box.value; if (!s || !el) return
  const aim = ui.body ?? s.flight?.dest, here = shipAt(s)
  const m = Math.min(el.clientWidth, el.clientHeight - 100) / 2, d = len(s.pos)
  // A target in the same neighbourhood gets a close view.
  if (aim && BODIES[aim]?.sys === s.sys) { const v = posAU(aim, jd(s)), near = len(sub(v, here)); if (near < 0.02 && (near > 0 || BODIES[aim].parent)) { const e = BODIES[aim], c = e.parent ? posAU(e.parent, jd(s)) : v; cam.tk = m / Math.max(near * 1.7, len(sub(v, c)) * 1.5); cam.tx = c[0]; cam.ty = c[1]; hold = { id: e.parent ?? aim, v: c }; if (jump || ui.calm) { cam.k = cam.tk; cam.x = cam.tx; cam.y = cam.ty } return } }
  const focus = ui.body && BODIES[ui.body]?.sys === s.sys ? len(posAU(ui.body, jd(s))) : ui.body === EDGE ? needleEdge(s.sys) : 0
  const inner = s.sys === 'sol' ? 1.7 : Math.max(...bodiesOf(s.sys).map((b) => b.a)) * 1.15
  cam.tk = m / Math.max(inner, d * 1.18, focus * 1.12); cam.tx = 0; cam.ty = 0
  if (jump || ui.calm) { cam.k = cam.tk; cam.x = 0; cam.y = 0 }
}
function draw(now: number) {
  raf = requestAnimationFrame(draw)
  const el = canvas.value, s = game(); if (!el || !s || !box.value) return
  const dt = Math.min(1, (now - last) / 1000); last = now
  const w = box.value.clientWidth, h = box.value.clientHeight, dpr = Math.min(2, devicePixelRatio || 1)
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr) }
  const c = el.getContext('2d')!; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#0f1433'; c.fillRect(0, 0, w, h)
  // Dark cloth: a fine weave.
  c.strokeStyle = 'rgba(148,184,255,.035)'; c.lineWidth = 1; c.beginPath(); for (let i = 0; i < w; i += 6) { c.moveTo(i + 0.5, 0); c.lineTo(i + 0.5, h) } for (let i = 0; i < h; i += 6) { c.moveTo(0, i + 0.5); c.lineTo(w, i + 0.5) } c.stroke()
  hits = []; const e = 1 - Math.exp(-dt * 7)
  if (ui.stars) { sky.k += (sky.tk - sky.k) * e; stars(c, s, w, h) } else { follow(s); const k0 = cam.k; cam.k *= (cam.tk / cam.k) ** e; const f = (1 - e) * Math.min(1, k0 / cam.k); cam.x = cam.tx + (cam.x - cam.tx) * f; cam.y = cam.ty + (cam.y - cam.ty) * f; system(c, s, w, h, now / 1000) }
}
function stitches(c: CanvasRenderingContext2D, pts: [number, number][], color: string, width = 2.6) { c.setLineDash([8, 6]); c.lineCap = 'round'; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.strokeStyle = color; c.lineWidth = width; c.stroke(); c.setLineDash([]); c.lineCap = 'butt' }
const placed: [number, number, number, number][] = []
function label(c: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, px: number, force = false) {
  c.font = `600 ${px}px ${FONT}`; const tw = c.measureText(text).width, r: [number, number, number, number] = [x + 9, y - px * 0.7, x + 11 + tw, y + px * 0.7]
  if (!force && placed.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) return
  placed.push(r); c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = '#0f1433'; c.strokeText(text, x + 10, y); c.fillStyle = color; c.fillText(text, x + 10, y)
}
function system(c: CanvasRenderingContext2D, s: State, w: number, h: number, time: number) {
  const cx = w / 2 - cam.x * cam.k, cy = h / 2 + cam.y * cam.k, P = (v: Vec): [number, number] => [cx + v[0] * cam.k, cy - v[1] * cam.k], now = jd(s), st = STAR[s.sys], col = starColor(st.type)
  placed.length = 0
  // Light at each distance.
  const unit = Math.sqrt(st.lum) * cam.k
  if (cx > -4000 && cx < 5000) { const g = c.createRadialGradient(cx, cy, 0, cx, cy, Math.max(1, unit * 3.2)); g.addColorStop(0, col + '40'); g.addColorStop(0.2, col + '1a'); g.addColorStop(1, col + '00'); c.fillStyle = g; c.fillRect(0, 0, w, h) }
  for (const q of [1, 0.25, 0.04, 0.01, 0.0025]) { const r = unit / Math.sqrt(q); if (r < 46 || r > Math.hypot(w, h) * 1.2) continue; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.strokeStyle = 'rgba(243,177,95,.13)'; c.lineWidth = 1; c.stroke(); const lx = cx + r * 0.707, ly = cy + r * 0.707; if (lx < w - 50 && ly < h - 10) { c.font = `11px ${FONT}`; c.fillStyle = 'rgba(243,177,95,.6)'; c.textAlign = 'left'; c.fillText(num(q * 100, 2) + '%', lx + 3, ly + 3) } }
  const edge = needleEdge(s.sys) * cam.k; if (edge < Math.hypot(w, h) * 1.2 && edge > 60) { c.setLineDash([2, 7]); c.beginPath(); c.arc(cx, cy, edge, 0, 7); c.strokeStyle = ui.body === EDGE ? INK.cream : 'rgba(189,176,255,.55)'; c.lineWidth = 1.6; c.stroke(); c.setLineDash([]) }
  c.beginPath(); c.arc(cx, cy, 7, 0, 7); c.fillStyle = col; c.fill(); label(c, st.name, cx, cy, col, 13, true); hits.push({ id: 'star', x: cx, y: cy, r: 9 })
  const list = bodiesOf(s.sys), rank = (id: string) => id === ui.body ? -2 : id === s.at ? -1 : BODIES[id].kind === 'rock' || BODIES[id].kind === 'gas' || BODIES[id].kind === 'icegiant' ? 0 : BODIES[id].parent ? 3 : 1
  for (const b of list) if (!b.parent) {
    const o = ring(b.id, now), sel = b.id === ui.body, small = rank(b.id) > 0
    if (b.a * cam.k < 14) continue
    c.beginPath(); o.forEach((v, i) => { const [x, y] = P(v); if (i) c.lineTo(x, y); else c.moveTo(x, y) }); c.strokeStyle = sel ? 'rgba(246,234,208,.7)' : small ? 'rgba(148,184,255,.13)' : 'rgba(148,184,255,.3)'; if (b.mark === 'invented') c.setLineDash([3, 6]); c.lineWidth = sel ? 1.6 : 1; c.stroke(); c.setLineDash([])
  }
  // Route: planned or flown. A hop inside one neighbourhood is drawn as seen from its planet, because the planet moves too.
  const hub = (id: string) => { const b = BODIES[id]; if (!b || len(sub(posAU(id, now), s.pos)) > 0.03) return null; return b.parent ?? id }
  const Q = (v: Vec, h: string | null, t: number): [number, number] => h ? P(add(sub(v, posAU(h, jd({ t }))), posAU(h, now))) : P(v)
  const f = s.flight, line: [number, number][] = []
  if (f?.kind === 'cruise') { for (let i = 0; i <= 48; i++) { const k = f.prog + (f.total - f.prog) * i / 48; line.push(Q(wayPoint(f.sys, f.from, f.dest, f.edge, share(k, f.total, f.ta), s.t + (k - f.prog)), hub(f.dest), s.t + (k - f.prog))) } stitches(c, line, INK.amber) }
  if (ui.body && !(f?.kind === 'needle') && ui.body !== f?.dest) { const p = plan(s, ui.body, props.mode); if (p) { const q: [number, number][] = []; for (let i = 0; i <= 60; i++) { const k = p.hours * i / 60; q.push(Q(wayPoint(s.sys, p.from, ui.body, p.edge, share(k, p.hours, p.ta), s.t + k), hub(ui.body), s.t + k)) } stitches(c, q, INK.cream); const [x, y] = q[60]; c.beginPath(); c.arc(x, y, 8, 0, 7); c.strokeStyle = INK.cream; c.lineWidth = 1.5; c.stroke() } }
  for (const b of list.slice().sort((a, z) => rank(a.id) - rank(z.id))) {
    if (b.parent && b.a * cam.k < 13 && b.id !== ui.body) continue
    const [x, y] = P(posAU(b.id, now)); if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue
    const sel = b.id === ui.body, r = b.kind === 'gas' ? 7 : b.kind === 'icegiant' ? 6 : b.kind === 'rock' || b.kind === 'planet' ? 5 : 3
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = b.color; c.fill()
    if (b.mark === 'invented') { c.setLineDash([2, 3]); c.beginPath(); c.arc(x, y, r + 4, 0, 7); c.strokeStyle = b.color; c.stroke(); c.setLineDash([]) }
    if (sel) { c.beginPath(); c.arc(x, y, r + 6, 0, 7); c.strokeStyle = INK.cream; c.lineWidth = 2; c.stroke() }
    if (s.visited.includes(b.id)) { c.beginPath(); c.arc(x, y, r + 2.500, 0, 7); c.strokeStyle = INK.mint; c.lineWidth = 1.4; c.stroke() }
    label(c, bodyName(b.id), x, y, sel ? INK.cream : '#d9d6ea', rank(b.id) <= 0 ? 13 : 11.500, sel); hits.push({ id: b.id, x, y, r: r + 3 })
  }
  for (const p of s.probes) { const q = (s.t - p.t0) / (p.t1 - p.t0), [x, y] = P([p.from[0] + (p.to[0] - p.from[0]) * q, p.from[1] + (p.to[1] - p.from[1]) * q, 0]); icon(c, 'probes', x, y, 14, INK.blue) }
  const [sx, sy] = P(shipAt(s)), beat = ui.calm ? 0 : Math.sin(time * 3) * 2
  c.beginPath(); c.arc(sx, sy, 11 + beat, 0, 7); c.strokeStyle = INK.amber; c.lineWidth = 2; c.stroke(); c.beginPath(); c.moveTo(sx + 5, sy); c.lineTo(sx - 4, sy - 4); c.lineTo(sx - 4, sy + 4); c.fillStyle = INK.amber; c.fill()
}
function stars(c: CanvasRenderingContext2D, s: State, w: number, h: number) {
  const o = STAR[s.sys].p, cy = Math.cos(sky.yaw), sy = Math.sin(sky.yaw), cp = Math.cos(sky.pitch), sp = Math.sin(sky.pitch)
  const P = (x: number, y: number, z: number) => { const a = x * cy - y * sy, b = x * sy + y * cy; return { x: w / 2 + a * sky.k, y: h / 2 + (b * sp - z * cp) * sky.k, d: b * cp + z * sp } }
  placed.length = 0; const NEEDLE_LY = reachOf(s)
  for (const r of [NEEDLE_LY / 2, NEEDLE_LY]) { c.beginPath(); for (let i = 0; i <= 80; i++) { const q = P(Math.cos(i / 80 * 6.2832) * r, Math.sin(i / 80 * 6.2832) * r, 0); if (i) c.lineTo(q.x, q.y); else c.moveTo(q.x, q.y) } c.strokeStyle = r === NEEDLE_LY ? 'rgba(189,176,255,.5)' : 'rgba(148,184,255,.15)'; c.setLineDash(r === NEEDLE_LY ? [2, 6] : []); c.lineWidth = 1.4; c.stroke(); c.setLineDash([]) }
  const all = STARS.map((st) => ({ st, ...P(st.p[0] - o[0], st.p[1] - o[1], st.p[2] - o[2]), foot: P(st.p[0] - o[0], st.p[1] - o[1], 0) })).sort((a, b) => b.d - a.d), pick = all.find((a) => a.st.id === ui.star)
  if (pick) { const a = P(0, 0, 0); stitches(c, [[a.x, a.y], [pick.x, pick.y]], INK.cream) }
  // Threads between lighthouses that reach each other.
  const lit = all.filter((a) => a.st.id === 'sol' || s.lights.includes(a.st.id))
  for (const a of lit) for (const b of lit) if (a.st.id < b.st.id && starDistance(a.st.id, b.st.id) <= 10) stitches(c, [[a.x, a.y], [b.x, b.y]], INK.amber, 1.8)
  for (const a of all) {
    const near = starDistance(s.sys, a.st.id) <= NEEDLE_LY, here = a.st.id === s.sys, sel = a.st.id === ui.star, r = Math.max(2.4, Math.min(8, 3.4 + Math.log10(a.st.lum + 1e-4) * 1.3)), col = starColor(a.st.type)
    c.globalAlpha = near ? 1 : 0.42
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(a.foot.x, a.foot.y); c.strokeStyle = 'rgba(148,184,255,.35)'; c.lineWidth = 1; c.stroke(); c.fillStyle = 'rgba(148,184,255,.6)'; c.fillRect(a.foot.x - 2, a.foot.y - 0.500, 4, 1)
    const g = c.createRadialGradient(a.x, a.y, 0, a.x, a.y, r * 3); g.addColorStop(0, col); g.addColorStop(1, col + '00'); c.fillStyle = g; c.fillRect(a.x - r * 3, a.y - r * 3, r * 6, r * 6); c.beginPath(); c.arc(a.x, a.y, r, 0, 7); c.fillStyle = col; c.fill()
    if (a.st.planets.length) { c.beginPath(); c.ellipse(a.x, a.y, r + 5, (r + 5) * 0.4, -0.4, 0, 7); c.strokeStyle = 'rgba(246,234,208,.6)'; c.lineWidth = 1; c.stroke() }
    if (sel || here) { c.beginPath(); c.arc(a.x, a.y, r + 7, 0, 7); c.strokeStyle = here ? INK.amber : INK.cream; c.lineWidth = 2; c.stroke() }
    if (s.lights.includes(a.st.id)) icon(c, 'sun', a.x, a.y - r - 12, 15, INK.amber, 2)
    if (s.pages.includes(a.st.id)) { c.beginPath(); c.arc(a.x, a.y, r + 3.5, 0, 7); c.strokeStyle = INK.mint; c.lineWidth = 1.6; c.stroke() }
    hits.push({ id: '*' + a.st.id, x: a.x, y: a.y, r: r + 3 })
  }
  for (const a of all.slice().sort((x, y) => Number(y.st.id === ui.star || y.st.id === s.sys) - Number(x.st.id === ui.star || x.st.id === s.sys) || starDistance(s.sys, x.st.id) - starDistance(s.sys, y.st.id))) { c.globalAlpha = starDistance(s.sys, a.st.id) <= NEEDLE_LY ? 1 : 0.5; label(c, a.st.name, a.x, a.y, INK.cream, 12) }
  c.globalAlpha = 1
}
watch(() => [ui.stars, game()?.sys], () => { orbits.clear(); home() })
watch(() => ui.body, (b) => { const s = game(); if (!b || !s) return; if (b === EDGE) { home(); return } const body = BODIES[b]; if (!body || body.sys !== s.sys) return
  const v = posAU(b, jd(s)), m = Math.min(box.value!.clientWidth, box.value!.clientHeight) / 2, x = Math.abs(v[0] - cam.tx) * cam.tk, y = Math.abs(v[1] - cam.ty) * cam.tk
  if (x > box.value!.clientWidth / 2 - 24 || y > box.value!.clientHeight / 2 - 24 || len(v) * cam.tk < m * 0.08 || (len(sub(v, shipAt(s))) < 0.02 && len(sub(v, shipAt(s))) * cam.tk < 60) || cam.tk > 20 * m / Math.max(len(v), 0.05)) home() })
onMounted(() => { home(true); raf = requestAnimationFrame(draw); sizer = new ResizeObserver(() => home(true)); sizer.observe(box.value!) })
onBeforeUnmount(() => { cancelAnimationFrame(raf); sizer.disconnect() })

const fingers = new Map<number, { x: number; y: number }>(); let moved = 0, pinch = 0
const pos = (e: PointerEvent | WheelEvent) => { const r = canvas.value!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
function zoom(f: number, at?: { x: number; y: number }) {
  if (ui.stars) { sky.tk = Math.max(6, Math.min(160, sky.tk * f)); return }
  const w = box.value!.clientWidth, h = box.value!.clientHeight, p = at ?? { x: w / 2, y: h / 2 }, k = Math.max(1.2, Math.min(3e6, cam.tk * f))
  const wx = cam.tx + (p.x - w / 2) / cam.tk, wy = cam.ty - (p.y - h / 2) / cam.tk
  cam.tx = wx - (p.x - w / 2) / k; cam.ty = wy + (p.y - h / 2) / k; cam.tk = k
}
function focus() { const s = game(); const v = ui.body && BODIES[ui.body]?.sys === s.sys ? posAU(ui.body, jd(s)) : shipAt(s); cam.tx = v[0]; cam.ty = v[1]; hold = { id: ui.body && BODIES[ui.body]?.sys === s.sys ? ui.body : SHIP, v } }
function down(e: PointerEvent) { canvas.value!.setPointerCapture(e.pointerId); fingers.set(e.pointerId, pos(e)); if (fingers.size === 1) moved = 0; pinch = 0 }
function drag(e: PointerEvent) {
  const f = fingers.get(e.pointerId); if (!f) return
  const p = pos(e), dx = p.x - f.x, dy = p.y - f.y; moved += Math.hypot(dx, dy); fingers.set(e.pointerId, p)
  if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom(d / pinch, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); pinch = d }
  else if (moved > 6) { if (ui.stars) { sky.yaw += dx * 0.008; sky.pitch = Math.max(0.05, Math.min(1.5, sky.pitch + dy * 0.006)) } else { cam.tx -= dx / cam.k; cam.ty += dy / cam.k; cam.x -= dx / cam.k; cam.y += dy / cam.k } }
}
function up(e: PointerEvent) {
  const f = fingers.get(e.pointerId); fingers.delete(e.pointerId); if (!f || moved > 6 || e.type === 'pointercancel') return
  const h = hits.map((h) => ({ ...h, d: Math.hypot(h.x - f.x, h.y - f.y) - h.r })).filter((h) => h.d < 16).sort((a, b) => a.d - b.d)[0]
  if (!h) return
  if (h.id[0] === '*') ui.star = h.id.slice(1); else if (h.id !== 'star') ui.body = h.id
}
</script>
<template>
  <div ref="box" class="ship map">
    <canvas ref="canvas" role="img" :aria-label="t('tab.map')" @pointerdown="down" @pointermove="drag" @pointerup="up" @pointercancel="up" @wheel.prevent="(e) => zoom(e.deltaY < 0 ? 1.25 : 0.8, pos(e))" />
    <div class="switch" role="tablist">
      <button role="tab" :aria-selected="!ui.stars" :class="{ on: !ui.stars }" @click="ui.stars = false">{{ t('mapSystem') }}</button>
      <button role="tab" :aria-selected="ui.stars" :class="{ on: ui.stars }" @click="ui.stars = true">{{ t('mapStars') }}</button>
    </div>
    <div class="tools">
      <button :aria-label="t('zoomIn')" @click="ui.stars || focus(); zoom(2)"><Icon n="plus" /></button>
      <button :aria-label="t('zoomOut')" @click="zoom(0.5)"><Icon n="minus" /></button>
      <button :aria-label="t('center')" @click="home()"><Icon n="center" /></button>
    </div>
    <p class="maphelp">{{ t(ui.stars ? 'starHelp' : 'mapHelp') }}</p>
  </div>
</template>
