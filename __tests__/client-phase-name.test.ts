/**
 * What a client is shown as a sub-phase's name: never the builder's "(calculator)" or "(from take-off)" mark.
 *
 * Run with:   npx tsx __tests__/client-phase-name.test.ts
 */
import { clientPhaseName } from '../lib/client-items'
import { clientPhaseRows } from '../lib/client-phase-groups'
import { buildHtml, buildHtmlClientView } from '../lib/quoteHtml'
import { planTasksFromQuote } from '../lib/payment-plan-quote'
import { phaseSchedule } from '../lib/contract-phases'
import type { Quote, QuotePhase } from '../lib/types'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

t('a calculator mark is taken off', clientPhaseName('Strip-Out by Room (calculator)') === 'Strip-Out by Room')
t('a take-off mark is taken off', clientPhaseName('Roofing (from take-off)') === 'Roofing' && clientPhaseName('Roofing (from takeoff)') === 'Roofing' && clientPhaseName('Roofing (From Take-off)') === 'Roofing')
t('both, in either order, and stray spaces', clientPhaseName('Waste & Skips (calculator) (from take-off) ') === 'Waste & Skips' && clientPhaseName('Waste (from take-off) (calculator)') === 'Waste')
t('how a calculator is filled in comes off too, other brackets stay', clientPhaseName('Render Hack-Off (by wall) (calculator)') === 'Render Hack-Off' && clientPhaseName('Floor Tiling (by room) – First floor') === 'Floor Tiling – First floor' && clientPhaseName('Single Skin Wall (garage / outbuilding)') === 'Single Skin Wall (garage / outbuilding)' && clientPhaseName('A (calculator) wall') === 'A (calculator) wall')
t('the level a take-off item was drawn on stays', clientPhaseName('External Cavity Wall – First floor') === 'External Cavity Wall – First floor')
t('a name that is only the mark is kept as it was (never blank)', clientPhaseName('(calculator)') === '(calculator)' && clientPhaseName('') === '')

const ph = (id: number, name: string, parent = 'Demolition'): QuotePhase => ({
  id, phase: name, parentPhase: parent, taskName: 'Strip out the rooms below.',
  items: [{ id: id * 10, desc: 'Labour', qty: 1, unit: 'item', labour: 1000, materials: 0, itemType: 'labour', notes: '' }],
} as unknown as QuotePhase)
const phases = [ph(1, 'Strip-Out by Room (calculator)'), ph(2, 'Roofing (from take-off)', 'Roof'), ph(3, 'Floor Tiling (by room)', 'Finishes')]

const rows = clientPhaseRows(phases)
t('the client rows carry the clean names', rows.map(r => r.phase.phase).join() === 'Strip-Out by Room,Roofing,Floor Tiling', rows.map(r => r.phase.phase))
t('everything else about the phase is untouched', rows[0].phase.id === 1 && rows[0].phase.items === phases[0].items && rows[0].phase.taskName === phases[0].taskName)
t('only the name changes', rows[2].phase.id === 3 && rows[2].phase.items === phases[2].items)
t('the builder\'s own phases are not changed', phases[0].phase === 'Strip-Out by Room (calculator)' && phases[1].phase === 'Roofing (from take-off)')

const quote = { id: 'q', ref: 'QT-1', phases, markup: 20, vatIncluded: true, customer: { name: 'A', email: '', phone: '', address: '' }, title: 'T', scope: '', status: 'sent', date: '2026-12-01' } as unknown as Quote
const settings = { companyName: 'Co', quoteDisplay: 'full' } as never
for (const [label, html] of [['online quote', buildHtml(quote, settings)], ['client view', buildHtmlClientView(quote, settings)], ['client view, totals only per phase', buildHtmlClientView(quote, settings, { quoteView: 'phase_totals' } as never)]] as [string, string][]) {
  t(`${label}: no calculator or take-off mark`, !/\(calculator\)|\(from take-?off\)/i.test(html), html.match(/[^>]*\((calculator|from take-?off)\)[^<]*/i)?.[0])
  t(`${label}: the names are there without it`, html.includes('Strip-Out by Room') && html.includes('Roofing') && html.includes('Floor Tiling') && !html.includes('(by room)'))
}

t('the payment plan names a task without the mark', planTasksFromQuote(phases, 20, true).map(x => x.name).join() === 'Strip-Out by Room,Roofing,Floor Tiling')
const sched = phaseSchedule(phases)
t('the contract schedule has no mark', !/\(calculator\)|\(from take-?off\)/i.test(sched) && sched.includes('Strip-Out by Room'), sched)

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
