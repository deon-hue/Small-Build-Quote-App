// For someone who scanned the code and is not ready to fill the form in: a contact card (.vcf) to save in their phone, holding the company's phone, website and the link
// back to the form. The link keeps the tags it was opened with, so coming back later still counts for whoever showed it to them. Pure, tested.

import { cleanSrcTag } from './enquiry'
import { cleanRef } from './referrals'
import { websiteLink, phoneLink } from './sub-share'

export function returnLink(origin: string, slug: string, src: string, ref: string): string {
  const tag = src ? cleanSrcTag(src) : ''
  const who = cleanRef(ref)
  const q = [tag && `src=${tag}`, who && `ref=${who}`].filter(Boolean).join('&')
  return `${origin.replace(/\/+$/, '')}/enquiry/${slug}${q ? `?${q}` : ''}`
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[,;]/g, m => '\\' + m)

export function contactCard(c: { name: string; phone: string; website: string; link: string }): string {
  const name = esc(c.name.trim() || 'Builder')
  const phone = phoneLink(c.phone)?.href.slice('tel:'.length)
  const website = websiteLink(c.website)?.href
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:;;;;',
    `FN:${name}`,
    `ORG:${name}`,
    'X-ABShowAs:COMPANY',
    phone ? `TEL;TYPE=WORK,VOICE:${phone}` : '',
    website ? `URL:${website}` : '',
    `item1.URL:${c.link}`,
    'item1.X-ABLabel:Send us your job',
    `NOTE:${esc(`To send us your job: ${c.link}`)}`,
    'END:VCARD',
    '',
  ].filter((l, i, all) => l !== '' || i === all.length - 1).join('\r\n')
}
