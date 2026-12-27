import { ref } from 'vue'
import { BODIES } from '../engine/bodies'
import { CORE } from './text/core'
import { FACTS } from './text/facts'
import { STORY } from './text/story'
import { UI } from './text/ui'
import { VILLAGE } from './text/village'

export const DICT: Record<string, [string, string]> = { ...CORE, ...STORY, ...FACTS, ...UI, ...VILLAGE }
export const lang = ref<0 | 1>(0)
export type Params = Record<string, string | number | undefined>
export const bodyName = (id: string) => BODIES[id]?.name[lang.value] ?? id
export const has = (k: string) => k in DICT
const value = (v: string | number | undefined): string => {
  if (typeof v === 'number') return num(v)
  if (!v) return ''
  if (v.startsWith('@body.')) return bodyName(v.slice(6))
  return v[0] === '@' ? t(v.slice(1)) : v
}
/** Portuguese puts an article before Earth and the Moon: `{de:body}` gives "da Terra" but "de Marte". */
const joined = (w: string, v: string | number | undefined) => { const f = v === '@body.earth' || v === '@body.moon' || v === '@edge'; return (f ? { de: 'da ', em: 'na ', para: 'para a ', o: 'A ' }[w] : { de: 'de ', em: 'em ', para: 'para ', o: '' }[w]) + value(v) }
/** Text for a key. `{name}` takes a value and `{g|a|b}` follows the gender in `g`. */
export function t(k: string, p: Params = {}): string {
  const e = DICT[k]
  if (!e) return k
  return e[lang.value].replace(/\{g\|([^|}]*)\|([^}]*)\}/g, (_, m, f) => (p.g === 'f' ? f : m)).replace(/\{(de|em|para|o):(\w+)\}/g, (_, w, n) => joined(w, p[n])).replace(/\{(\w+)\}/g, (_, n) => value(p[n])).replace(/(^|[^\d.,])1 (dia|day|hora|hour)s\b/g, (_, a, b) => a + '1 ' + b)
}
/** "Iara, Tomé e Lena" */
export const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const names = (list: string[]) => list.length > 1 ? list.slice(0, -1).join(', ') + (lang.value ? ' and ' : ' e ') + list.at(-1) : list[0] ?? ''
export const num = (v: number, d = 0) => v.toLocaleString(lang.value ? 'en-GB' : 'pt-BR', { maximumFractionDigits: d, minimumFractionDigits: 0 })
export const signed = (v: number, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), d)
/** A short number with up to three figures for very large and very small values. */
export const short = (v: number) => v === 0 ? '0' : v >= 100 ? num(v) : v >= 10 ? num(v, 1) : v >= 1 ? num(v, 2) : num(v, Math.min(6, 1 - Math.floor(Math.log10(v))))
export function km(v: number) { return v >= 1e9 ? num(v / 1e9, 1) + ' ' + t('billion') : v >= 1e6 ? num(v / 1e6, 1) + ' ' + t('million') : num(v) }
export const span = (hours: number) => hours < 48 ? t('hoursLeft', { n: Math.max(1, Math.ceil(hours)) }) : t('daysLeft', { n: Math.ceil(hours / 24) })
export const date = (t0: number) => new Date(Date.UTC(2041, 9, 1) + t0 * 3600e3).toLocaleDateString(lang.value ? 'en-GB' : 'pt-BR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
