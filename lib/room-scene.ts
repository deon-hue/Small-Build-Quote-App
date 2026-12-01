// The Take-off 3D view of ONE room: its floor, ceiling and walls (with the doors and windows in them) and the symbols standing in it, as flat-shaded shapes, plus the camera that looks at them. Pure, so it can be
// tested; takeoff/components/Room3dModal.tsx paints it. A simple model to show the layout, not a drawing to build from, and it prices nothing.
// The room's coordinates are metres: x to the right on the plan, z down the plan, y up, with 0,0 in the middle of the room on the floor.

import { openingsOnFace, type Face, type FaceOpeningIn, type FaceOpening } from './wall-elevation'
import { offsetPolyline, signedArea } from './wall-drawing'
import { LAYOUT_SYMBOL_BY_ID, type PlanSymbol } from './layout-symbols'
import { Maker, emptyPart, type Part, type V3, type XY } from './room-scene-mesh'
import { symbolSolid } from './room-scene-symbols'
import { ART } from './wall-elevation-art'

type Pt = { x: number; y: number }

export interface SceneInput {
  /** the room's outline, plan pixels */
  polygon: Pt[]
  /** its walls seen from inside (roomFaces) */
  faces: Face[]
  /** where there really is a wall (the faces of the drawn walls): a side of the room with none (open to the next space) is left open */
  wallLines: [Pt, Pt][]
  heightMm: number
  symbols: PlanSymbol[]
  openings: FaceOpeningIn[]
  mpp: number
}

/** one piece of the scene and when it is painted: always, only with the ceiling on, or (a wall) only while you stand on its room side, so you can step outside and look in */
export interface ScenePart { part: Part; kind: 'always' | 'ceiling' | 'wall'; wall?: { x: number; z: number; nx: number; nz: number } }
export interface Footprint { id: string; typeId: string; points: XZ[]; centre: XZ; heightM: number }
export interface XZ { x: number; z: number }
export interface Scene { parts: ScenePart[]; floor: XZ[]; heightM: number; items: Footprint[] }

const WALL = '#efe9de', REVEAL = '#e4ded2', SKY = '#bfdcf2', FLOOR = '#c4a47b', CEILING = '#f8f7f3', GROUND = '#d8d5cf', WHITE = '#fbfbfa'

const inside = (p: Pt, poly: Pt[]) => poly.reduce((hit, a, i) => { const b = poly[(i + poly.length - 1) % poly.length]; return (a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !hit : hit }, false)

/** the stretches of a face (mm along it) that have a wall behind them */
export function wallStretches(f: Face, lines: [Pt, Pt][], mpp: number): [number, number][] {
  const dx = f.b.x - f.a.x, dy = f.b.y - f.a.y, l = Math.hypot(dx, dy)
  if (l < 1e-6) return []
  const d = { x: dx / l, y: dy / l }, L = l * mpp * 1000
  const found: [number, number][] = []
  for (const [p, q] of lines) {
    const el = Math.hypot(q.x - p.x, q.y - p.y)
    if (el < 1e-6) continue
    const e = { x: (q.x - p.x) / el, y: (q.y - p.y) / el }
    if (Math.abs(d.x * e.y - d.y * e.x) > 0.1) continue
    const u1 = (p.x - f.a.x) * d.x + (p.y - f.a.y) * d.y, u2 = (q.x - f.a.x) * d.x + (q.y - f.a.y) * d.y
    const from = Math.max(0, Math.min(u1, u2)), to = Math.min(l, Math.max(u1, u2))
    if (to - from <= 0.02 / mpp) continue
    const at = { x: f.a.x + d.x * (from + to) / 2, y: f.a.y + d.y * (from + to) / 2 }
    if (Math.abs((at.x - p.x) * -e.y + (at.y - p.y) * e.x) * mpp > 0.12) continue
    // a wall runs on into the corner, where its drawn line may stop short by up to its thickness
    found.push([Math.max(0, from * mpp * 1000 - 360), Math.min(L, to * mpp * 1000 + 360)])
  }
  found.sort((a, b) => a[0] - b[0])
  const out: [number, number][] = []
  for (const s of found) { const last = out[out.length - 1]; if (last && s[0] <= last[1] + 5) last[1] = Math.max(last[1], s[1]); else out.push([...s]) }
  return out
}

/** the solid pieces of a stretch of wall round its openings: [from, to, bottom, top] in mm */
export function wallPieces(stretch: [number, number], openings: FaceOpening[], height: number): [number, number, number, number][] {
  const [s, e] = stretch
  const cuts = Array.from(new Set([s, e, ...openings.flatMap(o => [o.fromMm, o.toMm]).filter(v => v > s && v < e)])).sort((a, b) => a - b)
  const out: [number, number, number, number][] = []
  for (let i = 0; i + 1 < cuts.length; i++) {
    const p = cuts[i], q = cuts[i + 1], mid = (p + q) / 2
    let at = 0
    for (const o of openings.filter(o => o.fromMm < mid && o.toMm > mid).sort((a, b) => a.bottomMm - b.bottomMm)) {
      if (o.bottomMm > at) out.push([p, q, at, o.bottomMm])
      at = Math.max(at, o.topMm)
    }
    if (height > at) out.push([p, q, at, height])
  }
  return out
}

/** a door, window or opening set into the wall. In the maker: x along the wall, y INTO the wall, z up */
function fitOpening(m: Maker, o: FaceOpening, T: number, H: number) {
  const x0 = o.fromMm, x1 = o.toMm, z0 = o.bottomMm, z1 = o.topMm, w = x1 - x0, h = z1 - z0
  if (w < 40 || h < 40) return
  const k = o.kind
  const mid: V3 = [(x0 + x1) / 2, T / 2, (z0 + z1) / 2]
  // the reveals round the hole
  const reveal = (a: V3, b: V3, c: V3, d: V3, shade: number) => m.quad(a, b, c, d, REVEAL, [mid[0] * 2 - (a[0] + c[0]) / 2, a[1], mid[2] * 2 - (a[2] + c[2]) / 2], { shade })
  reveal([x0, 0, z0], [x0, T, z0], [x0, T, z1], [x0, 0, z1], 0.84)
  reveal([x1, 0, z0], [x1, T, z0], [x1, T, z1], [x1, 0, z1], 0.9)
  reveal([x0, 0, z1], [x1, 0, z1], [x1, T, z1], [x0, T, z1], 0.8)
  if (z0 > 0) reveal([x0, 0, z0], [x1, 0, z0], [x1, T, z0], [x0, T, z0], 0.97)
  const frame = (y: number, f: number, hex: string, bottom = true) => {
    m.box(x0, x0 + f, y, y + 60, z0, z1, hex); m.box(x1 - f, x1, y, y + 60, z0, z1, hex)
    m.box(x0 + f, x1 - f, y, y + 60, z1 - f, z1, hex)
    if (bottom) m.box(x0 + f, x1 - f, y, y + 60, z0, z0 + f, hex)
  }
  if (k === 'structural') {
    m.quad([x0, T, z0], [x1, T, z0], [x1, T, z1], [x0, T, z1], '#8e99a4', [mid[0], T + 100, mid[2]], { shade: 1 })
    if (H - z1 > 30) m.box(x0 - Math.min(150, x0), x1 + 150, -6, T, z1, Math.min(H, z1 + 220), '#7c93ad')
    return
  }
  if (k === 'door-garage') {
    for (let z = z0, i = 0; z < z1 - 1; z += 220, i++) m.box(x0, x1, T * 0.5 + (i % 2) * 6, T * 0.5 + 40, z, Math.min(z1, z + 214), ART.steel)
    return
  }
  const glazed = o.isWindow || k === 'door-side-panel' || k === 'door-french' || k === 'door-bifold' || k === 'door-sliding'
  if (glazed) {
    const y = Math.max(20, T * 0.5)
    const panes = k === 'door-french' ? 2 : k === 'door-bifold' ? Math.max(2, Math.round(w / 800)) : k === 'door-sliding' ? Math.max(2, Math.round(w / 1200)) : k === 'door-side-panel' ? 1 : Math.max(1, Math.round(w / 700))
    m.quad([x0, y + 45, z0], [x1, y + 45, z0], [x1, y + 45, z1], [x0, y + 45, z1], SKY, [mid[0], y + 200, mid[2]], { shade: 1 })
    frame(y - 15, 60, WHITE)
    for (let i = 1; i < panes; i++) { const x = x0 + (w * i) / panes; m.box(x - 30, x + 30, y - 12, y + 45, z0 + 60, z1 - 60, WHITE) }
    if (o.isWindow && z0 > 0) m.box(x0 - 40, x1 + 40, -35, y, Math.max(0, z0 - 28), z0, WHITE)
    if (!o.isWindow && k !== 'door-side-panel') m.box(x0 + w / 2 - 50, x0 + w / 2 - 30, y - 50, y - 15, z0 + 950, z0 + 1150, ART.handle)
    return
  }
  const external = !k.startsWith('door-int-')
  const y = Math.max(12, external ? T * 0.45 : Math.min(T * 0.35, T - 45))
  const leaves = k.includes('double') || k === 'door-french' ? 2 : 1
  frame(y - 5, 40, WHITE, false)
  const lw = (w - 80) / leaves
  for (let i = 0; i < leaves; i++) {
    const a = x0 + 40 + i * lw, b = a + lw
    m.box(a + 3, b - 3, y, y + 44, z0 + 8, z1 - 43, external ? '#d9d2c3' : WHITE)
    if (lw > 300 && h > 900) { m.box(a + 90, b - 90, y - 8, y, z0 + 160, z0 + h * 0.4, external ? '#d1c9b8' : '#f1f1ee'); m.box(a + 90, b - 90, y - 8, y, z0 + h * 0.47, z1 - 190, external ? '#d1c9b8' : '#f1f1ee') }
    const hx = leaves === 2 ? (i === 0 ? b - 90 : a + 30) : b - 110
    m.box(hx, hx + 70, y - 55, y - 30, z0 + 1030, z0 + 1052, ART.handle)
    m.box(hx + 24, hx + 40, y - 30, y, z0 + 1032, z0 + 1050, ART.handle, { plain: true })
  }
  // the architrave round it, on the room's face
  m.box(x0 - 60, x0, -16, 0, z0, Math.min(H, z1 + 60), WHITE); m.box(x1, x1 + 60, -16, 0, z0, Math.min(H, z1 + 60), WHITE)
  if (H > z1) m.box(x0, x1, -16, 0, z1, Math.min(H, z1 + 60), WHITE)
}

const WORKTOP_UNITS = new Set(['k-base', 'k-drawers', 'k-sink', 'k-hob', 'k-corner'])
const UNDER_WORKTOP = new Set(['a-dishwasher', 'a-washer', 'a-dryer'])

/** the appliances standing in a row with base units, which the worktop carries on over */
export function underWorktop(symbols: PlanSymbol[], mpp: number): Set<string> {
  const covered = new Set<string>()
  const beside = (a: PlanSymbol, b: PlanSymbol) => {
    const turn = Math.abs((((a.rot - b.rot) % 360) + 540) % 360 - 180)
    if (turn > 3) return false
    const r = (a.rot * Math.PI) / 180, dx = (b.x - a.x) * mpp * 1000, dy = (b.y - a.y) * mpp * 1000
    const along = dx * Math.cos(r) + dy * Math.sin(r), across = -dx * Math.sin(r) + dy * Math.cos(r)
    return Math.abs(along) <= (a.widthMm + b.widthMm) / 2 + 60 && Math.abs(across) <= 150
  }
  let grew = true
  while (grew) {
    grew = false
    for (const s of symbols) {
      if (!UNDER_WORKTOP.has(s.typeId) || covered.has(s.id)) continue
      if (symbols.some(q => q.id !== s.id && (WORKTOP_UNITS.has(q.typeId) || covered.has(q.id)) && beside(s, q))) { covered.add(s.id); grew = true }
    }
  }
  return covered
}

export function buildRoomScene(input: SceneInput): Scene {
  const { polygon, faces, wallLines, symbols, openings, mpp } = input
  const H = Math.max(1500, input.heightMm)
  const xs = polygon.map(p => p.x), ys = polygon.map(p => p.y)
  const ox = (Math.min(...xs) + Math.max(...xs)) / 2, oy = (Math.min(...ys) + Math.max(...ys)) / 2
  const world = (p: Pt): XZ => ({ x: (p.x - ox) * mpp, z: (p.y - oy) * mpp })
  const parts: ScenePart[] = []
  const add = (kind: ScenePart['kind'], wall?: ScenePart['wall']) => { const part = emptyPart(); parts.push({ part, kind, ...(wall ? { wall } : {}) }); return part }
  const flatMaker = (part: Part) => new Maker(part, (x, y, z) => [x, z, y])

  // the ground outside, so an open side does not look onto nothing
  const ground = flatMaker(add('always'))
  ground.quad([-30, -30, -0.03], [30, -30, -0.03], [30, 30, -0.03], [-30, 30, -0.03], GROUND, [0, 0, -1], { shade: 1, plain: true })

  // the floor and ceiling, carried a little under the walls
  const grown = offsetPolyline(polygon, (-Math.sign(signedArea(polygon)) || 1) * (0.04 / mpp), true)
  const outline = grown.map(world)
  const flat = outline.map(p => ({ x: p.x, y: p.z }))
  const floorPart = add('always')
  flatMaker(floorPart).face(outline.map(p => [p.x, 0, p.z] as V3), flat, FLOOR, [0, 1, 0], { shade: 0.98, plain: true })
  // floor boards along the longer way of the room
  {
    const m = flatMaker(floorPart)
    const along = Math.max(...flat.map(p => p.x)) - Math.min(...flat.map(p => p.x)) >= Math.max(...flat.map(p => p.y)) - Math.min(...flat.map(p => p.y))
    const q = flat.map(p => (along ? p : { x: p.y, y: p.x }))
    for (let c = Math.min(...q.map(p => p.y)) + 0.19; c < Math.max(...q.map(p => p.y)); c += 0.19) {
      const hits = q.flatMap((a, i) => { const b = q[(i + 1) % q.length]; return (a.y > c) !== (b.y > c) ? [a.x + ((c - a.y) / (b.y - a.y)) * (b.x - a.x)] : [] }).sort((a, b) => a - b)
      for (let i = 0; i + 1 < hits.length; i += 2) m.edge(along ? [hits[i], 0.002, c] : [c, 0.002, hits[i]], along ? [hits[i + 1], 0.002, c] : [c, 0.002, hits[i + 1]], [0.45, 0.34, 0.22], 0.38)
    }
  }
  flatMaker(add('ceiling')).face(outline.map(p => [p.x, H / 1000, p.z] as V3), flat, CEILING, [0, -1, 0], { shade: 0.97 })

  // the walls
  for (const f of faces) {
    const stretches = wallStretches(f, wallLines, mpp)
    if (!stretches.length) continue
    const A = world(f.a), B = world(f.b), l = Math.hypot(B.x - A.x, B.z - A.z)
    const d = { x: (B.x - A.x) / l, z: (B.z - A.z) / l }, n = { x: f.n.x, z: f.n.y }
    const part = add('wall', { x: A.x, z: A.z, nx: n.x, nz: n.z })
    const m = new Maker(part, (x, y, z) => [A.x + (d.x * x - n.x * y) / 1000, z / 1000, A.z + (d.z * x - n.z * y) / 1000])
    const holes = openingsOnFace(f, openings, mpp, H)
    const shade = 0.86 + 0.12 * Math.max(0, n.x * 0.55 + n.z * 0.62)
    const behind: V3 = [0, 1000, 0]
    for (const stretch of stretches) {
      for (const [p, q, z0, z1] of wallPieces(stretch, holes, H)) m.quad([p, 0, z0], [q, 0, z0], [q, 0, z1], [p, 0, z1], WALL, behind, { shade, plain: true })
      for (const z of [0, H]) m.edge(m.place(stretch[0], 0, z), m.place(stretch[1], 0, z))
      for (const x of stretch) m.edge(m.place(x, 0, 0), m.place(x, 0, H))
      // skirting, broken at the doorways
      let at = stretch[0]
      for (const o of [...holes.filter(o => o.bottomMm === 0), { fromMm: stretch[1], toMm: stretch[1] }].sort((a, b) => a.fromMm - b.fromMm)) {
        const to = Math.min(o.fromMm, stretch[1])
        if (to - at > 20) m.box(at, to, -15, 0, 0, 100, WHITE)
        at = Math.max(at, o.toMm)
      }
    }
    for (const o of holes) {
      const src = openings.find(q => q.id === o.id)
      const T = Math.min(450, Math.max(70, src ? (src.band.hi - src.band.lo) * mpp * 1000 : 100))
      fitOpening(m, o, T, H)
    }
  }

  // the things in the room
  const items: Footprint[] = []
  const covered = underWorktop(symbols, mpp)
  for (const s of symbols) {
    const t = LAYOUT_SYMBOL_BY_ID[s.typeId]
    if (!t || !inside(s, polygon)) continue
    const at = world(s), r = (s.rot * Math.PI) / 180, c = Math.cos(r), sn = Math.sin(r)
    const place = (x: number, y: number, z: number): V3 => { const lx = s.mirrored ? -x : x; return [at.x + (lx * c - y * sn) / 1000, z / 1000, at.z + (lx * sn + y * c) / 1000] }
    const part = add('always')
    const m = new Maker(part, place)
    const X = s.widthMm / 2, Y = s.depthMm / 2
    const corners = [[-X, -Y], [X, -Y], [X, Y], [-X, Y]].map(([x, y]) => { const p = place(x, y, 0); return { x: p[0], z: p[2] } })
    const low = t.fromFloorMm ?? 0
    // a soft patch under what stands on the floor, so it sits on it
    if (low === 0 && t.category !== 'stairs') m.quad([-X - 40, -Y - 40, 4], [X + 40, -Y - 40, 4], [X + 40, Y + 40, 4], [-X - 40, Y + 40, 4], '#000000', [0, 0, -100], { shade: 1, alpha: 0.13 })
    symbolSolid(m, s, H)
    if (covered.has(s.id)) m.box(-X, X, -Y, Y + 20, 860, 900, ART.worktop)
    items.push({ id: s.id, typeId: s.typeId, points: corners, centre: at, heightM: Math.min(H, low + t.heightMm) / 1000 })
  }
  return { parts, floor: polygon.map(world), heightM: H / 1000, items }
}

// ── the camera ────────────────────────────────────────────────────────────────────────────────────────────
export interface Camera {
  x: number
  z: number
  /** eye height, m */
  eye: number
  /** the way you look on the plan, radians (0 = to the right, a quarter turn = down the plan) */
  yaw: number
  /** looking up or down: the picture is moved rather than the camera tipped, so upright lines stay upright (positive shows more floor) */
  shift: number
  /** how wide the view is, degrees across */
  fov: number
}
export const DEFAULT_CAMERA = { eye: 1.6, shift: 0.18, fov: 85 }

/** the camera as a 4x4 matrix (column by column, as the graphics card wants it) */
export function viewMatrix(cam: Camera, aspect: number): Float32Array {
  const t = Math.tan((cam.fov * Math.PI) / 360), fx = 1 / t, fy = aspect / t
  const f = { x: Math.cos(cam.yaw), z: Math.sin(cam.yaw) }, r = { x: -f.z, z: f.x }
  const near = 0.05, far = 120, A = -(far + near) / (far - near), B = (-2 * far * near) / (far - near)
  const fe = f.x * cam.x + f.z * cam.z, re = r.x * cam.x + r.z * cam.z
  const rows = [
    [fx * r.x, 0, fx * r.z, -fx * re],
    [cam.shift * f.x, fy, cam.shift * f.z, -(cam.shift * fe + fy * cam.eye)],
    [-A * f.x, 0, -A * f.z, A * fe + B],
    [f.x, 0, f.z, -fe],
  ]
  const out = new Float32Array(16)
  for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) out[col * 4 + row] = rows[row][col]
  return out
}

/** where a point of the room lands in the picture: x -1 (left) to 1 (right), y -1 (bottom) to 1 (top); `ahead` is how far in front of you it is */
export function projectPoint(m: Float32Array, p: V3): { x: number; y: number; ahead: number } {
  const at = (row: number) => m[row] * p[0] + m[4 + row] * p[1] + m[8 + row] * p[2] + m[12 + row]
  const w = at(3)
  return { x: at(0) / w, y: at(1) / w, ahead: w }
}

/** is a piece of the scene painted from where the camera stands */
export function partShows(p: ScenePart, cam: Camera, ceiling: boolean): boolean {
  if (p.kind === 'ceiling') return ceiling && cam.eye < 10
  if (p.kind === 'wall' && p.wall) return (cam.x - p.wall.x) * p.wall.nx + (cam.z - p.wall.z) * p.wall.nz > -0.02
  return true
}

const within = (p: XZ, poly: XZ[]) => inside({ x: p.x, y: p.z }, poly.map(q => ({ x: q.x, y: q.z })))

/** how far a point is from a shape on the floor (0 inside it) */
export function distanceTo(p: XZ, poly: XZ[]): number {
  if (within(p, poly)) return 0
  return Math.min(...poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)) : 0
    return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t)
  }))
}

/**
 * Where to stand to start with, best first: in a corner or against a side, looking at what is in the room, where most of it is in view and nothing tall is right in front of your nose. In a very small room you
 * stand a little further back, outside it (the wall in the way is not painted).
 */
export function startViews(scene: Pick<Scene, 'floor' | 'items'>): { x: number; z: number; yaw: number }[] {
  const floor = scene.floor
  const mid = { x: floor.reduce((s, p) => s + p.x, 0) / floor.length, z: floor.reduce((s, p) => s + p.z, 0) / floor.length }
  const weight = (i: Footprint) => Math.max(0.05, Math.hypot(i.points[1].x - i.points[0].x, i.points[1].z - i.points[0].z) * Math.hypot(i.points[2].x - i.points[1].x, i.points[2].z - i.points[1].z)) * (0.4 + i.heightM)
  const total = scene.items.reduce((s, i) => s + weight(i), 0)
  const target = total ? { x: scene.items.reduce((s, i) => s + i.centre.x * weight(i), 0) / total, z: scene.items.reduce((s, i) => s + i.centre.z * weight(i), 0) / total } : mid
  const spots = [...floor, ...floor.map((p, i) => ({ x: (p.x + floor[(i + 1) % floor.length].x) / 2, z: (p.z + floor[(i + 1) % floor.length].z) / 2 }))]
  const half = (DEFAULT_CAMERA.fov * Math.PI) / 360
  const views = spots.map(p => {
    const l = Math.hypot(mid.x - p.x, mid.z - p.z) || 1, k = Math.min(0.35, l) / l
    let x = p.x + (mid.x - p.x) * k, z = p.z + (mid.z - p.z) * k
    const far = Math.hypot(target.x - x, target.z - z)
    const yaw = Math.atan2(target.z - z, target.x - x)
    const back = far < 1.8 ? 2.2 - far : 0
    x -= Math.cos(yaw) * back; z -= Math.sin(yaw) * back
    // how much of what is in the room is in the picture from here, not counting what is almost touching you
    const seen = total ? scene.items.reduce((s, i) => {
      const dx = i.centre.x - x, dz = i.centre.z - z, turn = Math.atan2(Math.sin(Math.atan2(dz, dx) - yaw), Math.cos(Math.atan2(dz, dx) - yaw))
      return s + (Math.abs(turn) < half && Math.hypot(dx, dz) > 0.9 ? weight(i) : 0)
    }, 0) / total : 0
    // something tall close in front fills the picture: the more of the width it takes, the worse the spot
    const crowded = scene.items.reduce((worst, i) => {
      if (i.heightM <= 1.2) return worst
      const near = distanceTo({ x, z }, i.points)
      if (near < 0.7) return 1
      if (near > 2) return worst
      const turns = i.points.map(p => { const a = Math.atan2(p.z - z, p.x - x) - yaw; return Math.max(-half, Math.min(half, Math.atan2(Math.sin(a), Math.cos(a)))) })
      return Math.max(worst, ((Math.max(...turns) - Math.min(...turns)) / (2 * half)) * (2 - near))
    }, 0)
    const outside = within({ x, z }, floor) ? 0 : 1.5
    return { x, z, yaw, far, score: seen * 3 + Math.min(far + back, 4) * 0.5 - crowded * 4 - back * 0.8 - outside }
  }).filter(v => v.far > 0.05).sort((a, b) => b.score - a.score)
  const out: { x: number; z: number; yaw: number }[] = []
  for (const v of views) {
    if (out.every(o => Math.hypot(o.x - v.x, o.z - v.z) > 0.9)) out.push({ x: v.x, z: v.z, yaw: v.yaw })
    if (out.length === 6) break
  }
  if (!out.length) out.push({ x: mid.x - 2.2, z: mid.z, yaw: 0 })
  return out
}

/** walking: forward and sideways from where you face, kept within a few metres of the room */
export function walk(cam: Camera, floor: XZ[], forward: number, side = 0): Camera {
  const xs = floor.map(p => p.x), zs = floor.map(p => p.z)
  const hold = (v: number, lo: number, hi: number) => Math.min(hi + 3.5, Math.max(lo - 3.5, v))
  return {
    ...cam,
    x: hold(cam.x + Math.cos(cam.yaw) * forward - Math.sin(cam.yaw) * side, Math.min(...xs), Math.max(...xs)),
    z: hold(cam.z + Math.sin(cam.yaw) * forward + Math.cos(cam.yaw) * side, Math.min(...zs), Math.max(...zs)),
  }
}

export type { XY }
