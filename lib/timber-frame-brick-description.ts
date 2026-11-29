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

export function describeTimberFrameBrickShort(i: TimberFrameBrickDescriptionInput): string {
  const off = i.off ?? {}
  const lintelled = !(off.headers || off.angleLintels || off.beamLintels)
  const open = i.openingCount > 0 ? ` with ${plural(i.openingCount, 'opening')} formed${lintelled ? ' and lintelled' : ''}` : ''
  const left = [off.frameTimber ? 'the stud framing' : '', off.bricks ? 'the bricks for the outer leaf' : ''].filter(Boolean)
  return `Timber frame wall ${m(i.lengthMm)} long x ${m(i.heightMm)} high${off.frameTimber ? '' : `, ${i.studDepthMm}mm studs`}${off.bricks ? '' : `, with a brick outer leaf in ${BRICK_PHRASE[i.brick]}`}${open}.${left.length ? ` Excluding ${listWords(left)}.` : ''}`
}

export function describeTimberFrameBrick(i: TimberFrameBrickDescriptionInput): string {
  const off = i.off ?? {}
  const lines: string[] = []
  const wall = `external timber frame wall ${m(i.lengthMm)} long and ${m(i.heightMm)} high`
  if (!off.frameTimber) {
    lines.push(`Build an ${wall}: ${i.studLabel} studs at ${i.studCentresMm}mm centres on a sole plate${off.dpcSole ? '' : ' over a DPC'}, with a double top plate and noggins, and ${off.headers ? '' : 'a doubled timber header and '}trimmed studs round each opening.`)
  } else {
    lines.push(`An ${wall}.`)
    if (!off.dpcSole) lines.push('A DPC under the sole plate.')
    if (!off.headers && i.openingCount > 0) lines.push('A doubled timber header over each opening.')
  }
  if (!off.sheathing) lines.push(`${SHEATHING_PHRASE[i.sheathing]} sheathing to the outside${off.membrane ? '' : ', covered with a breather membrane'}.`)
  else if (!off.membrane) lines.push('A breather membrane to the outside of the frame.')
  const ins = i.insulation === 'none' || off.studInsulation ? '' : `${i.insulation === 'mineral' ? 'Mineral wool' : 'PIR board'} ${i.studDepthMm}mm thick between the studs`
  const outer = i.outerInsulationMm > 0 && !off.outerInsulation ? `${i.outerInsulationMm}mm of PIR board over the sheathing` : ''
  const board = i.lining === 'two' ? 'two layers of 12.5mm plasterboard' : '12.5mm plasterboard'
  const inside = [i.vcl && !off.vcl ? 'a vapour control layer' : '', i.lining === 'none' || off.plasterboard ? '' : `${board}${off.jointing ? '' : ', taped and jointed'}`].filter(Boolean).join(' and ')
  const fill = [ins, outer].filter(Boolean).join(', with ')
  if (fill) lines.push(`${fill.charAt(0).toUpperCase() + fill.slice(1)}.`)
  if (inside) lines.push(`Inside: ${inside}.`)
  const cavity = `${i.cavityMm}mm clear cavity`
  const inCavity = [off.ties ? '' : 'stainless steel ties back to the frame', off.barriers ? '' : 'cavity barriers', off.weeps ? '' : 'weep vents'].filter(Boolean)
  if (!off.bricks) lines.push(`A half-brick (102mm) outer leaf in ${BRICK_PHRASE[i.brick]}, laid in stretcher bond${off.mortarBinder || off.mortarSand ? '' : ` in ${MORTAR_PHRASE[i.mortar]}`}, with ${listWords([`a ${cavity}`, ...inCavity])}.`)
  else lines.push(`A ${cavity}${inCavity.length ? ` with ${listWords(inCavity)}` : ''}.`)
  if (i.openingCount > 0) {
    const narrow = i.openingCount - i.wideOpenings
    const beamPhrase = `a steel lintel or beam (${plural(i.wideOpenings, 'wide opening')} to the designer's size)`
    const lintel = !off.angleLintels && !off.beamLintels ? (i.wideOpenings > 0 ? `${beamPhrase} or a steel angle lintel` : 'a steel angle lintel')
      : !off.beamLintels && i.wideOpenings > 0 ? beamPhrase
      : !off.angleLintels && narrow > 0 ? 'a steel angle lintel over the narrower openings' : ''
    const what = [lintel ? `${lintel} carrying the brick` : '', off.trays ? '' : 'a cavity tray over each'].filter(Boolean).join(', and ')
    if (what) lines.push(`${plural(i.openingCount, 'opening')} with ${what}.`)
  }
  if (i.movementJointSpacingMm > 0 && !off.movementJoints) lines.push(`Movement joints in the brickwork about every ${m(i.movementJointSpacingMm)}.`)
  const left = [
    off.frameTimber ? 'the stud framing timber (studs, plates and noggins)' : '',
    off.headers ? (off.allHeaders ? 'the headers over the openings' : 'the header over one or more of the openings') : '',
    off.dpcSole ? 'the DPC under the sole plate' : '',
    off.sheathing ? 'the sheathing' : '',
    off.membrane ? 'the breather membrane' : '',
    off.studInsulation ? 'the insulation between the studs' : '',
    off.outerInsulation ? 'the PIR board over the sheathing' : '',
    off.vcl ? 'the vapour control layer' : '',
    off.plasterboard ? 'the plasterboard' : '',
    off.jointing ? 'taping and jointing' : '',
    off.bricks ? 'the bricks for the outer leaf' : '',
    off.mortarBinder && off.mortarSand ? 'the mortar materials' : off.mortarBinder ? `the ${i.mortar === 'lime' ? 'lime' : 'cement'} for the mortar` : off.mortarSand ? 'the sand for the mortar' : '',
    off.ties ? 'the frame ties' : '',
    off.barriers ? 'the cavity barriers' : '',
    off.weeps ? 'the weep vents' : '',
    off.angleLintels ? 'the steel angle lintels' : '',
    off.beamLintels ? 'the steel lintels or beams over the wide openings' : '',
    off.trays ? 'the cavity trays' : '',
    off.movementJoints ? 'movement joints' : '',
  ].filter(Boolean)
  lines.push(`Not included: ${left.map(x => `${x}, `).join('')}the foundation and the blockwork up to the DPC, the floors, the roof, the door and window units, skim plaster and painting inside, or scaffold, unless priced separately. The studs, headers, bracing and brick ties are to be confirmed by the designer.`)
  return lines.join('\n')
}
