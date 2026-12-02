/**
 * What leaves the server for a client's browser: selling prices only, and exactly the same figures on the page, in every view.
 *
 * Run with:   npx tsx __tests__/client-safe-quote.test.ts
 */
import { readFileSync } from 'fs'
import { clientSafePortalData, clientSafeQuoteRow, clientSafeVariationRow } from '../lib/client-safe-quote'
import { buildHtmlClientView } from '../lib/quoteHtml'
import { buildQuotePdf } from '../lib/quotePdf'
import { quoteTotal, quoteDiscount, calcPhaseSell } from '../lib/utils'
import { planKeys } from '../lib/payment-plan'
import type { Quote, QuoteView, Settings } from '../lib/types'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const item = (id: number, desc: string, type: string, cost: number, qty = 1, unit = 'item', extra: object = {}) => ({
  id, desc, itemType: type, qty, unit, notes: '', labour: type === 'labour' ? cost : 0, materials: type === 'materials' ? cost : 0, plantHire: type === 'plant' ? cost : 0,
  subcontractors: type === 'subcontractors' ? cost : 0, other: type === 'other' ? cost : 0, ...extra,
})
// distinctive cost figures, so they can be searched for in what is sent. (944.44 is not one: with labour trades that figure already is the selling price shown.)
const phases = [
  { id: 1, parentPhase: 'Foundations', phase: 'Strip Foundation (by run)', roomLabel: '', taskName: 'Dig and fill.', scopeDetail: 'Longer words.', markupPct: 23.5,
    calcState: { secretCalc: 7 }, assemblyLines: [{ secretLine: 1 }], reviewNote: 'secret note to self', checked: true,
    items: [item(1, 'Concrete', 'materials', 137.77, 3, 'm3', { boTaskId: 'secretTask' }), item(2, 'Groundworker', 'labour', 31.13, 17, 'hr'), item(3, 'Profit (23.5%)', 'other', 228.71), item(4, 'Bricks', 'materials', 0.83, 1900, 'nr', { notes: '1900 nr @ £0.83/nr' }), item(5, 'Unticked', 'plant', 0, 1)] },
  { id: 2, parentPhase: 'Walls', phase: 'Cavity Wall', taskName: '', items: [item(1, 'Bricklayer', 'labour', 944.44, 1)], labourTrades: [{ secretDayRate: 211 }],
    products: [{ id: 'p', name: 'Lintel', qty: 3, unit: 'nr', costPrice: 41.41, sellPrice: 55.5, enabled: true }],
    plantItems: [{ id: 'q', name: 'Mixer', qty: 2, unit: 'day', costPrice: 17.17, sellPrice: 22.2, enabled: true }],
    miscItems: [{ id: 'm', desc: 'Sundries', cost: 63.63, markupPct: 11, enabled: true }] },
]
const planFor = (show: boolean) => ({ version: 1, showToClient: show, startDate: '', mode: 'phase-end', everyWeeks: 1, depositPct: 10, retentionPct: 5, retentionMonths: 6, days: {}, discounts: { [planKeys(phases as never)[0]]: 10 }, discountItems: [], discountTotal: 1, total: 1, rows: [{ id: 'd', kind: 'deposit', description: 'Deposit', amount: 100, dueDay: null }] })
const raw = {
  id: 'q', ref: 'QT-7', saved_date: '01/12/2026', status: 'sent', job_type: 'Rear Extension', title: '', markup: 18.75, vat_included: true, scope: 'Scope words.', photo: '',
  customer: { name: 'A', address: 'B', email: 'a@example.com', phone: '' }, phases, payment_plan: planFor(true), client_view: null as string | null, expiry_days: null,
  user_id: 'secretOwner', quote_source: 'secretSource', parent_quote_id: 'parent', version_number: 2,
}
const asQuote = (r: Record<string, unknown>): Quote => ({
  id: r.id, ref: r.ref, savedDate: r.saved_date, status: r.status, jobType: r.job_type, markup: r.markup, vatIncluded: r.vat_included, scope: r.scope, photo: r.photo,
  customer: r.customer, phases: r.phases, paymentPlan: r.payment_plan, clientView: r.client_view, expiryDays: r.expiry_days,
}) as unknown as Quote
const settings = { name: 'Builder', tagline: '', contact: '', phone: '', email: '', address: '', terms: 'Terms.', extra: '', logo: '' } as Settings

const SECRETS = ['137.77', '31.13', '228.71', '0.83', '41.41', '17.17', '63.63', '18.75', '23.5%', 'secret', 'costPrice', 'markupPct', 'labourTrades', 'calcState', 'assemblyLines', 'miscItems', 'products', 'boTaskId', 'user_id']

async function pdfText(q: Quote, view: QuoteView) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await buildQuotePdf(q, settings, { quoteView: view })), useSystemFonts: true }).promise
  const out: string[] = []
  for (let n = 1; n <= doc.numPages; n++) out.push(((await (await doc.getPage(n)).getTextContent()).items as { str: string }[]).map(i => i.str).join(' '))
  return out.join(' | ')
}

async function main() {
  for (const view of ['summary', 'phases', 'phase_totals', 'full', 'total_only'] as QuoteView[]) {
    const safe = clientSafeQuoteRow(raw, view)!
    const sent = JSON.stringify(safe)
    const leaked = SECRETS.filter(s => sent.includes(s))
    t(`${view}: no cost, margin or working is sent`, leaked.length === 0, leaked)
    const a = asQuote(raw), b = asQuote(safe)
    t(`${view}: the same total and discount`, Math.abs(quoteTotal(a) - quoteTotal(b)) < 0.005 && Math.abs(quoteDiscount(a).incVat - quoteDiscount(b).incVat) < 0.005 && quoteDiscount(b).incVat > 0, [quoteTotal(a), quoteTotal(b), quoteDiscount(a), quoteDiscount(b)])
    t(`${view}: every sub-phase comes to the same`, a.phases.every((p, i) => Math.abs(calcPhaseSell(p, a.markup) - calcPhaseSell(b.phases[i], b.markup)) < 0.005))
    const html = (q: Quote) => buildHtmlClientView(q, settings, { quoteView: view, showScope: true, showPaymentTerms: true })
    t(`${view}: the page reads exactly the same`, html(a) === html(b), firstDifference(html(a), html(b)))
    const pa = await pdfText(a, view), pb = await pdfText(b, view)
    t(`${view}: the PDF reads exactly the same`, pa === pb, firstDifference(pa, pb))
  }
  const priceless = JSON.stringify(clientSafeQuoteRow(raw, 'phase_totals')!.phases)
  t('full details without prices carries no line price', !/55\.5|22\.2/.test(priceless), priceless)
  t('the choice made when sending decides, not the contact', JSON.stringify(clientSafeQuoteRow({ ...raw, client_view: 'summary' }, 'full')!.phases).includes('Concrete') === false)
  t('a payment plan not switched on stays on the server', clientSafeQuoteRow({ ...raw, payment_plan: planFor(false) }, 'summary')!.payment_plan === null)
  t('a quote the client may not see is left out', clientSafeQuoteRow({ ...raw, status: 'draft' }, 'summary') === null)
  t('versions are kept, so an old one can be told from a new one', clientSafeQuoteRow(raw, 'summary')!.parent_quote_id === 'parent')

  const v = clientSafeVariationRow({ id: 'v', job_id: 'j', ref: 'V1', title: 'Extra', status: 'sent', items: [{ id: 1, itemType: 'labour', desc: 'Joiner', qty: 4, unit: 'hr', rate: 31.13, notes: '' }], markup: 25, vat_included: false, total: 155.65, notes: '', user_id: 'secretOwner' })
  const item0 = (v.items as { rate: number; qty: number }[])[0]
  t('a variation: selling rate, no margin, same line total', !JSON.stringify(v).includes('31.13') && v.markup === 0 && Math.abs(item0.rate * item0.qty - 155.65) < 0.005 && !JSON.stringify(v).includes('secret'))
  const data = clientSafePortalData({ quotes: [raw, { ...raw, id: 'd', status: 'draft' }], variations: [], jobs: [{ id: 'j' }], client_settings: { quoteView: 'summary' } })
  t('the whole answer: quotes rewritten, the rest left alone', (data.quotes as unknown[]).length === 1 && JSON.stringify(data.jobs) === '[{"id":"j"}]' && !JSON.stringify(data).includes('137.77'))
  t('an error is passed on as it is', clientSafePortalData({ error: 'no_profile' }).error === 'no_profile')

  // the portal asks the server, and only asks the database itself where the SQL has not been run
  const ctx = readFileSync('contexts/PortalContext.tsx', 'utf8')
  t('the portal reads from the server first', ctx.includes("fetch('/api/portal/data'") && /needsSql\) \{\s*const direct = await supabase\.rpc\('get_portal_data'\)/.test(ctx))
  const sql = readFileSync('supabase/portal-safe-data.sql', 'utf8')
  t('the server\'s way in is never open to a signed-in or signed-out visitor', sql.includes('revoke all on function public.portal_data_for(uuid) from public, anon, authenticated;') && sql.includes('revoke all on function public.portal_data_raw() from public, anon, authenticated;') && !/grant execute on function public\.portal_data_(for|raw)[^;]*(authenticated|anon)/.test(sql))
  console.log(`${ok} passed, ${bad} failed`)
  if (bad) process.exit(1)
}
function firstDifference(a: string, b: string) {
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a === b ? '' : [a.slice(i - 80, i + 80), b.slice(i - 80, i + 80)]
}
main()
