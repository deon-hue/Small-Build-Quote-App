// The words for the timber frame with brick outer leaf calculator: a short one-line description (the quote line) and the full part-by-part text ("What's included"). Pure, so both follow the calculator's settings
// until they are edited by hand. Type imports only (no runtime import of the engine), as every description module here.

import type { LeafBrick, BrickMortar, FrameSheathing, FrameInsulation, FrameLining } from './timber-frame-brick-wall'

const BRICK_PHRASE: Record<LeafBrick, string> = {
  'stock-new': 'new London stock style facing bricks',
  'stock-reclaimed': 'cleaned reclaimed stock bricks',
  'machine': 'machine-made facing bricks',
  'engineering': 'engineering bricks',
  'common': 'common bricks',
}
const MORTAR_PHRASE: Record<BrickMortar, string> = { lime: 'lime mortar (NHL 3.5)', cement: 'cement and sand mortar' }
const SHEATHING_PHRASE: Record<FrameSheathing, string> = { osb: '11mm OSB3', ply: '9mm WBP plywood' }

export interface TimberFrameBrickDescriptionInput {
  lengthMm: number
  heightMm: number
  brick: LeafBrick
  mortar: BrickMortar
  studLabel: string        // "38 × 140 C16 (6 × 2)"
  studDepthMm: number
  studCentresMm: number
  cavityMm: number
  sheathing: FrameSheathing
  insulation: FrameInsulation
  outerInsulationMm: number
  vcl: boolean
  lining: FrameLining
  openingCount: number
  wideOpenings: number
  movementJointSpacingMm: number
  /** the cost lines unticked in the breakdown: the words claim none of them (left out: everything is in the price) */
  off?: TimberFrameBrickOff
  /** labour is in the price: an unticked material is still built or fitted, and only its supply is left out */
  labour?: boolean
}

export interface TimberFrameBrickOff {
  frameTimber?: boolean
  /** any header line unticked; allHeaders: every one */
  headers?: boolean
  allHeaders?: boolean
  dpcSole?: boolean
  sheathing?: boolean
  membrane?: boolean
  studInsulation?: boolean
  outerInsulation?: boolean
  vcl?: boolean
  plasterboard?: boolean
  jointing?: boolean
  bricks?: boolean
  mortarBinder?: boolean
  mortarSand?: boolean
  ties?: boolean
  barriers?: boolean
  weeps?: boolean
  angleLintels?: boolean
  beamLintels?: boolean
  trays?: boolean
  movementJoints?: boolean
}

const m = (mm: number) => `${(mm / 1000).toFixed(2)}m`
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`
const listWords = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

/** What the words may no longer claim: everything unticked, or with labour priced nothing (every line here is a material we still build or fit). */
const claimOff = (i: TimberFrameBrickDescriptionInput): TimberFrameBrickOff => (i.labour ? {} : i.off ?? {})

export function describeTimberFrameBrickShort(i: TimberFrameBrickDescriptionInput): string {
  const off = i.off ?? {}
  const claim = claimOff(i)
  const lintelled = !(claim.headers || claim.angleLintels || claim.beamLintels)
  const open = i.openingCount > 0 ? ` with ${plural(i.openingCount, 'opening')} formed${lintelled ? ' and lintelled' : ''}` : ''
  const left = [claim.frameTimber ? 'the stud framing' : '', claim.bricks ? 'the bricks for the outer leaf' : ''].filter(Boolean)
  const noLintels = !!(off.angleLintels || off.beamLintels)
  const over = i.openingCount > 0 && (off.headers || noLintels) ? `the ${off.headers && noLintels ? 'headers and lintels' : off.headers ? 'headers' : 'lintels'} over the openings` : ''
  const supply = !i.labour ? [] : [off.frameTimber ? 'the stud framing' : '', off.bricks ? 'the bricks for the outer leaf' : '', over].filter(Boolean)
  return `Timber frame wall ${m(i.lengthMm)} long x ${m(i.heightMm)} high${claim.frameTimber ? '' : `, ${i.studDepthMm}mm studs`}${claim.bricks ? '' : `, with a brick outer leaf in ${BRICK_PHRASE[i.brick]}`}${open}.${left.length ? ` Excluding ${listWords(left)}.` : ''}${supply.length ? ` Supply of ${listWords(supply)} not included.` : ''}`
}

export function describeTimberFrameBrick(i: TimberFrameBrickDescriptionInput): string {
  const off = i.off ?? {}
  const claim = claimOff(i)
  // an opening over 2.4m has a laminated header (the priced line says so), not a doubled timber one, and a beam rather than an angle over the brick
  const narrowCount = i.openingCount - i.wideOpenings
  const header = i.wideOpenings <= 0 ? 'a doubled timber header'
    : narrowCount > 0 ? "a doubled timber header (a laminated one over a wide opening, to the designer's size)" : "a laminated header (to the designer's size)"
  const lines: string[] = []
  const wall = `external timber frame wall ${m(i.lengthMm)} long and ${m(i.heightMm)} high`
  if (!claim.frameTimber) {
    const trimmed = i.openingCount > 0 ? `, and ${claim.headers ? '' : `${header} and `}trimmed studs round each opening` : ''
    lines.push(`Build an ${wall}: ${i.studLabel} studs at ${i.studCentresMm}mm centres on a sole plate${claim.dpcSole ? '' : ' over a DPC'}, with a double top plate and noggins${trimmed}.`)
  } else {
    lines.push(`An ${wall}.`)
    if (!claim.dpcSole) lines.push('A DPC under the sole plate.')
    if (!claim.headers && i.openingCount > 0) lines.push(`${header.charAt(0).toUpperCase() + header.slice(1)} over each opening.`)
  }
  if (!claim.sheathing) lines.push(`${SHEATHING_PHRASE[i.sheathing]} sheathing to the outside${claim.membrane ? '' : ', covered with a breather membrane'}.`)
  else if (!claim.membrane) lines.push('A breather membrane to the outside of the frame.')
  const ins = i.insulation === 'none' || claim.studInsulation ? '' : `${i.insulation === 'mineral' ? 'Mineral wool' : 'PIR board'} ${i.studDepthMm}mm thick between the studs`
  const outer = i.outerInsulationMm > 0 && !claim.outerInsulation ? `${i.outerInsulationMm}mm of PIR board over the sheathing` : ''
  const board = i.lining === 'two' ? 'two layers of 12.5mm plasterboard' : '12.5mm plasterboard'
  const inside = [i.vcl && !claim.vcl ? 'a vapour control layer' : '', i.lining === 'none' || claim.plasterboard ? '' : `${board}${claim.jointing ? '' : ', taped and jointed'}`].filter(Boolean).join(' and ')
  const fill = [ins, outer].filter(Boolean).join(', with ')
  if (fill) lines.push(`${fill.charAt(0).toUpperCase() + fill.slice(1)}.`)
  if (inside) lines.push(`Inside: ${inside}.`)
  const cavity = `${i.cavityMm}mm clear cavity`
  const inCavity = [claim.ties ? '' : 'stainless steel ties back to the frame', claim.barriers ? '' : 'cavity barriers', claim.weeps ? '' : 'weep vents'].filter(Boolean)
  if (!claim.bricks) lines.push(`A half-brick (102mm) outer leaf in ${BRICK_PHRASE[i.brick]}, laid in stretcher bond${claim.mortarBinder || claim.mortarSand ? '' : ` in ${MORTAR_PHRASE[i.mortar]}`}, with ${listWords([`a ${cavity}`, ...inCavity])}.`)
  else lines.push(`A ${cavity}${inCavity.length ? ` with ${listWords(inCavity)}` : ''}.`)
  if (i.openingCount > 0) {
    const narrow = narrowCount
    const beamPhrase = `a steel lintel or beam (${plural(i.wideOpenings, 'wide opening')} to the designer's size)`
    const lintel = !claim.angleLintels && !claim.beamLintels ? (i.wideOpenings > 0 ? (narrow > 0 ? `${beamPhrase} or a steel angle lintel` : beamPhrase) : 'a steel angle lintel')
      : !claim.beamLintels && i.wideOpenings > 0 ? beamPhrase
      : !claim.angleLintels && narrow > 0 ? 'a steel angle lintel over the narrower openings' : ''
    const what = [lintel ? `${lintel} carrying the brick` : '', claim.trays ? '' : 'a cavity tray over each'].filter(Boolean).join(', and ')
    if (what) lines.push(`${plural(i.openingCount, 'opening')} with ${what}.`)
  }
  if (i.movementJointSpacingMm > 0 && !claim.movementJoints) lines.push(`Movement joints in the brickwork about every ${m(i.movementJointSpacingMm)}.`)
  const supply = (what: string, weStill: string) => (i.labour ? `the supply of ${what} (we ${weStill})` : what)
  const left = [
    off.frameTimber ? (i.labour ? supply('the stud framing timber', 'make the frame') : 'the stud framing timber (studs, plates and noggins)') : '',
    off.headers ? (off.allHeaders ? supply('the headers over the openings', 'fit them') : supply('the header over one or more of the openings', 'fit it')) : '',
    off.dpcSole ? supply('the DPC under the sole plate', 'lay it') : '',
    off.sheathing ? supply('the sheathing', 'fix it') : '',
    off.membrane ? supply('the breather membrane', 'fix it') : '',
    off.studInsulation ? supply('the insulation between the studs', 'fit it') : '',
    off.outerInsulation ? supply('the PIR board over the sheathing', 'fix it') : '',
    off.vcl ? supply('the vapour control layer', 'fix it') : '',
    off.plasterboard ? supply('the plasterboard', 'fix it') : '',
    off.jointing ? (i.labour ? supply('the taping and jointing materials', 'tape and joint the boards') : 'taping and jointing') : '',
    off.bricks ? supply('the bricks for the outer leaf', 'lay them') : '',
    off.mortarBinder && off.mortarSand ? supply('the mortar materials', 'mix them') : off.mortarBinder ? supply(`the ${i.mortar === 'lime' ? 'lime' : 'cement'} for the mortar`, 'mix it') : off.mortarSand ? supply('the sand for the mortar', 'mix it') : '',
    off.ties ? supply('the frame ties', 'fit them') : '',
    off.barriers ? supply('the cavity barriers', 'fit them') : '',
    off.weeps ? supply('the weep vents', 'fit them') : '',
    off.angleLintels ? supply('the steel angle lintels', 'fit them') : '',
    off.beamLintels ? supply('the steel lintels or beams over the wide openings', 'fit them') : '',
    off.trays ? supply('the cavity trays', 'fit them') : '',
    off.movementJoints ? (i.labour ? supply('the movement joint materials', 'form the joints') : 'movement joints') : '',
  ].filter(Boolean)
  lines.push(`Not included: ${left.map(x => `${x}, `).join('')}the foundation and the blockwork up to the DPC, the floors, the roof, the door and window units, skim plaster and painting inside, or scaffold. The studs, ${i.openingCount > 0 ? 'headers, ' : ''}bracing and brick ties are to be confirmed by the designer.`)
  return lines.join('\n')
}
