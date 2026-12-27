import eph from '../data/ephemeris.json'
import starData from '../data/stars.json'

export type Mark = 'known' | 'estimated' | 'invented'
export type SiteKind = 'ice' | 'metals' | 'fuel' | 'helium'
export interface SiteSpec { k: SiteKind; mark: Mark; lo: number; hi: number; rich: number }
export type BodyKind = 'star' | 'rock' | 'gas' | 'icegiant' | 'moon' | 'asteroid' | 'dwarf' | 'comet' | 'field' | 'planet'
export interface Body {
  id: string; sys: string; parent: string | null; kind: BodyKind; name: [string, string]
  /** Radius in km. */ r: number
  /** Surface gravity in g, when known. */ g: number | null
  /** Semi-major axis in AU, for stars systems and labels. */ a: number
  /** Orbital period in days. */ per: number
  sites: SiteSpec[]
  /** Extra dose inside the hull, mSv per hour. */ rad: number
  group: string
  color: string
  star?: { min: boolean; tr: boolean; m: number | null; rad: number | null; year: number | null }
  mark: Mark
}
export interface Star { id: string; name: string; type: string; mass: number; lum: number; mag: number; ly: number; src: string; p: number[]; planets: { n: string; a: number; per: number; rad: number | null; m: number | null; min: boolean; tr: boolean; year: number | null }[] }

/** What makes a star special for a ship. The traits are real, the size of each effect is chosen for the game. */
export type SkyKind = 'flare' | 'dust' | 'quiet' | 'poor' | 'rich' | 'bright' | 'dead'
export const SKY: Record<string, SkyKind[]> = {
  proxima: ['flare'], wolf359: ['flare'], uvceti: ['flare'], ross154: ['flare'], ross248: ['flare'], yzceti: ['flare'], kruger60: ['flare'],
  eri: ['dust'], tauceti: ['dust', 'poor'], gl581: ['dust'], hd20794: ['dust', 'poor'],
  barnard: ['quiet', 'poor'], ross128: ['quiet'], teegarden: ['quiet'], lac9352: ['quiet'], kapteyn: ['poor'],
  gl876: ['rich'], hd219134: ['rich'], maanen: ['dead', 'rich'], sirius: ['bright'], procyon: ['bright'], altair: ['bright'],
}
const metal = (sys: string) => SKY[sys]?.includes('rich') ? 1.6 : SKY[sys]?.includes('poor') ? 0.45 : SKY[sys]?.includes('dust') ? 1.3 : 1
export const AU_KM = 149597870.7
export const STARS: Star[] = [
  { id: 'sol', name: 'Sol', type: 'G2 V', mass: 1, lum: 1, mag: -26.7, ly: 0, src: 'iau', p: [0, 0, 0], planets: [] },
  ...(starData as Star[]),
]
export const STAR: Record<string, Star> = Object.fromEntries(STARS.map((s) => [s.id, s]))

const S = (k: SiteKind, mark: Mark, lo: number, hi: number, rich = 1): SiteSpec => ({ k, mark, lo, hi, rich })
type Row = [id: string, parent: string | null, kind: BodyKind, pt: string, en: string, r: number, g: number, a: number, per: number, group: string, color: string, sites: SiteSpec[], rad?: number]
// Radii, gravity and periods: JPL and NASA fact sheets, rounded. Site amounts are invented; `mark` tells if the material itself is known there.
const ROWS: Row[] = [
  ['mercury', null, 'rock', 'Mercúrio', 'Mercury', 2439.7, 0.378, 0.3871, 87.969, 'inner', '#a99c8d', [S('ice', 'known', 40, 90, 0.8), S('metals', 'estimated', 120, 260, 1.3)]],
  ['venus', null, 'rock', 'Vênus', 'Venus', 6051.8, 0.905, 0.7233, 224.701, 'inner', '#e8d3a0', []],
  ['earth', null, 'rock', 'Terra', 'Earth', 6371, 1, 1, 365.256, 'inner', '#6fa8dc', []],
  ['moon', 'earth', 'moon', 'Lua', 'Moon', 1737.4, 0.165, 0.00257, 27.3217, 'inner', '#c9c5bb', [S('ice', 'known', 170, 280, 0.9), S('metals', 'known', 150, 260, 0.8)]],
  ['eros', null, 'asteroid', 'Eros', 'Eros', 8.4, 0.0006, 1.458, 643.2, 'near', '#b89f82', [S('metals', 'estimated', 80, 160, 1.1)]],
  ['bennu', null, 'asteroid', 'Bennu', 'Bennu', 0.245, 0.000006, 1.126, 436.6, 'near', '#7d7a78', [S('ice', 'estimated', 15, 35, 0.6), S('metals', 'estimated', 20, 50, 0.7)]],
  ['ryugu', null, 'asteroid', 'Ryugu', 'Ryugu', 0.45, 0.00001, 1.19, 474, 'near', '#77736f', [S('ice', 'estimated', 20, 40, 0.6), S('metals', 'estimated', 20, 45, 0.7)]],
  ['mars', null, 'rock', 'Marte', 'Mars', 3389.5, 0.379, 1.5237, 686.98, 'mars', '#d98a5f', [S('ice', 'known', 150, 320, 1.1), S('metals', 'known', 160, 300, 0.9)]],
  ['phobos', 'mars', 'moon', 'Fobos', 'Phobos', 11.1, 0.0006, 0.0000627, 0.31891, 'mars', '#a08d7c', [S('metals', 'estimated', 40, 90, 0.7)]],
  ['deimos', 'mars', 'moon', 'Deimos', 'Deimos', 6.2, 0.0003, 0.000157, 1.26244, 'mars', '#b3a18c', [S('metals', 'estimated', 25, 60, 0.6), S('ice', 'invented', 8, 20, 0.4)]],
  ['vesta', null, 'asteroid', 'Vesta', 'Vesta', 262.7, 0.025, 2.361, 1325.8, 'belt', '#cbbfa8', [S('metals', 'known', 160, 320, 1.2)]],
  ['ceres', null, 'dwarf', 'Ceres', 'Ceres', 469.7, 0.029, 2.768, 1681.6, 'belt', '#9b9690', [S('ice', 'known', 220, 420, 1.3), S('metals', 'estimated', 40, 90, 0.6)]],
  ['pallas', null, 'asteroid', 'Palas', 'Pallas', 256, 0.021, 2.772, 1686, 'belt', '#a7a5a8', [S('metals', 'estimated', 90, 180, 0.9), S('ice', 'estimated', 20, 60, 0.5)]],
  ['hygiea', null, 'asteroid', 'Hígia', 'Hygiea', 217, 0.014, 3.14, 2034, 'belt', '#88827d', [S('ice', 'estimated', 80, 170, 0.9), S('metals', 'estimated', 40, 90, 0.6)]],
  ['psyche', null, 'asteroid', 'Psique', 'Psyche', 111, 0.015, 2.923, 1825, 'belt', '#b7a69a', [S('metals', 'estimated', 320, 600, 1.8)]],
  ['jupiter', null, 'gas', 'Júpiter', 'Jupiter', 69911, 2.53, 5.2029, 4332.6, 'jupiter', '#dcb48c', [S('fuel', 'known', 150, 300, 1.2), S('helium', 'known', 3, 7, 0.3)], 6],
  ['io', 'jupiter', 'moon', 'Io', 'Io', 1821.6, 0.183, 0.00282, 1.76914, 'jupiter', '#e9d66b', [S('metals', 'estimated', 120, 240, 1.1)], 15],
  ['europa', 'jupiter', 'moon', 'Europa', 'Europa', 1560.8, 0.134, 0.00449, 3.55118, 'jupiter', '#d8cbb4', [S('ice', 'known', 400, 700, 1.7)], 2.2],
  ['ganymede', 'jupiter', 'moon', 'Ganimedes', 'Ganymede', 2634.1, 0.146, 0.00716, 7.15455, 'jupiter', '#a79c8e', [S('ice', 'known', 260, 480, 1.2), S('metals', 'estimated', 50, 110, 0.6)], 0.05],
  ['callisto', 'jupiter', 'moon', 'Calisto', 'Callisto', 2410.3, 0.126, 0.01259, 16.689, 'jupiter', '#7f766c', [S('ice', 'known', 220, 420, 1.1), S('metals', 'estimated', 90, 180, 0.7)]],
  ['saturn', null, 'gas', 'Saturno', 'Saturn', 58232, 1.065, 9.5367, 10759, 'saturn', '#e6cf9c', [S('fuel', 'known', 200, 380, 1.4), S('helium', 'estimated', 12, 24, 0.5)]],
  ['mimas', 'saturn', 'moon', 'Mimas', 'Mimas', 198.2, 0.0065, 0.00124, 0.942422, 'saturn', '#bdb9b1', [S('ice', 'known', 150, 280, 1)]],
  ['enceladus', 'saturn', 'moon', 'Encélado', 'Enceladus', 252.1, 0.0115, 0.00159, 1.370218, 'saturn', '#e9f1f4', [S('ice', 'known', 400, 700, 1.8)]],
  ['tethys', 'saturn', 'moon', 'Tétis', 'Tethys', 531.1, 0.0149, 0.00197, 1.887802, 'saturn', '#d3d0c9', [S('ice', 'known', 200, 380, 1.2)]],
  ['dione', 'saturn', 'moon', 'Dione', 'Dione', 561.4, 0.0237, 0.00252, 2.736915, 'saturn', '#c4c1bb', [S('ice', 'known', 180, 340, 1.1)]],
  ['rhea', 'saturn', 'moon', 'Reia', 'Rhea', 763.8, 0.0269, 0.00352, 4.5175, 'saturn', '#bcb7ae', [S('ice', 'estimated', 200, 360, 1.1), S('metals', 'invented', 15, 40, 0.4)]],
  ['titan', 'saturn', 'moon', 'Titã', 'Titan', 2574.7, 0.138, 0.00817, 15.945421, 'saturn', '#e2a951', [S('fuel', 'known', 320, 600, 1.7), S('ice', 'known', 120, 240, 0.9)]],
  ['iapetus', 'saturn', 'moon', 'Jápeto', 'Iapetus', 734.5, 0.0228, 0.0238, 79.33018, 'saturn', '#8d8071', [S('ice', 'known', 180, 320, 1), S('metals', 'invented', 20, 50, 0.4)]],
  ['uranus', null, 'icegiant', 'Urano', 'Uranus', 25362, 0.886, 19.189, 30685, 'uranus', '#a9dbe0', [S('fuel', 'known', 200, 380, 1.3), S('helium', 'estimated', 24, 44, 0.8)]],
  ['miranda', 'uranus', 'moon', 'Miranda', 'Miranda', 235.8, 0.0081, 0.000868, 1.413479, 'uranus', '#b4b7ba', [S('ice', 'known', 140, 260, 1)]],
  ['ariel', 'uranus', 'moon', 'Ariel', 'Ariel', 578.9, 0.0254, 0.00128, 2.520379, 'uranus', '#c6c5c2', [S('ice', 'known', 160, 300, 1)]],
  ['umbriel', 'uranus', 'moon', 'Umbriel', 'Umbriel', 584.7, 0.0239, 0.00178, 4.144177, 'uranus', '#7c7a7a', [S('ice', 'known', 140, 260, 0.9)]],
  ['titania', 'uranus', 'moon', 'Titânia', 'Titania', 788.4, 0.0372, 0.00291, 8.705872, 'uranus', '#b7aea6', [S('ice', 'known', 180, 320, 1.1), S('metals', 'invented', 30, 70, 0.5)]],
  ['oberon', 'uranus', 'moon', 'Oberon', 'Oberon', 761.4, 0.0361, 0.0039, 13.463239, 'uranus', '#a3968d', [S('ice', 'known', 170, 300, 1), S('metals', 'invented', 30, 70, 0.5)]],
  ['neptune', null, 'icegiant', 'Netuno', 'Neptune', 24622, 1.14, 30.07, 60189, 'neptune', '#6f90e0', [S('fuel', 'known', 200, 380, 1.3), S('helium', 'estimated', 24, 44, 0.8)]],
  ['triton', 'neptune', 'moon', 'Tritão', 'Triton', 1353.4, 0.0795, 0.00237, -5.876854, 'neptune', '#d9c6bd', [S('ice', 'known', 260, 460, 1.2), S('metals', 'invented', 30, 80, 0.5)]],
  ['pluto', null, 'dwarf', 'Plutão', 'Pluto', 1188.3, 0.063, 39.5, 90560, 'edge', '#d9b99b', [S('ice', 'known', 240, 420, 1.2), S('metals', 'invented', 20, 60, 0.4)]],
  ['charon', 'pluto', 'moon', 'Caronte', 'Charon', 606, 0.0294, 0.000131, 6.3872, 'edge', '#a39c96', [S('ice', 'known', 180, 320, 1)]],
  ['arrokoth', null, 'asteroid', 'Arrokoth', 'Arrokoth', 9.1, 0.0002, 44.5, 108000, 'edge', '#b3654b', [S('ice', 'estimated', 60, 120, 0.8), S('fuel', 'estimated', 20, 60, 0.6)]],
  ['quaoar', null, 'dwarf', 'Quaoar', 'Quaoar', 545, 0.03, 43.2, 105000, 'edge', '#a5705a', [S('ice', 'known', 140, 260, 1)]],
  ['haumea', null, 'dwarf', 'Haumea', 'Haumea', 780, 0.045, 43.1, 103000, 'edge', '#d9dcde', [S('ice', 'known', 260, 420, 1.2)]],
  ['makemake', null, 'dwarf', 'Makemake', 'Makemake', 715, 0.04, 45.4, 112000, 'edge', '#c98d6e', [S('ice', 'estimated', 180, 320, 1), S('fuel', 'known', 60, 140, 0.9)]],
  ['eris', null, 'dwarf', 'Éris', 'Eris', 1163, 0.084, 67.9, 204000, 'edge', '#e2e2e6', [S('ice', 'estimated', 200, 360, 1.1), S('metals', 'invented', 30, 70, 0.5)]],
  ['sedna', null, 'dwarf', 'Sedna', 'Sedna', 498, 0.03, 510, 4200000, 'edge', '#c2563c', [S('ice', 'estimated', 180, 300, 1)]],
  ['chiron', null, 'comet', 'Quíron', 'Chiron', 105, 0.004, 13.7, 18500, 'saturn', '#8f8d8a', [S('ice', 'known', 120, 220, 1), S('fuel', 'estimated', 20, 50, 0.5)]],
  ['halley', null, 'comet', 'Halley', 'Halley', 5.5, 0.0001, 17.8, 27500, 'edge', '#8c8f96', [S('ice', 'known', 80, 160, 1), S('fuel', 'estimated', 10, 30, 0.4)]],
]

export const BODIES: Record<string, Body> = {}
for (const [id, parent, kind, pt, en, r, g, a, per, group, color, sites, rad] of ROWS)
  BODIES[id] = { id, sys: 'sol', parent, kind, name: [pt, en], r, g, a, per, sites, rad: rad ?? 0, group, color, mark: 'known' }

/** Icy planets are far, hot ones are dry. Nobody knows these deposits, so all are invented. */
function exoSites(rad: number, flux: number): SiteSpec[] {
  if (rad > 6) return [S('fuel', 'invented', 200, 380, 1.3), S('helium', 'invented', 14, 30, 0.7)]
  if (rad > 2.2) return [S('fuel', 'invented', 160, 300, 1.1), S('helium', 'invented', 8, 18, 0.5)]
  if (flux > 3) return [S('metals', 'invented', 140, 300, 1.3)]
  return [S('ice', 'invented', 120, 260, 1), S('metals', 'invented', 70, 160, 0.9)]
}
const scale = (l: SiteSpec[], k: number) => l.map((x) => x.k === 'metals' ? { ...x, lo: Math.round(x.lo * k), hi: Math.round(x.hi * k) } : x)
for (const st of STARS.slice(1)) {
  for (const p of st.planets) {
    const flux = st.lum / p.a ** 2, rad = p.rad ?? 1.5
    BODIES[`${st.id}/${p.n}`] = {
      id: `${st.id}/${p.n}`, sys: st.id, parent: null, kind: 'planet', name: [`${st.name} ${p.n}`, `${st.name} ${p.n}`], r: rad * 6371, g: p.m && p.rad ? p.m / p.rad ** 2 : null, a: p.a, per: p.per,
      sites: scale(exoSites(rad, flux), metal(st.id)), rad: flux > 8 ? 0.3 : 0, group: st.id, color: rad > 6 ? '#dcb48c' : rad > 2.2 ? '#8fb7d6' : flux > 3 ? '#cf7f5c' : flux > 0.2 ? '#8fc0a0' : '#c5d3dc',
      star: { min: p.min, tr: p.tr, m: p.m, rad: p.rad, year: p.year }, mark: 'known',
    }
  }
  // One invented ice field for each star, so that no visit is a dead end. Its helium pays for the longest jump.
  const last = st.planets.at(-1)?.a ?? 0, a = Math.max(Math.sqrt(st.lum) * 3.2, last * 1.6, 0.25)
  BODIES[`${st.id}/x`] = {
    id: `${st.id}/x`, sys: st.id, parent: null, kind: 'field', name: [`Campo de gelo de ${st.name}`, `${st.name} ice field`], r: 40, g: 0.001, a, per: 365.25 * Math.sqrt(a ** 3 / st.mass),
    sites: scale([S('ice', 'invented', 160, 300, 1.1), S('metals', 'invented', 50, 120, 0.7), S('helium', 'invented', 13, 22, 0.4)], metal(st.id)), rad: 0, group: st.id, color: '#9fb0c8', mark: 'invented',
  }
}
/** Above 0.3 g every trip down burns fuel, unless the crew goes there for fuel. */
export const landingCost = (id: string, res: string) => (BODIES[id].g ?? 0.3) > 0.3 && res !== 'fuel'
export const bodiesOf = (sys: string) => Object.values(BODIES).filter((b) => b.sys === sys)
export const EPH = eph as unknown as { epoch: number; moons: Record<string, { r: number[]; v: number[] }>; small: Record<string, { e: number; i: number; node: number; peri: number; M: number; a: number; n: number }> }
/** Dose in the hull without shielding, mSv per hour. */
export const ambient = (s: { at: string | null; flight: unknown }) => 0.02 + (s.at && !s.flight ? BODIES[s.at].rad : 0)
