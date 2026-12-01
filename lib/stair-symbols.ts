// The staircases of the Take-off symbol library: straight, quarter turn (landing or winders), half turn (landing or winders) and spiral. One piece of geometry (every step as a shape on the floor with the height of its
// top, the line you walk up and the open sides that get a handrail) draws both the plan symbol (here) and the wall view (lib/wall-elevation-art.ts), so the two always agree. Drawing only: nothing here is priced.
// Pure. Millimetres, with the middle of the stair's box at 0,0, x to the right and y towards the front (the BACK, which goes against a wall, is at the top, -y). A straight stair runs left to right along that wall.

import type { SymShape, PlumbSymbol } from './plumb-symbols'

export type StairRail = 'spindles' | 'glass' | 'rods' | 'none'
export const STAIR_RAILS: { id: StairRail; label: string }[] = [
  { id: 'spindles', label: 'Timber spindles' }, { id: 'glass', label: 'Glass panels' }, { id: 'rods', label: 'Metal rods' }, { id: 'none', label: 'No handrail' },
]
export interface StairOpts {
  /** the width of a flight, mm (a straight stair's is the depth of its box) */
  flightMm: number
  /** how many steps up (risers) */
  risers: number
  /** floor to floor, mm */
  riseMm: number
  rail: StairRail
  /** open treads (a floating look) instead of solid to the floor */
  open: boolean
  /** the way up goes the other way */
  down: boolean
}
export const STAIR_DEFAULTS: StairOpts = { flightMm: 860, risers: 13, riseMm: 2600, rail: 'spindles', open: false, down: false }
export const MIN_RISERS = 3, MAX_RISERS = 24
export const isStair = (typeId: string) => typeId.startsWith('st-')

const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d)

/** what was chosen for a stair, made safe, with the usual for anything not chosen */
export function stairOpts(set?: Partial<StairOpts>): StairOpts {
  return {
    flightMm: num(set?.flightMm, STAIR_DEFAULTS.flightMm, 400, 2000),
    risers: num(set?.risers, STAIR_DEFAULTS.risers, MIN_RISERS, MAX_RISERS),
    riseMm: num(set?.riseMm, STAIR_DEFAULTS.riseMm, 400, 6000),
    rail: STAIR_RAILS.some(r => r.id === set?.rail) ? (set!.rail as StairRail) : STAIR_DEFAULTS.rail,
    open: set?.open === true,
    down: set?.down === true,
  }
}

export interface Pt { x: number; y: number }
export interface StairStep { poly: Pt[]; /** the height of its top, mm */ z: number; corner?: 'landing' | 'winder' }
export interface RailPoint { x: number; y: number; /** the height of the step line there, mm: the handrail is 900 above it */ z: number }
export interface StairGeometry {
  steps: StairStep[]
  /** the line you walk, from the foot to the head */
  walk: Pt[]
  /** the open sides that get a handrail, each a run of points */
  rails: RailPoint[][]
  /** the going of a straight tread, mm, and the rise of one step */
  goingMm: number
  riserMm: number
  /** a spiral's centre post */
  pole?: { x: number; y: number; r: number }
}

const box = (x1: number, y1: number, x2: number, y2: number): Pt[] => [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }]

export function stairGeometry(typeId: string, widthMm: number, depthMm: number, set?: Partial<StairOpts>): StairGeometry {
  const o = stairOpts(set)
  const W = Math.max(100, widthMm), D = Math.max(100, depthMm)
  const x0 = -W / 2, x1 = W / 2, y0 = -D / 2, y1 = D / 2
  const r = o.riseMm / o.risers, treads = o.risers - 1
  const steps: StairStep[] = []
  const add = (poly: Pt[], corner?: StairStep['corner']) => steps.push({ poly, z: (steps.length + 1) * r, ...(corner ? { corner } : {}) })
  let walk: Pt[] = [], rails: RailPoint[][] = [], goingMm = 0
  let pole: StairGeometry['pole']

  if (typeId === 'st-spiral') {
    const R = Math.min(W, D) / 2, post = Math.min(70, R * 0.2)
    const turn = (Math.PI * 2) / (treads + 1)   // the last gap is where you step off
    const at = (a: number, rad: number): Pt => ({ x: Math.cos(a) * rad, y: Math.sin(a) * rad })
    const start = Math.PI / 2   // the foot is at the front
    for (let i = 0; i < treads; i++) {
      const a = start + i * turn, b = a + turn
      add([at(a, post), at(a, R), at((a + b) / 2, R), at(b, R), at(b, post)])
    }
    walk = Array.from({ length: treads * 2 + 1 }, (_, k) => at(start + (k * turn) / 2, R * 0.66))
    rails = [Array.from({ length: treads + 1 }, (_, i) => ({ ...at(start + i * turn, R * 0.97), z: (i + 1) * r }))]
    goingMm = turn * R * 0.66
    pole = { x: 0, y: 0, r: post }
  } else if (typeId === 'st-quarter' || typeId === 'st-quarter-winder') {
    const fw = Math.max(50, Math.min(o.flightMm, W - 50, D - 50))
    const winder = typeId === 'st-quarter-winder'
    const nC = Math.min(winder ? 3 : 1, treads)
    const LA = W - fw, LB = D - fw, rest = treads - nC
    const nA = Math.round((rest * LA) / (LA + LB)), nB = rest - nA
    const cx = x1 - fw, cy = y0 + fw   // the inside corner
    for (let i = 0; i < nA; i++) add(box(x0 + (i * LA) / nA, y0, x0 + ((i + 1) * LA) / nA, cy))
    if (nC === 3) {
      const k = Math.tan(Math.PI / 6) * fw
      add([{ x: cx, y: cy }, { x: cx, y: y0 }, { x: cx + k, y: y0 }], 'winder')
      add([{ x: cx, y: cy }, { x: cx + k, y: y0 }, { x: x1, y: y0 }, { x: x1, y: cy - k }], 'winder')
      add([{ x: cx, y: cy }, { x: x1, y: cy - k }, { x: x1, y: cy }], 'winder')
    } else if (nC > 0) add(box(cx, y0, x1, cy), 'landing')
    for (let j = 0; j < nB; j++) add(box(cx, cy + (j * LB) / nB, x1, cy + ((j + 1) * LB) / nB))
    walk = [{ x: x0, y: y0 + fw / 2 }, { x: x1 - fw / 2, y: y0 + fw / 2 }, { x: x1 - fw / 2, y: y1 }]
    rails = [[{ x: x0, y: cy, z: r }, { x: cx, y: cy, z: (nA + 1) * r }, { x: cx, y: y1, z: o.riseMm }]]
    goingMm = (LA + LB) / Math.max(1, rest)
  } else if (typeId === 'st-half' || typeId === 'st-half-winder') {
    const fw = Math.max(50, Math.min(o.flightMm, W - 50, D / 2))
    const winder = typeId === 'st-half-winder'
    const nC = Math.min(winder ? 6 : 1, treads)
    const L = W - fw, rest = treads - nC
    const nA = Math.ceil(rest / 2), nB = rest - nA
    const cx = x1 - fw
    for (let i = 0; i < nA; i++) add(box(x0 + (i * L) / nA, y1 - fw, x0 + ((i + 1) * L) / nA, y1))
    if (nC === 6) {
      // six winders fanning round the point between the two flights, from the front round to the back
      const half = D / 2
      const hit = (a: number): Pt => { const c = Math.cos(a), s = Math.sin(a); const t = Math.min(c > 1e-9 ? fw / c : Infinity, Math.abs(s) > 1e-9 ? half / Math.abs(s) : Infinity); return { x: cx + c * t, y: s * t } }
      const bend = Math.atan2(half, fw)
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 2 - (k * Math.PI) / 6, b = a - Math.PI / 6
        const poly: Pt[] = [{ x: cx, y: 0 }, hit(a)]
        if (a > bend && b < bend) poly.push({ x: x1, y: half })
        if (a > -bend && b < -bend) poly.push({ x: x1, y: -half })
        poly.push(hit(b))
        add(poly, 'winder')
      }
    } else if (nC > 0) add(box(cx, y0, x1, y1), 'landing')
    for (let j = 0; j < nB; j++) add(box(cx - ((j + 1) * L) / nB, y0, cx - (j * L) / nB, y0 + fw))
    walk = [{ x: x0, y: y1 - fw / 2 }, { x: x1 - fw / 2, y: y1 - fw / 2 }, { x: x1 - fw / 2, y: y0 + fw / 2 }, { x: x0, y: y0 + fw / 2 }]
    const after = (nA + nC) * r
    rails = [
      [{ x: x0, y: y1, z: r }, { x: cx, y: y1, z: (nA + 1) * r }],
      [{ x: cx, y: y0 + fw, z: after }, { x: x0, y: y0 + fw, z: o.riseMm }],
    ]
    goingMm = L / Math.max(1, Math.max(nA, nB))
  } else {
    // straight: foot on the left, head on the right
    const g = W / Math.max(1, treads)
    for (let i = 0; i < treads; i++) add(box(x0 + i * g, y0, x0 + (i + 1) * g, y1))
    walk = [{ x: x0, y: 0 }, { x: x1, y: 0 }]
    rails = [[{ x: x0, y: y1, z: r }, { x: x1, y: y1, z: o.riseMm }]]
    goingMm = g
  }

  if (o.down) {
    for (const s of steps) s.z = o.riseMm - s.z
    walk = [...walk].reverse()
    rails = rails.map(run => run.map(p => ({ ...p, z: o.riseMm + r - p.z })))
  }
  return { steps, walk, rails: o.rail === 'none' ? [] : rails, goingMm, riserMm: r, ...(pole ? { pole } : {}) }
}

/** is a point inside a shape */
const within = (x: number, y: number, poly: Pt[]) => poly.reduce((hit, a, i) => { const b = poly[(i + poly.length - 1) % poly.length]; return (a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x ? !hit : hit }, false)

/** the top of the step a point of the handrail stands over, so spindles and posts reach down to it */
export function treadUnder(g: StairGeometry, x: number, y: number, z: number): number {
  let best = -1
  for (const [dx, dy] of [[6, 6], [-6, 6], [6, -6], [-6, -6]]) for (const s of g.steps) if (s.z <= z + g.riserMm * 0.05 && s.z > best && within(x + dx, y + dy, s.poly)) best = s.z
  return best < 0 ? Math.max(0, z - g.riserMm) : best
}

/** The plan symbol, in units of 10mm: the treads, the winders or landing, an arrow up the stair from a dot at its foot, the handrail side and its posts */
export function stairShapes(typeId: string, widthMm: number, depthMm: number, set?: Partial<StairOpts>): PlumbSymbol {
  const g = stairGeometry(typeId, widthMm, depthMm, set)
  const n = (v: number) => +(v / 10).toFixed(2)
  const poly = (pts: Pt[]) => 'M' + pts.map(p => `${n(p.x)} ${n(p.y)}`).join('L') + 'Z'
  const line = (pts: Pt[]) => 'M' + pts.map(p => `${n(p.x)} ${n(p.y)}`).join('L')
  const shapes: SymShape[] = g.steps.map(s => ({ k: 'path', d: poly(s.poly), role: s.corner === 'landing' ? 'inner' : 'body' }))
  // the arrow: from just inside the foot to just inside the head
  const w = g.walk
  if (w.length >= 2) {
    const toward = (a: Pt, b: Pt, by: number): Pt => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; const t = Math.min(by, l * 0.8) / l; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t } }
    const start = toward(w[0], w[1], 90), end = toward(w[w.length - 1], w[w.length - 2], 60)
    const before = w[w.length - 2]
    const l = Math.hypot(end.x - before.x, end.y - before.y) || 1
    const u = { x: (end.x - before.x) / l, y: (end.y - before.y) / l }
    const size = Math.max(40, Math.min(120, Math.min(widthMm, depthMm) * 0.12))
    shapes.push({ k: 'path', d: line([start, ...w.slice(1, -1), end]), role: 'line' })
    shapes.push({ k: 'path', d: line([{ x: end.x - u.x * size - u.y * size * 0.6, y: end.y - u.y * size + u.x * size * 0.6 }, end, { x: end.x - u.x * size + u.y * size * 0.6, y: end.y - u.y * size - u.x * size * 0.6 }]), role: 'line' })
    shapes.push({ k: 'circle', cx: n(start.x), cy: n(start.y), r: n(size * 0.35), role: 'inner' })
  }
  for (const run of g.rails) {
    shapes.push({ k: 'path', d: line(run), role: 'line' })
    if (typeId !== 'st-spiral') for (const p of [run[0], run[run.length - 1]]) shapes.push({ k: 'rect', x: n(p.x - 45), y: n(p.y - 45), w: 9, h: 9, role: 'inner' })
  }
  if (g.pole) shapes.push({ k: 'circle', cx: n(g.pole.x), cy: n(g.pole.y), r: n(g.pole.r), role: 'inner' })
  return { w: widthMm / 10, h: depthMm / 10, shapes }
}
