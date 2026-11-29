// The words for the solid brick wall calculator: a short one-line description (the quote line) and the full part-by-part text ("What's included"). Pure, so both follow the calculator's settings until they are edited by hand.
// Type imports only (no runtime import of the engine), as every description module here.

import type { BrickThickness, BrickBond, FacingBrick, BrickMortar, BrickLintel } from './solid-brick-wall'

const THICKNESS_PHRASE: Record<BrickThickness, string> = {
  'one': 'one brick (215mm, 9 inch)',
  'one-half': 'one and a half bricks (about 330mm, 13 inch)',
  'two': 'two bricks (440mm, 18 inch)',
}
const BOND_PHRASE: Record<BrickBond, string> = { 'english': 'English bond', 'flemish': 'Flemish bond', 'english-garden': 'English garden wall bond', 'unstated': '' }
const FACING_PHRASE: Record<FacingBrick, string> = {
  'stock-new': 'new London stock style facing bricks',
  'stock-reclaimed': 'cleaned reclaimed stock bricks',
  'machine': 'machine-made facing bricks',
  'engineering': 'engineering bricks',
}
const MORTAR_PHRASE: Record<BrickMortar, string> = { 'lime': 'lime mortar (NHL 3.5)', 'cement': 'cement and sand mortar' }
const LINTEL_PHRASE: Record<BrickLintel, string> = {
  'concrete': 'precast concrete lintels',
  'steel': 'steel lintels / beams (sized by the designer)',
  'arch': 'gauged brick arches over concrete lintels',
}

export interface SolidBrickDescriptionInput {
  lengthMm: number
  heightMm: number
  thickness: BrickThickness
  bond: BrickBond
  facing: FacingBrick
  backing: 'commons' | 'all-facing'
  mortar: BrickMortar
  lintel: BrickLintel
  openingCount: number
  /** the outside / inside finish put over the brick: names, or 'none' */
  outsideFinish: string
  insideFinish: string
  /** the outside finish's material when its line is unticked, in words ('the external render'): named on the short line */
  outsideOff?: string
  movementJointSpacingMm: number
  /** the cost lines unticked in the breakdown: the words claim none of them (left out: everything is in the price) */
  off?: SolidBrickOff
  /** labour is in the price: an unticked material is still built or fitted, and only its supply is left out (the specialist's arches stay not included) */
  labour?: boolean
}

export interface SolidBrickOff {
  facingBricks?: boolean
  commonBricks?: boolean
  mortarBinder?: boolean
  mortarSand?: boolean
  lintel?: boolean
  padstones?: boolean
  arch?: boolean
  dpc?: boolean
  movementJoints?: boolean
  /** what of the outside and inside finishes was unticked, in words (outsideFinish / insideFinish then name only what is priced) */
  finishes?: string[]
}

const m = (mm: number) => (mm / 1000).toFixed(2)
const listWords = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

/** What the words may no longer claim: everything unticked, or with labour priced only what is not a material (the materials are still built or fitted). The finishes arrive already worded. */
const claimOff = (i: SolidBrickDescriptionInput): SolidBrickOff => {
  const off = i.off ?? {}
  return i.labour ? { arch: off.arch, finishes: off.finishes } : off
}

/** the bricks that are still claimed, in the short line's words ('' when none) */
function bricksPriced(i: SolidBrickDescriptionInput): string {
  const off = claimOff(i)
  if (i.backing === 'all-facing') return off.facingBricks ? '' : FACING_PHRASE[i.facing]
  if (off.facingBricks) return off.commonBricks ? '' : 'common bricks behind the outer face'
  return off.commonBricks ? FACING_PHRASE[i.facing] : `${FACING_PHRASE[i.facing]} with common bricks behind`
}

/** One line for the quote. */
export function describeSolidBrickShort(i: SolidBrickDescriptionInput): string {
  const off = i.off ?? {}
  const claim = claimOff(i)
  const parts = [`${m(i.lengthMm)}m long × ${m(i.heightMm)}m high solid brick wall`, `${THICKNESS_PHRASE[i.thickness]} thick`, BOND_PHRASE[i.bond], bricksPriced(i)].filter(Boolean)
  const mortar = claim.mortarBinder || claim.mortarSand ? '' : `, in ${MORTAR_PHRASE[i.mortar]}`
  const outside = i.outsideFinish === 'none' ? '' : `, with ${i.outsideFinish} outside`
  const left = [claim.facingBricks ? 'the facing bricks' : '', claim.commonBricks && i.backing !== 'all-facing' ? 'the common bricks' : '', !i.labour && i.outsideOff ? i.outsideOff : ''].filter(Boolean)
  const supply = !i.labour ? [] : [off.facingBricks ? 'the facing bricks' : '', off.commonBricks && i.backing !== 'all-facing' ? 'the common bricks' : '', off.mortarBinder || off.mortarSand ? 'the mortar materials' : '', i.outsideOff ?? ''].filter(Boolean)
  return `${parts.join(', ')}${mortar}${outside}.${left.length ? ` Excluding ${listWords(left)}.` : ''}${supply.length ? ` Supply of ${listWords(supply)} not included.` : ''}`
}

/** The full text, a paragraph a part, for the "What's included" toggle. */
export function describeSolidBrick(i: SolidBrickDescriptionInput): string {
  const off = i.off ?? {}
  const claim = claimOff(i)
  const parts: string[] = []
  parts.push(`Solid brick wall, ${m(i.lengthMm)}m long × ${m(i.heightMm)}m high, ${THICKNESS_PHRASE[i.thickness]} thick with no cavity${i.bond === 'unstated' ? '' : ', built in ' + BOND_PHRASE[i.bond]}.`)
  if (i.backing === 'all-facing') {
    if (!claim.facingBricks) parts.push(`Bricks: ${FACING_PHRASE[i.facing]} throughout the thickness of the wall.`)
  } else if (!claim.facingBricks && !claim.commonBricks) parts.push(`Bricks: ${FACING_PHRASE[i.facing]} to the outer face with common bricks built into the thickness behind.`)
  else if (!claim.facingBricks) parts.push(`Bricks: ${FACING_PHRASE[i.facing]} to the outer face.`)
  else if (!claim.commonBricks) parts.push('Bricks: common bricks built into the thickness behind the outer face.')
  if (!claim.mortarBinder && !claim.mortarSand) parts.push(i.mortar === 'lime'
    ? 'Mortar: lime mortar (natural hydraulic lime NHL 3.5 and sharp sand), as suits an old-fashioned solid wall, which needs to breathe.'
    : 'Mortar: cement and sand mortar.')
  if (!claim.dpc) parts.push('Damp-proof course the full thickness of the wall at its base.')
  if (i.openingCount > 0) {
    const arch = i.lintel === 'arch'
    const over = arch && claim.arch ? (claim.lintel ? '' : 'precast concrete lintels') : claim.lintel ? (arch ? 'gauged brick arches' : '') : LINTEL_PHRASE[i.lintel]
    const count = `${i.openingCount} opening${i.openingCount === 1 ? '' : 's'}`
    parts.push(over ? `${count} formed with ${over}, bearing each side.` : `${count} formed.`)
  }
  if (i.movementJointSpacingMm > 0 && !claim.movementJoints) parts.push(`Movement joints at about ${m(i.movementJointSpacingMm)}m centres.`)
  if (i.outsideFinish !== 'none') parts.push(`Outside finish: ${i.outsideFinish}.`)
  if (i.insideFinish !== 'none') parts.push(`Inside finish: ${i.insideFinish}.`)
  const supply = (what: string, weStill: string) => (i.labour ? `the supply of ${what} (we ${weStill})` : what)
  const left = [
    off.facingBricks ? supply('the facing bricks', 'lay them') : '',
    off.commonBricks && i.backing !== 'all-facing' ? supply('the common bricks', 'lay them') : '',
    off.mortarBinder && off.mortarSand ? supply('the mortar materials', 'mix them') : off.mortarBinder ? supply(`the ${i.mortar === 'lime' ? 'lime' : 'cement'} for the mortar`, 'mix it') : off.mortarSand ? supply('the sand for the mortar', 'mix it') : '',
    off.dpc ? supply('the damp-proof course', 'lay it') : '',
    off.lintel ? supply(i.lintel === 'steel' ? 'the steel lintels / beams' : i.lintel === 'arch' ? 'the concrete lintels' : 'the lintels over the openings', 'fit them') : '',
    off.padstones ? supply('the padstones', 'lay them') : '',
    off.arch ? 'the gauged brick arches' : '',
    off.movementJoints ? (i.labour ? supply('the movement joint materials', 'form the joints') : 'movement joints') : '',
    ...(off.finishes ?? []),
  ].filter(Boolean)
  parts.push(`Not included: ${left.map(x => `${x}, `).join('')}foundations, scaffolding, insulation (a solid brick wall needs insulation inside or outside to meet the Building Regulations), internal plastering unless listed above.`)
  return parts.join('\n\n')
}
