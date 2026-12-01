// The building blocks of the Take-off 3D room view: flat-shaded boxes, prisms, rods and panes turned into triangles and outline lines. Pure (no browser), so it can be tested.
// A vertex is x, y, z (metres, y up), then red, green, blue and see-through (0..1). The shade of each face is worked into its colour here, so the screen only has to paint.

export type V3 = [number, number, number]
export type XY = { x: number; y: number }
export const VERTEX = 7

export interface Part {
  tri: number[]
  glass: number[]
  line: number[]
}
export const emptyPart = (): Part => ({ tri: [], glass: [], line: [] })

const LIGHT: V3 = (() => { const v: V3 = [0.42, 0.78, 0.47]; const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l] })()
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const unit3 = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

export function rgb(hex: string): V3 {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]
}
/** how bright a face is, from the way it faces */
export const shadeOf = (n: V3) => 0.8 + 0.2 * Math.max(0, dot(unit3(n), LIGHT))

/** a simple polygon (no holes) cut into triangles, as index triples */
export function triangulate(poly: XY[]): [number, number, number][] {
  const n = poly.length
  if (n < 3) return []
  const area = poly.reduce((s, p, i) => { const q = poly[(i + 1) % n]; return s + p.x * q.y - q.x * p.y }, 0)
  const sign = area >= 0 ? 1 : -1
  const turn = (a: XY, b: XY, c: XY) => ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) * sign
  const idx = poly.map((_, i) => i)
  const out: [number, number, number][] = []
  let guard = 0
  while (idx.length > 3 && guard++ < n * n) {
    let cut = false
    for (let k = 0; k < idx.length; k++) {
      const i = idx[(k + idx.length - 1) % idx.length], j = idx[k], l = idx[(k + 1) % idx.length]
      const a = poly[i], b = poly[j], c = poly[l]
      if (turn(a, b, c) <= 1e-12) continue
      if (idx.some(m => m !== i && m !== j && m !== l && turn(a, b, poly[m]) >= 0 && turn(b, c, poly[m]) >= 0 && turn(c, a, poly[m]) >= 0)) continue
      out.push([i, j, l]); idx.splice(k, 1); cut = true
      break
    }
    if (!cut) { // a point on a straight edge, or a pinched shape: drop one and carry on
      idx.splice(0, 1)
    }
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]])
  return out
}

export interface Look {
  /** no outline round it */
  plain?: boolean
  /** see-through, 0..1 (1 = solid) */
  alpha?: number
  /** a fixed brightness instead of the one its facing gives */
  shade?: number
}

/**
 * Adds shapes to a part. Everything is given in the maker's own coordinates (x, y across the floor, z up) and `place` turns a point of those into the room's (metres, y up).
 */
export class Maker {
  constructor(readonly part: Part, readonly place: (x: number, y: number, z: number) => V3) {}

  private tri3(a: V3, b: V3, c: V3, colour: V3, alpha: number) {
    const to = alpha < 1 ? this.part.glass : this.part.tri
    for (const p of [a, b, c]) to.push(p[0], p[1], p[2], colour[0], colour[1], colour[2], alpha)
  }
  edge(a: V3, b: V3, colour: V3 = [0.2, 0.19, 0.17], alpha = 0.42) {
    for (const p of [a, b]) this.part.line.push(p[0], p[1], p[2], colour[0], colour[1], colour[2], alpha)
  }
  /** a flat face given by its corners in the room's coordinates; `out` is the way it faces */
  face(points: V3[], flat: XY[], hex: string, out: V3, look: Look = {}) {
    const k = look.shade ?? shadeOf(out)
    const c = rgb(hex).map(v => v * k) as V3
    for (const [i, j, l] of triangulate(flat)) this.tri3(points[i], points[j], points[l], c, look.alpha ?? 1)
    if (!look.plain && (look.alpha ?? 1) >= 1) points.forEach((p, i) => this.edge(p, points[(i + 1) % points.length]))
  }
  /** four corners (maker's coordinates), facing away from \`from\` */
  quad(a: V3, b: V3, c: V3, d: V3, hex: string, from: V3, look: Look = {}) {
    const p = [a, b, c, d].map(q => this.place(q[0], q[1], q[2]))
    let n = cross(sub(p[1], p[0]), sub(p[3], p[0]))
    const centre = this.place(from[0], from[1], from[2])
    if (dot(n, sub(p[0], centre)) < 0) n = [-n[0], -n[1], -n[2]]
    this.face(p, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], hex, n, look)
  }
  /** an upright shape: a floor outline raised from z0 to z1 */
  prism(poly: XY[], z0: number, z1: number, hex: string, look: Look = {}) {
    if (poly.length < 3 || !(z1 > z0)) return
    const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length, cy = poly.reduce((s, p) => s + p.y, 0) / poly.length
    const mid = this.place(cx, cy, (z0 + z1) / 2)
    for (const z of [z0, z1]) {
      const p = poly.map(q => this.place(q.x, q.y, z))
      this.face(p, poly, hex, sub(this.place(cx, cy, z), mid), look)
    }
    const smooth = poly.length > 10
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length]
      const p = [this.place(a.x, a.y, z0), this.place(b.x, b.y, z0), this.place(b.x, b.y, z1), this.place(a.x, a.y, z1)]
      let n = cross(sub(p[1], p[0]), sub(p[3], p[0]))
      const m = this.place((a.x + b.x) / 2, (a.y + b.y) / 2, (z0 + z1) / 2)
      if (dot(n, sub(m, mid)) < 0) n = [-n[0], -n[1], -n[2]]
      // a round shape gets no upright lines
      this.face(p, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], hex, n, smooth ? { ...look, plain: true } : look)
      if (smooth && !look.plain) { this.edge(p[0], p[1]); this.edge(p[3], p[2]) }
    })
  }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, hex: string, look: Look = {}) {
    if (!(x1 > x0) || !(y1 > y0)) return
    this.prism([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], z0, z1, hex, look)
  }
  /** a round upright thing (an oval when ry is given) */
  round(cx: number, cy: number, r: number, z0: number, z1: number, hex: string, look: Look = {}, ry = r) {
    this.prism(Array.from({ length: 20 }, (_, i) => ({ x: cx + Math.cos((i * Math.PI) / 10) * r, y: cy + Math.sin((i * Math.PI) / 10) * ry })), z0, z1, hex, look)
  }
  /** a disc on an upright face looking along y: a washer's door, a dial */
  disc(cx: number, z: number, r: number, y0: number, y1: number, hex: string, look: Look = {}) {
    const ring = (y: number): V3[] => Array.from({ length: 20 }, (_, i) => this.place(cx + Math.cos((i * Math.PI) / 10) * r, y, z + Math.sin((i * Math.PI) / 10) * r))
    const flat = Array.from({ length: 20 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 10), y: Math.sin((i * Math.PI) / 10) }))
    const front = ring(y1), back = ring(y0)
    this.face(front, flat, hex, sub(this.place(cx, y1, z), this.place(cx, y0, z)), look)
    front.forEach((p, i) => { const j = (i + 1) % 20; this.face([back[i], back[j], front[j], p], [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], hex, sub(p, this.place(cx, y1, z)), { ...look, plain: true }) })
  }
  /** a straight rod or rail of a square section from one point to another, in the maker's coordinates (as quad is) */
  rod(a: V3, b: V3, size: number, hex: string, look: Look = { plain: true }) {
    const d = sub(b, a)
    if (Math.hypot(...d) < 1e-6) return
    const u = unit3(d)
    const side = unit3(cross(u, Math.abs(u[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]))
    const up = unit3(cross(side, u))
    const h = size / 2
    const corner = (p: V3, s: number, t: number): V3 => [p[0] + side[0] * s * h + up[0] * t * h, p[1] + side[1] * s * h + up[1] * t * h, p[2] + side[2] * s * h + up[2] * t * h]
    const at: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
    const A = at.map(([s, t]) => corner(a, s, t)), B = at.map(([s, t]) => corner(b, s, t))
    const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(A[i], A[j], B[j], B[i], hex, mid, look) }
    this.quad(A[0], A[1], A[2], A[3], hex, mid, look); this.quad(B[0], B[1], B[2], B[3], hex, mid, look)
  }
}
