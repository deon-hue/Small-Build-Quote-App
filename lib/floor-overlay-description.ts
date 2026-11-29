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
}

/** Each true means that cost line is unticked. */
export interface FloorOverlayOff { compound?: boolean; primer?: boolean; edgeStrip?: boolean; ply?: boolean; fixings?: boolean }

const listOf = (items: (string | false | undefined)[]) => {
  const x = items.filter((s): s is string => !!s)
  return x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}

export function describeFloorOverlayShort(i: FloorOverlayDescriptionInput): string {
  const off = i.off ?? {}
  if (i.kind === 'plywood' ? off.ply : off.compound) return `Existing floor preparation, ${i.areaM2.toFixed(1)}m² (${i.kind === 'plywood' ? 'plywood' : 'self-levelling compound'} not included).`
  return i.kind === 'plywood'
    ? `${i.thicknessMm}mm plywood overlay to the existing floor, ${i.areaM2.toFixed(1)}m².`
    : `${i.thicknessMm}mm self-levelling compound over the existing floor, ${i.areaM2.toFixed(1)}m².`
}

export function describeFloorOverlay(i: FloorOverlayDescriptionInput): string {
  const off = i.off ?? {}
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
  const missing = listOf([
    off.ply && 'the plywood sheets', off.fixings && 'the screws and fixings', off.compound && 'the self-levelling compound', off.primer && 'the primer', off.edgeStrip && 'the edge foam strip',
  ])
  lines.push(`${mainOff ? '' : `The floor level rises by about ${i.thicknessMm}mm. `}Not included: the floor covering, or any repair to the floor beneath beyond filling small holes${i.kind === 'self-levelling' ? ' and drying time before a floor covering is laid' : ''}.${missing ? ` Also not included: ${missing}.` : ''}`)
  return lines.join('\n')
}
