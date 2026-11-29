'use client'

// The Roof cutting list screen itself: the sizes measured on site, and the cutting list, framing plan and timber order worked out from them as you type.
// It keeps nothing: the form is handed in and changes are handed back, so the job window and the subcontractor portal can both use it.
// Rules: lib/roof-cut-form.ts (the form), lib/roof-cutting-list.ts (the maths), lib/roof-cutting-list-html.ts (the plan and the print-out). No prices.

import React, { useMemo } from 'react'
import { type RoofCutForm, formMissing, isHipType, toEngineInput, toHipInput } from '@/lib/roof-cut-form'
import { gableCuttingList, type GableCutList } from '@/lib/roof-cutting-list'
import { hipCuttingList } from '@/lib/roof-cutting-hip'
import { framingPlanSvg, hipMeasureSvg, hipOtherEnd, hipPlanSvg, memberSvg, orderLine, metres, rafterSvg, roofTypeSvg, rafterPictureTitle, ROOF_TYPES, type SheetInput } from '@/lib/roof-cutting-list-html'

/** a worked-out roof of either kind: what the sheet's heading needs, the list, and its framing plan as a picture */
export interface CutResult { input: SheetInput; list: GableCutList; plan: string }

/** the list for this form, or why there is none yet */
export function workOut(form: RoofCutForm): { result?: CutResult; missing?: string[]; error?: string } {
  const missing = formMissing(form)
  if (missing.length) return { missing }
  try {
    if (isHipType(form.roofType)) { const input = toHipInput(form); const list = hipCuttingList(input); return { result: { input, list, plan: hipPlanSvg(input, list, hipOtherEnd(form.roofType)) } } }
    const input = toEngineInput(form); const list = gableCuttingList(input)
    return { result: { input, list, plan: framingPlanSvg(input, list) } }
  }
  catch (e) { return { error: e instanceof Error ? e.message : 'These sizes do not make a roof.' } }
}

const box: React.CSSProperties = { border: '1px solid var(--border)', borderRadius: 8, padding: '12px 14px', marginBottom: 12, background: 'var(--cream)' }
const h: React.CSSProperties = { fontSize: 13, fontWeight: 700, margin: '0 0 8px', color: 'var(--ink)' }
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '8px 12px' }
const lab: React.CSSProperties = { display: 'block', fontSize: 11.5, color: 'var(--muted)', marginBottom: 3 }
const inp: React.CSSProperties = { width: '100%', padding: '8px 9px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 16, background: '#fff', color: '#111827', boxSizing: 'border-box' }
const hint: React.CSSProperties = { fontSize: 11.5, color: 'var(--muted)', margin: '6px 0 0' }
const th: React.CSSProperties = { textAlign: 'left', padding: '6px 8px', fontSize: 11, color: 'var(--muted)', borderBottom: '2px solid var(--border)', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '6px 8px', fontSize: 13, borderBottom: '1px solid var(--border)', verticalAlign: 'top' }
const tdn: React.CSSProperties = { ...td, textAlign: 'right', whiteSpace: 'nowrap' }

function Num({ label, value, onChange, unit = 'mm', blank }: { label: string; value: number; onChange: (n: number) => void; unit?: string; blank?: string }) {
  return (
    <div>
      <label style={lab}>{label}{unit ? ` (${unit})` : ''}</label>
      <input style={inp} type="number" inputMode="decimal" min={0} value={value > 0 ? value : ''} placeholder={blank ?? ''} onChange={e => { const n = parseFloat(e.target.value); onChange(Number.isFinite(n) && n > 0 ? n : 0) }} />
    </div>
  )
}

function Choice<T extends string | number>({ value, options, onChange }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
      {options.map(o => (
        <button key={String(o.v)} type="button" onClick={() => onChange(o.v)} aria-pressed={value === o.v}
          style={{ padding: '8px 12px', borderRadius: 6, fontSize: 13, cursor: 'pointer', border: value === o.v ? '2px solid var(--accent-dark)' : '1px solid var(--border)', background: value === o.v ? '#eef6e2' : '#fff', color: '#111827', fontWeight: value === o.v ? 700 : 400 }}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export default function RoofCutListEditor({ form, onChange, readOnly }: { form: RoofCutForm; onChange: (f: RoofCutForm) => void; readOnly?: boolean }) {
  const set = <K extends keyof RoofCutForm>(k: K, v: RoofCutForm[K]) => { if (!readOnly) onChange({ ...form, [k]: v }) }
  const out = useMemo(() => workOut(form), [form])
  const two = form.sides === 2
  const byHeight = form.setBy === 'height'
  const res = out.result

  const typeCards = (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
      {ROOF_TYPES.map(t => {
        const on = form.picked && form.roofType === t.id
        return (
          <button key={t.id} type="button" disabled={!t.built || readOnly} aria-pressed={on}
            onClick={() => { if (!readOnly) onChange({ ...form, picked: true, roofType: t.id, sides: t.sides }) }}
            style={{ textAlign: 'center', padding: '10px 8px', borderRadius: 8, cursor: t.built ? 'pointer' : 'default', border: on ? '2px solid var(--accent-dark)' : '1px solid var(--border)', background: on ? '#eef6e2' : '#fff', color: '#111827', opacity: t.built ? 1 : 0.55 }}>
            <span dangerouslySetInnerHTML={{ __html: roofTypeSvg(t.id) }} />
            <span style={{ display: 'block', fontSize: 13, fontWeight: 700, marginTop: 4 }}>{t.name}</span>
            <span style={{ display: 'block', fontSize: 11.5, color: 'var(--muted)' }}>{t.built ? t.note : 'Not built yet'}</span>
          </button>
        )
      })}
    </div>
  )
  if (!form.picked) return (
    <div style={box}>
      <p style={h}>What kind of roof is it?</p>
      <p style={{ ...hint, margin: '0 0 10px' }}>Pick the roof first. You are then shown a picture of it and exactly what to measure.</p>
      {typeCards}
    </div>
  )
  const typeName = ROOF_TYPES.find(t => t.id === form.roofType)?.name ?? 'Roof'
  const first = res?.list.members.find(m => m.name.startsWith('Common rafter'))
  const hipped = isHipType(form.roofType)
  const picTitle = res ? rafterPictureTitle(res.list) : null

  return (
    <div>
      <fieldset disabled={readOnly} style={{ border: 'none', padding: 0, margin: 0, minWidth: 0 }}>
        <div style={box}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
            <span dangerouslySetInnerHTML={{ __html: roofTypeSvg(form.roofType) }} />
            <div>
              <p style={{ ...h, margin: 0, fontSize: 15 }}>{typeName}</p>
              <button type="button" onClick={() => set('picked', false)} style={{ background: 'none', border: 'none', padding: 0, color: 'var(--accent-dark)', fontSize: 13, cursor: 'pointer', textDecoration: 'underline' }}>Change the kind of roof</button>
            </div>
          </div>
          <p style={h}>How is the roof set?</p>
          <Choice value={form.setBy} onChange={v => set('setBy', v)} options={[{ v: 'height', label: 'The ridge is in: I measured its height' }, { v: 'pitch', label: 'I know the pitch' }]} />
          <div style={grid}>
            <Num label={!hipped ? 'Length along the ridge' : form.roofType === 'hip' ? 'Length, outside of end plate to outside of end plate' : form.roofType === 'hip-wall' ? 'Length, outside of the hipped end plate to the wall' : 'Length, outside of the hipped end plate to the gable rafter'} value={form.lengthMm} onChange={n => set('lengthMm', n)} />
            {byHeight ? (
              <Num label="B: top of ridge above top of wall plate" value={form.ridgeHeightMm} onChange={n => set('ridgeHeightMm', n)} />
            ) : (
              <Num label="Pitch" unit="degrees" value={form.pitchDeg} onChange={n => set('pitchDeg', n)} />
            )}
          </div>
        </div>

        <div style={box}>
          <p style={h}>What to measure, from the wall plates</p>
          {hipped && <div style={{ overflowX: 'auto', marginBottom: 8 }} dangerouslySetInnerHTML={{ __html: hipMeasureSvg(hipOtherEnd(form.roofType)) }} />}
          <div style={{ overflowX: 'auto', marginBottom: 8 }} dangerouslySetInnerHTML={{ __html: rafterSvg({ mode: 'measure', pitchDeg: byHeight ? (res?.list.pitch1Deg ?? 35) : (form.pitchDeg || 35), overhang: form.overhangMm > 0, byHeight }) }} />
          {byHeight ? (
            <>
              <div style={grid}>
                <Num label={hipped ? 'A: outside of side plate to centre of ridge' : 'A: side 1, outside of plate to centre of ridge, end A'} value={form.run1A} onChange={n => set('run1A', n)} />
                {!hipped && <Num label="A: side 1, the same at end B" value={form.run1B} onChange={n => set('run1B', n)} blank="same as end A" />}
                {two && !hipped && <Num label="A: side 2, outside of plate to centre of ridge, end A" value={form.run2A} onChange={n => set('run2A', n)} blank="same as side 1" />}
                {two && !hipped && <Num label="A: side 2, the same at end B" value={form.run2B} onChange={n => set('run2B', n)} blank="same as end A" />}
                {hipped && <Num label="E: outside of end plate to end of ridge, end A" value={form.endRunA} onChange={n => set('endRunA', n)} blank="same pitch as the sides" />}
                {form.roofType === 'hip' && <Num label="E: the same at end B" value={form.endRunB} onChange={n => set('endRunB', n)} blank="same pitch as the sides" />}
              </div>
              {hipped && <p style={hint}>A hipped roof is worked out with the ridge midway between the side plates and the plates parallel. Leave E empty for the usual hip, the same pitch all round. If the ridge is already in, measure E: the hipped end is then given its own pitch.</p>}
              <p style={{ ...hint, display: hipped ? 'none' : undefined }}>Measure level, at both ends. If the two ends differ the plate is not parallel with the ridge, and each rafter is given its own length.{two ? ' Leave side 2 empty when the ridge is midway between the plates.' : ''}</p>
            </>
          ) : (
            <>
              <div style={grid}>
                <Num label={two ? 'Span, outside of plate to outside of plate (twice A), end A' : 'A: outside of plate to centre of ridge, end A'} value={form.spanA} onChange={n => set('spanA', n)} />
                {!hipped && <Num label="The same at end B" value={form.spanB} onChange={n => set('spanB', n)} blank="same as end A" />}
                {hipped && <Num label="E: outside of end plate to end of ridge, end A" value={form.endRunA} onChange={n => set('endRunA', n)} blank="same pitch as the sides" />}
                {form.roofType === 'hip' && <Num label="E: the same at end B" value={form.endRunB} onChange={n => set('endRunB', n)} blank="same pitch as the sides" />}
              </div>
              <p style={hint}>{two ? 'The ridge is taken as midway between the plates. ' : ''}The height of the ridge is worked out for you below.</p>
            </>
          )}
        </div>

        <div style={box}>
          <p style={h}>Timber</p>
          <div style={grid}>
            <Num label="Rafter thickness" value={form.rafterW} onChange={n => set('rafterW', n)} />
            <Num label="Rafter depth" value={form.rafterD} onChange={n => set('rafterD', n)} />
            {hipped && <Num label="Hip rafter thickness" value={form.hipW} onChange={n => set('hipW', n)} />}
            {hipped && <Num label="Hip rafter depth" value={form.hipD} onChange={n => set('hipD', n)} />}
            <Num label="Rafter centres" value={form.centresMm} onChange={n => set('centresMm', n)} />
            <Num label="C: overhang past the plate (level)" value={form.overhangMm} onChange={n => set('overhangMm', n)} blank="none" />
            <Num label="Ridge board thickness" value={form.ridgeThicknessMm} onChange={n => set('ridgeThicknessMm', n)} />
            <Num label="Wall plate width" value={form.plateWidthMm} onChange={n => set('plateWidthMm', n)} />
            <Num label="Birdsmouth seat" value={form.seatMm} onChange={n => set('seatMm', n)} blank="worked out" />
            <Num label="Extra on each piece for trimming" value={form.trimMm} onChange={n => set('trimMm', n)} blank="none" />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 20px', marginTop: 10 }}>
            <label style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', textAlign: 'left' }}><input type="checkbox" style={{ width: 18, height: 18, flex: '0 0 auto', margin: 0 }} checked={form.ridgeIn} onChange={e => set('ridgeIn', e.target.checked)} /> The ridge board is already in (leave it off the list)</label>
            <label style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', textAlign: 'left' }}><input type="checkbox" style={{ width: 18, height: 18, flex: '0 0 auto', margin: 0 }} checked={form.ceilingJoists} onChange={e => set('ceilingJoists', e.target.checked)} /> Add ceiling joists, plate to plate</label>
          </div>
          {(!form.ridgeIn || form.ceilingJoists) && (
            <div style={{ ...grid, marginTop: 8 }}>
              {!form.ridgeIn && <Num label="Ridge board depth" value={form.ridgeDepthMm} onChange={n => set('ridgeDepthMm', n)} />}
              {form.ceilingJoists && <Num label="Ceiling joist thickness" value={form.joistW} onChange={n => set('joistW', n)} />}
              {form.ceilingJoists && <Num label="Ceiling joist depth" value={form.joistD} onChange={n => set('joistD', n)} />}
            </div>
          )}
          <div style={{ marginTop: 10 }}>
            <label style={lab}>Timber lengths your merchant sells (metres)</label>
            <input style={inp} value={form.stock} onChange={e => set('stock', e.target.value)} />
          </div>
        </div>
      </fieldset>

      {out.missing && <div style={{ ...box, background: '#f8fafc', fontSize: 13 }}>To work out the cutting list, type in {out.missing.join(', and ')}.</div>}
      {out.error && <div style={{ ...box, background: '#fef2f2', borderColor: '#fca5a5', color: '#991b1b', fontSize: 13 }}>{out.error}</div>}

      {res && (
        <>
          <div style={{ ...box, background: '#f8fafc', display: 'flex', flexWrap: 'wrap', gap: '6px 22px', fontSize: 13 }}>
            <span><b>Pitch:</b> {res.list.pitch1Deg}°{res.list.pitch2Deg !== null && res.list.pitch2Deg !== res.list.pitch1Deg ? ` side 1, ${res.list.pitch2Deg}° side 2` : ''}</span>
            <span><b>Top of ridge above top of plate:</b> {res.list.ridgeHeightMm}mm</span>
            {(res.list.extra ?? []).map(e => <span key={e.label}><b>{e.label}:</b> {e.value}</span>)}
          </div>
          {res.list.warnings.length > 0 && (
            <div style={{ ...box, background: '#fffbeb', borderColor: '#f59e0b', fontSize: 13 }}>
              <b>Check:</b>
              <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>{res.list.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
            </div>
          )}

          {first && (
            <div style={box}>
              <p style={h}>{picTitle?.title ?? 'The rafter'}</p>
              <div style={{ overflowX: 'auto' }} dangerouslySetInnerHTML={{ __html: rafterSvg({ mode: 'result', pitchDeg: first.pitchDeg ?? res.list.pitch1Deg, overhang: form.overhangMm > 0, lengthMm: first.lengthMm, toBirdsmouthMm: first.toBirdsmouthMm, seatMm: first.seatMm, notchMm: first.notchMm, ridgeHeightMm: res.list.ridgeHeightMm, mark: picTitle?.marks ?? first.mark }) }} />
              <p style={hint}>Not to scale. Length is along the top edge between the two plumb cuts. The birdsmouth's plumb cut sits against the outside of the wall plate.</p>
            </div>
          )}

          <div style={box}>
            <p style={h}>Framing plan</p>
            <div style={{ overflowX: 'auto' }} dangerouslySetInnerHTML={{ __html: res.plan }} />
          </div>

          <div style={box}>
            <p style={h}>Cutting list (sizes in mm)</p>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 620 }}>
                <thead><tr><th style={th}>Mark</th><th style={th}>Member</th><th style={th}>Size</th><th style={{ ...th, textAlign: 'right' }}>No.</th><th style={{ ...th, textAlign: 'right' }}>Length</th><th style={{ ...th, textAlign: 'right' }}>Pitch</th><th style={{ ...th, textAlign: 'right' }}>Birdsmouth at</th><th style={{ ...th, textAlign: 'right' }}>Seat</th><th style={{ ...th, textAlign: 'right' }}>Side cut</th><th style={{ ...th, textAlign: 'right' }}>Cut from</th></tr></thead>
                <tbody>
                  {res.list.members.map(m => (
                    <React.Fragment key={m.mark}>
                      <tr>
                        <td style={{ ...td, fontWeight: 700, borderBottom: 'none' }}>{m.mark}</td><td style={{ ...td, borderBottom: 'none' }}>{m.name}</td><td style={{ ...td, borderBottom: 'none', whiteSpace: 'nowrap' }}>{m.section}</td>
                        <td style={{ ...tdn, borderBottom: 'none' }}>{m.qty}</td><td style={{ ...tdn, borderBottom: 'none', fontWeight: 700 }}>{m.lengthMm}</td><td style={{ ...tdn, borderBottom: 'none' }}>{m.pitchDeg !== undefined ? `${m.pitchDeg}°` : ''}</td>
                        <td style={{ ...tdn, borderBottom: 'none' }}>{m.toBirdsmouthMm ?? ''}</td><td style={{ ...tdn, borderBottom: 'none' }}>{m.seatMm ?? ''}</td><td style={{ ...tdn, borderBottom: 'none' }}>{m.sideCutDeg !== undefined ? `${m.sideCutDeg}°` : ''}</td><td style={{ ...tdn, borderBottom: 'none' }}>{m.orderMm}</td>
                      </tr>
                      <tr><td style={td} /><td style={{ ...td, fontSize: 12, color: 'var(--muted)' }} colSpan={9}>{m.cuts.join(' ')}{m.positionsMm && res.list.members.filter(x => x.name === m.name).length > 1 ? ` At ${m.positionsMm.join(', ')}mm from end A.` : ''}</td></tr>
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <p style={hint}>{hipped ? 'A hip or jack is measured to the long point of its side cut. ' : ''}Length is along the top edge, long point to long point. Birdsmouth at is along the top edge from the ridge cut. Cut from is the length plus what the plumb cuts and trimming need. Cut one rafter as a pattern and try it before cutting the rest.</p>
          </div>

          <div style={box}>
            <p style={h}>Cutting list in pictures</p>
            <p style={{ ...hint, marginTop: 0 }}>Each piece laid flat, top edge up, head (ridge end) on the right. The cuts are at their real angles; the length is not to scale.</p>
            {res.list.members.map(m => (
              <div key={m.mark} style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 6, background: '#fff', marginTop: 6 }} dangerouslySetInnerHTML={{ __html: memberSvg(m) }} />
            ))}
          </div>

          <div style={box}>
            <p style={h}>Timber to order</p>
            <table style={{ borderCollapse: 'collapse', width: '100%' }}>
              <thead><tr><th style={th}>Size</th><th style={th}>Lengths</th><th style={{ ...th, textAlign: 'right' }}>Left over</th></tr></thead>
              <tbody>
                {res.list.order.map(o => (
                  <tr key={o.section}><td style={{ ...td, whiteSpace: 'nowrap' }}>{o.section}</td><td style={td}><b>{orderLine(o)}</b>{o.tooLong.length ? ` plus ${o.tooLong.length} too long for these lengths` : ''}</td><td style={tdn}>{metres(o.offcutMm)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
