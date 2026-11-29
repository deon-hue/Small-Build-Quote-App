// The customer-facing description of a pitched roof covering (Roof → Roof Coverings, pitched) — what's
// supplied and fitted. Kept as its own pure function so its wording can be tested, and so the calculator's
// own screen stays about the calculator. Type-only import from the engine, like every lib/*-description.ts
// module here — see lib/rooflight-description.ts for why.

import type { PitchedCoveringMaterial } from './pitched-roof-covering'

const MATERIAL_PHRASE: Record<PitchedCoveringMaterial, string> = {
  'concrete-tile': 'concrete interlocking tiles',
  'clay-tile': 'plain clay tiles',
  'natural-slate': 'natural slate',
  'fibre-cement-slate': 'fibre cement slate',
}

export interface PitchedRoofCoveringDescriptionInput {
  material: PitchedCoveringMaterial
  slopeAreaM2: number
  battenGaugeMm: number
  ridgeLm: number
  hipLm: number
  vergeLm: number
  abutmentLm: number
  /** how the flashing reads ("code 4 lead flashing"); absent = "lead flashing" */
  flashingPhrase?: string
  /** lead soakers up a sloping abutment */
  soakerCount?: number
  /** where the roof joins an existing roof: valley lining, the flashing along the join, and the existing tiling made good */
  valleyLm?: number
  joinAbutmentLm?: number
  makeGoodM2?: number
  /** the eaves support tray along the eaves, m (named when it is priced) */
  eavesLm?: number
  /** What is unticked, so the words do not promise it. Left out, the words are as they always were. */
  off?: PitchedCoveringOff
  /** True when labour is priced: an unticked material is then still fitted by us, and only its supply is left out. */
  labourPriced?: boolean
  /** What goes under the battens; a breather membrane when not given. */
  underlay?: 'breather' | 'felt'
}

/** Each true means every cost line of that kind is unticked in the breakdown. */
export interface PitchedCoveringOff {
  membrane?: boolean; battens?: boolean; covering?: boolean; ridge?: boolean; hipCap?: boolean; verge?: boolean
  /** the flashing along a wall or a join */
  flashing?: boolean
  soakers?: boolean; chase?: boolean; valley?: boolean; makeGood?: boolean; eaves?: boolean
}

const listOf = (items: (string | false | undefined)[]) => {
  const x = items.filter((s): s is string => !!s)
  return x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}

export function describePitchedRoofCoveringShort(i: PitchedRoofCoveringDescriptionInput): string {
  if (i.slopeAreaM2 === 0) return 'Pitched roof covering — not set up yet.'
  // with labour priced every line is still fitted: the line claims them all and notes whose supply is left out
  const un = i.off ?? {}
  const off: PitchedCoveringOff = i.labourPriced ? {} : un
  const gauge = off.battens ? '' : ` at a ${i.battenGaugeMm}mm gauge`
  const area = i.slopeAreaM2.toFixed(1)
  const bits: string[] = [!off.covering ? `${MATERIAL_PHRASE[i.material]}, ${area}m²${gauge}` : off.battens ? `${area}m² of roof slope` : `battens${gauge}, ${area}m²`]
  if (i.ridgeLm > 0 && !off.ridge) bits.push(`${i.ridgeLm.toFixed(1)}m ridge`)
  if (i.hipLm > 0 && !off.hipCap) bits.push(`${i.hipLm.toFixed(1)}m hips`)
  if (i.vergeLm > 0 && !off.verge) bits.push(`${i.vergeLm.toFixed(1)}m verge`)
  if (i.abutmentLm > 0 && !off.flashing) bits.push(`${i.abutmentLm.toFixed(1)}m abutment flashing`)
  if ((i.valleyLm ?? 0) > 0 && !off.valley) bits.push(`${(i.valleyLm ?? 0).toFixed(1)}m of lead valleys`)
  const left = listOf([un.covering && MATERIAL_PHRASE[i.material], un.battens && 'battens', ...(i.labourPriced ? [
    i.ridgeLm > 0 && un.ridge && 'ridge capping', i.hipLm > 0 && un.hipCap && 'hip capping', i.vergeLm > 0 && un.verge && 'verge trim', i.abutmentLm > 0 && un.flashing && 'abutment flashing',
    (i.valleyLm ?? 0) > 0 && un.valley && 'valley linings',
  ] : [])])
  return `Pitched roof covering: ${bits.join(', ')}${left ? ` (${i.labourPriced ? 'supply of ' : ''}${left} not included)` : ''}.`
}

export function describePitchedRoofCovering(i: PitchedRoofCoveringDescriptionInput): string {
  if (i.slopeAreaM2 === 0) return 'Nothing is set up yet, so there is nothing to describe.'
  const off: PitchedCoveringOff = i.labourPriced ? {} : i.off ?? {}
  const felt = i.underlay === 'felt'
  const lines: string[] = []
  const under = listOf([!off.battens && `battens at a ${i.battenGaugeMm}mm gauge`, !off.membrane && (felt ? 'roofing felt' : 'a breather membrane')])
  if (!off.covering) lines.push(`Covering: ${MATERIAL_PHRASE[i.material]}${under ? ` over ${under}` : ''}, ${i.slopeAreaM2.toFixed(1)}m² in all.`)
  else if (under) lines.push(`Under the covering: ${under}, ${i.slopeAreaM2.toFixed(1)}m² in all.`)
  const trims: string[] = []
  if (i.ridgeLm > 0 && !off.ridge) trims.push(`${i.ridgeLm.toFixed(1)}m of ridge capping`)
  if (i.hipLm > 0 && !off.hipCap) trims.push(`${i.hipLm.toFixed(1)}m of hip capping`)
  if (i.vergeLm > 0 && !off.verge) trims.push(`${i.vergeLm.toFixed(1)}m of verge`)
  const joinFlash = i.joinAbutmentLm ?? 0
  const wallFlash = Math.max(0, i.abutmentLm - joinFlash)
  if (wallFlash > 0) {
    const soakerCount = off.soakers ? 0 : (i.soakerCount ?? 0)
    const soakers = soakerCount > 0 ? `, with ${soakerCount} soakers` : ''
    if (!off.flashing) trims.push(`${wallFlash.toFixed(1)}m of ${i.flashingPhrase ?? 'lead flashing'} where the roof meets a wall${soakers}${off.chase ? '' : ', chased into the brickwork and pointed'}`)
    else if (soakerCount > 0) trims.push(`${soakerCount} lead soakers where the roof meets a wall`)
  }
  if (joinFlash > 0 && !off.flashing) trims.push(`${joinFlash.toFixed(1)}m of ${i.flashingPhrase ?? 'lead flashing'} where the new roof meets the existing roof`)
  if ((i.valleyLm ?? 0) > 0 && !off.valley) trims.push(`${(i.valleyLm ?? 0).toFixed(1)}m of lead-lined valleys`)
  if ((i.eavesLm ?? 0) > 0 && !off.eaves) trims.push(`${(i.eavesLm ?? 0).toFixed(1)}m of eaves support tray`)
  if (trims.length) {
    const joined = trims.length > 1 ? `${trims.slice(0, -1).join(', ')} and ${trims[trims.length - 1]}` : trims[0]
    lines.push(`Trims: ${joined}.`)
  }
  if ((i.makeGoodM2 ?? 0) > 0 && !off.makeGood) lines.push(`Where the new roof joins the existing roof, about ${(i.makeGoodM2 ?? 0).toFixed(1)}m² of the existing tiling is lifted and relaid, with any broken tiles replaced.`)
  // every line here is a material: with labour priced it is only its supply that is left out
  const un = i.off ?? {}
  const unticked = [
    un.covering && `the ${MATERIAL_PHRASE[i.material]}`, un.battens && 'the battens', un.membrane && (felt ? 'the roofing felt' : 'the roofing membrane'), un.ridge && 'the ridge capping', un.hipCap && 'the hip capping',
    un.verge && 'the verge trim', un.flashing && 'the flashing', un.soakers && 'the lead soakers', un.chase && 'the wedges, mortar and sealant for the flashing chase',
    un.valley && 'the valley linings', un.makeGood && (i.labourPriced ? 'the replacement materials to make good the existing roof at the join' : 'making good the existing tiling at the join'), un.eaves && 'the eaves support trays',
  ].filter((s): s is string => !!s)
  const missing = i.labourPriced && unticked.length ? `the supply of ${listOf(unticked)} (we fit it)` : listOf(unticked)
  lines.push(`Not included: the roof structure, gutters and downpipes, and any fascia, soffit and barge boards.${missing ? ` Also not included: ${missing}.` : ''}`)
  return lines.join('\n')
}
