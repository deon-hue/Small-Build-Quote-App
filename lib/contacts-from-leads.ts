// A lead becomes a contact once the builder ACTS on it (one typed in by hand straight away). An enquiry nobody has touched stays out of the contacts, so spam does too.
// Also the badge a contact carries (Lead, Quoted, Client, or Lost), worked out from their leads, quotes and jobs: nothing extra is stored. Pure.

import { findSamePerson, isOpenLead, leadStatusOf } from './leads'
import { isContactName, isContactEmail, leadsForClient, quotesForClient, jobsForClient, type MatchContact } from './client-match'

export interface LeadLike { client_name?: string | null; client_email?: string | null; client_phone?: string | null; project_address?: string | null; status?: string | null }
type ContactLike = MatchContact & { clientType?: string | null }

const clientsOnly = <C extends ContactLike>(contacts: C[]) => contacts.filter(c => (c.clientType || 'client') === 'client')
const person = (l: LeadLike) => ({ email: l.client_email || '', phone: l.client_phone || '' })

/** The client contact this lead already is: the same email or phone number, or the same name with nothing to say it is somebody else */
export function contactForLead<C extends ContactLike>(lead: LeadLike, contacts: C[]): C | null {
  const clients = clientsOnly(contacts)
  return findSamePerson(person(lead), clients.map(c => ({ c, email: c.email, phone: c.phone })))?.c
    ?? clients.find(c => leadsForClient(c, [lead]).length > 0) ?? null
}

/** A client with the SAME NAME who is somebody else (their email or phone differs). No contact is made automatically then: two contacts with one name would see each other's jobs. */
export function namesakeOf<C extends ContactLike>(lead: LeadLike, contacts: C[]): C | null {
  if (contactForLead(lead, contacts)) return null
  return clientsOnly(contacts).find(c => isContactName(c, lead.client_name)) ?? null
}

/** Whether acting on this lead should add a contact for it */
export function shouldMakeContact(lead: LeadLike, contacts: ContactLike[]): boolean {
  if (!(lead.client_name || '').trim()) return false
  if (!(lead.client_email || '').trim() && !(lead.client_phone || '').trim()) return false
  if (leadStatusOf(lead.status || 'pending') === 'lost') return false
  if (contactForLead(lead, contacts) || namesakeOf(lead, contacts)) return false
  // a supplier or subcontractor with this email or number is not turned into a second, client, contact behind the builder's back
  return !findSamePerson(person(lead), contacts.filter(c => (c.clientType || 'client') !== 'client'))
}

export function contactFromLead(lead: LeadLike) {
  const parts = (lead.client_name || '').trim().split(/\s+/)
  return {
    name: parts.join(' '), first: parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0] || '', last: parts.length > 1 ? parts[parts.length - 1] : '',
    phone: (lead.client_phone || '').trim(), email: (lead.client_email || '').trim().toLowerCase(), address: (lead.project_address || '').trim(),
    notes: '', paymentTerms: 'Payment on receipt', clientType: 'client' as const, addedFrom: 'lead',
  }
}

// ── The badge ──
export type ContactStage = 'lead' | 'quoted' | 'client' | 'lost' | ''
export const STAGE_LABEL: Record<Exclude<ContactStage, ''>, string> = { lead: 'Lead', quoted: 'Quoted', client: 'Client', lost: 'Lost' }

type StageQuote = { id?: string; clientId?: string | null; status?: string | null; customer?: { name?: string | null; email?: string | null } | null }
type StageJob = { client?: string | null; quoteId?: string | null; clientId?: string | null }

const ACCEPTED = ['accepted', 'approved']
const SENT = ['sent', 'declined', 'rejected']

/** Client: a job, an accepted quote or a won lead. Quoted: a quote has gone to them. Lead: an open lead, or a quote not sent yet. Lost: only lost leads. '' : none of these. */
export function contactStage(contact: MatchContact, quotes: StageQuote[], jobs: StageJob[], leads: LeadLike[]): ContactStage {
  const theirQuotes = quotesForClient(contact, quotes).filter(q => q.status !== 'deleted')
  if (jobsForClient(contact, jobs, quotes).length || theirQuotes.some(q => ACCEPTED.includes(q.status || ''))) return 'client'
  const theirLeads = leadsForClient(contact, leads)
  const stages = theirLeads.map(l => leadStatusOf(l.status || 'pending'))
  if (stages.includes('won')) return 'client'
  if (theirQuotes.some(q => SENT.includes(q.status || ''))) return 'quoted'
  if (theirLeads.some(l => isOpenLead(l.status || 'pending')) || theirQuotes.length) return 'lead'
  return theirLeads.length ? 'lost' : ''
}

// ── Xero ──
/** A contact that came from a lead goes to Xero only once they are really a customer: they have an invoice, or have accepted a quote. */
export function leadContactReadyForXero(
  contact: MatchContact,
  invoices: { client_name?: string | null; client_email?: string | null }[],
  quotes: { status?: string | null; clientId?: string | null; customer?: { name?: string | null; email?: string | null } | null }[],
): boolean {
  return invoices.some(i => isContactEmail(contact, i.client_email) || isContactName(contact, i.client_name))
    || quotesForClient(contact, quotes).some(q => ACCEPTED.includes(q.status || ''))
}
