'use client'
// "This week": what a subcontractor is due for the days they have put in this week, with what is still waiting for the office to approve. Used on the
// portal's home page and Timesheets page, and in the office's preview of the portal.

import { weekEarnings, hoursWords, type PayRates, type PortalContract, type PortalEntry } from '@/lib/sub-pay'

const gbp = (n: number) => `£${n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** The Monday of the week a yyyy-mm-dd date is in */
export function mondayOf(iso: string): string {
  const d = new Date(iso + 'T12:00:00')
  const day = d.getDay()
  d.setDate(d.getDate() - (day === 0 ? 6 : day - 1))
  return d.toISOString().slice(0, 10)
}

export default function SubWeekEarnings({ entries, rates, contracts = [], today }: { entries: (PortalEntry & { entry_date: string })[]; rates: PayRates; contracts?: PortalContract[]; /** yyyy-mm-dd; the phone's date when not given */ today?: string }) {
  const now = new Date()
  const iso = today ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const week = mondayOf(iso)
  const w = weekEarnings(entries.filter(e => mondayOf(e.entry_date) === week), rates, contracts)
  return (
    <div style={{ background: '#f1f8e6', border: '1px solid #cfe6a8', borderRadius: 14, padding: '14px 16px' }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: '#3f6212' }}>This week</div>
      {w.hours === 0 && !w.hasMoney ? (
        <div style={{ fontSize: 14, color: '#475569', marginTop: 4 }}>No time put in yet this week.</div>
      ) : (<>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', marginTop: 2 }}>
          {w.hasMoney && <span style={{ fontSize: 30, fontWeight: 800, fontFamily: 'monospace', color: '#0f172a' }}>{gbp(w.total)}</span>}
          <span style={{ fontSize: 15, fontWeight: 600, color: '#475569' }}>{hoursWords(w.hours)}</span>
        </div>
        {w.waiting > 0 && <div style={{ fontSize: 13, color: '#854d0e', marginTop: 2 }}>{gbp(w.waiting)} of this is waiting for your office to approve it.</div>}
        {w.hasMoney && <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>Before any tax or CIS deduction.</div>}
      </>)}
    </div>
  )
}
