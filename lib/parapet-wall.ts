// The parapet wall calculator's choices that aren't geometry: what caps the wall, the customer's description of
// it, and the bricklayer's labour. Kept apart so they can be tested. Coping products are GENERIC with SAMPLE
// rates — editable in the calculator's breakdown like every calculator here.

import type { ParapetBuildType } from './assembly-calc'

export type CopingType = 'concrete' | 'stone-recon' | 'stone-natural' | 'brick-on-edge' | 'aluminium' | 'lead'

export const COPING_LABEL: Record<CopingType, string> = {
  'concrete':      'Concrete coping stones',
  'stone-recon':   'Reconstituted stone coping',
  'stone-natural': 'Natural stone coping',
  'brick-on-edge': 'Bricks on edge (soldier course)',
  'aluminium':     'Aluminium coping (powder-coated)',
  'lead':          'Lead capping on a ply base',
}

/** How the capping reads in the customer's description. */
export const COPING_DESCRIPTION: Record<CopingType, string> = {
  'concrete':      'concrete coping stones',
  'stone-recon':   'reconstituted stone coping',
  'stone-natural': 'natural stone coping',
  'brick-on-edge': 'a course of bricks laid on edge',
  'aluminium':     'a powder-coated aluminium coping',
  'lead':          'a Code 4 lead capping on a plywood base',
}

export const COPING_TYPES = Object.keys(COPING_LABEL) as CopingType[]

export const BUILD_LABEL: Record<ParapetBuildType, string> = {
  'cavity-brick-block': 'Cavity — brick outer, block inner',
  'solid-block':        'Solid block laid flat, rendered',
  'solid-brick':        'Solid brick 215mm',
}
const BUILD_DESCRIPTION: Record<ParapetBuildType, string> = {
  'cavity-brick-block': 'in brick and block cavity construction',
  'solid-block':        'in solid blockwork, rendered',
  'solid-brick':        'in solid brickwork',
}

export interface ParapetDescriptionInput {
  lengthM: number
  heightAboveRoofMm: number
  build: ParapetBuildType
  coping: CopingType
  outletOpenings: number
  /** the cost lines unticked in the breakdown: the words claim none of them (left out: everything is in the price) */
  off?: ParapetOff
  /** labour is in the price: an unticked material is still built or fitted, and only its supply is left out */
  labour?: boolean
}

export interface ParapetOff {
  bricks?: boolean
  blocks?: boolean
  ties?: boolean
  cement?: boolean
  sand?: boolean
  render?: boolean
  tray?: boolean
  coping?: boolean
  copingDpc?: boolean
  copingBase?: boolean
}

const listWords = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

export function describeParapetWallShort(i: ParapetDescriptionInput): string {
  const off = i.off ?? {}
  // every line of a parapet is a material: with labour priced it is all still built, so nothing is dropped from the words, only the supply
  const claim: ParapetOff = i.labour ? {} : off
  const build = BUILD_LABEL[i.build].split(' — ')[0].toLowerCase()
  const bricks = i.build === 'cavity-brick-block' ? 'the facing bricks' : 'the bricks'
  const core = [claim.bricks ? bricks : '', claim.blocks ? 'the blocks' : '', claim.coping ? 'the coping' : ''].filter(Boolean)
  const capping = COPING_LABEL[i.coping].toLowerCase()
  const supply = !i.labour ? [] : [off.bricks ? bricks : '', off.blocks ? 'the blocks' : '', off.render ? 'the render' : '', off.coping ? 'the coping' : '', off.copingBase && i.coping === 'lead' ? 'the plywood base' : ''].filter(Boolean)
  return `Parapet wall, ${i.lengthM.toFixed(1)}m long, ${i.heightAboveRoofMm}mm above the roof — ${claim.render ? build.replace(', rendered', '') : build} build${claim.coping ? '' : ` with ${i.coping === 'lead' && claim.copingBase ? capping.replace(' on a ply base', '') : capping}`}.${core.length ? ` Excluding ${listWords(core)}.` : ''}${supply.length ? ` Supply of ${listWords(supply)} not included.` : ''}`
}

export function describeParapetWall(i: ParapetDescriptionInput): string {
  const off = i.off ?? {}
  const claim: ParapetOff = i.labour ? {} : off
  const lines: string[] = []
  // a masonry material that is not in the price is not "supplied", and (with no labour either) the construction is not named after it
  const noUnits = !!(claim.bricks || claim.blocks)
  const someNotSupplied = !!i.labour && Object.values(off).some(Boolean)
  const construction = !noUnits && !claim.render ? BUILD_DESCRIPTION[i.build]
    : i.build === 'cavity-brick-block' ? (noUnits ? 'in cavity construction' : BUILD_DESCRIPTION[i.build])
    : [claim.blocks || claim.bricks ? '' : i.build === 'solid-block' ? 'in solid blockwork' : 'in solid brickwork', i.build === 'solid-block' && !claim.render ? (claim.blocks ? 'with a rendered finish' : 'rendered') : ''].filter(Boolean).join(', ')
  lines.push(`${noUnits || someNotSupplied ? 'Build' : 'Supply and build'} ${i.lengthM.toFixed(1)}m of parapet wall${construction ? ` ${construction}` : ''}, standing ${i.heightAboveRoofMm}mm above the finished roof.`)
  if (!claim.tray) lines.push(`Damp proofing: a DPC and cavity tray at the base of the wall where the roof covering is dressed up its inner face.`)
  if (!claim.coping) {
    const mortar = !(claim.cement || claim.sand)
    const sheet = i.coping === 'aluminium' || i.coping === 'lead'
    const bedding = i.coping === 'brick-on-edge'
      ? (mortar ? ` bedded in mortar${claim.copingDpc ? '' : ' over a DPC'}` : claim.copingDpc ? '' : ' bedded over a DPC')
      : sheet ? ''
      : mortar ? (claim.copingDpc ? ', bedded and pointed' : ', bedded on a DPC and pointed') : claim.copingDpc ? '' : ', bedded on a DPC'
    const what = i.coping === 'lead' && claim.copingBase ? COPING_DESCRIPTION[i.coping].replace(' on a plywood base', '') : COPING_DESCRIPTION[i.coping]
    // bricks on edge have no drip: none is priced
    lines.push(`Capping: the wall is finished with ${what}${bedding}${i.coping === 'brick-on-edge' ? '' : ', with a drip so that water is thrown clear of the face'}.`)
  }
  if (i.outletOpenings > 0) lines.push(`Outlets: ${i.outletOpenings} ${i.outletOpenings === 1 ? 'opening is' : 'openings are'} formed through the wall for the rainwater and overflow outlets.`)
  const supply = (what: string, weStill: string) => (i.labour ? `the supply of ${what} (we ${weStill})` : what)
  const left = [
    off.bricks ? supply(i.build === 'cavity-brick-block' ? 'the facing bricks' : 'the bricks', 'lay them') : '',
    off.blocks ? supply('the blocks', 'lay them') : '',
    off.ties ? supply('the wall ties', 'fit them') : '',
    off.cement && off.sand ? supply('the mortar materials', 'mix them') : off.cement ? supply('the cement for the mortar', 'mix it') : off.sand ? supply('the sand for the mortar', 'mix it') : '',
    off.render ? supply('the render', 'apply it') : '',
    off.tray ? supply('the DPC and cavity tray at the base of the wall', 'fit them') : '',
    off.coping ? supply('the coping', 'fit it') : '',
    off.copingDpc ? supply('the DPC under the coping', 'lay it') : '',
    off.copingBase ? supply('the plywood base under the capping', 'fit it') : '',
  ].filter(Boolean)
  // only the openings are formed here: the outlets that go through them are not in the price
  const roof = `the roof structure, covering and drainage${i.outletOpenings > 0 ? ', including the outlets themselves' : ''}`
  lines.push(left.length
    ? `Not included: ${listWords(left)}; nor ${roof}.`
    : `Not included: ${roof}.`)
  return lines.join('\n')
}
