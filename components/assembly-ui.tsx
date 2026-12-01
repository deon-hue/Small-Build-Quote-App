'use client'

// Shared, geometry-agnostic building blocks for assembly calculators — the cost breakdown
// table, the labour and misc-materials sections, the openings editor, and small dimension/
// property-row helpers. None of this knows whether it's costing a stud wall, a block wall,
// or a future roof/foundation module — it only ever sees CostedLine[]/AssemblyOpening[] and
// callbacks. Each calculator component supplies its own geometry, layer list, and elevation
// drawing; everything here is what stays identical across all of them.

import { useCalcQty } from '@/components/calc-state'
import { qtyOf, scaleLines, qtyDescription } from '@/lib/assembly-qty'
import React, { useEffect, useRef, useState } from 'react'
import NumInput from '@/components/NumInput'
import { createPortal } from 'react-dom'
import type { AssemblyOpening, CostedLine } from '@/lib/assembly-calc'
import type { BOLabourTrade } from '@/lib/back-office-types'
import { openMaterialsPrintView, downloadMaterialsCsv } from '@/lib/materials-report'
import { useRateLinks } from '@/components/RateLinks'
import { linkedRate, isLinkable, packsFor, purchaseListLine } from '@/lib/rate-links'
import RateLinkPicker from '@/components/RateLinkPicker'
import MaterialsPriceRequest from '@/components/MaterialsPriceRequest'

export const CATEGORY_LABEL: Record<string, string> = { materials: 'Materials', labour: 'Labour', plant: 'Plant', subcontractors: 'Subcontractors', other: 'Other' }

export const propInput: React.CSSProperties = { width: '100%', fontSize: 12, padding: '4px 6px', border: '1px solid #e2e8f0', borderRadius: 4, boxSizing: 'border-box' }
export const miniInput: React.CSSProperties = { width: '100%', fontSize: 11, padding: '3px 4px', border: '1px solid #e2e8f0', borderRadius: 4, boxSizing: 'border-box' }

// A named block of a calculator's properties panel (Build-up, Joists, Edges, Piers, Foundation, ...) that
// opens and closes by clicking its heading — closed by default whenever the calculator opens, so a job with
// nothing unusual about its foundation, say, doesn't force the estimator to scroll past it to reach the
// sections they actually need to look at. `defaultOpen` is read once, on mount, so switching sub-phases or
// reopening the calculator collapses everything again rather than remembering the last state.
export function CollapsibleSection({ title, borderColor = '#bae6fd', defaultOpen = false, children }: {
  title: string
  borderColor?: string
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = React.useState(defaultOpen)
  return (
    <div style={{ borderTop: `1px solid ${borderColor}`, paddingTop: 8 }}>
      <button type="button" onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: 5, width: '100%', background: 'none', border: 'none',
          padding: 0, marginBottom: open ? 4 : 0, cursor: 'pointer', textAlign: 'left',
        }}>
        <span style={{ fontSize: 9, color: '#94a3b8', transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 0.1s', display: 'inline-block', width: 10 }}>▶</span>
        <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4 }}>{title}</span>
      </button>
      {open && children}
    </div>
  )
}

// Print + CSV export for a materials list — used both inside a calculator (the current,
// possibly-unsaved calculation) and on a quote's sub-phase (its last-saved snapshot). Only
// materials-category lines make sense here (labour/profit aren't something you buy), so
// this filters defensively even though every caller today already passes materials only.
export function MaterialsListButtons({ lines, title, location, description: words, compact, qty: ownQty }: {
  /** how many of this the list is for, when the calculator keeps its Qty outside the saved state */
  qty?: number
  lines: CostedLine[]
  title: string
  location?: string
  description?: string
  /** Smaller icon-only buttons for a tight header row, vs. labelled buttons for a summary panel. */
  compact?: boolean
}) {
  // the materials for as many as the calculator's Qty says, as the saved quote has them
  const calcQty = useCalcQty()
  const qty = qtyOf(ownQty ?? calcQty)
  const materials = scaleLines(lines.filter(l => l.category === 'materials'), qty)
  const description = words === undefined ? undefined : qtyDescription(words, qty)
  const [asking, setAsking] = useState(false)
  // for the suppliers, a line linked to a Back Office product is asked for as that product, in its own unit (and whole packs), not in the calculator's unit
  const rlinks = useRateLinks()
  if (materials.length === 0) return null
  const supplyLines = materials.map(l => {
    const link = rlinks?.linkFor(l.layerId)
    return purchaseListLine(l, link, link ? rlinks!.items.find(i => i.kind === link.kind && i.id === link.refId) : undefined)
  })
  // Solid, higher-contrast style — a faint outline button on a white card was easy to miss
  // entirely. Keeps a short text label even in compact mode (bare icons aren't self-explanatory).
  const btnStyle: React.CSSProperties = {
    fontSize: 11, padding: compact ? '5px 9px' : '5px 10px', borderRadius: 5, cursor: 'pointer',
    border: '1px solid #cbd5e1', background: '#eef2f6', color: '#1e293b', fontWeight: 700,
    display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap',
  }
  return (
    <div style={{ display: 'flex', gap: 6 }}>
      <button type="button" style={btnStyle} title="Print the materials list — or save as PDF from the print dialog"
        onClick={() => openMaterialsPrintView(materials, { title, location, description })}>
        🖨 {compact ? 'Print' : 'Materials List'}
      </button>
      <button type="button" style={btnStyle} title="Download the materials list as a CSV"
        onClick={() => downloadMaterialsCsv(title, materials)}>
        ⬇ CSV
      </button>
      <button type="button" style={btnStyle} title="Ask suppliers or merchants to price this materials list: they get a link and give you a price, no login"
        onClick={() => setAsking(true)}>
        ✉ Prices
      </button>
      {asking && createPortal(<MaterialsPriceRequest lines={supplyLines} title={title} location={location} onClose={() => setAsking(false)} />, document.body)}
    </div>
  )
}

/** The button that takes a room, kitchen, staircase, run or other card off a calculator: a small red-edged button with words, never a bare ×, which nobody could find. */
export function RemoveButton({ onClick, title, label = 'Remove' }: { onClick: () => void; title?: string; label?: string }) {
  return (
    <button type="button" onClick={onClick} title={title ?? label}
      style={{ background: '#fff', border: '1px solid #fca5a5', borderRadius: 4, color: '#dc2626', cursor: 'pointer', fontSize: 11, fontWeight: 600, padding: '3px 8px', whiteSpace: 'nowrap' }}>{label}</button>
  )
}

export function PropRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 10, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 2 }}>{label}</div>
      {children}
    </div>
  )
}

// ── Labour — manual trade + hours, priced from real Back Office day rates. Never derived
// from geometry: the estimator picks a trade, allows some time, and can add another trade
// for the next task (e.g. carpenter to build, plasterer to board). ──
export interface LabourLine { id: string; tradeId: string; task: string; hours: number }
let _labourLineId = 0
export const newLabourLineId = () => `ll-${++_labourLineId}`
export function hourlyRate(trade: BOLabourTrade): number { return +(trade.day_rate / 8).toFixed(2) }

export function LabourSection({ labourLines, labourTrades, onAdd, onUpdate, onRemove }: {
  labourLines: LabourLine[]
  labourTrades: BOLabourTrade[]
  onAdd: () => void
  onUpdate: (id: string, patch: Partial<LabourLine>) => void
  onRemove: (id: string) => void
}) {
  return (
    <div style={{ gridColumn: '1 / -1', marginTop: 4 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 6 }}>
        Labour — pick a trade, allow some time, add another trade for the next task
      </div>
      {labourTrades.length === 0 ? (
        <div style={{ fontSize: 12, color: '#94a3b8', fontStyle: 'italic', padding: '6px 0' }}>
          No Back Office labour trades found — add some under Back Office → Labour &amp; Trades.
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr 70px 90px 90px 20px', gap: 6, marginBottom: 3 }}>
            {['Trade', 'Task', 'Hours', 'Rate', 'Cost'].map(h => (
              <div key={h} style={{ fontSize: 9, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.3 }}>{h}</div>
            ))}
            <div />
          </div>
          {labourLines.map(l => {
            const trade = labourTrades.find(t => t.id === l.tradeId)
            const rate = trade ? hourlyRate(trade) : 0
            const cost = trade ? +(l.hours * rate).toFixed(2) : 0
            return (
              <div key={l.id} style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr 70px 90px 90px 20px', gap: 6, marginBottom: 4, alignItems: 'center' }}>
                <select value={l.tradeId} onChange={e => onUpdate(l.id, { tradeId: e.target.value })} style={miniInput}>
                  <option value="">Select trade…</option>
                  {labourTrades.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <input value={l.task} onChange={e => onUpdate(l.id, { task: e.target.value })}
                  placeholder="e.g. Build stud wall" style={miniInput} />
                <NumInput type="number" min={0} step={0.5} value={l.hours}
                  onChange={e => onUpdate(l.id, { hours: +e.target.value || 0 })} style={miniInput} />
                <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#94a3b8' }}>{trade ? `£${rate.toFixed(2)}/hr` : '—'}</div>
                <div style={{ fontSize: 12, fontFamily: 'monospace', fontWeight: 600 }}>{trade ? `£${cost.toFixed(2)}` : '—'}</div>
                <button onClick={() => onRemove(l.id)} title="Remove this labour line"
                  style={{ background: 'none', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: 14 }}>×</button>
              </div>
            )
          })}
          <button onClick={onAdd}
            style={{ fontSize: 11, border: '1px dashed #94a3b8', background: 'transparent', borderRadius: 4, color: '#64748b', padding: '3px 8px', cursor: 'pointer' }}>
            + Add Trade
          </button>
        </>
      )}
    </div>
  )
}

// ── Miscellaneous Materials — freeform name/qty/unit/rate lines for anything not covered
// by the standard layers (fixings, adhesive, sundries, ...). ──
export interface MiscMaterialLine { id: string; name: string; qty: number; unit: string; unitCost: number }
let _miscMaterialLineId = 0
export const newMiscMaterialLineId = () => `misc-${++_miscMaterialLineId}`

export function MiscMaterialsSection({ miscMaterialLines, onAdd, onUpdate, onRemove }: {
  miscMaterialLines: MiscMaterialLine[]
  onAdd: () => void
  onUpdate: (id: string, patch: Partial<MiscMaterialLine>) => void
  onRemove: (id: string) => void
}) {
  return (
    <div style={{ gridColumn: '1 / -1', marginTop: 4 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 6 }}>
        Miscellaneous Materials — anything not covered by the layers below
      </div>
      {miscMaterialLines.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 70px 80px 90px 90px 20px', gap: 6, marginBottom: 3 }}>
          {['Name', 'Qty', 'Unit', 'Rate', 'Cost'].map(h => (
            <div key={h} style={{ fontSize: 9, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.3 }}>{h}</div>
          ))}
          <div />
        </div>
      )}
      {miscMaterialLines.map(m => {
        const cost = +(m.qty * m.unitCost).toFixed(2)
        return (
          <div key={m.id} style={{ display: 'grid', gridTemplateColumns: '2fr 70px 80px 90px 90px 20px', gap: 6, marginBottom: 4, alignItems: 'center' }}>
            <input value={m.name} onChange={e => onUpdate(m.id, { name: e.target.value })}
              placeholder="e.g. Fixings" style={miniInput} />
            <NumInput type="number" min={0} step={0.5} value={m.qty}
              onChange={e => onUpdate(m.id, { qty: Math.max(0, +e.target.value || 0) })} style={miniInput} />
            <input value={m.unit} onChange={e => onUpdate(m.id, { unit: e.target.value })}
              placeholder="item" style={miniInput} />
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
              <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#94a3b8' }}>£</span>
              <NumInput type="number" min={0} step={0.01} value={m.unitCost}
                onChange={e => onUpdate(m.id, { unitCost: Math.max(0, +e.target.value || 0) })} style={miniInput} />
            </div>
            <div style={{ fontSize: 12, fontFamily: 'monospace', fontWeight: 600 }}>£{cost.toFixed(2)}</div>
            <button onClick={() => onRemove(m.id)} title="Remove this material"
              style={{ background: 'none', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: 14 }}>×</button>
          </div>
        )
      })}
      <button onClick={onAdd}
        style={{ fontSize: 11, border: '1px dashed #94a3b8', background: 'transparent', borderRadius: 4, color: '#64748b', padding: '3px 8px', cursor: 'pointer' }}>
        + Add Material
      </button>
    </div>
  )
}

// ── Openings — shared by every module that can have a window/door/custom opening. The
// elevation drawing and geometry differ per module (framed vs. masonry), but the editable
// width/height/offset/sill fields are identical. ──
let _openingId = 0
export const newOpeningId = () => `op-${++_openingId}`

export function OpeningsEditor({ openings, onAdd, onUpdate, onRemove, extraRow, withBifold }: {
  openings: AssemblyOpening[]
  onAdd: () => void
  onUpdate: (id: string, patch: Partial<AssemblyOpening>) => void
  onRemove: (id: string) => void
  /** Optional per-opening extra line under its row — e.g. the cavity wall's lintel type. */
  extraRow?: (o: AssemblyOpening) => React.ReactNode
  /** Offer a bi-fold door as a kind of opening (a wide opening that runs to the floor). */
  withBifold?: boolean
}) {
  return (
    <div style={{ marginTop: 4 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 }}>
        Openings
      </div>
      {openings.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr 1fr 20px', gap: 4, marginBottom: 3 }}>
          {['Kind', 'Width', 'Height', 'From left', 'Sill'].map(h => (
            <div key={h} style={{ fontSize: 9, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.3 }}>{h}</div>
          ))}
          <div />
        </div>
      )}
      {openings.map(o => (
        <React.Fragment key={o.id}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr 1fr 20px', gap: 4, marginBottom: 4, alignItems: 'center' }}>
          <select value={o.kind} onChange={e => onUpdate(o.id, { kind: e.target.value as AssemblyOpening['kind'], sillHeightMm: e.target.value === 'door' || e.target.value === 'bifold' ? 0 : (o.sillHeightMm || 900) })} style={miniInput}>
            <option value="window">Window</option>
            <option value="door">Door</option>
            {(withBifold || o.kind === 'bifold') && <option value="bifold">Bi-fold door</option>}
            <option value="custom">Custom</option>
          </select>
          <NumInput type="number" title="Width of the opening (mm)" value={o.widthMm} onChange={e => onUpdate(o.id, { widthMm: +e.target.value || 0 })} style={miniInput} />
          <NumInput type="number" title="Height of the opening itself (mm)" value={o.heightMm} onChange={e => onUpdate(o.id, { heightMm: +e.target.value || 0 })} style={miniInput} />
          <NumInput type="number" title="Distance from the wall's left end to the opening's left edge (mm)" value={o.offsetMm} onChange={e => onUpdate(o.id, { offsetMm: +e.target.value || 0 })} style={miniInput} />
          <NumInput type="number" title="Sill height — floor to the bottom of the opening (mm), 0 for a door" value={o.sillHeightMm} onChange={e => onUpdate(o.id, { sillHeightMm: +e.target.value || 0 })} style={miniInput} disabled={o.kind === 'door'} />
          <button onClick={() => onRemove(o.id)} title="Remove opening"
            style={{ background: 'none', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: 14 }}>×</button>
        </div>
        {extraRow?.(o)}
        </React.Fragment>
      ))}
      <button onClick={onAdd}
        style={{ fontSize: 11, border: '1px dashed #94a3b8', background: 'transparent', borderRadius: 4, color: '#64748b', padding: '3px 8px', cursor: 'pointer' }}>
        + Opening
      </button>
    </div>
  )
}

// A dimension line with end-ticks and a centred label — the standard elevation-drawing
// convention, used for every measurement annotation in every calculator's elevation SVG.
export function HDim({ x1, x2, y, label }: { x1: number; x2: number; y: number; label: string }) {
  if (Math.abs(x2 - x1) < 1) return null
  return (
    <g>
      <line x1={x1} y1={y - 4} x2={x1} y2={y + 4} stroke="#94a3b8" strokeWidth={1} />
      <line x1={x2} y1={y - 4} x2={x2} y2={y + 4} stroke="#94a3b8" strokeWidth={1} />
      <line x1={x1} y1={y} x2={x2} y2={y} stroke="#94a3b8" strokeWidth={1} />
      <text x={(x1 + x2) / 2} y={y - 3} textAnchor="middle" fontSize={8} fill="#64748b">{label}</text>
    </g>
  )
}
export function VDim({ y1, y2, x, label }: { y1: number; y2: number; x: number; label: string }) {
  if (Math.abs(y2 - y1) < 1) return null
  return (
    <g>
      <line x1={x - 4} y1={y1} x2={x + 4} y2={y1} stroke="#94a3b8" strokeWidth={1} />
      <line x1={x - 4} y1={y2} x2={x + 4} y2={y2} stroke="#94a3b8" strokeWidth={1} />
      <line x1={x} y1={y1} x2={x} y2={y2} stroke="#94a3b8" strokeWidth={1} />
      <text x={x + 5} y={(y1 + y2) / 2} dominantBaseline="middle" fontSize={8} fill="#64748b">{label}</text>
    </g>
  )
}

export function BreakdownTable({ lines, onRateChange, disabledLayerIds, onToggleLayer, layerSides, onSidesChange, sidesEligibleLayerIds }: {
  lines: CostedLine[]
  onRateChange: (layerId: string, unitCost: number) => void
  disabledLayerIds: Set<string>
  onToggleLayer: (layerId: string) => void
  layerSides: Record<string, 1 | 2>
  onSidesChange: (layerId: string, sides: 1 | 2) => void
  sidesEligibleLayerIds: Set<string>
}) {
  const groups = ['materials', 'labour', 'plant', 'subcontractors', 'other'] as const
  const rl = useRateLinks()
  // The sample rate each line had before it was linked, so unlinking puts it back.
  const sampleRates = useRef<Record<string, number>>({})
  // The line whose product pop-up is open
  const [pickerFor, setPickerFor] = useState<string | null>(null)
  for (const l of lines) if (sampleRates.current[l.layerId] === undefined && !rl?.linkFor(l.layerId)) sampleRates.current[l.layerId] = l.unitCost
  // A linked line takes its Back Office item's current price when the calculator is first opened. A calculator opened from a saved copy keeps the saved prices
  // (a quote is a record: only you change it), and offers to update a line instead.
  useEffect(() => {
    if (!rl || rl.frozen) return
    for (const l of lines) {
      const link = rl.linkFor(l.layerId)
      if (!link) continue
      const c = linkedRate(link, rl.items, l.purchaseQty)
      if (c != null && Math.abs(c - l.unitCost) > 0.0005) onRateChange(l.layerId, c)
    }
  }, [lines, rl, onRateChange])
  const anyLinkable = !!rl && rl.items.length > 0
  return (
    <div>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 6 }}>
        Cost breakdown — sample rates you can edit{anyLinkable ? ', or link a materials or plant line to your Back Office price (then it follows that price)' : ''}. Untick a line to leave it out (e.g. no insulation).
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
        <thead>
          <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
            <th style={{ width: 20 }} />
            <th style={{ textAlign: 'left', padding: '4px 6px', fontSize: 10, color: '#94a3b8' }}>Item</th>
            <th style={{ textAlign: 'center', padding: '4px 6px', fontSize: 10, color: '#94a3b8' }}>Sides</th>
            <th style={{ textAlign: 'right', padding: '4px 6px', fontSize: 10, color: '#94a3b8' }}>Raw qty</th>
            <th style={{ textAlign: 'right', padding: '4px 6px', fontSize: 10, color: '#94a3b8' }}>Waste</th>
            <th style={{ textAlign: 'right', padding: '4px 6px', fontSize: 10, color: '#94a3b8' }}>Purchase qty</th>
            <th style={{ textAlign: 'right', padding: '4px 6px', fontSize: 10, color: '#94a3b8' }}>Unit cost</th>
            <th style={{ textAlign: 'right', padding: '4px 6px', fontSize: 10, color: '#94a3b8' }}>Cost</th>
          </tr>
        </thead>
        <tbody>
          {groups.map(g => {
            const groupLines = lines.filter(l => l.category === g)
            if (groupLines.length === 0) return null
            const groupTotal = groupLines.filter(l => !disabledLayerIds.has(l.layerId)).reduce((s, l) => s + l.cost, 0)
            return (
              <React.Fragment key={g}>
                <tr>
                  <td colSpan={8} style={{ padding: '6px 6px 2px', fontSize: 10, fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                    {CATEGORY_LABEL[g]}
                  </td>
                </tr>
                {groupLines.map(l => {
                  const off = disabledLayerIds.has(l.layerId)
                  const sidesEligible = sidesEligibleLayerIds.has(l.layerId)
                  const sides = layerSides[l.layerId] ?? 1
                  const link = rl?.linkFor(l.layerId)
                  const linkedItem = link ? rl!.items.find(i => i.kind === link.kind && i.id === link.refId) : undefined
                  const canLink = !!rl && rl.ready && isLinkable(l.layerId, l.category)
                  const canPick = canLink && !link && rl!.items.length > 0
                  // what a linked line pays for: the whole packs when the product is sold in rolls or packs
                  const packNote = link?.per && link.per > 1 && linkedItem
                    ? `1 ${linkedItem.unit} = ${link.per} ${l.unit}: ${packsFor(l.purchaseQty, link.per)} × ${linkedItem.unit} bought`
                    : ''
                  return (
                    <tr key={l.layerId} style={{ borderBottom: '1px solid #f1f5f9', opacity: off ? 0.45 : 1 }}>
                      <td style={{ padding: '3px 6px' }}>
                        <input type="checkbox" checked={!off} onChange={() => onToggleLayer(l.layerId)}
                          title={off ? 'Excluded — click to include' : 'Included — click to leave out'}
                          style={{ cursor: 'pointer' }} />
                      </td>
                      <td style={{ padding: '3px 6px', textDecoration: off ? 'line-through' : 'none' }}>{l.name}</td>
                      <td style={{ padding: '3px 6px', textAlign: 'center' }}>
                        {sidesEligible && (
                          <div style={{ display: 'inline-flex', gap: 2 }}>
                            {([1, 2] as const).map(s => (
                              <button key={s} type="button" disabled={off}
                                onClick={() => onSidesChange(l.layerId, s)}
                                title={s === 1 ? 'Applied to one face only' : 'Applied to both faces of the wall'}
                                style={{
                                  fontSize: 10, padding: '2px 6px', borderRadius: 3, cursor: off ? 'default' : 'pointer',
                                  border: `1px solid ${sides === s ? '#7c3aed' : '#e2e8f0'}`,
                                  background: sides === s ? '#7c3aed' : 'transparent',
                                  color: sides === s ? '#fff' : '#64748b',
                                }}>
                                {s}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '3px 6px', textAlign: 'right', fontFamily: 'monospace' }}>{l.rawQty}</td>
                      <td style={{ padding: '3px 6px', textAlign: 'right', fontFamily: 'monospace', color: '#94a3b8' }}>{l.wastePct}%</td>
                      <td style={{ padding: '3px 6px', textAlign: 'right', fontFamily: 'monospace' }}>{l.purchaseQty} {l.unit}</td>
                      <td style={{ padding: '3px 4px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
                          <span style={{ fontFamily: 'monospace', color: '#94a3b8' }}>£</span>
                          <NumInput
                            type="number" min={0} step={0.01} value={l.unitCost} disabled={off || (!!link && !rl?.frozen)}
                            onChange={e => onRateChange(l.layerId, +e.target.value)}
                            title={link && !rl?.frozen ? 'This price comes from Back Office — unlink to type your own' : 'Edit this rate'}
                            style={{ width: 62, fontFamily: 'monospace', fontSize: 12, textAlign: 'right', padding: '2px 4px', border: '1px solid #e2e8f0', borderRadius: 4, background: link && !rl?.frozen ? '#f0fdf4' : undefined }}
                          />
                        </div>
                        {link && (
                          <div style={{ fontSize: 10, color: linkedItem ? '#15803d' : '#b45309', marginTop: 2, maxWidth: 190, marginLeft: 'auto' }}>
                            {linkedItem ? <>🔗 {linkedItem.name}{linkedItem.supplier ? ` · ${linkedItem.supplier}` : ''}{packNote ? <><br />{packNote}</> : null}</> : <>⚠ the linked item has been deleted</>}
                            {' '}
                            {rl!.frozen && linkedItem && (() => { const now = linkedRate(link!, rl!.items, l.purchaseQty); return now !== null && Math.abs(now - l.unitCost) > 0.0005 })() && (
                              <><button type="button" title="This quote keeps the price it was saved with. Press to take the current Back Office price" onClick={() => { const now = linkedRate(link!, rl!.items, l.purchaseQty); if (now !== null) onRateChange(l.layerId, now) }}
                                style={{ border: '1px solid #bbf7d0', background: '#f0fdf4', color: '#15803d', cursor: 'pointer', fontSize: 10, borderRadius: 4, padding: '0 5px' }}>↻ £{(linkedRate(link!, rl!.items, l.purchaseQty) ?? linkedItem.cost).toFixed(2)} now</button>{' '}</>
                            )}
                            <button type="button" onClick={() => { rl!.setLink(l.layerId, null); if (rl!.frozen) return; const back = sampleRates.current[l.layerId]; if (back !== undefined) onRateChange(l.layerId, back) }}
                              style={{ border: 'none', background: 'none', color: '#64748b', cursor: 'pointer', fontSize: 10, textDecoration: 'underline', padding: 0 }}>unlink</button>
                          </div>
                        )}
                        {canPick && (
                          <button type="button" disabled={off} onClick={() => setPickerFor(l.layerId)}
                            title="Pick a product from your Back Office list (search by name, category or supplier)"
                            style={{ display: 'block', marginLeft: 'auto', marginTop: 2, fontSize: 10, padding: '1px 6px', border: '1px solid #e2e8f0', borderRadius: 4, background: '#fff', color: '#0369a1', cursor: off ? 'default' : 'pointer' }}>
                            🔗 Link to {l.category === 'plant' ? 'plant' : 'a product'}…
                          </button>
                        )}
                      </td>
                      <td style={{ padding: '3px 6px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600, textDecoration: off ? 'line-through' : 'none' }}>£{l.cost.toFixed(2)}</td>
                    </tr>
                  )
                })}
                <tr>
                  <td colSpan={7} style={{ padding: '2px 6px', textAlign: 'right', fontSize: 11, color: '#94a3b8' }}>{CATEGORY_LABEL[g]} total</td>
                  <td style={{ padding: '2px 6px', textAlign: 'right', fontFamily: 'monospace', fontSize: 12, fontWeight: 700 }}>£{groupTotal.toFixed(2)}</td>
                </tr>
              </React.Fragment>
            )
          })}
        </tbody>
      </table>
      {pickerFor && rl && (() => {
        const pl = lines.find(x => x.layerId === pickerFor)
        if (!pl) return null
        return (
          <RateLinkPicker line={{ name: pl.name, unit: pl.unit, category: pl.category, purchaseQty: pl.purchaseQty }} items={rl.items} supportsPack={rl.supportsPack}
            onClose={() => setPickerFor(null)}
            onPick={link => { sampleRates.current[pl.layerId] = pl.unitCost; rl.setLink(pl.layerId, link); setPickerFor(null) }} />
        )
      })()}
    </div>
  )
}
