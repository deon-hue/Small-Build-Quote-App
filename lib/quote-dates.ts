// The dates on a quote a client sees. "Issued" is the day the quote was made (`savedDate`, dd/mm/yyyy). "Valid until" runs from the day it is SENT: until it has been
// sent it reads 30 days from today, and sending writes the chosen date into the quote's "valid for" days (counted from savedDate, so no extra column is needed).
// Pure, so it can be tested.

import { quoteExpiryDays, DEFAULT_QUOTE_EXPIRY_DAYS } from './utils'

export interface QuoteDates {
  issued: Date
  validUntil: Date
  days: number
  /** the last valid day has passed */
  expired: boolean
}

type Dated = { savedDate?: string; expiryDays?: number | null; status?: string | null }

/** Still with us: the client has not been given it, so its clock has not started */
export const notSentYet = (status?: string | null) => status === 'draft' || status === 'pending'

const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

function issuedOn(savedDate: string | undefined, now: Date): Date {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((savedDate ?? '').trim())
  return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : dayOf(now)
}

export function quoteDates(q: Dated, now: Date = new Date()): QuoteDates {
  const issued = issuedOn(q.savedDate, now)
  const days = quoteExpiryDays({ expiryDays: q.expiryDays })
  const today = dayOf(now)
  const validUntil = notSentYet(q.status) ? addDays(today, DEFAULT_QUOTE_EXPIRY_DAYS) : addDays(issued, days)
  return { issued, validUntil, days, expired: today > validUntil }
}

/** The "valid for" days that make a quote run out on `until` (whole calendar days, so a clock change makes no difference) */
export function daysToStore(q: Pick<Dated, 'savedDate'>, until: Date, now: Date = new Date()): number {
  const utc = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  return Math.round((utc(until) - utc(issuedOn(q.savedDate, now))) / 86_400_000)
}

/** The date a quote starts on when it is sent today: 30 days from today, or the date it already has if that is later (sending again never shortens it) */
export function validUntilOnSending(q: Dated, now: Date = new Date()): Date {
  const usual = addDays(dayOf(now), DEFAULT_QUOTE_EXPIRY_DAYS)
  if (notSentYet(q.status)) return usual
  const current = quoteDates(q, now).validUntil
  return current > usual ? current : usual
}

/** Run out and worth saying so: not for one we have not sent, or one they have already accepted */
export function isQuoteExpired(q: Dated, now: Date = new Date()): boolean {
  return !notSentYet(q.status) && q.status !== 'accepted' && q.status !== 'approved' && quoteDates(q, now).expired
}

/** To and from the value of a date box (yyyy-mm-dd) */
export const toDateBox = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function fromDateBox(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return toDateBox(d) === s ? d : null
}

/** A date box's value that may be saved: a real day after today and within five years */
export function chosenDate(s: string, now: Date = new Date()): Date | null {
  const d = fromDateBox(s)
  return d && d > dayOf(now) && d <= addDays(dayOf(now), 1830) ? d : null
}

export const longDate = (d: Date): string => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
