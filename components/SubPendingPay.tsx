'use client'
// On a timesheet waiting for approval: the pay worked out from the times, and a box to pay a different amount instead.

import NumInput from '@/components/NumInput'
import { FULL_DAY_HOURS, hoursWords, type Pay, type PayRates } from '@/lib/sub-pay'

const gbp = (n: number) => `£${n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export default function SubPendingPay({ hours, calc, rates, typed, onType }: {
  hours: number | null; calc: Pay | null; rates: PayRates
  /** what has been typed in the box; undefined = the worked-out amount */
  typed: string | undefined
  onType: (v: string | undefined) => void
}) {
  const day = Number(rates.dayRate) || 0
  const value = typed ?? (calc ? calc.amount.toFixed(2) : '')
  const changed = typed !== undefined && typed.trim() !== '' && (!calc || Math.abs(Number(typed) - calc.amount) > 0.004)
  const how = !calc ? 'No rate saved for this person: type the amount to pay.'
    : calc.rateType === 'day' ? `${hoursWords(calc.hours)}: a full day, ${gbp(calc.amount)}`
    : calc.rateType === 'half_day' ? `Half day: ${gbp(calc.amount)}`
    : `${hoursWords(calc.hours)} paid × ${gbp(calc.rateAmount)} an hour${day > 0 ? ` (${gbp(day)} a day)` : ''} = ${gbp(calc.amount)}`
  const small: React.CSSProperties = { fontSize: 11, padding: '3px 9px', background: '#fff', border: '1px solid #d1d5db', color: '#374151', borderRadius: 5, cursor: 'pointer', fontWeight: 600 }
  return (
    <div style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 6, padding: '7px 9px', marginBottom: 8 }}>
      <div style={{ fontSize: 12, color: '#111827' }}>{how}</div>
      {hours !== null && hours > FULL_DAY_HOURS && <div style={{ fontSize: 11, color: '#9a3412', fontWeight: 600, marginTop: 2 }}>Over a full day ({FULL_DAY_HOURS} hours): the extra time is included.</div>}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 5 }}>
        <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'flex', alignItems: 'center', gap: 4 }}>
          Pay £
          <NumInput type="number" inputMode="decimal" min={0} step={0.5} value={value} onChange={e => onType(e.target.value)}
            style={{ width: 100, padding: '4px 7px', border: `1px solid ${changed ? '#f59e0b' : '#d1d5db'}`, borderRadius: 5, fontSize: 13, fontWeight: 700, background: changed ? '#fffbeb' : '#fff' }} />
        </label>
        {day > 0 && Math.abs((Number(value) || 0) - day) > 0.004 && <button type="button" style={small} onClick={() => onType(day.toFixed(2))}>Pay a full day {gbp(day)}</button>}
        {changed && calc && <button type="button" style={small} onClick={() => onType(undefined)}>Back to {gbp(calc.amount)}</button>}
        {changed && <span style={{ fontSize: 11, color: '#92400e', fontWeight: 600 }}>Changed by you</span>}
      </div>
    </div>
  )
}
