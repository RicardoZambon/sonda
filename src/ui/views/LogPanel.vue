<script setup lang="ts">
import { computed } from 'vue'
import { GOALS, reached } from '../../engine/goals'
import { setPolicy } from '../../engine/game'
import { lessonOf } from '../../engine/skies'
import { STAR } from '../../engine/bodies'
import type { Policy } from '../../engine/types'
import { num, t } from '../i18n'
import { game, touch, ui } from '../store'
import Icon from '../Icon.vue'
import Mark from '../Mark.vue'

const log = computed(() => { void ui.v; return game().log.slice(-70).reverse() })
const FLAGS = ['rations', 'saving', 'autoCall', 'autoEvening', 'autoShelter'] as const
const set = (p: Partial<Policy>) => { setPolicy(game(), p); touch() }
</script>
<template>
  <section class="pad">
    <h2>{{ t('policy') }}</h2>
    <label v-for="k in FLAGS" :key="k" class="tick"><input type="checkbox" :checked="game().policy[k]" @change="set({ [k]: !game().policy[k] })"><span>{{ t('pol.' + k) }}</span></label>
    <label class="tick"><input type="checkbox" :checked="game().policy.craft" @change="set({ craft: !game().policy.craft })"><span>{{ t('pol.craft', { n: game().policy.partsGoal }) }}</span><input type="range" min="5" max="120" step="5" :value="game().policy.partsGoal" :aria-label="t('res.parts')" @input="set({ partsGoal: +($event.target as HTMLInputElement).value })"></label>
    <label class="tick"><input type="checkbox" :checked="game().policy.refine" @change="set({ refine: !game().policy.refine })"><span>{{ t('pol.refine', { n: game().policy.fuelGoal }) }}</span><input type="range" min="10" max="200" step="10" :value="game().policy.fuelGoal" :aria-label="t('res.fuel')" @input="set({ fuelGoal: +($event.target as HTMLInputElement).value })"></label>
    <h2>{{ t('goals') }}</h2><p class="dim">{{ t('goalsFree') }}</p>
    <ol class="goals"><li v-for="(g, i) in GOALS" :key="g.id" :class="{ done: reached(game(), g.id), next: i === game().goal }"><b>{{ t('goal.' + g.id) }}</b><small v-if="reached(game(), g.id)"><Icon n="check" :s="15" /></small><p v-if="i === game().goal">{{ t('goalText.' + g.id) }}</p></li></ol>
    <template v-if="game().sys !== 'sol' || game().pages.length"><h2>{{ t('atlas') }} <Mark k="invented" /></h2><p v-if="!game().pages.length" class="dim">{{ t('atlasNone') }}</p>
      <dl class="facts"><div v-for="p in game().pages" :key="p"><dt>{{ STAR[p].name }}</dt><dd>{{ t('gain.' + lessonOf(p)) }}</dd></div></dl></template>
    <h2>{{ t('journal') }}</h2>
    <ul class="log"><li v-for="(l, i) in log" :key="game().log.length - i" :class="'lv' + l.lv"><small>{{ t('day', { n: num(Math.floor(l.t / 24) + 1) }) }}</small>{{ l.k.startsWith('ev.') ? t(l.k, l.p) : t('log.' + l.k, l.p) }}</li></ul>
  </section>
</template>
