import type { Alert } from '../engine/alerts'
import { callHelp, callHome, evening, helpTime, savedMods, setPolicy, setShelter } from '../engine/game'
import { names, t } from './i18n'
import { game, toast, touch, ui, type Tab } from './store'
import * as sound from './sound'

const said = (e: string | null) => { if (e) toast(t('err.' + e)); else sound.play('tap'); touch() }
export function shelter(on: boolean) { setShelter(game(), on); said(null) }
const good = (e: string | null, k: string) => { said(e); if (!e) toast(t(k)) }
export const call = () => good(callHome(game()), 'did.call')
export const together = () => good(evening(game()), 'did.evening')
export const help = () => good(callHelp(game()), 'did.help')
export const helpDays = () => Math.ceil(helpTime(game()) / 24)
export function open(tab: Tab) { ui.tab = ui.tab === tab && !ui.mod && !ui.person ? 'now' : tab; ui.mod = ui.person = null; ui.place = null; ui.res = null }
/** The button of an alert. */
export function act(a: Alert) {
  const s = game()
  switch (a.act) {
    case 'shelter': return shelter(true)
    case 'unshelter': return shelter(false)
    case 'help': return help()
    case 'saving': { const off = [...new Set(savedMods(s).map((m) => t('mod.' + m.k).toLowerCase()))]; setPolicy(s, { saving: true }); said(null); toast(t('did.saving', { list: names(off) }), 7000); return }
    case 'nosaving': setPolicy(s, { saving: false }); return said(null)
    case 'rations': setPolicy(s, { rations: true }); return said(null)
    case 'call': return call()
    case 'evening': return together()
    case 'map': case 'build': ui.tab = 'now'; return open(a.act)
    case 'duty': ui.tab = 'now'; return open('crew')
  }
}
/** Shows the room or the person that an alert is about. */
export function look(a: Alert) { ui.mod = ui.person = null; if (a.mod !== undefined) ui.mod = a.mod; else if (a.who !== undefined) ui.person = a.who; else if (a.k.includes('.')) { const r = a.k.split('.')[1]; if (['oxygen', 'water', 'food'].includes(r)) ui.res = r } else if (a.id === 'power') ui.res = 'energy' }
