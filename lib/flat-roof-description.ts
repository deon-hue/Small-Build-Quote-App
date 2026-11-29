// The customer-facing description of a flat roof — what's included, part by part — written from the flat
// roof calculator's choices. It's plain English for the quote, one short paragraph per part of the roof
// (structure, insulation, covering, edges and drainage, parapet, rooflight openings), followed by what is
// not included. Only the parts that are actually in the roof are described. Kept as its own pure function
// so its wording can be tested, and so the calculator's own screen stays about the calculator.

import type { FlatRoofBuildUp, FlatRoofEdges, RoofOpeningKind } from './assembly-calc'

export interface FlatRoofDescriptionInput {
  /** the fall runs across the joists, so the firrings lie across them */
  fallAcross?: boolean
  /** joists added by hand over and above those at the centres */
  extraJoists?: number
  buildUp: FlatRoofBuildUp
  lengthMm: number
  widthMm: number
  fallRatio: number
  joistSystem: 'c24' | 'c16' | 'posi'
  joistDepth: number
  centresMm: number
  deckLabel: string            // e.g. '18mm WBP plywood'
  strutting: boolean           // herringbone strutting between solid timber joists
  insulationMm: number
  covering: 'epdm' | 'grp' | 'tpo'
  fascia: boolean
  downpipes: number
  edges: FlatRoofEdges
  /** The joists at an existing wall square-on to them: hung from a ledger, or bearing on a plate and strapped. */
  ledgerEnds: number           // 0, 1 or 2 ends hung from a ledger
  wallPlateEnds: number        // ends that bear on a wall plate
  endStraps: boolean           // a bearing end at an existing wall is strapped to it
  sideStrapped: boolean        // the first joist is strapped to an existing wall running alongside
  abutmentLm: number
  edgeTrimLm: number
  gutterLm: number
  parapet?: { lm: number; heightMm: number; type: 'cavity-brick-block' | 'solid-block'; rainwaterOutlets: number; overflowOutlets: number }
  openings: { kind: RoofOpeningKind; widthMm: number; depthMm: number; trimmers: 2 | 3 }[]
  /** The GRP or EPDM system's make, when it's named on the quote — e.g. 'Cure It'. */
  brand?: string
  /** The gutter's material as it reads on the quote, e.g. 'aluminium'; 'uPVC half-round' when not given. */
  gutterLabel?: string
  /** What covers the top of the upstand at an existing wall; 'lead' when not given. */
  wallFlashing?: 'lead' | 'simulated' | 'cover' | 'none'
  /** False for an uninsulated roof (a garage): no insulation, vapour control layer or ventilation. True when not given. */
  insulated?: boolean
  /** A garage flat roof priced with its structure: its insulation (if it has any) is part of the structure's line. */
  insulationWithStructure?: boolean
  /** The roof is a garage roof, a simple flat roof over a garage. */
  garage?: boolean
  /** What is unticked in the cost breakdown, so the words do not promise it. Left out (or all false) the words are as they always were. */
  off?: FlatRoofOff
  /** True when labour is priced: an unticked material is then still fitted by us, and only its supply is left out. */
  labourPriced?: boolean
  /** True when the labour to fit the rooflights is priced here: we fit them, and only their supply is left out. */
  fittingRooflights?: boolean
  /** False when no edge trim is chosen at any edge, so none is promised. True when not given. */
  edgeTrims?: boolean
  /** What the downpipes are made of, when it is not what the gutter is made of. */
  downpipeLabel?: string
  /** Downpipe pipe is priced without a number of downpipes (added by hand). */
  loosePipe?: boolean
  /** The outlets and hopper heads in the breakdown, by number. Left out, the gutters words do not name them. */
  drainParts?: { outlets: number; overflows: number; hoppers: number }
  /** False when no gutter, downpipe, outlet or fitting is chosen at all. True when not given. */
  rainwaterPriced?: boolean
}

/** Each true means every cost line of that kind is unticked. A kind with no cost line in this part of the roof is never true. */
export interface FlatRoofOff {
  joists?: boolean; trimmers?: boolean; wallPlate?: boolean; ledger?: boolean; ledgerBolts?: boolean; hangers?: boolean; straps?: boolean; strutting?: boolean; firrings?: boolean; deck?: boolean
  vcl?: boolean; insulation?: boolean; insulationFix?: boolean; eavesVents?: boolean
  /** the EPDM or TPO membrane */
  membrane?: boolean
  grpMat?: boolean; grpResin?: boolean; grpHardener?: boolean; grpTopcoat?: boolean
  adhesive?: boolean; seams?: boolean; edgeTrim?: boolean
  /** the flashing at an existing wall */
  flashing?: boolean
  fascia?: boolean; gutter?: boolean; downpipes?: boolean; parapetOutlets?: boolean; overflowOutlets?: boolean; hoppers?: boolean
  /** every gutter, downpipe, outlet and fascia line in this part */
  rainwater?: boolean
  parapetBricks?: boolean; parapetBlocks?: boolean; parapetTies?: boolean; parapetCement?: boolean; parapetSand?: boolean; parapetRender?: boolean; parapetTray?: boolean; parapetCoping?: boolean
  kerbTimber?: boolean; kerbCladding?: boolean
  /** anything else unticked that the words only imply (one edge's trim, the gutter brackets), already in plain words */
  other?: string[]
}

const metres = (mm: number) => (mm / 1000).toFixed(2)
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)
// 'an 18mm', 'a 12mm' — spoken, so 8, 11 and 18 take 'an'.
const aOrAn = (label: string) => (/^(8|11|18)/.test(label) ? 'an' : 'a')
const KIND_PHRASE: Record<RoofOpeningKind, string> = {
  'lantern': 'a lantern',
  'roof-window': 'a roof window',
  'dome': 'a dome rooflight',
  'hatch': 'an access hatch',
}
// 'a', 'a and b', 'a, b and c': the empty ones left out
const listOf = (items: (string | number | false | undefined)[]) => {
  const x = items.filter((s): s is string => !!s)
  return x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}
const notIn = (items: (string | number | false | undefined)[]) => { const l = listOf(items); return l ? ` (${l} not included)` : '' }
// with labour priced, it is only the supply of an unticked material that is left out
const supplyNotIn = (items: (string | number | false | undefined)[]) => { const l = listOf(items); return l ? ` (supply of ${l} not included)` : '' }
// An insulated roof with the insulation thickness at nothing has no insulation to talk about
const noThickness = (i: FlatRoofDescriptionInput) => i.insulated !== false && i.insulationMm <= 0

// The edges with a gutter, in words. When the fall runs across the joists the water runs to the right-hand side.
function gutterAlong(i: FlatRoofDescriptionInput): string {
  const on = (['low', 'high', 'left', 'right'] as const).filter(k => i.edges[k] === 'gutter')
  if (on.length === 0) return ''
  if (!i.fallAcross) {
    const name = { low: 'the low edge', high: 'the high edge', left: 'the left-hand edge', right: 'the right-hand edge' }
    return ` along ${listOf(on.map(k => name[k]))}`
  }
  const bothSides = on.includes('low') && on.includes('high')
  return ` along ${listOf([on.includes('right') && 'the low edge', on.includes('left') && 'the high edge', bothSides ? 'both side edges' : (on.includes('low') || on.includes('high')) && 'a side edge'])}`
}

// The outlets and hopper heads that are priced and may be named (nothing when the calculator did not say what is there)
function drainBits(i: FlatRoofDescriptionInput, off: FlatRoofOff): string[] {
  const d = i.drainParts
  if (!d) return []
  return [
    d.outlets > 0 && !off.parapetOutlets && `${d.outlets} rainwater ${plural(d.outlets, 'outlet', 'outlets')}${i.parapet ? ' through the parapet' : ''}`,
    d.overflows > 0 && !off.overflowOutlets && `${d.overflows} overflow ${plural(d.overflows, 'outlet', 'outlets')}`,
    d.hoppers > 0 && !off.hoppers && `${d.hoppers} hopper ${plural(d.hoppers, 'head', 'heads')}`,
  ].filter((s): s is string => !!s)
}

// No waterproof covering: the membrane, or for GRP both the mat and the resin that make the roof
const coveringIsOff = (i: FlatRoofDescriptionInput) => (i.covering === 'grp' ? !!(i.off?.grpMat && i.off?.grpResin) : !!i.off?.membrane)
// No parapet wall: the masonry itself unticked
const masonryIsOff = (i: FlatRoofDescriptionInput) => !!i.parapet && !!i.off?.parapetBlocks && (i.parapet.type === 'cavity-brick-block' ? !!i.off?.parapetBricks : true)

/** What has been unticked, in plain words, for the 'Also not included' sentence. */
function leftOut(i: FlatRoofDescriptionInput): string[] {
  const o = i.off ?? {}
  const covOff = coveringIsOff(i), masonryOff = masonryIsOff(i)
  const x: (string | false | undefined)[] = [
    o.joists && 'the joists', o.trimmers && 'the trimmers and headers round the rooflight openings', o.wallPlate && 'the wall plates',
    o.ledger && 'the ledger plate', o.ledgerBolts && 'the ledger anchor bolts', o.hangers && 'the joist hangers', o.straps && 'the restraint straps',
    o.strutting && 'the strutting', o.firrings && 'the firrings that form the fall', o.deck && 'the deck',
    o.insulation && 'the insulation', o.vcl && 'the vapour control layer', o.insulationFix && 'the insulation adhesive and fixings', o.eavesVents && 'the eaves ventilation strips',
    covOff && (i.covering === 'grp' ? 'the GRP fibreglass covering' : i.covering === 'epdm' ? 'the EPDM rubber membrane' : 'the TPO membrane'),
    !covOff && o.grpMat && 'the reinforcement mat', !covOff && o.grpResin && 'the roofing resin', !covOff && o.grpHardener && 'the resin hardener', !covOff && o.grpTopcoat && 'the topcoat',
    o.adhesive && 'the bonding adhesive', o.seams && 'the seam tape and corner patches', o.edgeTrim && 'the edge trims', o.flashing && 'the flashing to the existing wall',
    o.fascia && 'the uPVC fascia board', o.gutter && 'the gutter', o.downpipes && 'the downpipes',
    o.parapetOutlets && 'the rainwater outlets through the parapet', o.overflowOutlets && 'the overflow outlets through the parapet',
    masonryOff && 'the parapet masonry', !masonryOff && o.parapetBricks && 'the facing bricks to the parapet', !masonryOff && o.parapetBlocks && 'the blockwork to the parapet',
    o.parapetTies && 'the parapet wall ties', o.parapetCement && 'the cement for the parapet mortar', o.parapetSand && 'the sand for the parapet mortar', o.parapetRender && 'the parapet render',
    o.parapetTray && 'the DPC and cavity tray at the parapet', o.parapetCoping && 'the parapet coping',
    o.kerbTimber && 'the kerb timber to the rooflight openings', o.kerbCladding && 'the kerb cladding',
    ...(o.other ?? []),
  ]
  return x.filter((s): s is string => !!s)
}

/** Which part of the roof the description is for, when the roof is priced in parts: its structure, its covering, or its
 * gutters. 'complete' describes all of it. */
export type DescribePart = 'complete' | 'structure' | 'covering' | 'gutters'

const COVERING_SHORT = { epdm: 'EPDM rubber', grp: 'GRP fibreglass', tpo: 'TPO single-ply' } as const

/** The one-line version for the quote's phase line, e.g. "Warm flat roof, 5.00 × 3.20m (16.0 m²) — EPDM rubber
 * covering, parapet wall and 2 rooflight openings." The full part-by-part text is `describeFlatRoof`. */
export function describeFlatRoofShort(i: FlatRoofDescriptionInput, part: DescribePart = 'complete'): string {
  const area = (i.lengthMm / 1000) * (i.widthMm / 1000)
  // With labour priced every line is still fitted, so the line claims them all and notes only whose supply is left out
  const labour = !!i.labourPriced
  const claim: FlatRoofDescriptionInput = labour ? { ...i, off: undefined } : i
  const off = claim.off ?? {}
  const covOff = coveringIsOff(claim)
  const insOff = i.insulated !== false && !!off.insulation
  const noIns = noThickness(i)
  const un = i.off ?? {}
  const unCov = coveringIsOff(i)
  const unIns = i.insulated !== false && !!un.insulation
  const leftWords = labour ? supplyNotIn : notIn
  if (part === 'structure') {
    const joists = i.joistSystem === 'posi' ? `${i.joistDepth}mm Posi-joists` : `47×${i.joistDepth} ${i.joistSystem.toUpperCase()} joists`
    const openings = i.openings.length ? `${i.openings.length} rooflight ${plural(i.openings.length, 'opening', 'openings')}` : ''
    const ins = i.insulationWithStructure && i.insulated !== false ? (insOff || noIns ? '' : `, with ${i.insulationMm}mm ${i.buildUp === 'warm' ? 'PIR' : 'mineral wool'} insulation`) : (i.garage && i.insulated === false ? ' (uninsulated)' : '')
    const body = listOf([!off.joists && `${joists} at ${i.centresMm}mm centres`, !off.firrings && 'firrings', !off.deck && 'deck'])
    const content = body && openings ? `${body} and ${openings}` : body || openings
    const left = leftWords([un.joists && 'joists', un.firrings && 'firrings', un.deck && 'deck', i.insulationWithStructure && unIns && 'insulation'])
    return `${i.garage ? 'Garage flat roof' : 'Flat roof'} structure, ${metres(i.lengthMm)} × ${metres(i.widthMm)}m${content ? ` — ${content}` : ''}${ins}${left}.`
  }
  if (part === 'covering') {
    const brand = i.covering === 'grp' && i.brand ? ` (${i.brand})` : ''
    const trims = i.edgeTrims !== false
    const withs = listOf([i.insulated !== false && !insOff && !noIns && `${i.buildUp} roof insulation`, trims && !off.edgeTrim && 'edge trims'])
    const main = covOff ? withs : `${COVERING_SHORT[i.covering]}${brand} covering${withs ? ` with ${withs}` : ''}`
    return `Flat roof covering, ${area.toFixed(1)} m²${main ? ` — ${main}` : ''}${leftWords([unCov && 'waterproof covering', unIns && 'insulation', labour && trims && un.edgeTrim && 'edge trims'])}.`
  }
  if (part === 'gutters') {
    const label = i.gutterLabel ?? 'uPVC half-round'
    const pipeLabel = i.downpipeLabel ?? label
    const gutter = i.gutterLm > 0 && !off.gutter
    const counted = i.downpipes > 0 ? `${i.downpipes} ${pipeLabel !== label ? `${pipeLabel} ` : ''}${plural(i.downpipes, 'downpipe', 'downpipes')}` : i.loosePipe ? 'downpipe pipework' : ''
    const pipes = !off.downpipes && counted !== ''
    const bits = drainBits(i, off)
    const supplyOnly = labour ? [
      !!i.drainParts?.outlets && un.parapetOutlets && 'rainwater outlets', !!i.drainParts?.overflows && un.overflowOutlets && 'overflow outlets', !!i.drainParts?.hoppers && un.hoppers && 'hopper heads',
    ] : []
    // a fascia board is only priced where there is an edge to fix it to
    const board = i.fascia && !off.fascia && i.edgeTrimLm > 0
    const plusBoard = board ? ', plus a uPVC fascia board' : ''
    const unBoard = i.fascia && i.edgeTrimLm > 0 && un.fascia && 'fascia board'
    const note = (items: (string | false | undefined)[]) => leftWords([...items, ...supplyOnly, unBoard])
    const unGutter = i.gutterLm > 0 && un.gutter && 'gutter'
    const unPipes = un.downpipes && 'downpipes'
    if (gutter && pipes) return `Gutters and downpipes — ${label} gutter, ${i.gutterLm.toFixed(1)}m, with ${listOf([counted, ...bits])}${plusBoard}${note(labour ? [unGutter, unPipes] : [])}.`
    if (gutter) return `Gutter — ${label} gutter, ${i.gutterLm.toFixed(1)}m${bits.length ? `, with ${listOf(bits)}` : ''}${plusBoard}${note([labour && unGutter, unPipes])}.`
    if (pipes) {
      const only = i.downpipes > 0 ? `${i.downpipes} ${plural(i.downpipes, 'downpipe', 'downpipes')}` : counted
      return `Rainwater downpipes — ${only}, ${pipeLabel}${bits.length ? `, with ${listOf(bits)}` : ''}${plusBoard}${note([unGutter, labour && unPipes])}.`
    }
    const left = note([unGutter, unPipes])
    if (bits.length) return `Rainwater goods — ${listOf(bits)}${plusBoard}${left}.`
    if (board) return `Fascia board to the flat roof${left}.`
    if (left) return `Rainwater goods${left}.`
    return 'Rainwater goods — none included.'
  }
  const masonryOff = masonryIsOff(claim)
  const also: string[] = []
  if (i.parapet && i.parapet.lm > 0 && !masonryOff) also.push('parapet wall')
  if (i.openings.length) also.push(`${i.openings.length} rooflight ${plural(i.openings.length, 'opening', 'openings')}`)
  const extras = also.length === 0 ? '' : also.length === 1 ? ` and ${also[0]}` : `, ${also.join(' and ')}`
  const kind = i.insulated === false ? 'Uninsulated flat roof' : insOff || (noIns && i.buildUp === 'warm') ? 'Flat roof' : `${i.buildUp === 'warm' ? 'Warm' : 'Cold'} flat roof`
  const head = `${kind}, ${metres(i.lengthMm)} × ${metres(i.widthMm)}m (${area.toFixed(1)} m²)`
  const left = leftWords([un.joists && 'joists', un.deck && 'deck', unIns && 'insulation', unCov && 'waterproof covering', masonryIsOff(i) && 'parapet masonry'])
  if (covOff) return `${head}${also.length ? ` — ${listOf(also)}` : ''}${left}.`
  return `${head} — ${COVERING_SHORT[i.covering]} covering${extras}${left}.`
}

export function describeFlatRoof(given: FlatRoofDescriptionInput, part: DescribePart = 'complete'): string {
  // With labour priced every unticked line is still fitted (they are all materials here): the words claim it, and only its supply is listed as not included
  const supply = given.labourPriced ? leftOut(given) : []
  const i: FlatRoofDescriptionInput = given.labourPriced ? { ...given, off: undefined } : given
  const own = supply.length > 0
  const lines: string[] = []
  const area = (i.lengthMm / 1000) * (i.widthMm / 1000)
  const whole = part === 'complete'
  const doStructure = whole || part === 'structure'
  const doCovering = whole || part === 'covering'
  const doGutters = whole || part === 'gutters'

  const off = i.off ?? {}
  const covOff = coveringIsOff(i)
  const noIns = noThickness(i)
  const insPriced = i.insulated !== false && !off.insulation && !noIns
  const aRoof = i.insulated === false ? 'an uninsulated' : off.insulation || (noIns && i.buildUp === 'warm') ? 'a' : `a ${i.buildUp}`
  const falls = off.firrings ? '' : `, falling 1 in ${i.fallRatio} towards its low edge${i.fallAcross ? ', the falls running across the joists' : ''}`
  const construct = off.joists ? 'Works to' : own ? 'Construct' : 'Supply and construct'
  const coveringWork = !covOff ? `the ${insPriced ? 'insulation and ' : ''}waterproof covering` : insPriced ? 'the insulation' : ''

  if (whole) lines.push(`${construct} ${aRoof} flat roof, ${metres(i.lengthMm)} × ${metres(i.widthMm)}m (${area.toFixed(1)} m²)${falls}.`)
  else if (part === 'structure') lines.push(`${construct} the structure of a ${i.garage ? 'garage ' : ''}flat roof, ${metres(i.lengthMm)} × ${metres(i.widthMm)}m (${area.toFixed(1)} m²)${falls}.`)
  else if (part === 'covering') lines.push(`${coveringWork ? `${own ? 'Lay' : 'Supply and lay'} ${coveringWork} of` : 'Works to the covering of'} ${aRoof} flat roof, ${metres(i.lengthMm)} × ${metres(i.widthMm)}m (${area.toFixed(1)} m²).`)
  else {
    const goods = i.rainwaterPriced !== false
    const board = i.fascia && !off.fascia && i.edgeTrimLm > 0
    const fix = own ? 'Fix' : 'Supply and fix'
    lines.push(off.rainwater || (!goods && !board) ? 'No rainwater goods are included for the flat roof.' : `${fix} the ${goods ? 'rainwater goods' : 'fascia board'} to the flat roof.`)
  }

  // Structure
  if (doStructure) {
    const joists = i.joistSystem === 'posi'
      ? `${i.joistDepth}mm deep Posi-joists${given.labourPriced && given.off?.joists ? '' : ' supplied to length'}`
      : `47×${i.joistDepth} ${i.joistSystem.toUpperCase()} solid timber joists`
    const rest = listOf([
      !off.firrings && `tapered timber firrings ${i.fallAcross ? 'laid across the joists' : 'on the joists'} to form the falls`,
      i.strutting && !off.strutting && 'herringbone strutting between the joists',
      !off.deck && `${aOrAn(i.deckLabel)} ${i.deckLabel} deck`,
    ])
    let structure = ''
    if (!off.joists) structure = `Roof structure: ${joists} at ${i.centresMm}mm centres spanning ${metres(i.widthMm)}m${rest ? `, with ${rest}` : ''}.`
    else if (rest) structure = `Roof structure: ${rest}.`
    const ledger = off.ledger ? '' : off.ledgerBolts ? 'a treated ledger plate on the existing wall' : 'a treated ledger plate bolted to the existing wall with M12 anchor bolts at 600mm centres'
    const each = i.ledgerEnds === 2 ? ' at each end' : ''
    if (off.joists) {
      const fixings = listOf([
        i.ledgerEnds > 0 && ledger && `${ledger}${each}`, i.ledgerEnds > 0 && !off.hangers && 'joist hangers',
        !off.wallPlate && (i.ledgerEnds === 0 || i.wallPlateEnds > 0) && 'treated wall plates',
        !off.straps && (i.endStraps || i.sideStrapped) && 'lateral restraint straps to the existing wall',
      ])
      if (fixings) structure += `${structure ? ' ' : ''}For fixing the joists: ${fixings}.`
    } else {
      if (i.ledgerEnds > 0) {
        const hung = !off.hangers
          ? `are hung on joist hangers ${ledger ? `from ${ledger}` : 'at the existing wall'}${each}`
          : ledger ? `are fixed to ${ledger}${each}` : ''
        const bear = i.wallPlateEnds > 0 && !off.wallPlate ? 'bear on a treated wall plate at the other end' : ''
        if (hung || bear) structure += ` The joists ${[hung, bear].filter(Boolean).join(', and ')}.`
      } else {
        const strapped = i.endStraps && !off.straps ? 'strapped to the existing wall with lateral restraint straps' : ''
        if (!off.wallPlate) structure += ` The joists bear on treated wall plates at each end${strapped ? `, ${strapped}` : ''}.`
        else if (strapped) structure += ` The joists are ${strapped}.`
      }
      if (i.sideStrapped && !off.straps) structure += ' The first joist is strapped to the existing wall that runs alongside it.'
      if ((i.extraJoists ?? 0) > 0) structure += ` ${i.extraJoists === 1 ? 'One extra joist is' : `${i.extraJoists} extra joists are`} added where the roof needs it, over and above those at the centres.`
    }
    if (structure) lines.push(structure)
  }

  // the eaves strips are priced with the structure: a cold roof's covering on its own names them as not included
  const noVents = part === 'covering' && i.insulated !== false && i.buildUp !== 'warm'

  // Insulation: with the covering, or (a garage roof) with the structure; none at all when the roof is uninsulated
  if (i.insulated === false) {
    if (doCovering || doStructure) lines.push('Insulation: none. This is an uninsulated roof, suitable for an unheated garage or store: no insulation, vapour control layer or ventilation strips are included.')
  } else if (!(doCovering || (doStructure && i.insulationWithStructure))) { /* the insulation and covering belong to the covering */ } else if (i.buildUp === 'warm') {
    if (i.insulationMm > 0 && !off.insulation) lines.push(`Insulation: ${off.vcl ? '' : 'a vapour control layer over the deck, with '}${i.insulationMm}mm rigid PIR insulation ${off.insulationFix ? '' : 'bonded '}above ${off.vcl ? 'the deck' : 'it'} — the insulation sits on top of the structure, keeping it warm and dry (a warm roof).`)
    else if (!off.vcl) lines.push(`${off.insulation || noIns ? 'Vapour control' : 'Insulation'}: a vapour control layer over the deck.`)
  } else {
    // the eaves strips are priced with the structure, so the covering on its own does not promise them (or a ventilated gap)
    const covOnly = part === 'covering'
    const vents = !covOnly && !off.eavesVents && 'ventilation strips at the eaves'
    const gap = covOnly || off.eavesVents ? 'an air gap above' : 'a ventilated air gap above'
    const vcl = !off.vcl && 'a vapour control layer on the underside'
    if (off.insulation) {
      const rest = listOf([vents, vcl])
      if (rest) lines.push(`Ventilation and vapour control: ${rest}.`)
    } else if (i.insulationMm > 0) {
      lines.push(`Insulation: ${i.insulationMm}mm mineral wool insulation between the joists, with ${listOf([`${gap} it`, vents, vcl])} (a cold roof).`)
    } else {
      lines.push(`Ventilation and vapour control: ${listOf([`${gap} the joists`, vents, vcl])} (a cold roof).`)
    }
  }

  // Covering — and only what it is actually taken up: the upstand at an existing wall, the parapet, the rooflight kerbs.
  const takenUp = [
    i.abutmentLm > 0 ? 'the upstand at the existing wall' : '',
    i.parapet && i.parapet.lm > 0 ? 'the parapet' : '',
    i.openings.length ? (i.openings.length === 1 ? 'the rooflight kerb' : 'the rooflight kerbs') : '',
  ].filter(Boolean)
  const upTo = takenUp.length === 0 ? '' : `, taken up ${takenUp.length === 1 ? takenUp[0] : `${takenUp.slice(0, -1).join(', ')} and ${takenUp[takenUp.length - 1]}`}`
  const trims = i.edgeTrims !== false
  if (!doCovering) { /* no covering paragraph */ } else if (covOff) {
    if (i.covering === 'grp' && !off.grpTopcoat) lines.push(`Roof covering: a fibreglass roofing topcoat${upTo}.`)
  } else if (i.covering === 'epdm') {
    lines.push(`Roof covering: a 1.2mm EPDM rubber membrane${off.adhesive ? '' : ', fully bonded to the roof with adhesive'}${off.seams ? '' : ', with the seams taped and the corners patched'}${upTo}${off.seams ? '' : ', so the whole roof is one waterproof surface'}.`)
  } else if (i.covering === 'grp') {
    const laminate = !off.grpMat && !off.grpResin ? 'glass mat laminated in resin' : !off.grpMat ? 'glass mat' : 'resin'
    const seamless = !off.grpMat && !off.grpResin && !off.grpTopcoat ? ' to form a seamless waterproof surface' : ''
    lines.push(`Roof covering: a fibreglass (GRP) roof${i.brand ? ` using the ${i.brand} system` : ''} — ${laminate}${off.grpTopcoat ? '' : `${off.grpMat || off.grpResin ? ', ' : ' and '}finished with a topcoat`}${seamless}${upTo}${off.edgeTrim || !trims ? '' : ', with GRP edge trims'}.`)
  } else {
    lines.push(`Roof covering: a single-ply TPO membrane${off.adhesive ? ' with the seams heat-welded' : ', bonded to the roof with the seams heat-welded'}${upTo}.`)
  }

  // Edges and drainage
  const edgeBits: string[] = []
  if (doCovering && i.abutmentLm > 0) {
    const wall = i.wallFlashing ?? 'lead'
    const finish = off.flashing ? '' : { lead: ' and protected with Code 4 lead flashing', simulated: ' and finished with a lead-effect GRP flashing', cover: ' and finished with a cover flashing', none: '' }[wall]
    if (!covOff) edgeBits.push(`Where the roof meets the existing wall the covering is turned up as an upstand${finish}.`)
    else if (!off.flashing && wall !== 'none') edgeBits.push(`Where the roof meets the existing wall, ${{ lead: 'Code 4 lead flashing', simulated: 'a lead-effect GRP flashing', cover: 'a cover flashing' }[wall]} is included.`)
  }
  if (i.edgeTrimLm > 0 && doCovering) {
    const finishes = listOf([trims && !off.edgeTrim && (i.covering === 'grp' ? 'a GRP edge trim' : 'an aluminium drip trim'), whole && i.fascia && !off.fascia && 'a uPVC fascia board'])
    if (finishes) edgeBits.push(`The roof edges are finished with ${finishes}.`)
  }
  if (i.edgeTrimLm > 0 && part === 'gutters' && i.fascia && !off.fascia) edgeBits.push('A uPVC fascia board is fixed to the roof edges.')
  // the downpipes that are priced, by number (or just as pipework when pipe was added by hand with no number)
  const counted = i.downpipes > 0 ? `${i.downpipes} ${plural(i.downpipes, 'downpipe', 'downpipes')}` : i.loosePipe ? 'downpipe pipework' : ''
  const pipes = counted !== '' && !off.downpipes
  if (doGutters && (i.gutterLm > 0 || (!whole && pipes))) {
    const label = i.gutterLabel ?? 'uPVC half-round'
    const pipeLabel = i.downpipeLabel ?? label
    const gutter = i.gutterLm > 0 && !off.gutter
    const withPipes = i.downpipes > 0 && pipeLabel !== label ? `${i.downpipes} ${pipeLabel} ${plural(i.downpipes, 'downpipe', 'downpipes')}` : counted
    const where = gutterAlong(i) || ' to the roof'
    const what = label.includes(' and ') ? `Gutters in ${label} are` : `${/^[aeio]/i.test(i.gutterLabel ?? '') ? 'An' : 'A'} ${label} gutter is`
    if (gutter) edgeBits.push(`${what} fixed${where}${pipes ? `, with ${withPipes} to take the water away` : ''}.`)
    else if (pipes) edgeBits.push(i.downpipes > 0
      ? `${i.downpipes} ${pipeLabel} ${plural(i.downpipes, 'downpipe is', 'downpipes are')} fixed to take the water away.`
      : `The ${pipeLabel} downpipe pipework is fixed to take the water away.`)
  }
  // the outlets and hopper heads on the gutters' own line (in the whole roof the parapet paragraph names the outlets)
  const fitted = part === 'gutters' ? drainBits(i, off) : []
  if (fitted.length) edgeBits.push(`${listOf(fitted)} ${fitted.length === 1 && fitted[0].startsWith('1 ') ? 'is' : 'are'} fitted.`)
  if (edgeBits.length) lines.push(`${part === 'covering' ? 'Edges' : part === 'gutters' ? 'Drainage' : 'Edges and drainage'}: ${edgeBits.join(' ')}`)

  // Parapet
  if (whole && i.parapet && i.parapet.lm > 0) {
    const p = i.parapet
    const cavity = p.type === 'cavity-brick-block'
    const masonryOff = masonryIsOff(i)
    const build = cavity
      ? (off.parapetBricks ? 'with a blockwork inner leaf' : off.parapetBlocks ? 'with a facing brick outer leaf' : 'in brick and block cavity construction')
      : (off.parapetRender ? 'in solid blockwork' : 'in solid blockwork, rendered')
    const features = [
      masonryOff && !cavity && !off.parapetRender ? 'external render' : '',
      off.parapetCoping ? '' : 'concrete coping over', off.parapetTray ? '' : 'a DPC and cavity tray at its base', covOff ? '' : 'the roof covering dressed up its inner face',
    ].filter(Boolean)
    const featureText = features.length > 2 ? `${features.slice(0, -1).join(', ')}, and ${features[features.length - 1]}` : features.join(' and ')
    let text = !masonryOff
      ? `Parapet wall: ${p.lm.toFixed(1)}m of parapet wall built ${build}, ${p.heightMm}mm above the finished roof${featureText ? `, with ${featureText}` : ''}.`
      : featureText ? `Parapet wall (${p.lm.toFixed(1)}m): ${featureText}.` : ''
    if (p.rainwaterOutlets > 0) {
      // an outlet with no fitting chosen for it is not promised
      const rainOff = !!off.parapetOutlets || i.drainParts?.outlets === 0
      const overflow = p.overflowOutlets > 0 && !off.overflowOutlets && i.drainParts?.overflows !== 0
      const connected = pipes && i.gutterLm === 0
      const down = counted
      let water = ''
      if (!rainOff) {
        water = `The rainwater leaves through ${p.rainwaterOutlets} ${plural(p.rainwaterOutlets, 'outlet', 'outlets')} formed through the wall`
        water += overflow
          ? `, with ${p.overflowOutlets} ${plural(p.overflowOutlets, 'overflow outlet', 'overflow outlets')} set as a safeguard in case ${p.rainwaterOutlets === 1 ? 'it' : 'one'} blocks`
          : ''
        water += connected ? `, connected to ${down}.` : '.'
      } else {
        water = [
          overflow ? `${p.overflowOutlets} ${plural(p.overflowOutlets, 'overflow outlet is', 'overflow outlets are')} formed through the wall.` : '',
          connected ? `${i.downpipes > 0 ? `${down} ${plural(i.downpipes, 'is', 'are')}` : 'The downpipe pipework is'} fixed to take the water away.` : '',
        ].filter(Boolean).join(' ')
      }
      if (water) text = text ? `${text} ${water}` : `Parapet wall: ${water}`
    }
    if (text) lines.push(text)
  }

  // Rooflight openings
  if (doStructure && i.openings.length) {
    const list = i.openings.map(o => `${KIND_PHRASE[o.kind]} (${o.widthMm} × ${o.depthMm}mm${off.trimmers ? '' : `, ${o.trimmers === 3 ? 'tripled' : 'doubled'} trimmers`})`)
    const joined = list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`
    const kerb = !off.kerbTimber && !off.kerbCladding ? 'built up with a clad timber kerb' : !off.kerbTimber ? 'built up with a timber kerb' : !off.kerbCladding ? 'finished with plywood cladding to the kerb' : ''
    const framing = [off.trimmers ? '' : 'framed with the extra joists and headers described', kerb, whole && kerb && !covOff ? 'and the roof covering is dressed up the kerb' : ''].filter(Boolean).join(', ')
    // (without the fitting, the 'Not included' sentence below names the rooflights themselves)
    const after = i.fittingRooflights
      ? ` We fit the ${plural(i.openings.length, 'rooflight', 'rooflights')}; ${plural(i.openings.length, 'its', 'their')} supply is not included.`
      : ''
    lines.push(`Rooflight openings: ${plural(i.openings.length, 'an opening is', 'openings are')} formed in the roof for ${joined}.${framing ? ` ${plural(i.openings.length, 'It is', 'Each is')} ${framing}, ready for the rooflight to be fitted.` : ''}${after}`)
  }

  const missing = leftOut(i)
  const alsoNot = own ? ` Also not included: the supply of ${listOf(supply)} (we fit it).` : missing.length ? ` Also not included: ${listOf(missing)}.` : ''
  const lights = !i.openings.length ? '' : i.fittingRooflights ? 'the supply of the rooflights, ' : 'the rooflights themselves, '
  if (whole) lines.push(`Not included: ${lights}ceiling and internal finishes below the roof.${alsoNot}`)
  else if (part === 'structure') lines.push(`Not included: ${lights}${(i.insulationWithStructure && !noIns) || i.insulated === false ? '' : 'the insulation, '}the covering and drainage.${alsoNot}`)
  else if (part === 'covering') lines.push(`Not included: the roof structure, the drainage${noVents ? ', the ventilation strips at the eaves' : ''}, and ceiling and internal finishes below the roof.${alsoNot}`)
  else lines.push(`Not included: connecting the downpipes to the underground drainage.${alsoNot}`)
  return lines.join('\n')
}
