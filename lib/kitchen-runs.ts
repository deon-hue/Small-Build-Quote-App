// A kitchen drawn on a Take-off plan: a base run and a wall run drawn as lines along the walls, and the tall units, sink, hob, oven and other appliances clicked into place. From them the counts the Kitchen
// Installation calculator needs are worked out (units, corner units, worktop length and joints, cut-outs, plinth, cornice, appliances) and handed to it; each count follows the plan until typed over there.
// They are ESTIMATES from the lengths (a run is filled with 600mm units), to be checked against the kitchen design. Pure apart from the calculator's own tables and the offset maths, so it can be tested on its own.

import { newKitchen, UNIT_KINDS, APPLIANCES, type KitchenFit, type KitchenPlanValues } from './kitchen-fit-units'
import { offsetPolyline } from './wall-drawing'

export type Pt = { x: number; y: number }
export type KitchenRunType = 'base' | 'wall'
export type KitchenItemKind = 'tall' | 'sink' | 'hob' | 'oven' | 'dishwasher' | 'washer' | 'fridge' | 'hood'

export interface KitchenRef { id: string; name: string }
export interface KitchenRun { id: string; kitchenId: string; type: KitchenRunType; points: Pt[]; /** the units are drawn on the other side of the line */ flip?: boolean; sheetId?: string; levelId?: string }
export interface KitchenPoint { id: string; kitchenId: string; kind: KitchenItemKind; x: number; y: number; sheetId?: string; levelId?: string }
export interface PlanKitchen extends KitchenPlanValues { id: string }

export const RUN_DEPTH_MM: Record<KitchenRunType, number> = { base: 600, wall: 350 }
export const RUN_LABEL: Record<KitchenRunType, string> = { base: 'Base run', wall: 'Wall run' }
export const KITCHEN_ITEMS: { id: KitchenItemKind; label: string; short: string; widthMm: number; depthMm: number }[] = [
  { id: 'tall', label: 'Tall unit', short: 'TALL', widthMm: 600, depthMm: 600 },
  { id: 'sink', label: 'Sink', short: 'SINK', widthMm: 600, depthMm: 500 },
  { id: 'hob', label: 'Hob', short: 'HOB', widthMm: 600, depthMm: 500 },
  { id: 'oven', label: 'Oven', short: 'OVEN', widthMm: 560, depthMm: 500 },
  { id: 'dishwasher', label: 'Dishwasher', short: 'DW', widthMm: 580, depthMm: 550 },
  { id: 'washer', label: 'Washing machine', short: 'WM', widthMm: 580, depthMm: 550 },
  { id: 'fridge', label: 'Fridge or freezer', short: 'FF', widthMm: 580, depthMm: 550 },
  { id: 'hood', label: 'Extractor hood', short: 'HOOD', widthMm: 600, depthMm: 350 },
]
export const KITCHEN_ITEM_BY_ID = Object.fromEntries(KITCHEN_ITEMS.map(k => [k.id, k])) as Record<KitchenItemKind, (typeof KITCHEN_ITEMS)[number]>

/** a unit fills this much of a run */
export const UNIT_WIDTH_M = 0.6
/** a corner base unit takes this much of the line (a metre along one leg and the first half metre or so of the other) */
export const CORNER_BASE_M = 1.5
/** a corner wall unit takes this much */
export const CORNER_WALL_M = 1.2
/** an appliance placed this close to a tall unit is inside it, and takes no room of its own */
export const IN_TALL_M = 0.35
/** an item this close to a run's line is part of that run */
export const ON_RUN_M = 0.8
/** how far past the end of a run an item's middle can be and still count as on it */
export const PAST_END_M = 0.15
/** two separate runs whose ends are this close, at an angle, make a corner */
const CORNER_END_M = 0.35
/** appliances that stand between the base units, so no unit goes there */
const GAP_KINDS: KitchenItemKind[] = ['dishwasher', 'washer', 'fridge']

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const tidy = (points: Pt[], tolPx: number): Pt[] => {
  const out: Pt[] = []
  for (const p of points) if (out.length === 0 || dist(p, out[out.length - 1]) > tolPx) out.push(p)
  return out
}
export const pathLengthPx = (points: Pt[]): number => points.reduce((s, p, i) => (i ? s + dist(p, points[i - 1]) : 0), 0)

/** the nearest place on a line to a point, and how far it is */
export function nearestOnPath(p: Pt, points: Pt[]): { x: number; y: number; d: number; seg: number } | null {
  let best: { x: number; y: number; d: number; seg: number } | null = null
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1]
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
    const x = a.x + t * dx, y = a.y + t * dy, d = Math.hypot(p.x - x, p.y - y)
    if (!best || d < best.d) best = { x, y, d, seg: i }
  }
  return best
}

/** how far a point is from a run it stands BESIDE, m, or null: within reach of the line and not past either end of it (a unit beyond the end of a run takes nothing from it) */
export function beside(p: Pt, points: Pt[], mpp: number): number | null {
  let best: number | null = null
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1]
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy)
    if (!(l > 0)) continue
    const along = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l
    const off = (Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / l) * mpp
    if (along * mpp < -PAST_END_M || (along - l) * mpp > PAST_END_M || off > ON_RUN_M) continue
    if (best === null || off < best) best = off
  }
  return best
}

/** how sharply two directions turn, degrees (0 = straight on) */
const turnDeg = (a: Pt, b: Pt): number => {
  const la = Math.hypot(a.x, a.y), lb = Math.hypot(b.x, b.y)
  if (!(la > 0) || !(lb > 0)) return 0
  return (Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y) / (la * lb)))) * 180) / Math.PI
}
const isCorner = (deg: number) => deg >= 45 && deg <= 135

/** the corners along one drawn line (a bend of roughly a right angle) */
export function bendCount(points: Pt[], mpp: number): number {
  const p = tidy(points, 0.05 / mpp)
  let n = 0
  for (let i = 1; i + 1 < p.length; i++) if (isCorner(turnDeg({ x: p[i].x - p[i - 1].x, y: p[i].y - p[i - 1].y }, { x: p[i + 1].x - p[i].x, y: p[i + 1].y - p[i].y }))) n++
  return n
}

const sameView = (a: { sheetId?: string; levelId?: string }, b: { sheetId?: string; levelId?: string }) => (a.sheetId ?? '') === (b.sheetId ?? '') && (a.levelId ?? '') === (b.levelId ?? '')

/** how many corners each run carries: its own bends, plus one where its end meets the end of another run of the same kind at an angle (a corner drawn as two lines) */
export function cornersByRun(runs: KitchenRun[], mpp: number): number[] {
  const out = runs.map(r => bendCount(r.points, mpp))
  const used = new Set<string>()
  // an end of a run, with the direction the line leaves it by
  const ends = (r: KitchenRun) => {
    const p = tidy(r.points, 0.05 / mpp)
    if (p.length < 2) return []
    return [{ k: 0, at: p[0], into: { x: p[1].x - p[0].x, y: p[1].y - p[0].y } }, { k: 1, at: p[p.length - 1], into: { x: p[p.length - 2].x - p[p.length - 1].x, y: p[p.length - 2].y - p[p.length - 1].y } }]
  }
  for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) {
    if (runs[i].type !== runs[j].type || !sameView(runs[i], runs[j])) continue
    for (const a of ends(runs[i])) for (const b of ends(runs[j])) {
      const ka = runs[i].id + ':' + a.k, kb = runs[j].id + ':' + b.k
      if (used.has(ka) || used.has(kb) || dist(a.at, b.at) * mpp > CORNER_END_M || !isCorner(turnDeg(a.into, b.into))) continue
      used.add(ka); used.add(kb); out[i]++
    }
  }
  return out
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** What each kitchen on the plan comes to, as the calculator is fed it. A kitchen with nothing drawn or placed is left out. `mppFor` gives the scale of a sheet (every sheet has its own). */
export function planKitchens(kitchens: KitchenRef[], runs: KitchenRun[], points: KitchenPoint[], mppFor: (sheetId?: string) => number): PlanKitchen[] {
  const out: PlanKitchen[] = []
  for (const k of kitchens) {
    const mine = runs.filter(r => r.kitchenId === k.id && r.points.length >= 2)
    const items = points.filter(p => p.kitchenId === k.id)
    if (mine.length === 0 && items.length === 0) continue
    const talls = items.filter(p => p.kind === 'tall')
    const inTall = (p: KitchenPoint) => p.kind !== 'tall' && talls.some(t => sameView(t, p) && dist(t, p) * mppFor(p.sheetId) <= IN_TALL_M)
    // which run of a kind an item stands on: the nearest one within reach, on its own sheet and level
    const runOf = (p: KitchenPoint, type: KitchenRunType): number => {
      let best = -1, bd = Infinity
      mine.forEach((r, i) => {
        if (r.type !== type || !sameView(r, p)) return
        const d = beside(p, r.points, mppFor(r.sheetId))
        if (d !== null && d < bd) { bd = d; best = i }
      })
      return best
    }
    const taken = mine.map(() => 0)   // 600mm spaces on each run that a unit does not go in
    for (const p of items) {
      if (inTall(p)) continue
      if (p.kind === 'tall' || GAP_KINDS.includes(p.kind)) { const i = runOf(p, 'base'); if (i >= 0) taken[i]++ }
      if (p.kind === 'tall' || p.kind === 'hood') { const i = runOf(p, 'wall'); if (i >= 0) taken[i]++ }
    }
    const tallOnBase = mine.map(() => 0)
    for (const t of talls) { const i = runOf(t, 'base'); if (i >= 0) tallOnBase[i]++ }
    // corners are found sheet by sheet (the distances depend on the sheet's scale)
    const corners = mine.map(() => 0)
    for (const sheetId of new Set(mine.map(r => r.sheetId ?? ''))) {
      const ix = mine.map((_, i) => i).filter(i => (mine[i].sheetId ?? '') === sheetId)
      cornersByRun(ix.map(i => mine[i]), mppFor(sheetId || undefined)).forEach((n, j) => { corners[ix[j]] = n })
    }
    let base = 0, wall = 0, cornerBase = 0, cornerWall = 0, worktop = 0, baseLen = 0, wallLen = 0
    mine.forEach((r, i) => {
      const len = pathLengthPx(r.points) * mppFor(r.sheetId)
      const isBase = r.type === 'base'
      // a unit is counted only when it nearly fits (within about 120mm): what is left over is a filler
      const units = Math.max(0, Math.floor((len - corners[i] * (isBase ? CORNER_BASE_M : CORNER_WALL_M) - taken[i] * UNIT_WIDTH_M) / UNIT_WIDTH_M + 0.2))
      if (isBase) { base += units; cornerBase += corners[i]; baseLen += len; worktop += Math.max(0, len - tallOnBase[i] * UNIT_WIDTH_M) }
      else { wall += units; cornerWall += corners[i]; wallLen += len }
    })
    const count = (kind: KitchenItemKind) => items.filter(p => p.kind === kind).length
    const hasBase = mine.some(r => r.type === 'base')
    out.push({
      id: k.id, name: k.name.trim() || 'Kitchen',
      units: { base, wall, tall: talls.length, cornerBase, cornerWall },
      worktopLm: round1(worktop), worktopJoints: cornerBase, cutouts: count('sink') + count('hob'),
      plinthLm: hasBase ? round1(Math.max(0, baseLen - cornerBase * UNIT_WIDTH_M)) : null,
      corniceLm: round1(wallLen),
      appliances: { fridge: count('fridge'), dishwasher: count('dishwasher'), washer: count('washer'), oven: count('oven'), hob: count('hob'), hood: count('hood'), other: 0 },
      sinkFit: count('sink') > 0,
    })
  }
  return out
}

const valuesOf = (p: PlanKitchen): KitchenPlanValues => ({
  name: p.name, units: { ...p.units }, worktopLm: p.worktopLm, worktopJoints: p.worktopJoints, cutouts: p.cutouts, plinthLm: p.plinthLm, corniceLm: p.corniceLm, appliances: { ...p.appliances }, sinkFit: p.sinkFit,
})

/** The calculator's kitchens brought in step with the plan. A kitchen made from the plan (`planId`) follows it value by value until a value is typed over in the calculator, and goes when it is no longer on the
 *  plan; a kitchen on the plan with none gets one (the units and the worktop start as supplied by the client, as any new kitchen does); a kitchen typed in the calculator is never touched. */
export function mergePlanKitchens(list: KitchenFit[], plan: PlanKitchen[]): KitchenFit[] {
  const byId = new Map(plan.map(p => [p.id, p]))
  const seen = new Set<string>()
  const out: KitchenFit[] = []
  for (const k of list) {
    if (!k.planId) { out.push(k); continue }
    const p = byId.get(k.planId)
    if (!p || seen.has(p.id)) continue
    seen.add(p.id)
    const now = valuesOf(p), was = k.fromPlan
    // typed over = no longer what the plan last gave: it is kept
    const pick = <T,>(cur: T, before: T | undefined, next: T): T => (was && cur !== before ? cur : next)
    const units = { ...k.units }
    for (const u of UNIT_KINDS) units[u.id] = pick(k.units[u.id], was?.units[u.id], now.units[u.id])
    const appliances = { ...k.appliances }
    for (const a of APPLIANCES) appliances[a.id] = pick(k.appliances[a.id], was?.appliances[a.id], now.appliances[a.id])
    out.push({
      ...k, units, appliances, fromPlan: now,
      name: pick(k.name, was?.name, now.name), worktopLm: pick(k.worktopLm, was?.worktopLm, now.worktopLm), worktopJoints: pick(k.worktopJoints, was?.worktopJoints, now.worktopJoints),
      cutouts: pick(k.cutouts, was?.cutouts, now.cutouts), plinthLm: pick(k.plinthLm, was?.plinthLm, now.plinthLm), corniceLm: pick(k.corniceLm, was?.corniceLm, now.corniceLm), sinkFit: pick(k.sinkFit, was?.sinkFit, now.sinkFit),
    })
  }
  for (const p of plan) {
    if (seen.has(p.id)) continue
    const now = valuesOf(p)
    out.push({ ...newKitchen('kp-' + p.id, p.name, 'empty'), ...valuesOf(p), planId: p.id, fromPlan: now })
  }
  return out
}

// ── Drawing ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Which side of its line a run's units stand on (+1 = right of the way it was drawn): the inside of its bends; for a straight run, away from the nearest wall. */
export function runSide(points: Pt[], depthPx: number, wallSides: [Pt, Pt][]): 1 | -1 {
  let turn = 0, longest = -1, li = 0
  for (let i = 0; i + 1 < points.length; i++) {
    const dx = points[i + 1].x - points[i].x, dy = points[i + 1].y - points[i].y, l = Math.hypot(dx, dy)
    if (l > longest) { longest = l; li = i }
    if (i > 0) { const px = points[i].x - points[i - 1].x, py = points[i].y - points[i - 1].y; turn += Math.atan2(px * dy - py * dx, px * dx + py * dy) }
  }
  if (Math.abs(turn) > 0.5) return turn > 0 ? 1 : -1
  if (!(longest > 0) || wallSides.length === 0) return 1
  const a = points[li], b = points[li + 1]
  const nx = -(b.y - a.y) / longest, ny = (b.x - a.x) / longest
  const clearance = (side: number) => {
    // three places along the side, so a wall crossing the end of the run does not decide it
    let sum = 0
    for (const t of [0.25, 0.5, 0.75]) {
      const probe = { x: a.x + (b.x - a.x) * t + nx * side * depthPx * 0.5, y: a.y + (b.y - a.y) * t + ny * side * depthPx * 0.5 }
      sum += Math.min(...wallSides.map(([p, q]) => nearestOnPath(probe, [p, q])!.d))
    }
    return sum
  }
  return clearance(-1) > clearance(1) + 1e-6 ? -1 : 1
}

export const sideOfRun = (run: KitchenRun, mpp: number, wallSides: [Pt, Pt][]): 1 | -1 => {
  const s = runSide(run.points, RUN_DEPTH_MM[run.type] / 1000 / mpp, wallSides)
  return run.flip ? (s === 1 ? -1 : 1) : s
}

/** The shape of a run on the plan: its line, its front edge, the band between them, the 600mm unit joints across it and its middle line */
export function runShape(run: KitchenRun, mpp: number, wallSides: [Pt, Pt][]) {
  const line = tidy(run.points, 0.01 / mpp)
  if (line.length < 2 || !(mpp > 0)) return null
  const depth = RUN_DEPTH_MM[run.type] / 1000 / mpp
  const side = sideOfRun(run, mpp, wallSides)
  const front = offsetPolyline(line, side * depth, false)
  const centre = offsetPolyline(line, (side * depth) / 2, false)
  const joints: [Pt, Pt][] = []
  const step = UNIT_WIDTH_M / mpp
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], l = dist(a, b)
    if (!(l > 0)) continue
    const ux = (b.x - a.x) / l, uy = (b.y - a.y) / l, nx = -uy * side, ny = ux * side
    // a corner takes the first stretch of the next side
    const from = i === 0 ? step : depth + step
    for (let d = from; d < l - step * 0.25; d += step) { const p = { x: a.x + ux * d, y: a.y + uy * d }; joints.push([p, { x: p.x + nx * depth, y: p.y + ny * depth }]) }
  }
  return { line, front, centre, band: [...line, ...front.slice().reverse()], joints, side, depth }
}

/** An item clicked near a run sits in the middle of it: a hood on the wall run, anything else on the base run (whichever there is, if only one is near). Null = no run near, leave it where it was clicked. */
export function snapItemToRun(at: Pt, kind: KitchenItemKind, runs: KitchenRun[], mpp: number, wallSides: [Pt, Pt][]): Pt | null {
  const order: KitchenRunType[] = kind === 'hood' ? ['wall', 'base'] : ['base', 'wall']
  for (const type of order) {
    let best: Pt | null = null, bd = 0.45 / mpp
    for (const r of runs) {
      if (r.type !== type) continue
      const shape = runShape(r, mpp, wallSides)
      const near = shape && nearestOnPath(at, shape.centre)
      if (near && near.d <= bd) { bd = near.d; best = { x: near.x, y: near.y } }
    }
    if (best) return best
  }
  return null
}

/** The way an item faces on the plan, degrees: along the side of the run it stands nearest, 0 when there is none near */
export function itemAngle(at: Pt, runs: KitchenRun[], mpp: number): number {
  let best: { run: KitchenRun; seg: number; d: number } | null = null
  for (const r of runs) { const near = nearestOnPath(at, r.points); if (near && near.d * mpp <= ON_RUN_M && (!best || near.d < best.d)) best = { run: r, seg: near.seg, d: near.d } }
  if (!best) return 0
  const a = best.run.points[best.seg], b = best.run.points[best.seg + 1]
  let deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  if (deg > 90) deg -= 180
  if (deg < -90) deg += 180
  return deg
}

/** What the priced calculator depends on: when this changes after it was saved, the price is out of date (moving something without changing a count does not) */
export const kitchenPricedKey = (plan: PlanKitchen[]): string => JSON.stringify(plan)
