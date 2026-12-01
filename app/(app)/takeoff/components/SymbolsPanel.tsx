'use client'

/**
 * Take-off: the symbol library panel. Pick a kitchen unit, appliance, bathroom fitting or piece of furniture and click it onto the plan; the picked one can be resized to a standard size (or any size), turned,
 * mirrored, copied, priced (kitchen and bathroom items only) or deleted. The symbols live on one Take-off item (so they save with the project); this component only shows and edits them.
 */

import React, { useEffect, useState } from 'react'
import { LAYOUT_SYMBOLS, LAYOUT_SYMBOL_BY_ID, SYMBOL_CATEGORIES, sizeLabel, startSize, clampSize, layoutShapes, type LayoutSymbolType, type PlanSymbol, type SymbolCategory, type SymbolSize } from '@/lib/layout-symbols'
import type { SymShape } from '@/lib/plumb-symbols'

interface Props {
  category: SymbolCategory
  onCategory: (c: SymbolCategory) => void
  /** the kind the next click places */
  typeId: string
  nextSize: SymbolSize
  onType: (id: string) => void
  onNextSize: (s: SymbolSize) => void
  placing: boolean
  onPlacing: (on: boolean) => void
  /** the symbols on the showing sheet and level */
  showing: PlanSymbol[]
  selected: PlanSymbol | null
  onSelect: (id: string | null) => void
  onChange: (id: string, patch: Partial<PlanSymbol>) => void
  onTurn: (id: string, deg: number) => void
  onCopy: (id: string) => void
  onDelete: (id: string) => void
  /** how a symbol's shapes are painted (the same painter as the plumbing symbols) */
  paint: (sh: SymShape, key: number) => React.ReactElement
  /** priced kitchen or bathroom symbols while the same calculator also has things from its own tool */
  doubleKitchen: boolean
  doubleBathroom: boolean
  shown: boolean
  onShow: () => void
  /** see a wall straight on, with what stands against it */
  onWallView: () => void
}

const box: React.CSSProperties = { background: 'var(--to-alt)', border: '1px solid var(--to-border)', borderRadius: 8, padding: 10, marginBottom: 10 }
const label: React.CSSProperties = { fontSize: 10, color: 'var(--to-dim, #8aa08a)', textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 700, marginBottom: 5 }
const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', fontSize: 12, padding: '5px 7px', background: 'var(--to-bg)', color: 'var(--to-text)', border: '1px solid var(--to-border)', borderRadius: 5, fontFamily: 'inherit' }
const small: React.CSSProperties = { padding: '6px 9px', fontSize: 11.5, borderRadius: 5, cursor: 'pointer', border: '1px solid var(--to-border)', background: 'transparent', color: 'var(--to-text)', fontFamily: 'inherit' }
const note: React.CSSProperties = { fontSize: 10.5, color: 'var(--to-muted)', lineHeight: 1.45 }

/** a millimetre box that only changes the symbol once a sensible number has been typed */
function Mm({ value, onChange, title }: { value: number; onChange: (n: number) => void; title: string }) {
  const [text, setText] = useState(String(value))
  useEffect(() => { setText(String(value)) }, [value])
  const commit = () => { const n = parseFloat(text); if (Number.isFinite(n) && n > 0) { const c = clampSize(n); setText(String(c)); if (c !== value) onChange(c) } else setText(String(value)) }
  return <input aria-label={title} value={text} inputMode="numeric" onChange={e => setText(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') commit() }} style={input} />
}

function Preview({ t, paint }: { t: LayoutSymbolType; paint: Props['paint'] }) {
  const s = startSize(t)
  const sym = layoutShapes(t.id, s.w, s.d)
  const pad = 4
  return (
    <svg viewBox={`${-sym.w / 2 - pad} ${-sym.h / 2 - pad} ${sym.w + pad * 2} ${sym.h + pad * 2}`} style={{ width: '100%', height: 38, display: 'block' }} aria-hidden>
      {sym.shapes.map((sh, i) => paint(sh, i))}
    </svg>
  )
}

/** the standard sizes of a kind, and "own size" when the one in hand is none of them */
function SizeSelect({ t, w, d, onPick }: { t: LayoutSymbolType; w: number; d: number; onPick: (s: SymbolSize) => void }) {
  const at = t.sizes.findIndex(s => s.w === w && s.d === d)
  return (
    <select aria-label="Standard size" value={at < 0 ? 'own' : String(at)} onChange={e => { if (e.target.value !== 'own') onPick(t.sizes[+e.target.value]) }} style={input}>
      {t.sizes.map((s, i) => <option key={i} value={i}>{sizeLabel(s)} mm</option>)}
      {at < 0 && <option value="own">Own size · {w} × {d} mm</option>}
    </select>
  )
}

export default function SymbolsPanel(p: Props) {
  const next = LAYOUT_SYMBOL_BY_ID[p.typeId]
  const sel = p.selected
  const selType = sel ? LAYOUT_SYMBOL_BY_ID[sel.typeId] : undefined
  const counts = new Map<string, { n: number; priced: number }>()
  for (const s of p.showing) { const c = counts.get(s.typeId) ?? { n: 0, priced: 0 }; c.n++; if (s.priced) c.priced++; counts.set(s.typeId, c) }

  return (
    <div style={{ padding: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--to-textb)', marginBottom: 2 }}>🛋 Symbols</div>
      <div style={{ ...note, fontSize: 11, marginBottom: 10 }}>
        Pick a symbol, then click the plan. Near a wall it turns its back to it and sits against it (switch Snap off to place it freely). Every symbol is a drawing only until you tick it to be priced.
      </div>
      <button type="button" onClick={p.onWallView} style={{ ...small, display: 'block', width: '100%', marginBottom: 10, fontWeight: 600 }} title="One wall seen straight on, with its doors, windows and the symbols against it">▥ Wall view{sel ? ' of this one' : ''}</button>
      {!p.shown && (
        <div style={{ ...box, borderColor: '#d97706', fontSize: 11.5 }}>Symbols are hidden on the plan. <button type="button" onClick={p.onShow} style={small}>Show them</button></div>
      )}

      {sel && selType && (
        <div style={{ ...box, borderColor: '#1565c0' }}>
          <div style={label}>Selected: {selType.label}{sel.room ? ' · ' + sel.room : ''}</div>
          <SizeSelect t={selType} w={sel.widthMm} d={sel.depthMm} onPick={s => p.onChange(sel.id, { widthMm: s.w, depthMm: s.d })} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, margin: '6px 0' }}>
            <div><div style={note}>Width (mm)</div><Mm title="Width in mm" value={sel.widthMm} onChange={n => p.onChange(sel.id, { widthMm: n })} /></div>
            <div><div style={note}>Depth, front to back (mm)</div><Mm title="Depth in mm" value={sel.depthMm} onChange={n => p.onChange(sel.id, { depthMm: n })} /></div>
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            <button type="button" style={small} onClick={() => p.onTurn(sel.id, -90)} title="Turn a quarter turn anticlockwise">⟲ 90°</button>
            <button type="button" style={small} onClick={() => p.onTurn(sel.id, 90)} title="Turn a quarter turn clockwise (R)">⟳ 90°</button>
            <button type="button" style={small} onClick={() => p.onTurn(sel.id, 15)} title="Turn 15 degrees clockwise">⟳ 15°</button>
            {selType.mirror && <button type="button" style={small} onClick={() => p.onChange(sel.id, { mirrored: !sel.mirrored })} title="Swap left and right hand">⇋ Mirror</button>}
            <button type="button" style={small} onClick={() => p.onCopy(sel.id)} title="A copy beside it (Ctrl+D)">⧉ Copy beside</button>
            <button type="button" style={{ ...small, border: '1px solid #c0392b', background: '#c0392b', color: '#fff' }} onClick={() => p.onDelete(sel.id)}>Delete</button>
          </div>
          <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--to-border)' }}>
            {selType.price ? (
              <>
                <label style={{ display: 'flex', gap: 7, alignItems: 'center', fontSize: 12, color: 'var(--to-text)', cursor: 'pointer', fontWeight: 600 }}>
                  <input type="checkbox" style={{ width: 'auto' }} checked={!!sel.priced} onChange={e => p.onChange(sel.id, { priced: e.target.checked })} />
                  Include in the price
                </label>
                <div style={{ ...note, marginTop: 4 }}>
                  {sel.priced ? 'Counted in' : 'Tick to count it in'} the {selType.price.to === 'kitchen' ? 'Kitchen Installation calculator (Joinery & Fixtures): the fitting, not the plumbing or electrics' : 'Plumbing Installation calculator (Plumbing & Heating)'}. Open that phase to price it.
                  {sel.typeId === 'b-bath-free' ? ' It counts as a bath: add the freestanding extra in the calculator.' : ''}
                </div>
              </>
            ) : <div style={note}>Drawing only: this is not something the app prices.</div>}
            <button type="button" onClick={() => p.onSelect(null)} style={{ ...small, marginTop: 8 }}>Done</button>
          </div>
        </div>
      )}

      {(p.doubleKitchen || p.doubleBathroom) && (
        <div style={{ ...box, borderColor: '#d97706', fontSize: 11.5, color: 'var(--to-text)', lineHeight: 1.45 }}>
          ⚠ {p.doubleKitchen ? 'The kitchen has things drawn with the 🍳 tool as well as priced symbols.' : ''} {p.doubleBathroom ? 'Bathroom fittings are placed with the 🚿 tool as well as priced symbols.' : ''} Both are counted, so check nothing is in twice.
        </div>
      )}

      <div style={box}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
          {SYMBOL_CATEGORIES.map(c => {
            const on = c.id === p.category
            return <button key={c.id} type="button" onClick={() => p.onCategory(c.id)} style={{ ...small, padding: '4px 8px', border: `1px solid ${on ? '#334155' : 'var(--to-border)'}`, background: on ? '#334155' : 'transparent', color: on ? '#fff' : 'var(--to-text)', fontWeight: on ? 700 : 400 }}>{c.label}</button>
          })}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          {LAYOUT_SYMBOLS.filter(t => t.category === p.category).map(t => {
            const on = p.placing && p.typeId === t.id
            return (
              <button key={t.id} type="button" data-symbol={t.id} aria-pressed={on} onClick={() => { if (on) p.onPlacing(false); else { p.onType(t.id); p.onPlacing(true) } }}
                style={{ padding: 5, borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', border: `2px solid ${on ? '#1565c0' : 'var(--to-border)'}`, background: on ? 'rgba(21,101,192,0.16)' : 'transparent', color: 'var(--to-text)' }}>
                <div style={{ background: '#f1f5f9', borderRadius: 4, padding: 3 }}><Preview t={t} paint={p.paint} /></div>
                <div style={{ fontSize: 11, marginTop: 3, lineHeight: 1.25 }}>{t.label}</div>
              </button>
            )
          })}
        </div>
        {next && p.placing && (
          <div style={{ marginTop: 8 }}>
            <div style={note}>Size of the next {next.label.toLowerCase()}</div>
            <SizeSelect t={next} w={p.nextSize.w} d={p.nextSize.d} onPick={p.onNextSize} />
          </div>
        )}
      </div>

      <div style={box}>
        <div style={label}>On this plan ({p.showing.length})</div>
        {p.showing.length === 0 && <div style={{ fontSize: 11.5, color: 'var(--to-muted)' }}>Nothing placed yet.</div>}
        {Array.from(counts.entries()).map(([id, c]) => (
          <div key={id} onClick={() => p.onSelect(p.showing.find(s => s.typeId === id)?.id ?? null)} style={{ display: 'flex', justifyContent: 'space-between', gap: 6, fontSize: 11.5, padding: '3px 5px', cursor: 'pointer', color: 'var(--to-text)' }}>
            <span>{LAYOUT_SYMBOL_BY_ID[id]?.label ?? id}</span>
            <span style={{ color: 'var(--to-muted)', whiteSpace: 'nowrap' }}>{c.n}{c.priced ? ` · ${c.priced} priced` : ''}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
