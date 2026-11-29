// The words for an existing floor overlay on the quote: a short line (printed on the quote) and a full part-by-part description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

export interface FloorOverlayDescriptionInput {
  areaM2: number
  kind: 'self-levelling' | 'plywood'
  thicknessMm: number
  primer: boolean
  edgeStrip: boolean
  /** What is unticked in the cost breakdown, so the words do not promise it. Left out, the words are as they always were. */
  off?: FloorOverlayOff
  /** True when labour is priced: an unticked material is then still laid or fitted by us, and only its supply is left out. */
  labourPriced?: boolean
}

/** Each true means that cost line is unticked. */
export interface FloorOverlayOff { compound?: boolean; primer?: boolean; edgeStrip?: boolean; ply?: boolean; fixings?: boolean }

const listOf = (items: (string | false | undefined)[]) => {
  const x = items.filter((s): s is string => !!s)
  return x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}

export function describeFloorOverlayShort(i: FloorOverlayDescriptionInput): string {
  const un = i.off ?? {}
  const mainUnticked = i.kind === 'plywood' ? !!un.ply : !!un.compound
  const main = i.kind === 'plywood' ? 'plywood' : 'self-levelling compound'
  if (mainUnticked && !i.labourPriced) return `Existing floor preparation, ${i.areaM2.toFixed(1)}m² (${main} not included).`
  // with labour priced the overlay is still laid: only the supply of its material is left out
  const note = mainUnticked ? ` (supply of ${main} not included)` : ''
  return i.kind === 'plywood'
    ? `${i.thicknessMm}mm plywood overlay to the existing floor, ${i.areaM2.toFixed(1)}m²${note}.`
    : `${i.thicknessMm}mm self-levelling compound over the existing floor, ${i.areaM2.toFixed(1)}m²${note}.`
}

export function describeFloorOverlay(i: FloorOverlayDescriptionInput): string {
  const un = i.off ?? {}
  const off: FloorOverlayOff = i.labourPriced ? {} : un
  const mainOff = i.kind === 'plywood' ? !!off.ply : !!off.compound
  const lines: string[] = []
  if (i.kind === 'plywood') {
    lines.push('Check the existing timber floor, secure any loose boards and remove anything standing proud, so it is sound and flat.')
    if (!off.ply) lines.push(`Fix ${i.thicknessMm}mm plywood sheets over the whole floor (${i.areaM2.toFixed(1)}m²), ${off.fixings ? '' : 'screwed down, '}the joints staggered and the edges kept clear of the walls.`)
  } else {
    lines.push('Clean and prepare the existing floor: sweep, remove loose material and fill any holes, so it is sound and dry.')
    if (i.primer && !off.primer) lines.push(off.compound ? 'Prime the floor.' : 'Prime the floor so the compound bonds and does not dry out too fast.')
    if (i.edgeStrip && !off.edgeStrip) lines.push('Fit edge foam strip round the edge of the floor.')
    if (!off.compound) lines.push(`Pour and spread ${i.thicknessMm}mm of self-levelling compound over ${i.areaM2.toFixed(1)}m², leaving a flat, level surface ready for the floor covering.`)
  }
  // every line here is a material: with labour priced it is only its supply that is left out
  const unticked = listOf([
    un.ply && 'the plywood sheets', un.fixings && 'the screws and fixings', un.compound && 'the self-levelling compound', un.primer && 'the primer', un.edgeStrip && 'the edge foam strip',
  ])
  const missing = i.labourPriced && unticked ? `the supply of ${unticked} (we fit it)` : unticked
  lines.push(`${mainOff ? '' : `The floor level rises by about ${i.thicknessMm}mm. `}Not included: the floor covering, or any repair to the floor beneath beyond filling small holes${i.kind === 'self-levelling' ? ' and drying time before a floor covering is laid' : ''}.${missing ? ` Also not included: ${missing}.` : ''}`)
  return lines.join('\n')
}
