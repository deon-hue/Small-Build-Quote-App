// Flooring priced room by room (Joinery & Fixtures → Flooring (by room)): laminate, engineered wood, solid hardwood, LVT or vinyl plank, sheet vinyl and carpet, new, or sanding and refinishing the floorboards that are already
// there. Each room has its floor area (the room less fixed units, or the plan's true area), the kind of floor, how it is fitted (floating, glued down, nailed or on gripper rods), the layout (herringbone and chevron waste
// more and take longer), what is under it (a concrete or a timber floor, with underfloor heating or not) and the preparation it needs (self-levelling compound, a plywood overlay, a damp-proof membrane), with the
// underlay, adhesive, door bars and the fitter's time. The floor itself is ours at a sample allowance per m² or the client's (we fit only: the START). Refinishing prices the sanding (a floor sander and edger hired by
// the day), gap filling, board repairs and the finish. Tiles are Tiling & Finishes (Floor Tiling); skirting, scotia and beading to cover an expansion gap are Skirtings, Architraves & Trim; screeds are Floors & Screeds;
// taking up the old floor covering is Demolition → Strip-Out by Room; painting is Decoration.
//
// Every rate here is a SAMPLE price or a ROUGH estimate of hours, editable in the calculator, to be checked against real jobs. Self-contained (no imports), so it can be hand-tested with plain Node.

export type FloorTypeId = 'laminate' | 'engineered' | 'solid' | 'lvt' | 'vinyl' | 'carpet'
export type FitMethod = 'floating' | 'glued' | 'nailed' | 'gripper'
export type FloorLayoutId = 'straight' | 'diagonal' | 'herringbone' | 'chevron'
export type Subfloor = 'concrete' | 'timber'
export type DampKind = 'none' | 'sheet' | 'liquid'
export type FloorWork = 'new' | 'refinish'
export type GapFill = 'none' | 'some' | 'full'
export type FloorFinish = 'oil' | 'lacquer' | 'stain-lacquer' | 'none'

export interface FloorType {
  id: FloorTypeId
  label: string
  /** how the floor is named in the quote words ("laminate flooring") */
  word: string
  /** sample £ per m² of the floor itself (our allowance when we supply it) */
  perM2: number
  /** the fitter's hours per m² by the way it is fitted: only the ways listed are possible for this floor */
  hrs: Partial<Record<FitMethod, number>>
  /** the waste allowance for cuts, % (a layout adds to it) */
  wasteBase: number
  /** sample £ per m² of the usual underlay (0 = none: the floor has its own backing, or is glued) */
  underlayPerM2: number
  underlayWord: string
  /** sample £ per m² of adhesive when glued down */
  gluePerM2: number
  glueWord: string
  /** boards that need to lie in the room for a few days before they are laid */
  acclimatise: boolean
  /** a hard floor that has a layout pattern (carpet and sheet vinyl are cut from a roll) */
  patterned: boolean
}
export const FLOOR_TYPES: FloorType[] = [
  { id: 'laminate', label: 'Laminate (click-lock, AC4)', word: 'laminate flooring', perM2: 16, hrs: { floating: 0.3, glued: 0.45 }, wasteBase: 7, underlayPerM2: 2.2, underlayWord: 'moisture-barrier foam underlay', gluePerM2: 4, glueWord: 'flooring adhesive', acclimatise: false, patterned: true },
  { id: 'engineered', label: 'Engineered wood', word: 'engineered wood flooring', perM2: 45, hrs: { floating: 0.38, glued: 0.55, nailed: 0.5 }, wasteBase: 7, underlayPerM2: 3, underlayWord: 'acoustic moisture-barrier underlay', gluePerM2: 5.2, glueWord: 'flexible wood-floor adhesive', acclimatise: true, patterned: true },
  { id: 'solid', label: 'Solid hardwood', word: 'solid hardwood flooring', perM2: 68, hrs: { nailed: 0.65, glued: 0.75 }, wasteBase: 8, underlayPerM2: 0.7, underlayWord: 'breathable underlay paper', gluePerM2: 6, glueWord: 'flexible wood-floor adhesive', acclimatise: true, patterned: true },
  { id: 'lvt', label: 'LVT / vinyl plank', word: 'luxury vinyl plank flooring', perM2: 29, hrs: { floating: 0.32, glued: 0.5 }, wasteBase: 6, underlayPerM2: 0, underlayWord: '', gluePerM2: 3.2, glueWord: 'vinyl flooring adhesive', acclimatise: false, patterned: true },
  { id: 'vinyl', label: 'Sheet vinyl', word: 'sheet vinyl flooring', perM2: 16, hrs: { glued: 0.35 }, wasteBase: 12, underlayPerM2: 0, underlayWord: '', gluePerM2: 2.6, glueWord: 'vinyl flooring adhesive', acclimatise: false, patterned: false },
  { id: 'carpet', label: 'Carpet', word: 'carpet', perM2: 20, hrs: { gripper: 0.22 }, wasteBase: 10, underlayPerM2: 4.2, underlayWord: 'carpet underlay', gluePerM2: 0, glueWord: '', acclimatise: false, patterned: false },
]
export const FLOOR_TYPE_BY_ID: Record<string, FloorType> = Object.fromEntries(FLOOR_TYPES.map(t => [t.id, t]))

export const METHOD_LABEL: Record<FitMethod, string> = { floating: 'Floating (click-lock on underlay)', glued: 'Glued down', nailed: 'Nailed or screwed to a timber floor', gripper: 'Stretched on gripper rods' }
export const METHOD_WORD: Record<FitMethod, string> = { floating: 'laid floating', glued: 'glued down', nailed: 'secret-nailed', gripper: 'stretched and fitted on gripper rods' }

/** The ways a floor can be fitted, in the order they are offered */
export const methodsFor = (typeId: string): FitMethod[] => (['floating', 'glued', 'nailed', 'gripper'] as FitMethod[]).filter(m => FLOOR_TYPE_BY_ID[typeId]?.hrs[m] != null)
/** The way to fit that is used: the one asked for when this floor can be fitted that way, else the usual (solid wood is nailed to a timber floor and glued to concrete). */
export function methodFor(typeId: string, subfloor: Subfloor, wanted?: FitMethod | null): FitMethod {
  const ok = methodsFor(typeId)
  if (wanted && ok.includes(wanted)) return wanted
  if (typeId === 'solid') return subfloor === 'timber' ? 'nailed' : 'glued'
  return ok[0] ?? 'floating'
}

export interface FloorLayout { id: FloorLayoutId; label: string; word: string; wasteExtra: number; hoursX: number }
export const FLOOR_LAYOUTS: FloorLayout[] = [
  { id: 'straight', label: 'Straight', word: '', wasteExtra: 0, hoursX: 1 },
  { id: 'diagonal', label: 'Diagonal', word: 'on the diagonal', wasteExtra: 5, hoursX: 1.25 },
  { id: 'herringbone', label: 'Herringbone', word: 'in a herringbone pattern', wasteExtra: 12, hoursX: 1.6 },
  { id: 'chevron', label: 'Chevron', word: 'in a chevron pattern', wasteExtra: 15, hoursX: 1.8 },
]
export const FLOOR_LAYOUT_BY_ID: Record<string, FloorLayout> = Object.fromEntries(FLOOR_LAYOUTS.map(l => [l.id, l]))

export const DAMP_LABEL: Record<DampKind, string> = { none: 'None', sheet: 'Damp-proof membrane (sheet)', liquid: 'Liquid damp-proof membrane' }
export const GAP_LABEL: Record<GapFill, string> = { none: 'No gap filling', some: 'Some gaps filled', full: 'All the gaps filled (resin and slivers)' }
export const FINISH_LABEL: Record<FloorFinish, string> = { oil: 'Hardwax oil (2 coats)', lacquer: 'Lacquer (3 coats)', 'stain-lacquer': 'Stain then lacquer', none: 'No finish (sanded only)' }
export const FINISH_WORD: Record<FloorFinish, string> = { oil: 'finished in two coats of hardwax oil', lacquer: 'finished in three coats of lacquer', 'stain-lacquer': 'stained and finished in lacquer', none: 'sanded only (no finish)' }

/** Sample rates, £, and hours per unit. Typed over in the cost breakdown. */
export const RATES = {
  sundriesPerM2: 0.5, thresholdEach: 14, gripperPerLm: 1.2, ufhUnderlayExtraPerM2: 0.8,
  levelKgPerM2PerMm: 1.7, levelPerKg: 1.2, levelWaste: 1.05, primerPerM2: 0.9,
  overlayPerM2: 12.8, overlayWaste: 1.1, overlayScrewsPerM2: 0.7,
  dampSheetPerM2: 1.1, dampLiquidPerM2: 7,
  abrasivePerM2: 1.8, gapSomePerM2: 0.9, gapFullPerM2: 3.2, oilPerM2: 3.4, lacquerPerM2: 2.8, stainLacquerPerM2: 4.4, repairEach: 14,
  sanderPerDay: 90, sanderM2PerDay: 25,
}
export const HOURS = {
  threshold: 0.3, pipeCut: 0.2, levelBase: 0.2, levelPerMm: 0.015, overlay: 0.28, dampSheet: 0.04, dampLiquid: 0.1,
  sand: 0.4, gapSome: 0.06, gapFull: 0.2, finishOil: 0.14, finishLacquer: 0.18, finishStainLacquer: 0.24, repair: 0.4,
  /** the labourer who helps carries the boards, rolls and bags: this share of the fitter's hours, on a floor that takes four hours or more */
  helperShare: 0.1, helperFrom: 4,
}

export interface FlooringSituation { id: string; label: string; upliftPct: number }
export const DEFAULT_FLOORING_SITUATIONS: FlooringSituation[] = [
  { id: 'empty', label: 'Empty rooms (clear to work in)', upliftPct: 0 },
  { id: 'occupied', label: 'Occupied house (furniture to move and protect)', upliftPct: 15 },
  { id: 'hard', label: 'Awkward (upstairs, tight rooms, no lift)', upliftPct: 20 },
]

export interface FlooringRoomKind { id: string; label: string; lengthM: number; widthM: number }
export const FLOORING_ROOM_KINDS: FlooringRoomKind[] = [
  { id: 'hall', label: 'Hall / landing', lengthM: 4, widthM: 1.5 },
  { id: 'living', label: 'Living room', lengthM: 5, widthM: 4 },
  { id: 'dining', label: 'Dining room', lengthM: 4, widthM: 3.5 },
  { id: 'kitchen', label: 'Kitchen', lengthM: 4, widthM: 3.5 },
  { id: 'utility', label: 'Utility room', lengthM: 2.5, widthM: 2 },
  { id: 'bedroom', label: 'Bedroom', lengthM: 4, widthM: 3.5 },
  { id: 'study', label: 'Study / small bedroom', lengthM: 3, widthM: 2.5 },
  { id: 'bathroom', label: 'Bathroom / WC', lengthM: 2.5, widthM: 2 },
  { id: 'other', label: 'Other room', lengthM: 4, widthM: 3 },
]
export const FLOORING_ROOM_KIND_BY_ID: Record<string, FlooringRoomKind> = Object.fromEntries(FLOORING_ROOM_KINDS.map(k => [k.id, k]))

export interface FlooringRoom {
  id: string
  name: string
  kindId: string
  lengthM: number
  widthM: number
  /** the true floor area when it is not a plain rectangle (from the plan or typed): blank = length x width */
  areaOverrideM2: number | null
  /** the wall round the room (for the gripper rods of a carpet): blank = 2 x (length + width) */
  perimeterOverrideM: number | null
  /** floor taken out of the area: fitted units, a bath, a hearth, m² */
  notFlooredM2: number
  work: FloorWork
  // ── a new floor ──
  typeId: FloorTypeId
  method: FitMethod
  layout: FloorLayoutId
  /** who supplies the floor: the client (we fit only) or us at an allowance */
  supply: 'client' | 'us'
  /** our allowance £ per m² when it is not the sample for this floor */
  priceM2: number | null
  /** waste % when it is not the usual for this floor and layout */
  wastePct: number | null
  subfloor: Subfloor
  underfloorHeating: boolean
  underlay: boolean
  // ── what the floor needs under it ──
  levelMm: number
  overlay: boolean
  damp: DampKind
  // ── extras ──
  thresholds: number
  pipeCuts: number
  // ── sanding and refinishing existing boards ──
  gaps: GapFill
  finish: FloorFinish
  repairs: number
  /** this room's own situation, if not the job's */
  situationId?: string | null
  planRoomId?: string
  planRoomSig?: string
  fromPlan?: { areaM2: number; perimeterM: number; name?: string }
}

export function newFlooringRoom(id: string, name: string, kindId: string, kind: FlooringRoomKind, opts?: { typeId?: FloorTypeId }): FlooringRoom {
  const typeId = opts?.typeId ?? 'laminate'
  return {
    id, name, kindId, lengthM: kind.lengthM, widthM: kind.widthM, areaOverrideM2: null, perimeterOverrideM: null, notFlooredM2: 0, work: 'new',
    typeId, method: methodFor(typeId, 'concrete'), layout: 'straight', supply: 'client', priceM2: null, wastePct: null, subfloor: 'concrete', underfloorHeating: false, underlay: true,
    levelMm: 0, overlay: false, damp: 'none', thresholds: 0, pipeCuts: 0, gaps: 'none', finish: 'oil', repairs: 0,
  }
}

export const roomPerimeterM = (r: Pick<FlooringRoom, 'lengthM' | 'widthM' | 'perimeterOverrideM'>) => (r.perimeterOverrideM != null && r.perimeterOverrideM > 0 ? r.perimeterOverrideM : 2 * (r.lengthM + r.widthM))
/** The floor to cover: the true area (or length x width) less the floor under fixed things */
export function floorAreaOf(r: Pick<FlooringRoom, 'lengthM' | 'widthM' | 'areaOverrideM2' | 'notFlooredM2'>): number {
  const gross = r.areaOverrideM2 != null && r.areaOverrideM2 > 0 ? r.areaOverrideM2 : r.lengthM * r.widthM
  return Math.max(0, gross - r.notFlooredM2)
}
/** The waste allowance for a room: its own figure, or the usual for the floor plus the layout's */
export function wasteOf(r: Pick<FlooringRoom, 'typeId' | 'layout' | 'wastePct'>): number {
  if (r.wastePct != null) return r.wastePct
  const t = FLOOR_TYPE_BY_ID[r.typeId] ?? FLOOR_TYPES[0]
  const l = t.patterned ? (FLOOR_LAYOUT_BY_ID[r.layout] ?? FLOOR_LAYOUTS[0]) : FLOOR_LAYOUTS[0]
  return t.wasteBase + l.wasteExtra
}

export interface FlooringLine { id: string; name: string; category: 'materials' | 'plant' | 'subcontractors'; unit: string; unitCost: number; qty: number; roomId?: string }
export interface FlooringLabourTask { key: string; roomId: string; trade: 'floorer' | 'labourer'; task: string; hours: number; basis: string }
/** One piece of a room's work in words, with the cost line it comes from ('' = no line: the fitting itself) */
export interface FlooringPart { key: string; text: string }
export interface FlooringRoomSummary { roomId: string; name: string; work: FloorWork; areaM2: number; typeWord: string; parts: FlooringPart[]; hours: number }
export interface FlooringResult {
  lines: FlooringLine[]
  labour: FlooringLabourTask[]
  rooms: FlooringRoomSummary[]
  totalNewM2: number
  totalRefinishM2: number
  sanderDays: number
  totalHours: number
  warnings: string[]
}

export interface FlooringInput {
  rooms: FlooringRoom[]
  jobSituationId: string
  situations: FlooringSituation[]
  /** sample rates typed over, by the key of the cost line */
  rates: Record<string, number>
}

const money = (n: number) => +n.toFixed(2)
const hoursOf = (h: number) => (h <= 0 ? 0 : Math.max(0.5, Math.round(h * 2) / 2))
const n1 = (x: number) => (Math.round(x * 10) / 10).toString()
const nonNeg = (v: number, what: string) => { if (!(v >= 0)) throw new Error(`${what} cannot be negative.`) }
const finishRate = (f: FloorFinish) => (f === 'oil' ? RATES.oilPerM2 : f === 'lacquer' ? RATES.lacquerPerM2 : f === 'stain-lacquer' ? RATES.stainLacquerPerM2 : 0)
const finishHours = (f: FloorFinish) => (f === 'oil' ? HOURS.finishOil : f === 'lacquer' ? HOURS.finishLacquer : f === 'stain-lacquer' ? HOURS.finishStainLacquer : 0)

export function calculateFlooring(input: FlooringInput): FlooringResult {
  const lines: FlooringLine[] = []
  const labour: FlooringLabourTask[] = []
  const rooms: FlooringRoomSummary[] = []
  const warnings: string[] = []
  const warn = (w: string) => { if (!warnings.includes(w)) warnings.push(w) }
  const rate = (key: string, fallback: number) => (input.rates[key] != null ? input.rates[key] : fallback)
  const jobSit = input.situations.find(s => s.id === input.jobSituationId) ?? input.situations[0]
  let totalNewM2 = 0, totalRefinishM2 = 0, totalHours = 0
  let anyClient = false, anyAcclimatise = false, anyRefinish = false

  for (const r of input.rooms) {
    const label = r.name.trim() || 'Room'
    nonNeg(r.lengthM, `${label}: the length`); nonNeg(r.widthM, `${label}: the width`); nonNeg(r.notFlooredM2, `${label}: the area not floored`)
    nonNeg(r.levelMm, `${label}: the levelling depth`); nonNeg(r.thresholds, `${label}: the door bars`); nonNeg(r.pipeCuts, `${label}: the cuts round pipes`); nonNeg(r.repairs, `${label}: the board repairs`)
    if (r.areaOverrideM2 != null && r.areaOverrideM2 < 0) throw new Error(`${label}: the floor area cannot be negative.`)
    if (r.perimeterOverrideM != null && r.perimeterOverrideM < 0) throw new Error(`${label}: the length of wall cannot be negative.`)
    if (r.wastePct != null && (r.wastePct < 0 || r.wastePct > 60)) throw new Error(`${label}: the waste allowance must be between 0 and 60%.`)
    if (r.priceM2 != null && r.priceM2 < 0) throw new Error(`${label}: the price of the floor cannot be negative.`)

    const gross = r.areaOverrideM2 != null && r.areaOverrideM2 > 0 ? r.areaOverrideM2 : r.lengthM * r.widthM
    if (r.notFlooredM2 > gross) warn(`${label}: the area not floored is more than the room: check the size and what is taken out.`)
    const area = floorAreaOf(r)
    const sit = input.situations.find(s => s.id === r.situationId) ?? jobSit
    const uplift = 1 + (sit?.upliftPct ?? 0) / 100
    const parts: FlooringPart[] = []
    const hrs: { what: string; h: number }[] = []
    const addHours = (what: string, h: number) => { if (h > 0) hrs.push({ what, h }) }

    if (area <= 0) { rooms.push({ roomId: r.id, name: label, work: r.work, areaM2: 0, typeWord: '', parts: [], hours: 0 }); continue }

    // ── what is under the floor: needed for a new floor, and for a refinish only the repairs apply ──
    let typeWord = ''
    if (r.work === 'refinish') {
      anyRefinish = true
      totalRefinishM2 += area
      typeWord = 'existing floorboards'
      lines.push({ id: `abrasive|${r.id}`, name: 'sanding belts, discs and paper', category: 'materials', unit: 'm²', unitCost: rate('abrasive', RATES.abrasivePerM2), qty: money(area), roomId: r.id })
      addHours(`${n1(area)}m² sanded (three grades and the edges)`, area * HOURS.sand)
      parts.push({ key: '', text: `${n1(area)}m² of the existing floorboards sanded to a bare, level surface` })
      if (r.gaps !== 'none') {
        const full = r.gaps === 'full'
        lines.push({ id: `gaps|${r.id}`, name: full ? 'resin and slivers to fill the gaps' : 'filler for the larger gaps', category: 'materials', unit: 'm²', unitCost: rate('gaps', full ? RATES.gapFullPerM2 : RATES.gapSomePerM2), qty: money(area), roomId: r.id })
        addHours(full ? 'filling all the gaps' : 'filling some gaps', area * (full ? HOURS.gapFull : HOURS.gapSome))
        parts.push({ key: 'gaps', text: full ? 'the gaps between the boards filled' : 'the larger gaps between the boards filled' })
      }
      if (r.repairs > 0) {
        lines.push({ id: `repairs|${r.id}`, name: 'replacement boards, nails and fixings', category: 'materials', unit: 'nr', unitCost: rate('repairs', RATES.repairEach), qty: r.repairs, roomId: r.id })
        addHours(`${r.repairs} board${r.repairs === 1 ? '' : 's'} repaired or replaced`, r.repairs * HOURS.repair)
        parts.push({ key: 'repairs', text: `${r.repairs} board${r.repairs === 1 ? '' : 's'} repaired or replaced` })
      }
      if (r.finish !== 'none') {
        lines.push({ id: `finish|${r.id}`, name: FINISH_LABEL[r.finish].toLowerCase(), category: 'materials', unit: 'm²', unitCost: rate('finish', finishRate(r.finish)), qty: money(area), roomId: r.id })
        addHours(FINISH_LABEL[r.finish].toLowerCase(), area * finishHours(r.finish))
        parts.push({ key: 'finish', text: FINISH_WORD[r.finish] })
      } else parts.push({ key: '', text: FINISH_WORD.none })
      warn(`${label}: sanding takes off about 1mm: check the boards are thick enough over the nail heads, and nailed down, before they are sanded. Old paint can contain lead: wet-sand or take advice before dry-sanding it.`)
    } else {
      // ── a new floor ──
      totalNewM2 += area
      const t = FLOOR_TYPE_BY_ID[r.typeId] ?? FLOOR_TYPES[0]
      const method = methodFor(t.id, r.subfloor, r.method)
      if (r.method !== method) warn(`${label}: ${t.label.toLowerCase()} cannot be fitted ${METHOD_LABEL[r.method].toLowerCase()}: it is priced ${METHOD_LABEL[method].toLowerCase()}.`)
      const layout = t.patterned ? (FLOOR_LAYOUT_BY_ID[r.layout] ?? FLOOR_LAYOUTS[0]) : FLOOR_LAYOUTS[0]
      const waste = wasteOf({ typeId: t.id, layout: layout.id, wastePct: r.wastePct })
      typeWord = t.word
      const bits = [METHOD_WORD[method], layout.word].filter(Boolean)

      // the floor itself
      const ours = r.supply === 'us'
      if (ours) {
        lines.push({ id: `floor|${r.id}`, name: `${t.label} flooring (incl. ${waste}% waste)`, category: 'materials', unit: 'm²', unitCost: rate('floor', r.priceM2 ?? t.perM2), qty: money(area * (1 + waste / 100)), roomId: r.id })
      } else anyClient = true
      parts.push({ key: 'floor', text: `${n1(area)}m² of ${t.word}${bits.length ? ` ${bits.join(', ')}` : ''}${ours ? '' : ' (supplied by the client)'}` })
      if (t.acclimatise) anyAcclimatise = true

      // underlay, adhesive, gripper rods
      if (t.underlayPerM2 > 0 && r.underlay && (method === 'floating' || method === 'gripper' || method === 'nailed')) {
        const ufh = r.underfloorHeating
        const word = ufh && t.id !== 'carpet' ? 'low-tog underlay for underfloor heating' : t.underlayWord
        lines.push({ id: `underlay|${r.id}`, name: word, category: 'materials', unit: 'm²', unitCost: rate('underlay', t.underlayPerM2 + (ufh && t.id !== 'carpet' ? RATES.ufhUnderlayExtraPerM2 : 0)), qty: money(area * 1.05), roomId: r.id })
        parts.push({ key: 'underlay', text: word })
      }
      if (method === 'glued') {
        lines.push({ id: `glue|${r.id}`, name: t.glueWord, category: 'materials', unit: 'm²', unitCost: rate('glue', t.gluePerM2), qty: money(area), roomId: r.id })
        parts.push({ key: 'glue', text: t.glueWord })
      }
      if (method === 'gripper') {
        const lm = roomPerimeterM(r)
        lines.push({ id: `gripper|${r.id}`, name: 'gripper rods and fixings', category: 'materials', unit: 'lm', unitCost: rate('gripper', RATES.gripperPerLm), qty: money(lm), roomId: r.id })
        parts.push({ key: 'gripper', text: 'gripper rods round the room' })
      }

      // what the floor needs under it
      if (r.damp !== 'none') {
        const liquid = r.damp === 'liquid'
        lines.push({ id: `damp|${r.id}`, name: liquid ? 'liquid damp-proof membrane' : 'damp-proof membrane (sheet)', category: 'materials', unit: 'm²', unitCost: rate('damp', liquid ? RATES.dampLiquidPerM2 : RATES.dampSheetPerM2), qty: money(area), roomId: r.id })
        addHours(liquid ? 'liquid damp-proof membrane' : 'damp-proof membrane', area * (liquid ? HOURS.dampLiquid : HOURS.dampSheet))
        parts.push({ key: 'damp', text: liquid ? 'a liquid damp-proof membrane' : 'a damp-proof membrane' })
      }
      if (r.overlay) {
        lines.push({ id: `overlay|${r.id}`, name: '9mm plywood overlay (incl. waste)', category: 'materials', unit: 'm²', unitCost: rate('overlay', RATES.overlayPerM2), qty: money(area * RATES.overlayWaste), roomId: r.id })
        lines.push({ id: `overlayfix|${r.id}`, name: 'screws for the plywood', category: 'materials', unit: 'm²', unitCost: rate('overlayfix', RATES.overlayScrewsPerM2), qty: money(area), roomId: r.id })
        addHours('plywood overlay screwed down', area * HOURS.overlay)
        parts.push({ key: 'overlay', text: 'a 9mm plywood overlay screwed down' })
      }
      if (r.levelMm > 0) {
        lines.push({ id: `primer|${r.id}`, name: 'primer for the levelling compound', category: 'materials', unit: 'm²', unitCost: rate('primer', RATES.primerPerM2), qty: money(area), roomId: r.id })
        lines.push({ id: `level|${r.id}`, name: `self-levelling compound (${r.levelMm}mm average)`, category: 'materials', unit: 'kg', unitCost: rate('level', RATES.levelPerKg), qty: money(area * r.levelMm * RATES.levelKgPerM2PerMm * RATES.levelWaste), roomId: r.id })
        addHours(`levelling compound ${r.levelMm}mm`, area * (HOURS.levelBase + HOURS.levelPerMm * r.levelMm))
        parts.push({ key: 'level', text: `self-levelling compound (${r.levelMm}mm average) over a primed floor` })
      }

      // door bars, cuts, sundries
      if (r.thresholds > 0) {
        lines.push({ id: `bars|${r.id}`, name: 'door bars and threshold strips', category: 'materials', unit: 'nr', unitCost: rate('bars', RATES.thresholdEach), qty: r.thresholds, roomId: r.id })
        addHours(`${r.thresholds} door bar${r.thresholds === 1 ? '' : 's'}`, r.thresholds * HOURS.threshold)
        parts.push({ key: 'bars', text: `${r.thresholds} door bar${r.thresholds === 1 ? '' : 's'}` })
      }
      if (r.pipeCuts > 0) {
        addHours(`${r.pipeCuts} cut${r.pipeCuts === 1 ? '' : 's'} round pipes and awkward corners`, r.pipeCuts * HOURS.pipeCut)
        parts.push({ key: '', text: `${r.pipeCuts} cut${r.pipeCuts === 1 ? '' : 's'} round pipes and awkward corners` })
      }
      lines.push({ id: `sundries|${r.id}`, name: 'spacers, tape, pins and fixings', category: 'materials', unit: 'm²', unitCost: rate('sundries', RATES.sundriesPerM2), qty: money(area), roomId: r.id })
      addHours(`${n1(area)}m² of ${t.word} ${METHOD_WORD[method]}`, area * (t.hrs[method] ?? 0) * layout.hoursX)

      // ── warnings for this floor ──
      if (r.subfloor === 'concrete' && r.damp === 'none' && t.id !== 'vinyl') warn(`${label}: no damp-proof membrane is priced under the floor: a new screed must be dry (about 75% relative humidity) and an old slab may need one before wood, laminate or vinyl goes down.`)
      if (method === 'nailed' && r.subfloor !== 'timber') warn(`${label}: nailing needs a timber floor: on concrete the boards are glued, or battens or a plywood overlay go down first.`)
      if (r.levelMm > 0 && r.subfloor === 'timber') warn(`${label}: self-levelling compound is for a concrete or screed floor: on a timber floor, level it with a plywood overlay or by packing the joists.`)
      if (r.underfloorHeating) {
        if (t.id === 'solid') warn(`${label}: solid hardwood over underfloor heating can move and gap: most makers advise engineered boards instead. Check with the maker.`)
        else if (t.id === 'carpet') warn(`${label}: carpet and underlay over underfloor heating must stay within the heating's tog limit (about 2.5 in all): choose them for it.`)
        else if (method === 'nailed') warn(`${label}: boards cannot be nailed over underfloor heating: fit them floating or glued.`)
        else warn(`${label}: the floor is over underfloor heating: the maker's guidance on the surface temperature (about 27°C at most), the underlay and bringing the heating up slowly must be followed.`)
      }
      if (method === 'floating' && t.id !== 'carpet') {
        const long = Math.max(r.lengthM, r.widthM)
        const limit = t.id === 'laminate' ? 8 : 10
        if (long > limit && r.areaOverrideM2 == null) warn(`${label}: a floating floor wider than about ${limit}m needs an expansion break (a threshold) across it: add door bars or a break strip.`)
      }
      if (area < 1 && !ours) warn(`${label}: the floor area is very small: check the size.`)
    }

    // ── the fitter's time, and a labourer to help ──
    const hoursTotal = hrs.reduce((s, x) => s + x.h, 0) * uplift
    const hours = hoursOf(hoursTotal)
    if (hours > 0) {
      labour.push({ key: `floor|${r.id}`, roomId: r.id, trade: 'floorer', task: `${label} — ${r.work === 'refinish' ? 'sanding and finishing the floor' : 'flooring'}`, hours,
        basis: hrs.map(x => `${x.what} ${n1(x.h)}h`).join(' + ') + (uplift !== 1 ? ` (+${sit.upliftPct}% ${sit.label.split(' (')[0].toLowerCase()})` : '') })
      totalHours += hours
      if (hours >= HOURS.helperFrom) {
        const help = hoursOf(hours * HOURS.helperShare)
        labour.push({ key: `help|${r.id}`, roomId: r.id, trade: 'labourer', task: `${label} — carrying boards, rolls and bags`, hours: help, basis: `${Math.round(HOURS.helperShare * 100)}% of the fitter's ${n1(hours)}h` })
        totalHours += help
      }
    }
    rooms.push({ roomId: r.id, name: label, work: r.work, areaM2: money(area), typeWord, parts, hours })
  }

  // the floor sander and edger are hired by the day for all the rooms to be sanded together
  const sanderDays = totalRefinishM2 > 0 ? Math.max(1, Math.ceil(totalRefinishM2 / RATES.sanderM2PerDay)) : 0
  if (sanderDays > 0) lines.push({ id: 'sander|job', name: 'floor sander and edger hire (per day)', category: 'plant', unit: 'day', unitCost: rate('sander', RATES.sanderPerDay), qty: sanderDays })

  if (anyClient) warn('Where the client supplies the flooring, we fit it only: check the product, the quantity (with waste) and the delivery date before work starts.')
  if (anyAcclimatise) warn('Wood and engineered boards must be left in the room, in their packs, to acclimatise for the time the maker gives (usually 48 to 72 hours) before they are laid.')
  if (input.rooms.some(x => x.work === 'new' && floorAreaOf(x) > 0)) warn('The skirting, scotia or beading that covers the expansion gap, trimming doors to clear the new floor, taking up the old floor, and screeding or repairing the base are not in this price.')
  if (anyRefinish) warn('Sanding makes a lot of dust and noise: allow for sheeting, extraction and cleaning in the rest of the house.')
  return { lines, labour, rooms, totalNewM2: money(totalNewM2), totalRefinishM2: money(totalRefinishM2), sanderDays, totalHours: money(totalHours), warnings }
}
