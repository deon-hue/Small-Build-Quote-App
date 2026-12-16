'use client'

/**
 * Assembly Calculator — Chimney breast removal (Demolition → Chimney Breast Removal), one chimney at a time: which floors the breast comes out on, what holds the chimney left above (or the stack taken down and
 * the roof made good), temporary props, rubble and skips, making good, and the engineer and Building Control once for the job. The engine is lib/chimney-removal-units.ts, the words
 * lib/chimney-removal-description.ts; the body shared with the other item-by-item calculators is components/TilingCalcFrame.tsx.
 */

import React, { useMemo } from 'react'
import { useCalcState } from '@/components/calc-state'
import type { CostedLine } from '@/lib/assembly-calc'
import {
  calculateChimneyRemoval, newChimney, floorsOf, holdsAbove, ABOVE_LABEL, CHIMNEY_SITUATIONS,
  type ChimneyItem, type ChimneyAbove, type ChimneySituation, type ChimneyResult,
} from '@/lib/chimney-removal-units'
import { describeChimneyRemoval, describeChimneyRemovalShort } from '@/lib/chimney-removal-description'
import { suggestChimneyLabour } from '@/lib/flat-roof-labour'
import type { BOLabourTrade } from '@/lib/back-office-types'
import LocationInput from './LocationInput'
import { propInput, PropRow, RemoveButton } from '@/components/assembly-ui'
import TilingCalcFrame, { TilingNumInput, TilingCheck } from '@/components/TilingCalcFrame'

interface Props {
  onClose?: () => void
  onSave?: (result: { name: string; qty: number; location: string; description: string; detail?: string; lines: CostedLine[] }) => void
  labourTrades?: BOLabourTrade[]
}

const uid = () => Math.random().toString(36).slice(2, 9)

export default function AssemblyChimneyRemovalDemo({ onClose, onSave, labourTrades = [] }: Props) {
  const ID = 'AssemblyChimneyRemovalDemo'
  // The job starts with no chimney: you add each one being removed
  const [items, setItems] = useCalcState<ChimneyItem[]>(ID, 'items', [])
  const [engineer, setEngineer] = useCalcState(ID, 'engineer', true)
  const [buildingControl, setBuildingControl] = useCalcState(ID, 'buildingControl', true)
  const [dust, setDust] = useCalcState(ID, 'dust', true)
  const [situation, setSituation] = useCalcState<ChimneySituation>(ID, 'situation', 'empty')

  function addItem() {
    setItems(p => {
      let n = 1
      while (p.some(x => x.ref === `CB${n}`)) n++
      return [...p, newChimney('cb-' + uid(), `CB${n}`)]
    })
  }
  function update(id: string, patch: Partial<ChimneyItem>) { setItems(p => p.map(x => (x.id === id ? { ...x, ...patch } : x))) }

  const result = useMemo((): { ok: true; r: ChimneyResult } | { ok: false; error: string } => {
    try { return { ok: true, r: calculateChimneyRemoval({ items, engineer, buildingControl, dust, situation }) } }
    catch (e: any) { return { ok: false, error: e.message as string } }
  }, [items, engineer, buildingControl, dust, situation])
  const r = result.ok ? result.r : null

  const words = (off: ReadonlySet<string>, labourPriced: boolean) => {
    const d = { items, engineer, buildingControl, dust, skips: r?.skips ?? 0, off, labourPriced }
    return { short: describeChimneyRemovalShort(d), full: describeChimneyRemoval(d) }
  }
  const none = new Set<string>()
  const has = !!r && items.length > 0

  return (
    <TilingCalcFrame
      id={ID} defaultName="Chimney breast removal" subject="chimney removal" lines={r?.lines ?? []}
      labourTasks={r ? suggestChimneyLabour(r.work) : []} suggestLabour={t => t as ReturnType<typeof suggestChimneyLabour>}
      error={result.ok ? null : result.error} warnings={r?.warnings ?? []}
      descShort={has ? words(none, true).short : ''} descFull={has ? words(none, true).full : ''}
      describe={has ? (off, { labourPriced }) => words(off, labourPriced) : undefined}
      hasResult={has} onClose={onClose} onSave={onSave} labourTrades={labourTrades}
    >
      {({ roomCost }) => ({
        main: (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4 }}>Chimneys</span>
              <button type="button" onClick={addItem} style={{ background: '#0369a1', color: '#fff', border: 'none', borderRadius: 5, fontSize: 12, fontWeight: 600, padding: '4px 12px', cursor: 'pointer' }}>+ Add chimney breast</button>
            </div>

            {items.length === 0 && (
              <div style={{ fontSize: 12, color: '#64748b', background: '#fff', border: '1px dashed #bae6fd', borderRadius: 6, padding: '14px 12px', marginBottom: 10 }}>
                No chimney yet. Press <strong>+ Add chimney breast</strong>, then tick the floors it comes out on and say what happens above.
              </div>
            )}

            {items.map(x => (
              <div key={x.id} style={{ background: '#fff', border: '1px solid #bae6fd', borderRadius: 8, padding: 10, marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                  <input value={x.ref} onChange={e => update(x.id, { ref: e.target.value })} title="Reference" style={{ fontWeight: 700, fontSize: 13, width: 56, border: '1px solid transparent', borderBottom: '1px solid #e2e8f0', outline: 'none', background: 'transparent' }} />
                  <LocationInput value={x.where} onChange={v => update(x.id, { where: v })} placeholder="Room" title="Which room the chimney breast is in" style={{ fontSize: 12, width: 170, border: '1px solid #e2e8f0', borderRadius: 4, padding: '3px 6px' }} />
                  <span style={{ flex: 1 }} />
                  <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: '#475569', minWidth: 70, textAlign: 'right' }}>{roomCost(x.id) > 0 ? `£${roomCost(x.id).toFixed(2)}` : ''}</span>
                  <RemoveButton onClick={() => setItems(p => p.filter(o => o.id !== x.id))} title="Remove this chimney" label="Remove chimney" />
                </div>

                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <ChimneySketch x={x} />
                  <div style={{ flex: 1, minWidth: 240 }}>
                    <div style={{ marginBottom: 8 }}>
                      <div style={{ fontSize: 10, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 3 }}>Breast comes out on</div>
                      <TilingCheck label="Ground floor" on={x.ground} set={b => update(x.id, { ground: b })} />
                      <TilingCheck label="First floor" on={x.first} set={b => update(x.id, { first: b })} />
                      <TilingCheck label="Second floor" on={x.second} set={b => update(x.id, { second: b })} />
                      <TilingCheck label="Loft space" on={x.loft} set={b => update(x.id, { loft: b })} />
                    </div>
                    <PropRow label="What happens above">
                      <select value={x.above} onChange={e => update(x.id, { above: e.target.value as ChimneyAbove })} style={propInput}>
                        {(Object.keys(ABOVE_LABEL) as ChimneyAbove[]).map(k => <option key={k} value={k}>{ABOVE_LABEL[k]}</option>)}
                      </select>
                    </PropRow>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8, marginTop: 8 }}>
                      <PropRow label="Breast width (m)"><TilingNumInput v={x.widthM} set={n => update(x.id, { widthM: n })} step={0.1} /></PropRow>
                      <PropRow label="Sticks out (mm)"><TilingNumInput v={x.depthMm} set={n => update(x.id, { depthMm: n })} step={25} /></PropRow>
                      <PropRow label="Floor height (m)"><TilingNumInput v={x.floorHeightM} set={n => update(x.id, { floorHeightM: n })} step={0.1} /></PropRow>
                      {x.loft && <PropRow label="Height in loft (m)"><TilingNumInput v={x.loftHeightM} set={n => update(x.id, { loftHeightM: n })} step={0.1} /></PropRow>}
                      {holdsAbove(x) && <PropRow label="Weeks of props"><TilingNumInput v={x.propWeeks} set={n => update(x.id, { propWeeks: n })} step={0.5} /></PropRow>}
                      {x.above === 'stack' && <PropRow label="Stack above roof (m)"><TilingNumInput v={x.stackHeightM} set={n => update(x.id, { stackHeightM: n })} step={0.1} /></PropRow>}
                      {x.above === 'stack' && <PropRow label="Stack width (m)"><TilingNumInput v={x.stackWidthM} set={n => update(x.id, { stackWidthM: n })} step={0.1} /></PropRow>}
                      <PropRow label="How many the same"><TilingNumInput v={x.count} set={n => update(x.id, { count: Math.max(1, Math.round(n)) })} min={1} /></PropRow>
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: 8, borderTop: '1px dashed #e2e8f0', paddingTop: 6 }}>
                  <TilingCheck label="Make good brickwork" on={x.brickwork} set={b => update(x.id, { brickwork: b })} />
                  <TilingCheck label="Plaster the wall" on={x.plaster} set={b => update(x.id, { plaster: b })} />
                  <TilingCheck label="Patch floor" on={x.floorPatch} set={b => update(x.id, { floorPatch: b })} />
                  <TilingCheck label="Patch ceiling" on={x.ceilingPatch} set={b => update(x.id, { ceilingPatch: b })} />
                  <TilingCheck label="Take out fireplace and hearth" on={x.fireplace} set={b => update(x.id, { fireplace: b })} />
                  <TilingCheck label="Gas fire to disconnect" on={x.gas} set={b => update(x.id, { gas: b })} />
                  {x.above === 'stack' && <TilingCheck label="Scaffold round the stack" on={x.scaffold} set={b => update(x.id, { scaffold: b })} />}
                </div>
                {floorsOf(x).length === 0 && x.above === 'stack' && <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 4 }}>No floors ticked: only the stack above the roof comes down.</div>}
              </div>
            ))}

            {has && r.rubbleM3 > 0 && <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 8 }}>About {r.rubbleM3} m³ of rubble in {r.skips} skip{r.skips === 1 ? '' : 's'}.</div>}
          </>
        ),
        side: (
          <>
            <PropRow label="The house">
              <select value={situation} onChange={e => setSituation(e.target.value as ChimneySituation)} style={propInput}>
                {(Object.keys(CHIMNEY_SITUATIONS) as ChimneySituation[]).map(k => <option key={k} value={k}>{CHIMNEY_SITUATIONS[k].label}{CHIMNEY_SITUATIONS[k].uplift ? ` (+${CHIMNEY_SITUATIONS[k].uplift}% labour)` : ''}</option>)}
              </select>
            </PropRow>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <TilingCheck label="Structural engineer (once for the job)" on={engineer} set={setEngineer} />
              <TilingCheck label="Building Control notice" on={buildingControl} set={setBuildingControl} />
              <TilingCheck label="Dust sheets and protection" on={dust} set={setDust} />
            </div>
          </>
        ),
      })}
    </TilingCalcFrame>
  )
}

/** The house seen from the side of the chimney: the part coming out in dashed red, what stays in brick, and what holds it. */
function ChimneySketch({ x }: { x: ChimneyItem }) {
  const bands: { key: string; label: string; y: number; h: number; out: boolean }[] = [
    { key: 'loft', label: 'Loft', y: 40, h: 26, out: x.loft },
    ...(x.second ? [{ key: 'second', label: '2nd', y: 66, h: 26, out: true }] : []),
    { key: 'first', label: '1st', y: x.second ? 92 : 66, h: 34, out: x.first },
    { key: 'ground', label: 'Ground', y: x.second ? 126 : 100, h: 34, out: x.ground },
  ]
  const bottom = bands[bands.length - 1].y + bands[bands.length - 1].h
  const stackOut = x.above === 'stack'
  // the support sits at the top of the highest part taken out that has brick left above it
  const top = bands.find(b => b.out)
  const supportY = holdsAbove(x) && top ? top.y : null
  return (
    <svg width={130} height={bottom + 8} viewBox={`0 0 130 ${bottom + 8}`} role="img" aria-label="Which parts of the chimney come out" style={{ flex: 'none' }}>
      <path d="M8 66L70 30L122 66" fill="none" stroke="#94a3b8" strokeWidth="2" />
      <rect x={14} y={66} width={104} height={bottom - 66} fill="none" stroke="#cbd5e1" />
      <rect x={52} y={8} width={26} height={32} fill={stackOut ? '#fef2f2' : '#d6a68a'} stroke={stackOut ? '#dc2626' : '#7c4a2d'} strokeDasharray={stackOut ? '4 3' : undefined} />
      {bands.map(b => (
        <g key={b.key}>
          <rect x={46} y={b.y} width={38} height={b.h} fill={b.out ? '#fef2f2' : '#d6a68a'} stroke={b.out ? '#dc2626' : '#7c4a2d'} strokeDasharray={b.out ? '4 3' : undefined} />
          <line x1={14} x2={118} y1={b.y + b.h} y2={b.y + b.h} stroke="#cbd5e1" />
          <text x={18} y={b.y + b.h / 2 + 3} fontSize={8.5} fill="#64748b">{b.label}</text>
        </g>
      ))}
      {supportY !== null && x.above === 'beam' && <rect x={38} y={supportY - 5} width={54} height={6} fill="#475569" />}
      {supportY !== null && x.above === 'brackets' && <path d={`M46 ${supportY}h38M46 ${supportY}v10l12-10M84 ${supportY}v10l-12-10`} fill="none" stroke="#475569" strokeWidth="2" />}
      <text x={81} y={20} fontSize={8.5} fill={stackOut ? '#dc2626' : '#64748b'}>{stackOut ? 'comes down' : 'stack'}</text>
    </svg>
  )
}
