/** Mulberry32. The state is one number inside the save, so a loaded game goes on in the same way. */
export function rand(s: { rng: number }): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const between = (s: { rng: number }, lo: number, hi: number) => lo + (hi - lo) * rand(s)
export const pick = <T>(s: { rng: number }, list: readonly T[]): T => list[Math.floor(rand(s) * list.length)]
export function seeded(seed: number, text: string): { rng: number } {
  let h = seed ^ 0x9e3779b9
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  const o = { rng: h | 0 }; rand(o); return o
}
