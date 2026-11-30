'use client'

/**
 * SendQuoteModal
 *
 * Allows the user to send a quote to a client via email with a PDF attachment.
 * - Generates the PDF server-side via /api/generate-quote-pdf
 * - Sends via Resend through /api/notify-client (quote_sent type)
 * - Includes an optional personal message field
 */

import { useState } from 'react'
import { useApp } from '@/contexts/AppContext'
import type { Quote } from '@/lib/types'
import { DEFAULT_CLIENT_PORTAL_SETTINGS } from '@/lib/types'
import type { NotifyClientPayload } from '@/app/api/notify-client/route'
import { quoteTotal } from '@/lib/utils'
import { useDraggableModal } from './useDraggableModal'
import ModalResizeHandle from './ModalResizeHandle'
import ModalMaximizeButton from './ModalMaximizeButton'
import QuoteAttachments from './QuoteAttachments'
import { fileCountWords } from './QuotePhotosFiles'
import type { QuoteDocument } from '@/lib/types'

interface Props {
  quote: Quote
  onClose: () => void
  onSent?: () => void
}

export default function SendQuoteModal({ quote, onClose, onSent }: Props) {
  const { settings, clients } = useApp()

  // Look up this client's portal settings to pre-select the right PDF type
  const matchedClient = clients.find(
    c => c.email && quote.customer.email &&
      c.email.toLowerCase() === quote.customer.email.toLowerCase()
  )
  const clientSettings = matchedClient?.portalSettings ?? DEFAULT_CLIENT_PORTAL_SETTINGS

  const [toEmail, setToEmail]     = useState(quote.customer.email || '')
  const [message, setMessage]     = useState('')
  // Defaults to this client's own "Quote Display" setting (Portal & Quote
  // Settings) — the same one that already governs the portal and HTML email —
  // but can be overridden per-send.
  const [pdfView, setPdfView]     = useState<'full' | 'phase_totals' | 'phases' | 'total_only'>(clientSettings.quoteView)
  const [busy, setBusy]           = useState<'pdf' | 'sending' | null>(null)
  const [sent, setSent]           = useState(false)
  const [error, setError]         = useState('')
  // the quote's own photos and files: added and ticked here before sending (saved as they are added, whether or not the quote is then sent)
  const [attachments, setAttachments] = useState<QuoteDocument[]>([])
  const { boxRef, draggableStyle, onHeaderMouseDown, onResizeMouseDown, onOverlayClick, isMaximized, toggleMaximize } = useDraggableModal()

  const total = quoteTotal(quote)

  async function handleSend() {
    if (!toEmail.trim()) { setError('Please enter a recipient email address.'); return }
    setError('')
    setBusy('pdf')

    try {
      // 1. Generate PDF
      const pdfRes = await fetch('/api/generate-quote-pdf', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          quote,
          settings,
          quoteView:        pdfView,
          showScope:        clientSettings.showScope,
          showPaymentTerms: clientSettings.showPaymentTerms,
        }),
      })

      if (!pdfRes.ok) {
        const e = await pdfRes.json().catch(() => ({}))
        throw new Error(e.error || `PDF generation failed (${pdfRes.status})`)
      }

      const { pdf: pdfBase64 } = await pdfRes.json()
      setBusy('sending')

      // 2. Send via Resend — call directly so we can check the result
      const filename = `Quote-${quote.ref || 'Draft'}-${(quote.customer.name || 'Client').replace(/[^a-z0-9]/gi, '_')}.pdf`

      const portalUrl = `${window.location.origin}/portal/login?email=${encodeURIComponent(toEmail.trim())}`
      // Look up by the actual recipient address (toEmail can be edited away from the
      // quote's own customer.email, unlike matchedClient above which is fixed to it).
      const recipientClient = clients.find(
        c => c.email && c.email.toLowerCase() === toEmail.trim().toLowerCase()
      )
      const payload: NotifyClientPayload = {
        type:         'quote_sent',
        clientName:   quote.customer.name || 'Customer',
        clientEmail:  toEmail.trim(),
        clientId:     recipientClient?.id,
        clientPhone:  recipientClient?.phone || undefined,
        jobType:      quote.jobType || '',
        jobAddress:   quote.customer.address || '',
        quoteRef:     quote.ref || '',
        quoteTotal:   total,
        vatIncluded:  quote.vatIncluded,
        message:      message.trim() || undefined,
        companyName:  settings.name,
        companyPhone: settings.phone,
        companyEmail: settings.email,
        portalUrl,
        pdfBase64,
        pdfFilename:  filename,
      }

      const notifyRes = await fetch('/api/notify-client', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(payload),
      })

      const notifyData = await notifyRes.json().catch(() => ({}))
      const result = notifyData?.sent as { email: boolean; errors?: string[] } | undefined

      // Check if email was actually delivered
      if (!result?.email) {
        const errs: string[] = result?.errors ?? []
        // Show the raw Resend error — easiest to diagnose
        const detail = errs.length ? errs.join(' | ') : 'No error detail returned. Check RESEND_API_KEY and NOTIFY_FROM_EMAIL are set in Netlify and trigger a new deploy.'
        throw new Error(`Email not sent: ${detail}`)
      }

      setSent(true)
      onSent?.()

    } catch (err) {
      // Supabase errors are plain objects, not Error instances — extract .message from
      // anything error-shaped instead of only real Error instances (see Quick Quote fix).
      const msg = err instanceof Error ? err.message
        : (err && typeof err === 'object' && 'message' in err) ? String((err as { message: unknown }).message)
        : 'Something went wrong. Please try again.'
      setError(msg)
      console.error('Send quote failed:', err)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="modal-overlay" onClick={e => onOverlayClick(e, onClose)}>
      <div ref={boxRef} className="modal-box" style={{ width: 'min(520px,96vw)', maxHeight: '90vh', ...draggableStyle }}>

        {/* Header */}
        <div className="modal-hd" onMouseDown={onHeaderMouseDown}>
          <div>
            <div style={{ fontWeight: 700 }}>✉ Send Quote to Client</div>
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
              {quote.ref || 'Draft'} — {quote.customer.name || '—'} · {quote.jobType}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <ModalMaximizeButton isMaximized={isMaximized} onClick={toggleMaximize} />
            <button className="modal-close" onClick={onClose}>×</button>
          </div>
        </div>

        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16, overflowY: 'auto', minHeight: 0, flex: 1 }}>

          {sent ? (
            /* ── Success state ── */
            <div style={{ textAlign: 'center', padding: '24px 0' }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
              <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6 }}>Quote sent!</div>
              <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 20 }}>
                Email with PDF attachment sent to <strong>{toEmail}</strong>
              </div>
              <button
                className="btn-sm btn-primary"
                onClick={onClose}
                style={{ padding: '8px 24px', fontSize: 13 }}
              >
                Close
              </button>
            </div>
          ) : (
            <>
              {/* Quote summary card */}
              <div style={{
                background: '#f8faf2',
                border: '1px solid #c8e89a',
                borderRadius: 8,
                padding: '14px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{quote.ref || 'Draft'} — {quote.jobType}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                    {quote.customer.address || 'No address'}
                  </div>
                </div>
                <div style={{ fontWeight: 700, fontSize: 16, color: '#2b3a2b' }}>
                  £{total.toLocaleString('en-GB', { minimumFractionDigits: 2 })}
                  {quote.vatIncluded && <span style={{ fontSize: 10, fontWeight: 400, color: 'var(--muted)', marginLeft: 4 }}>inc. VAT</span>}
                </div>
              </div>

              {/* PDF detail level — same three levels as Quote Display in Portal & Quote Settings */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 8 }}>
                  PDF Detail Level
                </label>
                <div style={{ display: 'flex', gap: 0, borderRadius: 6, overflow: 'hidden', border: '1.5px solid var(--border)' }}>
                  {(['full', 'phase_totals', 'phases', 'total_only'] as const).map(v => (
                    <button
                      key={v}
                      onClick={() => setPdfView(v)}
                      style={{
                        flex: 1, padding: '9px 8px', border: 'none', cursor: 'pointer',
                        background: pdfView === v ? '#2b3a2b' : '#fff',
                        color: pdfView === v ? '#fff' : 'var(--text)',
                        fontSize: 12, fontWeight: pdfView === v ? 700 : 400,
                        fontFamily: 'inherit', transition: 'all 0.15s',
                      }}
                    >
                      {v === 'full' ? '📊 Full' : v === 'phase_totals' ? '🧮 Phase totals' : v === 'phases' ? '📋 Phases only' : '💷 Total only'}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6, lineHeight: 1.4 }}>
                  {pdfView === 'full'
                    ? '✓ Shows every phase total and individual line item cost.'
                    : pdfView === 'phase_totals'
                    ? '✓ Shows each phase with its total and its items — no line prices.'
                    : pdfView === 'phases'
                    ? '✓ Shows the phases and their items — no phase or item prices (the total is at the foot).'
                    : '✓ Shows the grand total only — no phase or item breakdown.'}
                </div>
              </div>

              {/* PDF notice */}
              <div style={{
                background: '#fff8e1',
                border: '1px solid #ffe082',
                borderRadius: 6,
                padding: '10px 14px',
                fontSize: 12,
                color: '#5d4037',
              }}>
                📎 A PDF copy of this quote will be automatically attached to the email. Photos and files are not attached: your client sees the ticked ones below in their portal.
              </div>

              {/* Photos and files for the client's portal */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 2 }}>Photos &amp; files for your client</div>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 8 }}>{fileCountWords(attachments)}</div>
                {clientSettings.showQuotesTab === false && (
                  <div style={{ fontSize: 12, color: '#92400e', background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 6, padding: '8px 12px', marginBottom: 8 }}>
                    This client&apos;s Quotes tab is switched off in their portal settings, so they will not see these files.
                  </div>
                )}
                <QuoteAttachments quoteId={quote.id} attachments={attachments} onAttachmentsChange={setAttachments} customer={quote.customer} />
              </div>

              {/* Recipient */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }}>
                  Send to (email)
                </label>
                <input
                  type="email"
                  value={toEmail}
                  onChange={e => setToEmail(e.target.value)}
                  placeholder="client@email.com"
                  style={{
                    width: '100%', padding: '8px 10px', fontSize: 13, boxSizing: 'border-box',
                    border: '1px solid var(--border)', borderRadius: 4, fontFamily: 'inherit',
                  }}
                />
              </div>

              {/* Personal message */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }}>
                  Personal message <span style={{ fontWeight: 400, color: 'var(--muted)' }}>(optional)</span>
                </label>
                <textarea
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  rows={4}
                  placeholder={`e.g. Hi ${quote.customer.name?.split(' ')[0] || 'there'}, please find attached our quotation for the works we discussed. We look forward to hearing from you.`}
                  style={{
                    width: '100%', padding: '8px 10px', fontSize: 13, boxSizing: 'border-box',
                    border: '1px solid var(--border)', borderRadius: 4, fontFamily: 'inherit',
                    resize: 'vertical', minHeight: 90,
                  }}
                />
              </div>

              {/* Error */}
              {error && (
                <div style={{ background: '#fff0f0', border: '1px solid #ffb0b0', borderRadius: 6, padding: '10px 14px', fontSize: 12, color: '#c00' }}>
                  ⚠ {error}
                </div>
              )}

              {/* Actions */}
              {/* stays in view while the window is scrolled */}
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', padding: '10px 0', position: 'sticky', bottom: -20, background: 'var(--cream)', borderTop: '1px solid var(--border)', zIndex: 2 }}>
                <button className="btn-sm btn-outline" onClick={onClose} disabled={!!busy}>
                  Cancel
                </button>
                <button
                  onClick={handleSend}
                  disabled={!!busy || !toEmail.trim()}
                  style={{
                    padding: '8px 20px', fontSize: 13, fontWeight: 600, borderRadius: 4, border: 'none',
                    background: busy ? '#aaa' : '#2b3a2b', color: '#fff',
                    cursor: busy ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
                    display: 'flex', alignItems: 'center', gap: 7,
                    opacity: !toEmail.trim() ? 0.5 : 1,
                  }}
                >
                  {busy === 'pdf'
                    ? '⏳ Generating PDF…'
                    : busy === 'sending'
                    ? '📤 Sending…'
                    : '📤 Send Quote + PDF'}
                </button>
              </div>

              {/* Resend config hint */}
              <div style={{ fontSize: 11, color: 'var(--muted)', borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                Emails are sent via Resend. Make sure <code style={{ background: '#f0f0f0', padding: '1px 4px', borderRadius: 2 }}>RESEND_API_KEY</code> and <code style={{ background: '#f0f0f0', padding: '1px 4px', borderRadius: 2 }}>NOTIFY_FROM_EMAIL</code> are set in your Netlify environment variables.
              </div>
            </>
          )}
        </div>
        {!isMaximized && <ModalResizeHandle onMouseDown={onResizeMouseDown} />}
      </div>
    </div>
  )
}
