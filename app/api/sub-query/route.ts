// The office queries a subcontractor's timesheet: it is marked queried with the message, and an alert goes to their phone if they have switched alerts on.

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { callerIsPortalOnly } from '@/lib/caller-role'
import { officeQuery, subUserIds, waitingCount, QueryError } from '@/lib/sub-query-server'
import { pushToUsers } from '@/lib/push'

export async function POST(req: NextRequest) {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  if (await callerIsPortalOnly(sb, user.id)) return NextResponse.json({ error: 'Not allowed' }, { status: 403 })
  const body = await req.json().catch(() => null) as { entryId?: string; message?: unknown } | null
  if (!body?.entryId) return NextResponse.json({ error: 'Bad request' }, { status: 400 })

  let q
  try { q = await officeQuery(sb, body.entryId, body.message) }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: e instanceof QueryError ? e.status : 500 }) }

  // the query is saved whatever happens to the alert
  let alerted = false
  try {
    if (q.contactId) {
      const admin = createServiceRoleClient()
      const ids = await subUserIds(admin, q.ownerId, q.contactId)
      const count = await waitingCount(admin, q.ownerId, q.contactId)
      const day = new Date(q.entryDate + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
      const r = await pushToUsers(ids, null, { title: `Question about your time on ${day}`, body: q.text.slice(0, 160), url: '/sub-portal/messages', tag: `query-${body.entryId}`, count })
      alerted = r.sent > 0
    }
  } catch (e) { console.error('[sub-query] alert failed:', e) }
  return NextResponse.json({ ok: true, alerted })
}
