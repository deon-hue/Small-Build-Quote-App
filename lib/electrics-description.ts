// The words for the electrical installation on the quote: a short line (printed on the quote) and a full room-by-room description (the "What's included"
// text). Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine: the screen passes in
// each room's points already worded ("8 double sockets").

export interface ElectricsDescriptionRoom {
  name: string
  /** points as words, e.g. "8 double sockets"; empty when the room is priced by the day */
  items: string[]
  /** special fittings as words, e.g. "1 chandelier (client-supplied)" */
  fittings: string[]
  /** electrician days when the room is priced by the day, otherwise null */
  days: number | null
  /** special fittings we supply whose fitting line is unticked, as words */
  supplyOnly?: string[]
  /** something in this room is unticked in the cost breakdown */
  unticked?: boolean
}

export interface ElectricsDescriptionInput {
  rooms: ElectricsDescriptionRoom[]
  /** the whole-house items included, as words, e.g. "new consumer unit" */
  wholeHouse: string[]
  /** true when the testing and electrical certificate is included */
  certificate: boolean
  totalPoints: number
  fittingCount: number
  /** what was unticked in the cost breakdown, in words, added to "Not included" */
  notIncluded?: string[]
  /** the testing and certificate line is unticked: nothing is said to be tested */
  certificateOff?: boolean
  /** no room work is priced: there are no rooms with points, days or fittings (none added, or all unticked) */
  noRoomWork?: boolean
  /** at least one special fitting is said to be supplied by us */
  weSupply?: boolean
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function describeElectricsShort(i: ElectricsDescriptionInput): string {
  const rooms = i.rooms.filter(r => r.items.length > 0 || r.fittings.length > 0 || (r.days ?? 0) > 0 || (r.supplyOnly?.length ?? 0) > 0)
  if (rooms.length === 0 && i.wholeHouse.length === 0) return (i.notIncluded?.length ?? 0) > 0 && !i.certificate ? 'Electrical installation: nothing is included in this price.' : 'Electrical installation.'
  const parts: string[] = []
  if (rooms.length > 0) {
    parts.push(`${plural(rooms.length, 'room', 'rooms')}${i.totalPoints > 0 ? `, ${plural(i.totalPoints, 'point', 'points')}` : ''}`)
    if (i.fittingCount > 0) parts.push(`${plural(i.fittingCount, 'special fitting', 'special fittings')} installed`)
  }
  if (i.wholeHouse.length > 0) parts.push(i.wholeHouse.join(', '))
  return `Electrical installation: ${parts.join('; ')}${i.certificate ? ', with testing and certificate' : ''}.`
}

export function describeElectrics(i: ElectricsDescriptionInput): string {
  const lines: string[] = []
  lines.push(i.noRoomWork
    ? 'Electrical work as listed below, to BS 7671 (the IET Wiring Regulations).'
    : `Supply and install the electrical work to each room below, to BS 7671 (the IET Wiring Regulations), with every point complete with its cable, back box and accessory, ${i.certificate ? 'connected and tested' : 'connected'}.`)
  for (const r of i.rooms) {
    const supplyOnly = (r.supplyOnly?.length ?? 0) > 0 ? ` Supply only, not fitted: ${r.supplyOnly!.join(', ')}.` : ''
    // (a room set to be priced by the day with no days entered has no day work to word)
    if (r.days !== null && r.days > 0) {
      lines.push(`${r.name}: electrical work by an electrician for ${plural(r.days, 'day', 'days')}.${r.fittings.length > 0 ? ` Install ${r.fittings.join(', ')}.` : ''}${supplyOnly}`)
      continue
    }
    const parts = [...r.items]
    if (parts.length === 0 && r.fittings.length === 0 && !supplyOnly) continue
    // "no standard points" is only said of a room that never had any, not of one whose points are unticked
    let line = parts.length === 0 && (r.unticked || r.days !== null) ? `${r.name}:` : `${r.name}: ${parts.length > 0 ? parts.join(', ') : 'no standard points'}.`
    if (r.fittings.length > 0) line += ` Install ${r.fittings.join(', ')}.`
    line += supplyOnly
    lines.push(line)
  }
  if (i.wholeHouse.length > 0) lines.push(`Whole house: ${i.wholeHouse.join(', ')}.`)
  if (i.certificate) lines.push('On completion the installation is tested and the electrical certificate issued, with Part P notification.')
  const off = (i.notIncluded ?? []).map(x => `${x}, `).join('')
  lines.push(`Not included: ${off}light fittings, appliances and their supply ${i.weSupply ? 'other than those stated above as supplied by us' : 'unless stated'}, making good decorations and plaster after chasing, or any work to the supply cable or meter by the network operator.`)
  return lines.join('\n')
}
