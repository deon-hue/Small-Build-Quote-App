// The company's contact card, to save in a phone (lib/contact-card.ts). Public, and holds only what the enquiry page already shows, plus the link back to that page.

import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { siteOrigin } from '@/lib/site-origin'
import { companyForSlug } from '@/lib/enquiry-submit'
import { contactCard, returnLink } from '@/lib/contact-card'

export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params
  let sb
  try { sb = createServiceRoleClient() } catch { return new NextResponse('Not available', { status: 503 }) }
  const found = await companyForSlug(sb, slug)
  if (!found.ok || !found.company.enabled) return new NextResponse('Not available', { status: 404 })
  const c = found.company
  const q = req.nextUrl.searchParams
  const link = returnLink(siteOrigin(req), c.slug, q.get('src') || '', q.get('ref') || '')
  return new NextResponse(contactCard({ name: c.companyName, phone: c.phone, website: c.website, link }), {
    headers: { 'Content-Type': 'text/vcard; charset=utf-8', 'Content-Disposition': `inline; filename="${c.slug}.vcf"`, 'Cache-Control': 'no-store' },
  })
}
