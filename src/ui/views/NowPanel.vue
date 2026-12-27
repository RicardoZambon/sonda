<script setup lang="ts">
import { computed } from 'vue'
import { GOALS } from '../../engine/goals'
import type { Kind } from '../../engine/types'
import { callError, eveningError, helpError, metalsFor, SPEC } from '../../engine/game'
import { EDGE } from '../../engine/flight'
import { BODIES } from '../../engine/bodies'
import { reward } from '../effects'
import { act, call, help, helpDays, look, open, shelter, together } from '../actions'
import { names as join, num, span, t } from '../i18n'
import { game, list, ui } from '../store'
import Icon from '../Icon.vue'

const names = (ids: number[]) => join(ids.map((i) => game().crew.find((p) => p.id === i)?.name ?? ''))
const goal = computed(() => GOALS[game().goal])
const KIND: Record<string, string> = { bay: 'probes' }
/** What is already on the way to the goal. The advice makes room for it. */
const under = computed(() => {
  void ui.v; const s = game(), id = goal.value?.id; if (!id) return ''
  const f = s.flight, m = s.mods.find((m) => m.build && m.k === (KIND[id] ?? id)), p = s.probes[0]
  if (m) return t('goalBuild', { n: Math.floor(m.build!.done / m.build!.need * 100) })
  if (id === 'probe' && p) return t('probeOn', { n: span(p.t1 - s.t) })
  if (id === 'mine') return t('goalMined', { a: Math.floor(s.stats.mined), b: 20 })
  if (f?.kind === 'cruise' && (f.dest === id || BODIES[f.dest]?.group === id || (id === 'edge' && f.dest === EDGE))) return t('goalFly', { n: span(f.total - f.prog + (f.delay ?? 0)) })
  return ''
})
const low = (x: string) => /^(A |O )/.test(x) ? x : x.charAt(0).toLowerCase() + x.slice(1)
const got = computed(() => { void ui.v; const g = game().goalsDone.at(-1); return g ? t('goal.' + g.id) + '. ' + reward(g.id) : '' })
const fresh = computed(() => { void ui.v; const s = game(), g = s.goalsDone.at(-1); return !!g && s.t - g.t < 2 })
/** A goal that is a module asks for metals and parts. */
const lack = computed(() => { void ui.v; const s = game(), id = goal.value?.id ?? '', k = (KIND[id] ?? id) as Kind; if (!SPEC[k] || s.mods.some((m) => m.k === k)) return ''; if (s.knowledge < SPEC[k].know) return t('needsKnow', { n: SPEC[k].know }); const a = Math.ceil(metalsFor(s, k) - s.res.metals), b = Math.ceil(SPEC[k].parts - s.res.parts); return a > 0 ? t('lackMetals', { n: a }) : b > 0 ? t('lackParts', { n: b }) : '' })
const TO: Record<string, string> = { moon: 'moon', probe: 'moon', mars: 'mars', saturn: 'saturn', edge: EDGE }
function toMap() { const s = game(), id = goal.value!.id; ui.tab = 'now'; open('map'); ui.stars = id === 'star' || id === 'chain' || id === 'atlas'; ui.star = null; const b = id === 'mine' ? s.at ?? 'moon' : TO[id] ?? null; ui.body = b && b !== s.flight?.dest ? b : null }
const errs = computed(() => { void ui.v; const s = game(); return { call: callError(s), eve: eveningError(s), help: helpError(s) } })
</script>
<template>
  <section class="now pad">
    <p v-if="ui.halt && !ui.running" class="halt" role="status"><Icon n="pause" /><span>{{ t('halt.' + ui.halt) }}<template v-if="fresh">{{ ' ' + (ui.halt === 'goal' ? '' : t('halt.goal') + ' ') + got }}</template></span></p>
    <h2>{{ t('now') }}</h2>
    <p v-if="!list.length" class="well"><Icon n="check" />{{ t('allWell') }}</p>
    <ul v-else class="alerts" aria-live="polite">
      <li v-for="a in list.slice(0, 7)" :key="a.id" :class="'lv' + a.lv">
        <button class="what" @click="look(a)"><Icon :n="a.k.startsWith('fault.') ? a.k.slice(6) : a.lv > 1 ? 'alert' : 'now'" /><span><b>{{ t('al.' + a.k, a.p) }}</b>
          <small v-if="a.by.length" class="by"><Icon n="hand" :s="15" />{{ t(a.by.length > 1 ? 'takesMany' : 'takes', { names: names(a.by) }) }}</small>
          <small v-else-if="a.mod !== undefined && a.lv > 1 || a.k.startsWith('critical') || a.k === 'sick'" class="by none">{{ t('nobody') }}</small></span></button>
        <i v-if="a.part !== undefined && a.part > 0" class="part"><i :style="{ width: a.part * 100 + '%' }" /></i>
        <button v-if="a.act" class="do" @click="act(a)">{{ t('act.' + a.act) }}</button>
        <button v-else-if="a.mod !== undefined && !a.by.length" class="do" @click="look(a)">{{ t('orderTo') }}</button>
      </li>
      <li v-if="list.length > 7" class="dim">{{ t('more', { n: list.length - 7 }) }}</li>
    </ul>
    <div v-if="goal" class="patch">
      <small>{{ t('goal') }}</small><b>{{ t('goal.' + goal.id) }}</b><p v-if="under" class="under">{{ under }}</p><p v-if="!under || goal.id === 'mine'">{{ t('goalText.' + goal.id) }}</p><p v-if="lack" class="under">{{ lack }}</p>
      <button v-if="['moon', 'mars', 'belt', 'jupiter', 'saturn', 'edge', 'star', 'world', 'page', 'light', 'chain', 'harbour', 'atlas', 'probe', 'mine'].includes(goal.id)" @click="toMap">{{ t('openMap') }}</button>
      <button v-else @click="ui.tab = 'now'; open('build')">{{ t('tab.build') }}</button>
    </div>
    <h3>{{ t('together') }}</h3>
    <div class="acts">
      <button :class="{ on: game().shelter }" @click="shelter(!game().shelter)"><Icon n="shelter" />{{ t(game().shelter ? 'act.unshelter' : 'act.shelter') }}</button>
      <button :disabled="!!errs.call" :title="errs.call ? t('err.' + errs.call) : ''" @click="call"><Icon n="call" />{{ t('act.call') }}</button>
      <button :disabled="!!errs.eve" :title="errs.eve ? t('err.' + errs.eve) : ''" @click="together"><Icon n="evening" />{{ t('act.evening') }}</button>
      <button :disabled="!!errs.help" :title="errs.help ? t('err.' + errs.help) : t('helpAbout', { n: helpDays() })" @click="help"><Icon n="help" />{{ t('act.help') }}</button>
    </div>
    <p v-for="[k, e] in [['call', errs.call], ['evening', errs.eve], ['help', errs.help]].filter((x) => x[1])" :key="k!" class="dim why">{{ t('act.' + k) }}: {{ low(t('err.' + e)) }}</p>
    <p v-if="game().drone" class="dim">{{ t('drone', { n: Math.ceil((game().drone!.t - game().t) / 24) }) }}</p>
    <p v-else-if="!errs.help" class="dim">{{ t('helpAbout', { n: num(helpDays()) }) }}</p>
  </section>
</template>
