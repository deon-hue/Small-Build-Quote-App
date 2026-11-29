// The framing plan and the printable sheet of a roof cutting list. Pure strings, so the screen and the print-out are the same picture and words. No prices anywhere.

import type { CutMember, GableCutInput, GableCutList, TimberOrder, TimberSize } from './roof-cutting-list'
import type { HipCutInput, HipCutList } from './roof-cutting-hip'

export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
export const metres = (mm: number): string => `${(mm / 1000).toFixed(mm % 100 === 0 ? 1 : 3)}m`

/** '8 × 3.6m, 2 × 4.8m' for one section's bars */
export function orderLine(o: TimberOrder): string {
  const by = new Map<number, number>()
  for (const b of o.bars) by.set(b.lengthMm, (by.get(b.lengthMm) ?? 0) + 1)
  return Array.from(by.entries()).sort((a, b) => a[0] - b[0]).map(([len, n]) => `${n} × ${metres(len)}`).join(', ')
}

/**
 * The roof seen from above: the wall plates, the ridge, every rafter at its place with its mark. End A is on the left. Side 1 is drawn at the bottom.
 * Colours are fixed (it is also printed): plates brown, ridge teal, rafters dark grey.
 */
export function framingPlanSvg(input: GableCutInput, list: GableCutList): string {
  const L = input.lengthMm
  const a1 = input.run1AMm, b1 = input.run1BMm && input.run1BMm > 0 ? input.run1BMm : a1
  const two = input.run2AMm !== 0
  const a2 = !two ? 0 : input.run2AMm && input.run2AMm > 0 ? input.run2AMm : a1
  const b2 = !two ? 0 : input.run2BMm && input.run2BMm > 0 ? input.run2BMm : (input.run2AMm && input.run2AMm > 0 ? a2 : b1)
  const oh = input.overhangMm
  const top = Math.max(a2, b2) + (two ? oh : 0), bottom = Math.max(a1, b1) + oh
  const pad = 60
  // fitted to the width, and never taller than about half a page (a short, deep roof would otherwise be a very tall drawing)
  const k = Math.min((900 - pad * 2) / L, 480 / (top + bottom))
  const W = Math.round(L * k + pad * 2)
  const H = Math.round((top + bottom) * k + pad * 2)
  const X = (x: number) => +(pad + x * k).toFixed(1)
  const Y = (y: number) => +(pad + (top + y) * k).toFixed(1)   // y: 0 at the ridge, + toward side 1
  const at = (a: number, b: number, x: number) => a + ((b - a) * x) / L
  const parts: string[] = []
  const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, w: number, dash = '') =>
    parts.push(`<line x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" stroke="${stroke}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`)
  const text = (x: number, y: number, s: string, size = 11, anchor = 'middle', fill = '#111827') =>
    parts.push(`<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" fill="${fill}" font-family="Arial, sans-serif">${esc(s)}</text>`)

  for (const m of list.members) {
    if (!m.positionsMm || !m.name.startsWith('Common rafter')) continue
    const s1 = m.name.endsWith('side 1')
    for (const x of m.positionsMm) {
      const run = s1 ? at(a1, b1, x) : at(a2, b2, x)
      const y2 = s1 ? run + oh : -(run + oh)
      line(x, 0, x, y2, '#374151', 2)
      text(X(x), s1 ? Y(y2) + 13 : Y(y2) - 5, m.mark, 9, 'middle', '#374151')
    }
  }
  for (const m of list.members) {
    if (!m.positionsMm || m.name !== 'Ceiling joist') continue
    for (const x of m.positionsMm) line(x + 60 / k / 10, -at(a2, b2, x), x + 60 / k / 10, at(a1, b1, x), '#9ca3af', 1, '4 3')
  }
  line(0, a1, L, b1, '#92400e', 4)
  if (two) line(0, -a2, L, -b2, '#92400e', 4)
  line(0, 0, L, 0, '#0f766e', 4)
  text(X(L / 2), Y(0) - 6, 'Ridge', 11, 'middle', '#0f766e')
  text(X(L / 2), Y((a1 + b1) / 2) - 6, 'Wall plate, side 1', 10, 'middle', '#92400e')
  if (two) text(X(L / 2), Y(-(a2 + b2) / 2) + 14, 'Wall plate, side 2', 10, 'middle', '#92400e')
  text(pad - 8, Y(0) + 4, 'End A', 11, 'end')
  text(X(L) + 8, Y(0) + 4, 'End B', 11, 'start')
  text(X(L / 2), H - 12, `${metres(L)} along the ridge  ·  rafters at ${input.centresMm}mm centres`, 11)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;background:#fff">${parts.join('')}</svg>`
}

export interface SheetHeader { title: string; job?: string; address?: string; by?: string; date?: string }

/** The whole sheet as a page of HTML to print: the measured sizes, the framing plan, the cutting list with each member's cuts, and the timber to order. */
/** what the sheet's heading needs of the input, whichever kind of roof it is */
export interface SheetInput { lengthMm: number; rafter: TimberSize; centresMm: number; overhangMm: number; ridgeThicknessMm: number }

export function cuttingListHtml(head: SheetHeader, input: SheetInput, list: GableCutList, plan?: string): string {
  const rows = list.members.map(m => `<tr><td><b>${esc(m.mark)}</b></td><td>${esc(m.name)}</td><td>${esc(m.section)}</td><td class="n">${m.qty}</td><td class="n"><b>${m.lengthMm}</b></td><td class="n">${m.pitchDeg !== undefined ? m.pitchDeg + '°' : ''}</td><td class="n">${m.toBirdsmouthMm ?? ''}</td><td class="n">${m.seatMm ?? ''}</td><td class="n">${m.notchMm ?? ''}</td><td class="n">${m.sideCutDeg !== undefined ? m.sideCutDeg + '°' : ''}</td><td class="n">${m.orderMm}</td></tr><tr class="cuts"><td></td><td colspan="10">${m.cuts.map(esc).join(' ')}${m.positionsMm && m.qty < 40 ? ` <i>At ${m.positionsMm.map(p => esc(p)).join(', ')}mm from end A.</i>` : ''}</td></tr>`).join('')
  const order = list.order.map(o => `<tr><td>${esc(o.section)}</td><td>${esc(orderLine(o))}${o.tooLong.length ? ` <b>plus ${o.tooLong.length} too long for the lengths listed</b>` : ''}</td><td class="n">${metres(o.buyMm)}</td><td class="n">${metres(o.offcutMm)}</td></tr>`).join('')
  const warn = list.warnings.length ? `<div class="warn"><b>Check:</b><ul>${list.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''
  const sub = [head.job, head.address].filter(Boolean).map(esc).join(' · ')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(head.title)}</title><style>
body{font-family:Arial,Helvetica,sans-serif;color:#111827;margin:24px;font-size:12px}h1{font-size:20px;margin:0 0 2px}h2{font-size:14px;margin:18px 0 6px}
.sub{color:#4b5563;margin-bottom:10px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #d1d5db;padding:4px 6px;text-align:left;vertical-align:top}
th{background:#f3f4f6;font-size:11px}.n{text-align:right;white-space:nowrap}tr.cuts td{border-top:none;color:#374151;font-size:11px}
.facts{display:flex;flex-wrap:wrap;gap:6px 22px;margin:8px 0}.warn{border:1px solid #f59e0b;background:#fffbeb;padding:6px 10px;margin:10px 0}.warn ul{margin:4px 0 0 18px;padding:0}
.pic{border:1px solid #d1d5db;margin:0 0 6px;padding:2px 4px;break-inside:avoid}.note{color:#4b5563;margin:0 0 6px}.foot{margin-top:16px;color:#6b7280;font-size:10.5px}@media print{body{margin:10mm}h2{break-after:avoid}tr{break-inside:avoid}}
</style></head><body>
<h1>${esc(head.title)}</h1><div class="sub">${sub}${sub && (head.by || head.date) ? ' · ' : ''}${[head.by, head.date].filter(Boolean).map(esc).join(' · ')}</div>
<div class="facts"><span><b>Pitch:</b> ${list.pitch1Deg}°${list.pitch2Deg !== null && list.pitch2Deg !== list.pitch1Deg ? ` (side 1), ${list.pitch2Deg}° (side 2)` : ''}</span><span><b>Top of ridge above top of plate:</b> ${list.ridgeHeightMm}mm</span><span><b>Along the ridge:</b> ${input.lengthMm}mm</span><span><b>Rafters:</b> ${input.rafter.widthMm} × ${input.rafter.depthMm} at ${input.centresMm}mm centres</span><span><b>Overhang:</b> ${input.overhangMm}mm</span><span><b>Ridge thickness:</b> ${input.ridgeThicknessMm}mm</span>${(list.extra ?? []).map(e => `<span><b>${esc(e.label)}:</b> ${esc(e.value)}</span>`).join('')}</div>
${warn}
<h2>Framing plan</h2>${plan ?? framingPlanSvg(input as GableCutInput, list)}
${(() => { const r = list.members.find(x => x.name.startsWith('Common rafter')); return r ? `<h2>${esc(rafterPictureTitle(list)!.title)}</h2>${rafterSvg({ mode: 'result', pitchDeg: r.pitchDeg ?? list.pitch1Deg, overhang: input.overhangMm > 0, lengthMm: r.lengthMm, toBirdsmouthMm: r.toBirdsmouthMm, seatMm: r.seatMm, notchMm: r.notchMm, ridgeHeightMm: list.ridgeHeightMm, mark: rafterPictureTitle(list)!.marks })}` : '' })()}
<h2>Cutting list (all sizes in mm)</h2>
<table><thead><tr><th>Mark</th><th>Member</th><th>Size</th><th class="n">No.</th><th class="n">Length</th><th class="n">Pitch</th><th class="n">Birdsmouth at</th><th class="n">Seat</th><th class="n">Notch</th><th class="n">Side cut</th><th class="n">Cut from</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Cutting list in pictures</h2><p class="note">Each piece laid flat, top edge up, head (ridge end) on the right. The cuts are at their real angles; the length is not to scale.</p>${list.members.map(m => `<div class="pic">${memberSvg(m)}</div>`).join('')}
<h2>Timber to order</h2>
<table><thead><tr><th>Size</th><th>Lengths</th><th class="n">Bought</th><th class="n">Left over</th></tr></thead><tbody>${order}</tbody></table>
<div class="foot">Lengths are along the top edge, long point to long point. "Birdsmouth at" is along the top edge from the ridge cut to the plumb line of the birdsmouth, which sits against the outside of the wall plate. "Cut from" is the finished length plus the extra the plumb cuts need and a trimming allowance. This is a carpenter's cutting list worked out from the sizes measured on site: check the first rafter as a pattern before cutting the rest. Timber sizes are as specified by the designer or engineer, not checked here.</div>
</body></html>`
}

// ── The illustrated rafter ────────────────────────────────────────────────────────────────────────────────────────────────────────
// One side of the roof seen from the end: the wall plate on its wall, the rafter with its birdsmouth and plumb cuts, the ridge board. Not to scale (a real rafter is far too
// thin to read), but drawn at the roof's own pitch. Two uses: 'measure' shows WHAT TO MEASURE, each size lettered to match its box on the form; 'result' shows the rafter
// as worked out, with its real figures on it.

export interface RafterPicture {
  pitchDeg: number
  overhang: boolean
  /** 'measure': letters. 'result': the figures below */
  mode: 'measure' | 'result'
  /** measure: is the ridge height typed (B is measured) or worked out from the pitch */
  byHeight?: boolean
  lengthMm?: number
  toBirdsmouthMm?: number
  seatMm?: number
  notchMm?: number
  ridgeHeightMm?: number
  runMm?: number
  mark?: string
}

export function rafterSvg(o: RafterPicture): string { return rafterBuild(o, false).svg }

/** where a box to type in sits on a picture: its left edge and its middle, in the picture's own pixels */
export interface PicBoxAt { x: number; y: number }
/** the width a typing box takes on a picture, px */
export const PIC_BOX_W = 128
export interface RafterMeasureLayout { svg: string; w: number; h: number; at: { A: PicBoxAt; B: PicBoxAt; C: PicBoxAt; pitch: PicBoxAt } }
/** the 'what to measure' picture drawn at a FIXED size with room left for a typing box at A, B and C (and the pitch), so the sizes are typed where they are measured */
export function rafterMeasureLayout(o: Omit<RafterPicture, 'mode' | 'overhang'>): RafterMeasureLayout {
  const b = rafterBuild({ ...o, mode: 'measure', overhang: true }, true)
  return { svg: b.svg, w: b.W, h: b.H, at: b.at }
}

function rafterBuild(o: RafterPicture, inputs: boolean): { svg: string; W: number; H: number; at: RafterMeasureLayout['at'] } {
  const p = (Math.min(60, Math.max(12, o.pitchDeg || 35)) * Math.PI) / 180
  const t = Math.tan(p), c = Math.cos(p), s = Math.sin(p)
  const k = Math.min(1, 210 / (400 * t))                       // keep a steep roof on the page
  const oh = o.overhang ? 70 * k : 0, run = 330 * k, seat = 38 * k, d = 44      // d: the rafter's depth, measured plumb
  const xL = 150 - oh, xP = 150, xR = xP + run
  const yR = 70                                                 // top of the rafter at the ridge
  const top = (x: number) => yR + (xR - x) * t
  const und = (x: number) => top(x) + d
  const ySeat = und(xP) - seat * t
  const H = Math.round(ySeat + 150), W = Math.round(xR + 215)
  const at = { A: { x: 0, y: 0 }, B: { x: 0, y: 0 }, C: { x: 0, y: 0 }, pitch: { x: 16, y: 26 } }
  const P: string[] = []
  const f = (n: number) => n.toFixed(1)
  const txt = (x: number, y: number, str: string, opt: { size?: number; anchor?: string; fill?: string; bold?: boolean; rot?: number } = {}) =>
    P.push(`<text x="${f(x)}" y="${f(y)}" font-size="${opt.size ?? 12}" text-anchor="${opt.anchor ?? 'middle'}" fill="${opt.fill ?? '#111827'}" font-family="Arial, sans-serif"${opt.bold ? ' font-weight="700"' : ''}${opt.rot ? ` transform="rotate(${f(opt.rot)} ${f(x)} ${f(y)})"` : ''}>${esc(str)}</text>`)
  /** a dimension line with a tick at each end and its words in the middle */
  const dim = (x1: number, y1: number, x2: number, y2: number, label: string, colour = '#1d4ed8', side = -1) => {
    const len = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / len, ny = (x2 - x1) / len
    P.push(`<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${colour}" stroke-width="1.5"/>`)
    for (const [x, y] of [[x1, y1], [x2, y2]]) P.push(`<line x1="${f(x - nx * 6)}" y1="${f(y - ny * 6)}" x2="${f(x + nx * 6)}" y2="${f(y + ny * 6)}" stroke="${colour}" stroke-width="1.5"/>`)
    const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
    txt((x1 + x2) / 2 + nx * 9 * side, (y1 + y2) / 2 + ny * 9 * side + 4, label, { fill: colour, bold: true, rot: Math.abs(ang) > 89 ? 0 : ang, anchor: Math.abs(ang) > 89 ? 'start' : 'middle' })
  }
  // the wall and its plate
  P.push(`<rect x="${f(xP)}" y="${f(ySeat + 22)}" width="46" height="${f(H - ySeat - 22)}" fill="#e5e7eb" stroke="#9ca3af"/>`)
  P.push(`<rect x="${f(xP)}" y="${f(ySeat)}" width="46" height="22" fill="#d6a35c" stroke="#92400e" stroke-width="1.5"/>`)
  txt(xP + 23, ySeat + 15, 'plate', { size: 10, fill: '#7c2d12' })
  // the ridge board
  P.push(`<rect x="${f(xR)}" y="${f(yR)}" width="16" height="74" fill="#99d5cf" stroke="#0f766e" stroke-width="1.5"/>`)
  txt(xR + 8, yR - 6, 'ridge', { size: 10, fill: '#0f766e' })
  // the rafter, with its birdsmouth
  const pts = [[xL, top(xL)], [xR, yR], [xR, yR + d], [xP + seat, ySeat], [xP, ySeat], [xP, und(xP)], [xL, und(xL)]]
  if (!o.overhang) pts.splice(5, 2, [xP, top(xP)]), pts.shift()
  P.push(`<polygon points="${pts.map(q => `${f(q[0])},${f(q[1])}`).join(' ')}" fill="#fde9c4" stroke="#78350f" stroke-width="2" stroke-linejoin="round"/>`)

  const off = 20                                                // dimension lines along the top edge sit this far above it
  const along = (x: number, extra = 0): [number, number] => [x - s * (off + extra), top(x) - c * (off + extra)]
  if (o.mode === 'measure') {
    const yA = ySeat + 62
    dim(xP, yA, xR + 8, yA, inputs ? '' : 'A', '#b91c1c', 1)
    at.A = { x: Math.max(xP + 2, (xP + xR + 8) / 2 - PIC_BOX_W / 2), y: yA }
    txt((xP + xR) / 2 + 60, yA + 30, 'A: level, outside of plate to centre of ridge', { size: 11, fill: '#b91c1c' })
    P.push(`<line x1="${f(xP)}" y1="${f(ySeat)}" x2="${f(xP)}" y2="${f(yA + 6)}" stroke="#b91c1c" stroke-dasharray="3 3"/><line x1="${f(xR + 8)}" y1="${f(yR + 74)}" x2="${f(xR + 8)}" y2="${f(yA + 6)}" stroke="#b91c1c" stroke-dasharray="3 3"/>`)
    const xB = xR + 52
    P.push(`<line x1="${f(xP + 46)}" y1="${f(ySeat)}" x2="${f(xB + 6)}" y2="${f(ySeat)}" stroke="#1d4ed8" stroke-dasharray="3 3"/><line x1="${f(xR + 16)}" y1="${f(yR)}" x2="${f(xB + 6)}" y2="${f(yR)}" stroke="#1d4ed8" stroke-dasharray="3 3"/>`)
    dim(xB, ySeat, xB, yR, inputs ? '' : 'B', '#1d4ed8', 1)
    at.B = { x: xB + 8, y: (ySeat + yR) / 2 }
    const bx = inputs ? xB + 10 : xB + 22, by = inputs ? 14 : 0
    txt(bx, (ySeat + yR) / 2 + 22 + by, o.byHeight ? 'B: top of ridge' : (inputs ? 'B: worked out' : 'worked out'), { size: 10, fill: '#1d4ed8', anchor: 'start' })
    txt(bx, (ySeat + yR) / 2 + 35 + by, o.byHeight ? 'above top of plate' : 'from the pitch', { size: 10, fill: '#1d4ed8', anchor: 'start' })
    if (o.overhang) { const yC = und(xL) + 26; dim(xL, yC, xP, yC, inputs ? '' : 'C', '#15803d', 1); at.C = { x: xP - 12 - PIC_BOX_W, y: yC }; txt(inputs ? 10 : xL - 6, yC + 28 + (inputs ? 4 : 0), 'C: overhang, level', { size: 11, fill: '#15803d', anchor: 'start' }) }
    if (!o.byHeight && !inputs) txt(xP + seat + 70, ySeat - 6, 'pitch', { size: 11, fill: '#6d28d9', bold: true })
  } else {
    const [ax, ay] = along(xL, 22), [bx, by] = along(xR, 22)
    dim(o.overhang ? ax : along(xP, 22)[0], o.overhang ? ay : along(xP, 22)[1], bx, by, `Length ${o.lengthMm ?? ''}`, '#b91c1c')
    if (o.overhang) { const [px, py] = along(xP), [rx, ry] = along(xR); dim(px, py, rx, ry, `Birdsmouth at ${o.toBirdsmouthMm ?? ''}`, '#1d4ed8', 1) }
    P.push(`<line x1="${f(xP)}" y1="${f(und(xP))}" x2="${f(xP)}" y2="${f(top(xP) - c * (off + 4))}" stroke="#1d4ed8" stroke-dasharray="3 3"/>`)
    txt(xP + 54, ySeat + 10, `seat ${o.seatMm ?? ''}`, { size: 11, fill: '#15803d', bold: true, anchor: 'start' })
    txt(xP + 54, ySeat + 24, `notch ${o.notchMm ?? ''} deep`, { size: 11, fill: '#15803d', anchor: 'start' })
    txt(xR + 26, yR + 30, `plumb cuts ${o.pitchDeg}°`, { size: 11, fill: '#6d28d9', bold: true, anchor: 'start' })
    txt(xR + 26, yR + 46, `top of ridge ${o.ridgeHeightMm ?? ''}`, { size: 10, fill: '#0f766e', anchor: 'start' })
    txt(xR + 26, yR + 59, 'above top of plate', { size: 10, fill: '#0f766e', anchor: 'start' })
    if (o.mark) txt((xL + xR) / 2, (top(xL) + yR) / 2 + d / 2 + 5, o.mark, { size: 13, bold: true, fill: '#78350f', rot: (-Math.atan(t) * 180) / Math.PI })
  }
  const size = inputs ? `width="${W}" height="${H}" style="display:block;background:#fff"` : `width="100%" style="max-width:${W}px;min-width:460px;background:#fff"`
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ${size}>${P.join('')}</svg>`, W, H, at }
}

// ── The kinds of roof ────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface RoofTypeCard { id: string; name: string; note: string; sides: 1 | 2; built: boolean }
/** what the screen offers first. Only the built ones can be chosen; the rest say they are coming. */
export const ROOF_TYPES: RoofTypeCard[] = [
  { id: 'gable', name: 'Gable roof', note: 'Two sides up to a ridge', sides: 2, built: true },
  { id: 'lean-to', name: 'Lean-to', note: 'One side, up to a wall or a ridge', sides: 1, built: true },
  { id: 'hip', name: 'Hipped roof', note: 'Hipped at both ends', sides: 2, built: true },
  { id: 'hip-wall', name: 'Hipped end, other end against a wall', note: 'One hip, one end on the house', sides: 2, built: true },
  { id: 'hip-gable', name: 'Hipped end, other end a gable', note: 'One hip, one gable', sides: 2, built: true },
  { id: 'flat', name: 'Flat roof', note: 'Joists and firrings', sides: 1, built: false },
]

/** a small picture of each kind, seen from above: eaves brown, ridge teal, hips orange, an existing wall as a thick grey bar */
export function roofTypeSvg(id: string): string {
  const eave = 'stroke="#92400e" stroke-width="3"', ridge = 'stroke="#0f766e" stroke-width="3"', hip = 'stroke="#c2410c" stroke-width="2.5"', raf = 'stroke="#9ca3af" stroke-width="1"'
  const P: string[] = [`<rect x="10" y="10" width="100" height="60" fill="#fdf6e7" stroke="#d1d5db"/>`]
  const L = (x1: number, y1: number, x2: number, y2: number, st: string) => P.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${st}/>`)
  const wall = (x: number, y: number, w: number, h: number) => P.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#6b7280"/>`)
  const rafters = (x1: number, x2: number, y1: number, y2: number) => { for (let x = x1; x <= x2; x += 10) L(x, y1, x, y2, raf) }
  if (id === 'gable') { rafters(15, 105, 10, 70); L(10, 10, 110, 10, eave); L(10, 70, 110, 70, eave); L(10, 40, 110, 40, ridge) }
  else if (id === 'lean-to') { rafters(15, 105, 14, 70); wall(6, 4, 108, 9); L(10, 70, 110, 70, eave) }
  else if (id === 'hip') { rafters(45, 75, 10, 70); L(10, 10, 110, 10, eave); L(10, 70, 110, 70, eave); L(10, 10, 10, 70, eave); L(110, 10, 110, 70, eave); L(40, 40, 80, 40, ridge); L(10, 10, 40, 40, hip); L(10, 70, 40, 40, hip); L(110, 10, 80, 40, hip); L(110, 70, 80, 40, hip) }
  else if (id === 'hip-wall') { rafters(45, 105, 10, 70); L(10, 10, 110, 10, eave); L(10, 70, 110, 70, eave); L(10, 10, 10, 70, eave); L(40, 40, 110, 40, ridge); L(10, 10, 40, 40, hip); L(10, 70, 40, 40, hip); wall(110, 4, 8, 72) }
  else if (id === 'hip-gable') { rafters(45, 105, 10, 70); L(10, 10, 110, 10, eave); L(10, 70, 110, 70, eave); L(10, 10, 10, 70, eave); L(40, 40, 110, 40, ridge); L(10, 10, 40, 40, hip); L(10, 70, 40, 40, hip); L(110, 10, 110, 70, 'stroke="#111827" stroke-width="3"') }
  else { for (let y = 18; y <= 66; y += 8) L(10, y, 110, y, raf); P.push(`<rect x="10" y="10" width="100" height="60" fill="none" stroke="#92400e" stroke-width="3"/>`) }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 122 80" width="122" height="80">${P.join('')}</svg>`
}

/** the heading over the rafter picture: which marks it is, and how many other lengths there are */
export function rafterPictureTitle(list: GableCutList): { title: string; marks: string } | null {
  const rafters = list.members.filter(m => m.name.startsWith('Common rafter'))
  const first = rafters[0]
  if (!first) return null
  const same = rafters.filter(m => m.lengthMm === first.lengthMm && m.pitchDeg === first.pitchDeg)
  const others = rafters.length - same.length
  const marks = same.map(m => m.mark).join(' and ')
  return { marks, title: `The rafter (${marks})${others > 0 ? `: ${others} other length${others === 1 ? ' is' : 's are'} in the list below` : ''}` }
}

// ── Hipped roofs ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** what stands at end B of a roof hipped at end A */
export type HipOtherEnd = 'hip' | 'wall' | 'gable'
export const hipOtherEnd = (roofType: string): HipOtherEnd => (roofType === 'hip-wall' ? 'wall' : roofType === 'hip-gable' ? 'gable' : 'hip')

/** WHAT TO MEASURE on a hipped roof, seen from above (not to scale): the length, A to the ridge and E to the end of the ridge */
export function hipMeasureSvg(other: HipOtherEnd): string { return hipMeasureBuild(other, false).svg }

export interface HipMeasureLayout { svg: string; w: number; h: number; at: { length: PicBoxAt; A: PicBoxAt; EA: PicBoxAt; EB: PicBoxAt | null } }
/** the hipped roof's 'what to measure' plan at a FIXED size, with room for a typing box at the length, A and E */
export function hipMeasureLayout(other: HipOtherEnd): HipMeasureLayout { const b = hipMeasureBuild(other, true); return { svg: b.svg, w: 560, h: b.h, at: b.at } }

function hipMeasureBuild(other: HipOtherEnd, inputs: boolean): { svg: string; h: number; at: HipMeasureLayout['at'] } {
  const P: string[] = []
  const x0 = 70, x1 = 470, y0 = 50, y1 = 250, ym = 150, e = 100
  const L = (a: number, b: number, c: number, d: number, st: string) => P.push(`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" ${st}/>`)
  const T = (x: number, y: number, s: string, fill: string, anchor = 'middle', bold = false, size = 12) => P.push(`<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" fill="${fill}" font-family="Arial, sans-serif"${bold ? ' font-weight="700"' : ''}>${esc(s)}</text>`)
  const dim = (a: number, b: number, c: number, d: number, colour: string) => { L(a, b, c, d, `stroke="${colour}" stroke-width="1.5"`); const v = a === c; for (const [x, y] of [[a, b], [c, d]]) L(v ? x - 6 : x, v ? y : y - 6, v ? x + 6 : x, v ? y : y + 6, `stroke="${colour}" stroke-width="1.5"`) }
  const eave = 'stroke="#92400e" stroke-width="4"', hip = 'stroke="#c2410c" stroke-width="3"'
  P.push(`<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="#fdf6e7"/>`)
  L(x0, y0, x1, y0, eave); L(x0, y1, x1, y1, eave); L(x0, y0, x0, y1, eave)
  const rEnd = other === 'hip' ? x1 - e : x1
  L(x0 + e, ym, rEnd, ym, 'stroke="#0f766e" stroke-width="4"')
  L(x0, y0, x0 + e, ym, hip); L(x0, y1, x0 + e, ym, hip)
  if (other === 'hip') { L(x1, y0, x1, y1, eave); L(x1, y0, x1 - e, ym, hip); L(x1, y1, x1 - e, ym, hip) }
  else if (other === 'wall') { P.push(`<rect x="${x1}" y="${y0 - 8}" width="12" height="${y1 - y0 + 16}" fill="#6b7280"/>`); T(x1 + 18, ym + 4, 'wall', '#374151', 'start', false, 11) }
  else { L(x1, y0, x1, y1, 'stroke="#111827" stroke-width="4"'); T(x1 + 8, ym + 4, 'gable', '#111827', 'start', false, 11) }
  T((x0 + e + rEnd) / 2, ym - 8, 'ridge', '#0f766e', 'middle', false, 11)
  T(x0 - 8, y0 - 8, 'End A', '#111827', 'start', false, 11); T(x1 + 2, y0 - 12, 'End B', '#111827', 'end', false, 11)
  dim(x0, y1 + 24, x1, y1 + 24, '#111827'); const dy = inputs ? 16 : 0, ey = inputs ? 14 : 0
  T((x0 + x1) / 2, y1 + 42 + dy, 'Length, outside of plate to ' + (other === 'hip' ? 'outside of plate' : other === 'wall' ? 'the wall' : 'the gable rafter'), '#111827')
  dim(250, y1, 250, ym, '#b91c1c'); if (!inputs) T(258, (y1 + ym) / 2 + 4, 'A', '#b91c1c', 'start', true)
  dim(x0, ym + 26 + ey, x0 + e, ym + 26 + ey, '#7c3aed'); if (!inputs) T(x0 + e / 2, ym + 44, 'E', '#7c3aed', 'middle', true)
  L(x0 + e, ym, x0 + e, ym + 32 + ey, 'stroke="#7c3aed" stroke-dasharray="3 3"')
  if (other === 'hip') { dim(x1 - e, ym + 26 + ey, x1, ym + 26 + ey, '#7c3aed'); if (!inputs) T(x1 - e / 2, ym + 44, 'E', '#7c3aed', 'middle', true); L(x1 - e, ym, x1 - e, ym + 32 + ey, 'stroke="#7c3aed" stroke-dasharray="3 3"') }
  T(x0, y1 + 64 + dy, 'A: level, outside of the side plate to the centre of the ridge.', '#b91c1c', 'start', false, 11)
  T(x0, y1 + 80 + dy, 'E: level, outside of the end plate to the end of the ridge.', '#7c3aed', 'start', false, 11)
  const h = y1 + 92 + dy
  const at = { length: { x: (x0 + x1) / 2 - PIC_BOX_W / 2, y: y1 + 24 }, A: { x: 258, y: y1 - 24 }, EA: { x: x0 + 6, y: ym + 26 + ey }, EB: other === 'hip' ? { x: x1 - 6 - PIC_BOX_W, y: ym + 26 + ey } : null }
  const size = inputs ? `width="560" height="${h}" style="display:block;background:#fff"` : 'width="100%" style="max-width:560px;min-width:460px;background:#fff"'
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 ${h}" ${size}>${P.join('')}</svg>`, h, at }
}

/** The hipped roof's framing plan: plates, ridge, hips, commons, crown and every jack at its place, the jacks marked. End A on the left, side 1 at the bottom. */
export function hipPlanSvg(input: HipCutInput, list: HipCutList, other: HipOtherEnd): string {
  const L = input.lengthMm, A = input.runMm, S = 2 * A, oh = input.overhangMm
  const pad = 56
  const k = Math.min((900 - pad * 2) / (L + 2 * oh), 520 / (S + 2 * oh))
  const W = Math.round((L + 2 * oh) * k + pad * 2), H = Math.round((S + 2 * oh) * k + pad * 2 + 22)
  const X = (x: number) => +(pad + (x + oh) * k).toFixed(1)
  const Y = (y: number) => +(pad + (S + oh - y) * k).toFixed(1)          // y: 0 at side 1's plate (bottom), S at side 2's
  const P: string[] = []
  const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, w: number, dash = '') => P.push(`<line x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" stroke="${stroke}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`)
  const text = (x: number, y: number, s: string, size = 10, anchor = 'middle', fill = '#374151') => P.push(`<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" fill="${fill}" font-family="Arial, sans-serif">${esc(s)}</text>`)
  const mk = (kind: string, n: number) => list.members.find(m => m.mark === `${kind}${n}`)?.mark
  for (const x of list.commonsAt) { line(x, -oh, x, A, '#374151', 2); line(x, S + oh, x, A, '#374151', 2) }
  text(X(list.commonsAt[0]), Y(-oh) + 12, 'R1', 9)
  const same = list.ends.length === 2 && list.ends[0].endRunMm === list.ends[1].endRunMm && list.ends[0].pitchDeg === list.ends[1].pitchDeg
  list.ends.forEach((e, i) => {
    const fx = (x: number) => (e.end === 'A' ? x : L - x)                // distance from this end's plate, as a plan x
    const ohE = e.overhangMm, eR = e.endRunMm
    line(fx(0), 0, fx(eR), A, '#c2410c', 3); line(fx(0), S, fx(eR), A, '#c2410c', 3)
    line(fx(-ohE), -oh, fx(0), 0, '#c2410c', 3); line(fx(-ohE), S + oh, fx(0), S, '#c2410c', 3)
    line(fx(-ohE), A, fx(eR), A, '#7c3aed', 2.5)
    text(X(fx(-ohE)) + (e.end === 'A' ? -4 : 4), Y(A) + 3, mk('CR', same ? 1 : i + 1) ?? 'CR', 9, e.end === 'A' ? 'end' : 'start', '#7c3aed')
    const off = same || i === 0 ? 0 : list.ends[0].sideJackAt.length, offE = same || i === 0 ? 0 : list.ends[0].endJackAt.length
    e.sideJackAt.forEach((at, j) => {
      const top = (at * A) / eR
      line(fx(at), -oh, fx(at), top, '#2563eb', 1.5); line(fx(at), S + oh, fx(at), S - top, '#2563eb', 1.5)
      text(X(fx(at)), Y(-oh) + 12, mk('SJ', off + j + 1) ?? '', 8, 'middle', '#2563eb')
    })
    e.endJackAt.forEach((at, j) => {
      const reach = (Math.min(at, A) * eR) / A
      line(fx(-ohE), at, fx(reach), at, '#0891b2', 1.5); line(fx(-ohE), S - at, fx(reach), S - at, '#0891b2', 1.5)
      text(X(fx(-ohE)) + (e.end === 'A' ? -4 : 4), Y(at) + 3, mk('EJ', offE + j + 1) ?? '', 8, e.end === 'A' ? 'end' : 'start', '#0891b2')
    })
    line(fx(0), 0, fx(0), S, '#92400e', 4)
    text(X(fx(eR / 2)), Y(A / 2), mk('H', same ? 1 : i + 1) ?? 'H', 9, 'middle', '#c2410c')
  })
  line(0, 0, L, 0, '#92400e', 4); line(0, S, L, S, '#92400e', 4)
  if (other === 'wall') P.push(`<rect x="${X(L)}" y="${Y(S + oh)}" width="10" height="${((S + 2 * oh) * k).toFixed(1)}" fill="#6b7280"/>`)
  if (other === 'gable') line(L, 0, L, S, '#111827', 4)
  const eA = list.ends[0].endRunMm
  line(eA, A, eA + list.ridgeLengthMm, A, '#0f766e', 4)
  text(X(eA + list.ridgeLengthMm / 2), Y(A) - 6, `Ridge ${list.ridgeLengthMm}`, 11, 'middle', '#0f766e')
  text(pad - 6, pad - 12, 'End A', 11, 'start', '#111827'); text(W - pad + 6, pad - 12, 'End B', 11, 'end', '#111827')
  text(W / 2, H - 8, `${metres(L)} long  ·  ${metres(S)} span  ·  rafters at ${input.centresMm}mm centres  ·  hips orange, crown purple, jacks blue`, 11, 'middle', '#111827')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;min-width:520px;background:#fff">${P.join('')}</svg>`
}

// ── The cutting list in pictures ─────────────────────────────────────────────────────────────────────────────────────────────────
// One picture for each line of the cutting list: the piece laid flat on the bench, seen from the side, with its top edge at the top and its head (the ridge end) on the right.
// The cuts are drawn at their real angles; the length is not to scale. A piece with a side cut also gets a small view looking down on its top edge.

export function memberSvg(m: CutMember): string {
  const P: string[] = []
  const f = (n: number) => n.toFixed(1)
  const txt = (x: number, y: number, str: string, opt: { size?: number; anchor?: string; fill?: string; bold?: boolean } = {}) =>
    P.push(`<text x="${f(x)}" y="${f(y)}" font-size="${opt.size ?? 12}" text-anchor="${opt.anchor ?? 'middle'}" fill="${opt.fill ?? '#111827'}" font-family="Arial, sans-serif"${opt.bold ? ' font-weight="700"' : ''}>${esc(str)}</text>`)
  const dim = (x1: number, x2: number, y: number, label: string, colour: string) => {
    P.push(`<line x1="${f(x1)}" y1="${f(y)}" x2="${f(x2)}" y2="${f(y)}" stroke="${colour}" stroke-width="1.5"/>`)
    for (const x of [x1, x2]) P.push(`<line x1="${f(x)}" y1="${f(y - 6)}" x2="${f(x)}" y2="${f(y + 6)}" stroke="${colour}" stroke-width="1.5"/>`)
    txt((x1 + x2) / 2, y - 5, label, { fill: colour, bold: true })
  }
  const poly = (pts: number[][], fill = '#fde9c4') => P.push(`<polygon points="${pts.map(q => `${f(q[0])},${f(q[1])}`).join(' ')}" fill="${fill}" stroke="#78350f" stroke-width="2" stroke-linejoin="round"/>`)
  const W = 720, d = 46, yT = 86, Lpx = 420
  const raking = m.pitchDeg !== undefined
  const p = ((raking ? Math.min(60, Math.max(5, m.pitchDeg!)) : 0) * Math.PI) / 180
  const dt = d * Math.tan(p), s = Math.sin(p), c = Math.cos(p)
  const x0 = 34 + dt, xH = x0 + Lpx
  txt(14, 22, `${m.mark}`, { size: 16, bold: true, anchor: 'start', fill: '#78350f' })
  txt(14 + m.mark.length * 11 + 10, 22, `${m.name}  ·  ${m.section}  ·  ${m.qty} no.  ·  cut from ${m.orderMm}`, { size: 12, anchor: 'start' })
  let H = yT + d + 46
  if (!raking) {
    const joist = m.name.startsWith('Ceiling joist'), k = 22
    poly(joist ? [[x0 + k * 1.6, yT], [xH - k * 1.6, yT], [xH, yT + k], [xH, yT + d], [x0, yT + d], [x0, yT + k]] : [[x0, yT], [xH, yT], [xH, yT + d], [x0, yT + d]])
    dim(x0, xH, yT + d + 24, `Length ${m.lengthMm}`, '#b91c1c')
    txt(xH + 14, yT + d / 2 + 4, joist ? 'top corners cut to the pitch' : 'square cut both ends', { size: 11, anchor: 'start', fill: '#6d28d9', bold: true })
  } else {
    const hasBm = m.toBirdsmouthMm !== undefined
    const tail = hasBm && m.toBirdsmouthMm! < m.lengthMm - 1
    const xb = !hasBm ? x0 : tail ? Math.min(xH - 190, Math.max(x0 + 80, xH - Lpx * (m.toBirdsmouthMm! / m.lengthMm))) : x0
    // the birdsmouth: its plumb line drops from the top edge at xb, its seat runs level toward the head and out through the bottom edge
    const seatPx = Math.min(34, (d / 3) / Math.max(s, 0.12))
    const ky = d - seatPx * s
    const K = [xb - ky * Math.tan(p), yT + ky], B1 = [xb - dt, yT + d], B2 = [K[0] + seatPx * c, yT + d]
    const head = [[xH, yT], [xH - dt, yT + d]]
    if (!hasBm) poly([[x0, yT], ...head, [x0 - dt, yT + d]])
    else if (tail) poly([[x0, yT], ...head, B2, K, B1, [x0 - dt, yT + d]])
    else poly([[xb, yT], ...head, B2, K])
    // the top edge is the one measured along
    dim(tail || !hasBm ? x0 : xb, xH, yT - 36, `Length ${m.lengthMm}`, '#b91c1c')
    if (hasBm && tail) {
      dim(xb, xH, yT - 12, `Birdsmouth at ${m.toBirdsmouthMm}`, '#1d4ed8')
      P.push(`<line x1="${f(xb)}" y1="${f(yT - 12)}" x2="${f(K[0])}" y2="${f(K[1])}" stroke="#1d4ed8" stroke-dasharray="3 3"/>`)
    }
    if (hasBm) {
      const label = m.seatMm !== undefined ? `seat ${m.seatMm}, notch ${m.notchMm ?? ''} deep` : 'birdsmouth over the plate corner'
      txt(Math.max(B2[0] + 6, x0 + 30), yT + d + 18, label, { size: 11, fill: '#15803d', bold: true, anchor: 'start' })
    }
    txt(xH - dt / 2 - 8, yT + d + 18, `plumb cut ${m.pitchDeg}°`, { size: 11, fill: '#6d28d9', bold: true, anchor: 'end' })
    txt(xH + 8, yT + 12, 'head', { size: 10, fill: '#6b7280', anchor: 'start' })
    txt((tail || !hasBm ? x0 : xb) - dt - 6, yT + d - 4, 'foot', { size: 10, fill: '#6b7280', anchor: 'end' })
    txt(x0 + Lpx * 0.62, yT + d / 2 + 4, 'top edge up', { size: 10, fill: '#92400e' })
    if (m.sideCutDeg !== undefined) {
      // looking down on the top edge at the head: a jack has one side cut, a hip a double one that comes to a point
      const hip = m.name.startsWith('Hip'), w = 30, xe = W - 26, y1 = yT + 4, y2 = y1 + w
      const sc = (Math.min(65, Math.max(10, m.sideCutDeg)) * Math.PI) / 180
      const back = (hip ? w / 2 : w) * Math.tan(sc), xs = xe - back - 62
      poly(hip ? [[xs, y1], [xe - back, y1], [xe, (y1 + y2) / 2], [xe - back, y2], [xs, y2]] : [[xs, y1], [xe, y1], [xe - back, y2], [xs, y2]], '#fbd38d')
      txt((xs + xe) / 2, y1 - 22, 'looking down on', { size: 10, fill: '#6b7280' })
      txt((xs + xe) / 2, y1 - 10, 'the top edge at the head', { size: 10, fill: '#6b7280' })
      txt((xs + xe) / 2, y2 + 16, `${hip ? 'double side cut' : 'side cut'} ${m.sideCutDeg}°`, { size: 11, fill: '#c2410c', bold: true })
      txt((xs + xe) / 2, y2 + 29, hip ? 'off square, each side' : 'off square, to the long point', { size: 10, fill: '#c2410c' })
      H = Math.max(H, y2 + 38)
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;min-width:520px;background:#fff">${P.join('')}</svg>`
}
