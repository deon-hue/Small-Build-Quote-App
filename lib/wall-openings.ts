// Doors and windows placed ON a drawn wall in Take-off & Draw. An opening is stored as a distance along its wall's drawn line (plan pixels from the wall's first point), a width and height in mm, a kind and (for a door that swings) which
// way it opens, so it keeps its place when the wall is reshaped and moves with the wall. This module is pure (plan pixels in, plan pixels out) so it can be tested: where along a wall a click lands, where an opening sits and how it
// is drawn (the gap in the wall, the jambs, a window's glass lines, a door leaf with its swing arc, bi-fold panels, a sliding door...). The screen only paints the shapes returned here.

import type { OpeningKind, WdSwing, WdMaterial } from './wd-units'

export interface Pt { x: number; y: number }

/** the kind of a structural opening (a wall opening with a steel beam over it, from Structural Frame): drawn as an opening with its beam and posts, priced by the Structural Openings calculator, never given to the Windows & Doors calculators */
export const STRUCTURAL_KIND = 'structural' as const
export type PlacedKind = OpeningKind | typeof STRUCTURAL_KIND

/** A placed door or window (not a structural opening): what the Windows & Doors screens and calculators work with */
export type WdPlacedOpening = PlacedOpening & { kind: OpeningKind }

/** What is chosen for a structural opening when it is placed: the steel beam section ('auto' or a section name), how many beams and posts, what is above it and the connections and fabrications: the Structural Openings calculator follows it until a value is typed over there */
export interface PlacedStruct {
  section?: string
  beams?: number
  posts?: number
  postRole?: 'ends' | 'mid'
  loadAbove?: 'light' | 'floor' | 'heavy'
  connections?: { kind: string; qty: number }[]
  /** a plate welded to the beams to spread the load over the wall (null = none) */
  plate?: { position: 'bottom' | 'top' | 'both'; thicknessMm: number; widthMm: number | null; lengthMm: number | null } | null
}

/** An opening placed on a wall of the drawing */
export interface PlacedOpening {
  id: string
  /** the drawn wall (DrawnElement id) it is in */
  wallId: string
  /** how far along that wall's line its CENTRE is, in plan pixels from the wall's first point */
  distPx: number
  kind: PlacedKind
  widthMm: number
  heightMm: number
  /** which way a door opens (seen from the side you push it open from), used by doors that swing */
  swing: WdSwing
  /** W1, D1, ID1 ... */
  ref: string
  /** the room or wall it is in */
  location?: string
  /** the plan (sheet) the wall is on */
  sheetId?: string
  /** turned over to face the other side of the wall: a bay window projecting inside instead of outside, a bi-fold folding the other way (a door that swings is turned by changing its swing) */
  flipped?: boolean
  /** a drawing only: shown in the wall (the hole stays in it) but not estimated: not given to the Windows & Doors calculator, so not priced */
  notEstimated?: boolean
  /** where the user dragged its name tag to, as a distance from where the tag sits by itself (plan pixels) */
  tagDx?: number
  tagDy?: number
  /** a window's sill height above the floor, mm, as set in the wall view (900 when not set): used by that view only, not by any price */
  sillMm?: number
  /** a structural opening's steel: the beam section, posts and connections chosen for it */
  struct?: PlacedStruct
  /** a window or door's style (a layout from lib/window-styles.ts or lib/door-styles.ts), material, colour (or an internal door's finish) and a window's glazing bars, as picked in the style picker: absent on one placed before the picker existed (it is then plain) */
  style?: string
  material?: WdMaterial
  colour?: string
  bars?: 'none' | 'georgian' | 'astragal'
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

/** The wall's points as a path: a closed outline (a rectangle or polygon wall) comes back to its start */
function legs(points: Pt[], closed: boolean): { a: Pt; b: Pt; len: number; start: number }[] {
  const out: { a: Pt; b: Pt; len: number; start: number }[] = []
  let at = 0
  const n = points.length
  const count = closed ? n : n - 1
  for (let i = 0; i < count; i++) {
    const a = points[i], b = points[(i + 1) % n]
    const len = dist(a, b)
    if (len <= 1e-9) continue
    out.push({ a, b, len, start: at })
    at += len
  }
  return out
}

export function pathLength(points: Pt[], closed: boolean): number {
  const l = legs(points, closed)
  return l.length ? l[l.length - 1].start + l[l.length - 1].len : 0
}

export interface OnPath { dist: number; x: number; y: number; tx: number; ty: number; seg: number; /** how far the asked-for point is from the path */ off: number }

/** The nearest point of the wall's line to a point (a click): how far along it is, the point itself, the direction of the wall there, and how far off the line the click was. */
export function locateOnPath(points: Pt[], closed: boolean, p: Pt): OnPath | null {
  const ls = legs(points, closed)
  let best: OnPath | null = null
  ls.forEach((l, i) => {
    const dx = (l.b.x - l.a.x) / l.len, dy = (l.b.y - l.a.y) / l.len
    const t = Math.max(0, Math.min(l.len, (p.x - l.a.x) * dx + (p.y - l.a.y) * dy))
    const x = l.a.x + dx * t, y = l.a.y + dy * t
    const off = Math.hypot(p.x - x, p.y - y)
    if (!best || off < best.off) best = { dist: l.start + t, x, y, tx: dx, ty: dy, seg: i, off }
  })
  return best
}

/** The point at a distance along the wall's line and the direction of the wall there (a closed wall wraps round; an open wall stops at its ends). */
export function pointAtDist(points: Pt[], closed: boolean, d: number): OnPath | null {
  const ls = legs(points, closed)
  if (ls.length === 0) return null
  const total = ls[ls.length - 1].start + ls[ls.length - 1].len
  const at = closed ? ((d % total) + total) % total : Math.max(0, Math.min(total, d))
  let i = ls.findIndex(l => at <= l.start + l.len + 1e-9)
  if (i < 0) i = ls.length - 1
  const l = ls[i]
  const dx = (l.b.x - l.a.x) / l.len, dy = (l.b.y - l.a.y) / l.len
  const t = Math.max(0, Math.min(l.len, at - l.start))
  return { dist: at, x: l.a.x + dx * t, y: l.a.y + dy * t, tx: dx, ty: dy, seg: i, off: 0 }
}

/** an outside door (not an internal door, not a side panel) */
const isOutsideDoor = (k: string) => k.startsWith('door-') && !k.startsWith('door-int-') && k !== 'door-side-panel'
/** Does an opening of this kind snap flush against that neighbour? A door side panel snaps to an outside door (and an outside door to a side panel): the panel stands beside the door, frame to frame. */
export const snapsBeside = (kind: string, neighbour: string): boolean => (kind === 'door-side-panel' && isOutsideDoor(neighbour)) || (isOutsideDoor(kind) && neighbour === 'door-side-panel')

/**
 * Snaps an opening flush against the door (or door side panel) it is being put beside: when its near edge comes within `reachPx` of the neighbour's edge, on the same straight length of the wall, its centre moves to
 * sit exactly edge to edge with it (on whichever side is nearer). Returns the snapped centre (a distance along the wall, plan pixels), or null when nothing is close enough or the panel would not fit on that length.
 * `neighbours` are the other openings on the SAME wall: their centre, width (mm) and kind. Pure.
 */
export function snapBesideNeighbour(points: Pt[], closed: boolean, neighbours: { distPx: number; widthMm: number; kind: string }[], kind: string, widthMm: number, distPx: number, mpp: number, reachPx: number): number | null {
  if (!(mpp > 0)) return null
  const half = widthMm / (mpp * 1000) / 2
  let best: { d: number; gap: number } | null = null
  for (const n of neighbours) {
    if (!snapsBeside(kind, n.kind)) continue
    const nh = n.widthMm / (mpp * 1000) / 2
    const nSeg = pointAtDist(points, closed, n.distPx)?.seg
    for (const sign of [-1, 1]) {
      const cand = n.distPx + sign * (nh + half)
      const c = clampDist(points, closed, cand, half)
      if (Math.abs(c - cand) > 1e-6) continue                                       // would not fit on that straight length
      if (pointAtDist(points, closed, cand)?.seg !== nSeg) continue                   // on another length of the wall
      const gap = Math.abs(cand - distPx)
      if (gap <= reachPx && (!best || gap < best.gap)) best = { d: cand, gap }
    }
  }
  return best ? best.d : null
}

/** The side panels standing against an outside door: those on the same wall whose edge touches the door's (within about 30mm either way), with how far each sits from the door's centre (plan pixels, negative = before it along the wall). */
export function panelsAttachedTo<T extends { id: string; wallId: string; distPx: number; widthMm: number; kind: string }>(list: T[], doorId: string, mpp: number): { id: string; offsetPx: number; halfPx: number }[] {
  const door = list.find(q => q.id === doorId)
  if (!door || !(mpp > 0) || !isOutsideDoor(door.kind)) return []
  const pxPerMm = 1 / (mpp * 1000)
  const tol = 30 * pxPerMm
  const hd = door.widthMm * pxPerMm / 2
  return list.filter(q => q.id !== doorId && q.wallId === door.wallId && q.kind === 'door-side-panel').flatMap(q => {
    const hp = q.widthMm * pxPerMm / 2
    const off = q.distPx - door.distPx
    return Math.abs(Math.abs(off) - (hd + hp)) <= tol ? [{ id: q.id, offsetPx: off, halfPx: hp }] : []
  })
}

/**
 * Moves an opening to a wall and a distance along it. An OUTSIDE DOOR takes the side panels standing against it along with it (each keeps its place beside the door, on the new wall too), and the door and its panels are
 * kept together on one straight length of the wall; any other opening just moves. `wantedPx` is where the door's centre should go. Pure: returns the new list.
 */
export function moveWithPanels<T extends { id: string; wallId: string; distPx: number; widthMm: number; kind: string }>(list: T[], id: string, wallId: string, points: Pt[], closed: boolean, wantedPx: number, mpp: number): T[] {
  const o = list.find(q => q.id === id)
  if (!o || !(mpp > 0)) return list
  const attached = panelsAttachedTo(list, id, mpp)
  const hd = o.widthMm / (mpp * 1000) / 2
  let lo = -hd, hi = hd
  for (const p of attached) { lo = Math.min(lo, p.offsetPx - p.halfPx); hi = Math.max(hi, p.offsetPx + p.halfPx) }
  const c0 = (lo + hi) / 2
  const centre = clampDist(points, closed, wantedPx + c0, (hi - lo) / 2)
  const door = centre - c0
  const byId = new Map(attached.map(p => [p.id, p.offsetPx]))
  return list.map(q => (q.id === id ? { ...q, wallId, distPx: door } : byId.has(q.id) ? { ...q, wallId, distPx: door + (byId.get(q.id) as number) } : q))
}

/** Keeps an opening's centre where the whole opening stays on ONE straight length of the wall (an opening never wraps a corner). If the length is shorter than the opening it sits in the middle of it. */
export function clampDist(points: Pt[], closed: boolean, d: number, halfPx: number): number {
  const ls = legs(points, closed)
  if (ls.length === 0) return 0
  const total = ls[ls.length - 1].start + ls[ls.length - 1].len
  const at = closed ? ((d % total) + total) % total : Math.max(0, Math.min(total, d))
  let l = ls.find(x => at <= x.start + x.len + 1e-9) ?? ls[ls.length - 1]
  if (l.len <= 2 * halfPx) return l.start + l.len / 2
  return Math.max(l.start + halfPx, Math.min(l.start + l.len - halfPx, at))
}

/** The band of the wall across its line: lo and hi are the two faces as offsets along the normal (to the right of the way the line runs), and `inside` is +1 or -1: which way the inside of the building is. */
export interface WallBand { lo: number; hi: number; inside: 1 | -1 }

export type Prim =
  | { type: 'poly'; pts: Pt[]; style: 'gap' }
  /** a steel post (a square), in plan pixels */
  | { type: 'post'; centre: Pt; size: number; style: 'post' }
  | { type: 'line'; a: Pt; b: Pt; style: 'jamb' | 'frame' | 'glass' | 'leaf' | 'dash' }
  | { type: 'arc'; centre: Pt; r: number; from: Pt; to: Pt; sweep: 0 | 1; style: 'arc' }

export interface OpeningShape {
  /** where the middle of the opening is on the wall's line */
  centre: Pt
  /** the direction of the wall there */
  tangent: Pt
  /** the width of the opening in plan pixels */
  widthPx: number
  prims: Prim[]
  /** where the reference label goes: just clear of the wall on the side the leaf does NOT swing into */
  labelAt: Pt
  /** the four corners of the gap (for picking it with the mouse) */
  gap: Pt[]
  /** the middle of each jamb, on the wall's line: the start end (smaller distance along the wall) and the far end: where the drag handles for resizing go */
  ends: [Pt, Pt]
}

const isLeafDoor = (k: PlacedKind) => k === 'door-front' || k === 'door-back' || k === 'door-composite' || k === 'door-security' || k === 'door-int-single' || k === 'door-int-fire'
const isDoublePair = (k: PlacedKind) => k === 'door-french' || k === 'door-int-double'

/** Does a kind of opening get a swing choice (a door leaf that hinges)? */
export const hasSwing = (k: PlacedKind) => isLeafDoor(k) || isDoublePair(k)

/** How many panels a bi-fold of this width has (about 700mm each, at least two) */
export const bifoldPanels = (widthMm: number) => Math.max(2, Math.round(widthMm / 700))

/**
 * How an opening is drawn. `path` is the wall's line, `band` its two faces, `mpp` the plan's metres per pixel, `labelGapPx` how far clear of the wall the label sits (a screen size divided by the zoom).
 * Returns null if the wall has no length. Coordinates are plan pixels; with `p(a, b)` = the point `a` along the wall and `b` across it from the line.
 */
export function openingShape(path: Pt[], closed: boolean, o: Pick<PlacedOpening, 'distPx' | 'kind' | 'widthMm' | 'swing'> & { flipped?: boolean; /** a structural opening's steel: how many beams, and how many posts and where */ beams?: number; posts?: number; postRole?: 'ends' | 'mid'; /** where the dividing bars of a window fall across its width, as fractions (0 to 1, ends left out): drawn as bars across the frame */ mullions?: number[]; /** how many panels a bi-fold door folds into (the style picked; otherwise about 700mm each) */ panels?: number }, mpp: number, band: WallBand, labelGapPx = 10): OpeningShape | null {
  if (!(mpp > 0)) return null
  const w = o.widthMm / (mpp * 1000)
  const half = w / 2
  const at = pointAtDist(path, closed, clampDist(path, closed, o.distPx, half))
  if (!at) return null
  const T = { x: at.tx, y: at.ty }
  const N = { x: -at.ty, y: at.tx }   // to the right of the way the line runs on screen
  const C = { x: at.x, y: at.y }
  const p = (a: number, b: number): Pt => ({ x: C.x + T.x * a + N.x * b, y: C.y + T.y * a + N.y * b })
  const { lo, hi, inside } = band
  const mid = (lo + hi) / 2
  const prims: Prim[] = []
  const gap = [p(-half, lo), p(half, lo), p(half, hi), p(-half, hi)]
  prims.push({ type: 'poly', pts: gap, style: 'gap' })
  prims.push({ type: 'line', a: p(-half, lo), b: p(-half, hi), style: 'jamb' })
  prims.push({ type: 'line', a: p(half, lo), b: p(half, hi), style: 'jamb' })

  const kind = o.kind
  const thick = Math.abs(hi - lo)
  const inOut = o.swing.startsWith('in') ? 1 : -1                 // +1: the leaf swings to the inside
  const left = o.swing.endsWith('left') ? 1 : -1
  // the side the leaf swings into, as a sign along N, and which end of the opening it is hinged at (see WdSwing: seen from the side you push it open from)
  const swingN = inOut * inside
  const hingeT = inside * inOut * left
  let labelSide: 1 | -1 = (-inside) as 1 | -1                       // outside, by default

  if (kind === STRUCTURAL_KIND) {
    // a structural opening: the gap and its jambs, the steel beam dashed across it (a pair of beams is two lines), and a square for each steel post (at the ends, or splitting the span)
    const nBeams = Math.max(0, Math.round(o.beams ?? 1))
    for (let i = 0; i < nBeams; i++) { const off = nBeams > 1 ? (i - (nBeams - 1) / 2) * Math.min(thick * 0.35, 6) : 0; prims.push({ type: 'line', a: p(-half, mid + off), b: p(half, mid + off), style: 'dash' }) }
    const nPosts = Math.max(0, Math.round(o.posts ?? 0))
    const fr = nPosts <= 0 ? [] : o.postRole === 'mid' ? Array.from({ length: nPosts }, (_, i) => (i + 1) / (nPosts + 1)) : nPosts === 1 ? [0] : Array.from({ length: nPosts }, (_, i) => i / (nPosts - 1))
    for (const f of fr) prims.push({ type: 'post', centre: p(-half + w * f, mid), size: Math.max(152 / (mpp * 1000), thick * 0.7), style: 'post' })
  } else if (kind.startsWith('win-') || kind === 'door-side-panel') {
    // a window, or the glazed side panel beside a door: the frame, the glass and the bars between its panes
    prims.push({ type: 'line', a: p(-half, lo), b: p(half, lo), style: 'frame' })
    prims.push({ type: 'line', a: p(-half, hi), b: p(half, hi), style: 'frame' })
    prims.push({ type: 'line', a: p(-half, mid - thick * 0.08), b: p(half, mid - thick * 0.08), style: 'glass' })
    prims.push({ type: 'line', a: p(-half, mid + thick * 0.08), b: p(half, mid + thick * 0.08), style: 'glass' })
    // the dividing bars of the chosen style, across the frame
    for (const f of o.mullions ?? []) if (f > 0 && f < 1) prims.push({ type: 'line', a: p(-half + w * f, lo), b: p(-half + w * f, hi), style: 'frame' })
    if (kind === 'win-bay') {
      // the bay's projection, dashed: outside the wall, or inside it when the window is turned over
      const faceOut = inside === 1 ? lo : hi, faceIn = inside === 1 ? hi : lo
      const o1 = o.flipped ? faceIn : faceOut
      const out = o.flipped ? inside : -inside
      const dep = Math.min(w * 0.25, thick * 3)
      prims.push({ type: 'line', a: p(-half, o1), b: p(-half * 0.7, o1 + out * dep), style: 'dash' })
      prims.push({ type: 'line', a: p(-half * 0.7, o1 + out * dep), b: p(half * 0.7, o1 + out * dep), style: 'dash' })
      prims.push({ type: 'line', a: p(half * 0.7, o1 + out * dep), b: p(half, o1), style: 'dash' })
    }
  } else if (isLeafDoor(kind)) {
    const H = p(hingeT * half, mid)
    const J = p(-hingeT * half, mid)
    const E = { x: H.x + N.x * swingN * w, y: H.y + N.y * swingN * w }
    prims.push({ type: 'line', a: H, b: E, style: 'leaf' })
    prims.push({ type: 'arc', centre: H, r: w, from: E, to: J, sweep: ((E.x - H.x) * (J.y - H.y) - (E.y - H.y) * (J.x - H.x)) > 0 ? 1 : 0, style: 'arc' })
    labelSide = (-swingN) as 1 | -1
  } else if (isDoublePair(kind)) {
    const r = half
    for (const s of [-1, 1] as const) {
      const H = p(s * half, mid)
      const J = p(0, mid)
      const E = { x: H.x + N.x * swingN * r, y: H.y + N.y * swingN * r }
      prims.push({ type: 'line', a: H, b: E, style: 'leaf' })
      prims.push({ type: 'arc', centre: H, r, from: E, to: J, sweep: ((E.x - H.x) * (J.y - H.y) - (E.y - H.y) * (J.x - H.x)) > 0 ? 1 : 0, style: 'arc' })
    }
    labelSide = (-swingN) as 1 | -1
  } else if (kind === 'door-bifold') {
    const n = o.panels && o.panels >= 2 ? Math.round(o.panels) : bifoldPanels(o.widthMm)
    const dep = Math.min(w / n, Math.max(thick * 1.5, w * 0.08))
    const foldN = o.flipped ? -swingN : swingN   // which way the panels fold, turned over with the door
    let prev = p(-half, mid)
    for (let i = 1; i <= n; i++) {
      const next = p(-half + (w * i) / n, mid + (i === n ? 0 : i % 2 === 1 ? foldN * dep : 0))
      prims.push({ type: 'line', a: prev, b: next, style: 'leaf' })
      prev = next
    }
    prims.push({ type: 'line', a: p(-half, mid), b: p(half, mid), style: 'dash' })
    labelSide = (-inside) as 1 | -1
  } else if (kind === 'door-sliding') {
    prims.push({ type: 'line', a: p(-half, mid - thick * 0.15), b: p(half * 0.1, mid - thick * 0.15), style: 'glass' })
    prims.push({ type: 'line', a: p(-half * 0.1, mid + thick * 0.15), b: p(half, mid + thick * 0.15), style: 'glass' })
  } else if (kind === 'door-garage') {
    prims.push({ type: 'line', a: p(-half, mid), b: p(half, mid), style: 'dash' })
    prims.push({ type: 'line', a: p(-half, lo), b: p(half, lo), style: 'frame' })
    prims.push({ type: 'line', a: p(-half, hi), b: p(half, hi), style: 'frame' })
  } else if (kind === 'door-int-pocket') {
    // the door as it stands half open, and the slot it slides into dashed in the wall beside the opening
    prims.push({ type: 'line', a: p(-half, mid), b: p(0, mid), style: 'leaf' })
    prims.push({ type: 'line', a: p(0, mid), b: p(half, mid), style: 'dash' })
    prims.push({ type: 'line', a: p(half, mid), b: p(half + w, mid), style: 'dash' })
  } else {
    prims.push({ type: 'line', a: p(-half, mid), b: p(half, mid), style: 'frame' })
  }

  const reach = Math.abs(hi - lo) / 2 + labelGapPx
  const labelAt = p(0, mid + labelSide * reach)
  return { centre: C, tangent: T, widthPx: w, prims, labelAt, gap, ends: [p(-half, mid), p(half, mid)] }
}

export interface OpeningResizeOpts {
  /** the narrowest and widest an opening may be made, mm (300 and 6000 to start) */
  minMm?: number
  maxMm?: number
  /** the width is rounded to this many mm (10 to start) */
  stepMm?: number
  /** widths (mm) the result snaps to when it lands within `snapTolMm` of one (a standard size) */
  snapTo?: number[]
  snapTolMm?: number
}

/**
 * Resize an opening by dragging one of its ends along its wall: the OTHER end stays where it is, the dragged end follows the pointer (projected onto the wall's straight length the opening is on), so the width and the centre
 * both change. Returns the new centre distance and width, or null when the wall has no length. The opening is held on its one straight length (it never wraps a corner) and the width is rounded, kept within the limits and
 * snapped to a standard width when it lands close to one.
 */
export function resizeOpeningEdge(
  path: Pt[], closed: boolean, o: { distPx: number; widthMm: number }, mpp: number, edge: 'start' | 'end', pointer: Pt, opts: OpeningResizeOpts = {},
): { distPx: number; widthMm: number } | null {
  if (!(mpp > 0)) return null
  const ls = legs(path, closed)
  if (ls.length === 0) return null
  const half = o.widthMm / (mpp * 1000) / 2
  const at = pointAtDist(path, closed, clampDist(path, closed, o.distPx, half))
  if (!at) return null
  const leg = ls[at.seg]
  const mmPerPx = mpp * 1000
  // the pointer's place along this leg's own line (not clamped to the leg, so dragging past the end of the wall still reads as "as far as it goes")
  const pointerDist = at.dist + ((pointer.x - at.x) * at.tx + (pointer.y - at.y) * at.ty)
  const fixed = at.dist + (edge === 'start' ? half : -half)   // the end that stays put
  const legEnd = edge === 'start' ? leg.start : leg.start + leg.len
  const reachMm = Math.abs(fixed - legEnd) * mmPerPx            // how wide it can get before it runs off the wall
  const minMm = opts.minMm ?? 300
  const maxMm = Math.min(opts.maxMm ?? 6000, reachMm)
  const rawMm = (edge === 'start' ? fixed - pointerDist : pointerDist - fixed) * mmPerPx
  const step = opts.stepMm ?? 10
  let w = Math.round(rawMm / step) * step
  const tol = opts.snapTolMm ?? 15
  const near = (opts.snapTo ?? []).filter(s => Math.abs(s - rawMm) <= tol).sort((a, b) => Math.abs(a - rawMm) - Math.abs(b - rawMm))[0]
  if (near !== undefined) w = near
  w = Math.max(Math.min(minMm, maxMm), Math.min(maxMm, w))
  if (!(w > 0)) return null
  const wPx = w / mmPerPx
  return { distPx: edge === 'start' ? fixed - wPx / 2 : fixed + wPx / 2, widthMm: w }
}

/** The distance along the wall of the middle of the straight length that a distance falls on: where to put an opening to centre it on its side of the wall. */
export function segmentMiddle(points: Pt[], closed: boolean, d: number): number {
  const ls = legs(points, closed)
  if (ls.length === 0) return 0
  const total = ls[ls.length - 1].start + ls[ls.length - 1].len
  const at = closed ? ((d % total) + total) % total : Math.max(0, Math.min(total, d))
  const l = ls.find(x => at <= x.start + x.len + 1e-9) ?? ls[ls.length - 1]
  return l.start + l.len / 2
}

/** The swing of a door turned over to the other side of the wall, with the hinge staying at the same end: in becomes out and left becomes right (seen from the side you push it open from, which has changed). */
export function flippedSwing(swing: WdSwing): WdSwing {
  const [dir, hand] = swing.split('-') as ['in' | 'out', 'left' | 'right']
  return ((dir === 'in' ? 'out' : 'in') + '-' + (hand === 'left' ? 'right' : 'left')) as WdSwing
}

/** The next reference for an opening of a kind among those already placed: W1, W2 (windows), D1, D2 (external doors), ID1, ID2 (internal doors). */
export function nextOpeningRef(existing: { ref: string; kind: PlacedKind }[], kind: PlacedKind): string {
  const group = (k: string) => (k === STRUCTURAL_KIND ? 'SO' : k.startsWith('win-') ? 'W' : k.startsWith('door-int-') ? 'ID' : 'D')
  const g = group(kind)
  const used = new Set(existing.map(o => o.ref.trim().toUpperCase()))
  let n = existing.filter(o => group(o.kind) === g).length + 1
  while (used.has(`${g}${n}`)) n++
  return `${g}${n}`
}

// ── What a wall takes from its openings ──────────────────────────────────────────────────────────────────────────────

/** The kind of opening a wall's own opening list (Properties: window, door, bifold, French doors, garage door) calls it */
export function wallOpeningTypeFor(kind: PlacedKind): 'window' | 'door' | 'bifold' | 'french_door' | 'garage_door' {
  if (kind.startsWith('win-')) return 'window'
  if (kind === 'door-bifold') return 'bifold'
  if (kind === 'door-french') return 'french_door'
  if (kind === 'door-garage') return 'garage_door'
  return 'door'
}

/** An opening as the cavity wall calculator knows it: where it is along the wall (mm from the wall's first end to its LEFT edge), its size and its kind */
export interface PlanWallOpening { id: string; ref: string; kind: 'window' | 'door' | 'bifold' | 'custom'; widthMm: number; heightMm: number; offsetMm: number }

/**
 * The openings placed on one wall, as that wall's calculator wants them (a garage door is a custom opening, and any door that is not a bi-fold is a door).
 * A door with side panels standing against it is ONE opening in the wall (one hole, one lintel or beam over the whole width): it comes out as a single opening as wide as the door and its panels together,
 * under the door's own kind and reference, and the panels are not listed separately. (The doors calculator still prices the door and each panel as the separate units they are.)
 */
export function planWallOpenings(placed: PlacedOpening[], wallId: string, mpp: number): PlanWallOpening[] {
  if (!(mpp > 0)) return []
  const mine = placed.filter(o => o.wallId === wallId)
  const kindOf = (k: string): PlanWallOpening['kind'] => (k.startsWith('win-') ? 'window' : k === 'door-bifold' ? 'bifold' : k === 'door-garage' || k === STRUCTURAL_KIND ? 'custom' : 'door')
  // the panels that belong to a door (touching it), and for each such door the whole group's left and right edge (plan pixels along the wall)
  const attachedTo = new Map<string, ReturnType<typeof panelsAttachedTo>>()
  const taken = new Set<string>()
  for (const o of mine) {
    const a = panelsAttachedTo(mine, o.id, mpp)
    if (a.length > 0) { attachedTo.set(o.id, a); for (const p of a) taken.add(p.id) }
  }
  return mine.filter(o => !taken.has(o.id)).sort((a, b) => a.distPx - b.distPx).map(o => {
    const panels = attachedTo.get(o.id)
    if (!panels) {
      return { id: o.id, ref: o.ref, kind: kindOf(o.kind), widthMm: o.widthMm, heightMm: o.heightMm, offsetMm: Math.max(0, Math.round(o.distPx * mpp * 1000 - o.widthMm / 2)) }
    }
    const hd = o.widthMm / (mpp * 1000) / 2
    let lo = -hd, hi = hd
    for (const p of panels) { lo = Math.min(lo, p.offsetPx - p.halfPx); hi = Math.max(hi, p.offsetPx + p.halfPx) }
    const heights = [o.heightMm, ...panels.map(p => mine.find(q => q.id === p.id)?.heightMm ?? 0)]
    return {
      id: o.id,
      ref: `${o.ref} + ${panels.length} side panel${panels.length === 1 ? '' : 's'}`,
      kind: kindOf(o.kind),
      widthMm: Math.round((hi - lo) * mpp * 1000),
      heightMm: Math.max(...heights),
      offsetMm: Math.max(0, Math.round((o.distPx + lo) * mpp * 1000)),
    }
  })
}

export const planWallSig = (p: PlanWallOpening) => [p.kind, p.widthMm, p.heightMm, p.offsetMm, p.ref].join('|')

/**
 * A wall calculator's openings brought in step with the drawing, the way mergePlanOpenings does for the schedule: a drawn opening is added (`make` gives a new one with its kind's usual lintel), one already there follows the drawing
 * when the drawing's opening changes and is otherwise left as typed (so its lintel choice stays), and one whose drawing opening has gone leaves. Openings typed in the calculator with no drawing opening are never touched.
 */
export function mergePlanWallOpenings<T extends { id: string; kind: PlanWallOpening['kind']; widthMm: number; heightMm: number; offsetMm: number; planId?: string; fromPlan?: string }>(
  existing: T[], plan: PlanWallOpening[], make: (p: PlanWallOpening) => T,
): T[] {
  const byPlan = new Map(plan.map(p => [p.id, p]))
  const out: T[] = []
  const seen = new Set<string>()
  for (const e of existing) {
    if (!e.planId) { out.push(e); continue }
    const p = byPlan.get(e.planId)
    if (!p) continue
    seen.add(p.id)
    const sig = planWallSig(p)
    if (e.fromPlan === sig) { out.push(e); continue }
    const base = e.kind === p.kind ? e : { ...make(p), id: e.id }
    out.push({ ...base, kind: p.kind, widthMm: p.widthMm, heightMm: p.heightMm, offsetMm: p.offsetMm, planId: p.id, fromPlan: sig })
  }
  for (const p of plan) if (!seen.has(p.id)) out.push({ ...make(p), id: 'po-' + p.id, planId: p.id, fromPlan: planWallSig(p) })
  return out
}
