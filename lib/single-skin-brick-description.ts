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
  /** a pier at each end of the wall: 0, 1 or 2 (left out: 2) */
  endPiers?: 0 | 1 | 2
  /** a pier each side of every wide opening (left out: yes) */
  piersBesideOpenings?: boolean
  /** how many openings are wide enough to have a pier each side (left out: taken to be as many as there are openings) */
  besideOpeningCount?: number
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
  /** labour is in the price: an unticked material is still built or fitted, and only its supply is left out */
  labour?: boolean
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

/** What the words may no longer claim: everything unticked, or with labour priced nothing (every line here is a material we still build or fit). The finishes arrive already worded. */
const claimOff = (i: SingleSkinDescriptionInput): SingleSkinOff => {
  const off = i.off ?? {}
  return i.labour ? { finishes: off.finishes } : off
}

export function describeSingleSkinShort(i: SingleSkinDescriptionInput): string {
  const off = i.off ?? {}
  const claim = claimOff(i)
  const piers = i.pierCount > 0 && !claim.pierBricks ? `, with ${plural(i.pierCount, 'brick pier')}` : ''
  const open = i.openingCount > 0 ? ` and ${plural(i.openingCount, 'opening')}${claim.concreteLintel || claim.steelLintel ? '' : ' with lintels'}` : ''
  const left = [claim.wallBricks ? 'the bricks for the wall' : '', i.pierCount > 0 && claim.pierBricks ? 'the brick piers' : ''].filter(Boolean)
  const supply = !i.labour ? [] : [off.wallBricks ? 'the bricks for the wall' : '', i.pierCount > 0 && off.pierBricks ? 'the bricks for the piers' : '', i.openingCount > 0 && (off.concreteLintel || off.steelLintel) ? 'the lintels' : ''].filter(Boolean)
  return `Single skin brick wall ${m(i.lengthMm)} long x ${m(i.heightMm)} high${claim.wallBricks ? '' : ` in ${BRICK_PHRASE[i.brick]}`}${piers}${open}.${left.length ? ` Excluding ${listWords(left)}.` : ''}${supply.length ? ` Supply of ${listWords(supply)} not included.` : ''}`
}

export function describeSingleSkin(i: SingleSkinDescriptionInput): string {
  const off = i.off ?? {}
  const claim = claimOff(i)
  const noMortar = !!(claim.mortarBinder || claim.mortarSand)
  const lines: string[] = []
  const wall = `Build a single skin (half-brick, 102mm) wall ${m(i.lengthMm)} long and ${m(i.heightMm)} high`
  lines.push(claim.wallBricks
    ? `${wall} in stretcher bond${noMortar ? '' : ` with ${MORTAR_PHRASE[i.mortar]}`}.`
    : `${wall} in ${BRICK_PHRASE[i.brick]}, laid in stretcher bond${noMortar ? '' : ` in ${MORTAR_PHRASE[i.mortar]}`}.`)
  if (i.pierCount > 0) {
    // only the places the settings really put piers
    const beside = i.piersBesideOpenings !== false && i.openingCount > 0 && (i.besideOpeningCount ?? i.openingCount) > 0
    const places = [i.endPiers === 0 ? '' : i.endPiers === 1 ? 'at one end' : 'at the ends', beside ? 'beside the wide openings' : ''].filter(Boolean)
    const place = i.pierSpacingMm > 0 ? `, at about ${m(i.pierSpacingMm)} centres${places.map(p => ` and ${p}`).join('')}` : ''
    if (!claim.pierBricks) lines.push(`${plural(i.pierCount, 'brick pier')} ${PIER_WIDTH_PHRASE[i.pierWidth]} wide and ${PIER_DEPTH_PHRASE[i.pierDepth]} overall on the ${i.pierSide} face, built up with the wall${place}${claim.dpcPiers ? '' : ', on a DPC'}.`)
  } else {
    lines.push('No piers are included in this wall.')
  }
  if (i.openingCount > 0) {
    // openings over 2.4m always take the steel line; the others take whichever lintel was chosen
    const narrow = i.openingCount - i.wideOpenings
    const narrowOff = i.lintel === 'steel' ? claim.steelLintel : claim.concreteLintel
    const pads = claim.padstones ? '' : ' on padstones'
    const what = i.wideOpenings > 0
      ? `${plural(i.wideOpenings, 'wide opening')}${claim.steelLintel ? '' : ` with a steel lintel or beam${pads}`}${narrow > 0 ? (narrowOff ? ` and ${plural(narrow, 'other opening')}` : ` and ${narrow} with ${i.lintel === 'steel' ? 'steel' : 'precast concrete'} lintels`) : ''}`
      : `${plural(i.openingCount, 'opening')}${narrowOff ? '' : ` with ${i.lintel === 'steel' ? `steel lintels${pads}` : 'precast concrete lintels'}`}`
    lines.push(`${what.charAt(0).toUpperCase() + what.slice(1)}${claim.wallBricks ? '' : ', with the brickwork formed round each opening'}.`)
  }
  const dpcPiers = !claim.dpcPiers && !claim.pierBricks
  if (!claim.dpc) lines.push(dpcPiers ? 'DPC under the wall and the piers.' : 'DPC under the wall.')
  else if (!claim.dpcPiers && i.pierCount > 0) lines.push('DPC under the piers.')
  if (i.coping === 'concrete' && !claim.coping) lines.push('Precast concrete coping to the top of the wall.')
  if (i.movementJointSpacingMm > 0 && !claim.movementJoints) lines.push(`Movement joints about every ${m(i.movementJointSpacingMm)}.`)
  if (i.outsideFinish !== 'none') lines.push(`Outside finish: ${i.outsideFinish}.`)
  if (i.insideFinish !== 'none') lines.push(`Inside finish: ${i.insideFinish}.`)
  lines.push('A single skin wall is not insulated or weathertight enough for a heated or lived-in room: it is for a garage, store or outbuilding.')
  const supply = (what: string, weStill: string) => (i.labour ? `the supply of ${what} (we ${weStill})` : what)
  const left = [
    off.wallBricks ? supply('the bricks for the wall', 'lay them') : '',
    off.pierBricks ? (i.labour ? supply('the bricks for the piers', 'build them') : 'the brick piers') : '',
    off.mortarBinder && off.mortarSand ? supply('the mortar materials', 'mix them') : off.mortarBinder ? supply(`the ${i.mortar === 'lime' ? 'lime' : 'cement'} for the mortar`, 'mix it') : off.mortarSand ? supply('the sand for the mortar', 'mix it') : '',
    off.concreteLintel ? supply('the concrete lintels', 'fit them') : '',
    off.steelLintel ? supply('the steel lintels or beams', 'fit them') : '',
    off.padstones ? supply('the padstones', 'lay them') : '',
    off.dpc ? supply('the DPC under the wall', 'lay it') : '',
    off.dpcPiers ? supply('the DPC under the piers', 'lay it') : '',
    off.coping ? supply('the coping', 'fit it') : '',
    off.movementJoints ? (i.labour ? supply('the movement joint materials', 'form the joints') : 'movement joints') : '',
    ...(off.finishes ?? []),
  ].filter(Boolean)
  // a plaster finish that is described inside is not listed as left out (painting still is)
  const inside = /plaster(?!board)/i.test(i.insideFinish) ? 'painting inside' : 'plastering or painting inside'
  const designer = i.openingCount > 0 ? 'The pier size and spacing, the lintels over wide openings and the ties to the roof' : 'The pier size and spacing and the ties to the roof'
  lines.push(`Not included: ${left.map(x => `${x}, `).join('')}the foundation, the wall plate, the roof, the door or window units, and ${inside}. ${designer} are to be confirmed by the designer.`)
  return lines.join('\n')
}
