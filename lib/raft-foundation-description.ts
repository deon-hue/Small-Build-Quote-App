// The words for a raft foundation on the quote: a short line (printed on the quote) and a full part-by-part description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. Type-only imports from the engine (see CLAUDE.md): none needed.

export interface RaftDescriptionInput {
  lengthM: number
  widthM: number
  slabThicknessMm: number
  hardcoreMm: number
  blindingMm: number
  /** e.g. "C30" */
  concreteMix: string
  meshLayers: number
  edgeBeam: { widthMm: number; depthMm: number } | null
  underSlabInsulationMm: number
  edgeInsulation: boolean
  pumped: boolean
  /** the cost lines unticked in the breakdown: the words claim none of them (left out: everything is in the price) */
  off?: RaftOff
  /** labour is in the price: an unticked material is still laid, fixed or poured, and only its supply is left out (plant and carting away stay not included) */
  labour?: boolean
}

export interface RaftOff {
  excavator?: boolean
  spoil?: boolean
  hardcore?: boolean
  compaction?: boolean
  blinding?: boolean
  dpm?: boolean
  underSlabInsulation?: boolean
  edgeInsulation?: boolean
  formwork?: boolean
  mesh?: boolean
  chairs?: boolean
  concrete?: boolean
  pump?: boolean
}

const listWords = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

/** What the words may no longer claim: everything unticked, or with labour priced only what is not a material (the materials are still laid, fixed or poured). */
const claimOff = (i: RaftDescriptionInput): RaftOff => {
  const off = i.off ?? {}
  return i.labour ? { excavator: off.excavator, spoil: off.spoil, compaction: off.compaction, pump: off.pump } : off
}

export function describeRaftFoundationShort(i: RaftDescriptionInput): string {
  const off = i.off ?? {}
  const claim = claimOff(i)
  const parts = [
    claim.concrete ? '' : `${i.slabThicknessMm}mm ${i.concreteMix} ${claim.mesh || i.meshLayers === 0 ? '' : 'reinforced '}slab`,
    claim.hardcore || i.hardcoreMm <= 0 ? '' : `on ${i.hardcoreMm}mm of ${claim.compaction ? '' : 'compacted '}hardcore`,
    i.edgeBeam && !claim.concrete ? `with a thickened edge beam` : '',
  ].filter(Boolean)
  const left = [claim.excavator ? 'machine excavation' : '', claim.concrete ? 'the concrete' : ''].filter(Boolean)
  const supply = !i.labour ? [] : [off.concrete ? 'the concrete' : '', off.mesh && i.meshLayers > 0 ? 'the reinforcement mesh' : '', off.hardcore && i.hardcoreMm > 0 ? 'the hardcore' : ''].filter(Boolean)
  return `Raft foundation, ${i.lengthM.toFixed(1)}m × ${i.widthM.toFixed(1)}m (${(i.lengthM * i.widthM).toFixed(0)} m²)${parts.length ? `: ${parts.join(', ')}` : ''}.${left.length ? ` Excluding ${listWords(left)}.` : ''}${supply.length ? ` Supply of ${listWords(supply)} not included.` : ''}`
}

export function describeRaftFoundation(i: RaftDescriptionInput): string {
  const off = i.off ?? {}
  const claim = claimOff(i)
  const lines: string[] = []
  const area = `${i.lengthM.toFixed(1)}m × ${i.widthM.toFixed(1)}m area`
  if (!claim.excavator) lines.push(`Strip the topsoil and excavate the ${area} by machine to formation level${claim.spoil ? '' : ', taking the soil away from site'}.`)
  else if (!claim.spoil) lines.push('Take the excavated soil away from site.')
  const bed: string[] = []
  // (a thickness of 0 means none: nothing is said of it)
  if (!claim.hardcore && i.hardcoreMm > 0) bed.push(`${claim.compaction ? 'Lay' : 'Lay and compact'} ${i.hardcoreMm}mm of hardcore`)
  if (!claim.blinding && i.blindingMm > 0) bed.push(bed.length ? `then ${i.blindingMm}mm of sand blinding` : `Lay ${i.blindingMm}mm of sand blinding`)
  if (!claim.dpm) bed.push(bed.length ? 'and lay a damp-proof membrane over it, lapped and taped' : 'Lay a damp-proof membrane, lapped and taped')
  if (bed.length) lines.push(`${bed.join(', ')}.`)
  if (i.underSlabInsulationMm > 0 && !claim.underSlabInsulation) lines.push(`Lay ${i.underSlabInsulationMm}mm of insulation board ${claim.dpm ? '' : 'over the membrane, '}under the whole slab.`)
  if (i.edgeInsulation && !claim.edgeInsulation) lines.push('Fix edge insulation board round the perimeter.')
  const mesh = claim.mesh || i.meshLayers === 0 ? '' : `fix ${i.meshLayers === 1 ? 'one layer of A393 mesh' : 'two layers of A393 mesh (top and bottom)'}${claim.chairs ? '' : ' on chairs'}, lapped`
  if (!claim.formwork) lines.push(mesh ? `Form the edges and ${mesh}.` : 'Form the edges.')
  else if (mesh) lines.push(`${mesh.charAt(0).toUpperCase() + mesh.slice(1)}.`)
  if (i.edgeBeam && !claim.concrete) lines.push(`Form a thickened edge beam round the perimeter, ${i.edgeBeam.widthMm}mm wide and ${i.edgeBeam.depthMm}mm deep.`)
  if (!claim.concrete) lines.push(`Pour the ${i.slabThicknessMm}mm ${i.concreteMix} ready-mixed concrete slab${i.pumped && !claim.pump ? ' by pump' : ''}, level it and power-float the surface.`)
  const supply = (what: string, weStill: string) => (i.labour ? `the supply of ${what} (we ${weStill})` : what)
  const left = [
    off.excavator ? 'stripping the topsoil and excavating by machine' : '',
    off.spoil ? 'taking the soil away from site' : '',
    off.hardcore ? supply('the hardcore', 'lay it') : '',
    off.compaction ? 'mechanical compaction of the hardcore' : '',
    off.blinding ? supply('the sand blinding', 'lay it') : '',
    off.dpm ? supply('the damp-proof membrane', 'lay it') : '',
    off.underSlabInsulation ? supply('the insulation under the slab', 'lay it') : '',
    off.edgeInsulation ? supply('the edge insulation', 'fix it') : '',
    off.formwork ? supply('the edge formwork', 'fix it') : '',
    off.mesh ? supply('the reinforcement mesh', 'fix it') : '',
    off.chairs ? supply('the mesh chairs and spacers', 'fix them') : '',
    off.concrete ? supply(i.edgeBeam ? 'the ready-mixed concrete for the slab and edge beam' : 'the ready-mixed concrete for the slab', 'pour it') : '',
    off.pump ? 'pumping the concrete' : '',
  ].filter(Boolean)
  const changes = i.meshLayers === 0 ? 'any reinforcement or change to the thickness they require' : 'any changes to the mesh or thickness they require'
  lines.push(`Not included: ${left.map(x => `${x}, `).join('')}the engineer\'s design, ${changes}, services passing through the slab, or the walls and floor finishes on top of it.`)
  return lines.join('\n')
}
