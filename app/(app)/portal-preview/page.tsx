'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import type { GanttState, Job, Quote, QuoteView } from '@/lib/types'
import PortalBuildPlan from '@/components/PortalBuildPlan'
import PortalQuoteDetailsModal from '@/components/PortalQuoteDetailsModal'
import PortalContractsView, { PortalFileList, type PortalJobFile } from '@/components/PortalContractsView'
import PortalDashboardCards from '@/components/PortalDashboardCards'
import PortalSelectionsView from '@/components/PortalSelectionsView'
import { rowToSelection, type Selection, type SelectionFile } from '@/lib/selections'
import PortalIntro from '@/components/PortalIntro'
import type { PortalContract } from '@/contexts/PortalContext'
import { useApp } from '@/contexts/AppContext'
import { asQuoteView } from '@/lib/client-quote-view'
import { signedAttachmentUrl } from '@/lib/job-attachments'
import { fmt, Q_BADGE, Q_LABEL, calcPhaseSell, calcItemSell, quoteDiscount } from '@/lib/utils'
import type { QuotePhase, QuoteItem } from '@/lib/types'
import { isQuoteVisibleToClient, isInvoiceVisibleToClient } from '@/lib/portal-visibility'
import PortalSentView from '@/components/PortalSentView'
import PortalFilesView from '@/components/PortalFilesView'
import { groupPortalFiles, isShownToClient, type FileGroup, type PortalFile } from '@/lib/portal-files'
import { signedQuoteDocumentUrl } from '@/lib/quote-documents'
import PortalGlanceCards from '@/components/PortalGlanceCards'
import { selectionsGlance, sentGlance } from '@/lib/portal-glance'
import PortalPaymentPlansView from '@/components/PortalPaymentPlansView'
import { visiblePlan, type PaymentPlan } from '@/lib/payment-plan'
import { createSentStore } from '@/lib/sent-items-store'
import { portalItemFrom, portalVisible, type PortalSentItem } from '@/lib/sent-items'

// ── Types mirroring what the RPC returns ────────────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>

interface PreviewJob {
  id: string; client: string; type: string; address: string
  value: number; stage: string; start: string; weeks: number
  done: number; notes: string; ganttState: GanttState | null
}
interface PreviewQuote {
  id: string; ref: string; savedDate: string; status: string
  jobType: string; customer: AnyRecord; phases: AnyRecord[]
  markup: number; vatIncluded: boolean; scope?: string
  versionNumber?: number; parentQuoteId?: string
  title?: string; paymentPlan?: PaymentPlan | null
  clientView?: QuoteView | null; expiryDays?: number | null
}
interface PreviewInvoice {
  id: string; ref: string; clientName: string; total: number
  status: string; issueDate: string; dueDate: string
  paymentPlan: { id?: number; description: string; amount: number; dueDate: string; paid: boolean }[] | null
}
interface PreviewVariation {
  id: string; ref: string; title: string; status: string; total: number; description: string
}
interface PreviewPayment {
  id: string; amount: number; paymentDate: string; method: string; notes: string
}
interface PreviewSettings {
  name: string; tagline: string; email: string; phone: string; address: string; logo: string
}

type Tab = 'dashboard' | 'quotes' | 'payment-plan' | 'variations' | 'invoices' | 'contracts' | 'build-plan' | 'selections' | 'files' | 'sent'

// ── Status maps ──────────────────────────────────────────────
const QUOTE_STATUS_LABEL: Record<string, string> = {
  pending: 'Awaiting review', sent: 'Sent — awaiting your approval',
  accepted: 'Approved', declined: 'Declined',
}
const QUOTE_STATUS_COLOR: Record<string, string> = {
  pending: '#888', sent: '#e67e22', accepted: '#7ab533', declined: '#c0392b',
}
const INV_STATUS_COLOR: Record<string, string> = {
  draft: '#aaa', sent: '#4a90a4', paid: '#7ab533', overdue: '#c0392b',
}
const INV_STATUS_LABEL: Record<string, string> = {
  draft: 'Draft', sent: 'Sent', paid: 'Paid', overdue: 'Overdue',
}
const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cash: 'Cash', cheque: 'Cheque', bank_transfer: 'Bank transfer', other: 'Other',
}

// ── Helpers ──────────────────────────────────────────────────
// Use the same calcPhaseSell / calcItemSell from utils as the real portal and
// QuoteWorkspace so totals are always consistent. The phases JSONB is stored
// with camelCase keys (plantHire, not plant) so the cast is safe.
function quoteTotal(q: PreviewQuote): number {
  const sub = (q.phases as unknown as QuotePhase[]).reduce(
    (s, p) => s + calcPhaseSell(p, q.markup || 0), 0)
  return sub * (q.vatIncluded ? 1.2 : 1) - quoteDiscount({ phases: q.phases as unknown as QuotePhase[], markup: q.markup || 0, vatIncluded: q.vatIncluded, paymentPlan: (q as unknown as { paymentPlan?: unknown }).paymentPlan }).incVat
}
function phaseNet(phase: AnyRecord, markup: number): number {
  return calcPhaseSell(phase as unknown as QuotePhase, markup)
}
function itemNet(item: AnyRecord, markup: number): number {
  return calcItemSell(item as unknown as QuoteItem, markup)
}

// ── Main preview component ───────────────────────────────────
function PortalPreviewInner() {
  const supabase = createClient()
  const searchParams = useSearchParams()
  const router = useRouter()
  const clientId = searchParams.get('clientId') || ''

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [clientName, setClientName] = useState('')
  const [jobs, setJobs] = useState<PreviewJob[]>([])
  const [quotes, setQuotes] = useState<PreviewQuote[]>([])
  const [invoices, setInvoices] = useState<PreviewInvoice[]>([])
  const [variations, setVariations] = useState<PreviewVariation[]>([])
  const [payments, setPayments] = useState<PreviewPayment[]>([])
  const [settings, setSettings] = useState<PreviewSettings | null>(null)
  const [clientSettings, setClientSettings] = useState<{ quoteView?: QuoteView; showScope?: boolean; showPaymentTerms?: boolean; showDashboardProgress?: boolean; showQuotesTab?: boolean; showVariationsTab?: boolean; showInvoicesTab?: boolean; showSelectionsTab?: boolean }>({})
  const [activeTab, setActiveTab] = useState<Tab>('dashboard')
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null)

  // Contracts and the job's plans/documents: read with the builder's own session (they own these rows), shaped exactly like what the
  // client's portal receives, and shown by the same component the real portal uses (components/PortalContractsView.tsx).
  const { contracts: appContracts, clients: appClients, settings: ownSettings } = useApp()
  // What has been sent to this client (the 'Sent to them' records the company has left switched on for the portal), read with the builder's own session and shown by the same component the real portal uses
  const [previewSent, setPreviewSent] = useState<PortalSentItem[]>([])
  useEffect(() => {
    if (!clientId) return
    let live = true
    ;(async () => {
      const store = createSentStore(supabase)
      const email = appClients.find(c => c.id === clientId)?.email || ''
      const r = await store.list({ clientId, email, leadIds: await store.leadIdsFor(email) })
      const vis = portalVisible(r.items)
      const urls = await store.sign(vis.flatMap(i => i.files))
      if (live) setPreviewSent(vis.map(i => portalItemFrom(i, urls)))
    })()
    return () => { live = false }
  }, [clientId, appClients]) // eslint-disable-line react-hooks/exhaustive-deps
  const [previewContracts, setPreviewContracts] = useState<PortalContract[]>([])
  // Selections: the client's items for their jobs, read with the builder's own session (they own the rows) and shown by the same component the real portal uses
  const [previewSelections, setPreviewSelections] = useState<Selection[]>([])
  const [selectionsMissing, setSelectionsMissing] = useState(false)
  const [selJobId, setSelJobId] = useState('')
  useEffect(() => {
    if (!jobs.length) return
    if (!selJobId) setSelJobId(jobs[0].id)
    let live = true
    ;(async () => {
      const ids = jobs.map(j => j.id)
      const { data: rows, error } = await supabase.from('job_selections').select('*').in('job_id', ids).order('created_at', { ascending: false })
      if (!live) return
      if (error) { setSelectionsMissing(/does not exist|schema cache|PGRST205|42P01/i.test(error.message)); setPreviewSelections([]); return }
      setSelectionsMissing(false)
      let files: Record<string, SelectionFile[]> = {}
      try { const r = await fetch('/api/selections/urls?jobIds=' + ids.join(',')); const j = await r.json(); files = j.files ?? {} } catch { /* photos just do not show */ }
      if (!live) return
      setPreviewSelections((rows ?? []).map(r => rowToSelection(r as AnyRecord, files[(r as AnyRecord).id] ?? [])))
    })()
    return () => { live = false }
  }, [jobs]) // eslint-disable-line react-hooks/exhaustive-deps
  const [filesByJob, setFilesByJob] = useState<Record<string, PortalJobFile[]>>({})
  const [sharedByJob, setSharedByJob] = useState<Record<string, PortalFile[]>>({})
  const [sharedByQuote, setSharedByQuote] = useState<Record<string, PortalFile[]>>({})
  useEffect(() => {
    if (!quotes.length) return
    let live = true
    ;(async () => {
      const { data } = await supabase.from('quote_documents').select('*').in('quote_id', quotes.map(q => q.id)).order('uploaded_at', { ascending: true })
      const rows = ((data ?? []) as AnyRecord[]).filter(r => 'show_to_client' in r && isShownToClient({ category: r.category || 'document', mimeType: r.mime_type, showToClient: r.show_to_client }))
      const byQuote: Record<string, PortalFile[]> = {}
      for (const r of rows) {
        (byQuote[r.quote_id] ||= []).push({ id: r.id, fileName: r.filename || '', mimeType: r.mime_type || '', fileSize: Number(r.file_size) || 0, category: r.category || 'document', label: r.label || '', url: await signedQuoteDocumentUrl(supabase, r.storage_path) })
      }
      if (live) setSharedByQuote(byQuote)
    })()
    return () => { live = false }
  }, [quotes]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!jobs.length) return
    let live = true
    ;(async () => {
      const jobIds = jobs.map(j => j.id)
      const mine = appContracts.filter(c => jobIds.includes(c.jobId) && (c.status === 'sent' || c.status === 'signed'))
      const { data: atts } = await supabase.from('job_attachments')
        .select('*')
        .in('job_id', jobIds)
        .order('created_at', { ascending: true })
      const rows = (atts ?? []) as AnyRecord[]
      // as the client's portal is given them: only ticked files (before the tick column exists, the contract shows every plan and document)
      const ticked = (r: AnyRecord) => !('show_to_client' in r) || isShownToClient({ category: r.category, mimeType: r.mime_type, showToClient: r.show_to_client })
      const wanted = new Set<string>()
      mine.forEach(c => { if (c.draftAttachmentId) wanted.add(c.draftAttachmentId); if (c.signedAttachmentId) wanted.add(c.signedAttachmentId) })
      rows.forEach(r => { if (r.category !== 'contract' && ticked(r)) wanted.add(r.id) })
      const urls = new Map<string, string | null>()
      await Promise.all(rows.filter(r => wanted.has(r.id)).map(async r => { urls.set(r.id, await signedAttachmentUrl(supabase, r.storage_path)) }))
      if (!live) return
      setPreviewContracts(mine.map(c => ({
        id: c.id, jobId: c.jobId, status: c.status, secondClientName: c.secondClientName ?? null,
        clientSignedAt: c.clientSignedAt ?? null, clientSignedBy: c.clientSignedBy ?? null,
        client2SignedAt: c.client2SignedAt ?? null, client2SignedBy: c.client2SignedBy ?? null,
        createdAt: c.createdAt || '',
        draftUrl: c.draftAttachmentId ? urls.get(c.draftAttachmentId) ?? null : null,
        signedUrl: c.signedAttachmentId ? urls.get(c.signedAttachmentId) ?? null : null,
      })))
      const byJob: Record<string, PortalJobFile[]> = {}
      rows.filter(r => (r.category === 'plan' || r.category === 'document') && ticked(r)).forEach(r => {
        (byJob[r.job_id] ||= []).push({ id: r.id, fileName: r.file_name || '', mimeType: r.mime_type || '', fileSize: Number(r.file_size) || 0, category: r.category, label: r.label || '', url: urls.get(r.id) ?? null })
      })
      setFilesByJob(byJob)
      // the Photos & documents tab: empty until the tick column exists, as the client's own is
      const shared: Record<string, PortalFile[]> = {}
      rows.filter(r => r.category !== 'contract' && 'show_to_client' in r && ticked(r)).forEach(r => {
        (shared[r.job_id] ||= []).push({ id: r.id, fileName: r.file_name || '', mimeType: r.mime_type || '', fileSize: Number(r.file_size) || 0, category: r.category, label: r.label || '', url: urls.get(r.id) ?? null })
      })
      setSharedByJob(shared)
    })()
    return () => { live = false }
  }, [jobs, appContracts]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!clientId) { setError('No client specified.'); setLoading(false); return }

    async function load() {
      setLoading(true)
      setError('')
      const { data, error: rpcErr } = await supabase.rpc(
        'get_portal_preview_for_admin',
        { p_client_id: clientId }
      )
      if (rpcErr) {
        setError('Could not load preview. Make sure you have run supabase/phase43.sql in your Supabase dashboard.')
        setLoading(false)
        return
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const d = data as any
      if (d?.error === 'client_not_found') {
        setError('Client not found.')
        setLoading(false)
        return
      }
      setClientName(d?.client_name || 'Client')

      // Extract client settings (quote view permissions). Unlike the other
      // fields on this RPC response, client_settings is a passthrough of the
      // clients.portal_settings JSONB column — it keeps the app's own
      // camelCase keys (quoteView/showScope), not snake_case DB columns.
      if (d?.client_settings) {
        setClientSettings({
          quoteView: asQuoteView(d.client_settings.quoteView),
          showScope: d.client_settings.showScope !== false,
          showPaymentTerms: d.client_settings.showPaymentTerms !== false,
          showDashboardProgress: d.client_settings.showDashboardProgress !== false,
          showQuotesTab: d.client_settings.showQuotesTab !== false,
          showVariationsTab: d.client_settings.showVariationsTab !== false,
          showInvoicesTab: d.client_settings.showInvoicesTab !== false,
          showSelectionsTab: d.client_settings.showSelectionsTab !== false,
        })
      }

      if (Array.isArray(d?.jobs)) {
        setJobs(d.jobs.map((r: AnyRecord) => ({
          id: r.id, client: r.client, type: r.type, address: r.address || '',
          value: Number(r.value), stage: r.stage,
          start: r.start_date || '', weeks: r.weeks, done: r.done, notes: r.notes || '',
          ganttState: r.gantt_state || null,
        })))
      }
      if (Array.isArray(d?.quotes)) {
        setQuotes(d.quotes.filter((r: AnyRecord) => isQuoteVisibleToClient(r.status)).map((r: AnyRecord) => ({
          id: r.id, ref: r.ref, savedDate: r.saved_date || '',
          status: r.status, jobType: r.job_type,
          customer: r.customer || {}, phases: r.phases || [],
          markup: Number(r.markup), vatIncluded: r.vat_included,
          scope: r.scope || '', scopeNotes: r.scope_notes || '',
          versionNumber: r.version_number, parentQuoteId: r.parent_quote_id,
          title: r.title || '', paymentPlan: visiblePlan(r.payment_plan),
          clientView: r.client_view || null, expiryDays: r.expiry_days ?? null,
        })))
      }
      if (Array.isArray(d?.invoices)) {
        setInvoices(d.invoices.filter((r: AnyRecord) => isInvoiceVisibleToClient(r.status)).map((r: AnyRecord) => ({
          id: r.id, ref: r.ref, clientName: r.client_name,
          total: Number(r.total), status: r.status,
          issueDate: r.issue_date || '', dueDate: r.due_date || '',
          paymentPlan: Array.isArray(r.payment_plan) ? r.payment_plan : null,
        })))
      }
      if (Array.isArray(d?.variations)) {
        setVariations(d.variations.map((r: AnyRecord) => ({
          id: r.id, ref: r.ref || '', title: r.title || '',
          status: r.status, total: Number(r.total), description: r.description || '',
        })))
      }
      if (Array.isArray(d?.payments)) {
        setPayments(d.payments.map((r: AnyRecord) => ({
          id: r.id, amount: Number(r.amount) || 0, paymentDate: r.payment_date || '',
          method: r.method || 'cash', notes: r.notes || '',
        })))
      }
      if (d?.settings) setSettings(d.settings)
      setLoading(false)
    }
    load()
  }, [clientId]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Determine current versions ────────────────────────────────
  // For each parent quote, the highest version number is "current"
  const currentVersionIds = new Set<string>()
  const quotesByParent = new Map<string, PreviewQuote[]>()

  quotes.forEach(q => {
    const parentId = q.parentQuoteId || q.id
    if (!quotesByParent.has(parentId)) {
      quotesByParent.set(parentId, [])
    }
    quotesByParent.get(parentId)!.push(q)
  })

  quotesByParent.forEach(versions => {
    if (versions.length > 0) {
      const sorted = versions.sort((a, b) => (b.versionNumber || 0) - (a.versionNumber || 0))
      currentVersionIds.add(sorted[0].id)
    }
  })

  const selectedQuote = quotes.find(q => q.id === selectedQuoteId)

  if (loading) return (
    <div style={{ padding: 40, color: 'var(--muted)', fontSize: 14 }}>Loading preview…</div>
  )
  if (error) return (
    <div style={{ padding: 40 }}>
      <div style={{ background: '#fff0ef', border: '1px solid #f5a0a0', borderRadius: 8, padding: '16px 20px', color: '#c0392b', fontSize: 13, marginBottom: 16 }}>
        ⚠ {error}
      </div>
      <button className="btn btn-outline" onClick={() => router.back()}>← Back</button>
    </div>
  )

  const fileGroups: FileGroup[] = groupPortalFiles(
    jobs.map(j => ({ id: j.id, title: j.type, subtitle: j.address, files: sharedByJob[j.id] ?? [] })),
    clientSettings.showQuotesTab !== false ? quotes.map(q => ({ id: q.id, title: q.jobType, subtitle: q.ref ? `Quote ${q.ref}` : 'Quote', files: sharedByQuote[q.id] ?? [] })) : [],
  )

  const TAB_LABELS: Record<Tab, string> = {
    dashboard: 'Dashboard', quotes: 'Quotes', 'payment-plan': 'Payment plan', variations: 'Variations', invoices: 'Invoices', contracts: 'Contracts', 'build-plan': 'Work Schedule', selections: 'Selections', files: 'Photos & documents', sent: 'Sent to you',
  }

  return (
    <div className="portal-wrap" style={{ minHeight: '100vh', position: 'relative' }}>

      {/* ── Real portal header — exactly what the customer sees ── */}
      <header className="portal-header">
        <div className="portal-header-inner">
          <div className="portal-logo">
            {settings?.logo
              ? <img src={settings.logo} alt="logo" style={{ height: 32, objectFit: 'contain' }} />
              : <span>🏗 {settings?.name || 'Client Portal'}</span>
            }
          </div>
          {/* inline display:flex overrides the @media(max-width:640px) display:none rule */}
          {/* Admin preview shows every tab, regardless of the client's hidden-tab settings */}
          <nav className="portal-nav" style={{ display: 'flex' }}>
            {(['dashboard', 'quotes', 'payment-plan', 'variations', 'invoices', 'contracts', 'build-plan', 'selections', 'files', 'sent'] as Tab[]).filter(t => (t !== 'selections' || clientSettings.showSelectionsTab !== false) && (t !== 'files' || fileGroups.length > 0) && (t !== 'sent' || previewSent.length > 0) && (t !== 'payment-plan' || quotes.some(q => q.paymentPlan))).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                style={{
                  padding: '8px 14px',
                  fontSize: 13,
                  fontWeight: activeTab === tab ? 700 : 500,
                  color: activeTab === tab ? '#7ab533' : 'rgba(245,240,232,0.6)',
                  background: activeTab === tab ? 'rgba(122,181,51,0.14)' : 'transparent',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  transition: 'all 0.15s',
                  whiteSpace: 'nowrap',
                }}
              >
                {TAB_LABELS[tab]}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* ── Portal content — same layout as real portal ── */}
      <main className="portal-main">

        {/* ══════════════════════════════════════════════
            DASHBOARD TAB
        ══════════════════════════════════════════════ */}
        {activeTab === 'dashboard' && (() => {
          const totalQuoteValue = jobs.reduce((s, j) => s + (j.value || 0), 0)
          const approvedVars    = variations.filter(v => ['approved', 'invoiced', 'paid'].includes(v.status))
          const totalVariations = approvedVars.reduce((s, v) => s + v.total, 0)
          const paidInvoices    = invoices.filter(i => i.status === 'paid')
          const cashPaidTotal   = payments.reduce((s, p) => s + p.amount, 0)
          const totalPaid       = paidInvoices.reduce((s, i) => s + i.total, 0) + cashPaidTotal
          const balanceDue      = totalQuoteValue + totalVariations - totalPaid
          const allSettled      = balanceDue <= 0
          const paidParts       = [
            paidInvoices.length ? `${paidInvoices.length} invoice${paidInvoices.length !== 1 ? 's' : ''}` : '',
            payments.length ? `${payments.length} payment${payments.length !== 1 ? 's' : ''}` : '',
          ].filter(Boolean).join(' + ')
          return (
          <>
            {previewContracts.some(c => c.status === 'sent') && (
              <button onClick={() => setActiveTab('contracts')} style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', background: '#fff8e1', border: '1px solid #ffe082', borderRadius: 8, padding: '14px 18px', marginBottom: 20, boxSizing: 'border-box', width: '100%' } as React.CSSProperties}>
                <span>
                  <span style={{ display: 'block', fontWeight: 700, fontSize: 15 }}>📝 Your building contract is ready to sign</span>
                  <span style={{ display: 'block', fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>Read it and sign it online.</span>
                </span>
                <span className="btn btn-primary">Review &amp; Sign →</span>
              </button>
            )}

            <PortalIntro
              companyName={settings?.name} phone={settings?.phone} email={settings?.email}
              showQuotes={clientSettings.showQuotesTab !== false} showVariations={clientSettings.showVariationsTab !== false} showInvoices={clientSettings.showInvoicesTab !== false}
              showContracts={previewContracts.length > 0}
              showSelections={clientSettings.showSelectionsTab !== false && jobs.length > 0}
              showSent={previewSent.length > 0}
              showFiles={fileGroups.length > 0}
            />

            {/* Welcome strip */}
            <div style={{ background: 'var(--cream)', border: '1px solid var(--border)', borderRadius: 8, padding: '16px 20px', marginBottom: 20 }}>
              <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 2 }}>Welcome, {clientName}</div>
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                {jobs.length} job{jobs.length !== 1 ? 's' : ''} · {quotes.length} quote{quotes.length !== 1 ? 's' : ''} · {invoices.length} invoice{invoices.length !== 1 ? 's' : ''}
              </div>
            </div>

            {/* Financial snapshot */}
            <div className="fin-snapshot">
              <div className="fin-card" style={{ borderTop: '3px solid #4a90a4' }}>
                <div className="fin-card-label" style={{ color: '#4a90a4' }}>{jobs.length > 0 ? 'Contract Price' : 'Original Quote'}</div>
                <div className="fin-card-value">{fmt(totalQuoteValue)}</div>
                <div className="fin-card-sub">
                  {jobs.length === 1 ? jobs[0].type : `${jobs.length} project${jobs.length !== 1 ? 's' : ''}`}
                </div>
              </div>
              <div className="fin-card" style={{ borderTop: '3px solid #e67e22' }}>
                <div className="fin-card-label" style={{ color: '#e67e22' }}>Approved Variations</div>
                <div className="fin-card-value">{fmt(totalVariations)}</div>
                <div className="fin-card-sub">
                  {approvedVars.length === 0 ? 'No change orders' : `${approvedVars.length} change order${approvedVars.length !== 1 ? 's' : ''}`}
                </div>
              </div>
              <div className="fin-card" style={{ borderTop: '3px solid #7ab533' }}>
                <div className="fin-card-label" style={{ color: '#7ab533' }}>Paid to Date</div>
                <div className="fin-card-value">{fmt(totalPaid)}</div>
                <div className="fin-card-sub">
                  {paidParts ? `${paidParts} received` : 'No payments yet'}
                </div>
              </div>
              <div className="fin-card fin-card-due">
                <div className="fin-card-label" style={{ color: 'rgba(255,255,255,0.75)' }}>Balance Due</div>
                <div className="fin-card-value" style={{ color: 'white' }}>{fmt(Math.max(0, balanceDue))}</div>
                <div className="fin-card-sub" style={{ color: 'rgba(255,255,255,0.72)' }}>
                  {allSettled ? 'All payments settled ✓' : (jobs.length > 0 ? 'Contract + variations − paid' : 'Quote + variations − paid')}
                </div>
              </div>
            </div>

            <PortalGlanceCards
              selections={clientSettings.showSelectionsTab !== false && jobs.length > 0 ? selectionsGlance(previewSelections, new Date().toISOString().slice(0, 10)) : null}
              sent={previewSent.length > 0 ? sentGlance(previewSent) : null}
              onOpenSelections={() => setActiveTab('selections')} onOpenSent={() => setActiveTab('sent')}
            />

            {clientSettings.showDashboardProgress !== false && (
              <PortalDashboardCards
                jobs={jobs as unknown as Job[]}
                ganttStates={Object.fromEntries(jobs.map(j => [j.id, j.ganttState]))}
                invoices={invoices}
                onViewInvoices={() => setActiveTab('invoices')}
              />
            )}

          </>
        )})()}

        {/* ══════════════════════════════════════════════
            QUOTES TAB
        ══════════════════════════════════════════════ */}
        {activeTab === 'quotes' && (
          <>
            <div className="portal-page-hd">
              <h1>Your Quotes</h1>
              <p>{quotes.length} quote{quotes.length !== 1 ? 's' : ''} on file</p>
            </div>

            {/* Preview-only notice */}
            <div style={{ background: '#1e2022', color: '#f0c040', borderRadius: 8, padding: '10px 16px', fontSize: 12, fontWeight: 600, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
              👁 Preview mode — approve/reject buttons are disabled
            </div>

            {!quotes.length ? (
              <div className="portal-notice">
                <div style={{ fontSize: 36, marginBottom: 12 }}>📄</div>
                <p>No quotes on file yet.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {quotes.map(q => {
                  const subtotal = q.phases.reduce((s: number, p: AnyRecord) => s + phaseNet(p, q.markup), 0)
                  const vatAmount = q.vatIncluded ? subtotal * 0.20 : 0
                  const total = subtotal + vatAmount
                  const isCurrentVersion = currentVersionIds.has(q.id)
                  const isSuperseded = q.versionNumber && !isCurrentVersion

                  return (
                    <button
                      key={q.id}
                      onClick={() => setSelectedQuoteId(q.id)}
                      style={{
                        all: 'unset' as any,
                        cursor: 'pointer',
                        background: '#fff',
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        padding: '16px 20px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 14,
                        flexWrap: 'wrap',
                        transition: 'all 0.15s',
                      } as React.CSSProperties}
                      onMouseEnter={(e) => {
                        (e.currentTarget as HTMLElement).style.background = '#fafaf8'
                        ;(e.currentTarget as HTMLElement).style.borderColor = 'var(--moss)'
                      }}
                      onMouseLeave={(e) => {
                        (e.currentTarget as HTMLElement).style.background = '#fff'
                        ;(e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
                          <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 11, color: 'var(--muted)' }}>
                            {q.ref || '—'}
                            {q.versionNumber && <span style={{ marginLeft: 4, fontSize: 12, background: '#f0f2ee', padding: '2px 6px', borderRadius: 3, fontWeight: 600 }}>v{q.versionNumber}</span>}
                          </span>
                          <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>{q.jobType}</span>
                        </div>
                        {q.savedDate && (
                          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Issued {q.savedDate}</div>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <span style={{ fontFamily: 'DM Mono, monospace', fontWeight: 700, fontSize: 16, color: 'var(--ink)', whiteSpace: 'nowrap' }}>
                          {fmt(total)}
                          {q.vatIncluded && <span style={{ fontSize: 10, fontWeight: 400, color: 'var(--muted)', marginLeft: 4 }}>inc. VAT</span>}
                        </span>
                        <span style={{ background: QUOTE_STATUS_COLOR[q.status] || '#888', color: '#fff', fontSize: 11, fontWeight: 600, padding: '4px 12px', borderRadius: 20, whiteSpace: 'nowrap' }}>
                          {QUOTE_STATUS_LABEL[q.status] || q.status}
                        </span>
                        {isSuperseded && (
                          <span style={{ background: '#cbd5e1', color: '#475569', fontSize: 11, fontWeight: 600, padding: '4px 12px', borderRadius: 20, whiteSpace: 'nowrap' }}>
                            Superseded
                          </span>
                        )}
                        {isCurrentVersion && q.versionNumber && q.versionNumber > 1 && (
                          <span style={{ background: '#dbeafe', color: '#0c4a6e', fontSize: 11, fontWeight: 600, padding: '4px 12px', borderRadius: 20, whiteSpace: 'nowrap' }}>
                            Current Version
                          </span>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </>
        )}

        {/* ══════════════════════════════════════════════
            JOBS TAB
        ══════════════════════════════════════════════ */}
        {activeTab === 'variations' && (() => {
          const pending  = variations.filter(v => v.status === 'sent')
          const approved = variations.filter(v => ['approved', 'invoiced', 'paid'].includes(v.status))
          const other    = variations.filter(v => ['rejected', 'cancelled', 'draft'].includes(v.status))
          const VAR_SL: Record<string, string> = { draft: 'Draft', sent: 'Awaiting your approval', approved: 'Approved', rejected: 'Rejected', cancelled: 'Cancelled', invoiced: 'Invoiced', paid: 'Paid' }
          const VAR_SC: Record<string, string> = { draft: '#888', sent: '#e67e22', approved: '#27ae60', rejected: '#c0392b', cancelled: '#9aa3ad', invoiced: '#4a90a4', paid: '#7ab533' }
          function VarCard({ v }: { v: (typeof variations)[0] }) {
            return (
              <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 8, padding: '14px 16px', marginBottom: 8, borderLeft: `3px solid ${VAR_SC[v.status]}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                      <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 11, color: 'var(--muted)' }}>{v.ref}</span>
                      <span style={{ fontWeight: 700, fontSize: 14 }}>{v.title}</span>
                    </div>
                    {v.description && <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>{v.description.slice(0, 100)}{v.description.length > 100 ? '…' : ''}</div>}
                    <span style={{ background: VAR_SC[v.status], color: '#fff', fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 20 }}>{VAR_SL[v.status]}</span>
                  </div>
                  <div style={{ fontFamily: 'DM Mono, monospace', fontWeight: 700, fontSize: 16, flexShrink: 0 }}>{fmt(v.total)}</div>
                </div>
              </div>
            )
          }
          return (
            <>
              <div className="portal-page-hd"><h1>Variations</h1><p>{variations.length} variation{variations.length !== 1 ? 's' : ''} on file</p></div>
              <div style={{ background: '#1e2022', color: '#f0c040', borderRadius: 8, padding: '10px 16px', fontSize: 12, fontWeight: 600, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
                👁 Preview mode — approve/reject buttons are disabled
              </div>
              {!variations.length ? (
                <div className="portal-notice"><div style={{ fontSize: 36, marginBottom: 12 }}>📝</div><p>No variations on file yet.</p></div>
              ) : (
                <>
                  {pending.length > 0 && <section style={{ marginBottom: 24 }}><div style={{ background: '#fff8ee', border: '1px solid #f5c77a', borderRadius: 8, padding: '10px 14px', marginBottom: 12, fontWeight: 700, fontSize: 13, color: '#856a00' }}>⏳ {pending.length} awaiting approval</div>{pending.map(v => <VarCard key={v.id} v={v} />)}</section>}
                  {approved.length > 0 && <section style={{ marginBottom: 24 }}><div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.7px', color: 'var(--muted)', marginBottom: 8 }}>Approved</div>{approved.map(v => <VarCard key={v.id} v={v} />)}</section>}
                  {other.length > 0 && <section style={{ marginBottom: 24 }}><div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.7px', color: 'var(--muted)', marginBottom: 8 }}>Other</div>{other.map(v => <VarCard key={v.id} v={v} />)}</section>}
                </>
              )}
            </>
          )
        })()}

        {/* ══════════════════════════════════════════════
            INVOICES TAB
        ══════════════════════════════════════════════ */}
        {activeTab === 'invoices' && (
          <>
            <div className="portal-page-hd">
              <h1>Your Invoices</h1>
              <p>{invoices.length} invoice{invoices.length !== 1 ? 's' : ''} on file</p>
            </div>

            {(invoices.length > 0 || payments.length > 0) && (
              <div className="portal-stats" style={{ marginBottom: 24 }}>
                <div className="portal-stat">
                  <div className="portal-stat-num">
                    {fmt(invoices.filter(i => i.status === 'paid').reduce((s, i) => s + i.total, 0) + payments.reduce((s, p) => s + p.amount, 0))}
                  </div>
                  <div className="portal-stat-label">Total Paid</div>
                </div>
                <div className="portal-stat">
                  <div className="portal-stat-num">
                    {fmt(invoices.filter(i => i.status === 'sent' || i.status === 'overdue').reduce((s, i) => s + i.total, 0))}
                  </div>
                  <div className="portal-stat-label">Outstanding</div>
                </div>
              </div>
            )}

            {!invoices.length ? (
              <div className="portal-notice">
                <div style={{ fontSize: 36, marginBottom: 12 }}>🧾</div>
                <p>No invoices on file yet.</p>
              </div>
            ) : (
              invoices.map(inv => (
                <div key={inv.id} className="portal-card" style={{ borderLeft: `3px solid ${INV_STATUS_COLOR[inv.status] || '#aaa'}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                    <div>
                      <div style={{ fontFamily: 'DM Mono, monospace', fontSize: 11, color: 'var(--muted)', marginBottom: 2 }}>{inv.ref}</div>
                      <div style={{ fontWeight: 700, fontSize: 20, fontFamily: 'DM Mono, monospace' }}>{fmt(inv.total)}</div>
                      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                        Issued {inv.issueDate ? new Date(inv.issueDate).toLocaleDateString('en-GB') : '—'}
                        {' · '}
                        Due {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString('en-GB') : '—'}
                      </div>
                    </div>
                    <span className="portal-badge" style={{ background: INV_STATUS_COLOR[inv.status] || '#aaa' }}>
                      {INV_STATUS_LABEL[inv.status] || inv.status}
                    </span>
                  </div>
                </div>
              ))
            )}

            {/* Payments received (cash / cheque / bank transfer) */}
            {payments.length > 0 && (
              <div style={{ marginTop: 28 }}>
                <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 4px' }}>Payments Received</h2>
                <p style={{ fontSize: 13, color: 'var(--muted)', margin: '0 0 14px' }}>
                  {payments.length} payment{payments.length !== 1 ? 's' : ''} · {fmt(payments.reduce((s, p) => s + p.amount, 0))} total
                </p>
                {payments.map(p => (
                  <div key={p.id} className="portal-card" style={{ borderLeft: '3px solid #7ab533', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 18, fontFamily: 'DM Mono, monospace' }}>{fmt(p.amount)}</div>
                      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                        {PAYMENT_METHOD_LABEL[p.method] || p.method}
                        {p.paymentDate ? ` · ${new Date(p.paymentDate).toLocaleDateString('en-GB')}` : ''}
                      </div>
                      {p.notes && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{p.notes}</div>}
                    </div>
                    <span className="portal-badge" style={{ background: '#7ab533' }}>✓ Received</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ══════════════════════════════════════════════
            BUILD PLAN TAB
        ══════════════════════════════════════════════ */}
        {activeTab === 'contracts' && (
          <>
            <div style={{ background: '#1e2022', color: '#f0c040', borderRadius: 8, padding: '10px 16px', fontSize: 12, fontWeight: 600, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
              👁 Preview mode — signing is switched off
            </div>
            <PortalContractsView
              contracts={previewContracts}
              jobs={jobs}
              renderFiles={jobId => <PortalFileList files={filesByJob[jobId] || []} />}
              preview
            />
          </>
        )}

        {activeTab === 'selections' && (
          <>
            <div style={{ background: '#1e2022', color: '#f0c040', borderRadius: 8, padding: '10px 16px', fontSize: 12, fontWeight: 600, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
              👁 Preview mode — adding and changing items is switched off
            </div>
            <PortalSelectionsView
              items={previewSelections.filter(s => !selJobId || s.jobId === selJobId)} jobs={jobs.map(j => ({ id: j.id, title: j.client, type: j.type, address: j.address }))} jobId={selJobId} onJobChange={setSelJobId}
              missing={selectionsMissing} today={new Date().toISOString().slice(0, 10)} companyName={settings?.name} preview
            />
          </>
        )}

        {activeTab === 'payment-plan' && (
          <>
            <div style={{ background: '#1e2022', color: '#f0c040', borderRadius: 8, padding: '10px 16px', fontSize: 12, fontWeight: 600, marginBottom: 20 }}>
              👁 Preview mode — this is what the client sees. A plan only shows here when it is switched on for the customer in the quote's Payment plan.
            </div>
            <PortalPaymentPlansView quotes={quotes.map(q => ({ id: q.id, ref: q.ref, status: q.status, jobType: q.jobType, title: q.title, paymentPlan: q.paymentPlan }))} />
          </>
        )}

        {activeTab === 'files' && (
          <>
            <div style={{ background: '#1e2022', color: '#f0c040', borderRadius: 8, padding: '10px 16px', fontSize: 12, fontWeight: 600, marginBottom: 20 }}>
              👁 Preview mode — this is what the client sees. Tick or untick "Client can see" on a job's Files or a quote's Attachments to change it.
            </div>
            <PortalFilesView groups={fileGroups} companyName={settings?.name} />
          </>
        )}

        {activeTab === 'sent' && (
          <>
            <div style={{ background: '#1e2022', color: '#f0c040', borderRadius: 8, padding: '10px 16px', fontSize: 12, fontWeight: 600, marginBottom: 20 }}>
              👁 Preview mode — this is what the client sees. Tick or untick "In their portal" on each record to change it.
            </div>
            <PortalSentView items={previewSent} companyName={settings?.name} />
          </>
        )}

        {activeTab === 'build-plan' && (
          <>
            <div className="portal-page-hd">
              <h1>Work Schedule</h1>
              <p>{jobs.length} project{jobs.length !== 1 ? 's' : ''}</p>
            </div>
            <div style={{ background: '#1e2022', color: '#f0c040', borderRadius: 8, padding: '10px 16px', fontSize: 12, fontWeight: 600, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
              👁 Preview mode
            </div>
            {!jobs.length ? (
              <div className="portal-notice">
                <div style={{ fontSize: 36, marginBottom: 12 }}>📅</div>
                <p>No programme on file yet.</p>
              </div>
            ) : (
              jobs.map(j => (
                <div key={j.id} style={{ marginBottom: 32 }}>
                  <div style={{ marginBottom: 12 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 2px' }}>{j.type || 'Building Works'}</h3>
                    {j.address && <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>{j.address}</p>}
                  </div>
                  <PortalBuildPlan job={j as unknown as Job} ganttState={j.ganttState} />
                </div>
              ))
            )}
          </>
        )}

      </main>

      {/* ── Quote details modal ────────────────────────────────── */}
      {selectedQuote && (
        <PortalQuoteDetailsModal
          quote={selectedQuote as unknown as Quote}
          settings={{ ...(settings || { name: '', tagline: '', email: '', phone: '', address: '', logo: '' }), terms: ownSettings.terms, extra: ownSettings.extra }}
          onClose={() => setSelectedQuoteId(null)}
          isPreview={true}
          quoteView={clientSettings.quoteView}
          clientSettings={clientSettings}
        />
      )}

      {/* ── Floating admin chip — small, stays out of the way ── */}
      <div style={{
        position: 'fixed', bottom: 20, right: 20, zIndex: 9999,
        background: '#1e2022', color: '#fff', borderRadius: 24,
        padding: '8px 14px', display: 'flex', alignItems: 'center', gap: 10,
        boxShadow: '0 4px 16px rgba(0,0,0,0.3)', fontSize: 12,
      }}>
        <span style={{ color: '#f0c040', fontWeight: 700 }}>👁 Preview</span>
        <span style={{ color: 'rgba(255,255,255,0.65)' }}>as <strong style={{ color: '#fff' }}>{clientName}</strong></span>
        <button
          onClick={() => router.back()}
          style={{
            background: 'rgba(255,255,255,0.12)', border: 'none', borderRadius: 12,
            color: '#fff', fontSize: 11, padding: '3px 10px', cursor: 'pointer',
            fontFamily: 'inherit', fontWeight: 600,
          }}
        >
          ← Exit
        </button>
      </div>

    </div>
  )
}

export default function PortalPreviewPage() {
  return (
    <Suspense fallback={<div style={{ padding: 40, color: 'var(--muted)' }}>Loading…</div>}>
      <PortalPreviewInner />
    </Suspense>
  )
}
