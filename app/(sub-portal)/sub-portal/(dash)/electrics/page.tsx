'use client'

// The Electrical schedule in the subcontractor portal: pick a job on site, see what the quote includes room by room, tap + or - for extras or less, and send it.
// The app drafts a variation for the office to check; nothing goes to the client from here. Only for an electrician the office has switched it on for.
// Prices (the client's price for one more of each thing) are shown only when the contact card also allows it; a cost price never reaches this page.

import { useCallback, useEffect, useState } from 'react'
import { useSubPortal } from '@/contexts/SubPortalContext'

interface Row { key: string; item: string; included: number; price?: number }
interface Section { title: string; rows: Row[]; more: Row[] }
interface Sent { ref: string; title: string; status: string; at: string; lines: string[] }
interface JobData { showPrices: boolean; vat: boolean; address: string; quoteRef: string; rooms: Section[]; house: Section | null; sent: Sent[] }

const STATUS_WORDS: Record<string, string> = {
  draft: 'With the office to check', sent: 'Sent to the client', approved: 'Approved by the client', invoiced: 'Approved by the client', paid: 'Approved by the client',
  rejected: 'The client did not approve it', cancelled: 'Cancelled',
}
const money = (n: number) => '£' + n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const BTN: React.CSSProperties = { width: 48, height: 48, borderRadius: 12, border: '1px solid #cbd5e1', background: '#fff', fontSize: 26, fontWeight: 700, color: '#0f172a', cursor: 'pointer', fontFamily: 'inherit', lineHeight: 1, flex: '0 0 auto' }

export default function SubElectricsPage() {
  const { jobs, loading } = useSubPortal()
  const [allowed, setAllowed] = useState<boolean | null>(null)
  const [jobId, setJobId] = useState('')
  const [data, setData] = useState<JobData | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [delta, setDelta] = useState<Record<string, number>>({})
  const [added, setAdded] = useState<Record<string, boolean>>({})
  const [note, setNote] = useState('')
  const [done, setDone] = useState('')

  useEffect(() => {
    let live = true
    fetch('/api/sub-portal/electrics').then(r => r.json()).then(j => { if (live) setAllowed(j?.allowed === true) }).catch(() => { if (live) setAllowed(false) })
    return () => { live = false }
  }, [])

  const load = useCallback(async (id: string) => {
    setBusy(true); setError('')
    try {
      const r = await fetch(`/api/sub-portal/electrics?job=${encodeURIComponent(id)}`)
      const j = await r.json().catch(() => ({}))
      if (!r.ok || j.error) { setData(null); setError(j.error || 'Could not load this job.') } else setData(j as JobData)
    } catch { setData(null); setError('Could not load this job. Check your signal and try again.') }
    setBusy(false)
  }, [])

  function pick(id: string) { setJobId(id); setDelta({}); setAdded({}); setNote(''); setDone(''); setData(null); void load(id) }

  const bump = (r: Row, by: number) => setDelta(d => {
    const next = (d[r.key] ?? 0) + by
    if (next < -r.included || next > 99) return d
    return { ...d, [r.key]: next }
  })

  const changes = Object.entries(delta).filter(([, n]) => n !== 0).map(([key, n]) => ({ key, delta: n }))

  async function send() {
    if (!changes.length || busy) return
    setBusy(true); setError('')
    try {
      const r = await fetch('/api/sub-portal/electrics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobId, changes, note }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || j.error) setError(j.error || 'Not sent. Try again.')
      else { setDone('Sent to the office. They will check it before anything goes to the client.'); setDelta({}); setAdded({}); setNote(''); await load(jobId) }
    } catch { setError('Not sent. Check your signal and try again.') }
    setBusy(false)
  }

  if (loading || allowed === null) return <div className="portal-loading">Loading…</div>
  if (!allowed) return (
    <div className="portal-notice">
      <div style={{ fontSize: 40, marginBottom: 16 }}>⚡</div>
      <h2>Not switched on</h2>
      <p>The electrical schedule is not switched on for you. Ask the office if you need it.</p>
    </div>
  )

  const showRow = (r: Row, extra: boolean) => {
    const d = delta[r.key] ?? 0
    const now = r.included + d
    return (
      <div key={r.key} style={{ padding: '12px 0', borderTop: '1px solid #e2e8f0' }}>
        <div style={{ fontSize: 16, fontWeight: 600, color: '#0f172a' }}>{r.item}</div>
        <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>
          {extra && r.included === 0 ? 'Not on the quote' : `Quote includes ${r.included}`}
          {data?.showPrices && r.price !== undefined && ` · ${money(r.price)} each extra${data.vat ? ' inc VAT' : ''}`}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
          <button type="button" aria-label={`One less ${r.item}`} style={{ ...BTN, opacity: now <= 0 ? 0.35 : 1 }} disabled={now <= 0} onClick={() => bump(r, -1)}>−</button>
          <div style={{ minWidth: 92, textAlign: 'center' }}>
            <div style={{ fontSize: 20, fontWeight: 700, color: d === 0 ? '#0f172a' : d > 0 ? '#2e7d32' : '#c0392b' }}>{d === 0 ? 'No change' : d > 0 ? `+${d} extra` : `${d} less`}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>now {now}</div>
          </div>
          <button type="button" aria-label={`One more ${r.item}`} style={BTN} onClick={() => bump(r, 1)}>+</button>
        </div>
      </div>
    )
  }

  const card = (s: Section) => {
    const shown = s.more.filter(r => added[r.key] || (delta[r.key] ?? 0) !== 0)
    const rest = s.more.filter(r => !shown.includes(r))
    return (
      <section key={s.title} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: '14px 16px', marginBottom: 14 }}>
        <h2 style={{ fontSize: 18, margin: '0 0 2px', color: '#0f172a' }}>{s.title}</h2>
        {s.rows.length === 0 && shown.length === 0 && <p style={{ fontSize: 14, color: '#64748b', margin: '6px 0' }}>Nothing is included here on the quote.</p>}
        {s.rows.map(r => showRow(r, false))}
        {shown.map(r => showRow(r, true))}
        {rest.length > 0 && (
          <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 12, marginTop: 4 }}>
            <label style={{ display: 'block', fontSize: 14, color: '#475569', marginBottom: 6 }}>Something that is not on the quote</label>
            <select value="" onChange={e => { const k = e.target.value; if (k) { setAdded(a => ({ ...a, [k]: true })); setDelta(d => ({ ...d, [k]: d[k] || 1 })) } }}
              style={{ width: '100%', minHeight: 48, fontSize: 16, borderRadius: 12, border: '1px solid #cbd5e1', padding: '0 10px', background: '#fff' }}>
              <option value="">Add something…</option>
              {rest.map(r => <option key={r.key} value={r.key}>{r.item}{data?.showPrices && r.price !== undefined ? ` — ${money(r.price)}` : ''}</option>)}
            </select>
          </div>
        )}
      </section>
    )
  }

  return (
    <div style={{ maxWidth: 620, margin: '0 auto', padding: '20px 16px 150px' }}>
      <p style={{ fontSize: 17, fontWeight: 700, color: '#0f172a', margin: '0 0 4px' }}>Which job?</p>
      <p style={{ fontSize: 14, color: '#64748b', margin: '0 0 14px' }}>See what the quote includes, room by room. Tap + for an extra and − for something left out, then send it to the office.</p>
      {jobs.length === 0 && <p style={{ fontSize: 15 }}>There are no jobs on site at the moment.</p>}
      <div style={{ display: 'grid', gap: 10, marginBottom: 18 }}>
        {jobs.map(j => (
          <button key={j.id} type="button" onClick={() => pick(j.id)}
            style={{ textAlign: 'left', padding: '14px 16px', borderRadius: 14, border: j.id === jobId ? '2px solid #7ab533' : '1px solid #e2e8f0', background: '#fff', color: '#0f172a', cursor: 'pointer', fontFamily: 'inherit' }}>
            <span style={{ display: 'block', fontSize: 17, fontWeight: 700 }}>{j.address || j.type || 'Job'}</span>
            {j.address && j.type && <span style={{ display: 'block', fontSize: 14, color: '#64748b', marginTop: 2 }}>{j.type}</span>}
          </button>
        ))}
      </div>

      {busy && !data && <p style={{ fontSize: 15, color: '#64748b' }}>Loading…</p>}
      {error && <div role="alert" style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: 12, padding: '12px 14px', fontSize: 15, marginBottom: 14 }}>{error}</div>}
      {done && <div role="status" style={{ background: '#f0f9e8', border: '1px solid #bfe39a', color: '#3e6b12', borderRadius: 12, padding: '12px 14px', fontSize: 15, marginBottom: 14 }}>{done}</div>}

      {data && (
        <>
          {data.rooms.map(card)}
          {data.house && card(data.house)}

          {data.sent.length > 0 && (
            <section style={{ marginTop: 22 }}>
              <h2 style={{ fontSize: 16, color: '#0f172a', margin: '0 0 8px' }}>Already sent to the office</h2>
              {data.sent.map(s => (
                <div key={s.ref} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '10px 14px', marginBottom: 8, fontSize: 14 }}>
                  <div style={{ fontWeight: 700 }}>{new Date(s.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · {STATUS_WORDS[s.status] ?? s.status}</div>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18, color: '#475569' }}>{s.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
                </div>
              ))}
              <p style={{ fontSize: 13, color: '#64748b' }}>The quote list above does not change when these are approved, so do not send the same extra twice.</p>
            </section>
          )}

          <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, background: '#fff', borderTop: '1px solid #e2e8f0', padding: '10px 16px calc(10px + env(safe-area-inset-bottom))', boxShadow: '0 -4px 16px rgba(15,23,42,0.08)' }}>
            <div style={{ maxWidth: 620, margin: '0 auto' }}>
              {changes.length > 0 && (
                <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={1000} placeholder="A note for the office (optional)"
                  style={{ width: '100%', fontSize: 16, borderRadius: 10, border: '1px solid #cbd5e1', padding: '8px 10px', marginBottom: 8, fontFamily: 'inherit', boxSizing: 'border-box' }} />
              )}
              <button type="button" onClick={send} disabled={!changes.length || busy}
                style={{ width: '100%', minHeight: 54, borderRadius: 14, border: 'none', background: changes.length ? '#7ab533' : '#cbd5e1', color: '#fff', fontSize: 18, fontWeight: 700, cursor: changes.length ? 'pointer' : 'default', fontFamily: 'inherit' }}>
                {busy ? 'Sending…' : changes.length ? `Send ${changes.length} change${changes.length === 1 ? '' : 's'} to the office` : 'No changes yet'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
