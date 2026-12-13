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

export interface FollowUpStyle {
  id: string
  icon: string
  label: string
  /** a line under the button saying when to use it */
  hint: string
  /** what the email's subject says instead of "Following up on your quotation" */
  topic: string
}

/** The kinds of follow-up offered, the first being the usual one */
export const FOLLOW_UP_STYLES: FollowUpStyle[] = [
  { id: 'checkin', icon: '↻', label: 'Just checking in', hint: 'They have not replied: ask how they are getting on.', topic: 'Following up on your quotation' },
  { id: 'spoke', icon: '📞', label: 'We have spoken: please approve', hint: 'You have spoken, they are happy: ask them to approve it online so you can book it in.', topic: 'Please approve your quotation' },
  { id: 'questions', icon: '❓', label: 'Any questions or changes?', hint: 'Invite questions or changes to the price or the work.', topic: 'Any questions about your quotation?' },
  { id: 'expiring', icon: '⏳', label: 'Quote runs out soon', hint: 'Remind them the quote is only valid until a date.', topic: 'Your quotation runs out soon' },
  { id: 'dates', icon: '📅', label: 'Holding a start date', hint: 'Say you are booking work in and need approval to hold a start date.', topic: 'Holding a start date for you' },
  { id: 'last', icon: '🙏', label: 'Last gentle nudge', hint: 'A polite final note before you close the quote off.', topic: 'One last note about your quotation' },
]

export interface FollowUpWords {
  customerName: string
  address?: string
  sentOn?: Date | null
  /** the day the quote stops being valid */
  validUntil?: Date | null
  style?: string
}

const longDay = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })

/** The words the follow-up starts with, to be changed as wanted. The sign-off is on the email itself. */
export function followUpMessage(q: FollowUpWords): string {
  const where = (q.address || '').split(/[\n,]/)[0].trim()
  const when = q.sentOn ? ` on ${longDay(q.sentOn)}` : ''
  const forWorks = where ? ` for the works at ${where}` : ''
  const hi = `Hi ${greetingName(q.customerName)},`
  const until = q.validUntil ? `until ${longDay(q.validUntil)}` : 'for a limited time'
  const approve = 'You can approve it online using the button at the foot of this email.'
  switch (q.style) {
    case 'spoke':
      return [hi,
        `Thank you for taking the time to speak with us. I am glad you are happy with the quotation${forWorks}.`,
        `So that we can turn it into a job and get you booked in, could you please approve the quotation? ${approve} The quote is attached again in case it is useful.`,
        'If anything has changed since we spoke, just reply and let us know.'].join('\n\n')
    case 'questions':
      return [hi,
        `I just wanted to check that you have everything you need on the quotation we sent you${when}${forWorks}.`,
        'If you would like anything explained, or you would like us to change the price or the work in any way, just reply and we will go through it with you.'].join('\n\n')
    case 'expiring':
      return [hi,
        `A quick reminder that the quotation we sent you${when}${forWorks} is valid ${until}, after which our prices may need to be looked at again.`,
        `If you would like to go ahead, you can approve it using the button at the foot of this email. If you need a little longer, or have any questions, just let us know.`].join('\n\n')
    case 'dates':
      return [hi,
        `We are now planning our work for the coming weeks, and I wanted to let you know before dates fill up.`,
        `If you would like us to do the works${where ? ` at ${where}` : ''}, we can hold a start date for you as soon as the quotation is approved. ${approve}`,
        'If you would like to talk about timing first, just reply to this email.'].join('\n\n')
    case 'last':
      return [hi,
        `I have not heard back about the quotation we sent you${when}${forWorks}, so I do not want to keep bothering you.`,
        'If you would still like to go ahead, or would like to talk it over, just let us know and we will be glad to help. If not, no problem at all, and we will close the quote off for now. You are always welcome to come back to us.'].join('\n\n')
    default:
      return [hi,
        `I hope you're well. I just wanted to see how you're getting on with the quotation we sent you${when}${forWorks ? ` for the works at ${where}` : ''}.`,
        `Do you have any questions, or is there anything you would like us to change or go through?`,
        `When you have a moment, could you let us know what your next steps are?`,
      ].join('\n\n')
  }
}

export function followUpSubject(p: { companyName?: string; quoteRef?: string; address?: string; topic?: string }): string {
  const clean = (s?: string) => (s ?? '').replace(/[\r\n\t]+/g, ' ').trim()
  const ref = clean(p.quoteRef) ? ` (${clean(p.quoteRef)})` : ''
  const where = (p.address ?? '').split(/[\n,]/)[0].trim()
  return `${clean(p.companyName) || 'Your Builder'}: ${clean(p.topic).slice(0, 80) || 'Following up on your quotation'}${ref}${where ? ` for ${clean(where)}` : ''}`
}
