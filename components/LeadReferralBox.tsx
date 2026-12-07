'use client'

// On a lead: which subcontractor brought it in, and their bonus. Set by their QR code, or chosen here. Each change is saved as it is made. Nothing is paid by the app.

import { useState } from 'react'
import { bonusOf } from '@/lib/referrals'

export interface ReferralFields { referred_by?: string | null; referral_bonus?: number | null; referral_paid_on?: string | null }

const label: React.CSSProperties = { display: 'block', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--muted)', marginBottom: 5 }
const field: React.CSSProperties = { padding: '8px 10px', fontSize: 14, border: '1px solid var(--border)', borderRadius: 6, background: '#fff', fontFamily: 'inherit', color: 'var(--ink)' }

export default function LeadReferralBox({ lead, subs, earlier, today, busy, onChange }: {
  lead: ReferralFields
  subs: { id: string; name: string }[]
  /** when the same person was already a lead before this one */
  earlier: string | null
  today: string
  busy: boolean
  onChange: (fields: ReferralFields) => void
}) {
  const [typed, setTyped] = useState(lead.referral_bonus ? String(lead.referral_bonus) : '')
  const by = lead.referred_by ?? ''

  function saveBonus() {
    const n = bonusOf(typed)
    setTyped(n ? String(n) : '')
    if (n !== bonusOf(lead.referral_bonus)) onChange({ referral_bonus: n })
  }

  return (
    <div style={{ marginBottom: 12 }}>
      <span style={label}>Brought in by (subcontractor)</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <select value={by} disabled={busy} aria-label="Brought in by" style={{ ...field, width: 220 }}
          onChange={e => { setTyped(''); onChange(e.target.value ? { referred_by: e.target.value } : { referred_by: null, referral_bonus: null, referral_paid_on: null }) }}>
          <option value="">Nobody</option>
          {by && !subs.some(s => s.id === by) && <option value={by}>A subcontractor</option>}
          {[...subs].sort((a, b) => a.name.localeCompare(b.name)).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {by && <>
          <span style={{ fontSize: 14 }}>Bonus £ <input value={typed} onChange={e => setTyped(e.target.value)} onBlur={saveBonus} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} inputMode="decimal" aria-label="Bonus" style={{ ...field, width: 90 }} /></span>
          <label style={{ fontSize: 14, display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={!!lead.referral_paid_on} disabled={busy} onChange={e => onChange({ referral_paid_on: e.target.checked ? today : null })} />
            Paid{lead.referral_paid_on ? ` ${new Date(lead.referral_paid_on + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}
          </label>
        </>}
      </div>
      {by && earlier && <div style={{ fontSize: 12, color: '#b45309', marginTop: 5 }}>⚠ You already had this person as a lead on {new Date(earlier).toLocaleDateString('en-GB')}.</div>}
      {by && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 5 }}>They can see this bonus in their app. The app does not pay it.</div>}
    </div>
  )
}
