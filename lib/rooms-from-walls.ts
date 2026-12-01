// Rooms made from the walls drawn in Take-off & Draw. The walls (each one a band at its real thickness, joined where they meet) and the gaps of the doors and windows in them are filled in on a fine grid (10mm cells); the
// empty space that does not reach the edge of the drawing is a room. Pure (plan pixels in, plan pixels out), so it can be tested; the screen only paints the rooms and the panel lists them.
// A door or a window in a wall does NOT make a room run on into the next: the opening is filled in like the wall round it.

export interface Pt { x: number; y: number }

export interface DetectedRoom {
  /** the outline of the room's floor (the faces of the walls round it), plan pixels */
  polygon: Pt[]
  /** the floor area: the space between the walls, less anything standing in it (a chimney breast, a column) */
  areaM2: number
  /** the length of wall round the room (the outline) */
  perimeterM: number
  /** the middle of the roomiest part of it, where its name goes */
  labelAt: Pt
  /** the length and width of the box round it, metres (the long side first) */
  lengthM: number
  widthM: number
  /** set for a room that was drawn as a shape (not found from walls): the id of its shape */
  drawnId?: string
}

export interface DetectResult {
  rooms: DetectedRoom[]
  /** the cell size used, mm (larger than asked only when the drawing is huge) */
  cellMm: number
  /** how many walls and openings were filled in */
  solids: number
}

const ringArea = (p: Pt[]) => {
  let a = 0
  for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q.x * r.y - r.x * q.y }
  return a / 2
}
const ringLength = (p: Pt[]) => p.reduce((s, q, i) => s + Math.hypot(p[(i + 1) % p.length].x - q.x, p[(i + 1) % p.length].y - q.y), 0)

/** Is a point inside an outline (the even-odd rule) */
export function pointInPolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Which room (its index) a point is in, or -1. Where rooms overlap (a room drawn inside a bigger space) it is the smallest one. */
export function roomIndexAt(rooms: { polygon: Pt[] }[], p: Pt): number {
  let best = -1, size = Infinity
  rooms.forEach((r, i) => {
    if (!pointInPolygon(p, r.polygon)) return
    const a = Math.abs(ringArea(r.polygon))
    if (a < size) { size = a; best = i }
  })
  return best
}

/** Douglas-Peucker on a closed outline: the staircase a grid leaves on a slanted wall becomes one straight edge, and a rectangle stays four corners. */
function simplifyClosed(pts: Pt[], tol: number): Pt[] {
  // take out points on a straight run first (exact)
  const keep: Pt[] = []
  for (let i = 0; i < pts.length; i++) {
    const a = pts[(i - 1 + pts.length) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length]
    if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) !== 0) keep.push(b)
  }
  const p = keep.length >= 3 ? keep : pts
  if (p.length <= 4) return p
  // split the loop at its first point and the point farthest from it
  let far = 0, fd = -1
  p.forEach((q, i) => { const d = Math.hypot(q.x - p[0].x, q.y - p[0].y); if (d > fd) { fd = d; far = i } })
  const dp = (a: number, b: number, out: boolean[]) => {   // indices a..b (b may wrap) of the loop
    let idx = -1, md = tol
    const A = p[a % p.length], B = p[b % p.length]
    const L = Math.hypot(B.x - A.x, B.y - A.y) || 1
    for (let i = a + 1; i < b; i++) {
      const Q = p[i % p.length]
      const d = Math.abs((B.x - A.x) * (A.y - Q.y) - (A.x - Q.x) * (B.y - A.y)) / L
      if (d > md) { md = d; idx = i }
    }
    if (idx >= 0) { out[idx % p.length] = true; dp(a, idx, out); dp(idx, b, out) }
  }
  const flag: boolean[] = new Array(p.length).fill(false)
  flag[0] = true; flag[far] = true
  dp(0, far, flag)
  dp(far, p.length, flag)
  const out = p.filter((_, i) => flag[i])
  return out.length >= 3 ? out : p
}

/**
 * The rooms the walls make. `solids` is every filled shape: each is a list of rings filled with the even-odd rule (an open wall is one ring; a closed outline such as a house ring is two, the outer and the inner face), and the
 * gaps of doors and windows go in as solids too. `mpp` is the plan's metres per pixel.
 */
export function detectRooms(wallSolids: Pt[][][], o: { mpp: number; cellMm?: number; minAreaM2?: number; /** room edges: lines that close a room where there is no wall (each a list of points) */ edges?: Pt[][]; /** the edges alone enclose the rooms (a drawn room split by an edge): no walls are needed, and the strip each edge takes is given back to the rooms */ edgesMakeRooms?: boolean; /** outlines taken out of the spaces: rooms drawn inside them, which are rooms of their own */ cuts?: Pt[][] }): DetectResult {
  const mpp = o.mpp
  const cuts = (o.cuts ?? []).filter(c => c.length >= 3)
  const edges = (o.edges ?? []).filter(e => e.length >= 2)
  const empty: DetectResult = { rooms: [], cellMm: o.cellMm ?? 10, solids: wallSolids.length + edges.length }
  if (!(mpp > 0) || (wallSolids.length === 0 && !(o.edgesMakeRooms && edges.length > 0))) return empty   // (edges alone make no room: they only close one that walls make)
  // a cut is filled in, and its outline too (so it always closes, even where it only just reaches a wall). Cut cells are marked 2, walls and edges 1.
  const cutLines = cuts.map(c => [...c, c[0]])
  const lines = [...edges, ...cutLines]
  const solids = [...cuts.map(c => [c]), ...wallSolids]
  const marks = cuts.map(() => 2).concat(wallSolids.map(() => 1))   // (walls come after, so a wall keeps its mark where a cut overlaps it)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const s of solids) for (const r of s) for (const p of r) { if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y; if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y }
  for (const e of lines) for (const p of e) { if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y; if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y }
  if (!Number.isFinite(minX)) return empty
  let cellMm = o.cellMm ?? 10
  // a huge drawing gets bigger cells rather than a huge grid
  for (;;) {
    const c = cellMm / (mpp * 1000)
    if (((maxX - minX) / c + 6) * ((maxY - minY) / c + 6) <= 6_000_000) break
    cellMm *= 1.5
  }
  const c = cellMm / (mpp * 1000)       // a cell in plan pixels
  // a room edge is filled in as a thin strip (one and a half cells wide, so it always closes the gap, even slanted)
  const half = 0.75 * c
  for (const e of [...cutLines, ...edges]) {
    const mark = cutLines.includes(e) ? 2 : 1
    for (let i = 0; i + 1 < e.length; i++) {
      const a = e[i], b = e[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y)
      if (len < 1e-9) continue
      const dx = (b.x - a.x) / len, dy = (b.y - a.y) / len, nx = -dy, ny = dx
      const p0 = { x: a.x - dx * half, y: a.y - dy * half }, p1 = { x: b.x + dx * half, y: b.y + dy * half }
      solids.push([[{ x: p0.x + nx * half, y: p0.y + ny * half }, { x: p1.x + nx * half, y: p1.y + ny * half }, { x: p1.x - nx * half, y: p1.y - ny * half }, { x: p0.x - nx * half, y: p0.y - ny * half }]])
      marks.push(mark)
    }
  }
  const ox = minX - 2 * c, oy = minY - 2 * c
  const W = Math.ceil((maxX - minX) / c) + 5, H = Math.ceil((maxY - minY) / c) + 5
  const grid = new Uint8Array(W * H)

  // fill in the walls: for each row of cell centres, between the crossings of the rings (even-odd)
  for (let s = 0; s < solids.length; s++) {
    const solid = solids[s], mark = marks[s]
    let sy0 = Infinity, sy1 = -Infinity
    for (const r of solid) for (const p of r) { if (p.y < sy0) sy0 = p.y; if (p.y > sy1) sy1 = p.y }
    const r0 = Math.max(0, Math.floor((sy0 - oy) / c - 0.5)), r1 = Math.min(H - 1, Math.ceil((sy1 - oy) / c - 0.5))
    for (let row = r0; row <= r1; row++) {
      const yc = oy + (row + 0.5) * c
      const xs: number[] = []
      for (const ring of solid) {
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i], b = ring[(i + 1) % ring.length]
          if ((a.y <= yc && b.y > yc) || (b.y <= yc && a.y > yc)) xs.push(a.x + ((yc - a.y) * (b.x - a.x)) / (b.y - a.y))
        }
      }
      xs.sort((p, q) => p - q)
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const c0 = Math.max(0, Math.ceil((xs[i] - ox) / c - 0.5)), c1 = Math.min(W - 1, Math.ceil((xs[i + 1] - ox) / c - 0.5) - 1)
        for (let col = c0; col <= c1; col++) grid[row * W + col] = mark
      }
    }
  }

  // floor left in a strip narrower than about 200mm between a drawn room and a wall (the drawing stops just short) belongs to neither: it is filled, so it is not counted with what is left
  if (cuts.length) {
    const most = Math.max(1, Math.round(200 / cellMm))
    const fill: number[] = []
    const scan = (count: number, length: number, at: (line: number, i: number) => number) => {
      for (let line = 0; line < count; line++) {
        let last = -1
        for (let i = 0; i < length; i++) {
          if (!grid[at(line, i)]) continue
          const gap = i - last - 1
          if (last >= 0 && gap > 0 && gap <= most && (grid[at(line, last)] === 2 || grid[at(line, i)] === 2)) for (let k = last + 1; k < i; k++) fill.push(at(line, k))
          last = i
        }
      }
    }
    scan(H, W, (y, x) => y * W + x)
    scan(W, H, (x, y) => y * W + x)
    for (const i of fill) grid[i] = 2
  }

  // label the empty space: the outside (reaches the edge) and then each enclosed piece
  const label = new Int32Array(W * H)   // 0 = not visited (or a wall), 1 = outside, 2.. = a room
  const stack: number[] = []
  const flood = (start: number, id: number): number => {
    let n = 0
    stack.length = 0; stack.push(start); label[start] = id
    while (stack.length) {
      const i = stack.pop()!
      n++
      const x = i % W, y = (i - x) / W
      if (x > 0 && !grid[i - 1] && !label[i - 1]) { label[i - 1] = id; stack.push(i - 1) }
      if (x < W - 1 && !grid[i + 1] && !label[i + 1]) { label[i + 1] = id; stack.push(i + 1) }
      if (y > 0 && !grid[i - W] && !label[i - W]) { label[i - W] = id; stack.push(i - W) }
      if (y < H - 1 && !grid[i + W] && !label[i + W]) { label[i + W] = id; stack.push(i + W) }
    }
    return n
  }
  flood(0, 1)   // the corner is padding, so always empty and outside
  const pieces: { id: number; cells: number; first: number }[] = []
  for (let i = 0; i < W * H; i++) {
    if (!grid[i] && !label[i]) { const id = pieces.length + 2; const n = flood(i, id); pieces.push({ id, cells: n, first: i }) }
  }

  const minArea = o.minAreaM2 ?? 0.5
  const cellM2 = (c * mpp) * (c * mpp)
  const rooms: DetectedRoom[] = []
  for (const piece of pieces) {
    const areaM2 = piece.cells * cellM2
    if (areaM2 < minArea) continue
    // the outline: the edges of the cells of this piece that face something else, walked round (the piece on the right as the edges run clockwise on screen)
    const next = new Map<number, number[]>()      // vertex -> the vertices its outgoing edges go to
    const V = W + 1
    const add = (a: number, b: number) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]) }
    let bx0 = W, by0 = H, bx1 = 0, by1 = 0
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x
        if (label[i] !== piece.id) continue
        if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y
        const tl = y * V + x, tr = tl + 1, bl = (y + 1) * V + x, br = bl + 1
        if (y === 0 || label[i - W] !== piece.id) add(tl, tr)
        if (x === W - 1 || label[i + 1] !== piece.id) add(tr, br)
        if (y === H - 1 || label[i + W] !== piece.id) add(br, bl)
        if (x === 0 || label[i - 1] !== piece.id) add(bl, tl)
      }
    }
    let best: Pt[] = [], bestA = 0
    while (next.size) {
      const startKey = next.keys().next().value as number
      const loop: Pt[] = []
      let cur = startKey
      for (let guard = 0; guard < 4_000_000; guard++) {
        const outs = next.get(cur)
        if (!outs || outs.length === 0) break
        const to = outs.pop()!
        if (outs.length === 0) next.delete(cur)
        loop.push({ x: cur % V, y: Math.floor(cur / V) })
        cur = to
        if (cur === startKey) break
      }
      next.delete(startKey)
      const a = ringArea(loop)
      if (a > bestA) { bestA = a; best = loop }
    }
    if (best.length < 3) continue
    const outline = simplifyClosed(best, 2).map(p => ({ x: ox + p.x * c, y: oy + p.y * c }))

    // where the name goes: the cell farthest from any wall (a distance map over the piece)
    const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1
    const d = new Int32Array(bw * bh)
    const inPiece = (x: number, y: number) => label[(by0 + y) * W + bx0 + x] === piece.id
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      if (!inPiece(x, y)) continue
      d[y * bw + x] = 1 + Math.min(x > 0 ? d[y * bw + x - 1] : 0, y > 0 ? d[(y - 1) * bw + x] : 0)
    }
    let bestD = 0, bestI = 0, bestFar = Infinity
    const midX = (bw - 1) / 2, midY = (bh - 1) / 2
    for (let y = bh - 1; y >= 0; y--) for (let x = bw - 1; x >= 0; x--) {
      if (!inPiece(x, y)) continue
      const v = Math.min(d[y * bw + x], 1 + Math.min(x < bw - 1 ? d[y * bw + x + 1] : 0, y < bh - 1 ? d[(y + 1) * bw + x] : 0))
      d[y * bw + x] = v
      // the roomiest cell; of those as roomy, the one nearest the middle of the room
      const far = Math.hypot(x - midX, y - midY)
      if (v > bestD || (v === bestD && far < bestFar)) { bestD = v; bestI = y * bw + x; bestFar = far }
    }
    const lx = bestI % bw, ly = Math.floor(bestI / bw)
    const labelAt = { x: ox + (bx0 + lx + 0.5) * c, y: oy + (by0 + ly + 0.5) * c }
    const w = (bx1 - bx0 + 1) * c * mpp, h = (by1 - by0 + 1) * c * mpp
    // (when the edges are the only boundary, each takes half its strip off the room on either side of it: give that back)
    const perimeterM = ringLength(outline) * mpp
    const areaOut = o.edgesMakeRooms ? areaM2 + 0.5 * (1.5 * cellMm / 1000) * perimeterM : areaM2
    // a sliver left between a cut and a wall (narrower than about 200mm) is not a room
    if (cuts.length && (2 * areaOut) / perimeterM < 0.2) continue
    rooms.push({ polygon: outline, areaM2: areaOut, perimeterM, labelAt, lengthM: Math.max(w, h), widthM: Math.min(w, h) })
  }
  rooms.sort((a, b) => (Math.abs(a.labelAt.y - b.labelAt.y) > 1 / mpp ? a.labelAt.y - b.labelAt.y : a.labelAt.x - b.labelAt.x))
  return { rooms, cellMm, solids: solids.length }
}

// ── Rooms drawn as a shape ───────────────────────────────────────────────────────────────────────────────────────────
/** A room drawn directly (the Rooms tool with Rectangle or Polygon) instead of being found from walls: just its outline, its name and kind are a RoomLabel like any other room's. */
/** A line that closes a room where there is no wall (the open side of three walls) or splits an open space into rooms: not a wall, nothing is painted or priced for it. */
export interface RoomEdge { id: string; points: Pt[]; /** the level it is on (undefined = the first level) */ levelId?: string }
export interface DrawnRoomShape { id: string; points: Pt[]; /** the level it is on (undefined = the first level) */ levelId?: string; /** drawn as a rectangle: dragging a corner keeps it a rectangle */ rect?: boolean; /** the colour it is shown in (#rrggbb); one from the list by its place when not set */ colour?: string }

/** The colours a drawn room is outlined and shaded in. None is the green of the rooms the walls make. */
export const ROOM_COLOURS = [
  { value: '#f97316', label: 'Orange' }, { value: '#8b5cf6', label: 'Purple' }, { value: '#ec4899', label: 'Pink' }, { value: '#eab308', label: 'Yellow' },
  { value: '#06b6d4', label: 'Turquoise' }, { value: '#ef4444', label: 'Red' }, { value: '#6366f1', label: 'Indigo' }, { value: '#a16207', label: 'Brown' },
]

/** The colour of one of the drawn rooms: its own, or else the one for its place in the list */
export function shapeColour(shapes: { id: string; colour?: string }[], id: string): string {
  const i = shapes.findIndex(s => s.id === id)
  const own = i >= 0 ? shapes[i].colour : undefined
  return own && /^#[0-9a-f]{6}$/i.test(own) ? own : ROOM_COLOURS[Math.max(0, i) % ROOM_COLOURS.length].value
}

/** The colour for a new drawn room: the first no other drawn room is shown in */
export function nextRoomColour(shapes: { id: string; colour?: string }[]): string {
  const used = new Set(shapes.map(s => shapeColour(shapes, s.id).toLowerCase()))
  return (ROOM_COLOURS.find(c => !used.has(c.value)) ?? ROOM_COLOURS[shapes.length % ROOM_COLOURS.length]).value
}

const distToSegment = (p: Pt, a: Pt, b: Pt) => {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Four corners that are an upright rectangle (sides along the page), the one a rectangle tool makes */
export function isAxisRect(p: Pt[]): boolean {
  if (p.length !== 4) return false
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6
  return (near(p[0].y, p[1].y) && near(p[1].x, p[2].x) && near(p[2].y, p[3].y) && near(p[3].x, p[0].x)) || (near(p[0].x, p[1].x) && near(p[1].y, p[2].y) && near(p[2].x, p[3].x) && near(p[3].y, p[0].y))
}

/** An upright rectangle from two opposite corners, as its four corners clockwise from the top left */
export const rectFromCorners = (a: Pt, b: Pt): Pt[] => {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y)
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]
}

/** The outline moved by (dx, dy) */
export const moveOutline = (p: Pt[], dx: number, dy: number): Pt[] => p.map(q => ({ x: q.x + dx, y: q.y + dy }))

/** A rectangle given a new width and depth (plan pixels), keeping its top-left corner */
export function resizeRectOutline(p: Pt[], widthPx: number, depthPx: number): Pt[] {
  const x0 = Math.min(...p.map(q => q.x)), y0 = Math.min(...p.map(q => q.y))
  return rectFromCorners({ x: x0, y: y0 }, { x: x0 + widthPx, y: y0 + depthPx })
}

/** Where a room's name point goes after its outline is edited: moved by the same amount if the room was moved, kept if it is still inside, else the roomiest point of the new outline */
export function labelAfterEdit(label: Pt, newOutline: Pt[], mpp: number, delta?: { dx: number; dy: number }): Pt {
  if (delta) { const m = { x: label.x + delta.dx, y: label.y + delta.dy }; if (pointInPolygon(m, newOutline)) return m }
  else if (pointInPolygon(label, newOutline)) return label
  return roomFromPolygon(newOutline, mpp)?.labelAt ?? label
}

/** A drawn outline as a room: its floor area, the length round it, the box it fits and the roomiest point inside it (where its name goes). Null if it has no area. */
export function roomFromPolygon(points: Pt[], mpp: number, drawnId?: string): DetectedRoom | null {
  if (!(mpp > 0) || points.length < 3) return null
  const area = Math.abs(ringArea(points)) * mpp * mpp
  if (!(area > 0)) return null
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const p of points) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y) }
  let best: Pt = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, bestD = -1
  const N = 24
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const q = { x: x0 + ((x1 - x0) * i) / N, y: y0 + ((y1 - y0) * j) / N }
    if (!pointInPolygon(q, points)) continue
    let d = Infinity
    for (let k = 0; k < points.length; k++) d = Math.min(d, distToSegment(q, points[k], points[(k + 1) % points.length]))
    // the roomiest point; of those as roomy (the ridge of a rectangle), the one nearest the middle of the box
    const mid = Math.hypot(q.x - (x0 + x1) / 2, q.y - (y0 + y1) / 2), bestMid = Math.hypot(best.x - (x0 + x1) / 2, best.y - (y0 + y1) / 2)
    if (d > bestD + 1e-9 || (Math.abs(d - bestD) <= 1e-9 && mid < bestMid)) { bestD = d; best = q }
  }
  const w = (x1 - x0) * mpp, h = (y1 - y0) * mpp
  return { polygon: points, areaM2: area, perimeterM: ringLength(points) * mpp, labelAt: best, lengthM: Math.max(w, h), widthM: Math.min(w, h), ...(drawnId ? { drawnId } : {}) }
}

/** Rooms in reading order (top to bottom, then left to right), the order Room 1, Room 2 ... are given in */
export function sortRooms<T extends { labelAt: Pt }>(rooms: T[], mpp: number): T[] {
  return rooms.slice().sort((a, b) => (Math.abs(a.labelAt.y - b.labelAt.y) > 1 / mpp ? a.labelAt.y - b.labelAt.y : a.labelAt.x - b.labelAt.x))
}

/** Does any of these room edges cut across (or lie inside) this outline? */
export function edgesTouch(outline: Pt[], edges: Pt[][]): boolean {
  const cross = (a: Pt, b: Pt, c: Pt, d: Pt) => {
    const o = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0
  }
  for (const e of edges) {
    for (let i = 0; i + 1 < e.length; i++) {
      if (pointInPolygon(e[i], outline) || pointInPolygon(e[i + 1], outline)) return true
      // an edge that runs from corner to corner of the outline (the line between the two blocks of an L-shaped room) has its ends ON the outline: a point part-way along it is inside
      for (const t of [0.25, 0.5, 0.75]) if (pointInPolygon({ x: e[i].x + (e[i + 1].x - e[i].x) * t, y: e[i].y + (e[i + 1].y - e[i].y) * t }, outline)) return true
      for (let k = 0; k < outline.length; k++) if (cross(e[i], e[i + 1], outline[k], outline[(k + 1) % outline.length])) return true
    }
  }
  return false
}

/** A drawn room cut by room edges becomes the pieces the edges make of it (two or more, each a room of its own); null when the edges do not split it. The outline and the edges are filled in as thin lines and the space they enclose is found, as for walls. */
export function splitDrawnRoom(outline: Pt[], edges: Pt[][], mpp: number, drawnId?: string): DetectedRoom[] | null {
  if (outline.length < 3 || !edgesTouch(outline, edges)) return null
  // only the part of each edge that is inside the room matters, but the whole edge is fine: outside the outline it encloses nothing
  const r = detectRooms([], { mpp, edges: [[...outline, outline[0]], ...edges], edgesMakeRooms: true })
  // the room itself: only the pieces inside the outline (an edge running outside it could enclose something with the outline)
  const pieces = r.rooms.filter(p => pointInPolygon(p.labelAt, outline))
  if (pieces.length < 2) return null
  return pieces.map(p => ({ ...p, ...(drawnId ? { drawnId } : {}) }))
}

// ── Naming and describing the rooms ──────────────────────────────────────────────────────────────────────────────────

export interface RoomKind { id: string; label: string; /** a room that gets wet: tiled and tanked */ wet: boolean }
export const ROOM_KINDS: RoomKind[] = [
  { id: 'kitchen', label: 'Kitchen', wet: false }, { id: 'living', label: 'Living room', wet: false }, { id: 'dining', label: 'Dining room', wet: false },
  { id: 'bedroom', label: 'Bedroom', wet: false }, { id: 'bathroom', label: 'Bathroom', wet: true }, { id: 'ensuite', label: 'En-suite', wet: true },
  { id: 'wc', label: 'WC / cloakroom', wet: true }, { id: 'utility', label: 'Utility room', wet: true }, { id: 'hall', label: 'Hall / landing', wet: false },
  { id: 'study', label: 'Study / office', wet: false }, { id: 'garage', label: 'Garage', wet: false }, { id: 'other', label: 'Other', wet: false },
]
export const ROOM_KIND_BY_ID: Record<string, RoomKind> = Object.fromEntries(ROOM_KINDS.map(k => [k.id, k]))

/** A name (and kind) given to the room that contains this point; it follows the room if the walls are changed. */
export interface RoomLabel { id: string; x: number; y: number; name: string; /** the level it is on (undefined = the first level) */ levelId?: string; kind?: string; /** the ceiling height, m (2.4 when not given) */ heightM?: number }
export const DEFAULT_ROOM_HEIGHT_M = 2.4

/**
 * The label that belongs to each room, by room index; -1 where a room has none. A name belongs to the smallest room its point is in, so a room drawn inside a bigger space keeps its own name and the
 * space keeps its. A room found from walls takes the first of its names; a drawn room the one nearest its middle.
 */
export function labelIndexForRooms(rooms: { polygon: Pt[]; drawnId?: string; labelAt?: Pt }[], labels: RoomLabel[]): number[] {
  const owner = labels.map(l => roomIndexAt(rooms, l))
  return rooms.map((r, i) => {
    let best = -1, near = Infinity
    labels.forEach((l, k) => {
      if (owner[k] !== i) return
      const d = r.drawnId && r.labelAt ? Math.hypot(l.x - r.labelAt.x, l.y - r.labelAt.y) : 0
      if (best < 0 || d < near) { best = k; near = d }
    })
    return best
  })
}

// ── The name written in a room ──────────────────────────────────────────────────────────────────────────────────
export const ROOM_TEXT_MIN = 7, ROOM_TEXT_MAX = 14

/**
 * How big to write a room's name and area so they fit in it at this zoom: the size in SCREEN pixels, between ROOM_TEXT_MIN and ROOM_TEXT_MAX, and whether to turn the
 * words on their side (a narrow, deep room). The words never disappear from a room that can be seen: null only when the room is a speck on the screen.
 * `lines` are the name first, then the lines under it (written a little smaller).
 */
export function roomTextFit(lines: string[], polygon: Pt[], zoom: number): { size: number; turned: boolean; widthPx: number; heightPx: number } | null {
  const xs = polygon.map(p => p.x), ys = polygon.map(p => p.y)
  const w = (Math.max(...xs) - Math.min(...xs)) * zoom, h = (Math.max(...ys) - Math.min(...ys)) * zoom
  if (!(Math.max(w, h) >= 14)) return null
  // what the words take up for each pixel of text size
  const wide = Math.max(1, ...lines.map((l, i) => l.length * (i === 0 ? 0.62 : 0.54)))
  const high = 1.2 * Math.max(1, lines.length) + 0.1
  const flat = Math.min((w - 6) / wide, (h - 4) / high)
  const onSide = Math.min((h - 6) / wide, (w - 4) / high)
  const turned = flat < 10 && onSide > flat * 1.25 && onSide > ROOM_TEXT_MIN * 0.8
  const size = Math.round(Math.max(ROOM_TEXT_MIN, Math.min(ROOM_TEXT_MAX, turned ? onSide : flat)) * 10) / 10
  return { size, turned, widthPx: wide * size, heightPx: high * size }
}

// ── A room drawn where the walls already make one ────────────────────────────────────────────────────────────────────
/** About how much of the outline `a` lies inside the outline `b`, 0 to 1 */
export function shareInside(a: Pt[], b: Pt[], n = 40): number {
  const x0 = Math.min(...a.map(p => p.x)), x1 = Math.max(...a.map(p => p.x)), y0 = Math.min(...a.map(p => p.y)), y1 = Math.max(...a.map(p => p.y))
  let all = 0, hit = 0
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const q = { x: x0 + ((x1 - x0) * (i + 0.5)) / n, y: y0 + ((y1 - y0) * (j + 0.5)) / n }
    if (!pointInPolygon(q, a)) continue
    all++
    if (pointInPolygon(q, b)) hit++
  }
  return all ? hit / all : 0
}

/** a room found from walls is "inside" a drawn one when nearly all of it is */
export const MOSTLY_INSIDE = 0.85

/**
 * Is a drawn room one the walls now make, so that it is the same room twice and the walls' room wins? Yes when the rooms found from walls that lie inside it make up most of it.
 * A room drawn inside a bigger space (the kitchen end of an open plan, a garage not quite closed off) is NOT: it is a room of its own, and is cut out of that space.
 */
export function madeByWalls(drawn: Pt[], found: { polygon: Pt[] }[], /** the plan's scale, when known: lets an outline drawn round the OUTSIDE of a small room's walls count as that room */ mpp?: number): boolean {
  const slack = mpp && mpp > 0 ? 0.45 / mpp : 0
  const box = (p: Pt[]) => [Math.min(...p.map(q => q.x)), Math.min(...p.map(q => q.y)), Math.max(...p.map(q => q.x)), Math.max(...p.map(q => q.y))]
  const d = box(drawn)
  let cover = 0
  for (const f of found) {
    if (shareInside(f.polygon, drawn) < MOSTLY_INSIDE) continue
    // one walled room whose every side is within a wall's thickness of the outline's
    if (box(f.polygon).every((v, i) => Math.abs(v - d[i]) <= slack)) return true
    cover += shareInside(drawn, f.polygon)
  }
  return cover >= 0.7
}

/** The rooms the walls make once the drawn rooms of their own (`cuts`) are taken out of them. A walled room standing inside a drawn one stays as it is. */
export function roomsAroundDrawn(wallSolids: Pt[][][], whole: DetectedRoom[], o: { mpp: number; edges?: Pt[][]; cuts: Pt[][] }): DetectedRoom[] {
  if (o.cuts.length === 0 || whole.length === 0) return whole
  const walled = whole.filter(w => o.cuts.some(c => shareInside(w.polygon, c) >= MOSTLY_INSIDE))
  const rest = detectRooms(wallSolids, { mpp: o.mpp, edges: o.edges, cuts: o.cuts }).rooms
  return sortRooms([...rest, ...walled], o.mpp)
}

/** A point for a room's name that is in `room` and clear of the rooms drawn inside it: the roomiest there is, or null when nothing is left */
export function pointClearOf(room: Pt[], cuts: Pt[][]): Pt | null {
  const x0 = Math.min(...room.map(p => p.x)), x1 = Math.max(...room.map(p => p.x)), y0 = Math.min(...room.map(p => p.y)), y1 = Math.max(...room.map(p => p.y))
  const outlines = [room, ...cuts]
  let best: Pt | null = null, bestD = -1
  const N = 40
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const q = { x: x0 + ((x1 - x0) * (i + 0.5)) / N, y: y0 + ((y1 - y0) * (j + 0.5)) / N }
    if (!pointInPolygon(q, room) || cuts.some(c => pointInPolygon(q, c))) continue
    let d = Infinity
    for (const line of outlines) for (let k = 0; k < line.length; k++) d = Math.min(d, distToSegment(q, line[k], line[(k + 1) % line.length]))
    if (d > bestD) { bestD = d; best = q }
  }
  return best
}

/** A room as the by-room calculators are given it */
export interface PlanRoomInfo {
  /** stable while the room keeps its name: the label's id */
  id: string
  name: string
  kind?: string
  areaM2: number
  perimeterM: number
  lengthM: number
  widthM: number
  heightM: number
  doors: number
  windows: number
  /** the total width of the doors, m, and their area, m² */
  doorWidthM: number
  doorAreaM2: number
  /** the total area of the windows, m² */
  windowAreaM2: number
}

export interface RoomWithOpenings { doors: number; windows: number; doorWidthM: number; doorAreaM2: number; windowAreaM2: number }

/** Every room with its name (or "Room 3"), kind, height and the doors and windows that open into it. Rooms with no label get an id from where they are, so they can still be fed to a calculator. */
export function describeRooms(rooms: DetectedRoom[], labels: RoomLabel[], openings: RoomWithOpenings[]): PlanRoomInfo[] {
  const li = labelIndexForRooms(rooms, labels)
  return rooms.map((r, i) => {
    const l = li[i] >= 0 ? labels[li[i]] : undefined
    const o = openings[i] ?? { doors: 0, windows: 0, doorWidthM: 0, doorAreaM2: 0, windowAreaM2: 0 }
    return {
      id: l?.id ?? `auto-${Math.round(r.labelAt.x / 10)}-${Math.round(r.labelAt.y / 10)}`,
      name: l?.name?.trim() || `Room ${i + 1}`,
      kind: l?.kind,
      areaM2: +r.areaM2.toFixed(2), perimeterM: +r.perimeterM.toFixed(2), lengthM: +r.lengthM.toFixed(2), widthM: +r.widthM.toFixed(2),
      heightM: l?.heightM && l.heightM > 0 ? l.heightM : DEFAULT_ROOM_HEIGHT_M,
      doors: o.doors, windows: o.windows, doorWidthM: +o.doorWidthM.toFixed(2), doorAreaM2: +o.doorAreaM2.toFixed(2), windowAreaM2: +o.windowAreaM2.toFixed(2),
    }
  })
}
