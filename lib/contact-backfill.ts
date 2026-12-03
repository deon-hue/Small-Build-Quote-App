// The one-off tidy: which existing quotes and jobs could be linked to a contact, and which older leads should have one. It only PROPOSES; the builder ticks and presses.
// A suggestion is ticked only when it is certain and cannot take anything away from anyone's portal. Pure.

import { contactIdFor, type LinkContact } from './contact-link'
import { isContactName, isContactEmail } from './client-match'
import { emailKey, leadStatusOf } from './leads'
import { shouldMakeContact, namesakeOf, contactForLead, type LeadLike } from './contacts-from-leads'

export interface TidyQuote { id: string; ref?: string; status?: string; clientId?: string | null; jobType?: string; customer?: { name?: string | null; email?: string | null } | null }
export interface TidyJob { id: string; client?: string | null; address?: string | null; type?: string; quoteId?: string | null; clientId?: string | null }

export interface LinkRow {
  kind: 'quote' | 'job'
  id: string
  title: string
  name: string
  email: string
  /** the contact proposed, '' for none */
  suggested: string
  certain: boolean
  /** contacts worth offering first: same email, same name, or a shared last name */
  likely: string[]
  /** jobs only: the emails that can see it in a portal now (its quote's, and a client of exactly its name). Linked, only the linked contact's email will. */
  seenBy: string[]
  note: string
}

/** What linking to this contact would take out of someone's portal, '' for nothing */
export function hiddenFrom(row: Pick<LinkRow, 'seenBy'>, chosen: { email?: string | null } | undefined): string {
  if (!chosen) return ''
  const lose = row.seenBy.filter(e => e !== emailKey(chosen.email || ''))
  return lose.length ? `${lose.join(' and ')} would no longer see this job in their portal` : ''
}

const words = (s: string | null | undefined) => (s || '').toLowerCase().split(/\s+/).filter(Boolean)

function likelyFor(name: string, email: string, clients: LinkContact[]): string[] {
  const last = words(name).slice(-1)[0] || ''
  const score = (c: LinkContact) => (isContactEmail(c, email) ? 3 : isContactName(c, name) ? 2 : last.length > 1 && words(c.name).includes(last) ? 1 : 0)
  return clients.map(c => [score(c), c] as const).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).slice(0, 8).map(([, c]) => c.id)
}

export function linkRows(quotes: TidyQuote[], jobs: TidyJob[], contacts: LinkContact[]): LinkRow[] {
  const clients = contacts.filter(c => (c.clientType || 'client') === 'client')
  const rows: LinkRow[] = []
  const quoteContact = new Map<string, string>()   // what each quote is linked to, or certainly will be
  for (const q of quotes) {
    if (q.clientId) { quoteContact.set(q.id, q.clientId); continue }
    if (q.status === 'deleted') continue
    const name = q.customer?.name || '', email = q.customer?.email || ''
    const id = contactIdFor({ name, email }, clients) || ''
    if (id) quoteContact.set(q.id, id)
    rows.push({ kind: 'quote', id: q.id, title: [q.ref, q.jobType].filter(Boolean).join(' · '), name, email, suggested: id, certain: !!id, likely: likelyFor(name, email, clients), seenBy: [], note: id ? '' : 'Not certain who this is' })
  }
  for (const j of jobs) {
    if (j.clientId) continue
    const quote = quotes.find(q => q.id === j.quoteId)
    const name = j.client || ''
    const quoteEmail = emailKey(quote?.customer?.email || '')
    const sameName = !!quote && words(quote.customer?.name).join(' ') === words(name).join(' ')
    const fromQuote = sameName ? quoteContact.get(quote!.id) : undefined
    const id = fromQuote || contactIdFor({ name, email: sameName ? quoteEmail : '' }, clients) || ''
    const seenBy = [...new Set([quoteEmail, ...clients.filter(c => isContactName(c, name)).map(c => emailKey(c.email || ''))].filter(Boolean))]
    const wouldHide = !!hiddenFrom({ seenBy }, clients.find(c => c.id === id))
    rows.push({
      kind: 'job', id: j.id, title: [j.type, (j.address || '').split('\n')[0]].filter(Boolean).join(' · '), name, email: quoteEmail, suggested: id, certain: !!id && !wouldHide,
      likely: likelyFor(name, quoteEmail, clients), seenBy,
      note: id ? '' : 'Not certain who this is',
    })
  }
  return rows
}

export interface LeadContactRow { id: string; lead: LeadLike; worked: boolean; blocked: string }
export type TidyLead = LeadLike & { id: string; quote_id?: string | null; last_contact_at?: string | null; chase_on?: string | null }

/** Leads that are not a contact yet. `worked` (ticked to start): moved on from New, quoted, spoken to or given a chase date. Lost ones are left out. */
export function leadContactRows(leads: TidyLead[], contacts: LinkContact[]): LeadContactRow[] {
  return leads.filter(l => leadStatusOf(l.status || 'pending') !== 'lost' && !contactForLead(l, contacts)).flatMap(l => {
    const other = namesakeOf(l, contacts)
    if (!other && !shouldMakeContact(l, contacts)) return []
    const worked = leadStatusOf(l.status || 'pending') !== 'pending' || !!l.quote_id || !!l.last_contact_at || !!l.chase_on
    return [{ id: l.id, lead: l, worked, blocked: other ? `There is already a ${other.name} with a different email or phone` : '' }]
  })
}
