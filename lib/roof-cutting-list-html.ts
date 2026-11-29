// The framing plan and the printable sheet of a roof cutting list. Pure strings, so the screen and the print-out are the same picture and words. No prices anywhere.

import type { GableCutInput, GableCutList, TimberOrder } from './roof-cutting-list'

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
export function cuttingListHtml(head: SheetHeader, input: GableCutInput, list: GableCutList): string {
  const rows = list.members.map(m => `<tr><td><b>${esc(m.mark)}</b></td><td>${esc(m.name)}</td><td>${esc(m.section)}</td><td class="n">${m.qty}</td><td class="n"><b>${m.lengthMm}</b></td><td class="n">${m.pitchDeg !== undefined ? m.pitchDeg + '°' : ''}</td><td class="n">${m.toBirdsmouthMm ?? ''}</td><td class="n">${m.seatMm ?? ''}</td><td class="n">${m.notchMm ?? ''}</td><td class="n">${m.orderMm}</td></tr><tr class="cuts"><td></td><td colspan="9">${m.cuts.map(esc).join(' ')}${m.positionsMm && m.qty < 40 ? ` <i>At ${m.positionsMm.map(p => esc(p)).join(', ')}mm from end A.</i>` : ''}</td></tr>`).join('')
  const order = list.order.map(o => `<tr><td>${esc(o.section)}</td><td>${esc(orderLine(o))}${o.tooLong.length ? ` <b>plus ${o.tooLong.length} too long for the lengths listed</b>` : ''}</td><td class="n">${metres(o.buyMm)}</td><td class="n">${metres(o.offcutMm)}</td></tr>`).join('')
  const warn = list.warnings.length ? `<div class="warn"><b>Check:</b><ul>${list.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''
  const sub = [head.job, head.address].filter(Boolean).map(esc).join(' · ')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(head.title)}</title><style>
body{font-family:Arial,Helvetica,sans-serif;color:#111827;margin:24px;font-size:12px}h1{font-size:20px;margin:0 0 2px}h2{font-size:14px;margin:18px 0 6px}
.sub{color:#4b5563;margin-bottom:10px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #d1d5db;padding:4px 6px;text-align:left;vertical-align:top}
th{background:#f3f4f6;font-size:11px}.n{text-align:right;white-space:nowrap}tr.cuts td{border-top:none;color:#374151;font-size:11px}
.facts{display:flex;flex-wrap:wrap;gap:6px 22px;margin:8px 0}.warn{border:1px solid #f59e0b;background:#fffbeb;padding:6px 10px;margin:10px 0}.warn ul{margin:4px 0 0 18px;padding:0}
.foot{margin-top:16px;color:#6b7280;font-size:10.5px}@media print{body{margin:10mm}h2{break-after:avoid}tr{break-inside:avoid}}
</style></head><body>
<h1>${esc(head.title)}</h1><div class="sub">${sub}${sub && (head.by || head.date) ? ' · ' : ''}${[head.by, head.date].filter(Boolean).map(esc).join(' · ')}</div>
<div class="facts"><span><b>Pitch:</b> ${list.pitch1Deg}°${list.pitch2Deg !== null && list.pitch2Deg !== list.pitch1Deg ? ` (side 1), ${list.pitch2Deg}° (side 2)` : ''}</span><span><b>Top of ridge above top of plate:</b> ${list.ridgeHeightMm}mm</span><span><b>Along the ridge:</b> ${input.lengthMm}mm</span><span><b>Rafters:</b> ${input.rafter.widthMm} × ${input.rafter.depthMm} at ${input.centresMm}mm centres</span><span><b>Overhang:</b> ${input.overhangMm}mm</span><span><b>Ridge thickness:</b> ${input.ridgeThicknessMm}mm</span></div>
${warn}
<h2>Framing plan</h2>${framingPlanSvg(input, list)}
<h2>Cutting list (all sizes in mm)</h2>
<table><thead><tr><th>Mark</th><th>Member</th><th>Size</th><th class="n">No.</th><th class="n">Length</th><th class="n">Pitch</th><th class="n">Birdsmouth at</th><th class="n">Seat</th><th class="n">Notch</th><th class="n">Cut from</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Timber to order</h2>
<table><thead><tr><th>Size</th><th>Lengths</th><th class="n">Bought</th><th class="n">Left over</th></tr></thead><tbody>${order}</tbody></table>
<div class="foot">Lengths are along the top edge, long point to long point. "Birdsmouth at" is along the top edge from the ridge cut to the plumb line of the birdsmouth, which sits against the outside of the wall plate. "Cut from" is the finished length plus the extra the plumb cuts need and a trimming allowance. This is a carpenter's cutting list worked out from the sizes measured on site: check the first rafter as a pattern before cutting the rest. Timber sizes are as specified by the designer or engineer, not checked here.</div>
</body></html>`
}
