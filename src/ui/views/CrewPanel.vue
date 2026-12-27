<script setup lang="ts">
import { computed } from 'vue'
import { alive } from '../../engine/core'
import { setDuty } from '../../engine/game'
import { DUTIES, type Duty, type Person } from '../../engine/types'
import { num, t } from '../i18n'
import { game, touch, ui } from '../store'
import { doing } from '../person'
import Bar from '../Bar.vue'
import Face from '../Face.vue'
import Icon from '../Icon.vue'
import * as sound from '../sound'

const crew = computed(() => { void ui.v; return alive(game()) }), gone = computed(() => { void ui.v; return game().crew.filter((p) => p.died) }), left = computed(() => { void ui.v; return game().crew.filter((p) => p.left) })
function cycle(p: Person, d: Duty) { setDuty(game(), p.id, d, p.duty[d] + 1); sound.play('tap'); touch() }
const ICON: Record<Duty, string> = { repair: 'parts', build: 'build', grow: 'greenhouse', care: 'medbay', fly: 'bridge', study: 'lab', outside: 'airlock' }
</script>
<template>
  <section class="pad">
    <h2>{{ t('people') }}</h2>
    <ul class="crew"><li v-for="p in crew" :key="p.id"><button @click="ui.person = p.id"><Face :look="p.look" /><span><b>{{ p.name }}</b> <small>{{ p.talent ? t('talent.' + p.talent) : t('job.' + p.job) }}</small><em>{{ doing(game(), p) }}</em></span>
      <span class="mini"><Bar :v="p.health" :bad="p.health < 50" :label="t('health')" /><Bar :v="100 - p.fatigue" :bad="p.fatigue > 80" :label="t('rest')" /><Bar :v="p.mood" :bad="p.mood < 36" :label="t('mood')" /></span></button></li></ul>
    <p class="legend"><span>{{ t('health') }}</span><span>{{ t('rest') }}</span><span>{{ t('mood') }}</span></p>
    <h3>{{ t('duties') }}</h3><p class="dim">{{ t('dutiesHelp') }}</p>
    <table class="duty"><thead><tr><th></th><th v-for="d in DUTIES" :key="d" :title="t('duty.' + d) + ': ' + t('dutyAbout.' + d)"><Icon :n="ICON[d]" :s="18" /><span>{{ t('dutyShort.' + d) }}</span></th></tr></thead>
      <tbody><tr v-for="p in crew" :key="p.id"><th>{{ p.name }}</th><td v-for="d in DUTIES" :key="d"><button :class="'p' + p.duty[d]" :aria-label="`${p.name}, ${t('duty.' + d)}: ${t('prio.' + p.duty[d])}`" :title="t('prio.' + p.duty[d])" @click="cycle(p, d)"><i v-for="n in 3" :key="n" :class="{ f: p.duty[d] >= n }" /></button></td></tr></tbody></table>
    <h3>{{ t('customTitle') }}</h3><p>{{ t('custom.' + (game().custom ?? 'none')) }}. <template v-if="game().custom">{{ t('customAbout.' + game().custom) }}</template></p>
    <template v-if="left.length"><h3>{{ t('harbour') }}</h3><p v-for="p in left" :key="p.id" class="dim"><b>{{ p.name }}</b>. {{ t('leftBehind', { body: '@body.' + p.left!.body }) }}</p></template>
    <template v-if="gone.length"><h3>{{ t('statLost') }}</h3><p v-for="p in gone" :key="p.id" class="dim"><b>{{ p.name }}</b>. {{ t('died', { n: num(Math.floor((p.died?.t ?? 0) / 24) + 1), cause: '@cause.' + p.died?.cause }) }}</p></template>
  </section>
</template>
