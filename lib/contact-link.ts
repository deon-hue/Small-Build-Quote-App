// Which contact a quote or job is linked to (their id, kept on the record), so that a spelling difference later loses nothing. A link decides whose files and whose portal a
// record appears in, so it is only made when it is CERTAIN: one client with that email, or one with exactly that name and no email saying otherwise. Otherwise no link,
// and the name and email rules in client-match.ts apply as before. Pure.

import { emailKey } from './leads'
import { isContactName, type MatchContact } from './client-match'

export type LinkContact = MatchContact & { id: string; clientType?: string | null }
export interface Party { name?: string | null; email?: string | null }

export function contactIdFor(party: Party, contacts: LinkContact[]): string | null {
  const clients = contacts.filter(c => (c.clientType || 'client') === 'client')
  const email = emailKey(party.email || '')
  if (email) {
    const same = clients.filter(c => emailKey(c.email || '') === email)
    if (same.length === 1) return same[0].id
    if (same.length > 1) { const named = same.filter(c => isContactName(c, party.name)); return named.length === 1 ? named[0].id : null }
  }
  const named = clients.filter(c => isContactName(c, party.name))
  if (named.length !== 1) return null
  const theirs = emailKey(named[0].email || '')
  return email && theirs && theirs !== email ? null : named[0].id
}

const key = (s: string | null | undefined) => (s || '').toLowerCase().split(/\s+/).filter(Boolean).join(' ')

/** The link a record should have once saved. While its name and email are as they were, it keeps what it had (an old record with no link is left for the tidy-up to show first). */
export function linkAfterSave(previous: (Party & { clientId?: string | null }) | null, next: Party, contacts: LinkContact[]): string | null {
  if (previous && key(previous.name) === key(next.name) && key(previous.email) === key(next.email)) return previous.clientId ?? null
  return contactIdFor(next, contacts)
}

/** A new job: the contact its quote is linked to when the job carries the same name, else worked out from the name and the quote's email */
export function linkForNewJob(
  job: { client?: string | null },
  quote: { clientId?: string | null; customer?: Party | null } | undefined,
  contacts: LinkContact[],
): string | null {
  const sameName = !!quote && key(quote.customer?.name) === key(job.client)
  if (sameName && quote!.clientId) return quote!.clientId
  return contactIdFor({ name: job.client, email: sameName ? quote!.customer?.email : '' }, contacts)
}
