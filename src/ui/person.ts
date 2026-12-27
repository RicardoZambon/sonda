import type { Person, State } from '../engine/types'
import { DUTY_SKILL, type Duty, type TaskKind } from '../engine/types'
import { t } from './i18n'

const TASK_DUTY: Partial<Record<TaskKind, Duty>> = { fix: 'repair', maintain: 'repair', build: 'build', craft: 'build', tend: 'grow', treat: 'care', talk: 'care', pilot: 'fly', study: 'study', mine: 'outside', light: 'outside' }
/** What a person does, in one line. */
export function doing(s: State, p: Person, k = p.task) {
  const m = s.mods.find((m) => m.id === k.mod), o = s.crew.find((q) => q.id === k.who), site = k.site !== undefined && s.at ? s.sites[s.at]?.[k.site] : undefined
  return t('task.' + k.k, { mod: m ? '@mod.' + m.k : '', other: o?.name ?? '', res: site ? t('res.' + site.k).toLowerCase() : '' })
}
export const why = (p: Person) => t('why.' + p.task.why, { duty: '@duty.' + (TASK_DUTY[p.task.k] ?? 'repair') })
export const skillFor = (k: TaskKind) => DUTY_SKILL[TASK_DUTY[k] ?? 'repair']
