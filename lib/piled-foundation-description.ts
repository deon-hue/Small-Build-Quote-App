// The words for a piled foundation on the quote: a short line (printed on the quote) and a full part-by-part description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

export interface PiledDescriptionInput {
  lengthM: number
  pileCount: number
  pileDiameterMm: number
  pileDepthMm: number
  beamWidthMm: number
  beamDepthMm: number
  /** e.g. "C30" */
  concreteMix: string
  voidFormer: boolean
  blindingMm: number
  /** the cost lines unticked in the breakdown: the words claim none of them (left out: everything is in the price) */
  off?: PiledOff
}

export interface PiledOff {
  piles?: boolean
  rig?: boolean
  excavator?: boolean
  spoil?: boolean
  blinding?: boolean
  voidFormer?: boolean
  formwork?: boolean
  cage?: boolean
  concrete?: boolean
  compaction?: boolean
}

const listWords = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

export function describePiledFoundationShort(i: PiledDescriptionInput): string {
  const off = i.off ?? {}
  const piles = off.piles ? '' : `${i.pileCount} piles (${i.pileDiameterMm}mm × ${(i.pileDepthMm / 1000).toFixed(1)}m)`
  const beam = off.concrete ? '' : `a ${i.beamWidthMm} × ${i.beamDepthMm}mm ${off.cage ? '' : 'reinforced '}${i.concreteMix} ground beam`
  const what = [piles, beam].filter(Boolean).join(' with ')
  const left = [off.piles ? 'the piles' : '', off.excavator ? 'machine excavation' : '', off.concrete ? 'the concrete for the ground beam' : ''].filter(Boolean)
  return `Piled foundation, ${i.lengthM.toFixed(1)}m${what ? `: ${what}` : ''}.${left.length ? ` Excluding ${listWords(left)}.` : ''}`
}

export function describePiledFoundation(i: PiledDescriptionInput): string {
  const off = i.off ?? {}
  const lines: string[] = []
  if (!off.piles) {
    const spoil = 'taking the soil from the piling away'
    const also = !off.rig ? `, including bringing the rig to site and removing it${off.spoil ? '' : `, and ${spoil}`}` : off.spoil ? '' : `, including ${spoil}`
    lines.push(`Install ${i.pileCount} piles, ${i.pileDiameterMm}mm in diameter and ${(i.pileDepthMm / 1000).toFixed(1)}m deep, along the line of the wall by a specialist piling contractor${also}.`)
  }
  lines.push(off.excavator ? 'Cut the piles down to level.' : 'Excavate a shallow trench along the piles for the beam and cut the piles down to level.')
  if (i.blindingMm > 0 && !off.blinding) lines.push(`Lay ${i.blindingMm}mm of blinding concrete in the bottom of the trench.`)
  if (i.voidFormer && !off.voidFormer) lines.push('Lay a void former under the beam, to take up any swelling of the ground.')
  const size = `${i.beamWidthMm} × ${i.beamDepthMm}mm ground beam`
  if (!off.formwork) lines.push(off.cage ? `Fix the shuttering to both faces of a ${size}.` : `Fix the shuttering to both faces of a ${size} and fit the reinforcement cage, tied to the pile heads.`)
  else if (!off.cage) lines.push(`Fit the reinforcement cage for the ${size}, tied to the pile heads.`)
  if (!off.concrete) lines.push(`Pour the ${i.concreteMix} ready-mixed concrete ground beam over the piles, level it${off.formwork ? '' : ', strike the shuttering'} and backfill round the beam.`)
  const left = [
    off.piles ? 'the piles' : '',
    off.rig ? 'bringing the piling rig to site and taking it away' : '',
    off.excavator ? 'excavating the beam trench by machine' : '',
    off.spoil ? 'taking the soil away from site' : '',
    off.blinding ? 'the blinding concrete' : '',
    off.voidFormer ? 'the void former' : '',
    off.formwork ? 'the shuttering' : '',
    off.cage ? 'the reinforcement cage' : '',
    off.concrete ? 'the ready-mixed concrete for the ground beam' : '',
    off.compaction ? 'mechanical compaction of the backfill' : '',
  ].filter(Boolean)
  lines.push(`Not included: ${left.map(x => `${x}, `).join('')}the engineer\'s design of the piles and beam, pile testing, any change to their size or number the engineer requires, or the walls built on the beam.`)
  return lines.join('\n')
}
