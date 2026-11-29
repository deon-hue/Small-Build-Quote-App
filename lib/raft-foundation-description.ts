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

export function describeRaftFoundationShort(i: RaftDescriptionInput): string {
  const off = i.off ?? {}
  const parts = [
    off.concrete ? '' : `${i.slabThicknessMm}mm ${i.concreteMix} ${off.mesh ? '' : 'reinforced '}slab`,
    off.hardcore ? '' : `on ${i.hardcoreMm}mm of ${off.compaction ? '' : 'compacted '}hardcore`,
    i.edgeBeam && !off.concrete ? `with a thickened edge beam` : '',
  ].filter(Boolean)
  const left = [off.excavator ? 'machine excavation' : '', off.concrete ? 'the concrete' : ''].filter(Boolean)
  return `Raft foundation, ${i.lengthM.toFixed(1)}m × ${i.widthM.toFixed(1)}m (${(i.lengthM * i.widthM).toFixed(0)} m²)${parts.length ? `: ${parts.join(', ')}` : ''}.${left.length ? ` Excluding ${listWords(left)}.` : ''}`
}

export function describeRaftFoundation(i: RaftDescriptionInput): string {
  const off = i.off ?? {}
  const lines: string[] = []
  const area = `${i.lengthM.toFixed(1)}m × ${i.widthM.toFixed(1)}m area`
  if (!off.excavator) lines.push(`Strip the topsoil and excavate the ${area} by machine to formation level${off.spoil ? '' : ', taking the soil away from site'}.`)
  else if (!off.spoil) lines.push('Take the excavated soil away from site.')
  const bed: string[] = []
  if (!off.hardcore) bed.push(`${off.compaction ? 'Lay' : 'Lay and compact'} ${i.hardcoreMm}mm of hardcore`)
  if (!off.blinding) bed.push(bed.length ? `then ${i.blindingMm}mm of sand blinding` : `Lay ${i.blindingMm}mm of sand blinding`)
  if (!off.dpm) bed.push(bed.length ? 'and lay a damp-proof membrane over it, lapped and taped' : 'Lay a damp-proof membrane, lapped and taped')
  if (bed.length) lines.push(`${bed.join(', ')}.`)
  if (i.underSlabInsulationMm > 0 && !off.underSlabInsulation) lines.push(`Lay ${i.underSlabInsulationMm}mm of insulation board ${off.dpm ? '' : 'over the membrane, '}under the whole slab.`)
  if (i.edgeInsulation && !off.edgeInsulation) lines.push('Fix edge insulation board round the perimeter.')
  const mesh = off.mesh ? '' : `fix ${i.meshLayers === 0 ? 'no reinforcement mesh' : i.meshLayers === 1 ? 'one layer of A393 mesh' : 'two layers of A393 mesh (top and bottom)'}${off.chairs ? '' : ' on chairs'}${i.meshLayers === 0 ? '' : ', lapped'}`
  if (!off.formwork) lines.push(mesh ? `Form the edges and ${mesh}.` : 'Form the edges.')
  else if (mesh && i.meshLayers > 0) lines.push(`${mesh.charAt(0).toUpperCase() + mesh.slice(1)}.`)
  if (i.edgeBeam && !off.concrete) lines.push(`Form a thickened edge beam round the perimeter, ${i.edgeBeam.widthMm}mm wide and ${i.edgeBeam.depthMm}mm deep.`)
  if (!off.concrete) lines.push(`Pour the ${i.slabThicknessMm}mm ${i.concreteMix} ready-mixed concrete slab${i.pumped && !off.pump ? ' by pump' : ''}, level it and power-float the surface.`)
  const left = [
    off.excavator ? 'stripping the topsoil and excavating by machine' : '',
    off.spoil ? 'taking the soil away from site' : '',
    off.hardcore ? 'the hardcore' : '',
    off.compaction ? 'mechanical compaction of the hardcore' : '',
    off.blinding ? 'the sand blinding' : '',
    off.dpm ? 'the damp-proof membrane' : '',
    off.underSlabInsulation ? 'the insulation under the slab' : '',
    off.edgeInsulation ? 'the edge insulation' : '',
    off.formwork ? 'the edge formwork' : '',
    off.mesh ? 'the reinforcement mesh' : '',
    off.chairs ? 'the mesh chairs and spacers' : '',
    off.concrete ? (i.edgeBeam ? 'the ready-mixed concrete for the slab and edge beam' : 'the ready-mixed concrete for the slab') : '',
    off.pump ? 'pumping the concrete' : '',
  ].filter(Boolean)
  lines.push(`Not included: ${left.map(x => `${x}, `).join('')}the engineer\'s design, any changes to the mesh or thickness they require, services passing through the slab, or the walls and floor finishes on top of it.`)
  return lines.join('\n')
}
