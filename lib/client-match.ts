// Which quotes and jobs belong to a contact. A match must be certain, because it decides whose FILES are listed and who may sign: never "one name contains the other"
// or a shared surname (that put one Smith's records on another's). A quote is theirs if it carries their email or their exact name; a job if its name is exactly theirs
// or it came from a quote carrying their email. The portal's database functions use the same rule (supabase/portal-surname-fix.sql). Pure.

export interface MatchContact { name?: string | null; first?: string | null; last?: string | null; email?: string | null }
type MatchQuote = { id?: string; customer?: { name?: string | null; email?: string | null } | null }
type MatchJob = { client?: string | null; quoteId?: string | null }

const key = (s: string | null | undefined) => (s || '').toLowerCase().split(/\s+/).filter(Boolean).join(' ')

/** The name on a record is exactly the contact's: their full name, or first and last name together. Capitals and extra spaces do not matter; a blank matches nothing. */
export function isContactName(contact: MatchContact, recordName: string | null | undefined): boolean {
  const o = key(recordName)
  if (!o) return false
  return o === key(contact.name) || o === key(`${contact.first || ''} ${contact.last || ''}`)
}

export function isContactEmail(contact: MatchContact, email: string | null | undefined): boolean {
  const e = key(email)
  return !!e && e === key(contact.email)
}

export function quotesForClient<Q extends MatchQuote>(contact: MatchContact, quotes: Q[]): Q[] {
  return quotes.filter(q => isContactEmail(contact, q.customer?.email) || isContactName(contact, q.customer?.name))
}

export function jobsForClient<J extends MatchJob>(contact: MatchContact, jobs: J[], quotes: MatchQuote[]): J[] {
  const theirQuotes = new Set(quotes.filter(q => q.id && isContactEmail(contact, q.customer?.email)).map(q => q.id))
  return jobs.filter(j => isContactName(contact, j.client) || (!!j.quoteId && theirQuotes.has(j.quoteId)))
}
