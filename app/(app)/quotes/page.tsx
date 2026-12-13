'use client'

import { useState, useEffect } from 'react'
import { useApp } from '@/contexts/AppContext'
import { fmt, quoteTotal, STAGE_LABEL, Q_BADGE, Q_LABEL, jobDisplayTitle, quoteDisplayTitle, jobNumber } from '@/lib/utils'
import { quoteDates, isQuoteExpired, notSentYet, validUntilOnSending, daysToStore, toDateBox, chosenDate } from '@/lib/quote-dates'
import { buildHtmlClientView } from '@/lib/quoteHtml'
import { stripScopeMarks } from '@/lib/scope-format'
import { buildGanttFromQuote } from '@/lib/gantt-utils'
import { backfillQuoteItemDescriptions } from '@/lib/back-office-queries'
import type { Quote } from '@/lib/types'
import { DEFAULT_CLIENT_PORTAL_SETTINGS } from '@/lib/types'
import QuotePreviewModal from '@/components/QuotePreviewModal'
import QuoteCommentsModal from '@/components/QuoteCommentsModal'
import SendQuoteModal from '@/components/SendQuoteModal'
import FollowUpModal from '@/components/FollowUpModal'
import { followUpsFromRows, followUpsFor, followUpLabel, type FollowUp } from '@/lib/quote-follow-up'
import { viewForQuote } from '@/lib/client-quote-view'
import QuoteCommentsSection from '@/components/QuoteCommentsSection'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { extractQuoteIntelligence } from '@/lib/quote-intelligence'
import { quoteSaveMessage } from '@/lib/quote-errors'

export default function SavedQuotesPage() {
  const { quotes, deletedQuotes, jobs, variations, settings, clients, updateQuote, deleteQuote, restoreQuote, purgeQuote, deleteJob, addJob, addVariation, saveGanttState, loading, loadQuotePhoto } = useApp()
  const [previewQuote, setPreviewQuote]   = useState<Quote | null>(null)
  const [commentsQuote, setCommentsQuote] = useState<Quote | null>(null)
  const [emailingQuote, setEmailingQuote] = useState<Quote | null>(null)
  const [chasingQuote, setChasingQuote]   = useState<Quote | null>(null)
  const [followUps, setFollowUps]         = useState<FollowUp[]>([])
  const [followUpsReady, setFollowUpsReady] = useState(true)
  const [archiveOpen, setArchiveOpen]     = useState(false)
  const [deletedOpen, setDeletedOpen]     = useState(false)
  const [pushVarQuote, setPushVarQuote]   = useState<Quote | null>(null)
  const [pushVarJobId, setPushVarJobId]   = useState('')
  const [pushingVar, setPushingVar]       = useState(false)
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({})
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({})
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null)
  const [editingExpiryId, setEditingExpiryId] = useState<string | null>(null)
  const [editExpiryDate, setEditExpiryDate] = useState('')
  // Phone/tablet only (the chips and tap-to-open are hidden/ignored on desktop by CSS)
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'sent' | 'accepted' | 'declined'>('all')
  const [openQuoteId, setOpenQuoteId] = useState<string | null>(null)
  const router = useRouter()

  // Backfill quote item descriptions on load
  useEffect(() => {
    const backfill = async () => {
      const sb = createClient()
      const { data: { user } } = await sb.auth.getUser()
      if (user) await backfillQuoteItemDescriptions(sb, user.id)
    }
    backfill().catch(err => console.error('[backfill] error:', err))
  }, [])

  // Follow-ups already sent, for the marker on each quote
  async function loadFollowUps() {
    const { data, error } = await createClient().from('quote_follow_ups').select('quote_id, sent_at, to_email, message, with_quote').order('sent_at', { ascending: false })
    setFollowUpsReady(!error)
    if (!error) setFollowUps(followUpsFromRows(data))
  }
  useEffect(() => { void loadFollowUps() }, [])

  // Comment counts for the "💬 N" badge — one bulk request for the whole list
  // rather than one request per quote row.
  useEffect(() => {
    if (!quotes.length) return
    const ids = quotes.map(q => q.id).join(',')
    fetch(`/api/quote-comments/counts?quoteIds=${ids}`)
      .then(res => res.ok ? res.json() : {})
      .then(setCommentCounts)
      .catch(err => console.error('[commentCounts] error:', err))
  }, [quotes])

  if (loading) return <div style={{ padding: 40, color: 'var(--muted)' }}>Loading…</div>

  const open     = quotes.filter(q => ['draft','pending','in-progress','review','sent'].includes(q.status))
  const active   = quotes.filter(q => q.status !== 'archived')
  const archived = quotes.filter(q => q.status === 'archived')
  const expiredActive = active.filter(q => isQuoteExpired(q))
  const pipeline = open.reduce((s, q) => s + quoteTotal(q), 0)

  // Group quotes by version: root quotes + their versions
  const groupedQuotes = (() => {
    const groups: Record<string, Quote[]> = {}
    for (const q of active) {
      const groupId = q.parentQuoteId || q.id
      if (!groups[groupId]) groups[groupId] = []
      groups[groupId].push(q)
    }
    // Sort each group by versionNumber, then return groups in reverse order
    Object.values(groups).forEach(g => g.sort((a, b) => (a.versionNumber || 1) - (b.versionNumber || 1)))
    return Object.entries(groups)
      .map(([id, quoteGroup]) => ({ groupId: id, quotes: quoteGroup }))
      .reverse()
  })()

  const STATUS_GROUP: Record<string, typeof statusFilter> = {
    draft: 'draft', pending: 'draft', 'in-progress': 'draft', review: 'draft', sent: 'sent',
    accepted: 'accepted', approved: 'accepted', declined: 'declined', rejected: 'declined',
  }
  const countFor = (f: typeof statusFilter) => f === 'all' ? active.length : active.filter(q => STATUS_GROUP[q.status] === f).length
  const visibleGroups = statusFilter === 'all'
    ? groupedQuotes
    : groupedQuotes.filter(g => g.quotes.some(q => STATUS_GROUP[q.status] === statusFilter))
  const sentCount = active.filter(q => q.status === 'sent').length
  const wonValue = active.filter(q => q.status === 'accepted' || q.status === 'approved').reduce((s, q) => s + quoteTotal(q), 0)

  /** Saves a change to a quote. If the database does not take it, say so (and carry on with nothing): never behave as if it had saved. */
  async function save(q: Quote): Promise<boolean> {
    try { await updateQuote(q); return true }
    catch (e) { alert(quoteSaveMessage(e)); return false }
  }

  async function handleStatusChange(quote: Quote, status: Quote['status']) {
    // marked as sent by hand (given to them some other way): its clock starts today, as when it is emailed
    const clock = status === 'sent' && quote.status !== 'sent' ? { expiryDays: daysToStore(quote, validUntilOnSending(quote)) } : {}
    if (!(await save({ ...quote, ...clock, status }))) return
    if (status === 'accepted' || status === 'rejected' || status === 'declined') {
      try {
        const sb = createClient()
        const { data: { user } } = await sb.auth.getUser()
        if (user) {
          await extractQuoteIntelligence(
            sb, user.id, quote.phases ?? [],
            quote.jobType ?? '', quote.ref ?? quote.id,
            quote.markup ?? 20, status === 'accepted' ? 'won' : 'lost',
          )
        }
      } catch (e) {
        console.warn('[quote-intelligence] extraction failed:', e)
      }
    }
  }

  async function handleArchive(q: Quote) {
    if (!confirm(`Archive quote ${q.ref || ''}?\n\nIt will move to the Archived section and can be reinstated at any time.`)) return
    await save({ ...q, status: 'archived', preArchiveStatus: q.status })
  }

  async function handleReinstate(q: Quote) {
    const restoreTo = q.preArchiveStatus || 'accepted'
    if (!confirm(`Reinstate quote ${q.ref || ''}?\n\nIt will move back to Saved Quotes with ${Q_LABEL[restoreTo] || restoreTo} status.`)) return
    await save({ ...q, status: restoreTo, preArchiveStatus: null })
  }

  async function handleDelete(q: Quote) {
    const linkedJobs = jobs.filter(j => {
      if (j.quoteId === q.id) return true
      const jn = (j.client || '').toLowerCase()
      const qn = (q.customer.name || '').toLowerCase()
      return jn && qn && (jn === qn || jn.includes(qn) || qn.includes(jn))
    })

    let deleteLinkedJobs = false
    if (linkedJobs.length) {
      const jobList = linkedJobs.map(j => `• ${jobDisplayTitle(j)} — ${j.address} (${STAGE_LABEL[j.stage] || j.stage})`).join('\n')
      const choice = confirm(
        `Deleting quote ${q.ref || q.id} for ${q.customer.name || 'this client'}.\n\n` +
        `Linked job${linkedJobs.length > 1 ? 's' : ''}:\n${jobList}\n\n` +
        `OK = delete quote AND linked jobs\nCancel = delete quote only`
      )
      if (choice === null) return
      deleteLinkedJobs = choice
    } else {
      if (!confirm(`Delete quote ${q.ref || ''}?\n\nIt moves to Recently deleted at the bottom of this page, and can be brought back from there.`)) return
    }

    try { await deleteQuote(q.id) } catch (e) { alert(quoteSaveMessage(e)); return }
    if (deleteLinkedJobs) {
      for (const j of linkedJobs) await deleteJob(j.id)
    }
  }

  async function handleConvert(q: Quote) {
    const total = quoteTotal(q)
    const estWeeks = Math.max(4, Math.floor(q.phases.length * 1.5))
    const today = new Date().toISOString().split('T')[0]
    const confirmed = confirm(
      `Convert quote ${q.ref} to a job?\n\nThis will create a new job:\n• Client: ${q.customer.name}\n• Job: ${quoteDisplayTitle(q)}\n• Value: ${fmt(total)}\n• Estimated duration: ${estWeeks} weeks`
    )
    if (!confirmed) return
    const newJob = await addJob({
      client: q.customer.name, type: q.jobType, title: q.title || '', address: q.customer.address,
      value: Math.round(total), stage: 'planning', start: today,
      weeks: estWeeks, done: 0,
      notes: `Converted from quote ${q.ref}. ${q.phases.length} phases.`,
      quoteId: q.id,
    })
    if (newJob?.id) {
      try {
        const ganttState = buildGanttFromQuote(q.phases, estWeeks)
        await saveGanttState(newJob.id, ganttState)
      } catch (err) {
        console.warn('Could not auto-generate Gantt chart:', err)
      }
      // Copy any plan attachments from the quote into the job's files section
      fetch('/api/copy-quote-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quoteId: q.id, jobId: newJob.id }),
      }).catch(err => console.warn('Could not copy quote plans to job:', err))
    }
    await save({ ...q, convertedToJob: true })
    alert('Job created! Find it in the Jobs section.')
    router.push('/jobs')
  }

  async function handlePushToVariation(q: Quote, jobId: string) {
    const total = quoteTotal(q)
    const job = jobs.find(j => j.id === jobId)
    if (!job) return
    if (!confirm(`Add "${q.ref}" as an approved variation on "${jobDisplayTitle(job)} — ${job.client}"?\n\nAmount: ${fmt(total)}\n\nThis will immediately update that job's contract value.`)) return
    setPushingVar(true)
    try {
      await addVariation(jobId, {
        title: `${q.ref}${q.customer.name ? ` — ${q.customer.name}` : ''}`,
        description: stripScopeMarks(q.scope || ''),
        status: 'approved',
        items: [],
        markup: 0,
        vatIncluded: q.vatIncluded,
        total,
        notes: `Added from quote ${q.ref}`,
        locked: true,
        clientApprovedAt: new Date().toISOString(),
        clientApprovedBy: q.customer.name || '(Client)',
        clientRejectedAt: null,
        clientRejectionReason: null,
        sentAt: null,
      })
      await save({ ...q, convertedToJob: true })
      setPushVarQuote(null)
      setPushVarJobId('')
      alert(`Done — variation added to "${jobDisplayTitle(job)} — ${job.client}". The contract value has been updated.`)
    } finally {
      setPushingVar(false)
    }
  }

  async function downloadQuote(given: Quote) {
    // the page includes the property photo, which is fetched when it is wanted
    let q = given
    try { q = { ...given, photo: await loadQuotePhoto(given.id) } }
    catch { alert('Could not fetch the photo for this quote. Check your signal and try again.'); return }
    const matchedClient = clients.find(
      c => c.email && q.customer.email &&
        c.email.toLowerCase() === q.customer.email.toLowerCase()
    )
    const clientSettings = matchedClient?.portalSettings ?? DEFAULT_CLIENT_PORTAL_SETTINGS
    const html = buildHtmlClientView(q, settings, {
      quoteView:        viewForQuote(q, clientSettings.quoteView),
      showScope:        clientSettings.showScope,
      showPaymentTerms: clientSettings.showPaymentTerms,
    })
    const blob = new Blob([html], { type: 'text/html' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `Quote-${q.ref || 'Draft'}-${(q.customer.name || 'Client').replace(/[^a-z0-9]/gi, '_')}.html`
    a.click()
  }

  async function downloadQuotePdf(q: Quote) {
    const matchedClient = clients.find(
      c => c.email && q.customer.email &&
        c.email.toLowerCase() === q.customer.email.toLowerCase()
    )
    const clientSettings = matchedClient?.portalSettings ?? DEFAULT_CLIENT_PORTAL_SETTINGS
    setDownloadingPdfId(q.id)
    try {
      const res = await fetch('/api/generate-quote-pdf', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quote: q, settings,
          quoteView: viewForQuote(q, clientSettings.quoteView),
          showScope: clientSettings.showScope,
          showPaymentTerms: clientSettings.showPaymentTerms,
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
      a.download = `Quote-${q.ref || 'Draft'}-${(q.customer.name || 'Client').replace(/[^a-z0-9]/gi, '_')}.pdf`
      a.click()
      URL.revokeObjectURL(a.href)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not generate PDF. Please try again.')
    } finally {
      setDownloadingPdfId(null)
    }
  }

  /** "Followed up 7 Dec" on a quote's row; opens the follow-up window */
  function followUpChip(list: FollowUp[], q: Quote | null) {
    if (list.length === 0) return null
    const style = { marginLeft: 6, fontSize: 11, background: '#fef3c7', color: '#92400e', padding: '1px 7px', borderRadius: 10, fontWeight: 600, border: 'none' } as const
    return q
      ? <button onClick={e => { e.stopPropagation(); setChasingQuote(q) }} style={{ ...style, cursor: 'pointer', font: 'inherit', fontSize: 11, fontWeight: 600 }} title="See what was sent, or send another">✉ {followUpLabel(list)}</button>
      : <span style={style}>✉ {followUpLabel(list)}</span>
  }

  /** the day a quote that has been sent runs out; '' for one not sent yet or already accepted */
  function quoteExpiry(q: Quote) {
    if (notSentYet(q.status) || q.status === 'accepted' || q.status === 'approved') return ''
    return quoteDates(q).validUntil.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  }

  async function handleSetExpiry(q: Quote) {
    const date = chosenDate(editExpiryDate)
    if (!date) { alert('Pick a date after today.'); return }
    if (await save({ ...q, expiryDays: daysToStore(q, date) })) setEditingExpiryId(null)
  }

  async function handleArchiveExpired() {
    if (!expiredActive.length) return
    if (!confirm(`Archive ${expiredActive.length} expired quote${expiredActive.length > 1 ? 's' : ''}?\n\nThey'll move to the Archived section and can be reinstated at any time.`)) return
    for (const q of expiredActive) await save({ ...q, status: 'archived', preArchiveStatus: q.status })
  }

  return (
    <>
      {/* Phone/tablet header, numbers and status chips (hidden on desktop by CSS) */}
      <div className="tp-head">
        <div>
          <div className="tp-kicker">Sales</div>
          <h1 className="tp-title">Quotes</h1>
        </div>
        <div className="tp-head-btns">
          <button className="tp-btn tp-btn-light" onClick={() => router.push('/quick-quote')}>Quick quote</button>
          <button className="tp-btn" onClick={() => router.push('/new-quote')}>+ New quote</button>
        </div>
      </div>
      <div className="tp-stats">
        <div className="tp-stat"><span>Open value</span><b>{fmt(pipeline)}</b><em>{open.length} open quotes</em></div>
        <div className="tp-stat"><span>Awaiting reply</span><b>{sentCount}</b><em>Sent to clients</em></div>
        <div className="tp-stat"><span>Accepted</span><b>{fmt(wonValue)}</b><em>Total won</em></div>
      </div>
      <div className="tp-chips">
        {([['all', 'All'], ['draft', 'Draft'], ['sent', 'Sent'], ['accepted', 'Accepted'], ['declined', 'Declined']] as const).map(([k, label]) => (
          <button key={k} className={`tp-chip${statusFilter === k ? ' on' : ''}`} onClick={() => setStatusFilter(k)}>{label} {countFor(k)}</button>
        ))}
      </div>

      <div className="tp-hide" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
        <div style={{ fontSize: 13, color: 'var(--muted)' }}>
          {active.length
            ? `${open.length} open · ${fmt(pipeline)} pipeline · ${active.length} total${archived.length ? ` · ${archived.length} archived` : ''}`
            : 'No quotes saved yet'}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {expiredActive.length > 0 && (
            <button
              onClick={handleArchiveExpired}
              title="Move every expired quote below into the Archived section"
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '7px 16px', fontSize: 12, fontWeight: 600, borderRadius: 6,
                border: '1.5px solid #c0392b', background: '#fdf2f2', color: '#c0392b',
                cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap',
              }}
            >
              📁 Archive expired ({expiredActive.length})
            </button>
          )}
          <button
            onClick={() => router.push('/quick-quote')}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '7px 16px', fontSize: 12, fontWeight: 600, borderRadius: 6,
              border: '1.5px solid #7c3aed', background: '#fdf4ff', color: '#7c3aed',
              cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap',
              transition: 'all 0.15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = '#7c3aed'; e.currentTarget.style.color = '#fff' }}
            onMouseLeave={e => { e.currentTarget.style.background = '#fdf4ff'; e.currentTarget.style.color = '#7c3aed' }}
          >
            ⚡ Quick Quote
          </button>
        </div>
      </div>

      {!active.length
        ? <div className="empty-dashed">
            <div style={{ fontSize: 14, marginBottom: 6 }}>No quotes yet</div>
            <div style={{ fontSize: 12, marginBottom: 14 }}>Create your first quote using New Quote.</div>
          </div>
        : visibleGroups.map(group => {
            const isMultiVersion = group.quotes.length > 1
            const isExpanded = expandedGroups[group.groupId]
            const rootQuote = group.quotes[0] // First in sorted order (v1)

            return (
              <div key={group.groupId}>
                {isMultiVersion && (
                  <div className="sq-card sq-group" style={{ cursor: 'pointer', position: 'relative' }} onClick={() => setExpandedGroups(prev => ({ ...prev, [group.groupId]: !prev[group.groupId] }))}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', fontSize: 14, width: 20, textAlign: 'center' }}>
                      {isExpanded ? '▾' : '▸'}
                    </div>
                    <div className="sq-ref" style={{ paddingLeft: 36 }}>{rootQuote.ref || '—'}</div>
                    <div className="sq-info" style={{ paddingLeft: 36 }}>
                      <div className="sq-title">{quoteDisplayTitle(rootQuote)} — {rootQuote.customer.name || '—'}</div>
                      <div className="sq-sub">
                        {rootQuote.customer.address || ''} · Saved {rootQuote.savedDate || '—'}
                        {followUpChip(followUpsFor(followUps, group.quotes.map(x => x.id)), null)}
                      </div>
                    </div>
                    <div className="sq-val">{fmt(quoteTotal(rootQuote))}</div>
                    <div style={{ textAlign: 'center', minWidth: 200 }}>
                      <span style={{ fontSize: 11, background: '#e0e7ff', color: '#4c1d95', padding: '4px 10px', borderRadius: 4, fontWeight: 600 }}>
                        {group.quotes.length} versions
                      </span>
                    </div>
                  </div>
                )}

                {(!isMultiVersion || isExpanded) && group.quotes.map((q, idx) => {
            const linkedJob = jobs.find(j => j.quoteId === q.id)
            const hasLinkedJob = !!linkedJob
            const pushedAsVariation = !!q.ref && variations.some(v => v.notes === `Added from quote ${q.ref}`)
            // "Already has a job" must reflect a real link — matching on client name alone
            // falsely flagged unrelated jobs that happen to share a customer name (e.g. two
            // different Joel Chan jobs) as if this quote had already been converted.
            const alreadyJob = q.convertedToJob || hasLinkedJob || pushedAsVariation
            const isConverted = q.status === 'accepted' && alreadyJob
            const isActioned = isConverted

            return (
              <div key={q.id} className={`sq-card${openQuoteId === q.id ? ' open' : ''}`} onClick={() => setOpenQuoteId(id => id === q.id ? null : q.id)} style={{
                ...(q.status === 'accepted' ? { borderLeft: '3px solid #7ab533' } : {}),
                ...(q.versionNumber && isMultiVersion ? { marginLeft: 20 } : {}),
              }}>
                <div className="sq-ref" style={q.versionNumber && isMultiVersion ? { display: 'flex', alignItems: 'center', gap: 8 } : {}}>
                  {q.ref || '—'}
                  {q.versionNumber && isMultiVersion && (
                    <span style={{ fontSize: 10, background: '#e0e7ff', color: '#4c1d95', padding: '2px 6px', borderRadius: 3, fontWeight: 600 }}>
                      v{q.versionNumber}
                    </span>
                  )}
                </div>
                <div className="sq-info">
                  <div className="sq-title">{quoteDisplayTitle(q)} — {q.customer.name || '—'}</div>
                  <div className="sq-sub">
                    {q.customer.address || ''} · Saved {q.savedDate || '—'}
                    {q.lastEdited ? ' · Edited ' + q.lastEdited : ''}
                    {notSentYet(q.status) && <span style={{ marginLeft: 6, color: 'var(--muted)' }}>· Valid 30 days from sending</span>}
                    {quoteExpiry(q) && (
                      <span style={{ marginLeft: 6, color: isQuoteExpired(q) ? 'var(--terra)' : 'var(--muted)' }}>
                        · {isQuoteExpired(q) ? '⚠ Expired' : 'Expires'} {quoteExpiry(q)}
                        {editingExpiryId === q.id ? (
                          <span onClick={e => e.stopPropagation()} style={{ marginLeft: 6, display: 'inline-flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                            <input
                              type="date"
                              autoFocus
                              aria-label="Valid until"
                              value={editExpiryDate}
                              min={toDateBox(new Date(Date.now() + 86_400_000))}
                              onChange={e => setEditExpiryDate(e.target.value)}
                              onKeyDown={e => { if (e.key === 'Enter') void handleSetExpiry(q); if (e.key === 'Escape') setEditingExpiryId(null) }}
                              style={{ fontSize: 12, padding: '2px 4px' }}
                            />
                            <button type="button" className="btn-sm btn-primary" style={{ fontSize: 11, padding: '2px 8px' }} onClick={() => void handleSetExpiry(q)}>Save date</button>
                            <button type="button" className="btn-sm btn-outline" style={{ fontSize: 11, padding: '2px 8px' }} onClick={() => setEditingExpiryId(null)}>Cancel</button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={e => { e.stopPropagation(); setEditingExpiryId(q.id); setEditExpiryDate(toDateBox(isQuoteExpired(q) ? validUntilOnSending(q) : quoteDates(q).validUntil)) }}
                            title="Change the date this quote is valid until"
                            style={{ marginLeft: 6, cursor: 'pointer', textDecoration: 'underline', background: 'none', border: 'none', padding: 0, color: 'inherit', font: 'inherit' }}
                          >
                            Change date ✎
                          </button>
                        )}
                      </span>
                    )}
                    <button
                      onClick={e => { e.stopPropagation(); setCommentsQuote(q) }}
                      style={{ marginLeft: 6, fontSize: 11, background: '#dbeafe', color: '#1d4ed8', padding: '1px 7px', borderRadius: 10, fontWeight: 600, border: 'none', cursor: 'pointer', font: 'inherit' }}
                      title="Questions and replies for this quote"
                    >
                      💬{commentCounts[q.id] ? ` ${commentCounts[q.id]}` : ''}
                    </button>
                    {followUpChip(followUpsFor(followUps, [q.id]), q)}
                    {linkedJob && (
                      <span style={{ marginLeft: 6, fontSize: 11, background: '#eaf2d3', color: '#3f5f08', padding: '1px 7px', borderRadius: 10, fontWeight: 600 }} title="The job converted from this quote — open it from Jobs to see it">
                        → {jobNumber(jobs, linkedJob.id)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="sq-val">{fmt(quoteTotal(q))}</div>
                <div className="sq-side" style={{ textAlign: 'center', minWidth: 200 }}>
                  <span className={`badge sq-badge ${Q_BADGE[q.status] || 'b-pending'}`}>{Q_LABEL[q.status] || q.status}</span>
                  {q.clientApprovedBy && (
                    <div className="sq-signed" style={{ marginTop: 4 }} title={`Approved ${q.clientApprovedAt ? new Date(q.clientApprovedAt).toLocaleString('en-GB') : ''}`}>
                      <span style={{ fontSize: 10, background: '#f0f9e8', color: '#4a7c1f', border: '1px solid #b8e08a', borderRadius: 4, padding: '2px 6px', fontWeight: 600 }}>
                        ✅ Signed by {q.clientApprovedBy}
                      </span>
                    </div>
                  )}
                  <div className="sq-actions" onClick={e => e.stopPropagation()} style={{ marginTop: 6 }}>
                    {q.status === 'accepted' ? (
                      <button
                        className="btn-sm btn-locked"
                        title="Locked — prices can't change, but you can fix the linked customer"
                        onClick={() => {
                          sessionStorage.setItem('sbc_edit_quote', q.id)
                          router.push('/new-quote')
                        }}
                      >
                        🔒 Locked
                      </button>
                    ) : (
                      <button className="btn-sm btn-primary" onClick={() => {
                        sessionStorage.setItem('sbc_edit_quote', q.id)
                        router.push('/new-quote')
                      }}>✎ Edit</button>
                    )}
                    <button className="btn-sm btn-outline" onClick={() => setPreviewQuote(q)}>View</button>
                    <button className="btn-sm btn-outline" onClick={() => downloadQuote(q)}>⬇ HTML</button>
                    <button className="btn-sm btn-outline" onClick={() => downloadQuotePdf(q)} disabled={downloadingPdfId === q.id}>
                      {downloadingPdfId === q.id ? '⏳ PDF…' : '⬇ PDF'}
                    </button>
                    <button
                      className="btn-sm btn-email-pdf"
                      onClick={() => setEmailingQuote(q)}
                    >
                      ✉ Email + PDF
                    </button>
                    {q.status === 'sent' && (
                      <button className="btn-sm btn-outline" onClick={() => setChasingQuote(q)} title="Email them to ask how they are getting on" style={{ whiteSpace: 'nowrap' }}>
                        ↻ Follow up
                      </button>
                    )}
                    {q.status === 'accepted' && !alreadyJob && (
                      <button className="btn-sm btn-gold" onClick={() => handleConvert(q)} style={{ whiteSpace: 'nowrap' }}>
                        ⬡ Convert to Job
                      </button>
                    )}
                    {q.status === 'accepted' && alreadyJob && (
                      <span style={{ fontSize: 10, color: 'var(--moss)', fontWeight: 500 }}>
                        {pushedAsVariation && !hasLinkedJob ? '✓ Added as variation' : '✓ Job created'}
                      </span>
                    )}
                    {q.status === 'accepted' && !isActioned && (
                      pushVarQuote?.id === q.id ? (
                        <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}>
                          <select
                            value={pushVarJobId}
                            onChange={e => setPushVarJobId(e.target.value)}
                            className="sel-inline-sm"
                          >
                            <option value="">Select job…</option>
                            {jobs.filter(j => !j.archived).map(j => <option key={j.id} value={j.id}>{jobDisplayTitle(j)} — {j.client}</option>)}
                          </select>
                          <button
                            className="btn-sm btn-primary"
                            disabled={!pushVarJobId || pushingVar}
                            onClick={() => handlePushToVariation(q, pushVarJobId)}
                          >
                            {pushingVar ? '…' : '✓ Add'}
                          </button>
                          <button className="btn-sm btn-outline" onClick={() => { setPushVarQuote(null); setPushVarJobId('') }}>✕</button>
                        </div>
                      ) : (
                        <button
                          className="btn-sm btn-outline"
                          onClick={() => { setPushVarQuote(q); setPushVarJobId('') }}
                          style={{ whiteSpace: 'nowrap', color: '#7c3aed', borderColor: '#c4b5fd' }}
                        >
                          ↗ Add to Job as Variation
                        </button>
                      )
                    )}
                    {!isConverted && (
                      <select
                        value={q.status}
                        onChange={e => handleStatusChange(q, e.target.value as Quote['status'])}
                        className="sel-status"
                      >
                        <option value="pending">Pending</option>
                        <option value="sent">Sent</option>
                        <option value="accepted">Accepted</option>
                        <option value="declined">Declined</option>
                      </select>
                    )}
                    <button
                      className="btn-sm btn-archive"
                      onClick={() => handleArchive(q)}
                      title={isConverted ? 'Move to archive — quote is locked and job already created' : 'Move to archive — can be reinstated at any time'}
                    >
                      📁 Archive
                    </button>
                    {!isConverted && (
                      <button className="btn-sm btn-danger" onClick={() => handleDelete(q)}>✕</button>
                    )}
                  </div>
                </div>
              </div>
            )
                })}
              </div>
            )
          })
      }

      {/* ── Archived Quotes ────────────────────────────────────── */}
      {archived.length > 0 && (
        <div style={{ marginTop: 24 }}>
          <button
            onClick={() => setArchiveOpen(o => !o)}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              background: 'none', border: '1px solid var(--border)', borderRadius: 6,
              padding: '8px 14px', fontSize: 12, fontWeight: 600,
              color: 'var(--muted)', cursor: 'pointer', fontFamily: 'inherit',
              width: '100%', marginBottom: archiveOpen ? 10 : 0,
            }}
          >
            <span style={{ fontSize: 14 }}>{archiveOpen ? '▾' : '▸'}</span>
            📁 Archived Quotes ({archived.length})
            <span style={{ marginLeft: 'auto', fontWeight: 400, fontSize: 11 }}>
              {archiveOpen ? 'Hide' : 'Show'}
            </span>
          </button>

          {archiveOpen && [...archived].reverse().map(q => (
            <div key={q.id} className="sq-card" style={{ borderLeft: '3px solid #94a3b8', opacity: 0.85 }}>
              <div className="sq-ref" style={{ color: 'var(--muted)' }}>{q.ref || '—'}</div>
              <div className="sq-info">
                <div className="sq-title" style={{ color: 'var(--muted)' }}>{quoteDisplayTitle(q)} — {q.customer.name || '—'}</div>
                <div className="sq-sub">{q.customer.address || ''} · Saved {q.savedDate || '—'}</div>
              </div>
              <div className="sq-val" style={{ color: 'var(--muted)' }}>{fmt(quoteTotal(q))}</div>
              <div style={{ textAlign: 'center', minWidth: 200 }}>
                <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: '#f1f5f9', color: '#64748b', border: '1px solid #cbd5e1' }}>
                  ARCHIVED
                </span>
                <div className="sq-actions" style={{ marginTop: 6 }}>
                  <button className="btn-sm btn-outline" onClick={() => setPreviewQuote(q)}>View</button>
                  <button className="btn-sm btn-outline" onClick={() => downloadQuote(q)}>⬇ HTML</button>
                  <button
                    className="btn-sm btn-reinstate"
                    onClick={() => handleReinstate(q)}
                    title="Restore to Saved Quotes with Accepted status"
                  >
                    ↩ Reinstate
                  </button>
                  <button
                    className="btn-sm btn-danger"
                    onClick={() => {
                      if (confirm(
                        `Delete archived quote ${q.ref || q.id}?\n\n` +
                        `Client: ${q.customer.name || '—'}\n` +
                        `Value: ${fmt(quoteTotal(q))}\n\n` +
                        `It moves to Recently deleted and can be brought back.`
                      )) handleDelete(q)
                    }}
                    title="Move this archived quote to Recently deleted"
                  >
                    ✕ Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Recently deleted ───────────────────────────────────── */}
      {deletedQuotes.length > 0 && (
        <div style={{ marginTop: 24 }}>
          <button
            onClick={() => setDeletedOpen(o => !o)}
            style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: '1px solid var(--border)', borderRadius: 6, padding: '8px 14px', fontSize: 12, fontWeight: 600, color: 'var(--muted)', cursor: 'pointer', fontFamily: 'inherit', width: '100%', marginBottom: deletedOpen ? 10 : 0 }}
          >
            <span style={{ fontSize: 14 }}>{deletedOpen ? '▾' : '▸'}</span>
            🗑 Recently deleted ({deletedQuotes.filter(q => !q.parentQuoteId).length})
            <span style={{ marginLeft: 'auto', fontWeight: 400, fontSize: 11 }}>{deletedOpen ? 'Hide' : 'Show'}</span>
          </button>
          {deletedOpen && (
            <div style={{ fontSize: 12, color: 'var(--muted)', margin: '0 0 8px' }}>Kept here with all their lines. Restore one to bring it back as it was. Delete for good removes it for ever.</div>
          )}
          {deletedOpen && deletedQuotes.filter(q => !q.parentQuoteId).map(q => (
            <div key={q.id} className="sq-card" style={{ borderLeft: '3px solid #fca5a5', opacity: 0.9 }}>
              <div className="sq-ref" style={{ color: 'var(--muted)' }}>{q.ref || '—'}</div>
              <div className="sq-info">
                <div className="sq-title" style={{ color: 'var(--muted)' }}>{quoteDisplayTitle(q)} — {q.customer.name || '—'}</div>
                <div className="sq-sub">{q.customer.address || ''} · Saved {q.savedDate || '—'}</div>
              </div>
              <div className="sq-val" style={{ color: 'var(--muted)' }}>{fmt(quoteTotal(q))}</div>
              <div style={{ textAlign: 'center', minWidth: 200 }}>
                <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca' }}>DELETED</span>
                <div className="sq-actions" style={{ marginTop: 6 }}>
                  <button className="btn-sm btn-outline" onClick={() => setPreviewQuote(q)}>View</button>
                  <button className="btn-sm btn-reinstate" onClick={async () => { try { await restoreQuote(q.id) } catch (e) { alert(quoteSaveMessage(e)) } }}>↩ Restore</button>
                  <button className="btn-sm btn-danger" onClick={async () => { if (confirm(`Delete ${q.ref || q.id} for good?\n\nClient: ${q.customer.name || '—'}\nValue: ${fmt(quoteTotal(q))}\n\n⚠ This cannot be undone.`)) { try { await purgeQuote(q.id) } catch (e) { alert(quoteSaveMessage(e)) } } }}>✕ Delete for good</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {previewQuote && (
        <QuotePreviewModal quote={previewQuote} onClose={() => setPreviewQuote(null)} />
      )}

      {commentsQuote && (
        <QuoteCommentsModal quote={commentsQuote} onClose={() => setCommentsQuote(null)} />
      )}

      {chasingQuote && (
        <FollowUpModal
          quote={chasingQuote}
          history={followUpsFor(followUps, [chasingQuote.id])}
          canRecord={followUpsReady}
          onClose={() => setChasingQuote(null)}
          onSent={() => { void loadFollowUps() }}
        />
      )}

      {emailingQuote && (
        <SendQuoteModal
          quote={emailingQuote}
          onClose={() => setEmailingQuote(null)}
          onSent={(view, expiryDays) => { void save({ ...emailingQuote, status: 'sent', expiryDays, ...(emailingQuote.clientView !== undefined ? { clientView: view } : {}) }) }}
        />
      )}
    </>
  )
}
