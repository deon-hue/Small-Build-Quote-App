// The job's chat folder in the private job-documents bucket (your own folder only: the bucket's existing rules). Never linked into the client portal.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ChatStore } from './whatsapp-import'

const BUCKET = 'job-documents'
const PAGE = 1000

export function supabaseChatStore(sb: SupabaseClient, jobId: string): ChatStore {
  let folder: Promise<string> | null = null
  const root = () => (folder ??= sb.auth.getUser().then(({ data }) => {
    if (!data.user) { folder = null; throw new Error('You are signed out. Sign in and try again.') }
    return `${data.user.id}/${jobId}/whatsapp`
  }))
  return {
    async list(sub) {
      const dir = sub ? `${await root()}/${sub}` : await root()
      const names: string[] = []
      for (let offset = 0; ; offset += PAGE) {
        const { data, error } = await sb.storage.from(BUCKET).list(dir, { limit: PAGE, offset, sortBy: { column: 'name', order: 'asc' } })
        if (error || !data) throw new Error('The job’s files could not be listed. Check your connection and try again.')
        // a sub-folder comes back with no id
        names.push(...data.filter(f => f.id).map(f => f.name))
        if (data.length < PAGE) return names
      }
    },
    async put(path, data) {
      const { error } = await sb.storage.from(BUCKET).upload(`${await root()}/${path}`, data, { contentType: data.type })
      if (error) throw new Error(error.message || 'Upload failed')
    },
    async get(path) {
      const { data, error } = await sb.storage.from(BUCKET).download(`${await root()}/${path}`)
      if (error || !data) throw new Error('A saved file could not be downloaded. Check your connection and try again.')
      return data
    },
    async remove(paths) {
      const r = await root()
      const { error } = await sb.storage.from(BUCKET).remove(paths.map(p => `${r}/${p}`))
      if (error) throw new Error(error.message || 'Could not remove the files')
    },
    async urls(paths) {
      const out: Record<string, string> = {}
      if (!paths.length) return out
      const r = await root()
      const { data } = await sb.storage.from(BUCKET).createSignedUrls(paths.map(p => `${r}/${p}`), 3600)
      for (const d of data ?? []) if (d.signedUrl && d.path) out[d.path.slice(r.length + 1)] = d.signedUrl
      return out
    },
  }
}
