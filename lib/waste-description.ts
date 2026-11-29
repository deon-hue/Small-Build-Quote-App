// The words for waste and skips on the quote: a short line (printed on the quote) and a full description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine: the screen passes in each kind already worded.

export interface WasteDescriptionInput {
  /** each kind of waste, as words, e.g. "mixed building waste, 8.5m³" */
  kinds: string[]
  skips: number
  grabLoads: number
  hazardous: number
  roadPermits: boolean
  /** cost lines unticked in the breakdown (what they price is left out of the figures above): the kinds of waste as words, the hazardous items, the permits */
  off?: { kinds?: string[]; hazardous?: number; permits?: boolean }
  /** our labour to load the waste is priced */
  loading?: boolean
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function describeWasteShort(i: WasteDescriptionInput): string {
  const parts: string[] = []
  if (i.skips > 0) parts.push(plural(i.skips, 'skip', 'skips'))
  if (i.grabLoads > 0) parts.push(plural(i.grabLoads, 'grab lorry load', 'grab lorry loads'))
  if (i.hazardous > 0) parts.push(`${plural(i.hazardous, 'hazardous item', 'hazardous items')} removed by a licensed contractor`)
  const unticked = !!(i.off?.kinds?.length || i.off?.hazardous || i.off?.permits)
  if (parts.length === 0 && unticked) return i.loading ? `Waste disposal: loading the waste${i.roadPermits ? ' and highway permits' : ''} only.` : i.roadPermits ? 'Waste disposal: highway permits only.' : 'Waste disposal: nothing is included in this price.'
  return parts.length === 0 ? 'Waste disposal.' : `Waste disposal: ${parts.join(', ')}.`
}

export function describeWaste(i: WasteDescriptionInput): string {
  const off = i.off ?? {}
  const lines: string[] = []
  // no kind of waste to name: they are all unticked, or the job is empty or only hazardous items
  const noKinds = i.kinds.length === 0 && (!!off.kinds?.length || i.skips + i.grabLoads === 0)
  if (!noKinds) lines.push(`Supply ${i.skips > 0 ? plural(i.skips, 'skip', 'skips') : ''}${i.skips > 0 && i.grabLoads > 0 ? ' and ' : ''}${i.grabLoads > 0 ? plural(i.grabLoads, 'grab lorry load', 'grab lorry loads') : ''}${i.skips + i.grabLoads === 0 ? 'waste collection' : ''}, and take the waste away to a licensed site, kept separate by kind: ${i.kinds.join('; ')}.`)
  if (i.hazardous > 0) lines.push(`${plural(i.hazardous, 'item', 'items')} of hazardous waste ${i.hazardous === 1 ? 'is' : 'are'} removed and disposed of by a licensed contractor (a provisional sum for each).`)
  if (i.roadPermits) lines.push('Highway permits are obtained for the skips on the road.')
  if (i.loading) lines.push('We load the waste and sweep up.')
  if (!(noKinds && i.hazardous === 0)) lines.push('A licensed waste carrier is used and the waste transfer notes are kept.')
  const missing = (off.kinds ?? []).map(k => `taking away the ${k}`)
  if (off.hazardous) missing.push(`removing ${plural(off.hazardous, 'item', 'items')} of hazardous waste`)
  if (off.permits) missing.push('highway permits for skips on the road')
  lines.push(`Not included: ${missing.map(m => `${m}; `).join('')}${i.loading ? '' : 'loading the skips, or '}the cost of removing any asbestos found beyond the provisional sums.`)
  return lines.join('\n')
}
