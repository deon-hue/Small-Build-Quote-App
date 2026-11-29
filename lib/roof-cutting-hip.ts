// Roof cutting list for a HIPPED roof, from sizes measured on site. Hipped at end A, and at end B too or with a gable or an existing wall there.
// Same measuring as the gable (lib/roof-cutting-list.ts): from the OUTSIDE of the wall plate, level, and the top of the ridge above the top of the plate.
//
// The model. Each roof face is a flat plane through the tops of its rafters. The two SIDES are the same (the ridge is midway and the plates parallel: a hipped roof
// that is neither is set out on the job). Every rafter top stands the same height above the plate, on the plumb line of the outside of the plate, on every face, so
// the faces meet over the corners of the plate and each hip runs from a plate corner to the corner of the ridge board. The hipped END's pitch comes from how far the
// end of the ridge is from the end plate: left out, that is the same as the sides (the usual hip, at 45 degrees on plan, ridge = length - span + ridge thickness);
// measured, the end can be steeper or shallower, and its rafters' seat and overhang are then worked out to keep the tops and the fascia in line.
//
// Lengths are along the top edge. A hip or jack has a side (cheek) cut at its head: its length is to the LONG point of that cut.
// The hip's length is to the corner of the ridge board: how the crown and first commons are fixed there decides any further shortening, which is marked on the job.

import type { CutMember, GableCutList, TimberSize } from './roof-cutting-list'
import { TIMBER_STOCK_MM, deg, heightAbovePlate, heightFor, pitchForHeight, r1, rad, seatFor, sec, timberOrder } from './roof-cutting-list'

export interface HipCutInput {
  /** outside of plate to outside of plate along the ridge (to the end rafter at an end that is not hipped), mm */
  lengthMm: number
  /** outside of the side plate to the centre of the ridge (half the span), mm */
  runMm: number
  /** give ONE: the top of the ridge above the top of the plate, or the pitch of the sides */
  ridgeHeightMm?: number
  pitchDeg?: number
  /** end A is always hipped. End B: hipped too, or not (a gable or an existing wall: the commons and ridge run to it) */
  hipB: boolean
  /** outside of the END plate to the end of the ridge board; left out = the same pitch as the sides */
  endRunAMm?: number
  endRunBMm?: number
  rafter: TimberSize
  hip: TimberSize
  centresMm: number
  overhangMm: number
  ridgeThicknessMm: number
  plateWidthMm: number
  seatMm?: number
  trimMm?: number
  ridge?: TimberSize | null
  ceilingJoist?: TimberSize | null
  stockMm?: number[]
}

export interface HipEnd { end: 'A' | 'B'; endRunMm: number; pitchDeg: number; hipPitchDeg: number; hipPlanMm: number; overhangMm: number; seatMm: number; dropMm: number; sideJackAt: number[]; endJackAt: number[] }
export interface HipCutList extends GableCutList {
  ridgeLengthMm: number
  /** where the common rafters stand, mm from end A */
  commonsAt: number[]
  ends: HipEnd[]
}

/** jacks shorter than this on plan are left out (cut from offcuts on the job) */
const MIN_JACK_RUN_MM = 150

export function hipCuttingList(input: HipCutInput): HipCutList {
  const { lengthMm: L, runMm: A, rafter, hip, centresMm: C, overhangMm: oh, ridgeThicknessMm: T, plateWidthMm: plate } = input
  const D = rafter.depthMm, w = rafter.widthMm, th = hip.widthMm, Dh = hip.depthMm
  const trim = input.trimMm ?? 50
  if (!(L > 0)) throw new Error('The length of the roof must be more than zero.')
  if (!(A > 0)) throw new Error('Give the distance from the outside of the wall plate to the centre of the ridge.')
  if (!(C > 0)) throw new Error('The rafter centres must be more than zero.')
  if (!(D > 0) || !(w > 0) || !(Dh > 0) || !(th > 0)) throw new Error('Give the rafter and hip rafter sizes.')
  if (oh < 0 || T < 0 || !(plate > 0)) throw new Error('The overhang, ridge thickness and plate width cannot be negative.')
  const r = A - T / 2                                             // side plate to the FACE of the ridge
  if (r <= plate) throw new Error('The ridge is too close to the wall plate for a rafter.')
  const hasH = input.ridgeHeightMm !== undefined && input.ridgeHeightMm > 0
  if (!hasH && !(input.pitchDeg !== undefined && input.pitchDeg > 0 && input.pitchDeg < 80)) throw new Error('Give either the height of the ridge above the wall plate or the pitch (under 80°).')

  const ps = hasH ? pitchForHeight(input.ridgeHeightMm!, r, D, plate, input.seatMm) : rad(input.pitchDeg!)
  if (ps === null) throw new Error(`No rafter between 2° and 80° reaches a ridge ${Math.round(input.ridgeHeightMm!)}mm above the plate over ${Math.round(r)}mm. Check the height and the distance.`)
  const H = hasH ? input.ridgeHeightMm! : heightFor(ps, r, D, plate, input.seatMm)
  const ts = Math.tan(ps), cs = Math.cos(ps)
  const seatS = seatFor(ps, D, plate, input.seatMm)
  const h = heightAbovePlate(ps, D, seatS)                        // every rafter top above the plate, at the outside of the plate
  const rise = H - h
  const psDeg = r1(deg(ps))

  const warnings: string[] = []
  const eA = input.endRunAMm && input.endRunAMm > 0 ? input.endRunAMm : r
  const eB = input.hipB ? (input.endRunBMm && input.endRunBMm > 0 ? input.endRunBMm : r) : 0
  const first = eA, last = L - eB
  const ridgeLen = last - first
  if (!(ridgeLen > 0)) throw new Error('This roof is too short for a ridge: the hips would meet at a point. A pyramid roof is not worked out here yet.')

  // every piece, then like pieces are grouped
  interface Piece { kind: string; name: string; section: string; lengthMm: number; orderMm: number; pitchDeg: number; toBm: number; seat?: number; notch?: number; sideCut?: number; cuts: string[]; at?: number; qty: number }
  const pieces: Piece[] = []

  // common rafters: from the end of the ridge at a hipped end, at centres, to the other end
  const commonsAt: number[] = []
  for (let x = first; x < last - 1; x += C) commonsAt.push(Math.round(x))
  commonsAt.push(Math.round(last))
  const cLen = Math.round((r + oh) / cs), cBm = Math.round(r / cs)
  pieces.push({
    kind: 'R', name: 'Common rafter, both sides', section: sec(rafter), lengthMm: cLen, orderMm: Math.ceil(cLen + D * ts + trim), pitchDeg: psDeg, toBm: cBm,
    seat: Math.round(seatS), notch: Math.round(seatS * Math.sin(ps)), qty: commonsAt.length * 2,
    cuts: [`Plumb cut at the ridge: ${psDeg}° off square.`, `Birdsmouth: plumb line ${cBm}mm along the top edge from the ridge cut; seat ${Math.round(seatS)}mm (cut at ${r1(90 - psDeg)}° off square), ${Math.round(seatS * Math.sin(ps))}mm deep.`, oh > 0 ? `Plumb cut at the foot: ${psDeg}° off square, ${Math.round(oh / cs)}mm beyond the birdsmouth.` : 'No overhang: the foot ends at the birdsmouth.'],
  })

  const ends: HipEnd[] = []
  const hipEnd = (end: 'A' | 'B', e: number) => {
    const te = rise / e, pe = Math.atan(te), ce = Math.cos(pe), peDeg = r1(deg(pe))
    const seatE = (D / ce - h) / te                                // the seat that keeps the end rafters' tops level with the sides'
    const ohE = oh * ts / te                                       // the end overhang that keeps the fascia level
    const same = Math.abs(deg(pe) - deg(ps)) < 0.05
    if (!same) {
      warnings.push(`End ${end} is hipped at ${peDeg}° and the sides are ${psDeg}°, because the end of the ridge is ${Math.round(e)}mm from the end plate, not ${Math.round(r)}mm. The end rafters' seat is ${Math.round(seatE)}mm and their overhang ${Math.round(ohE)}mm, so the rafter tops and the fascia stay in line.`)
      if (seatE < 15 || seatE > plate + 1) warnings.push(`End ${end}: a seat of ${Math.round(seatE)}mm does not suit a ${plate}mm plate. The pitches are too far apart to keep the rafter tops in line with a plain birdsmouth: set this end out on the job.`)
      else if (seatE * Math.sin(pe) > D / 3 + 0.5) warnings.push(`End ${end}: the end rafters' birdsmouth is ${Math.round(seatE * Math.sin(pe))}mm deep, more than a third of the ${D}mm rafter.`)
    }
    // the crown rafter, up the middle of the hipped end to the end of the ridge
    const crLen = Math.round((e + ohE) / ce), crBm = Math.round(e / ce)
    pieces.push({ kind: 'CR', name: 'Crown rafter (middle of the hipped end)', section: sec(rafter), lengthMm: crLen, orderMm: Math.ceil(crLen + D * te + trim), pitchDeg: peDeg, toBm: crBm, seat: Math.round(seatE), notch: Math.round(seatE * Math.sin(pe)), qty: 1,
      cuts: [`Plumb cut against the end of the ridge: ${peDeg}° off square.`, `Birdsmouth: plumb line ${crBm}mm along the top edge from the ridge cut; seat ${Math.round(seatE)}mm, ${Math.round(seatE * Math.sin(pe))}mm deep.`, ohE > 0 ? `Plumb cut at the foot: ${peDeg}° off square, ${Math.round(ohE / ce)}mm beyond the birdsmouth.` : 'No overhang.'] })

    // the hips: plate corner to the corner of the ridge board
    const dh = Math.hypot(e, r), ph = Math.atan(rise / dh), ch = Math.cos(ph), phDeg = r1(deg(ph))
    const tail = Math.hypot(ohE, oh)
    const cutSide = deg(Math.atan((r / e) / ch)), cutEnd = deg(Math.atan((e / r) / ch))
    const dropS = (th / 2) * (e / dh) * ts, dropE = (th / 2) * (r / dh) * te
    const drop = Math.max(dropS, dropE)
    const hLen = Math.round((dh + tail) / ch), hBm = Math.round(dh / ch)
    const hipUp = h - drop
    pieces.push({ kind: 'H', name: 'Hip rafter', section: sec(hip), lengthMm: hLen, orderMm: Math.ceil(hLen + Dh * Math.tan(ph) + th + trim), pitchDeg: phDeg, toBm: hBm, sideCut: r1(cutSide), qty: 2,
      cuts: [
        `Plumb cut ${phDeg}° off square. At the head a double side cut across the top edge: ${r1(cutSide)}° off square on the side-wall side${Math.abs(cutSide - cutEnd) > 0.1 ? `, ${r1(cutEnd)}° on the hipped-end side` : ' and the same on the hipped-end side'}.`,
        `Length is to the corner of the ridge board: shorten it on the job for how the crown and first common rafters meet there.`,
        `Birdsmouth over the corner of the plate, plumb line ${hBm}mm along the top edge from the head. Set the hip so its top edge is ${Math.round(hipUp)}mm above the plate at the corner (plumb): that is ${Math.round(drop)}mm lower than the common rafters, so its edges line up with them${Math.abs(dropS - dropE) > 1.5 ? ' (the two edges want different drops: back the hip, or pack the lower side)' : ''}. The plumb cut of the birdsmouth is about ${Math.max(0, Math.round(Dh / ch - hipUp))}mm high.`,
        tail > 0 ? `Tail: ${Math.round(tail / ch)}mm beyond the birdsmouth, cut to the two fascia lines.` : 'No overhang.',
      ] })

    // side jacks: on the two sides, from the first common back toward the corner. `at` is the distance from the corner along the side plate
    const sideCutJ = Math.atan((r / e) / cs), sideJackAt: number[] = []
    const dedS = (th / 2) * dh / e
    for (let k = 1; ; k++) {
      const x = e - k * C
      const run = (x * r) / e - dedS
      if (x < MIN_JACK_RUN_MM || run < MIN_JACK_RUN_MM) break
      const lp = (w / 2) * Math.tan(sideCutJ)
      sideJackAt.push(Math.round(x))
      pieces.push({ kind: 'SJ', name: 'Jack rafter, side', section: sec(rafter), lengthMm: Math.round((run + oh) / cs + lp), orderMm: Math.ceil((run + oh) / cs + lp + D * ts + trim), pitchDeg: psDeg, toBm: Math.round(run / cs + lp), seat: Math.round(seatS), notch: Math.round(seatS * Math.sin(ps)), sideCut: r1(deg(sideCutJ)), at: Math.round(x), qty: 2,
        cuts: [`${Math.round(x)}mm from the corner along the side plate. Plumb cut ${psDeg}° with a side cut of ${r1(deg(sideCutJ))}° off square across the top edge, against the hip. Length is to the long point. Birdsmouth and foot as the common rafters.`] })
    }
    // end jacks: on the hipped end, each side of the crown. `at` is the distance from the corner along the end plate
    const endCutJ = Math.atan((e / r) / ce), endJackAt: number[] = []
    const dedE = (th / 2) * dh / r
    for (let k = 1; ; k++) {
      const y = A - k * C
      const run = (Math.min(y, r) * e) / r - dedE
      if (y < MIN_JACK_RUN_MM || run < MIN_JACK_RUN_MM) break
      const lp = (w / 2) * Math.tan(endCutJ)
      endJackAt.push(Math.round(y))
      pieces.push({ kind: 'EJ', name: 'Jack rafter, hipped end', section: sec(rafter), lengthMm: Math.round((run + ohE) / ce + lp), orderMm: Math.ceil((run + ohE) / ce + lp + D * te + trim), pitchDeg: peDeg, toBm: Math.round(run / ce + lp), seat: Math.round(seatE), notch: Math.round(seatE * Math.sin(pe)), sideCut: r1(deg(endCutJ)), at: Math.round(y), qty: 2,
        cuts: [`${Math.round(y)}mm from the corner along the end plate. Plumb cut ${peDeg}° with a side cut of ${r1(deg(endCutJ))}° off square across the top edge, against the hip. Length is to the long point. Birdsmouth and foot as the crown rafter.`] })
    }
    ends.push({ end, endRunMm: Math.round(e), pitchDeg: peDeg, hipPitchDeg: phDeg, hipPlanMm: Math.round(dh), overhangMm: Math.round(ohE), seatMm: Math.round(seatE), dropMm: Math.round(drop), sideJackAt, endJackAt })
  }
  hipEnd('A', eA)
  if (input.hipB) hipEnd('B', eB)

  // group like pieces (two equal hipped ends give the same hips and jacks twice) and mark them
  const members: CutMember[] = []
  const count: Record<string, number> = {}
  const groups = new Map<string, { m: CutMember; kind: string }>()
  for (const p of pieces) {
    const key = `${p.kind}|${p.lengthMm}|${p.pitchDeg}|${p.seat ?? ''}|${p.sideCut ?? ''}`
    const g = groups.get(key)
    if (g) { g.m.qty += p.qty; continue }
    const m: CutMember = { mark: '', name: p.name, section: p.section, qty: p.qty, lengthMm: p.lengthMm, orderMm: p.orderMm, pitchDeg: p.pitchDeg, toBirdsmouthMm: p.toBm, seatMm: p.seat, notchMm: p.notch, sideCutDeg: p.sideCut, cuts: p.cuts }
    groups.set(key, { m, kind: p.kind })
  }
  for (const { m, kind } of groups.values()) { count[kind] = (count[kind] ?? 0) + 1; m.mark = `${kind}${count[kind]}`; members.push(m) }
  const notchMax = Math.round(seatS * Math.sin(ps))
  if (notchMax > D / 3 + 0.5) warnings.push(`The birdsmouth is ${notchMax}mm deep, more than a third of the ${D}mm rafter. Use a shorter seat.`)
  if (deg(ps) < 15) warnings.push(`A pitch of ${psDeg}° is low for most tiles and slates: check the covering's lowest pitch.`)

  const stock = (input.stockMm && input.stockMm.length ? input.stockMm : TIMBER_STOCK_MM).slice().sort((x, y) => x - y)
  const longest = stock[stock.length - 1]
  if (input.ridge) {
    const parts = Math.ceil((ridgeLen + trim) / longest), each = Math.ceil(ridgeLen / parts)
    members.push({ mark: 'RB', name: parts > 1 ? `Ridge board, in ${parts} lengths joined over a rafter pair` : 'Ridge board', section: sec(input.ridge), qty: parts, lengthMm: each, orderMm: each + trim, cuts: ['Square cut both ends.'] })
  }
  if (input.ceilingJoist) {
    members.push({ mark: 'CJ1', name: 'Ceiling joist (at the common rafters)', section: sec(input.ceilingJoist), qty: commonsAt.length, lengthMm: Math.round(2 * A), orderMm: Math.round(2 * A) + trim,
      cuts: ['Outside of plate to outside of plate. Cut the top corner of each end to the pitch so it sits below the rafter. The joists under the hipped ends are set out on the job.'] })
  }
  const order = timberOrder(members, stock, warnings)
  const extra = [
    { label: 'Ridge board', value: `${Math.round(ridgeLen)}mm long` },
    ...ends.map(e => ({ label: `Hip at end ${e.end}`, value: `${e.hipPitchDeg}° (${e.hipPlanMm}mm on plan)${e.pitchDeg !== psDeg ? `, end face ${e.pitchDeg}°` : ''}` })),
  ]
  return { pitch1Deg: psDeg, pitch2Deg: psDeg, ridgeHeightMm: Math.round(H), extra, members, order, warnings, ridgeLengthMm: Math.round(ridgeLen), commonsAt, ends }
}
