'use client'

/**
 * A follow-up email about a quote the client has not answered, sent from Saved Quotes. The words can be changed before it goes, the quote can be attached again,
 * and the route records it (quote_follow_ups) once the email has really gone.
 */

import { useEffect, useState } from 'react'
import { useApp } from '@/contexts/AppContext'
import type { Quote } from '@/lib/types'
import { DEFAULT_CLIENT_PORTAL_SETTINGS } from '@/lib/types'
import type { NotifyClientPayload } from '@/app/api/notify-client/route'
import { quoteTotal, fmt } from '@/lib/utils'
import { viewForQuote } from '@/lib/client-quote-view'
import { quoteDates, longDate } from '@/lib/quote-dates'
import { saveSentCopy, listSentCopies } from '@/lib/quote-sent-copies'
import { createClient } from '@/lib/supabase/client'
import { followUpMessage, FOLLOW_UP_STYLES, type FollowUp } from '@/lib/quote-follow-up'
import MovableBox from './MovableBox'

interface Props {
  quote: Quote
  /** follow-ups already sent about this quote, newest first */
  history: FollowUp[]
  /** false when the table could not be read, so nothing would be recorded */
  canRecord: boolean
  onClose: () => void
  /** an email has gone */
  onSent: () => void
}

const field: React.CSSProperties = { width: '100%', padding: '8px 10px', fontSize: 13, boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 4, fontFamily: 'inherit' }
const amber: React.CSSProperties = { fontSize: 12, color: '#92400e', background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 6, padding: '8px 12px', lineHeight: 1.5 }
const label: React.CSSProperties = { fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }

export default function FollowUpModal({ quote, history, canRecord, onClose, onSent }: Props) {
  const { settings, clients } = useApp()
  const [toEmail, setToEmail] = useState(history[0]?.to || quote.customer.email || '')
  // the starting words follow what we know until they are typed over
  const [typed, setTyped] = useState<string | null>(null)
  const [styleId, setStyleId] = useState(FOLLOW_UP_STYLES[0].id)
  const style = FOLLOW_UP_STYLES.find(x => x.id === styleId) ?? FOLLOW_UP_STYLES[0]
  const [sentOn, setSentOn] = useState<Date | null>(null)
  const [attach, setAttach] = useState(true)
  const [busy, setBusy] = useState<'pdf' | 'sending' | null>(null)
  const [done, setDone] = useState<{ recorded: boolean } | null>(null)
  const [error, setError] = useState('')
  const dates = quoteDates(quote)
  const message = typed ?? followUpMessage({ customerName: quote.customer.name, address: quote.customer.address, sentOn, validUntil: dates.validUntil, style: styleId })

  useEffect(() => {
    let live = true
    listSentCopies(createClient(), quote.id).then(list => { if (live) setSentOn(list[0]?.at ?? null) })
    return () => { live = false }
  }, [quote.id])

  async function send() {
    const to = toEmail.trim()
    if (!to) { setError('Please enter their email address.'); return }
    if (!message.trim()) { setError('The message is empty.'); return }
    setError('')
    try {
      const matched = clients.find(c => c.email && c.email.toLowerCase() === (quote.customer.email || '').toLowerCase())
      const clientSettings = matched?.portalSettings ?? DEFAULT_CLIENT_PORTAL_SETTINGS
      const view = viewForQuote(quote, clientSettings.quoteView)
      let pdfBase64: string | undefined
      if (attach) {
        setBusy('pdf')
        const res = await fetch('/api/generate-quote-pdf', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quote, settings, quoteView: view, showScope: clientSettings.showScope, showPaymentTerms: clientSettings.showPaymentTerms }),
        })
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `PDF generation failed (${res.status})`)
        pdfBase64 = (await res.json()).pdf
      }
      setBusy('sending')
      const recipient = clients.find(c => c.email && c.email.toLowerCase() === to.toLowerCase())
      const payload: NotifyClientPayload = {
        type: 'quote_followup',
        quoteId: quote.id,
        followUpTopic: style.topic,
        clientName: quote.customer.name || 'Customer',
        clientEmail: to,
        clientId: recipient?.id,
        jobType: quote.jobType || '',
        jobAddress: quote.customer.address || '',
        quoteRef: quote.ref || '',
        quoteTotal: quoteTotal(quote),
        vatIncluded: quote.vatIncluded,
        message: message.trim(),
        companyName: settings.name,
        companyPhone: settings.phone,
        companyEmail: settings.email,
        portalUrl: `${window.location.origin}/portal/login?email=${encodeURIComponent(to)}`,
        pdfBase64,
        pdfFilename: pdfBase64 ? `Quote-${quote.ref || 'Draft'}-${(quote.customer.name || 'Client').replace(/[^a-z0-9]/gi, '_')}.pdf` : undefined,
      }
      const res = await fetch('/api/notify-client', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const data = await res.json().catch(() => ({}))
      if (!data?.sent?.email) throw new Error(`Email not sent: ${(data?.sent?.errors ?? [data?.error]).filter(Boolean).join(' | ') || 'no reason was given'}`)
      setDone({ recorded: data.recorded === true })
      if (pdfBase64) await saveSentCopy(createClient(), quote.id, view, pdfBase64)
      onSent()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="modal-overlay">
      <MovableBox className="modal-box" resizable style={{ width: 'min(540px,96vw)', maxHeight: '90vh' }}>
        <div className="modal-hd" data-drag-handle>
          <div>
            <div style={{ fontWeight: 700 }}>↻ Follow up this quote</div>
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{quote.ref || 'Draft'} — {quote.customer.name || '—'} · {fmt(quoteTotal(quote))}</div>
          </div>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div style={{ padding: '18px 24px', display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto', minHeight: 0, flex: 1 }}>
          {done ? (
            <div style={{ textAlign: 'center', padding: '20px 0' }}>
              <div style={{ fontSize: 40, marginBottom: 10 }}>✅</div>
              <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6 }}>Follow-up sent</div>
              <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 14 }}>Sent to <strong>{toEmail.trim()}</strong>. Their reply comes to your company email.</div>
              {!done.recorded && <div style={{ ...amber, textAlign: 'left', marginBottom: 14 }}>The email went, but it could not be noted on the quote. Run <code>supabase/quote-follow-ups.sql</code> if you have not already.</div>}
              <button className="btn-sm btn-primary" onClick={onClose} style={{ padding: '8px 24px', fontSize: 13 }}>Close</button>
            </div>
          ) : (
            <>
              {!canRecord && <div style={amber}>⚠ This follow-up would not be noted on the quote until <code>supabase/quote-follow-ups.sql</code> has been run.</div>}
              {dates.expired && <div style={amber}>⚠ This quote ran out on {longDate(dates.validUntil)}, so they cannot approve it. Change its expiry date on Saved Quotes first.</div>}

              {history.length > 0 && (
                <div>
                  <span style={label}>Already sent</span>
                  {history.slice(0, 5).map(f => (
                    <details key={f.sentAt.toISOString()} style={{ fontSize: 12, borderBottom: '1px solid var(--border)', padding: '4px 0' }}>
                      <summary style={{ cursor: 'pointer' }}>{longDate(f.sentAt)} at {f.sentAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} to {f.to}{f.withQuote ? ', with the quote' : ''}</summary>
                      <div style={{ whiteSpace: 'pre-wrap', color: 'var(--muted)', padding: '6px 0 2px 14px' }}>{f.message}</div>
                    </details>
                  ))}
                </div>
              )}

              <div>
                <span style={label}>What kind of follow-up?</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {FOLLOW_UP_STYLES.map(x => (
                    <button key={x.id} type="button" className={x.id === styleId ? 'btn-sm btn-primary' : 'btn-sm btn-outline'} style={{ fontSize: 12 }}
                      onClick={() => { if (x.id === styleId) return; if (typed !== null && !confirm('Change to this kind of follow-up? Your own changes to the message will be replaced.')) return; setStyleId(x.id); setTyped(null) }}>
                      {x.icon} {x.label}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 5 }}>{style.hint}</div>
              </div>

              <div>
                <label style={label}>Send to (email)</label>
                <input type="email" value={toEmail} onChange={e => setToEmail(e.target.value)} placeholder="client@email.com" style={field} />
              </div>

              <div>
                <label style={label}>Your message</label>
                <textarea value={message} onChange={e => setTyped(e.target.value)} rows={11} style={{ ...field, resize: 'vertical', lineHeight: 1.5 }} />
                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>The email also shows the quote reference and price, a button to their portal, and signs off with your company name.</div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer', margin: 0 }}>
                <input type="checkbox" checked={attach} onChange={e => setAttach(e.target.checked)} style={{ width: 15, height: 15 }} />
                Attach the quote PDF again
              </label>

              {error && <div style={{ background: '#fff0f0', border: '1px solid #ffb0b0', borderRadius: 6, padding: '10px 14px', fontSize: 12, color: '#c00' }}>⚠ {error}</div>}

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', padding: '10px 0', position: 'sticky', bottom: -18, background: 'var(--cream)', borderTop: '1px solid var(--border)' }}>
                <button className="btn-sm btn-outline" onClick={onClose} disabled={!!busy}>Cancel</button>
                <button onClick={send} disabled={!!busy || !toEmail.trim()} className="btn-sm btn-primary" style={{ padding: '8px 20px', fontSize: 13 }}>
                  {busy === 'pdf' ? '⏳ Making the PDF…' : busy === 'sending' ? '📤 Sending…' : '📤 Send follow-up'}
                </button>
              </div>
            </>
          )}
        </div>
      </MovableBox>
    </div>
  )
}
