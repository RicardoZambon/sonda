<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { alive } from '../../engine/core'
import { bedOf } from '../../engine/events'
import { canGoOut } from '../../engine/crew'
import { light, loadOf, openTasks, order, reactorKw, scrap, scrapError, solarOut, SPEC, toggle } from '../../engine/game'
import { isOuter, near, paths, NEEDLE_KWH, walk, works } from '../../engine/modules'
import { LINKS, linksOf, loud } from '../../engine/village'
import type { TaskKind } from '../../engine/types'
import { open } from '../actions'
import { hints } from '../hints'
import { num, t } from '../i18n'
import { doing, skillFor } from '../person'
import { game, toast, touch, ui } from '../store'
import Bar from '../Bar.vue'
import Face from '../Face.vue'
import Icon from '../Icon.vue'
import * as sound from '../sound'

const m = computed(() => { void ui.v; return game().mods.find((m) => m.id === ui.mod) }), sure = ref(false)
watch(() => ui.mod, () => (sure.value = false))
const info = computed(() => {
  void ui.v; const s = game(), x = m.value; if (!x) return null
  const n = near(s, x), l = light(s), nb: string[] = [], gives: { k: string; to: string; good: boolean }[] = [], live = paths(s).live.has(x.id)
  for (const l of linksOf(s, x)) nb.push(l.k)
  for (const q of n) for (const l of linksOf(s, q)) if (l.by === x.k || (l.by === 'noisy' && loud(x))) gives.push({ k: l.k, to: q.k, good: l.good })
  if (!isOuter(x) && n.some((q) => q.k === 'storage')) nb.push('shield')
  if (n.some((q) => q.k === 'reactor' && !q.build)) nb.push('hot')
  const d = Math.min(9, ...s.mods.filter((q) => (q.k === 'workshop' || q.k === 'storage') && !q.build).map((q) => walk(s, q.id, x.id))); if (d <= 1) nb.push('near'); else if (d >= 4) nb.push('far')
  const make = x.k === 'solar' ? solarOut(s, x, l) : x.k === 'reactor' && works(x) && !x.off ? reactorKw(s) : 0
  const job: TaskKind | null = x.build ? 'build' : x.fault ? (isOuter(x) && !canGoOut(s) ? null : 'fix') : x.k === 'greenhouse' && x.tend < 90 ? 'tend' : x.k === 'lab' && works(x) ? 'study' : x.cond < 95 ? 'maintain' : openTasks(s).some((o) => o.k === 'craft' && o.mod === x.id) ? 'craft' : null
  const crew = alive(s).filter((p) => !p.critical).sort((a, b) => job ? b.skills[skillFor(job)] - a.skills[skillFor(job)] : 0)
  return { nb, gives, live, make, use: loadOf(s, x, l), job, crew, here: alive(s).filter((p) => p.at === x.id), beds: x.k === 'quarters' ? alive(s).filter((p) => bedOf(s, p) === x) : [], err: scrapError(s, x.id) }
})
function send(id: number) { const s = game(), e = order(s, id, { k: info.value!.job!, mod: m.value!.id }); if (e) toast(t('err.' + e)); else { sound.play('tap'); toast(t('ordered', { who: s.crew.find((p) => p.id === id)!.name })) } touch() }
const BAD = ['hot', 'far', ...LINKS.filter((l) => !l.good).map((l) => l.k)]
function flip() { toggle(game(), m.value!.id); sound.play('tap'); touch() }
function remove() { if (!sure.value) { sure.value = true; return } const e = scrap(game(), m.value!.id); if (e) toast(t('err.' + e)); else ui.mod = null; touch() }
</script>
<template>
  <section v-if="m && info" class="pad">
    <button class="back" @click="ui.mod = null">{{ t('back') }}</button>
    <h2><Icon :n="m.k" :s="26" />{{ t('mod.' + m.k) }}</h2>
    <p v-if="m.fault" class="warn"><Icon :n="m.fault.k" />{{ t('al.fault.' + m.fault.k, { mod: '@mod.' + m.k }) }}</p>
    <p v-if="m.build" class="here"><Icon n="build" />{{ t('building') }}. {{ t('progress', { n: Math.round(m.build.done / m.build.need * 100) }) }}</p>
    <p v-if="!info.live && !m.build" class="warn"><Icon n="alert" />{{ t('cutOff') }}</p>
    <p v-else-if="!m.on && !m.off && !m.build && !m.fault" class="warn"><Icon n="energy" />{{ t('noPower') }}</p>
    <p>{{ t('about.' + m.k) }}</p>
    <dl class="meters"><div v-if="!m.build"><dt>{{ t('condition') }}</dt><dd><Bar :v="m.cond" :bad="m.cond < 45" />{{ Math.round(m.cond) }}</dd></div>
      <div v-if="m.k === 'greenhouse' && !m.build"><dt>{{ t('plants') }}</dt><dd><Bar :v="m.tend" :bad="m.tend < 40" />{{ Math.round(m.tend) }}</dd></div>
      <div v-if="m.k === 'needle' && !m.build"><dt>{{ t('charge') }}</dt><dd><Bar :v="m.charge / NEEDLE_KWH * 100" />{{ Math.round(m.charge / NEEDLE_KWH * 100) }}</dd></div></dl>
    <p v-if="!m.build"><template v-if="info.make">{{ t('made') }} {{ num(info.make, 1) }} kW. </template><template v-if="info.use > 0">{{ t('used') }} {{ num(info.use, 1) }} kW.</template></p>
    <button v-if="m.k === 'probes' && !m.build" class="main" @click="ui.mod = null; ui.tab = 'now'; open('map')">{{ t('probeFromMap') }}</button>
    <template v-if="info.job">
      <h3>{{ t('orderTo') }}: {{ t('order.' + info.job).toLowerCase() }}</h3>
      <ul class="crew send"><li v-for="p in info.crew" :key="p.id"><button :class="{ on: p.order?.mod === m.id }" @click="send(p.id)"><Face :look="p.look" :s="30" /><span><b>{{ p.name }}</b><em>{{ doing(game(), p) }}</em></span><small>{{ t('skill.' + skillFor(info.job)) }} {{ num(p.skills[skillFor(info.job)], 1) }}</small></button></li></ul>
    </template>
    <template v-if="!isOuter(m)"><h3>{{ t('neighbours') }}</h3><ul class="nb"><li v-for="k in info.nb" :key="k" :class="BAD.includes(k) ? 'bad' : 'good'"><Icon :n="BAD.includes(k) ? 'minus' : 'plus'" :s="16" />{{ t('nb.' + k) }}</li><li v-for="g in info.gives" :key="g.k + g.to" :class="g.good ? 'good' : 'bad'"><Icon :n="g.good ? 'plus' : 'minus'" :s="16" />{{ t('nbTo', { mod: '@mod.' + g.to, what: '@nbGive.' + g.k }) }}</li><li v-if="!info.nb.length && !info.gives.length" class="dim">{{ t('nb.none') }}</li></ul><p v-if="m.mute" class="dim">{{ t('padded') }}</p><p v-if="hints(m.k)" class="dim">{{ hints(m.k) }}</p></template>
    <div v-if="!SPEC[m.k].fixed" class="acts"><button v-if="!m.build" @click="flip"><Icon n="saving" />{{ t(m.off ? 'turnOn' : 'turnOff') }}</button><button :disabled="!!info.err" :title="info.err ? t('err.' + info.err) : ''" :class="{ danger: sure }" @click="remove"><Icon n="close" />{{ t(sure ? 'scrapAsk' : 'scrap') }}</button></div>
  </section>
</template>
