'use client'

// On a lead: ready-written emails (lib/lead-emails.ts). A button opens the same "Email them" window as "Sent to them", already filled in; it is sent from the company, kept there, and the button then
// shows when it went.

import { useCallback, useEffect, useMemo, useState } from 'react'
import SentComposer, { type SentTarget } from '@/components/SentComposer'
import { leadEmails, lastSentOf, type LeadEmail } from '@/lib/lead-emails'
import type { SentStore } from '@/lib/sent-items-store'

export default function LeadQuickEmails({ store, target, companyName, jobType, ensureContact, onSent }: {
  store: SentStore
  target: SentTarget
  companyName: string
  jobType: string
  ensureContact: () => Promise<string | null>
  onSent: (email: LeadEmail) => void
}) {
  const emails = useMemo(() => leadEmails(jobType), [jobType])
  const [sent, setSent] = useState<{ subject: string; sentAt: string; channel: string }[]>([])
  const [missing, setMissing] = useState(false)
  const [open, setOpen] = useState<LeadEmail | null>(null)
  const [note, setNote] = useState('')

  const load = useCallback(async () => {
    const r = await store.list({ clientId: target.clientId, email: target.email, leadIds: target.leadId ? [target.leadId] : [] })
    setSent(r.items); setMissing(r.missing)
  }, [store, target.clientId, target.leadId, target.email])
  useEffect(() => { void load() }, [load])

  const last = lastSentOf(emails, sent)
  const noEmail = !target.email.trim()
  if (missing) return null

  return (
    <div style={{ marginBottom: 18, background: '#fff', border: '1px solid var(--border)', borderRadius: 8, padding: '12px 14px' }}>
      <div style={{ fontWeight: 700, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--muted)', marginBottom: 8 }}>Send a ready-written email</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {emails.map(e => (
          <button key={e.id} type="button" className="btn-sm btn-outline" style={{ fontSize: 12 }} disabled={noEmail} onClick={() => { setNote(''); setOpen(e) }}>
            {e.icon} {e.label}
            {last[e.id] && <span style={{ color: '#15803d', fontWeight: 700 }}> ✓ {new Date(last[e.id]).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>}
          </button>
        ))}
      </div>
      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 7 }}>
        {noEmail ? 'There is no email address on this lead: add one and press Save to use these.' : 'You see the words and can change them before anything is sent.'}
      </div>
      {note && <div role="status" style={{ fontSize: 12.5, color: '#2b5a2b', marginTop: 4 }}>{note}</div>}
      {open && (
        <SentComposer
          store={store} target={target} companyName={companyName} mode="email" ensureContact={ensureContact}
          initial={{ subject: open.subject, body: open.body, showInPortal: false }}
          onClose={() => setOpen(null)}
          onSaved={(_item, msg) => { const e = open; setOpen(null); setNote(msg || ''); void load(); onSent(e) }}
        />
      )}
    </div>
  )
}
