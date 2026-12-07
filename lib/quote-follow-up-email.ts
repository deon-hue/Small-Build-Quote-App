// The follow-up email about a quote. Every string given here is ALREADY HTML-safe (the route escapes what was typed), as for the other templates.

import { BRAND, emailShell, emailPara, emailButton, emailCard, emailNotice, emailContact } from './email-layout'

export interface FollowUpEmailInput {
  company: string
  quoteRef?: string
  jobType: string
  jobAddress?: string
  /** the price as words, e.g. "£12,000.00 inc. VAT"; '' to leave it off */
  total?: string
  /** the builder's words, greeting included; a blank line starts a new paragraph */
  message: string
  attached: boolean
  portalUrl?: string
  phone?: string
  email?: string
}

export function buildFollowUpEmail(i: FollowUpEmailInput): string {
  const paragraphs = i.message.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
  return emailShell({
    company: i.company, kicker: 'Quotation', title: 'About your quotation', ref: i.quoteRef,
    body: [
      ...paragraphs.map(p => emailPara(p.replace(/\n/g, '<br>'))),
      emailCard(`<div style="font-weight:700;font-size:16px;color:${BRAND.ink};margin-bottom:6px">${i.jobType}</div>
        <div style="font-size:13px;color:${BRAND.muted}">${i.jobAddress || ''}</div>
        ${i.total ? `<div style="font-size:22px;font-weight:700;color:${BRAND.ink};margin-top:12px">${i.total}</div>` : ''}`),
      i.attached ? emailNotice('📎 <strong>Your quotation is attached again</strong> as a PDF, so you have it to hand.') : '',
      i.portalUrl ? emailButton(i.portalUrl, 'View your quote online →', 'View your quote, ask questions and reply in your secure client portal.') : '',
      emailContact('You can reply to this email, or get in touch on the details below.', i.phone, i.email),
    ].filter(Boolean).join('\n      '),
  })
}
