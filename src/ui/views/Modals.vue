<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { EVENT, eventParams } from '../../engine/events'
import { answer, canGo } from '../event'
import { price } from '../effects'
import { alive } from '../../engine/core'
import { BODIES } from '../../engine/bodies'
import { bodyName, date, has, km, lang, num, t } from '../i18n'
import { exportText, game, leave, loadFrom, loadText, playing, readSlots, resume, saveTo, toast, told, touch, ui } from '../store'
import { open } from '../actions'
import Icon from '../Icon.vue'
import Mark from '../Mark.vue'

const ev = computed(() => { void ui.v; return playing.value && !ui.result ? game().event : null }), over = computed(() => { void ui.v; return playing.value ? game().over : null })
const costs = computed(() => { const e = ev.value; return e ? Object.fromEntries(EVENT[e.id].choices.map((c) => [c.k, canGo(c.k) ? price(game(), c.k) : ''])) : {} })
/** The price stands beside the choice, so the text need not repeat it. */
const bare = (x: string, k: string) => costs.value[k] ? x.replace(/ \((\d+) (?!days|dias)[^)]*\)/, '') : x
const params = computed(() => ev.value ? eventParams(game(), ev.value) : {})
const kind = computed(() => ui.modal ?? (ui.result ? 'result' : ev.value ? 'event' : over.value ? 'over' : null))
const box = ref<HTMLElement>(), file = ref<HTMLInputElement>()
watch(kind, async (k) => { if (k) { await nextTick(); box.value?.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true }) } }, { immediate: true })
const slots = computed(() => { void ui.v; return ui.modal === 'menu' ? readSlots() : [] })
const stats = computed(() => { const s = game(); return [[t('statCrew'), num(alive(s).length)], [t('statRescued'), num(s.stats.rescued)], [t('statLost'), num(s.stats.lost)], [t('statFixed'), num(s.stats.fixed)], [t('statKm'), km(s.stats.km) + t('kmUnit')], [t('statWorlds'), num(s.visited.length)]] })
const years = computed(() => num(game().t / 8766, 1))
const facts = Object.values(BODIES).filter((b) => b.sys === 'sol' && has('fact.' + b.id))
function download() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportText()], { type: 'application/json' })); a.download = `sonda-${Math.floor(game().t / 24)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
async function read(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) told(loadText(await f.text())); if (file.value) file.value.value = '' }
function goOn() { ui.result = null; touch(); resume() }
function save(id: string) { toast(t(saveTo(id) ? 'saved' : 'loadFail')); touch() }
</script>
<template>
  <div v-if="kind" class="veil" @click.self="['menu', 'codex'].includes(kind) && (ui.modal = null)">
    <section ref="box" class="modal" :class="kind" role="dialog" aria-modal="true">
      <template v-if="kind === 'event'">
        <h2>{{ t(`ev.${ev!.id}.t`, params) }}</h2><p>{{ t(`ev.${ev!.id}.b`, params) }}</p>
        <div class="choices"><button v-for="c in EVENT[ev!.id].choices" :key="c.k" :disabled="!canGo(c.k)" @click="answer(c.k)">{{ bare(t(`ev.${ev!.id}.${c.k}`, params), c.k) }}<small v-if="!canGo(c.k)">{{ t('notNow') }}</small><small v-else-if="costs[c.k]">{{ t('uses1', { list: costs[c.k] }) }}</small></button></div>
      </template>
      <template v-else-if="kind === 'result'"><p class="big">{{ t(ui.result!.k, ui.result!.p) }}</p><p v-if="ui.result!.fx?.length" class="fx"><span v-for="x in ui.result!.fx" :key="x">{{ x }}</span></p><button class="main" @click="goOn">{{ t('goOn') }}</button></template>
      <template v-else-if="kind === 'welcome'"><h2>{{ t('welcome') }}</h2><p>{{ t('welcomeB') }}</p><button class="main" @click="ui.modal = null; ui.tab = 'now'; open('map')">{{ t('openMap') }}</button><button @click="ui.modal = null">{{ t('close') }}</button></template>
      <template v-else-if="kind === 'won'"><h2>{{ t('wonT') }}</h2><p>{{ t('wonB', { ship: game().ship, body: '@body.' + game().at, years }) }}</p><dl class="facts"><div v-for="[a, b] in stats" :key="a"><dt>{{ a }}</dt><dd>{{ b }}</dd></div></dl><button class="main" @click="ui.modal = null">{{ t('wonGo') }}</button></template>
      <template v-else-if="kind === 'won2'"><h2>{{ t('won2T') }}</h2><p>{{ t('won2B', { ship: game().ship, body: '@body.' + game().harbour!.body, years }) }}</p><dl class="facts"><div v-for="[a, b] in stats" :key="a"><dt>{{ a }}</dt><dd>{{ b }}</dd></div></dl><button class="main" @click="ui.modal = null">{{ t('wonGo') }}</button></template>
      <template v-else-if="kind === 'over'"><h2>{{ t('overT') }}</h2><p>{{ t('overB', { ship: game().ship, years, km: km(game().stats.km), cause: '@cause.' + over!.cause }) }}</p><h3>{{ t('overHint') }}</h3><p>{{ t('hint.' + over!.cause) }}</p><dl class="facts"><div v-for="[a, b] in stats" :key="a"><dt>{{ a }}</dt><dd>{{ b }}</dd></div></dl><button class="main" @click="leave()">{{ t('new') }}</button></template>
      <template v-else-if="kind === 'menu'">
        <h2>{{ t('options') }}<button class="x" :aria-label="t('close')" @click="ui.modal = null"><Icon n="close" /></button></h2>
        <h3>{{ t('saves') }}</h3>
        <ul class="saves"><li v-for="x in slots" :key="x.id"><span><b>{{ x.id === 'auto' ? t('autosave') : t('slot', { n: x.id }) }}</b><small>{{ x.s ? `${x.s.ship}, ${date(x.s.t)}` : x.err ? t('saveBad', { why: '@load.' + x.err }) : t('emptySlot') }}<template v-if="x.old">. {{ t('saveOld') }}</template></small></span><button v-if="x.id !== 'auto'" :disabled="!!game().over" @click="save(x.id)">{{ t('save') }}</button><button :disabled="!x.s" @click="told(loadFrom(x.id))">{{ t('load') }}</button></li></ul>
        <p class="acts"><button @click="download">{{ t('exportFile') }}</button><button @click="file!.click()">{{ t('importFile') }}</button><input ref="file" type="file" accept=".json,application/json" hidden @change="read"></p>
        <h3>{{ t('options') }}</h3>
        <label class="tick"><input v-model="ui.sound" type="checkbox"><span>{{ t('sound') }}</span></label><label class="tick"><input v-model="ui.calm" type="checkbox"><span>{{ t('motion') }}</span></label>
        <p class="acts"><button @click="lang = lang ? 0 : 1">{{ lang ? 'Português' : 'English' }}</button><button @click="ui.modal = 'codex'">{{ t('codex') }}</button><button @click="leave()">{{ t('quit') }}</button></p>
        <h3>{{ t('keys') }}</h3><p class="dim">{{ t('keysText') }}</p>
      </template>
      <template v-else-if="kind === 'codex'">
        <h2>{{ t('codex') }}<button class="x" :aria-label="t('close')" @click="ui.modal = null"><Icon n="close" /></button></h2>
        <p>{{ t('codexIntro') }}</p><p><Mark k="known" /> {{ t('codexReal') }}</p><p><Mark k="estimated" /> {{ t('codexGuess') }}</p><p><Mark k="invented" /> {{ t('codexMade') }}</p>
        <details v-for="b in facts" :key="b.id"><summary><i :style="{ background: b.color }" />{{ bodyName(b.id) }}<small v-if="playing && game().visited.includes(b.id)">{{ t('visited') }}</small></summary><p>{{ t('fact.' + b.id) }}</p></details>
        <p class="dim">{{ t('codexSources') }}</p>
      </template>
    </section>
  </div>
</template>
