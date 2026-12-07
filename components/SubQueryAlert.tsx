'use client'

// On the subcontractor's app: a card that cannot be missed when the office has asked about their time, and the offer to have such messages ring their phone.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { getPushState, enablePush, type PushState } from '@/lib/push-client'

export function SubQueryCard({ dates }: { dates: string[] }) {
  if (dates.length === 0) return null
  const day = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  return (
    <Link href="/sub-portal/messages" style={{ display: 'block', textDecoration: 'none', background: '#ea580c', color: '#fff', borderRadius: 14, padding: '16px 18px', marginBottom: 16, boxShadow: '0 4px 14px rgba(234,88,12,0.35)' }}>
      <div style={{ fontSize: 19, fontWeight: 800 }}>💬 {dates.length === 1 ? 'A message about your time' : `${dates.length} messages about your time`}</div>
      <div style={{ fontSize: 15, marginTop: 4 }}>{dates.slice(0, 3).map(day).join(', ')}{dates.length > 3 ? ' and more' : ''}</div>
      <div style={{ fontSize: 15, marginTop: 8, fontWeight: 700, textDecoration: 'underline' }}>Tap here to read and reply →</div>
    </Link>
  )
}

export function SubAlertsCard() {
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { getPushState().then(setState).catch(() => setState('unsupported')) }, [])
  // nothing to say when alerts are on already, or this device or setup cannot do them
  if (state !== 'off' && state !== 'blocked') return null
  return (
    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '14px 16px', marginBottom: 16 }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>🔔 Get an alert when the office messages you</div>
      {state === 'blocked'
        ? <div style={{ fontSize: 14, color: '#64748b', marginTop: 4 }}>Notifications are blocked on this phone. Allow them for this app in your phone&apos;s settings.</div>
        : <button type="button" disabled={busy} onClick={async () => { setBusy(true); setError(''); const r = await enablePush(); setBusy(false); if (r.ok) setState('on'); else setError(r.error ?? 'Could not turn alerts on.') }}
            style={{ marginTop: 10, width: '100%', padding: '12px', border: 'none', borderRadius: 10, background: '#7ab533', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>
            {busy ? 'Turning on…' : 'Turn on alerts'}
          </button>}
      {error && <div style={{ fontSize: 13, color: '#b91c1c', marginTop: 6 }}>{error}</div>}
    </div>
  )
}
