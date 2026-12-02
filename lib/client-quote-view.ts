// What a CLIENT is shown of a quote, worked out in ONE place for the portal, the online / printed quote and the PDF, so they can never disagree.
// The quote is laid out as main phase (heading and price) > room > sub-phase (a description of the work), and, only for the "full details" views, the lines under each sub-phase.
// Pure (no React, no database), so it can be tested.

import type { Quote, QuotePhase, QuoteView } from './types'
import { calcItemSell, calcMiscItemSell, calcPhaseSell, phaseMarkup } from './utils'
import { clientRows } from './client-items'
import { clientPhaseRows } from './client-phase-groups'

export interface ViewFlags {
  /** the phases are listed at all (not for "total only") */
  phases: boolean
  /** each main phase shows its price */
  mainPrices: boolean
  /** each sub-phase shows its price too */
  subPrices: boolean
  /** the lines (labour, materials, plant ...) are listed */
  lines: boolean
  /** each line shows its price */
  linePrices: boolean
  /** the longer "What's included" text is part of the view */
  detail: boolean
}

export const VIEW_FLAGS: Record<QuoteView, ViewFlags> = {
  summary:      { phases: true,  mainPrices: true,  subPrices: false, lines: false, linePrices: false, detail: false },
  phases:       { phases: true,  mainPrices: false, subPrices: false, lines: false, linePrices: false, detail: false },
  phase_totals: { phases: true,  mainPrices: true,  subPrices: false, lines: true,  linePrices: false, detail: true },
  full:         { phases: true,  mainPrices: true,  subPrices: true,  lines: true,  linePrices: true,  detail: true },
  total_only:   { phases: false, mainPrices: false, subPrices: false, lines: false, linePrices: false, detail: false },
}

/** The choices as the builder sees them (contact card and Send Quote), in the order offered */
export const QUOTE_VIEW_CHOICES: { value: QuoteView; short: string; label: string; explain: string }[] = [
  { value: 'summary',      short: 'Summary',        label: 'Summary: main phase prices, a description of each sub-phase', explain: 'Scope of works, each main phase with its price, and a description of each sub-phase. No line items.' },
  { value: 'phase_totals', short: 'Full details',   label: 'Full details: every item listed, main phase prices only',     explain: 'As the summary, plus all the labour, materials and other items with quantities. No line prices.' },
  { value: 'full',         short: 'Full + prices',  label: 'Full details with prices: every item and what it costs',      explain: 'Every sub-phase and line item with its price.' },
  { value: 'phases',       short: 'No phase prices', label: 'Summary without phase prices: the total at the end only',    explain: 'The summary, with no price on the phases. The totals are at the end.' },
  { value: 'total_only',   short: 'Total only',     label: 'Total only: scope of works and grand total',                  explain: 'The scope of works and the grand total. No phases.' },
]

export const DEFAULT_QUOTE_VIEW: QuoteView = 'summary'

/** Anything stored or sent that is not a view we know reads as the default */
export const asQuoteView = (v: unknown): QuoteView => (typeof v === 'string' && Object.prototype.hasOwnProperty.call(VIEW_FLAGS, v) ? (v as QuoteView) : DEFAULT_QUOTE_VIEW)

export const LINE_KINDS = [
  { type: 'labour', label: 'Labour', icon: '🔨' },
  { type: 'materials', label: 'Materials', icon: '📦' },
  { type: 'plant', label: 'Plant hire', icon: '🚜' },
  { type: 'subcontractors', label: 'Subcontractors', icon: '👷' },
  { type: 'other', label: 'Other', icon: '📋' },
] as const
export type LineKind = (typeof LINE_KINDS)[number]['type']

export interface ClientLine { desc: string; qty?: number; unit?: string; notes?: string; sell: number }
export interface ClientLineGroup { type: LineKind; label: string; icon: string; lines: ClientLine[]; sell: number }

export interface ClientSub {
  phase: QuotePhase
  number: string
  name: string
  /** set on the first sub-phase of a room or area */
  room?: string
  /** the short description of the work ('' when none has been written) */
  description: string
  /** the longer "What's included" text, only in the views that carry it */
  detail: string
  /** its own price, only where this view shows one */
  price: number | null
  groups: ClientLineGroup[]
}

export interface ClientSection {
  /** the main phase heading; absent when the quote has no main phases */
  heading?: { number: number; name: string; price: number | null }
  subs: ClientSub[]
}

type BoTask = { id?: string; name?: string }

export function clientLineGroups(p: QuotePhase, markup: number, boTasks: BoTask[] = []): ClientLineGroup[] {
  const mkp = phaseMarkup(p, markup)
  // a labour line priced from labour trades already holds its selling price: the same rule as the sub-phase total (calcPhaseSell)
  const trades = (p.labourTrades?.length ?? 0) > 0
  const sellOf = (i: QuotePhase['items'][number]) => (trades && i.itemType === 'labour' ? Number(i.labour) || 0 : calcItemSell(i, mkp))
  const byKind = new Map<LineKind, ClientLine[]>()
  const add = (kind: string | undefined, line: ClientLine) => {
    const k = (LINE_KINDS.some(c => c.type === kind) ? kind : 'other') as LineKind
    if (!byKind.has(k)) byKind.set(k, [])
    byKind.get(k)!.push(line)
  }
  const nameOf = (i: { desc?: string; boTaskId?: string; itemType?: string }) =>
    i.desc || boTasks.find(t => t.id && t.id === i.boTaskId)?.name || LINE_KINDS.find(c => c.type === i.itemType)?.label || 'Item'
  // Profit rows are folded into the others and calculator cost notes dropped (lib/client-items.ts): a client never sees profit or a cost rate
  const rows = clientRows((p.items ?? []).filter(i => i.enabled !== false && !i.clientTotal && (i.clientLine || sellOf(i) > 0)), sellOf)
  for (const { item, sell, notes } of rows) add(item.itemType, { desc: nameOf(item), qty: item.qty, unit: item.unit, notes, sell })
  for (const x of p.products ?? []) if (x.enabled !== false) add('materials', { desc: x.name, qty: x.qty, unit: x.unit, notes: x.notes, sell: x.sellPrice * x.qty })
  for (const x of p.plantItems ?? []) if (x.enabled !== false) add('plant', { desc: x.name, qty: x.qty, unit: x.unit, notes: x.notes, sell: x.sellPrice * x.qty })
  for (const x of p.miscItems ?? []) if (x.enabled !== false) add('other', { desc: x.desc || 'Item', notes: x.notes, sell: calcMiscItemSell(x) })
  return LINE_KINDS.filter(c => byKind.has(c.type)).map(c => {
    const lines = byKind.get(c.type)!
    return { type: c.type, label: c.label, icon: c.icon, lines, sell: lines.reduce((s, l) => s + l.sell, 0) }
  })
}

/** The view a client gets of one quote: what was chosen when it was sent, else their contact's Quote Display setting, else the default */
export const viewForQuote = (quote: { clientView?: QuoteView | null }, contactView?: unknown): QuoteView => asQuoteView(quote.clientView || contactView)

/** The phases of a quote as this view shows them ([] for "total only"). Prices are ex VAT, at each sub-phase's own margin. */
export function clientQuoteSections(quote: Pick<Quote, 'phases' | 'markup'>, view: QuoteView, boTasks: BoTask[] = []): ClientSection[] {
  const flags = VIEW_FLAGS[asQuoteView(view)]
  if (!flags.phases) return []
  const markup = quote.markup || 0
  const sections: ClientSection[] = []
  for (const row of clientPhaseRows(quote.phases ?? [])) {
    const p = row.phase
    if (row.mainHeading || sections.length === 0) {
      sections.push({
        heading: row.mainHeading && {
          number: row.mainHeading.number,
          name: row.mainHeading.name,
          price: flags.mainPrices ? row.mainHeading.phases.reduce((s, x) => s + calcPhaseSell(x, markup), 0) : null,
        },
        subs: [],
      })
    }
    // a quote with no main phases has nowhere else to show where the money goes: there each sub-phase carries the price
    const priced = flags.subPrices || (flags.mainPrices && row.mainNumber === undefined)
    const short = (p.taskName ?? '').trim()
    const long = (p.scopeDetail ?? '').trim()
    sections[sections.length - 1].subs.push({
      phase: p,
      number: row.number,
      name: p.phase,
      room: row.roomHeading,
      description: short || (flags.detail ? '' : long),
      detail: flags.detail ? long : '',
      price: priced ? calcPhaseSell(p, markup) : null,
      groups: flags.lines ? clientLineGroups(p, markup, boTasks) : [],
    })
  }
  return sections
}

/** The sub-phases a client would see as a name and nothing else (no description has been written), by the client's name for them */
export function subPhasesWithoutDescription(quote: Pick<Quote, 'phases'>): string[] {
  return clientPhaseRows(quote.phases ?? []).filter(r => !(r.phase.taskName ?? '').trim() && !(r.phase.scopeDetail ?? '').trim()).map(r => r.phase.phase)
}
