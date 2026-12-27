import { answer } from '../engine/events'
import { GOALS } from '../engine/goals'
import type { Res, State } from '../engine/types'
import { RES } from '../engine/types'
import { names, num, t } from './i18n'

const SAMPLES = 5
/** Letting a thing be has consequences, not a price. The player finds out. */
const LET = ['leave', 'wait', 'drink', 'through', 'push']
const amount = (r: string, n: string) => `${n} ${r === 'energy' ? 'kWh' : n === '1' && (r === 'parts' || r === 'metals') ? t('one.' + r) : t('res.' + r).toLowerCase()}`
const stock = (s: State, r: string) => r === 'energy' ? s.battery : s.res[r as Res]
const KINDS = ['energy', ...RES]

/** What a choice surely takes from the stores. Copies of the ship try it with other luck, so nothing about the outcome leaks. */
export function price(s: State, k: string): string {
  if (LET.includes(k)) return ''
  const text = JSON.stringify(s), lost: Record<string, number[]> = {}
  for (let i = 0; i < SAMPLES; i++) {
    const c = JSON.parse(text) as State; c.rng = (i * 0x3c6ef372 + 77) | 0; answer(c, k)
    for (const r of KINDS) (lost[r] ??= []).push(stock(s, r) - stock(c, r))
  }
  return names(KINDS.filter((r) => Math.min(...lost[r]) >= 0.5).map((r) => { const a = Math.round(Math.min(...lost[r])), b = Math.round(Math.max(...lost[r])); return amount(r, a === b ? num(a) : t('range', { a: num(a), b: num(b) })) }))
}
/** What the answer changed: stores, skills, health and mood. */
export function effects(old: State, s: State): string[] {
  const out: string[] = []
  for (const r of KINDS) { const d = Math.round(stock(s, r) - stock(old, r)); if (d) out.push((d > 0 ? '+' : '−') + amount(r, num(Math.abs(d)))) }
  const know = Math.round(s.knowledge - old.knowledge); if (know > 0) out.push(`+${know} ${t('know').toLowerCase()}`)
  const up: string[] = [], down: string[] = [], both = old.crew.filter((p) => p.alive)
  for (const p of both) {
    const q = s.crew.find((c) => c.id === p.id); if (!q?.alive) continue
    for (const k in p.skills) { const d = q.skills[k as 'eva'] - p.skills[k as 'eva']; if (d >= 0.05) out.push(`${p.name}: ${t('skill.' + k).toLowerCase()} +${num(d, 1)}`) }
    if (q.fatigue - p.fatigue >= 8) out.push(`${p.name}: ${t('tiredness')} +${num(q.fatigue - p.fatigue)}`)
    if (p.health - q.health >= 1) out.push(`${p.name}: ${t('health').toLowerCase()} −${num(p.health - q.health)}`)
    const m = q.boost - p.boost; if (m >= 1) up.push(p.name); else if (m <= -1) down.push(p.name)
  }
  for (const q of s.crew) if (q.alive && !old.crew.some((p) => p.id === q.id)) out.unshift(t('aboard', { who: q.name }))
  const who = (l: string[]) => l.length === both.length ? t('everyone') : names(l)
  if (up.length) out.push(t('moodUp', { who: who(up) })); if (down.length) out.push(t('moodDown', { who: who(down) }))
  return out
}
/** What came with a goal. */
export function reward(id: string): string {
  const g = GOALS.find((g) => g.id === id); if (!g) return ''
  const l = Object.entries(g.gift ?? {}).map(([r, n]) => amount(r, num(n)))
  return (l.length ? t('sent', { list: names(l) }) + ' ' : '') + `+${g.know} ${t('know').toLowerCase()}.`
}
