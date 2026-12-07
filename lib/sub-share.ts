// The QR code a subcontractor shows someone who asks about the company: it opens the company's enquiry form, tagged with the subcontractor's name so the lead says who
// brought it in. Also the company's website and phone as safe links for that form. Pure, tested.

import { cleanSrcTag } from './enquiry'

export const shareTag = (subName: string): string => cleanSrcTag(`via ${subName}`) || 'qr'

/** `ref` is their contact id: it is what ties the lead (and any bonus) to them. The name in `src` is only for the words. */
export const shareLink = (origin: string, slug: string, subName: string, ref = ''): string =>
  `${origin.replace(/\/+$/, '')}/enquiry/${slug}?src=${shareTag(subName)}${ref ? `&ref=${encodeURIComponent(ref)}` : ''}`

/** A website as typed in Company Setup, as a link that can only ever be a web address. null when it is empty or is not one. */
export function websiteLink(raw: unknown): { href: string; label: string } | null {
  const typed = typeof raw === 'string' ? raw.trim() : ''
  if (!typed || /\s/.test(typed)) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`
  try {
    const u = new URL(withScheme)
    if ((u.protocol !== 'http:' && u.protocol !== 'https:') || !u.hostname.includes('.') || u.username || u.password) return null
    return { href: u.href, label: (u.host + (u.pathname === '/' ? '' : u.pathname)).replace(/^www\./, '').replace(/\/$/, '') }
  } catch { return null }
}

/** A phone number as a tap-to-call link. null when it is empty or has too few digits to ring. */
export function phoneLink(raw: unknown): { href: string; label: string } | null {
  const typed = typeof raw === 'string' ? raw.trim() : ''
  const digits = typed.replace(/[^\d+]/g, '')
  return digits.replace(/\+/g, '').length >= 7 ? { href: `tel:${digits}`, label: typed.slice(0, 40) } : null
}
