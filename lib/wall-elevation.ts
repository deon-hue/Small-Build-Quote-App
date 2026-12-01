// The wall view of Take-off: one wall seen straight on, as you would stand in front of it, with its doors and windows and the symbols standing against it. This module works out WHICH walls there are to look at
// and WHAT is on each (all measured in mm along the wall from its left end, and up from the floor). It is pure (plan pixels in, millimetres out) so it can be tested; lib/wall-elevation-art.ts draws the things
// and takeoff/components/WallViewModal.tsx shows them. It prices nothing and changes nothing.

import { LAYOUT_SYMBOL_BY_ID, type PlanSymbol } from './layout-symbols'
import { isStair, stairGeometry, stairOpts } from './stair-symbols'

export interface Pt { x: number; y: number }

/** One flat face of a wall, seen from one side. `a` is its LEFT end as you look at it, `b` its right end, `n` points out of the wall towards where you stand. */
export interface Face { a: Pt; b: Pt; n: Pt }

export const MIN_FACE_M = 0.4
export const WINDOW_SILL_MM = 900

const sub = (p: Pt, q: Pt) => ({ x: p.x - q.x, y: p.y - q.y })
const dot = (p: Pt, q: Pt) => p.x * q.x + p.y * q.y
const len = (p: Pt) => Math.hypot(p.x, p.y)
const unit = (p: Pt) => { const l = len(p) || 1; return { x: p.x / l, y: p.y / l } }
/** the direction to your right when you stand where `n` points and look at the wall */
export const rightOf = (n: Pt): Pt => ({ x: n.y, y: -n.x })

export const faceLengthPx = (f: Face) => len(sub(f.b, f.a))

/** The face along the segment p to q, seen from the side `n` points to: the ends put in left to right order */
export function makeFace(p: Pt, q: Pt, n: Pt): Face {
  const r = rightOf(n)
  return dot(sub(q, p), r) >= 0 ? { a: p, b: q, n } : { a: q, b: p, n }
}

function inside(p: Pt, poly: Pt[]): boolean {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}

function lineHit(p: Pt, d: Pt, q: Pt, e: Pt): Pt | null {
  const det = d.x * e.y - d.y * e.x
  if (Math.abs(det) < 1e-6) return null
  const t = ((q.x - p.x) * e.y - (q.y - p.y) * e.x) / det
  return { x: p.x + t * d.x, y: p.y + t * d.y }
}

/** The straight sides of a closed outline: runs pointing the same way (within a few degrees) are one side */
function straightSides(poly: Pt[], minPx: number): [Pt, Pt][] {
  const pts = poly.filter((p, i) => len(sub(p, poly[(i + poly.length - 1) % poly.length])) > 1e-6)
  const n = pts.length
  if (n < 3) return []
  const dirs = pts.map((p, i) => unit(sub(pts[(i + 1) % n], p)))
  const turns = (i: number) => { const a = dirs[(i + n - 1) % n], b = dirs[i]; return !(dot(a, b) > 0.9986) }   // more than about 3 degrees
  const corners = pts.map((_, i) => i).filter(turns)
  if (corners.length < 3) return []
  const out: [Pt, Pt][] = corners.map((c, k) => [pts[c], pts[corners[(k + 1) % corners.length]]])
  // a tiny step (the grid the rooms are found on leaves them) is not a side of its own
  const kept = out.filter(([a, b]) => len(sub(b, a)) >= minPx)
  // two sides that a tiny step had split, running on in one line, are one side again
  const joined: [Pt, Pt][] = []
  const inLine = (s: [Pt, Pt], t: [Pt, Pt]) => {
    const d = unit(sub(s[1], s[0])), e = unit(sub(t[1], t[0]))
    return dot(d, e) > 0.9986 && Math.abs((t[0].x - s[0].x) * -d.y + (t[0].y - s[0].y) * d.x) < minPx / 2
  }
  for (const s of kept) {
    const last = joined[joined.length - 1]
    if (last && inLine(last, s)) joined[joined.length - 1] = [last[0], s[1]]
    else joined.push(s)
  }
  if (joined.length > 3 && inLine(joined[joined.length - 1], joined[0])) { const tail = joined.pop()!; joined[0] = [tail[0], joined[0][1]] }
  return joined
}

/**
 * The walls of a room, seen from inside it, going clockwise. `lines` are the real wall faces on the plan: each side of the room's outline (which is only as fine as the grid it was found on) is moved onto the
 * face it lies along, so the lengths are the wall's own, not the grid's.
 */
export function roomFaces(polygon: Pt[], lines: [Pt, Pt][], mpp: number, minM: number = MIN_FACE_M): Face[] {
  if (!(mpp > 0) || polygon.length < 3) return []
  const tol = 0.07 / mpp
  const sides = straightSides(polygon, minM / mpp / 4)
  // 1. each side as a line, moved onto the wall face it lies along
  const fitted = sides.map(([a, b]) => {
    const d = unit(sub(b, a)), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    let best: { off: number; p: Pt; d: Pt } | null = null
    for (const [p, q] of lines) {
      const l = len(sub(q, p))
      if (l < 1e-6) continue
      const e = unit(sub(q, p))
      if (Math.abs(d.x * e.y - d.y * e.x) > 0.05) continue   // not along it
      const along = dot(sub(mid, p), e)
      if (along < -tol || along > l + tol) continue
      const off = Math.abs((mid.x - p.x) * -e.y + (mid.y - p.y) * e.x)
      if (off <= tol && (!best || off < best.off)) best = { off, p, d: dot(d, e) >= 0 ? e : { x: -e.x, y: -e.y } }
    }
    return best ? { p: best.p, d: best.d, a, b } : { p: a, d, a, b }
  })
  // 2. the corners are where neighbouring lines cross
  const n = fitted.length
  const corner = fitted.map((s, i) => {
    const prev = fitted[(i + n - 1) % n]
    const hit = lineHit(prev.p, prev.d, s.p, s.d)
    return hit && len(sub(hit, s.a)) <= 4 * tol ? hit : s.a
  })
  const out: Face[] = []
  for (let i = 0; i < n; i++) {
    const a = corner[i], b = corner[(i + 1) % n]
    if (len(sub(b, a)) * mpp < minM) continue
    const d = unit(sub(b, a)), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    let normal = { x: -d.y, y: d.x }
    const probe = 0.06 / mpp
    if (!inside({ x: mid.x + normal.x * probe, y: mid.y + normal.y * probe }, polygon)) normal = { x: -normal.x, y: -normal.y }
    out.push(makeFace(a, b, normal))
  }
  return out
}

/** The word for a wall of a room by where it is on the plan, as you look down on it */
export function sideWord(f: Face): 'Top' | 'Bottom' | 'Left' | 'Right' {
  return Math.abs(f.n.y) >= Math.abs(f.n.x) ? (f.n.y > 0 ? 'Top' : 'Bottom') : (f.n.x > 0 ? 'Left' : 'Right')
}

/** Names the walls of one room: "Top wall", and "Top wall 2" where there is more than one on that side */
export function wallNames(faces: Face[]): string[] {
  const total = new Map<string, number>(), seen = new Map<string, number>()
  for (const f of faces) total.set(sideWord(f), (total.get(sideWord(f)) ?? 0) + 1)
  return faces.map(f => {
    const w = sideWord(f), k = (seen.get(w) ?? 0) + 1
    seen.set(w, k)
    return w + ' wall' + ((total.get(w) ?? 0) > 1 ? ' ' + k : '')
  })
}

/** Is a face the same stretch of wall as a segment (parallel to it, within `offM` of it, and overlapping it)? */
export function faceAlong(f: Face, p: Pt, q: Pt, mpp: number, offM: number): number {
  const d = unit(sub(f.b, f.a)), e = unit(sub(q, p))
  if (Math.abs(d.x * e.y - d.y * e.x) > 0.1) return 0
  const L = faceLengthPx(f)
  const u1 = dot(sub(p, f.a), d), u2 = dot(sub(q, f.a), d)
  const over = Math.min(L, Math.max(u1, u2)) - Math.max(0, Math.min(u1, u2))
  if (over <= 0.1 / mpp) return 0
  const mid = { x: f.a.x + d.x * (Math.max(0, Math.min(u1, u2)) + over / 2), y: f.a.y + d.y * (Math.max(0, Math.min(u1, u2)) + over / 2) }
  const off = Math.abs((mid.x - p.x) * -e.y + (mid.y - p.y) * e.x)
  return off * mpp <= offM ? over : 0
}

// ── doors, windows and structural openings ────────────────────────────────────────────────────────────────
export interface FaceOpeningIn {
  id: string
  ref: string
  kind: string
  widthMm: number
  heightMm: number
  sillMm?: number
  /** its middle on the wall's drawn line, and the way that line runs there (plan pixels) */
  centre: Pt
  tangent: Pt
  /** the wall's two faces as offsets across its line (to the side of (-tangent.y, tangent.x)) */
  band: { lo: number; hi: number }
}
export interface FaceOpening { id: string; ref: string; kind: string; fromMm: number; toMm: number; bottomMm: number; topMm: number; widthMm: number; heightMm: number; isWindow: boolean; clipped: boolean }

export const isWindowKind = (kind: string) => kind.startsWith('win-')

/** how high above the floor an opening starts: a window at its sill (900 unless set), lowered if the wall is too short for it; everything else stands on the floor */
export function sillOf(kind: string, heightMm: number, wallHeightMm: number, set?: number): number {
  if (!isWindowKind(kind)) return 0
  const want = typeof set === 'number' && Number.isFinite(set) ? Math.max(0, set) : WINDOW_SILL_MM
  return Math.max(0, Math.min(want, wallHeightMm - heightMm))
}

/** The openings cut into this face: those in a wall that this face is one side of, within the length of the face */
export function openingsOnFace(f: Face, openings: FaceOpeningIn[], mpp: number, wallHeightMm: number): FaceOpening[] {
  if (!(mpp > 0)) return []
  const d = unit(sub(f.b, f.a)), L = faceLengthPx(f) * mpp * 1000
  const out: FaceOpening[] = []
  for (const o of openings) {
    const t = unit(o.tangent)
    if (Math.abs(d.x * t.y - d.y * t.x) > 0.1) continue
    const N = { x: -t.y, y: t.x }
    // how far across the opening's wall the face lies: it must be one of that wall's two sides
    const across = dot(sub(f.a, o.centre), N)
    const slack = 0.08 / mpp
    if (Math.min(Math.abs(across - o.band.lo), Math.abs(across - o.band.hi)) > slack) continue
    // and the side of the wall looked at is the side you stand on
    const mid = (o.band.lo + o.band.hi) / 2
    if ((across - mid) * dot(f.n, N) < 0) continue
    const c = dot(sub(o.centre, f.a), d) * mpp * 1000
    const from = c - o.widthMm / 2, to = c + o.widthMm / 2
    if (to <= 20 || from >= L - 20) continue
    const bottom = sillOf(o.kind, o.heightMm, wallHeightMm, o.sillMm)
    const top = bottom + o.heightMm
    out.push({
      id: o.id, ref: o.ref, kind: o.kind, widthMm: o.widthMm, heightMm: o.heightMm, isWindow: isWindowKind(o.kind),
      fromMm: Math.round(Math.max(0, from)), toMm: Math.round(Math.min(L, to)), bottomMm: Math.round(bottom), topMm: Math.round(Math.min(wallHeightMm, top)),
      clipped: from < -20 || to > L + 20 || top > wallHeightMm + 1,
    })
  }
  return out.sort((a, b) => a.fromMm - b.fromMm)
}

// ── the symbols against the wall ──────────────────────────────────────────────────────────────────────────
export interface FaceItem {
  id: string
  typeId: string
  fromMm: number
  toMm: number
  bottomMm: number
  topMm: number
  /** seen from the front, or from its side (it stands against the next wall round and reaches this one) */
  view: 'front' | 'side'
  /** for a side view: which way its back is */
  backAt?: 'left' | 'right'
  mirrored?: boolean
  priced?: boolean
  /** how far out from the wall it stands (its nearest part) */
  outMm: number
  /** a staircase: drawn from its own steps, whichever way round it stands */
  stair?: boolean
}

/** Where a point of a symbol (mm from its middle, before it is turned) is on a face: how far along the wall, and how far out from it, mm */
export function faceProjector(f: Face, s: { x: number; y: number; rot: number; mirrored?: boolean }, mpp: number): (x: number, y: number) => { u: number; out: number } {
  const d = unit(sub(f.b, f.a)), r = (s.rot * Math.PI) / 180, c = Math.cos(r), n = Math.sin(r), perMm = 1 / (mpp * 1000)
  return (x, y) => {
    const lx = s.mirrored ? -x : x
    const p = { x: s.x + (lx * c - y * n) * perMm - f.a.x, y: s.y + (lx * n + y * c) * perMm - f.a.y }
    return { u: dot(p, d) * mpp * 1000, out: dot(p, f.n) * mpp * 1000 }
  }
}

/** The symbols standing against a face: their backs to it, or (seen side-on) turned a quarter turn with their side against it */
export function itemsOnFace(f: Face, symbols: PlanSymbol[], mpp: number, wallHeightMm: number): FaceItem[] {
  if (!(mpp > 0)) return []
  const d = unit(sub(f.b, f.a)), L = faceLengthPx(f) * mpp * 1000
  const mm = (px: number) => px * mpp * 1000
  const out: FaceItem[] = []
  for (const s of symbols) {
    const t = LAYOUT_SYMBOL_BY_ID[s.typeId]
    if (!t) continue
    const r = (s.rot * Math.PI) / 180
    const back = { x: Math.sin(r), y: -Math.cos(r) }
    const centre = { x: mm(dot(sub(s, f.a), d)), y: mm(dot(sub(s, f.a), f.n)) }   // along the wall, and out from it
    const facing = -dot(back, f.n)   // 1 = its back is to this wall
    if (isStair(s.typeId)) {
      // a staircase shows on a wall it touches, whichever way round it is
      const at = faceProjector(f, s, mpp)
      const pts = stairGeometry(s.typeId, s.widthMm, s.depthMm, s.stair).steps.flatMap(q => q.poly.map(p => at(p.x, p.y)))
      if (!pts.length) continue
      const gap = Math.min(...pts.map(p => p.out)), from = Math.min(...pts.map(p => p.u)), to = Math.max(...pts.map(p => p.u))
      if (gap > 200 || gap < -150 || to <= 40 || from >= L - 40) continue
      out.push({ id: s.id, typeId: s.typeId, view: 'front', stair: true, fromMm: Math.round(Math.max(0, from)), toMm: Math.round(Math.min(L, to)), bottomMm: 0, topMm: Math.min(wallHeightMm, stairOpts(s.stair).riseMm), outMm: Math.round(Math.max(0, gap)) })
      continue
    }
    const bottom = t.fromFloorMm ?? 0
    const top = Math.min(wallHeightMm, bottom + t.heightMm)
    if (top <= bottom) continue
    const base = { id: s.id, typeId: s.typeId, bottomMm: bottom, topMm: top, ...(s.mirrored ? { mirrored: true } : {}), ...(s.priced ? { priced: true } : {}) }
    if (facing > 0.96) {
      const gap = centre.y - s.depthMm / 2
      if (gap > 200 || gap < -150) continue
      const from = centre.x - s.widthMm / 2, to = centre.x + s.widthMm / 2
      if (to <= 40 || from >= L - 40) continue
      out.push({ ...base, view: 'front', fromMm: Math.round(Math.max(0, from)), toMm: Math.round(Math.min(L, to)), outMm: Math.round(Math.max(0, gap)) })
    } else if (Math.abs(facing) < 0.26) {
      const gap = centre.y - s.widthMm / 2
      if (gap > 120 || gap < -150) continue
      const from = centre.x - s.depthMm / 2, to = centre.x + s.depthMm / 2
      if (to <= 40 || from >= L - 40) continue
      out.push({ ...base, view: 'side', backAt: dot(back, d) < 0 ? 'left' : 'right', fromMm: Math.round(Math.max(0, from)), toMm: Math.round(Math.min(L, to)), outMm: Math.round(Math.max(0, gap)) })
    }
  }
  // what is further out hides what is behind it; wall units and hoods go on last
  return out.sort((a, b) => Number(!!LAYOUT_SYMBOL_BY_ID[a.typeId].overhead) - Number(!!LAYOUT_SYMBOL_BY_ID[b.typeId].overhead) || Number(a.view === 'front') - Number(b.view === 'front') || a.outMm - b.outMm || a.fromMm - b.fromMm)
}

// ── the worktop ───────────────────────────────────────────────────────────────────────────────────────────
/** the kinds with a worktop of their own, and the ones that carry it on when they stand in the same row */
const WORKTOP_UNITS = new Set(['k-base', 'k-drawers', 'k-sink', 'k-hob', 'k-corner'])
const UNDER_WORKTOP = new Set(['a-dishwasher', 'a-washer', 'a-dryer'])
export const WORKTOP_TOP_MM = 900
export const WORKTOP_MM = 40

/** The worktop along a face: one length over each unbroken row of base units and the appliances under it */
export function worktopRuns(items: FaceItem[]): { fromMm: number; toMm: number }[] {
  const row = items.filter(i => WORKTOP_UNITS.has(i.typeId) || UNDER_WORKTOP.has(i.typeId)).sort((a, b) => a.fromMm - b.fromMm)
  const runs: { fromMm: number; toMm: number; has: boolean }[] = []
  for (const i of row) {
    const last = runs[runs.length - 1]
    const has = WORKTOP_UNITS.has(i.typeId)
    if (last && i.fromMm <= last.toMm + 30) { last.toMm = Math.max(last.toMm, i.toMm); last.has = last.has || has }
    else runs.push({ fromMm: i.fromMm, toMm: i.toMm, has })
  }
  return runs.filter(r => r.has).map(r => ({ fromMm: r.fromMm, toMm: r.toMm }))
}

/** Where along the wall the measurements underneath break: the ends, and the sides of everything standing on the floor and every opening */
export function dimensionStops(lengthMm: number, items: FaceItem[], openings: FaceOpening[], row: 'floor' | 'high' | 'windows'): number[] {
  const marks = [0, lengthMm]
  if (row !== 'windows') for (const i of items) if (!!LAYOUT_SYMBOL_BY_ID[i.typeId]?.overhead === (row === 'high')) marks.push(i.fromMm, i.toMm)
  // doors and openings reaching the floor are measured along the floor, windows in a row of their own above the wall
  for (const o of openings) if ((row === 'floor' && o.bottomMm === 0) || (row === 'windows' && o.bottomMm > 0)) marks.push(o.fromMm, o.toMm)
  const sorted = marks.sort((a, b) => a - b)
  const out: number[] = []
  for (const m of sorted) if (!out.length || m - out[out.length - 1] > 25) out.push(m)
  if (out.length && lengthMm - out[out.length - 1] <= 25) out[out.length - 1] = lengthMm
  return out
}
