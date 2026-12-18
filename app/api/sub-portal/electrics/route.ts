// The Electrical schedule for a signed-in electrician: only a subcontractor whose contact card has 'Can change the electrical schedule on site' ticked, and
// only on their builder's jobs that are on site. GET with no job says whether they may use it; GET ?job= gives that job's electrics, room by room, with what the
// quote includes; POST turns the changes they tapped into a DRAFT variation on the job for the office to check. Nothing here goes to the client, and a cost price
// is never sent to the portal (the client's price for one more of each thing only when the card also ticks 'Can see the client's price for extras').
// The rows and the prices are worked out HERE from the quote: the portal only says which row and how many more or fewer (rules: lib/electrics-changes.ts).

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceRoleClient } from '@/lib/supabase/service-role'
import { identifySub } from '@/lib/sub-invoice-server'
import { isUuid, jobOpenToSubs } from '@/lib/roof-cut-access'
import { scheduleSourcesFromPhases } from '@/lib/electrics-schedule'
import { canSeeElectricsPrices, canUseElectricsSchedule, changeSheet, changeWords, checkChanges, ELECTRICS_MARKER, sellEach, variationDraft, type ChangeSection } from '@/lib/electrics-changes'
import { pushToOwner } from '@/lib/push'

async function who() {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return { status: 401 as const }
  const admin = createServiceRoleClient()
  const sub = await identifySub(admin, user)
  if (!sub) return { status: 403 as const }
  const { data: c } = await admin.from('clients').select('portal_settings').eq('id', sub.contact.id).eq('user_id', sub.ownerId).maybeSingle()
  if (!canUseElectricsSchedule(c?.portal_settings)) return { status: 403 as const }
  return { status: 200 as const, admin, ownerId: sub.ownerId, name: sub.contact.name || user.email || 'Subcontractor', showPrices: canSeeElectricsPrices(c?.portal_settings) }
}

const refused = (status: 401 | 403) => NextResponse.json({ error: status === 401 ? 'Not signed in' : 'The electrical schedule is not switched on for you. Ask the office.', allowed: false }, { status })

type Admin = ReturnType<typeof createServiceRoleClient>

/** the job (on site, this builder's) and the electrics saved on its quote */
async function jobElectrics(admin: Admin, ownerId: string, jobId: string) {
  const { data: job } = await admin.from('jobs').select('id, stage, archived, quote_id, client, address').eq('id', jobId).eq('user_id', ownerId).maybeSingle()
  if (!job || !jobOpenToSubs(job)) return { error: 'That job is not open to you.', status: 404 as const }
  if (!job.quote_id) return { error: 'This job has no quote with electrics on it.', status: 404 as const }
  const { data: q } = await admin.from('quotes').select('ref, phases, markup, vat_included').eq('id', job.quote_id).eq('user_id', ownerId).maybeSingle()
  const sources = scheduleSourcesFromPhases(Array.isArray(q?.phases) ? q.phases : [], Number(q?.markup) || 0)
  if (!q || !sources.length) return { error: "This job's quote has no electrics calculator on it.", status: 404 as const }
  return { job, quote: q, sources, vat: q.vat_included !== false }
}

export async function GET(req: Request) {
  const w = await who()
  if (w.status !== 200) return w.status === 401 ? refused(401) : NextResponse.json({ allowed: false })
  const jobId = new URL(req.url).searchParams.get('job')
  if (!jobId) return NextResponse.json({ allowed: true, showPrices: w.showPrices })
  if (!isUuid(jobId)) return NextResponse.json({ error: 'Choose the job first.' }, { status: 400 })
  const e = await jobElectrics(w.admin, w.ownerId, jobId)
  if ('error' in e) return NextResponse.json({ allowed: true, showPrices: w.showPrices, error: e.error }, { status: e.status })

  const sheet = changeSheet(e.sources)
  // never the cost: the client's price for one more only when the card allows it
  const strip = (s: ChangeSection) => ({
    title: s.title,
    rows: s.rows.map(r => ({ key: r.key, item: r.item, included: r.included, ...(w.showPrices ? { price: sellEach(r, e.vat) } : {}) })),
    more: s.more.map(r => ({ key: r.key, item: r.item, included: 0, ...(w.showPrices ? { price: sellEach(r, e.vat) } : {}) })),
  })

  const { data: sent } = await w.admin.from('variations').select('ref, title, status, created_at, items').eq('job_id', jobId).eq('user_id', w.ownerId).ilike('notes', `${ELECTRICS_MARKER}%`).order('created_at', { ascending: false }).limit(20)
  const sentOut = (sent ?? []).map(v => ({
    ref: v.ref as string, title: v.title as string, status: v.status as string, at: v.created_at as string,
    lines: (Array.isArray(v.items) ? v.items : []).map((i: { desc?: string; qty?: number; rate?: number }) => `${(i.rate ?? 0) < 0 ? '−' : '+'}${i.qty ?? 0} ${String(i.desc ?? '').replace(/^(Extra|Less): /, '')}`),
  }))

  return NextResponse.json({
    allowed: true, showPrices: w.showPrices, vat: e.vat, address: e.job.address, quoteRef: e.quote.ref,
    rooms: sheet.rooms.map(strip), house: sheet.house ? strip(sheet.house) : null, sent: sentOut,
  })
}

export async function POST(req: Request) {
  const w = await who()
  if (w.status !== 200) return refused(w.status)
  const body = await req.json().catch(() => null) as { jobId?: unknown; changes?: unknown; note?: unknown } | null
  if (!body || !isUuid(body.jobId)) return NextResponse.json({ error: 'Choose the job first.' }, { status: 400 })
  const e = await jobElectrics(w.admin, w.ownerId, body.jobId)
  if ('error' in e) return NextResponse.json({ error: e.error }, { status: e.status })

  const checked = checkChanges(changeSheet(e.sources), body.changes)
  if (typeof checked === 'string') return NextResponse.json({ error: checked }, { status: 400 })

  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/London' })
  const note = typeof body.note === 'string' ? body.note : ''
  const draft = variationDraft(checked, e.vat, { by: w.name, date, note })

  // a reference not already used by this builder (the same kind the office's own variations get)
  let ref = ''
  for (let i = 0; i < 6 && !ref; i++) {
    const tryRef = 'VAR-' + String(Math.floor(Math.random() * 9000) + 1000)
    const { data: clash } = await w.admin.from('variations').select('id').eq('user_id', w.ownerId).eq('ref', tryRef).maybeSingle()
    if (!clash) ref = tryRef
  }
  if (!ref) return NextResponse.json({ error: 'Not saved. Try again.' }, { status: 500 })

  const { data, error } = await w.admin.from('variations').insert({
    user_id: w.ownerId, job_id: body.jobId, ref, title: draft.title, description: draft.description, status: 'draft',
    items: draft.items, markup: draft.markup, vat_included: draft.vatIncluded, total: draft.total, notes: draft.notes, locked: false,
    client_approved_at: null, client_approved_by: null, client_rejected_at: null, client_rejection_reason: null, sent_at: null, resent_at: null,
  }).select('id, ref').single()
  if (error || !data) return NextResponse.json({ error: 'Not saved. Try again.' }, { status: 500 })

  try {
    await pushToOwner(w.ownerId, 'sub_notes', {
      title: `Electrical changes from ${w.name}`,
      body: `${e.job.client ? e.job.client + ': ' : ''}${checked.length} change${checked.length === 1 ? '' : 's'} are waiting as a draft variation (${data.ref}). Check it before it goes to the client.`,
      url: '/jobs', tag: `elec-${data.id}`,
    })
  } catch { /* the draft is saved; the alert is a bonus */ }

  return NextResponse.json({ ok: true, ref: data.ref, lines: checked.map(changeWords) })
}
