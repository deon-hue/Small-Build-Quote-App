// Which quotes and jobs belong to a contact. A match must be certain, because it decides whose FILES are listed and who may sign: never "one name contains the other"
// or a shared surname (that put one Smith's records on another's). A quote is theirs if it carries their email or their exact name; a job if its name is exactly theirs
// or it came from a quote carrying their email. The portal's database functions use the same rule (supabase/portal-surname-fix.sql). Pure.

import { emailKey, phoneKey } from './leads'

export interface MatchContact { id?: string; name?: string | null; first?: string | null; last?: string | null; email?: string | null; phone?: string | null }
type MatchLead = { client_name?: string | null; client_email?: string | null; client_phone?: string | null }
type MatchQuote = { id?: string; clientId?: string | null; customer?: { name?: string | null; email?: string | null } | null }
type MatchJob = { client?: string | null; quoteId?: string | null; clientId?: string | null }

/** A record linked to a contact is theirs and nobody else's; undefined when it is not linked, so the name and email rules decide */
const byLink = (contact: MatchContact, record: { clientId?: string | null }) => (record.clientId && contact.id ? record.clientId === contact.id : undefined)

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
  return quotes.filter(q => byLink(contact, q) ?? (isContactEmail(contact, q.customer?.email) || isContactName(contact, q.customer?.name)))
}

/** A lead is theirs if it has their email or phone number; or their exact name, unless it carries an email or phone that says it is somebody else with that name. */
export function leadsForClient<L extends MatchLead>(contact: MatchContact, leads: L[]): L[] {
  const email = emailKey(contact.email || ''), phone = phoneKey(contact.phone || '')
  return leads.filter(l => {
    const e = emailKey(l.client_email || ''), p = phoneKey(l.client_phone || '')
    if ((e && e === email) || (p && p === phone)) return true
    const someoneElse = (e && email && e !== email) || (p && phone && p !== phone)
    return !someoneElse && isContactName(contact, l.client_name)
  })
}

export function jobsForClient<J extends MatchJob>(contact: MatchContact, jobs: J[], quotes: MatchQuote[]): J[] {
  const theirQuotes = new Set(quotes.filter(q => q.id && (byLink(contact, q) ?? isContactEmail(contact, q.customer?.email))).map(q => q.id))
  return jobs.filter(j => byLink(contact, j) ?? (isContactName(contact, j.client) || (!!j.quoteId && theirQuotes.has(j.quoteId))))
}
