/**
 * An edited invoice is sent to Xero again only when something Xero holds has changed, and only when Xero will allow it.
 *
 * Run with:   npx tsx __tests__/xero-invoice.test.ts
 */
import { xeroInvoiceBody, newXeroStatus, changedForXero, updateXeroInvoice, xeroWhere } from '../lib/xero-invoice'
import type { Invoice } from '../lib/types'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const inv: Invoice = {
  id: 'i1', ref: 'INV-1234', jobId: '', quoteId: '', clientName: 'John Smith', clientAddress: '1 Oak Road', clientEmail: 'j@x.example',
  lineItems: [{ id: 1, desc: 'Foundations', qty: 1, unitPrice: 1000, total: 1000 }, { id: 2, desc: 'Roof', qty: 1, unitPrice: 2000, total: 800, percentage: 40 }],
  subtotal: 1800, vatIncluded: true, vatAmount: 360, total: 2160, status: 'sent', issueDate: '2026-12-04', dueDate: '', notes: '', createdAt: '', paymentPlan: null,
}
const body = xeroInvoiceBody(inv, '200')
t('what is sent', body.InvoiceNumber === 'INV-1234' && body.Contact.Name === 'John Smith' && body.DueDate === '2026-12-04' && body.LineItems.length === 2 && body.LineItems[0].AccountCode === '200' && body.LineItems[0].TaxType === 'OUTPUT2')
t('a part payment line sends the part', body.LineItems[1].UnitAmount === 800 && body.LineItems[1].Quantity === 1 && /40% of/.test(body.LineItems[1].Description), body.LineItems[1])
t('a new draft goes as a draft, anything else approved', newXeroStatus('draft') === 'DRAFT' && newXeroStatus('sent') === 'AUTHORISED' && newXeroStatus('paid') === 'AUTHORISED')

const with_ = (over: Partial<Invoice>) => ({ ...inv, ...over })
t('no change, nothing to send', !changedForXero(inv, with_({})))
t('new line numbers alone are not a change', !changedForXero(inv, with_({ lineItems: inv.lineItems.map(l => ({ ...l, id: l.id + 50 })) })))
t('notes, email, address, payment plan are not sent', !changedForXero(inv, with_({ notes: 'x', clientEmail: 'y@x.example', clientAddress: 'z', paymentPlan: [] })))
t('marking it paid or overdue is not a change', !changedForXero(inv, with_({ status: 'paid' })) && !changedForXero(inv, with_({ status: 'overdue' })))
t('a price, a line, the name, a date, VAT: each is a change', [
  with_({ lineItems: [{ ...inv.lineItems[0], unitPrice: 1100, total: 1100 }, inv.lineItems[1]] }), with_({ lineItems: [inv.lineItems[0]] }),
  with_({ clientName: 'Jane Smith' }), with_({ dueDate: '2027-01-01' }), with_({ issueDate: '2026-12-05' }), with_({ vatIncluded: false }),
].every(a => changedForXero(inv, a)))
t('draft to sent is a change (it approves the draft in Xero)', changedForXero(with_({ status: 'draft' }), inv))

const status = (r: ReturnType<typeof updateXeroInvoice>) => ('status' in r ? r.status : 'refused')
t('a draft in Xero stays a draft while the app says draft', status(updateXeroInvoice('draft', { Status: 'DRAFT' })) === 'DRAFT')
t('and is approved once the app says sent', status(updateXeroInvoice('sent', { Status: 'DRAFT' })) === 'AUTHORISED')
t('an approved one is never turned back into a draft', status(updateXeroInvoice('draft', { Status: 'AUTHORISED', AmountPaid: 0 })) === 'AUTHORISED')
t('awaiting approval stays so', status(updateXeroInvoice('sent', { Status: 'SUBMITTED' })) === 'SUBMITTED')
t('paid, part paid, credited, voided, deleted and unknown are refused', [
  { Status: 'PAID' }, { Status: 'AUTHORISED', AmountPaid: 50 }, { Status: 'AUTHORISED', AmountCredited: 10 }, { Status: 'VOIDED' }, { Status: 'DELETED' }, {},
].every(h => status(updateXeroInvoice('sent', h)) === 'refused'))
t('says where it is', /Draft/.test(xeroWhere('DRAFT')) && /awaiting payment/.test(xeroWhere('AUTHORISED')) && xeroWhere(undefined) === '')

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
