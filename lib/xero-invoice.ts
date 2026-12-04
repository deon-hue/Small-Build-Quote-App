// What an invoice looks like to Xero, when an edit needs sending again, and what Xero will let us change. Pure: used by the invoice screen and by /api/xero/push-invoice.

import type { Invoice } from './types'
import { invoiceLineView } from './invoice-lines'

type Sent = Pick<Invoice, 'ref' | 'clientName' | 'issueDate' | 'dueDate' | 'lineItems' | 'vatIncluded' | 'status'>

/** Everything Xero is given except its status and ID. Notes, address, email and the payment plan are not sent. */
export function xeroInvoiceBody(invoice: Sent, accountCode: string) {
  return {
    Type: 'ACCREC',
    Contact: { Name: invoice.clientName || 'Unknown Client' },
    Date: invoice.issueDate,
    DueDate: invoice.dueDate || invoice.issueDate,
    InvoiceNumber: invoice.ref,
    // a stage payment line is a PERCENTAGE of its price: Xero only takes quantity x unit amount, so send the part, not the whole price
    LineItems: invoice.lineItems.map(invoiceLineView).map(l => ({
      Description: l.desc || 'Works',
      Quantity: l.qty,
      UnitAmount: l.unitPrice,
      AccountCode: accountCode,
      TaxType: invoice.vatIncluded ? 'OUTPUT2' : 'NONE',
    })),
  }
}

/** The status a NEW invoice is given in Xero */
export const newXeroStatus = (status: Invoice['status']) => (status === 'draft' ? 'DRAFT' : 'AUTHORISED')

/** Has anything Xero holds changed? Marking an invoice paid, ticking a milestone or editing the notes has not. */
export function changedForXero(before: Sent, after: Sent): boolean {
  const look = (i: Sent) => JSON.stringify([xeroInvoiceBody(i, ''), newXeroStatus(i.status)])
  return look(before) !== look(after)
}

export interface XeroHeld { Status?: string; AmountPaid?: number; AmountCredited?: number }

/** May the invoice Xero holds be rewritten, and with what status? An approved one stays approved; a draft is approved only when the app no longer calls it a draft. */
export function updateXeroInvoice(appStatus: Invoice['status'], held: XeroHeld): { status: string } | { refuse: string } {
  const s = held.Status || ''
  if (s === 'VOIDED' || s === 'DELETED') return { refuse: `This invoice has been ${s.toLowerCase()} in Xero, so it was not updated there.` }
  if (s === 'PAID' || (held.AmountPaid ?? 0) > 0 || (held.AmountCredited ?? 0) > 0) {
    return { refuse: 'Xero already has a payment or credit note against this invoice, so it was not updated there. Make the change in Xero, or raise a credit note.' }
  }
  if (s === 'AUTHORISED' || s === 'SUBMITTED') return { status: s }
  if (s === 'DRAFT') return { status: newXeroStatus(appStatus) }
  return { refuse: `Xero shows this invoice as "${s || 'unknown'}", so it was not updated there.` }
}

/** Plain words for where it now is in Xero */
export function xeroWhere(xeroStatus: string | undefined): string {
  if (xeroStatus === 'DRAFT') return 'as a draft (look under Draft in Xero)'
  if (xeroStatus === 'AUTHORISED') return 'as awaiting payment'
  if (xeroStatus === 'SUBMITTED') return 'as awaiting approval'
  return ''
}

export interface XeroNumbered { InvoiceNumber?: string; Type?: string; Status?: string; Total?: number; Contact?: { Name?: string } }

/** Before a NEW invoice is sent: Xero takes a number it already has to mean that invoice, and would write over it. '' when the number is free. */
export function numberTaken(found: XeroNumbered[], ref: string): string {
  const other = found.find(i => i.Type === 'ACCREC' && i.Status !== 'DELETED' && (i.InvoiceNumber || '').toLowerCase() === ref.toLowerCase())
  if (!other) return ''
  const about = [other.Contact?.Name && `for ${other.Contact.Name}`, typeof other.Total === 'number' && `£${other.Total.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, other.Status === 'VOIDED' ? 'voided' : xeroWhere(other.Status)].filter(Boolean).join(', ')
  return `Xero already has an invoice numbered ${ref}${about ? ` (${about})` : ''}, so nothing was sent. If that is this same invoice, it is already there. If it is a different one, delete this one here and make it again to get the next number.`
}
