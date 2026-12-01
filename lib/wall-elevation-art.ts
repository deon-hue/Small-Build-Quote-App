// What each thing looks like on the wall view (seen straight on, or from its side). Everything is in millimetres inside the thing's own box: x runs from 0 (its left) to w, y from 0 (its top) to h (its bottom);
// parts that reach above or below the box (a tap over a sink, a hood's chimney, a bed's headboard, a basin's pedestal) go outside it. Pure shapes with their own colours, so the picture can be saved as it is.

import { isStair, stairGeometry, stairOpts, type StairOpts } from './stair-symbols'

export type Art =
  | { k: 'rect'; x: number; y: number; w: number; h: number; fill: string; r?: number; line?: number; stroke?: string; opacity?: number }
  | { k: 'path'; d: string; fill?: string; line?: number; stroke?: string; opacity?: number }
  | { k: 'circle'; cx: number; cy: number; r: number; fill: string; line?: number; stroke?: string; opacity?: number }

export const ART = {
  front: '#f3efe6', side: '#e6e0d3', edge: '#55514b', handle: '#6f747b', plinth: '#8d867d', worktop: '#4a4541',
  steel: '#d3d8de', dark: '#2c3038', glass: '#cfe5f3', white: '#fbfbfa', wood: '#c8a574', woodDark: '#a5835a', fabric: '#9db0c4', fabricDark: '#8096ae', linen: '#ece7dd', chrome: '#aab6c1', screen: '#20242b',
} as const

const R = (x: number, y: number, w: number, h: number, fill: string, extra: { r?: number; line?: number; stroke?: string; opacity?: number } = {}): Art => ({ k: 'rect', x, y, w: Math.max(0, w), h: Math.max(0, h), fill, ...extra })
const P = (d: string, extra: { fill?: string; line?: number; stroke?: string; opacity?: number } = {}): Art => ({ k: 'path', d, ...extra })
const C = (cx: number, cy: number, r: number, fill: string, extra: { line?: number; stroke?: string; opacity?: number } = {}): Art => ({ k: 'circle', cx, cy, r: Math.max(0, r), fill, ...extra })
const n = (v: number) => +v.toFixed(1)
/** is a point inside a shape */
const within = (x: number, y: number, poly: { x: number; y: number }[]) => poly.reduce((hit, a, i) => { const b = poly[(i + poly.length - 1) % poly.length]; return (a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x ? !hit : hit }, false)

export interface ArtOpts { view: 'front' | 'side'; /** how far the thing's bottom is above the floor */ bottomMm: number; /** how much room there is between its top and the ceiling */ aboveMm: number }

const PLINTH = 150, TOP = 40

/** a door or drawer front with its handle */
function leaf(x: number, y: number, w: number, h: number, handle: 'top' | 'bottom' | 'left' | 'right' | 'middle'): Art[] {
  if (w <= 8 || h <= 8) return []
  const out: Art[] = [R(x + 4, y + 4, w - 8, h - 8, ART.front, { r: 4 })]
  const long = Math.min(160, w * 0.5), tall = Math.min(160, h * 0.4)
  if (handle === 'middle' || handle === 'top') out.push(R(x + w / 2 - long / 2, handle === 'top' ? y + 28 : y + h / 2 - 7, long, 14, ART.handle, { r: 7, line: 0 }))
  else if (handle === 'bottom') out.push(R(x + w / 2 - long / 2, y + h - 42, long, 14, ART.handle, { r: 7, line: 0 }))
  else out.push(R(handle === 'left' ? x + 26 : x + w - 40, y + h / 2 - tall / 2, 14, tall, ART.handle, { r: 7, line: 0 }))
  return out
}
/** one or two doors across a width, handles meeting in the middle */
const doors = (x: number, y: number, w: number, h: number, vert: 'top' | 'bottom' | 'mid' = 'mid'): Art[] => {
  const two = w >= 700
  const dw = two ? w / 2 : w
  return (two ? [0, 1] : [0]).flatMap(i => {
    const side = two ? (i === 0 ? 'right' : 'left') : 'right'
    const parts = leaf(x + i * dw, y, dw, h, side)
    const handle = parts[1]
    if (handle && handle.k === 'rect' && vert !== 'mid') handle.y = vert === 'top' ? y + 40 : y + h - 40 - handle.h
    return parts
  })
}
const tap = (cx: number, y: number): Art[] => [P(`M${n(cx)} ${n(y)}V${n(y - 210)}q0 -45 55 -45t55 45v40`, { stroke: ART.chrome, line: 5, fill: 'none' }), R(cx - 22, y - 18, 44, 18, ART.chrome, { r: 4 })]
const legs = (x: number, y: number, w: number, h: number, thick = 50, colour: string = ART.woodDark): Art[] => [R(x + thick * 0.6, y, thick, h, colour), R(x + w - thick * 1.6, y, thick, h, colour)]

function base(w: number, h: number, inner: Art[]): Art[] {
  return [R(0, TOP, w, h - TOP - PLINTH, ART.side), R(0, h - PLINTH, w, PLINTH, ART.plinth), ...inner]
}

function front(typeId: string, w: number, h: number, o: ArtOpts): Art[] {
  const body = h - TOP - PLINTH
  switch (typeId) {
    case 'k-base': return base(w, h, [...leaf(0, TOP, w, 170, 'middle'), ...doors(0, TOP + 170, w, body - 170, 'top')])
    case 'k-drawers': { const rest = (body - 170) / 2; return base(w, h, [...leaf(0, TOP, w, 170, 'middle'), ...leaf(0, TOP + 170, w, rest, 'top'), ...leaf(0, TOP + 170 + rest, w, rest, 'top')]) }
    case 'k-sink': return base(w, h, [R(4, TOP + 4, w - 8, 162, ART.front, { r: 4 }), ...doors(0, TOP + 170, w, body - 170, 'top'), R(w * 0.14, -14, w * 0.72, 14, ART.steel, { r: 6 }), ...tap(w / 2, -14)])
    case 'k-hob': return base(w, h, [...leaf(0, TOP, w, 170, 'middle'), ...doors(0, TOP + 170, w, body - 170, 'top'), R(w * 0.07, -16, w * 0.86, 16, ART.dark, { r: 5 })])
    case 'k-corner': return base(w, h, [R(4, TOP + 4, w / 2 - 8, body - 8, ART.side, { r: 4 }), ...leaf(w / 2, TOP, w / 2, body, 'left')])
    case 'k-island': { const k = Math.max(1, Math.round(w / 600)); return [R(0, 0, w, TOP, ART.worktop), ...base(w, h, Array.from({ length: k }, (_, i) => i).flatMap(i => leaf((w / k) * i, TOP, w / k, body, 'top')))] }
    case 'k-wall': return [R(0, 0, w, h, ART.side), ...doors(0, 0, w, h, 'bottom')]
    case 'k-wall-corner': return [R(0, 0, w, h, ART.side), R(4, 4, w * 0.45 - 8, h - 8, ART.side, { r: 4 }), ...leaf(w * 0.45, 0, w * 0.55, h, 'left')]
    case 'k-tall': { const up = (h - PLINTH) * 0.4; return [R(0, 0, w, h - PLINTH, ART.side), R(0, h - PLINTH, w, PLINTH, ART.plinth), ...leaf(0, 0, w, up, 'right'), ...leaf(0, up, w, h - PLINTH - up, 'right')] }
    case 'k-oven': {
      const oven = Math.max(0, h - 1300), end = Math.max(oven + 100, h - 700)
      return [R(0, 0, w, h - PLINTH, ART.side), R(0, h - PLINTH, w, PLINTH, ART.plinth), ...leaf(0, 0, w, oven, 'bottom'),
        R(20, oven + 10, w - 40, end - oven - 20, ART.steel, { r: 6 }), R(45, oven + 30, w - 90, 60, ART.dark, { r: 4 }), C(w / 2, oven + 60, 14, ART.chrome),
        R(50, oven + 150, w - 100, end - oven - 200, ART.dark, { r: 8 }), R(70, oven + 115, w - 140, 16, ART.chrome, { r: 8 }),
        ...leaf(0, end, w, (h - PLINTH - end) / 2, 'middle'), ...leaf(0, end + (h - PLINTH - end) / 2, w, (h - PLINTH - end) / 2, 'middle')]
    }
    case 'a-fridge': return [R(0, 0, w, h, ART.steel, { r: 18 }), P(`M0 ${n(h * 0.62)}H${n(w)}`, { line: 2 }), R(w - 70, h * 0.62 - 420, 18, 340, ART.handle, { r: 9, line: 0 }), R(w - 70, h * 0.62 + 70, 18, 260, ART.handle, { r: 9, line: 0 })]
    case 'a-fridge-us': return [R(0, 0, w, h, ART.steel, { r: 18 }), P(`M${n(w / 2)} 0V${n(h)}`, { line: 2 }), R(w / 2 - 55, h * 0.22, 18, h * 0.45, ART.handle, { r: 9, line: 0 }), R(w / 2 + 37, h * 0.22, 18, h * 0.45, ART.handle, { r: 9, line: 0 }), R(w * 0.14, h * 0.3, w * 0.2, h * 0.18, ART.dark, { r: 10 })]
    case 'a-dishwasher': return [R(0, 0, w, h - 100, ART.steel, { r: 8 }), R(0, h - 100, w, 100, ART.plinth), P(`M0 120H${n(w)}`, { line: 1 }), R(w * 0.2, 55, w * 0.6, 20, ART.handle, { r: 10, line: 0 })]
    case 'a-washer': case 'a-dryer': {
      const cy = h * 0.58, r = Math.min(w * 0.34, h * 0.27)
      return [R(0, 0, w, h, ART.white, { r: 14 }), P(`M0 150H${n(w)}`, { line: 1 }), R(30, 40, w * 0.3, 70, ART.steel, { r: 6 }), C(w * 0.72, 75, 36, ART.chrome), C(w / 2, cy, r, ART.chrome), C(w / 2, cy, r * 0.72, typeId === 'a-washer' ? ART.glass : ART.dark)]
    }
    case 'a-range': {
      const knobs = Math.max(4, Math.round(w / 160))
      return [R(0, 18, w, h - 98, ART.steel, { r: 10 }), R(0, 0, w, 24, ART.dark, { r: 4 }), ...Array.from({ length: knobs }, (_, i) => C((w * (i + 0.5)) / knobs, 90, 26, ART.dark)),
        ...[0, 1].flatMap(i => [R(25 + i * ((w - 50) / 2) + 6, 160, (w - 50) / 2 - 12, h - 300, ART.dark, { r: 12 }), R(25 + i * ((w - 50) / 2) + 36, 185, (w - 50) / 2 - 72, 18, ART.chrome, { r: 9 })]), ...legs(0, h - 80, w, 80, 60, ART.dark)]
    }
    case 'a-hood': return [...(o.aboveMm > 0 ? [R(w * 0.34, -o.aboveMm, w * 0.32, o.aboveMm, ART.steel)] : []), P(`M0 ${n(h)}V${n(h - 70)}L${n(w * 0.34)} 0H${n(w * 0.66)}L${n(w)} ${n(h - 70)}V${n(h)}Z`, { fill: ART.steel }), R(0, h - 55, w, 55, ART.chrome)]
    case 'u-sink': return [R(30, 260, w - 60, h - 260 - 100, ART.side), ...doors(30, 260, w - 60, h - 360, 'top'), R(50, h - 100, w - 100, 100, ART.plinth), R(0, 0, w, 260, ART.white, { r: 24 }), ...tap(w / 2, 0)]
    case 'b-bath': return [R(0, 60, w, h - 60, ART.white), P(`M${n(w / 3)} 60V${n(h)}M${n((2 * w) / 3)} 60V${n(h)}`, { line: 1 }), R(-10, 0, w + 20, 60, ART.white, { r: 25 }), ...tap(160, 0)]
    case 'b-bath-free': return [P(`M0 20Q0 0 40 0H${n(w - 40)}Q${n(w)} 0 ${n(w)} 20C${n(w - 10)} ${n(h * 0.75)} ${n(w * 0.86)} ${n(h - 60)} ${n(w * 0.72)} ${n(h - 60)}H${n(w * 0.28)}C${n(w * 0.14)} ${n(h - 60)} 10 ${n(h * 0.75)} 0 20Z`, { fill: ART.white }), R(w * 0.26, h - 65, 90, 65, ART.chrome, { r: 20 }), R(w * 0.74 - 90, h - 65, 90, 65, ART.chrome, { r: 20 }), ...tap(w * 0.16, 0)]
    case 'b-shower': case 'b-quadrant': {
      const glassTop = Math.max(0, h - 2010)
      return [R(25, glassTop, w - 50, h - 60 - glassTop, ART.glass, { opacity: 0.55 }), P(typeId === 'b-quadrant' ? `M${n(w * 0.38)} ${n(glassTop)}V${n(h - 60)}M${n(w * 0.66)} ${n(glassTop)}V${n(h - 60)}` : `M${n(w * 0.5)} ${n(glassTop)}V${n(h - 60)}`, { line: 2, stroke: ART.chrome }),
        R(w * 0.5 + 45, h - 1100, 16, 220, ART.chrome, { r: 8 }), P(`M110 ${n(h - 1100)}V${n(glassTop + 30)}h130`, { stroke: ART.chrome, line: 4, fill: 'none' }), R(190, glassTop + 25, 130, 35, ART.chrome, { r: 12 }), R(0, h - 60, w, 60, ART.white, { r: 12 })]
    }
    case 'b-valve': return [C(w / 2, h / 2, Math.min(w, h) / 2, ART.chrome), C(w / 2, h / 2, Math.min(w, h) / 5, ART.white), R(w / 2 - 10, h / 2, 20, h / 2, ART.chrome, { r: 8 })]
    case 'b-wc': return [R(w * 0.04, 0, w * 0.92, h * 0.45, ART.white, { r: 20 }), R(w * 0.44, h * 0.05, w * 0.12, h * 0.05, ART.chrome, { r: 8 }), P(`M${n(w * 0.06)} ${n(h * 0.52)}H${n(w * 0.94)}C${n(w * 0.92)} ${n(h * 0.74)} ${n(w * 0.74)} ${n(h * 0.78)} ${n(w * 0.7)} ${n(h)}H${n(w * 0.3)}C${n(w * 0.26)} ${n(h * 0.78)} ${n(w * 0.08)} ${n(h * 0.74)} ${n(w * 0.06)} ${n(h * 0.52)}Z`, { fill: ART.white }), R(w * 0.03, h * 0.47, w * 0.94, h * 0.07, ART.white, { r: 18 })]
    case 'b-basin': return [...(o.bottomMm > 0 ? [P(`M${n(w * 0.36)} ${n(h - 20)}H${n(w * 0.64)}L${n(w * 0.6)} ${n(h + o.bottomMm)}H${n(w * 0.4)}Z`, { fill: ART.white })] : []), P(`M0 20Q0 0 25 0H${n(w - 25)}Q${n(w)} 0 ${n(w)} 20C${n(w)} ${n(h * 0.7)} ${n(w * 0.8)} ${n(h)} ${n(w / 2)} ${n(h)}S0 ${n(h * 0.7)} 0 20Z`, { fill: ART.white }), ...tap(w / 2, 0)]
    case 'b-vanity': return [R(0, 150, w, h - 150 - 90, ART.side), ...doors(0, 150, w, h - 240, 'top'), R(40, h - 90, w - 80, 90, ART.plinth), R(-8, 0, w + 16, 150, ART.white, { r: 20 }), ...(w >= 1000 ? [...tap(w / 4, 0), ...tap((3 * w) / 4, 0)] : tap(w / 2, 0))]
    case 'b-bidet': return [P(`M0 30Q0 0 30 0H${n(w - 30)}Q${n(w)} 0 ${n(w)} 30C${n(w)} ${n(h * 0.55)} ${n(w * 0.72)} ${n(h * 0.6)} ${n(w * 0.7)} ${n(h)}H${n(w * 0.3)}C${n(w * 0.28)} ${n(h * 0.6)} 0 ${n(h * 0.55)} 0 30Z`, { fill: ART.white }), ...tap(w / 2, 0)]
    case 'b-towel': { const k = Math.max(4, Math.round(h / 130)); return [R(0, 0, 45, h, ART.chrome, { r: 20 }), R(w - 45, 0, 45, h, ART.chrome, { r: 20 }), ...Array.from({ length: k }, (_, i) => R(30, (h * (i + 0.4)) / k, w - 60, 28, ART.chrome, { r: 14 }))] }
    case 'f-sofa2': case 'f-sofa3': case 'f-corner-sofa': case 'f-armchair': {
      const arm = Math.min(typeId === 'f-armchair' ? 150 : 180, w * 0.2), seats = typeId === 'f-armchair' ? 1 : typeId === 'f-sofa2' ? 2 : 3, sw = (w - 2 * arm) / seats
      return [...Array.from({ length: seats }, (_, i) => R(arm + i * sw, 0, sw, h * 0.56, ART.fabric, { r: 60 })), R(arm - 10, h * 0.52, w - 2 * arm + 20, h * 0.34, ART.fabricDark, { r: 20 }),
        ...Array.from({ length: seats }, (_, i) => R(arm + i * sw, h * 0.5, sw, h * 0.14, ART.fabric, { r: 35 })), R(0, h * 0.34, arm, h * 0.54, ART.fabric, { r: 55 }), R(w - arm, h * 0.34, arm, h * 0.54, ART.fabric, { r: 55 }), ...legs(0, h * 0.88, w, h * 0.12, 60)]
    }
    case 'f-coffee': return [...legs(0, 50, w, h - 50, 50), R(0, 0, w, 55, ART.wood, { r: 12 }), R(90, h * 0.62, w - 180, 28, ART.wood)]
    case 'f-tv': return [R(0, 0, w, h - 90, ART.wood, { r: 8 }), ...[0, 1, 2].flatMap(i => leaf((w / 3) * i, 20, w / 3, h - 130, 'top')), ...legs(0, h - 90, w, 90, 50), R(w * 0.18, -Math.min(720, o.aboveMm), w * 0.64, Math.min(640, o.aboveMm * 0.9), ART.screen, { r: 12 }), R(w * 0.45, -80, w * 0.1, 80, ART.dark)]
    case 'f-bookcase': {
      const shelves = Math.max(3, Math.round(h / 360)), colours = ['#b5563f', '#3f6e8c', '#c9a227', '#5e7d4f', '#7a5a86']
      const out: Art[] = [R(0, 0, w, h, ART.wood)]
      for (let i = 0; i < shelves; i++) {
        const sy = 30 + ((h - 60) / shelves) * i, sh = (h - 60) / shelves - 25
        out.push(R(30, sy, w - 60, sh, ART.linen))
        for (let bx = 55, k = i; bx + 55 < w - 55; bx += 62, k++) if ((k * 7) % 5 !== 0) out.push(R(bx, sy + sh * (0.18 + ((k * 3) % 4) * 0.06), 48, sh * (0.82 - ((k * 3) % 4) * 0.06), colours[k % colours.length], { line: 1 }))
      }
      return out
    }
    case 'f-dining': case 'f-round': {
      const seats = typeId === 'f-round' ? 2 : w >= 2000 ? 3 : 2
      const back = (cx: number): Art[] => [R(cx - 210, -190, 420, 220, ART.woodDark, { r: 30 }), R(cx - 150, -130, 300, 100, ART.linen, { r: 18 })]
      return [...Array.from({ length: seats }, (_, i) => back((w * (i + 0.5)) / seats)).flat(), ...(typeId === 'f-round' ? [R(w / 2 - 55, 40, 110, h - 80, ART.woodDark), R(w * 0.28, h - 45, w * 0.44, 45, ART.woodDark, { r: 15 })] : legs(0, 40, w, h - 40, 70)), R(0, 0, w, 45, ART.wood, { r: 10 })]
    }
    case 'f-chair': return [R(40, 0, w - 80, h * 0.5, ART.wood, { r: 40 }), ...legs(20, h * 0.5, w - 40, h * 0.5, 40), R(0, h * 0.48, w, 70, ART.woodDark, { r: 18 })]
    case 'f-bed': {
      const two = w >= 1150, pw = two ? w / 2 - 110 : w - 200
      return [R(0, -Math.min(500, o.aboveMm), w, h + Math.min(500, o.aboveMm) - 120, ART.woodDark, { r: 40 }), ...(two ? [R(80, -130, pw, 200, ART.white, { r: 80 }), R(w - 80 - pw, -130, pw, 200, ART.white, { r: 80 })] : [R(100, -130, pw, 200, ART.white, { r: 80 })]),
        R(0, h * 0.08, w, h * 0.48, ART.linen, { r: 70 }), R(0, h * 0.5, w, h * 0.34, ART.fabric, { r: 12 }), ...legs(0, h * 0.84, w, h * 0.16, 80)]
    }
    case 'f-bedside': case 'f-chest': { const k = typeId === 'f-bedside' ? 2 : 4; const dh = (h - 80) / k; return [R(0, 0, w, h - 50, ART.wood, { r: 8 }), ...Array.from({ length: k }, (_, i) => leaf(10, 20 + dh * i, w - 20, dh, 'middle')).flat(), ...legs(0, h - 50, w, 50, 40)] }
    case 'f-wardrobe': { const k = Math.max(1, Math.round(w / 500)); return [R(0, 0, w, h, ART.side), ...Array.from({ length: k }, (_, i) => leaf((w / k) * i, 0, w / k, h - 80, i % 2 === 0 ? 'right' : 'left')).flat(), R(20, h - 80, w - 40, 80, ART.plinth)] }
    case 'f-desk': return [R(0, 0, w, 40, ART.wood, { r: 8 }), R(30, 40, 50, h - 40, ART.woodDark), R(w - 420, 40, 400, h - 40, ART.wood), ...[0, 1, 2].flatMap(i => leaf(w - 415, 45 + ((h - 60) / 3) * i, 390, (h - 60) / 3, 'middle')), R(w * 0.18, -420, w * 0.36, 330, ART.screen, { r: 10 }), R(w * 0.34, -90, w * 0.04, 90, ART.dark), R(w * 0.29, -18, w * 0.14, 18, ART.dark)]
    case 'f-office-chair': return [R(w * 0.16, 0, w * 0.68, h * 0.46, ART.dark, { r: 90 }), R(w * 0.06, h * 0.5, w * 0.88, h * 0.1, ART.dark, { r: 35 }), R(w * 0.46, h * 0.6, w * 0.08, h * 0.3, ART.chrome), R(w * 0.1, h * 0.88, w * 0.8, h * 0.06, ART.dark, { r: 20 }), C(w * 0.16, h - 30, 30, ART.dark), C(w * 0.84, h - 30, 30, ART.dark)]
    default: return [R(0, 0, w, h, ART.side)]
  }
}

/** Seen from the side, drawn with its back to the LEFT (the picture turns it round when its back is to the right) */
function side(typeId: string, w: number, h: number, o: ArtOpts): Art[] {
  if (typeId.startsWith('k-')) {
    if (typeId === 'k-wall' || typeId === 'k-wall-corner') return [R(0, 0, w - 22, h, ART.side), R(w - 22, 0, 22, h, ART.front)]
    if (typeId === 'k-tall' || typeId === 'k-oven') return [R(0, 0, w - 22, h - PLINTH, ART.side), R(w - 22, 0, 22, h - PLINTH, ART.front), R(0, h - PLINTH, w - 70, PLINTH, ART.plinth)]
    return [R(0, TOP, w - 22, h - TOP - PLINTH, ART.side), R(w - 22, TOP, 22, h - TOP - PLINTH, ART.front), R(0, h - PLINTH, w - 70, PLINTH, ART.plinth), ...(typeId === 'k-island' ? [R(0, 0, w, TOP, ART.worktop)] : [])]
  }
  if (typeId.startsWith('a-') && typeId !== 'a-hood') return [R(0, 0, w, h, typeId.startsWith('a-fridge') ? ART.steel : ART.white, { r: 14 })]
  if (typeId === 'a-hood') return [...(o.aboveMm > 0 ? [R(0, -o.aboveMm, w * 0.55, o.aboveMm, ART.steel)] : []), P(`M0 ${n(h)}V0H${n(w * 0.55)}L${n(w)} ${n(h - 60)}V${n(h)}Z`, { fill: ART.steel })]
  if (typeId.includes('sofa') || typeId === 'f-armchair') return [R(0, 0, w * 0.28, h * 0.9, ART.fabric, { r: 60 }), R(w * 0.2, h * 0.5, w * 0.8, h * 0.38, ART.fabricDark, { r: 30 }), R(w * 0.12, h * 0.34, w * 0.88, h * 0.5, ART.fabric, { r: 55, opacity: 0.92 }), ...legs(0, h * 0.88, w, h * 0.12, 60)]
  if (typeId === 'f-bed') return [R(0, -Math.min(500, o.aboveMm), 80, h + Math.min(500, o.aboveMm), ART.woodDark, { r: 25 }), R(70, h * 0.08, w - 70, h * 0.48, ART.linen, { r: 60 }), R(110, -90, 340, 160, ART.white, { r: 60 }), R(70, h * 0.5, w - 70, h * 0.34, ART.fabric, { r: 10 }), ...legs(0, h * 0.84, w, h * 0.16, 70)]
  if (typeId === 'b-wc') return [R(0, 0, w * 0.28, h * 0.55, ART.white, { r: 20 }), P(`M${n(w * 0.22)} ${n(h * 0.52)}H${n(w - 20)}C${n(w - 10)} ${n(h * 0.72)} ${n(w * 0.72)} ${n(h * 0.75)} ${n(w * 0.65)} ${n(h)}H${n(w * 0.25)}Z`, { fill: ART.white }), R(w * 0.24, h * 0.47, w * 0.76, h * 0.07, ART.white, { r: 18 })]
  if (typeId === 'b-bath' || typeId === 'b-bath-free') return [R(10, 50, w - 20, h - 50, ART.white, { r: typeId === 'b-bath-free' ? 120 : 0 }), R(0, 0, w, 60, ART.white, { r: 25 })]
  if (typeId === 'b-shower' || typeId === 'b-quadrant') { const top = Math.max(0, h - 2010); return [R(w - 40, top, 25, h - 60 - top, ART.glass, { opacity: 0.8 }), P(`M30 ${n(h - 1100)}V${n(top + 30)}h160`, { stroke: ART.chrome, line: 4, fill: 'none' }), R(150, top + 25, 130, 35, ART.chrome, { r: 12 }), R(0, h - 60, w, 60, ART.white, { r: 12 })] }
  if (typeId === 'b-basin') return [P(`M0 0H${n(w)}C${n(w)} ${n(h * 0.65)} ${n(w * 0.6)} ${n(h)} ${n(w * 0.35)} ${n(h)}H0Z`, { fill: ART.white }), ...(o.bottomMm > 0 ? [R(20, h - 20, w * 0.3, o.bottomMm + 20, ART.white)] : []), ...tap(70, 0)]
  if (typeId === 'b-vanity') return [R(0, 150, w - 20, h - 240, ART.side), R(w - 22, 150, 22, h - 240, ART.front), R(0, h - 90, w - 80, 90, ART.plinth), R(0, 0, w, 150, ART.white, { r: 20 })]
  if (typeId === 'f-dining' || typeId === 'f-round' || typeId === 'f-coffee' || typeId === 'f-desk') return [...legs(0, 40, w, h - 40, 60), R(0, 0, w, 45, ART.wood, { r: 10 })]
  if (typeId === 'f-chair' || typeId === 'f-office-chair') return [R(0, 0, 70, h * 0.55, ART.woodDark, { r: 25 }), R(0, h * 0.5, w, 60, ART.wood, { r: 15 }), ...legs(0, h * 0.55, w, h * 0.45, 40)]
  return [R(0, 0, w, h, typeId.startsWith('f-') ? ART.wood : ART.side, { r: 8 })]
}

/**
 * A staircase seen from wherever you stand: every step, post, spindle and rail is placed by how far along the wall and how far out from it, and drawn furthest first, so it is right from the side, from the end
 * and turned any way. `at` places a point of the stair (mm from its middle); `floorY` is where the floor is in the picture.
 */
export function stairArt(typeId: string, widthMm: number, depthMm: number, set: Partial<StairOpts> | undefined, at: (x: number, y: number) => { u: number; out: number }, floorY: number): Art[] {
  const o = stairOpts(set), g = stairGeometry(typeId, widthMm, depthMm, set)
  const open = o.open || typeId === 'st-spiral'
  const Y = (z: number) => floorY - z
  const parts: { out: number; art: Art[] }[] = []
  for (const s of g.steps) {
    const p = s.poly.map(q => at(q.x, q.y))
    const from = Math.min(...p.map(q => q.u)), to = Math.max(...p.map(q => q.u))
    const deep = open ? Math.min(55, s.z) : s.z
    parts.push({ out: Math.max(...p.map(q => q.out)), art: [R(from, Y(s.z), to - from, deep, open ? ART.wood : ART.side), R(from, Y(s.z), to - from, Math.min(40, deep), ART.wood)] })
  }
  if (g.pole) { const c = at(g.pole.x, g.pole.y); parts.push({ out: c.out, art: [R(c.u - g.pole.r, Y(o.riseMm + 1000), g.pole.r * 2, o.riseMm + 1000, ART.chrome)] }) }
  // the top of the step a point of the handrail stands over, so spindles and posts reach down to it
  const treadUnder = (x: number, y: number, z: number): number => {
    let best = -1
    for (const [dx, dy] of [[6, 6], [-6, 6], [6, -6], [-6, -6]]) for (const s of g.steps) if (s.z <= z + g.riserMm * 0.05 && s.z > best && within(x + dx, y + dy, s.poly)) best = s.z
    return best < 0 ? Math.max(0, z - g.riserMm) : best
  }
  for (const run of g.rails) {
    for (let i = 0; i + 1 < run.length; i++) {
      const a = run[i], b = run[i + 1]
      const k = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 115))
      const point = (j: number) => { const t = j / k, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t; return { ...at(x, y), z, foot: treadUnder(x, y, z) } }
      for (let j = 0; j < k; j++) {
        const p = point(j), q = point(j + 1), art: Art[] = []
        if (o.rail === 'spindles' && j > 0) art.push(R(p.u - 16, Y(p.z + 900), 32, p.z + 900 - p.foot, ART.white))
        if (o.rail === 'rods' && j > 0) art.push(R(p.u - 7, Y(p.z + 900), 14, p.z + 900 - p.foot, ART.chrome))
        if (o.rail === 'glass') art.push(P(`M${n(p.u)} ${n(Y(p.z + 60))}L${n(q.u)} ${n(Y(q.z + 60))}L${n(q.u)} ${n(Y(q.z + 860))}L${n(p.u)} ${n(Y(p.z + 860))}Z`, { fill: ART.glass, opacity: 0.45, line: 0 }))
        art.push(P(`M${n(p.u)} ${n(Y(p.z + 900))}L${n(q.u)} ${n(Y(q.z + 900))}`, { fill: 'none', stroke: o.rail === 'rods' ? ART.handle : ART.woodDark, line: 6 }))
        parts.push({ out: Math.max(p.out, q.out) + 1, art })
      }
    }
    // the newel posts at the ends and turns
    // (the post at the foot of the stair goes to the floor)
    if (typeId !== 'st-spiral') for (const p of run) { const c = at(p.x, p.y), foot = p.z <= g.riserMm * 1.01 ? 0 : treadUnder(p.x, p.y, p.z); parts.push({ out: c.out + 2, art: [R(c.u - 45, Y(p.z + 1000), 90, p.z + 1000 - foot, ART.wood, { r: 12 })] }) }
  }
  return parts.sort((a, b) => a.out - b.out).flatMap(q => q.art)
}

export function elevationArt(typeId: string, widthMm: number, heightMm: number, opts: ArtOpts): Art[] {
  // a staircase on its own, seen square on (the wall view places it properly with stairArt)
  if (isStair(typeId)) return stairArt(typeId, widthMm, 900, { riseMm: heightMm }, (x, y) => ({ u: x + widthMm / 2, out: y + 450 }), heightMm)
  return opts.view === 'side' ? side(typeId, widthMm, heightMm, opts) : front(typeId, widthMm, heightMm, opts)
}
