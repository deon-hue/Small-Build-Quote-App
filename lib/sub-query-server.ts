// The database half of a queried timesheet. The database client is passed in, so it can be tested with a stand-in. Server only.

import type { SupabaseClient } from '@supabase/supabase-js'
import { checkReply, cleanThread, officeMessage, type ReplyInput, type QueryMessage } from './sub-query'

export class QueryError extends Error { constructor(message: string, public status = 400) { super(message) } }

const NEEDS_SQL = 'Run supabase/sub-query-thread.sql in Supabase first.'
const fail = (message: string) => new QueryError(/query_thread/.test(message) ? NEEDS_SQL : message, 500)

interface Entry { id: string; user_id: string; contact_id: string | null; sub_contract_id: string | null; job_id: string | null; entry_date: string; status: string; start_time: string | null; finish_time: string | null; break_mins: number | null; query_thread?: unknown }

async function contactOf(db: SupabaseClient, e: Pick<Entry, 'contact_id' | 'sub_contract_id'>): Promise<string | null> {
  if (e.contact_id) return e.contact_id
  if (!e.sub_contract_id) return null
  const { data } = await db.from('sub_contracts').select('contact_id').eq('id', e.sub_contract_id).maybeSingle()
  return (data?.contact_id as string | null) ?? null
}

/** The office asks about a timesheet. `db` is the office's own sign-in, so row security limits it to their own rows. */
export async function officeQuery(db: SupabaseClient, entryId: string, raw: unknown, now: Date = new Date()): Promise<{ ownerId: string; contactId: string | null; entryDate: string; text: string }> {
  const message = officeMessage(raw, now)
  const { data, error } = await db.from('sub_time_entries').select('*').eq('id', entryId).maybeSingle()
  if (error) throw fail(error.message)
  const e = data as Entry | null
  if (!e) throw new QueryError('That timesheet could not be found.', 404)
  if (e.status !== 'submitted' && e.status !== 'queried') throw new QueryError('That timesheet has already been dealt with. Refresh the page.', 409)
  const { error: upErr } = await db.from('sub_time_entries').update({ status: 'queried', admin_notes: message.text, query_thread: [...cleanThread(e.query_thread), message] }).eq('id', entryId)
  if (upErr) throw fail(upErr.message)
  return { ownerId: e.user_id, contactId: await contactOf(db, e), entryDate: e.entry_date, text: message.text }
}

export interface SubQueryItem { id: string; date: string; job: string; status: string; start: string; finish: string; breakMins: number; thread: QueryMessage[] }

/** The signed-in subcontractor's own timesheets that have a conversation: the ones waiting for them, and any answered in the last 30 days. */
export async function subQueries(admin: SupabaseClient, sub: { ownerId: string; contactId: string }, now: Date = new Date()): Promise<SubQueryItem[]> {
  const since = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10)
  const { data: contracts } = await admin.from('sub_contracts').select('id').eq('user_id', sub.ownerId).eq('contact_id', sub.contactId)
  const mine = new Set((contracts ?? []).map(c => c.id as string))
  const { data, error } = await admin.from('sub_time_entries').select('*').eq('user_id', sub.ownerId).in('status', ['queried', 'submitted', 'approved', 'rejected']).order('entry_date', { ascending: false }).limit(400)
  if (error) throw fail(error.message)
  const rows = ((data ?? []) as Entry[]).filter(e => (e.contact_id === sub.contactId || (!!e.sub_contract_id && mine.has(e.sub_contract_id)))
    && (e.status === 'queried' || (e.entry_date >= since && cleanThread(e.query_thread).length > 0)))
  const jobIds = [...new Set(rows.map(r => r.job_id).filter((x): x is string => !!x))]
  const { data: jobs } = jobIds.length ? await admin.from('jobs').select('id, client, address').eq('user_id', sub.ownerId).in('id', jobIds) : { data: [] }
  const jobName = (id: string | null) => { const j = (jobs ?? []).find(x => x.id === id); return j ? [j.address, j.client].filter(Boolean)[0] as string : '' }
  return rows.map(e => ({
    id: e.id, date: e.entry_date, job: jobName(e.job_id), status: e.status,
    start: (e.start_time ?? '').slice(0, 5), finish: (e.finish_time ?? '').slice(0, 5), breakMins: Number(e.break_mins) || 0,
    thread: cleanThread(e.query_thread),
  })).sort((a, b) => Number(b.status === 'queried') - Number(a.status === 'queried') || b.date.localeCompare(a.date))
}

/** The subcontractor answers: their words and any corrected times go on the SAME timesheet, which goes back to waiting for approval. */
export async function subReply(admin: SupabaseClient, sub: { ownerId: string; contactId: string }, entryId: string, input: ReplyInput, now: Date = new Date()): Promise<{ entryDate: string; text: string; change: string }> {
  const { data, error } = await admin.from('sub_time_entries').select('*').eq('id', entryId).eq('user_id', sub.ownerId).maybeSingle()
  if (error) throw fail(error.message)
  const e = data as Entry | null
  if (!e || (await contactOf(admin, e)) !== sub.contactId) throw new QueryError('That timesheet could not be found.', 404)
  if (e.status !== 'queried') throw new QueryError('This one has already been sent back or dealt with.', 409)
  let reply
  try { reply = checkReply(input, e, now) } catch (x) { throw new QueryError((x as Error).message) }
  const { data: done, error: upErr } = await admin.from('sub_time_entries')
    .update({ status: 'submitted', admin_notes: null, query_thread: [...cleanThread(e.query_thread), reply.message], ...(reply.times ?? {}) })
    .eq('id', entryId).eq('status', 'queried').select('id')
  if (upErr) throw fail(upErr.message)
  if (!done?.length) throw new QueryError('This one has already been sent back or dealt with.', 409)
  return { entryDate: e.entry_date, text: reply.message.text, change: reply.message.change ?? '' }
}

/** How many of their timesheets are waiting for an answer: the number for their app's icon. */
export async function waitingCount(admin: SupabaseClient, ownerId: string, contactId: string): Promise<number> {
  const { data: contracts } = await admin.from('sub_contracts').select('id').eq('user_id', ownerId).eq('contact_id', contactId)
  const mine = new Set((contracts ?? []).map(c => c.id as string))
  const { data } = await admin.from('sub_time_entries').select('contact_id, sub_contract_id').eq('user_id', ownerId).eq('status', 'queried')
  return (data ?? []).filter(e => e.contact_id === contactId || (!!e.sub_contract_id && mine.has(e.sub_contract_id as string))).length
}

/** The sign-in(s) a subcontractor contact uses, so an alert can go to their phone. */
export async function subUserIds(admin: SupabaseClient, ownerId: string, contactId: string): Promise<string[]> {
  const { data: c } = await admin.from('clients').select('email').eq('id', contactId).eq('user_id', ownerId).maybeSingle()
  const email = String(c?.email ?? '').trim().toLowerCase()
  if (!email) return []
  const { data: profiles } = await admin.from('profiles').select('id').eq('admin_user_id', ownerId).eq('role', 'subcontractor')
  const found = await Promise.all((profiles ?? []).map(async p => {
    const { data } = await admin.auth.admin.getUserById(p.id as string)
    return data?.user?.email?.toLowerCase() === email ? (p.id as string) : null
  }))
  return found.filter((x): x is string => !!x)
}
