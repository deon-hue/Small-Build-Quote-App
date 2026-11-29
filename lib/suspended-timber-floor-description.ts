// The words for a suspended timber floor on the quote: a short line (printed on the quote) and a full part-by-part description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

export interface SuspendedTimberDescriptionInput {
  kind: 'ground' | 'upper' | 'loft' | 'loft-storage'
  areaM2: number
  spanM: number
  centresMm: number
  joistDepthMm: number
  /** "C16" or "C24" */
  grade: string
  carry: 'plates' | 'hangers'
  extraJoists: number
  sleeperRows: number
  strutting: boolean
  insulationMm: number
  vcl: boolean
  deck: 'chipboard-22' | 'ply-18'
  groundCover: 'none' | 'gravel' | 'concrete'
  /** What is unticked in the cost breakdown, so the words do not promise it. Left out, the words are as they always were. */
  off?: SuspendedTimberOff
  /** True when labour is priced: an unticked material is then still laid or fitted by us, and only its supply is left out. */
  labourPriced?: boolean
}

/** Each true means that cost line is unticked. */
export interface SuspendedTimberOff {
  coverMembrane?: boolean
  /** the gravel or the concrete oversite */
  cover?: boolean
  plates?: boolean; dpc?: boolean; hangers?: boolean; joists?: boolean; strutting?: boolean; insulation?: boolean; netting?: boolean; vcl?: boolean; deck?: boolean; deckFixings?: boolean
}

const listOf = (items: (string | false | undefined)[]) => {
  const x = items.filter((s): s is string => !!s)
  return x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}

const KIND_NAME: Record<SuspendedTimberDescriptionInput['kind'], string> = {
  ground: 'ground floor', upper: 'upper floor', loft: 'loft floor', 'loft-storage': 'loft storage floor',
}
const DECK_NAME = { 'chipboard-22': '22mm T&G P5 chipboard', 'ply-18': '18mm T&G plywood' }

export function describeSuspendedTimberFloorShort(i: SuspendedTimberDescriptionInput): string {
  // with labour priced every line is still fitted: the line claims them all and notes whose supply is left out
  const un = i.off ?? {}
  const off: SuspendedTimberOff = i.labourPriced ? {} : un
  const joists = off.joists ? '' : `47 × ${i.joistDepthMm}mm ${i.grade} joists at ${i.centresMm}mm centres spanning ${i.spanM.toFixed(1)}m`
  const rest = listOf([!off.deck && `${DECK_NAME[i.deck]} decking`, i.insulationMm > 0 && !off.insulation && `${i.insulationMm}mm insulation`])
  const body = joists && rest ? `${joists}, with ${rest}` : joists || rest
  const left = listOf([un.joists && 'joists', un.deck && 'decking', i.insulationMm > 0 && un.insulation && 'insulation'])
  return `Suspended timber ${KIND_NAME[i.kind]}, ${i.areaM2.toFixed(1)}m²${body ? `: ${body}` : ''}${left ? ` (${i.labourPriced ? 'supply of ' : ''}${left} not included)` : ''}.`
}

export function describeSuspendedTimberFloor(i: SuspendedTimberDescriptionInput): string {
  const un = i.off ?? {}
  const off: SuspendedTimberOff = i.labourPriced ? {} : un
  const lines: string[] = []
  if (i.kind === 'ground') {
    if (i.groundCover !== 'none') {
      const stone = i.groundCover === 'gravel' ? '50mm of gravel' : 'a 100mm concrete oversite'
      const laid = listOf([!off.coverMembrane && 'a membrane', !off.cover && stone])
      if (laid) lines.push(`Cover the ground under the floor with ${laid}.`)
    }
    if (i.carry === 'plates') {
      const along = `along the bearing walls${i.sleeperRows > 0 ? ` and along the ${i.sleeperRows} row${i.sleeperRows === 1 ? '' : 's'} of sleeper wall in the void` : ''}`
      if (!off.plates) lines.push(`Lay treated wall plates${off.dpc ? '' : ' on a DPC'} ${along}.`)
      else if (!off.dpc) lines.push(`Lay a DPC ${along}.`)
    }
  } else if (i.carry === 'plates' && !off.plates) {
    lines.push('Fix treated wall plates along the bearing walls.')
  }
  const strutting = i.strutting && !off.strutting
  if (!off.joists) {
    const carried = i.carry === 'hangers' ? (off.hangers ? '' : ', hung in joist hangers') : (off.plates ? '' : ', bearing on the wall plates')
    lines.push(`Fit 47 × ${i.joistDepthMm}mm ${i.grade} joists at ${i.centresMm}mm centres spanning ${i.spanM.toFixed(1)}m${carried}${i.extraJoists > 0 ? `, with ${i.extraJoists} extra doubled or trimming joist${i.extraJoists === 1 ? '' : 's'}` : ''}${strutting ? ', and strutting between them' : ''}.`)
  } else {
    const fitted = listOf([i.carry === 'hangers' && !off.hangers && 'joist hangers', strutting && 'strutting between the joists'])
    if (fitted) lines.push(`Fit ${fitted}.`)
  }
  if (i.insulationMm > 0 && !off.insulation) lines.push(`Fit ${i.insulationMm}mm mineral wool insulation between the joists${i.kind === 'ground' ? (off.netting ? '' : ', held up on netting') : ' for sound and warmth'}.`)
  if (i.vcl && !off.vcl) lines.push('Lay a vapour control layer over the joists.')
  if (!off.deck) lines.push(`Fix ${DECK_NAME[i.deck]} over the whole floor (${i.areaM2.toFixed(1)}m²), ${off.deckFixings ? 'with the joints staggered' : 'glued and screwed with the joints staggered'}, leaving it ready for the floor covering.`)
  // every line here is a material: with labour priced it is only its supply that is left out
  const unticked = listOf([
    un.coverMembrane && 'the membrane over the ground', un.cover && (i.groundCover === 'concrete' ? 'the concrete oversite' : 'the gravel'), un.plates && 'the wall plates', un.dpc && 'the DPC',
    un.hangers && 'the joist hangers', un.joists && 'the joists', un.strutting && 'the strutting', un.insulation && 'the insulation', un.netting && 'the netting to hold the insulation',
    un.vcl && 'the vapour control layer', un.deck && 'the decking', un.deckFixings && 'the screws and adhesive for the decking',
  ])
  const missing = i.labourPriced && unticked ? `the supply of ${unticked} (we fit it)` : unticked
  lines.push(`Not included: ${i.kind === 'ground' ? 'the sleeper walls and the air bricks and vents through the walls (priced separately), ' : 'the ceiling under the floor (priced under Plastering & Boarding), any steel beams the joists bear on, '}or the floor finish on top.${missing ? ` Also not included: ${missing}.` : ''}`)
  return lines.join('\n')
}
