// Where saved roof cutting lists are kept. The screen is given a store, so the builder's job window (the table, by row security) and, later, the subcontractor
// portal (through the server) share one screen, and a test can stand one in.

import type { SupabaseClient } from '@supabase/supabase-js'
import { cleanForm, type RoofCutForm } from './roof-cut-form'

export interface CutListRow { id: string; name: string; form: RoofCutForm; updatedAt: string; updatedBy: string }
export interface CutListStore {
  /** setupNeeded: the table is not there yet (roof-cut-lists.sql has not been run) */
  list(): Promise<{ rows: CutListRow[]; setupNeeded?: boolean }>
  save(row: { id?: string; name: string; form: RoofCutForm }): Promise<CutListRow>
  remove(id: string): Promise<void>
}

export const isMissingTable = (message: string): boolean => /does not exist|schema cache|PGRST205|42P01/i.test(message)

export function rowFrom(r: Record<string, unknown>): CutListRow {
  return { id: String(r.id ?? ''), name: typeof r.name === 'string' ? r.name : '', form: cleanForm(r.form), updatedAt: typeof r.updated_at === 'string' ? r.updated_at : '', updatedBy: typeof r.updated_by === 'string' ? r.updated_by : '' }
}

/** the builder's own store: the roof_cut_lists table for one job */
export function builderCutListStore(sb: SupabaseClient, jobId: string, by: string): CutListStore {
  return {
    async list() {
      const { data, error } = await sb.from('roof_cut_lists').select('*').eq('job_id', jobId).order('created_at', { ascending: true })
      if (error) { if (isMissingTable(error.message)) return { rows: [], setupNeeded: true }; throw new Error(error.message) }
      return { rows: (data ?? []).map(r => rowFrom(r as Record<string, unknown>)) }
    },
    async save(row) {
      const values = { name: row.name.trim().slice(0, 120), form: row.form, updated_by: by.slice(0, 120), updated_at: new Date().toISOString() }
      const q = row.id
        ? sb.from('roof_cut_lists').update(values).eq('id', row.id).select('*').single()
        : sb.from('roof_cut_lists').insert({ ...values, job_id: jobId }).select('*').single()
      const { data, error } = await q
      if (error || !data) throw new Error(error && isMissingTable(error.message) ? 'Saving is not set up yet: run supabase/roof-cut-lists.sql.' : (error?.message ?? 'Not saved'))
      return rowFrom(data as Record<string, unknown>)
    },
    async remove(id) {
      const { error } = await sb.from('roof_cut_lists').delete().eq('id', id)
      if (error) throw new Error(error.message)
    },
  }
}

/** the subcontractor portal's store: through the server (app/api/sub-portal/roof-cuts), which checks they are allowed. A subcontractor cannot delete a list. */
export function portalCutListStore(jobId: string, fetcher: typeof fetch = fetch): CutListStore {
  const fail = async (res: Response, fallback: string) => { const j = await res.json().catch(() => null) as { error?: string } | null; return new Error(j?.error || fallback) }
  return {
    async list() {
      const res = await fetcher(`/api/sub-portal/roof-cuts?job=${encodeURIComponent(jobId)}`)
      if (!res.ok) throw await fail(res, 'Could not load the cutting lists.')
      const j = await res.json() as { rows?: unknown[]; setupNeeded?: boolean }
      return { rows: (j.rows ?? []).map(r => rowFrom({ ...(r as Record<string, unknown>), updated_at: (r as Record<string, unknown>).updatedAt, updated_by: (r as Record<string, unknown>).updatedBy })), setupNeeded: !!j.setupNeeded }
    },
    async save(row) {
      const res = await fetcher('/api/sub-portal/roof-cuts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobId, id: row.id, name: row.name, form: row.form }) })
      if (!res.ok) throw await fail(res, 'Not saved. Check your signal and try again.')
      const r = ((await res.json()) as { row: Record<string, unknown> }).row
      return rowFrom({ ...r, updated_at: r.updatedAt, updated_by: r.updatedBy })
    },
    async remove() { throw new Error('Ask the office to delete a cutting list.') },
  }
}
