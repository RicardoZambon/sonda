import { STAR } from '../engine/bodies'
import { EDGE, jd } from '../engine/flight'
import { len, needleEdge, posAU } from '../engine/orbits'
import type { State } from '../engine/types'

/** Starlight at the end of the flight, or null when the ship does not fly. */
export function aimLight(s: State): number | null {
  const f = s.flight; if (!f) return null
  if (f.kind === 'needle') return 0
  const d = f.dest === EDGE ? needleEdge(f.sys) : len(posAU(f.dest, jd({ t: s.t + f.total - f.prog })))
  return STAR[f.sys].lum / d ** 2
}
