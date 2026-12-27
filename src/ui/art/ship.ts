import { BODIES, STAR } from '../../engine/bodies'
import { light } from '../../engine/game'
import { isOuter, mod, near, NEEDLE_KWH, paths, placeError, SPEC, W, H, works } from '../../engine/modules'
import { len } from '../../engine/orbits'
import type { Kind, Module, Person, State, TaskKind } from '../../engine/types'
import { preview } from '../../engine/village'
import { ICONS } from './icons'

export const CW = 100, CH = 80
export interface View { w: number; h: number; k: number; ox: number; oy: number; t: number; calm: boolean; mod: number | null; person: number | null; hover: string | null; place: Kind | null; dpr: number; nobody: string; names: Record<string, string> }
export interface Actor { x: number; y: number; path: number[]; at: number; dir: number; moving: boolean; out: boolean; k?: TaskKind }
export const INK = { night: '#0d1129', cloth: '#181d45', cream: '#f6ead0', amber: '#f3b15f', rose: '#ff8b8f', mint: '#86d9b4', blue: '#94b8ff', dim: '#a7abd0' }

const ROOM: Record<Kind, string> = {
  drive: '#6d5a62', bridge: '#5d6fb0', quarters: '#bd7f5f', common: '#cf9553', solar: '#2c4a8a', battery: '#8c7a45', reactor: '#80608f', greenhouse: '#6f9f60', water: '#4d93a3', air: '#7ba3ab', workshop: '#ab7844', medbay: '#c9beb0', storage: '#91724f', probes: '#5f7899', airlock: '#7c8595', lab: '#817cbd', refinery: '#9a6853', needle: '#4a4384',
}
export const SUIT = ['#5fa8d3', '#e08e45', '#7fb069', '#e8e1d0', '#b28dd6', '#d9c45b', '#e27d8a', '#63b7a5', '#c9a27e', '#8fa3e8', '#d6709f', '#94b04d', '#58b4c4', '#cf8a5b', '#a5a9c9', '#e0b04c']
export const SKIN = ['#a86f4b', '#6f4630', '#e0b08c', '#8f5c3c', '#e9c6a0', '#b9825c', '#f0cdb0', '#a26a46', '#5d3b29', '#eac1a0', '#b98863', '#8a5a3f', '#e8c39d', '#c4946c', '#5a3826', '#efc9ac']
export const HAIR = ['#2b1d1a', '#1a1414', '#b5723a', '#231a18', '#17151d', '#8c8a88', '#e3c275', '#2d1f18', '#151012', '#c79a55', '#241a1a', '#3a241a', '#1b1820', '#4a3020', '#120e10', '#7a5638']

export function mix(a: string, b: string, t: number) {
  const p = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16), f = (i: number) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, '0')
  return '#' + f(1) + f(3) + f(5)
}
const box = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill?: string | CanvasGradient) => { c.beginPath(); c.roundRect(x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill() } }
const dot = (c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill() }
const line = (c: CanvasRenderingContext2D, pts: number[], color: string, w: number) => { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.strokeStyle = color; c.lineWidth = w; c.stroke() }
export const starColor = (type: string) => ({ O: '#a9c1ff', B: '#b9ccff', A: '#d3e0ff', F: '#f8f4ff', G: '#fff1d0', K: '#ffd29b', M: '#ffa873', D: '#dfe8ff' }[type.replace('sd', '')[0]] ?? '#fff1d0')

const SKY = Array.from({ length: 260 }, (_, i) => { const r = (n: number) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v) }; return { x: r(1), y: r(2), s: r(3) ** 3 * 1.5 + 0.35, a: 0.25 + r(4) * 0.7, c: r(5) } })
/** Space around the ship: stars, the near star with its light, and the world that the ship goes round. */
export function drawSky(c: CanvasRenderingContext2D, s: State, v: View) {
  const { w, h } = v, stitch = s.flight?.kind === 'needle'
  const g = c.createLinearGradient(0, 0, w * 0.4, h); g.addColorStop(0, '#121738'); g.addColorStop(1, INK.night)
  c.fillStyle = g; c.fillRect(0, 0, w, h)
  const drift = v.calm || !s.flight ? 0 : v.t * (stitch ? 0.09 : 0.004)
  for (const p of SKY) {
    const x = (((p.x - drift * (0.4 + p.s)) % 1) + 1) % 1 * w, y = p.y * h
    c.globalAlpha = p.a; c.fillStyle = p.c > 0.8 ? '#ffdcae' : p.c < 0.2 ? '#bcd0ff' : '#f4efe6'
    if (stitch) c.fillRect(x, y, 14 + p.s * 26, Math.max(0.8, p.s)); else { c.beginPath(); c.arc(x, y, p.s, 0, 7); c.fill() }
  }
  c.globalAlpha = 1
  if (stitch) { c.setLineDash([26, 18]); c.lineDashOffset = v.calm ? 0 : -v.t * 60; line(c, [0, h * 0.5, w, h * 0.5], 'rgba(243,177,95,.35)', 3); c.setLineDash([]); return }
  const st = STAR[s.sys], d = Math.max(0.004, len(s.pos)), R = st.type[0] === 'D' ? 0.012 : st.mass ** 0.85
  const r = Math.max(1.6, Math.min(h * 0.34, 15 * R / d)), sx = w * 0.86, sy = h * 0.16, col = starColor(st.type), l = light(s)
  const glow = c.createRadialGradient(sx, sy, r * 0.4, sx, sy, r + 40 + Math.min(1.6, l ** 0.3) * h * 0.4)
  glow.addColorStop(0, col); glow.addColorStop(0.12, col + '88'); glow.addColorStop(1, col + '00')
  c.globalAlpha = Math.min(0.85, 0.22 + l ** 0.4 * 0.35); c.fillStyle = glow; c.fillRect(0, 0, w, h); c.globalAlpha = 1
  dot(c, sx, sy, r, mix(col, '#ffffff', 0.45))
  if (s.storm && s.storm.warn === 0) { c.globalAlpha = 0.1 + (v.calm ? 0 : 0.05 * Math.sin(v.t * 3)); c.fillStyle = INK.amber; c.fillRect(0, 0, w, h); c.globalAlpha = 1 }
  if (s.at) drawWorld(c, s.at, w * 0.2, h * 1.02, Math.min(w * 0.9, h) * Math.min(0.62, 0.16 + Math.log10(1 + BODIES[s.at].r) * 0.095), sx, sy, Math.min(1, 0.3 + l ** 0.3 * 0.7))
}
export function drawWorld(c: CanvasRenderingContext2D, id: string, x: number, y: number, R: number, sx: number, sy: number, lit: number) {
  const b = BODIES[id], a = Math.atan2(sy - y, sx - x)
  const rings = id === 'saturn' ? 1 : id === 'uranus' ? 0.25 : 0
  const ring = (front: boolean) => { if (!rings) return; c.save(); c.translate(x, y); c.rotate(-0.25); c.globalAlpha = rings * 0.8 * lit; for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(0, 0, R * (1.3 + i * 0.14), R * (0.3 + i * 0.034), 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); c.strokeStyle = i === 3 ? '#6b5c4a' : '#e8d9b4'; c.lineWidth = R * 0.06; c.stroke() } c.restore() }
  ring(false)
  c.save(); c.beginPath(); c.arc(x, y, R, 0, 7); c.clip()
  c.fillStyle = mix(INK.night, b.color, lit); c.fillRect(x - R, y - R, 2 * R, 2 * R)
  const h = (n: number) => { const v = Math.sin(n * 91.7 + id.length * 13.3 + id.charCodeAt(0)) * 9973; return v - Math.floor(v) }
  if (b.kind === 'gas' || b.kind === 'icegiant' || (b.star && b.r > 14000)) for (let i = 0; i < 11; i++) { c.globalAlpha = 0.16; c.fillStyle = i % 2 ? '#7b4a35' : '#fff2d8'; c.fillRect(x - R, y - R + i * R * 0.19 + h(i) * R * 0.05, 2 * R, R * (0.05 + h(i + 20) * 0.08)) }
  else if (id === 'earth') {
    const land = (n: number, px: number, py: number, q: number, tall: number, col: string) => { c.beginPath(); for (let k = 0; k <= 26; k++) { const g = (k % 26) / 26 * Math.PI * 2, w = q * R * (0.72 + 0.2 * Math.sin(g * 2 + n) + 0.16 * Math.sin(g * 3 + n * 2.3) + 0.1 * Math.sin(g * 7 + n * 5)); const lx = x + px * R + Math.cos(g) * w, ly = y + py * R + Math.sin(g) * w * tall; if (k) c.lineTo(lx, ly); else c.moveTo(lx, ly) } c.closePath(); c.fillStyle = col; c.fill() }
    c.lineJoin = 'round'; land(1, 0.1, -1, 0.42, 0.3, '#eef2f2'); land(2.2, -0.34, -0.5, 0.42, 0.8, '#6f9c66'); land(4.1, -0.1, -0.02, 0.32, 1.4, '#5f9160'); land(5.3, 0.56, -0.56, 0.36, 0.7, '#8aa366'); land(0.4, 0.62, -0.02, 0.3, 1.2, '#b5a570')
    c.globalAlpha = 0.55; c.strokeStyle = '#ffffff'; c.lineCap = 'round'; for (let k = 0; k < 9; k++) { const cy = y - R * 0.9 + k * R * 0.17, cx = x - R * 0.8 + h(k) * R * 1.3; c.lineWidth = R * (0.012 + h(k + 4) * 0.02); c.beginPath(); c.moveTo(cx, cy); c.quadraticCurveTo(cx + R * 0.16, cy - R * 0.06, cx + R * (0.25 + h(k + 7) * 0.25), cy + R * 0.02); c.stroke() } c.lineCap = 'butt'
  }
  else for (let i = 0; i < 22; i++) { c.globalAlpha = 0.15; dot(c, x - R + h(i) * 2 * R, y - R + h(i + 40) * 2 * R, R * (0.02 + h(i + 80) ** 3 * 0.16), i % 3 ? '#1d1830' : '#ffffff') }
  c.globalAlpha = 1
  const sh = c.createRadialGradient(x + Math.cos(a) * R * 0.75, y + Math.sin(a) * R * 0.75, R * 0.15, x, y, R * 1.25)
  sh.addColorStop(0, 'rgba(13,17,41,0)'); sh.addColorStop(0.55, 'rgba(13,17,41,.25)'); sh.addColorStop(1, 'rgba(13,17,41,.96)')
  c.fillStyle = sh; c.fillRect(x - R, y - R, 2 * R, 2 * R); c.restore(); ring(true)
}

function furniture(c: CanvasRenderingContext2D, m: Module, s: State, v: View, on: boolean) {
  const t = v.calm ? 0 : v.t, dark = '#2b2438', wood = '#7a4f35', cream = '#f0e0c0', lamp = on ? '#ffe3a6' : '#4a4766', screen = on ? '#a9e4ff' : '#2b3050'
  switch (m.k) {
    case 'bridge': box(c, 66, 14, 28, 34, 6, on ? '#26346e' : '#1b2148'); for (let i = 0; i < 6; i++) dot(c, 70 + (i * 37 % 21), 19 + (i * 23 % 25), 0.9, '#fff'); box(c, 52, 48, 36, 20, 4, dark); box(c, 55, 51, 13, 7, 1.5, screen); box(c, 71, 51, 13, 7, 1.5, on ? '#ffc98a' : '#2b3050'); box(c, 34, 50, 12, 18, 3, '#39406f'); box(c, 10, 24, 20, 13, 2, screen); line(c, [12, 33, 17, 28, 21, 31, 28, 26], '#26346e', 1.4); break
    case 'quarters': for (const y of [26, 48]) for (const x of [8, 54]) { box(c, x, y, 38, 18, 3, '#7d4d3c'); box(c, x + 2, y + 9, 34, 6, 2, cream); box(c, x + 2, y + 7, 9, 5, 2, '#fff7e4'); box(c, x + 13, y + 9, 23, 6, 2, y === 26 ? '#5f7fb0' : '#a35d6a') } dot(c, 50, 18, 3, lamp); break
    case 'common': box(c, 26, 50, 48, 4, 2, wood); line(c, [32, 54, 30, 68], wood, 3); line(c, [68, 54, 70, 68], wood, 3); for (const x of [36, 50, 63]) { box(c, x - 4, 46, 8, 4, 1.5, cream) } line(c, [50, 10, 50, 22], dark, 1.5); c.beginPath(); c.moveTo(40, 30); c.lineTo(60, 30); c.lineTo(54, 21); c.lineTo(46, 21); c.fillStyle = '#c25f4a'; c.fill(); dot(c, 50, 31, 3.4, lamp); box(c, 8, 18, 16, 12, 1.5, '#5f7fb0'); dot(c, 19, 22, 2, '#ffd98f'); box(c, 80, 40, 12, 28, 3, '#8c5a3c'); box(c, 82, 43, 8, 8, 1, cream); break
    case 'greenhouse': { const n = m.tend / 100; for (const y of [36, 66]) { box(c, 6, y - 4, 88, 5, 2, '#6b4632'); for (let i = 0; i < 9; i++) { const x = 12 + i * 9.6, h = (7 + (i * 7 % 6)) * (0.35 + n * 0.8), g = mix('#a68b45', i % 2 ? '#3f7a3a' : '#5d9a49', n), sw = Math.sin(t * 1.3 + i) * 0.7; line(c, [x, y - 4, x + sw, y - 4 - h], g, 1.8); c.beginPath(); c.ellipse(x - 2.6 + sw, y - 4 - h * 0.6, 3.6, 1.9, 0.6, 0, 7); c.ellipse(x + 2.6 + sw, y - 4 - h * 0.85, 3.6, 1.9, -0.6, 0, 7); c.fillStyle = g; c.fill(); if (n > 0.6 && i % 3 === 0) dot(c, x + 2 + sw, y - 6 - h * 0.4, 1.9, '#e0604f') } } for (const y of [11, 41]) box(c, 12, y, 76, 2.4, 1, on ? '#ffc4e6' : '#4a4766'); break }
    case 'water': box(c, 12, 22, 24, 44, 9, '#2f6675'); { const lv = 40 * Math.min(1, s.res.water / 1800); box(c, 14, 64 - lv, 20, lv, 6, on ? '#7fd3e6' : '#46788a') } box(c, 44, 34, 18, 32, 6, '#38505f'); dot(c, 53, 44, 5, screen); line(c, [53, 44, 53 + 3.6 * Math.cos(on ? t : 0), 44 + 3.6 * Math.sin(on ? t : 0)], dark, 1.4); line(c, [36, 30, 72, 30, 72, 60, 62, 60], '#a7d5dc', 3); box(c, 74, 26, 16, 40, 5, '#2f6675'); break
    case 'air': for (const x of [30, 70]) { dot(c, x, 40, 17, '#4d6c78'); dot(c, x, 40, 13, '#33495a'); for (let i = 0; i < 4; i++) { const a = (on ? t * 2.2 : 0.3) + i * Math.PI / 2; c.beginPath(); c.ellipse(x + Math.cos(a) * 6, 40 + Math.sin(a) * 6, 6, 2.7, a, 0, 7); c.fillStyle = on ? '#d8ecec' : '#6c7f8d'; c.fill() } dot(c, x, 40, 2.4, dark) } box(c, 14, 62, 72, 6, 2, '#4d6c78'); break
    case 'workshop': box(c, 10, 48, 46, 5, 1.5, wood); line(c, [15, 53, 15, 68], wood, 3); line(c, [51, 53, 51, 68], wood, 3); box(c, 12, 16, 42, 20, 2, '#6b472e'); for (let i = 0; i < 5; i++) line(c, [18 + i * 8, 19, 18 + i * 8, 27 + (i * 5 % 7)], '#d8d2c4', 2.2); box(c, 66, 36, 24, 32, 4, '#4e4a5c'); box(c, 70, 41, 16, 10, 2, screen); dot(c, 34, 45, 3, '#d8d2c4'); if (on && Math.sin(t * 5) > 0.7) dot(c, 78, 58, 2, '#ffd36b'); break
    case 'medbay': box(c, 14, 50, 44, 6, 3, '#fff9ee'); line(c, [20, 56, 20, 68], '#8b8797', 2.4); line(c, [52, 56, 52, 68], '#8b8797', 2.4); box(c, 15, 46, 10, 5, 2, '#d7e6ea'); box(c, 66, 18, 24, 24, 3, '#ffffff'); box(c, 75.5, 22, 5, 16, 1, '#c8505a'); box(c, 70, 27.500, 16, 5, 1, '#c8505a'); box(c, 26, 18, 26, 15, 2, dark); line(c, [28, 26, 34, 26, 37, 21, 40, 30, 43, 26, 50, 26], on ? '#8ff0c0' : '#445', 1.5); break
    case 'storage': { const full = (s.res.food + s.res.water) / 2600 + (s.res.metals + s.res.ice) / 260; for (let i = 0; i < 9; i++) { const x = 10 + (i % 3) * 28, y = 50 - Math.floor(i / 3) * 18; if (i / 9 < full) { box(c, x, y, 24, 17, 2, ['#b98a55', '#7d95a8', '#a6704b', '#8fa06a'][i % 4]); line(c, [x, y + 8, x + 24, y + 8], 'rgba(0,0,0,.25)', 1.4) } } break }
    case 'battery': for (let i = 0; i < 4; i++) { const x = 13 + i * 20, q = Math.max(0, Math.min(1, s.battery / (paths(s).batt || 1))); box(c, x, 22, 15, 46, 4, '#3b3a4d'); box(c, x + 3, 65 - 38 * q, 9, 38 * q, 2, q > 0.35 ? '#ffd36b' : INK.rose); box(c, x + 4, 18, 7, 5, 1, '#8d8a78') } break
    case 'reactor': { const p = 0.6 + 0.4 * Math.sin(t * 1.6); box(c, 28, 16, 44, 52, 14, '#443454'); if (works(m)) { const g = c.createRadialGradient(50, 42, 2, 50, 42, 24); g.addColorStop(0, '#fff3ff'); g.addColorStop(0.4, '#c79bff'); g.addColorStop(1, 'rgba(120,80,190,0)'); c.globalAlpha = 0.7 + p * 0.3; dot(c, 50, 42, 15, g as unknown as string); c.globalAlpha = 1 } else dot(c, 50, 42, 14, '#2a2236'); line(c, [28, 58, 10, 58, 10, 24], '#a58ab8', 3); line(c, [72, 58, 90, 58, 90, 24], '#a58ab8', 3); break }
    case 'probes': for (const x of [30, 66]) { c.beginPath(); c.moveTo(x, 16); c.lineTo(x + 8, 30); c.lineTo(x + 8, 52); c.lineTo(x - 8, 52); c.lineTo(x - 8, 30); c.fillStyle = '#d9dce6'; c.fill(); dot(c, x, 33, 3.5, screen); line(c, [x - 8, 50, x - 13, 60], '#f3b15f', 3); line(c, [x + 8, 50, x + 13, 60], '#f3b15f', 3) } box(c, 14, 62, 72, 6, 2, '#3e4e68'); break
    case 'airlock': box(c, 10, 14, 10, 54, 2, '#4d5566'); box(c, 80, 14, 10, 54, 2, '#4d5566'); for (const x of [36, 58]) { dot(c, x, 28, 6.5, '#e9e4d8'); dot(c, x + 1, 28, 4, '#4a6a9a'); box(c, x - 7, 35, 14, 18, 5, '#e9e4d8'); box(c, x - 6, 52, 5, 13, 2, '#cfc9bb'); box(c, x + 1, 52, 5, 13, 2, '#cfc9bb') } c.globalAlpha = 0.8; for (let i = 0; i < 6; i++) box(c, 22 + i * 10, 68, 5, 3, 0, i % 2 ? '#2b2438' : INK.amber); c.globalAlpha = 1; break
    case 'lab': box(c, 10, 50, 60, 4, 1.5, '#d8d4ea'); line(c, [16, 54, 16, 68], '#8b86b0', 3); line(c, [64, 54, 64, 68], '#8b86b0', 3); for (const [x, q] of [[22, '#8ff0c0'], [34, '#ffb0c4'], [46, '#a9e4ff']] as const) { c.beginPath(); c.moveTo(x - 2, 36); c.lineTo(x + 2, 36); c.lineTo(x + 2, 42); c.lineTo(x + 6, 50); c.lineTo(x - 6, 50); c.lineTo(x - 2, 42); c.fillStyle = on ? q : '#5a5a7c'; c.fill() } box(c, 74, 20, 18, 28, 2, dark); box(c, 76, 23, 14, 14, 1, screen); box(c, 12, 14, 44, 15, 2, '#5a5596'); line(c, [18, 25, 26, 18, 34, 23, 48, 17], '#cfe', 1.3); break
    case 'refinery': box(c, 10, 28, 22, 40, 8, '#6a4a40'); box(c, 38, 18, 18, 50, 7, '#7f5a4c'); box(c, 62, 34, 28, 34, 6, '#5a3f38'); line(c, [32, 40, 38, 40], '#d8b49a', 3); line(c, [56, 28, 74, 28, 74, 34], '#d8b49a', 3); dot(c, 76, 48, 6, on && s.power.demand > 0 ? '#ffc98a' : '#3a2a2a'); break
    case 'needle': { const q = m.charge / NEEDLE_KWH; line(c, [18, 64, 80, 16], '#d9d4ff', 5); line(c, [18, 64, 80, 16], '#8f86e0', 2); dot(c, 78, 18, 7, '#d9d4ff'); dot(c, 78, 18, 3.6, '#4a4384'); c.setLineDash([5, 4]); c.beginPath(); c.moveTo(78, 18); c.bezierCurveTo(100, 50, 50, 10, 46, 62); c.strokeStyle = mix('#5c5596', INK.amber, q); c.lineWidth = 2.4; c.stroke(); c.setLineDash([]); box(c, 60, 58, 32, 7, 3, '#2f2a5c'); box(c, 61.500, 59.500, 29 * q, 4, 2, INK.amber); break }
    case 'drive': box(c, 26, 20, 62, 46, 10, '#46394a'); for (let i = 0; i < 3; i++) box(c, 34 + i * 18, 26, 10, 34, 4, on ? '#d98b5c' : '#5d4c55'); break
  }
}
const thrust = (s: State) => { const f = s.flight; return f && f.kind === 'cruise' && !f.delay && (f.prog < f.ta || f.prog > f.total - f.ta) }

export function drawShip(c: CanvasRenderingContext2D, s: State, v: View, actors: Map<number, Actor>) {
  const l = light(s), lit = Math.min(1, 0.32 + 0.68 * Math.min(1, l ** 0.35)), hull = mix('#4a4f78', '#ded2bb', lit), edge = mix('#2c3058', '#8f7f72', lit)
  const inner = s.mods.filter((m) => !isOuter(m)), X = (m: { x: number }) => m.x * CW, Y = (m: { y: number }) => m.y * CH
  c.save(); c.translate(v.ox, v.oy); c.scale(v.k, v.k)
  const drive = s.mods.find((m) => m.k === 'drive')!, bridge = s.mods.find((m) => m.k === 'bridge')!
  // Drive bell and jet.
  { const x = X(drive), y = Y(drive) + CH / 2
    if (thrust(s)) { const f = v.calm ? 1 : 0.9 + 0.1 * Math.sin(v.t * 23), L = 150 * f, g = c.createLinearGradient(x - 26, 0, x - 26 - L, 0); g.addColorStop(0, '#ffffff'); g.addColorStop(0.15, '#a9d4ff'); g.addColorStop(1, 'rgba(90,120,255,0)'); c.beginPath(); c.moveTo(x - 24, y - 17); c.quadraticCurveTo(x - 60, y - 14, x - 26 - L, y); c.quadraticCurveTo(x - 60, y + 14, x - 24, y + 17); c.fillStyle = g; c.fill() }
    c.beginPath(); c.moveTo(x, y - 18); c.lineTo(x - 27, y - 29); c.lineTo(x - 27, y + 29); c.lineTo(x, y + 18); c.fillStyle = edge; c.fill(); line(c, [x - 27, y - 29, x - 27, y + 29], hull, 4) }
  { const x = X(bridge) + CW, y = Y(bridge); c.beginPath(); c.moveTo(x - 2, y - 6); c.quadraticCurveTo(x + 44, y + 8, x + 50, y + CH / 2); c.quadraticCurveTo(x + 44, y + CH - 8, x - 2, y + CH + 6); c.fillStyle = hull; c.fill(); c.beginPath(); c.moveTo(x + 4, y + 12); c.quadraticCurveTo(x + 32, y + 18, x + 36, y + CH / 2); c.lineTo(x + 4, y + CH / 2); c.fillStyle = '#7fc4e8'; c.globalAlpha = 0.85; c.fill(); c.globalAlpha = 1 }
  for (const m of inner) if (!m.build) box(c, X(m) - 7, Y(m) - 7, CW + 14, CH + 14, 13, edge)
  for (const m of inner) if (!m.build) box(c, X(m) - 5, Y(m) - 5, CW + 10, CH + 10, 11, hull)
  for (const m of s.mods) if (isOuter(m)) panel(c, s, m, X(m), Y(m), lit, l)
  const live = paths(s).live
  for (const m of inner) {
    const x = X(m), y = Y(m); c.save(); c.translate(x, y)
    if (m.build) { scaffold(c, m, ROOM[m.k]); c.restore(); continue }
    const on = m.on && !m.fault && live.has(m.id), vac = m.fault?.k === 'breach'
    c.beginPath(); c.roundRect(3, 3, CW - 6, CH - 6, 7); c.save(); c.clip()
    const wall = ROOM[m.k], g = c.createLinearGradient(0, 0, 0, CH)
    g.addColorStop(0, on ? mix(wall, '#fff0cc', 0.24) : mix(wall, '#12152f', 0.72)); g.addColorStop(1, on ? mix(wall, '#33203a', 0.24) : mix(wall, '#12152f', 0.84))
    c.fillStyle = vac ? '#0a0d20' : g; c.fillRect(0, 0, CW, CH)
    if (on) { const q = c.createRadialGradient(50, 6, 2, 50, 20, 70); q.addColorStop(0, 'rgba(255,232,180,.42)'); q.addColorStop(1, 'rgba(255,232,180,0)'); c.fillStyle = q; c.fillRect(0, 0, CW, CH) }
    c.globalAlpha = on ? 1 : 0.55; furniture(c, m, s, v, on); c.globalAlpha = 1
    c.fillStyle = on ? 'rgba(50,30,40,.55)' : 'rgba(10,12,30,.7)'; c.fillRect(0, 69, CW, 12)
    if (m.fault) { c.globalAlpha = 0.3; for (let i = -1; i < 10; i++) line(c, [i * 16, CH, i * 16 + 30, 0], m.fault.k === 'fire' ? '#ff9a4d' : INK.rose, 5); c.globalAlpha = 1; if (m.fault.k === 'fire') for (let i = 0; i < 7; i++) { const f = v.calm ? 1 : 0.8 + 0.3 * Math.sin(v.t * 9 + i * 2); c.beginPath(); c.moveTo(8 + i * 13, 69); c.quadraticCurveTo(6 + i * 13, 50, 14 + i * 13, 69 - 30 * f); c.quadraticCurveTo(22 + i * 13, 52, 20 + i * 13, 69); c.fillStyle = i % 2 ? '#ffb04d' : '#ff7a45'; c.fill() } if (vac) { dot(c, 72, 24, 7, '#000'); for (let i = 0; i < 6; i++) line(c, [72, 24, 72 + Math.cos(i * 1.1) * 15, 24 + Math.sin(i * 1.1) * 13], '#8f8aa8', 1.2) } }
    else if (m.cond < 45) { c.globalAlpha = 0.7; line(c, [80, 4, 74, 14, 80, 20, 75, 30], '#2b1a24', 1.6); line(c, [14, 6, 20, 13, 16, 22], '#2b1a24', 1.6); c.globalAlpha = 1 }
    c.restore(); c.restore()
  }
  // Doors between rooms.
  for (const m of inner) if (!m.build) for (const n of near(s, m)) if (!isOuter(n) && !n.build && n.id > m.id) {
    const shut = m.fault?.k === 'breach' || n.fault?.k === 'breach', x = (X(m) + X(n)) / 2 + CW / 2, y = (Y(m) + Y(n)) / 2 + CH / 2
    if (n.y === m.y) box(c, x - 5, y - 2, 10, 32, 3, shut ? '#c8505a' : '#4a3a48'); else box(c, x - 12, y - 5, 24, 10, 3, shut ? '#c8505a' : '#4a3a48')
  }
  if (v.place) for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (!placeError(s, v.place, x, y)) {
    const hot = v.hover === x + ',' + y
    box(c, x * CW + 5, y * CH + 5, CW - 10, CH - 10, 9, hot ? 'rgba(134,217,180,.45)' : 'rgba(134,217,180,.14)'); c.setLineDash(hot ? [] : [9, 6]); c.strokeStyle = hot ? INK.cream : INK.mint; c.lineWidth = hot ? 4 : 2.5; c.stroke(); c.setLineDash([])
    line(c, [x * CW + 50, y * CH + 30, x * CW + 50, y * CH + 50], INK.mint, 3); line(c, [x * CW + 40, y * CH + 40, x * CW + 60, y * CH + 40], INK.mint, 3)
  }
  const over = v.place ? undefined : s.mods.find((m) => v.hover === m.x + ',' + m.y)
  if (over) { c.beginPath(); c.roundRect(X(over) - 2, Y(over) - 2, CW + 4, CH + 4, 10); c.globalAlpha = 0.6; c.strokeStyle = INK.cream; c.lineWidth = 2; c.stroke(); c.globalAlpha = 1 }
  const sel = v.mod !== null ? mod(s, v.mod) : undefined
  if (sel) { c.beginPath(); c.roundRect(X(sel) - 3, Y(sel) - 3, CW + 6, CH + 6, 11); c.setLineDash([10, 6]); c.strokeStyle = INK.cream; c.lineWidth = 3.4; c.stroke(); c.setLineDash([]) }
  for (const p of s.crew) if (p.alive) { const a = actors.get(p.id); if (a) figure(c, p, a, v) }
  c.restore()
}
function panel(c: CanvasRenderingContext2D, s: State, m: Module, x: number, y: number, lit: number, l: number) {
  c.save(); c.translate(x, y)
  if (m.build) { scaffold(c, m, ROOM.solar); c.restore(); return }
  const ns = near(s, m).filter((n) => !isOuter(n)), down = ns.some((n) => n.y > m.y), up = ns.some((n) => n.y < m.y)
  if (down) line(c, [50, 40, 50, CH + 2], '#8d8798', 5); else if (up) line(c, [50, 40, 50, -2], '#8d8798', 5); else line(c, [50, 40, ns[0]?.x < m.x ? 0 : CW, 40], '#8d8798', 5)
  const cell = mix('#18214a', '#4d86d8', Math.min(1, l ** 0.5) * (m.fault || m.off ? 0.3 : 1))
  box(c, 5, 22, 90, 34, 3, mix('#3a3f63', '#d6ccb8', lit))
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) box(c, 8 + i * 14.200, 25 + j * 14.500, 12.500, 13, 1, m.fault && (i + j) % 3 === 0 ? '#2a1c2e' : cell)
  if (l > 0.02 && !m.fault) { c.globalAlpha = Math.min(0.5, l * 0.4); line(c, [20, 52, 36, 26], '#ffffff', 3); c.globalAlpha = 1 }
  if (m.fault) { c.globalAlpha = 0.5; for (let i = 0; i < 6; i++) line(c, [i * 16 + 4, 56, i * 16 + 16, 22], INK.rose, 4); c.globalAlpha = 1 }
  c.restore()
}
function scaffold(c: CanvasRenderingContext2D, m: Module, color: string) {
  const q = m.build ? m.build.done / m.build.need : 1
  c.globalAlpha = 0.55; box(c, 6, 6 + (CH - 12) * (1 - q), CW - 12, (CH - 12) * q, 5, color); c.globalAlpha = 1
  c.setLineDash([7, 5]); c.beginPath(); c.roundRect(5, 5, CW - 10, CH - 10, 7); c.strokeStyle = INK.amber; c.lineWidth = 2.4; c.stroke(); c.setLineDash([])
  c.globalAlpha = 0.5; line(c, [8, CH - 8, CW - 8, 8], INK.amber, 1.5); line(c, [8, 8, CW - 8, CH - 8], INK.amber, 1.5); c.globalAlpha = 1
}
function figure(c: CanvasRenderingContext2D, p: Person, a: Actor, v: View) {
  const suit = SUIT[p.look % 16], skin = SKIN[p.look % 16], hair = HAIR[p.look % 16], k = a.k ?? p.task.k, lie = !a.moving && (k === 'sleep' || k === 'bed')
  const t = v.calm ? 0 : v.t, step = a.moving && !v.calm ? Math.sin(t * 11 + p.id) : 0, sel = v.person === p.id
  c.save(); c.translate(a.x, a.y)
  if (sel) { c.beginPath(); c.ellipse(0, 0, 12, 4, 0, 0, 7); c.fillStyle = INK.cream; c.fill() }
  if (lie) { c.translate(-10, -3); c.rotate(-Math.PI / 2); c.scale(0.8, 0.8) }
  c.scale(a.dir * 1.12, 1.12)
  if (a.out) { // Suit for work outside, with a tether.
    c.beginPath(); c.moveTo(-5, -16); c.quadraticCurveTo(-26, -34, -44, -8); c.strokeStyle = INK.amber; c.lineWidth = 1.2; c.setLineDash([4, 3]); c.stroke(); c.setLineDash([])
    box(c, -9, -22, 5, 13, 2, '#b9b4a8'); box(c, -6, -23, 12, 15, 4, '#f1ecdf'); box(c, -5, -9, 4.500, 9, 2, '#e0d9c8'); box(c, 0.500, -9, 4.500, 9, 2, '#e0d9c8'); dot(c, 0, -28, 6.500, '#f1ecdf'); dot(c, 1.500, -28, 4.300, '#e9b872'); box(c, -6, -15, 12, 2.500, 0, suit)
  } else {
    box(c, -4.500 + step * 2, -9, 4, 9, 1.500, '#3a3550'); box(c, 0.500 - step * 2, -9, 4, 9, 1.500, '#3a3550')
    box(c, -5.500, -22, 11, 14.500, 4, suit); box(c, -5.500, -13, 11, 2, 0, 'rgba(0,0,0,.18)')
    const work = !a.moving && ['fix', 'maintain', 'build', 'craft', 'tend', 'treat', 'pilot', 'study'].includes(k), arm = work ? -6 + Math.sin(t * 7 + p.id) * 2.500 : step * 2
    line(c, [3, -18, 8, -13 + arm], suit, 3.400); dot(c, 8, -13 + arm, 1.700, skin)
    dot(c, 0, -27, 5.600, skin)
    c.beginPath(); c.arc(0, -28, 6, Math.PI * 0.95, Math.PI * 1.98); c.fillStyle = hair; c.fill(); if (p.look % 2 === 0) { box(c, -6.200, -29, 3.500, 8.500, 1.700, hair) } if (p.look % 5 === 3) box(c, -1, -24.500, 5.500, 2.600, 1.200, hair)
    dot(c, 2.400, -27, 0.900, '#20151a')
  }
  c.restore()
  if (lie && !v.calm && k === 'sleep') { c.globalAlpha = 0.6; c.fillStyle = INK.cream; c.font = '7px sans-serif'; c.fillText('z', a.x + 6 + Math.sin(t + p.id) * 2, a.y - 12 - (t * 3 + p.id) % 6); c.globalAlpha = 1 }
}
const iconPath = new Map<string, Path2D>()
export function icon(c: CanvasRenderingContext2D, name: string, x: number, y: number, size: number, color: string, w = 2) {
  let p = iconPath.get(name); if (!p) iconPath.set(name, p = new Path2D(ICONS[name] ?? ''))
  c.save(); c.translate(x - size / 2, y - size / 2); c.scale(size / 24, size / 24); c.strokeStyle = color; c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(p); c.restore()
}
export function tag(c: CanvasRenderingContext2D, text: string, x: number, y: number, bg: string, fg: string, px = 12, w = 1e4) {
  c.font = `600 ${px}px ${FONT}`; const tw = c.measureText(text).width + 12, left = Math.max(4, Math.min(w - tw - 4, x - tw / 2))
  box(c, left, y - px * 0.75, tw, px * 1.500, 4, bg); c.fillStyle = fg; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(text, left + 6, y + 0.500)
}
export const FONT = 'Candara, Optima, "Gill Sans", "Gill Sans MT", "Trebuchet MS", sans-serif'
/** Marks in screen pixels, so that they stay readable on a phone. */
export function drawMarks(c: CanvasRenderingContext2D, s: State, v: View, actors: Map<number, Actor>) {
  const cell = CW * v.k, px = (m: { x: number; y: number }, dx: number, dy: number): [number, number] => [v.ox + (m.x * CW + dx) * v.k, v.oy + (m.y * CH + dy) * v.k]
  for (const m of s.mods) {
    const [x, y] = px(m, 50, 24)
    if (m.fault) {
      const r = Math.max(13, Math.min(20, cell * 0.17)), hot = m.fault.k === 'fire' || m.fault.k === 'breach' || m.k === 'air' || m.k === 'water', col = hot ? INK.rose : INK.amber, pulse = v.calm ? 0 : Math.sin(v.t * 4) * 1.500
      dot(c, x, y, r + 3 + pulse, 'rgba(13,17,41,.85)'); dot(c, x, y, r, col); icon(c, m.fault.k, x, y, r * 1.250, '#1a1230', 2.200)
      c.beginPath(); c.arc(x, y, r + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, m.fault.done / m.fault.need)); c.strokeStyle = INK.mint; c.lineWidth = 3.500; c.stroke()
      const by = s.crew.filter((p) => p.alive && p.task.k === 'fix' && p.task.mod === m.id).map((p) => p.name)
      tag(c, by.length ? by.join(', ') : v.nobody, x, y + r + 14, by.length ? '#234a41' : '#5a2438', '#fff6e2', cell < 74 ? 11 : 12, v.w)
    } else if (m.build) { const [bx, by] = px(m, 50, 40); tag(c, Math.floor(m.build.done / m.build.need * 100) + '%', bx, by, INK.amber, '#1a1230', 12) }
    else if (!m.on && !isOuter(m)) { icon(c, 'energy', x, y + 4, 20, '#ffffff', 1.600); const r = 11; line(c, [x - r, y + 4 + r, x + r, y + 4 - r], INK.rose, 2.500) }
    else if (cell > 98 || v.mod === m.id) { const [nx, ny] = px(m, 50, 7); c.font = `600 ${Math.min(12.500, cell * 0.105)}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; const n = v.names[m.k]; c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = 'rgba(26,16,36,.72)'; const yy = isOuter(m) ? ny + 4 : ny + 3; c.strokeText(n, nx, yy, cell - 10); c.fillStyle = '#fff3d8'; c.fillText(n, nx, yy, cell - 10) }
  }
  if (v.place) for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (!placeError(s, v.place, x, y)) {
    const l = preview(s, v.place, x, y), up = l.filter((q) => q.good).length, down = l.length - up, [cx, cy] = px({ x, y }, 50, CH * 0.5)
    if (up) tag(c, '+' + up, cx + (down ? -16 : 0), cy, '#234a41', '#fff6e2', 14); if (down) tag(c, '−' + down, cx + (up ? 16 : 0), cy, '#5a2438', '#fff6e2', 14)
  }
  for (const p of s.crew) if (p.alive && (v.person === p.id || p.critical)) { const a = actors.get(p.id); if (a) tag(c, p.name, v.ox + a.x * v.k, v.oy + (a.y - 46) * v.k, p.critical ? INK.rose : INK.cream, '#1a1230', 12, v.w) }
}
export { SPEC }
