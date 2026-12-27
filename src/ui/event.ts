import { answer as reply, canChoose } from '../engine/events'
import { game, touch, ui } from './store'
import * as sound from './sound'
export const canGo = (k: string) => { void ui.v; return canChoose(game(), k) }
export function answer(k: string) { ui.result = reply(game(), k); sound.play('tap'); ui.halt = ''; touch() }
