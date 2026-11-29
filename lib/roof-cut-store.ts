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
