'use client'

/**
 * Assembly Calculator — Flooring, by room (Joinery & Fixtures → Flooring (by room)).
 * Laminate, engineered wood, solid hardwood, LVT or vinyl plank, sheet vinyl and carpet, new; or sanding and refinishing the floorboards that are already there. Each room has its floor area, the kind of floor, how it is
 * fitted (floating, glued, nailed or on gripper rods), the layout (herringbone and chevron waste more and take longer), what is under it (concrete or timber, with underfloor heating or not) and the preparation it needs
 * (levelling compound, a plywood overlay, a damp-proof membrane), with the underlay, adhesive, door bars and the fitter's time. The floor is the client's (we fit only) or ours at an allowance. Tiles are Floor Tiling;
 * skirting and the beading that covers the expansion gap are Skirtings, Architraves & Trim; screeds are Floors & Screeds; taking up the old floor is Demolition (Strip-Out by Room). The engine is
 * lib/flooring-units.ts; the body shared with the tiling calculators is components/TilingCalcFrame.tsx.
 */

import React, { useEffect, useMemo } from 'react'
import { useCalcState } from '@/components/calc-state'
import type { CostedLine } from '@/lib/assembly-calc'
import {
  calculateFlooring, newFlooringRoom, floorAreaOf, roomPerimeterM, wasteOf, methodFor, methodsFor, FLOOR_TYPES, FLOOR_TYPE_BY_ID, FLOOR_LAYOUTS, FLOORING_ROOM_KINDS, FLOORING_ROOM_KIND_BY_ID,
  DEFAULT_FLOORING_SITUATIONS, METHOD_LABEL, DAMP_LABEL, GAP_LABEL, FINISH_LABEL, RATES, HOURS,
  type FlooringRoom, type FlooringResult, type FloorTypeId, type FitMethod, type FloorLayoutId, type Subfloor, type DampKind, type GapFill, type FloorFinish, type FloorWork,
} from '@/lib/flooring-units'
import PlanRoomsBar from '@/components/PlanRoomsBar'
import { followPlanRooms, planRoomSig, trimKindFor } from '@/lib/rooms-merge'
import type { PlanRoomInfo } from '@/lib/rooms-from-walls'
import { sidesFromAreaPerimeter } from '@/lib/tiling-common'
import { describeFlooring, describeFlooringShort, type FlooringDescriptionInput } from '@/lib/flooring-description'
import { suggestFlooringLabour } from '@/lib/flat-roof-labour'
import type { BOLabourTrade } from '@/lib/back-office-types'
import { propInput, PropRow, CollapsibleSection, RemoveButton } from '@/components/assembly-ui'
import TilingCalcFrame, { TilingNumInput, TilingAutoInput, TilingCheck, tilingSmall } from '@/components/TilingCalcFrame'

interface Props {
  onClose?: () => void
  onSave?: (result: { name: string; qty: number; location: string; description: string; detail?: string; lines: CostedLine[] }) => void
  labourTrades?: BOLabourTrade[]
  /** Take-off's drawn area (m²) and perimeter (m): the first room is sized from them and follows them */
  externalAreaM2?: number
  externalPerimeterM?: number
  /** the name of the room the drawn shape sits in, when that room is named */
  externalName?: string
  /** the rooms found on the Take-off plan: they can be added with their sizes, and follow the plan until typed over */
  planRooms?: PlanRoomInfo[]
}

const uid = () => Math.random().toString(36).slice(2, 9)
const METHOD_ORDER: FitMethod[] = ['floating', 'glued', 'nailed', 'gripper']

export default function AssemblyFlooringDemo({ onClose, onSave, labourTrades = [], externalAreaM2, externalPerimeterM, externalName, planRooms }: Props) {
  const ID = 'AssemblyFlooringDemo'
  // The area drawn in Take-off (if any) sizes the first room, which follows it until the drawing changes
  const planArea = externalAreaM2 && externalAreaM2 > 0 ? externalAreaM2 : 0
  const planPerimeter = externalPerimeterM && externalPerimeterM > 0 ? externalPerimeterM : 0
  const planSides = planArea > 0 ? sidesFromAreaPerimeter(planArea, planPerimeter) : null
  const planName = externalName?.trim() || 'Room from the plan'
  const [startType, setStartType] = useCalcState<FloorTypeId>(ID, 'startType', 'laminate')
  const planRoom = (): FlooringRoom => ({
    ...newFlooringRoom('room-' + uid(), planName, 'other', FLOORING_ROOM_KIND_BY_ID.other, { typeId: startType }),
    lengthM: planSides?.long ?? 4, widthM: planSides?.short ?? 3, areaOverrideM2: planArea > 0 ? planArea : null, perimeterOverrideM: planPerimeter > 0 ? planPerimeter : null,
    fromPlan: { areaM2: planArea, perimeterM: planPerimeter, name: planName },
  })
  // The job starts with no rooms: you add the ones that get a floor (or the drawn area is the first)
  const [rooms, setRooms] = useCalcState<FlooringRoom[]>(ID, 'rooms', () => (planSides ? [planRoom()] : []))
  useEffect(() => {
    if (!planSides) return
    setRooms(p => (p.length === 0 ? [planRoom()] : p.map(r => {
      const fp = r.fromPlan
      if (!fp || (fp.areaM2 === planArea && fp.perimeterM === planPerimeter && (fp.name ?? 'Room from the plan') === planName)) return r
      const resized = fp.areaM2 !== planArea || fp.perimeterM !== planPerimeter
      return {
        ...r, name: r.name === (fp.name ?? 'Room from the plan') ? planName : r.name,
        ...(resized ? { lengthM: planSides.long, widthM: planSides.short, areaOverrideM2: planArea, perimeterOverrideM: planPerimeter > 0 ? planPerimeter : null } : {}),
        fromPlan: { areaM2: planArea, perimeterM: planPerimeter, name: planName },
      }
    })))
  }, [planArea, planPerimeter, planName]) // eslint-disable-line react-hooks/exhaustive-deps
  const [addKind, setAddKind] = useCalcState(ID, 'addKind', 'bedroom')
  const [jobSituationId, setJobSituationId] = useCalcState(ID, 'jobSituationId', 'empty')

  function addRoom() {
    setRooms(p => {
      const k = FLOORING_ROOM_KINDS.find(x => x.id === addKind) ?? FLOORING_ROOM_KINDS[0]
      const n = p.filter(x => x.kindId === addKind).length
      const base = k.label.split(' / ')[0].split(' (')[0]
      return [...p, newFlooringRoom('room-' + uid(), n === 0 ? base : `${base} ${n + 1}`, addKind, k, { typeId: startType })]
    })
  }
  function updateRoom(id: string, patch: Partial<FlooringRoom>) { setRooms(p => p.map(r => (r.id === id ? { ...r, ...patch } : r))) }
  /** a change of floor or of what is under it: the way it is fitted is kept when it can be, else the usual */
  function changeSpec(rm: FlooringRoom, patch: Partial<FlooringRoom>) {
    const next = { ...rm, ...patch }
    updateRoom(rm.id, { ...patch, method: methodFor(next.typeId, next.subfloor, next.method) })
  }

  // a room from the Take-off plan: its true area (so an L-shaped room measures right) and the wall round it
  const fitToPlan = (r: FlooringRoom, pr: PlanRoomInfo): FlooringRoom => {
    const sides = sidesFromAreaPerimeter(pr.areaM2, pr.perimeterM)
    return { ...r, lengthM: sides.long, widthM: sides.short, areaOverrideM2: pr.areaM2, perimeterOverrideM: pr.perimeterM }
  }
  function addPlanRooms(list: PlanRoomInfo[]) {
    setRooms(p => {
      const made = list.filter(pr => !p.some(r => r.planRoomId === pr.id)).map(pr => {
        const k = FLOORING_ROOM_KIND_BY_ID[trimKindFor(pr.kind)] ?? FLOORING_ROOM_KIND_BY_ID.other
        const room = fitToPlan(newFlooringRoom('room-' + uid(), pr.name, k.id, k, { typeId: startType }), pr)
        return { ...room, planRoomId: pr.id, planRoomSig: planRoomSig(pr) }
      })
      return [...p, ...made]
    })
  }
  const planRoomsKey = planRooms ? planRooms.map(p => p.id + ':' + planRoomSig(p)).join(';') : null
  useEffect(() => {
    if (planRooms) setRooms(p => followPlanRooms(p, planRooms, fitToPlan))
  }, [planRoomsKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const result = useMemo((): { ok: true; r: FlooringResult } | { ok: false; error: string } => {
    try { return { ok: true, r: calculateFlooring({ rooms, jobSituationId, situations: DEFAULT_FLOORING_SITUATIONS, rates: {} }) } }
    catch (e: any) { return { ok: false, error: e.message as string } }
  }, [rooms, jobSituationId])
  const r = result.ok ? result.r : null

  const descInput: FlooringDescriptionInput | null = r ? {
    rooms: r.rooms.map(x => { const room = rooms.find(y => y.id === x.roomId); return { id: x.roomId, name: x.name, work: x.work, typeWord: x.typeWord, clientSupplies: !!room && room.work === 'new' && room.supply === 'client', parts: x.parts } }),
    anyClientSupplied: rooms.some(x => x.work === 'new' && x.supply === 'client' && floorAreaOf(x) > 0),
    anyAcclimatise: rooms.some(x => x.work === 'new' && floorAreaOf(x) > 0 && !!FLOOR_TYPE_BY_ID[x.typeId]?.acclimatise),
    anyUnderfloorHeating: rooms.some(x => x.work === 'new' && x.underfloorHeating && floorAreaOf(x) > 0),
    occupied: jobSituationId === 'occupied' || rooms.some(x => x.situationId === 'occupied'),
  } : null

  return (
    <TilingCalcFrame
      id={ID} defaultName="Flooring" subject="flooring" lines={r?.lines ?? []} labourTasks={r?.labour ?? []} suggestLabour={suggestFlooringLabour as (t: any[]) => any}
      error={result.ok ? null : result.error} warnings={r?.warnings ?? []}
      descShort={descInput ? describeFlooringShort(descInput) : ''} descFull={descInput ? describeFlooring(descInput) : ''}
      // a line unticked in the breakdown is not in the price: the words leave it out (with labour priced, an unticked material is only its supply)
      describe={descInput ? (off, { labourPriced }) => {
        const supply = new Set(labourPriced ? (r?.lines ?? []).filter(l => l.category === 'materials' && off.has(l.id)).map(l => l.id) : [])
        const d = { ...descInput, cut: { ids: (r?.lines ?? []).map(l => l.id), off, supply } }
        return { short: describeFlooringShort(d), full: describeFlooring(d) }
      } : undefined}
      hasResult={!!r} onClose={onClose} onSave={onSave} labourTrades={labourTrades}
    >
      {({ roomCost }) => ({
        main: (
          <>
            <PlanRoomsBar planRooms={planRooms} isAdded={id => rooms.some(x => x.planRoomId === id)} onAdd={x => addPlanRooms([x])} onAddAll={addPlanRooms} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4 }}>Rooms</span>
              <select value={addKind} onChange={e => setAddKind(e.target.value)} style={{ ...tilingSmall, minWidth: 150 }}>
                {FLOORING_ROOM_KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
              <button type="button" onClick={addRoom} style={{ background: '#0369a1', color: '#fff', border: 'none', borderRadius: 5, fontSize: 12, fontWeight: 600, padding: '4px 12px', cursor: 'pointer' }}>+ Add room</button>
              {planSides && !rooms.some(x => x.fromPlan) && (
                <button type="button" onClick={() => setRooms(p => [...p, planRoom()])} title="Add the area drawn on the plan as a room" style={{ ...tilingSmall, cursor: 'pointer', background: '#f1f5f9' }}>+ The drawn area ({planArea.toFixed(1)}m²)</button>
              )}
            </div>
            <div style={{ fontSize: 10.5, color: '#94a3b8', marginBottom: 10, lineHeight: 1.5 }}>
              A new room starts with
              {' '}<select value={startType} onChange={e => setStartType(e.target.value as FloorTypeId)} style={{ ...tilingSmall, maxWidth: 230 }}>
                {FLOOR_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
              {' '}over a concrete floor, supplied by the client. Change any room afterwards. Preparation, door bars and the other extras start off: set what the room needs.
            </div>

            {rooms.length === 0 && (
              <div style={{ fontSize: 12, color: '#64748b', background: '#fff', border: '1px dashed #bae6fd', borderRadius: 6, padding: '14px 12px', marginBottom: 10 }}>
                No rooms yet. Pick a kind of room above and press <strong>+ Add room</strong>, then set its size and the floor it gets, or choose to sand and refinish the boards that are there.
              </div>
            )}

            {rooms.map(rm => {
              const sum = r?.rooms.find(s => s.roomId === rm.id)
              const area = floorAreaOf(rm)
              const t = FLOOR_TYPE_BY_ID[rm.typeId] ?? FLOOR_TYPES[0]
              const method = methodFor(t.id, rm.subfloor, rm.method)
              const refinish = rm.work === 'refinish'
              const hasPrep = rm.levelMm > 0 || rm.overlay || rm.damp !== 'none'
              const hasExtras = rm.thresholds > 0 || rm.pipeCuts > 0
              const canUnderlay = t.underlayPerM2 > 0 && method !== 'glued'
              return (
                <div key={rm.id} style={{ background: '#fff', border: '1px solid #bae6fd', borderRadius: 8, padding: 10, marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                    <input value={rm.name} onChange={e => updateRoom(rm.id, { name: e.target.value })} style={{ fontWeight: 700, fontSize: 13, border: '1px solid transparent', borderBottom: '1px solid #e2e8f0', outline: 'none', background: 'transparent', minWidth: 120 }} />
                    <span style={{ fontSize: 11, color: '#64748b' }}>{area > 0 ? `${area.toFixed(1)}m² ${refinish ? 'to sand' : `of ${t.word}`}${sum && sum.hours > 0 ? `, about ${sum.hours} fitter hours` : ''}` : ''}</span>
                    <span style={{ flex: 1 }} />
                    <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: '#475569', minWidth: 70, textAlign: 'right' }}>{roomCost(rm.id) > 0 ? `£${roomCost(rm.id).toFixed(2)}` : ''}</span>
                    <RemoveButton onClick={() => setRooms(p => p.filter(x => x.id !== rm.id))} title="Remove this room" label="Remove room" />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8 }}>
                    <PropRow label="Length (m)"><TilingNumInput v={rm.lengthM} set={n => updateRoom(rm.id, { lengthM: n, areaOverrideM2: rm.fromPlan || rm.planRoomId ? rm.areaOverrideM2 : null, perimeterOverrideM: rm.fromPlan || rm.planRoomId ? rm.perimeterOverrideM : null })} step={0.1} /></PropRow>
                    <PropRow label="Width (m)"><TilingNumInput v={rm.widthM} set={n => updateRoom(rm.id, { widthM: n, areaOverrideM2: rm.fromPlan || rm.planRoomId ? rm.areaOverrideM2 : null, perimeterOverrideM: rm.fromPlan || rm.planRoomId ? rm.perimeterOverrideM : null })} step={0.1} /></PropRow>
                    <PropRow label="Floor area (m²) — blank = length x width"><TilingAutoInput v={rm.areaOverrideM2} set={n => updateRoom(rm.id, { areaOverrideM2: n })} auto={+(rm.lengthM * rm.widthM).toFixed(2)} step={0.1} /></PropRow>
                    <PropRow label="Not floored (m²) — units, bath, hearth"><TilingNumInput v={rm.notFlooredM2} set={n => updateRoom(rm.id, { notFlooredM2: n })} step={0.1} /></PropRow>
                    {t.id === 'carpet' && !refinish && (
                      <PropRow label="Wall round it (m) — gripper rods"><TilingAutoInput v={rm.perimeterOverrideM} set={n => updateRoom(rm.id, { perimeterOverrideM: n })} auto={2 * (rm.lengthM + rm.widthM)} step={0.1} /></PropRow>
                    )}
                    <PropRow label="Work">
                      <select value={rm.work} onChange={e => updateRoom(rm.id, { work: e.target.value as FloorWork })} style={propInput}>
                        <option value="new">A new floor</option>
                        <option value="refinish">Sand and refinish the boards already there</option>
                      </select>
                    </PropRow>
                  </div>

                  {!refinish && (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 8, marginTop: 8 }}>
                        <PropRow label="Floor">
                          <select value={rm.typeId} onChange={e => changeSpec(rm, { typeId: e.target.value as FloorTypeId })} style={propInput}>
                            {FLOOR_TYPES.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
                          </select>
                        </PropRow>
                        <PropRow label="Fitted">
                          <select value={method} onChange={e => updateRoom(rm.id, { method: e.target.value as FitMethod })} style={propInput}>
                            {METHOD_ORDER.filter(m => methodsFor(t.id).includes(m)).map(m => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
                          </select>
                        </PropRow>
                        {t.patterned && (
                          <PropRow label="Layout">
                            <select value={rm.layout} onChange={e => updateRoom(rm.id, { layout: e.target.value as FloorLayoutId })} style={propInput}>
                              {FLOOR_LAYOUTS.map(l => <option key={l.id} value={l.id}>{l.label}{l.wasteExtra ? ` (+${l.wasteExtra}% waste)` : ''}</option>)}
                            </select>
                          </PropRow>
                        )}
                        <PropRow label="Over">
                          <select value={rm.subfloor} onChange={e => changeSpec(rm, { subfloor: e.target.value as Subfloor })} style={propInput}>
                            <option value="concrete">A concrete or screed floor</option>
                            <option value="timber">A timber floor</option>
                          </select>
                        </PropRow>
                        <PropRow label="Floor supplied by">
                          <select value={rm.supply} onChange={e => updateRoom(rm.id, { supply: e.target.value as 'client' | 'us' })} style={propInput}>
                            <option value="client">The client (we fit only)</option>
                            <option value="us">Us, at an allowance</option>
                          </select>
                        </PropRow>
                        {rm.supply === 'us' && (
                          <>
                            <PropRow label={`Allowance (£/m²) — usual £${t.perM2}`}><TilingAutoInput v={rm.priceM2} set={n => updateRoom(rm.id, { priceM2: n })} auto={t.perM2} step={1} /></PropRow>
                            <PropRow label={`Waste (%) — usual ${wasteOf({ typeId: rm.typeId, layout: rm.layout, wastePct: null })}`}><TilingAutoInput v={rm.wastePct} set={n => updateRoom(rm.id, { wastePct: n })} auto={wasteOf({ typeId: rm.typeId, layout: rm.layout, wastePct: null })} step={1} /></PropRow>
                          </>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 6 }}>
                        <TilingCheck label="Underfloor heating in the floor" on={rm.underfloorHeating} set={b => updateRoom(rm.id, { underfloorHeating: b })} />
                        {canUnderlay && <TilingCheck label={`Underlay (${t.underlayWord})`} on={rm.underlay} set={b => updateRoom(rm.id, { underlay: b })} />}
                      </div>
                      <div style={{ marginTop: 8 }}>
                        <CollapsibleSection title={`Preparing the floor${hasPrep ? ' ✓' : ''}`} borderColor="#bae6fd" defaultOpen={hasPrep}>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
                            <PropRow label="Levelling compound (mm average)"><TilingNumInput v={rm.levelMm} set={n => updateRoom(rm.id, { levelMm: n })} step={1} /></PropRow>
                            <PropRow label="Damp-proof membrane">
                              <select value={rm.damp} onChange={e => updateRoom(rm.id, { damp: e.target.value as DampKind })} style={propInput}>
                                {(Object.keys(DAMP_LABEL) as DampKind[]).map(k => <option key={k} value={k}>{DAMP_LABEL[k]}</option>)}
                              </select>
                            </PropRow>
                          </div>
                          <div style={{ marginTop: 4 }}><TilingCheck label="Plywood overlay screwed down (9mm)" on={rm.overlay} set={b => updateRoom(rm.id, { overlay: b })} /></div>
                          <div style={{ fontSize: 10, color: '#94a3b8', margin: '4px 0 2px' }}>Self-levelling compound is for concrete or screed; on a timber floor use the plywood overlay. A new screed must be dry before wood or vinyl is laid.</div>
                        </CollapsibleSection>
                      </div>
                      <div style={{ marginTop: 6 }}>
                        <CollapsibleSection title={`Door bars and cuts${hasExtras ? ' ✓' : ''}`} borderColor="#bae6fd" defaultOpen={hasExtras}>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
                            <PropRow label="Door bars / thresholds (nr)"><TilingNumInput v={rm.thresholds} set={n => updateRoom(rm.id, { thresholds: Math.round(n) })} /></PropRow>
                            <PropRow label="Cuts round pipes and corners (nr)"><TilingNumInput v={rm.pipeCuts} set={n => updateRoom(rm.id, { pipeCuts: Math.round(n) })} /></PropRow>
                          </div>
                        </CollapsibleSection>
                      </div>
                    </>
                  )}

                  {refinish && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 8, marginTop: 8 }}>
                      <PropRow label="Gaps between the boards">
                        <select value={rm.gaps} onChange={e => updateRoom(rm.id, { gaps: e.target.value as GapFill })} style={propInput}>
                          {(Object.keys(GAP_LABEL) as GapFill[]).map(k => <option key={k} value={k}>{GAP_LABEL[k]}</option>)}
                        </select>
                      </PropRow>
                      <PropRow label="Finish">
                        <select value={rm.finish} onChange={e => updateRoom(rm.id, { finish: e.target.value as FloorFinish })} style={propInput}>
                          {(Object.keys(FINISH_LABEL) as FloorFinish[]).map(k => <option key={k} value={k}>{FINISH_LABEL[k]}</option>)}
                        </select>
                      </PropRow>
                      <PropRow label="Boards to repair or replace (nr)"><TilingNumInput v={rm.repairs} set={n => updateRoom(rm.id, { repairs: Math.round(n) })} /></PropRow>
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8, marginTop: 6 }}>
                    <PropRow label="Situation">
                      <select value={rm.situationId ?? ''} onChange={e => updateRoom(rm.id, { situationId: e.target.value || null })} style={propInput}>
                        <option value="">Same as the job</option>
                        {DEFAULT_FLOORING_SITUATIONS.map(s => <option key={s.id} value={s.id}>{s.label.split(' (')[0]}</option>)}
                      </select>
                    </PropRow>
                  </div>
                </div>
              )
            })}

            {r && rooms.length > 0 && (
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 8, lineHeight: 1.5 }}>
                {rooms.length} room{rooms.length === 1 ? '' : 's'}:{r.totalNewM2 > 0 ? ` ${r.totalNewM2}m² of new floor` : ''}{r.totalNewM2 > 0 && r.totalRefinishM2 > 0 ? ' and' : ''}{r.totalRefinishM2 > 0 ? ` ${r.totalRefinishM2}m² to sand (${r.sanderDays} day${r.sanderDays === 1 ? '' : 's'} of sander hire)` : ''}, about {r.totalHours} hours in all.
              </div>
            )}
          </>
        ),
        side: (
          <>
            <CollapsibleSection title="Job situation" borderColor="#bae6fd">
              <PropRow label="Rooms are">
                <select value={jobSituationId} onChange={e => setJobSituationId(e.target.value)} style={propInput}>
                  {DEFAULT_FLOORING_SITUATIONS.map(s => <option key={s.id} value={s.id}>{s.label}{s.upliftPct ? ` +${s.upliftPct}%` : ''}</option>)}
                </select>
              </PropRow>
              <div style={{ fontSize: 10, color: '#94a3b8', margin: '2px 0 6px' }}>The extra is added to the fitter's hours. A single room can have its own. Taking up the old floor is in Demolition (Strip-Out by Room); skirting and beading are in Skirtings, Architraves & Trim; tiles are Floor Tiling.</div>
            </CollapsibleSection>
            <CollapsibleSection title="Where the figures come from" borderColor="#bae6fd">
              <div style={{ fontSize: 10.5, color: '#64748b', lineHeight: 1.6 }}>
                Every price and time here is a sample to check against your own jobs (typed over in the cost breakdown). The sander and edger are hired at £{RATES.sanderPerDay} a day for about {RATES.sanderM2PerDay}m² a day, shared by every room that is sanded. A labourer carries the boards at {Math.round(HOURS.helperShare * 100)}% of the fitter's hours on a floor of {HOURS.helperFrom} hours or more.
              </div>
            </CollapsibleSection>
          </>
        ),
      })}
    </TilingCalcFrame>
  )
}
