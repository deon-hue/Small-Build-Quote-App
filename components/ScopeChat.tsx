'use client'

import { parseMessage, scopeFromReply } from '@/lib/scope-parse'
import { uploadQuoteDocument, fetchQuoteDocuments, signedQuoteDocumentUrl } from '@/lib/quote-documents'
import QuoteFilePicker from '@/components/QuoteFilePicker'
import { showUrlDocument } from '@/lib/open-document'
import type { QuoteDocument } from '@/lib/types'
import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { createClient } from '@/lib/supabase/client'
import { useSpeechToText } from './useSpeechToText'
import { useSpeechOut, SPEECH_RATES } from './useSpeechOut'
import { DragHandle } from './DragHandle'

interface Message {
  role: 'user' | 'assistant'
  content: string
}

interface AttachedFile {
  id: string
  name: string
  /** Effective MIME type sent to the API (image/jpeg for compressed images) */
  mimeType: string
  /** Original MIME type of the uploaded file */
  originalType: string
  /** Base64-encoded content for the AI API call */
  dataBase64: string
  /** Original file size in bytes (before compression) */
  size: number
  isImage: boolean
  /** Supabase storage path once the background upload completes */
  storageKey?: string
}

interface Props {
  /** Quote ID for storing documents against a specific quote; undefined/null for new unsaved quotes */
  quoteId?: string | null
  jobType: string
  address: string
  phases: string[]
  onInsert: (scope: string) => void
  onClose: () => void
  /** When provided, shows a "Build Estimate" button that converts the scope into fully-populated quote phases */
  onBuildEstimate?: (scope: string) => void
  /**
   * When true, renders inline (no fixed modal overlay, no close button).
   * Used inside the AIScopeWorkspace right panel.
   */
  embedded?: boolean
  /**
   * Existing scope text already saved on the quote.
   * When provided the AI greets in "refinement mode" — it knows the scope
   * and offers to add/change/expand rather than starting from scratch.
   */
  initialScope?: string
  /**
   * The scope text as it is NOW in the quote's scope box (including anything typed in it by hand).
   * The AI refines THIS, not its own last reply, so hand edits (an exclusion deleted, a line reworded) are never undone.
   */
  liveScope?: string
  /** The estimate is being built from the scope right now: the Build Estimate buttons say so and cannot be pressed again */
  building?: boolean
  /** Called with the quote's saved files whenever the chat adds one, so the page's own Attachments list stays in step */
  onFilesChanged?: (docs: QuoteDocument[]) => void
  /** Embedded only: the writer is popped out of its column into a floating window the user can move, resize, collapse and make big */
  floating?: boolean
  /** Shows the pop out and dock buttons; called with the new state */
  onFloatingChange?: (floating: boolean) => void
  /** who the quote is for, and the lead it came from: they start the 📁 "pick from their files" window next to the paperclip */
  customer?: { name?: string; email?: string; phone?: string }
  leadId?: string | null
}

// ── Job-type opening questions ────────────────────────────────────────────────
const OPENING_QUESTIONS: Record<string, string[]> = {
  'Rear Extension': [
    'Approximate footprint? (e.g. 4m wide × 5m deep)',
    'Single storey or two storey?',
    'Wall construction: standard cavity blockwork, timber frame, or ICF?',
    'External finish: brick to match, render, cladding, or mixed?',
    'Roof: flat GRP/EPDM or pitched to match the house? If pitched: flat or vaulted ceiling, and does it join onto the existing roof?',
    'Knock-through to existing house — new steel beam required?',
  ],
  'Side Extension': [
    'Approximate footprint? (e.g. 4m wide × 8m long)',
    'Single storey or two storey?',
    'Flat roof or pitched to match the house?',
    'Knock-through / new opening into existing house required?',
    'Party wall situation — semi-detached or terraced?',
  ],
  'Loft Conversion': [
    'Type: Velux-only, rear dormer, L-dormer, hip-to-gable, or mansard?',
    'Number of rooms / bedrooms required up there?',
    'En-suite or bathroom needed in the loft?',
    'New staircase, or reusing existing loft hatch / stairs?',
    'Party wall notice required — semi-detached or terraced?',
  ],
  'Full Refurbishment': [
    'Whole house or specific floors / areas only?',
    'Full strip-back to structure, or cosmetic refurb?',
    'Any structural changes — walls out, new openings, RSJs?',
    'Kitchen replacement included? How many bathrooms?',
    'Rewire and/or full replumb required?',
  ],
  'Kitchen Extension': [
    'Approximate extension footprint? (e.g. 4m × 5m)',
    'Flat roof or pitched?',
    'New kitchen going in, or extension shell only?',
    'Knock-through to existing house — new steel required?',
    'Underfloor heating in the extension?',
  ],
  'Kitchen Fit-Out': [
    'Supply and fit, or fit-only (client supplying the kitchen)?',
    'Approximate kitchen area (m²)?',
    'Any structural works — walls out, new openings?',
    'New plumbing first fix, or reusing existing positions?',
    'Appliances included in the contract?',
  ],
  'Bathroom Fit-Out': [
    'How many bathrooms? (e.g. main bathroom + en-suite)',
    'Supply and fit, or fit-only?',
    'Same layout or moving sanitaryware positions?',
    'New partition walls or doorways required?',
    'Any tanking / wet room waterproofing?',
  ],
  'Garden Room': [
    'Approximate footprint?',
    'Construction: timber frame, SIP panels, or masonry?',
    'Intended use — home office, gym, studio, or entertaining space?',
    'Power, lighting, heating, and data required?',
    'Base type: concrete slab, piled, or existing hardstanding?',
  ],
  'Landscaping': [
    'Approximate area, and which parts of the garden? (front / rear / side)',
    'Main scope: paving, decking, fencing, planting, drainage — or a mix?',
    'Existing hard landscaping to break out first?',
    'Design / plan already available, or does that need to be included?',
  ],
  'New Build': [
    'Number of plots / units?',
    'Approximate GIA per unit (m²)?',
    'Build system: traditional masonry, timber frame, or SIP?',
    'Planning granted, and are full working drawings / engineer spec available?',
    'Site clearance / demolition required first?',
  ],
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(0)}KB`
  return `${(bytes / 1048576).toFixed(1)}MB`
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = e => resolve((e.target?.result as string).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

/**
 * Compress an image to max 1600px in either dimension at JPEG 82%.
 * Building plans contain text/dimensions — 1600px keeps them readable while
 * dramatically cutting the payload size.
 */
function compressImage(file: File): Promise<string> {
  return new Promise(resolve => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const MAX = 1600
      const scale = Math.min(MAX / img.width, MAX / img.height, 1)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.82).split(',')[1])
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      readAsBase64(file).then(resolve)
    }
    img.src = url
  })
}

const MAX_ATTACH = 3
const MAX_FILE_BYTES = 8 * 1024 * 1024          // 8MB raw (images get compressed)
const MAX_PDF_BYTES = 3.5 * 1024 * 1024         // 3.5MB for PDFs (no compression possible)
const MAX_TOTAL_BASE64 = 4 * 1024 * 1024        // 4MB total base64 payload ceiling

// ── Component ─────────────────────────────────────────────────────────────────

export default function ScopeChat({ quoteId, jobType, address, phases, onInsert, onClose, onBuildEstimate, embedded = false, initialScope, liveScope, building = false, onFilesChanged, customer, leadId, floating = false, onFloatingChange }: Props) {
  const supabase = createClient()
  // Files are saved against the quote (its real id, or a per-session draft key that is linked to the quote when it is saved). Never the shared literal 'draft'.
  const [localKey] = useState(() => 'draft-' + Math.random().toString(36).slice(2, 10))
  const fileKey = quoteId || localKey
  const [savedFiles, setSavedFiles] = useState<QuoteDocument[]>([])
  useEffect(() => { fetchQuoteDocuments(supabase, fileKey).then(setSavedFiles).catch(() => {}) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // tell the page whenever the quote's saved files change, so its own Attachments list stays in step
  useEffect(() => { if (savedFiles.length > 0) onFilesChanged?.(savedFiles) }, [savedFiles]) // eslint-disable-line react-hooks/exhaustive-deps

  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [latestScope, setLatestScope] = useState<string | null>(null)
  const [readyToBuild, setReadyToBuild] = useState(false)

  const [attachments, setAttachments] = useState<AttachedFile[]>([])
  const [processing, setProcessing] = useState(false)

  const bottomRef  = useRef<HTMLDivElement>(null)
  const inputRef   = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // ── Speech recognition ──────────────────────────────────────
  const { listening, toggleMic } = useSpeechToText(setInput)
  // Reading the AI's replies and the scope aloud, with the device's own voice
  const speechOut = useSpeechOut()
  // The window's size (not used when embedded): the default, or one set by dragging its left/top edges or with the expand button; remembered on this device
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const sizeAtStart = useRef<{ w: number; h: number }>({ w: 500, h: 700 })
  const panelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    try {
      const raw = localStorage.getItem('buildos-scope-chat-size')
      if (raw) { const v = JSON.parse(raw); if (v && v.w >= 340 && v.h >= 420) setSize({ w: v.w, h: v.h }) }
    } catch { /* private mode */ }
  }, [])
  function saveSize(v: { w: number; h: number } | null) {
    setSize(v)
    try { if (v) localStorage.setItem('buildos-scope-chat-size', JSON.stringify(v)); else localStorage.removeItem('buildos-scope-chat-size') } catch { /* private mode */ }
  }
  const clampSize = (w: number, h: number) => ({ w: Math.max(340, Math.min(w, window.innerWidth - 32)), h: Math.max(420, Math.min(h, window.innerHeight - 32)) })
  const startResize = () => { const r = panelRef.current?.getBoundingClientRect(); sizeAtStart.current = { w: r?.width ?? 500, h: r?.height ?? 700 } }
  const resizeBy = (pulledLeft: number, pulledUp: number, axes: 'w' | 'h' | 'both') =>
    setSize(clampSize(axes === 'h' ? sizeAtStart.current.w : sizeAtStart.current.w + pulledLeft, axes === 'w' ? sizeAtStart.current.h : sizeAtStart.current.h + pulledUp))
  const endResize = () => { setSize(s => { if (s) try { localStorage.setItem('buildos-scope-chat-size', JSON.stringify(s)) } catch { /* private mode */ } return s }) }
  const isBig = !!size && size.w >= 800

  // ── Floating window: the writer popped out of its column (embedded only). Move it by its title bar, drag its bottom-right corner to resize,
  // collapse it to its bar, make it big, or dock it back. Position and size are remembered on this device; collapsed and big are not. ──
  const floatingNow = embedded && floating
  const [fwBox, setFwBox] = useState<{ x?: number; y?: number; w?: number; h?: number }>({})
  const [fwCollapsed, setFwCollapsed] = useState(false)
  const [fwMaxed, setFwMaxed] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem('buildos-scope-chat-float') || 'null')
      const n = (z: unknown) => (typeof z === 'number' && isFinite(z) ? z : undefined)
      if (v && typeof v === 'object') setFwBox({ x: n(v.x), y: n(v.y), w: n(v.w), h: n(v.h) })
    } catch { /* private mode */ }
  }, [])
  const storeBox = (b: { x?: number; y?: number; w?: number; h?: number }) => { try { localStorage.setItem('buildos-scope-chat-float', JSON.stringify(b)) } catch { /* private mode */ } }
  function floatRect() {
    const vw = window.innerWidth, vh = window.innerHeight
    if (fwMaxed) return { x: 16, y: 16, w: vw - 32, h: vh - 32 }
    const w = Math.max(340, Math.min(fwBox.w ?? 440, vw - 16))
    const h = fwCollapsed ? 56 : Math.max(300, Math.min(fwBox.h ?? 720, vh - 16))
    const x = Math.max(0, Math.min(fwBox.x ?? vw - w - 16, vw - w))
    const y = Math.max(0, Math.min(fwBox.y ?? vh - h - 16, vh - h))
    return { x, y, w, h }
  }
  function startMove(e: React.PointerEvent<HTMLDivElement>) {
    if (fwMaxed) return
    if ((e.target as HTMLElement).closest('button, select, input, textarea')) return
    const el = wrapRef.current
    if (!el) return
    e.preventDefault()
    const r = el.getBoundingClientRect()
    const sx = e.clientX, sy = e.clientY
    const move = (ev: PointerEvent) => {
      el.style.left = Math.max(0, Math.min(r.left + ev.clientX - sx, window.innerWidth - r.width)) + 'px'
      el.style.top = Math.max(0, Math.min(r.top + ev.clientY - sy, window.innerHeight - r.height)) + 'px'
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      const b = el.getBoundingClientRect()
      const next = { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: fwCollapsed ? fwBox.h : Math.round(b.height) }
      setFwBox(next); storeBox(next)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  // remember a size set by dragging the window's bottom-right corner (saved a moment after the dragging stops)
  useEffect(() => {
    if (!floatingNow || fwCollapsed || fwMaxed) return
    const el = wrapRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let t: ReturnType<typeof setTimeout> | undefined
    const ro = new ResizeObserver(() => {
      if (t) clearTimeout(t)
      t = setTimeout(() => {
        const b = el.getBoundingClientRect()
        setFwBox(prev => {
          if (Math.abs(b.width - (prev.w ?? 0)) < 3 && Math.abs(b.height - (prev.h ?? 0)) < 3) return prev
          const next = { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }
          storeBox(next)
          return next
        })
      }, 300)
    })
    ro.observe(el)
    return () => { if (t) clearTimeout(t); ro.disconnect() }
  }, [floatingNow, fwCollapsed, fwMaxed]) // eslint-disable-line react-hooks/exhaustive-deps
  const hdrBtn: React.CSSProperties = { order: 2, background: 'rgba(255,255,255,0.2)', border: 'none', color: '#fff', width: 28, height: 28, borderRadius: '50%', fontSize: 14, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, padding: 0, flexShrink: 0 }
  // The speaker would be heard by the microphone, so dictating stops any read-out
  useEffect(() => { if (listening) speechOut.stop() }, [listening]) // eslint-disable-line react-hooks/exhaustive-deps
  // Refocus the input once dictation stops — same behaviour the old inline version had.
  const wasListening = useRef(false)
  useEffect(() => {
    if (wasListening.current && !listening) setTimeout(() => inputRef.current?.focus(), 50)
    wasListening.current = listening
  }, [listening])

  // ── Greeting ────────────────────────────────────────────────
  useEffect(() => {
    const phaseList = phases.length ? phases.join(', ') : null

    if (initialScope?.trim()) {
      // Refinement mode — existing scope already saved on the quote.
      // Seed latestScope with it immediately so Build Estimate / Scope Only
      // are enabled from the start, not just after a fresh AI reply parses
      // a new [SCOPE] block — otherwise they stay disabled until the user
      // sends a message and the AI happens to re-emit the full scope.
      setLatestScope(initialScope.trim())
      const greeting = [
        `Hi! Here's the current scope of works for this **${jobType}**. Read through it and tell me what you'd like to change.\n\n`,
        `---\n\n${initialScope.trim()}\n\n---`,
        `\n\nI can **add to it**, **refine sections**, add **exclusions**, add **provisional sums**, or rewrite any part. What needs changing?`,
      ].join('')
      setMessages([{ role: 'assistant', content: greeting }])
    } else {
      // Fresh mode — no scope yet
      const openingQs = OPENING_QUESTIONS[jobType]
      const questionsBlock = openingQs
        ? `\n\nTo build an accurate scope I need a few key details:\n\n${openingQs.map(q => `- ${q}`).join('\n')}\n\nJust answer what you know — I'll make sensible assumptions for anything you're not sure on. **📎 Attach plans or drawings** and I'll read them automatically.`
        : `\n\nTell me about the project — main works, approximate size, any specific requirements. I'll ask targeted follow-up questions, then generate the scope.\n\n**📎 Attach plans or drawings** and I'll read them automatically.`
      const greeting = [
        `Let's build a scope for this **${jobType}**${address ? ` at ${address}` : ''}.`,
        phaseList
          ? `\nI can see you've already added ${phases.length} phase${phases.length > 1 ? 's' : ''}: ${phaseList}.`
          : '',
        questionsBlock,
      ].filter(Boolean).join('')
      setMessages([{ role: 'assistant', content: greeting }])
    }

    setTimeout(() => inputRef.current?.focus(), 100)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  // Auto-save whenever AI produces a new scope — so closing the dialog never loses work
  useEffect(() => {
    if (latestScope) onInsert(latestScope)
  }, [latestScope]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── File attachment ─────────────────────────────────────────
  const [pickerOpen, setPickerOpen] = useState(false)
  async function handleFiles(fileList: ArrayLike<File>) {
    const files = Array.from(fileList)
    if (attachments.length + files.length > MAX_ATTACH) {
      alert(`Max ${MAX_ATTACH} files per message. Remove some first.`)
      return
    }
    setProcessing(true)

    for (const file of files) {
      const isImage = file.type.startsWith('image/')
      const isPdf   = file.type === 'application/pdf'

      if (!isImage && !isPdf) {
        alert(`"${file.name}" isn't supported. Please attach images (JPG, PNG) or PDF drawings.`)
        continue
      }
      const sizeLimit = isPdf ? MAX_PDF_BYTES : MAX_FILE_BYTES
      if (file.size > sizeLimit) {
        alert(`"${file.name}" is too large (max ${fmtBytes(sizeLimit)}${isPdf ? ' for PDFs' : ''}).`)
        continue
      }

      try {
        const dataBase64 = isImage ? await compressImage(file) : await readAsBase64(file)
        const mimeType   = isImage ? 'image/jpeg' : 'application/pdf'
        const id = Math.random().toString(36).slice(2, 9)
        const att: AttachedFile = { id, name: file.name, mimeType, originalType: file.type, dataBase64, size: file.size, isImage }
        setAttachments(prev => [...prev, att])

        // Background upload — chat works even if Supabase storage isn't set up yet
        uploadToStorage(att, isImage
          ? new Blob([Uint8Array.from(atob(dataBase64), c => c.charCodeAt(0))], { type: 'image/jpeg' })
          : file
        ).catch(() => { /* storage unavailable — not a blocker */ })
      } catch {
        alert(`Could not read "${file.name}". Please try again.`)
      }
    }

    setProcessing(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function uploadToStorage(att: AttachedFile, uploadable: File | Blob) {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const file = uploadable instanceof File ? uploadable : new File([uploadable], att.name, { type: att.mimeType })
    const result = await uploadQuoteDocument(supabase, user.id, fileKey, file, 'plan', '')
    if (!('document' in result)) return
    const doc = result.document
    setAttachments(prev => prev.map(x => x.id === att.id ? { ...x, storageKey: doc.storagePath } : x))
    setSavedFiles(prev => (prev.some(x => x.id === doc.id) ? prev : [...prev, doc]))
  }

  /** Opens one of the quote's saved files so you can look at it while you work on the scope */
  async function openSaved(doc: QuoteDocument) {
    const url = await signedQuoteDocumentUrl(supabase, doc.storagePath)
    if (!url) { alert('Could not open that file.'); return }
    if (!showUrlDocument(url, { title: doc.label || doc.fileName || 'Attachment', mime: doc.mimeType })) window.open(url, '_blank')
  }

  /** Hands one of the quote's saved files back to the AI: it is added to your next message, so the AI can read the plan again while it changes the scope */
  async function addExistingDoc(doc: QuoteDocument) {
    if (attachments.some(x => x.storageKey === doc.storagePath)) return
    if (attachments.length >= MAX_ATTACH) { alert(`Max ${MAX_ATTACH} files per message. Remove some first.`); return }
    setProcessing(true)
    try {
      const url = await signedQuoteDocumentUrl(supabase, doc.storagePath)
      if (!url) throw new Error('no link')
      const blob = await (await fetch(url)).blob()
      const isPdf = doc.mimeType === 'application/pdf' || /\.pdf$/i.test(doc.fileName)
      const type = isPdf ? 'application/pdf' : (blob.type || doc.mimeType || 'image/jpeg')
      const isImage = !isPdf && type.startsWith('image/')
      if (!isImage && !isPdf) { alert(`"${doc.fileName}" is not a plan or photo the AI can read (images and PDFs only).`); return }
      const file = new File([blob], doc.fileName, { type })
      if (file.size > (isPdf ? MAX_PDF_BYTES : MAX_FILE_BYTES)) { alert(`"${doc.fileName}" is too large to send to the AI again.`); return }
      const dataBase64 = isImage ? await compressImage(file) : await readAsBase64(file)
      const att: AttachedFile = { id: Math.random().toString(36).slice(2, 9), name: doc.fileName, mimeType: isImage ? 'image/jpeg' : 'application/pdf', originalType: type, dataBase64, size: file.size, isImage, storageKey: doc.storagePath }
      setAttachments(prev => [...prev, att])
    } catch {
      alert(`Could not load "${doc.fileName}" for the AI. Try again.`)
    } finally {
      setProcessing(false)
    }
  }

  // ── Send ───────────────────────────────────────────────────
  // overrideText: when a chip sends directly (bypasses input field; no attachments sent)
  async function send(overrideText?: string) {
    speechOut.stop()
    const textInput = overrideText !== undefined ? overrideText : input.trim()
    if (!textInput && attachments.length === 0) return
    if (loading) return

    // Guard: check combined base64 payload size before sending
    const currentAttachments = overrideText !== undefined ? [] : [...attachments]
    const totalBase64Bytes = currentAttachments.reduce(
      (s, a) => s + Math.ceil(a.dataBase64.length * 0.75), 0
    )
    if (totalBase64Bytes > MAX_TOTAL_BASE64) {
      alert(`Files are too large to send together (max ~4MB total). Please remove some or use smaller files.`)
      return
    }

    // Build the display message (shows file names in the chat bubble)
    const fileLabel = currentAttachments.length > 0
      ? `📎 ${currentAttachments.map(a => a.name).join(', ')}`
      : ''
    const displayContent = [fileLabel, textInput].filter(Boolean).join('\n')
    const userMsg: Message = { role: 'user', content: displayContent }
    const updated = [...messages, userMsg]

    setMessages(updated)
    setInput('')
    if (overrideText === undefined) setAttachments([])
    setLoading(true)

    try {
      const res = await fetch('/api/scope-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updated,
          context: { jobType, address, phases, existingScope: (liveScope !== undefined ? liveScope.trim() : (initialScope?.trim() || latestScope || '')) || undefined },
          // rawInput is the plain text only — the API never sees "📎 filename.pdf"
          rawInput: textInput,
          attachments: currentAttachments.map(a => ({
            name:       a.name,
            mimeType:   a.mimeType,
            dataBase64: a.dataBase64,
            isImage:    a.isImage,
          })),
        }),
      })

      // If Netlify returns an error page (502/504) it won't be JSON
      if (!res.ok) {
        const text = await res.text().catch(() => '')
        const hint = res.status === 413
          ? 'Files are too large — try a smaller image or PDF.'
          : res.status >= 500
          ? `Server error (${res.status}). The function may have timed out — try without attachments first.`
          : `Request failed (${res.status}).`
        setMessages(prev => [...prev, { role: 'assistant', content: hint }])
        console.error('scope-chat non-OK response:', res.status, text.slice(0, 300))
        return
      }

      // Handle streaming response
      let reply = ''
      let sawChunk = false
      let cutOff = false
      const reader = res.body?.getReader()
      if (!reader) throw new Error('No response body')

      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const event = JSON.parse(line.slice(6))
              if (event.type === 'chunk') { sawChunk = true; reply += event.text }
              else if (event.type === 'complete' && !sawChunk) reply += event.text
              else if (event.type === 'truncated') cutOff = true
            } catch { /* ignore parse errors */ }
          }
        }
      }

      if (!reply) reply = 'Sorry, something went wrong. Please try again.'

      setMessages(prev => [...prev, { role: 'assistant', content: reply }])
      const { scope, readyToBuild: rdy, unclosed } = parseMessage(reply)
      console.log('[ScopeChat] Parsed scope:', scope ? `${scope.substring(0, 50)}...` : 'null')
      if (scope) setLatestScope(scope)
      if (rdy)   setReadyToBuild(true)
      // Say so when the reply ran out of room, instead of leaving the buttons grey with no explanation
      if (cutOff || unclosed) {
        setMessages(prev => [...prev, { role: 'assistant', content: scope
          ? '⚠️ That scope was long and may be cut off at the end. Check the last lines, then Build Estimate, or press Generate Scope to write it again.'
          : '⚠️ That reply ran out of room before the scope was finished. Press Generate Scope to try again, or ask for a shorter scope.' }])
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err)
      console.error('scope-chat fetch error:', detail)
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: `Connection error: ${detail}`,
      }])
    } finally {
      setLoading(false)
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }

  function handleKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files)
  }

  // ── Quick prompts ──────────────────────────────────────────
  // Four contextual sets — depends on stage of conversation
  const quickPrompts: string[] =
    attachments.length > 0
      // Plans attached — prompt to analyse
      ? ['Analyse the plans and write a scope', 'What structural work is shown?', 'Extract all dimensions', 'List all rooms and areas']
      : latestScope || initialScope
      // Scope exists (newly generated or pre-existing) — offer refinements
      ? ['Add more detail to the scope', 'Add a list of exclusions', 'Add provisional sums paragraph', 'Simplify the language']
      : messages.length <= 1 && !initialScope
      // Fresh start — give example starters so user knows what to type
      ? [
          'Single storey rear extension, flat roof, bifold doors',
          'Loft conversion with rear dormer and en-suite',
          'Full house refurbishment, 4 bed Victorian terrace',
          'Kitchen extension with structural knock-through',
        ]
      // Mid-interview or refinement mode — offer skip / allowance shortcuts
      : [
          'Add a provisional sum for kitchen',
          'Add exclusions paragraph',
          "That's everything, update the scope now",
          'Keep it simple',
        ]

  const canSend = !loading && (input.trim().length > 0 || attachments.length > 0)

  // ── Render ─────────────────────────────────────────────────

  // Inner chat panel (shared between modal and embedded modes)
  const chatPanel = (
    <div ref={panelRef} style={{
      position: 'relative',
      background: '#fff',
      borderRadius: embedded ? 12 : 14,
      width: embedded ? '100%' : (size ? size.w : '100%'),
      maxWidth: embedded ? undefined : (size ? 'calc(100vw - 32px)' : 500),
      height: embedded ? '100%' : (size ? size.h : 'min(90vh, 740px)'),
      maxHeight: embedded ? undefined : 'calc(100vh - 32px)',
      display: 'flex', flexDirection: 'column',
      boxShadow: embedded ? 'none' : '0 24px 64px rgba(0,0,0,0.35)',
      animation: embedded ? undefined : 'slideUp 0.2s ease',
      border: embedded ? '1px solid #e2e8f0' : 'none',
      overflow: 'hidden',
    }}>

        {!embedded && (
          <>
            <DragHandle cursor="ew-resize" title="Drag to make wider or narrower" onStart={startResize} onMove={(l, u) => resizeBy(l, u, 'w')} onEnd={endResize}
              style={{ left: 0, top: 24, bottom: 0, width: 8 }} />
            <DragHandle cursor="ns-resize" title="Drag to make taller or shorter" onStart={startResize} onMove={(l, u) => resizeBy(l, u, 'h')} onEnd={endResize}
              style={{ left: 24, right: 0, top: 0, height: 8 }} />
            <DragHandle cursor="nwse-resize" title="Drag to resize" onStart={startResize} onMove={(l, u) => resizeBy(l, u, 'both')} onEnd={endResize}
              style={{ left: 0, top: 0, width: 24, height: 24 }} />
          </>
        )}
        {/* ── Header ── */}
        <div onPointerDown={floatingNow ? startMove : undefined} onDoubleClick={floatingNow ? () => { setFwMaxed(false); setFwCollapsed(c => !c) } : undefined} style={{ cursor: floatingNow && !fwMaxed ? 'move' : undefined, userSelect: floatingNow ? 'none' : undefined, flexWrap: 'wrap', gap: 6, background: 'var(--moss)', color: '#fff', padding: embedded ? '10px 14px' : '14px 18px', borderRadius: embedded ? '10px 10px 0 0' : '14px 14px 0 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          <div style={embedded ? { flex: '1 1 0', minWidth: 0 } : undefined}>
            <div style={{ fontWeight: 700, fontSize: embedded ? 13 : 15 }}>✦ AI Scope Writer</div>
            <div style={{ fontSize: 11, opacity: 0.8, marginTop: 1 }}>
              {jobType}{address ? ` · ${address}` : ''}
              <span style={{ opacity: 0.65 }}>{floatingNow && fwCollapsed ? (loading ? ' · writing…' : ' · double-click to open') : ' · 🎤 voice · 📎 attach plans'}</span>
            </div>
          </div>
          {speechOut.supported && !(floatingNow && fwCollapsed) && (
            <select value={speechOut.rate} onChange={e => speechOut.setRate(Number(e.target.value))} title="How fast the voice reads (takes effect the next time you tap 🔊)"
              style={{ order: embedded ? 3 : undefined, marginLeft: 'auto', marginRight: 6, fontSize: 10, padding: '2px 4px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.4)', background: 'rgba(255,255,255,0.15)', color: '#fff' }}>
              {SPEECH_RATES.map(r => <option key={r} value={r} style={{ color: '#000' }}>{r === 1 ? 'Normal speed' : `${r}× speed`}</option>)}
            </select>
          )}
          {speechOut.supported && speechOut.voices.length > 1 && !(floatingNow && fwCollapsed) && (
            <select value={speechOut.voiceURI} onChange={e => speechOut.setVoice(e.target.value)} title="The voice used when the AI's replies are read aloud (🔊)"
              style={{ order: embedded ? 3 : undefined, marginRight: embedded ? 0 : 8, maxWidth: 130, fontSize: 10, padding: '2px 4px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.4)', background: 'rgba(255,255,255,0.15)', color: '#fff' }}>
              {speechOut.voices.map(v => <option key={v.voiceURI} value={v.voiceURI} style={{ color: '#000' }}>{v.name.replace(/^(Microsoft|Google)\s+/, '').slice(0, 28)} ({v.lang})</option>)}
            </select>
          )}
          {embedded && onFloatingChange && !floatingNow && (
            <button onClick={() => { setFwCollapsed(false); setFwMaxed(false); onFloatingChange(true) }} title="Pop this out into a window you can move, resize and collapse" aria-label="Pop out" style={hdrBtn}>⧉</button>
          )}
          {floatingNow && (
            <>
              <button onClick={() => { setFwMaxed(false); setFwCollapsed(c => !c) }} title={fwCollapsed ? 'Open it again' : 'Collapse to its title bar (double-click the bar does the same)'} aria-label={fwCollapsed ? 'Open' : 'Collapse'} style={{ ...hdrBtn, marginRight: 4 }}>{fwCollapsed ? '▢' : '—'}</button>
              {!fwCollapsed && <button onClick={() => setFwMaxed(m => !m)} title={fwMaxed ? 'Back to the size it was' : 'Make it big'} aria-label={fwMaxed ? 'Normal size' : 'Make bigger'} style={{ ...hdrBtn, marginRight: 4 }}>{fwMaxed ? '⤡' : '⤢'}</button>}
              {onFloatingChange && <button onClick={() => { setFwMaxed(false); setFwCollapsed(false); onFloatingChange(false) }} title="Put it back in its column" aria-label="Dock" style={hdrBtn}>⇲</button>}
            </>
          )}
          {!embedded && (
            <button
              onClick={() => saveSize(isBig ? null : clampSize(900, 2000))}
              title={isBig ? 'Back to the normal size' : 'Make this window bigger (you can also drag its left or top edge)'}
              aria-label={isBig ? 'Normal size' : 'Make bigger'}
              style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: '#fff', width: 28, height: 28, borderRadius: '50%', fontSize: 14, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, marginRight: 6 }}
            >{isBig ? '⤡' : '⤢'}</button>
          )}
          {!embedded && (
            <button
              onClick={onClose}
              style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: '#fff', width: 28, height: 28, borderRadius: '50%', fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}
            >×</button>
          )}
        </div>

        {/* ── Files saved on this quote: view them, or hand them back to the AI ── */}
        {savedFiles.length > 0 && (
          <div style={{ padding: '8px 16px', borderBottom: '1px solid var(--border)', background: '#f7f9f4', flexShrink: 0, maxHeight: 150, overflowY: 'auto' }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>📎 Files saved on this quote ({savedFiles.length})</div>
            {savedFiles.map(d => {
              const ready = attachments.some(x => x.storageKey === d.storagePath)
              return (
                <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3, fontSize: 11.5 }}>
                  <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d.fileName}>{d.fileName}</span>
                  <button type="button" onClick={() => openSaved(d)} style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 5, padding: '2px 8px', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>View</button>
                  <button type="button" onClick={() => addExistingDoc(d)} disabled={ready || processing} title="Add this file to your next message so the AI can read it again"
                    style={{ background: ready ? '#e8f4dc' : '#fff', border: '1px solid #b8e08a', color: '#3a7a1a', borderRadius: 5, padding: '2px 8px', fontSize: 11, cursor: ready || processing ? 'default' : 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
                    {ready ? '✓ Ready to send' : 'Show the AI'}
                  </button>
                </div>
              )
            })}
            <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 2 }}>View a file to check it yourself. Show the AI adds it to your next message, so it can read the plan again while it changes the scope.</div>
          </div>
        )}

        {/* ── Messages ── */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 16px 4px' }}>
          {messages.map((m, i) => {
            const { scope, commentary } = parseMessage(m.content)
            const isUser = m.role === 'user'
            return (
              <div key={i} style={{ marginBottom: 10, display: 'flex', justifyContent: isUser ? 'flex-end' : 'flex-start' }}>
                <div style={{
                  maxWidth: '88%', padding: '10px 14px',
                  borderRadius: isUser ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                  background: isUser ? 'var(--moss)' : '#f0f2ee',
                  color: isUser ? '#fff' : 'var(--ink)',
                  fontSize: 13, lineHeight: 1.65,
                }}>
                  {!isUser && speechOut.supported && (commentary || scope) && (
                    <div style={{ textAlign: 'right', marginBottom: 4 }}><button type="button" onClick={() => speechOut.speak('m' + i, [commentary, scope].filter(Boolean).join('\n'))}
                      title={speechOut.speakingKey === 'm' + i ? 'Stop reading' : 'Read this aloud'}
                      aria-label={speechOut.speakingKey === 'm' + i ? 'Stop reading' : 'Read this aloud'}
                      style={{ background: speechOut.speakingKey === 'm' + i ? '#7ab533' : 'rgba(0,0,0,0.06)', color: speechOut.speakingKey === 'm' + i ? '#fff' : 'var(--ink)', border: 'none', borderRadius: 14, padding: '2px 9px', fontSize: 12, cursor: 'pointer', lineHeight: 1.4 }}>
                      {speechOut.speakingKey === 'm' + i ? '⏹ Stop' : '🔊'}
                    </button></div>
                  )}
                  {commentary && (
                    <div style={{ whiteSpace: 'pre-wrap' }}>
                      {commentary.split(/(\*\*[^*]+\*\*)/).map((part, j) =>
                        part.startsWith('**') && part.endsWith('**')
                          ? <strong key={j}>{part.slice(2, -2)}</strong>
                          : part
                      )}
                    </div>
                  )}
                  {scope && (
                    <div style={{ marginTop: commentary ? 10 : 0, background: '#fff', border: '1.5px solid #b8e08a', borderRadius: 8, padding: '10px 12px' }}>
                      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.8px', textTransform: 'uppercase', color: '#7ab533', marginBottom: 6 }}>
                        ✓ Scope Draft
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.65 }}>
                        {scope.split(/(\*\*[^*]+\*\*|\n)/g).map((part, j) => {
                          if (part === '\n') return <div key={j} style={{ height: '0.5em' }} />
                          if (part.startsWith('**') && part.endsWith('**')) {
                            return <div key={j} style={{ fontWeight: 700, marginTop: j > 0 ? '12px' : 0, marginBottom: '6px', color: '#3a7a1a' }}>{part.slice(2, -2)}</div>
                          }
                          return <div key={j} style={{ whiteSpace: 'pre-wrap' }}>{part}</div>
                        })}
                      </div>
                      <div style={{ marginTop: 10, display: 'flex', gap: 6 }}>
                        {onBuildEstimate && (
                          <button
                            onClick={() => { if (!building) { onBuildEstimate(scope); onClose() } }}
                            disabled={building}
                            style={{ flex: 2, background: building ? '#f1c9a0' : '#e67e22', color: '#fff', border: 'none', borderRadius: 6, padding: '7px 12px', fontSize: 11, fontWeight: 700, cursor: building ? 'wait' : 'pointer' }}
                          >
                            {building ? '⏳ Building…' : '✦ Build Estimate'}
                          </button>
                        )}
                        <button
                          onClick={() => { onInsert(scope); onClose() }}
                          style={{ flex: 1, background: 'var(--moss)', color: '#fff', border: 'none', borderRadius: 6, padding: '7px 12px', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
                        >
                          ✓ Update scope only
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )
          })}

          {loading && (
            <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom: 10 }}>
              <div role="status" aria-label="The AI is thinking" style={{ background: '#f0f2ee', borderRadius: '16px 16px 16px 4px', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 5 }}>
                {[0, 1, 2].map(i => <span key={i} style={{ width: 8, height: 8, borderRadius: '50%', background: '#7ab533', display: 'inline-block', animation: 'dotBounce 1.2s infinite ease-in-out', animationDelay: i * 0.18 + 's' }} />)}
                <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--muted)' }}>Thinking…</span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* ── Quick prompts ── */}
        {!loading && (!readyToBuild || !latestScope) && (
          <div style={{ padding: '6px 16px 0', display: 'flex', flexWrap: 'wrap', gap: 6, flexShrink: 0 }}>
            {/* Show "Generate Scope" button during interview phase */}
            {messages.length > 1 && !latestScope && (
              <button
                onClick={() => send('generate')}
                style={{
                  background: '#7ab533',
                  border: 'none',
                  borderRadius: 20, padding: '6px 14px', fontSize: 11, fontWeight: 600,
                  color: '#fff',
                  cursor: 'pointer', fontFamily: 'inherit',
                  boxShadow: '0 2px 8px rgba(122, 181, 51, 0.3)',
                }}
              >
                ✦ Generate Scope
              </button>
            )}
            {/* The AI replied but the reply has no [SCOPE] block (or it was cut off): let the last reply be used as the scope, so Build Estimate is never stuck grey */}
            {messages.length > 1 && !latestScope && (() => {
              const last = [...messages].reverse().find(m => m.role === 'assistant')
              const text = last ? scopeFromReply(last.content) : null
              return text ? (
                <button
                  onClick={() => { setLatestScope(text); setReadyToBuild(true) }}
                  title="Use the AI's last reply, as it is, as the scope of works"
                  style={{ background: '#fff', border: '1.5px solid #7ab533', borderRadius: 20, padding: '6px 14px', fontSize: 11, fontWeight: 600, color: '#3a7a1a', cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  ✓ Use the AI's last reply as the scope
                </button>
              ) : null
            })()}
            {quickPrompts.map(p => {
              // Short interview-response chips send immediately; descriptive starter chips set input
              const inInterviewPhase = messages.length > 1 && !latestScope
              const sendImmediately  = inInterviewPhase &&
                (p === 'Skip that' || p.startsWith('Not sure') || p.startsWith("That's"))
              const isInterviewChip  = inInterviewPhase &&
                (p === 'Skip that' || p.startsWith('Not sure') || p.startsWith("That's") || p === 'Keep it simple')
              return (
                <button
                  key={p}
                  onClick={() => {
                    if (sendImmediately) {
                      send(p)
                    } else {
                      setInput(p)
                      setTimeout(() => inputRef.current?.focus(), 0)
                    }
                  }}
                  style={{
                    background: isInterviewChip ? '#fef3e8' : '#f0f2ee',
                    border: `1px solid ${isInterviewChip ? '#f0c080' : 'var(--border)'}`,
                    borderRadius: 20, padding: '5px 12px', fontSize: 11,
                    color: isInterviewChip ? '#a04000' : 'var(--ink)',
                    cursor: 'pointer', fontFamily: 'inherit',
                  }}
                >
                  {p}
                </button>
              )
            })}
          </div>
        )}

        {/* ── Fixed action bar (always visible) ── */}
        <div style={{
          padding: '12px 16px',
          borderTop: '1px solid var(--border)',
          background: readyToBuild ? '#f0f9e8' : '#fafaf8',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          flexShrink: 0,
          transition: 'background 0.3s',
        }}>
          {initialScope?.trim() && onBuildEstimate && (
            <div style={{ flexBasis: '100%', fontSize: 10.5, color: 'var(--muted)', lineHeight: 1.4 }}>
              <strong>Update scope only</strong> changes the written scope and leaves every phase and price on the quote as it is. <strong>Build Estimate</strong> replaces all the phases from the scope.
            </div>
          )}
          {readyToBuild && (
            <div style={{ fontSize: 11, color: '#3a7a1a', fontWeight: 600, alignSelf: 'center', flex: 1 }}>
              ✅ Interview complete — choose an action
            </div>
          )}

          <button
            onClick={() => send('generate')}
            disabled={messages.length <= 1 || !!latestScope}
            title="Generate scope from your answers"
            style={{
              background: messages.length > 1 && !latestScope ? '#7ab533' : '#e0e0e0',
              color: messages.length > 1 && !latestScope ? '#fff' : '#999',
              border: 'none',
              borderRadius: 6,
              padding: '8px 14px',
              fontSize: 12,
              fontWeight: 600,
              cursor: messages.length > 1 && !latestScope ? 'pointer' : 'not-allowed',
              whiteSpace: 'nowrap',
              transition: 'all 0.2s',
            }}
          >
            ✦ Generate Scope
          </button>

          {onBuildEstimate && (
            <button
              onClick={() => { if (latestScope && !building) { onBuildEstimate(latestScope); onClose() } }}
              disabled={!latestScope || building}
              title={building ? 'Building the estimate…' : 'Analyse scope and auto-populate all phases'}
              style={{
                background: building ? '#f1c9a0' : latestScope ? '#e67e22' : '#e0e0e0',
                color: latestScope ? '#fff' : '#999',
                border: 'none',
                borderRadius: 6,
                padding: '8px 14px',
                fontSize: 12,
                fontWeight: 600,
                cursor: building ? 'wait' : latestScope ? 'pointer' : 'not-allowed',
                whiteSpace: 'nowrap',
                transition: 'all 0.2s',
              }}
            >
              {building ? '⏳ Building…' : '✦ Build Estimate'}
            </button>
          )}

          <button
            onClick={() => { if (latestScope) { onInsert(latestScope); onClose() } }}
            disabled={!latestScope}
            title="Insert scope into quote without building estimate"
            style={{
              background: latestScope ? 'var(--moss)' : '#e0e0e0',
              color: latestScope ? '#fff' : '#999',
              border: 'none',
              borderRadius: 6,
              padding: '8px 14px',
              fontSize: 12,
              fontWeight: 600,
              cursor: latestScope ? 'pointer' : 'not-allowed',
              whiteSpace: 'nowrap',
              transition: 'all 0.2s',
            }}
          >
            ✓ Update scope only
          </button>
        </div>

        {/* ── Attachment preview strip ── */}
        {(attachments.length > 0 || processing) && (
          <div style={{ padding: '8px 16px', borderTop: '1px solid var(--border)', background: '#f4f7fb', flexShrink: 0, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            {attachments.map(att => (
              <div
                key={att.id}
                style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px 4px 5px', background: '#fff', border: '1px solid #cdd6e0', borderRadius: 8, fontSize: 11, maxWidth: 190 }}
              >
                {att.isImage
                  ? <img src={`data:image/jpeg;base64,${att.dataBase64}`} alt={att.name}
                      style={{ width: 34, height: 34, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }} />
                  : <span style={{ fontSize: 22, lineHeight: 1, flexShrink: 0 }}>📄</span>
                }
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--ink)', fontSize: 11 }}>{att.name}</div>
                  <div style={{ color: 'var(--muted)', fontSize: 10 }}>
                    {fmtBytes(att.size)}
                    {att.storageKey ? ' · ✓ saved' : ''}
                  </div>
                </div>
                <button
                  onClick={() => setAttachments(prev => prev.filter(a => a.id !== att.id))}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#c0392b', fontSize: 16, padding: 0, lineHeight: 1, flexShrink: 0 }}
                >×</button>
              </div>
            ))}
            {processing && (
              <span style={{ fontSize: 11, color: 'var(--muted)', fontStyle: 'italic' }}>Reading file…</span>
            )}
            <div style={{ fontSize: 10, color: 'var(--muted)', width: '100%', marginTop: 2 }}>
              📎 {attachments.length}/{MAX_ATTACH} files — send your message to analyse{attachments.length > 1 ? ' them' : ' it'}
            </div>
          </div>
        )}

        {/* ── Input row ── */}
        <div style={{ padding: '10px 16px 14px', borderTop: attachments.length > 0 || processing ? 'none' : '1px solid var(--border)', display: 'flex', gap: 8, flexShrink: 0, alignItems: 'flex-end' }}>

          {/* The two attach buttons share one column so the message box keeps its width */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}>
          {/* Attach button — overlay pattern so no programmatic .click() needed */}
          <div
            title={
              attachments.length >= MAX_ATTACH
                ? `Max ${MAX_ATTACH} files per message`
                : 'Attach building plans, drawings, or photos (PDF, JPG, PNG)'
            }
            style={{ position: 'relative', width: 42, height: 27, flexShrink: 0 }}
          >
            {/* Visual button face */}
            <div
              style={{
                width: '100%', height: '100%', borderRadius: 8,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 20,
                background: attachments.length > 0 ? '#dff0f8' : '#f0f2ee',
                color:      attachments.length > 0 ? '#1a6080' : 'var(--ink)',
                opacity: (processing || attachments.length >= MAX_ATTACH) ? 0.4 : 1,
                transition: 'background 0.2s',
                pointerEvents: 'none',          // let the input on top receive clicks
              }}
            >
              📎
            </div>
            {/* Transparent file input covers the whole button */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf,application/pdf"
              multiple
              disabled={processing || attachments.length >= MAX_ATTACH}
              style={{
                position: 'absolute', top: 0, left: 0,
                width: '100%', height: '100%',
                opacity: 0,
                cursor: (processing || attachments.length >= MAX_ATTACH) ? 'not-allowed' : 'pointer',
              }}
              onChange={e => {
                if (e.target.files?.length) handleFiles(e.target.files)
                // Reset so the same file can be re-selected if needed
                e.target.value = ''
              }}
            />
          </div>

          {/* Pick from the customer's or lead's files (the paperclip above is the computer) */}
          <button
            type="button"
            title="Pick plans or photos already filed for the customer or the lead"
            aria-label="Pick from the customer's or lead's files"
            disabled={processing || attachments.length >= MAX_ATTACH}
            onClick={() => setPickerOpen(true)}
            style={{ width: 42, height: 27, flexShrink: 0, borderRadius: 8, border: 'none', fontSize: 16, padding: 0, background: '#f0f2ee', color: 'var(--ink)', cursor: (processing || attachments.length >= MAX_ATTACH) ? 'not-allowed' : 'pointer', opacity: (processing || attachments.length >= MAX_ATTACH) ? 0.4 : 1 }}
          >
            📁
          </button>
          </div>
          <QuoteFilePicker open={pickerOpen} onClose={() => setPickerOpen(false)} customer={customer} leadId={leadId} excludeQuoteId={fileKey} onPick={files => handleFiles(files)} />

          {/* Text input */}
          <textarea
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKey}
            placeholder={
              listening
                ? 'Listening… speak now'
                : attachments.length > 0
                ? 'Add any context, or just send to analyse the plans…'
                : 'Describe the job or ask for changes… (Enter to send)'
            }
            rows={2}
            disabled={loading}
            style={{
              flex: 1, minWidth: 0, resize: 'none', borderRadius: 8, padding: '8px 12px',
              fontSize: 13, fontFamily: 'inherit', outline: 'none', lineHeight: 1.5,
              border: listening ? '2px solid #e74c3c' : '1px solid var(--border)',
              background: listening ? '#fff8f8' : '#fff',
              transition: 'border-color 0.2s, background 0.2s',
            }}
          />

          {/* Mic button */}
          <button
            onClick={toggleMic}
            title={listening ? 'Stop recording' : 'Click to speak'}
            style={{
              border: 'none', borderRadius: 8, width: 42, height: 42, flexShrink: 0,
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18, transition: 'background 0.2s',
              background: listening ? '#e74c3c' : '#f0f2ee',
              color:      listening ? '#fff' : 'var(--ink)',
              position: 'relative',
            }}
          >
            🎤
            {listening && (
              <span style={{ position: 'absolute', inset: -3, borderRadius: 11, border: '2px solid #e74c3c', animation: 'micPulse 1s ease-in-out infinite', pointerEvents: 'none' }} />
            )}
          </button>

          {/* Send button */}
          <button
            onClick={() => send()}
            disabled={!canSend}
            style={{
              background: 'var(--moss)', color: '#fff', border: 'none', borderRadius: 8,
              width: 42, height: 42, fontSize: 20, cursor: 'pointer', flexShrink: 0,
              opacity: canSend ? 1 : 0.4, transition: 'opacity 0.15s',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            ↑
          </button>
        </div>
    </div>
  )   // end chatPanel

  const styles = (
    <style>{`
      @keyframes slideUp {
        from { transform: translateY(20px); opacity: 0; }
        to   { transform: translateY(0);    opacity: 1; }
      }
      @keyframes dotBounce {
        0%, 80%, 100% { transform: translateY(0); opacity: 0.35; }
        40%           { transform: translateY(-6px); opacity: 1; }
      }
      @keyframes micPulse {
        0%, 100% { transform: scale(1);    opacity: 1; }
        50%       { transform: scale(1.25); opacity: 0.4; }
      }
    `}</style>
  )

  // Popped out: a floating window over the page (the writer keeps all its state, only where it is drawn changes)
  if (embedded && floating && typeof document !== 'undefined') {
    const r = floatRect()
    return (
      <>
        {createPortal(
          <div
            ref={wrapRef}
            onDragOver={e => e.preventDefault()}
            onDrop={handleDrop}
            style={{
              position: 'fixed', left: r.x, top: r.y, width: r.w, height: r.h, zIndex: 9000,
              minWidth: 340, minHeight: fwCollapsed ? 0 : 300, maxWidth: '100vw', maxHeight: '100vh',
              borderRadius: 12, boxShadow: '0 18px 50px rgba(0,0,0,0.35)', overflow: 'hidden',
              resize: fwCollapsed || fwMaxed ? 'none' : 'both',
            }}
          >
            {chatPanel}
          </div>,
          document.body,
        )}
        {styles}
      </>
    )
  }

  // Embedded: render inline without modal overlay
  if (embedded) {
    return <>{chatPanel}{styles}</>
  }

  // Modal: fixed overlay
  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 9999, display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end', padding: 16 }}
      onClick={e => e.stopPropagation()}
      onDragOver={e => e.preventDefault()}
      onDrop={handleDrop}
    >
      {chatPanel}
      {styles}
    </div>
  )
}
