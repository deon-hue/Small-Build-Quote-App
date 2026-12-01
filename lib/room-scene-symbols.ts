// Each thing of the symbol library as a simple solid model for the 3D room view. Millimetres in the thing's own box: x across (0 in the middle), y front to back (the BACK, against a wall, at -d/2; the front at
// +d/2), z up from the floor. The colours are the wall view's, so the two pictures match. A new symbol in lib/layout-symbols.ts needs a model here (or it is a plain block).

import type { Maker, V3 } from './room-scene-mesh'
import { ART } from './wall-elevation-art'
import { LAYOUT_SYMBOL_BY_ID, type PlanSymbol } from './layout-symbols'
import { isStair, stairGeometry, stairOpts, treadUnder } from './stair-symbols'

const PLINTH = 150, TOP_AT = 860, TOP = 900
const BOOKS = ['#b5563f', '#3f6e8c', '#c9a227', '#5e7d4f', '#7a5a86']

export function symbolSolid(m: Maker, s: PlanSymbol, ceilingMm: number) {
  const t = LAYOUT_SYMBOL_BY_ID[s.typeId]
  if (!t) return
  const w = s.widthMm, d = s.depthMm
  const X0 = -w / 2, X1 = w / 2, Y0 = -d / 2, Y1 = d / 2
  const low = t.fromFloorMm ?? 0, high = Math.min(ceilingMm, low + t.heightMm)

  /** a door or drawer front on the face looking along +y, with its handle */
  const front = (x0: number, x1: number, z0: number, z1: number, y: number, handle: 'top' | 'bottom' | 'left' | 'right' | 'middle', hex: string = ART.front) => {
    if (x1 - x0 < 20 || z1 - z0 < 20) return
    m.box(x0 + 3, x1 - 3, y - 20, y, z0 + 3, z1 - 3, hex)
    const long = Math.min(160, (x1 - x0) * 0.5), tall = Math.min(160, (z1 - z0) * 0.4)
    if (handle === 'left' || handle === 'right') { const hx = handle === 'left' ? x0 + 30 : x1 - 44; m.box(hx, hx + 14, y, y + 24, (z0 + z1) / 2 - tall / 2, (z0 + z1) / 2 + tall / 2, ART.handle) }
    else { const hz = handle === 'top' ? z1 - 45 : handle === 'bottom' ? z0 + 30 : (z0 + z1) / 2 - 7; m.box((x0 + x1) / 2 - long / 2, (x0 + x1) / 2 + long / 2, y, y + 24, hz, hz + 14, ART.handle) }
  }
  const doors = (x0: number, x1: number, z0: number, z1: number, y: number, handle: 'top' | 'bottom' | 'mid') => {
    if (x1 - x0 >= 700) { const c = (x0 + x1) / 2; front(x0, c, z0, z1, y, 'right'); front(c, x1, z0, z1, y, 'left') }
    else front(x0, x1, z0, z1, y, handle === 'mid' ? 'right' : handle)
  }
  const legs = (x0: number, x1: number, y0: number, y1: number, z1: number, thick: number, hex: string) => {
    for (const [x, y] of [[x0, y0], [x1 - thick, y0], [x0, y1 - thick], [x1 - thick, y1 - thick]]) m.box(x, x + thick, y, y + thick, 0, z1, hex)
  }
  const tap = (cx: number, cy: number, z: number, toward = 150) => {
    m.round(cx, cy, 18, z, z + 230, ART.chrome, { plain: true })
    m.box(cx - 14, cx + 14, cy - 10, cy + toward, z + 205, z + 232, ART.chrome, { plain: true })
  }
  /** a base unit's body without its fronts */
  const carcass = (x0 = X0, x1 = X1, y0 = Y0, y1 = Y1) => {
    m.box(x0, x1, y0, y1 - 60, 0, PLINTH, ART.plinth)
    m.box(x0, x1, y0, y1 - 20, PLINTH, TOP_AT, ART.side)
  }
  const worktop = (x0 = X0, x1 = X1, y0 = Y0, y1 = Y1 + 20) => m.box(x0, x1, y0, y1, TOP_AT, TOP, ART.worktop)
  const chair = (cx: number, cy: number, fx: number, fy: number) => {
    // (fx, fy) = the way the sitter faces
    for (const [a, b] of [[-190, -190], [160, -190], [-190, 160], [160, 160]]) m.box(cx + a, cx + a + 30, cy + b, cy + b + 30, 0, 430, ART.woodDark)
    m.box(cx - 210, cx + 210, cy - 210, cy + 210, 430, 475, ART.wood)
    if (fy !== 0) m.box(cx - 200, cx + 200, cy - fy * 210, cy - fy * 210 + 35, 475, 880, ART.woodDark)
    else m.box(cx - fx * 210, cx - fx * 210 + 35, cy - 200, cy + 200, 475, 880, ART.woodDark)
  }

  if (isStair(s.typeId)) { stairSolid(m, s); return }

  switch (s.typeId) {
    case 'k-base': carcass(); front(X0, X1, 690, TOP_AT, Y1, 'middle'); doors(X0, X1, PLINTH, 690, Y1, 'top'); worktop(); break
    case 'k-drawers': carcass(); front(X0, X1, 690, TOP_AT, Y1, 'middle'); front(X0, X1, 420, 690, Y1, 'top'); front(X0, X1, PLINTH, 420, Y1, 'top'); worktop(); break
    case 'k-sink': carcass(); m.box(X0 + 3, X1 - 3, Y1 - 20, Y1, 693, 857, ART.front); doors(X0, X1, PLINTH, 690, Y1, 'top'); worktop(); m.box(X0 + w * 0.14, X1 - w * 0.14, Y0 + 100, Y1 - 80, TOP, TOP + 8, ART.steel); m.box(X0 + w * 0.2, X1 - w * 0.2, Y0 + 150, Y1 - 120, TOP + 8, TOP + 9, '#7d858e'); tap(0, Y0 + 75, TOP); break
    case 'k-hob': carcass(); front(X0, X1, 690, TOP_AT, Y1, 'middle'); doors(X0, X1, PLINTH, 690, Y1, 'top'); worktop(); m.box(X0 + w * 0.07, X1 - w * 0.07, Y0 + 70, Y1 - 70, TOP, TOP + 10, ART.dark); for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.18], [0.2, 0.18]]) m.round(a * w, b * d, 75, TOP + 10, TOP + 13, '#5a606a'); break
    case 'k-corner': { const leg = Math.min(600, w, d); carcass(X0, X1, Y0, Y0 + leg); carcass(X0, X0 + leg, Y0 + leg - 20, Y1); front(X0 + leg, X1, PLINTH, TOP_AT, Y0 + leg, 'left'); worktop(X0, X1, Y0, Y0 + leg + 20); worktop(X0, X0 + leg + 20, Y0 + leg + 20, Y1); break }
    case 'k-wall': m.box(X0, X1, Y0, Y1 - 20, low, high, ART.side); doors(X0, X1, low, high, Y1, 'bottom'); break
    case 'k-wall-corner': { const leg = Math.min(350, w, d); m.box(X0, X1, Y0, Y0 + leg - 20, low, high, ART.side); m.box(X0, X0 + leg - 20, Y0 + leg - 20, Y1, low, high, ART.side); front(X0 + leg, X1, low, high, Y0 + leg, 'left'); break }
    case 'k-tall': m.box(X0, X1, Y0, Y1 - 60, 0, PLINTH, ART.plinth); m.box(X0, X1, Y0, Y1 - 20, PLINTH, high, ART.side); front(X0, X1, PLINTH, high * 0.62, Y1, 'right'); front(X0, X1, high * 0.62, high, Y1, 'right'); break
    case 'k-oven': m.box(X0, X1, Y0, Y1 - 60, 0, PLINTH, ART.plinth); m.box(X0, X1, Y0, Y1 - 20, PLINTH, high, ART.side); front(X0, X1, PLINTH, 425, Y1, 'middle'); front(X0, X1, 425, 700, Y1, 'middle'); m.box(X0 + 15, X1 - 15, Y1 - 20, Y1 + 4, 710, 1300, ART.steel); m.box(X0 + 45, X1 - 45, Y1 + 4, Y1 + 8, 750, 1140, ART.dark); m.box(X0 + 70, X1 - 70, Y1 + 8, Y1 + 40, 1160, 1180, ART.chrome); m.box(X0 + 45, X1 - 45, Y1 + 4, Y1 + 8, 1215, 1275, ART.dark); front(X0, X1, 1300, high, Y1, 'bottom'); break
    case 'k-island': { carcass(); const k = Math.max(1, Math.round(w / 600)); for (let i = 0; i < k; i++) front(X0 + (w / k) * i, X0 + (w / k) * (i + 1), PLINTH, TOP_AT, Y1, 'top'); worktop(X0 - 20, X1 + 20, Y0 - 20, Y1 + 20); break }
    case 'a-fridge': m.box(X0, X1, Y0, Y1 - 30, 0, high, ART.steel); m.box(X0 + 4, X1 - 4, Y1 - 30, Y1, high * 0.38 + 4, high - 4, ART.steel); m.box(X0 + 4, X1 - 4, Y1 - 30, Y1, 20, high * 0.38 - 4, ART.steel); m.box(X1 - 75, X1 - 55, Y1, Y1 + 35, high * 0.45, high * 0.7, ART.handle); m.box(X1 - 75, X1 - 55, Y1, Y1 + 35, high * 0.16, high * 0.32, ART.handle); break
    case 'a-fridge-us': m.box(X0, X1, Y0, Y1 - 30, 0, high, ART.steel); m.box(X0 + 4, -3, Y1 - 30, Y1, 20, high - 4, ART.steel); m.box(3, X1 - 4, Y1 - 30, Y1, 20, high - 4, ART.steel); m.box(-55, -35, Y1, Y1 + 40, high * 0.28, high * 0.75, ART.handle); m.box(35, 55, Y1, Y1 + 40, high * 0.28, high * 0.75, ART.handle); m.box(X0 + w * 0.12, X0 + w * 0.32, Y1, Y1 + 3, high * 0.52, high * 0.7, ART.dark); break
    case 'a-dishwasher': m.box(X0, X1, Y0, Y1 - 60, 0, 100, ART.plinth); m.box(X0, X1, Y0, Y1, 100, high, ART.steel); m.box(X0 + w * 0.2, X1 - w * 0.2, Y1, Y1 + 28, high - 80, high - 60, ART.handle); break
    case 'a-washer': case 'a-dryer': { const r = Math.min(w * 0.34, high * 0.27); m.box(X0, X1, Y0, Y1, 0, high, ART.white); m.box(X0 + 30, X0 + w * 0.4, Y1, Y1 + 4, high - 120, high - 40, ART.steel); m.disc(w * 0.22, high - 80, 36, Y1, Y1 + 25, ART.chrome); m.disc(0, high * 0.42, r, Y1, Y1 + 20, ART.chrome); m.disc(0, high * 0.42, r * 0.72, Y1 + 20, Y1 + 24, s.typeId === 'a-washer' ? ART.glass : ART.dark); break }
    case 'a-range': { legs(X0 + 20, X1 - 20, Y0 + 20, Y1 - 20, 80, 50, ART.dark); m.box(X0, X1, Y0, Y1, 80, high - 30, ART.steel); m.box(X0, X1, Y0, Y1, high - 30, high, ART.dark); const k = Math.max(4, Math.round(w / 160)); for (let i = 0; i < k; i++) m.disc(X0 + (w * (i + 0.5)) / k, high - 95, 26, Y1, Y1 + 25, ART.dark); for (const i of [0, 1]) { const a = X0 + 30 + i * ((w - 60) / 2); m.box(a + 8, a + (w - 60) / 2 - 8, Y1, Y1 + 5, 180, high - 160, ART.dark); m.box(a + 40, a + (w - 60) / 2 - 40, Y1 + 5, Y1 + 35, high - 190, high - 172, ART.chrome) } break }
    case 'a-hood': { m.box(X0, X1, Y0, Y1, low, low + 60, ART.chrome); const top = high, chim = w * 0.16, back = Y0 + d * 0.55; const lo: V3[] = [[X0, Y0, low + 60], [X1, Y0, low + 60], [X1, Y1, low + 60], [X0, Y1, low + 60]], hi: V3[] = [[-chim, Y0, top], [chim, Y0, top], [chim, back, top], [-chim, back, top]]; const mid: V3 = [0, 0, (low + top) / 2]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; m.quad(lo[i], lo[j], hi[j], hi[i], ART.steel, mid) } if (ceilingMm > top) m.box(-chim, chim, Y0, back, top, ceilingMm, ART.steel); break }
    case 'u-sink': m.box(X0 + 20, X1 - 20, Y0, Y1 - 60, 0, 100, ART.plinth); m.box(X0 + 20, X1 - 20, Y0, Y1 - 40, 100, high - 260, ART.side); doors(X0 + 20, X1 - 20, 100, high - 260, Y1 - 20, 'top'); m.box(X0, X1, Y0, Y1, high - 260, high, ART.white); m.box(X0 + 50, X1 - 50, Y0 + 90, Y1 - 50, high, high + 2, '#d9dee3'); tap(0, Y0 + 50, high); break
    case 'b-bath': { m.box(X0, X1, Y0, Y1, 0, 160, ART.white); m.box(X0, X1, Y0, Y0 + 70, 160, high, ART.white); m.box(X0, X1, Y1 - 70, Y1, 160, high, ART.white); m.box(X0, X0 + 110, Y0 + 70, Y1 - 70, 160, high, ART.white); m.box(X1 - 80, X1, Y0 + 70, Y1 - 70, 160, high, ART.white); tap(X0 + 55, -80, high, 40); tap(X0 + 55, 80, high, 40); break }
    case 'b-bath-free': { const oval = (rx: number, ry: number) => Array.from({ length: 20 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 10) * rx, y: Math.sin((i * Math.PI) / 10) * ry })); const out = oval(w / 2, d / 2), inn = oval(w / 2 - 80, d / 2 - 80); m.prism(oval(w / 2 - 60, d / 2 - 60), 40, 180, ART.white); for (let i = 0; i < 20; i++) { const j = (i + 1) % 20; m.prism([out[i], out[j], inn[j], inn[i]], 90, high, ART.white, { plain: true }); m.edge(m.place(out[i].x, out[i].y, high), m.place(out[j].x, out[j].y, high)); m.edge(m.place(inn[i].x, inn[i].y, high), m.place(inn[j].x, inn[j].y, high)) } tap(X0 + 40, 0, high, 40); break }
    case 'b-shower': case 'b-quadrant': {
      const glass = { alpha: 0.3 }
      if (s.typeId === 'b-quadrant') {
        const arc = Array.from({ length: 9 }, (_, i) => { const a = (i * Math.PI) / 16; return { x: X0 + w * 0.35 + Math.cos(a) * w * 0.65, y: Y0 + d * 0.35 + Math.sin(a) * d * 0.65 } })
        const outline = [{ x: X0, y: Y0 }, { x: X1, y: Y0 }, ...arc, { x: X0, y: Y1 }]
        m.prism(outline, 0, 60, ART.white, { plain: true })
        for (let i = 2; i + 1 < outline.length; i++) { const a = outline[i], b = outline[i + 1]; m.quad([a.x, a.y, 60], [b.x, b.y, 60], [b.x, b.y, 1950], [a.x, a.y, 1950], ART.glass, [X0, Y0, 1000], glass); m.rod([a.x, a.y, 1950], [b.x, b.y, 1950], 25, ART.chrome) }
      } else {
        m.box(X0, X1, Y0, Y1, 0, 60, ART.white)
        m.quad([X0, Y1, 60], [X1, Y1, 60], [X1, Y1, 1950], [X0, Y1, 1950], ART.glass, [0, 0, 1000], glass)
        m.quad([X1, Y0, 60], [X1, Y1, 60], [X1, Y1, 1950], [X1, Y0, 1950], ART.glass, [0, 0, 1000], glass)
        for (const [a, b] of [[[X0, Y1], [X1, Y1]], [[X1, Y0], [X1, Y1]]]) m.rod([a[0], a[1], 1950], [b[0], b[1], 1950], 25, ART.chrome)
        m.rod([X1, Y1, 60], [X1, Y1, 1950], 25, ART.chrome)
      }
      m.box(X0 + w * 0.22, X0 + w * 0.22 + 20, Y0 + 15, Y0 + 40, 950, Math.min(ceilingMm, 2100), ART.chrome, { plain: true })
      m.box(X0 + w * 0.22 - 60, X0 + w * 0.22 + 80, Y0 + 15, Y0 + 220, Math.min(ceilingMm, 2100) - 30, Math.min(ceilingMm, 2100), ART.chrome)
      break
    }
    case 'b-valve': m.disc(0, (low + high) / 2, Math.min(w, t.heightMm) / 2, Y0, Y0 + 40, ART.chrome); m.box(-12, 12, Y0 + 40, Y0 + 90, low + 30, (low + high) / 2, ART.chrome); break
    case 'b-wc': { const c = Math.min(200, d * 0.3); m.box(X0 + 15, X1 - 15, Y0, Y0 + c, 380, high, ART.white); m.box(-30, 30, Y0 + c * 0.3, Y0 + c * 0.7, high, high + 12, ART.chrome); const cy = Y0 + c + (d - c) / 2 - 20; m.round(0, cy - 30, w * 0.28, 0, 280, ART.white, {}, (d - c) * 0.34); m.round(0, cy, w * 0.46, 280, 400, ART.white, {}, (d - c) / 2); m.round(0, cy, w * 0.43, 400, 425, '#eef0f2', {}, (d - c) / 2 - 25); break }
    case 'b-basin': m.box(-w * 0.14, w * 0.14, Y0 + 60, Y0 + d * 0.5, 0, low + 40, ART.white); m.box(X0, X1, Y0, Y0 + d * 0.4, low + 40, high, ART.white); m.round(0, Y0 + d * 0.55, w * 0.48, low + 40, high, ART.white, {}, d * 0.45); m.round(0, Y0 + d * 0.6, w * 0.34, high, high + 2, '#d9dee3', {}, d * 0.28); tap(0, Y0 + 60, high, 90); break
    case 'b-vanity': { m.box(X0 + 20, X1 - 20, Y0, Y1 - 80, 0, 90, ART.plinth); m.box(X0, X1, Y0, Y1 - 20, 90, high - 150, ART.side); doors(X0, X1, 90, high - 150, Y1, 'top'); m.box(X0 - 8, X1 + 8, Y0, Y1 + 10, high - 150, high, ART.white); for (const cx of w >= 1000 ? [-w / 4, w / 4] : [0]) { m.round(cx, d * 0.06, Math.min(w * 0.34, 280), high, high + 2, '#d9dee3', {}, d * 0.3); tap(cx, Y0 + 55, high, 90) } break }
    case 'b-bidet': m.round(0, -d * 0.05, w * 0.3, 0, high * 0.6, ART.white, {}, d * 0.25); m.round(0, 0, w / 2, high * 0.6, high, ART.white, {}, d / 2); m.round(0, d * 0.05, w * 0.32, high, high + 2, '#d9dee3', {}, d * 0.32); tap(0, Y0 + 60, high, 60); break
    case 'b-towel': { for (const x of [X0, X1 - 35]) m.box(x, x + 35, Y0 + 40, Y0 + 80, low, high, ART.chrome); const k = Math.max(4, Math.round((high - low) / 130)); for (let i = 0; i < k; i++) { const z = low + ((high - low) * (i + 0.4)) / k; m.box(X0 + 35, X1 - 35, Y0 + 55, Y0 + 80, z, z + 22, ART.chrome, { plain: true }) } break }
    case 'f-sofa2': case 'f-sofa3': case 'f-armchair': case 'f-corner-sofa': {
      const arm = Math.min(s.typeId === 'f-armchair' ? 150 : 180, w * 0.2), back = Math.min(220, d * 0.3)
      if (s.typeId === 'f-corner-sofa') {
        const seat = Math.min(950, d * 0.55, w * 0.45)
        m.box(X0, X1, Y0, Y0 + seat, 80, 300, ART.fabricDark); m.box(X0, X0 + seat, Y0 + seat, Y1, 80, 300, ART.fabricDark)
        m.box(X0, X1, Y0, Y0 + back, 300, high, ART.fabric); m.box(X0, X0 + back, Y0 + back, Y1, 300, high, ART.fabric)
        for (let i = 0; i < 3; i++) m.box(X0 + back + ((w - back) * i) / 3 + 8, X0 + back + ((w - back) * (i + 1)) / 3 - 8, Y0 + back, Y0 + seat - 10, 300, 440, ART.fabric)
        for (let i = 0; i < 2; i++) m.box(X0 + back, X0 + seat - 10, Y0 + seat + ((d - seat) * i) / 2 + 8, Y0 + seat + ((d - seat) * (i + 1)) / 2 - 8, 300, 440, ART.fabric)
        legs(X0 + 30, X1 - 30, Y0 + 30, Y0 + seat - 30, 80, 50, ART.woodDark)
      } else {
        const seats = s.typeId === 'f-armchair' ? 1 : s.typeId === 'f-sofa2' ? 2 : 3, sw = (w - 2 * arm) / seats
        legs(X0 + 30, X1 - 30, Y0 + 30, Y1 - 30, 90, 50, ART.woodDark)
        m.box(X0 + arm, X1 - arm, Y0, Y1 - 20, 90, 300, ART.fabricDark)
        for (let i = 0; i < seats; i++) { const a = X0 + arm + i * sw; m.box(a + 6, a + sw - 6, Y0 + back, Y1, 300, 440, ART.fabric); m.box(a + 6, a + sw - 6, Y0 + 60, Y0 + back + 40, 440, high, ART.fabric) }
        m.box(X0 + arm, X1 - arm, Y0, Y0 + 60, 300, high - 40, ART.fabricDark)
        m.box(X0, X0 + arm, Y0, Y1, 90, 600, ART.fabric); m.box(X1 - arm, X1, Y0, Y1, 90, 600, ART.fabric)
      }
      break
    }
    case 'f-coffee': legs(X0 + 20, X1 - 20, Y0 + 20, Y1 - 20, high - 45, 50, ART.woodDark); m.box(X0 + 70, X1 - 70, Y0 + 70, Y1 - 70, 130, 155, ART.wood); m.box(X0, X1, Y0, Y1, high - 45, high, ART.wood); break
    case 'f-tv': { legs(X0 + 20, X1 - 20, Y0 + 20, Y1 - 20, 90, 40, ART.woodDark); m.box(X0, X1, Y0, Y1 - 20, 90, high, ART.wood); for (let i = 0; i < 3; i++) front(X0 + (w / 3) * i, X0 + (w / 3) * (i + 1), 95, high - 10, Y1, 'top', ART.wood); const tw = w * 0.32; m.box(-60, 60, Y0 + 60, Y0 + 220, high, high + 20, ART.dark); m.box(-20, 20, Y0 + 80, Y0 + 110, high + 20, high + 100, ART.dark); m.box(-tw, tw, Y0 + 70, Y0 + 100, high + 90, Math.min(ceilingMm, high + 90 + tw * 1.14), ART.screen); break }
    case 'f-bookcase': { m.box(X0, X1, Y0, Y0 + 15, 0, high, ART.woodDark); m.box(X0, X0 + 28, Y0 + 15, Y1, 0, high, ART.wood); m.box(X1 - 28, X1, Y0 + 15, Y1, 0, high, ART.wood); const shelves = Math.max(3, Math.round(high / 360)); for (let i = 0; i <= shelves; i++) { const z = Math.min(high - 25, ((high - 25) / shelves) * i); m.box(X0 + 28, X1 - 28, Y0 + 15, Y1, z, z + 25, ART.wood); if (i < shelves) for (let x = X0 + 55, k = i; x + 55 < X1 - 55; x += 62, k++) if ((k * 7) % 5 !== 0) m.box(x, x + 46, Y0 + 40, Y1 - 40, z + 25, z + 25 + ((high - 25) / shelves) * (0.75 - ((k * 3) % 4) * 0.07), BOOKS[k % BOOKS.length], { plain: true }) } break }
    case 'f-dining': { legs(X0 + 60, X1 - 60, Y0 + 60, Y1 - 60, high - 40, 70, ART.woodDark); m.box(X0, X1, Y0, Y1, high - 40, high, ART.wood); const side = w >= 2000 ? 3 : 2; for (let i = 0; i < side; i++) { const cx = X0 + (w * (i + 0.5)) / side; chair(cx, Y0 - 150, 0, 1); chair(cx, Y1 + 150, 0, -1) } if (w >= 1700) { chair(X0 - 150, 0, 1, 0); chair(X1 + 150, 0, -1, 0) } break }
    case 'f-round': { const r = Math.min(w, d) / 2; m.round(0, 0, r * 0.45, 0, 40, ART.woodDark); m.round(0, 0, 60, 40, high - 40, ART.woodDark, { plain: true }); m.round(0, 0, r, high - 40, high, ART.wood); chair(0, -r - 140, 0, 1); chair(0, r + 140, 0, -1); chair(-r - 140, 0, 1, 0); chair(r + 140, 0, -1, 0); break }
    case 'f-chair': chair(0, 0, 0, 1); break
    case 'f-office-chair': m.round(0, 0, w * 0.42, 20, 55, ART.dark); m.round(0, 0, 30, 55, 420, ART.chrome, { plain: true }); m.box(-w * 0.38, w * 0.38, -d * 0.35, d * 0.38, 420, 500, ART.dark); m.box(-w * 0.32, w * 0.32, Y0 + 20, Y0 + 90, 560, high, ART.dark); m.box(-30, 30, Y0 + 55, -d * 0.3, 460, 580, ART.dark); break
    case 'f-bed': { const two = w >= 1150, pw = two ? w / 2 - 110 : w - 200; legs(X0 + 30, X1 - 30, Y0 + 80, Y1 - 30, 120, 70, ART.woodDark); m.box(X0, X1, Y0 + 60, Y1, 120, 330, ART.wood); m.box(X0 + 10, X1 - 10, Y0 + 70, Y1 - 10, 330, 520, ART.linen); m.box(X0, X1, Y0 + d * 0.34, Y1 + 5, 400, 545, ART.fabric); for (const a of two ? [X0 + 80, X1 - 80 - pw] : [X0 + 100]) m.box(a, a + pw, Y0 + 120, Y0 + 480, 520, 630, ART.white); m.box(X0, X1, Y0, Y0 + 70, 0, Math.min(ceilingMm, 1100), ART.woodDark); break }
    case 'f-bedside': case 'f-chest': { const k = s.typeId === 'f-bedside' ? 2 : 4; legs(X0 + 10, X1 - 10, Y0 + 10, Y1 - 30, 50, 40, ART.woodDark); m.box(X0, X1, Y0, Y1 - 20, 50, high, ART.wood); for (let i = 0; i < k; i++) front(X0 + 10, X1 - 10, 60 + ((high - 80) / k) * i, 60 + ((high - 80) / k) * (i + 1), Y1, 'middle', ART.wood); break }
    case 'f-wardrobe': { const k = Math.max(1, Math.round(w / 500)); m.box(X0, X1, Y0, Y1 - 60, 0, 80, ART.plinth); m.box(X0, X1, Y0, Y1 - 20, 80, high, ART.side); for (let i = 0; i < k; i++) front(X0 + (w / k) * i, X0 + (w / k) * (i + 1), 80, high, Y1, i % 2 === 0 ? 'right' : 'left'); break }
    case 'f-desk': { m.box(X0, X1, Y0, Y1, high - 35, high, ART.wood); m.box(X0 + 20, X0 + 70, Y0 + 20, Y1 - 20, 0, high - 35, ART.woodDark); m.box(X1 - 420, X1 - 20, Y0 + 20, Y1 - 40, 0, high - 35, ART.wood); for (let i = 0; i < 3; i++) front(X1 - 415, X1 - 25, 20 + ((high - 60) / 3) * i, 20 + ((high - 60) / 3) * (i + 1), Y1 - 20, 'middle', ART.wood); m.box(-w * 0.2, -w * 0.02, Y0 + 80, Y0 + 220, high, high + 14, ART.dark); m.box(-w * 0.12, -w * 0.1, Y0 + 110, Y0 + 140, high + 14, high + 120, ART.dark); m.box(-w * 0.29, w * 0.07, Y0 + 100, Y0 + 125, high + 100, high + 430, ART.screen); m.box(-w * 0.2, w * 0.04, Y1 - 220, Y1 - 80, high, high + 16, ART.dark); break }
    default: m.box(X0, X1, Y0, Y1, low, high, ART.side)
  }
}

/** a staircase from its own steps: solid or open treads, the spiral's post, and the handrail with its spindles, glass or rods */
function stairSolid(m: Maker, s: PlanSymbol) {
  const o = stairOpts(s.stair), g = stairGeometry(s.typeId, s.widthMm, s.depthMm, s.stair)
  const open = o.open || s.typeId === 'st-spiral'
  for (const step of g.steps) {
    const bottom = open ? Math.max(0, step.z - 50) : 0
    if (!open && step.z - 40 > bottom) m.prism(step.poly, bottom, step.z - 40, ART.side)
    m.prism(step.poly, Math.max(bottom, step.z - 40), step.z, ART.wood)
  }
  if (g.pole) m.round(g.pole.x, g.pole.y, g.pole.r, 0, o.riseMm + 1000, ART.chrome, { plain: true })
  for (const run of g.rails) {
    for (let i = 0; i + 1 < run.length; i++) {
      const a = run[i], b = run[i + 1]
      const k = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 115))
      const point = (j: number) => { const t = j / k, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t; return { x, y, z, foot: treadUnder(g, x, y, z) } }
      for (let j = 0; j < k; j++) {
        const p = point(j), q = point(j + 1)
        if ((o.rail === 'spindles' || o.rail === 'rods') && j > 0) m.rod([p.x, p.y, p.foot], [p.x, p.y, p.z + 900], o.rail === 'spindles' ? 32 : 14, o.rail === 'spindles' ? ART.white : ART.chrome)
        if (o.rail === 'glass') m.quad([p.x, p.y, p.z + 60], [q.x, q.y, q.z + 60], [q.x, q.y, q.z + 860], [p.x, p.y, p.z + 860], ART.glass, [p.x + 1000, p.y + 1000, p.z], { alpha: 0.28 })
        m.rod([p.x, p.y, p.z + 900], [q.x, q.y, q.z + 900], 55, o.rail === 'rods' ? ART.handle : ART.woodDark)
      }
    }
    if (s.typeId !== 'st-spiral') for (const p of run) m.box(p.x - 45, p.x + 45, p.y - 45, p.y + 45, p.z <= g.riserMm * 1.01 ? 0 : treadUnder(g, p.x, p.y, p.z), p.z + 1000, ART.wood)
  }
}
