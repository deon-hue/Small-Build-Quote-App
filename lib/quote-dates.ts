// The dates on a quote a client sees. They come from the day the quote was made (`savedDate`, dd/mm/yyyy) and its own "valid for" days, so a quote printed or
// downloaded weeks later still says when it was issued and when it runs out. (Every client view used to say "issued today, valid for 30 days".)
// Pure, so it can be tested.

import { quoteExpiryDays } from './utils'

export interface QuoteDates {
  issued: Date
  validUntil: Date
  days: number
  /** the last valid day has passed */
  expired: boolean
}

export function quoteDates(q: { savedDate?: string; expiryDays?: number | null }, now: Date = new Date()): QuoteDates {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((q.savedDate ?? '').trim())
  const issued = m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const days = quoteExpiryDays({ expiryDays: q.expiryDays })
  const validUntil = new Date(issued.getFullYear(), issued.getMonth(), issued.getDate() + days)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return { issued, validUntil, days, expired: today > validUntil }
}

export const longDate = (d: Date): string => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
