// The customer-facing description of the fascia, soffit and barge boards (Roof → Fascias, Soffits & Barge
// Boards) — what's supplied and fitted, part by part. Kept as its own pure function so its wording can be
// tested, and so the calculator's own screen stays about the calculator.

import type { BoardMaterial, FasciaDepth, SoffitWidth } from './fascia-soffit-units'

// Its own copy of the labels — see lib/rooflight-description.ts for why: every lib/*-description.ts module
// here only takes type imports from the engine it describes.
const MATERIAL_LABEL: Record<BoardMaterial, string> = {
  upvc: 'uPVC',
  timber: 'timber, painted',
  composite: 'composite (fibre cement)',
}

export interface FasciaSoffitDescriptionInput {
  eavesLm: number
  vergeLm: number
  fasciaMaterial: BoardMaterial
  fasciaDepthMm: FasciaDepth
  soffitMaterial: BoardMaterial
  soffitVented: boolean
  soffitWidthMm: SoffitWidth
  bargeMaterial: BoardMaterial
  /** What is unticked, so the words do not promise it. Left out, the words are as they always were. */
  off?: FasciaSoffitOff
}

/** Each true means every cost line of that kind is unticked in the breakdown. */
export interface FasciaSoffitOff { fascia?: boolean; soffit?: boolean; vent?: boolean; barge?: boolean; corners?: boolean; stopEnds?: boolean; joints?: boolean }

const listOf = (items: (string | false | undefined)[]) => {
  const x = items.filter((s): s is string => !!s)
  return x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}

export function describeFasciaSoffitShort(i: FasciaSoffitDescriptionInput): string {
  const off = i.off ?? {}
  const bits: string[] = []
  if (i.eavesLm > 0) {
    const vented = i.soffitVented ? 'vented ' : ''
    if (!off.fascia && !off.soffit) bits.push(`${MATERIAL_LABEL[i.fasciaMaterial]} fascia and ${vented}soffit, ${i.eavesLm.toFixed(1)}m`)
    else if (!off.fascia) bits.push(`${MATERIAL_LABEL[i.fasciaMaterial]} fascia, ${i.eavesLm.toFixed(1)}m`)
    else if (!off.soffit) bits.push(`${MATERIAL_LABEL[i.soffitMaterial]} ${vented}soffit, ${i.eavesLm.toFixed(1)}m`)
  }
  if (i.vergeLm > 0 && !off.barge) bits.push(`${MATERIAL_LABEL[i.bargeMaterial]} barge board, ${i.vergeLm.toFixed(1)}m`)
  const left = listOf([i.eavesLm > 0 && off.fascia && 'fascia', i.eavesLm > 0 && off.soffit && 'soffit', i.vergeLm > 0 && off.barge && 'barge board'])
  if (bits.length === 0) return left ? `Fascias, soffits and barge boards (${left} not included).` : 'Fascias, soffits and barge boards — none set yet.'
  return `${bits.join(' and ')}${left ? ` (${left} not included)` : ''}.`
}

export function describeFasciaSoffit(i: FasciaSoffitDescriptionInput): string {
  if (i.eavesLm === 0 && i.vergeLm === 0) return 'No edges are set to eaves or verge yet, so nothing is included here.'
  const off = i.off ?? {}
  const lines: string[] = []
  if (i.eavesLm > 0) {
    if (!off.fascia) lines.push(
      `Fascia: ${i.eavesLm.toFixed(1)}m of ${MATERIAL_LABEL[i.fasciaMaterial]} fascia board, ${i.fasciaDepthMm}mm deep, fixed along the eaves — the gutter is fixed to it, priced separately.`,
    )
    if (!off.soffit) lines.push(
      `Soffit: ${i.eavesLm.toFixed(1)}m of ${MATERIAL_LABEL[i.soffitMaterial]} soffit board, ${i.soffitWidthMm}mm wide, boxing in the underside of the eaves` +
      `${i.soffitVented && !off.vent ? ', with a continuous vent strip for roof ventilation' : ''}.`,
    )
    else if (i.soffitVented && !off.vent) lines.push(`Soffit vent strip: ${i.eavesLm.toFixed(1)}m of continuous vent strip along the eaves for roof ventilation.`)
  }
  if (i.vergeLm > 0 && !off.barge) {
    lines.push(`Barge board: ${i.vergeLm.toFixed(1)}m of ${MATERIAL_LABEL[i.bargeMaterial]} barge board to the verge.`)
  }
  if (!off.corners && !off.stopEnds && !off.joints) lines.push('Corner trims, end caps and joint trims are included where the runs meet or stop.')
  else {
    const kept = listOf([!off.corners && 'corner trims', !off.stopEnds && 'end caps', !off.joints && 'joint trims'])
    if (kept) lines.push(`${kept.charAt(0).toUpperCase()}${kept.slice(1)} are included where the runs meet or stop.`)
  }
  const missing = listOf([
    off.fascia && 'the fascia board', off.soffit && 'the soffit board', off.vent && 'the soffit vent strip', off.barge && 'the barge board',
    off.corners && 'the corner trims', off.stopEnds && 'the end caps', off.joints && 'the joint trims',
  ])
  lines.push(`Not included: the roof structure, covering and drainage, which are priced separately.${missing ? ` Also not included: ${missing}.` : ''}`)
  return lines.join('\n')
}
