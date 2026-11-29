// Roof cutting list, from sizes MEASURED ON SITE once the wall plates (and usually the ridge) are in. A job-stage tool: it never prices anything and never changes a quote.
// This first part is the gable (two-sided) cut roof; a lean-to is the same with one side. Pure: no screen, no database.
//
// How a rafter is worked out. Everything is measured from the wall plate:
//   run    the level distance from the OUTSIDE of the wall plate to the CENTRE of the ridge (half the ridge thickness is taken off for the rafter)
//   height the top of the ridge (= the top edge of the rafters where they meet it) above the TOP of the wall plate
// The rafter sits on the plate with a birdsmouth whose plumb cut is against the outside of the plate and whose seat lies on top of it. Both ends are plumb cut, so the length
// along the top edge is the level distance over the cosine of the pitch. Either the height is measured (the ridge is in first, the usual case on an extension) and the pitch
// is worked out, or the pitch is known (a new house) and the height is worked out. The ridge is taken as level, so where the plates are not parallel each rafter has its own
// run, its own pitch and its own length: they are listed in groups, never averaged.

import { planBars } from './steel-stock'

export interface TimberSize { widthMm: number; depthMm: number }

export interface GableCutInput {
  /** along the ridge, between the two end rafters, mm */
  lengthMm: number
  /** Side 1: outside of plate to centre of ridge, at end A and at end B (B left out = parallel), mm */
  run1AMm: number
  run1BMm?: number
  /** Side 2 the same; left out = the same as side 1 (ridge in the middle). 0 = no side 2 (a lean-to) */
  run2AMm?: number
  run2BMm?: number
  /** Give ONE of these. The height is the top of the ridge above the top of the plate; the pitch applies to side 1 at the middle of its length */
  ridgeHeightMm?: number
  pitchDeg?: number
  rafter: TimberSize
  centresMm: number
  /** level overhang beyond the outside of the plate, mm */
  overhangMm: number
  ridgeThicknessMm: number
  plateWidthMm: number
  /** the level length of the birdsmouth seat; left out = as wide as the plate, held so the notch is no deeper than a third of the rafter */
  seatMm?: number
  /** added to each piece when ordering, for trimming the ends, mm (50 to start) */
  trimMm?: number
  /** leave out when the ridge is already in */
  ridge?: TimberSize | null
  /** ceiling joists across from plate to plate; leave out for none or a vaulted ceiling */
  ceilingJoist?: TimberSize | null
  /** timber lengths the merchant sells, mm */
  stockMm?: number[]
}

export interface CutMember {
  mark: string
  name: string
  section: string
  qty: number
  /** the finished length, long point to long point along the top edge, mm */
  lengthMm: number
  /** the length to cut it from (finished length, the extra the plumb cuts need, and the trim), mm */
  orderMm: number
  /** for a rafter */
  pitchDeg?: number
  /** along the top edge from the ridge cut to the plumb line of the birdsmouth, mm */
  toBirdsmouthMm?: number
  seatMm?: number
  /** how deep the birdsmouth goes into the rafter, square to its edge, mm */
  notchMm?: number
  /** where along the roof, mm from end A */
  positionsMm?: number[]
  /** a hip or jack rafter: the side (cheek) cut across the top edge, degrees off square */
  sideCutDeg?: number
  cuts: string[]
}

export interface TimberOrder {
  section: string
  bars: { lengthMm: number; cuts: number[]; offcutMm: number }[]
  /** pieces longer than the longest length sold */
  tooLong: number[]
  buyMm: number
  offcutMm: number
}

export interface GableCutList {
  /** at the middle of each side */
  pitch1Deg: number
  pitch2Deg: number | null
  ridgeHeightMm: number
  /** more facts for the head of the sheet (a hipped roof: ridge length, hip pitch) */
  extra?: { label: string; value: string }[]
  members: CutMember[]
  order: TimberOrder[]
  warnings: string[]
}

export const TIMBER_STOCK_MM = [2400, 3000, 3600, 4200, 4800, 5400, 6000]
export const SAW_MM = 3
export const rad = (d: number) => (d * Math.PI) / 180
export const deg = (r: number) => (r * 180) / Math.PI
export const r1 = (n: number) => Math.round(n * 10) / 10
export const sec = (t: TimberSize) => `${t.widthMm} × ${t.depthMm}`

/** the seat for this pitch: what was typed, else the plate width held to a notch of a third of the rafter */
export function seatFor(p: number, D: number, plate: number, typed?: number): number {
  if (typed !== undefined && typed > 0) return typed
  return Math.min(plate, D / (3 * Math.sin(p)))
}
/** the rafter's top edge above the top of the plate, on the plumb line of the outside of the plate */
export const heightAbovePlate = (p: number, D: number, seat: number) => D / Math.cos(p) - seat * Math.tan(p)
/** the top of the ridge above the plate for a rafter of this level run (to the face of the ridge) and pitch */
export const heightFor = (p: number, run: number, D: number, plate: number, typed?: number) => heightAbovePlate(p, D, seatFor(p, D, plate, typed)) + run * Math.tan(p)

/** the pitch (radians) that brings a rafter of this run up to this height; null if none between 2 and 80 degrees does */
export function pitchForHeight(heightMm: number, runMm: number, D: number, plate: number, typedSeat?: number): number | null {
  let lo = rad(2), hi = rad(80)
  if (heightFor(lo, runMm, D, plate, typedSeat) > heightMm || heightFor(hi, runMm, D, plate, typedSeat) < heightMm) return null
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (heightFor(mid, runMm, D, plate, typedSeat) < heightMm) lo = mid; else hi = mid }
  return (lo + hi) / 2
}

function positions(L: number, C: number): number[] {
  const out: number[] = []
  for (let x = 0; x < L - 1; x += C) out.push(Math.round(x))
  out.push(Math.round(L))
  return out
}

export function gableCuttingList(input: GableCutInput): GableCutList {
  const { lengthMm: L, rafter, centresMm: C, overhangMm: oh, ridgeThicknessMm: T, plateWidthMm: plate } = input
  const D = rafter.depthMm
  const trim = input.trimMm ?? 50
  if (!(L > 0)) throw new Error('The length along the ridge must be more than zero.')
  if (!(C > 0)) throw new Error('The rafter centres must be more than zero.')
  if (!(D > 0) || !(rafter.widthMm > 0)) throw new Error('Give the rafter size.')
  if (!(input.run1AMm > 0)) throw new Error('Give the distance from the outside of the wall plate to the centre of the ridge.')
  if (oh < 0 || T < 0 || !(plate > 0)) throw new Error('The overhang, ridge thickness and plate width cannot be negative.')
  const hasH = input.ridgeHeightMm !== undefined && input.ridgeHeightMm > 0
  const hasP = input.pitchDeg !== undefined && input.pitchDeg > 0
  if (!hasH && !hasP) throw new Error('Give either the height of the ridge above the wall plate or the pitch.')
  if (hasP && !hasH && !(input.pitchDeg! < 80)) throw new Error('The pitch must be less than 80°.')

  const s1A = input.run1AMm, s1B = input.run1BMm && input.run1BMm > 0 ? input.run1BMm : s1A
  const two = input.run2AMm !== 0
  const s2A = input.run2AMm && input.run2AMm > 0 ? input.run2AMm : s1A
  const s2B = input.run2BMm && input.run2BMm > 0 ? input.run2BMm : (input.run2AMm && input.run2AMm > 0 ? s2A : s1B)
  const faceRun = (a: number, b: number, x: number) => a + ((b - a) * x) / L - T / 2
  if (Math.min(s1A, s1B, s2A, s2B) - T / 2 <= plate) throw new Error('The ridge is too close to the wall plate for a rafter.')

  // the ridge is level: its height is the one measured, or the one the pitch gives side 1 at the middle of its length
  const H = hasH ? input.ridgeHeightMm! : heightFor(rad(input.pitchDeg!), faceRun(s1A, s1B, L / 2), D, plate, input.seatMm)

  const warnings: string[] = []
  const xs = positions(L, C)
  const members: CutMember[] = []
  let n = 0
  const side = (name: string, a: number, b: number): number => {
    const groups = new Map<string, CutMember>()
    for (const x of xs) {
      const run = faceRun(a, b, x)
      const p = pitchForHeight(H, run, D, plate, input.seatMm)
      if (p === null) throw new Error(`${name}: no rafter between 2° and 80° reaches a ridge ${Math.round(H)}mm above the plate over ${Math.round(run)}mm. Check the height and the distance.`)
      const seat = seatFor(p, D, plate, input.seatMm)
      const len = Math.round((run + oh) / Math.cos(p))
      const key = `${len}|${r1(deg(p))}`
      const g = groups.get(key)
      if (g) { g.qty++; g.positionsMm!.push(x); continue }
      const pd = r1(deg(p))
      groups.set(key, {
        mark: '', name: `Common rafter, ${name}`, section: sec(rafter), qty: 1, lengthMm: len,
        orderMm: Math.ceil(len + D * Math.tan(p) + trim), pitchDeg: pd,
        toBirdsmouthMm: Math.round(run / Math.cos(p)), seatMm: Math.round(seat), notchMm: Math.round(seat * Math.sin(p)), positionsMm: [x],
        cuts: [
          `Plumb cut at the ridge: ${pd}° off square.`,
          `Birdsmouth: plumb line ${Math.round(run / Math.cos(p))}mm along the top edge from the ridge cut; seat ${Math.round(seat)}mm (cut at ${r1(90 - pd)}° off square), ${Math.round(seat * Math.sin(p))}mm deep.`,
          oh > 0 ? `Plumb cut at the foot: ${pd}° off square, ${Math.round(oh / Math.cos(p))}mm beyond the birdsmouth.` : 'No overhang: the foot ends at the birdsmouth.',
        ],
      })
    }
    for (const g of groups.values()) { g.mark = `R${++n}`; members.push(g) }
    const notch = Math.max(...Array.from(groups.values()).map(g => g.notchMm!))
    if (notch > D / 3 + 0.5) warnings.push(`${name}: the birdsmouth is ${notch}mm deep, more than a third of the ${D}mm rafter. Use a shorter seat.`)
    if (Math.abs(a - b) > 5) warnings.push(`${name}: the plate is ${Math.round(Math.abs(a - b))}mm out of parallel with the ridge from end to end, so the rafters are different lengths (${groups.size} lengths). Each is listed with where it goes.`)
    return deg(pitchForHeight(H, faceRun(a, b, L / 2), D, plate, input.seatMm)!)
  }
  const pitch1 = side('side 1', s1A, s1B)
  const pitch2 = two ? side('side 2', s2A, s2B) : null
  if (pitch2 !== null && Math.abs(pitch1 - pitch2) > 0.5) warnings.push(`The two sides are different pitches (${r1(pitch1)}° and ${r1(pitch2)}°) because the ridge is not midway between the plates.`)
  for (const p of [pitch1, pitch2]) if (p !== null && p < 15) warnings.push(`A pitch of ${r1(p)}° is low for most tiles and slates: check the covering's lowest pitch.`)

  const stock = (input.stockMm && input.stockMm.length ? input.stockMm : TIMBER_STOCK_MM).slice().sort((x, y) => x - y)
  const longest = stock[stock.length - 1]
  if (input.ridge) {
    const parts = Math.ceil((L + trim) / longest)
    const each = Math.ceil(L / parts)
    members.push({
      mark: 'RB', name: parts > 1 ? `Ridge board, in ${parts} lengths joined over a rafter pair` : 'Ridge board', section: sec(input.ridge), qty: parts, lengthMm: each, orderMm: each + trim,
      cuts: ['Square cut both ends.'],
    })
  }
  if (input.ceilingJoist) {
    const groups = new Map<number, CutMember>()
    for (const x of xs) {
      const len = Math.round(s1A + ((s1B - s1A) * x) / L + (two ? s2A + ((s2B - s2A) * x) / L : 0))
      const g = groups.get(len)
      if (g) { g.qty++; g.positionsMm!.push(x); continue }
      groups.set(len, { mark: '', name: 'Ceiling joist', section: sec(input.ceilingJoist), qty: 1, lengthMm: len, orderMm: len + trim, positionsMm: [x],
        cuts: ['Outside of plate to outside of plate. Cut the top corner of each end to the pitch so it sits below the rafter.'] })
    }
    let j = 0
    for (const g of groups.values()) { g.mark = `CJ${++j}`; members.push(g) }
  }

  const order = timberOrder(members, stock, warnings)

  return { pitch1Deg: r1(pitch1), pitch2Deg: pitch2 === null ? null : r1(pitch2), ridgeHeightMm: Math.round(H), members, order, warnings }
}

/** the timber to buy for these members, section by section, packed into the lengths sold; a piece longer than the longest is warned */
export function timberOrder(members: CutMember[], stockMm: number[], warnings: string[]): TimberOrder[] {
  const stock = stockMm.slice().sort((x, y) => x - y)
  const longest = stock[stock.length - 1]
  const bySection = new Map<string, number[]>()
  for (const m of members) { const list = bySection.get(m.section) ?? []; for (let i = 0; i < m.qty; i++) list.push(m.orderMm); bySection.set(m.section, list) }
  return Array.from(bySection.entries()).map(([section, pieces]) => {
    const plan = planBars(pieces, stock, SAW_MM)
    if (plan.tooLong.length) warnings.push(`${section}: ${plan.tooLong.length} piece${plan.tooLong.length === 1 ? ' is' : 's are'} longer than the longest length on the list (${(longest / 1000).toFixed(1)}m). Add a longer length or the piece will need a joint.`)
    return { section, bars: plan.bars.map(b => ({ lengthMm: b.lengthMm, cuts: b.cuts, offcutMm: b.offcutMm })), tooLong: plan.tooLong, buyMm: plan.buyMm, offcutMm: plan.offcutMm }
  })
}
