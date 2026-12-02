// A copy of each quote PDF as it was emailed, so the builder can open exactly what a client was sent even after the quote has been changed since.
// Kept in the existing private 'quote-documents' bucket, in a folder of its own for the quote: <user>/<quote id>-sent/<time>_<view>.pdf. No table and no client access:
// the portal lists a quote's files from its table, which these are not in.

import type { SupabaseClient } from '@supabase/supabase-js'
import { asQuoteView } from './client-quote-view'
import type { QuoteView } from './types'

const BUCKET = 'quote-documents'

export const sentCopyFolder = (userId: string, quoteId: string) => `${userId}/${quoteId}-sent`
export const sentCopyName = (at: Date, view: QuoteView) => `${at.getTime()}_${view}.pdf`

export interface SentCopy { path: string; at: Date; view: QuoteView }

export function sentCopyFromName(folder: string, name: string): SentCopy | null {
  const m = /^(\d{10,})_([a-z_]+)\.pdf$/.exec(name)
  return m ? { path: `${folder}/${name}`, at: new Date(Number(m[1])), view: asQuoteView(m[2]) } : null
}

export async function saveSentCopy(sb: SupabaseClient, quoteId: string, view: QuoteView, pdfBase64: string, at: Date = new Date()): Promise<boolean> {
  try {
    const { data } = await sb.auth.getUser()
    if (!data.user) return false
    const bytes = Uint8Array.from(atob(pdfBase64), c => c.charCodeAt(0))
    const { error } = await sb.storage.from(BUCKET).upload(`${sentCopyFolder(data.user.id, quoteId)}/${sentCopyName(at, view)}`, new Blob([bytes], { type: 'application/pdf' }), { contentType: 'application/pdf' })
    return !error
  } catch { return false }
}

/** Newest first */
export async function listSentCopies(sb: SupabaseClient, quoteId: string): Promise<SentCopy[]> {
  try {
    const { data } = await sb.auth.getUser()
    if (!data.user) return []
    const folder = sentCopyFolder(data.user.id, quoteId)
    const { data: files } = await sb.storage.from(BUCKET).list(folder, { limit: 100 })
    return (files ?? []).map(f => sentCopyFromName(folder, f.name)).filter((x): x is SentCopy => !!x).sort((a, b) => b.at.getTime() - a.at.getTime())
  } catch { return [] }
}

export async function sentCopyUrl(sb: SupabaseClient, path: string): Promise<string | null> {
  const { data } = await sb.storage.from(BUCKET).createSignedUrl(path, 3600)
  return data?.signedUrl ?? null
}
