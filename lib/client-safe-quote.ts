// What may leave the SERVER for a client's browser. A quote holds the builder's costs and margins; hiding them on the page is not enough, because the browser has been
// given the data. So before a quote or a variation is sent to the portal it is rewritten in SELLING PRICES ONLY: no markup, no costs, no calculator workings.
// The copy has the same shape as a quote, so every client screen, the printed page and the PDF work from it unchanged and come to the same figures.
// Rows are rebuilt from a list of what is allowed (never by deleting what is not), so a new field added to a quote stays on the server until someone adds it here.
// Pure, so it can be tested.

import { VIEW_FLAGS, viewForQuote, clientLineGroups } from './client-quote-view'
import { calcPhaseSell } from './utils'
import { visiblePlan } from './payment-plan'
import { isQuoteVisibleToClient } from './portal-visibility'
import type { QuoteItem, QuotePhase, QuoteView, VariationLineItem } from './types'

type Row = Record<string, unknown>

const FIELD: Record<NonNullable<QuoteItem['itemType']>, 'labour' | 'materials' | 'plantHire' | 'subcontractors' | 'other'> = {
  labour: 'labour', materials: 'materials', plant: 'plantHire', subcontractors: 'subcontractors', other: 'other',
}

/** One sub-phase in selling prices: its wording, the lines this view may list (with their prices only if the view shows them) and its total */
export function clientSafePhase(p: QuotePhase, quoteMarkup: number, view: QuoteView): QuotePhase {
  const flags = VIEW_FLAGS[view]
  const total = calcPhaseSell(p, quoteMarkup)
  const row = (id: number, desc: string, type: NonNullable<QuoteItem['itemType']>, each: number, qty: number | undefined, unit: string | undefined, notes: string | undefined, mark: Partial<QuoteItem>) =>
    ({ id, desc, itemType: type, qty, unit: unit ?? '', notes: notes ?? '', labour: 0, materials: 0, [FIELD[type]]: each, ...mark }) as unknown as QuoteItem

  const items: QuoteItem[] = []
  let listed = 0
  if (flags.lines) {
    for (const group of clientLineGroups(p, quoteMarkup)) {
      for (const line of group.lines) {
        const each = flags.linePrices ? line.sell / (Number(line.qty) || 1) : 0
        if (flags.linePrices) listed += line.sell
        items.push(row(items.length + 1, line.desc, group.type, each, line.qty, line.unit, line.notes, { clientLine: true }))
      }
    }
  }
  // whatever the listed prices do not account for (all of it, when no line is priced) sits in one row that is never listed, so the sub-phase still adds up
  items.push(row(items.length + 1, '', 'other', total - listed, 1, '', '', { clientTotal: true }))

  return {
    id: p.id, phase: p.phase, parentPhase: p.parentPhase, roomLabel: p.roomLabel,
    taskName: p.taskName, scopeDetail: p.scopeDetail,
    items,
  }
}

/** A quote row from the database, as the client may have it (null if the client may not see this quote at all) */
export function clientSafeQuoteRow(r: Row, contactView?: unknown): Row | null {
  if (!isQuoteVisibleToClient(String(r.status) as never)) return null
  const view = viewForQuote({ clientView: (r.client_view as QuoteView | null) ?? null }, contactView)
  const markup = Number(r.markup) || 0
  return {
    id: r.id, ref: r.ref, saved_date: r.saved_date, last_edited: r.last_edited, status: r.status,
    job_type: r.job_type, title: r.title, markup: 0, vat_included: r.vat_included,
    scope: r.scope, scope_notes: r.scope_notes, photo: r.photo, converted_to_job: r.converted_to_job,
    customer: r.customer,
    phases: (Array.isArray(r.phases) ? (r.phases as QuotePhase[]) : []).map(p => clientSafePhase(p, markup, view)),
    payment_plan: visiblePlan(r.payment_plan),   // a plan the builder has not switched on for the client does not leave the server either
    client_view: r.client_view ?? null, expiry_days: r.expiry_days ?? null,
    client_approved_at: r.client_approved_at, client_approved_by: r.client_approved_by,
    version_number: r.version_number, parent_quote_id: r.parent_quote_id,
  }
}

/** A variation row: each line's rate becomes its selling rate and the margin goes */
export function clientSafeVariationRow(r: Row): Row {
  const markup = Number(r.markup) || 0
  return {
    id: r.id, job_id: r.job_id, ref: r.ref, title: r.title, description: r.description, status: r.status,
    items: (Array.isArray(r.items) ? (r.items as VariationLineItem[]) : []).map(i => ({
      id: i.id, itemType: i.itemType, desc: i.desc, qty: i.qty, unit: i.unit, notes: i.notes,
      rate: (Number(i.rate) || 0) * (1 + markup / 100),
    })),
    markup: 0, vat_included: r.vat_included, total: r.total, notes: r.notes, locked: r.locked,
    client_approved_at: r.client_approved_at, client_approved_by: r.client_approved_by,
    client_rejected_at: r.client_rejected_at, client_rejection_reason: r.client_rejection_reason,
    sent_at: r.sent_at, created_at: r.created_at,
  }
}

/** Everything the portal asks for in one go, with the quotes and variations rewritten. The rest of it holds selling figures only. */
export function clientSafePortalData(data: Row): Row {
  if (!data || data.error) return data
  const contactView = (data.client_settings as { quoteView?: unknown } | null)?.quoteView
  const quotes = Array.isArray(data.quotes) ? (data.quotes as Row[]) : []
  const variations = Array.isArray(data.variations) ? (data.variations as Row[]) : []
  return {
    ...data,
    quotes: quotes.map(q => clientSafeQuoteRow(q, contactView)).filter(Boolean),
    variations: variations.map(clientSafeVariationRow),
  }
}
