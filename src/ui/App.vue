<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Mode } from '../engine/types'
import { open } from './actions'
import { t } from './i18n'
import { blocked, list, playing, run, setSpeed, ui, type Tab } from './store'
import Icon from './Icon.vue'
import BuildPanel from './views/BuildPanel.vue'
import CrewPanel from './views/CrewPanel.vue'
import DestPanel from './views/DestPanel.vue'
import LogPanel from './views/LogPanel.vue'
import MapView from './views/MapView.vue'
import Modals from './views/Modals.vue'
import ModPanel from './views/ModPanel.vue'
import NowPanel from './views/NowPanel.vue'
import PersonPanel from './views/PersonPanel.vue'
import ShipView from './views/ShipView.vue'
import StartView from './views/StartView.vue'
import TopBar from './views/TopBar.vue'

const mode = ref<Mode>('normal'), TABS: [Tab, string][] = [['now', 'ship'], ['crew', 'crew'], ['build', 'build'], ['map', 'map'], ['log', 'log']]
const right = ref<HTMLElement>()
// A new panel starts at its top.
watch(() => [ui.tab, ui.mod, ui.person, ui.body, ui.star, ui.stars], async () => { await nextTick(); if (right.value) right.value.scrollTop = 0 })
function key(e: KeyboardEvent) {
  if (!playing.value || e.ctrlKey || e.metaKey || e.altKey) return
  const el = e.target as HTMLElement
  if (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'text') return
  if (e.key === 'Escape') { if (ui.modal === 'menu' || ui.modal === 'codex' || ui.modal === 'welcome') ui.modal = null; else if (ui.res) ui.res = null; else if (ui.place) ui.place = null; else if (ui.mod !== null || ui.person !== null) ui.mod = ui.person = null; else if (ui.body || ui.star) ui.body = ui.star = null; else ui.tab = 'now'; return }
  if (blocked()) return
  const k = e.key.toLowerCase()
  if (k === ' ') { e.preventDefault(); if (el.tagName === 'BUTTON') el.blur(); run(!ui.running) }
  else if (k >= '1' && k <= '5') setSpeed(+k)
  else { const to = ({ t: 'crew', c: 'build', m: 'map', d: 'log' } as Record<string, Tab>)[k]; if (to) open(to) }
}
onMounted(() => addEventListener('keydown', key)); onBeforeUnmount(() => removeEventListener('keydown', key))
</script>
<template>
  <StartView v-if="!playing" />
  <div v-else class="game" :class="['tab-' + ui.tab, { side: ui.tab !== 'now' || ui.mod !== null || ui.person !== null, pick: ui.mod !== null || ui.person !== null, placing: ui.place }]">
    <TopBar />
    <nav class="tabs" role="tablist"><button v-for="[k, i] in TABS" :key="k" role="tab" :aria-selected="ui.tab === k" :class="[{ on: ui.tab === k }, 't-' + k]" @click="k === 'now' ? (ui.tab = 'now', ui.mod = ui.person = null) : open(k)"><Icon :n="i" /><span>{{ t(k === 'now' ? 'tab.ship' : 'tab.' + k) }}</span><i v-if="k === 'now' && list.some((a) => a.lv > 1)" class="dot">{{ list.filter((a) => a.lv > 1).length }}</i></button></nav>
    <aside class="left"><NowPanel /></aside>
    <main class="view"><MapView v-if="ui.tab === 'map' && ui.mod === null && ui.person === null" :mode="mode" /><ShipView v-else /></main>
    <aside ref="right" class="right">
      <PersonPanel v-if="ui.person !== null" /><ModPanel v-else-if="ui.mod !== null" />
      <CrewPanel v-else-if="ui.tab === 'crew'" /><BuildPanel v-else-if="ui.tab === 'build'" /><DestPanel v-else-if="ui.tab === 'map'" v-model="mode" /><LogPanel v-else-if="ui.tab === 'log'" />
    </aside>
  </div>
  <Modals />
  <p v-if="ui.toast" class="toast" role="status">{{ ui.toast }}</p>
</template>
