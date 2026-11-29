// The words for a concrete slab floor on the quote: a short line (printed on the quote) and a full part-by-part description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

export interface ConcreteSlabDescriptionInput {
  areaM2: number
  digDepthMm: number
  hardcoreMm: number
  blindingMm: number
  dpm: boolean
  insulationMm: number
  slabMm: number
  /** e.g. "C25" */
  mix: string
  meshLayers: number
  edgeStrip: boolean
  powerFloat: boolean
  placing: 'direct' | 'pump' | 'barrow'
  /** the Insulated Concrete Floor sub-phase: named as such, and its insulation said to be high-performance */
  insulated?: boolean
  /** What is unticked in the cost breakdown, so the words do not promise it. Left out, the words are as they always were. */
  off?: ConcreteSlabOff
  /** True when labour is priced: an unticked material is then still laid or fitted by us, and only its supply is left out. */
  labourPriced?: boolean
}

/** Each true means every cost line of that kind is unticked. */
export interface ConcreteSlabOff {
  /** the digger with its operator */
  excavator?: boolean
  spoil?: boolean; hardcore?: boolean; blinding?: boolean; dpm?: boolean; insulation?: boolean; edgeStrip?: boolean; mesh?: boolean; spacers?: boolean; concrete?: boolean
  pump?: boolean; barrows?: boolean; powerFloat?: boolean
}

const listOf = (items: (string | false | undefined)[]) => {
  const x = items.filter((s): s is string => !!s)
  return x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}

// What the words must leave out: with labour priced our materials are still laid, so only the plant and services drop their claims
const claimsOff = (i: ConcreteSlabDescriptionInput): ConcreteSlabOff => {
  const un = i.off ?? {}
  return i.labourPriced ? { excavator: un.excavator, spoil: un.spoil, pump: un.pump, barrows: un.barrows, powerFloat: un.powerFloat } : un
}

export function describeConcreteSlabFloorShort(i: ConcreteSlabDescriptionInput): string {
  const un = i.off ?? {}
  const off = claimsOff(i)
  const parts: string[] = []
  if (!off.concrete) parts.push(`${i.slabMm}mm ${i.mix} concrete slab`)
  if (i.hardcoreMm > 0 && !off.hardcore) parts.push(off.concrete ? `${i.hardcoreMm}mm of compacted hardcore` : `on ${i.hardcoreMm}mm of compacted hardcore`)
  if (i.insulationMm > 0 && !off.insulation) parts.push(off.concrete ? `${i.insulationMm}mm insulation` : `with ${i.insulationMm}mm insulation`)
  const name = off.concrete ? 'Floor slab preparation' : i.insulated && i.insulationMm > 0 && !off.insulation ? 'Insulated concrete floor' : 'Concrete floor slab'
  const left = listOf([un.concrete && 'concrete', i.hardcoreMm > 0 && un.hardcore && 'hardcore', i.insulationMm > 0 && un.insulation && 'insulation'])
  return `${name}, ${i.areaM2.toFixed(1)}m²${parts.length ? `: ${parts.join(', ')}` : ''}${left ? ` (${i.labourPriced ? 'supply of ' : ''}${left} not included)` : ''}.`
}

export function describeConcreteSlabFloor(i: ConcreteSlabDescriptionInput): string {
  const un = i.off ?? {}
  const off = claimsOff(i)
  const lines: string[] = []
  if (i.digDepthMm > 0) {
    if (!off.excavator) lines.push(`Excavate the ${i.areaM2.toFixed(1)}m² floor area by machine to formation level (about ${i.digDepthMm}mm down)${off.spoil ? '' : ', taking the soil away from site'}.`)
    else if (!off.spoil) lines.push('Take the dug soil away from site.')
  }
  if (i.hardcoreMm > 0 && !off.hardcore) lines.push(`Lay and compact ${i.hardcoreMm}mm of hardcore in layers.`)
  if (i.blindingMm > 0 && !off.blinding) lines.push(`Blind the ${i.hardcoreMm > 0 && !off.hardcore ? 'hardcore' : 'ground'} with ${i.blindingMm}mm of sand.`)
  if (i.dpm && !off.dpm) lines.push('Lay a damp-proof membrane over it, lapped and taped.')
  if (i.insulationMm > 0 && !off.insulation) lines.push(`Lay ${i.insulationMm}mm of ${i.insulated ? 'high-performance PIR' : 'rigid'} insulation board under the slab.`)
  if (i.edgeStrip && !off.edgeStrip) lines.push('Fit edge insulation strip round the edges of the slab, against the walls.')
  if (i.meshLayers > 0 && !off.mesh) lines.push(`Fix ${i.meshLayers === 1 ? 'one layer' : 'two layers'} of reinforcing mesh${off.spacers ? '' : ' on spacers'}, lapped.`)
  const byPump = i.placing === 'pump' && !off.pump
  const byBarrow = i.placing === 'barrow' && !off.barrows
  const how = byPump ? ', placed by pump' : byBarrow ? ', carried in by wheelbarrow' : ''
  const float = i.powerFloat && !off.powerFloat
  if (!off.concrete) lines.push(`Pour ${i.slabMm}mm of ${i.mix} ready-mixed concrete over ${i.areaM2.toFixed(1)}m²${how}, and level it${float ? ' and power-float the surface' : ''}.`)
  else {
    if (byPump) lines.push('The concrete is placed by pump.')
    if (byBarrow) lines.push('The concrete is carried in by wheelbarrow.')
    if (float) lines.push('Power-float the surface of the slab.')
  }
  const materials = [
    un.hardcore && 'the hardcore', un.blinding && 'the sand blinding', un.dpm && 'the damp-proof membrane', un.insulation && 'the insulation board', un.edgeStrip && 'the edge insulation strip',
    un.mesh && 'the reinforcing mesh', un.spacers && 'the mesh spacers and chairs', un.concrete && 'the concrete',
  ]
  const ours = listOf(materials)
  const missing = listOf([
    i.digDepthMm > 0 && un.excavator && 'digging out the floor', i.digDepthMm > 0 && un.spoil && 'taking the soil away', ...(i.labourPriced ? [] : materials),
    un.pump && 'the concrete pump', un.barrows && 'the wheelbarrow hire', un.powerFloat && 'power-floating the surface', i.labourPriced && ours && `the supply of ${ours} (we fit it)`,
  ])
  lines.push(`Not included: any screed or floor covering on top of the slab, services passing through the slab, or an engineer\'s design and any changes to the thickness or mesh they require.${missing ? ` Also not included: ${missing}.` : ''}`)
  return lines.join('\n')
}
