// The email a lead or contact gets when the company sends them something from the app (design ideas, photographs, a scope of works, a brief): the company's own message, with the files attached.
// Everything typed by the builder is escaped. Replies go to the company. It never adds a price, a quote or a link to anything else.

import { BRAND, emailQuotePage, emailPara, emailButton, emailLink, type EmailDetail } from './email-layout'
import { websiteLink } from './sub-share'
import { escapeHtml } from './email-brand'
import { emailParagraphs } from './sent-items'

export interface SentEmail { subject: string; html: string; text: string }

const oneLine = (s: string) => s.replace(/[\r\n\t]+/g, ' ').trim()

export function buildSentEmail(o: {
  companyName: string; firstName: string; subject: string; body: string; fileNames: string[]; phone?: string; logoUrl?: string
  /** the client portal's address, given only when this person can sign in to it (they are a contact) and the message is switched on for the portal */
  portalUrl?: string
  // the rest of the company's details, shown at the head as they are on a quote
  tagline?: string; address?: string; email?: string; website?: string; legal?: string[]
  // who it is to, and what they asked about (a lead)
  toName?: string; jobType?: string; jobAddress?: string; date?: Date
}): SentEmail {
  const company = escapeHtml(o.companyName)
  const paras = emailParagraphs({ firstName: o.firstName, body: o.body })
  const title = o.subject.trim() || 'Some information for you'
  const files = o.fileNames.length
    ? `<div style="margin:0 0 18px;padding:12px 16px;border-left:3px solid ${BRAND.lime};background:${BRAND.card};font-size:13px;line-height:1.7;color:${BRAND.ink}"><strong>Attached (${o.fileNames.length})</strong><br>${o.fileNames.map(n => escapeHtml(n)).join('<br>')}</div>`
    : ''
  const site = websiteLink(o.website)
  const web = site ? emailLink(escapeHtml(site.href), escapeHtml(site.label)) : ''
  const companyLines = [
    o.tagline ? escapeHtml(o.tagline) : '',
    o.address ? `📍 ${escapeHtml(o.address)}` : '',
    [o.email ? `📧 ${escapeHtml(o.email)}` : '', o.phone ? `📞 ${escapeHtml(o.phone)}` : '', web ? `🌐 ${web}` : ''].filter(Boolean).join(' · '),
  ].filter(Boolean)
  const toLines = [o.toName || o.firstName, o.jobAddress || ''].filter(Boolean).map(x => escapeHtml(x))
  const left: EmailDetail[] = toLines.length ? [{ heading: 'For', text: toLines.join('<br>') }] : []
  const right: EmailDetail[] = [
    { heading: 'Date', text: (o.date ?? new Date()).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' }) },
    ...(o.jobType && !/^(other|not sure)/i.test(o.jobType) ? [{ heading: 'Your enquiry', text: escapeHtml(o.jobType) }] : []),
  ]
  const html = emailQuotePage({
    company, logoUrl: o.logoUrl, companyLines, title: escapeHtml(title), left, right,
    body: [
      ...paras.map((p, i) => emailPara(escapeHtml(p).replace(/\n/g, '<br>'), i === paras.length - 1 ? 14 : 10)),
      files,
      o.portalUrl ? emailButton(escapeHtml(o.portalUrl), 'View it in your portal →', 'It is kept in your online portal, with everything else we have sent you, so you can find it again. Sign in with this email address.') : '',
      `<p style="margin:18px 0 0;font-size:13px;color:${BRAND.muted};line-height:1.6">If you have any questions, just reply to this email${o.phone ? ` or call us on <strong>${escapeHtml(o.phone)}</strong>` : ''}.</p>`,
      `<p style="margin:22px 0 0;font-size:15px;line-height:1.6;color:${BRAND.ink}">Kind regards,<br><strong>${company}</strong></p>`,
    ].filter(Boolean).join('\n      '),
    footerLines: [`<strong style="color:#ffffff">${company}</strong>`, [o.address || '', ...(o.legal ?? [])].filter(Boolean).map(x => escapeHtml(x)).join(' · '), web.replace(`color:${BRAND.limeDark}`, 'color:#a3d65c')],
  })
  const text = [...paras, o.fileNames.length ? `Attached: ${o.fileNames.join(', ')}` : '', o.portalUrl ? `You can also see this, and everything else we have sent you, in your online portal: ${o.portalUrl} (sign in with this email address).` : '', `Kind regards, ${o.companyName}`].filter(Boolean).join('\n\n')
  return { subject: oneLine(title).slice(0, 200), html, text }
}
