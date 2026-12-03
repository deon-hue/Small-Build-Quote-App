'use client'

import { showHtmlDocument } from '@/lib/open-document'
import { useState } from 'react'
import { calcPhaseSell, fmt, quoteDiscount } from '@/lib/utils'
import { clientPhaseRows } from '@/lib/client-phase-groups'
import { VIEW_FLAGS, viewForQuote, clientQuoteSections } from '@/lib/client-quote-view'
import { buildHtmlClientView } from '@/lib/quoteHtml'
import { quoteDates, longDate } from '@/lib/quote-dates'
import type { Quote, QuoteView, Settings } from '@/lib/types'
import QuoteCommentsSection from './QuoteCommentsSection'
import PortalQuoteAttachments from './PortalQuoteAttachments'
import { useDraggableModal } from './useDraggableModal'
import ModalResizeHandle from './ModalResizeHandle'
import ModalMaximizeButton from './ModalMaximizeButton'
import ScopeView from './ScopeView'
import AskAboutButton from './AskAboutButton'
import { visiblePlan } from '@/lib/payment-plan'
import PaymentPlanView from './PaymentPlanView'

interface Props {
  quote: Quote
  settings: { logo?: string; name?: string; tagline?: string; phone?: string; email?: string; address?: string; contact?: string; terms?: string; extra?: string }
  onClose: () => void
  onApproveClick?: () => void
  canApprove?: boolean
  /** a later version of this quote has been sent: it can be read but not approved */
  superseded?: boolean
  isPreview?: boolean
  quoteView?: QuoteView
  clientSettings?: { quoteView?: QuoteView; showScope?: boolean; showPaymentTerms?: boolean }
}

function fmtDateTime(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
    })
  } catch { return iso }
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'Awaiting review', sent: 'Sent — awaiting your approval',
  accepted: 'Approved', declined: 'Declined',
}
const STATUS_COLOR: Record<string, string> = {
  pending: '#888', sent: '#e67e22', accepted: '#7ab533', declined: '#c0392b',
}

export default function PortalQuoteDetailsModal({
  quote,
  settings,
  onClose,
  onApproveClick,
  canApprove,
  superseded = false,
  isPreview = false,
  quoteView,
  clientSettings,
}: Props) {
  // What the client sees: the choice made when this quote was sent, else their contact's Quote Display setting; and the scope and terms switches on their contact
  const view = viewForQuote(quote, clientSettings?.quoteView ?? quoteView)
  const flags = VIEW_FLAGS[view]
  const showScope = clientSettings?.showScope !== false
  const showTerms = clientSettings?.showPaymentTerms !== false && !!(settings.terms?.trim() || settings.extra?.trim())
  const dates = quoteDates(quote)

  const mainModal = useDraggableModal()
  // A question asked from a heading: the Questions & Replies box opens on that heading (n counts the clicks so asking about the same one again still scrolls to it)
  const [askAbout, setAskAbout] = useState<{ label: string; n: number } | undefined>()
  const ask = (label: string) => setAskAbout(a => ({ label, n: (a?.n ?? 0) + 1 }))
  const [downloadingPdf, setDownloadingPdf] = useState(false)

  // The headings, prices and descriptions are always shown. Only the LINES (the full-details views) fold away: under each sub-phase they are grouped by kind, each group a bar that starts
  // folded and opens on a click; Show all / Hide all open or fold every group. Keys are 'g:<sub-phase id>:<kind>'. Printing and the PDF show everything the view includes.
  const sections = clientQuoteSections(quote, view)
  const [openKeys, setOpenKeys] = useState<Set<string>>(() => new Set())
  const toggleKey = (k: string) => setOpenKeys(prev => { const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const keyDown = (k: string) => (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleKey(k) } }
  const allKeys = sections.flatMap(sec => sec.subs.flatMap(sub => sub.groups.map(g => 'g:' + sub.phase.id + ':' + g.type)))

  const subtotal = quote.phases.reduce((s, p) => s + calcPhaseSell(p, quote.markup), 0)
  const discount = quoteDiscount(quote).exVat   // the customer discount from the payment plan, before VAT
  const vatAmount = quote.vatIncluded ? (subtotal - discount) * 0.20 : 0
  const total = subtotal - discount + vatAmount
  const isApproved = quote.status === 'accepted'
  const outOfDate = dates.expired && !isApproved && quote.status !== 'declined'
  const mayApprove = canApprove && !isPreview && !outOfDate && !superseded

  // The printout is the same page the builder previews as "Client View", so it can never show more or less than this client is meant to see
  function handlePrint() {
    const html = buildHtmlClientView(quote, { contact: '', terms: '', extra: '', ...settings } as Settings, {
      quoteView: view,
      showScope,
      showPaymentTerms: showTerms,
      expandDescriptions: true,
    })
    if (showHtmlDocument(html, { title: 'Your quote' })) return
    const printWindow = window.open('', '_blank')
    if (!printWindow) return
    printWindow.document.write(html)
    printWindow.document.close()
    setTimeout(() => printWindow.print(), 250)
  }

  async function handleDownloadPdf() {
    setDownloadingPdf(true)
    try {
      const res = await fetch('/api/generate-quote-pdf', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quote, settings,
          quoteView: view,
          showScope,
          showPaymentTerms: showTerms,
        }),
      })
      if (!res.ok) {
        const e = await res.json().catch(() => ({}))
        throw new Error(e.error || `PDF generation failed (${res.status})`)
      }
      const { pdf: pdfBase64 } = await res.json()
      const bytes = Uint8Array.from(atob(pdfBase64), c => c.charCodeAt(0))
      const blob = new Blob([bytes], { type: 'application/pdf' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `Quote-${quote.ref || 'Draft'}.pdf`
      a.click()
      URL.revokeObjectURL(a.href)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not generate PDF. Please try again.')
    } finally {
      setDownloadingPdf(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={e => mainModal.onOverlayClick(e, onClose)}>
      <div ref={mainModal.boxRef} className="portal-modal" style={{ maxHeight: '90vh', display: 'flex', flexDirection: 'column', ...mainModal.draggableStyle }}>
        <div className="portal-modal-hd" onMouseDown={mainModal.onHeaderMouseDown}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 18 }}>Quote Details</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
              {quote.ref} — {quote.jobType}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={handlePrint}
              style={{
                background: '#f0f2ee', border: '1px solid var(--border)', borderRadius: 4,
                padding: '6px 12px', cursor: 'pointer', fontSize: 13, fontWeight: 500,
              }}
              title="Print quote"
            >
              🖨️ Print
            </button>
            <button
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              style={{
                background: '#f0f2ee', border: '1px solid var(--border)', borderRadius: 4,
                padding: '6px 12px', cursor: downloadingPdf ? 'wait' : 'pointer', fontSize: 13, fontWeight: 500,
                opacity: downloadingPdf ? 0.6 : 1,
              }}
              title="Download quote as PDF"
            >
              {downloadingPdf ? '⏳ PDF…' : '⬇ PDF'}
            </button>
            <ModalMaximizeButton isMaximized={mainModal.isMaximized} onClick={mainModal.toggleMaximize} />
            <button className="modal-close" onClick={onClose}>×</button>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>

          {/* ── Company header ─────────────────────────── */}
          <div style={{
            background: 'var(--moss)', color: '#fff',
            padding: '20px 24px', display: 'flex',
            justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12,
            marginBottom: 20, borderRadius: 8, marginLeft: -24, marginRight: -24, marginTop: -24,
          }}>
            <div>
              {settings.logo
                ? <img src={settings.logo} alt="logo" style={{ height: 36, objectFit: 'contain', filter: 'brightness(0) invert(1)', marginBottom: 6 }} />
                : <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 4 }}>{settings.name || 'Your Builder'}</div>
              }
              {settings.tagline && <div style={{ fontSize: 12, opacity: 0.85 }}>{settings.tagline}</div>}
              {settings.phone && <div style={{ fontSize: 12, opacity: 0.8, marginTop: 2 }}>{settings.phone}</div>}
              {settings.email && <div style={{ fontSize: 12, opacity: 0.8 }}>{settings.email}</div>}
              {settings.address && <div style={{ fontSize: 12, opacity: 0.8 }}>{settings.address}</div>}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, opacity: 0.75, letterSpacing: '0.8px', textTransform: 'uppercase' }}>Quotation</div>
              <div style={{ fontFamily: 'DM Mono, monospace', fontWeight: 700, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
                {quote.ref}
                {(quote.versionNumber ?? 1) > 1 && <span style={{ fontSize: 12, background: 'rgba(255,255,255,0.2)', padding: '2px 6px', borderRadius: 3, fontWeight: 600 }}>v{quote.versionNumber}</span>}
              </div>
              {quote.savedDate && <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>Issued {longDate(dates.issued)}</div>}
              {quote.savedDate && <div style={{ fontSize: 12, opacity: 0.85 }}>Valid until {longDate(dates.validUntil)}</div>}
            </div>
          </div>

          {/* ── Quote meta row ──────────────────────────── */}
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
            flexWrap: 'wrap', gap: 16, padding: '16px 24px',
            borderBottom: '1px solid var(--border)', background: '#fafaf8',
            marginBottom: 20, marginLeft: -24, marginRight: -24,
            borderRadius: '8px 8px 0 0',
          }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.8px', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 4 }}>Prepared for</div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{quote.customer.name}</div>
              {quote.customer.address && <div style={{ fontSize: 13, color: 'var(--muted)' }}>{quote.customer.address}</div>}
              {quote.customer.phone && <div style={{ fontSize: 13, color: 'var(--muted)' }}>{quote.customer.phone}</div>}
              {quote.customer.email && <div style={{ fontSize: 13, color: 'var(--muted)' }}>{quote.customer.email}</div>}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.8px', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 4 }}>Status</div>
              <span className="portal-badge" style={{ background: STATUS_COLOR[quote.status] || '#888', fontSize: 12 }}>
                {STATUS_LABEL[quote.status] || quote.status}
              </span>
            </div>
          </div>

          {/* ── Job type heading ────────────────────── */}
          <div style={{ marginTop: 20, marginBottom: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 20 }}>{quote.jobType}</div>
          </div>

          {/* ── Approved banner ─────────────────────── */}
          {isApproved && quote.clientApprovedBy && (
            <div style={{ background: '#f0f9e8', border: '1px solid #b8e08a', borderRadius: 8, padding: '12px 16px', margin: '16px 0', display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 20 }}>✅</span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#4a7c1f' }}>Approved by {quote.clientApprovedBy}</div>
                {quote.clientApprovedAt && <div style={{ fontSize: 12, color: '#6a9a3a' }}>{fmtDateTime(quote.clientApprovedAt)}</div>}
              </div>
            </div>
          )}

          {superseded && (
            <div role="status" style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', color: '#334155', borderRadius: 8, padding: '12px 16px', marginBottom: 16, fontSize: 13 }}>
              This quotation has been replaced by a newer version. Please look at that one: this one can no longer be approved.
            </div>
          )}
          {outOfDate && !superseded && (
            <div role="status" style={{ background: '#fef3c7', border: '1px solid #fcd34d', color: '#92400e', borderRadius: 8, padding: '12px 16px', marginBottom: 16, fontSize: 13 }}>
              This quotation was valid until {longDate(dates.validUntil)}. Please get in touch with us for an up to date price before approving it.
            </div>
          )}

          {/* ── Scope of works ──────────────────────── */}
          {showScope && quote.scope && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.8px', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 8 }}>
                Scope of Works
              </div>
              <div style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.8, padding: '14px 16px', background: '#fafaf8', border: '1px solid var(--border)', borderRadius: 8 }}>
                {/* A scope written as one unbroken block (older quotes) is still split into sentences; one with its own lines keeps them */}
                {/\n/.test(quote.scope.trim())
                  ? <ScopeView text={quote.scope} onAsk={isPreview ? undefined : ask} />
                  : quote.scope.split(/\. (?=[A-Z])/g).map((para, idx) => (
                    <div key={idx} style={{ margin: '0 0 12px 0', wordSpacing: '0.05em', textAlign: 'justify' }}>
                      <ScopeView text={para.trim()} />
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* ── Changes to the scope, agreed after acceptance ───────── */}
          {showScope && quote.scopeNotes?.trim() && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.8px', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 8 }}>
                Changes to the Scope
              </div>
              <div style={{ fontSize: 13, color: 'var(--ink)', lineHeight: 1.8, padding: '14px 16px', background: '#fffdf5', border: '1px solid #f0d080', borderRadius: 8, whiteSpace: 'pre-wrap' }}>
                {quote.scopeNotes.trim()}
              </div>
            </div>
          )}

          {/* ── Attachments ──────────────────────────── */}
          <PortalQuoteAttachments quoteId={quote.id} useOwnerSession={isPreview} />

          {/* ── The works: main phase and its price, then each sub-phase and what will be done ── */}
          {sections.length > 0 && (
            <>
            {allKeys.length > 0 && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: 8 }}>
                <button type="button" className="btn btn-outline" style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => setOpenKeys(new Set(allKeys))}>Show all lines</button>
                <button type="button" className="btn btn-outline" style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => setOpenKeys(new Set())}>Hide all lines</button>
              </div>
            )}
            {quote.vatIncluded && (flags.mainPrices || flags.linePrices) && (
              <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 6 }}>Prices shown against the work exclude VAT; VAT is added below.</div>
            )}
            <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', marginBottom: 16 }}>
              {sections.map((section, si) => (
                <div key={section.subs[0]?.phase.id ?? si}>
                  {section.heading && (
                    <div style={{ background: '#2f353b', color: '#fff', padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, borderTop: si > 0 ? '2px solid var(--border)' : undefined }}>
                      <div style={{ fontWeight: 700, fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.5 }}>{section.heading.number}. {section.heading.name}</div>
                      {section.heading.price !== null && (
                        <div style={{ fontFamily: 'DM Mono, monospace', fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap' }}>{fmt(section.heading.price)}</div>
                      )}
                    </div>
                  )}
                  {section.subs.map((sub, i) => (
                    <div key={sub.phase.id}>
                      {sub.room && (
                        <div style={{ background: '#f6f8f3', padding: '6px 16px', fontSize: 12, fontWeight: 700, color: '#16a34a', borderTop: '1px solid var(--border)' }}>📍 {sub.room}</div>
                      )}
                      <div style={{ padding: '10px 16px', background: '#fff', borderTop: i > 0 || sub.room ? '1px solid var(--border)' : undefined }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                          <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--ink)' }}>
                            {sub.number}. {sub.name}
                            {!isPreview && <AskAboutButton label={sub.name} onAsk={ask} />}
                          </div>
                          {sub.price !== null && (
                            <div style={{ fontFamily: 'DM Mono, monospace', fontSize: 13, fontWeight: 700, color: 'var(--moss)', whiteSpace: 'nowrap' }}>{fmt(sub.price)}</div>
                          )}
                        </div>
                        {sub.description && (
                          <div style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.6, whiteSpace: 'pre-line', marginTop: 4 }}>{sub.description}</div>
                        )}
                        {sub.detail && (
                          <details style={{ marginTop: 6 }}>
                            <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--moss)' }}>What&apos;s included</summary>
                            <div style={{ fontSize: 12, color: 'var(--ink)', lineHeight: 1.6, whiteSpace: 'pre-line', marginTop: 6, padding: '8px 10px', background: '#fafaf8', border: '1px solid var(--border)', borderRadius: 6 }}>
                              {sub.detail}
                            </div>
                          </details>
                        )}
                      </div>

                      {sub.groups.map(group => { const key = 'g:' + sub.phase.id + ':' + group.type; const groupOpen = openKeys.has(key); return (
                        <div key={key}>
                          <div role="button" tabIndex={0} aria-expanded={groupOpen} onClick={() => toggleKey(key)} onKeyDown={keyDown(key)} style={{
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '8px 16px',
                            borderTop: '1px solid var(--border)', background: '#fff', cursor: 'pointer', userSelect: 'none',
                          }}>
                            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--moss)' }}>
                              <span aria-hidden="true" style={{ display: 'inline-block', width: 16, fontSize: 12 }}>{groupOpen ? '▾' : '▸'}</span>
                              {group.icon} {group.label} <span style={{ fontWeight: 400, color: 'var(--muted)' }}>({group.lines.length} {group.lines.length === 1 ? 'line' : 'lines'})</span>
                            </div>
                            {flags.linePrices && (
                              <div style={{ fontFamily: 'DM Mono, monospace', fontSize: 12, fontWeight: 600, color: 'var(--ink)', whiteSpace: 'nowrap' }}>{fmt(group.sell)}</div>
                            )}
                          </div>
                          {groupOpen && group.lines.map((line, li) => (
                            <div key={li} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '10px 16px', gap: 12, borderTop: '1px solid var(--border)', background: li % 2 === 0 ? '#fff' : '#fafaf8' }}>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>{line.desc}</div>
                                {line.qty !== undefined && line.qty !== null && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{line.qty} {line.unit}</div>}
                                {line.notes && <div style={{ fontSize: 11, color: 'var(--muted)', fontStyle: 'italic', marginTop: 2 }}>{line.notes}</div>}
                              </div>
                              {flags.linePrices && (
                                <div style={{ fontFamily: 'DM Mono, monospace', fontSize: 13, fontWeight: 600, color: 'var(--ink)', whiteSpace: 'nowrap' }}>{fmt(line.sell)}</div>
                              )}
                            </div>
                          ))}
                        </div>
                      )})}
                    </div>
                  ))}
                </div>
              ))}
            </div>
            </>
          )}

          {/* ── Financial summary ───────────────────── */}
          <div style={{
            border: '1px solid var(--border)', borderRadius: 8,
            overflow: 'hidden', marginBottom: 20,
          }}>
            {flags.phases && (
              <div style={{ padding: '10px 16px', display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', background: '#fafaf8' }}>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>Subtotal (ex. VAT)</span>
                <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 13 }}>{fmt(subtotal)}</span>
              </div>
            )}
            {flags.phases && discount > 0.004 && (
              <div style={{ padding: '10px 16px', display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', background: '#fafaf8' }}>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>Customer discount</span>
                <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 13 }}>-{fmt(discount)}</span>
              </div>
            )}
            {flags.phases && quote.vatIncluded && (
              <div style={{ padding: '10px 16px', display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', background: '#fafaf8' }}>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>VAT (20%)</span>
                <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 13 }}>{fmt(vatAmount)}</span>
              </div>
            )}
            <div style={{
              padding: '14px 16px', display: 'flex', justifyContent: 'space-between',
              alignItems: 'center', background: 'var(--moss)',
            }}>
              <span style={{ fontWeight: 700, fontSize: 15, color: '#fff' }}>
                Grand total{quote.vatIncluded ? ' (inc. VAT)' : ''}
              </span>
              <span style={{ fontFamily: 'DM Mono, monospace', fontWeight: 700, fontSize: 20, color: '#fff' }}>
                {fmt(total)}
              </span>
            </div>
          </div>

          {/* ── Payment plan: when each part of the price falls due (only when the builder has switched it on for the client) ── */}
          {visiblePlan(quote.paymentPlan) && (
            <PaymentPlanView plan={visiblePlan(quote.paymentPlan)!} vatNote={quote.vatIncluded ? 'Amounts include VAT.' : ''} />
          )}

          {/* ── Terms: approving the quote agrees to these, so they are on the page ── */}
          {showTerms && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.8px', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 8 }}>Payment terms &amp; conditions</div>
              <div style={{ fontSize: 12, color: 'var(--ink)', lineHeight: 1.7, padding: '12px 16px', background: '#fafaf8', border: '1px solid var(--border)', borderRadius: 8, whiteSpace: 'pre-line' }}>
                {[settings.terms, settings.extra].filter(t => t?.trim()).join('\n\n')}
              </div>
            </div>
          )}

          {/* ── Comments section ───────────────────── */}
          {!isPreview && (
            <QuoteCommentsSection
              quoteId={quote.id}
              isPortalView={true}
              phases={flags.phases ? clientPhaseRows(quote.phases).map(r => r.phase.phase) : []}
              customerName={quote.customer.name}
              askAbout={askAbout}
            />
          )}

        </div>

        {/* ── Footer with approve button ─────────────────────── */}
        {mayApprove && (
          <div style={{ borderTop: '1px solid var(--border)', padding: '16px 24px', display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
            <button className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" onClick={onApproveClick} style={{ minWidth: 160 }}>
              ✍️ Approve Quote
            </button>
          </div>
        )}
        {!mainModal.isMaximized && <ModalResizeHandle onMouseDown={mainModal.onResizeMouseDown} />}
      </div>
    </div>
  )
}
