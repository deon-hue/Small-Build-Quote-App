// The client portal's data, with the builder's costs and margins taken out ON THE SERVER (lib/client-safe-quote.ts). The signed-in customer is read from their session;
// the database hands the raw rows only to the server (portal_data_for, supabase/portal-safe-data.sql), never to the customer's own login.

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { clientSafePortalData } from '@/lib/client-safe-quote'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function GET() {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return reply({ error: 'Not authenticated' }, 401)

  const { data, error } = await createServiceRoleClient().rpc('portal_data_for', { p_user: user.id })
  if (error) {
    // the SQL file has not been run yet: the portal then reads the database as it did before
    if (error.code === 'PGRST202' || error.code === '42883') return reply({ needsSql: true })
    console.error('[portal/data]', error.code, error.message)
    return reply({ error: 'Could not load' }, 500)
  }
  return reply(clientSafePortalData(data as Record<string, unknown>))
}
