// The words for the single skin brick wall calculator: a short one-line description (the quote line) and the full part-by-part text ("What's included"). Pure, so both follow the calculator's settings until they are
// edited by hand. Type imports only (no runtime import of the engine), as every description module here.

import type { SkinBrick, BrickMortar, SkinLintel, SkinCoping, PierWidth, PierDepth, PierSide } from './single-skin-brick-wall'

const BRICK_PHRASE: Record<SkinBrick, string> = {
  'stock-new': 'new London stock style facing bricks',
  'stock-reclaimed': 'cleaned reclaimed stock bricks',
  'machine': 'machine-made facing bricks',
  'engineering': 'engineering bricks',
  'common': 'common bricks',
}
const MORTAR_PHRASE: Record<BrickMortar, string> = { lime: 'lime mortar (NHL 3.5)', cement: 'cement and sand mortar' }
const PIER_WIDTH_PHRASE: Record<PierWidth, string> = { 'one': '215mm', 'one-half': '327mm', 'two': '440mm' }
const PIER_DEPTH_PHRASE: Record<PierDepth, string> = { 'one': '215mm', 'one-half': '327mm' }

export interface SingleSkinDescriptionInput {
  lengthMm: number
  heightMm: number
  brick: SkinBrick
  mortar: BrickMortar
  pierCount: number
  pierWidth: PierWidth
  pierDepth: PierDepth
  pierSide: PierSide
  pierSpacingMm: number
  openingCount: number
  /** how many of the openings are wider than 2.4m, so have a steel lintel or beam whatever lintel was chosen */
  wideOpenings: number
  lintel: SkinLintel
  coping: SkinCoping
  movementJointSpacingMm: number
  outsideFinish: string   // 'none' or the finish's name
  insideFinish: string
  /** the cost lines unticked in the breakdown: the words claim none of them (left out: everything is in the price) */
  off?: SingleSkinOff
}

export interface SingleSkinOff {
  wallBricks?: boolean
  pierBricks?: boolean
  mortarBinder?: boolean
  mortarSand?: boolean
  concreteLintel?: boolean
  steelLintel?: boolean
  padstones?: boolean
  dpc?: boolean
  dpcPiers?: boolean
  coping?: boolean
  movementJoints?: boolean
  /** what of the outside and inside finishes was unticked, in words (outsideFinish / insideFinish then name only what is priced) */
  finishes?: string[]
}

const m = (mm: number) => `${(mm / 1000).toFixed(2)}m`
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`
const listWords = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

export function describeSingleSkinShort(i: SingleSkinDescriptionInput): string {
  const off = i.off ?? {}
  const piers = i.pierCount > 0 && !off.pierBricks ? `, with ${plural(i.pierCount, 'brick pier')}` : ''
  const open = i.openingCount > 0 ? ` and ${plural(i.openingCount, 'opening')}${off.concreteLintel || off.steelLintel ? '' : ' with lintels'}` : ''
  const left = [off.wallBricks ? 'the bricks for the wall' : '', i.pierCount > 0 && off.pierBricks ? 'the brick piers' : ''].filter(Boolean)
  return `Single skin brick wall ${m(i.lengthMm)} long x ${m(i.heightMm)} high${off.wallBricks ? '' : ` in ${BRICK_PHRASE[i.brick]}`}${piers}${open}.${left.length ? ` Excluding ${listWords(left)}.` : ''}`
}

export function describeSingleSkin(i: SingleSkinDescriptionInput): string {
  const off = i.off ?? {}
  const noMortar = !!(off.mortarBinder || off.mortarSand)
  const lines: string[] = []
  const wall = `Build a single skin (half-brick, 102mm) wall ${m(i.lengthMm)} long and ${m(i.heightMm)} high`
  lines.push(off.wallBricks
    ? `${wall} in stretcher bond${noMortar ? '' : ` with ${MORTAR_PHRASE[i.mortar]}`}.`
    : `${wall} in ${BRICK_PHRASE[i.brick]}, laid in stretcher bond${noMortar ? '' : ` in ${MORTAR_PHRASE[i.mortar]}`}.`)
  if (i.pierCount > 0) {
    const place = i.pierSpacingMm > 0 ? `, at about ${m(i.pierSpacingMm)} centres and at the ends and beside the wide openings` : ''
    if (!off.pierBricks) lines.push(`${plural(i.pierCount, 'brick pier')} ${PIER_WIDTH_PHRASE[i.pierWidth]} wide and ${PIER_DEPTH_PHRASE[i.pierDepth]} overall on the ${i.pierSide} face, built up with the wall${place}${off.dpcPiers ? '' : ', on a DPC'}.`)
  } else {
    lines.push('No piers are included in this wall.')
  }
  if (i.openingCount > 0) {
    // openings over 2.4m always take the steel line; the others take whichever lintel was chosen
    const narrow = i.openingCount - i.wideOpenings
    const narrowOff = i.lintel === 'steel' ? off.steelLintel : off.concreteLintel
    const pads = off.padstones ? '' : ' on padstones'
    const what = i.wideOpenings > 0
      ? `${plural(i.wideOpenings, 'wide opening')}${off.steelLintel ? '' : ` with a steel lintel or beam${pads}`}${narrow > 0 ? (narrowOff ? ` and ${plural(narrow, 'other opening')}` : ` and ${narrow} with ${i.lintel === 'steel' ? 'steel' : 'precast concrete'} lintels`) : ''}`
      : `${plural(i.openingCount, 'opening')}${narrowOff ? '' : ` with ${i.lintel === 'steel' ? `steel lintels${pads}` : 'precast concrete lintels'}`}`
    lines.push(`${what.charAt(0).toUpperCase() + what.slice(1)}${off.wallBricks ? '' : ', with the brickwork formed round each opening'}.`)
  }
  const dpcPiers = !off.dpcPiers && !off.pierBricks
  if (!off.dpc) lines.push(dpcPiers ? 'DPC under the wall and the piers.' : 'DPC under the wall.')
  else if (!off.dpcPiers && i.pierCount > 0) lines.push('DPC under the piers.')
  if (i.coping === 'concrete' && !off.coping) lines.push('Precast concrete coping to the top of the wall.')
  if (i.movementJointSpacingMm > 0 && !off.movementJoints) lines.push(`Movement joints about every ${m(i.movementJointSpacingMm)}.`)
  if (i.outsideFinish !== 'none') lines.push(`Outside finish: ${i.outsideFinish}.`)
  if (i.insideFinish !== 'none') lines.push(`Inside finish: ${i.insideFinish}.`)
  lines.push('A single skin wall is not insulated or weathertight enough for a heated or lived-in room: it is for a garage, store or outbuilding.')
  const left = [
    off.wallBricks ? 'the bricks for the wall' : '',
    off.pierBricks ? 'the brick piers' : '',
    off.mortarBinder && off.mortarSand ? 'the mortar materials' : off.mortarBinder ? `the ${i.mortar === 'lime' ? 'lime' : 'cement'} for the mortar` : off.mortarSand ? 'the sand for the mortar' : '',
    off.concreteLintel ? 'the concrete lintels' : '',
    off.steelLintel ? 'the steel lintels or beams' : '',
    off.padstones ? 'the padstones' : '',
    off.dpc ? 'the DPC under the wall' : '',
    off.dpcPiers ? 'the DPC under the piers' : '',
    off.coping ? 'the coping' : '',
    off.movementJoints ? 'movement joints' : '',
    ...(off.finishes ?? []),
  ].filter(Boolean)
  lines.push(`Not included: ${left.map(x => `${x}, `).join('')}the foundation, the wall plate, the roof, the door or window units, and plastering or painting inside, unless priced separately. The pier size and spacing, the lintels over wide openings and the ties to the roof are to be confirmed by the designer.`)
  return lines.join('\n')
}
