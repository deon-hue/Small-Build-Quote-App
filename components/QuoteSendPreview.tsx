'use client'

// "See it before you send it": the client's page and the PDF that would be attached, for the view chosen in Send Quote. Drawn into the page body so it sits over the pop-up it came from.

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { buildHtmlClientView } from '@/lib/quoteHtml'
import type { Quote, QuoteView, Settings } from '@/lib/types'

interface Props {
  quote: Quote
  settings: Settings
  view: QuoteView
  viewLabel: string
  showScope: boolean
  showPaymentTerms: boolean
  onClose: () => void
}

export default function QuoteSendPreview({ quote, settings, view, viewLabel, showScope, showPaymentTerms, onClose }: Props) {
  const [tab, setTab] = useState<'page' | 'pdf'>('page')
  const [pdfUrl, setPdfUrl] = useState('')
  const [pdfError, setPdfError] = useState('')
  const html = useMemo(() => buildHtmlClientView(quote, settings, { quoteView: view, showScope, showPaymentTerms }), [quote, settings, view, showScope, showPaymentTerms])

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [onClose])

  useEffect(() => {
    if (tab !== 'pdf' || pdfUrl) return
    let live = true
    setPdfError('')
    ;(async () => {
      try {
        const res = await fetch('/api/generate-quote-pdf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quote, settings, quoteView: view, showScope, showPaymentTerms }) })
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `PDF generation failed (${res.status})`)
        const { pdf } = await res.json()
        if (!live) return
        setPdfUrl(URL.createObjectURL(new Blob([Uint8Array.from(atob(pdf), c => c.charCodeAt(0))], { type: 'application/pdf' })))
      } catch (e) {
        if (live) setPdfError(e instanceof Error ? e.message : 'Could not make the PDF')
      }
    })()
    return () => { live = false }
  }, [tab, pdfUrl, quote, settings, view, showScope, showPaymentTerms])

  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl) }, [pdfUrl])

  const button = (on: boolean): React.CSSProperties => ({ padding: '6px 14px', fontSize: 13, border: '1px solid #cbd5e1', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', background: on ? '#2b3a2b' : '#fff', color: on ? '#fff' : '#1e293b', fontWeight: on ? 700 : 400 })

  return createPortal(
    <div role="dialog" aria-label="What your client will see" onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 100002, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
      <div onClick={e => e.stopPropagation()} style={{ width: 'min(960px, 100%)', height: '94vh', background: '#fff', color: '#1e293b', borderRadius: 10, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', padding: '10px 14px', borderBottom: '1px solid #e2e8f0' }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>What your client will see</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>{viewLabel}</div>
          </div>
          <button type="button" style={button(tab === 'page')} onClick={() => setTab('page')}>Quote page</button>
          <button type="button" style={button(tab === 'pdf')} onClick={() => setTab('pdf')}>PDF attachment</button>
          <button type="button" style={button(false)} onClick={onClose}>Close</button>
        </div>
        <div style={{ flex: 1, minHeight: 0, background: '#f1f5f9' }}>
          {tab === 'page'
            ? <iframe title="Quote page preview" srcDoc={html} sandbox="" style={{ width: '100%', height: '100%', border: 0 }} />
            : pdfError ? <div style={{ padding: 24, color: '#b91c1c', fontSize: 13 }}>{pdfError}</div>
              : pdfUrl ? <iframe title="PDF preview" src={pdfUrl} style={{ width: '100%', height: '100%', border: 0 }} />
                : <div style={{ padding: 24, fontSize: 13, color: '#64748b' }}>Making the PDF…</div>}
        </div>
      </div>
    </div>,
    document.body,
  )
}
