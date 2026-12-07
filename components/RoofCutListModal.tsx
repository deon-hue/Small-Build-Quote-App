'use client'

// A job's Roof cutting lists: pick or start a roof, type the sizes measured on site, save, print. A job can have several roofs (main roof, a lean-to).
// The window is given a store (lib/roof-cut-store.ts), so it does not care where the lists are kept.

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import RoofCutListEditor, { workOut } from './RoofCutListEditor'
import { DEFAULT_FORM, type RoofCutForm } from '@/lib/roof-cut-form'
import { cuttingListHtml } from '@/lib/roof-cutting-list-html'
import type { CutListRow, CutListStore } from '@/lib/roof-cut-store'
import MovableBox from '@/components/MovableBox'

interface Props {
  jobLabel: string
  address?: string
  store: CutListStore
  /** what a NEW roof starts from (the quote's roof calculator's timber sizes), if anything */
  startForm?: RoofCutForm | null
  /** who is using it, for the print-out */
  by?: string
  zIndex?: number
  /** false where lists cannot be deleted (the subcontractor portal) */
  canDelete?: boolean
  onClose: () => void
}

interface Draft { id?: string; name: string; form: RoofCutForm }
const same = (a: Draft, b: CutListRow | undefined) => !!b && a.name === b.name && JSON.stringify(a.form) === JSON.stringify(b.form)

export default function RoofCutListModal({ jobLabel, address, store, startForm, by, zIndex = 1100, canDelete = true, onClose }: Props) {
  const [rows, setRows] = useState<CutListRow[]>([])
  const [loading, setLoading] = useState(true)
  const [setupNeeded, setSetupNeeded] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const fresh = useCallback((n: number): Draft => ({ name: n === 0 ? 'Main roof' : `Roof ${n + 1}`, form: startForm ?? DEFAULT_FORM }), [startForm])

  // loaded once per store: a new start form arriving later (the quotes reloading behind the window) must never throw away what is being typed
  const freshRef = useRef(fresh)
  freshRef.current = fresh
  useEffect(() => {
    let live = true
    const fresh = (n: number) => freshRef.current(n)
    store.list().then(r => {
      if (!live) return
      setRows(r.rows); setSetupNeeded(!!r.setupNeeded); setLoading(false)
      setDraft(r.rows[0] ? { id: r.rows[0].id, name: r.rows[0].name, form: r.rows[0].form } : fresh(0))
    }).catch(() => { if (live) { setLoading(false); setDraft(fresh(0)); setNotice({ ok: false, text: 'Could not load the saved cutting lists. You can still work one out and print it.' }) } })
    return () => { live = false }
  }, [store])

  const saved = draft?.id ? rows.find(r => r.id === draft.id) : undefined
  const dirty = !!draft && !same(draft, saved) && (!!draft.id || JSON.stringify({ ...draft.form, picked: false, roofType: '', sides: 2 }) !== JSON.stringify({ ...(startForm ?? DEFAULT_FORM), picked: false, roofType: '', sides: 2 }))
  const leave = () => !dirty || confirm('This cutting list has changes that are not saved. Leave without saving?')

  async function save() {
    if (!draft) return
    setBusy(true); setNotice(null)
    try {
      const row = await store.save(draft)
      setRows(list => (list.some(r => r.id === row.id) ? list.map(r => (r.id === row.id ? row : r)) : [...list, row]))
      setDraft({ id: row.id, name: row.name, form: row.form })
      setNotice({ ok: true, text: 'Saved.' })
    } catch (e) { setNotice({ ok: false, text: e instanceof Error ? e.message : 'Not saved. Try again.' }) }
    setBusy(false)
  }

  async function remove() {
    if (!draft?.id || !confirm(`Delete the cutting list "${draft.name}"? This cannot be undone.`)) return
    setBusy(true); setNotice(null)
    try {
      await store.remove(draft.id)
      const left = rows.filter(r => r.id !== draft.id)
      setRows(left)
      setDraft(left[0] ? { id: left[0].id, name: left[0].name, form: left[0].form } : fresh(0))
    } catch { setNotice({ ok: false, text: 'Could not delete it. Try again.' }) }
    setBusy(false)
  }

  function print() {
    if (!draft) return
    const out = workOut(draft.form)
    if (!out.result) { setNotice({ ok: false, text: 'There is nothing to print yet: finish the measured sizes first.' }); return }
    const html = cuttingListHtml({ title: `Roof cutting list: ${draft.name || 'Roof'}`, job: jobLabel, address, by, date: new Date().toLocaleDateString('en-GB') }, out.result.input, out.result.list, out.result.plan)
    const w = window.open('', '_blank')
    if (!w) { setNotice({ ok: false, text: 'The print page was blocked. Allow pop-ups for this site and try again.' }); return }
    w.document.write(html); w.document.close(); w.focus()
    setTimeout(() => { try { w.print() } catch { /* they can print from the page's own menu */ } }, 300)
  }

  const tab = (on: boolean): React.CSSProperties => ({ padding: '7px 12px', borderRadius: 6, fontSize: 13, cursor: 'pointer', border: on ? '2px solid var(--accent-dark)' : '1px solid var(--border)', background: on ? '#eef6e2' : '#fff', color: '#111827', fontWeight: on ? 700 : 400 })

  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="modal-overlay" style={{ zIndex, padding: 10 }}>
      <MovableBox resizable className="form-modal" style={{ width: 'min(1000px, 100%)', maxHeight: '96vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div className="form-modal-hd" data-drag-handle style={{ padding: '14px 18px 12px' }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 700 }}>📐 Roof cutting list</div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>{jobLabel}</div>
          </div>
          <button className="modal-close" aria-label="Close" onClick={() => { if (leave()) onClose() }}>×</button>
        </div>
        <div style={{ padding: '12px 18px', overflowY: 'auto', flex: 1, background: 'var(--paper)' }}>
          {loading || !draft ? <p style={{ fontSize: 13 }}>Loading…</p> : (
            <>
              {setupNeeded && <div style={{ border: '1px solid #f59e0b', background: '#fffbeb', borderRadius: 8, padding: '8px 12px', fontSize: 13, marginBottom: 10 }}>Saving is not set up yet{canDelete ? ' (run supabase/roof-cut-lists.sql)' : ''}. You can still work out a cutting list and print it.</div>}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                {rows.map(r => <button key={r.id} type="button" style={tab(draft.id === r.id)} onClick={() => { if (draft.id !== r.id && leave()) { setDraft({ id: r.id, name: r.name, form: r.form }); setNotice(null) } }}>{r.name || 'Roof'}</button>)}
                {!draft.id && <button type="button" style={tab(true)}>{draft.name || 'New roof'} (not saved)</button>}
                {draft.id && <button type="button" style={tab(false)} onClick={() => { if (leave()) { setDraft(fresh(rows.length)); setNotice(null) } }}>＋ Another roof</button>}
              </div>
              <div style={{ marginBottom: 10 }}>
                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--muted)', marginBottom: 3 }}>Name of this roof</label>
                <input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} maxLength={120} style={{ width: '100%', maxWidth: 360, padding: '8px 9px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 16, boxSizing: 'border-box', background: '#fff', color: '#111827' }} />
                {saved?.updatedAt && <span style={{ fontSize: 11.5, color: 'var(--muted)', marginLeft: 10 }}>Last saved {new Date(saved.updatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}{saved.updatedBy ? ` by ${saved.updatedBy}` : ''}</span>}
              </div>
              <RoofCutListEditor form={draft.form} onChange={form => setDraft({ ...draft, form })} />
            </>
          )}
        </div>
        <div className="form-modal-ft" style={{ padding: '10px 18px', flexWrap: 'wrap', alignItems: 'center' }}>
          {notice && <span style={{ fontSize: 13, color: notice.ok ? '#15803d' : '#b91c1c', marginRight: 'auto' }}>{notice.text}</span>}
          {draft?.id && canDelete && <button className="btn btn-outline" style={{ color: '#b91c1c' }} onClick={remove} disabled={busy}>Delete</button>}
          <button className="btn btn-outline" onClick={print} disabled={!draft}>🖨 Print</button>
          <button className="btn btn-primary" onClick={save} disabled={busy || !draft || setupNeeded}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </MovableBox>
    </div>,
    document.body,
  )
}
