<script setup lang="ts">
import { computed } from 'vue'
import { alive, tie, worst } from '../../engine/core'
import { moodTarget, WORN } from '../../engine/crew'
import { openTasks, order } from '../../engine/game'
import { partnerOf } from '../../engine/village'
import { SKILLS, type Task } from '../../engine/types'
import { num, signed, t, upper } from '../i18n'
import { doing, why } from '../person'
import { game, toast, touch, ui } from '../store'
import Bar from '../Bar.vue'
import Face from '../Face.vue'
import Icon from '../Icon.vue'
import * as sound from '../sound'

const p = computed(() => { void ui.v; return game().crew.find((p) => p.id === ui.person)! })
const mood = computed(() => { void ui.v; return Object.entries(moodTarget(game(), p.value)).filter(([k, v]) => k !== 'base' && Math.abs(v) >= 1).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6) })
const ties = computed(() => { void ui.v; const s = game(); return alive(s).filter((q) => q !== p.value).map((q) => ({ q, n: tie(s, p.value.id, q.id) })).sort((a, b) => b.n - a.n) })
const jobs = computed(() => { void ui.v; const s = game(); return openTasks(s).filter((o) => o.who !== p.value.id).sort((a, b) => b.urg - a.urg).slice(0, 7).map((o) => ({ k: o.k, mod: o.mod, who: o.who, site: o.site }) as Omit<Task, 'why'>) })
const text = (n: number) => t(n > 45 ? 'tieGood' : n > 12 ? 'tieOk' : n > -15 ? 'tieFlat' : 'tieBad')
function send(k: Omit<Task, 'why'> | null) { const e = order(game(), p.value.id, k); if (e) toast(t('err.' + e)); else { sound.play('tap'); if (k) toast(t('ordered', { who: p.value.name })) } touch() }
const healers = computed(() => { void ui.v; return worst(p.value) > 8 ? alive(game()).filter((q) => q !== p.value && !q.critical).sort((a, b) => b.skills.medicine - a.skills.medicine).slice(0, 3) : [] })
function treat(id: number) { const s = game(), e = order(s, id, { k: 'treat', who: p.value.id }); if (e) toast(t('err.' + e)); else { sound.play('tap'); toast(t('ordered', { who: s.crew.find((q) => q.id === id)!.name })) } touch() }
const same = (o: Omit<Task, 'why'>) => p.value.order?.k === o.k && p.value.order.mod === o.mod && p.value.order.who === o.who
</script>
<template>
  <section v-if="p" class="pad">
    <button class="back" @click="ui.person = null">{{ t('back') }}</button>
    <div class="head"><Face :look="p.look" :s="58" /><div><h2>{{ p.name }}</h2><p>{{ t('job.' + p.job) }}, {{ t('from', { home: p.home }) }}. {{ upper(t('trait.' + p.trait)) }}.</p></div></div>
    <p v-if="p.talent" class="here"><Icon n="check" />{{ t('master') }}: {{ t('talent.' + p.talent).toLowerCase() }}, {{ t('talentAbout.' + p.talent) }}.</p>
    <p v-if="p.alive && partnerOf(game(), p)">{{ t('partner', { who: partnerOf(game(), p)!.name }) }}</p>
    <p v-if="p.rescued" class="dim">{{ t('rescuedOne', { g: p.g }) }}</p>
    <p v-if="p.left" class="dim">{{ t('leftBehind', { body: '@body.' + p.left.body }) }}</p>
    <p v-if="p.died" class="dim">{{ t('died', { n: Math.floor((p.died?.t ?? 0) / 24) + 1, cause: '@cause.' + p.died?.cause }) }}</p>
    <template v-if="p.alive">
      <p class="says"><b>{{ doing(game(), p) }}</b><span>{{ why(p) }}</span></p>
      <p v-for="c in p.conds" :key="c.k" :class="c.sev > 25 ? 'warn' : 'dim'"><Icon :n="c.k" />{{ t('cond.' + c.k) }}: {{ Math.round(c.sev) }}%</p>
      <dl class="meters"><div><dt>{{ t('health') }}</dt><dd><Bar :v="p.health" :bad="p.health < 50" />{{ Math.round(p.health) }}</dd></div><div><dt>{{ t('rest') }}</dt><dd><Bar :v="100 - p.fatigue" :bad="p.fatigue > 80" />{{ Math.round(100 - p.fatigue) }}</dd></div><div><dt>{{ t('mood') }}</dt><dd><Bar :v="p.mood" :bad="p.mood < 36" />{{ Math.round(p.mood) }}</dd></div></dl>
      <template v-if="healers.length"><h3>{{ t('whoTreats') }}</h3><div class="orders"><button v-for="q in healers" :key="q.id" :class="{ on: q.order?.k === 'treat' && q.order.who === p.id }" @click="treat(q.id)"><Icon n="medbay" />{{ q.name }} ({{ t('skill.medicine').toLowerCase() }} {{ num(q.skills.medicine, 1) }})</button></div></template>
      <h3>{{ t('order') }}</h3>
      <div class="orders"><button :class="{ on: p.order?.k === 'sleep' }" @click="send({ k: 'sleep' })"><Icon n="sleep" />{{ t('order.rest') }}</button>
        <button v-for="(o, i) in jobs" :key="i" :class="{ on: same(o) }" @click="send(o)">{{ doing(game(), p, { ...o, why: 'order' }) }}</button>
        <button v-if="p.order" class="stop" @click="send(null)"><Icon n="close" />{{ t('cancelOrder') }}</button></div>
      <h3>{{ t('whyMood') }}</h3><dl class="facts"><div v-for="[k, v] in mood" :key="k"><dt>{{ t('mood.' + k) }}</dt><dd :class="v < 0 ? 'bad' : 'good'">{{ signed(v, 0) }}</dd></div></dl>
      <h3>{{ t('ties') }}</h3><dl class="facts"><div v-for="x in ties" :key="x.q.id"><dt>{{ x.q.name }}</dt><dd :class="{ bad: x.n < -15 }">{{ text(x.n) }}</dd></div></dl>
      <h3>{{ t('skills') }}</h3><dl class="meters"><div v-for="k in SKILLS" :key="k"><dt>{{ t('skill.' + k) }}</dt><dd><Bar :v="p.skills[k] * 10" />{{ num(p.skills[k], 1) }}</dd></div></dl>
      <h3>{{ t('dose') }}</h3><p>{{ t('doseAbout', { n: num(p.dose) }) }}</p><p v-if="p.dose > WORN" class="warn"><Icon n="radiation" />{{ t('doseHigh') }}</p>
      <p>{{ t('shift') }}: <button class="flip" @click="p.shift = p.shift ? 0 : 1; touch()">{{ t('shift.' + p.shift) }}</button></p>
    </template>
  </section>
</template>
