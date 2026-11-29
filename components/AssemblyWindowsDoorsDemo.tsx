'use client'

/**
 * Assembly Calculator — Windows and doors, by opening (Windows & Doors → Windows & Doors Schedule (by opening)).
 * One card per opening: a window, an external door (front, back, French, bi-fold, sliding, garage) or an internal door (single, fire door, double, pocket), with its size, material, glazing, who supplies it (our price, a
 * provisional sum, or the client), and what goes with it: the cill or window board, an internal door's lining, architrave and ironmongery, taking out the old one. Each unit is priced from a sample price for its type and size;
 * the fitter's time follows the type and size, with a labourer to help. The opening in the wall (lintel, cavity closers, reveals) is priced by the wall calculator, not here. The engine is lib/wd-units.ts; the body shared with
 * the tiling calculators is components/TilingCalcFrame.tsx.
 */

import React, { useEffect, useMemo, useState } from 'react'
import { useCalcState } from '@/components/calc-state'
import type { CostedLine } from '@/lib/assembly-calc'
import {
  calculateWindowsDoors, newOpening, unitPrice, mergePlanOpenings, planOpeningSig, currentKind, KINDS, KIND_BY_ID, isInternalDoor, isWindow, kindInScope, DEFAULT_WD_SITUATIONS,
  MATERIAL_LABEL, GLAZING_LABEL, SUPPLY_LABEL, SWING_LABEL, CILL_LABEL,
  WALL_LABEL, FORMED_LABEL, LINTEL_LABEL, LINTELS_FOR, BEAM_SIZES, DEFAULT_BEAM, defaultWork, defaultLintel, withSteel, openingSteel, beamListName,
  type OpeningWork, type OpeningFormed, type WdWall, type LintelKind,
  type WdOpening, type PlanOpening, type WdResult, type WdScope, type OpeningKind, type WdMaterial, type WdGlazing, type WdSupply, type WdSwing, type CillChoice,
} from '@/lib/wd-units'
import { priceWallSteel, cleanWallSteel, type WallSteel } from '@/lib/wall-steel'
import { parseStockLengths } from '@/lib/steel-stock'
import WallSteelModal from '@/components/WallSteelModal'
import WallSteelFields from '@/components/WallSteelFields'
import { SteelSummaryRow, StockBarsFields, NO_STOCK } from '@/components/OpeningSteelPieces'
import CalcSummaryCard from '@/components/CalcSummaryCard'
import { describeWd, describeWdShort, pricedWd, type WdDescriptionInput } from '@/lib/wd-description'
import { pricedWallSteel } from '@/lib/structural-openings-description'
import { suggestWindowsDoorsLabour } from '@/lib/flat-roof-labour'
import type { BOLabourTrade } from '@/lib/back-office-types'
import { propInput, PropRow, CollapsibleSection } from '@/components/assembly-ui'
import LocationInput from '@/components/LocationInput'
import TilingCalcFrame, { TilingNumInput, TilingAutoInput, TilingCheck, tilingSmall } from '@/components/TilingCalcFrame'

interface Props {
  onClose?: () => void
  onSave?: (result: { name: string; qty: number; location: string; description: string; detail?: string; lines: CostedLine[] }) => void
  labourTrades?: BOLabourTrade[]
  /** the doors and windows placed on the Take-off drawing: they are added here, and follow the drawing until typed over */
  planOpenings?: PlanOpening[]
  /** which calculator it is: the windows one (windows only), the doors one (every door), or the older one with both, kept for quotes already saved */
  scope?: WdScope
}

const uid = () => Math.random().toString(36).slice(2, 9)
const GROUPS = ['Windows', 'External doors', 'Internal doors'] as const
const SCOPE_ID: Record<WdScope, string> = { all: 'AssemblyWindowsDoorsDemo', windows: 'AssemblyWindowsDemo', doors: 'AssemblyDoorsDemo' }
const SCOPE_NAME: Record<WdScope, string> = { all: 'Windows and doors', windows: 'Windows', doors: 'Doors' }
const MATERIALS = Object.keys(MATERIAL_LABEL) as WdMaterial[]
const GLAZINGS = Object.keys(GLAZING_LABEL) as WdGlazing[]
const SUPPLIES = Object.keys(SUPPLY_LABEL) as WdSupply[]
const SWINGS = Object.keys(SWING_LABEL) as WdSwing[]
const CILLS = Object.keys(CILL_LABEL) as CillChoice[]

/** The next reference for a kind of opening: W1, W2 for windows, D1, D2 for external doors, ID1, ID2 for internal doors. */
function nextRef(openings: WdOpening[], kind: OpeningKind): string {
  const prefix = isWindow(kind) ? 'W' : isInternalDoor(kind) ? 'ID' : 'D'
  const used = openings.filter(o => (isWindow(o.kind) ? 'W' : isInternalDoor(o.kind) ? 'ID' : 'D') === prefix).length
  return `${prefix}${used + 1}`
}

/** The opening in the wall for one opening: not priced here (the wall calculator, or it is already there), formed as a new wall is built, or cut in an existing wall; and what goes over the top. */
function WorkSection({ o, update, steelCost }: { o: WdOpening; update: (id: string, patch: Partial<WdOpening>) => void; /** what the steel over this opening comes to */ steelCost: number }) {
  const w = o.work
  const [steelOpen, setSteelOpen] = useState(false)
  // the steel set up over it, in words, with its weight
  let steelSum: { words: string; steelKg: number; beamLabel: string } | undefined
  if (w?.lintel === 'steel-beam' && w.steel && o.widthMm > 0 && o.heightMm > 0 && w.thicknessMm > 0) {
    try { steelSum = priceWallSteel([{ id: o.id, ref: o.ref, widthMm: o.widthMm, heightMm: o.heightMm, steel: w.steel as WallSteel }], w.thicknessMm).byOpening[o.id] } catch { steelSum = undefined }
  }
  const setWork = (patch: Partial<OpeningWork>) => w && update(o.id, { work: { ...w, ...patch } })
  const chooseFormed = (v: string) => {
    if (v === 'none') { update(o.id, { work: undefined }); return }
    const formed = v as OpeningFormed
    update(o.id, { work: w ? { ...w, formed, loadBearing: formed === 'cut-existing' && w.wall !== 'stud', engineer: formed === 'cut-existing' && w.wall !== 'stud' } : defaultWork(o.kind, o.widthMm, formed, !!o.wallLintel) })
  }
  const chooseWall = (wall: WdWall) => {
    if (!w) return
    const lintels = LINTELS_FOR[wall]
    const lintel: LintelKind = lintels.includes(w.lintel) ? w.lintel : defaultLintel(wall, o.widthMm)
    const cut = w.formed === 'cut-existing'
    const next: OpeningWork = { ...w, wall, lintel, thicknessMm: wall === 'solid' ? 215 : wall === 'block' ? 100 : wall === 'stud' ? 100 : 300, closers: wall === 'cavity' && lintel !== 'by-wall', loadBearing: cut && wall !== 'stud', engineer: cut && wall !== 'stud' }
    update(o.id, { work: lintel !== w.lintel ? withSteel(next) : next })
  }
  const masonry = !!w && w.wall !== 'stud'
  return (
    <div style={{ marginTop: 8, borderTop: '1px dashed #e2e8f0', paddingTop: 8 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 8 }}>
        <PropRow label="The opening in the wall">
          <select value={w ? w.formed : 'none'} onChange={e => chooseFormed(e.target.value)} style={propInput}>
            <option value="none">Not priced here (the wall calculator, or already there)</option>
            {(Object.keys(FORMED_LABEL) as OpeningFormed[]).map(f => <option key={f} value={f}>{FORMED_LABEL[f]}</option>)}
          </select>
        </PropRow>
        {w && (
          <PropRow label="What kind of wall">
            <select value={w.wall} onChange={e => chooseWall(e.target.value as WdWall)} style={propInput}>
              {(Object.keys(WALL_LABEL) as WdWall[]).map(k => <option key={k} value={k}>{WALL_LABEL[k]}</option>)}
            </select>
          </PropRow>
        )}
        {w && (w.wall === 'solid' || w.wall === 'block') && (
          <PropRow label="Wall thickness (mm)"><TilingNumInput v={w.thicknessMm} set={n => setWork({ thicknessMm: Math.max(1, n) })} step={5} /></PropRow>
        )}
        {w && (
          <PropRow label="What goes over the top">
            <select data-lintel value={w.lintel} onChange={e => (e.target.value === 'by-wall' ? setWork({ lintel: 'by-wall', closers: false }) : update(o.id, { work: withSteel({ ...w, lintel: e.target.value as LintelKind }) }))} style={propInput}>
              {LINTELS_FOR[w.wall].map(l => <option key={l} value={l}>{LINTEL_LABEL[l]}</option>)}
            </select>
          </PropRow>
        )}
        {w && w.lintel === 'steel-beam' && !w.steel && (
          <PropRow label="Beam section (the designer's)">
            <select value={w.beamSize || DEFAULT_BEAM} onChange={e => setWork({ beamSize: e.target.value })} style={propInput}>
              {BEAM_SIZES.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </PropRow>
        )}
      </div>
      {w && w.lintel === 'steel-beam' && !w.steel && (
        <button type="button" data-use-steel onClick={() => setWork({ steel: openingSteel(w.formed, beamListName(w.beamSize || DEFAULT_BEAM)) })} title="Any number of beams, columns, box section posts and timber, with plates, processes and connections, priced the way the steel calculator prices them" style={{ marginTop: 6, ...tilingSmall, cursor: 'pointer' }}>Use the steel calculator&apos;s options</button>
      )}
      {w && w.lintel === 'steel-beam' && !!w.steel && (
        <div style={{ marginTop: 8 }}>
          <SteelSummaryRow words={steelSum?.words ?? ''} kg={steelSum?.steelKg} cost={steelCost || undefined} onOpen={() => setSteelOpen(true)} />
          {steelOpen && (
            <WallSteelModal title={`Steel over ${o.ref || 'the opening'} (${(o.widthMm / 1000).toFixed(2)} × ${(o.heightMm / 1000).toFixed(2)}m)`} subtitle="Beams, columns, box section posts and timber, priced the way the Steel Beams, Columns & Posts calculator prices them." cost={steelCost} onClose={() => setSteelOpen(false)}>
              <WallSteelFields steel={cleanWallSteel(w.steel)} onChange={s => setWork({ steel: s })} widthMm={o.widthMm} heightMm={o.heightMm} wallMm={w.thicknessMm} newFinish={w.formed === 'cut-existing' ? 'cased' : undefined} summary={steelSum ? { beamLabel: steelSum.beamLabel, steelKg: steelSum.steelKg } : undefined}
                intro={<><b>The steel over this opening.</b> Add the beams, columns, box section posts or timber it needs; each is priced the way the Steel Beams, Columns &amp; Posts calculator prices it, with its padstones, pads, fire protection and labour. The sections are the designer&apos;s: these are samples to price from.</>} />
            </WallSteelModal>
          )}
        </div>
      )}
      {w && o.wallLintel && w.lintel !== 'by-wall' && w.formed === 'new-wall' && (
        <div style={{ marginTop: 6, padding: '6px 8px', background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 6, fontSize: 11, color: '#92400e', lineHeight: 1.4 }}>
          The wall this is drawn on already prices a lintel over it. To avoid paying twice, choose <b>Already priced in the wall&apos;s calculator</b> for what goes over the top.
          <button type="button" onClick={() => setWork({ lintel: 'by-wall', closers: false })} style={{ marginLeft: 8, padding: '2px 8px', fontSize: 11, cursor: 'pointer' }}>Do that</button>
        </div>
      )}
      {w && (
        <div style={{ marginTop: 4 }}>
          {w.wall === 'cavity' && <TilingCheck label="Cavity closers down both jambs (and a tray over a separate lintel)" on={w.closers} set={b => setWork({ closers: b })} />}
          {w.formed === 'cut-existing' && masonry && <TilingCheck label="It is a load-bearing wall (needles and props)" on={w.loadBearing} set={b => setWork({ loadBearing: b, engineer: b })} />}
          {w.formed === 'cut-existing' && masonry && w.loadBearing && <TilingCheck label="Include the structural engineer's calculations" on={w.engineer} set={b => setWork({ engineer: b })} />}
          <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2, lineHeight: 1.4 }}>
            {w.formed === 'new-wall'
              ? (w.lintel === 'by-wall'
                ? 'Priced here whether we supply the unit or only fit it: the bricklayer\'s time to form the opening. The lintel is left to the wall\'s own calculator, so it is not paid for twice.'
                : 'Priced here whether we supply the unit or only fit it: the lintel or beam, cavity closers and tray, and the bricklayer\'s time to form the opening. If the wall has its own calculator it prices these too: count them in one place only, or choose "Already priced in the wall\'s calculator" above.')
              : 'Priced here: cutting the opening, the lintel or beam and its padstones, needles and props, rubble away, the jambs made good and the engineer. Plastering and decorating the reveals are not.'}
          </div>
        </div>
      )}
    </div>
  )
}

export default function AssemblyWindowsDoorsDemo({ onClose, onSave, labourTrades = [], planOpenings: allPlanOpenings, scope = 'all' }: Props) {
  const ID = SCOPE_ID[scope]
  // only the openings that belong to this calculator are fed to it from the plan: a window to the windows one, any door (bi-fold included) to the doors one
  const planOpenings = allPlanOpenings ? allPlanOpenings.filter(p => kindInScope(p.kind, scope)) : undefined
  const scopeKinds = KINDS.filter(k => kindInScope(k.id, scope))
  const groupLabel = (g: (typeof GROUPS)[number]) => g
  const groups = GROUPS.filter(g => scopeKinds.some(k => k.group === g))
  // The job starts with no openings: you add the ones the job has
  const [openings, setOpenings] = useCalcState<WdOpening[]>(ID, 'openings', [])
  const [addKind, setAddKind] = useCalcState<OpeningKind>(ID, 'addKind', scope === 'doors' ? 'door-front' : 'win-casement')
  const [jobSituationId, setJobSituationId] = useCalcState(ID, 'jobSituationId', 'ground')
  const [stockState, setStockState] = useCalcState(ID, 'steelStock', NO_STOCK)

  // the openings drawn on the plan: added here, kept in step with the drawing (one typed over stays as typed until the drawing's opening changes)
  const planKey = planOpenings ? planOpenings.map(planOpeningSig).join(';') + '#' + planOpenings.map(p => p.id).join(',') : null
  useEffect(() => {
    if (planOpenings) setOpenings(p => mergePlanOpenings(p, planOpenings))
  }, [planKey]) // eslint-disable-line react-hooks/exhaustive-deps

  function addOpening() {
    setOpenings(p => [...p, newOpening('op-' + uid(), nextRef(p, addKind), addKind)])
  }
  function update(id: string, patch: Partial<WdOpening>) { setOpenings(p => p.map(o => (o.id === id ? { ...o, ...patch } : o))) }
  /** a different kind of opening: its standard size, material and trims (what was typed in the old one's fields is dropped, but the reference, room and number stay) */
  function changeKind(o: WdOpening, kind: OpeningKind) {
    const fresh = newOpening(o.id, nextRef(openings.filter(x => x.id !== o.id), kind), kind, o.location)
    setOpenings(p => p.map(x => (x.id === o.id ? { ...fresh, qty: o.qty, supply: o.supply, pcEach: o.pcEach, removeOld: o.removeOld, planId: o.planId, fromPlan: o.fromPlan, ...(o.work ? { work: o.work } : {}), ...(isInternalDoor(kind) && o.ironmongerySupply ? { ironmongerySupply: o.ironmongerySupply } : {}), ...(isInternalDoor(kind) && kind !== 'door-int-pocket' && o.existingFrame ? { existingFrame: true, lining: false } : {}) } : x)))
  }

  const result = useMemo((): { ok: true; r: WdResult } | { ok: false; error: string } => {
    const stock = stockState.on ? { barsMm: parseStockLengths(stockState.bars), offcutPct: stockState.offcutPct } : undefined
    try { return { ok: true, r: calculateWindowsDoors({ openings, jobSituationId, situations: DEFAULT_WD_SITUATIONS, rates: {}, stock }) } }
    catch (e: any) { return { ok: false, error: e.message as string } }
  }, [openings, jobSituationId, stockState])
  const r = result.ok ? result.r : null

  const count = (g: 'Windows' | 'External doors' | 'Internal doors') => openings.filter(o => KIND_BY_ID[o.kind]?.group === g).reduce((s, o) => s + (o.qty || 0), 0)
  // the words are written from what is in the schedule: each opening that made a line, with what it is and what goes with it
  const enginePartsOf = (id: string) => r?.openings.find(x => x.openingId === id)?.parts ?? []
  const wordsFrom = (listed: WdOpening[], partsOf: (id: string) => string[], unitOff: ReadonlySet<string>, unsealed: ReadonlySet<string>, unsupplied: ReadonlySet<string> = new Set()): WdDescriptionInput => {
    const worded = listed.map(o => ({ o, parts: partsOf(o.id) })).filter(x => x.parts.length > 0 || unitOff.has(x.o.id))
    return {
      openings: worded.filter(x => x.parts.length > 0).map(({ o, parts }) => ({ ref: o.ref, location: o.location, parts })),
      units: worded.map(({ o }) => ({
        kind: currentKind(o.kind) as OpeningKind, qty: o.qty, client: o.supply === 'client', lining: o.lining, architrave: o.architrave, ironmongery: o.ironmongery,
        clientFurniture: o.ironmongerySupply === 'client', existingFrame: o.existingFrame, work: o.work?.formed, ...(unitOff.has(o.id) ? { unitOff: true } : {}), ...(unsealed.has(o.id) ? { unsealed: true } : {}), ...(unsupplied.has(o.id) ? { supplyOff: true } : {}),
      })),
      anyProvisional: listed.some(o => o.supply === 'pc' && !unitOff.has(o.id) && !unsupplied.has(o.id)), scope,
    }
  }
  const descInput: WdDescriptionInput | null = r ? wordsFrom(openings, enginePartsOf, new Set(), new Set()) : null
  /** the words with the unticked cost lines left out: what is not in the price is not promised */
  const describe = (off: ReadonlySet<string>, work: { labourPriced: boolean }) => {
    const ids = (r?.lines ?? []).map(l => l.id)
    // with labour priced, an unticked material is only its supply (rubble, skips, galvanising and offcuts stay not included)
    const supply = new Set(work.labourPriced ? (r?.lines ?? []).filter(l => l.category === 'materials' && off.has(l.id) && !/^(st-)?(rubble|waste|pad-spoil|galv)(?=[-|])|^offcut/.test(l.id)).map(l => l.id) : [])
    const p = pricedWd(openings, ids, off, {
      parts: o => calculateWindowsDoors({ openings: [o], jobSituationId, situations: DEFAULT_WD_SITUATIONS, rates: {} }).openings[0]?.parts ?? [],
      steel: (spec, openingId, gone) => pricedWallSteel(cleanWallSteel(spec), openingId, ids, gone),
    }, supply)
    const d: WdDescriptionInput = { ...wordsFrom(p.views, id => p.parts[id] ?? enginePartsOf(id), p.unitOff, p.unsealed, p.unsupplied), notIncluded: p.notIncluded, engineerOff: p.engineerOff, supply: p.supply }
    return { short: describeWdShort(d), full: describeWd(d) }
  }

  return (
    <TilingCalcFrame
      id={ID} defaultName={SCOPE_NAME[scope]} subject={SCOPE_NAME[scope].toLowerCase()} lines={r?.lines ?? []} labourTasks={r?.labour ?? []} suggestLabour={suggestWindowsDoorsLabour as (t: any[]) => any}
      error={result.ok ? null : result.error} warnings={r?.warnings ?? []}
      descShort={descInput ? describeWdShort(descInput) : ''} descFull={descInput ? describeWd(descInput) : ''}
      describe={descInput ? describe : undefined}
      hasResult={!!r} onClose={onClose} onSave={onSave} labourTrades={labourTrades}
    >
      {({ roomCost, partCost, totals }) => ({
        main: (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4 }}>Openings</span>
              <select value={addKind} onChange={e => setAddKind(e.target.value as OpeningKind)} style={{ ...tilingSmall, minWidth: 190 }}>
                {groups.map(g => (
                  <optgroup key={g} label={groupLabel(g)}>
                    {scopeKinds.filter(k => k.group === g).map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
                  </optgroup>
                ))}
              </select>
              <button type="button" onClick={addOpening} style={{ background: '#0369a1', color: '#fff', border: 'none', borderRadius: 5, fontSize: 12, fontWeight: 600, padding: '4px 12px', cursor: 'pointer' }}>+ Add opening</button>
            </div>

            {openings.length === 0 && (
              <div style={{ fontSize: 12, color: '#64748b', background: '#fff', border: '1px dashed #bae6fd', borderRadius: 6, padding: '14px 12px', marginBottom: 10 }}>
                No openings yet. Pick a kind of {scope === 'windows' ? 'window' : scope === 'doors' ? 'door' : 'window or door'} above and press <strong>+ Add opening</strong>, then set its size, material and who supplies it.
              </div>
            )}

            {openings.map(o => {
              const k = KIND_BY_ID[o.kind]
              const internal = isInternalDoor(o.kind), win = isWindow(o.kind)
              const each = unitPrice(o)
              return (
                <div key={o.id} style={{ background: '#fff', border: '1px solid #bae6fd', borderRadius: 8, padding: 10, marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                    <input value={o.ref} onChange={e => update(o.id, { ref: e.target.value })} title="Reference on the schedule" style={{ fontWeight: 700, fontSize: 13, width: 52, border: '1px solid transparent', borderBottom: '1px solid #e2e8f0', outline: 'none', background: 'transparent' }} />
                    <LocationInput value={o.location} onChange={v => update(o.id, { location: v })} placeholder="Room / wall" title="Which room this door or window is in: pick from the list or type it" style={{ fontSize: 12, width: 150, border: '1px solid #e2e8f0', borderRadius: 4, padding: '3px 6px' }} />
                    <select value={o.kind} onChange={e => changeKind(o, e.target.value as OpeningKind)} style={{ ...tilingSmall, minWidth: 170 }}>
                      {groups.map(g => (
                        <optgroup key={g} label={groupLabel(g)}>
                          {scopeKinds.filter(x => x.group === g).map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
                        </optgroup>
                      ))}
                    </select>
                    <span style={{ flex: 1 }} />
                    <span style={{ fontSize: 11, color: '#64748b' }}>{o.supply === 'client' ? 'client supplies' : `£${each.toFixed(0)} each`}</span>
                    <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: '#475569', minWidth: 70, textAlign: 'right' }}>{roomCost(o.id) > 0 ? `£${roomCost(o.id).toFixed(2)}` : ''}</span>
                    <button type="button" onClick={() => setOpenings(p => p.filter(x => x.id !== o.id))} title="Remove this opening" style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}>×</button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8 }}>
                    <PropRow label="Width (mm)"><TilingNumInput v={o.widthMm} set={n => update(o.id, { widthMm: n })} step={10} /></PropRow>
                    <PropRow label="Height (mm)"><TilingNumInput v={o.heightMm} set={n => update(o.id, { heightMm: n })} step={10} /></PropRow>
                    <PropRow label="Number of these"><TilingNumInput v={o.qty} set={n => update(o.id, { qty: Math.max(1, Math.round(n)) })} min={1} /></PropRow>
                    {!internal && (
                      <PropRow label="Material">
                        <select value={o.material} onChange={e => update(o.id, { material: e.target.value as WdMaterial })} style={propInput}>
                          {MATERIALS.map(m => <option key={m} value={m}>{MATERIAL_LABEL[m]}</option>)}
                        </select>
                      </PropRow>
                    )}
                    {!internal && (
                      <PropRow label="Glazing">
                        <select value={o.glazing} onChange={e => update(o.id, { glazing: e.target.value as WdGlazing })} style={propInput}>
                          {GLAZINGS.map(g => <option key={g} value={g}>{GLAZING_LABEL[g]}</option>)}
                        </select>
                      </PropRow>
                    )}
                    <PropRow label="Supplied by">
                      <select value={o.supply} onChange={e => update(o.id, { supply: e.target.value as WdSupply })} style={propInput}>
                        {SUPPLIES.map(s => <option key={s} value={s}>{SUPPLY_LABEL[s]}</option>)}
                      </select>
                    </PropRow>
                    {o.supply === 'pc' && <PropRow label="PC sum each (£) — blank = sample"><TilingAutoInput v={o.pcEach} set={n => update(o.id, { pcEach: n })} auto={each} step={10} /></PropRow>}
                    {k.swings && (
                      <PropRow label="Opens">
                        <select value={o.swing} onChange={e => update(o.id, { swing: e.target.value as WdSwing })} style={propInput}>
                          {SWINGS.map(s => <option key={s} value={s}>{SWING_LABEL[s]}</option>)}
                        </select>
                      </PropRow>
                    )}
                    {win && (
                      <PropRow label="Cill and board">
                        <select value={o.cill} onChange={e => update(o.id, { cill: e.target.value as CillChoice })} style={propInput}>
                          {CILLS.map(c => <option key={c} value={c}>{CILL_LABEL[c]}</option>)}
                        </select>
                      </PropRow>
                    )}
                  </div>
                  <WorkSection o={o} update={update} steelCost={+partCost(o.id, k => k.startsWith('st-')).toFixed(2)} />
                  <div style={{ marginTop: 6, borderTop: '1px dashed #e2e8f0', paddingTop: 6 }}>
                    {!internal && <TilingCheck label="Coloured (not white)" on={o.coloured} set={b => update(o.id, { coloured: b })} />}
                    {internal && o.kind !== 'door-int-pocket' && <TilingCheck label="Fit to a frame already in the wall (the door is trimmed to fit it)" on={!!o.existingFrame} set={b => update(o.id, { existingFrame: b, lining: !b })} />}
                    {internal && o.kind !== 'door-int-pocket' && !o.existingFrame && <TilingCheck label="Lining" on={o.lining} set={b => update(o.id, { lining: b })} />}
                    {internal && <TilingCheck label="Architrave" on={o.architrave} set={b => update(o.id, { architrave: b })} />}
                    {internal && <TilingCheck label="Ironmongery (door furniture: handles, hinges, latch)" on={o.ironmongery} set={b => update(o.id, { ironmongery: b })} />}
                    {internal && o.ironmongery && <TilingCheck label="The client supplies the door furniture (we fit it only)" on={o.ironmongerySupply === 'client'} set={b => update(o.id, { ironmongerySupply: b ? 'client' : 'we' })} />}
                    {o.removeOld && (
                      <>
                        <TilingCheck label="Take out the old one" on={o.removeOld} set={b => update(o.id, { removeOld: b })} />
                        <div style={{ fontSize: 10.5, color: '#b45309', marginTop: 2, lineHeight: 1.4 }}>
                          Taking out old windows and doors is now priced in Demolition, Strip-Out by Room. This tick is kept only so a quote priced before keeps its figure: untick it once the removal is priced there.
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )
            })}

            {openings.some(o => o.work?.lintel === 'steel-beam' && !!o.work.steel) && <StockBarsFields stock={stockState} onChange={setStockState} cutting={r?.cutting ?? []} />}

            {r && openings.length > 0 && (
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 8, lineHeight: 1.5 }}>
                {openings.length} line{openings.length === 1 ? '' : 's'}, {r.totalUnits} unit{r.totalUnits === 1 ? '' : 's'} ({count('Windows')} window{count('Windows') === 1 ? '' : 's'}, {count('External doors')} external door{count('External doors') === 1 ? '' : 's'}, {count('Internal doors')} internal door{count('Internal doors') === 1 ? '' : 's'}), {r.totalAreaM2}m² of openings, about {r.totalFitterHours} fitter hours.
              </div>
            )}
          </>
        ),
        side: (
          <>
            {openings.length > 0 && <CalcSummaryCard id={ID} totals={totals} />}
          <CollapsibleSection title="Job situation" borderColor="#bae6fd">
            <PropRow label="Access">
              <select value={jobSituationId} onChange={e => setJobSituationId(e.target.value)} style={propInput}>
                {DEFAULT_WD_SITUATIONS.map(s => <option key={s.id} value={s.id}>{s.label}{s.upliftPct ? ` +${s.upliftPct}%` : ''}</option>)}
              </select>
            </PropRow>
            <div style={{ fontSize: 10, color: '#94a3b8', margin: '2px 0 6px' }}>The extra is added to the fitting hours. Unless an opening says it is formed or cut here, its lintel, cavity closers and reveals are priced with the wall, not here.</div>
          </CollapsibleSection>
          </>
        ),
      })}
    </TilingCalcFrame>
  )
}
