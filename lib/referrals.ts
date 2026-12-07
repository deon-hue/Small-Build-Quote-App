// A subcontractor who brought a lead in (their QR code was scanned, or the builder says so on the lead) and the bonus the builder gives for it. Pure, tested.
// The data is three columns on the lead (supabase/sub-referrals.sql): referred_by (their contact), referral_bonus (typed by the builder), referral_paid_on.
// Nothing here pays anybody: it is only the record.

import { leadStatusOf, type LeadStatus } from './leads'

/** The contact id in a link, or '' if it is not one */
export const cleanRef = (v: unknown): string =>
  typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.trim()) ? v.trim().toLowerCase() : ''

export const bonusOf = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
  return Number.isFinite(n) && n > 0 && n < 1_000_000 ? Math.round(n * 100) / 100 : null
}

export const bonusMoney = (n: number): string => '£' + n.toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })

const day = (d: string) => new Date(d.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

export function bonusWords(bonus: unknown, paidOn: string | null | undefined): string {
  const n = bonusOf(bonus)
  if (paidOn) return `${n ? bonusMoney(n) + ' ' : ''}bonus paid ${day(paidOn)}`
  return n ? `${bonusMoney(n)} bonus to pay` : ''
}

/** The words the builder sees on a job or a lead */
export function referralWords(subName: string, bonus: unknown, paidOn: string | null | undefined): string {
  const b = bonusWords(bonus, paidOn)
  return `Brought in by ${subName || 'a subcontractor'}${b ? ' · ' + b : ''}`
}

export interface ReferralRow {
  client_name?: string | null
  created_at?: string | null
  status?: string | null
  referral_bonus?: number | string | null
  referral_paid_on?: string | null
}

/** What the subcontractor is shown about someone they brought in: a first name, when, how far it has got and their bonus. Never an address, a number, an email or a price. */
export interface Brought { name: string; when: string; stage: string; bonus: number | null; paidOn: string | null }

const SUB_STAGE: Record<LeadStatus, string> = {
  pending: 'Just sent in', contacted: 'We are in touch', visit: 'Visit booked', quoting: 'Being quoted', won: 'Won', lost: 'Not going ahead',
}

export function broughtList(rows: ReferralRow[]): Brought[] {
  return [...rows]
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .map(r => ({
      name: String(r.client_name || '').trim().split(/\s+/)[0] || 'Someone',
      when: r.created_at ? day(r.created_at) : '',
      stage: SUB_STAGE[leadStatusOf(r.status)],
      bonus: bonusOf(r.referral_bonus),
      paidOn: r.referral_paid_on || null,
    }))
}

export function bonusTotals(list: Brought[]): { toCome: number; paid: number } {
  const sum = (a: Brought[]) => Math.round(a.reduce((s, x) => s + (x.bonus ?? 0), 0) * 100) / 100
  return { toCome: sum(list.filter(x => !x.paidOn)), paid: sum(list.filter(x => x.paidOn)) }
}
