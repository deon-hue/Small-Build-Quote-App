// The Roof cutting list for a signed-in subcontractor: only one whose contact card has 'Can use the roof cutting list' ticked, and only on their builder's jobs
// that are on site. GET with no job says whether they may use it; GET ?job= lists that job's cutting lists; POST saves one (new, or over one already there).
// A subcontractor cannot delete a list. Nothing here is priced. The table is read and written with the server's key after these checks (rules: lib/roof-cut-access.ts).

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { identifySub } from '@/lib/sub-invoice-server'
import { canUseRoofCuts, checkCutSave, isUuid, jobOpenToSubs } from '@/lib/roof-cut-access'
import { isMissingTable, rowFrom } from '@/lib/roof-cut-store'

async function who() {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return { status: 401 as const }
  const admin = createServiceRoleClient()
  const sub = await identifySub(admin, user)
  if (!sub) return { status: 403 as const }
  const { data: c } = await admin.from('clients').select('portal_settings').eq('id', sub.contact.id).eq('user_id', sub.ownerId).maybeSingle()
  if (!canUseRoofCuts(c?.portal_settings)) return { status: 403 as const }
  return { status: 200 as const, admin, ownerId: sub.ownerId, name: sub.contact.name || user.email || 'Subcontractor' }
}

const refused = (status: 401 | 403) => NextResponse.json({ error: status === 401 ? 'Not signed in' : 'The roof cutting list is not switched on for you. Ask the office.', allowed: false }, { status })

export async function GET(req: Request) {
  const w = await who()
  if (w.status !== 200) return w.status === 401 ? refused(401) : NextResponse.json({ allowed: false })
  const jobId = new URL(req.url).searchParams.get('job')
  if (!jobId) return NextResponse.json({ allowed: true })
  if (!isUuid(jobId)) return NextResponse.json({ error: 'Choose the job first.' }, { status: 400 })
  const { data: job } = await w.admin.from('jobs').select('id, stage, archived').eq('id', jobId).eq('user_id', w.ownerId).maybeSingle()
  if (!job || !jobOpenToSubs(job)) return NextResponse.json({ error: 'That job is not open to you.' }, { status: 404 })
  const { data, error } = await w.admin.from('roof_cut_lists').select('*').eq('job_id', jobId).eq('user_id', w.ownerId).order('created_at', { ascending: true })
  if (error) return isMissingTable(error.message) ? NextResponse.json({ allowed: true, rows: [], setupNeeded: true }) : NextResponse.json({ error: 'Could not load the cutting lists.' }, { status: 500 })
  return NextResponse.json({ allowed: true, rows: (data ?? []).map(r => rowFrom(r as Record<string, unknown>)) })
}

export async function POST(req: Request) {
  const w = await who()
  if (w.status !== 200) return refused(w.status)
  const body = await req.json().catch(() => null)
  const save = checkCutSave(body)
  if (typeof save === 'string') return NextResponse.json({ error: save }, { status: 400 })
  const { data: job } = await w.admin.from('jobs').select('id, stage, archived').eq('id', save.jobId).eq('user_id', w.ownerId).maybeSingle()
  if (!job || !jobOpenToSubs(job)) return NextResponse.json({ error: 'That job is not open to you.' }, { status: 404 })
  const values = { name: save.name, form: save.form, updated_by: w.name.slice(0, 120), updated_at: new Date().toISOString() }
  // a list is only ever changed on the job it belongs to, and only one of this builder's
  const q = save.id
    ? w.admin.from('roof_cut_lists').update(values).eq('id', save.id).eq('job_id', save.jobId).eq('user_id', w.ownerId).select('*').maybeSingle()
    : w.admin.from('roof_cut_lists').insert({ ...values, job_id: save.jobId, user_id: w.ownerId }).select('*').maybeSingle()
  const { data, error } = await q
  if (error) return NextResponse.json({ error: isMissingTable(error.message) ? 'Saving is not set up yet. Ask the office.' : 'Not saved. Try again.' }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'That cutting list could not be found. It may have been deleted.' }, { status: 404 })
  return NextResponse.json({ row: rowFrom(data as Record<string, unknown>) })
}
