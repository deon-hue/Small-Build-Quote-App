'use client'

/**
 * Assembly Calculator — Structural openings, by opening (Structural Frame → Structural Openings (by opening)).
 * A new opening cut through an existing wall, or formed in a new wall, with the steelwork that carries what is above it: steel beams (the section picked from the span and the load above, or typed), steel posts on concrete
 * pads, padstones, the fire protection to the steel, and for a cut in a standing wall the needles and props, the masonry cut out, the rubble away and the jambs made good. The engineer and the Building Control notice are
 * priced; the steel sections are indicative (the engineer designs the real ones). The engine is lib/structural-openings-units.ts; the body shared with the tiling calculators is components/TilingCalcFrame.tsx.
 */

import React, { useMemo, useState } from 'react'
import { useCalcState } from '@/components/calc-state'
import type { CostedLine } from '@/lib/assembly-calc'
import {
  newStructuralOpening, beamFor, planStructuralSig, usualLintels, OVER_LABEL, OVER_FOR, BEAM_CHOICES, POST_SECTIONS, CONNECTION_KINDS, CONNECTION_BY_ID, usualConnections, WALL_LABEL, WALL_THICKNESS, FORMED_LABEL, LOAD_LABEL, FINISH_LABEL, POST_ROLE_LABEL, DEFAULT_STRUCTURAL_SITUATIONS,
  type StructuralOpening, type PlanStructural, type OpeningFormed, type OpeningWallKind, type LoadAbove, type SteelFinish, type SteelBy, type PostRole, type OverKind, type OpeningExtra,
} from '@/lib/structural-openings-units'
import { priceOpenings, priceOpeningSteel, newFullOpening, toFullOpening, changeOpening, mergePlanFull, mirrorSteel, newOpeningSteel, type OpeningsResult } from '@/lib/structural-openings-steel'
import { cleanWallSteel, type WallSteel } from '@/lib/wall-steel'
import { KIND_BY_ID } from '@/lib/structural-steel-units'
import { parseStockLengths } from '@/lib/steel-stock'
import WallSteelModal from '@/components/WallSteelModal'
import WallSteelFields from '@/components/WallSteelFields'
import { SteelSummaryRow, StockBarsFields, NO_STOCK } from '@/components/OpeningSteelPieces'
import CalcSummaryCard from '@/components/CalcSummaryCard'
import { describeStructuralOpenings, describeStructuralOpeningsShort, pricedStructural, type StructuralDescriptionInput } from '@/lib/structural-openings-description'
import { suggestStructuralOpeningsLabour } from '@/lib/flat-roof-labour'
import type { BOLabourTrade } from '@/lib/back-office-types'
import { propInput, PropRow, CollapsibleSection } from '@/components/assembly-ui'
import TilingCalcFrame, { TilingNumInput, TilingCheck, tilingSmall } from '@/components/TilingCalcFrame'
import BeamPlateFields from '@/components/BeamPlateFields'

interface Props {
  onClose?: () => void
  onSave?: (result: { name: string; qty: number; location: string; description: string; detail?: string; lines: CostedLine[] }) => void
  labourTrades?: BOLabourTrade[]
  /** the length of the line drawn on the wall in Take-off (mm): the width of the first opening, which follows the line until it is typed over */
  externalLengthMm?: number
  /** the structural openings placed on the walls in Take-off: added here, and followed until typed over */
  planOpenings?: PlanStructural[]
}

const uid = () => Math.random().toString(36).slice(2, 9)
const WALLS = Object.keys(WALL_LABEL) as OpeningWallKind[]
const FORMEDS = Object.keys(FORMED_LABEL) as OpeningFormed[]
const LOADS = Object.keys(LOAD_LABEL) as LoadAbove[]
const FINISHES = Object.keys(FINISH_LABEL) as SteelFinish[]
const ROLES = Object.keys(POST_ROLE_LABEL) as PostRole[]

export default function AssemblyStructuralOpeningsDemo({ onClose, onSave, labourTrades = [], externalLengthMm, planOpenings }: Props) {
  const ID = 'AssemblyStructuralOpeningsDemo'
  // The job starts with no openings: you add the ones the job has
  const [openings, setOpenings] = useCalcState<StructuralOpening[]>(ID, 'openings', [])
  const [addFormed, setAddFormed] = useCalcState<OpeningFormed>(ID, 'addFormed', 'cut-existing')
  const [jobSituationId, setJobSituationId] = useCalcState(ID, 'jobSituationId', 'clear')
  const [buildingControl, setBuildingControl] = useCalcState(ID, 'buildingControl', true)
  const [dustProtection, setDustProtection] = useCalcState(ID, 'dustProtection', false)

  const [stockState, setStockState] = useCalcState(ID, 'steelStock', NO_STOCK)
  // which opening's steel pop-up is open
  const [steelOpenId, setSteelOpenId] = useState<string | null>(null)
  function addOpening() { setOpenings(p => [...p, newFullOpening('so-' + uid(), `SO${p.length + 1}`, addFormed)]) }
  // the openings placed on the walls in Take-off: added here with the steel their wall usually needs, and kept in step with the drawing until a value is typed over
  const planKey = planOpenings ? planOpenings.map(planStructuralSig).join(';') + '#' + planOpenings.map(p => p.id).join(',') : null
  React.useEffect(() => {
    if (planOpenings) setOpenings(p => mergePlanFull(p, planOpenings))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planKey])
  // the line drawn on the wall in Take-off IS the first opening: its length is the width, and the opening follows the line until a width is typed over it (one made by hand, or saved before this, is left alone)
  React.useEffect(() => {
    if (!(externalLengthMm != null && externalLengthMm > 0)) return
    const w = Math.round(externalLengthMm)
    setOpenings(p => {
      if (p.length === 0) return [{ ...changeOpening(newFullOpening('so-' + uid(), 'SO1', addFormed), { widthMm: w }), planWidthMm: w }]
      const f = p[0]
      if (f.planWidthMm === undefined || f.planWidthMm === w) return p
      return f.widthMm === f.planWidthMm ? [{ ...changeOpening(f, { widthMm: w }), planWidthMm: w }, ...p.slice(1)] : p
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalLengthMm])
  function update(id: string, patch: Partial<StructuralOpening>) { setOpenings(p => p.map(x => (x.id === id ? { ...x, ...patch } : x))) }
  /** a change to the opening's size, wall or load: what was still the usual follows (lib/structural-openings-steel.ts) */
  function change(id: string, patch: Partial<StructuralOpening>) { setOpenings(p => p.map(x => (x.id === id ? changeOpening(x, patch) : x))) }
  const changeWall = (x: StructuralOpening, wall: OpeningWallKind) => change(x.id, { wall, thicknessMm: WALL_THICKNESS[wall] })
  const changeThickness = (x: StructuralOpening, mm: number) => change(x.id, { thicknessMm: mm })
  /** cut or new wall: the things that only belong to one of them follow (a cut in a standing wall is load-bearing with the engineer to start; a new wall has neither) */
  function changeFormed(x: StructuralOpening, formed: OpeningFormed) {
    change(x.id, { formed, loadBearing: formed === 'cut-existing', engineer: formed === 'cut-existing', makeGood: formed === 'cut-existing' })
  }
  function setSteel(id: string, steelSpec: WallSteel) { setOpenings(p => p.map(x => (x.id === id ? mirrorSteel({ ...x, steelSpec }) : x))) }
  function chooseOver(x: StructuralOpening, over: OverKind) { setOpenings(p => p.map(o => (o.id === x.id ? mirrorSteel({ ...o, over, steelSpec: o.steelSpec ?? newOpeningSteel(o.thicknessMm) }) : o))) }
  const setExtras = (x: StructuralOpening, extras: OpeningExtra[]) => update(x.id, { extras })

  const result = useMemo((): { ok: true; r: OpeningsResult } | { ok: false; error: string } => {
    const stock = stockState.on ? { barsMm: parseStockLengths(stockState.bars), offcutPct: stockState.offcutPct } : undefined
    try { return { ok: true, r: priceOpenings({ openings, jobSituationId, situations: DEFAULT_STRUCTURAL_SITUATIONS, buildingControl, dustProtection, rates: {}, stock }) } }
    catch (e: any) { return { ok: false, error: e.message as string } }
  }, [openings, jobSituationId, buildingControl, dustProtection, stockState])
  const r = result.ok ? result.r : null

  /** whether the engineer's calculations for an opening are in the price, unticked, or not asked for */
  const engineerOf = (id: string, off: ReadonlySet<string>) => (!(r?.lines ?? []).some(l => l.id === `engineer|${id}`) ? 'none' as const : off.has(`engineer|${id}`) ? 'unticked' as const : 'priced' as const)
  /** what the words are written from: the openings as listed, and each one's phrase */
  const wordsFrom = (listed: StructuralOpening[], partsOf: (id: string) => string[], off: ReadonlySet<string> = new Set()): StructuralDescriptionInput => ({
    openings: listed.map(x => ({ ref: x.ref, location: x.location, name: 'Structural opening', parts: partsOf(x.id), loadBearing: x.loadBearing, engineer: engineerOf(x.id, off) })).filter(x => x.parts.length > 0),
    anyCut: listed.some(x => x.formed === 'cut-existing'),
    anySupport: listed.some(x => x.formed === 'cut-existing' && x.loadBearing),
    anyLintel: listed.some(x => x.over === 'concrete' || x.over === 'steel-cavity' || x.over === 'steel-box'),
    anyLoadBearing: listed.some(x => x.loadBearing),
    anySteelContractor: listed.some(x => (x.over === undefined ? x.steelBy === 'sub' && (x.beams > 0 || x.posts > 0) : x.over === 'steel' && cleanWallSteel(x.steelSpec).members.some(m => m.by === 'sub' && KIND_BY_ID[m.kind].steel))),
    anySteel: listed.some(x => (x.over === undefined ? x.beams > 0 || x.posts > 0 : x.over === 'steel' && cleanWallSteel(x.steelSpec).members.length > 0)),
    buildingControl: buildingControl && listed.some(x => x.loadBearing),
    occupied: jobSituationId === 'occupied' || listed.some(x => x.situationId === 'occupied'),
  })
  const enginePartsOf = (id: string) => r?.openings.find(s => s.openingId === id)?.parts ?? []
  const descInput: StructuralDescriptionInput | null = r ? wordsFrom(openings, enginePartsOf) : null
  /** the words with the unticked cost lines left out: what is not in the price is not promised */
  const describe = (off: ReadonlySet<string>, work: { labourPriced: boolean }) => {
    // with labour priced, an unticked material is only its supply (rubble, soil, galvanising, dust sheets and offcuts stay not included)
    const supply = new Set(work.labourPriced ? (r?.lines ?? []).filter(l => l.category === 'materials' && off.has(l.id) && !/^(st-)?(rubble|dust|pad-spoil|galv)(?=[-|])|^offcut/.test(l.id)).map(l => l.id) : [])
    const p = pricedStructural(openings, (r?.lines ?? []).map(l => l.id), off, {
      cleanSteel: cleanWallSteel,
      sectionFor: (spanM, load) => beamFor(spanM, load).section.label,
      words: o => priceOpenings({ openings: [o], jobSituationId, situations: DEFAULT_STRUCTURAL_SITUATIONS, buildingControl: false, dustProtection: false, rates: {} }).openings[0]?.parts[0] ?? '',
    }, supply)
    const d: StructuralDescriptionInput = {
      ...wordsFrom(p.views, id => p.parts[id] ?? enginePartsOf(id), off),
      nothingOver: p.nothingOver, propsOff: p.propsOff, engineerOff: p.engineerOff, dustOff: p.dustOff, notIncluded: p.notIncluded, supply: p.supply,
    }
    if (p.buildingControlOff) d.buildingControl = false
    return { short: describeStructuralOpeningsShort(d), full: describeStructuralOpenings(d) }
  }

  return (
    <TilingCalcFrame
      id={ID} defaultName="Structural openings" subject="structural openings" lines={r?.lines ?? []} labourTasks={r?.labour ?? []} suggestLabour={suggestStructuralOpeningsLabour as (t: any[]) => any}
      error={result.ok ? null : result.error} warnings={r?.warnings ?? []}
      descShort={descInput ? describeStructuralOpeningsShort(descInput) : ''} descFull={descInput ? describeStructuralOpenings(descInput) : ''}
      describe={descInput ? describe : undefined}
      hasResult={!!r} onClose={onClose} onSave={onSave} labourTrades={labourTrades}
    >
      {({ roomCost, partCost, totals }) => ({
        main: (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4 }}>Openings</span>
              <select value={addFormed} onChange={e => setAddFormed(e.target.value as OpeningFormed)} style={{ ...tilingSmall, minWidth: 280 }}>
                {FORMEDS.map(f => <option key={f} value={f}>{FORMED_LABEL[f]}</option>)}
              </select>
              <button type="button" onClick={addOpening} style={{ background: '#0369a1', color: '#fff', border: 'none', borderRadius: 5, fontSize: 12, fontWeight: 600, padding: '4px 12px', cursor: 'pointer' }}>+ Add opening</button>
            </div>

            {openings.length === 0 && (
              <div style={{ fontSize: 12, color: '#64748b', background: '#fff', border: '1px dashed #bae6fd', borderRadius: 6, padding: '14px 12px', marginBottom: 10 }}>
                No openings yet. Pick whether it is cut in an existing wall or formed in a new one and press <strong>+ Add opening</strong>, then set its size, the wall and what goes over it: a lintel for a small one, or steel.
              </div>
            )}

            {openings.map(x => {
              const sum = r?.openings.find(s => s.openingId === x.id)
              const cut = x.formed === 'cut-existing'
              const full = x.over !== undefined
              const spec = full ? cleanWallSteel(x.steelSpec) : null
              const hasPosts = !!spec && spec.members.some(m => KIND_BY_ID[m.kind].post)
              const hasBeams = !!spec && spec.members.some(m => !KIND_BY_ID[m.kind].post)
              const steelCost = full ? +partCost(x.id, k => k.startsWith('st-')).toFixed(2) : 0
              const priced = r?.openings.find(s => s.openingId === x.id)
              const widthM = x.widthMm / 1000
              const spanM = widthM / (x.postRole === 'mid' && x.posts > 0 ? x.posts + 1 : 1)
              const suggested = x.widthMm > 0 ? beamFor(spanM, x.loadAbove) : null
              return (
                <div key={x.id} style={{ background: '#fff', border: '1px solid #bae6fd', borderRadius: 8, padding: 10, marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                    <input value={x.ref} onChange={e => update(x.id, { ref: e.target.value })} title="Reference" style={{ fontWeight: 700, fontSize: 13, width: 56, border: '1px solid transparent', borderBottom: '1px solid #e2e8f0', outline: 'none', background: 'transparent' }} />
                    <input value={x.location} onChange={e => update(x.id, { location: e.target.value })} placeholder="Where (kitchen to dining room)" style={{ fontSize: 12, width: 190, border: '1px solid #e2e8f0', borderRadius: 4, padding: '3px 6px' }} />
                    <select value={x.formed} onChange={e => changeFormed(x, e.target.value as OpeningFormed)} style={{ ...tilingSmall, minWidth: 250 }}>
                      {FORMEDS.map(f => <option key={f} value={f}>{FORMED_LABEL[f]}</option>)}
                    </select>
                    <span style={{ fontSize: 11, color: '#64748b' }}>{sum && sum.steelKg > 0 ? `${sum.steelKg}kg steel` : ''}{sum && sum.hours > 0 ? ` · ${sum.hours}h` : ''}</span>
                    <span style={{ flex: 1 }} />
                    <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: '#475569', minWidth: 70, textAlign: 'right' }}>{roomCost(x.id) > 0 ? `£${roomCost(x.id).toFixed(2)}` : ''}</span>
                    <button type="button" onClick={() => setOpenings(p => p.filter(o => o.id !== x.id))} title="Remove this opening" style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}>×</button>
                  </div>

                  <div style={{ fontSize: 10.5, fontWeight: 700, color: '#0369a1', textTransform: 'uppercase', letterSpacing: 0.4, margin: '2px 0 4px' }}>The opening</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
                    <PropRow label="Width, the span (mm)"><TilingNumInput v={x.widthMm} set={n => change(x.id, { widthMm: n })} step={100} /></PropRow>
                    <PropRow label="Height (mm)"><TilingNumInput v={x.heightMm} set={n => update(x.id, { heightMm: n })} step={50} /></PropRow>
                    <PropRow label="Number of these"><TilingNumInput v={x.qty} set={n => update(x.id, { qty: Math.max(1, Math.round(n)) })} min={1} /></PropRow>
                    <PropRow label="What kind of wall">
                      <select value={x.wall} onChange={e => changeWall(x, e.target.value as OpeningWallKind)} style={propInput}>
                        {WALLS.map(k => <option key={k} value={k}>{WALL_LABEL[k]}</option>)}
                      </select>
                    </PropRow>
                    <PropRow label="Wall thickness (mm)"><TilingNumInput v={x.thicknessMm} set={n => changeThickness(x, Math.max(1, n))} step={5} /></PropRow>
                    <PropRow label="What is above it">
                      <select value={x.loadAbove} onChange={e => change(x.id, { loadAbove: e.target.value as LoadAbove })} style={propInput}>
                        {LOADS.map(k => <option key={k} value={k}>{LOAD_LABEL[k]}</option>)}
                      </select>
                    </PropRow>
                  </div>

                  {full && (
                    <>
                      <div style={{ fontSize: 10.5, fontWeight: 700, color: '#0369a1', textTransform: 'uppercase', letterSpacing: 0.4, margin: '10px 0 4px' }}>Over the opening</div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 8, marginBottom: 6 }}>
                        <PropRow label="What goes over the opening">
                          <select data-over value={x.over} onChange={e => chooseOver(x, e.target.value as OverKind)} style={propInput}>
                            {OVER_FOR[x.wall].map(k => <option key={k} value={k}>{OVER_LABEL[k]}</option>)}
                          </select>
                        </PropRow>
                        {x.over === 'concrete' && <PropRow label="Lintels side by side"><TilingNumInput v={x.lintelQty ?? usualLintels(x.wall, x.thicknessMm)} set={n => update(x.id, { lintelQty: Math.max(1, Math.round(n)) })} min={1} /></PropRow>}
                        {x.over !== 'steel' && x.over !== 'none' && <PropRow label="Padstones under the lintel ends"><TilingNumInput v={x.lintelPads ?? 0} set={n => update(x.id, { lintelPads: Math.max(0, Math.round(n)) })} min={0} /></PropRow>}
                        {x.over === 'steel' && hasPosts && hasBeams && (
                          <PropRow label="What the posts do">
                            <select value={x.postRole} onChange={e => update(x.id, { postRole: e.target.value as PostRole })} style={propInput}>
                              {ROLES.map(k => <option key={k} value={k}>{POST_ROLE_LABEL[k]}</option>)}
                            </select>
                          </PropRow>
                        )}
                        {cut && x.loadBearing && <PropRow label="Weeks the props stay up"><TilingNumInput v={x.propWeeks} set={n => update(x.id, { propWeeks: Math.max(0, n) })} step={0.5} min={0} /></PropRow>}
                        <PropRow label="Situation">
                          <select value={x.situationId ?? ''} onChange={e => update(x.id, { situationId: e.target.value || null })} style={propInput}>
                            <option value="">Same as the job</option>
                            {DEFAULT_STRUCTURAL_SITUATIONS.map(o => <option key={o.id} value={o.id}>{o.label.split(' (')[0]}</option>)}
                          </select>
                        </PropRow>
                      </div>
                      {x.over === 'steel' && spec && (
                        <>
                          <SteelSummaryRow words={r ? priceOpeningSteel(x).words : ''} kg={priced?.steelKg} cost={steelCost || undefined} onOpen={() => setSteelOpenId(x.id)} />
                          {steelOpenId === x.id && (
                            <WallSteelModal title={`Steel for ${x.ref || 'the opening'} (${(x.widthMm / 1000).toFixed(2)} × ${(x.heightMm / 1000).toFixed(2)}m)`} subtitle="Any mix of beams, columns, box section posts and timber, with their padstones, pads, plates, processes and connections." cost={steelCost} onClose={() => setSteelOpenId(null)}>
                              <WallSteelFields steel={spec} onChange={s => setSteel(x.id, s)} widthMm={x.widthMm} heightMm={x.heightMm} wallMm={x.thicknessMm} newFinish="cased"
                                intro={<><b>The steel over this opening.</b> Add the beams, columns, box section posts or timber it needs; each is priced the way the Steel Beams, Columns &amp; Posts calculator prices it, with its padstones, pads, fire protection and labour. The sections are the designer&apos;s: these are samples to price from.</>} />
                            </WallSteelModal>
                          )}
                        </>
                      )}
                      <div style={{ marginTop: 8 }}>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: '#0369a1', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 }}>Anything else for this opening</div>
                        {(x.extras ?? []).map((e, i) => {
                          const patch = (p: Partial<OpeningExtra>) => setExtras(x, (x.extras ?? []).map((q, j) => (j === i ? { ...q, ...p } : q)))
                          return (
                            <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                              <input value={e.name} onChange={ev => patch({ name: ev.target.value })} placeholder="What it is" style={{ fontSize: 12, flex: '1 1 180px', border: '1px solid #e2e8f0', borderRadius: 4, padding: '4px 6px' }} />
                              <div style={{ width: 70 }}><TilingNumInput v={e.qty} set={n => patch({ qty: Math.max(0, n) })} min={0} /></div>
                              <span style={{ fontSize: 11, color: '#64748b' }}>at £</span>
                              <div style={{ width: 90 }}><TilingNumInput v={e.unitCost} set={n => patch({ unitCost: Math.max(0, n) })} min={0} step={5} /></div>
                              <select value={e.category} onChange={ev => patch({ category: ev.target.value as OpeningExtra['category'] })} style={{ ...tilingSmall }}>
                                <option value="materials">Materials</option><option value="plant">Plant hire</option><option value="subcontractors">Subcontractor</option>
                              </select>
                              <button type="button" onClick={() => setExtras(x, (x.extras ?? []).filter((_, j) => j !== i))} title="Remove" style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}>×</button>
                            </div>
                          )
                        })}
                        <button type="button" onClick={() => setExtras(x, [...(x.extras ?? []), { name: '', qty: 1, unitCost: 0, category: 'materials' }])} style={{ ...tilingSmall, cursor: 'pointer' }}>+ Add something else</button>
                      </div>
                    </>
                  )}
                  {!full && (
                    <>
                  <div style={{ background: '#fef9c3', border: '1px solid #fde68a', borderRadius: 6, padding: '6px 8px', margin: '10px 0 4px', fontSize: 11.5, color: '#713f12', lineHeight: 1.45 }}>
                    This opening was set up with the older steel boxes. They still work. For lintels, several different beams, box section posts, timber and fabrication processes, move it across (its steel is kept, and the figures then follow the steel calculators).
                    <button type="button" data-use-full onClick={() => setOpenings(p => p.map(o => (o.id === x.id ? toFullOpening(o) : o)))} style={{ ...tilingSmall, cursor: 'pointer', marginLeft: 8 }}>Use the full steel options</button>
                  </div>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: '#0369a1', textTransform: 'uppercase', letterSpacing: 0.4, margin: '10px 0 4px' }}>The steel</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
                    <PropRow label="Beams over the opening"><TilingNumInput v={x.beams} set={n => update(x.id, { beams: Math.max(0, Math.round(n)) })} min={0} /></PropRow>
                    {x.beams > 0 && (
                      <PropRow label="Beam section">
                        <select value={x.section} onChange={e => update(x.id, { section: e.target.value })} style={propInput}>
                          <option value="auto">{suggested ? `Pick from the span: ${suggested.section.label}${suggested.beyond ? ' (beyond the table)' : ''}` : 'Pick from the span'}</option>
                          {BEAM_CHOICES.map(b => <option key={b.label} value={b.label}>{b.label} ({b.kgPerM} kg/m)</option>)}
                        </select>
                      </PropRow>
                    )}
                    <PropRow label="Steel posts"><TilingNumInput v={x.posts} set={n => update(x.id, { posts: Math.max(0, Math.round(n)) })} min={0} /></PropRow>
                    {x.posts > 0 && (
                      <PropRow label="Post section">
                        <select value={x.postSection} onChange={e => update(x.id, { postSection: e.target.value })} style={propInput}>
                          {POST_SECTIONS.map(p => <option key={p.label} value={p.label}>{p.label}</option>)}
                        </select>
                      </PropRow>
                    )}
                    {x.posts > 0 && x.beams > 0 && (
                      <PropRow label="What the posts do">
                        <select value={x.postRole} onChange={e => update(x.id, { postRole: e.target.value as PostRole })} style={propInput}>
                          {ROLES.map(k => <option key={k} value={k}>{POST_ROLE_LABEL[k]}</option>)}
                        </select>
                      </PropRow>
                    )}
                    {x.posts > 0 && <PropRow label="Post height (mm)"><TilingNumInput v={x.postHeightMm} set={n => update(x.id, { postHeightMm: n })} step={50} /></PropRow>}
                    {x.posts > 0 && <PropRow label="Pad, length (mm)"><TilingNumInput v={x.padLengthMm} set={n => update(x.id, { padLengthMm: n })} step={50} /></PropRow>}
                    {x.posts > 0 && <PropRow label="Pad, width (mm)"><TilingNumInput v={x.padWidthMm} set={n => update(x.id, { padWidthMm: n })} step={50} /></PropRow>}
                    {x.posts > 0 && <PropRow label="Pad, depth (mm)"><TilingNumInput v={x.padDepthMm} set={n => update(x.id, { padDepthMm: n })} step={50} /></PropRow>}
                    {x.beams > 0 && (
                      <PropRow label="Padstones under the beam ends">
                        <TilingNumInput v={x.padstones ?? Math.max(0, 2 * x.beams - (x.postRole === 'ends' ? x.posts : 0))} set={n => update(x.id, { padstones: Math.max(0, Math.round(n)) })} min={0} />
                      </PropRow>
                    )}
                    <PropRow label="Who fits the steel">
                      <select value={x.steelBy} onChange={e => update(x.id, { steelBy: e.target.value as SteelBy })} style={propInput}>
                        <option value="us">We supply and fit it</option>
                        <option value="sub">A steelwork contractor supplies and fits it</option>
                      </select>
                    </PropRow>
                    <PropRow label="Fire protection to the steel">
                      <select value={x.finish} onChange={e => update(x.id, { finish: e.target.value as SteelFinish })} style={propInput}>
                        {FINISHES.map(k => <option key={k} value={k}>{FINISH_LABEL[k]}</option>)}
                      </select>
                    </PropRow>
                    {cut && x.loadBearing && <PropRow label="Weeks the props stay up"><TilingNumInput v={x.propWeeks} set={n => update(x.id, { propWeeks: Math.max(0, n) })} step={0.5} min={0} /></PropRow>}
                    <PropRow label="Situation">
                      <select value={x.situationId ?? ''} onChange={e => update(x.id, { situationId: e.target.value || null })} style={propInput}>
                        <option value="">Same as the job</option>
                        {DEFAULT_STRUCTURAL_SITUATIONS.map(o => <option key={o.id} value={o.id}>{o.label.split(' (')[0]}</option>)}
                      </select>
                    </PropRow>
                  </div>
                  {x.beams > 0 && (
                    <>
                      <div style={{ fontSize: 10.5, fontWeight: 700, color: '#0369a1', textTransform: 'uppercase', letterSpacing: 0.4, margin: '10px 0 4px' }}>Welded plate (load spreader)</div>
                      <BeamPlateFields plate={x.plate} onChange={pl => update(x.id, { plate: pl })} wallMm={x.thicknessMm} beamLengthM={x.widthMm / 1000 + 0.3} beams={x.beams} />
                    </>
                  )}
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: '#0369a1', textTransform: 'uppercase', letterSpacing: 0.4, margin: '10px 0 4px' }}>Connections and fabrications</div>
                  <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 6, padding: '6px 8px' }}>
                    {(x.connections ?? []).length === 0 && <div style={{ fontSize: 11.5, color: '#64748b', marginBottom: 4 }}>None. Add the end plates, cleats, splices, stiffeners or fabrication this steel needs: the engineer&apos;s drawings say which.</div>}
                    {(x.connections ?? []).map((c, i) => {
                      const info = CONNECTION_BY_ID[c.kind]
                      return (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 12, flex: 1, minWidth: 200 }}>{info?.label ?? c.kind}</span>
                          <div style={{ width: 80 }}><TilingNumInput v={c.qty} set={n => update(x.id, { connections: (x.connections ?? []).map((q, j) => (j === i ? { ...q, qty: Math.max(0, info?.unit === 'h' ? Math.round(n * 2) / 2 : Math.round(n)) } : q)) })} min={0} step={info?.unit === 'h' ? 0.5 : 1} /></div>
                          <span style={{ fontSize: 11, color: '#64748b', width: 56 }}>{info?.unit === 'h' ? 'hours' : 'each'}</span>
                          <button type="button" onClick={() => update(x.id, { connections: (x.connections ?? []).filter((_, j) => j !== i) })} title="Remove" style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}>×</button>
                        </div>
                      )
                    })}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <select value="" onChange={e => { const k = e.target.value; if (!k) return; const have = (x.connections ?? []).some(c => c.kind === k); if (!have) update(x.id, { connections: [...(x.connections ?? []), { kind: k as typeof CONNECTION_KINDS[number]['id'], qty: k === 'fabrication' ? 2 : Math.max(1, x.beams * 2) }] }) }} style={{ ...tilingSmall, minWidth: 260 }}>
                        <option value="">+ Add a connection or fabrication…</option>
                        {CONNECTION_KINDS.filter(k => !(x.connections ?? []).some(c => c.kind === k.id)).map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
                      </select>
                      {x.beams > 0 && x.posts > 0 && x.postRole === 'ends' && (x.connections ?? []).length === 0 && (
                        <button type="button" onClick={() => update(x.id, { connections: usualConnections(x.beams, x.posts, x.postRole) })} style={{ ...tilingSmall, cursor: 'pointer' }}>Add the usual: an end plate at each beam end</button>
                      )}
                    </div>
                  </div>
                    </>
                  )}
                  <div style={{ marginTop: 6, borderTop: '1px dashed #e2e8f0', paddingTop: 6 }}>
                    {full && x.wall === 'cavity' && <TilingCheck label={x.over === 'steel' || x.over === 'concrete' ? 'Cavity tray, weep vents and cavity closers' : 'Cavity closers down both jambs'} on={!!x.cavityWork} set={b => update(x.id, { cavityWork: b })} />}
                    <TilingCheck label="It carries load (needles and props, and the engineer)" on={x.loadBearing} set={b => update(x.id, { loadBearing: b, engineer: b && cut })} />
                    {x.loadBearing && <TilingCheck label="Include the structural engineer's calculations" on={x.engineer} set={b => update(x.id, { engineer: b })} />}
                    {!full && x.beams + x.posts > 0 && x.steelBy === 'us' && <TilingCheck label="A Hiab or lorry crane lifts the steel in" on={x.hiab} set={b => update(x.id, { hiab: b })} />}
                    {cut && <TilingCheck label="Make good the jambs (bricks, mortar and DPC, and the bricklayer)" on={x.makeGood} set={b => update(x.id, { makeGood: b })} />}
                  </div>
                </div>
              )
            })}

            {openings.some(x => x.over === 'steel') && <StockBarsFields stock={stockState} onChange={setStockState} cutting={r?.cutting ?? []} />}

            {r && openings.length > 0 && (
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 8, lineHeight: 1.5 }}>
                {r.totalOpenings} opening{r.totalOpenings === 1 ? '' : 's'}{r.totalSteelKg > 0 ? `, about ${r.totalSteelKg}kg of steel` : ''}, about {r.totalHours} hours of labour. The steel sections are indicative: the engineer designs the real ones.
              </div>
            )}
          </>
        ),
        side: (
          <>
            {openings.length > 0 && <CalcSummaryCard id={ID} totals={totals} />}
            <CollapsibleSection title="Job situation" borderColor="#bae6fd">
              <PropRow label="The work is">
                <select value={jobSituationId} onChange={e => setJobSituationId(e.target.value)} style={propInput}>
                  {DEFAULT_STRUCTURAL_SITUATIONS.map(o => <option key={o.id} value={o.id}>{o.label}{o.upliftPct ? ` +${o.upliftPct}%` : ''}</option>)}
                </select>
              </PropRow>
              <div style={{ fontSize: 10, color: '#94a3b8', margin: '2px 0 6px' }}>The extra is added to the labour hours. A single opening can have its own.</div>
            </CollapsibleSection>
            <CollapsibleSection title="For the whole job" borderColor="#bae6fd">
              <TilingCheck label="Building Control notice and inspections (once, when an opening carries load)" on={buildingControl} set={setBuildingControl} />
              <TilingCheck label="Dust sheets and a temporary screen" on={dustProtection} set={setDustProtection} />
              <div style={{ fontSize: 10, color: '#94a3b8', margin: '2px 0 6px' }}>The door or window and its frame are Windows and Doors. Plastering the reveals is Plastering and Boarding. Taking out a whole wall is Demolition.</div>
            </CollapsibleSection>
          </>
        ),
      })}
    </TilingCalcFrame>
  )
}
