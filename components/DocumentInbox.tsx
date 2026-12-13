'use client'

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  fetchDocuments, uploadInboxFile, createInboxDocument, deleteDocument,
  readAsBase64, compressImage, compressImageFull, fetchAllCostFacts,
} from '@/lib/job-costs'
import { buildThings, findDuplicates, type DupCost, type DupMatch } from '@/lib/duplicate-docs'
import DocumentReviewModal from './DocumentReviewModal'
import { usePlanPreview, type PreviewFile } from './PlanFilePreview'
import type { InboxDocument, Job } from '@/lib/types'
import { useApp } from '@/contexts/AppContext'
import { fmtDate, jobDisplayTitle } from '@/lib/utils'
import './DocumentInbox.touch.css'

interface Props { jobs: Job[] }

const fmt = (n: number) => `£${(n || 0).toFixed(2)}`

function summary(doc: InboxDocument) {
  const ex = (doc.extraction ?? {}) as Record<string, unknown>
  const lines = Array.isArray(ex.lines) ? ex.lines as Record<string, unknown>[] : []
  const gross = Number(ex.grossAmount) || lines.reduce((s, l) => s + (Number(l.grossAmount) || 0), 0)
  return {
    supplier: String(ex.supplier || '') || doc.fileName,
    date: String(ex.docDate || ''),
    gross,
  }
}

export default function DocumentInbox({ jobs }: Props) {
  const sb = createClient()
  const { bills } = useApp()
  const billedDocMap = new Map(bills.filter(b => b.documentId).map(b => [b.documentId!, b]))
  const [userId, setUserId] = useState<string | null>(null)
  const [docs, setDocs] = useState<InboxDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(0)
  const [filter, setFilter] = useState<'all' | 'unallocated' | 'allocated' | 'archived' | 'duplicates'>('all')
  const [costs, setCosts] = useState<DupCost[]>([])
  const [search, setSearch] = useState('')
  const [openDoc, setOpenDoc] = useState<InboxDocument | null>(null)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  // Unfiltered — an already-assigned document must still show its job's real name even
  // if that job has since been archived.
  const jobOptions = jobs.map(j => ({ id: j.id, label: `${jobDisplayTitle(j)} — ${j.client}` }))
  const jobLabel = (id?: string) => id ? (jobOptions.find(j => j.id === id)?.label ?? 'job') : ''
  // What actually appears in the "assign to a job" dropdown — an archived (completed)
  // job has nothing new to allocate a document to.
  const assignableJobOptions = jobs.filter(j => !j.archived).map(j => ({ id: j.id, label: `${jobDisplayTitle(j)} — ${j.client}` }))

  const load = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await sb.auth.getUser()
    if (user) {
      setUserId(user.id)
      const [d, c] = await Promise.all([fetchDocuments(sb, user.id), fetchAllCostFacts(sb, user.id)])
      setDocs(d); setCosts(c)
    }
    setLoading(false)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load() }, [load])

  async function handleFiles(files: File[]) {
    setError('')
    const { data: { user } } = await sb.auth.getUser()
    if (!user) { setError('Not signed in — please refresh and try again.'); return }
    for (const file of files) {
      const isImage = file.type.startsWith('image/')
      const isPdf = file.type === 'application/pdf'
      if (!isImage && !isPdf) { setError(`${file.name}: unsupported type (image or PDF only).`); continue }
      if (file.size > 15 * 1024 * 1024) { setError(`${file.name}: too large (max 15 MB).`); continue }

      setUploading(n => n + 1)
      try {
        // Compress image before upload so mobile photos go up at ~300KB not ~10MB
        let uploadBlob: File | Blob = file
        let base64ForAI: string | null = null
        if (isImage) {
          try {
            const compressed = await compressImageFull(file)
            uploadBlob = compressed.blob
            base64ForAI = compressed.base64
          } catch { /* fallback: upload original */ }
        }

        const path = await uploadInboxFile(sb, user.id, uploadBlob, file.name)
        if (!path) { setError(`${file.name}: upload failed — check the "job-documents" storage bucket exists (run supabase/phase17.sql).`); continue }

        // Save document record and show it immediately — don't wait for AI
        const doc = await createInboxDocument(sb, user.id, {
          fileName: file.name, storagePath: path,
          mimeType: isImage ? 'image/jpeg' : file.type,
          fileSize: uploadBlob.size, rawExtraction: null,
        })
        if (!doc) { setError(`${file.name}: file uploaded but couldn't be saved to the inbox.`); continue }
        setDocs(prev => [doc, ...prev])

        // AI extraction runs in the background and updates the document when done
        ;(async () => {
          try {
            const b64 = base64ForAI ?? (isPdf ? await readAsBase64(file) : null)
            if (!b64 || b64.length > 9_000_000) return
            const res = await fetch('/api/extract-document', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ base64: b64, mimeType: isImage ? 'image/jpeg' : file.type, fileName: file.name }),
            })
            const data = await res.json() as { extracted?: unknown; error?: string }
            if (res.ok && data.extracted) {
              await sb.from('job_documents').update({ raw_extraction: data.extracted }).eq('id', doc.id)
              setDocs(prev => prev.map(d => d.id === doc.id ? { ...d, extraction: data.extracted as Record<string, unknown> } : d))
            }
          } catch { /* non-fatal — doc is already saved */ }
        })()
      } finally {
        setUploading(n => n - 1)
      }
    }
  }

  async function remove(doc: InboxDocument) {
    if (!confirm('Delete this document? Any costs created from it stay on the job.')) return
    await deleteDocument(sb, doc)
    setDocs(prev => prev.filter(d => d.id !== doc.id))
  }

  async function archiveDoc(doc: InboxDocument) {
    await sb.from('job_documents').update({ status: 'archived' }).eq('id', doc.id)
    setDocs(prev => prev.map(d => d.id === doc.id ? { ...d, status: 'archived' } : d))
  }

  // a look at a document without opening it: rest the mouse on 👁, or click it for a big one
  const preview = usePlanPreview(true, { failNote: 'Press Open to see the document.', buttonClass: 'btn-sm btn-outline', hoverWidth: 560, hoverHeight: 720 })
  const previewOf = (d: InboxDocument): PreviewFile => ({
    key: d.id, name: d.fileName, mime: d.mimeType, size: d.fileSize,
    load: async () => (await sb.storage.from('job-documents').download(d.storagePath)).data,
  })

  // double-ups: each document against every other document (archived too), bill and job cost
  const things = useMemo(() => buildThings(docs, bills, costs), [docs, bills, costs])
  const dupes = useMemo(() => {
    const map = new Map<string, DupMatch[]>()
    for (const t of things) {
      if (!t.docId) continue
      const found = findDuplicates(t, things)
      if (found.length) map.set(t.docId, found)
    }
    return map
  }, [things])
  const chips = ['all', 'unallocated', 'allocated', 'archived', 'duplicates'] as const
  const chipLabel = (k: typeof chips[number]) => k === 'duplicates' && dupes.size ? `⚠ duplicates (${dupes.size})` : k

  // "not a duplicate" is remembered on the document itself; null forgets it again
  async function notDuplicate(doc: InboxDocument, key: string | null) {
    const saidBy = (d: InboxDocument) => Array.isArray(d.extraction?.notDuplicate) ? d.extraction!.notDuplicate as string[] : []
    const extraction = { ...(doc.extraction ?? {}), notDuplicate: key ? [...saidBy(doc), key] : [] }
    // forgetting also clears it where the OTHER document said it about this one
    const others = key ? [] : docs.filter(d => saidBy(d).includes(`doc:${doc.id}`))
    const changes = [{ id: doc.id, extraction }, ...others.map(d => ({ id: d.id, extraction: { ...d.extraction!, notDuplicate: saidBy(d).filter(k => k !== `doc:${doc.id}`) } }))]
    setDocs(prev => prev.map(d => { const c = changes.find(x => x.id === d.id); return c ? { ...d, extraction: c.extraction } : d }))
    setOpenDoc(prev => prev?.id === doc.id ? { ...prev, extraction } : prev)
    for (const c of changes) {
      const { error: saveError } = await sb.from('job_documents').update({ raw_extraction: c.extraction }).eq('id', c.id)
      if (saveError) setError('Could not remember that: ' + saveError.message)
    }
  }

  const shown = docs.filter(d => {
    if (filter === 'duplicates') { if (!dupes.has(d.id)) return false }
    else if (filter === 'all' ? d.status === 'archived' : d.status !== filter) return false
    if (search.trim()) {
      const q = search.toLowerCase()
      const s = summary(d)
      const job = jobLabel(d.jobId ?? undefined)
      const grossStr = s.gross ? s.gross.toFixed(2) : ''
      if (!s.supplier.toLowerCase().includes(q) && !s.date.includes(q) && !job.toLowerCase().includes(q) && !d.fileName.toLowerCase().includes(q) && !grossStr.includes(q.replace('£', ''))) return false
    }
    return true
  })
  const shownTotal = shown.reduce((sum, d) => sum + summary(d).gross, 0)
  const unallocatedCount = docs.filter(d => d.status === 'unallocated').length

  return (
    <div className="card tp-plain">
      {/* Phone/tablet header, numbers, search and chips (hidden on desktop by CSS) */}
      <div className="tp-head">
        <div>
          <div className="tp-kicker">Money</div>
          <h1 className="tp-title">Documents</h1>
        </div>
        <button className="tp-btn" onClick={() => fileRef.current?.click()} disabled={uploading > 0}>
          {uploading > 0 ? `Uploading ${uploading}…` : '📷 Scan / upload'}
        </button>
      </div>
      <div className="tp-stats">
        <div className="tp-stat"><span>To allocate</span><b>{unallocatedCount}</b><em>Unallocated documents</em></div>
        <div className="tp-stat"><span>Showing</span><b>{shown.length}</b><em>{filter === 'all' ? 'archived' : filter}</em></div>
        <div className="tp-stat"><span>Total</span><b>{fmt(shownTotal)}</b><em>Of shown documents</em></div>
      </div>
      <input className="tp-search" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search supplier, date, job…" />
      <div className="tp-chips">
        {chips.map(fk => (
          <button key={fk} className={`tp-chip${filter === fk ? ' on' : ''}`} onClick={() => setFilter(fk)} style={{ textTransform: 'capitalize' }}>{chipLabel(fk)}</button>
        ))}
      </div>
      <div className="card-hd tp-hide" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span>📥 Document Inbox{unallocatedCount > 0 ? ` · ${unallocatedCount} to allocate` : ''}</span>
      </div>
      <div className="di-body" style={{ padding: '16px 20px' }}>
        <p className="tp-hide" style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--muted)' }}>
          Scan or upload supplier invoices, receipts and delivery notes here. Open each one to check the details and allocate it to a job.
        </p>

        <div className="tp-hide" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple style={{ display: 'none' }}
            onChange={e => { const fs = e.target.files ? Array.from(e.target.files) : []; e.target.value = ''; if (fs.length) handleFiles(fs) }} />
          <button className="btn btn-primary" onClick={() => fileRef.current?.click()} disabled={uploading > 0}>
            {uploading > 0 ? `Uploading ${uploading}…` : '📷 Scan / Upload'}
          </button>
          {/* The search box has a ✕ inside it (shown once something is typed) that clears it; Esc does the same */}
          <div style={{ flex: 1, minWidth: 160, position: 'relative', display: 'flex' }}>
            <input
              ref={searchRef}
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape' && search) { e.preventDefault(); setSearch('') } }}
              placeholder="Search supplier, date, job…"
              style={{ width: '100%', padding: '6px 30px 6px 10px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13 }}
            />
            {search && (
              <button type="button" aria-label="Clear search" title="Clear search" onClick={() => { setSearch(''); searchRef.current?.focus() }}
                style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', borderRadius: '50%', background: 'transparent', color: 'var(--muted)', cursor: 'pointer', fontSize: 15, lineHeight: 1, padding: 0 }}>✕</button>
            )}
          </div>
          {chips.map(fk => (
            <button key={fk} onClick={() => setFilter(fk)} className={filter === fk ? 'btn-sm btn-primary' : 'btn-sm btn-outline'} style={{ textTransform: 'capitalize' }}>{chipLabel(fk)}</button>
          ))}
        </div>

        {error && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: 6, padding: '8px 10px', fontSize: 12, marginBottom: 12 }}>{error}</div>}

        {!loading && shown.length > 0 && (
          <div className="tp-hide" style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 16, marginBottom: 10, fontSize: 13, color: 'var(--muted)' }}>
            <span>{shown.length} document{shown.length !== 1 ? 's' : ''}</span>
            {shownTotal > 0 && <span style={{ fontWeight: 700, color: '#1e293b' }}>Total: {fmt(shownTotal)}</span>}
          </div>
        )}

        {loading ? (
          <div style={{ textAlign: 'center', color: 'var(--muted)', padding: 24 }}>Loading…</div>
        ) : shown.length === 0 ? (
          <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: 13, border: '2px dashed var(--border)', borderRadius: 8, padding: 28 }}>
            No documents{filter !== 'all' ? ` (${filter})` : ''} yet. Scan or upload one above.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {shown.map(doc => {
              const s = summary(doc)
              const isPdf = doc.mimeType === 'application/pdf'
              return (
                <div key={doc.id} className="di-row" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 12px', border: '1px solid var(--border)', borderRadius: 8, background: '#fff' }}>
                  <span style={{ fontSize: 20 }}>{isPdf ? '📄' : '🧾'}</span>
                  <div className="di-main" style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.supplier}</div>
                    <div style={{ fontSize: 13, color: '#334155', marginTop: 2, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 500 }}>{fmtDate(s.date) || '—'}</span>
                      {s.gross ? <span style={{ fontWeight: 700, color: '#1e293b' }}>{fmt(s.gross)}</span> : null}
                      {dupes.has(doc.id) && (() => {
                        const found = dupes.get(doc.id)!
                        const sure = found.some(x => x.confidence === 'high')
                        return (
                          <button type="button" onClick={() => setOpenDoc(doc)} title={found.map(x => `${x.reason} (${x.thing.where.join(', ')})`).join('\n')}
                            style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 99, cursor: 'pointer', border: `1px solid ${sure ? '#fca5a5' : '#fbbf24'}`, background: sure ? '#fef2f2' : '#fffbeb', color: sure ? '#b91c1c' : '#92400e' }}>
                            ⚠ {sure ? 'Likely duplicate' : 'Possible duplicate'}
                          </button>
                        )
                      })()}
                    </div>
                  </div>
                  {doc.status === 'allocated'
                    ? doc.jobId
                      ? <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: '#dcfce7', color: '#166534' }}>✓ {jobLabel(doc.jobId)}</span>
                      : billedDocMap.has(doc.id)
                        ? <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: '#f3e8ff', color: '#6b21a8' }}>📋 {billedDocMap.get(doc.id)!.ref}</span>
                        : <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: '#dcfce7', color: '#166534' }}>✓ Allocated</span>
                    : doc.status === 'archived'
                    ? <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: '#f1f5f9', color: '#64748b' }}>🗄 Archived</span>
                    : <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: '#fef3c7', color: '#92400e' }}>Unallocated</span>}
                  {doc.jobId && doc.xeroBillId && <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 99, background: '#ede9fe', color: '#5b21b6' }}>✓ Xero</span>}
                  <span {...preview.rowProps(previewOf(doc))} style={{ display: 'inline-flex' }}>{preview.eyeButton(previewOf(doc))}</span>
                  <button className="btn-sm btn-outline" onClick={() => setOpenDoc(doc)}>Open</button>
                  {doc.status !== 'archived' && (
                    <button className="btn-sm btn-outline" onClick={() => archiveDoc(doc)} title="Archive" style={{ color: '#64748b' }}>🗄</button>
                  )}
                  <button className="btn-sm btn-danger" onClick={() => remove(doc)}>✕</button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {preview.popup}

      {openDoc && userId && (
        <DocumentReviewModal
          doc={openDoc}
          // Assignable jobs, plus this document's own current job even if it's since been
          // archived — otherwise an already-allocated document would show no job selected
          // at all, rather than the (correct) archived one it's actually assigned to.
          jobs={openDoc.jobId && !assignableJobOptions.some(j => j.id === openDoc.jobId)
            ? [...assignableJobOptions, ...jobOptions.filter(j => j.id === openDoc.jobId)]
            : assignableJobOptions}
          userId={userId}
          things={things}
          onNotDuplicate={key => notDuplicate(openDoc, key)}
          onClose={() => setOpenDoc(null)}
          onSaved={() => { setOpenDoc(null); load() }}
        />
      )}
    </div>
  )
}
