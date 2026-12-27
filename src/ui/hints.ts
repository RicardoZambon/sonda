import { badNext, goodNext } from '../engine/village'
import { SPEC } from '../engine/modules'
import type { Kind } from '../engine/types'
import { names, t } from './i18n'

/** One or two sentences: which neighbours help this module, and which ones hurt. */
export function hints(k: Kind): string {
  const low = (l: string[]) => names(l.map((q) => t(q === 'noisy' ? 'noisyOnes' : 'mod.' + q).toLowerCase())), good = goodNext(k), bad = badNext(k), r: string[] = []
  if (SPEC[k].noisy) r.push(t('isNoisy'))
  if (good.length) r.push(t('hint.good', { list: low(good) }))
  if (bad.length) r.push(t('hint.bad', { list: low(bad) }))
  return r.join(' ')
}
