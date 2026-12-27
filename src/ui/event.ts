import { answer as reply, canChoose } from '../engine/events'
import { effects } from './effects'
import { game, resume, touch, ui } from './store'
import type { State } from '../engine/types'
import * as sound from './sound'
export const canGo = (k: string) => { void ui.v; return canChoose(game(), k) }
export function answer(k: string) { const s = game(), old = JSON.parse(JSON.stringify(s)) as State, r = reply(s, k); ui.result = r && { ...r, fx: effects(old, s) }; sound.play('tap'); ui.halt = ''; touch(); if (!ui.result) resume() }
