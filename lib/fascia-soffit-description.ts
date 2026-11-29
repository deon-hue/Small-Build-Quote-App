// The customer-facing description of the fascia, soffit and barge boards (Roof → Fascias, Soffits & Barge
// Boards) — what's supplied and fitted, part by part. Kept as its own pure function so its wording can be
// tested, and so the calculator's own screen stays about the calculator.

import type { BoardMaterial, FasciaDepth, SoffitWidth } from './fascia-soffit-units'

// Its own copy of the labels — see lib/rooflight-description.ts for why: every lib/*-description.ts module
// here only takes type imports from the engine it describes.
const MATERIAL_LABEL: Record<BoardMaterial, string> = {
  upvc: 'uPVC',
  timber: 'timber', // no painting is priced, so the words never say painted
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
  /** True when labour is priced: an unticked material is then still fitted by us, and only its supply is left out. */
  labourPriced?: boolean
}

/** Each true means every cost line of that kind is unticked in the breakdown. */
export interface FasciaSoffitOff { fascia?: boolean; soffit?: boolean; vent?: boolean; barge?: boolean; corners?: boolean; stopEnds?: boolean; joints?: boolean }

const listOf = (items: (string | false | undefined)[]) => {
  const x = items.filter((s): s is string => !!s)
  return x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}

export function describeFasciaSoffitShort(i: FasciaSoffitDescriptionInput): string {
  // with labour priced every board is still fitted: the line claims them all and notes whose supply is left out
  const un = i.off ?? {}
  const off: FasciaSoffitOff = i.labourPriced ? {} : un
  const bits: string[] = []
  if (i.eavesLm > 0) {
    const vented = i.soffitVented ? 'vented ' : ''
    const soffitMaterial = i.soffitMaterial === i.fasciaMaterial ? '' : `${MATERIAL_LABEL[i.soffitMaterial]} `
    if (!off.fascia && !off.soffit) bits.push(`${MATERIAL_LABEL[i.fasciaMaterial]} fascia and ${soffitMaterial}${vented}soffit, ${i.eavesLm.toFixed(1)}m`)
    else if (!off.fascia) bits.push(`${MATERIAL_LABEL[i.fasciaMaterial]} fascia, ${i.eavesLm.toFixed(1)}m`)
    else if (!off.soffit) bits.push(`${MATERIAL_LABEL[i.soffitMaterial]} ${vented}soffit, ${i.eavesLm.toFixed(1)}m`)
  }
  if (i.vergeLm > 0 && !off.barge) bits.push(`${MATERIAL_LABEL[i.bargeMaterial]} barge board, ${i.vergeLm.toFixed(1)}m`)
  const left = listOf([i.eavesLm > 0 && un.fascia && 'fascia', i.eavesLm > 0 && un.soffit && 'soffit', i.vergeLm > 0 && un.barge && 'barge board'])
  const note = left ? ` (${i.labourPriced ? 'supply of ' : ''}${left} not included)` : ''
  if (bits.length === 0) return left ? `Fascias, soffits and barge boards${note}.` : 'Fascias, soffits and barge boards — none set yet.'
  return `${bits.join(' and ')}${note}.`
}

export function describeFasciaSoffit(i: FasciaSoffitDescriptionInput): string {
  if (i.eavesLm === 0 && i.vergeLm === 0) return 'No edges are set to eaves or verge yet, so nothing is included here.'
  const un = i.off ?? {}
  const off: FasciaSoffitOff = i.labourPriced ? {} : un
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
  const trimsToFit = !!i.labourPriced && !!(un.corners || un.stopEnds || un.joints)
  if (!off.corners && !off.stopEnds && !off.joints) lines.push(`Corner trims, end caps and joint trims are ${trimsToFit ? 'fitted' : 'included'} where the runs meet or stop.`)
  else {
    const kept = listOf([!off.corners && 'corner trims', !off.stopEnds && 'end caps', !off.joints && 'joint trims'])
    if (kept) lines.push(`${kept.charAt(0).toUpperCase()}${kept.slice(1)} are included where the runs meet or stop.`)
  }
  // every line here is a material: with labour priced it is only its supply that is left out
  const unticked = [
    un.fascia && 'the fascia board', un.soffit && 'the soffit board', un.vent && 'the soffit vent strip', un.barge && 'the barge board',
    un.corners && 'the corner trims', un.stopEnds && 'the end caps', un.joints && 'the joint trims',
  ].filter((s): s is string => !!s)
  const missing = i.labourPriced && unticked.length ? `the supply of ${listOf(unticked)} (we fit it)` : listOf(unticked)
  lines.push(`Not included: the roof structure, covering and drainage, which are priced separately.${missing ? ` Also not included: ${missing}.` : ''}`)
  return lines.join('\n')
}
