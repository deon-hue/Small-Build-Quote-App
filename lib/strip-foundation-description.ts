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
  /** labour is in the price: an unticked material is still built or poured, and only its supply is left out (plant and carting away stay not included) */
  labour?: boolean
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

/** What the words may no longer claim: everything unticked, or with labour priced only what is not a material (the materials are still built or poured). */
const claimOff = (i: StripFoundationDescriptionInput): StripFoundationOff => {
  const off = i.off ?? {}
  return i.labour ? { excavator: off.excavator, spoil: off.spoil, compaction: off.compaction, pump: off.pump, barrows: off.barrows } : off
}

export function describeStripFoundationShort(i: StripFoundationDescriptionInput): string {
  const off = i.off ?? {}
  const claim = claimOff(i)
  const wall = i.wall === 'solid-flat' ? '215mm solid blockwork' : i.wall === 'single-skin' ? `${i.skinThicknessMm ?? 215}mm single skin blockwork` : `300mm cavity blockwork${claim.cavityFill ? '' : ' filled with concrete'}`
  const concrete = claim.concrete ? ''
    : i.variant === 'trench-fill' ? `, filled with ${i.concreteMix} concrete to ${mm(i.depthMm - i.concreteThicknessMm)}mm below ground`
    : `, ${i.concreteThicknessMm}mm of ${i.concreteMix} concrete`
  // the facing bricks at the top of a cavity wall's outer leaf
  const courses = i.wall === 'cavity-filled' ? i.courses?.brickCourses ?? 0 : 0
  const splash = courses > 0 && !claim.bricks ? `${courses} course${courses === 1 ? '' : 's'} of facing brick` : ''
  const upTo = claim.blocks ? (splash ? `, with ${splash} to the outer leaf` : '') : `, with ${wall} up to ${claim.dpc ? 'DPC level' : 'DPC'}${splash ? `, the outer leaf finished in ${splash}` : ''}`
  const left = [claim.excavator ? 'machine excavation' : '', claim.concrete ? 'the concrete' : '', claim.blocks ? 'the blockwork' : '', courses > 0 && claim.bricks ? 'the facing bricks' : ''].filter(Boolean)
  const supply = !i.labour ? [] : [off.concrete ? 'the concrete' : '', off.blocks ? 'the blockwork' : '', courses > 0 && off.bricks ? 'the facing bricks' : '', off.cavityFill && i.wall === 'cavity-filled' ? 'the concrete to fill the cavity' : '', off.dpc ? 'the DPC' : ''].filter(Boolean)
  return `${i.variant === 'trench-fill' ? 'Trench fill foundation' : 'Strip foundation'}, ${i.lengthM.toFixed(1)}m long: ${mm(i.widthMm)}mm wide trench, ${mm(i.depthMm)}mm deep${concrete}${upTo}.${left.length ? ` Excluding ${listWords(left)}.` : ''}${supply.length ? ` Supply of ${listWords(supply)} not included.` : ''}`
}

export function describeStripFoundation(i: StripFoundationDescriptionInput): string {
  const off = i.off ?? {}
  const claim = claimOff(i)
  const lines: string[] = []
  const trench = `${i.lengthM.toFixed(1)}m long, ${mm(i.widthMm)}mm wide and ${mm(i.depthMm)}mm deep`
  lines.push(claim.excavator
    ? `Trim the bottom of the trench (${trench}) by hand to a level formation.`
    : `Excavate a trench ${trench} by machine, trimming the bottom by hand to a level formation.`)
  if (!claim.concrete) {
    if (i.variant === 'trench-fill') lines.push(`Fill the trench with ${i.concreteMix} ready-mixed concrete (${mm(i.concreteThicknessMm)}mm deep) to ${mm(i.depthMm - i.concreteThicknessMm)}mm below finished ground level, levelled to depth pegs.`)
    else lines.push(`Pour ${i.concreteThicknessMm}mm of ${i.concreteMix} ready-mixed concrete in the bottom of the trench, levelled to depth pegs.`)
  }
  const level = `${i.dpcAboveGroundMm}mm above finished ground level`
  const from = claim.concrete ? 'foundation' : 'concrete'
  const toDpc = (where: string) => (claim.dpc ? `to ${level}` : `to a DPC ${level}, with the DPC laid ${where}`)
  const splash = i.courses && i.courses.brickCourses > 0 ? `${i.courses.brickCourses} course${i.courses.brickCourses === 1 ? '' : 's'} of facing brick (splash courses)` : ''
  if (claim.blocks) {
    // no blockwork to describe: only what else of the wall is still priced
    if (i.wall === 'cavity-filled' && splash && !claim.bricks) lines.push(`${splash} at the top of the outer leaf.`)
    if (!claim.dpc) lines.push(`A DPC ${level}.`)
  } else if (i.wall === 'solid-flat') {
    lines.push(`Build the wall up from the ${from} in 215mm dense concrete blocks laid flat, ${toDpc('on the top course')}.`)
  } else if (i.wall === 'single-skin') {
    const t = i.skinThicknessMm ?? 215
    const n = i.courses ? ` in ${i.courses.blockCourses} course${i.courses.blockCourses === 1 ? '' : 's'}` : ''
    lines.push(`Build the wall up from the ${from} as a single skin of ${t}mm dense concrete blocks laid on edge${n}, ${toDpc('on the top course')}.`)
  } else {
    // (a short trench fill can be all brick on the outer leaf: then there is no block under it to mention)
    const under = i.courses && i.courses.blockCourses > 0 ? ` on ${i.courses.blockCourses} course${i.courses.blockCourses === 1 ? '' : 's'} of block` : ''
    const facing = i.courses && splash && !claim.bricks
      ? ` The outer leaf is finished in ${splash}${under}; the inner leaf is block to ${claim.dpc ? 'DPC level' : 'the DPC'}.`
      : ''
    lines.push(`Build the wall up from the ${from} as two 100mm dense concrete block leaves with a 100mm cavity, ${claim.ties ? '' : 'tied together, '}${claim.cavityFill ? '' : 'the cavity filled with concrete, '}${toDpc('across both leaves')}.${facing}`)
  }
  if (i.placing === 'pump' && !claim.pump) lines.push('The concrete is placed by pump, as the concrete lorry cannot get up to the trench.')
  else if (i.placing === 'barrow' && !claim.barrows) lines.push('The concrete is carried to the trench by wheelbarrow, as the concrete lorry cannot get up to it.')
  lines.push(i.variant === 'trench-fill'
    ? `Backfill${claim.compaction ? '' : ' and compact'} the top of the trench round the finished wall.`
    : `Backfill round the finished wall in layers${claim.compaction ? '' : ' and compact it'}.`)
  if (!claim.spoil) lines.push(i.takeAllSpoilAway
    ? 'All the soil dug out is taken away from site.'
    : 'The surplus soil (what the concrete and the wall displace) is taken away from site; the rest is used as backfill.')
  const supply = (what: string, weStill: string) => (i.labour ? `the supply of ${what} (we ${weStill})` : what)
  const left = [
    off.excavator ? 'excavating the trench by machine' : '',
    off.spoil ? 'taking the soil away from site' : '',
    off.concrete ? supply('the ready-mixed concrete', 'pour it') : '',
    off.blocks ? supply('the foundation blockwork', 'build it') : '',
    off.bricks ? supply('the facing bricks', 'lay them') : '',
    off.ties ? supply('the wall ties', 'fit them') : '',
    off.cavityFill ? supply(i.labour ? 'the concrete to fill the cavity' : 'concrete to fill the cavity', 'pour it') : '',
    off.cement && off.sand ? supply('the mortar materials', 'mix them') : off.cement ? supply('the cement for the mortar', 'mix it') : off.sand ? supply('the sand for the mortar', 'mix it') : '',
    off.dpc ? supply('the DPC', 'lay it') : '',
    off.compaction ? 'mechanical compaction of the backfill' : '',
    off.pump ? 'pumping the concrete' : '',
    off.barrows ? 'wheelbarrow hire' : '',
  ].filter(Boolean)
  lines.push(`Not included: ${left.map(x => `${x}, `).join('')}the ground floor, any reinforcement or trench support, drainage running through the foundation, or a structural engineer\'s design — the trench size and concrete are to the designer\'s or building control\'s requirements.`)
  return lines.join('\n')
}
