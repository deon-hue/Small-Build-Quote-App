// The words for the drainage chambers, gullies and connections on the quote: a short line (printed on the quote) and a full item-by-item description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine: the screen (and the AI quote) hand in each item already put into words.

export interface DrainItemsDescriptionItem {
  ref: string
  /** where it is, in words ("rear garden"), or '' */
  where: string
  /** "inspection chamber" or "inspection chambers", to suit the number */
  word: string
  /** the same words for one and for several, so like items can be added up */
  singular: string
  plural: string
  qty: number
  group: 'chamber' | 'gully' | 'connection'
  /** how deep, in metres to a tenth, or null for a connection */
  depthM: number | null
  /** the cover, in words ("light-duty"), or null when it has none to choose */
  cover: string | null
  /** how the pit is dug ("by machine"), or null when none is dug */
  dug: string | null
  /** cost lines of this item unticked in the breakdown */
  off?: { unit?: boolean; extensions?: boolean; rings?: boolean; cover?: boolean; bed?: boolean; connection?: boolean }
}

export interface DrainItemsDescriptionInput {
  items: DrainItemsDescriptionItem[]
  /** whole-job cost lines unticked in the breakdown */
  off?: { digger?: boolean; spoil?: boolean }
}

export function describeDrainItemsShort(i: DrainItemsDescriptionInput): string {
  if (i.items.length === 0) return 'Drainage chambers, gullies and connections.'
  // the same kind of thing is added up: "3 inspection chambers", not three entries
  const order: string[] = []
  const totals = new Map<string, { n: number; singular: string; plural: string; noSupply: boolean }>()
  for (const x of i.items.filter(x => !x.off?.connection)) {
    const noSupply = !!x.off?.unit
    const key = x.singular + (noSupply ? '|no-supply' : '')
    const t = totals.get(key)
    if (t) t.n += x.qty
    else { totals.set(key, { n: x.qty, singular: x.singular, plural: x.plural, noSupply }); order.push(key) }
  }
  if (order.length === 0) return 'Drainage chambers, gullies and connections: nothing is included in this price.'
  const words = order.map(k => { const t = totals.get(k)!; return `${t.n} ${t.n === 1 ? t.singular : t.plural}${t.noSupply ? ' (supply not included)' : ''}` })
  return `Drainage chambers, gullies and connections: ${words.join(', ')}.`
}

export function describeDrainItems(i: DrainItemsDescriptionInput): string {
  const lines: string[] = []
  const off = i.off ?? {}
  const shown = i.items.filter(x => !x.off?.connection)
  const dug = shown.filter(x => x.dug !== null)
  const units = shown.filter(x => x.group !== 'connection')
  const covered = shown.filter(x => x.cover !== null)
  // the opening sentence claims only what is still priced
  const excavate = !(off.digger && dug.length > 0 && dug.every(x => x.dug === 'by machine'))
  const supply = !(units.length > 0 && units.every(x => x.off?.unit))
  const bed = !(dug.length > 0 && dug.every(x => x.off?.bed))
  const covers = !(covered.length > 0 && covered.every(x => x.off?.unit))
  const start = excavate ? (supply ? 'Excavate for, supply and build in' : 'Excavate for and build in') : supply ? 'Supply and build in' : 'Build in'
  if (i.items.length > 0 && shown.length === 0) lines.push('No chambers, gullies or connections are included in this price.')
  else lines.push(`${start} the drainage chambers, manholes, gullies and connections below, ${bed ? 'each on its own bed, surrounded and backfilled' : 'each backfilled'}${covers ? ', with covers to suit where they sit' : ''}.`)
  for (const x of shown) {
    const label = [x.ref, x.where].filter(Boolean).join(' (') + (x.ref && x.where ? ')' : '')
    const head = label ? `${label}: ` : ''
    const a = /^[aeiou]/i.test(x.word) ? 'an ' : 'a '
    const what = x.qty === 1 ? `${a}${x.word}` : `${x.qty} ${x.word}`
    const bits: string[] = []
    if (x.group !== 'connection' && x.depthM !== null) bits.push(`about ${x.depthM.toFixed(1)}m deep`)
    // the light-duty cover is part of the chamber's own price; a better one is its own line
    if (x.cover && !x.off?.unit) bits.push(`with a ${x.off?.cover ? 'light-duty' : x.cover} cover`)
    if (x.dug && !(off.digger && x.dug === 'by machine')) bits.push(`pit dug ${x.dug}`)
    const gone = [x.off?.unit ? `supply of the ${x.qty === 1 ? x.singular : x.plural}` : '', x.off?.extensions ? 'the extension sections' : '', x.off?.rings ? 'the concrete rings' : ''].filter(Boolean)
    const note = gone.length ? ` (not included: ${gone.join(', ')})` : ''
    if (x.group === 'connection') {
      const sewer = /sewer/.test(x.word)
      lines.push(`${head}${what}${sewer ? ' (a provisional sum: the water company\'s approval and charges are separate)' : ''}.`)
    } else {
      lines.push(`${head}${what}${bits.length ? ', ' + bits.join(', ') : ''}${note}.`)
    }
  }
  lines.push(off.spoil ? 'The excavated soil is used to backfill round each one.' : 'Surplus soil is taken away; the rest is used to backfill round each one.')
  const missing: string[] = []
  for (const x of i.items) {
    const tag = x.ref || x.singular
    if (x.off?.connection) { missing.push(`the ${x.qty === 1 ? x.singular : x.plural}${x.ref ? ` (${x.ref})` : ''}`); continue }
    if (x.off?.unit) missing.push(`the supply of the ${x.qty === 1 ? x.singular : x.plural}${x.ref ? ` ${x.ref}` : ''}`)
    if (x.off?.extensions) missing.push(`the extension sections for ${tag}`)
    if (x.off?.rings) missing.push(`the concrete rings for ${tag}`)
    if (x.off?.cover) missing.push(`the ${x.cover} cover for ${tag}`)
    if (x.off?.bed) missing.push(`the bed and surround for ${tag}`)
  }
  if (off.digger && dug.some(x => x.dug === 'by machine')) missing.push('machine digging of the pits (the mini excavator and operator)')
  if (off.spoil) missing.push('taking surplus soil away')
  lines.push(`Not included: ${missing.map(m => `${m}, `).join('')}the drain pipework between them (priced with Underground Drainage by run), soakaways and channel drains (priced separately), trench support for the deeper pits, the water company\'s fees and approvals, or diverting any services found in the ground.`)
  return lines.join('\n')
}
