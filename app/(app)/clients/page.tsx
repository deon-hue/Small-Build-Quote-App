'use client'

import { useState, useEffect, useMemo, Suspense } from 'react'
import NumInput from '@/components/NumInput'
import { useApp } from '@/contexts/AppContext'
import { createClient } from '@/lib/supabase/client'
import { fmt, quoteTotal, STAGE_COLOR, STAGE_LABEL, Q_BADGE, Q_LABEL, jobDisplayTitle, quoteDisplayTitle, jobProgress } from '@/lib/utils'
import type { Client, PortalStatus, ClientPortalSettings } from '@/lib/types'
import { DEFAULT_CLIENT_PORTAL_SETTINGS, PAYMENT_TERMS_OPTIONS } from '@/lib/types'
import { QUOTE_VIEW_CHOICES } from '@/lib/client-quote-view'
import { useRouter } from 'next/navigation'
import QuotePreviewModal from '@/components/QuotePreviewModal'
import type { Quote } from '@/lib/types'
import { useDraggableModal } from '@/components/useDraggableModal'
import ModalResizeHandle from '@/components/ModalResizeHandle'
import ModalMaximizeButton from '@/components/ModalMaximizeButton'
import DeleteContactsDialog, { type DeleteTarget } from '@/components/DeleteContactsDialog'
import ClientFilesSection from '@/components/ClientFilesSection'
import SentHistory from '@/components/SentHistory'
import { addDays, todayUk, findSamePerson, leadStatusOf, LEAD_STATUS_LABEL } from '@/lib/leads'
import { createSentStore } from '@/lib/sent-items-store'
import { quotesForClient, jobsForClient } from '@/lib/client-match'
import { contactStage, STAGE_LABEL as CONTACT_STAGE_LABEL, type ContactStage, type LeadLike } from '@/lib/contacts-from-leads'
import TidyUpContactsDialog from '@/components/TidyUpContactsDialog'
import LinkRecordsDialog from '@/components/LinkRecordsDialog'
import { buildUsageIndex, usageOf, type UsageIndex } from '@/lib/contact-usage'
import { escapeLike } from '@/lib/email-match'
import { snippet } from '@/lib/note-attention'
import { downloadSubInvoice, isInvoiceDay } from '@/lib/sub-invoice-client'

const BLANK_FORM = { name: '', first: '', last: '', email: '', phone: '', address: '', postcode: '', notes: '', accountNumber: '', paymentTerms: 'Payment on receipt', clientType: 'client' as 'client' | 'supplier' | 'subcontractor' }

// ── Portal status helpers ───────────────────────────────────
const STATUS_LABEL: Record<PortalStatus, string> = {
  no_email:    'No email',
  not_invited: 'Not invited',
  invited:     'Invite sent',
  active:      'Portal active',
}
const STATUS_COLOR: Record<PortalStatus, string> = {
  no_email:    '#aaa',
  not_invited: '#aaa',
  invited:     '#e67e22',
  active:      '#27ae60',
}
function fmtDate(iso: string | null | undefined) {
  if (!iso) return ''
  try { return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) }
  catch { return '' }
}
function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return ''
  try { return new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) }
  catch { return '' }
}

function ClientsPageInner() {
  const { clients, quotes, jobs, settings, bills, invoices, addClient, updateClient, deleteClient, markPortalInvite, loading } = useApp()
  const supabase = createClient()
  const sentStore = useMemo(() => createSentStore(createClient()), [])
  const [makingLead, setMakingLead] = useState(false)

  /** Make a lead out of a contact (someone already in the contacts list who has no lead yet): the same lead row the Add a lead window makes, from their details, then open it on the Leads page. If they already have a lead it is opened instead, never a second one by accident. */
  async function makeLeadFrom(c: Client) {
    if (makingLead) return
    if (!c.phone.trim() && !c.email.trim()) { window.alert('Add a phone number or an email address to this contact first, so you can get back to them.'); return }
    setMakingLead(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { window.alert('You are not signed in: please refresh and try again.'); return }
      const { data: rows } = await supabase.from('quote_requests').select('id, client_name, client_email, client_phone, status').order('created_at', { ascending: false }).limit(500)
      const same = findSamePerson({ email: c.email, phone: c.phone }, ((rows ?? []) as { id: string; client_name: string; client_email: string; client_phone: string; status: string }[]).map(l => ({ ...l, email: l.client_email, phone: l.client_phone })))
      if (same) {
        if (window.confirm(`There is already a lead for ${same.client_name} (${LEAD_STATUS_LABEL[leadStatusOf(same.status)]}). Open it?`)) { setSelected(null); router.push('/quote-requests?lead=' + same.id) }
        return
      }
      const { data, error } = await supabase.from('quote_requests').insert({
        user_id: user.id, client_name: c.name.trim(), client_phone: c.phone.trim(), client_email: c.email.trim().toLowerCase(), project_address: (c.address || '').trim(),
        project_type: '', scope_text: '', source: 'My contacts', status: 'pending', chase_on: addDays(todayUk(), 1),
      }).select('id').single()
      if (error || !data) { window.alert(/column|schema cache|policy|row-level/i.test(error?.message || '') ? 'That could not be saved. If this is the first time you are using Leads, the database update (supabase/leads.sql) still needs to be run.' : 'The lead could not be made: ' + (error?.message || 'try again')); return }
      setSelected(null)
      router.push('/quote-requests?lead=' + (data as { id: string }).id)
    } finally { setMakingLead(false) }
  }
  const [selected, setSelected] = useState<Client | null>(null)
  const [previewQuote, setPreviewQuote] = useState<Quote | null>(null)
  const [inviteClient, setInviteClient] = useState<Client | null>(null)
  const [inviteSent, setInviteSent] = useState(false)
  const [inviteSending, setInviteSending] = useState(false)
  const [inviteError, setInviteError] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [appLinkSentId, setAppLinkSentId] = useState<string | null>(null)
  const [appLinkSendingId, setAppLinkSendingId] = useState<string | null>(null)
  const [appLinkError, setAppLinkError] = useState('')
  const [subInviteSentId, setSubInviteSentId] = useState<string | null>(null)
  const [subInviteSendingId, setSubInviteSendingId] = useState<string | null>(null)
  const [subInviteErrors, setSubInviteErrors] = useState<Record<string, string>>({})
  const [showForm, setShowForm] = useState(false)
  const [editingClient, setEditingClient] = useState<Client | null>(null)
  const [form, setForm] = useState(BLANK_FORM)
  const [formPortalSettings, setFormPortalSettings] = useState<ClientPortalSettings>(DEFAULT_CLIENT_PORTAL_SETTINGS)
  const [saving, setSaving] = useState(false)
  const router = useRouter()
  const [filter, setFilter] = useState<'all' | 'client' | 'supplier' | 'subcontractor'>('all')
  const [search, setSearch] = useState('') // phone/tablet only: the search box is hidden on desktop by CSS
  // where each client has got to (Lead, Quoted, Client, Lost), from their leads, quotes and jobs
  const [stage, setStage] = useState<ContactStage | 'any'>('any')
  const [leadRows, setLeadRows] = useState<LeadLike[]>([])
  useEffect(() => {
    let live = true
    createClient().from('quote_requests').select('client_name, client_email, client_phone, status').order('created_at', { ascending: false }).limit(1000)
      .then(({ data }) => { if (live && data) setLeadRows(data as LeadLike[]) })
    return () => { live = false }
  }, [])
  const BLANK_SUB_RATES = { subHourlyRate: '', subDayRate: '', subHalfDayRate: '', cisRegistered: false, cisPercentage: '', subPaymentType: 'invoice', isPaye: false, paidViaPayroll: false }
  const [formSubRates, setFormSubRates] = useState(BLANK_SUB_RATES)
  const detailModal = useDraggableModal()
  const formModal = useDraggableModal()
  const inviteModal = useDraggableModal()

  interface ActivityLog { id: string; event_type: string; details: string | null; created_at: string }
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([])
  const [activityLoading, setActivityLoading] = useState(false)

  useEffect(() => {
    if (!selected?.email) { setActivityLogs([]); return }
    setActivityLoading(true)
    supabase
      .from('portal_activity_logs')
      .select('id, event_type, details, created_at')
      .ilike('client_email', selected.email)
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data }) => { setActivityLogs((data ?? []) as ActivityLog[]); setActivityLoading(false) })
  }, [selected?.email])

  // ── Subcontractor history ────────────────────────────────────
  interface SubTimeLog {
    id: string; contact_id: string; job_id: string | null; entry_date: string; week_start: string
    rate_type: string; rate_amount: number; amount: number; notes: string; status: string
    entry_type: string; xero_bill_id?: string | null
  }
  interface SubContract {
    id: string; description: string; type: string; quoted_amount: number | null
    rate_type: string | null; rate_amount: number | null; status: string; job_id: string | null
    created_at: string
    stages: { id: string; description: string; amount: number; paid_date: string | null }[]
  }
  const [subTimeLogs, setSubTimeLogs] = useState<SubTimeLog[]>([])
  const [subContracts, setSubContracts] = useState<SubContract[]>([])
  const [subHistoryLoading, setSubHistoryLoading] = useState(false)
  const [subInvoiceBusy, setSubInvoiceBusy] = useState<string | null>(null)
  const [subHistoryTab, setSubHistoryTab] = useState<'logs' | 'bills' | 'quotes' | 'notes'>('logs')
  // a subcontractor's notes sent from their portal, and the timesheets of theirs waiting for review
  const [subNotes, setSubNotes] = useState<{ id: string; job_id: string; note: string; created_at: string }[]>([])
  const [subPending, setSubPending] = useState<{ id: string; entry_date: string; units: number; notes: string }[]>([])
  // a supplier's costs recorded against jobs (matched by name), and which tab is open
  const [supCosts, setSupCosts] = useState<{ id: string; job_id: string | null; doc_date: string | null; description: string | null; gross_amount: number; payment_status: string | null }[]>([])
  const [supTab, setSupTab] = useState<'bills' | 'costs'>('bills')

  useEffect(() => {
    if (selected?.clientType === 'supplier') {
      setSupCosts([]); setSupTab('bills')
      supabase.from('job_costs').select('id, job_id, doc_date, description, gross_amount, payment_status').ilike('supplier', escapeLike(selected.name))
        .order('doc_date', { ascending: false }).limit(100)
        .then(({ data }) => setSupCosts((data ?? []) as typeof supCosts))
    }
    if (!selected || selected.clientType !== 'subcontractor') {
      setSubTimeLogs([]); setSubContracts([]); setSubNotes([]); setSubPending([]); return
    }
    setSubHistoryLoading(true)
    supabase.from('job_notes').select('id, job_id, note, created_at').eq('author_contact_id', selected.id).order('created_at', { ascending: false }).limit(30)
      .then(({ data }) => setSubNotes((data ?? []) as typeof subNotes))
    supabase.from('sub_time_entries').select('id, entry_date, units, notes').eq('contact_id', selected.id).eq('status', 'submitted').order('entry_date', { ascending: true })
      .then(({ data }) => setSubPending((data ?? []) as typeof subPending))
    Promise.all([
      supabase.from('sub_admin_time_logs')
        .select('id, contact_id, job_id, entry_date, week_start, rate_type, rate_amount, amount, notes, status, entry_type, xero_bill_id')
        .eq('contact_id', selected.id)
        .order('entry_date', { ascending: false })
        .limit(100),
      supabase.from('sub_contracts')
        .select('id, description, type, quoted_amount, rate_type, rate_amount, status, job_id, created_at, sub_payment_stages(id, description, amount, paid_date)')
        .eq('contact_id', selected.id)
        .order('created_at', { ascending: false }),
    ]).then(([logsRes, contractsRes]) => {
      setSubTimeLogs((logsRes.data ?? []) as SubTimeLog[])
      const raw = (contractsRes.data ?? []) as (Omit<SubContract, 'stages'> & { sub_payment_stages: SubContract['stages'] })[]
      setSubContracts(raw.map(c => ({ ...c, stages: c.sub_payment_stages ?? [] })))
      setSubHistoryLoading(false)
    })
  }, [selected?.id, selected?.clientType])

  const subBills = bills.filter(b => b.supplierId === selected?.id)
  const billAmount = (b: { lineItems: { amount?: number }[]; subtotal?: number }) => b.lineItems.reduce((a, li) => a + (li.amount || 0), 0) || Number(b.subtotal) || 0
  // a subcontractor: what is owed to them and what has been paid (weekly timesheet days plus fixed-price stages)
  const subOwed = subTimeLogs.filter(l => l.status !== 'paid').reduce((a, l) => a + Number(l.amount), 0)
    + subContracts.filter(c => c.status !== 'cancelled').reduce((a, c) => a + c.stages.filter(st => !st.paid_date).reduce((b, st) => b + Number(st.amount), 0), 0)
  const subPaid = subTimeLogs.filter(l => l.status === 'paid').reduce((a, l) => a + Number(l.amount), 0)
    + subContracts.reduce((a, c) => a + c.stages.filter(st => st.paid_date).reduce((b, st) => b + Number(st.amount), 0), 0)
  // a supplier: spend this year, what is still unpaid, how many bills
  const thisYear = String(new Date().getFullYear())
  const supSpent = subBills.filter(b => (b.billDate || '').startsWith(thisYear)).reduce((a, b) => a + billAmount(b), 0)
  const supUnpaid = subBills.filter(b => b.status !== 'paid').reduce((a, b) => a + billAmount(b), 0)

  const portalBase = (typeof window !== 'undefined' ? window.location.origin : '') + '/portal/login'

  // URL for sending to the client (magic-link target / copy link)
  function portalUrl(c: Client) {
    // a subcontractor signs in to their own portal, never the client one
    const base = c.clientType === 'subcontractor' ? portalBase.replace('/portal/login', '/sub-portal/login') : portalBase
    return c.email ? `${base}?email=${encodeURIComponent(c.email)}` : base
  }

  function toIntlDigits(phone: string): string {
    const d = phone.replace(/\D/g, '')
    if (d.startsWith('07') || d.startsWith('01') || d.startsWith('02')) return '44' + d.slice(1)
    if (d.startsWith('00')) return d.slice(2)
    return d
  }

  function smsHref(c: Client): string {
    const num = toIntlDigits(c.phone || '')
    const url = portalUrl(c)
    const firstName = (c.name || '').split(' ')[0] || c.name
    const company = settings.name || 'Your contractor'
    const body = c.clientType === 'subcontractor'
      ? `Hi ${firstName}, ${company} has set up your subcontractor portal where you can see the days you are booked on site, send in timesheets and check your payments.\n\nOpen it here: ${url}\n\nTo install as an app:\niPhone: Tap Share → "Add to Home Screen"\nAndroid: Tap ⋮ → "Add to Home Screen"`
      : `Hi ${firstName}, ${company} has set up your project portal where you can view your quotes, approve change orders and check invoices — all in one place.\n\nOpen it here: ${url}\n\nTo install as an app:\niPhone: Tap Share → "Add to Home Screen"\nAndroid: Tap ⋮ → "Add to Home Screen"`
    return `sms:+${num}?body=${encodeURIComponent(body)}`
  }

  function waHref(c: Client): string {
    const num = toIntlDigits(c.phone || '')
    const url = portalUrl(c)
    const firstName = (c.name || '').split(' ')[0] || c.name
    const company = settings.name || 'Your contractor'
    const body = c.clientType === 'subcontractor'
      ? `Hi ${firstName} 👋\n\n${company} has set up your subcontractor portal — a private space where you can:\n• See the days you are booked on site\n• Send in your timesheets\n• Check your payments\n\nOpen your portal here:\n${url}\n\nTo install it as an app on your phone:\n*iPhone*: Tap Share ↑ → "Add to Home Screen"\n*Android*: Tap ⋮ menu → "Add to Home Screen"`
      : `Hi ${firstName} 👋\n\n${company} has set up your project portal — a private space where you can:\n• View your project quotes\n• Approve or reject change orders\n• Check and track your invoices\n• Follow your build progress\n\nOpen your portal here:\n${url}\n\nTo install it as an app on your phone:\n*iPhone*: Tap Share ↑ → "Add to Home Screen"\n*Android*: Tap ⋮ menu → "Add to Home Screen"`
    return `https://wa.me/${num}?text=${encodeURIComponent(body)}`
  }

  function adminPreviewUrl(c: Client) {
    if (c.clientType === 'subcontractor') return `/sub-portal-preview?contactId=${encodeURIComponent(c.id)}`
    return `/portal-preview?clientId=${encodeURIComponent(c.id)}`
  }

  function openNew() {
    setEditingClient(null)
    setForm({ ...BLANK_FORM, clientType: filter === 'all' ? 'client' : filter })
    setFormPortalSettings(DEFAULT_CLIENT_PORTAL_SETTINGS)
    setFormSubRates(BLANK_SUB_RATES)
    setShowForm(true)
  }

  function openEdit(c: Client) {
    setEditingClient(c)
    setForm({ name: c.name, first: c.first, last: c.last, email: c.email, phone: c.phone, address: c.address, postcode: c.postcode || '', notes: c.notes, accountNumber: c.accountNumber || '', paymentTerms: c.paymentTerms || 'Payment on receipt', clientType: c.clientType || 'client' })
    setFormPortalSettings({ ...DEFAULT_CLIENT_PORTAL_SETTINGS, ...(c.portalSettings || {}) })
    setFormSubRates({
      subHourlyRate: c.subHourlyRate?.toString() ?? '',
      subDayRate: c.subDayRate?.toString() ?? '',
      subHalfDayRate: c.subHalfDayRate?.toString() ?? '',
      cisRegistered: c.cisRegistered ?? false,
      cisPercentage: c.cisPercentage?.toString() ?? '',
      subPaymentType: c.subPaymentType || 'invoice',
      isPaye: c.isPaye ?? false,
      // never set means a Direct Labour worker has always been treated as on payroll
      paidViaPayroll: c.isPaye ? c.paidViaPayroll !== false : false,
    })
    setSelected(null)
    setShowForm(true)
  }

  async function handleSave() {
    if (!form.name.trim()) return
    setSaving(true)
    try {
      const subRateFields = form.clientType === 'subcontractor' ? {
        subHourlyRate: formSubRates.subHourlyRate ? Number(formSubRates.subHourlyRate) : null,
        subDayRate: formSubRates.subDayRate ? Number(formSubRates.subDayRate) : null,
        subHalfDayRate: formSubRates.subHalfDayRate ? Number(formSubRates.subHalfDayRate) : null,
        cisRegistered: formSubRates.cisRegistered,
        cisPercentage: formSubRates.cisPercentage ? Number(formSubRates.cisPercentage) : null,
        subPaymentType: formSubRates.subPaymentType,
        isPaye: formSubRates.isPaye,
        paidViaPayroll: formSubRates.isPaye && formSubRates.paidViaPayroll,
      } : {}
      if (editingClient) {
        await updateClient({ ...editingClient, ...form, portalSettings: formPortalSettings, ...subRateFields })
      } else {
        await addClient({ ...form, addedFrom: 'manual', portalSettings: formPortalSettings,
          portalInvitedAt: null, portalStatus: 'not_invited', portalLastLogin: null, ...subRateFields })
      }
      setShowForm(false)
    } finally {
      setSaving(false)
    }
  }

  function openInvite(c: Client) {
    setInviteClient(c)
    setInviteSent(false)
    setInviteError('')
    setCopiedId(null)
  }

  async function sendMagicLinkInvite(c: Client) {
    if (!c.email) return
    setInviteSending(true)
    setInviteError('')
    try {
      // Our own branded invite (one-click sign-in button + what the portal is for + how to add
      // it to a home screen), rather than Supabase's generic magic-link email.
      const res = await fetch('/api/portal/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: c.name, clientEmail: c.email, clientPhone: c.phone || undefined,
          companyName: settings.name, companyPhone: settings.phone, companyEmail: settings.email,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setInviteError(data?.error || `Invite failed (${res.status})`); return }
      await markPortalInvite(c.id)
      setInviteSent(true)
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Could not send the invite. Please try again.')
    } finally {
      setInviteSending(false)
    }
  }

  async function copyInviteLink(c: Client) {
    await navigator.clipboard.writeText(portalUrl(c))
    setCopiedId(c.id)
    setTimeout(() => setCopiedId(null), 3000)
  }

  async function sendSubPortalInvite(c: Client) {
    if (!c.email || subInviteSendingId) return
    setSubInviteSendingId(c.id)
    setSubInviteErrors(prev => { const n = { ...prev }; delete n[c.id]; return n })
    try {
      // Our own branded invite (the builder's name, what the portal is for, a one-click sign-in button) rather than Supabase's generic email.
      const res = await fetch('/api/portal/invite-sub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: c.name, email: c.email, companyName: settings.name, companyPhone: settings.phone, companyEmail: settings.email }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSubInviteErrors(prev => ({ ...prev, [c.id]: data?.error || `Failed to send invite (${res.status})` }))
        return
      }
      setSubInviteSentId(c.id)
      setTimeout(() => setSubInviteSentId(null), 4000)
    } finally {
      setSubInviteSendingId(null)
    }
  }

  async function sendAppLink(c: Client) {
    if (!c.email || appLinkSendingId) return
    setAppLinkSendingId(c.id)
    setAppLinkError('')
    try {
      const res = await fetch('/api/portal/send-app-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientName: c.name, clientEmail: c.email, clientPhone: c.phone, companyName: settings.name, companyEmail: settings.email }),
      })
      if (res.ok) {
        setAppLinkSentId(c.id)
        setTimeout(() => setAppLinkSentId(null), 3000)
      } else {
        const data = await res.json().catch(() => ({}))
        setAppLinkError(data.error || 'Failed to send — check Resend is configured in Netlify environment variables')
      }
    } catch {
      setAppLinkError('Network error — could not send app link')
    } finally {
      setAppLinkSendingId(null)
    }
  }

  function getClientQuotes(c: Client) {
    return quotesForClient(c, quotes)
  }

  function getClientJobs(c: Client) {
    return jobsForClient(c, jobs, quotes)
  }

  // ── Deleting contacts, and tidying up ────────────────────────────────────
  // What each contact is used for is worked out when you start a delete or open Tidy up (a few quick looks at the database, read in full pages).
  const [deleteTargets, setDeleteTargets] = useState<DeleteTarget[] | null>(null)
  const [tidyOpen, setTidyOpen] = useState(false)
  const [linkOpen, setLinkOpen] = useState(false)
  const [tidyBusy, setTidyBusy] = useState(false)
  const [usageIx, setUsageIx] = useState<UsageIndex | null>(null)
  const [usageNotice, setUsageNotice] = useState('')
  const [xeroConnected, setXeroConnected] = useState(false)

  async function loadUsage(): Promise<UsageIndex> {
    let uncertain = ''
    const leadsOf = async () => {
      const { data, error } = await supabase.from('quote_requests').select('client_name, client_email, client_phone').limit(5000)
      if (error || !data) uncertain = uncertain || 'Part of the check (leads) could not be read, so a contact may be used somewhere that is not shown here. Check before deleting.'
      return (data ?? []) as { client_name: string; client_email: string; client_phone: string }[]
    }
    const all = async (table: string, col: string): Promise<(string | null)[]> => {
      const out: (string | null)[] = []
      for (let from = 0; from < 50000; from += 1000) {
        const { data, error } = await supabase.from(table).select(col).range(from, from + 999)
        if (error || !data) { uncertain = uncertain || 'Part of the check (' + table.replace(/_/g, ' ') + ') could not be read, so a contact may be used somewhere that is not shown here. Check before deleting.'; break }
        const rows = data as unknown as Record<string, string | null>[]
        out.push(...rows.map(r => r[col]))
        if (rows.length < 1000) break
      }
      return out
    }
    const [contracts, logs, entries, assigns, costs] = await Promise.all([
      all('sub_contracts', 'contact_id'), all('sub_admin_time_logs', 'contact_id'), all('sub_time_entries', 'contact_id'),
      all('task_assignments', 'assignee_id'), all('job_costs', 'supplier'),
    ])
    const usedLeads = await leadsOf()
    const ix = buildUsageIndex({
      quotes: quotes.map(q => ({ customerName: q.customer?.name, customerEmail: q.customer?.email, clientId: q.clientId })),
      leads: usedLeads.map(l => ({ name: l.client_name, email: l.client_email, phone: l.client_phone })),
      jobs: jobs.map(j => ({ client: j.client, clientId: j.clientId })),
      invoices: (invoices ?? []).map(i => ({ clientName: i.clientName })),
      bills: bills.map(b => ({ supplierId: b.supplierId })),
      subContractContactIds: contracts, subTimeLogContactIds: logs, subEntryContactIds: entries, assignmentContactIds: assigns, costSuppliers: costs,
    })
    setUsageIx(ix); setUsageNotice(uncertain)
    try { const s = await (await fetch('/api/xero/status')).json() as { connected?: boolean }; setXeroConnected(!!s.connected) } catch { setXeroConnected(false) }
    return ix
  }

  async function openTidy() {
    setTidyBusy(true)
    try { await loadUsage(); setTidyOpen(true) } finally { setTidyBusy(false) }
  }

  if (loading) return <div style={{ padding: 40, color: 'var(--muted)' }}>Loading…</div>

  const selQuotes = selected ? getClientQuotes(selected) : []
  const selJobs = selected ? getClientJobs(selected) : []
  const acceptedValue = selQuotes.filter(q => q.status === 'accepted').reduce((s, q) => s + quoteTotal(q), 0)

  const TYPE_LABEL: Record<string, string> = { client: 'Client', supplier: 'Supplier', subcontractor: 'Sub' }
  const TYPE_COLOR: Record<string, string> = { client: '#2563eb', supplier: '#7c3aed', subcontractor: '#b45309' }

  const term = search.trim().toLowerCase()
  const stageOf = new Map<string, ContactStage>(clients.filter(c => (c.clientType || 'client') === 'client').map(c => [c.id, contactStage(c, quotes, jobs, leadRows)]))
  const showStages = filter === 'all' || filter === 'client'
  const filtered = (filter === 'all' ? clients : clients.filter(c => (c.clientType || 'client') === filter))
    // lost leads are kept but hidden, unless you ask for them or search
    .filter(c => !showStages || (stage === 'any' ? stageOf.get(c.id) !== 'lost' || !!term : stageOf.get(c.id) === stage))
    .filter(c => !term || [c.name, c.email, c.phone].some(v => (v || '').toLowerCase().includes(term)))

  // the list in A to Z order, and a letter strip down its side to jump through a long list (touch or drag along it, as in a phone's contacts)
  const sortedContacts = [...filtered].sort((a, b) => a.name.localeCompare(b.name))
  const letterOf = (name: string) => { const ch = (name || '').trim().charAt(0).toUpperCase(); return /[A-Z]/.test(ch) ? ch : '#' }
  const firstOfLetter = new Map<string, string>()
  for (const c of sortedContacts) { const l = letterOf(c.name); if (!firstOfLetter.has(l)) firstOfLetter.set(l, c.id) }
  const letters = [...firstOfLetter.keys()]
  function jumpToLetter(letter: string) { const id = firstOfLetter.get(letter); const el = id ? document.getElementById('contact-' + id) : null; if (el) el.scrollIntoView({ block: 'start' }) }
  function pickLetter(e: React.PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    const i = Math.min(letters.length - 1, Math.max(0, Math.floor(((e.clientY - r.top - 4) / Math.max(1, r.height - 8)) * letters.length)))
    if (letters[i]) jumpToLetter(letters[i])
  }

  return (
    <>
      {/* Phone/tablet header, search and type chips (hidden on desktop by CSS) */}
      <div className="tp-head">
        <div>
          <div className="tp-kicker">Office</div>
          <h1 className="tp-title">Contacts</h1>
        </div>
        <button className="tp-btn" onClick={openNew}>+ New contact</button>
      </div>
      <input className="tp-search" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, email or phone" />
      <div className="tp-chips">
        {(['all', 'client', 'supplier', 'subcontractor'] as const).map(f => (
          <button key={f} className={`tp-chip${filter === f ? ' on' : ''}`} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : f === 'client' ? 'Clients' : f === 'supplier' ? 'Suppliers' : 'Subcontractors'}{' '}
            {f === 'all' ? clients.length : clients.filter(c => (c.clientType || 'client') === f).length}
          </button>
        ))}
      </div>

      <div className="tp-hide" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', gap: 6 }}>
          {(['all', 'client', 'supplier', 'subcontractor'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)} style={{
              padding: '5px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer',
              border: `1px solid ${filter === f ? 'var(--slate)' : 'var(--border)'}`,
              background: filter === f ? 'var(--slate)' : 'transparent',
              color: filter === f ? 'white' : 'var(--muted)',
            }}>
              {f === 'all' ? 'All' : f === 'client' ? 'Clients' : f === 'supplier' ? 'Suppliers' : 'Sub Contractors'}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-outline" onClick={() => setLinkOpen(true)} title="Link older quotes and jobs to their contact, and add contacts for older leads">🔗 Link records</button>
          <button className="btn btn-outline" onClick={openTidy} disabled={tidyBusy} title="Find contacts that are not used anywhere and remove them in one go">{tidyBusy ? 'Checking…' : '🧹 Tidy up contacts'}</button>
          <button className="btn btn-primary" onClick={openNew}>+ New Contact</button>
        </div>
      </div>

      {showStages && (
        <div data-testid="stage-chips" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: 'var(--muted)' }}>Stage:</span>
          {(['any', 'lead', 'quoted', 'client', 'lost'] as const).map(s => (
            <button key={s} type="button" aria-pressed={stage === s} onClick={() => setStage(s)} style={{
              padding: '4px 11px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer',
              border: `1px solid ${stage === s ? 'var(--slate)' : 'var(--border)'}`, background: stage === s ? 'var(--slate)' : 'transparent', color: stage === s ? 'white' : 'var(--muted)',
            }}>
              {s === 'any' ? 'Everyone' : `${CONTACT_STAGE_LABEL[s]} ${[...stageOf.values()].filter(v => v === s).length}`}
            </button>
          ))}
        </div>
      )}

      {appLinkError && (
        <div style={{ background: '#fff0f0', border: '1px solid #e88', borderRadius: 8, padding: '12px 16px', marginBottom: 12, fontSize: 13, color: '#c00', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>⚠️ App link not sent: {appLinkError}</span>
          <button onClick={() => setAppLinkError('')} style={{ background: 'none', border: 'none', color: '#c00', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}>✕</button>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
      <div className="card tp-plain" style={{ flex: 1, minWidth: 0 }}>
        <table className="tbl tbl-responsive tbl-cards">
          <thead>
            <tr>
              <th className="col-hide-mobile">Type</th>
              <th>Contact</th>
              <th>Email</th>
              <th className="col-hide-mobile">Phone</th>
              <th className="col-hide-mobile">Jobs</th>
              <th className="col-hide-mobile"></th>
            </tr>
          </thead>
          <tbody>
            {!filtered.length
              ? <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)', padding: 32 }}>{clients.length ? 'No contacts to show here.' : 'No contacts yet'}</td></tr>
              : sortedContacts.map(c => {
                  const ini = (c.name[0] || '').toUpperCase() + ((c.name.split(' ').pop() || '')[0] || '').toUpperCase()
                  const cJ = getClientJobs(c)
                  const cType = c.clientType || 'client'
                  const status = c.portalStatus || (c.email ? 'not_invited' : 'no_email')
                  return (
                    <tr key={c.id} id={'contact-' + c.id} className="contact-row">
                      <td className="col-hide-mobile">
                        {stageOf.get(c.id) ? <StageBadge stage={stageOf.get(c.id)!} /> : <span style={{
                          display: 'inline-block', padding: '2px 8px', borderRadius: 4,
                          fontSize: 10, fontWeight: 700,
                          background: (TYPE_COLOR[cType] || '#64748b') + '18',
                          color: TYPE_COLOR[cType] || '#64748b',
                          border: `1px solid ${(TYPE_COLOR[cType] || '#64748b')}33`,
                        }}>
                          {TYPE_LABEL[cType] || cType}
                        </span>}
                      </td>
                      <td onClick={() => setSelected(c)} style={{ cursor: 'pointer' }}>
                        <span style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--slate)', color: 'white', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 600, marginRight: 8, verticalAlign: 'middle', flexShrink: 0 }}>{ini}</span>
                        <strong>{c.name}</strong>
                      </td>
                      <td onClick={() => setSelected(c)} style={{ cursor: 'pointer', fontSize: 13, color: c.email ? 'var(--ink)' : 'var(--muted)' }}>
                        {c.email || '—'}
                      </td>
                      <td className="col-hide-mobile" onClick={() => setSelected(c)} style={{ cursor: 'pointer', fontSize: 13 }}>{c.phone || '—'}</td>
                      <td className="col-hide-mobile" onClick={() => setSelected(c)} style={{ cursor: 'pointer', fontSize: 13 }}>{cJ.length} job{cJ.length !== 1 ? 's' : ''}</td>
                      <td className="col-hide-mobile">
                        <div style={{ display: 'flex', gap: 5, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                          {cType === 'subcontractor' && c.email && (<div className="btn-mob-hide" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button
                                className={`btn-sm ${subInviteSentId === c.id ? 'btn-gold' : 'btn-outline'}`}
                                disabled={subInviteSendingId === c.id}
                                onClick={() => sendSubPortalInvite(c)}
                                title="Email a sign-in link to this subcontractor"
                              >
                                {subInviteSentId === c.id ? '✓ Sent' : subInviteSendingId === c.id ? '…' : '📧 Invite'}
                              </button>
                              <button
                                className={`btn-sm ${copiedId === c.id ? 'btn-gold' : 'btn-outline'}`}
                                onClick={async () => {
                                  const link = `${window.location.origin}/sub-portal/login?email=${encodeURIComponent(c.email)}`
                                  await navigator.clipboard.writeText(link)
                                  setCopiedId(c.id)
                                  setTimeout(() => setCopiedId(null), 3000)
                                }}
                                title="Copy the sub-portal login link — paste into WhatsApp or SMS"
                              >
                                {copiedId === c.id ? '✓ Copied' : '📋 Copy Link'}
                              </button>
                            </div>
                            {subInviteErrors[c.id] && (
                              <span style={{ fontSize: 10, color: '#dc2626', maxWidth: 220, textAlign: 'right', lineHeight: 1.3 }}>
                                ⚠ {subInviteErrors[c.id]} — use Copy Link instead
                              </span>
                            )}
                          </div>)}
                          {cType === 'client' && (<div className="btn-mob-hide">
                          {status === 'no_email' ? (
                            <button className="btn-sm btn-outline" disabled style={{ opacity: 0.4, cursor: 'not-allowed' }} title="Add an email address first">
                              📧 Invite
                            </button>
                          ) : status === 'not_invited' ? (
                            <button className="btn-sm btn-primary" onClick={() => openInvite(c)} title="Send portal invitation">
                              📧 Invite to Portal
                            </button>
                          ) : (
                            <button className="btn-sm btn-outline" onClick={() => openInvite(c)} title="Resend portal invitation">
                              🔄 Resend Invite
                            </button>
                          )}
                          {c.email && (
                            <button
                              className={`btn-sm ${appLinkSentId === c.id ? 'btn-gold' : 'btn-outline'}`}
                              title="Send app install instructions by email"
                              disabled={appLinkSendingId === c.id}
                              onClick={() => sendAppLink(c)}
                            >
                              {appLinkSentId === c.id ? '✓ App Link Sent' : appLinkSendingId === c.id ? '...' : '📲 App Link'}
                            </button>
                          )}
                          {c.phone && (
                            <>
                              <a className="btn-sm btn-outline" href={smsHref(c)} title="Send portal link via SMS">💬 SMS</a>
                              <a className="btn-sm btn-outline" href={waHref(c)} target="_blank" rel="noreferrer" title="Send portal link via WhatsApp">🟢 WhatsApp</a>
                            </>
                          )}
                          <button
                            className="btn-sm btn-sky"
                            title={`View everything in ${c.name}'s portal`}
                            onClick={() => router.push(adminPreviewUrl(c))}
                          >
                            👁 View Portal
                          </button>
                          </div>)}
                          <button className="btn-sm btn-outline" onClick={() => openEdit(c)}>Edit</button>
                        </div>
                      </td>
                    </tr>
                  )
                })
            }
          </tbody>
        </table>
      </div>
      {sortedContacts.length > 12 && letters.length > 1 && (
        <div
          role="navigation" aria-label="Jump to a letter" title="Press or drag along the letters to jump through the list"
          className="az-strip" style={{ position: 'sticky', flexShrink: 0, width: 24, padding: '6px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', background: 'var(--card, #fff)', border: '1px solid var(--border)', borderRadius: 12, touchAction: 'none', userSelect: 'none', cursor: 'pointer', maxHeight: 'calc(100vh - 110px)', overflow: 'hidden' }}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); pickLetter(e) }}
          onPointerMove={e => { if (e.buttons) pickLetter(e) }}
        >
          {letters.map(l => <div key={l} style={{ fontSize: 11, fontWeight: 700, lineHeight: '16px', color: 'var(--slate)' }}>{l}</div>)}
        </div>
      )}
      </div>

      {linkOpen && <LinkRecordsDialog onClose={() => setLinkOpen(false)} />}
      {tidyOpen && usageIx && (
        <TidyUpContactsDialog
          rows={clients.map(c => ({ c, usage: usageOf(usageIx, c) }))}
          notice={usageNotice}
          onClose={() => setTidyOpen(false)}
          onDelete={targets => setDeleteTargets(targets)}
        />
      )}
      {deleteTargets && (
        <DeleteContactsDialog
          targets={deleteTargets}
          xeroConnected={xeroConnected}
          onClose={() => setDeleteTargets(null)}
          onDone={ids => { if (selected && ids.includes(selected.id)) setSelected(null); setDeleteTargets(null) }}
        />
      )}

      {/* ── Client detail modal ────────────────────────────── */}
      {selected && (
        <div className="modal-overlay" onClick={e => detailModal.onOverlayClick(e, () => setSelected(null))}>
          <div ref={detailModal.boxRef} className="modal-box" style={{ width: 'min(760px,96vw)', ...detailModal.draggableStyle }}>
            <div className="modal-hd" onMouseDown={detailModal.onHeaderMouseDown} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
              {/* Top line: who this is, and the window buttons */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flexWrap: 'wrap' }}>
                  <div style={{ fontWeight: 700, fontSize: 18 }}>{selected.name}</div>
                  {selected.clientType === 'subcontractor' && <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 99, background: '#ecfccb', color: '#3f6212' }}>Subcontractor</span>}
                  {selected.clientType === 'supplier' && <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 99, background: '#fef3c7', color: '#92400e' }}>Supplier</span>}
                  {selected.clientType === 'client' && <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 99, background: '#e0f2fe', color: '#075985' }}>Client</span>}
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
                  <ModalMaximizeButton isMaximized={detailModal.isMaximized} onClick={detailModal.toggleMaximize} />
                  <button className="modal-close" onClick={() => setSelected(null)}>×</button>
                </div>
              </div>
              {/* Actions, in one tidy row: invite and view first, then message them, then edit (a quote only makes sense for a customer, so subcontractors don't get that button) */}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {selected.email && selected.clientType === 'subcontractor' && (
                  <button className={`btn-sm ${subInviteSentId === selected.id ? 'btn-gold' : 'btn-primary'}`} disabled={subInviteSendingId === selected.id} onClick={() => sendSubPortalInvite(selected)}
                    title="Email a sign-in link to the subcontractor portal">
                    {subInviteSentId === selected.id ? '✓ Invite Sent' : subInviteSendingId === selected.id ? 'Sending…' : '📧 Invite to Sub Portal'}
                  </button>
                )}
                {selected.email && selected.clientType === 'client' && (
                  <button className="btn-sm btn-primary" onClick={() => { openInvite(selected); setSelected(null) }}>
                    📧 Invite to Portal
                  </button>
                )}
                {selected.email && selected.clientType === 'client' && (
                  <button
                    className={`btn-sm ${appLinkSentId === selected.id ? 'btn-gold' : 'btn-outline'}`}
                    title="Send app install instructions by email"
                    disabled={appLinkSendingId === selected.id}
                    onClick={() => sendAppLink(selected)}
                  >
                    {appLinkSentId === selected.id ? '✓ App Link Sent' : '📲 App Link'}
                  </button>
                )}
                {selected.clientType !== 'supplier' && (
                  <button className="btn-sm btn-sky" onClick={() => { setSelected(null); router.push(adminPreviewUrl(selected)) }} title={`View everything in ${selected.name}'s portal`}>
                    👁 View Portal
                  </button>
                )}
                {selected.clientType !== 'supplier' && selected.phone && (
                  <a className="btn-sm btn-outline" href={smsHref(selected)} title="Send portal link via SMS">💬 SMS</a>
                )}
                {selected.clientType !== 'supplier' && selected.phone && (
                  <a className="btn-sm btn-outline" href={waHref(selected)} target="_blank" rel="noreferrer" title="Send portal link via WhatsApp">🟢 WhatsApp</a>
                )}
                {selected.clientType === 'supplier' && selected.phone && (
                  <a className="btn-sm btn-primary" href={'tel:' + selected.phone.replace(/\s+/g, '')} title="Call this supplier">📞 Call</a>
                )}
                {selected.clientType === 'supplier' && selected.email && (
                  <a className="btn-sm btn-outline" href={'mailto:' + selected.email} title="Email this supplier">✉ Email</a>
                )}
                <button className="btn-sm btn-outline" onClick={() => openEdit(selected)}>✎ Edit</button>
                {selected.clientType === 'client' && (
                  <button className="btn-sm btn-outline" title="Make a lead from this contact, so you can track the enquiry, book a site visit and chase it" disabled={makingLead} onClick={() => makeLeadFrom(selected)}>+ Lead</button>
                )}
                {selected.clientType === 'client' && (
                  <button className="btn-sm btn-gold" title="Start a new quote for this contact" onClick={() => {
                    sessionStorage.setItem('sbc_prefill_client', selected.id)
                    setSelected(null)
                    router.push('/new-quote')
                  }}>+ Quote</button>
                )}
              </div>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
              {/* Subcontractor: timesheets of theirs waiting for the builder's review */}
              {selected.clientType === 'subcontractor' && subPending.length > 0 && (
                <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderLeft: '4px solid #d97706', borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 13, color: '#92400e' }}>
                  <strong>{subPending.length} timesheet{subPending.length === 1 ? '' : 's'} waiting for your review</strong>
                  <div style={{ fontSize: 12, marginTop: 2 }}>
                    {subPending.slice(0, 4).map(e => fmtDate(e.entry_date) + ' · ' + e.units + 'h' + (e.notes ? ' · ' + e.notes : '')).join('  |  ')}
                    {subPending.length > 4 ? '  |  and ' + (subPending.length - 4) + ' more' : ''}
                  </div>
                  <button className="btn-sm btn-outline" style={{ marginTop: 8 }} onClick={() => { setSelected(null); router.push('/subcontractors') }}>Open Subcontractors to approve →</button>
                </div>
              )}
              {/* Portal status (clients and subcontractors; a supplier has no portal) */}
              {selected.clientType !== 'supplier' && (<>
              <div className="card" style={{ margin: '0 0 16px', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--muted)', marginBottom: 4 }}>Portal Status</div>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600,
                    padding: '3px 10px', borderRadius: 4,
                    background: STATUS_COLOR[selected.portalStatus || 'not_invited'] + '18',
                    color: STATUS_COLOR[selected.portalStatus || 'not_invited'],
                    border: `1px solid ${STATUS_COLOR[selected.portalStatus || 'not_invited']}44`,
                  }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: STATUS_COLOR[selected.portalStatus || 'not_invited'], display: 'inline-block' }} />
                    {STATUS_LABEL[selected.portalStatus || (selected.email ? 'not_invited' : 'no_email')]}
                  </span>
                  {selected.portalStatus === 'active' && selected.portalLastLogin && (
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>Last login: {fmtDateTime(selected.portalLastLogin)}</div>
                  )}
                  {selected.portalStatus === 'invited' && selected.portalInvitedAt && (
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>Invite sent: {fmtDateTime(selected.portalInvitedAt)}</div>
                  )}
                </div>
              </div>

              </>)}

              {/* Contact + Summary (what the second card shows depends on the type) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
                <div className="card" style={{ margin: 0 }}>
                  <div className="card-hd" style={{ fontSize: 11 }}>Contact</div>
                  <div style={{ padding: '12px 16px', fontSize: 13, lineHeight: 1.9 }}>
                    <div>{selected.email || '—'}</div>
                    <div>{selected.phone || '—'}</div>
                    <div style={{ color: 'var(--muted)', fontSize: 12 }}>{selected.address || '—'}{selected.postcode && !(selected.address || '').toUpperCase().replace(/\s/g, '').includes(selected.postcode.toUpperCase().replace(/\s/g, '')) ? `, ${selected.postcode}` : ''}</div>
                    {selected.clientType === 'supplier' && selected.paymentTerms && <div style={{ color: 'var(--muted)', fontSize: 12 }}>Payment terms: {selected.paymentTerms}</div>}
                    {selected.clientType !== 'client' && selected.accountNumber && <div style={{ color: 'var(--muted)', fontSize: 12 }}>Our account no.: <span className="mono">{selected.accountNumber}</span></div>}
                  </div>
                </div>
                {selected.clientType === 'client' && (
                <div className="card" style={{ margin: 0 }}>
                  <div className="card-hd" style={{ fontSize: 11 }}>Summary</div>
                  <div style={{ padding: '12px 16px', fontSize: 13, lineHeight: 2 }}>
                    <div><span style={{ color: 'var(--muted)' }}>Quotes:</span> {selQuotes.length}</div>
                    <div><span style={{ color: 'var(--muted)' }}>Jobs:</span> {selJobs.length}</div>
                    <div><span style={{ color: 'var(--muted)' }}>Accepted value:</span> <span className="mono">{fmt(acceptedValue)}</span></div>
                  </div>
                </div>
                )}
                {selected.clientType === 'subcontractor' && (
                <div className="card" style={{ margin: 0 }}>
                  <div className="card-hd" style={{ fontSize: 11 }}>Rates and pay</div>
                  <div style={{ padding: '12px 16px', fontSize: 13, lineHeight: 1.9 }}>
                    <div><span style={{ color: 'var(--muted)' }}>Day rate:</span> <span className="mono">{selected.subDayRate != null ? fmt(selected.subDayRate) : '—'}</span></div>
                    <div><span style={{ color: 'var(--muted)' }}>Half day:</span> <span className="mono">{selected.subHalfDayRate != null ? fmt(selected.subHalfDayRate) : '—'}</span></div>
                    <div><span style={{ color: 'var(--muted)' }}>Hourly:</span> <span className="mono">{selected.subHourlyRate != null ? fmt(selected.subHourlyRate) : '—'}</span></div>
                    <div style={{ color: 'var(--muted)', fontSize: 12 }}>
                      {selected.isPaye ? (selected.paidViaPayroll === false ? 'Direct labour (billed)' : 'Direct labour (PAYE payroll)') : 'Subcontractor'}{selected.subPaymentType ? ' · paid ' + selected.subPaymentType : ''}{selected.cisRegistered ? ' · CIS' + (selected.cisPercentage != null ? ' ' + selected.cisPercentage + '%' : '') : ''}
                    </div>
                  </div>
                </div>
                )}
                {selected.clientType === 'supplier' && (
                <div className="card" style={{ margin: 0 }}>
                  <div className="card-hd" style={{ fontSize: 11 }}>Spend</div>
                  <div style={{ padding: '12px 16px', fontSize: 13, lineHeight: 2 }}>
                    <div><span style={{ color: 'var(--muted)' }}>Spent this year:</span> <span className="mono">{fmt(supSpent)}</span></div>
                    <div><span style={{ color: 'var(--muted)' }}>Unpaid:</span> <span className="mono" style={{ color: supUnpaid > 0 ? '#b45309' : undefined }}>{fmt(supUnpaid)}</span></div>
                    <div><span style={{ color: 'var(--muted)' }}>Bills on file:</span> {subBills.length}</div>
                  </div>
                </div>
                )}
              </div>

              {selected.clientType === 'subcontractor' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
                  <div className="card" style={{ margin: 0, padding: '12px 16px' }}><div style={{ fontSize: 11, color: 'var(--muted)' }}>Owed to them</div><div className="mono" style={{ fontSize: 20, fontWeight: 700, color: subOwed > 0 ? '#b45309' : undefined }}>{fmt(subOwed)}</div></div>
                  <div className="card" style={{ margin: 0, padding: '12px 16px' }}><div style={{ fontSize: 11, color: 'var(--muted)' }}>Paid to date</div><div className="mono" style={{ fontSize: 20, fontWeight: 700 }}>{fmt(subPaid)}</div></div>
                </div>
              )}

              {/* Quotes and jobs: customers only */}
              {selected.clientType === 'client' && (<>
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 10 }}>Quotes</div>
                {!selQuotes.length
                  ? <div style={{ fontSize: 12, color: 'var(--muted)', padding: '16px 0' }}>No quotes yet.</div>
                  : selQuotes.map(q => (
                      <div key={q.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--muted)', minWidth: 70 }}>{q.ref || '—'}</span>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 500, fontSize: 13 }}>{quoteDisplayTitle(q)}</div>
                          <div style={{ fontSize: 11, color: 'var(--muted)' }}>{q.savedDate}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div className="serif" style={{ fontSize: 17 }}>{fmt(quoteTotal(q))}</div>
                          <span className={`badge ${Q_BADGE[q.status] || 'b-pending'}`}>{Q_LABEL[q.status] || q.status}</span>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn-sm btn-primary" onClick={() => {
                            sessionStorage.setItem('sbc_edit_quote', q.id)
                            setSelected(null)
                            router.push('/new-quote')
                          }}>✎ Edit</button>
                          <button className="btn-sm btn-outline" onClick={() => setPreviewQuote(q)}>View</button>
                        </div>
                      </div>
                    ))
                }
              </div>

              {/* Jobs */}
              <div>
                <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 10 }}>Jobs</div>
                {!selJobs.length
                  ? <div style={{ fontSize: 12, color: 'var(--muted)', padding: '16px 0' }}>No jobs yet.</div>
                  : selJobs.map(j => {
                      const prog = jobProgress(j)
                      const pct = prog.pct
                      const col = STAGE_COLOR[j.stage] || 'var(--muted)'
                      return (
                        <div key={j.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                          <div style={{ width: 8, height: 8, borderRadius: '50%', background: col, flexShrink: 0 }} />
                          <div style={{ flex: 1 }}>
                            <div style={{ fontWeight: 500, fontSize: 13 }}>{jobDisplayTitle(j)} — {j.address}</div>
                            <div style={{ fontSize: 11, color: 'var(--muted)' }}>{STAGE_LABEL[j.stage] || j.stage}{j.weeks ? (prog.started ? ` · Week ${prog.weekNo} of ${j.weeks}` : ` · ${j.weeks} weeks planned`) : ''}</div>
                            <div style={{ height: 3, background: 'var(--warm)', borderRadius: 2, marginTop: 4, maxWidth: 180, overflow: 'hidden' }}>
                              <div style={{ height: '100%', width: pct + '%', background: col, borderRadius: 2 }} />
                            </div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div className="serif" style={{ fontSize: 17 }}>{fmt(j.value)}</div>
                            <div style={{ fontSize: 10, color: 'var(--muted)' }}>{pct}% done</div>
                          </div>
                          <button className="btn-sm btn-outline" onClick={() => { setSelected(null); router.push('/jobs') }}>View in Jobs</button>
                        </div>
                      )
                    })
                }
              </div>

              {/* What has been sent to them (email and WhatsApp), kept here with its files, and shown in their portal */}
              <div style={{ marginTop: 20 }}>
                <SentHistory key={selected.id} store={sentStore} includeLeadsByEmail companyName={settings.name || 'Your builder'} target={{ leadId: null, clientId: selected.id, name: selected.name, email: selected.email, phone: selected.phone }} />
              </div>

              {/* Files: the customer's own files, and the files on their quotes and jobs, with downloads */}
              <div style={{ marginTop: 20 }}>
                <ClientFilesSection
                  client={{ id: selected.id, name: selected.name, first: selected.first, last: selected.last, email: selected.email, phone: selected.phone }}
                  quotes={selQuotes.filter(q => q.status !== 'deleted').map(q => ({ id: q.id, ref: q.ref, title: quoteDisplayTitle(q) }))}
                  jobs={selJobs.map(j => ({ id: j.id, title: jobDisplayTitle(j) + (j.address ? ' — ' + j.address : '') }))}
                />
              </div>

              </>)}

              {/* ── Subcontractor History ───────────────────────── */}
              {selected.clientType === 'subcontractor' && (
                <div style={{ marginTop: 20, marginBottom: 20 }}>
                  <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 10 }}>Subcontractor History</div>

                  {/* Tab bar */}
                  <div style={{ display: 'flex', gap: 0, marginBottom: 12, borderBottom: '2px solid var(--border)' }}>
                    {([
                      { key: 'logs',   label: `Weekly timesheets (${subTimeLogs.length})` },
                      { key: 'quotes', label: `Fixed-price work (${subContracts.length})` },
                      { key: 'notes',  label: `Notes sent (${subNotes.length})` },
                      { key: 'bills',  label: `Bills (${subBills.length})` },
                    ] as const).map(t => (
                      <button key={t.key} onClick={() => setSubHistoryTab(t.key)} style={{
                        padding: '6px 14px', fontSize: 12, fontWeight: 600, border: 'none', background: 'none', cursor: 'pointer',
                        color: subHistoryTab === t.key ? 'var(--slate)' : 'var(--muted)',
                        borderBottom: subHistoryTab === t.key ? '2px solid var(--slate)' : '2px solid transparent',
                        marginBottom: -2,
                      }}>{t.label}</button>
                    ))}
                  </div>

                  {subHistoryLoading ? (
                    <div style={{ fontSize: 12, color: 'var(--muted)', padding: '12px 0' }}>Loading…</div>
                  ) : subHistoryTab === 'logs' ? (
                    // ── Time Logs ──────────────────────────────────
                    !subTimeLogs.length ? (
                      <div style={{ fontSize: 12, color: 'var(--muted)', padding: '12px 0' }}>No time logs recorded yet.</div>
                    ) : (
                      <div>
                        {/* Group by week */}
                        {Object.entries(
                          subTimeLogs.reduce<Record<string, SubTimeLog[]>>((acc, log) => {
                            const wk = log.week_start || log.entry_date
                            ;(acc[wk] = acc[wk] || []).push(log)
                            return acc
                          }, {})
                        ).map(([wk, logs]) => {
                          const weekTotal = logs.reduce((s, l) => s + l.amount, 0)
                          const allPaid = logs.every(l => l.status === 'paid')
                          const allPending = logs.every(l => l.status === 'pending')
                          const weekDate = new Date(wk + 'T12:00:00')
                          const weekEnd = new Date(weekDate); weekEnd.setDate(weekEnd.getDate() + 6)
                          const fmtWk = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
                          return (
                            <div key={wk} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ flex: 1 }}>
                                  <div style={{ fontWeight: 600, fontSize: 13 }}>Week of {fmtWk(weekDate)} – {fmtWk(weekEnd)}</div>
                                  <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                                    {logs.length} day{logs.length !== 1 ? 's' : ''}{' · '}
                                    {logs.filter(l => l.status === 'paid').length} cash, {logs.filter(l => l.status !== 'paid').length} bill
                                  </div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  <div className="mono" style={{ fontSize: 15, fontWeight: 700 }}>{fmt(weekTotal)}</div>
                                  <span style={{
                                    fontSize: 10, padding: '1px 7px', borderRadius: 10, fontWeight: 600,
                                    background: allPaid ? '#dcfce7' : allPending ? '#fef3c7' : '#ede9fe',
                                    color: allPaid ? '#166534' : allPending ? '#92400e' : '#5b21b6',
                                  }}>
                                    {allPaid ? '✓ Cash paid' : allPending ? '⏳ Pending' : '↗ To bills'}
                                  </span>
                                  {selected && logs.some(isInvoiceDay) && (
                                    <div style={{ marginTop: 4 }}>
                                      <button
                                        className="btn btn-sm btn-outline"
                                        disabled={subInvoiceBusy === wk}
                                        title="Download the invoice for this week as a PDF (days paid in cash and days still pending are left off)"
                                        onClick={async () => {
                                          setSubInvoiceBusy(wk)
                                          const err = await downloadSubInvoice({ contactId: selected.id, logIds: logs.filter(isInvoiceDay).map(l => l.id) })
                                          setSubInvoiceBusy(null)
                                          if (err) alert(err)
                                        }}
                                      >{subInvoiceBusy === wk ? '…' : '🧾 Invoice'}</button>
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div style={{ marginTop: 6, paddingLeft: 8 }}>
                                {logs.map(l => {
                                  const jobLabel = jobs.find(j => j.id === l.job_id)
                                  return (
                                    <div key={l.id} style={{ display: 'flex', gap: 10, fontSize: 11, color: 'var(--muted)', padding: '2px 0' }}>
                                      <span style={{ minWidth: 72 }}>{fmtDate(l.entry_date)}</span>
                                      <span style={{ flex: 1 }}>{jobLabel ? (jobLabel.client || jobLabel.address) : '—'}</span>
                                      <span>{l.notes || '—'}</span>
                                      <span className="mono">{fmt(l.amount)}</span>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          )
                        })}
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: 13, fontWeight: 700 }}>
                          <span>Total logged</span>
                          <span className="mono">{fmt(subTimeLogs.reduce((s, l) => s + l.amount, 0))}</span>
                        </div>
                      </div>
                    )
                  ) : subHistoryTab === 'bills' ? (
                    // ── Bills ──────────────────────────────────────
                    !subBills.length ? (
                      <div style={{ fontSize: 12, color: 'var(--muted)', padding: '12px 0' }}>No bills recorded yet.</div>
                    ) : (
                      <div>
                        {subBills.map(b => (
                          <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                            <div style={{ flex: 1 }}>
                              <div style={{ fontWeight: 600, fontSize: 13 }}>{b.ref || 'Draft bill'}</div>
                              {b.notes && <div style={{ fontSize: 11, color: '#92400e', marginTop: 2 }}>⏳ {b.notes}</div>}
                              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{fmtDate(b.billDate)}</div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div className="mono" style={{ fontSize: 15, fontWeight: 700 }}>{fmt(b.lineItems.reduce((s, li) => s + (li.amount || 0), 0))}</div>
                              <span style={{
                                fontSize: 10, padding: '1px 7px', borderRadius: 10, fontWeight: 600,
                                background: b.status === 'paid' ? '#dcfce7' : b.status === 'approved' ? '#dbeafe' : '#f3f4f6',
                                color: b.status === 'paid' ? '#166534' : b.status === 'approved' ? '#1e40af' : '#374151',
                              }}>{b.status}</span>
                              {selected && b.description.startsWith('Week of ') && (
                                <div style={{ marginTop: 4 }}>
                                  <button
                                    className="btn btn-sm btn-outline"
                                    disabled={subInvoiceBusy === b.id}
                                    title="Download the subcontractor's own invoice that was made for this bill"
                                    onClick={async () => {
                                      setSubInvoiceBusy(b.id)
                                      const err = await downloadSubInvoice({ contactId: selected.id, billId: b.id })
                                      setSubInvoiceBusy(null)
                                      if (err) alert(err)
                                    }}
                                  >{subInvoiceBusy === b.id ? '…' : '🧾 Invoice'}</button>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: 13, fontWeight: 700 }}>
                          <span>Total billed</span>
                          <span className="mono">{fmt(subBills.reduce((s, b) => s + b.lineItems.reduce((ls, li) => ls + (li.amount || 0), 0), 0))}</span>
                        </div>
                      </div>
                    )
                  ) : subHistoryTab === 'notes' ? (
                    // ── Notes they have sent from their portal ───────
                    !subNotes.length ? (
                      <div style={{ fontSize: 12, color: 'var(--muted)', padding: '12px 0' }}>No notes sent from their portal yet.</div>
                    ) : (
                      <div>
                        {subNotes.map(n => {
                          const j = jobs.find(x => x.id === n.job_id)
                          return (
                            <div key={n.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12 }}>
                                <strong>{j ? jobDisplayTitle(j) + (j.address ? ' — ' + j.address : '') : 'A job'}</strong>
                                <span style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{fmtDate(n.created_at)}</span>
                              </div>
                              <div style={{ fontSize: 13, marginTop: 2 }}>{snippet(n.note, 140)}</div>
                            </div>
                          )
                        })}
                        <div style={{ fontSize: 11, color: 'var(--muted)', paddingTop: 8 }}>The full notes and photos are in each job's Activity Log (Jobs → Notes).</div>
                      </div>
                    )
                  ) : (
                    // ── Fixed Quotes ────────────────────────────────
                    !subContracts.length ? (
                      <div style={{ fontSize: 12, color: 'var(--muted)', padding: '12px 0' }}>No fixed quotes recorded yet.</div>
                    ) : (
                      <div>
                        {subContracts.map(c => {
                          const jobLabel = jobs.find(j => j.id === c.job_id)
                          const stagesPaid = c.stages.reduce((s, st) => s + (st.paid_date ? Number(st.amount) : 0), 0)
                          const stagesTotal = c.stages.reduce((s, st) => s + Number(st.amount), 0)
                          return (
                            <div key={c.id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                                <div style={{ flex: 1 }}>
                                  <div style={{ fontWeight: 600, fontSize: 13 }}>{c.description}</div>
                                  {jobLabel && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{jobLabel.client || jobLabel.address}</div>}
                                  <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{fmtDate(c.created_at)}</div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                  <div className="mono" style={{ fontSize: 15, fontWeight: 700 }}>{fmt(c.quoted_amount ?? 0)}</div>
                                  <span style={{
                                    fontSize: 10, padding: '1px 7px', borderRadius: 10, fontWeight: 600,
                                    background: c.status === 'completed' ? '#dcfce7' : c.status === 'cancelled' ? '#fee2e2' : '#f3f4f6',
                                    color: c.status === 'completed' ? '#166534' : c.status === 'cancelled' ? '#991b1b' : '#374151',
                                  }}>{c.status}</span>
                                </div>
                              </div>
                              {c.stages.length > 0 && (
                                <div style={{ marginTop: 8, paddingLeft: 8 }}>
                                  {c.stages.map(st => (
                                    <div key={st.id} style={{ display: 'flex', gap: 10, fontSize: 11, color: 'var(--muted)', padding: '3px 0' }}>
                                      <span style={{ flex: 1 }}>{st.description}</span>
                                      <span className="mono">{fmt(Number(st.amount))}</span>
                                      <span style={{ minWidth: 60, textAlign: 'right', color: st.paid_date ? '#166534' : '#92400e' }}>
                                        {st.paid_date ? `✓ ${fmtDate(st.paid_date)}` : '⏳ Unpaid'}
                                      </span>
                                    </div>
                                  ))}
                                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginTop: 4, paddingTop: 4, borderTop: '1px solid var(--border)' }}>
                                    <span>Paid {fmt(stagesPaid)} of {fmt(stagesTotal)}</span>
                                    <span style={{ color: stagesPaid >= stagesTotal ? '#166534' : '#92400e' }}>
                                      {stagesPaid >= stagesTotal ? '✓ Fully paid' : `${fmt(stagesTotal - stagesPaid)} outstanding`}
                                    </span>
                                  </div>
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )
                  )}
                </div>
              )}

              {/* ── Supplier history: their bills and the costs recorded against jobs ───────── */}
              {selected.clientType === 'supplier' && (
                <div style={{ marginTop: 20, marginBottom: 20 }}>
                  <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 10 }}>History</div>
                  <div style={{ display: 'flex', gap: 0, marginBottom: 12, borderBottom: '2px solid var(--border)' }}>
                    {([{ key: 'bills', label: 'Bills (' + subBills.length + ')' }, { key: 'costs', label: 'Costs by job (' + supCosts.length + ')' }] as const).map(t => (
                      <button key={t.key} onClick={() => setSupTab(t.key)} style={{
                        padding: '6px 14px', fontSize: 12, fontWeight: 600, border: 'none', background: 'none', cursor: 'pointer',
                        color: supTab === t.key ? 'var(--slate)' : 'var(--muted)',
                        borderBottom: supTab === t.key ? '2px solid var(--slate)' : '2px solid transparent', marginBottom: -2,
                      }}>{t.label}</button>
                    ))}
                  </div>
                  {supTab === 'bills' ? (
                    !subBills.length ? <div style={{ fontSize: 12, color: 'var(--muted)', padding: '12px 0' }}>No bills recorded for this supplier yet.</div> : (
                      <div>
                        {subBills.map(b => {
                          const j = jobs.find(x => x.id === b.jobId)
                          return (
                            <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 600, fontSize: 13 }}>{b.ref || 'Draft bill'} <span style={{ fontWeight: 400, color: 'var(--muted)' }}>· {fmtDate(b.billDate)}</span></div>
                                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{j ? jobDisplayTitle(j) + (j.address ? ' — ' + j.address : '') : (b.description || '')}</div>
                              </div>
                              <div style={{ textAlign: 'right' }}>
                                <div className="mono" style={{ fontSize: 15, fontWeight: 700 }}>{fmt(billAmount(b))}</div>
                                <span style={{ fontSize: 10, padding: '1px 7px', borderRadius: 10, fontWeight: 600, background: b.status === 'paid' ? '#dcfce7' : '#fee2e2', color: b.status === 'paid' ? '#166534' : '#991b1b' }}>{b.status === 'paid' ? 'Paid' : 'Unpaid'}</span>
                              </div>
                            </div>
                          )
                        })}
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: 13, fontWeight: 700 }}>
                          <span>Total billed</span><span className="mono">{fmt(subBills.reduce((a, b) => a + billAmount(b), 0))}</span>
                        </div>
                      </div>
                    )
                  ) : (
                    !supCosts.length ? <div style={{ fontSize: 12, color: 'var(--muted)', padding: '12px 0' }}>No costs recorded against jobs for this supplier yet.</div> : (
                      <div>
                        {supCosts.map(c => {
                          const j = jobs.find(x => x.id === c.job_id)
                          return (
                            <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 600, fontSize: 13 }}>{j ? jobDisplayTitle(j) + (j.address ? ' — ' + j.address : '') : 'No job'}</div>
                                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{c.doc_date ? fmtDate(c.doc_date) + ' · ' : ''}{c.description || ''}</div>
                              </div>
                              <div style={{ textAlign: 'right' }}>
                                <div className="mono" style={{ fontSize: 15, fontWeight: 700 }}>{fmt(Number(c.gross_amount))}</div>
                                <span style={{ fontSize: 10, color: 'var(--muted)' }}>{c.payment_status === 'paid' ? 'Paid' : 'Unpaid'}</span>
                              </div>
                            </div>
                          )
                        })}
                        <div style={{ fontSize: 11, color: 'var(--muted)', paddingTop: 8 }}>Matched by the supplier's name, so a different spelling on a document won't appear here.</div>
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Portal Activity Log (clients and subcontractors) */}
              {selected.email && selected.clientType !== 'supplier' && (
                <div style={{ marginTop: 20 }}>
                  <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 10 }}>Portal Activity</div>
                  {activityLoading ? (
                    <div style={{ fontSize: 12, color: 'var(--muted)', padding: '12px 0' }}>Loading…</div>
                  ) : activityLogs.length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--muted)', padding: '12px 0' }}>No activity recorded yet.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                      {activityLogs.map(log => {
                        const EVENT: Record<string, { label: string; color: string; bg: string }> = {
                          sign_in:               { label: 'Signed in',           color: '#166534', bg: '#dcfce7' },
                          sign_in_failed:        { label: 'Sign-in failed',       color: '#991b1b', bg: '#fee2e2' },
                          magic_link_sent:       { label: 'Magic link requested', color: '#1e40af', bg: '#dbeafe' },
                          magic_link_rate_limit: { label: 'Rate limit hit',       color: '#92400e', bg: '#fef3c7' },
                        }
                        const ev = EVENT[log.event_type] ?? { label: log.event_type, color: '#374151', bg: '#f3f4f6' }
                        return (
                          <div key={log.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '1px solid var(--border)' }}>
                            <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 10, background: ev.bg, color: ev.color, fontWeight: 600, whiteSpace: 'nowrap' }}>
                              {ev.label}
                            </span>
                            {log.details && (
                              <span style={{ fontSize: 11, color: 'var(--muted)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={log.details}>
                                {log.details}
                              </span>
                            )}
                            <span style={{ fontSize: 11, color: 'var(--muted)', whiteSpace: 'nowrap', marginLeft: 'auto' }}>
                              {fmtDateTime(log.created_at)}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
            {!detailModal.isMaximized && <ModalResizeHandle onMouseDown={detailModal.onResizeMouseDown} />}
          </div>
        </div>
      )}

      {/* ── Add / Edit client modal ────────────────────────── */}
      {showForm && (
        <div className="modal-overlay" onClick={e => formModal.onOverlayClick(e, () => setShowForm(false))}>
          <div ref={formModal.boxRef} className="form-modal" style={{ width: 'min(520px, 96vw)', ...formModal.draggableStyle }}>
            <div className="form-modal-hd" onMouseDown={formModal.onHeaderMouseDown}>
              <div style={{ fontWeight: 700, fontSize: 17 }}>{editingClient ? 'Edit' : 'New'} Contact</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <ModalMaximizeButton isMaximized={formModal.isMaximized} onClick={formModal.toggleMaximize} />
                <button className="modal-close" onClick={() => setShowForm(false)}>×</button>
              </div>
            </div>
            <div className="form-modal-bd">
              <div className="fg">
                <label>Type</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {(['client', 'supplier', 'subcontractor'] as const).map(t => (
                    <button key={t} type="button" onClick={() => setForm(f => ({ ...f, clientType: t }))} style={{
                      flex: 1, padding: '7px 0', border: `2px solid ${form.clientType === t ? 'var(--slate)' : 'var(--border)'}`,
                      borderRadius: 6, background: form.clientType === t ? 'var(--slate)' : 'transparent',
                      color: form.clientType === t ? 'white' : 'var(--muted)', fontWeight: 600, fontSize: 13, cursor: 'pointer',
                    }}>
                      {t === 'client' ? 'Client' : t === 'supplier' ? 'Supplier' : 'Subcontractor'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="fg">
                <label>Full Name</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Mr & Mrs Davies" autoFocus />
              </div>
              <div className="row2">
                <div className="fg">
                  <label>First Name</label>
                  <input value={form.first} onChange={e => setForm(f => ({ ...f, first: e.target.value }))} placeholder="John" />
                </div>
                <div className="fg">
                  <label>Last Name</label>
                  <input value={form.last} onChange={e => setForm(f => ({ ...f, last: e.target.value }))} placeholder="Davies" />
                </div>
              </div>
              <div className="row2">
                <div className="fg">
                  <label>Email</label>
                  <input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="john@email.com" />
                </div>
                <div className="fg">
                  <label>Phone</label>
                  <input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="07700 900000" />
                </div>
              </div>
              <div className="fg">
                <label>Address</label>
                <textarea value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} rows={2} placeholder="14 Thornton Road, London" />
              </div>
              <div className="fg">
                <label>Postcode</label>
                <input value={form.postcode} onChange={e => setForm(f => ({ ...f, postcode: e.target.value.toUpperCase() }))} placeholder="SW17 0AB" maxLength={10} />
              </div>
              {form.clientType !== 'client' && (
                <div className="fg">
                  <label>Our account number with them</label>
                  <input value={form.accountNumber} onChange={e => setForm(f => ({ ...f, accountNumber: e.target.value }))} placeholder="Shown on price requests and orders, so they know which account" />
                </div>
              )}
              <div className="fg">
                <label>Notes</label>
                <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} placeholder="Any extra info…" />
              </div>
              <div className="fg">
                <label>Payment Terms</label>
                <select value={form.paymentTerms} onChange={e => setForm(f => ({ ...f, paymentTerms: e.target.value }))}>
                  {PAYMENT_TERMS_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
                  {!PAYMENT_TERMS_OPTIONS.includes(form.paymentTerms as typeof PAYMENT_TERMS_OPTIONS[number]) && (
                    <option value={form.paymentTerms}>{form.paymentTerms}</option>
                  )}
                </select>
              </div>

              {/* ── Portal & Quote Settings ───────────────────────── */}
              <div style={{ paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--muted)', marginBottom: 14 }}>
                  Portal &amp; Quote Settings
                </div>

                {/* The portal and the emailed quote find a client's settings by their email address: with two contacts on the same address it uses only one of them (which one is not chosen), so these settings may not be the ones the client is shown */}
                {(() => {
                  const mine = (form.email || '').trim().toLowerCase()
                  const others = mine ? clients.filter(c => c.id !== editingClient?.id && (c.email || '').trim().toLowerCase() === mine) : []
                  return others.length > 0 ? (
                    <div style={{ fontSize: 12, color: '#92400e', background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 6, padding: '8px 10px', marginBottom: 12, lineHeight: 1.5 }}>
                      ⚠ {others.length === 1 ? 'Another contact has' : `${others.length} other contacts have`} this same email address ({others.map(c => c.name || c.email).join(', ')}). The client portal and the emailed quote use only ONE contact for an email address, so the settings below may not be the ones this client is shown. Delete the duplicate contact (or give it a different email) and set the options on the one you keep.
                    </div>
                  ) : null
                })()}

                {/* Quote display level */}
                <div className="fg" style={{ marginBottom: 12 }}>
                  <label>Quote Display (the starting choice when you send a quote)</label>
                  <select
                    value={formPortalSettings.quoteView}
                    onChange={e => setFormPortalSettings(s => ({ ...s, quoteView: e.target.value as ClientPortalSettings['quoteView'] }))}
                  >
                    {QUOTE_VIEW_CHOICES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>

                {/* Quote toggles */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 20px', marginBottom: 14 }}>
                  {(
                    [
                      { key: 'showScope',            label: 'Show Scope of Works' },
                      { key: 'showPaymentTerms',      label: 'Show Payment Terms' },
                      { key: 'allowOnlineApproval',   label: 'Online Quote Approval' },
                    ] as { key: keyof ClientPortalSettings; label: string }[]
                  ).map(({ key, label }) => (
                    <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12 }}>
                      <input
                        type="checkbox"
                        checked={formPortalSettings[key] as boolean}
                        onChange={e => setFormPortalSettings(s => ({ ...s, [key]: e.target.checked }))}
                        style={{ width: 14, height: 14, flexShrink: 0, cursor: 'pointer' }}
                      />
                      {label}
                    </label>
                  ))}
                </div>

                {/* Portal tabs — only for clients */}
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--muted)', marginBottom: 8 }}>
                  Portal Tabs
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 20px' }}>
                  {(
                    [
                      { key: 'showQuotesTab',    label: 'Quotes tab' },
                      { key: 'showJobsTab',      label: 'Jobs tab' },
                      { key: 'showInvoicesTab',  label: 'Invoices tab' },
                      { key: 'showSelectionsTab', label: 'Selections tab (ideas board)' },
                      { key: 'showProgramme',    label: 'Programme / Gantt' },
                      { key: 'showDashboardProgress', label: 'Dashboard: next payment, progress & upcoming works' },
                    ] as { key: keyof ClientPortalSettings; label: string }[]
                  ).map(({ key, label }) => (
                    <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12 }}>
                      <input
                        type="checkbox"
                        checked={formPortalSettings[key] as boolean}
                        onChange={e => setFormPortalSettings(s => ({ ...s, [key]: e.target.checked }))}
                        style={{ width: 14, height: 14, flexShrink: 0, cursor: 'pointer' }}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* ── Sub Rate Profile ─────────────────────────────── */}
            {form.clientType === 'subcontractor' && (
              <div style={{ paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--muted)', marginBottom: 14 }}>
                  Sub Rate Profile
                </div>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 12.5, marginBottom: 14 }}>
                  <input
                    type="checkbox"
                    checked={formPortalSettings.showCompanyCalendar !== false}
                    onChange={e => setFormPortalSettings(s => ({ ...s, showCompanyCalendar: e.target.checked }))}
                    style={{ width: 14, height: 14, flexShrink: 0, cursor: 'pointer', marginTop: 2 }}
                  />
                  <span>
                    <strong>Can see the company calendar</strong>
                    <span style={{ display: 'block', color: 'var(--muted)', fontSize: 11.5 }}>
                      Their Calendar tab also shows the company’s other jobs in grey (job name, address and phase only — never clients, prices or other people). Untick to show only their own days.
                    </span>
                  </span>
                </label>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 12.5, marginBottom: 14 }}>
                  <input
                    type="checkbox"
                    checked={formPortalSettings.roofCutLists === true}
                    onChange={e => setFormPortalSettings(s => ({ ...s, roofCutLists: e.target.checked }))}
                    style={{ width: 14, height: 14, flexShrink: 0, cursor: 'pointer', marginTop: 2 }}
                  />
                  <span>
                    <strong>Can use the roof cutting list</strong>
                    <span style={{ display: 'block', color: 'var(--muted)', fontSize: 11.5 }}>
                      Their portal gets a Roof cutting list tile: on the jobs on site they can open the cutting lists you saved, work out and save their own, and print them. No prices. They cannot delete a list.
                    </span>
                  </span>
                </label>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 12.5, marginBottom: 8 }}>
                  <input
                    type="checkbox"
                    checked={formPortalSettings.electricsSchedule === true}
                    onChange={e => setFormPortalSettings(s => ({ ...s, electricsSchedule: e.target.checked, ...(e.target.checked ? {} : { electricsPrices: false }) }))}
                    style={{ width: 14, height: 14, flexShrink: 0, cursor: 'pointer', marginTop: 2 }}
                  />
                  <span>
                    <strong>Can change the electrical schedule on site</strong>
                    <span style={{ display: 'block', color: 'var(--muted)', fontSize: 11.5 }}>
                      Their portal gets an Electrical schedule tile: on a job on site they see what the quote includes room by room, tap + or − for extras or less, and send it. The app drafts a variation for you to check; nothing goes to the client until you send it. No prices unless you tick the box below.
                    </span>
                  </span>
                </label>
                {formPortalSettings.electricsSchedule === true && (
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 12.5, marginBottom: 14, marginLeft: 22 }}>
                    <input
                      type="checkbox"
                      checked={formPortalSettings.electricsPrices === true}
                      onChange={e => setFormPortalSettings(s => ({ ...s, electricsPrices: e.target.checked }))}
                      style={{ width: 14, height: 14, flexShrink: 0, cursor: 'pointer', marginTop: 2 }}
                    />
                    <span>
                      <strong>Can see the client's price for each extra</strong>
                      <span style={{ display: 'block', color: 'var(--muted)', fontSize: 11.5 }}>
                        Shows the price the client pays for one more of each thing (your margin and VAT included, never your cost), so they can tell the client on the spot.
                      </span>
                    </span>
                  </label>
                )}
                <div className="row2" style={{ marginBottom: 10 }}>
                  <div className="fg">
                    <label>Day Rate (£)</label>
                    <NumInput type="number" value={formSubRates.subDayRate} onChange={e => setFormSubRates(s => ({ ...s, subDayRate: e.target.value }))} placeholder="e.g. 250.00" min="0" step="5" />
                  </div>
                  <div className="fg">
                    <label>Half Day Rate (£)</label>
                    <NumInput type="number" value={formSubRates.subHalfDayRate} onChange={e => setFormSubRates(s => ({ ...s, subHalfDayRate: e.target.value }))} placeholder="e.g. 140.00" min="0" step="5" />
                  </div>
                </div>
                <div className="fg" style={{ marginBottom: 10 }}>
                  <label>Hourly Rate (£)</label>
                  <NumInput type="number" value={formSubRates.subHourlyRate} onChange={e => setFormSubRates(s => ({ ...s, subHourlyRate: e.target.value }))} placeholder="e.g. 35.00" min="0" step="0.50" />
                </div>
                <div className="fg" style={{ marginBottom: 10 }}>
                  <label>Payment Type</label>
                  <select value={formSubRates.subPaymentType} onChange={e => setFormSubRates(s => ({ ...s, subPaymentType: e.target.value }))}>
                    <option value="invoice">Invoice (self-billed)</option>
                    <option value="cis">CIS</option>
                    <option value="payroll">PAYE Payroll</option>
                    <option value="bacs">BACS Direct</option>
                  </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={formSubRates.isPaye}
                      onChange={e => setFormSubRates(s => ({ ...s, isPaye: e.target.checked }))}
                      style={{ width: 14, height: 14, flexShrink: 0, cursor: 'pointer' }}
                    />
                    Direct Labour <span style={{ color: 'var(--muted)', fontWeight: 400 }}>(costs go in the Labour category)</span>
                  </label>
                  {formSubRates.isPaye && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12 }} title="Tick for staff paid by payroll. Leave unticked for someone who invoices you (for example a full-time worker on CIS): their week then becomes a bill you can send to Xero.">
                      <input
                        type="checkbox"
                        checked={formSubRates.paidViaPayroll}
                        onChange={e => setFormSubRates(s => ({ ...s, paidViaPayroll: e.target.checked }))}
                        style={{ width: 14, height: 14, flexShrink: 0, cursor: 'pointer' }}
                      />
                      Paid through PAYE payroll <span style={{ color: 'var(--muted)', fontWeight: 400 }}>(no bill, not sent to Xero)</span>
                    </label>
                  )}
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={formSubRates.cisRegistered}
                      onChange={e => setFormSubRates(s => ({ ...s, cisRegistered: e.target.checked }))}
                      style={{ width: 14, height: 14, flexShrink: 0, cursor: 'pointer' }}
                    />
                    CIS Registered
                  </label>
                  {formSubRates.cisRegistered && (
                    <div className="fg" style={{ flex: 1, minWidth: 140, marginBottom: 0 }}>
                      <label>CIS Deduction %</label>
                      <NumInput type="number" value={formSubRates.cisPercentage} onChange={e => setFormSubRates(s => ({ ...s, cisPercentage: e.target.value }))} placeholder="20" min="0" max="30" step="1" />
                    </div>
                  )}
                </div>
              </div>
            )}
            <div className="form-modal-ft">
              <button className="btn btn-outline" onClick={() => setShowForm(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving || !form.name.trim()}>
                {saving ? 'Saving…' : editingClient ? 'Save Changes' : 'Add Client'}
              </button>
            </div>
            {!formModal.isMaximized && <ModalResizeHandle onMouseDown={formModal.onResizeMouseDown} />}
          </div>
        </div>
      )}

      {/* ── Portal invite modal ────────────────────────────── */}
      {inviteClient && (
        <div className="modal-overlay" onClick={e => inviteModal.onOverlayClick(e, () => setInviteClient(null))}>
          <div ref={inviteModal.boxRef} className="form-modal" style={{ width: 'min(500px, 96vw)', ...inviteModal.draggableStyle }}>
            <div className="form-modal-hd" onMouseDown={inviteModal.onHeaderMouseDown}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 17 }}>
                  {inviteSent ? '✅ Invite Sent' : '📧 Invite to Portal'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{inviteClient.name}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <ModalMaximizeButton isMaximized={inviteModal.isMaximized} onClick={inviteModal.toggleMaximize} />
                <button className="modal-close" onClick={() => setInviteClient(null)}>×</button>
              </div>
            </div>
            <div className="form-modal-bd">

              {inviteSent ? (
                /* Success state */
                <div style={{ textAlign: 'center', padding: '20px 0' }}>
                  <div style={{ fontSize: 48, marginBottom: 12 }}>✅</div>
                  <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 8 }}>Invite sent to {inviteClient.name}</div>
                  <div style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.6, marginBottom: 20 }}>
                    A sign-in email has been sent to <strong>{inviteClient.email}</strong>.<br />
                    They just need to click the link in that email to access their private portal.
                  </div>
                  <div style={{ background: '#f0f9e8', border: '1px solid #b8e08a', borderRadius: 8, padding: '12px 16px', fontSize: 13, color: '#4a7c1f', marginBottom: 16 }}>
                    💡 The link in the email expires after 24 hours. Use &quot;Resend Invite&quot; to send a fresh one.
                  </div>
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                    <button
                      className={`btn-sm ${copiedId === inviteClient.id ? 'btn-gold' : 'btn-outline'}`}
                      onClick={() => copyInviteLink(inviteClient)}
                    >
                      {copiedId === inviteClient.id ? '✓ Link Copied' : '📋 Copy Portal Link'}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* No email warning */}
                  {!inviteClient.email && (
                    <div style={{ background: '#fff5e0', border: '1px solid #f0c060', borderRadius: 8, padding: '12px 16px', marginBottom: 16, fontSize: 13, color: '#8a5a00' }}>
                      ⚠️ <strong>{inviteClient.name}</strong> has no email address on file. Please edit the client and add an email before sending an invite.
                    </div>
                  )}

                  {/* Explanation */}
                  <div style={{ background: 'var(--warm)', borderRadius: 8, padding: '14px 16px', marginBottom: 18, fontSize: 13, lineHeight: 1.6 }}>
                    <div style={{ fontWeight: 600, marginBottom: 6 }}>How it works</div>
                    <div style={{ color: 'var(--muted)' }}>
                      <strong>{inviteClient.name}</strong> will receive an email with a secure sign-in button. One click and they&apos;re straight into their private portal — showing only their jobs, quotes and invoices. No password needed.
                    </div>
                  </div>

                  {/* Sending to */}
                  {inviteClient.email && (
                    <div style={{ background: '#f8fafc', border: '1px solid var(--border)', borderRadius: 8, padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ fontSize: 20 }}>📧</span>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 2 }}>Sending to</div>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>{inviteClient.email}</div>
                      </div>
                    </div>
                  )}

                  {/* Error */}
                  {inviteError && (
                    <div style={{ background: '#fdf0ef', border: '1px solid #f0b8b8', borderRadius: 8, padding: '10px 14px', marginBottom: 12, fontSize: 13, color: '#c0392b' }}>
                      ⚠️ {inviteError}
                    </div>
                  )}

                  {/* Copy link fallback */}
                  <div className="fg" style={{ marginBottom: 0 }}>
                    <label>Or copy the portal link manually</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        readOnly
                        value={inviteClient.email ? portalUrl(inviteClient) : 'Add an email address first'}
                        style={{ flex: 1, background: '#f8f9fa', color: 'var(--muted)', fontSize: 12 }}
                        onFocus={e => e.target.select()}
                      />
                      <button
                        className="btn-sm btn-outline"
                        disabled={!inviteClient.email}
                        onClick={() => copyInviteLink(inviteClient)}
                        style={{ flexShrink: 0, minWidth: 90 }}
                      >
                        {copiedId === inviteClient.id ? '✓ Copied!' : '📋 Copy'}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
            <div className="form-modal-ft">
              <button className="btn btn-outline" onClick={() => setInviteClient(null)}>
                {inviteSent ? 'Close' : 'Cancel'}
              </button>
              {!inviteSent && (
                <button
                  className="btn btn-primary"
                  disabled={!inviteClient.email || inviteSending}
                  onClick={() => sendMagicLinkInvite(inviteClient)}
                  style={{ minWidth: 160 }}
                >
                  {inviteSending ? 'Sending…' : '📧 Send Invite Email'}
                </button>
              )}
            </div>
            {!inviteModal.isMaximized && <ModalResizeHandle onMouseDown={inviteModal.onResizeMouseDown} />}
          </div>
        </div>
      )}

      {previewQuote && (
        <QuotePreviewModal quote={previewQuote} onClose={() => setPreviewQuote(null)} />
      )}
    </>
  )
}

const STAGE_COLOUR = { lead: '#b45309', quoted: '#2563eb', client: '#15803d', lost: '#64748b' } as const
function StageBadge({ stage }: { stage: ContactStage }) {
  if (!stage) return null
  const col = STAGE_COLOUR[stage]
  return <span style={{ display: 'inline-block', padding: '1px 7px', borderRadius: 10, fontSize: 10, fontWeight: 700, color: col, background: col + '18', border: `1px solid ${col}44`, verticalAlign: 'middle' }}>{CONTACT_STAGE_LABEL[stage]}</span>
}

export default function ClientsPage() {
  return (
    <Suspense>
      <ClientsPageInner />
    </Suspense>
  )
}
