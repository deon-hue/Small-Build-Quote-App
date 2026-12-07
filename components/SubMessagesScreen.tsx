'use client'

// The subcontractor's Messages page: each timesheet the office has asked about, the conversation, and a reply with the times to correct if they were wrong.

import { useCallback, useEffect, useState } from 'react'
import QueryThread from './QueryThread'
import type { SubQueryItem } from '@/lib/sub-query-server'

const input: React.CSSProperties = { width: '100%', padding: '10px', minHeight: 44, border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 16, boxSizing: 'border-box', fontFamily: 'inherit' }
const label: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 700, color: '#64748b', marginBottom: 3 }

function Item({ item, office, onSent }: { item: SubQueryItem; office: string; onSent: () => void }) {
  const [message, setMessage] = useState('')
  const [start, setStart] = useState(item.start)
  const [finish, setFinish] = useState(item.finish)
  const [brk, setBrk] = useState(String(item.breakMins))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const waiting = item.status === 'queried'

  async function send() {
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/sub-portal/queries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entryId: item.id, message, startTime: start, finishTime: finish, breakMins: Number(brk) || 0 }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not send it. Check your signal and try again.')
      setMessage('')
      onSent()
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not send it.') }
    finally { setBusy(false) }
  }

  return (
    <div style={{ background: '#fff', border: `2px solid ${waiting ? '#fb923c' : '#e2e8f0'}`, borderRadius: 14, padding: 14, marginBottom: 14 }}>
      <div style={{ fontSize: 17, fontWeight: 800, color: '#0f172a' }}>{new Date(item.date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
      {item.job && <div style={{ fontSize: 14, color: '#64748b' }}>{item.job}</div>}
      <QueryThread thread={item.thread} me="sub" otherName={office} size={15} />
      {!waiting ? (
        <div style={{ fontSize: 14, color: '#166534', fontWeight: 700 }}>
          {item.status === 'approved' ? '✓ Approved' : item.status === 'rejected' ? 'Not accepted' : '✓ Sent back, waiting for the office'}
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginTop: 6 }}>
            <div><label style={label}>Started</label><input type="time" value={start} onChange={e => setStart(e.target.value)} style={input} /></div>
            <div><label style={label}>Finished</label><input type="time" value={finish} onChange={e => setFinish(e.target.value)} style={input} /></div>
            <div><label style={{ ...label, whiteSpace: 'nowrap' }}>Lunch min</label><input type="number" min={0} inputMode="numeric" value={brk} onChange={e => setBrk(e.target.value)} style={input} /></div>
          </div>
          <div style={{ fontSize: 12, color: '#94a3b8', margin: '4px 0 8px' }}>Change the times if they were wrong. Leave them if they were right.</div>
          <label style={label}>Your reply</label>
          <textarea value={message} onChange={e => setMessage(e.target.value)} rows={3} style={{ ...input, resize: 'vertical' }} />
          {error && <div style={{ fontSize: 14, color: '#b91c1c', marginTop: 6 }}>{error}</div>}
          <button type="button" disabled={busy} onClick={send} style={{ marginTop: 10, width: '100%', padding: 14, border: 'none', borderRadius: 10, background: '#7ab533', color: '#fff', fontSize: 17, fontWeight: 800, cursor: 'pointer', opacity: busy ? 0.6 : 1 }}>
            {busy ? 'Sending…' : 'Send back to the office'}
          </button>
        </>
      )}
    </div>
  )
}

export default function SubMessagesScreen({ office, onChanged }: { office: string; onChanged?: () => void }) {
  const [items, setItems] = useState<SubQueryItem[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/sub-portal/queries')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not load your messages.')
      setItems(data.items ?? []); setError('')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load your messages.') }
  }, [])
  useEffect(() => { void load() }, [load])

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', padding: '16px' }}>
      {error && <div style={{ background: '#fee2e2', color: '#b91c1c', borderRadius: 10, padding: 12, marginBottom: 12 }}>{error}</div>}
      {items === null && !error && <div style={{ color: '#94a3b8', textAlign: 'center', padding: 30 }}>Loading…</div>}
      {items?.length === 0 && <div style={{ color: '#64748b', textAlign: 'center', padding: 30, fontSize: 16 }}>No messages about your time.</div>}
      {items?.map(i => <Item key={`${i.id}-${i.thread.length}`} item={i} office={office} onSent={() => { void load(); onChanged?.() }} />)}
    </div>
  )
}
