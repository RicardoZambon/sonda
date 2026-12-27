import { readFileSync, readdirSync } from 'node:fs'
import { expect, it } from 'vitest'
import { BODIES } from '../src/engine/bodies'
import { EVENTS } from '../src/engine/events'
import { GOALS } from '../src/engine/goals'
import { SPEC } from '../src/engine/modules'
import { DICT } from '../src/ui/i18n'

it('has both languages with the same parameters', () => {
  const names = (t: string) => [...new Set([...t.matchAll(/\{(?:\w+:)?(\w+)\}/g)].map((m) => m[1]))].sort().join()
  for (const [k, [pt, en]] of Object.entries(DICT)) { expect(pt.length, k).toBeGreaterThan(0 + (k.startsWith('unit.') ? -1 : 0)); if (!k.startsWith('ev.')) expect(names(pt), k).toBe(names(en)) }
})
it('has a text for each module, goal, event and world', () => {
  for (const k in SPEC) for (const p of ['mod.', 'about.']) expect(DICT[p + k], p + k).toBeTruthy()
  for (const g of GOALS) { expect(DICT['goal.' + g.id]).toBeTruthy(); expect(DICT['goalText.' + g.id]).toBeTruthy() }
  for (const e of EVENTS) for (const p of ['t', 'b', ...e.choices.map((c) => c.k)]) expect(DICT[`ev.${e.id}.${p}`], e.id + p).toBeTruthy()
  for (const b of Object.values(BODIES)) if (b.sys === 'sol') expect(DICT['fact.' + b.id], b.id).toBeTruthy()
})
it('has a text for each key that the engine names', () => {
  const src = readdirSync('src/engine').map((f) => readFileSync('src/engine/' + f, 'utf8')).join('\n')
  for (const m of src.matchAll(/log\(s, '([\w.]+)'/g)) if (!m[1].endsWith('.')) expect(DICT['log.' + m[1]], m[1]).toBeTruthy()
  for (const m of src.matchAll(/return '(\w+)'/g)) if (!['oxygen', 'co2', 'thirst', 'hunger', 'good', 'bad', 'ok', 'sick', 'empty', 'old', 'leak'].includes(m[1])) expect(DICT['err.' + m[1]], m[1]).toBeTruthy()
  for (const m of readFileSync('src/engine/alerts.ts', 'utf8').matchAll(/ k: '([\w.]+?)'/g)) if (!m[1].endsWith('.')) expect(DICT['al.' + m[1]], m[1]).toBeTruthy()
  for (const m of src.matchAll(/halt\(s, '(\w+)/g)) expect(DICT['halt.' + m[1]], m[1]).toBeTruthy()
})
