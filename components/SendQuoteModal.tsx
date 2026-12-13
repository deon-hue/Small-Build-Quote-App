'use client'

/**
 * SendQuoteModal
 *
 * Allows the user to send a quote to a client via email with a PDF attachment.
 * - Generates the PDF server-side via /api/generate-quote-pdf
 * - Sends via Resend through /api/notify-client (quote_sent type)
 * - Includes an optional personal message field
 */

import { useEffect, useState } from 'react'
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
import type { QuoteDocument, QuoteView } from '@/lib/types'
import { QUOTE_VIEW_CHOICES, VIEW_FLAGS, viewForQuote, subPhasesWithoutDescription } from '@/lib/client-quote-view'
import { longDate, validUntilOnSending, daysToStore, toDateBox, chosenDate } from '@/lib/quote-dates'
import { saveSentCopy, listSentCopies, sentCopyUrl, type SentCopy } from '@/lib/quote-sent-copies'
import { createClient } from '@/lib/supabase/client'
import QuoteSendPreview from './QuoteSendPreview'
import { useQuoteWithPhoto } from './useQuoteWithPhoto'

interface Props {
  quote: Quote
  onClose: () => void
  /** the email has gone, showing the client this view of the quote, which is now valid for this many days from the day it was made */
  onSent?: (view: QuoteView, expiryDays: number) => void
}

export default function SendQuoteModal({ quote, onClose, onSent }: Props) {
  const { settings, clients } = useApp()
  const withPhoto = useQuoteWithPhoto(quote)   // only the preview of the page shows the photo

  // Look up this client's portal settings to pre-select the right PDF type
  const matchedClient = clients.find(
    c => c.email && quote.customer.email &&
      c.email.toLowerCase() === quote.customer.email.toLowerCase()
  )
  const clientSettings = matchedClient?.portalSettings ?? DEFAULT_CLIENT_PORTAL_SETTINGS

  const [toEmail, setToEmail]     = useState(quote.customer.email || '')
  const [message, setMessage]     = useState('')
  // Starts on what this quote was last sent as, else the client's own "Quote Display" setting; whatever is chosen here is what this quote is sent as
  const [view, setView]           = useState<QuoteView>(viewForQuote(quote, clientSettings.quoteView))
  const [previewing, setPreviewing] = useState(false)
  const [copies, setCopies]       = useState<SentCopy[]>([])
  // the clock starts today: 30 days, or the date it already has if that is later, and it can be changed here
  const [until, setUntil] = useState(() => toDateBox(validUntilOnSending(quote)))
  const untilDate = chosenDate(until)
  const expiryDays = untilDate ? daysToStore(quote, untilDate) : quote.expiryDays ?? null
  // the quote as it will be once sent: the PDF, the preview and the email all carry the date chosen
  const asSent: Quote = { ...quote, status: 'sent', expiryDays }
  const choice = QUOTE_VIEW_CHOICES.find(c => c.value === view) ?? QUOTE_VIEW_CHOICES[0]
  const noWords = VIEW_FLAGS[view].phases ? subPhasesWithoutDescription(quote) : []
  useEffect(() => {
    let live = true
    listSentCopies(createClient(), quote.id).then(list => { if (live) setCopies(list) })
    return () => { live = false }
  }, [quote.id])
  async function openCopy(path: string) {
    // the window is opened at the click, before the link is fetched, so the browser does not block it
    const w = window.open('', '_blank')
    const url = await sentCopyUrl(createClient(), path)
    if (!url) { w?.close(); setError('Could not open that copy.'); return }
    if (w) w.location.href = url; else window.location.href = url
  }
  const [busy, setBusy]           = useState<'pdf' | 'sending' | null>(null)
  const [sent, setSent]           = useState(false)
  const [error, setError]         = useState('')
  // the quote's own photos and files: added and ticked here before sending (saved as they are added, whether or not the quote is then sent)
  const [attachments, setAttachments] = useState<QuoteDocument[]>([])
  const { boxRef, draggableStyle, onHeaderMouseDown, onResizeMouseDown, onOverlayClick, isMaximized, toggleMaximize } = useDraggableModal()

  const total = quoteTotal(quote)

  async function handleSend() {
    if (!toEmail.trim()) { setError('Please enter a recipient email address.'); return }
    if (!untilDate) { setError('Please pick a "Valid until" date after today.'); return }
    setError('')
    setBusy('pdf')

    try {
      // 1. Generate PDF
      const pdfRes = await fetch('/api/generate-quote-pdf', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          quote: asSent,
          settings,
          quoteView:        view,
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
        quoteValidUntil: longDate(untilDate),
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
      // a copy of exactly what was attached, kept to look back at (the email has gone whether or not this works)
      await saveSentCopy(createClient(), quote.id, view, pdfBase64)
      onSent?.(view, daysToStore(quote, untilDate))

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
                Email with PDF attachment sent to <strong>{toEmail}</strong>, as: {choice.label}.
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

              {/* What the client gets: chosen for each send, used for the PDF and for the quote in their portal */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>What your client will see</div>
                <div role="radiogroup" aria-label="What your client will see" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {QUOTE_VIEW_CHOICES.map(c => (
                    <label key={c.value} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer', border: view === c.value ? '2px solid #5a8a20' : '1.5px solid var(--border)', borderRadius: 6, padding: view === c.value ? '7px 9px' : '7.5px 9.5px', margin: 0 }}>
                      <input type="radio" name="quote-view" checked={view === c.value} onChange={() => setView(c.value)} style={{ width: 14, height: 14, marginTop: 2, flexShrink: 0 }} />
                      <span>
                        <span style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>{c.short}</span>
                        <span style={{ display: 'block', fontSize: 11, color: 'var(--muted)', lineHeight: 1.4 }}>{c.explain}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <button type="button" className="btn-sm btn-outline" onClick={() => setPreviewing(true)} style={{ marginTop: 8, padding: '8px 14px', fontSize: 13 }}>
                  👁 Preview what they will see
                </button>
                {quote.clientView === undefined && (
                  <div style={{ fontSize: 12, color: '#92400e', background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 6, padding: '8px 12px', marginTop: 8 }}>
                    Your choice applies to the PDF, but their portal will keep using their contact&apos;s setting until <code>supabase/client-quote-view.sql</code> has been run.
                  </div>
                )}
                {previewing && (
                  <QuoteSendPreview quote={{ ...withPhoto, status: 'sent', expiryDays }} settings={settings} view={view} viewLabel={choice.label} showScope={clientSettings.showScope} showPaymentTerms={clientSettings.showPaymentTerms} onClose={() => setPreviewing(false)} />
                )}
              </div>

              {/* Things worth a look before it goes */}
              {(noWords.length > 0 || !clientSettings.showPaymentTerms) && (
                <div style={{ fontSize: 12, color: '#92400e', background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 6, padding: '8px 12px', lineHeight: 1.5 }}>
                  {noWords.length > 0 && <div>⚠ No description, so your client sees the name only: {noWords.slice(0, 8).join(', ')}{noWords.length > 8 ? ` and ${noWords.length - 8} more` : ''}.</div>}
                  {!clientSettings.showPaymentTerms && <div>⚠ Payment terms are switched off on this contact, so they are not shown.</div>}
                </div>
              )}

              {/* How long the price holds, counted from today */}
              <div>
                <label htmlFor="quote-valid-until" style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }}>Valid until</label>
                <input id="quote-valid-until" type="date" value={until} min={toDateBox(new Date(Date.now() + 86_400_000))} onChange={e => setUntil(e.target.value)}
                  style={{ padding: '7px 10px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 4, fontFamily: 'inherit' }} />
                <div style={{ fontSize: 11, color: untilDate ? 'var(--muted)' : '#c00', marginTop: 4 }}>
                  {untilDate ? 'Starts at 30 days from today. Your client cannot approve it after this date.' : 'Pick a date after today.'}
                </div>
              </div>

              {/* What has been sent before */}
              {copies.length > 0 && (
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Sent before</div>
                  {copies.slice(0, 6).map(c => (
                    <div key={c.path} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', fontSize: 12, padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
                      <span>{longDate(c.at)} at {c.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} — {QUOTE_VIEW_CHOICES.find(x => x.value === c.view)?.short}</span>
                      <button type="button" className="btn-sm btn-outline" onClick={() => openCopy(c.path)}>Open PDF</button>
                    </div>
                  ))}
                </div>
              )}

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
