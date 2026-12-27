import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import ref from './horizons.json'
import { AU_KM, BODIES, STAR, STARS } from '../src/engine/bodies'
import { kepler, len, lightAt, localPos, posAU, sub, type Vec } from '../src/engine/orbits'

const angle = (a: Vec, b: Vec) => 2 * Math.asin(Math.min(1, len(sub(a.map((v) => v / len(a)) as Vec, b.map((v) => v / len(b)) as Vec)) / 2)) * 180 / Math.PI
const report: string[] = []

describe('orbits against JPL Horizons', () => {
  for (const [id, rows] of Object.entries(ref.planets)) it(`${id} is within 0.4 degrees until 2060`, () => {
    const e = Math.max(...rows.map((r) => angle(posAU(id, r.jd), r.r as Vec)))
    report.push(`${id}: ${e.toFixed(4)}°`)
    expect(e).toBeLessThan(0.4)
    for (const r of rows) expect(Math.abs(len(posAU(id, r.jd)) / len(r.r as Vec) - 1)).toBeLessThan(0.005)
  })
  for (const [id, rows] of Object.entries(ref.small)) it(`${id} stays near its true place`, () => {
    const e = rows.map((r) => angle(posAU(id, r.jd), r.r as Vec))
    report.push(`${id}: ${e.map((v) => v.toFixed(2)).join(' / ')}°`)
    expect(e[0]).toBeLessThan(0.01)
    expect(Math.max(...e)).toBeLessThan(6)
  })
  for (const [id, m] of Object.entries(ref.moons)) it(`${id} after five years`, () => {
    const p = localPos(id, m.jd), e = angle(p, m.r as Vec)
    report.push(`${id}: ${e.toFixed(1)}° dist ${((len(p) * AU_KM) / len(m.r as Vec)).toFixed(3)}`)
    expect(Math.abs((len(p) * AU_KM) / len(m.r as Vec) - 1)).toBeLessThan(0.12)
  })
  it('writes the error table', () => { mkdirSync('data-raw', { recursive: true }); writeFileSync('data-raw/orbit-errors.txt', report.join('\n')) })
})
describe('light and stars', () => {
  it('solves Kepler for a long comet orbit', () => { for (const M of [0.001, 0.5, 3, -2]) { const E = kepler(M, 0.967); expect(E - 0.967 * Math.sin(E)).toBeCloseTo(M, 9) } })
  it('falls with the square of the distance', () => {
    expect(lightAt('sol', [1, 0, 0])).toBeCloseTo(1)
    expect(lightAt('sol', [2, 0, 0])).toBeCloseTo(0.25)
    expect(lightAt('sol', [0, 5.2, 0])).toBeCloseTo(0.037, 3)
  })
  it('gives Proxima b about two thirds of the light of Earth', () => { const f = lightAt('proxima', posAU('proxima/b', 2466155)); expect(f).toBeGreaterThan(0.55); expect(f).toBeLessThan(0.75) })
  it('has true distances for well-known stars', () => {
    for (const [id, ly] of [['proxima', 4.25], ['barnard', 5.96], ['sirius', 8.6], ['tauceti', 11.8], ['lalande', 8.3], ['procyon', 11.4]] as const) { expect(Math.abs(STAR[id].ly - ly)).toBeLessThan(0.15); expect(len(STAR[id].p as Vec)).toBeCloseTo(STAR[id].ly, 1) }
    expect(len(sub(STAR.proxima.p as Vec, STAR.acen_a.p as Vec))).toBeLessThan(0.3)
  })
  it('has complete star and planet rows', () => {
    for (const s of STARS) { expect(s.lum).toBeGreaterThan(0); expect(s.mass).toBeGreaterThan(0) }
    for (const b of Object.values(BODIES)) { expect(b.a).toBeGreaterThan(0); expect(Number.isFinite(len(posAU(b.id, 2467000)))).toBe(true) }
    for (const b of Object.values(BODIES)) if (b.star) { const s = STAR[b.sys], per = 365.25 * Math.sqrt(b.a ** 3 / s.mass); expect(Math.abs(b.per / per - 1), b.id).toBeLessThan(0.15) }
  })
})
