'use client'

import { showUrlDocument } from '@/lib/open-document'
import { useState, useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { uploadQuoteDocument, deleteQuoteDocument, fetchQuoteDocuments, signedQuoteDocumentUrl } from '@/lib/quote-documents'
import type { QuoteDocument, AttachmentCategory } from '@/lib/types'
import QuoteFilePicker from '@/components/QuoteFilePicker'
import { filesFromTransfer } from '@/lib/lead-files'
import { planPaste } from '@/lib/quote-paste'

type QuoteCategory = Exclude<AttachmentCategory, 'contract'>

const CATEGORY_LABEL: Record<QuoteCategory, string> = {
  document: '📄 Document', plan: '📐 Plan / Drawing', photo: '📷 Photo',
}

function fmtSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** Is a Ctrl+V meant for the quote? Not when the Attachments box is not on screen, not when it was typed into a floating window (the popped-out AI writer, a pop-up),
 *  and not while a full-screen window (a calculator, the preview, the send box) is open over the page. */
function pasteIsForQuote(box: HTMLElement | null, target: EventTarget | null): boolean {
  if (!box || box.getClientRects().length === 0) return false
  const floatingOver = (from: Element | null, test: (el: Element) => boolean) => {
    for (let el = from; el && el !== document.body; el = el.parentElement) {
      if (getComputedStyle(el).position === 'fixed' && !el.contains(box) && test(el)) return true
    }
    return false
  }
  if (floatingOver(target instanceof Element ? target : null, () => true)) return false
  return !floatingOver(document.elementFromPoint(2, 2), el => { const r = el.getBoundingClientRect(); return r.width >= window.innerWidth * 0.9 && r.height >= window.innerHeight * 0.9 })
}

interface Props {
  /** The quote's real id, or a per-session draft key the page generated for a quote that
   *  hasn't been saved yet — either way, always a concrete value the caller owns, never a
   *  shared literal like 'draft' (see lib/quote-documents.ts). Reassigned to the quote's
   *  real id the first time it's saved (see reassignQuoteDocuments in the page's own save
   *  handler). */
  quoteId: string
  attachments: QuoteDocument[]
  onAttachmentsChange: (docs: QuoteDocument[]) => void
  /** who the quote is for, and the lead it came from: they start the "pick from their files" window */
  customer?: { name?: string; email?: string; phone?: string }
  leadId?: string | null
}

export default function QuoteAttachments({ quoteId, attachments, onAttachmentsChange, customer, leadId }: Props) {
  const sb = createClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadErr, setUploadErr] = useState('')
  const [category, setCategory] = useState<QuoteCategory>('document')
  const [dragging, setDragging] = useState(false)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const loadedRef = useRef(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  // a word at the bottom of the screen after a paste: the box itself is often scrolled out of sight
  const [pasteNote, setPasteNote] = useState<{ text: string; bad?: boolean } | null>(null)
  // the list as it is NOW, so a second file pasted while one is still uploading does not undo the first
  const latest = useRef(attachments)
  latest.current = attachments
  const inFlight = useRef(0)
  // names being uploaded right now, so two quick pastes are not given the same name
  const pending = useRef<string[]>([])

  useEffect(() => {
    if (!pasteNote) return
    const t = setTimeout(() => setPasteNote(null), pasteNote.bad ? 8000 : 5000)
    return () => clearTimeout(t)
  }, [pasteNote])

  // Load any files already attached (editing an existing saved quote, or files attached
  // earlier in this session before the quote had a real id yet — same 'draft' bucket).
  useEffect(() => {
    if (loadedRef.current) return
    loadedRef.current = true
    fetchQuoteDocuments(sb, quoteId).then(onAttachmentsChange)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /** Uploads each file with its tag and adds it to the list; hands back the names saved and the last thing that went wrong */
  async function upload(items: { file: File; category: QuoteCategory }[]): Promise<{ saved: string[]; error: string }> {
    const saved: string[] = []
    let error = ''
    inFlight.current++
    setUploadErr('')
    setUploading(true)
    try {
      const { data: { user } } = await sb.auth.getUser()
      if (!user) { error = 'Not authenticated'; return { saved, error } }
      for (const item of items) {
        if (item.file.size > 10 * 1024 * 1024) { error = `${item.file.name} exceeds 10 MB limit`; continue }
        const result = await uploadQuoteDocument(sb, user.id, quoteId, item.file, item.category, '')
        if ('document' in result) {
          latest.current = [...latest.current, result.document]
          onAttachmentsChange(latest.current)
          saved.push(item.file.name)
        } else {
          error = `${item.file.name}: ${result.error}`
        }
      }
    } catch (e) {
      error = e instanceof Error ? e.message : 'The file could not be saved'
    } finally {
      inFlight.current--
      if (inFlight.current === 0) setUploading(false)
      if (error) setUploadErr(error)
    }
    return { saved, error }
  }

  async function handleFiles(files: ArrayLike<File> | null) {
    if (!files || files.length === 0) return
    await upload(Array.from(files).map(file => ({ file, category })))
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function addPasted(files: File[]) {
    const plan = planPaste(files, [...latest.current.map(d => d.fileName), ...pending.current], category)
    const refused = plan.refused.length ? `${plan.refused.join(', ')} cannot be added: only pictures and PDFs can.` : ''
    if (!plan.take.length) {
      if (refused) { setUploadErr(refused); setPasteNote({ text: refused, bad: true }) }
      return
    }
    const items = plan.take.map(t => ({ file: new File([files[t.index]], t.name, { type: files[t.index].type }), category: t.category }))
    const names = plan.take.map(t => t.name)
    pending.current = [...pending.current, ...names]
    setPasteNote({ text: 'Adding what you pasted to the attachments…' })
    const r = await upload(items)
    pending.current = pending.current.filter(n => !names.includes(n))
    const problem = [r.error, refused].filter(Boolean).join(' ')
    if (problem) { setUploadErr(problem); setPasteNote({ text: `${r.saved.length ? `Added ${r.saved.join(', ')}. ` : ''}${problem}`, bad: true }) }
    else setPasteNote({ text: `📎 Added to the quote's attachments: ${r.saved.join(', ')}` })
  }
  const pasteRef = useRef(addPasted)
  pasteRef.current = addPasted

  // Ctrl+V anywhere on the quote takes a copied picture. Pasted WORDS are left alone, so typing boxes paste as they always did.
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      // something else already took this paste (the scope box only keeps words, so a picture pasted there is still ours)
      if (e.defaultPrevented && !(e.target instanceof Element && e.target.closest('.scope-editor'))) return
      const files = filesFromTransfer(e.clipboardData)
      if (!files.length || !pasteIsForQuote(boxRef.current, e.target)) return
      e.preventDefault()
      pasteRef.current(files)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [])

  // The Paste button: reads the clipboard itself (the browser may ask permission). Handy on a tablet, which has no Ctrl+V.
  async function pasteFromButton() {
    setUploadErr('')
    const files: File[] = []
    try {
      for (const entry of await navigator.clipboard.read()) {
        const type = entry.types.find(t => t.startsWith('image/'))
        if (type) files.push(new File([await entry.getType(type)], `image.${type.split('/')[1] || 'png'}`, { type }))
      }
    } catch {
      setUploadErr('This browser would not let the button read what you copied. Press Ctrl+V instead.')
      return
    }
    if (!files.length) { setUploadErr('There is no picture copied. Copy one first (or take a screenshot), then press Paste.'); return }
    await addPasted(files)
  }

  async function handleDelete(doc: QuoteDocument) {
    if (!confirm(`Remove ${doc.fileName}?`)) return
    await deleteQuoteDocument(sb, doc)
    onAttachmentsChange(attachments.filter(a => a.id !== doc.id))
  }

  async function openFile(doc: QuoteDocument) {
    let url = urls[doc.id]
    if (!url) {
      const signed = await signedQuoteDocumentUrl(sb, doc.storagePath)
      if (!signed) return
      url = signed
      setUrls(prev => ({ ...prev, [doc.id]: signed }))
    }
    if (!showUrlDocument(url, { title: doc.label || doc.fileName || 'Attachment', mime: doc.mimeType })) window.open(url, '_blank')
  }

  return (
    <div ref={boxRef}>
      <button type="button" className="btn-sm btn-outline" style={{ fontSize: 12, marginBottom: 8, width: '100%' }} onClick={() => setPickerOpen(true)} disabled={uploading}>
        📁 Pick from the customer's or lead's files
      </button>
      <button type="button" className="btn-sm btn-outline" style={{ fontSize: 12, marginBottom: 8, width: '100%' }} onClick={pasteFromButton} disabled={uploading} title="Add the picture you have copied">
        📋 Paste a picture
      </button>
      <QuoteFilePicker open={pickerOpen} onClose={() => setPickerOpen(false)} customer={customer} leadId={leadId} excludeQuoteId={quoteId} onPick={files => handleFiles(files)} />
      <div
        onDragOver={e => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files) }}
        onClick={() => !uploading && fileInputRef.current?.click()}
        style={{
          border: `2px dashed ${dragging ? 'var(--moss)' : 'var(--border)'}`,
          borderRadius: 8, padding: '14px 16px', textAlign: 'center',
          background: dragging ? '#f0f7ee' : 'var(--warm)',
          cursor: uploading ? 'default' : 'pointer', marginBottom: 10,
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)' }}>
          {uploading ? '⏳ Uploading…' : '⬆ Click or drag files here'}
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
          Plans, drawings, photos, documents — max 10 MB each
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
          Copied a picture? Press Ctrl+V anywhere on the quote
        </div>
        <input
          ref={fileInputRef} type="file" multiple
          accept="image/*,application/pdf"
          style={{ display: 'none' }}
          onChange={e => handleFiles(e.target.files)}
        />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <label style={{ fontSize: 11, color: 'var(--muted)' }}>New files are tagged as</label>
        <select value={category} onChange={e => setCategory(e.target.value as QuoteCategory)} style={{ padding: '4px 6px', fontSize: 12 }}>
          <option value="document">📄 Document</option>
          <option value="plan">📐 Plan / Drawing</option>
          <option value="photo">📷 Photo</option>
        </select>
      </div>

      {uploadErr && (
        <div style={{ fontSize: 12, color: '#c0392b', background: '#fdf0ef', borderRadius: 6, padding: '6px 10px', marginBottom: 10 }}>
          {uploadErr}
        </div>
      )}

      {pasteNote && (
        <div role={pasteNote.bad ? 'alert' : 'status'} style={{ position: 'fixed', left: '50%', bottom: 84, transform: 'translateX(-50%)', zIndex: 9500, width: 'max-content', maxWidth: 'min(520px, 92vw)', background: pasteNote.bad ? '#a93226' : '#1f2a24', color: '#fff', fontSize: 13, lineHeight: 1.45, padding: '10px 16px', borderRadius: 8, boxShadow: '0 6px 20px rgba(0,0,0,0.25)', overflowWrap: 'anywhere' }}>
          {pasteNote.text}
        </div>
      )}

      {attachments.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {attachments.map(doc => (
            <div key={doc.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 10px', borderRadius: 6, background: '#f8f9fa', border: '1px solid var(--border)' }}>
              <span style={{ fontSize: 15 }}>{doc.category === 'photo' ? '📷' : doc.category === 'plan' ? '📐' : '📄'}</span>
              <button type="button" onClick={() => openFile(doc)} style={{ flex: 1, minWidth: 0, textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', padding: 0, font: 'inherit' }}>
                {/* the whole name, over two lines if need be: cut short, pasted pictures all looked the same */}
                <div style={{ fontWeight: 600, fontSize: 12, overflowWrap: 'anywhere', lineHeight: 1.35 }}>{doc.fileName}</div>
                <div style={{ fontSize: 10, color: 'var(--muted)' }}>{fmtSize(doc.fileSize)}</div>
              </button>
              <button type="button" className="btn-sm btn-danger" onClick={() => handleDelete(doc)}>✕</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
