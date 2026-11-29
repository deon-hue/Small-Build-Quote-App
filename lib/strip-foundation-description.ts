// The words for a strip foundation on the quote: a short line (printed on the quote) and a full part-by-part description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. Type-only import from the engine (see CLAUDE.md).

import type { StripWallBuild } from './strip-foundation'
import type { PlacingMethod } from './concrete-placing'

export interface StripFoundationDescriptionInput {
  lengthM: number
  widthMm: number
  depthMm: number
  concreteThicknessMm: number
  dpcAboveGroundMm: number
  wall: StripWallBuild
  /** A single skin wall: the block's thickness, mm (default 215). */
  skinThicknessMm?: number
  /** e.g. "C25" */
  concreteMix: string
  takeAllSpoilAway: boolean
  /** A trench fill (concrete up to near ground level) instead of a traditional strip. Default 'strip'. */
  variant?: 'strip' | 'trench-fill'
  /** The wall built in courses: facing brick (splash courses) at the top of the outer leaf, block below it. Cavity wall only. */
  courses?: { brickCourses: number; blockCourses: number }
  /** how the concrete gets to the trench when the lorry cannot reach it (default: the lorry reaches, nothing to say) */
  placing?: PlacingMethod
  /** the cost lines unticked in the breakdown: the words claim none of them (left out: everything is in the price) */
  off?: StripFoundationOff
}

export interface StripFoundationOff {
  excavator?: boolean
  spoil?: boolean
  concrete?: boolean
  blocks?: boolean
  bricks?: boolean
  ties?: boolean
  cavityFill?: boolean
  cement?: boolean
  sand?: boolean
  dpc?: boolean
  compaction?: boolean
  pump?: boolean
  barrows?: boolean
}

const mm = (n: number) => n.toLocaleString('en-GB')
const listWords = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

export function describeStripFoundationShort(i: StripFoundationDescriptionInput): string {
  const off = i.off ?? {}
  const wall = i.wall === 'solid-flat' ? '215mm solid blockwork' : i.wall === 'single-skin' ? `${i.skinThicknessMm ?? 215}mm single skin blockwork` : `300mm cavity blockwork${off.cavityFill ? '' : ' filled with concrete'}`
  const concrete = off.concrete ? ''
    : i.variant === 'trench-fill' ? `, filled with ${i.concreteMix} concrete to ${mm(i.depthMm - i.concreteThicknessMm)}mm below ground`
    : `, ${i.concreteThicknessMm}mm of ${i.concreteMix} concrete`
  const upTo = off.blocks ? '' : `, with ${wall} up to ${off.dpc ? 'DPC level' : 'DPC'}`
  const left = [off.excavator ? 'machine excavation' : '', off.concrete ? 'the concrete' : '', off.blocks ? 'the blockwork' : ''].filter(Boolean)
  return `${i.variant === 'trench-fill' ? 'Trench fill foundation' : 'Strip foundation'}, ${i.lengthM.toFixed(1)}m long: ${mm(i.widthMm)}mm wide trench, ${mm(i.depthMm)}mm deep${concrete}${upTo}.${left.length ? ` Excluding ${listWords(left)}.` : ''}`
}

export function describeStripFoundation(i: StripFoundationDescriptionInput): string {
  const off = i.off ?? {}
  const lines: string[] = []
  const trench = `${i.lengthM.toFixed(1)}m long, ${mm(i.widthMm)}mm wide and ${mm(i.depthMm)}mm deep`
  lines.push(off.excavator
    ? `Trim the bottom of the trench (${trench}) by hand to a level formation.`
    : `Excavate a trench ${trench} by machine, trimming the bottom by hand to a level formation.`)
  if (!off.concrete) {
    if (i.variant === 'trench-fill') lines.push(`Fill the trench with ${i.concreteMix} ready-mixed concrete (${mm(i.concreteThicknessMm)}mm deep) to ${mm(i.depthMm - i.concreteThicknessMm)}mm below finished ground level, levelled to depth pegs.`)
    else lines.push(`Pour ${i.concreteThicknessMm}mm of ${i.concreteMix} ready-mixed concrete in the bottom of the trench, levelled to depth pegs.`)
  }
  const level = `${i.dpcAboveGroundMm}mm above finished ground level`
  const from = off.concrete ? 'foundation' : 'concrete'
  const toDpc = (where: string) => (off.dpc ? `to ${level}` : `to a DPC ${level}, with the DPC laid ${where}`)
  const splash = i.courses && i.courses.brickCourses > 0 ? `${i.courses.brickCourses} course${i.courses.brickCourses === 1 ? '' : 's'} of facing brick (splash courses)` : ''
  if (off.blocks) {
    // no blockwork to describe: only what else of the wall is still priced
    if (i.wall === 'cavity-filled' && splash && !off.bricks) lines.push(`${splash} at the top of the outer leaf.`)
    if (!off.dpc) lines.push(`A DPC ${level}.`)
  } else if (i.wall === 'solid-flat') {
    lines.push(`Build the wall up from the ${from} in 215mm dense concrete blocks laid flat, ${toDpc('on the top course')}.`)
  } else if (i.wall === 'single-skin') {
    const t = i.skinThicknessMm ?? 215
    const n = i.courses ? ` in ${i.courses.blockCourses} course${i.courses.blockCourses === 1 ? '' : 's'}` : ''
    lines.push(`Build the wall up from the ${from} as a single skin of ${t}mm dense concrete blocks laid on edge${n}, ${toDpc('on the top course')}.`)
  } else {
    const facing = i.courses && splash && !off.bricks
      ? ` The outer leaf is finished in ${splash} on ${i.courses.blockCourses} course${i.courses.blockCourses === 1 ? '' : 's'} of block; the inner leaf is block to ${off.dpc ? 'DPC level' : 'the DPC'}.`
      : ''
    lines.push(`Build the wall up from the ${from} as two 100mm dense concrete block leaves with a 100mm cavity, ${off.ties ? '' : 'tied together, '}${off.cavityFill ? '' : 'the cavity filled with concrete, '}${toDpc('across both leaves')}.${facing}`)
  }
  if (i.placing === 'pump' && !off.pump) lines.push('The concrete is placed by pump, as the concrete lorry cannot get up to the trench.')
  else if (i.placing === 'barrow' && !off.barrows) lines.push('The concrete is carried to the trench by wheelbarrow, as the concrete lorry cannot get up to it.')
  lines.push(i.variant === 'trench-fill'
    ? `Backfill${off.compaction ? '' : ' and compact'} the top of the trench round the finished wall.`
    : `Backfill round the finished wall in layers${off.compaction ? '' : ' and compact it'}.`)
  if (!off.spoil) lines.push(i.takeAllSpoilAway
    ? 'All the soil dug out is taken away from site.'
    : 'The surplus soil (what the concrete and the wall displace) is taken away from site; the rest is used as backfill.')
  const left = [
    off.excavator ? 'excavating the trench by machine' : '',
    off.spoil ? 'taking the soil away from site' : '',
    off.concrete ? 'the ready-mixed concrete' : '',
    off.blocks ? 'the foundation blockwork' : '',
    off.bricks ? 'the facing bricks' : '',
    off.ties ? 'the wall ties' : '',
    off.cavityFill ? 'concrete to fill the cavity' : '',
    off.cement && off.sand ? 'the mortar materials' : off.cement ? 'the cement for the mortar' : off.sand ? 'the sand for the mortar' : '',
    off.dpc ? 'the DPC' : '',
    off.compaction ? 'mechanical compaction of the backfill' : '',
    off.pump ? 'pumping the concrete' : '',
    off.barrows ? 'wheelbarrow hire' : '',
  ].filter(Boolean)
  lines.push(`Not included: ${left.map(x => `${x}, `).join('')}the ground floor, any reinforcement or trench support, drainage running through the foundation, or a structural engineer\'s design — the trench size and concrete are to the designer\'s or building control\'s requirements.`)
  return lines.join('\n')
}
