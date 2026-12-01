'use client'

/**
 * Take-off: the wall view. One wall seen straight on, as you would stand in front of it: its length and height, its doors and windows and the symbols standing against it, with measurements, and the picture can be
 * saved or copied (to hand to an image generator, say). It shows what is on the plan and prices nothing; the only thing it changes is a window's sill height.
 * The geometry is lib/wall-elevation.ts, the drawings of the things lib/wall-elevation-art.ts.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { itemsOnFace, openingsOnFace, worktopRuns, dimensionStops, faceLengthPx, faceProjector, WORKTOP_TOP_MM, WORKTOP_MM, WINDOW_SILL_MM, type Face, type FaceOpeningIn, type FaceOpening, type FaceItem, type Pt } from '@/lib/wall-elevation'
import { elevationArt, stairArt, ART, type Art } from '@/lib/wall-elevation-art'
import { LAYOUT_SYMBOL_BY_ID, type PlanSymbol } from '@/lib/layout-symbols'

export interface WallViewEntry {
  key: string
  /** the room, or the heading the wall is listed under */
  group: string
  name: string
  face: Face
  heightMm: number
  /** the room's outline, for the little plan showing where you are standing */
  outline?: Pt[]
  /** seen from outside the house: what the face of the wall is made of (the outer layer's kind), so it is drawn as that and not as a room wall */
  outside?: string
}

interface Props {
  entries: WallViewEntry[]
  startKey: string | null
  /** the rooms are still being worked out */
  loading: boolean
  symbols: PlanSymbol[]
  openings: FaceOpeningIn[]
  mpp: number
  onSill: (openingId: string, sillMm: number) => void
  onClose: () => void
  /** go to the 3D view (of the room this wall is in, when it is in one) */
  on3d: (entryKey: string) => void
}

const INK = '#1f2937', DIM = '#475569'

const paint = (a: Art, i: number, sw: number) => {
  const common = { stroke: a.line === 0 ? 'none' : a.stroke ?? ART.edge, strokeWidth: sw * (a.line ?? 1), opacity: a.opacity }
  if (a.k === 'rect') return <rect key={i} {...common} x={a.x} y={a.y} width={a.w} height={a.h} rx={a.r} fill={a.fill} />
  if (a.k === 'circle') return <circle key={i} {...common} cx={a.cx} cy={a.cy} r={a.r} fill={a.fill} />
  return <path key={i} {...common} d={a.d} fill={a.fill ?? 'none'} strokeLinejoin="round" strokeLinecap="round" />
}

/** a door, window or structural opening in the wall */
function OpeningArt({ o, wallH, sw }: { o: FaceOpening; wallH: number; sw: number }) {
  const x = o.fromMm, w = o.toMm - o.fromMm, y = wallH - o.topMm, h = o.topMm - o.bottomMm
  if (w <= 0 || h <= 0) return null
  const k = o.kind
  const frame = { stroke: ART.edge, strokeWidth: sw }
  if (k === 'structural') {
    const beam = Math.min(220, Math.max(0, wallH - o.topMm))
    return (
      <g>
        <rect x={x} y={y} width={w} height={h} fill="#e2e8f0" stroke={ART.edge} strokeWidth={sw} strokeDasharray={`${sw * 8} ${sw * 5}`} />
        {beam > 20 && <rect x={x - Math.min(150, o.fromMm)} y={y - beam} width={w + Math.min(150, o.fromMm) + 150} height={beam} fill="#7c93ad" {...frame} />}
      </g>
    )
  }
  const glazed = o.isWindow || k === 'door-side-panel' || k === 'door-french' || k === 'door-bifold' || k === 'door-sliding'
  if (k === 'door-garage') {
    return (
      <g>
        <rect x={x} y={y} width={w} height={h} fill={ART.steel} {...frame} />
        {Array.from({ length: Math.floor(h / 220) }, (_, i) => <line key={i} x1={x} x2={x + w} y1={y + (i + 1) * 220} y2={y + (i + 1) * 220} {...frame} />)}
      </g>
    )
  }
  if (glazed) {
    const panes = k === 'door-french' ? 2 : k === 'door-bifold' ? Math.max(2, Math.round(w / 800)) : k === 'door-sliding' ? Math.max(2, Math.round(w / 1200)) : k === 'door-side-panel' ? 1 : Math.max(1, Math.round(w / 700))
    const pw = (w - 100) / panes
    return (
      <g>
        <rect x={x} y={y} width={w} height={h} fill={ART.white} {...frame} />
        {Array.from({ length: panes }, (_, i) => <rect key={i} x={x + 50 + i * pw + 20} y={y + 70} width={Math.max(0, pw - 40)} height={Math.max(0, h - 140)} fill={ART.glass} {...frame} />)}
        {o.isWindow && <rect x={x - 40} y={y + h} width={w + 80} height={45} fill={ART.white} {...frame} />}
        {!o.isWindow && k !== 'door-side-panel' && <rect x={x + w / 2 - 55} y={y + h * 0.5} width={20} height={150} fill={ART.handle} />}
      </g>
    )
  }
  const leaves = k.includes('double') ? 2 : 1
  const lw = (w - 90) / leaves
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={ART.linen} {...frame} />
      {Array.from({ length: leaves }, (_, i) => {
        const lx = x + 45 + i * lw
        return (
          <g key={i}>
            <rect x={lx} y={y + 45} width={lw} height={Math.max(0, h - 45)} fill={ART.white} {...frame} />
            {lw > 300 && h > 900 && <><rect x={lx + 90} y={y + 160} width={lw - 180} height={h * 0.36} fill="none" {...frame} /><rect x={lx + 90} y={y + h * 0.58} width={lw - 180} height={h * 0.32} fill="none" {...frame} /></>}
            <rect x={leaves === 2 ? (i === 0 ? lx + lw - 90 : lx + 30) : lx + lw - 100} y={y + h - 1050} width={60} height={22} rx={10} fill={ART.handle} />
          </g>
        )
      })}
    </g>
  )
}

/** a measurement chain along (or up) the picture */
function Chain({ stops, at, vertical, s, sw, wallH }: { stops: number[]; at: number; vertical?: boolean; s: number; sw: number; wallH: number }) {
  const out: React.ReactNode[] = []
  const Y = (z: number) => wallH - z
  if (vertical) out.push(<line key="l" x1={at} x2={at} y1={Y(stops[0])} y2={Y(stops[stops.length - 1])} stroke={DIM} strokeWidth={sw} />)
  else out.push(<line key="l" x1={stops[0]} x2={stops[stops.length - 1]} y1={at} y2={at} stroke={DIM} strokeWidth={sw} />)
  stops.forEach((m, i) => out.push(vertical
    ? <line key={'t' + i} x1={at - s * 0.7} x2={at + s * 0.7} y1={Y(m)} y2={Y(m)} stroke={DIM} strokeWidth={sw} />
    : <line key={'t' + i} x1={m} x2={m} y1={at - s * 0.7} y2={at + s * 0.7} stroke={DIM} strokeWidth={sw} />))
  for (let i = 0; i + 1 < stops.length; i++) {
    const a = stops[i], b = stops[i + 1], gap = b - a, text = String(Math.round(gap))
    const size = Math.min(s * 1.5, gap / (text.length * 0.62))
    if (size < s * 0.65) continue
    const mid = (a + b) / 2
    out.push(vertical
      ? <text key={'n' + i} transform={`translate(${at - s * 0.5} ${Y(mid)}) rotate(-90)`} textAnchor="middle" fontSize={size} fill={INK}>{text}</text>
      : <text key={'n' + i} x={mid} y={at - s * 0.45} textAnchor="middle" fontSize={size} fill={INK}>{text}</text>)
  }
  return <g>{out}</g>
}

/** the little plan: the room, the wall being looked at, and the way you are looking */
function KeyPlan({ entry }: { entry: WallViewEntry }) {
  const f = entry.face, pts = entry.outline ?? [f.a, f.b]
  const mid = { x: (f.a.x + f.b.x) / 2, y: (f.a.y + f.b.y) / 2 }
  const L = faceLengthPx(f)
  const eye = { x: mid.x + f.n.x * L * 0.35, y: mid.y + f.n.y * L * 0.35 }
  const xs = [...pts, f.a, f.b, eye].map(p => p.x), ys = [...pts, f.a, f.b, eye].map(p => p.y)
  const w = Math.max(...xs) - Math.min(...xs) || 1, h = Math.max(...ys) - Math.min(...ys) || 1, pad = Math.max(w, h) * 0.1, u = Math.max(w, h) / 80
  const tip = { x: mid.x + f.n.x * u * 6, y: mid.y + f.n.y * u * 6 }
  return (
    <svg viewBox={`${Math.min(...xs) - pad} ${Math.min(...ys) - pad} ${w + pad * 2} ${h + pad * 2}`} style={{ width: 110, height: 80, background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 6, flexShrink: 0 }} aria-label="Where you are looking from">
      {entry.outline && <polygon points={entry.outline.map(p => p.x + ',' + p.y).join(' ')} fill="#cbd5e1" stroke="#475569" strokeWidth={u * 1.4} />}
      <line x1={f.a.x} y1={f.a.y} x2={f.b.x} y2={f.b.y} stroke="#1565c0" strokeWidth={u * 3.5} />
      <line x1={eye.x} y1={eye.y} x2={tip.x} y2={tip.y} stroke="#d97706" strokeWidth={u * 1.8} />
      <path d={`M${tip.x - f.n.x * u * 3} ${tip.y - f.n.y * u * 3}L${tip.x + f.n.x * u * 3 - f.n.y * u * 3} ${tip.y + f.n.y * u * 3 + f.n.x * u * 3}L${tip.x + f.n.x * u * 3 + f.n.y * u * 3} ${tip.y + f.n.y * u * 3 - f.n.x * u * 3}Z`} fill="#d97706" />
      <circle cx={eye.x} cy={eye.y} r={u * 3} fill="#d97706" />
    </svg>
  )
}

/** the picture as a PNG, at a size an image generator can use */
async function pictureBlob(svg: SVGSVGElement): Promise<Blob> {
  const box = svg.viewBox.baseVal
  const width = 2400, height = Math.max(1, Math.round((width * box.height) / box.width))
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  copy.setAttribute('width', String(width))
  copy.setAttribute('height', String(height))
  copy.removeAttribute('style')
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const img = new Image()
    await new Promise<void>((ok, bad) => { img.onload = () => ok(); img.onerror = () => bad(new Error('the picture could not be drawn')); img.src = url })
    const canvas = document.createElement('canvas')
    canvas.width = width; canvas.height = height
    const c = canvas.getContext('2d')!
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, width, height)
    c.drawImage(img, 0, 0, width, height)
    return await new Promise<Blob>((ok, bad) => canvas.toBlob(b => (b ? ok(b) : bad(new Error('the picture could not be made'))), 'image/png'))
  } finally { URL.revokeObjectURL(url) }
}

const btn: React.CSSProperties = { padding: '7px 11px', fontSize: 12.5, borderRadius: 6, cursor: 'pointer', border: '1px solid #cbd5e1', background: '#fff', color: INK, fontFamily: 'inherit' }
const field: React.CSSProperties = { fontSize: 12.5, padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: INK, fontFamily: 'inherit' }

/** a millimetre box that only changes the value once a sensible number has been typed */
function MmBox({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  const [text, setText] = useState(String(value))
  useEffect(() => { setText(String(value)) }, [value])
  const commit = () => { const n = parseFloat(text); if (Number.isFinite(n) && n >= min && n <= max) { if (Math.round(n) !== value) onChange(Math.round(n)) } else setText(String(value)) }
  return <input aria-label={label} inputMode="numeric" value={text} onChange={e => setText(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') commit() }} style={{ ...field, width: 74 }} />
}

export default function WallViewModal({ entries, startKey, loading, symbols, openings, mpp, onSill, onClose, on3d }: Props) {
  const [key, setKey] = useState<string | null>(null)
  const [dims, setDims] = useState(true)
  const [names, setNames] = useState(false)
  const [heights, setHeights] = useState<Record<string, number>>({})
  const [said, setSaid] = useState('')
  const svgRef = useRef<SVGSVGElement>(null)
  const entry = entries.find(e => e.key === key) ?? entries.find(e => e.key === startKey) ?? entries[0]
  const at = entry ? entries.indexOf(entry) : -1
  // once there is a wall to show it stays chosen, even if the wall to start on changes under it
  useEffect(() => { if (entry && key === null && !loading) setKey(entry.key) }, [entry, key, loading])
  const go = (step: number) => { if (entries.length) { setKey(entries[(at + step + entries.length) % entries.length].key); setSaid('') } }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); return }
      const typing = (e.target as HTMLElement | null)?.closest?.('input, select, textarea')
      if (!typing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); go(e.key === 'ArrowLeft' ? -1 : 1) }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  const H = entry ? heights[entry.key] ?? entry.heightMm : 2400
  const L = entry ? Math.round(faceLengthPx(entry.face) * mpp * 1000) : 0
  const items: FaceItem[] = useMemo(() => (entry ? itemsOnFace(entry.face, symbols, mpp, H) : []), [entry, symbols, mpp, H])
  const holes: FaceOpening[] = useMemo(() => (entry ? openingsOnFace(entry.face, openings, mpp, H) : []), [entry, openings, mpp, H])

  const fileName = entry ? ('wall view ' + entry.group + ' ' + entry.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.png' : 'wall-view.png'
  async function save() {
    if (!svgRef.current) return
    try {
      const blob = await pictureBlob(svgRef.current)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = fileName
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
      setSaid('Saved to your downloads as ' + fileName)
    } catch (e) { setSaid('Could not save the picture: ' + (e instanceof Error ? e.message : 'unknown error')) }
  }
  async function copy() {
    if (!svgRef.current) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pictureBlob(svgRef.current) })])
      setSaid('Copied. Paste it where you want it (Ctrl+V).')
    } catch { setSaid('This browser would not copy the picture. Use Save picture instead.') }
  }

  // the picture, in mm: the wall from 0 to L across, the floor at H down
  const s = Math.max(L, H * 1.5) / 95
  const sw = s * 0.12
  const high = items.some(i => LAYOUT_SYMBOL_BY_ID[i.typeId]?.overhead)
  const windows = holes.filter(o => o.isWindow)
  // rows of measurements above the wall: the wall units, then the windows
  const above = [...(high ? ['high' as const] : []), ...(windows.length ? ['windows' as const] : [])]
  const top = dims ? s * (5 + above.length * 4) : s * 3
  const left = dims ? s * 9 : s * 3, right = s * 3, bottom = dims ? s * 12 : s * 4
  const runs = worktopRuns(items)
  const marks = Array.from(new Set([0, ...(runs.length ? [WORKTOP_TOP_MM] : []), ...items.filter(i => i.typeId.startsWith('k-wall')).map(i => i.bottomMm), ...holes.filter(o => o.isWindow).flatMap(o => [o.bottomMm, o.topMm]), H])).sort((a, b) => a - b).filter((m, i, all) => i === 0 || m - all[i - 1] > 60 || m === H)
  const drawItem = (i: FaceItem) => {
    const sym = i.stair && entry ? symbols.find(q => q.id === i.id) : undefined
    if (sym && entry) {
      // a staircase goes up through the ceiling: it is cut off at the top and sides of the wall
      return (
        <g key={i.id} data-wall-item={i.typeId} data-wall-view={i.view} clipPath="url(#wv-wall)">
          {stairArt(sym.typeId, sym.widthMm, sym.depthMm, sym.stair, faceProjector(entry.face, sym, mpp), H).map((a, k) => paint(a, k, sw))}
        </g>
      )
    }
    const w = i.toMm - i.fromMm, h = i.topMm - i.bottomMm
    const flip = i.view === 'side' ? i.backAt === 'right' : !!i.mirrored
    return (
      <g key={i.id} data-wall-item={i.typeId} data-wall-view={i.view} transform={`translate(${i.fromMm} ${H - i.topMm})${flip ? ` translate(${w} 0) scale(-1 1)` : ''}`}>
        {elevationArt(i.typeId, w, h, { view: i.view, bottomMm: i.bottomMm, aboveMm: H - i.topMm }).map((a, k) => paint(a, k, sw))}
      </g>
    )
  }
  const floorItems = items.filter(i => !LAYOUT_SYMBOL_BY_ID[i.typeId]?.overhead), highItems = items.filter(i => LAYOUT_SYMBOL_BY_ID[i.typeId]?.overhead)
  const groups = Array.from(new Set(entries.map(e => e.group)))

  const body = (
    <div role="dialog" aria-modal="true" aria-label="Wall view" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 100002, background: 'rgba(15,23,42,0.62)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14 }}>
      <div style={{ width: 'min(1180px, 100%)', maxHeight: '96vh', overflow: 'auto', background: '#fff', color: INK, borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,0.4)', padding: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
          <strong style={{ fontSize: 15 }}>Wall view</strong>
          {entry && (
            <>
              <button type="button" style={btn} onClick={() => go(-1)} aria-label="The wall before">◀</button>
              <select aria-label="Which wall" value={entry.key} onChange={e => { setKey(e.target.value); setSaid('') }} style={{ ...field, maxWidth: 300 }}>
                {groups.map(g => <optgroup key={g} label={g}>{entries.filter(e => e.group === g).map(e => <option key={e.key} value={e.key}>{g} · {e.name} ({Math.round(faceLengthPx(e.face) * mpp * 1000)} mm)</option>)}</optgroup>)}
              </select>
              <button type="button" style={btn} onClick={() => go(1)} aria-label="The next wall">▶</button>
              <label style={{ fontSize: 12.5, display: 'flex', gap: 5, alignItems: 'center' }}>Wall height <MmBox label="Wall height in mm" value={H} min={500} max={8000} onChange={n => setHeights(h => ({ ...h, [entry.key]: n }))} /> mm</label>
              <label style={{ fontSize: 12.5, display: 'flex', gap: 5, alignItems: 'center', cursor: 'pointer' }}><input type="checkbox" checked={dims} onChange={e => setDims(e.target.checked)} style={{ width: 'auto' }} /> Measurements</label>
              <label style={{ fontSize: 12.5, display: 'flex', gap: 5, alignItems: 'center', cursor: 'pointer' }}><input type="checkbox" checked={names} onChange={e => setNames(e.target.checked)} style={{ width: 'auto' }} /> Names</label>
            </>
          )}
          <button type="button" style={{ ...btn, marginLeft: 'auto' }} onClick={onClose}>Close ✕</button>
        </div>

        {loading ? <div style={{ padding: 40, textAlign: 'center', color: DIM }}>Working out the rooms…</div>
          : !entry ? <div style={{ padding: 40, textAlign: 'center', color: DIM }}>There are no walls to look at yet. Set the scale and draw some walls on this plan, then open the wall view again.</div>
          : (
            <>
              <div style={{ border: '1px solid #cbd5e1', borderRadius: 8, background: '#fff', padding: 4 }}>
                <svg ref={svgRef} data-testid="wall-view-picture" viewBox={`${-left} ${-top} ${L + left + right} ${H + top + bottom}`} style={{ width: '100%', maxHeight: '60vh', display: 'block' }} fontFamily="Arial, Helvetica, sans-serif">
                  <rect x={-left} y={-top} width={L + left + right} height={H + top + bottom} fill="#ffffff" />
                  <clipPath id="wv-wall"><rect x={0} y={0} width={L} height={H} /></clipPath>
                  {entry.outside === 'brick' && (
                    <defs>
                      <pattern id="wv-brick" width={450} height={150} patternUnits="userSpaceOnUse" patternTransform={`translate(0 ${H % 150})`}>
                        <rect width={450} height={150} fill="#b9745b" />
                        <path d="M0 5H450M0 80H450M5 5V80M230 5V80M117 80V155M342 80V155" stroke="#e3d8cb" strokeWidth={10} />
                      </pattern>
                    </defs>
                  )}
                  <rect x={0} y={0} width={L} height={H} fill={entry.outside === 'brick' ? 'url(#wv-brick)' : entry.outside === 'block' ? '#c9cbce' : entry.outside === 'timber' ? '#c8a574' : entry.outside ? '#ece5d6' : '#f6f2ea'} stroke={ART.edge} strokeWidth={sw * 1.6} />
                  {!entry.outside && <rect x={0} y={H - 100} width={L} height={100} fill="#ffffff" stroke={ART.edge} strokeWidth={sw * 0.6} />}
                  <rect x={-s * 2} y={H} width={L + s * 4} height={s * 1.6} fill={entry.outside ? '#8f9b6f' : '#b7a894'} />
                  <line x1={-s * 2} x2={L + s * 2} y1={H} y2={H} stroke={ART.edge} strokeWidth={sw * 2} />
                  {holes.map(o => <g key={o.id} data-wall-opening={o.ref}><OpeningArt o={o} wallH={H} sw={sw} /></g>)}
                  {floorItems.map(drawItem)}
                  {runs.map((r, i) => <rect key={i} data-worktop="1" x={r.fromMm} y={H - WORKTOP_TOP_MM} width={r.toMm - r.fromMm} height={WORKTOP_MM} fill={ART.worktop} stroke={ART.edge} strokeWidth={sw} />)}
                  {highItems.map(drawItem)}
                  {names && items.map(i => { const label = LAYOUT_SYMBOL_BY_ID[i.typeId]?.label ?? ''; const size = Math.min(s * 1.4, ((i.toMm - i.fromMm) * 1.7) / Math.max(8, label.length)); return <text key={'name' + i.id} x={(i.fromMm + i.toMm) / 2} y={H - (i.bottomMm + i.topMm) / 2} textAnchor="middle" dominantBaseline="central" fontSize={size} fontWeight={700} fill={INK} stroke="#ffffff" strokeWidth={size * 0.22} paintOrder="stroke">{label}</text> })}
                  {(dims || names) && holes.map(o => { const size = Math.min(s * 1.4, (o.toMm - o.fromMm) / 9); const cx = (o.fromMm + o.toMm) / 2, cy = H - o.topMm + Math.min(s * 2.4, (o.topMm - o.bottomMm) / 3); return <text key={'ref' + o.id} x={cx} y={cy} textAnchor="middle" fontSize={size} fontWeight={700} fill={INK} stroke="#ffffff" strokeWidth={size * 0.22} paintOrder="stroke">{o.ref} · {o.widthMm} × {o.heightMm}</text> })}
                  {dims && (
                    <g>
                      <text x={0} y={-top + s * 2.2} fontSize={s * 1.8} fontWeight={700} fill={INK}>{entry.group} · {entry.name}</text>
                      {above.map((row, k) => <Chain key={row} stops={dimensionStops(L, items, holes, row)} at={-s * (2 + k * 4)} s={s} sw={sw} wallH={H} />)}
                      <Chain stops={dimensionStops(L, items, holes, 'floor')} at={H + s * 5.5} s={s} sw={sw} wallH={H} />
                      {dimensionStops(L, items, holes, 'floor').length > 2 && <Chain stops={[0, L]} at={H + s * 9.5} s={s} sw={sw} wallH={H} />}
                      <Chain stops={marks} at={-s * 3} vertical s={s} sw={sw} wallH={H} />
                      {marks.length > 2 && <Chain stops={[0, H]} at={-s * 6.5} vertical s={s} sw={sw} wallH={H} />}
                    </g>
                  )}
                </svg>
              </div>

              <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap', marginTop: 10 }}>
                <KeyPlan entry={entry} />
                <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button type="button" style={{ ...btn, background: '#1565c0', borderColor: '#1565c0', color: '#fff', fontWeight: 700 }} onClick={save}>⬇ Save picture</button>
                    <button type="button" style={btn} onClick={copy}>📋 Copy picture</button>
                    <button type="button" style={btn} onClick={() => on3d(entry.key)}>◳ 3D view{entry.key.startsWith('r:') ? ' of this room' : ''}</button>
                    {said && <span role="status" style={{ fontSize: 12, color: DIM }}>{said}</span>}
                  </div>
                  {windows.length > 0 && (
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 8, fontSize: 12.5 }}>
                      {windows.map(o => <label key={o.id} style={{ display: 'flex', gap: 5, alignItems: 'center' }}>{o.ref} sill <MmBox label={o.ref + ' sill height in mm'} value={o.bottomMm} min={0} max={Math.max(0, H - o.heightMm)} onChange={n => onSill(o.id, n)} /> mm</label>)}
                      <span style={{ color: DIM, fontSize: 11.5 }}>Sills start at {WINDOW_SILL_MM} mm; changing one changes this view only, not any price.</span>
                    </div>
                  )}
                  <div style={{ fontSize: 11.5, color: DIM, marginTop: 8, lineHeight: 1.5 }}>
                    {items.length === 0 && holes.length === 0 && !entry.outside ? 'Nothing stands against this wall yet: place symbols against it with the 🛋 Symbols tool. ' : ''}
                    Shows doors, windows and the 🛋 Symbols. Things placed with the kitchen, plumbing or electrics tools are not drawn here. It is a simple picture to show the layout, not a working drawing.
                    {holes.some(o => o.clipped) ? ' ⚠ An opening is wider or taller than this side of the wall, so it is cut off.' : ''}
                  </div>
                </div>
              </div>
            </>
          )}
      </div>
    </div>
  )
  return typeof document === 'undefined' ? null : createPortal(body, document.body)
}
