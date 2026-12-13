'use client'

/**
 * Assembly Calculator — Scaffolding, one scaffold at a time (Site Setup → Scaffolding (by scaffold)): along a wall, round a chimney, a mobile tower, a crash deck, roof edge protection or a temporary roof.
 * Each is priced from its size at a sample rate, or from the price the scaffolder quoted, with extra weeks of hire, access and protection extras, alterations and the council licence.
 * The engine is lib/scaffold-units.ts, the words lib/site-words.ts; the body shared with the other item-by-item calculators is components/TilingCalcFrame.tsx.
 */

import React, { useMemo } from 'react'
import { useCalcState } from '@/components/calc-state'
import type { CostedLine } from '@/lib/assembly-calc'
import { calculateScaffold, newScaffold, liftsFor, SCAFFOLD_KINDS, SCAFFOLD_KIND_BY_ID, type ScaffoldItem, type ScaffoldKind, type ScaffoldResult } from '@/lib/scaffold-units'
import { saidWords } from '@/lib/site-words'
import type { LabourSuggestion } from '@/lib/flat-roof-labour'
import type { BOLabourTrade } from '@/lib/back-office-types'
import { propInput, PropRow, RemoveButton } from '@/components/assembly-ui'
import TilingCalcFrame, { TilingNumInput, TilingCheck, tilingSmall } from '@/components/TilingCalcFrame'

interface Props {
  onClose?: () => void
  onSave?: (result: { name: string; qty: number; location: string; description: string; detail?: string; lines: CostedLine[] }) => void
  labourTrades?: BOLabourTrade[]
}

const uid = () => Math.random().toString(36).slice(2, 9)

export default function AssemblyScaffoldDemo({ onClose, onSave, labourTrades = [] }: Props) {
  const ID = 'AssemblyScaffoldDemo'
  // The job starts with no scaffold: you add what the job needs
  const [items, setItems] = useCalcState<ScaffoldItem[]>(ID, 'items', [])
  const [addKind, setAddKind] = useCalcState<ScaffoldKind>(ID, 'addKind', 'wall')
  const [weeks, setWeeks] = useCalcState(ID, 'weeks', 6)
  const [includedWeeks, setIncludedWeeks] = useCalcState(ID, 'includedWeeks', 6)
  const [alterations, setAlterations] = useCalcState(ID, 'alterations', 0)
  const [licence, setLicence] = useCalcState(ID, 'licence', false)

  function addItem() { setItems(p => [...p, newScaffold('sc-' + uid(), `SC${p.length + 1}`, addKind)]) }
  function update(id: string, patch: Partial<ScaffoldItem>) { setItems(p => p.map(x => (x.id === id ? { ...x, ...patch } : x))) }
  function changeKind(x: ScaffoldItem, kind: ScaffoldKind) {
    const fresh = newScaffold(x.id, x.ref, kind)
    update(x.id, { ...fresh, where: x.where, count: x.count, ...(x.quoted != null ? { quoted: x.quoted, quotedWeekly: x.quotedWeekly, ladder: false } : {}) })
  }
  /** their price usually includes the access and protection, so the extras are unticked when switching to it */
  function priceFrom(x: ScaffoldItem, how: string) {
    update(x.id, how === 'quoted'
      ? { quoted: 0, ladder: false, stair: false, loadingBay: false, netting: false, brickGuards: false }
      : { quoted: null, ladder: x.kind === 'wall' })
  }

  const result = useMemo((): { ok: true; r: ScaffoldResult } | { ok: false; error: string } => {
    try { return { ok: true, r: calculateScaffold({ items, weeks, includedWeeks, alterations, licence, rates: {} }) } }
    catch (e: any) { return { ok: false, error: e.message as string } }
  }, [items, weeks, includedWeeks, alterations, licence])
  const r = result.ok ? result.r : null

  const words = (off: ReadonlySet<string>, labourPriced: boolean) => {
    const lines = r?.lines ?? []
    const extraDropped = lines.some(l => l.id.startsWith('extra|') && off.has(l.id))
    const hired = extraDropped ? includedWeeks : lines.some(l => l.id.startsWith('tower|') || l.id.startsWith('extra|')) ? weeks : includedWeeks
    return saidWords({ what: 'Scaffolding', lines, extras: [], off, labourPriced, period: hired > 0 ? `hired for up to ${hired} weeks` : '', tail: hired > 0 ? `Hire is allowed for up to ${hired} weeks; longer may be charged extra.` : '' })
  }
  const none = new Set<string>()

  return (
    <TilingCalcFrame
      id={ID} defaultName="Scaffolding" subject="scaffolding" lines={r?.lines ?? []} labourTasks={r?.labour ?? []} suggestLabour={t => t as LabourSuggestion[]}
      error={result.ok ? null : result.error} warnings={r?.warnings ?? []}
      descShort={r && r.lines.length > 0 ? words(none, true).short : ''} descFull={r && r.lines.length > 0 ? words(none, true).full : ''}
      describe={r && r.lines.length > 0 ? (off, { labourPriced }) => words(off, labourPriced) : undefined}
      hasResult={!!r && items.length > 0} onClose={onClose} onSave={onSave} labourTrades={labourTrades}
    >
      {({ roomCost }) => ({
        main: (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8, marginBottom: 10 }}>
              <PropRow label="Weeks the scaffold is up"><TilingNumInput v={weeks} set={setWeeks} /></PropRow>
              <PropRow label="Weeks the price includes"><TilingNumInput v={includedWeeks} set={setIncludedWeeks} /></PropRow>
              <PropRow label="Alterations during the job"><TilingNumInput v={alterations} set={n => setAlterations(Math.round(n))} /></PropRow>
            </div>
            <div style={{ marginBottom: 10 }}>
              <TilingCheck label="On the pavement or road: council licence" on={licence} set={setLicence} />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4 }}>Scaffolds</span>
              <select value={addKind} onChange={e => setAddKind(e.target.value as ScaffoldKind)} style={{ ...tilingSmall, minWidth: 230 }}>
                {SCAFFOLD_KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
              <button type="button" onClick={addItem} style={{ background: '#0369a1', color: '#fff', border: 'none', borderRadius: 5, fontSize: 12, fontWeight: 600, padding: '4px 12px', cursor: 'pointer' }}>+ Add scaffold</button>
            </div>

            {items.length === 0 && (
              <div style={{ fontSize: 12, color: '#64748b', background: '#fff', border: '1px dashed #bae6fd', borderRadius: 6, padding: '14px 12px', marginBottom: 10 }}>
                No scaffold yet. Pick a type above and press <strong>+ Add scaffold</strong>, then give its size, or your scaffolder&apos;s price.
              </div>
            )}

            {items.map(x => {
              const size = SCAFFOLD_KIND_BY_ID[x.kind]?.size
              const quoted = x.quoted != null
              return (
                <div key={x.id} style={{ background: '#fff', border: '1px solid #bae6fd', borderRadius: 8, padding: 10, marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                    <input value={x.ref} onChange={e => update(x.id, { ref: e.target.value })} title="Reference" style={{ fontWeight: 700, fontSize: 13, width: 56, border: '1px solid transparent', borderBottom: '1px solid #e2e8f0', outline: 'none', background: 'transparent' }} />
                    <input value={x.where} onChange={e => update(x.id, { where: e.target.value })} placeholder="Where (rear wall, gable end)" style={{ fontSize: 12, width: 170, border: '1px solid #e2e8f0', borderRadius: 4, padding: '3px 6px' }} />
                    <select value={x.kind} onChange={e => changeKind(x, e.target.value as ScaffoldKind)} style={{ ...tilingSmall, minWidth: 210 }}>
                      {SCAFFOLD_KINDS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                    </select>
                    <span style={{ flex: 1 }} />
                    <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: '#475569', minWidth: 70, textAlign: 'right' }}>{roomCost(x.id) > 0 ? `£${roomCost(x.id).toFixed(2)}` : ''}</span>
                    <RemoveButton onClick={() => setItems(p => p.filter(o => o.id !== x.id))} title="Remove this scaffold" label="Remove scaffold" />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
                    <PropRow label="Price from">
                      <select value={quoted ? 'quoted' : 'rates'} onChange={e => priceFrom(x, e.target.value)} style={propInput}>
                        <option value="rates">Our sample rates</option>
                        <option value="quoted">My scaffolder&apos;s quote</option>
                      </select>
                    </PropRow>
                    {quoted && <PropRow label={`Their price (£), ${includedWeeks} weeks in`}><TilingNumInput v={x.quoted ?? 0} set={n => update(x.id, { quoted: n })} step={50} /></PropRow>}
                    {quoted && <PropRow label="Their weekly charge after (£)"><TilingNumInput v={x.quotedWeekly} set={n => update(x.id, { quotedWeekly: n })} step={5} /></PropRow>}
                    {(size === 'face' || size === 'run') && <PropRow label="Length (m)"><TilingNumInput v={x.lengthM} set={n => update(x.id, { lengthM: n })} step={0.5} /></PropRow>}
                    {size === 'face' && <PropRow label={`Height (m): ${liftsFor(x.heightM)} lift${liftsFor(x.heightM) === 1 ? '' : 's'}`}><TilingNumInput v={x.heightM} set={n => update(x.id, { heightM: n })} step={0.5} /></PropRow>}
                    {size === 'area' && <PropRow label="Area (m²)"><TilingNumInput v={x.areaM2} set={n => update(x.id, { areaM2: n })} /></PropRow>}
                    <PropRow label="How many"><TilingNumInput v={x.count} set={n => update(x.id, { count: Math.max(1, Math.round(n)) })} min={1} /></PropRow>
                  </div>
                  <div style={{ marginTop: 6, borderTop: '1px dashed #e2e8f0', paddingTop: 6 }}>
                    {quoted && <div style={{ fontSize: 10.5, color: '#94a3b8', marginBottom: 2 }}>Tick only what is not already in their price.</div>}
                    {x.kind !== 'tower' && <TilingCheck label="Ladder access" on={x.ladder} set={b => update(x.id, { ladder: b })} />}
                    <TilingCheck label="Stair access tower" on={x.stair} set={b => update(x.id, { stair: b })} />
                    <TilingCheck label="Loading bay" on={x.loadingBay} set={b => update(x.id, { loadingBay: b })} />
                    {size === 'face' && <TilingCheck label="Debris netting or sheeting" on={x.netting} set={b => update(x.id, { netting: b })} />}
                    {size === 'face' && <TilingCheck label="Brick guards" on={x.brickGuards} set={b => update(x.id, { brickGuards: b })} />}
                  </div>
                </div>
              )
            })}

            {r && items.length > 0 && r.faceM2 > 0 && (
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 8 }}>{r.faceM2}m² of scaffold face in all.</div>
            )}
          </>
        ),
        side: (
          <div style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.5 }}>
            A scaffold along a wall is priced by its face (length × height). If your scaffolder has given you a figure, choose <strong>My scaffolder&apos;s quote</strong> on that scaffold and type it in.
          </div>
        ),
      })}
    </TilingCalcFrame>
  )
}
