// What a signed-in subcontractor's "Share our details" screen needs: their company's enquiry form link name, their own name and contact id for the link, and the people they have brought in
// (a first name, when, how far it has got and their bonus: lib/referrals.ts). Nothing else about the company or those people.

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { identifySub } from '@/lib/sub-invoice-server'
import { broughtList, type ReferralRow } from '@/lib/referrals'

export async function GET() {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const admin = createServiceRoleClient()
  const sub = await identifySub(admin, user)
  if (!sub) return NextResponse.json({ slug: null })
  const { data, error } = await admin.from('settings').select('company_name, enquiry_slug, enquiry_enabled').eq('user_id', sub.ownerId).maybeSingle()
  const mine = await admin.from('quote_requests').select('client_name, created_at, status, referral_bonus, referral_paid_on')
    .eq('user_id', sub.ownerId).eq('referred_by', sub.contact.id).order('created_at', { ascending: false }).limit(100)
  const brought = broughtList(mine.error ? [] : ((mine.data ?? []) as ReferralRow[]))   // an error: supabase/sub-referrals.sql has not been run
  const slug = !error && data?.enquiry_slug && data.enquiry_enabled !== false ? data.enquiry_slug : null
  return NextResponse.json({ slug, companyName: data?.company_name || '', subName: sub.contact.name, ref: sub.contact.id, brought })
}
