// Turns data-raw/near.json into src/data/stars.json. Run scripts/fetch-data.mjs stars first.
import { readFileSync, writeFileSync } from 'node:fs'
const { near, planets } = JSON.parse(readFileSync('data-raw/near.json', 'utf8'))
const PC = 3.26156
// id: [shown name, HYG Gliese id or null, archive host or null, bolometric luminosity, mass, spectral type]
// Luminosity and mass come from the archive when it has the star. The others are rounded literature values.
const LIST = {
  proxima: ['Proxima Centauri', 'Gl 551', 'Proxima Cen'], acen_a: ['Alpha Centauri A', 'Gl 559A', null, 1.52, 1.08, 'G2 V'], acen_b: ['Alpha Centauri B', 'Gl 559B', null, 0.5, 0.91, 'K1 V'],
  barnard: ['Barnard', 'Gl 699', "Barnard's star"], wolf359: ['Wolf 359', 'Gl 406', null, 0.0011, 0.11, 'M6 V'], lalande: ['Lalande 21185', 'Gl 411', 'GJ 411'],
  sirius: ['Sirius', 'Gl 244A', null, 25.4, 2.06, 'A1 V'], uvceti: ['Luyten 726-8', 'Gl 65A', null, 0.0014, 0.12, 'M5.5 V'], ross154: ['Ross 154', 'Gl 729', null, 0.0038, 0.18, 'M3.5 V'],
  ross248: ['Ross 248', 'Gl 905', null, 0.002, 0.14, 'M6 V'], eri: ['Epsilon Eridani', 'Gl 144', 'eps Eri'], lac9352: ['Lacaille 9352', 'Gl 887', 'GJ 887'], ross128: ['Ross 128', 'Gl 447', 'Ross 128'],
  cyg61a: ['61 Cygni A', 'Gl 820A', null, 0.15, 0.7, 'K5 V'], cyg61b: ['61 Cygni B', 'Gl 820B', null, 0.085, 0.63, 'K7 V'], procyon: ['Procyon', 'Gl 280A', null, 6.9, 1.5, 'F5 IV-V'],
  gl725: ['Struve 2398 A', 'Gl 725A', 'Gl 725 A'], gl15: ['Groombridge 34 A', 'Gl 15A', 'GJ 15 A'], epsind: ['Epsilon Indi A', 'Gl 845', 'eps Ind A'], tauceti: ['Tau Ceti', 'Gl 71', 'tau Cet'],
  gj1061: ['Gliese 1061', 'GJ 1061', 'GJ 1061'], yzceti: ['YZ Ceti', 'Gl 54.1', 'YZ Cet'], luyten: ['Luyten', 'Gl 273', 'GJ 273'], teegarden: ['Teegarden', null, "Teegarden's Star"],
  kapteyn: ['Kapteyn', 'Gl 191', 'Kapteyn'], lac8760: ['Lacaille 8760', 'Gl 825', null, 0.07, 0.6, 'M0 V'], kruger60: ['Kruger 60 A', 'Gl 860A', null, 0.01, 0.27, 'M3 V'],
  wolf1061: ['Wolf 1061', 'Gl 628', 'Wolf 1061'], maanen: ['Van Maanen', 'Gl 35', null, 0.00016, 0.67, 'DZ7'], gl687: ['Gliese 687', 'Gl 687', 'GJ 687'], gl674: ['Gliese 674', 'Gl 674', 'GJ 674'],
  gl876: ['Gliese 876', 'Gl 876', 'GJ 876'], gj1002: ['Gliese 1002', 'GJ 1002', 'GJ 1002'], gl832: ['Gliese 832', 'Gl 832', 'GJ 832'], keid: ['Keid', 'Gl 166A', null, 0.46, 0.84, 'K0.5 V'],
  altair: ['Altair', 'Gl 768', null, 10.6, 1.8, 'A7 V'], hd20794: ['82 Eridani', null, 'HD 20794'], gl581: ['Gliese 581', null, 'GJ 581'], hd219134: ['HD 219134', null, 'HD 219134'],
}
const eps = 23.4392911 * Math.PI / 180
// Both stars of a pair get one distance. Two separate measured distances would pull them apart.
const PAIR = { acen_b: 'Gl 559A', cyg61b: 'Gl 820A' }
// Small corrections to the archive table. Radius null means: estimate it from the mass.
const FIX = { 'Proxima Cen d': { year: 2022 }, 'HD 219134 b': { tr: true }, 'HD 219134 c': { tr: true }, 'HD 219134 d': { rad: null }, 'HD 219134 f': { rad: null } }
// Mass to radius after Chen and Kipping 2017, rounded.
const guess = (m) => Number((m < 2.04 ? 1.008 * m ** 0.279 : 0.808 * m ** 0.589).toFixed(2))
const out = [], notes = []
for (const [id, [name, gl, host, lum, mass, type]] of Object.entries(LIST)) {
  const h = gl && near.find((s) => s.gl === gl), ps = host ? planets.filter((p) => p.host === host) : []
  if (gl && !h) throw new Error('no star ' + gl)
  if (host && !ps.length) throw new Error('no host ' + host)
  let pc = PAIR[id] ? near.find((s) => s.gl === PAIR[id]).pc : ps[0]?.pc ?? h.pc, src = ps[0] ? 'nea' : 'hyg'
  // The archive table holds a few wrong distances. The Hipparcos distance in HYG wins for these.
  if (ps[0] && h && ps[0].pc / h.pc > 1.2) { notes.push(`${name}: archive ${pc} pc, HYG ${h.pc} pc, used HYG`); pc = h.pc; src = 'hyg' }
  const ra = (ps[0]?.ra ?? h.ra) * Math.PI / 180, dec = (ps[0]?.dec ?? h.dec) * Math.PI / 180, d = pc * PC
  const x = d * Math.cos(dec) * Math.cos(ra), y = d * Math.cos(dec) * Math.sin(ra), z = d * Math.sin(dec)
  const r = (v) => Number(v.toFixed(5))
  out.push({
    id, name, type: type ?? ps[0].type, mass: mass ?? ps[0].mass, lum: lum ?? ps[0].lum, mag: h?.mag ?? ps[0].mag, ly: Number(d.toFixed(3)), src,
    p: [r(x), r(y * Math.cos(eps) + z * Math.sin(eps)), r(-y * Math.sin(eps) + z * Math.cos(eps))],
    planets: ps.map((p) => ({ n: p.name.split(' ').pop(), a: p.a, per: p.per ?? Number((365.25 * Math.sqrt(p.a ** 3 / p.mass)).toFixed(2)), rad: p.rad, m: p.m, min: p.mprov === 'Msini', tr: p.how === 'Transit', year: p.year, ...FIX[p.name] })).map((p) => ({ ...p, rad: p.rad ?? guess(p.m) }))
      .filter((p) => p.a).sort((a, b) => a.a - b.a),
  })
}
out.sort((a, b) => a.ly - b.ly)
writeFileSync('src/data/stars.json', JSON.stringify(out))
console.log(out.length, 'stars', out.reduce((n, s) => n + s.planets.length, 0), 'planets'); console.log(notes.join('\n'))
