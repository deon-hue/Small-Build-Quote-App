// What a subcontractor is paid for a day: the TIME THEY WORKED, not a whole day. Hours are the finish less the start less the break, rounded UP to the next half hour.
// A day rate is turned into an hourly figure over a full day of FULL_DAY_HOURS; working exactly a full day pays exactly the day rate, longer pays the extra time. The builder
// can type a different amount when approving. Pure, so the portal (what they will earn) and the office (what is approved) always agree.

export const FULL_DAY_HOURS = 8

export interface PayRates { dayRate?: number | null; hourlyRate?: number | null; halfDayRate?: number | null }

export interface Pay {
  hours: number
  rateType: 'day' | 'hourly' | 'half_day'
  rateAmount: number
  amount: number
}

/** A timesheet as the subcontractor sent it (sub_time_entries), or a row of their portal history */
export interface PayEntry {
  start_time?: string | null
  finish_time?: string | null
  break_mins?: number | null
  units?: number | null
  rate_type?: string | null
  rate_amount?: number | null
}

const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
const clock = (t: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(t); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN }

export const roundUpHalf = (hours: number) => Math.ceil(hours * 2 - 1e-9) / 2

/** Paid hours from the times: finish less start less the break, rounded up to the next half hour. null when the times don't make sense yet. */
export function paidHours(start: string | null | undefined, finish: string | null | undefined, breakMins?: number | null): number | null {
  if (!start || !finish) return null
  const brk = Number(breakMins)
  const mins = clock(finish) - clock(start) - (Number.isFinite(brk) && brk > 0 ? brk : 0)
  if (!Number.isFinite(mins) || mins <= 0) return null
  return Math.ceil(mins / 30) / 2
}

export const hasRate = (r: PayRates) => !!(Number(r.dayRate) > 0 || Number(r.hourlyRate) > 0 || Number(r.halfDayRate) > 0)

/** The day's money when there is a day rate (or only a half-day rate, which counts as half a day's) */
const dayRateOf = (r: PayRates) => (Number(r.dayRate) > 0 ? Number(r.dayRate) : !(Number(r.hourlyRate) > 0) && Number(r.halfDayRate) > 0 ? money(Number(r.halfDayRate) * 2) : 0)

/** What an hour is worth: the day rate over a full day, otherwise the hourly rate */
export function hourlyFigure(r: PayRates): number {
  const day = dayRateOf(r)
  return day > 0 ? money(day / FULL_DAY_HOURS) : money(Number(r.hourlyRate) || 0)
}

export function payForHours(hours: number, rates: PayRates): Pay | null {
  if (!(hours > 0) || !hasRate(rates)) return null
  const day = dayRateOf(rates)
  // exactly a full day is exactly the day rate (so the odd penny of rate / 8 never shows)
  if (day > 0 && hours === FULL_DAY_HOURS) return { hours, rateType: 'day', rateAmount: day, amount: day }
  const per = hourlyFigure(rates)
  return { hours, rateType: 'hourly', rateAmount: per, amount: money(hours * per) }
}

/** The rates to pay a timesheet at: the ones the office saved for the person, or else the one the timesheet was sent with */
export function ratesFor(saved: PayRates, e: PayEntry): PayRates {
  if (hasRate(saved)) return saved
  const a = Number(e.rate_amount) || 0
  if (e.rate_type === 'hourly') return { hourlyRate: a }
  if (e.rate_type === 'half_day') return { halfDayRate: a }
  return { dayRate: a }
}

/** An older half-day timesheet sent with no times: "1" meant one half day, not one hour */
const oldHalfDay = (e: PayEntry) => e.rate_type === 'half_day' && Number(e.units) === 1 && paidHours(e.start_time, e.finish_time, e.break_mins) === null

/** The paid hours of a timesheet: from its times, or else the hours typed on it */
export function hoursOfEntry(e: PayEntry): number | null {
  const t = paidHours(e.start_time, e.finish_time, e.break_mins)
  if (t !== null) return t
  if (oldHalfDay(e)) return FULL_DAY_HOURS / 2
  return Number(e.units) > 0 ? roundUpHalf(Number(e.units)) : null
}

export function payForEntry(e: PayEntry, saved: PayRates): Pay | null {
  if (oldHalfDay(e)) {
    const half = Number(saved.halfDayRate) > 0 ? Number(saved.halfDayRate) : Number(e.rate_amount) || (Number(saved.dayRate) || 0) / 2
    return half > 0 ? { hours: FULL_DAY_HOURS / 2, rateType: 'half_day', rateAmount: money(half), amount: money(half) } : null
  }
  const hours = hoursOfEntry(e)
  return hours === null ? null : payForHours(hours, ratesFor(saved, e))
}

/** Time sent against an older rate contract. \`units\` is what the office stores on it: hours for an hourly contract, days (hours over a full day) for a daily one. */
export function contractPay(e: PayEntry, c: { rate_type?: string | null; rate_amount?: number | null }): { hours: number; units: number; amount: number } | null {
  const rate = Number(c.rate_amount) || 0
  if (!(rate > 0) || (c.rate_type !== 'hourly' && c.rate_type !== 'daily')) return null
  const hours = paidHours(e.start_time, e.finish_time, e.break_mins) ?? (Number(e.units) > 0 ? roundUpHalf(Number(e.units)) : null)
  if (hours === null) return null
  const units = c.rate_type === 'hourly' ? hours : money(hours / FULL_DAY_HOURS)
  return { hours, units, amount: money(units * rate) }
}

/** "07:30 to 16:00, 30 min lunch". `breakMins` null or left out = not known, so lunch is not mentioned. '' when there are no times. */
export function timesWords(start: string | null | undefined, finish: string | null | undefined, breakMins?: number | null): string {
  if (!start || !finish) return ''
  const times = `${start.slice(0, 5)} to ${finish.slice(0, 5)}`
  if (breakMins === null || breakMins === undefined) return times
  return `${times}, ${Number(breakMins) > 0 ? `${Number(breakMins)} min lunch` : 'no lunch break'}`
}

/** 6.5 as "6.5 hours", 1 as "1 hour" */
export const hoursWords = (h: number) => `${h} hour${h === 1 ? '' : 's'}`

// ── what the subcontractor sees in their portal ──────────────────────────────

export interface PortalEntry extends PayEntry {
  source?: 'portal' | 'admin' | string
  status: string
  amount?: number | null
  payment_method?: string | null
  sub_contract_id?: string | null
  submitted_by?: string | null
}
export interface PortalContract { id: string; rate_type?: string | null; rate_amount?: number | null }

/** What a day is worth on their Timesheets page. \`waiting\` = the office has not approved it yet. null = no money to show (rejected, fixed-price work, no rate saved). */
export function portalMoney(e: PortalEntry, rates: PayRates, contracts: PortalContract[] = []): { amount: number; waiting: boolean } | null {
  if (e.status === 'rejected') return null
  const paid = e.status === 'paid' || e.payment_method != null
  if (e.source === 'admin') return e.amount == null ? null : { amount: Number(e.amount), waiting: !paid && e.status === 'pending' }
  const waiting = !paid && e.status !== 'approved'
  if (e.sub_contract_id) {
    const c = contracts.find(x => x.id === e.sub_contract_id)
    if (!c) return null
    // once approved a daily contract's units are days, so the stored units are used
    if (!waiting && Number(e.units) > 0 && Number(c.rate_amount) > 0) return { amount: money(Number(e.units) * Number(c.rate_amount)), waiting }
    const p = contractPay(e, c)
    return p ? { amount: p.amount, waiting } : null
  }
  const p = payForEntry(e, rates)
  return p ? { amount: p.amount, waiting } : null
}

/** The hours to show for a day. Days the office logs by the day or half day with no hours count as a full or half day. */
export function portalHours(e: PortalEntry): number {
  if (e.source === 'admin') {
    const u = Number(e.units) || 0
    if (e.rate_type === 'day' && u === 1) return FULL_DAY_HOURS
    if (e.rate_type === 'half_day' && u === 0.5) return FULL_DAY_HOURS / 2
    return u
  }
  return hoursOfEntry(e) ?? 0
}

export function weekEarnings(entries: PortalEntry[], rates: PayRates, contracts: PortalContract[] = []): { total: number; waiting: number; hours: number; hasMoney: boolean } {
  let total = 0, waiting = 0, hours = 0, hasMoney = false
  for (const e of entries) {
    if (e.status === 'rejected') continue
    hours += portalHours(e)
    const m = portalMoney(e, rates, contracts)
    if (!m) continue
    hasMoney = true
    total += m.amount
    if (m.waiting) waiting += m.amount
  }
  return { total: money(total), waiting: money(waiting), hours, hasMoney }
}
