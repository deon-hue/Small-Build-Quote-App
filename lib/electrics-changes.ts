// Changes to the electrics on site, made by the electrician in the subcontractor portal: tap + or - against what the quote includes, room by room, and the app
// drafts a VARIATION for the office to check and send. Pure, so it is tested without a server. The server works the rows out from the quote itself and prices
// the changes itself: nothing the portal sends is believed except which row and how many more or fewer (rules for who may use it are at the foot).

import { POINT_TYPES, WHOLE_HOUSE_ITEMS, FITTING_BY_ID, FITTING_TYPES } from './electrics-units'
import type { ScheduleSource } from './electrics-schedule'

/** starts the notes of every variation made from the portal, so the app can find them again (no new column needed) */
export const ELECTRICS_MARKER = '[From the electrical schedule]'

const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
const MAX_MORE = 99
/** the house items an electrician is likely to add on site (the rest are for the office) */
const HOUSE_ADDS = ['circuit', 'shower-circuit', 'cooker-circuit', 'hob-circuit', 'spd']

export interface ChangeRow {
  /** `<calculator>|pt|<room>|<type>`, `<calculator>|fit|<room>|<fitting>`, `<calculator>|fitnew|<room>|<type>` or `<calculator>|wh|<item>` */
  key: string
  item: string
  /** how many the quote includes (0 for something not on the quote) */
  included: number
  /** what one more costs us, before the margin and VAT (the calculator's rate with the situation uplift) */
  costEach: number
  /** the margin on this calculator's sub-phase */
  margin: number
  /** the room's name or the whole house, for the words */
  where: string
}

export interface ChangeSection { title: string; /** what the quote includes */ rows: ChangeRow[]; /** things that could be added */ more: ChangeRow[] }
export interface ChangeSheet { rooms: ChangeSection[]; house: ChangeSection | null }

export function changeSheet(sources: ScheduleSource[]): ChangeSheet {
  const out: ChangeSheet = { rooms: [], house: null }
  const many = sources.length > 1
  const houseRows: ChangeRow[] = []
  const houseMore: ChangeRow[] = []

  sources.forEach((source, src) => {
    const s = source.state
    const off = new Set(s.disabledLayerIds ?? [])
    const margin = source.marginPct ?? s.profitPct ?? 0
    const prefix = many ? `${source.label || `Electrics ${src + 1}`}: ` : ''
    const upliftOf = (id: string | null) => 1 + ((s.situations ?? []).find(x => x.id === (id ?? s.jobSituationId))?.upliftPct ?? 0) / 100
    const cost = (lineId: string, otherwise: number) => s.rateOverrides?.[lineId] ?? otherwise

    for (const room of s.rooms ?? []) {
      // a room priced by the day has no points to change here
      if (room.mode === 'days') continue
      const uplift = upliftOf(room.situationId)
      const where = prefix + (room.name.trim() || 'Room')
      const rows: ChangeRow[] = []
      const more: ChangeRow[] = []

      for (const pt of POINT_TYPES) {
        if (pt.unit !== 'nr') continue
        const n = room.points[pt.id] ?? 0
        const id = `pt|${room.id}|${pt.id}`
        const row: ChangeRow = {
          key: `${src}|${id}`, item: pt.name, included: n > 0 && !off.has(id) ? n : 0,
          costEach: cost(id, round((s.pointRates?.[pt.id] ?? pt.rate) * uplift)), margin, where,
        }
        if (row.included > 0) rows.push(row)
        else if (!pt.retired) more.push(row)
      }

      for (const f of room.fittings) {
        if (!(f.count > 0)) continue
        const fitId = `fit|${room.id}|${f.id}`
        if (off.has(fitId)) continue
        const type = FITTING_BY_ID[f.typeId]
        rows.push({
          key: `${src}|${fitId}`, item: `${f.name.trim() || type?.name || 'Special fitting'} (fitting)`, included: f.count,
          costEach: cost(fitId, round((s.fittingRates?.[f.typeId] ?? type?.installRate ?? 0) * uplift)), margin, where,
        })
      }
      for (const ft of FITTING_TYPES) {
        more.push({
          key: `${src}|fitnew|${room.id}|${ft.id}`, item: `Fit a ${ft.name.charAt(0).toLowerCase()}${ft.name.slice(1)} (the fitting itself not included)`, included: 0,
          costEach: round((s.fittingRates?.[ft.id] ?? ft.installRate) * uplift), margin, where,
        })
      }

      out.rooms.push({ title: where, rows, more })
    }

    for (const w of WHOLE_HOUSE_ITEMS) {
      const n = s.wholeHouse?.[w.id] ?? 0
      const id = `wh|${w.id}`
      const said = w.said ? w.said.replace(/^the /i, '') : w.name
      const row: ChangeRow = {
        key: `${src}|${id}`, item: prefix + said.charAt(0).toUpperCase() + said.slice(1), included: n > 0 && !off.has(id) ? n : 0,
        costEach: cost(id, s.wholeHouseRates?.[w.id] ?? w.rate), margin, where: 'Consumer unit, circuits and fees',
      }
      if (row.included > 0) houseRows.push(row)
      else if (HOUSE_ADDS.includes(w.id)) houseMore.push(row)
    }
  })

  if (houseRows.length || houseMore.length) out.house = { title: 'Consumer unit, circuits and fees', rows: houseRows, more: houseMore }
  return out
}

export interface Change { key: string; delta: number }

const allRows = (sheet: ChangeSheet): ChangeRow[] => [...sheet.rooms, ...(sheet.house ? [sheet.house] : [])].flatMap(s => [...s.rows, ...s.more])

/** what the portal sent, checked against the rows worked out from the quote; a string is the reason it is refused */
export function checkChanges(sheet: ChangeSheet, raw: unknown): { row: ChangeRow; delta: number }[] | string {
  if (!Array.isArray(raw)) return 'There is nothing to send.'
  if (raw.length > 300) return 'That is too many changes at once.'
  const byKey = new Map(allRows(sheet).map(r => [r.key, r]))
  const sum = new Map<string, number>()
  for (const c of raw) {
    const k = (c as Change | null)?.key
    const d = (c as Change | null)?.delta
    if (typeof k !== 'string' || typeof d !== 'number' || !Number.isInteger(d)) return 'One of the changes is not valid.'
    if (!byKey.has(k)) return 'Something you changed is no longer on the quote. Reload and try again.'
    sum.set(k, (sum.get(k) ?? 0) + d)
  }
  const out: { row: ChangeRow; delta: number }[] = []
  for (const [k, delta] of sum) {
    if (delta === 0) continue
    const row = byKey.get(k)!
    if (delta < -row.included) return `You cannot take off more ${row.item.toLowerCase()} than the quote includes.`
    if (delta > MAX_MORE) return 'That is too many of one thing.'
    out.push({ row, delta })
  }
  if (!out.length) return 'You have not changed anything yet.'
  return out
}

export interface DraftItem { id: number; itemType: 'subcontractors'; desc: string; qty: number; unit: string; rate: number; notes: string }
export interface VariationDraft { title: string; description: string; items: DraftItem[]; markup: number; vatIncluded: boolean; total: number; notes: string }

/** the draft variation for the office: an extra is a line at our cost, a "less" is the same line with a negative rate, the margin and VAT as the quote has them */
export function variationDraft(changes: { row: ChangeRow; delta: number }[], vatIncluded: boolean, opts: { by: string; date: string; note?: string }): VariationDraft {
  const markup = changes[0].row.margin
  const items: DraftItem[] = changes.map(({ row, delta }, i) => {
    // a calculator with another margin is brought to the variation's margin so each line sells for what it would have
    const rate = round(row.costEach * (1 + row.margin / 100) / (1 + markup / 100) * 10000) / 10000
    const less = delta < 0
    return {
      id: i + 1, itemType: 'subcontractors', desc: `${less ? 'Less' : 'Extra'}: ${row.item} — ${row.where}${less ? ' (not fitted)' : ''}`,
      qty: Math.abs(delta), unit: 'no', rate: less ? -rate : rate, notes: '',
    }
  })
  const net = items.reduce((s, i) => s + i.qty * i.rate, 0)
  const total = round(net * (1 + markup / 100) * (vatIncluded ? 1.2 : 1))
  const note = (opts.note ?? '').trim().slice(0, 1000)
  return {
    title: `Electrical changes on site (${opts.date})`,
    description: 'Changes to the electrics agreed on site, against the electrical schedule.',
    items, markup, vatIncluded, total,
    notes: `${ELECTRICS_MARKER} Raised by ${opts.by} on ${opts.date}. The office should check it before it is sent to the client.${note ? `\nNote from ${opts.by}: ${note}` : ''}`,
  }
}

/** a change shown back to the electrician: no money */
export function changeWords(c: { row: ChangeRow; delta: number }): string {
  return `${c.delta > 0 ? '+' : '−'}${Math.abs(c.delta)} ${c.row.item} (${c.row.where})`
}

/** only a real `true` allows it: a missing setting, or anything else, is off */
export function canUseElectricsSchedule(portalSettings: unknown): boolean {
  return !!portalSettings && typeof portalSettings === 'object' && (portalSettings as Record<string, unknown>).electricsSchedule === true
}
/** whether they also see the client's price for one more of each thing (off unless ticked) */
export function canSeeElectricsPrices(portalSettings: unknown): boolean {
  return canUseElectricsSchedule(portalSettings) && (portalSettings as Record<string, unknown>).electricsPrices === true
}

/** the client's price for one more of a row, before VAT (what the schedule sheet prints) */
export const sellEach = (r: ChangeRow, vat: boolean) => round(r.costEach * (1 + r.margin / 100) * (vat ? 1.2 : 1))
