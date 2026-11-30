// Which job and quote files a client may see, and how they are listed on the portal's "Photos & documents" tab. The database applies the same rule (supabase/portal-file-visibility.sql); this copy is for the
// builder's tick boxes and the "preview what the client sees" page, so they always agree with it. Pure: tested in __tests__/portal-files.test.ts.

export interface ShareableFile {
  category?: string | null
  mimeType?: string | null
  /** the builder's tick: true or false once chosen, null = not chosen, undefined = the database does not have the column yet */
  showToClient?: boolean | null
}

/** Where a file starts before anybody ticks it: plans and written documents are shared; photos, and any other picture not tagged as a plan, are not. */
export function startsShown(category: string | null | undefined, mimeType: string | null | undefined): boolean {
  if (category === 'plan') return true
  if (category === 'photo' || category === 'contract') return false
  return !String(mimeType ?? '').startsWith('image/')
}

/** Is the box ticked? A contract is never ticked: it has its own tab. */
export function isShownToClient(f: ShareableFile): boolean {
  if (f.category === 'contract') return false
  return typeof f.showToClient === 'boolean' ? f.showToClient : startsShown(f.category, f.mimeType)
}

export interface PortalFile { id: string; fileName: string; mimeType: string; fileSize: number; category: string; label: string; url: string | null }
export interface FileSource { id: string; title: string; subtitle?: string; files: PortalFile[] }
export interface FileGroup { key: string; title: string; subtitle: string; files: PortalFile[] }

const same = (f: PortalFile) => `${f.fileName.toLowerCase()}|${f.fileSize}`

/** One group for each job with something to show, then one for each quote. A quote's files are copied into its job when the job is made, so a quote file already listed under a job is not listed twice. */
export function groupPortalFiles(jobs: FileSource[], quotes: FileSource[]): FileGroup[] {
  const groups: FileGroup[] = []
  const inJobs = new Set<string>()
  for (const j of jobs) {
    if (!j.files.length) continue
    j.files.forEach(f => inJobs.add(same(f)))
    groups.push({ key: `job:${j.id}`, title: j.title, subtitle: j.subtitle ?? '', files: j.files })
  }
  for (const q of quotes) {
    const files = q.files.filter(f => !inJobs.has(same(f)))
    if (files.length) groups.push({ key: `quote:${q.id}`, title: q.title, subtitle: q.subtitle ?? '', files })
  }
  return groups
}

export const countFiles = (groups: FileGroup[]) => groups.reduce((n, g) => n + g.files.length, 0)
