'use client'

// A look at a plan file before choosing it: rest the mouse on its row and a small picture of it comes up (a photo as it is, a PDF's first page), or press 👁 for a big one
// (the way to do it on a touchscreen). A file is only fetched when it is looked at, and is kept while the window is open so looking again, or using it, does not fetch it twice.

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { pdfjsResources } from '@/lib/pdfjs-resources'

export interface PreviewFile { key: string; name: string; mime: string; /** bytes, when known */ size?: number; load: () => Promise<Blob | null> }

type Looked = { state: 'loading' } | { state: 'ready'; src: string; pages: number } | { state: 'error'; why: string }

/** a bigger file than this is not fetched just by resting the mouse on it: press 👁 */
const HOVER_LIMIT = 30 * 1024 * 1024
const HOVER_DELAY_MS = 300
const isPdf = (f: { name: string; mime: string }) => f.mime === 'application/pdf' || /\.pdf$/i.test(f.name)

async function pictureOfPdf(blob: Blob): Promise<{ src: string; pages: number }> {
  const pdfjsLib = await import('pdfjs-dist')
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`
  const task = pdfjsLib.getDocument({ data: await blob.arrayBuffer(), ...pdfjsResources(pdfjsLib.version) })
  try {
    const pdf = await task.promise
    const page = await pdf.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: 1400 / Math.max(base.width, base.height) })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvas, canvasContext: ctx, viewport }).promise
    return { src: canvas.toDataURL('image/jpeg', 0.85), pages: pdf.numPages }
  } finally {
    task.destroy().catch(() => {})
  }
}

/** how a screen other than the plan picker wants it: its own words when a file cannot be shown, its own button style, a bigger hover picture */
export interface PreviewOptions { failNote?: string; buttonClass?: string; hoverWidth?: number; hoverHeight?: number }

export function usePlanPreview(active: boolean, options: PreviewOptions = {}) {
  const { failNote = 'You can still use it as the plan.', buttonClass, hoverWidth = 420, hoverHeight = 440 } = options
  const [looked, setLooked] = useState<Record<string, Looked>>({})
  const [hover, setHover] = useState<{ file: PreviewFile; row: DOMRect } | null>(null)
  const [big, setBig] = useState<PreviewFile | null>(null)
  const blobs = useRef(new Map<string, Blob>())
  const asked = useRef(new Set<string>())
  const urls = useRef<string[]>([])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const stopTimer = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null } }
  const forget = useCallback(() => {
    stopTimer(); setHover(null); setBig(null); setLooked({})
    urls.current.forEach(u => URL.revokeObjectURL(u)); urls.current = []; blobs.current.clear(); asked.current.clear()
  }, [])
  // the window closing lets go of everything
  useEffect(() => { if (!active) forget() }, [active, forget])
  useEffect(() => () => { stopTimer(); urls.current.forEach(u => URL.revokeObjectURL(u)) }, [])
  useEffect(() => {
    if (!big) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setBig(null) } }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [big])

  const look = useCallback(async (f: PreviewFile) => {
    if (asked.current.has(f.key)) return
    asked.current.add(f.key)
    setLooked(m => ({ ...m, [f.key]: { state: 'loading' } }))
    try {
      const blob = await f.load()
      if (!blob) throw new Error('missing')
      blobs.current.set(f.key, blob)
      let ready: { src: string; pages: number }
      if (isPdf(f)) ready = await pictureOfPdf(blob)
      else {
        const url = URL.createObjectURL(blob.type ? blob : new Blob([blob], { type: f.mime }))
        urls.current.push(url)
        ready = { src: url, pages: 1 }
      }
      setLooked(m => ({ ...m, [f.key]: { state: 'ready', ...ready } }))
    } catch {
      asked.current.delete(f.key)   // so it can be tried again
      setLooked(m => ({ ...m, [f.key]: { state: 'error', why: blobs.current.has(f.key) ? `This file cannot be previewed here. ${failNote}` : 'Could not fetch that file. It may have been removed.' } }))
    }
  }, [failNote])

  /** on the file's row */
  const rowProps = (f: PreviewFile) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => {
      if (typeof window.matchMedia === 'function' && !window.matchMedia('(hover: hover)').matches) return
      const row = e.currentTarget.getBoundingClientRect()
      stopTimer()
      timer.current = setTimeout(() => { setHover({ file: f, row }); if (!(f.size && f.size > HOVER_LIMIT)) look(f) }, HOVER_DELAY_MS)
    },
    onMouseLeave: () => { stopTimer(); setHover(null) },
  })
  const eyeButton = (f: PreviewFile) => (
    <button type="button" title="Look at this file" aria-label={'Preview ' + f.name} onClick={e => { e.stopPropagation(); stopTimer(); setHover(null); setBig(f); look(f) }}
      className={buttonClass}
      style={buttonClass ? undefined : { fontSize: 14, padding: '2px 8px', minWidth: 34, borderRadius: 5, border: '1px solid var(--to-border, #e2e8f0)', background: 'transparent', color: 'inherit', cursor: 'pointer' }}>👁</button>
  )

  const inside = (f: PreviewFile, maxH: string) => {
    const l = looked[f.key]
    if (!l) return <div style={{ padding: 24, fontSize: 12, color: '#64748b' }}>This is a large file: press 👁 to look at it.</div>
    if (l.state === 'loading') return <div style={{ padding: 24, fontSize: 12, color: '#64748b' }}>⏳ Getting the preview…</div>
    if (l.state === 'error') return <div style={{ padding: 24, fontSize: 12, color: '#92400e' }}>{l.why}</div>
    return (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img data-testid="plan-preview" src={l.src} alt={f.name} style={{ display: 'block', maxWidth: '100%', maxHeight: maxH, margin: '0 auto', background: '#fff' }}
          onError={() => setLooked(m => ({ ...m, [f.key]: { state: 'error', why: `This kind of picture cannot be previewed on this device. ${failNote}` } }))} />
        {l.pages > 1 && <div style={{ fontSize: 11, color: '#64748b', textAlign: 'center', padding: '4px 0' }}>Page 1 of {l.pages}</div>}
      </>
    )
  }

  const card: React.CSSProperties = { background: '#fff', color: '#1e293b', border: '1px solid #cbd5e1', borderRadius: 10, boxShadow: '0 16px 48px rgba(0,0,0,0.45)', overflow: 'hidden' }
  const title = (f: PreviewFile) => <div style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</div>

  let popup: React.ReactNode = null
  if (active && typeof document !== 'undefined') {
    if (big) {
      popup = createPortal(
        <div onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget) setBig(null) }} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 3200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div role="dialog" aria-label={'Preview of ' + big.name} style={{ ...card, width: 'min(1000px, 94vw)', maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: '1px solid #e2e8f0' }}>
              {title(big)}
              <button type="button" onClick={() => setBig(null)} aria-label="Close preview" style={{ background: 'none', border: 'none', fontSize: 22, lineHeight: 1, cursor: 'pointer', color: 'inherit' }}>×</button>
            </div>
            <div style={{ overflow: 'auto', background: '#f1f5f9' }}>{inside(big, '80vh')}</div>
          </div>
        </div>, document.body)
    } else if (hover) {
      // beside the row, where it hides none of the list: to the right if there is room, else to the left (narrower if need be); on a narrow screen, under or over the row
      const vw = window.innerWidth, vh = window.innerHeight
      const roomRight = vw - hover.row.right - 28, roomLeft = hover.row.left - 28
      const beside = Math.max(roomRight, roomLeft) >= 260
      const width = Math.min(hoverWidth, beside ? Math.max(roomRight, roomLeft) : vw - 24), height = Math.min(hoverHeight, vh - 24)
      const x = !beside ? Math.max(8, Math.min(vw - width - 8, hover.row.left + hover.row.width * 0.2)) : roomRight >= width ? hover.row.right + 20 : hover.row.left - 20 - width
      const y = beside ? Math.max(8, Math.min(vh - height - 8, hover.row.top + hover.row.height / 2 - height / 2)) : hover.row.bottom + height + 8 <= vh ? hover.row.bottom + 6 : Math.max(8, hover.row.top - height - 6)
      popup = createPortal(
        <div data-testid="plan-hover" style={{ ...card, position: 'fixed', left: x, top: y, width, zIndex: 3200, pointerEvents: 'none' }}>
          <div style={{ display: 'flex', padding: '7px 10px', borderBottom: '1px solid #e2e8f0' }}>{title(hover.file)}</div>
          <div style={{ background: '#f1f5f9' }}>{inside(hover.file, `${height - 70}px`)}</div>
        </div>, document.body)
    }
  }

  /** the file already fetched for a preview, if there is one */
  const fetched = (key: string) => blobs.current.get(key) ?? null
  return { rowProps, eyeButton, popup, fetched, hide: () => { stopTimer(); setHover(null) } }
}
