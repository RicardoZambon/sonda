<script setup lang="ts">
import { computed } from 'vue'
import { STAR } from '../../engine/bodies'
import { EDGE } from '../../engine/flight'
import { batteryCapOf, capacity, light, loadOf, reactorKw, solarOut } from '../../engine/game'
import { daysLeft, net } from '../../engine/core'
import { len } from '../../engine/orbits'
import { RES } from '../../engine/types'
import { date, num, short, signed, span, t, upper } from '../i18n'
import { game, run, setSpeed, ui } from '../store'
import { list } from '../store'
import Icon from '../Icon.vue'
import * as sound from '../sound'

const place = computed(() => {
  const s = game(), f = s.flight, name = (d: string) => d === EDGE ? '@edge' : '@body.' + d
  if (!f) return { text: s.at ? t('orbit', { body: name(s.at) }) : t('atEdge', { star: STAR[s.sys].name }), part: 0, left: '' }
  const text = f.kind === 'needle' ? t('stitching', { body: STAR[f.toSys].name }) : t('flying', { body: name(f.dest) })
  return { text, part: f.prog / f.total, left: t('arriveIn', { time: span(f.total - f.prog + (f.delay ?? 0)) }) }
})
const lum = computed(() => light(game()))
type Cell = { k: string; v: number; cap: number; n: number; days: number; lv: number }
const cells = computed<Cell[]>(() => {
  const s = game(), cap = capacity(s), bc = batteryCapOf(s), gap = s.power.supply - s.power.demand
  const lv = (k: string) => Math.max(0, ...list.value.filter((a) => a.k.endsWith('.' + k) || (k === 'energy' && (a.k === 'dark' || a.k === 'drain')) || (k === 'parts' && (a.k === 'noParts' || a.k === 'noMetals')) || (k === 'metals' && a.k === 'noMetals')).map((a) => a.lv))
  const o: Cell[] = [{ k: 'energy', v: s.battery, cap: bc, n: gap, days: gap < 0 ? Math.max(0, s.battery - bc * 0.12) / -gap / 24 : Infinity, lv: lv('energy') }]
  for (const r of RES) if (r !== 'helium' || s.res.helium > 0 || s.knowledge >= 100) o.push({ k: r, v: s.res[r], cap: cap[r], n: s.flowT > 24 ? net(s, r) : 0, days: s.flowT > 24 ? daysLeft(s, r) : Infinity, lv: lv(r) })
  return o
})
const detail = computed(() => {
  const s = game(), k = ui.res; if (!k) return null
  const plus: [string, number][] = [], minus: [string, number][] = []
  if (k === 'energy') {
    const l = light(s); let sun = 0, reactor = 0; const by: Record<string, number> = {}
    for (const m of s.mods) { sun += solarOut(s, m, l); if (m.k === 'reactor' && m.on && !m.fault && !m.build && !m.off) reactor += reactorKw(s) * (0.5 + 0.5 * m.cond / 100); if (m.on) by[m.k] = (by[m.k] ?? 0) + loadOf(s, m, l) }
    if (reactor) plus.push([t('mod.reactor'), reactor])
    if (sun) plus.unshift([t('mod.solar'), sun])
    for (const m in by) if (by[m] > 0.05) minus.push([t('mod.' + m), by[m]])
  } else for (const c in s.flow[k] ?? {}) { const v = s.flow[k][c]; if (Math.abs(v) >= 0.05) (v > 0 ? plus : minus).push([t('cause.flow.' + c), Math.abs(v)]) }
  const by = (a: [string, number], b: [string, number]) => b[1] - a[1]
  return { cell: cells.value.find((c) => c.k === k)!, plus: plus.sort(by), minus: minus.sort(by), unit: k === 'energy' ? 'kW' : '' }
})
const lasts = (c: Cell) => c.n > 0.05 && c.v >= c.cap * 0.995 ? t('isFull') : c.days < 400 ? (c.days < 2 ? t('hoursLeft', { n: Math.max(0, Math.floor(c.days * 24)) }) : t('daysLeft', { n: Math.floor(c.days) })) : c.n > 0.05 ? t('grows') : t('steady')
const val = (c: Cell) => c.k === 'energy' ? Math.round(c.v / c.cap * 100) + '%' : num(c.v)
function go() { sound.wake(); sound.play('tap'); run(!ui.running) }
</script>
<template>
  <header class="top">
    <div class="where">
      <b>{{ place.text }}</b>
      <span>{{ date(game().t) }}, {{ t('day', { n: Math.floor(game().t / 24) + 1 }).toLowerCase() }}. {{ t('sunlight') }}: {{ short(lum * 100) }}%</span>
      <span v-if="place.left" class="route" :title="place.left"><i :style="{ width: place.part * 100 + '%' }" /><em>{{ place.left }}</em></span>
    </div>
    <div class="time">
      <button class="go" :class="{ on: ui.running }" :aria-label="t(ui.running ? 'pause' : 'play')" @click="go"><Icon :n="ui.running ? 'pause' : 'play'" :s="22" /><span>{{ t(ui.running ? 'pause' : 'play') }}</span></button>
      <div class="speeds" role="radiogroup" :aria-label="t('speed')"><button v-for="n in 5" :key="n" role="radio" :aria-checked="ui.speed === n" :class="{ on: ui.speed === n, fill: ui.speed >= n }" :title="t('sp.' + n)" :aria-label="t('sp.' + n)" @click="setSpeed(n)"><i /></button><small>{{ t('sp.' + ui.speed) }}</small></div>
    </div>
    <button class="menu" :aria-label="t('options')" @click="ui.modal = 'menu'"><Icon n="menu" :s="24" /></button>
  </header>
  <div class="stocks" :class="{ many: cells.length > 8 }">
    <button v-for="c in cells" :key="c.k" class="stock" :class="['lv' + c.lv, { on: ui.res === c.k }]" :aria-expanded="ui.res === c.k" :aria-label="`${t('res.' + c.k)}: ${val(c)}, ${lasts(c)}`" @click="ui.res = ui.res === c.k ? null : c.k">
      <Icon :n="c.lv > 1 ? 'alert' : c.k" :s="18" /><span class="nm">{{ t('res.' + c.k) }}</span><b>{{ val(c) }}</b><small>{{ lasts(c) }}</small>
      <i class="lvl"><i :style="{ width: Math.min(100, c.v / c.cap * 100) + '%' }" /></i>
    </button>
    <section v-if="detail" class="flow" role="dialog" :aria-label="t('res.' + ui.res)">
      <h2><Icon :n="ui.res!" />{{ t('res.' + ui.res) }}<button :aria-label="t('close')" @click="ui.res = null"><Icon n="close" /></button></h2>
      <p><b>{{ num(detail.cell.v) }}</b> {{ ui.res === 'energy' ? 'kWh' : t('unit.' + ui.res) }}. {{ t('cap', { n: num(detail.cell.cap) }) }}. <template v-if="detail.cell.days < 400">{{ upper(t('lasts', { n: detail.cell.days < 10 ? num(detail.cell.days, 1) : Math.floor(detail.cell.days) })) }}.</template></p>
      <p :class="{ bad: detail.cell.n < -0.05 }">{{ detail.unit ? signed(detail.cell.n) + ' kW' : t('perDay', { n: signed(detail.cell.n) }) }}</p>
      <div class="two"><div><h3>{{ t('sources') }}</h3><dl><div v-for="[a, b] in detail.plus" :key="a"><dt>{{ a }}</dt><dd>+{{ num(b, 1) }}</dd></div></dl><p v-if="!detail.plus.length" class="dim">{{ t('none') }}</p></div>
      <div><h3>{{ t('uses') }}</h3><dl><div v-for="[a, b] in detail.minus" :key="a"><dt>{{ a }}</dt><dd>−{{ num(b, 1) }}</dd></div></dl><p v-if="!detail.minus.length" class="dim">{{ t('none') }}</p></div></div>
      <p class="dim">{{ lum && len(game().pos) ? t('au', { n: num(len(game().pos), 2) }) + '.' : '' }}</p>
    </section>
  </div>
</template>
