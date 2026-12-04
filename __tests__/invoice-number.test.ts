/**
 * Invoice numbers run in order, and a new invoice is never sent over one Xero already has under that number.
 *
 * Run with:   npx tsx __tests__/invoice-number.test.ts
 */
import { invoiceRef, nextInvoiceRef } from '../lib/invoice-number'
import { numberTaken } from '../lib/xero-invoice'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

t('four digits to start, longer when needed', invoiceRef(1) === 'INV-0001' && invoiceRef(842) === 'INV-0842' && invoiceRef(12345) === 'INV-12345')
t('the first one', nextInvoiceRef([]) === 'INV-0001')
t('carries on from the highest of the old random ones', nextInvoiceRef(['INV-4821', 'INV-9120', 'INV-1003']) === 'INV-9121')
t('past 9999 it keeps counting by value', nextInvoiceRef(['INV-9999', 'INV-10000', 'INV-0003']) === 'INV-10001')
t('anything else is ignored', nextInvoiceRef(['VAR-9999', 'INV-ABC', 'INV-0007-2', '', null, undefined, 'INV-0005']) === 'INV-0006')

const held = { InvoiceNumber: 'INV-0012', Type: 'ACCREC', Status: 'AUTHORISED', Total: 1200, Contact: { Name: 'Jane Smith' } }
const msg = numberTaken([held], 'INV-0012')
t('a number Xero has is refused and described', /INV-0012/.test(msg) && /Jane Smith/.test(msg) && /£1,200\.00/.test(msg) && /nothing was sent/.test(msg), msg)
t('whatever the capitals', numberTaken([held], 'inv-0012') !== '')
t('another number, a bill with the same number, or a deleted one is no clash', numberTaken([held], 'INV-0013') === ''
  && numberTaken([{ ...held, Type: 'ACCPAY' }], 'INV-0012') === '' && numberTaken([{ ...held, Status: 'DELETED' }], 'INV-0012') === '' && numberTaken([], 'INV-0012') === '')
t('a voided one still holds its number', numberTaken([{ ...held, Status: 'VOIDED' }], 'INV-0012') !== '')

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
