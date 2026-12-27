import { AU_KM, BODIES, EPH, STAR } from './bodies'

export type Vec = [number, number, number]
const D = Math.PI / 180
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k]
export const len = (a: Vec) => Math.hypot(a[0], a[1], a[2])

/** JPL approximate elements, table 2a and 2b, valid from 3000 BC to 3000 AD: a, e, i, L, long. of perihelion, node, then the change of each in 100 years. */
const PLANETS: Record<string, number[]> = {
  mercury: [0.38709843, 0.20563661, 7.00559432, 252.25166724, 77.45771895, 48.33961819, 0, 0.00002123, -0.00590158, 149472.67486623, 0.15940013, -0.12214182],
  venus: [0.72332102, 0.00676399, 3.39777545, 181.9797085, 131.76755713, 76.67261496, -0.00000026, -0.00005107, 0.00043494, 58517.8156026, 0.05679648, -0.27274174],
  earth: [1.00000018, 0.01673163, -0.00054346, 100.46691572, 102.93005885, -5.11260389, -0.00000003, -0.00003661, -0.01337178, 35999.37306329, 0.3179526, -0.24123856],
  mars: [1.52371243, 0.09336511, 1.85181869, -4.56813164, -23.91744784, 49.71320984, 0.00000097, 0.00009149, -0.00724757, 19140.29934243, 0.45223625, -0.26852431],
  jupiter: [5.20248019, 0.0485359, 1.29861416, 34.33479152, 14.27495244, 100.29282654, -0.00002864, 0.00018026, -0.00322699, 3034.90371757, 0.18199196, 0.13024619],
  saturn: [9.54149883, 0.05550825, 2.49424102, 50.07571329, 92.86136063, 113.63998702, -0.00003065, -0.00032044, 0.00451969, 1222.11494724, 0.54179478, -0.25015002],
  uranus: [19.18797948, 0.0468574, 0.77298127, 314.20276625, 172.43404441, 73.96250215, -0.00020455, -0.0000155, -0.00180155, 428.49512595, 0.09266985, 0.05739699],
  neptune: [30.06952752, 0.00895439, 1.77005520, 304.22289287, 46.68158724, 131.78635853, 0.00006447, 0.00000818, 0.000224, 218.46515314, 0.01009938, -0.00606302],
}
const EXTRA: Record<string, number[]> = {
  jupiter: [-0.00012452, 0.0606406, -0.35635438, 38.35125], saturn: [0.00025899, -0.13434469, 0.87320147, 38.35125],
  uranus: [0.00058331, -0.97731848, 0.17689245, 7.67025], neptune: [-0.00041348, 0.68346318, -0.10162547, 7.67025],
}

export function kepler(M: number, e: number): number {
  M = ((M % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI
  let E = e < 0.8 ? M + e * Math.sin(M) : Math.sign(M || 1) * Math.PI * 0.9
  for (let k = 0; k < 40; k++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-11) break }
  return E
}
/** Angles in degrees; w is the argument of perihelion. */
function place(a: number, e: number, i: number, node: number, w: number, M: number): Vec {
  const E = kepler(M * D, e), x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E)
  const cw = Math.cos(w * D), sw = Math.sin(w * D), cn = Math.cos(node * D), sn = Math.sin(node * D), ci = Math.cos(i * D), si = Math.sin(i * D)
  return [(cw * cn - sw * sn * ci) * x + (-sw * cn - cw * sn * ci) * y, (cw * sn + sw * cn * ci) * x + (-sw * sn + cw * cn * ci) * y, sw * si * x + cw * si * y]
}
const hash = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296 }

/** Position relative to the parent, or to the star, in AU, ecliptic J2000. */
export function localPos(id: string, jd: number): Vec {
  const b = BODIES[id]
  if (b.sys !== 'sol') {
    // Phase and tilt of exoplanet orbits are not known here. They are invented, the size and period are real.
    const ang = 2 * Math.PI * (hash(id) + (jd - EPH.epoch) / b.per)
    return [b.a * Math.cos(ang), b.a * Math.sin(ang), 0]
  }
  const p = PLANETS[id]
  if (p) {
    const T = (jd - 2451545) / 36525, v = (k: number) => p[k] + p[k + 6] * T, x = EXTRA[id]
    let M = v(3) - v(4)
    if (x) M += x[0] * T * T + x[1] * Math.cos(x[3] * T * D) + x[2] * Math.sin(x[3] * T * D)
    return place(v(0), v(1), v(2), v(5), v(4) - v(5), M)
  }
  const m = EPH.moons[id]
  if (m) {
    // Circular motion in the plane and from the place that JPL gives at the epoch, with the mean period.
    const r = m.r as Vec, w = m.v as Vec, R = len(r), u = mul(r, 1 / R), along = u[0] * w[0] + u[1] * w[1] + u[2] * w[2]
    const q = sub(w, mul(u, along)), n = mul(q, 1 / len(q)), ang = 2 * Math.PI * (jd - EPH.epoch) / Math.abs(b.per)
    const a = b.a * 1, k = a > 0 ? a : R / AU_KM
    return add(mul(u, k * Math.cos(ang)), mul(n, k * Math.sin(ang)))
  }
  const s = EPH.small[id]
  if (!s) throw new Error('no orbit for ' + id)
  return place(s.a, s.e, s.i, s.node, s.peri, s.M + s.n * (jd - EPH.epoch))
}
export function posAU(id: string, jd: number): Vec {
  const b = BODIES[id], p = localPos(id, jd)
  return b.parent ? add(p, localPos(b.parent, jd)) : p
}
/** Light compared with the light at Earth. */
export const lightAt = (sys: string, p: Vec) => STAR[sys].lum / Math.max(len(p), 0.003) ** 2
/** Nearest distance at which the Needle works. */
export const needleEdge = (sys: string) => 20 * Math.sqrt(STAR[sys].mass)
