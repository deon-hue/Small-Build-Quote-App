'use client'

// The files the signed-in client has been shown on their jobs and quotes, fetched once and shared by the menu, the dashboard and the "Photos & documents" page.
// The database only hands over ticked files and marks each one `shown` (supabase/portal-file-visibility.sql). A file without the mark came from the older database function, which hands over everything,
// so it is left off this tab: nothing can appear here that was not ticked.

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { usePortal } from '@/contexts/PortalContext'
import { groupPortalFiles, type FileGroup, type FileSource, type PortalFile } from '@/lib/portal-files'
import { jobDisplayTitle, quoteDisplayTitle } from '@/lib/utils'

const Ctx = createContext<{ groups: FileGroup[]; loading: boolean }>({ groups: [], loading: true })
export const usePortalFiles = () => useContext(Ctx)

async function shownFiles(url: string): Promise<PortalFile[]> {
  try {
    const r = await fetch(url)
    const d = r.ok ? await r.json() : []
    return Array.isArray(d) ? d.filter(f => f?.shown === true) : []
  } catch { return [] }
}

export function PortalFilesProvider({ children }: { children: React.ReactNode }) {
  const { jobs, quotes, clientSettings, loading: portalLoading } = usePortal()
  const showQuotes = clientSettings.showQuotesTab !== false
  const [state, setState] = useState<{ groups: FileGroup[]; loading: boolean }>({ groups: [], loading: true })
  // the portal refreshes every minute with new lists: only fetch again when a job or quote has actually come or gone
  const key = `${jobs.map(j => j.id).join(',')}|${showQuotes ? quotes.map(q => q.id).join(',') : ''}`
  const latest = useRef({ jobs, quotes, showQuotes })
  latest.current = { jobs, quotes, showQuotes }

  useEffect(() => {
    if (portalLoading) return
    let live = true
    const { jobs, quotes, showQuotes } = latest.current
    ;(async () => {
      const jobSources: FileSource[] = await Promise.all(jobs.map(async j => ({ id: j.id, title: jobDisplayTitle(j), subtitle: j.address || '', files: await shownFiles(`/api/portal/job-attachments?jobId=${j.id}`) })))
      const quoteSources: FileSource[] = await Promise.all((showQuotes ? quotes : []).map(async q => ({ id: q.id, title: quoteDisplayTitle(q) || 'Quote', subtitle: q.ref ? `Quote ${q.ref}` : 'Quote', files: await shownFiles(`/api/portal/quote-documents?quoteId=${q.id}`) })))
      if (live) setState({ groups: groupPortalFiles(jobSources, quoteSources), loading: false })
    })()
    return () => { live = false }
  }, [key, portalLoading])

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>
}
