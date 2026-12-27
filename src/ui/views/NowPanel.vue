<script setup lang="ts">
import { computed } from 'vue'
import { GOALS } from '../../engine/goals'
import { callError, eveningError, helpError } from '../../engine/game'
import { act, call, help, helpDays, look, open, shelter, together } from '../actions'
import { names as join, num, t } from '../i18n'
import { game, list, ui } from '../store'
import Icon from '../Icon.vue'

const names = (ids: number[]) => join(ids.map((i) => game().crew.find((p) => p.id === i)?.name ?? ''))
const goal = computed(() => GOALS[game().goal])
const errs = computed(() => { void ui.v; const s = game(); return { call: callError(s), eve: eveningError(s), help: helpError(s) } })
</script>
<template>
  <section class="now pad">
    <p v-if="ui.halt && !ui.running" class="halt" role="status"><Icon n="pause" />{{ t('halt.' + ui.halt) }}</p>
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
      <small>{{ t('goal') }}</small><b>{{ t('goal.' + goal.id) }}</b><p>{{ t('goalText.' + goal.id) }}</p>
      <button v-if="['moon', 'mars', 'belt', 'jupiter', 'saturn', 'edge', 'star', 'world', 'page', 'light', 'chain', 'harbour', 'atlas', 'probe', 'mine'].includes(goal.id)" @click="ui.tab = 'now'; open('map')">{{ t('openMap') }}</button>
      <button v-else @click="ui.tab = 'now'; open('build')">{{ t('tab.build') }}</button>
    </div>
    <h3>{{ t('together') }}</h3>
    <div class="acts">
      <button :class="{ on: game().shelter }" @click="shelter(!game().shelter)"><Icon n="shelter" />{{ t(game().shelter ? 'act.unshelter' : 'act.shelter') }}</button>
      <button :disabled="!!errs.call" :title="errs.call ? t('err.' + errs.call) : ''" @click="call"><Icon n="call" />{{ t('act.call') }}</button>
      <button :disabled="!!errs.eve" :title="errs.eve ? t('err.' + errs.eve) : ''" @click="together"><Icon n="evening" />{{ t('act.evening') }}</button>
      <button :disabled="!!errs.help" :title="errs.help ? t('err.' + errs.help) : t('helpAbout', { n: helpDays() })" @click="help"><Icon n="help" />{{ t('act.help') }}</button>
    </div>
    <p v-if="game().drone" class="dim">{{ t('drone', { n: Math.ceil((game().drone!.t - game().t) / 24) }) }}</p>
    <p v-else-if="!errs.help" class="dim">{{ t('helpAbout', { n: num(helpDays()) }) }}</p>
  </section>
</template>
