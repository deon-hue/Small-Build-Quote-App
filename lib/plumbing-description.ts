// The words for the plumbing installation on the quote: a short line (printed on the quote) and a full room-by-room description (the "What's included"
// text). Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine: the screen passes in
// each room's fittings already worded ("1 bath, 1 wash basin").

export interface PlumbingDescriptionRoom {
  name: string
  /** fittings as words, e.g. "2 wash basins"; empty when the room is priced by the day */
  items: string[]
  /** special fittings as words, e.g. "1 freestanding bath (client-supplied)" */
  specials: string[]
  /** plumber days when the room is priced by the day, otherwise null */
  days: number | null
  /** true when `items` are things we supply and fit: their supply is priced */
  weSupply: boolean
  /** fittings we supply as an allowance (a PC sum, no product chosen) and fit */
  allowance?: string[]
  /** in a room where we supply something: connections and the like with nothing to supply */
  plain?: string[]
  /** in a room where we supply something: the fittings the client supplies */
  client?: string[]
  /** the client supplies something in this room */
  clientSupplies?: boolean
  /** fittings whose supply is not in the price (unticked, or no price), so they are fitted only */
  fitOnly?: string[]
  /** items whose supply is priced but whose fitting line is unticked */
  supplyOnly?: string[]
  /** something in this room is unticked in the cost breakdown */
  unticked?: boolean
}

export interface PlumbingDescriptionInput {
  rooms: PlumbingDescriptionRoom[]
  /** the whole-house items included, as words, e.g. "new stop tap and isolation valves" */
  wholeHouse: string[]
  /** true when the pressure test and commissioning is included */
  tested: boolean
  totalFittings: number
  specialCount: number
  /** what was unticked in the cost breakdown, in words, added to "Not included" */
  notIncluded?: string[]
  /** the pressure test line is unticked: nothing is said to be tested */
  testOff?: boolean
  /** no room work is priced: there are no rooms with fittings, days or special fittings (none added, or all unticked) */
  noRoomWork?: boolean
  /** there is room work, but no fitting priced one by one (only days or special fittings) */
  noFittings?: boolean
  /** none of the fittings priced needs a waste pipe (radiators, an outside tap...) */
  noWaste?: boolean
  /** a gas hob or cooker connection is fitted */
  gas?: boolean
  /** the gas connection is the only kind of fitting in the price */
  gasOnly?: boolean
  /** heating pipework drawn on the plan and priced, when there is some */
  pipework?: {
    /** 'copper' or 'plastic' */
    material: string
    /** the sizes in use, mm, smallest first */
    sizesMm: number[]
    /** metres of pipe laid (flow and return together) in each size, smallest first: the quote lists them */
    bySize?: { sizeMm: number; pipeM: number; supplyOff?: boolean; layOff?: boolean }[]
    /** metres of pipe laid, flow and return together */
    pipeM: number
    /** elbows, bends and tees counted (flow and return together) */
    fittings: number
    /** radiators and towel rails the pipes connect */
    radiators: number
    kW: number
    /** false when every pipe supply line is unticked */
    supply?: boolean
    /** false when every pipe laying line is unticked */
    install?: boolean
    /** the elbow and tee lines are all unticked, and so is making the joints */
    fittingsOff?: boolean
    /** the elbow and tee lines are all unticked but making the joints is priced: they are fitted, not supplied */
    fittingsFitOnly?: boolean
    /** connecting the radiators is unticked */
    connectOff?: boolean
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** every fitting this room says we fit, however it is supplied */
const fitted = (r: PlumbingDescriptionRoom) => [...r.items, ...(r.allowance ?? []), ...(r.plain ?? []), ...(r.client ?? []), ...(r.fitOnly ?? [])]

export function describePlumbingShort(i: PlumbingDescriptionInput): string {
  const rooms = i.rooms.filter(r => fitted(r).length > 0 || r.specials.length > 0 || (r.days ?? 0) > 0 || (r.supplyOnly?.length ?? 0) > 0)
  if (rooms.length === 0 && i.wholeHouse.length === 0 && !i.pipework) return (i.notIncluded?.length ?? 0) > 0 && !i.tested ? 'Plumbing installation: nothing is included in this price.' : 'Plumbing installation.'
  const parts: string[] = []
  if (rooms.length > 0) {
    parts.push(`${plural(rooms.length, 'room', 'rooms')}${i.totalFittings > 0 ? `, ${plural(i.totalFittings, 'fitting', 'fittings')}` : ''}`)
    if (i.specialCount > 0) parts.push(`${plural(i.specialCount, 'special fitting', 'special fittings')} installed`)
  }
  if (i.pipework) parts.push(`heating pipework to ${plural(i.pipework.radiators, 'radiator', 'radiators')} (${i.pipework.sizesMm.map(s => `${s}mm`).join(' and ')} ${i.pipework.material}${i.pipework.supply === false ? ', pipe supply not included' : i.pipework.install === false ? ', supply only' : ''})`)
  if (i.wholeHouse.length > 0) parts.push(i.wholeHouse.join(', '))
  return `Plumbing installation: ${parts.join('; ')}${i.tested ? ', pressure tested' : ''}.`
}

export function describePlumbing(i: PlumbingDescriptionInput): string {
  const lines: string[] = []
  lines.push(i.noRoomWork
    ? 'Plumbing work as listed below.'
    : i.noFittings
      ? 'Plumbing work to each room below, as listed.'
      : i.gasOnly
      ? 'Gas work to each room below, as listed.'
      : `Supply and install the plumbing to each room below: ${i.noWaste ? 'pipework' : 'hot, cold and waste pipework'} to each fitting, with the fittings ${i.tested ? 'connected, tested and left working' : 'connected and left working'}.`)
  for (const r of i.rooms) {
    const supplyOnly = (r.supplyOnly?.length ?? 0) > 0 ? ` Supply only, not fitted: ${r.supplyOnly!.join(', ')}.` : ''
    // (a room set to be priced by the day with no days entered has no day work to word)
    if (r.days !== null && r.days > 0) {
      lines.push(`${r.name}: plumbing work by a plumber for ${plural(r.days, 'day', 'days')}.${r.specials.length > 0 ? ` Install ${r.specials.join(', ')}.` : ''}${supplyOnly}`)
      continue
    }
    if (fitted(r).length === 0 && r.specials.length === 0 && !supplyOnly) continue
    const group = (list: string[] | undefined, tag: string) => (list?.length ? `${list.join(', ')}${tag}` : '')
    // supply is said group by group, so one tag never covers an item it is not true of
    const body = [
      group(r.items, r.weSupply ? ' (supplied and fitted)' : ''),
      group(r.allowance, ' (supplied as an allowance and fitted)'),
      group(r.plain, ''),
      group(r.client, ' (client-supplied)'),
      group(r.fitOnly, ' (fitted only)'),
    ].filter(Boolean).join('; ')
    // "no standard fittings" is only said of a room that never had any, not of one whose fittings are unticked
    let line = body ? `${r.name}: ${body}.` : r.unticked || r.days !== null ? `${r.name}:` : `${r.name}: no standard fittings.`
    if (r.specials.length > 0) line += ` Install ${r.specials.join(', ')}.`
    line += supplyOnly
    lines.push(line)
  }
  if (i.pipework) {
    const p = i.pipework
    const sizes = p.sizesMm.map(s => `${s}mm`).join(' and ')
    // the pipe by size: '27 m of 15mm and 8 m of 22mm' (or the total when the sizes are not given)
    // (a size whose supply or laying alone is unticked says so, unless that is true of the whole pipework, which the verb then says)
    const per = (p.bySize ?? []).filter(x => x.pipeM > 0).map(x => `${Math.max(1, Math.round(x.pipeM))} m of ${x.sizeMm}mm${x.supplyOff && p.supply !== false ? ' (pipe supply not included)' : x.layOff && p.install !== false ? ' (laying not included)' : ''}`)
    const list = per.length > 0 ? per.length > 1 ? `${per.slice(0, -1).join(', ')} and ${per[per.length - 1]}` : per[0] : `about ${Math.round(p.pipeM)} m of ${sizes}`
    const verb = p.supply === false ? 'install' : p.install === false ? 'supply' : 'supply and install'
    const who = `${p.install === false ? 'for' : p.connectOff ? 'to' : 'connecting'} ${plural(p.radiators, 'radiator or towel rail', 'radiators or towel rails')}${p.kW > 0 ? ` (about ${p.kW.toFixed(1)} kW in all)` : ''}`
    // (the pipe is still clipped when only the clips themselves are left out)
    const done = [p.install !== false ? 'clipped' : '', i.tested ? 'tested' : ''].filter(Boolean).join(' and ')
    const bends = p.fittingsOff ? '' : p.fittingsFitOnly ? ', with its elbows and tees fitted (their supply not included)' : ', with its elbows and tees'
    // (with no kW there is no plan behind it, so the pipe is not claimed to be sized section by section)
    lines.push(`Heating pipework: ${verb} ${p.material} heating pipe, flow and return${p.kW > 0 ? ', sized for the heat each section carries' : ''}: ${list}${bends}, ${who}${done ? `, ${done}` : ''}.`)
  }
  if (i.wholeHouse.length > 0) lines.push(`Whole house: ${i.wholeHouse.join(', ')}.`)
  if (i.gas) lines.push('Each gas hob or cooker is connected and checked by a Gas Safe registered engineer.')
  if (i.tested) lines.push('On completion the pipework is pressure tested and commissioned.')
  const anyClient = i.rooms.some(r => r.clientSupplies ?? (!r.weSupply && r.items.length > 0))
  const off = (i.notIncluded ?? []).map(x => `${x}, `).join('')
  lines.push(`Not included: ${off}${i.gas ? 'a new gas supply pipe from the meter, the hob or cooker itself, ' : ''}${anyClient ? 'sanitaryware, taps and radiators where the client supplies them, ' : ''}the boiler, hot water cylinder or heat pump and their gas, flue and electrical connections, tiling, making good plaster and decoration after pipe runs, or any drainage outside the building.`)
  return lines.join('\n')
}
