<script setup lang="ts">
import { computed } from 'vue'
import { light, metalsFor, solarOut, SPEC } from '../../engine/game'
import { GOALS } from '../../engine/goals'
import { count, TECH } from '../../engine/modules'
import type { Kind } from '../../engine/types'
import { hints } from '../hints'
import { num, t } from '../i18n'
import { game, ui } from '../store'
import Icon from '../Icon.vue'
import Bar from '../Bar.vue'

/** The module of the next goal comes first. */
const wish = computed(() => { void ui.v; const g = GOALS[game().goal]?.id; return g === 'bay' ? 'probes' : g })
const kinds = computed(() => { void ui.v; const s = game(); return (Object.keys(SPEC) as Kind[]).filter((k) => !SPEC[k].fixed).map((k) => { const p = SPEC[k]; return { k, p, n: count(s, k), locked: s.knowledge < p.know, cost: metalsFor(s, k), metals: s.res.metals < metalsFor(s, k), parts: s.res.parts < p.parts } }).sort((a, b) => Number(b.k === wish.value) - Number(a.k === wish.value) || Number(a.locked) - Number(b.locked)) })
const panel = computed(() => { void ui.v; const s = game(); return solarOut(s, { id: -1, k: 'solar', x: 0, y: 0, cond: 100, fault: null, build: null, on: true, off: false } as unknown as Parameters<typeof solarOut>[1], light(s)) })
const works = computed(() => { void ui.v; return game().mods.filter((m) => m.build) })
</script>
<template>
  <section class="pad">
    <h2>{{ t('tab.build') }}</h2><p class="dim">{{ t('buildHelp') }}</p>
    <p v-for="m in works" :key="m.id" class="here"><Icon n="build" />{{ t('mod.' + m.k) }} <Bar :v="m.build!.done / m.build!.need * 100" /></p>
    <ul class="mods"><li v-for="x in kinds" :key="x.k" :class="{ locked: x.locked }"><button :disabled="x.locked || x.metals || x.parts" :class="{ on: ui.place === x.k }" @click="ui.place = ui.place === x.k ? null : x.k"><Icon :n="x.k" :s="28" />
      <span><b>{{ t('mod.' + x.k) }}<small v-if="x.n"> ×{{ x.n }}</small></b><em>{{ t('about.' + x.k) }}</em><em v-if="x.k === 'solar'" class="next">{{ t('solarNow', { n: num(panel, 1) }) }}</em><em v-if="hints(x.k)" class="next">{{ hints(x.k) }}</em>
        <span v-if="x.locked" class="cost"><Icon n="know" :s="15" />{{ t('needsKnow', { n: x.p.know }) }}</span>
        <span v-else class="cost"><i :class="{ bad: x.metals }"><Icon n="metals" :s="15" />{{ x.p.metals }} {{ t('res.metals').toLowerCase() }}</i><i :class="{ bad: x.parts }"><Icon n="parts" :s="15" />{{ x.p.parts }} {{ t('res.parts').toLowerCase() }}</i><i v-if="x.p.kw"><Icon n="energy" :s="15" />{{ num(x.p.kw, 1) }} kW</i></span></span></button></li></ul>
    <h3>{{ t('know') }}: {{ num(game().knowledge) }}</h3>
    <dl class="facts"><div v-for="(v, k) in TECH" :key="k"><dt>{{ t('tech.' + k) }}</dt><dd><Icon v-if="game().knowledge >= v" n="check" :s="16" /><template v-else>{{ v }}</template></dd></div></dl>
  </section>
</template>
