// Following up a quote the client has not answered: the starting words, and what Saved Quotes shows about follow-ups already sent. Pure, so it can be tested.

export interface FollowUp {
  quoteId: string
  sentAt: Date
  to: string
  message: string
  withQuote: boolean
}

/** Rows of quote_follow_ups, newest first; anything unreadable is left out */
export function followUpsFromRows(rows: unknown): FollowUp[] {
  if (!Array.isArray(rows)) return []
  return rows.flatMap(r => {
    const row = (r ?? {}) as Record<string, unknown>
    const sentAt = new Date(String(row.sent_at ?? ''))
    if (!row.quote_id || Number.isNaN(sentAt.getTime())) return []
    return [{ quoteId: String(row.quote_id), sentAt, to: String(row.to_email ?? ''), message: String(row.message ?? ''), withQuote: row.with_quote === true }]
  }).sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime())
}

export const followUpsFor = (all: FollowUp[], quoteIds: string[]): FollowUp[] => all.filter(f => quoteIds.includes(f.quoteId))

const shortDay = (d: Date, now: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })

/** The marker on a quote's row, e.g. "Followed up 7 Dec" or "Followed up 2 times, last 7 Dec". '' when there has been none. `list` is newest first. */
export function followUpLabel(list: FollowUp[], now: Date = new Date()): string {
  if (list.length === 0) return ''
  const last = shortDay(list[0].sentAt, now)
  return list.length === 1 ? `Followed up ${last}` : `Followed up ${list.length} times, last ${last}`
}

/** "Joe Bloggs" is greeted "Joe"; "Mr Smith" is left as it is */
export function greetingName(name: string): string {
  const words = (name || '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'there'
  return /^(mr|mrs|ms|miss|mx|dr|prof|sir|rev)\.?$/i.test(words[0]) ? words.join(' ') : words[0]
}

/** The words the follow-up starts with, to be changed as wanted. The sign-off is on the email itself. */
export function followUpMessage(q: { customerName: string; address?: string; sentOn?: Date | null }): string {
  const where = (q.address || '').split(/[\n,]/)[0].trim()
  const when = q.sentOn ? ` on ${q.sentOn.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : ''
  return [
    `Hi ${greetingName(q.customerName)},`,
    `I hope you're well. I just wanted to see how you're getting on with the quotation we sent you${when}${where ? ` for the works at ${where}` : ''}.`,
    `Do you have any questions, or is there anything you would like us to change or go through?`,
    `When you have a moment, could you let us know what your next steps are?`,
  ].join('\n\n')
}

export function followUpSubject(p: { companyName?: string; quoteRef?: string; address?: string }): string {
  const clean = (s?: string) => (s ?? '').replace(/[\r\n\t]+/g, ' ').trim()
  const ref = clean(p.quoteRef) ? ` (${clean(p.quoteRef)})` : ''
  const where = (p.address ?? '').split(/[\n,]/)[0].trim()
  return `${clean(p.companyName) || 'Your Builder'}: Following up on your quotation${ref}${where ? ` for ${clean(where)}` : ''}`
}
