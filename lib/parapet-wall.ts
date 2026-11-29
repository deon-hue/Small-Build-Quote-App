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
  const build = BUILD_LABEL[i.build].split(' — ')[0].toLowerCase()
  const core = [off.bricks ? (i.build === 'cavity-brick-block' ? 'the facing bricks' : 'the bricks') : '', off.blocks ? 'the blocks' : '', off.coping ? 'the coping' : ''].filter(Boolean)
  const capping = COPING_LABEL[i.coping].toLowerCase()
  return `Parapet wall, ${i.lengthM.toFixed(1)}m long, ${i.heightAboveRoofMm}mm above the roof — ${off.render ? build.replace(', rendered', '') : build} build${off.coping ? '' : ` with ${i.coping === 'lead' && off.copingBase ? capping.replace(' on a ply base', '') : capping}`}.${core.length ? ` Excluding ${listWords(core)}.` : ''}`
}

export function describeParapetWall(i: ParapetDescriptionInput): string {
  const off = i.off ?? {}
  const lines: string[] = []
  // a masonry material that is not in the price is not "supplied", and the construction is not named after it
  const noUnits = !!(off.bricks || off.blocks)
  const construction = !noUnits && !off.render ? BUILD_DESCRIPTION[i.build]
    : i.build === 'cavity-brick-block' ? (noUnits ? 'in cavity construction' : BUILD_DESCRIPTION[i.build])
    : [off.blocks || off.bricks ? '' : i.build === 'solid-block' ? 'in solid blockwork' : 'in solid brickwork', i.build === 'solid-block' && !off.render ? (off.blocks ? 'with a rendered finish' : 'rendered') : ''].filter(Boolean).join(', ')
  lines.push(`${noUnits ? 'Build' : 'Supply and build'} ${i.lengthM.toFixed(1)}m of parapet wall${construction ? ` ${construction}` : ''}, standing ${i.heightAboveRoofMm}mm above the finished roof.`)
  if (!off.tray) lines.push(`Damp proofing: a DPC and cavity tray at the base of the wall where the roof covering is dressed up its inner face.`)
  if (!off.coping) {
    const mortar = !(off.cement || off.sand)
    const sheet = i.coping === 'aluminium' || i.coping === 'lead'
    const bedding = i.coping === 'brick-on-edge'
      ? (mortar ? ` bedded in mortar${off.copingDpc ? '' : ' over a DPC'}` : off.copingDpc ? '' : ' bedded over a DPC')
      : sheet ? ''
      : mortar ? (off.copingDpc ? ', bedded and pointed' : ', bedded on a DPC and pointed') : off.copingDpc ? '' : ', bedded on a DPC'
    const what = i.coping === 'lead' && off.copingBase ? COPING_DESCRIPTION[i.coping].replace(' on a plywood base', '') : COPING_DESCRIPTION[i.coping]
    lines.push(`Capping: the wall is finished with ${what}${bedding}, with a drip so that water is thrown clear of the face.`)
  }
  if (i.outletOpenings > 0) lines.push(`Outlets: ${i.outletOpenings} ${i.outletOpenings === 1 ? 'opening is' : 'openings are'} formed through the wall for the rainwater and overflow outlets, which are supplied and fitted with the roof drainage.`)
  const left = [
    off.bricks ? (i.build === 'cavity-brick-block' ? 'the facing bricks' : 'the bricks') : '',
    off.blocks ? 'the blocks' : '',
    off.ties ? 'the wall ties' : '',
    off.cement && off.sand ? 'the mortar materials' : off.cement ? 'the cement for the mortar' : off.sand ? 'the sand for the mortar' : '',
    off.render ? 'the render' : '',
    off.tray ? 'the DPC and cavity tray at the base of the wall' : '',
    off.coping ? 'the coping' : '',
    off.copingDpc ? 'the DPC under the coping' : '',
    off.copingBase ? 'the plywood base under the capping' : '',
  ].filter(Boolean)
  lines.push(left.length
    ? `Not included: ${listWords(left)}; nor the roof structure, covering and drainage, which are priced separately.`
    : 'Not included: the roof structure, covering and drainage, which are priced separately.')
  return lines.join('\n')
}
