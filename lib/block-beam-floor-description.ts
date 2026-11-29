// The words for a block and beam floor on the quote: a short line (printed on the quote) and a full part-by-part description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

export interface BlockBeamDescriptionInput {
  areaM2: number
  spanM: number
  beamCount: number
  extraBeams: number
  centresMm: number
  digDepthMm: number
  hardcoreMm: number
  blindingMm: number
  insulationMm: number
  dpm: boolean
  edgeStrip: boolean
  dpcAtBearings: boolean
  crane: boolean
  /** What is unticked in the cost breakdown, so the words do not promise it. Left out, the words are as they always were. */
  off?: BlockBeamOff
  /** True when labour is priced: an unticked material is then still laid or fitted by us, and only its supply is left out. */
  labourPriced?: boolean
}

/** Each true means every cost line of that kind is unticked. */
export interface BlockBeamOff {
  /** the digger with its operator */
  excavator?: boolean
  spoil?: boolean; hardcore?: boolean; blinding?: boolean; dpc?: boolean; beams?: boolean; blocks?: boolean; grout?: boolean; insulation?: boolean; dpm?: boolean; edgeStrip?: boolean; crane?: boolean
}

const listOf = (items: (string | false | undefined)[]) => {
  const x = items.filter((s): s is string => !!s)
  return x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}

// What the words must leave out: with labour priced our materials are still laid, so only the plant and services drop their claims
const claimsOff = (i: BlockBeamDescriptionInput): BlockBeamOff => {
  const un = i.off ?? {}
  return i.labourPriced ? { excavator: un.excavator, spoil: un.spoil, crane: un.crane } : un
}

export function describeBlockBeamFloorShort(i: BlockBeamDescriptionInput): string {
  const un = i.off ?? {}
  const off = claimsOff(i)
  const beams = off.beams ? '' : `precast concrete beams at ${i.centresMm}mm centres spanning ${i.spanM.toFixed(1)}m${off.blocks ? '' : ' with concrete block infill'}`
  const blocks = off.beams && !off.blocks ? 'concrete block infill' : ''
  const insulation = i.insulationMm > 0 && !off.insulation ? `${i.insulationMm}mm insulation` : ''
  const main = beams || blocks
  const body = main && insulation ? `${main}, and ${insulation}` : main || insulation
  const left = listOf([un.beams && 'beams', un.blocks && 'infill blocks', i.insulationMm > 0 && un.insulation && 'insulation'])
  return `Block and beam floor, ${i.areaM2.toFixed(1)}m²${body ? `: ${body}` : ''}${left ? ` (${i.labourPriced ? 'supply of ' : ''}${left} not included)` : ''}.`
}

export function describeBlockBeamFloor(i: BlockBeamDescriptionInput): string {
  const un = i.off ?? {}
  const off = claimsOff(i)
  const lines: string[] = []
  if (i.digDepthMm > 0) {
    if (!off.excavator) lines.push(`Excavate the ${i.areaM2.toFixed(1)}m² floor area by machine (about ${i.digDepthMm}mm down)${off.spoil ? '' : ', taking the soil away from site'}.`)
    else if (!off.spoil) lines.push('Take the dug soil away from site.')
  }
  if (i.hardcoreMm > 0 && !off.hardcore) lines.push(`Lay and compact ${i.hardcoreMm}mm of hardcore${i.blindingMm > 0 && !off.blinding ? ` and blind it with ${i.blindingMm}mm of sand` : ''} to the ground under the floor.`)
  else if (i.hardcoreMm > 0 && i.blindingMm > 0 && !off.blinding) lines.push(`Blind the ground under the floor with ${i.blindingMm}mm of sand.`)
  if (i.dpcAtBearings && !off.dpc) lines.push('Lay DPC under the ends of the beams where they bear on the walls.')
  const crane = i.crane && !off.crane
  if (!off.beams) lines.push(`${i.labourPriced && un.beams ? 'Lay' : 'Supply and lay'} ${i.beamCount + i.extraBeams} precast prestressed concrete beams at ${i.centresMm}mm centres spanning ${i.spanM.toFixed(1)}m${i.extraBeams > 0 ? ` (including ${i.extraBeams} extra beam${i.extraBeams === 1 ? '' : 's'} under walls)` : ''}${crane ? ', lifted into place by crane' : ''}.`)
  else if (crane) lines.push('Lift the beams into place by crane.')
  if (!off.blocks) lines.push(off.grout ? 'Lay dense concrete infill blocks between the beams.' : 'Lay dense concrete infill blocks between the beams and grout the joints, leaving the floor flat and ready to take insulation and screed.')
  else if (!off.grout) lines.push('Grout the joints between the infill blocks.')
  if (i.insulationMm > 0 && !off.insulation) lines.push(`Lay ${i.insulationMm}mm of rigid insulation board over the blocks.`)
  if (i.dpm && !off.dpm) lines.push('Lay a damp-proof membrane over the floor, lapped and taped.')
  if (i.edgeStrip && !off.edgeStrip) lines.push('Fit edge insulation strip round the edges of the floor, against the walls.')
  const materials = [
    un.hardcore && 'the hardcore', un.blinding && 'the sand blinding', un.dpc && 'the DPC under the beam ends', un.beams && 'the beams', un.blocks && 'the infill blocks', un.grout && 'the grout',
    un.insulation && 'the insulation board', un.dpm && 'the damp-proof membrane', un.edgeStrip && 'the edge insulation strip',
  ]
  const ours = listOf(materials)
  const missing = listOf([
    i.digDepthMm > 0 && un.excavator && 'digging out the floor', i.digDepthMm > 0 && un.spoil && 'taking the soil away', ...(i.labourPriced ? [] : materials),
    un.crane && 'the crane to lift the beams', i.labourPriced && ours && `the supply of ${ours} (we fit it)`,
  ])
  lines.push(`Not included: the walls and sleeper walls the beams bear on and the vents through them (priced separately), the screed or floor covering on top (priced separately), or the beam supplier\'s design if the floor needs more than standard beams.${missing ? ` Also not included: ${missing}.` : ''}`)
  return lines.join('\n')
}
