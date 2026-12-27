<script setup lang="ts">
import { computed } from 'vue'
import { bodiesOf, BODIES, landingCost, SKY, STAR, STARS } from '../../engine/bodies'
import { alive, daysLeft } from '../../engine/core'
import { EDGE, needleHours, plan, starDistance } from '../../engine/flight'
import { ambient, demandAt, depart, jump, jumpError, launchProbe, MINE_CERT, PROBE, probeTime, setMining, siteRange, sitesOf, supplyAt } from '../../engine/game'
import { askHarbour, HARBOUR, harbourError, LIGHT, lightError, startLight } from '../../engine/game'
import { closeStar } from '../../engine/crew'
import { chain, jumpCost, knows, lessonOf, PAGE_HOURS } from '../../engine/skies'
import { len, needleEdge, posAU, sub } from '../../engine/orbits'
import { NEEDLE_KWH, ready } from '../../engine/modules'
import { jd } from '../../engine/flight'
import type { Mode, State } from '../../engine/types'
import { bodyName, has, names, num, short, span, t, upper } from '../i18n'
import { game, run, toast, touch, ui } from '../store'
import Icon from '../Icon.vue'
import Mark from '../Mark.vue'

const mode = defineModel<Mode>({ required: true })
const day = computed(() => Math.floor(game().t / 24) + (game().at ?? '') + (game().flight?.dest ?? '') + game().sys)
const GROUPS = ['inner', 'near', 'mars', 'belt', 'jupiter', 'saturn', 'uranus', 'neptune', 'edge']
const places = computed(() => { void day.value; const s = game(); return bodiesOf(s.sys).slice().sort((a, b) => s.sys === 'sol' ? GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) : a.a - b.a).map((b) => { const p = plan(s, b.id, 'normal'); return { b, hours: p?.hours ?? 0, light: STAR[s.sys].lum / len(posAU(b.id, jd(s))) ** 2 } }) })
const body = computed(() => ui.body && ui.body !== EDGE ? BODIES[ui.body] : null)
const plans = computed(() => { void ui.v; const s = game(); if (!ui.body || s.flight?.kind === 'needle') return []; const l = (['eco', 'normal', 'fast'] as Mode[]).map((m) => plan(s, ui.body!, m)).filter((p) => !!p); if (l.length && l[0].fuel > s.res.fuel) { const d = plan(s, ui.body, 'drift'); if (d) l.push(d) } return l })
const chosen = computed(() => plans.value.find((p) => p.mode === mode.value) ?? plans.value[1] ?? null)
/** Inside a stitch there is no light. After it a long way to the first world follows, so the check asks for a reserve. */
const dark = computed(() => { void ui.v; const s = game(), d = star.value ? needleHours(starDistance(s.sys, star.value.id)) / 24 + 200 : 0; return { a: supplyAt(s, 0), b: demandAt(s, 0), bad: lacking(s, d) } })
const waterDays = (s: State) => daysLeft(s, 'water') * (1 + s.res.ice * 100 / Math.max(1, s.res.water))
const lacking = (s: State, d: number) => { const bad: string[] = [], water = waterDays(s); if (water < d * 1.1) bad.push(t('res.water')); if (daysLeft(s, 'food') < d * 1.1) bad.push(t('res.food')); if (daysLeft(s, 'oxygen') < d) bad.push(t('res.oxygen')); return bad }
const forecast = computed(() => {
  const s = game(), p = chosen.value; if (!p) return null
  const d = p.hours / 24, n = alive(s).length
  const bad = lacking(s, d)
  // A place without ice is a trap when the water does not last for the way onward.
  const after = waterDays(s) - d, dry = after < 300 && !(body.value && sitesOf(s, body.value.id).some((x) => x.k === 'ice' && x.left > 10)) ? Math.max(0, Math.floor(after)) : null
  return { bad, dry, a: supplyAt(s, p.light), b: demandAt(s, p.light), n }
})
const sites = computed(() => { void ui.v; const s = game(); return body.value ? sitesOf(s, body.value.id).map((x, i) => ({ ...x, i, range: siteRange(s, body.value!.id, i), mark: body.value!.sites[i].mark })) : [] })
const probe = computed(() => { void ui.v; return game().probes.find((p) => p.target === ui.body) })
const dist = computed(() => { void ui.v; const s = game(); return body.value && body.value.sys === s.sys && body.value.id !== s.at ? len(sub(s.pos, posAU(body.value.id, jd(s)))) : 0 })
const star = computed(() => ui.star ? STAR[ui.star] : null)
const near = computed(() => { void ui.v; const s = game(); return STARS.filter((x) => x.id !== s.sys).map((x) => ({ x, d: starDistance(s.sys, x.id) })).sort((a, b) => a.d - b.d) })
function go() { const s = game(), e = depart(s, ui.body!, chosen.value!.mode); if (e) { toast(t('err.' + e)); return } ui.body = null; ui.tab = 'now'; touch(); run(true) }
function send() { const e = launchProbe(game(), ui.body!); if (e) toast(t('err.' + e)); touch() }
function dig(i: number) { const s = game(), was = s.mining, e = setMining(s, s.mining === i ? null : i); if (e) toast(t('err.' + e)); else if (was !== null && was !== i) toast(t('oneDig')); touch() }
function stitch() { const e = jump(game(), ui.star!); if (e) { toast(t('err.' + e)); return } ui.tab = 'now'; touch(); run(true) }
/** The star outside, as a place to work on: its page, its lighthouse and a second village. */
const here = computed(() => { void ui.v; const s = game(); return { page: s.pages.includes(s.sys), part: Math.min(99, Math.floor((s.survey[s.sys] ?? 0) / PAGE_HOURS * 100)), k: lessonOf(s.sys), light: lightError(s), harbour: harbourError(s), chain: chain(s), lit: s.lights.includes(s.sys) } })
const said = (e: string | null) => { if (e) toast(t('err.' + e)); touch() }
const charge = computed(() => { void ui.v; const m = game().mods.find((m) => m.k === 'needle' && !m.build); return m ? m.charge / NEEDLE_KWH : null })
const probeErr = computed(() => { void ui.v; const s = game(); return !ready(s, 'probes').length ? s.policy.saving && s.mods.some((m) => m.k === 'probes' && !m.build) ? 'baySaving' : 'noBay' : s.res.parts < PROBE.parts ? 'noParts' : s.res.fuel < PROBE.fuel ? 'noFuel' : null })
const SKYICON: Record<string, string> = { flare: 'radiation', dust: 'alert', quiet: 'check', poor: 'metals', rich: 'metals', bright: 'sun', dead: 'energy', plain: 'check' }
const lightText = (l: number) => short(l * 100) + '%'
</script>
<template>
  <!-- Stars -->
  <template v-if="ui.stars">
    <section v-if="star" class="pad">
      <button class="back" @click="ui.star = null">{{ t('back') }}</button>
      <h2>{{ star.name }} <Mark k="known" /></h2>
      <dl class="facts">
        <div><dt>{{ t('distance') }}</dt><dd>{{ t('ly', { n: num(starDistance(game().sys, star.id), 2) }) }}</dd></div>
        <div><dt>{{ t('starType') }}</dt><dd>{{ star.type }}</dd></div>
        <div><dt>{{ t('bright') }}</dt><dd>{{ t('ofSun', { n: short(star.lum) }) }}</dd></div>
      </dl>
      <p v-if="has('fact.s.' + star.id)">{{ t('fact.s.' + star.id) }}</p>
      <template v-if="star.id !== 'sol'"><h3>{{ t('hereIs') }}</h3><ul class="check"><li v-for="k in SKY[star.id] ?? ['plain']" :key="k"><Icon :n="SKYICON[k]" />{{ t('sky.' + k) }}</li></ul><p class="dim">{{ t('skyMark') }}</p>
        <p v-if="game().pages.includes(star.id)" class="here"><Icon n="check" />{{ t('pageDone', { gain: '@gain.' + lessonOf(star.id) }) }}</p><p v-else-if="knows(game(), lessonOf(star.id))">{{ t('pageHad') }}</p><p v-else>{{ t('pageWill', { gain: '@gain.' + lessonOf(star.id) }) }}</p>
        <p v-if="game().lights.includes(star.id)" class="here"><Icon n="sun" />{{ chain(game(), star.id) === null ? t('lightLone') : t('lightOn', { n: num(chain(game(), star.id)!, 1) }) }}</p></template>
      <template v-if="star.id !== 'sol'">
        <h3>{{ t('worlds') }}</h3>
        <p v-if="!star.planets.length" class="dim">{{ t('noWorlds') }}</p>
        <ul v-else class="rows"><li v-for="p in star.planets" :key="p.n"><b>{{ p.n }}</b><span>{{ short(p.a) }} {{ t('auUnit') }}</span><span>{{ p.rad ? t('earths', { n: num(p.rad, 1) }) : '' }}</span><span>{{ t('lightThere') }}: {{ lightText(star.lum / p.a ** 2) }}</span></li></ul>
      </template>
      <template v-if="star.id !== game().sys">
        <p class="cost"><Icon n="needle" />{{ t('stitchCost', { h: jumpCost(game(), star.id), d: Math.round(needleHours(starDistance(game().sys, star.id)) / 24) }) }}</p>
        <ul class="check"><li :class="dark.a < dark.b ? 'bad' : 'good'"><Icon n="energy" />{{ t('powerIn', { a: Math.round(dark.a), b: Math.round(dark.b) }) }}<template v-if="dark.a < dark.b"> {{ t('powerInBad') }}</template></li>
          <li :class="dark.bad.length ? 'bad' : 'good'"><Icon :n="dark.bad.length ? 'alert' : 'check'" />{{ dark.bad.length ? t('supBad', { list: names(dark.bad) }) : t('supOk') }}</li></ul>
        <button class="main" :disabled="!!jumpError(game(), star.id)" @click="stitch">{{ t('stitch') }}</button>
        <p v-if="jumpError(game(), star.id)" class="warn"><Icon n="alert" />{{ t('err.' + jumpError(game(), star.id)) }}<template v-if="charge !== null && charge < 1"> {{ num(charge * 100) }}%</template></p>
        <p class="dim">{{ t('needleTruth') }}</p>
      </template>
    </section>
    <section v-else class="pad"><h2>{{ t('mapStars') }}</h2>
      <ul class="picks"><li v-for="n in near" :key="n.x.id"><button @click="ui.star = n.x.id"><b>{{ n.x.name }}</b><span>{{ t('ly', { n: num(n.d, 1) }) }}</span><small><template v-if="game().pages.includes(n.x.id)">{{ t('atlas') }} ✓ </template><template v-if="game().lights.includes(n.x.id)">{{ t('light') }} ✓ </template>{{ n.x.type }}<template v-if="n.x.planets.length">, {{ t('worlds').toLowerCase() }}: {{ n.x.planets.length }}</template></small></button></li></ul>
    </section>
  </template>
  <!-- One place -->
  <section v-else-if="ui.body" class="pad">
    <button class="back" @click="ui.body = null">{{ t('back') }}</button>
    <h2 v-if="body">{{ bodyName(body.id) }} <Mark :k="body.mark" /></h2>
    <h2 v-else>{{ upper(t('edge')) }}</h2>
    <p v-if="ui.body === game().at" class="here"><Icon n="check" />{{ t('hereNow') }}</p>
    <p v-if="!body">{{ t('edgeAbout') }}</p>
    <p v-if="body && ambient({ ...game(), at: body.id, flight: null }) > 0.5" class="warn"><Icon n="radiation" />{{ t('radWarn', { n: num(body.rad, 1) }) }} {{ t('radAbout') }}</p>
    <template v-if="plans.length && ui.body !== game().at">
      <div class="modes" role="radiogroup">
        <button v-for="p in plans" :key="p.mode" role="radio" :aria-checked="chosen?.mode === p.mode" :class="{ on: chosen?.mode === p.mode }" :disabled="p.fuel > game().res.fuel" @click="mode = p.mode"><b>{{ t('mode.' + p.mode) }}</b><span>{{ span(p.hours) }}</span><small :class="{ bad: p.fuel > game().res.fuel }">{{ num(p.fuel, 1) }} {{ t('fuelCost') }}</small></button>
      </div>
      <template v-if="chosen && forecast">
        <ul class="check">
          <li :class="forecast.bad.length ? 'bad' : 'good'"><Icon :n="forecast.bad.length ? 'alert' : 'check'" />{{ forecast.bad.length ? t('supBad', { list: names(forecast.bad) }) : t('supOk') }}</li>
          <li v-if="forecast.dry !== null" class="bad"><Icon n="water" />{{ t('dryThere', { n: forecast.dry }) }}</li>
          <li :class="forecast.a < forecast.b ? 'bad' : 'good'"><Icon n="energy" />{{ t('powerThere', { a: Math.round(forecast.a), b: Math.round(forecast.b) }) }}. {{ t('lightArrive') }}: {{ lightText(chosen.light) }}. <template v-if="forecast.a < forecast.b">{{ t('powerThereBad') }}</template></li>
          <li v-if="chosen.push" class="good"><Icon n="drive" />{{ t('pushOn') }}</li>
          <li v-if="STAR[game().sys].lum / chosen.minSun ** 2 > 4 && chosen.minSun < len(game().pos) * 0.8" class="bad"><Icon n="sun" />{{ t('nearSun', { n: num(chosen.minSun, 2) }) }}</li>
        </ul>
        <button class="main" :disabled="chosen.fuel > game().res.fuel" @click="go">{{ t(game().flight ? 'redirect' : 'depart') }}</button>
      </template>
    </template>
    <template v-if="body">
      <h3>{{ t('deposits') }}</h3>
      <p v-if="!sites.length" class="dim">{{ t('noDeposits') }}</p>
      <ul v-else class="sites">
        <li v-for="x in sites" :key="x.i"><Icon :n="x.k" /><div><b>{{ t('res.' + x.k) }}</b> <Mark :k="x.mark" site />
          <p>{{ x.left <= 0 ? t('err.empty') : x.cert < 0.35 ? t('unknownAmount') : t('amountIs', { a: x.range[0], b: x.range[1] }) }}<small>{{ t('certainty', { n: Math.round(x.cert * 100) }) }}</small></p></div>
          <button v-if="ui.body === game().at && x.left > 0" :class="{ on: game().mining === x.i }" :disabled="x.cert < MINE_CERT" @click="dig(x.i)">{{ t(game().mining === x.i ? 'stop' : 'mine') }}</button></li>
      </ul>
      <p v-if="ui.body === game().at && sites.some((x) => x.cert < MINE_CERT)" class="dim">{{ t('certNeed', { n: MINE_CERT * 100 }) }}</p>
      <p v-if="sites.some((x) => x.mark === 'invented')" class="dim">{{ t('madeSite') }}</p>
      <p v-if="sites.some((x) => landingCost(body!.id, x.k))" class="dim">{{ t('heavy') }}</p>
      <p v-if="probe" class="here"><Icon n="probes" />{{ t('probeOn', { n: span(probe.t1 - game().t) }) }}</p>
      <template v-else-if="sites.length && body.id !== 'earth'"><button :disabled="!!probeErr || game().flight?.kind === 'needle'" @click="send"><Icon n="probes" />{{ t('sendProbe', { n: Math.max(1, Math.ceil(probeTime(game(), body.id) / 24)) }) }}<small>{{ PROBE.parts }} {{ t('res.parts').toLowerCase() }}, {{ PROBE.fuel }} {{ t('fuelCost') }}</small></button><p v-if="probeErr" class="dim">{{ t('err.' + probeErr) }}</p></template>
      <h3>{{ t('fact') }}</h3>
      <p v-if="has('fact.' + body.id)">{{ t('fact.' + body.id) }}</p>
      <template v-if="body.star"><p>{{ t(body.star.min ? 'massMin' : 'mass') }}: {{ body.star.m ? t('earths', { n: num(body.star.m, 1) }) : '?' }}. {{ t('foundIn', { n: String(body.star.year ?? '?') }) }}.</p><p class="dim"><template v-if="!body.star.tr">{{ t('radius') }}: {{ t('sizeGuess') }}. </template>{{ t('phase') }}.</p></template>
      <dl v-if="body.mark !== 'invented'" class="facts">
        <div v-if="dist"><dt>{{ t('distance') }}</dt><dd>{{ short(dist) }} {{ t('auUnit') }}</dd></div>
        <div><dt>{{ t('radius') }}</dt><dd>{{ num(body.r, body.r < 20 ? 1 : 0) }} km</dd></div>
        <div v-if="body.g !== null"><dt>{{ t('gravity') }}</dt><dd>{{ short(body.g) }} g</dd></div>
        <div><dt>{{ t('period') }}</dt><dd>{{ Math.abs(body.per) > 1000 ? t('years', { n: num(Math.abs(body.per) / 365.25, 1) }) : t('daysLeft', { n: num(Math.abs(body.per), 2) }) }}</dd></div>
      </dl>
    </template>
  </section>
  <!-- List -->
  <section v-else class="pad">
    <template v-if="game().sys !== 'sol' && !game().flight">
      <h2>{{ STAR[game().sys].name }}</h2><button class="flip" @click="ui.stars = true; ui.star = game().sys">{{ t('hereIs') }}</button>
      <h3>{{ t('pageHere') }} <Mark k="invented" /></h3>
      <p v-if="here.page" class="here"><Icon n="check" />{{ t('pageDone', { gain: '@gain.' + here.k }) }}</p>
      <template v-else><p>{{ t('progress', { n: here.part }) }}. {{ t('pageHow') }}<template v-if="closeStar(game())">{{ ' ' + t('closeOn') }}</template></p></template>
      <h3>{{ t('light') }} <Mark k="invented" /></h3>
      <p v-if="game().lamp" class="here"><Icon n="build" />{{ t('lightWork', { n: Math.floor(game().lamp!.done / game().lamp!.need * 100) }) }}</p>
      <p v-else-if="here.lit" class="here"><Icon n="sun" />{{ here.chain === null ? t('lightLone') : t('lightOn', { n: num(here.chain, 1) }) }}</p>
      <template v-else><p>{{ t('lightAbout') }}</p><button :disabled="!!here.light" @click="said(startLight(game()))"><Icon n="sun" />{{ t('lightBuild') }}<small>{{ t('lightCost', { a: LIGHT.metals, b: LIGHT.parts }) }}</small></button><p v-if="here.light" class="dim">{{ t('err.' + here.light) }}</p></template>
      <h3>{{ t('harbour') }} <Mark k="invented" /></h3>
      <p v-if="game().harbour">{{ t('harbourIs', { body: '@body.' + game().harbour!.body }) }}</p>
      <template v-else><p>{{ t('harbourAbout') }}</p><button :disabled="!!here.harbour" @click="said(askHarbour(game()))"><Icon n="crew" />{{ t('harbourBuild') }}<small>{{ t('harbourCost', { a: HARBOUR.metals, b: HARBOUR.parts, c: HARBOUR.food }) }}</small></button><p v-if="here.harbour" class="dim">{{ t('err.' + here.harbour) }}</p></template>
    </template>
    <h2>{{ t('places') }}</h2>
    <ul class="picks">
      <template v-for="(p, i) in places" :key="p.b.id">
        <li v-if="game().sys === 'sol' && (!i || places[i - 1].b.group !== p.b.group)" class="way"><b>{{ t('region.' + p.b.group) }}</b><small>{{ t('way.' + p.b.group) }}</small></li>
        <li :class="{ moon: !!p.b.parent }"><button @click="ui.body = p.b.id"><i :style="{ background: p.b.color }" /><b>{{ bodyName(p.b.id) }}</b><span>{{ p.b.id === game().at ? t('thisPlace') : p.hours ? span(p.hours) : '' }}</span><small>{{ p.b.sites.map((x) => t('res.' + x.k).toLowerCase()).join(', ') || t('noSites') }}. {{ t('sunlight') }}: {{ lightText(p.light) }}</small></button></li>
      </template>
      <li v-if="len(game().pos) < needleEdge(game().sys)" class="gap"><button @click="ui.body = EDGE"><i style="background:#bdb0ff" /><b>{{ upper(t('edge')) }}</b><span>{{ span(plan(game(), EDGE, 'normal')?.hours ?? 0) }}</span><small>{{ num(needleEdge(game().sys), 1) }} {{ t('auUnit') }}</small></button></li>
    </ul>
  </section>
</template>
