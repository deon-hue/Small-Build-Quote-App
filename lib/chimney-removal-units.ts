// Removing chimney breasts and stacks (Demolition → Chimney Breast Removal), one chimney at a time. Each says which floors the breast comes out on (ground, first, second, loft space) and what happens to
// whatever is left above: held on a steel beam and padstones, held on gallows brackets, the stack taken down too with the roof made good, or nothing above to hold. From its size this works out the rubble
// and the skips, temporary props, making good (brickwork, plaster, floor and ceiling), a vent to any flue left, and the optional extras (fireplace surround, gas fire disconnected, scaffold to the stack).
// The engineer, Building Control and dust protection are once for the job. Counts and prices only: taking out a chimney breast is structural work. Self-contained (no runtime imports), so it can be
// hand-tested; the screen costs the lines through the shared costLayer. All rates are samples to be checked against real prices.

export type ChimneyAbove = 'beam' | 'brackets' | 'stack' | 'none'
export const ABOVE_LABEL: Record<ChimneyAbove, string> = {
  beam: 'The chimney stays above: hold it on a steel beam and padstones',
  brackets: 'The chimney stays above: hold it on gallows brackets',
  stack: 'Take the stack down too and make good the roof',
  none: 'Nothing above needs holding (already taken out above)',
}

export type ChimneySituation = 'empty' | 'occupied' | 'awkward'
export const CHIMNEY_SITUATIONS: Record<ChimneySituation, { label: string; uplift: number }> = {
  empty: { label: 'Empty house, clear access', uplift: 0 },
  occupied: { label: 'Lived in: more protection and tidying', uplift: 15 },
  awkward: { label: 'Awkward access (upstairs carry, tight stairs)', uplift: 20 },
}

export interface ChimneyItem {
  id: string
  ref: string
  where: string
  /** identical chimneys priced together */
  count: number
  ground: boolean
  first: boolean
  second: boolean
  loft: boolean
  floorHeightM: number
  loftHeightM: number
  widthM: number
  depthMm: number
  above: ChimneyAbove
  /** weeks the temporary props stay up, when something above is held */
  propWeeks: number
  /** the stack above the roof, when it comes down */
  stackHeightM: number
  stackWidthM: number
  /** a scaffold round the stack, priced here (leave off when it is priced with the rest of the scaffolding) */
  scaffold: boolean
  fireplace: boolean
  gas: boolean
  brickwork: boolean
  plaster: boolean
  floorPatch: boolean
  ceilingPatch: boolean
}

export function newChimney(id: string, ref: string): ChimneyItem {
  return {
    id, ref, where: '', count: 1, ground: true, first: false, second: false, loft: false, floorHeightM: 2.4, loftHeightM: 1.5, widthM: 1.5, depthMm: 400,
    above: 'beam', propWeeks: 1, stackHeightM: 1.2, stackWidthM: 0.9, scaffold: false, fireplace: false, gas: false, brickwork: true, plaster: true, floorPatch: true, ceilingPatch: true,
  }
}

export const CHIMNEY_RATES = {
  solidShare: 0.6,          // a breast is hollow with flues: this much of its box is masonry
  stackSolidShare: 0.75,
  stackDepthM: 0.45,
  bulk: 1.6,                // loose rubble for each m³ of masonry
  skipM3: 4.6,              // a 6-yard skip
  skipEach: 260,
  steelPerKg: 2.4,
  beamKgPerM: 16,           // indicative 152 × 89 UB 16: the engineer designs the real one
  bearingM: 0.15,           // each end
  padstoneEach: 38,
  bracketsPair: 140,
  propsPerLmWeek: 70,
  brickworkPerM2: 12,
  plasterPerM2: 7,
  floorPerM2: 18,
  ceilingPerM2: 9,
  hearthM: 0.4,             // how far a hearth stands out, patched with the floor
  ventEach: 25,
  roofEach: 180,
  scaffoldEach: 650,
  gasEach: 120,
  dust: 60,
  engineer: 350,
  buildingControl: 280,
}
export const BEAM_WORD = '152 × 89 UB 16'

export interface ChimneyLine { id: string; name: string; category: 'materials' | 'plant' | 'subcontractors' | 'other'; unit: string; unitCost: number; qty: number }

/** what the labour is worked out from, added up over the chimneys, with the job's access uplift already in `uplift` */
export interface ChimneyWork {
  breastM3: number
  stackM3: number
  stacks: number
  beams: number
  brackets: number
  propLm: number
  brickM2: number
  plasterM2: number
  floorM2: number
  ceilingM2: number
  fireplaces: number
  dust: boolean
  uplift: number
}

export interface ChimneySummary { itemId: string; ref: string; heightM: number; masonryM3: number; rubbleM3: number; beamLengthM: number }

export interface ChimneyInput { items: ChimneyItem[]; engineer: boolean; buildingControl: boolean; dust: boolean; situation: ChimneySituation }

export interface ChimneyResult {
  lines: ChimneyLine[]
  summaries: ChimneySummary[]
  work: ChimneyWork
  rubbleM3: number
  skips: number
  warnings: string[]
}

const round1 = (n: number) => Math.round(n * 10) / 10
const round2 = (n: number) => Math.round(n * 100) / 100

export const floorsOf = (x: ChimneyItem) => [x.ground && 'ground floor', x.first && 'first floor', x.second && 'second floor', x.loft && 'loft space'].filter(Boolean) as string[]
/** is anything left above that has to be held up? */
export const holdsAbove = (x: ChimneyItem) => (x.above === 'beam' || x.above === 'brackets') && floorsOf(x).length > 0

export function calculateChimneyRemoval(i: ChimneyInput): ChimneyResult {
  const R = CHIMNEY_RATES
  const lines: ChimneyLine[] = []
  const summaries: ChimneySummary[] = []
  const warnings: string[] = []
  const work: ChimneyWork = { breastM3: 0, stackM3: 0, stacks: 0, beams: 0, brackets: 0, propLm: 0, brickM2: 0, plasterM2: 0, floorM2: 0, ceilingM2: 0, fireplaces: 0, dust: i.dust && i.items.length > 0, uplift: CHIMNEY_SITUATIONS[i.situation]?.uplift ?? 0 }
  let rubble = 0

  for (const x of i.items) {
    const ref = x.ref.trim() || 'Chimney'
    const who = x.where.trim() ? `${ref} (${x.where.trim()})` : ref
    const n = Math.max(1, Math.round(x.count))
    const floors = floorsOf(x)
    if (floors.length === 0 && x.above !== 'stack') throw new Error(`${ref}: tick the floors the chimney breast comes out on, or choose to take the stack down.`)
    if (floors.length > 0 && !(x.widthM > 0)) throw new Error(`${ref}: the width of the chimney breast must be greater than 0.`)
    if (floors.length > 0 && !(x.depthMm > 0)) throw new Error(`${ref}: the depth of the chimney breast must be greater than 0.`)
    if (floors.length > 0 && !(x.floorHeightM > 0)) throw new Error(`${ref}: the floor height must be greater than 0.`)
    if (x.above === 'stack' && (!(x.stackHeightM > 0) || !(x.stackWidthM > 0))) throw new Error(`${ref}: the height and width of the stack must be greater than 0.`)
    if (!(x.propWeeks >= 0)) throw new Error(`${ref}: the weeks of props cannot be negative.`)

    const rooms = [x.ground, x.first, x.second].filter(Boolean).length
    const depth = x.depthMm / 1000
    const heightM = round2(rooms * x.floorHeightM + (x.loft ? Math.max(x.loftHeightM, 0) : 0))
    const breastM3 = floors.length > 0 ? x.widthM * depth * heightM * R.solidShare : 0
    const stackM3 = x.above === 'stack' ? x.stackWidthM * R.stackDepthM * x.stackHeightM * R.stackSolidShare : 0
    const itemRubble = (breastM3 + stackM3) * R.bulk * n
    rubble += itemRubble
    work.breastM3 += breastM3 * n
    work.stackM3 += stackM3 * n

    const hold = holdsAbove(x)
    let beamLengthM = 0
    if (hold) {
      if (x.propWeeks > 0) {
        lines.push({ id: `props|${x.id}`, name: `${who} — temporary props and needles while the breast comes out (per metre of width, for each week)`, category: 'plant', unit: 'lm-week', unitCost: R.propsPerLmWeek, qty: round2(x.widthM * x.propWeeks * n) })
        work.propLm += x.widthM * n
      }
      if (x.above === 'beam') {
        beamLengthM = round2(x.widthM + 2 * R.bearingM)
        lines.push({ id: `beam|${x.id}`, name: `${who} — steel beam, indicative ${BEAM_WORD}, ${beamLengthM}m long, to hold the chimney above`, category: 'materials', unit: 'kg', unitCost: R.steelPerKg, qty: round1(R.beamKgPerM * beamLengthM * n) })
        lines.push({ id: `pads|${x.id}`, name: `${who} — padstones under the beam ends`, category: 'materials', unit: 'nr', unitCost: R.padstoneEach, qty: 2 * n })
        work.beams += n
      } else {
        lines.push({ id: `brackets|${x.id}`, name: `${who} — pair of gallows brackets and fixings, with the slab across them`, category: 'materials', unit: 'pair', unitCost: R.bracketsPair, qty: n })
        work.brackets += n
      }
      lines.push({ id: `vent|${x.id}`, name: `${who} — vent to the flue left above`, category: 'materials', unit: 'nr', unitCost: R.ventEach, qty: n })
    }

    const wallM2 = x.widthM * heightM
    if (x.brickwork && floors.length > 0) {
      lines.push({ id: `brickwork|${x.id}`, name: `${who} — bricks, blocks and mortar to make good the wall where the breast stood`, category: 'materials', unit: 'm²', unitCost: R.brickworkPerM2, qty: round2(wallM2 * n) })
      work.brickM2 += wallM2 * n
    }
    if (x.plaster && rooms > 0) {
      const m2 = x.widthM * x.floorHeightM * rooms
      lines.push({ id: `plaster|${x.id}`, name: `${who} — plaster to the wall where the breast stood`, category: 'materials', unit: 'm²', unitCost: R.plasterPerM2, qty: round2(m2 * n) })
      work.plasterM2 += m2 * n
    }
    if (x.floorPatch && rooms > 0) {
      const m2 = x.widthM * depth * rooms + (x.ground && x.fireplace ? x.widthM * R.hearthM : 0)
      lines.push({ id: `floor|${x.id}`, name: `${who} — floor patched where the breast and hearth stood`, category: 'materials', unit: 'm²', unitCost: R.floorPerM2, qty: round2(m2 * n) })
      work.floorM2 += m2 * n
    }
    if (x.ceilingPatch && rooms > 0) {
      const m2 = x.widthM * depth * rooms
      lines.push({ id: `ceiling|${x.id}`, name: `${who} — ceiling patched where the breast passed through`, category: 'materials', unit: 'm²', unitCost: R.ceilingPerM2, qty: round2(m2 * n) })
      work.ceilingM2 += m2 * n
    }
    if (x.above === 'stack') {
      lines.push({ id: `roof|${x.id}`, name: `${who} — roof made good where the stack came through: timbers, felt, battens, matching tiles or slates and lead`, category: 'materials', unit: 'item', unitCost: R.roofEach, qty: n })
      work.stacks += n
      if (x.scaffold) lines.push({ id: `scaffold|${x.id}`, name: `${who} — scaffold round the chimney stack`, category: 'subcontractors', unit: 'item', unitCost: R.scaffoldEach, qty: n })
    }
    if (x.gas) lines.push({ id: `gas|${x.id}`, name: `${who} — Gas Safe engineer to disconnect and cap the gas fire (provisional sum)`, category: 'subcontractors', unit: 'item', unitCost: R.gasEach, qty: n })
    if (x.fireplace) work.fireplaces += n

    summaries.push({ itemId: x.id, ref, heightM, masonryM3: round2((breastM3 + stackM3) * n), rubbleM3: round2(itemRubble), beamLengthM })

    if (x.above === 'brackets' && hold) warnings.push(`${ref}: many engineers and Building Control officers will not accept gallows brackets, especially on a party wall or with a tall stack above. Check first; a steel beam is the usual alternative.`)
    if (x.above === 'stack') {
      const missing = [!x.first && 'first floor', !x.loft && 'loft space'].filter(Boolean)
      if (floors.length > 0 && missing.length > 0) warnings.push(`${ref}: the stack comes down but the ${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} not ticked. Check there is no breast left there with nothing to hold it.`)
      if (!x.scaffold) warnings.push(`${ref}: taking a stack down needs a scaffold. Tick it on this chimney, or price it in Scaffolding, not both.`)
    }
    if (hold && !(x.propWeeks > 0)) warnings.push(`${ref}: the props are set to 0 weeks, so no prop hire or time to put them up is priced.`)
    if (x.fireplace) warnings.push(`${ref}: the fireplace is taken out here. Do not count it again in Strip-Out by Room.`)
  }

  const skips = rubble > 0 ? Math.max(1, Math.ceil(rubble / R.skipM3)) : 0
  if (skips > 0) lines.push({ id: 'skips', name: `Skip hire for the rubble (6-yard skips, about ${round1(rubble)} m³ loose)`, category: 'other', unit: 'skip', unitCost: R.skipEach, qty: skips })
  if (i.items.length > 0) {
    if (i.dust) lines.push({ id: 'dust', name: 'Dust sheets and protection to floors and doorways', category: 'materials', unit: 'item', unitCost: R.dust, qty: 1 })
    if (i.engineer) lines.push({ id: 'engineer', name: 'Structural engineer: inspection, design and calculations (allowance)', category: 'subcontractors', unit: 'item', unitCost: R.engineer, qty: 1 })
    if (i.buildingControl) lines.push({ id: 'building-control', name: 'Building Control notice and inspection (provisional sum)', category: 'subcontractors', unit: 'item', unitCost: R.buildingControl, qty: 1 })
    if (!i.engineer) warnings.push('No engineer is priced. Removing a chimney breast is structural work.')
    warnings.push('A chimney on a party wall needs a Party Wall notice to the neighbour before work starts. It is not priced here.')
    warnings.push('Check old flues, fire backs and boards for asbestos, and that no gas, flue or boiler still uses the chimney.')
  } else warnings.push('No chimney breasts yet. Add the ones being removed.')

  return { lines, summaries, work, rubbleM3: round2(rubble), skips, warnings }
}
