// A signed-in subcontractor's questions from the office about their times: GET the conversations, POST a reply (with corrected times if wanted). Only their own.

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { identifySub } from '@/lib/sub-invoice-server'
import { subQueries, subReply, QueryError } from '@/lib/sub-query-server'
import { pushToOwner } from '@/lib/push'

async function who() {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return null
  const admin = createServiceRoleClient()
  const sub = await identifySub(admin, user)
  return { admin, sub }
}

const failed = (e: unknown) => NextResponse.json({ error: (e as Error).message }, { status: e instanceof QueryError ? e.status : 500 })

export async function GET() {
  const w = await who()
  if (!w) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  if (!w.sub) return NextResponse.json({ items: [] })
  try { return NextResponse.json({ items: await subQueries(w.admin, { ownerId: w.sub.ownerId, contactId: w.sub.contact.id }) }) }
  catch (e) { return failed(e) }
}

export async function POST(req: NextRequest) {
  const w = await who()
  if (!w) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  if (!w.sub) return NextResponse.json({ error: 'Not allowed' }, { status: 403 })
  const body = await req.json().catch(() => null) as { entryId?: string; message?: unknown; startTime?: unknown; finishTime?: unknown; breakMins?: unknown } | null
  if (!body?.entryId) return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  try {
    const r = await subReply(w.admin, { ownerId: w.sub.ownerId, contactId: w.sub.contact.id }, body.entryId, body)
    const day = new Date(r.entryDate + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    // best effort: the reply is saved whatever happens here
    await pushToOwner(w.sub.ownerId, 'timesheets', { title: `${w.sub.contact.name || 'A subcontractor'} replied about ${day}`, body: (r.text || r.change).slice(0, 160), url: '/subcontractors', tag: `query-${body.entryId}` })
    return NextResponse.json({ ok: true })
  } catch (e) { return failed(e) }
}
