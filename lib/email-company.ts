// The company's own details at the head and foot of an email, as they are on its quote. Every email is laid out by lib/email-layout.ts, which leaves three marked places
// (the mark, the lines under the name, and the foot); the place that sends the email fills them in here, just before it goes. An email that is not filled in still looks right,
// with the company's name and initial. Pure apart from companyDetails (which reads the company's settings and never throws).

import type { SupabaseClient } from '@supabase/supabase-js'
import { escapeHtml } from './email-brand'
import { emailLink, emailLogo, BRAND } from './email-layout'
import { companyLegalParts } from './company-legal'
import { websiteLink } from './sub-share'

export interface CompanyDetails {
  name?: string
  logoUrl?: string
  tagline?: string
  address?: string
  email?: string
  phone?: string
  website?: string
  legal?: string[]
}

function webLink(website: string | undefined, colour?: string): string {
  const site = websiteLink(website)
  if (!site) return ''
  const a = emailLink(escapeHtml(site.href), escapeHtml(site.label))
  return colour ? a.replace(`color:${BRAND.limeDark}`, `color:${colour}`) : a
}

/** The lines under the company's name, ready to put in the page */
export function companyLines(d: CompanyDetails): string[] {
  const web = webLink(d.website)
  return [
    d.tagline ? escapeHtml(d.tagline) : '',
    d.address ? `📍 ${escapeHtml(d.address)}` : '',
    [d.email ? `📧 ${escapeHtml(d.email)}` : '', d.phone ? `📞 ${escapeHtml(d.phone)}` : '', web ? `🌐 ${web}` : ''].filter(Boolean).map(x => `<span style="white-space:nowrap">${x}</span>`).join(' · '),
  ].filter(Boolean)
}

/** The address, registration numbers and website for the dark foot */
export function companyFootLines(d: CompanyDetails): string[] {
  return [[d.address || '', ...(d.legal ?? [])].filter(Boolean).map(x => escapeHtml(x)).join(' · '), webLink(d.website, '#a3d65c')].filter(Boolean)
}

/** Fills the marked places of an email built by lib/email-layout.ts */
export function brandEmail(html: string, d: CompanyDetails | null): string {
  if (!d) return html
  let out = html
  const fill = (key: string, make: (inside: string) => string) => {
    out = out.replace(new RegExp(`(<!--co-${key}-->)([\\s\\S]*?)(<!--/co-${key}-->)`), (_m, open: string, inside: string, close: string) => open + make(inside) + close)
  }
  if (d.logoUrl) fill('mark', inside => (inside.includes('<img') ? inside : emailLogo(d.logoUrl!, escapeHtml(d.name || ''))))
  fill('lines', inside => inside || companyLines(d).join('<br>'))
  fill('foot', inside => inside || companyFootLines(d).map(l => `<br>${l}`).join(''))
  return out
}

export async function companyDetails(sb: SupabaseClient, ownerId: string, origin: string): Promise<CompanyDetails | null> {
  try {
    const first = await sb.from('settings').select('company_name, phone, email, logo, tagline, address').eq('user_id', ownerId).maybeSingle()
    const st = first.data as Record<string, string | null> | null
    if (!st) return null
    // read apart: these come from supabase/company-details.sql, and without it the email still goes
    const second = await sb.from('settings').select('website, vat_number, company_number').eq('user_id', ownerId).maybeSingle()
    const more = (second.error ? null : second.data) as Record<string, string | null> | null
    const t = (v: string | null | undefined) => (v || '').trim()
    const base = (origin || '').replace(/\/+$/, '')
    return {
      name: t(st.company_name), tagline: t(st.tagline), address: t(st.address), email: t(st.email), phone: t(st.phone),
      logoUrl: base && /^data:image\/(?:png|jpe?g|gif|webp);base64,/i.test(st.logo || '') ? `${base}/api/public/company-logo/${ownerId}` : undefined,
      website: t(more?.website), legal: companyLegalParts({ vatNumber: t(more?.vat_number), companyNumber: t(more?.company_number) }),
    }
  } catch { return null }
}

/** The email with the company's details filled in. Whatever goes wrong, the email is still the email. */
export async function withCompany(sb: SupabaseClient, ownerId: string, origin: string, html: string): Promise<string> {
  return brandEmail(html, await companyDetails(sb, ownerId, origin))
}
