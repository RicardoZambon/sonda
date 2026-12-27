// Downloads open data and writes small JSON files to src/data.
// Usage: node scripts/fetch-data.mjs [small|horizons|stars]
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'

const EPOCH = 2466155.5 // 2040-01-02 0h TDB
const round = (v, n = 6) => Number(Number(v).toPrecision(n))
const part = process.argv[2]
mkdirSync('data-raw', { recursive: true })

async function horizons(params) {
  const q = new URLSearchParams({ format: 'json', OBJ_DATA: 'NO', MAKE_EPHEM: 'YES', CSV_FORMAT: 'YES', REF_PLANE: 'ECLIPTIC', ...params })
  const r = await fetch('https://ssd.jpl.nasa.gov/api/horizons.api?' + q)
  const t = (await r.json()).result ?? ''
  const m = t.match(/\$\$SOE\s*([\s\S]*?)\$\$EOE/)
  if (!m) throw new Error(JSON.stringify(params) + t.slice(0, 600))
  return m[1].trim().split('\n').map((l) => l.split(',').map((s) => s.trim()))
}

const PLANETS = { mercury: 199, venus: 299, earth: 399, mars: 499, jupiter: 599, saturn: 699, uranus: 799, neptune: 899 }
const MOONS = {
  moon: [301, 399], phobos: [401, 499], deimos: [402, 499], io: [501, 599], europa: [502, 599], ganymede: [503, 599], callisto: [504, 599],
  mimas: [601, 699], enceladus: [602, 699], tethys: [603, 699], dione: [604, 699], rhea: [605, 699], titan: [606, 699], iapetus: [608, 699],
  miranda: [705, 799], ariel: [701, 799], umbriel: [702, 799], titania: [703, 799], oberon: [704, 799], triton: [801, 899], charon: [901, 999],
}
const SMALL = {
  ceres: '1;', pallas: '2;', vesta: '4;', hygiea: '10;', psyche: '16;', eros: '433;', bennu: '101955;', ryugu: '162173;', halley: 'DES=1P;CAP;NOFRAG;',
  chiron: '2060;', pluto: '999', eris: '136199;', haumea: '136108;', makemake: '136472;', sedna: '90377;', quaoar: '50000;', arrokoth: '486958;',
}
const T = [2466155.5, 2467982.5, 2469808.5, 2473460.5] // 2040, 2045, 2050, 2060

async function solar() {
  const moons = {}, small = {}, check = { planets: {}, small: {}, moons: {} }
  const vec = (l) => l.slice(2, 5).map((v) => round(v, 9))
  for (const [id, [cmd, center]] of Object.entries(MOONS)) {
    const v = await horizons({ COMMAND: `'${cmd}'`, CENTER: `'500@${center}'`, EPHEM_TYPE: 'VECTORS', OUT_UNITS: 'KM-D', VEC_TABLE: '2', TLIST: `'${T.slice(0, 2).join(' ')}'` })
    moons[id] = { r: vec(v[0]), v: v[0].slice(5, 8).map((x) => round(x, 9)) }
    check.moons[id] = { jd: T[1], r: vec(v[1]) }
    console.log(id)
  }
  for (const [id, cmd] of Object.entries(SMALL)) {
    const e = await horizons({ COMMAND: `'${cmd}'`, CENTER: "'500@10'", EPHEM_TYPE: 'ELEMENTS', OUT_UNITS: 'AU-D', TLIST: `'${EPOCH}'` })
    // JD, date, EC, QR, IN, OM, W, Tp, N, MA, TA, A, AD, PR
    const c = e[0]
    small[id] = { e: round(c[2], 9), i: round(c[4], 9), node: round(c[5], 9), peri: round(c[6], 9), M: round(c[9], 9), a: round(c[11], 9), n: round(c[8], 9) }
    const v = await horizons({ COMMAND: `'${cmd}'`, CENTER: "'500@10'", EPHEM_TYPE: 'VECTORS', OUT_UNITS: 'AU-D', VEC_TABLE: '1', TLIST: `'${T.join(' ')}'` })
    check.small[id] = v.map((l) => ({ jd: Number(l[0]), r: vec(l) }))
    console.log(id)
  }
  for (const [id, cmd] of Object.entries(PLANETS)) {
    const v = await horizons({ COMMAND: `'${cmd}'`, CENTER: "'500@10'", EPHEM_TYPE: 'VECTORS', OUT_UNITS: 'AU-D', VEC_TABLE: '1', TLIST: `'${T.join(' ')}'` })
    check.planets[id] = v.map((l) => ({ jd: Number(l[0]), r: vec(l) }))
    console.log(id)
  }
  writeFileSync('src/data/ephemeris.json', JSON.stringify({ epoch: EPOCH, moons, small }))
  writeFileSync('tests/horizons.json', JSON.stringify(check))
}

function csv(text) {
  const rows = text.trim().split(/\r?\n/).map((l) => {
    const out = []; let cur = '', q = false
    for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = '' } else cur += ch }
    out.push(cur); return out
  })
  const h = rows.shift()
  return rows.map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ''])))
}

async function stars() {
  const get = async (file, url) => {
    if (!existsSync('data-raw/' + file)) writeFileSync('data-raw/' + file, await (await fetch(url)).text())
    return csv(readFileSync('data-raw/' + file, 'utf8'))
  }
  const cols = 'pl_name,hostname,ra,dec,sy_dist,sy_vmag,st_spectype,st_mass,st_lum,st_teff,st_rad,pl_orbper,pl_orbsmax,pl_rade,pl_bmasse,pl_bmassprov,pl_orbeccen,pl_eqt,pl_insol,disc_year,discoverymethod'
  const exo = await get('exo.csv', `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=select+${cols}+from+pscomppars+where+sy_dist+%3C+7.7&format=csv`)
  const hyg = await get('hyg.csv', 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv')
  const num = (v) => (v === '' || v == null ? null : round(v, 6))
  const near = hyg.filter((s) => +s.dist > 0 && +s.dist < 5.2).map((s) => ({
    name: s.proper || (s.bayer && s.con ? `${s.bayer} ${s.con}` : '') || s.gl || (s.hip ? 'HIP ' + s.hip : 'HYG ' + s.id),
    gl: s.gl, hip: s.hip, ra: round(+s.ra * 15, 8), dec: round(s.dec, 8), pc: round(s.dist, 6), mag: num(s.mag), type: s.spect, lum: num(s.lum),
  })).sort((a, b) => a.pc - b.pc)
  const planets = exo.map((p) => ({
    name: p.pl_name, host: p.hostname, ra: +p.ra, dec: +p.dec, pc: +p.sy_dist, mag: num(p.sy_vmag), type: p.st_spectype, mass: num(p.st_mass),
    lum: p.st_lum === '' ? null : round(10 ** +p.st_lum, 4), teff: num(p.st_teff), srad: num(p.st_rad), per: num(p.pl_orbper), a: num(p.pl_orbsmax), rad: num(p.pl_rade),
    m: num(p.pl_bmasse), mprov: p.pl_bmassprov, ecc: num(p.pl_orbeccen), eqt: num(p.pl_eqt), year: num(p.disc_year), how: p.discoverymethod,
  }))
  writeFileSync('data-raw/near.json', JSON.stringify({ near, planets }, null, 1))
  console.log(near.length, planets.length)
}
if (part !== 'stars') await solar()
if (part !== 'horizons') await stars()
