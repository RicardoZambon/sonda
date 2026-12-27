<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { Level } from '../../engine/types'
import { newGame } from '../../engine/game'
import { drawShip, drawSky, type Actor, CH, CW } from '../art/ship'
import { date, lang, t } from '../i18n'
import { loadFrom, loadText, readSlots, start, told, ui } from '../store'
import * as sound from '../sound'

const level = ref<Level>('normal'), name = ref('Andorinha'), canvas = ref<HTMLCanvasElement>(), file = ref<HTMLInputElement>()
const slots = readSlots().filter((x) => x.err || x.s && !x.s.over)
const demo = newGame(7, 'calm'); let raf = 0
const actors = new Map<number, Actor>()
function draw(now: number) {
  raf = requestAnimationFrame(draw); const el = canvas.value; if (!el) return
  const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(2, devicePixelRatio || 1)
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr) }
  const xs = demo.mods.map((m) => m.x), ys = demo.mods.map((m) => m.y), x0 = Math.min(...xs) * CW - 60, x1 = (Math.max(...xs) + 1) * CW + 70, y0 = Math.min(...ys) * CH, y1 = (Math.max(...ys) + 1) * CH
  const wide = w > 820, room = wide ? w - 460 : w, k = Math.min(1.5, room / (x1 - x0), h * 0.6 / (y1 - y0)), mx = wide ? 460 + room / 2 : w / 2, my = wide ? h / 2 : Math.min(h * 0.2, 170)
  if (!actors.size) demo.crew.forEach((p, i) => { const m = demo.mods.filter((m) => ['bridge', 'common', 'greenhouse', 'workshop', 'quarters'].includes(m.k))[i % 5]; actors.set(p.id, { x: m.x * CW + 55, y: m.y * CH + 70, path: [], at: m.id, dir: i % 2 ? 1 : -1, moving: false, out: false }) })
  const c = el.getContext('2d')!, v = { w, h, k, ox: mx - (x0 + x1) / 2 * k, oy: my - (y0 + y1) / 2 * k + (ui.calm ? 0 : Math.sin(now / 1600) * 4), t: now / 1000, calm: ui.calm, mod: null, person: null, hover: null, place: null, dpr, nobody: '', names: {} }
  c.setTransform(dpr, 0, 0, dpr, 0, 0); drawSky(c, demo, v); drawShip(c, demo, v, actors)
}
onMounted(() => { raf = requestAnimationFrame(draw) }); onBeforeUnmount(() => cancelAnimationFrame(raf))
async function read(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) told(loadText(await f.text())); if (file.value) file.value.value = '' }
function go() { sound.wake(); start(level.value, name.value) }
</script>
<template>
  <main class="start">
    <canvas ref="canvas" aria-hidden="true" />
    <div class="card">
      <h1>{{ t('title') }}</h1><p class="lead">{{ t('tagline') }}</p>
      <div v-if="slots.length" class="slots"><template v-for="x in slots" :key="x.id"><button v-if="x.s" @click="sound.wake(); told(loadFrom(x.id))"><b>{{ t('cont') }}: {{ x.s.ship }}</b><small>{{ x.id === 'auto' ? t('autosave') : t('slot', { n: x.id }) }}, {{ date(x.s.t) }}<template v-if="x.old">. {{ t('saveOld') }}</template></small></button><p v-else class="dim">{{ x.id === 'auto' ? t('autosave') : t('slot', { n: x.id }) }}. {{ t('saveBad', { why: '@load.' + x.err }) }}</p></template></div>
      <form @submit.prevent="go">
        <h2>{{ t('new') }}</h2>
        <label class="field">{{ t('shipName') }}<input v-model="name" maxlength="22"></label>
        <fieldset><legend>{{ t('level') }}</legend><label v-for="l in (['calm', 'normal', 'hard'] as Level[])" :key="l" class="lvl-pick" :class="{ on: level === l }"><input v-model="level" type="radio" :value="l"><span><b>{{ t('level.' + l) }}</b><small>{{ t('levelAbout.' + l) }}</small></span></label></fieldset>
        <button class="main">{{ t('start') }}</button>
      </form>
      <p class="foot"><button @click="lang = lang ? 0 : 1">{{ lang ? 'Português' : 'English' }}</button><button @click="file!.click()">{{ t('importFile') }}</button><button @click="ui.modal = 'codex'">{{ t('codex') }}</button><input ref="file" type="file" accept=".json,application/json" hidden @change="read"></p>
    </div>
  </main>
</template>
