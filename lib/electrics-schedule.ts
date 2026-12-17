// The Electrical Schedule: a printed sheet, room by room, of what the quote includes, for the electrician to write what was actually fitted and for
// the client to sign any extras. Built from the electrics calculator's saved state. It shows NO cost prices: the only money on it is the client's
// price for one EXTRA (the calculator's rate with the situation uplift, the margin and, if asked, VAT). Only ticked (priced) lines are listed.

import { POINT_TYPES, WHOLE_HOUSE_ITEMS, FITTING_BY_ID, FITTING_TYPES, type ElectricsSavedState } from './electrics-units'

export interface ScheduleSource {
  state: ElectricsSavedState
  /** the margin on the quote's sub-phase; the calculator's own profit % when not given */
  marginPct?: number
  /** which electrics line this is, when a quote has more than one */
  label?: string
}

/** The electrics calculators saved on a quote's sub-phases, each with its own margin. */
export function scheduleSourcesFromPhases(phases: { electricsState?: ElectricsSavedState; markupPct?: number; roomLabel?: string; phase: string }[], quoteMarkup: number): ScheduleSource[] {
  return (phases ?? []).filter(p => !!p.electricsState).map(p => ({ state: p.electricsState!, marginPct: p.markupPct ?? quoteMarkup, label: p.roomLabel?.trim() || p.phase }))
}

export interface ScheduleRow {
  item: string
  included: string
  /** the client's price for one more of these; null when there is no sensible single price */
  priceEach: number | null
}

export interface ScheduleSection { title: string; rows: ScheduleRow[] }

export interface ElectricalSchedule {
  rooms: ScheduleSection[]
  /** consumer unit, circuits and fees */
  house: ScheduleRow[]
  /** other things allowed for: own materials and labour lines typed into the calculator */
  other: string[]
  /** prices for things that may be asked for on site */
  extras: ScheduleRow[]
  notes: string[]
}

const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export function buildElectricalSchedule(sources: ScheduleSource[], vat: boolean): ElectricalSchedule {
  const out: ElectricalSchedule = { rooms: [], house: [], other: [], extras: [], notes: [] }
  const many = sources.length > 1

  for (const [index, source] of sources.entries()) {
    const s = source.state
    const off = new Set(s.disabledLayerIds ?? [])
    const margin = source.marginPct ?? s.profitPct ?? 0
    const sell = (cost: number) => round(cost * (1 + margin / 100) * (vat ? 1.2 : 1))
    const prefix = many ? `${source.label || `Electrics ${index + 1}`}: ` : ''
    const upliftOf = (situationId: string | null) => 1 + ((s.situations ?? []).find(x => x.id === (situationId ?? s.jobSituationId))?.upliftPct ?? 0) / 100
    // a rate typed over a line is the line's own cost, uplift already in it
    const cost = (lineId: string, otherwise: number) => s.rateOverrides?.[lineId] ?? otherwise

    for (const room of s.rooms ?? []) {
      const uplift = upliftOf(room.situationId)
      const rows: ScheduleRow[] = []

      if (room.mode === 'days') {
        const id = `days|${room.id}`
        if (room.days > 0 && !off.has(id)) rows.push({ item: "Electrician's time (priced by the day)", included: `${room.days} day${room.days === 1 ? '' : 's'}`, priceEach: sell(cost(id, room.dayRate)) })
      } else {
        for (const pt of POINT_TYPES) {
          const n = room.points[pt.id]
          const id = `pt|${room.id}|${pt.id}`
          if (!n || n <= 0 || off.has(id)) continue
          rows.push({ item: pt.name, included: pt.unit === 'm²' ? `${n} m²` : String(n), priceEach: sell(cost(id, round((s.pointRates?.[pt.id] ?? pt.rate) * uplift))) })
        }
      }

      for (const f of room.fittings) {
        if (!(f.count > 0)) continue
        const fitId = `fit|${room.id}|${f.id}`
        const supplyId = `fitmat|${room.id}|${f.id}`
        const fitted = !off.has(fitId)
        const supplied = f.supply === 'us' && !off.has(supplyId)
        if (!fitted && !supplied) continue
        const type = FITTING_BY_ID[f.typeId]
        const who = fitted && supplied ? 'we supply and fit' : fitted ? 'client supplies it, we fit it' : 'we supply it only, fitting not included'
        rows.push({
          item: `${f.name.trim() || type?.name || 'Special fitting'} (${who})`,
          included: String(f.count),
          // the price of another of the fitting itself varies, so only the fitting work is priced
          priceEach: fitted ? sell(cost(fitId, round((s.fittingRates?.[f.typeId] ?? type?.installRate ?? 0) * uplift))) : null,
        })
      }

      if (rows.length) out.rooms.push({ title: prefix + (room.name.trim() || 'Room'), rows })
    }

    for (const w of WHOLE_HOUSE_ITEMS) {
      const n = s.wholeHouse?.[w.id] ?? 0
      const id = `wh|${w.id}`
      if (!(n > 0) || off.has(id)) continue
      const said = w.said ? w.said.replace(/^the /i, '') : w.name
      out.house.push({ item: prefix + said.charAt(0).toUpperCase() + said.slice(1), included: w.unit === 'day' ? `${n} day${n === 1 ? '' : 's'}` : String(n), priceEach: sell(cost(id, s.wholeHouseRates?.[w.id] ?? w.rate)) })
    }

    for (const m of s.miscMaterialLines ?? []) {
      if (m.name.trim() && m.qty > 0 && !off.has(m.id)) out.other.push(`${prefix}${m.name.trim()} (${m.qty} ${m.unit || 'item'})`)
    }
    for (const l of s.labourLines ?? []) {
      if (l.task.trim() && l.hours > 0 && !off.has(l.id)) out.other.push(prefix + l.task.trim())
    }
    if (s.qty > 1) out.notes.push(`${prefix}the quote is for ${s.qty} of these: the numbers shown are for one.`)
  }

  // the price list for anything not already on the sheet, at the first calculator's rates and job situation
  const first = sources[0]
  if (first) {
    const s = first.state
    const margin = first.marginPct ?? s.profitPct ?? 0
    const sell = (cost: number) => round(cost * (1 + margin / 100) * (vat ? 1.2 : 1))
    const uplift = 1 + ((s.situations ?? []).find(x => x.id === s.jobSituationId)?.upliftPct ?? 0) / 100
    for (const pt of POINT_TYPES) {
      if (pt.retired) continue
      out.extras.push({ item: pt.name, included: '', priceEach: sell(round((s.pointRates?.[pt.id] ?? pt.rate) * uplift)) })
    }
    for (const f of FITTING_TYPES) out.extras.push({ item: `Fit a ${f.name.charAt(0).toLowerCase()}${f.name.slice(1)} (the fitting itself not included)`, included: '', priceEach: sell(round((s.fittingRates?.[f.id] ?? f.installRate) * uplift)) })
    for (const id of ['circuit', 'shower-circuit', 'cooker-circuit', 'hob-circuit']) {
      const w = WHOLE_HOUSE_ITEMS.find(x => x.id === id)
      if (w) out.extras.push({ item: w.name, included: '', priceEach: sell(s.wholeHouseRates?.[id] ?? w.rate) })
    }
  }
  return out
}

export interface ScheduleHeader {
  company?: string
  client?: string
  address?: string
  quoteRef?: string
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const money = (n: number) => '£' + n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function electricalScheduleHtml(schedule: ElectricalSchedule, header: ScheduleHeader, opts: { showPrices: boolean; vat: boolean; date: string }): string {
  const { showPrices, vat } = opts
  const priceHead = showPrices ? '<th class="num">Each extra</th>' : ''
  const priceCell = (r: ScheduleRow) => (showPrices ? `<td class="num">${r.priceEach === null ? '' : money(r.priceEach)}</td>` : '')
  const blank = `<tr class="blank"><td></td><td></td><td></td><td></td>${showPrices ? '<td></td>' : ''}</tr>`
  const table = (title: string, rows: ScheduleRow[], spare: number) => `
  <section>
    <h2>${esc(title)}</h2>
    <table>
      <thead><tr><th>Item</th><th class="num">Included</th><th class="box">Actually fitted</th><th class="box">Extra / less</th>${priceHead}</tr></thead>
      <tbody>${rows.map(r => `<tr><td>${esc(r.item)}</td><td class="num">${esc(r.included)}</td><td></td><td></td>${priceCell(r)}</tr>`).join('')}${blank.repeat(spare)}</tbody>
    </table>
  </section>`

  const meta = [header.client, header.address, header.quoteRef ? `Quote ${header.quoteRef}` : '', opts.date].filter(Boolean).map(x => esc(x!)).join(' · ')
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>Electrical Schedule${header.client ? ' — ' + esc(header.client) : ''}</title>
<style>
  @page { size: A4; margin: 12mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; padding: 16px; font-size: 12px; }
  h1 { font-size: 20px; margin: 0; }
  .company { font-weight: 700; font-size: 13px; }
  .meta { color: #475569; margin: 4px 0 10px; }
  .how { background: #f1f5f9; padding: 8px 10px; border-radius: 4px; margin-bottom: 12px; }
  h2 { font-size: 13px; margin: 14px 0 4px; }
  section { break-inside: avoid; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; }
  th { background: #f8fafc; font-size: 10px; text-transform: uppercase; color: #64748b; }
  .num { text-align: right; white-space: nowrap; width: 1%; }
  .box { width: 16%; }
  tr.blank td { height: 17px; }
  .lines div { border-bottom: 1px solid #94a3b8; height: 24px; }
  .sign { display: flex; gap: 30px; margin-top: 26px; break-inside: avoid; }
  .sign div { flex: 1; }
  .sign p { border-bottom: 1px solid #1e293b; height: 30px; margin: 0 0 3px; }
  .prices td, .prices th { padding: 3px 7px; }
</style>
</head><body>
  ${header.company ? `<div class="company">${esc(header.company)}</div>` : ''}
  <h1>Electrical Schedule</h1>
  <div class="meta">${meta}</div>
  <div class="how">This is what the quote includes. Write down what is actually fitted. Agree any extra with the client, and get it signed, before the work is done.${showPrices ? ` Prices are for one extra, ${vat ? 'including VAT' : 'before VAT'}.` : ''}</div>
  ${schedule.notes.map(n => `<p><b>Note:</b> ${esc(n)}</p>`).join('')}
  ${schedule.rooms.map(r => table(r.title, r.rows, 2)).join('')}
  ${schedule.house.length ? table('Consumer unit, circuits and fees', schedule.house, 1) : ''}
  ${schedule.other.length ? `<section><h2>Also allowed for</h2><ul>${schedule.other.map(o => `<li>${esc(o)}</li>`).join('')}</ul></section>` : ''}
  <section><h2>Changes agreed on site</h2><div class="lines"><div></div><div></div><div></div><div></div></div></section>
  <div class="sign">
    <div><p></p>Client name and signature, date</div>
    <div><p></p>Electrician name and signature, date</div>
  </div>
  ${showPrices && schedule.extras.length ? `<section class="prices" style="break-before: page; break-inside: auto">
    <h2>Price list for anything else (each, ${vat ? 'including VAT' : 'before VAT'})</h2>
    <table><thead><tr><th>Item</th><th class="num">Price</th></tr></thead>
    <tbody>${schedule.extras.map(r => `<tr><td>${esc(r.item)}</td><td class="num">${money(r.priceEach ?? 0)}</td></tr>`).join('')}</tbody></table>
  </section>` : ''}
</body></html>`
}
