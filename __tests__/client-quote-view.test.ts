/**
 * What a client is shown of a quote: the five views, the same in the layout model, the online quote and the PDF; and the dates.
 *
 * Run with:   npx tsx __tests__/client-quote-view.test.ts
 */
import { clientQuoteSections, subPhasesWithoutDescription, viewForQuote, asQuoteView, QUOTE_VIEW_CHOICES, VIEW_FLAGS } from '../lib/client-quote-view'
import { quoteDates, longDate } from '../lib/quote-dates'
import { buildHtmlClientView } from '../lib/quoteHtml'
import { buildQuotePdf } from '../lib/quotePdf'
import { sentCopyName, sentCopyFromName, sentCopyFolder } from '../lib/quote-sent-copies'
import { DEFAULT_CLIENT_PORTAL_SETTINGS, type Quote, type QuoteView, type Settings } from '../lib/types'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const item = (id: number, desc: string, type: string, cost: number, qty = 1, unit = 'item') => ({
  id, desc, itemType: type, qty, unit, notes: '', labour: type === 'labour' ? cost : 0, materials: type === 'materials' ? cost : 0, plantHire: type === 'plant' ? cost : 0, other: type === 'other' ? cost : 0,
})
const quote = {
  id: 'q', ref: 'QT-9', jobType: 'Rear Extension', markup: 0, vatIncluded: true, status: 'sent', savedDate: '01/09/2026', photo: '',
  customer: { name: 'A Client', address: '1 Road', email: 'a@example.com', phone: '' },
  scope: '**Overview**\nA single storey extension.\n\n**Not included**\n- Kitchen units zebra\n- Decoration',
  phases: [
    { id: 1, parentPhase: 'Site Setup', phase: 'Welfare', taskName: 'Fencing and protection.', items: [item(11, 'Fence hire', 'plant', 100)] },
    { id: 2, parentPhase: 'Foundations', phase: 'Strip Foundation (by run)', taskName: 'Dig and fill the trenches.', scopeDetail: 'Longer words about the trench.', items: [item(21, 'Concrete', 'materials', 200, 3, 'm3'), item(22, 'Groundworker', 'labour', 40, 10, 'hr'), item(23, 'Profit (20%)', 'other', 200)] },
    { id: 3, parentPhase: 'Foundations', phase: 'Drainage', items: [item(31, 'Chamber', 'materials', 50, 2, 'nr')] },
  ],
} as unknown as Quote
const terms = 'A very long payment term that has to wrap over several lines of the page. '.repeat(8).trim()
const settings = { name: 'Builder', tagline: 'Tag', contact: 'Sam', phone: '1', email: 'b@example.com', address: 'Yard', terms, extra: 'Public liability insurance held.', logo: '' } as Settings
// site setup 100; foundations 3x200 + 10x40 + 200 + 2x50 = 1300

// ── the layout model ──
const summary = clientQuoteSections(quote, 'summary')
t('summary: main phases with their prices', summary.map(s => `${s.heading?.name}:${s.heading?.price}`).join() === 'Site Setup:100,Foundations:1300', summary.map(s => s.heading))
t('summary: sub-phases have a description, no price, no lines', summary.every(s => s.subs.every(x => x.price === null && x.groups.length === 0 && x.detail === '')) && summary[1].subs[0].description === 'Dig and fill the trenches.')
t('the builder\'s "(by run)" is not shown', summary[1].subs[0].name === 'Strip Foundation')
const detail = clientQuoteSections(quote, 'phase_totals')
const lines = detail.flatMap(s => s.subs.flatMap(x => x.groups.flatMap(g => g.lines)))
t('full details: every line, grouped by kind, profit folded in and never listed', lines.map(l => l.desc).join() === 'Fence hire,Groundworker,Concrete,Chamber' && detail[1].subs[0].groups.map(g => g.label).join() === 'Labour,Materials', lines.map(l => l.desc))
t('full details: the lines still add up to the phase', Math.abs(lines.reduce((s, l) => s + l.sell, 0) - 1400) < 0.02, lines.map(l => l.sell))
t('full details: the longer text comes with it', detail[1].subs[0].detail === 'Longer words about the trench.')
t('priced: sub-phases carry prices too', clientQuoteSections(quote, 'full')[1].subs[0].price === 1200)
t('no phase prices: none anywhere', clientQuoteSections(quote, 'phases').every(s => s.heading?.price === null && s.subs.every(x => x.price === null)))
t('total only: no phases', clientQuoteSections(quote, 'total_only').length === 0)
const flat = { markup: 0, phases: quote.phases.map(p => ({ ...p, parentPhase: '' })) }
t('a quote with no main phases prices each sub-phase instead', clientQuoteSections(flat, 'summary')[0].subs.map(s => s.price).join() === '100,1200,100')
t('sub-phases with nothing written are named', subPhasesWithoutDescription(quote).join() === 'Drainage')
t('the choice made on sending wins over the contact, which wins over the default', viewForQuote({ clientView: 'full' }, 'total_only') === 'full' && viewForQuote({ clientView: null }, 'total_only') === 'total_only' && viewForQuote({}, undefined) === 'summary' && asQuoteView('nonsense') === 'summary')
t('every view has a choice and a set of flags; summary is the default for a new contact', QUOTE_VIEW_CHOICES.length === Object.keys(VIEW_FLAGS).length && DEFAULT_CLIENT_PORTAL_SETTINGS.quoteView === 'summary' && DEFAULT_CLIENT_PORTAL_SETTINGS.showPaymentTerms === true)

// ── dates ──
const d = quoteDates(quote, new Date(2026, 11, 2))
t('issued on the day it was made, valid 30 days from then', longDate(d.issued) === '1 September 2026' && longDate(d.validUntil) === '1 October 2026' && d.expired, [longDate(d.issued), longDate(d.validUntil)])
t('still good on its last day, out the next', !quoteDates(quote, new Date(2026, 9, 1, 18)).expired && quoteDates(quote, new Date(2026, 9, 2)).expired)
t('the quote\'s own number of days', longDate(quoteDates({ savedDate: '01/09/2026', expiryDays: 90 }).validUntil) === '30 November 2026')

// ── copies of what was sent ──
const at = new Date(2026, 11, 2, 14, 5)
const back = sentCopyFromName(sentCopyFolder('u', 'q'), sentCopyName(at, 'phase_totals'))
t('a sent copy\'s name carries when and which view', back?.path === `u/q-sent/${at.getTime()}_phase_totals.pdf` && back.at.getTime() === at.getTime() && back.view === 'phase_totals' && sentCopyFromName('u', 'plan.pdf') === null)

// ── the online quote ──
const html = (v: QuoteView, scope = true) => buildHtmlClientView(quote, settings, { quoteView: v, showScope: scope, showPaymentTerms: true })
t('online summary: scope, headings with price, descriptions, no items', html('summary').includes('Kitchen units zebra') && html('summary').includes('£1,300.00') && html('summary').includes('Dig and fill') && !/Concrete|Groundworker|Fence hire|Longer words/.test(html('summary')))
t('online full details: items listed without their prices', /Groundworker/.test(html('phase_totals')) && !html('phase_totals').includes('£480.00'))
t('online priced: items with prices', html('full').includes('£720.00'))
t('online total only: no phases', !/Dig and fill|Foundations/.test(html('total_only')) && html('total_only').includes('Grand total'))
t('online: scope can be switched off', !html('summary', false).includes('zebra'))
t('online: dated from the quote, not from today', html('summary').includes('1 September 2026') && html('summary').includes('valid until 1 October 2026'))

// ── the PDF, read back ──
async function pdfText(v: QuoteView) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await buildQuotePdf(quote, settings, { quoteView: v, showScope: true, showPaymentTerms: true })), useSystemFonts: true }).promise
  const items: { str: string; x: number; y: number; page: number }[] = []
  for (let n = 1; n <= doc.numPages; n++) for (const i of (await (await doc.getPage(n)).getTextContent()).items as { str: string; transform: number[] }[]) if (i.str.trim()) items.push({ str: i.str, x: i.transform[4], y: i.transform[5], page: n })
  return { items, text: items.map(i => i.str).join(' ').replace(/\s+/g, ' ') }
}
async function main() {
  const s = await pdfText('summary')
  t('PDF: the whole scope, exclusions and all', s.text.includes('A single storey extension.') && s.text.includes('Kitchen units zebra') && s.text.includes('Decoration'), s.text.slice(0, 300))
  t('PDF summary: main phase prices and the descriptions', s.text.includes('2. FOUNDATIONS') && s.text.includes('£1,300.00') && s.text.includes('Dig and fill the trenches.'))
  t('PDF summary: no items, no working names', !/Concrete|Groundworker|Fence hire|\(by run\)/.test(s.text))
  t('PDF: dates from the quote, and a grand total', s.text.includes('1 September 2026') && s.text.includes('valid until 1 October 2026') && s.text.includes('GRAND TOTAL') && s.text.includes('£1,680.00'))
  // nothing printed on top of anything else (long terms used to run over the contact line)
  const clash = s.items.filter(a => a.str !== '•' && s.items.some(b => b !== a && b.str !== '•' && b.page === a.page && Math.abs(a.y - b.y) < 6 && Math.abs(a.x - b.x) < 20))
  t('PDF: nothing overprinted', clash.length === 0, clash.map(c => c.str).slice(0, 6))
  const det = await pdfText('phase_totals')
  t('PDF full details: items and quantities, no line prices', det.text.includes('Groundworker') && det.text.includes('10 hr') && !det.text.includes('£480.00'), det.text.slice(-900))
  t('PDF priced: line prices', (await pdfText('full')).text.includes('£720.00'))
  t('PDF total only: no phases', !/FOUNDATIONS|Dig and fill/.test((await pdfText('total_only')).text))
  console.log(`${ok} passed, ${bad} failed`)
  if (bad) process.exit(1)
}
main()
