import type { SupabaseClient } from '@supabase/supabase-js'

/** Saves the "Client can see" tick on one job or quote file. Hands back what went wrong, or '' when saved. */
export async function setShownToClient(sb: SupabaseClient, table: 'job_attachments' | 'quote_documents', id: string, shown: boolean): Promise<string> {
  const { data, error } = await sb.from(table).update({ show_to_client: shown }).eq('id', id).select('id')
  if (error) return `That tick could not be saved: ${error.message}`
  if (!data?.length) return 'That tick could not be saved. Reload the page and try again.'
  return ''
}
