'use client'

import { isOnPayroll } from '@/lib/payroll'
import NumInput from '@/components/NumInput'
import { showUrlDocument } from '@/lib/open-document'
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useApp } from '@/contexts/AppContext'
import { ContactPicker } from '@/components/ContactPicker'
import { signedDocUrl, insertJobCost, updateJobCost, deleteJobCost } from '@/lib/job-costs'
import type { PaymentMethod } from '@/lib/types'
import { jobDisplayTitle } from '@/lib/utils'
import { ukToday } from '@/lib/uk-today'
import { downloadSubInvoice, isInvoiceDay } from '@/lib/sub-invoice-client'
import { payForEntry, hoursOfEntry, contractPay, hoursWords, timesWords, type PayRates } from '@/lib/sub-pay'
import SubPendingPay from '@/components/SubPendingPay'
import QueryThread from '@/components/QueryThread'
import { cleanThread, queryState } from '@/lib/sub-query'
import './touch.css'

const STAGE_PAYMENT_METHODS: Record<PaymentMethod, string> = {
  cash: '💵 Cash',
  cheque: '📝 Cheque',
  bank_transfer: '🏦 Bank Transfer',
  other: '📋 Other',
}

interface Contract {
  id: string
  job_id: string | null
  contact_id: string | null
  type: 'rate' | 'fixed'
  description: string
  rate_type: 'hourly' | 'daily' | null
  rate_amount: number | null
  quoted_amount: number | null
  status: 'active' | 'completed' | 'cancelled'
  notes: string
  quote_document_id: string | null
  created_at: string
}

interface TimeEntry {
  id: string
  sub_contract_id: string | null
  job_id: string | null
  contact_id: string | null
  rate_type: string | null
  rate_amount: number | null
  entry_date: string
  units: number
  notes: string
  status: string
  submitted_by: string
  admin_notes: string | null
  query_thread?: unknown
  start_time: string | null
  finish_time: string | null
  break_mins: number
  created_at: string
}

interface PaymentStage {
  id: string
  sub_contract_id: string
  description: string
  amount: number
  due_date: string | null
  paid_date: string | null
  payment_method: PaymentMethod | null
  job_cost_id: string | null
  xero_bill_id: string | null
  created_at: string
}

interface AdminTimeLog {
  id: string
  contact_id: string
  job_id: string | null
  entry_date: string
  week_start: string | null
  start_time: string | null
  finish_time: string | null
  total_hours: number | null
  rate_type: 'hourly' | 'day' | 'half_day' | 'custom'
  rate_amount: number
  amount: number
  amount_overridden: boolean
  notes: string
  entry_type: 'payable' | 'billable' | 'internal'
  status: 'pending' | 'approved' | 'paid'
  paid_method?: PaidMethod | null
  xero_bill_id: string | null
  job_cost_id: string | null
  /** Set when this line came from a timesheet the subcontractor sent through their portal */
  portal_entry_id?: string | null
  created_at: string
}

/** How a PAYE worker's day was paid: in cash, or through payroll. */
type PaidMethod = 'cash' | 'paye'

interface DayRow {
  date: string
  active: boolean
  jobId: string
  rateType: AdminTimeLog['rate_type']
  rateAmount: string
  hours: string
  notes: string
  paidCash: boolean
  paidMethod?: PaidMethod | ''
  existingId?: string
  /** The second job on a split day — a separate time log on the same date. */
  secondary?: boolean
}

const fmt = (n: number) => `£${n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const today = () => new Date().toISOString().slice(0, 10)
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
function getWeekStart(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00')
  const dow = d.getDay()
  d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1))
  return d.toISOString().slice(0, 10)
}
function getWeekDays(ws: string): string[] {
  const base = new Date(ws + 'T12:00:00')
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(base); d.setDate(base.getDate() + i); return d.toISOString().slice(0, 10) })
}
function fmtWeekRange(ws: string): string {
  return new Date(ws + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function SubcontractorsPage() {
  const sb = createClient()
  const router = useRouter()
  const { jobs, clients, bills, settings, updateClient, addClient, addBill } = useApp()
  const subs = clients.filter(c => c.clientType === 'subcontractor')

  const [contracts, setContracts] = useState<Contract[]>([])
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([])
  const [stages, setStages] = useState<PaymentStage[]>([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)
  const [xeroPushing, setXeroPushing] = useState<string | null>(null)
  const [xeroPushingLog, setXeroPushingLog] = useState<string | null>(null)
  const [error, setError] = useState('')
  // shown after approving a portal timesheet: says where it went
  const [approvedNote, setApprovedNote] = useState('')
  const [portalInviting, setPortalInviting] = useState<string | null>(null)
  const [portalInviteSent, setPortalInviteSent] = useState<Set<string>>(new Set())

  // Timesheet approval
  const [approvingEntry, setApprovingEntry] = useState<string | null>(null)
  const [entryNotes, setEntryNotes] = useState<Record<string, string>>({})  // entryId → notes input
  const [payEdits, setPayEdits] = useState<Record<string, string>>({})      // entryId → an amount typed over the one worked out from the times
  const [notesOpen, setNotesOpen] = useState<Set<string>>(new Set())        // entries with notes input open

  // Filters
  const [search, setSearch] = useState('')
  const [jobFilter, setJobFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('active')

  // Contract modal
  const emptyForm = { contactId: '', jobId: '', type: 'fixed' as 'rate' | 'fixed', description: '', rateType: 'daily' as 'hourly' | 'daily', rateAmount: '', quotedAmount: '', notes: '', status: 'active' as 'active' | 'completed' | 'cancelled' }
  const [contractModal, setContractModal] = useState(false)
  const [editingContract, setEditingContract] = useState<Contract | null>(null)
  const [form, setForm] = useState(emptyForm)
  // Quick-add new subcontractor inline in the contract modal
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [quickAddSaving, setQuickAddSaving] = useState(false)
  const [quickAdd, setQuickAdd] = useState({ name: '', email: '', phone: '' })
  const [pendingSelectName, setPendingSelectName] = useState('')

  // Auto-select newly created subcontractor once clients list updates
  useEffect(() => {
    if (!pendingSelectName) return
    const match = clients.find(c => c.name.trim().toLowerCase() === pendingSelectName.toLowerCase())
    if (match) {
      setForm(f => ({ ...f, contactId: match.id }))
      setPendingSelectName('')
    }
  }, [clients, pendingSelectName])

  // New subcontractor contact modal
  const [newContactModal, setNewContactModal] = useState(false)
  const [newContactForm, setNewContactForm] = useState({ name: '', email: '', phone: '' })
  const [newContactSaving, setNewContactSaving] = useState(false)

  async function saveNewContact() {
    if (!newContactForm.name.trim()) return
    setNewContactSaving(true)
    try {
      const name = newContactForm.name.trim()
      const parts = name.split(' ')
      const first = parts.slice(0, -1).join(' ') || parts[0]
      const last = parts.length > 1 ? parts[parts.length - 1] : ''
      await addClient({
        name, first, last,
        email: newContactForm.email.trim(), phone: newContactForm.phone.trim(),
        address: '', notes: '', paymentTerms: '30 days',
        clientType: 'subcontractor', portalStatus: 'no_email', addedFrom: 'subcontractors',
        portalSettings: undefined as never,
      })
      setNewContactModal(false)
      setNewContactForm({ name: '', email: '', phone: '' })
    } finally {
      setNewContactSaving(false)
    }
  }

  // Time entry modal
  const emptyEntry = { entryDate: today(), units: '', notes: '' }
  const [entryModal, setEntryModal] = useState(false)
  const [entryContractId, setEntryContractId] = useState('')
  const [editingEntry, setEditingEntry] = useState<TimeEntry | null>(null)
  const [entryForm, setEntryForm] = useState(emptyEntry)

  // Payment stage modal
  const emptyStage = { description: '', amount: '', dueDate: '', paidDate: '', paymentMethod: '' as PaymentMethod | '' }
  const [stageModal, setStageModal] = useState(false)
  const [stageContractId, setStageContractId] = useState('')
  const [editingStage, setEditingStage] = useState<PaymentStage | null>(null)
  const [markingPaid, setMarkingPaid] = useState(false)   // the box was opened from a row's "Mark paid" button
  const [stageForm, setStageForm] = useState(emptyStage)

  // Admin time log — weekly timesheets
  const [timeLogs, setTimeLogs] = useState<AdminTimeLog[]>([])
  const [weekModal, setWeekModal] = useState(false)
  const [weekSub, setWeekSub] = useState('')
  const [weekStart, setWeekStart] = useState(() => getWeekStart(today()))
  const [weekRows, setWeekRows] = useState<DayRow[]>([])
  const [expandedWeeks, setExpandedWeeks] = useState<Set<string>>(new Set())
  // Whole weeks folded away (the list is grouped by week, newest first)
  const [closedWeeks, setClosedWeeks] = useState<Set<string>>(new Set())
  const [logFilter, setLogFilter] = useState('')
  const [sendingToBills, setSendingToBills] = useState<string | null>(null)
  const [invoiceBusy, setInvoiceBusy] = useState<string | null>(null)
  const [fixingCosts, setFixingCosts] = useState(false)
  const [fixingLabour, setFixingLabour] = useState(false)

  async function sendPortalInvite(contractId: string, contactId: string | null) {
    const contact = clients.find(c => c.id === contactId)
    if (!contact?.email) { alert(`This subcontractor has no email address on file. Add one on the Contacts page first.`); return }
    setPortalInviting(contractId)
    try {
      // Our own branded invite rather than Supabase's generic magic-link email
      const res = await fetch('/api/portal/invite-sub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: contact.name, email: contact.email, companyName: settings.name, companyPhone: settings.phone, companyEmail: settings.email }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { alert(`Failed to send invite: ${data?.error || res.status}`); return }
      await sb.rpc('mark_sub_portal_invite', { p_client_id: contactId })
      setPortalInviteSent(prev => new Set(prev).add(contractId))
    } finally {
      setPortalInviting(null)
    }
  }

  async function approveEntry(entry: TimeEntry, contract: Contract) {
    setApprovingEntry(entry.id)
    try {
      const { data: { user } } = await sb.auth.getUser()
      if (!user) return
      // a subcontractor's time on a day-rate contract arrives as hours: it is stored as days (hours over a full day) so the money is for the time worked
      const asDays = contract.rate_type === 'daily' && entry.submitted_by === 'subcontractor' ? contractPay(entry, contract) : null
      const units = asDays ? asDays.units : Number(entry.units)
      await sb.from('sub_time_entries').update({ status: 'approved', admin_notes: null, ...(asDays ? { units } : {}) }).eq('id', entry.id)
      // Create job cost if contract has a job
      if (contract.job_id) {
        const amount = Math.round(units * (contract.rate_amount ?? 0) * 100) / 100
        await insertJobCost(sb, user.id, {
          jobId: contract.job_id,
          source: 'timesheet',
          costCategory: isPaye(contract.contact_id) ? 'labour' : 'subcontractors',
          supplier: contactName(contract.contact_id),
          description: entry.notes || `${contractLabel(contract)} — ${entry.entry_date}`,
          docDate: entry.entry_date,
          docNumber: '',
          netAmount: amount,
          vatAmount: 0,
          grossAmount: amount,
          paymentStatus: 'unpaid',
          chargeToClient: false,
        })
      }
      await load()
    } finally {
      setApprovingEntry(null)
    }
  }

  // A timesheet a subcontractor sends from their portal, once approved, goes into THEIR WEEKLY TIMESHEET for the week of that day (pending, like a
  // day you log yourself). It is paid, approved and costed through the weekly timesheet as usual, so no job cost is added here. The subcontractor
  // sees the day as approved, then paid when you pay the week.
  async function approveDirectEntry(entry: TimeEntry) {
    setApprovingEntry(entry.id); setError(''); setApprovedNote('')
    try {
      const { data: { user } } = await sb.auth.getUser()
      if (!user) return
      if (!entry.contact_id) { setError('This timesheet has no subcontractor attached, so it cannot be added to a weekly timesheet.'); return }
      // paid for the time worked (lib/sub-pay.ts), unless an amount has been typed over it
      const saved = ratesOf(entry.contact_id)
      const calc = payForEntry(entry, saved)
      const typed = (payEdits[entry.id] ?? '').trim()
      const amount = typed === '' ? calc?.amount ?? 0 : Math.round(Number(typed) * 100) / 100
      if (!Number.isFinite(amount) || amount < 0) { setError('Type the amount to pay as a number.'); return }
      const changed = !calc || Math.abs(amount - calc.amount) > 0.004
      const fullDay = !!saved.dayRate && Math.abs(amount - saved.dayRate) < 0.005
      const rateType: AdminTimeLog['rate_type'] = !changed ? calc!.rateType : fullDay ? 'day' : 'custom'
      const rate = !changed ? calc!.rateAmount : amount
      const hours = hoursOfEntry(entry)
      const ws = getWeekStart(entry.entry_date)
      const { error: insErr } = await sb.from('sub_admin_time_logs').insert({
        user_id: user.id, contact_id: entry.contact_id, job_id: entry.job_id || null,
        entry_date: entry.entry_date, week_start: ws,
        start_time: entry.start_time || null, finish_time: entry.finish_time || null,
        total_hours: hours,
        rate_type: rateType, rate_amount: rate, amount, amount_overridden: changed && !!calc,
        notes: entry.notes || '', entry_type: 'payable', status: 'pending', portal_entry_id: entry.id,
      })
      if (insErr) {
        // already added (approved twice), or the database update has not been run
        if (/duplicate|unique/i.test(insErr.message)) { await sb.from('sub_time_entries').update({ status: 'approved', admin_notes: null }).eq('id', entry.id); await load(); return }
        setError(/portal_entry_id|column/i.test(insErr.message) ? 'Could not add it to the weekly timesheet: the database update (supabase/sub-portal-data-fix.sql) has not been run yet.' : 'Could not add it to the weekly timesheet: ' + insErr.message)
        return
      }
      await sb.from('sub_time_entries').update({ status: 'approved', admin_notes: null }).eq('id', entry.id)
      setApprovedNote(
        `Approved at ${fmt(amount)}${hours ? ` for ${hoursWords(hours)}` : ''}. It is now in ${contactName(entry.contact_id)}'s weekly timesheet for the week of ${fmtWeekRange(ws)} (scroll down to Weekly timesheets), waiting to be approved and paid with the rest of that week.` +
        (amount > 0 ? '' : ' It is at £0: open Log Time for that week to set the amount.')
      )
      await load()
    } finally {
      setApprovingEntry(null)
    }
  }

  async function updateEntryStatus(entryId: string, status: 'queried' | 'rejected', notes: string) {
    setError(''); setApprovedNote('')
    if (status === 'queried') {
      // through the server, so their app is told
      const res = await fetch('/api/sub-query', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entryId, message: notes }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error || 'Could not send the message.'); return }
      setApprovedNote(data.alerted
        ? 'Message sent. An alert has gone to their phone, and it is on their app.'
        : 'Message sent. It is on their app, but no alert reached their phone (alerts may not be switched on there), so ring them if it is urgent.')
    } else {
      await sb.from('sub_time_entries').update({ status, admin_notes: notes || null }).eq('id', entryId)
    }
    setNotesOpen(prev => { const n = new Set(prev); n.delete(entryId); return n })
    setEntryNotes(prev => { const n = { ...prev }; delete n[entryId]; return n })
    await load()
  }

  const contractLabel = (c: Contract) => c.description || (c.type === 'rate' ? `${c.rate_type} rate` : 'fixed price')
  // the conversation about a queried timesheet, and whose turn it is
  const queryBlock = (e: TimeEntry) => {
    const thread = cleanThread(e.query_thread)
    const state = queryState(e.status, thread)
    // a query sent before messages were kept has only its note
    const shown = thread.length ? thread : e.status === 'queried' && e.admin_notes ? [{ from: 'office' as const, text: e.admin_notes, at: '' }] : []
    if (!state && !shown.length) return null
    return (
      <div style={{ marginBottom: 6, maxWidth: 520 }}>
        {state && <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: state === 'waiting' ? '#ffedd5' : '#dcfce7', color: state === 'waiting' ? '#9a3412' : '#166534' }}>{state === 'waiting' ? '💬 Queried: waiting for their reply' : '💬 They have replied'}</span>}
        <QueryThread thread={shown} me="office" otherName={contactName(e.contact_id ?? contracts.find(c => c.id === e.sub_contract_id)?.contact_id ?? null)} />
      </div>
    )
  }
  const toggleNotes = (id: string) => setNotesOpen(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })

  // Only the first load shows the full-page "Loading…" screen (loading starts true). Every reload
  // after an approve/pay/delete is silent, so the page keeps its scroll position and open popups.
  const load = useCallback(async () => {
    const { data: { user } } = await sb.auth.getUser()
    if (!user) { setLoading(false); return }

    const [{ data: cs }, { data: es }, { data: ps }, { data: tls }] = await Promise.all([
      sb.from('sub_contracts').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
      sb.from('sub_time_entries').select('*').eq('user_id', user.id).order('entry_date', { ascending: true }),
      sb.from('sub_payment_stages').select('*').eq('user_id', user.id).order('created_at', { ascending: true }),
      sb.from('sub_admin_time_logs').select('*').eq('user_id', user.id).order('entry_date', { ascending: false }),
    ])

    setContracts((cs ?? []) as Contract[])
    setTimeEntries((es ?? []) as TimeEntry[])
    setStages((ps ?? []) as PaymentStage[])
    setTimeLogs((tls ?? []) as AdminTimeLog[])
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  // Returns the bill created from sendToBills for a given contact + week
  function weekBill(contactId: string, ws: string) {
    const weekEnd = new Date(ws + 'T12:00:00')
    weekEnd.setDate(weekEnd.getDate() + 6)
    const weekEndStr = weekEnd.toISOString().slice(0, 10)
    return bills.find(b => b.supplierId === contactId && b.billDate === weekEndStr) ?? null
  }

  // Derived helpers
  const contactName = (id: string | null) => id ? (clients.find(c => c.id === id)?.name ?? '—') : '—'
  // the rates saved on the person's contact card
  const ratesOf = (id: string | null): PayRates => {
    const c = clients.find(x => x.id === id)
    return { dayRate: c?.subDayRate, hourlyRate: c?.subHourlyRate, halfDayRate: c?.subHalfDayRate }
  }
  // Direct Labour: the costs go in the Labour category.
  const isPaye = (id: string | null) => !!clients.find(c => c.id === id)?.isPaye
  // Paid through payroll: never made into a bill, never sent to Xero (Cash / PAYE buttons instead). Direct Labour who invoice, for example a full-time worker on CIS, are NOT on payroll. See lib/payroll.ts.
  const isPayroll = (id: string | null) => isOnPayroll(clients.find(c => c.id === id))

  async function togglePaye(contactId: string) {
    const contact = clients.find(c => c.id === contactId)
    if (!contact) return
    const newIsPaye = !contact.isPaye
    await updateClient({ ...contact, isPaye: newIsPaye })
    const newCategory = newIsPaye ? 'labour' : 'subcontractors'
    // Update existing job_costs records linked via time logs for this contact
    const linkedIds = timeLogs.filter(l => l.contact_id === contactId && l.job_cost_id).map(l => l.job_cost_id!)
    if (linkedIds.length > 0) {
      await sb.from('job_costs').update({ cost_category: newCategory }).in('id', linkedIds)
    }
    // Also update by supplier name to catch any without a back-reference
    if (contact.name) {
      await sb.from('job_costs').update({ cost_category: newCategory }).eq('supplier', contact.name).eq('source', 'timesheet')
    }
  }
  const jobName = (id: string | null) => {
    if (!id) return '—'
    const j = jobs.find(x => x.id === id)
    if (!j) return '—'
    return j.client ? `${j.client} — ${jobDisplayTitle(j)}` : jobDisplayTitle(j)
  }
  // The times a weekly timesheet day was worked. The day keeps its start and finish; the lunch break is on the timesheet the subcontractor sent.
  const dayTimes = (log: AdminTimeLog) => timesWords(log.start_time, log.finish_time, log.portal_entry_id ? timeEntries.find(e => e.id === log.portal_entry_id)?.break_mins : null)
  const contractEntries = (cid: string) => timeEntries.filter(e => e.sub_contract_id === cid)
  const contractStages = (cid: string) => stages.filter(s => s.sub_contract_id === cid)

  // what a contract entry is worth: one still waiting from a subcontractor on a day-rate contract holds hours, so it is worked out from the time
  const entryWorth = (e: TimeEntry, c: Contract) => (e.status !== 'approved' && c.rate_type === 'daily' && e.submitted_by === 'subcontractor' ? contractPay(e, c)?.amount : undefined) ?? Number(e.units) * (c.rate_amount ?? 0)
  const rateTotal = (c: Contract) => {
    const entries = contractEntries(c.id)
    return entries.reduce((sum, e) => sum + entryWorth(e, c), 0)
  }
  const stagePaid = (cid: string) => contractStages(cid).filter(s => s.paid_date).reduce((sum, s) => sum + Number(s.amount), 0)
  const stageTotal = (cid: string) => contractStages(cid).reduce((sum, s) => sum + Number(s.amount), 0)

  // Summary totals
  const activeContracts = contracts.filter(c => c.status === 'active')
  const totalFixedContracted = activeContracts.filter(c => c.type === 'fixed').reduce((sum, c) => sum + (c.quoted_amount ?? 0), 0)
  const totalFixedPaid = activeContracts.filter(c => c.type === 'fixed').reduce((sum, c) => sum + stagePaid(c.id), 0)
  const totalRateLogged = activeContracts.filter(c => c.type === 'rate').reduce((sum, c) => sum + rateTotal(c), 0)

  // Filtered list
  const filtered = contracts.filter(c => {
    if (statusFilter && c.status !== statusFilter) return false
    if (typeFilter && c.type !== typeFilter) return false
    if (jobFilter && c.job_id !== jobFilter) return false
    if (search) {
      const q = search.toLowerCase()
      const name = contactName(c.contact_id).toLowerCase()
      const job = jobName(c.job_id).toLowerCase()
      const desc = c.description.toLowerCase()
      if (!name.includes(q) && !job.includes(q) && !desc.includes(q)) return false
    }
    return true
  })

  // Toggle expand
  const toggle = (id: string) => setExpanded(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })

  // Contract save
  async function saveContract() {
    if (!form.contactId) { setError('Select a subcontractor'); return }
    if (!form.description.trim()) { setError('Enter a description'); return }
    if (form.type === 'rate' && !form.rateAmount) { setError('Enter a rate amount'); return }
    if (form.type === 'fixed' && !form.quotedAmount) { setError('Enter a quoted amount'); return }

    setSaving(true); setError('')
    const { data: { user } } = await sb.auth.getUser()
    if (!user) { setSaving(false); return }

    const payload = {
      user_id: user.id,
      contact_id: form.contactId,
      job_id: form.jobId || null,
      type: form.type,
      description: form.description.trim(),
      rate_type: form.type === 'rate' ? form.rateType : null,
      rate_amount: form.type === 'rate' ? Number(form.rateAmount) : null,
      quoted_amount: form.type === 'fixed' ? Number(form.quotedAmount) : null,
      notes: form.notes.trim(),
      status: form.status,
    }

    if (editingContract) {
      await sb.from('sub_contracts').update(payload).eq('id', editingContract.id)
    } else {
      await sb.from('sub_contracts').insert(payload)
    }
    setContractModal(false)
    await load()
    setSaving(false)
  }

  function openNewContract() {
    setEditingContract(null)
    setForm(emptyForm)
    setError('')
    setContractModal(true)
  }

  function openEditContract(c: Contract) {
    setEditingContract(c)
    setForm({
      contactId: c.contact_id ?? '',
      jobId: c.job_id ?? '',
      type: c.type,
      description: c.description,
      rateType: c.rate_type ?? 'daily',
      rateAmount: c.rate_amount?.toString() ?? '',
      quotedAmount: c.quoted_amount?.toString() ?? '',
      notes: c.notes,
      status: c.status,
    })
    setError('')
    setContractModal(true)
  }

  async function deleteContract(id: string) {
    if (!confirm('Delete this sub contract and all its entries/payments?')) return
    await sb.from('sub_contracts').delete().eq('id', id)
    await load()
  }

  // Time entry save
  async function saveEntry() {
    if (!entryForm.units || Number(entryForm.units) <= 0) { setError('Enter units'); return }
    setSaving(true); setError('')
    const { data: { user } } = await sb.auth.getUser()
    if (!user) { setSaving(false); return }

    const payload = {
      user_id: user.id,
      sub_contract_id: entryContractId,
      entry_date: entryForm.entryDate,
      units: Number(entryForm.units),
      notes: entryForm.notes.trim(),
    }

    if (editingEntry) {
      await sb.from('sub_time_entries').update(payload).eq('id', editingEntry.id)
    } else {
      await sb.from('sub_time_entries').insert(payload)
    }
    setEntryModal(false)
    await load()
    setSaving(false)
  }

  function openNewEntry(contractId: string) {
    setEntryContractId(contractId)
    setEditingEntry(null)
    setEntryForm(emptyEntry)
    setError('')
    setEntryModal(true)
  }

  async function deleteEntry(id: string) {
    if (!confirm('Delete this time entry?')) return
    await sb.from('sub_time_entries').delete().eq('id', id)
    await load()
  }

  // Stage save
  async function saveStage() {
    if (!stageForm.description.trim()) { setError('Enter a description'); return }
    if (!stageForm.amount || Number(stageForm.amount) <= 0) { setError('Enter an amount'); return }
    setSaving(true); setError('')
    const { data: { user } } = await sb.auth.getUser()
    if (!user) { setSaving(false); return }

    const payload = {
      user_id: user.id,
      sub_contract_id: stageContractId,
      description: stageForm.description.trim(),
      amount: Number(stageForm.amount),
      due_date: stageForm.dueDate || null,
      paid_date: stageForm.paidDate || null,
      payment_method: stageForm.paidDate ? (stageForm.paymentMethod || null) : null,
    }

    const { data: savedRow, error: saveError } = editingStage
      ? await sb.from('sub_payment_stages').update(payload).eq('id', editingStage.id).select().single()
      : await sb.from('sub_payment_stages').insert(payload).select().single()
    if (saveError) { setError(saveError.message); setSaving(false); return }

    // Keep the linked job_costs entry in sync so a paid stage actually counts
    // toward that job's Actual Cost / margin — it previously never did.
    const contract = contracts.find(c => c.id === stageContractId)
    const existingJobCostId = editingStage?.job_cost_id ?? null
    if (payload.paid_date && contract?.job_id) {
      const costFields = {
        jobId: contract.job_id,
        costCategory: 'subcontractors' as const,
        source: 'manual' as const,
        supplier: contactName(contract.contact_id),
        description: payload.description,
        docDate: payload.paid_date,
        docNumber: '',
        netAmount: payload.amount, vatAmount: 0, grossAmount: payload.amount,
        paymentStatus: 'paid' as const,
        chargeToClient: false,
      }
      if (existingJobCostId) {
        await updateJobCost(sb, existingJobCostId, costFields)
      } else {
        const cost = await insertJobCost(sb, user.id, costFields)
        if (cost?.id) await sb.from('sub_payment_stages').update({ job_cost_id: cost.id }).eq('id', savedRow.id)
      }
    } else if (existingJobCostId) {
      // Stage was previously paid (and linked) but no longer has a paid date — remove the cost.
      await deleteJobCost(sb, existingJobCostId)
      await sb.from('sub_payment_stages').update({ job_cost_id: null }).eq('id', savedRow.id)
    }

    setStageModal(false)
    await load()
    setSaving(false)
  }

  function openNewStage(contractId: string) {
    setMarkingPaid(false)
    setStageContractId(contractId)
    setEditingStage(null)
    setStageForm(emptyStage)
    setError('')
    setStageModal(true)
  }

  // One-click shortcut for an unpaid payment: opens the box with today's date and bank transfer filled in; Save records it as paid.
  function openMarkPaid(stage: PaymentStage) {
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    setStageContractId(stage.sub_contract_id)
    setEditingStage(stage)
    setMarkingPaid(true)
    setStageForm({ description: stage.description, amount: stage.amount.toString(), dueDate: stage.due_date ?? '', paidDate: today, paymentMethod: 'bank_transfer' })
    setError('')
    setStageModal(true)
  }

  function openEditStage(stage: PaymentStage) {
    setMarkingPaid(false)
    setStageContractId(stage.sub_contract_id)
    setEditingStage(stage)
    setStageForm({ description: stage.description, amount: stage.amount.toString(), dueDate: stage.due_date ?? '', paidDate: stage.paid_date ?? '', paymentMethod: stage.payment_method ?? '' })
    setError('')
    setStageModal(true)
  }

  async function deleteStage(stage: PaymentStage) {
    if (!confirm('Delete this payment?')) return
    if (stage.job_cost_id) await deleteJobCost(sb, stage.job_cost_id)
    await sb.from('sub_payment_stages').delete().eq('id', stage.id)
    await load()
  }

  async function pushStageToXero(stage: PaymentStage) {
    setXeroPushing(stage.id)
    setError('')
    try {
      const res = await fetch('/api/xero/push-sub-payment', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stageId: stage.id }) })
      const data = await res.json() as { xeroBillId?: string; error?: string }
      if (!res.ok || data.error) { setError(data.error ?? 'Xero push failed'); return }
      await load()
    } catch {
      setError('Network error — could not push to Xero')
    } finally {
      setXeroPushing(null)
    }
  }

  async function viewQuoteDoc(docId: string) {
    const { data: doc } = await sb.from('job_documents').select('storage_path, mime_type').eq('id', docId).single()
    if (!doc) return
    const url = await signedDocUrl(sb, doc.storage_path as string)
    if (url && !showUrlDocument(url, { title: 'Quote document', mime: (doc.mime_type as string | undefined) ?? undefined })) window.open(url, '_blank', 'noopener,noreferrer')
  }

  async function unlinkQuoteDoc(contractId: string) {
    await sb.from('sub_contracts').update({ quote_document_id: null }).eq('id', contractId)
    setContracts(prev => prev.map(c => c.id === contractId ? { ...c, quote_document_id: null } : c))
  }

  // ─── Admin Time Log helpers — weekly timesheets ──────────────────────────

  function buildWeekRows(ws: string, contactId: string, existingLogs: AdminTimeLog[]): DayRow[] {
    const contact = clients.find(c => c.id === contactId)
    const defType: AdminTimeLog['rate_type'] = contact?.subDayRate ? 'day' : contact?.subHalfDayRate ? 'half_day' : contact?.subHourlyRate ? 'hourly' : 'day'
    const defRate = (contact?.subDayRate ?? contact?.subHalfDayRate ?? contact?.subHourlyRate ?? 0).toString()
    // A day is one row, or two when the sub worked on two jobs (a split day — two logs on the same date).
    return getWeekDays(ws).flatMap((date): DayRow[] => {
      const found = existingLogs.filter(l => l.contact_id === contactId && l.entry_date === date)
      const toRow = (ex: AdminTimeLog, secondary?: boolean): DayRow => ({ date, active: true, jobId: ex.job_id ?? '', rateType: ex.rate_type, rateAmount: ex.rate_amount.toString(), hours: ex.total_hours?.toString() ?? '', notes: ex.notes, paidCash: ex.status === 'paid', paidMethod: ex.paid_method ?? '', existingId: ex.id, secondary })
      if (found.length === 0) return [{ date, active: false, jobId: '', rateType: defType, rateAmount: defRate, hours: '', notes: '', paidCash: false }]
      return found.slice(0, 2).map((ex, n) => toRow(ex, n === 1))
    })
  }

  // Tick "split day": add a second job to that day. Both halves default to a half-day rate; untick to remove it.
  function toggleSplitDay(date: string, on: boolean) {
    const contact = clients.find(c => c.id === weekSub)
    setWeekRows(rows => {
      const idx = rows.findIndex(r => r.date === date && !r.secondary)
      if (idx < 0) return rows
      const primary = rows[idx]
      const existing2 = rows.findIndex(r => r.date === date && r.secondary)
      if (!on) return rows.map((r, n) => n === existing2 ? { ...r, active: false } : r)
      const half = contact?.subHalfDayRate ?? (primary.rateType === 'day' ? (Number(primary.rateAmount) || 0) / 2 : Number(primary.rateAmount) || 0)
      const halfRow = { rateType: 'half_day' as const, rateAmount: half.toString(), hours: '' }
      const next = rows.map((r, n) => n === idx && r.rateType === 'day' ? { ...r, ...halfRow } : r)
      if (existing2 >= 0) return next.map((r, n) => n === existing2 ? { ...r, active: true } : r)
      const second: DayRow = { date, active: true, jobId: '', notes: '', paidCash: false, secondary: true, ...halfRow }
      return [...next.slice(0, idx + 1), second, ...next.slice(idx + 1)]
    })
  }

  function openWeekSheet(contactId = '', ws = getWeekStart(today())) {
    setWeekSub(contactId)
    setWeekStart(ws)
    setWeekRows(buildWeekRows(ws, contactId, timeLogs))
    setError('')
    setWeekModal(true)
  }

  async function saveWeekSheet() {
    if (!weekSub) { setError('Select a subcontractor'); return }
    setSaving(true); setError('')
    const { data: { user } } = await sb.auth.getUser()
    if (!user) { setSaving(false); return }
    const ws = weekStart
    for (const row of weekRows) {
      const rate = Number(row.rateAmount) || 0
      // a day left as it was keeps its saved money and hours (an approved timesheet, or an amount typed over, is not worked out again)
      const was = row.existingId ? timeLogs.find(l => l.id === row.existingId) : undefined
      const same = !!was && was.rate_type === row.rateType && Number(was.rate_amount) === rate && (row.rateType !== 'hourly' || Number(was.total_hours) === Number(row.hours))
      const amount = same ? Number(was!.amount) : row.rateType === 'hourly' ? rate * (Number(row.hours) || 0) : rate
      const totalHours = row.rateType === 'hourly' ? (Number(row.hours) || null) : same ? was!.total_hours : null
      if (row.active) {
        let logId = row.existingId
        if (row.existingId) {
          await sb.from('sub_admin_time_logs').update({
            job_id: row.jobId || null, week_start: ws,
            rate_type: row.rateType, rate_amount: rate,
            total_hours: totalHours,
            amount, amount_overridden: same ? was!.amount_overridden : false, notes: row.notes.trim(),
          }).eq('id', row.existingId)
        } else {
          const { data: ins } = await sb.from('sub_admin_time_logs').insert({
            user_id: user.id, contact_id: weekSub,
            job_id: row.jobId || null, entry_date: row.date, week_start: ws,
            rate_type: row.rateType, rate_amount: rate,
            total_hours: totalHours,
            amount, amount_overridden: false, notes: row.notes.trim(),
            entry_type: 'payable', status: 'pending',
          }).select('id').single()
          logId = ins?.id
        }
        // If cash-paid, mark status and link to job_costs
        // Sync job_cost job_id when job changes on an existing log (regardless of cash status)
        if (row.existingId) {
          const existingLog = timeLogs.find(l => l.id === row.existingId)
          if (existingLog?.job_cost_id && !row.paidCash) {
            // Non-cash log with existing cost: sync job_id and amount
            const updatePayload: Record<string, unknown> = {
              net_amount: amount, gross_amount: amount,
              description: row.notes.trim() || `Sub time — ${row.date}`,
            }
            if (row.jobId) updatePayload.job_id = row.jobId
            else updatePayload.job_id = null
            await sb.from('job_costs').update(updatePayload).eq('id', existingLog.job_cost_id)
          }
        }

        if (row.paidCash && logId) {
          await sb.from('sub_admin_time_logs').update({ status: 'paid', paid_date: ukToday() }).eq('id', logId)
          if (row.paidMethod) await recordPaidMethod([logId], row.paidMethod)
          if (row.jobId) {
            const existingLog = timeLogs.find(l => l.id === logId)
            if (existingLog?.job_cost_id) {
              // Sync job_id, amount, and payment_status on existing cost
              await sb.from('job_costs').update({
                payment_status: 'paid',
                job_id: row.jobId,
                net_amount: amount, gross_amount: amount,
                description: row.notes.trim() || `Sub time — ${row.date}`,
              }).eq('id', existingLog.job_cost_id)
            } else {
              const cost = await insertJobCost(sb, user.id, {
                jobId: row.jobId, source: 'timesheet',
                costCategory: isPaye(weekSub) ? 'labour' : 'subcontractors',
                supplier: contactName(weekSub),
                description: row.notes.trim() || `Sub time — ${row.date}`,
                docDate: row.date, docNumber: '',
                netAmount: amount, vatAmount: 0, grossAmount: amount,
                paymentStatus: 'paid', chargeToClient: false,
              })
              if (cost?.id) await sb.from('sub_admin_time_logs').update({ job_cost_id: cost.id }).eq('id', logId)
            }
          }
        }
      } else if (row.existingId) {
        // Removing a day (or the second half of a split day) also removes the job cost it made
        const gone = timeLogs.find(l => l.id === row.existingId)
        if (gone?.job_cost_id) await sb.from('job_costs').delete().eq('id', gone.job_cost_id)
        await sb.from('sub_admin_time_logs').delete().eq('id', row.existingId)
        await removePortalOrigins([gone])
      }
    }
    setWeekModal(false)
    await load()
    setSaving(false)
  }

  async function sendToBills(contactId: string, ws: string) {
    // People paid through payroll are never made into a bill.
    if (isPayroll(contactId)) return
    const key = `${contactId}_${ws}`
    setSendingToBills(key)
    try {
      const { data: { user } } = await sb.auth.getUser()
      if (!user) return
      const billableLogs = timeLogs
        .filter(l => l.contact_id === contactId && (l.week_start ?? getWeekStart(l.entry_date)) === ws && l.status !== 'paid' && !l.xero_bill_id)
        .sort((a, b) => a.entry_date.localeCompare(b.entry_date))
      if (billableLogs.length === 0) return
      // Approve any still-pending days and link job_costs
      for (const log of billableLogs) {
        if (log.status === 'pending') {
          await sb.from('sub_admin_time_logs').update({ status: 'approved' }).eq('id', log.id)
          if (log.job_id && !log.job_cost_id) {
            const cost = await insertJobCost(sb, user.id, {
              jobId: log.job_id, source: 'timesheet', costCategory: isPaye(log.contact_id) ? 'labour' : 'subcontractors',
              supplier: contactName(log.contact_id),
              description: log.notes || `Sub time — ${log.entry_date}`,
              docDate: log.entry_date, docNumber: '',
              netAmount: log.amount, vatAmount: 0, grossAmount: log.amount,
              paymentStatus: 'unpaid', chargeToClient: false,
            })
            if (cost?.id) await sb.from('sub_admin_time_logs').update({ job_cost_id: cost.id }).eq('id', log.id)
          }
        }
      }
      let li = 0
      const lineItems = billableLogs.map(log => {
        const dow = new Date(log.entry_date + 'T12:00:00').getDay()
        const dayLabel = DAY_LABELS[dow === 0 ? 6 : dow - 1]
        const dateLabel = new Date(log.entry_date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
        const rateLabel: Record<AdminTimeLog['rate_type'], string> = { day: 'Day rate', half_day: 'Half day', hourly: `${log.total_hours ?? '?'}h`, custom: 'Agreed amount' }
        return { id: ++li, desc: `${dayLabel} ${dateLabel}${log.notes ? ` — ${log.notes}` : ''} (${rateLabel[log.rate_type]} @ ${fmt(log.rate_amount)})`, category: 'labour' as const, amount: Number(log.amount) }
      })
      const total = billableLogs.reduce((s, l) => s + Number(l.amount), 0)
      const sub = clients.find(c => c.id === contactId)
      const cisRate = sub?.cisPercentage ?? 0
      const cisDeduction = Math.round(total * cisRate) / 100
      const jobCounts = new Map<string, number>()
      for (const l of billableLogs) if (l.job_id) jobCounts.set(l.job_id, (jobCounts.get(l.job_id) ?? 0) + 1)
      const dominantJobId = [...jobCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
      const weekEnd = new Date(ws + 'T12:00:00'); weekEnd.setDate(weekEnd.getDate() + 6)
      // The bill deliberately carries NO job: each timesheet day already has its own job cost (against the right
      // job, even when the week spans several), so a job on the bill would add a second, duplicate cost.
      void dominantJobId
      const madeBill = await addBill({
        supplierId: contactId, supplierName: contactName(contactId),
        jobId: '',
        billDate: ukToday(), dueDate: '',
        description: `Week of ${fmtWeekRange(ws)}`,
        lineItems, labourAmount: total, materialsAmount: 0, plantAmount: 0, otherAmount: 0,
        subtotal: total, cisRate, cisDeduction, totalPayable: total - cisDeduction,
        status: 'draft', notes: 'Awaiting subcontractor invoice', syncToXero: false,
      })
      // The subcontractor's own invoice for these days is made now, tied to this bill, so it goes on the Xero bill when the bill is sent there (never blocks the bill)
      try {
        await fetch('/api/sub-invoice/make', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contactId, logIds: billableLogs.map(l => l.id), billId: madeBill?.id }) })
      } catch { /* the bill is made; the invoice can be made again from the same days */ }
      router.push('/bills')
    } finally {
      setSendingToBills(null)
    }
  }

  // Download the subcontractor's invoice for a week (made now if it has none, else the same one). Days still pending and days paid in cash are left off: an invoice is for approved time that is on a bill.
  async function downloadWeekInvoice(contactId: string, ws: string, logIds: string[], billId?: string) {
    const key = `${contactId}_${ws}`
    setInvoiceBusy(key)
    const err = await downloadSubInvoice({ contactId, logIds, billId })
    setInvoiceBusy(null)
    if (err) alert(err)
  }

  async function repairWeekBillStatus(contactId: string, ws: string) {
    // Reset logs that were incorrectly set to 'paid' by a prior buggy sync.
    // Only runs on weeks where the bill is paid but ALL logs are 'paid' (no 'approved' remain),
    // meaning cash was not mixed in (or the user explicitly triggers this).
    const weekLogs = timeLogs.filter(l => l.contact_id === contactId && (l.week_start ?? getWeekStart(l.entry_date)) === ws && l.status === 'paid' && !l.xero_bill_id)
    if (!weekLogs.length) return
    const ids = weekLogs.map(l => l.id)
    await sb.from('sub_admin_time_logs').update({ status: 'approved' }).in('id', ids)
    await load()
  }

  // A weekly timesheet day that came from a timesheet the subcontractor sent through their portal: when the day is deleted here, their original entry
  // goes too, otherwise it would reappear on their Timesheets page as if nothing had been removed.
  async function removePortalOrigins(logs: (AdminTimeLog | undefined)[]) {
    const ids = logs.map(l => l?.portal_entry_id).filter(Boolean) as string[]
    if (ids.length > 0) await sb.from('sub_time_entries').delete().in('id', ids)
  }

  async function deleteWeek(contactId: string, ws: string) {
    const weekLogs = timeLogs.filter(l => l.contact_id === contactId && (l.week_start ?? getWeekStart(l.entry_date)) === ws)
    const costIds = weekLogs.map(l => l.job_cost_id).filter(Boolean) as string[]
    const hasCosts = costIds.length > 0
    const msg = hasCosts
      ? `Delete all ${weekLogs.length} time entries for this week?\n\nThis will also remove the ${costIds.length} linked job cost record${costIds.length !== 1 ? 's' : ''} from job tracking.`
      : `Delete all ${weekLogs.length} time entries for this week?`
    if (!confirm(msg)) return
    const ids = weekLogs.map(l => l.id)
    if (ids.length > 0) await sb.from('sub_admin_time_logs').delete().in('id', ids)
    if (costIds.length > 0) await sb.from('job_costs').delete().in('id', costIds)
    await removePortalOrigins(weekLogs)
    await load()
  }

  async function approveWeek(contactId: string, ws: string) {
    const { data: { user } } = await sb.auth.getUser()
    if (!user) return
    const pending = timeLogs.filter(l => l.contact_id === contactId && (l.week_start ?? getWeekStart(l.entry_date)) === ws && l.status === 'pending')
    for (const log of pending) {
      await sb.from('sub_admin_time_logs').update({ status: 'approved' }).eq('id', log.id)
      if (log.job_id && !log.job_cost_id) {
        const cost = await insertJobCost(sb, user.id, {
          jobId: log.job_id, source: 'timesheet', costCategory: isPaye(log.contact_id) ? 'labour' : 'subcontractors',
          supplier: contactName(log.contact_id),
          description: log.notes || `Sub time — ${log.entry_date}`,
          docDate: log.entry_date, docNumber: '',
          netAmount: log.amount, vatAmount: 0, grossAmount: log.amount,
          paymentStatus: 'unpaid', chargeToClient: false,
        })
        if (cost?.id) await sb.from('sub_admin_time_logs').update({ job_cost_id: cost.id }).eq('id', log.id)
      }
    }
    await load()
  }

  // PAYE staff can be marked paid two ways and the screen keeps them apart: in cash, or through
  // payroll ("PAYE"). The method is a separate update so a day can still be marked paid before the
  // paid_method column exists — it then says so, instead of failing silently.
  async function recordPaidMethod(ids: string[], method: PaidMethod) {
    if (ids.length === 0) return
    const { error } = await sb.from('sub_admin_time_logs').update({ paid_method: method }).in('id', ids)
    if (error) setError(`Marked as paid, but couldn't record that it was paid ${method === 'cash' ? 'in cash' : 'through PAYE'}. Run supabase/time-log-paid-method.sql in the Supabase SQL Editor, then mark it again.`)
  }

  async function markWeekPaid(contactId: string, ws: string, method: PaidMethod) {
    const { data: { user } } = await sb.auth.getUser()
    if (!user) return
    // Only days not already paid, so an earlier day paid a different way keeps its own method.
    const weekLogs = timeLogs.filter(l => l.contact_id === contactId && (l.week_start ?? getWeekStart(l.entry_date)) === ws && l.status !== 'paid')
    for (const log of weekLogs) {
      await sb.from('sub_admin_time_logs').update({ status: 'paid', paid_date: ukToday() }).eq('id', log.id)
      if (log.job_id) {
        if (log.job_cost_id) {
          await sb.from('job_costs').update({ payment_status: 'paid' }).eq('id', log.job_cost_id)
        } else {
          const cost = await insertJobCost(sb, user.id, {
            jobId: log.job_id, source: 'timesheet', costCategory: isPaye(log.contact_id) ? 'labour' : 'subcontractors',
            supplier: contactName(log.contact_id),
            description: log.notes || `Sub time — ${log.entry_date}`,
            docDate: log.entry_date, docNumber: '',
            netAmount: log.amount, vatAmount: 0, grossAmount: log.amount,
            paymentStatus: 'paid', chargeToClient: false,
          })
          if (cost?.id) await sb.from('sub_admin_time_logs').update({ job_cost_id: cost.id }).eq('id', log.id)
        }
      }
    }
    await recordPaidMethod(weekLogs.map(l => l.id), method)
    await load()
  }

  async function markDayPaid(log: AdminTimeLog, method: PaidMethod) {
    const { data: { user } } = await sb.auth.getUser()
    if (!user) return
    await sb.from('sub_admin_time_logs').update({ status: 'paid', paid_date: ukToday() }).eq('id', log.id)
    if (log.job_id) {
      if (log.job_cost_id) {
        await sb.from('job_costs').update({ payment_status: 'paid' }).eq('id', log.job_cost_id)
      } else {
        const cost = await insertJobCost(sb, user.id, {
          jobId: log.job_id, source: 'timesheet', costCategory: isPaye(log.contact_id) ? 'labour' : 'subcontractors',
          supplier: contactName(log.contact_id),
          description: log.notes || `Sub time — ${log.entry_date}`,
          docDate: log.entry_date, docNumber: '',
          netAmount: log.amount, vatAmount: 0, grossAmount: log.amount,
          paymentStatus: 'paid', chargeToClient: false,
        })
        if (cost?.id) await sb.from('sub_admin_time_logs').update({ job_cost_id: cost.id }).eq('id', log.id)
      }
    }
    await recordPaidMethod([log.id], method)
    await load()
  }

  async function pushDayToXero(log: AdminTimeLog) {
    setXeroPushingLog(log.id)
    setError('')
    try {
      const { data: { user } } = await sb.auth.getUser()
      if (!user) return
      if (log.status === 'pending') {
        await sb.from('sub_admin_time_logs').update({ status: 'approved' }).eq('id', log.id)
        if (log.job_id && !log.job_cost_id) {
          const cost = await insertJobCost(sb, user.id, {
            jobId: log.job_id, source: 'timesheet', costCategory: isPaye(log.contact_id) ? 'labour' : 'subcontractors',
            supplier: contactName(log.contact_id),
            description: log.notes || `Sub time — ${log.entry_date}`,
            docDate: log.entry_date, docNumber: '',
            netAmount: log.amount, vatAmount: 0, grossAmount: log.amount,
            paymentStatus: 'unpaid', chargeToClient: false,
          })
          if (cost?.id) await sb.from('sub_admin_time_logs').update({ job_cost_id: cost.id }).eq('id', log.id)
        }
      }
      const res = await fetch('/api/xero/push-time-log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ logId: log.id }) })
      const data = await res.json() as { xeroBillId?: string; error?: string }
      if (!res.ok || data.error) { setError(data.error ?? 'Xero push failed'); return }
      await load()
    } catch {
      setError('Network error — could not push to Xero')
    } finally {
      setXeroPushingLog(null)
    }
  }

  async function pushWeekToXero(contactId: string, ws: string) {
    const key = `${contactId}_${ws}`
    setXeroPushingLog(key)
    setError('')
    const { data: { user } } = await sb.auth.getUser()
    if (!user) { setXeroPushingLog(null); return }
    // Only entries not already individually pushed or cash-paid
    const weekLogs = timeLogs.filter(l => l.contact_id === contactId && (l.week_start ?? getWeekStart(l.entry_date)) === ws && !l.xero_bill_id && l.status !== 'paid')
    if (weekLogs.length === 0) { setError('No unpaid entries to push to Xero'); setXeroPushingLog(null); return }
    // Approve any still-pending entries and create their job costs first
    for (const log of weekLogs) {
      if (log.status === 'pending') {
        await sb.from('sub_admin_time_logs').update({ status: 'approved' }).eq('id', log.id)
        if (log.job_id && !log.job_cost_id) {
          const cost = await insertJobCost(sb, user.id, {
            jobId: log.job_id, source: 'timesheet', costCategory: isPaye(log.contact_id) ? 'labour' : 'subcontractors',
            supplier: contactName(log.contact_id),
            description: log.notes || `Sub time — ${log.entry_date}`,
            docDate: log.entry_date, docNumber: '',
            netAmount: log.amount, vatAmount: 0, grossAmount: log.amount,
            paymentStatus: 'unpaid', chargeToClient: false,
          })
          if (cost?.id) await sb.from('sub_admin_time_logs').update({ job_cost_id: cost.id }).eq('id', log.id)
        }
      }
    }
    try {
      const res = await fetch('/api/xero/push-time-log-week', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contactId, weekStart: ws, logIds: weekLogs.map(l => l.id) }) })
      const data = await res.json() as { xeroBillId?: string; error?: string }
      if (!res.ok || data.error) { setError(data.error ?? 'Xero push failed'); return }
      await load()
    } catch {
      setError('Network error — could not push to Xero')
    } finally {
      setXeroPushingLog(null)
    }
  }

  async function fixMissingCosts() {
    const { data: { user } } = await sb.auth.getUser()
    if (!user) return
    setFixingCosts(true)
    let count = 0

    // Pass 1: create costs for logs with job_id but no job_cost_id
    const toCreate = timeLogs.filter(l => l.job_id && !l.job_cost_id && (l.status === 'approved' || l.status === 'paid'))
    for (const log of toCreate) {
      const cost = await insertJobCost(sb, user.id, {
        jobId: log.job_id!, source: 'timesheet', costCategory: isPaye(log.contact_id) ? 'labour' : 'subcontractors',
        supplier: contactName(log.contact_id),
        description: log.notes || `Sub time — ${log.entry_date}`,
        docDate: log.entry_date, docNumber: '',
        netAmount: log.amount, vatAmount: 0, grossAmount: log.amount,
        paymentStatus: log.status === 'paid' ? 'paid' : 'unpaid', chargeToClient: false,
      })
      if (cost?.id) {
        await sb.from('sub_admin_time_logs').update({ job_cost_id: cost.id }).eq('id', log.id)
        count++
      }
    }

    // Pass 2: sync job_id on existing costs where it may be null or stale
    // Groups logs by job_id so we can batch-update their linked costs
    const toSync = timeLogs.filter(l => l.job_id && l.job_cost_id && (l.status === 'approved' || l.status === 'paid'))
    const jobGroups = new Map<string, string[]>()
    for (const log of toSync) {
      const jid = log.job_id!
      if (!jobGroups.has(jid)) jobGroups.set(jid, [])
      jobGroups.get(jid)!.push(log.job_cost_id!)
    }
    for (const [jobId, costIds] of jobGroups.entries()) {
      // Only update costs that don't already have this job_id (avoids unnecessary writes)
      const { count: updated } = await sb.from('job_costs')
        .update({ job_id: jobId })
        .in('id', costIds)
        .or(`job_id.is.null,job_id.neq.${jobId}`)
      count += (updated ?? 0)
    }

    setFixingCosts(false)
    await load()
    if (count > 0) alert(`Fixed ${count} job cost link${count === 1 ? '' : 's'}`)
    else alert('No job cost issues found')
  }

  async function fixLabourCategories() {
    setFixingLabour(true)
    // Collect names of all Direct Labour contacts
    const labourNames = clients.filter(c => c.isPaye).map(c => c.name).filter(Boolean)
    if (labourNames.length === 0) { setFixingLabour(false); alert('No contacts marked as Direct Labour'); return }
    // Also collect job_cost_ids directly linked via time log back-references
    const linkedIds = [...new Set(
      timeLogs.filter(l => l.job_cost_id && isPaye(l.contact_id)).map(l => l.job_cost_id!)
    )]
    // Update by supplier name (covers portal entries with no job_cost_id back-ref)
    await sb.from('job_costs')
      .update({ cost_category: 'labour' })
      .in('supplier', labourNames)
      .eq('cost_category', 'subcontractors')
      .eq('source', 'timesheet')
    // Update by linked IDs (belt-and-braces for admin time logs)
    if (linkedIds.length > 0) {
      await sb.from('job_costs')
        .update({ cost_category: 'labour' })
        .in('id', linkedIds)
        .eq('cost_category', 'subcontractors')
    }
    setFixingLabour(false)
    alert('Done — job costs for Direct Labour contacts reclassified to Labour')
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  if (loading) return <div style={{ padding: 32, textAlign: 'center', opacity: 0.5 }}>Loading subcontractors…</div>

  const card = (label: string, value: string, sub?: string) => (
    <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: '16px 20px', minWidth: 150 }}>
      <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color: '#111827' }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>{sub}</div>}
    </div>
  )

  const btn = (label: string, onClick: () => void, variant: 'primary' | 'ghost' | 'danger' = 'ghost', small = false) => (
    <button onClick={onClick} style={{
      fontSize: small ? 11 : 13, padding: small ? '3px 8px' : '7px 14px',
      background: variant === 'primary' ? '#111827' : variant === 'danger' ? '#fee2e2' : '#f9fafb',
      color: variant === 'primary' ? '#fff' : variant === 'danger' ? '#dc2626' : '#374151',
      border: `1px solid ${variant === 'primary' ? '#111827' : variant === 'danger' ? '#fca5a5' : '#d1d5db'}`,
      borderRadius: 5, cursor: 'pointer',
    }}>{label}</button>
  )

  const missingCostCount = timeLogs.filter(l => l.job_id && !l.job_cost_id && (l.status === 'approved' || l.status === 'paid')).length
  const hasJobCosts = timeLogs.some(l => l.job_id && (l.status === 'approved' || l.status === 'paid'))

  return (
    <div className="sub-page" style={{ padding: '24px 24px 80px' }}>
      {/* Touch-only header + numbers (hidden on desktop) */}
      <div className="tp-head">
        <div>
          <div className="tp-kicker">{settings.name}</div>
          <h1 className="tp-title">Subcontractors</h1>
        </div>
        <button className="tp-btn" onClick={() => openWeekSheet()}>+ Log Time</button>
      </div>
      <div className="tp-stats sub-stats">
        <div className="tp-stat"><span>Active contracts</span><b>{activeContracts.length}</b><em>sub contracts</em></div>
        <div className="tp-stat"><span>Contracted</span><b>{fmt(totalFixedContracted)}</b><em>{fmt(totalFixedPaid)} paid</em></div>
        <div className="tp-stat"><span>Outstanding</span><b>{fmt(totalFixedContracted - totalFixedPaid)}</b><em>unpaid payments</em></div>
        <div className="tp-stat"><span>Rate logged</span><b>{fmt(totalRateLogged)}</b><em>from time entries</em></div>
      </div>
      {/* Summary */}
      <div className="tp-hide" style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
        {card('Active Contracts', String(activeContracts.length), 'sub contracts')}
        {card('Fixed — Contracted', fmt(totalFixedContracted), `${fmt(totalFixedPaid)} paid`)}
        {card('Fixed — Outstanding', fmt(totalFixedContracted - totalFixedPaid), 'unpaid payments')}
        {card('Rate — Logged', fmt(totalRateLogged), 'from time entries')}
      </div>

      {/* Toolbar */}
      <div className="sub-toolbar" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 20 }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search subcontractor / job…"
          style={{ flex: 1, minWidth: 180, padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13 }} />

        <select value={jobFilter} onChange={e => setJobFilter(e.target.value)}
          style={{ padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13 }}>
          <option value="">All Jobs</option>
          {jobs.map(j => <option key={j.id} value={j.id}>{j.client ? `${j.client} — ${jobDisplayTitle(j)}` : jobDisplayTitle(j)}</option>)}
        </select>

        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
          style={{ padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13 }}>
          <option value="">All Types</option>
          <option value="rate">Day Rate</option>
          <option value="fixed">Fixed Price</option>
        </select>

        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          style={{ padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13 }}>
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <button onClick={() => { setNewContactForm({ name: '', email: '', phone: '' }); setNewContactModal(true) }} style={{ padding: '8px 16px', background: '#fff', color: '#374151', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap' }}>
          + New Contact
        </button>
        <button onClick={openNewContract} style={{ padding: '8px 16px', background: '#111827', color: '#fff', border: 'none', borderRadius: 6, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap' }}>
          📋 Fixed Quote
        </button>
        <button className="tp-hide" onClick={() => openWeekSheet()} style={{ padding: '8px 16px', background: '#1d4ed8', color: '#fff', border: 'none', borderRadius: 6, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap' }}>
          ⏱ Log Time
        </button>
        {hasJobCosts && (
          <button onClick={fixMissingCosts} disabled={fixingCosts} style={{ padding: '8px 12px', background: '#fef3c7', border: '1px solid #fcd34d', color: '#92400e', borderRadius: 6, fontSize: 12, cursor: 'pointer', fontWeight: 600, whiteSpace: 'nowrap', opacity: fixingCosts ? 0.6 : 1 }}>
            {fixingCosts ? 'Fixing…' : missingCostCount > 0 ? `⚠ Fix ${missingCostCount} missing cost${missingCostCount === 1 ? '' : 's'}` : '🔧 Sync job costs'}
          </button>
        )}
        <button onClick={fixLabourCategories} disabled={fixingLabour} style={{ padding: '8px 12px', background: '#ede9fe', border: '1px solid #c4b5fd', color: '#5b21b6', borderRadius: 6, fontSize: 12, cursor: 'pointer', fontWeight: 600, whiteSpace: 'nowrap', opacity: fixingLabour ? 0.6 : 1 }}>
          {fixingLabour ? 'Fixing…' : '🔧 Fix Labour categories'}
        </button>
      </div>

      {error && <div style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5', borderRadius: 6, padding: '10px 14px', marginBottom: 16, fontSize: 13 }}>{error}</div>}
      {approvedNote && (
        <div style={{ background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0', borderRadius: 6, padding: '10px 14px', marginBottom: 16, fontSize: 13, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <span style={{ flex: 1 }}>✓ {approvedNote}</span>
          <button onClick={() => setApprovedNote('')} style={{ border: 'none', background: 'none', color: '#166534', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}>×</button>
        </div>
      )}

      {/* ── Direct portal submissions (no contract) ─────────── */}
      {(() => {
        const direct = timeEntries.filter(e => !e.sub_contract_id && (e.status === 'submitted' || e.status === 'queried'))
        if (!direct.length) return null
        return (
          <div style={{ marginBottom: 24, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '12px 16px' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#92400e', marginBottom: 10 }}>
              ⏳ Portal Timesheets Pending Review ({direct.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {direct.map(e => {
                const subLabel = contactName(e.contact_id)
                const jName = jobName(e.job_id)
                const calc = payForEntry(e, ratesOf(e.contact_id))
                return (
                  <div key={e.id} style={{ background: '#fff', border: '1px solid #fde68a', borderRadius: 8, padding: '10px 12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, fontSize: 12, color: '#374151' }}>{subLabel}</span>
                      <span style={{ fontSize: 11, color: '#6b7280' }}>→ {jName}</span>
                      <span style={{ fontSize: 12, color: '#111827', fontWeight: 600 }}>{e.entry_date}</span>
                      {e.start_time && e.finish_time
                        ? <span style={{ fontSize: 12, color: '#374151' }}>{timesWords(e.start_time, e.finish_time, e.break_mins ?? 0)}</span>
                        : <span style={{ fontSize: 11, color: '#9a3412' }}>no start and finish times</span>}
                    </div>
                    {e.notes && <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 6 }}>{e.notes}</div>}
                    {queryBlock(e)}
                    <SubPendingPay hours={hoursOfEntry(e)} calc={calc} rates={ratesOf(e.contact_id)} typed={payEdits[e.id]}
                      onType={v => setPayEdits(p => { const n = { ...p }; if (v === undefined) delete n[e.id]; else n[e.id] = v; return n })} />
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <button
                        disabled={approvingEntry === e.id}
                        onClick={() => approveDirectEntry(e)}
                        style={{ fontSize: 11, padding: '3px 10px', background: '#dcfce7', color: '#16a34a', border: '1px solid #86efac', borderRadius: 5, cursor: 'pointer', fontWeight: 600, opacity: approvingEntry === e.id ? 0.5 : 1 }}
                      >
                        {approvingEntry === e.id ? '…' : `✓ Approve ${fmt((payEdits[e.id] ?? '').trim() === '' ? calc?.amount ?? 0 : Number(payEdits[e.id]) || 0)}`}
                      </button>
                      <button
                        onClick={() => toggleNotes(e.id)}
                        style={{ fontSize: 11, padding: '3px 10px', background: '#ffedd5', color: '#9a3412', border: '1px solid #fdba74', borderRadius: 5, cursor: 'pointer', fontWeight: 600 }}
                      >
                        💬 Query
                      </button>
                      <button
                        onClick={() => updateEntryStatus(e.id, 'rejected', entryNotes[e.id] ?? '')}
                        style={{ fontSize: 11, padding: '3px 10px', background: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5', borderRadius: 5, cursor: 'pointer', fontWeight: 600 }}
                      >
                        ✕ Reject
                      </button>
                    </div>
                    {notesOpen.has(e.id) && (
                      <div style={{ marginTop: 6, display: 'flex', gap: 6 }}>
                        <input
                          value={entryNotes[e.id] ?? ''}
                          onChange={ev => setEntryNotes(prev => ({ ...prev, [e.id]: ev.target.value }))}
                          placeholder="Message to subcontractor…"
                          style={{ flex: 1, padding: '5px 8px', border: '1px solid #d1d5db', borderRadius: 5, fontSize: 12 }}
                          onKeyDown={ev => { if (ev.key === 'Enter') updateEntryStatus(e.id, 'queried', entryNotes[e.id] ?? '') }}
                        />
                        <button
                          onClick={() => updateEntryStatus(e.id, 'queried', entryNotes[e.id] ?? '')}
                          style={{ fontSize: 11, padding: '5px 10px', background: '#ffedd5', color: '#9a3412', border: '1px solid #fdba74', borderRadius: 5, cursor: 'pointer', fontWeight: 600 }}
                        >
                          Send
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )
      })()}

      {/* Contract list */}
      {filtered.length === 0 && (
        <div style={{ textAlign: 'center', padding: 48, color: '#9ca3af', fontSize: 14 }}>
          No sub contracts found.{contracts.length === 0 ? ' Add your first contract above.' : ''}
        </div>
      )}

      {filtered.map(c => {
        const isOpen = expanded.has(c.id)
        const subName = contactName(c.contact_id)
        const jName = jobName(c.job_id)
        const entries = contractEntries(c.id)
        const cStages = contractStages(c.id)
        const total = c.type === 'rate' ? rateTotal(c) : stageTotal(c.id)
        const paid = c.type === 'fixed' ? stagePaid(c.id) : null
        const rateLabel = c.rate_type === 'hourly' ? 'hr' : 'day'

        const statusColors: Record<string, string> = { active: '#dcfce7', completed: '#dbeafe', cancelled: '#f3f4f6' }
        const statusTextColors: Record<string, string> = { active: '#16a34a', completed: '#2563eb', cancelled: '#6b7280' }

        return (
          <div key={c.id} className="sub-contract" style={{ border: '1px solid #e5e7eb', borderRadius: 8, marginBottom: 12, background: '#fff', overflow: 'hidden' }}>
            {/* Contract header row */}
            <div className="sub-ch" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', cursor: 'pointer' }} onClick={() => toggle(c.id)}>
              <span style={{ color: '#9ca3af', fontSize: 16, transform: isOpen ? 'rotate(90deg)' : 'none', display: 'inline-block', transition: 'transform 0.15s' }}>▶</span>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14, color: '#111827', marginBottom: 2 }}>{subName}</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>
                  {jName !== '—' && <span style={{ marginRight: 8 }}>📋 {jName}</span>}
                  <span style={{ marginRight: 8 }}>{c.description}</span>
                </div>
              </div>

              <div style={{ textAlign: 'right', marginRight: 8 }}>
                <div style={{ fontWeight: 600, fontSize: 13, color: '#111827' }}>
                  {c.type === 'rate'
                    ? `${fmt(c.rate_amount ?? 0)}/${rateLabel} · ${fmt(total)} logged`
                    : paid !== null
                      ? `${fmt(paid)} / ${fmt(c.quoted_amount ?? 0)} paid`
                      : fmt(c.quoted_amount ?? 0)}
                </div>
                <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>
                  {c.type === 'rate' ? `${entries.length} entr${entries.length === 1 ? 'y' : 'ies'}` : `${cStages.length} payment${cStages.length === 1 ? '' : 's'}`}
                </div>
              </div>

              <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 10, background: statusColors[c.status] ?? '#f3f4f6', color: statusTextColors[c.status] ?? '#6b7280', fontWeight: 500, whiteSpace: 'nowrap' }}>
                {c.status}
              </span>

              <div className="sub-ch-btns" style={{ display: 'flex', gap: 6 }} onClick={e => e.stopPropagation()}>
                <button
                  title="Send subcontractor portal invite"
                  disabled={portalInviting === c.id}
                  onClick={() => sendPortalInvite(c.id, c.contact_id)}
                  style={{ fontSize: 11, padding: '3px 8px', border: '1px solid #d1d5db', borderRadius: 5, background: portalInviteSent.has(c.id) ? '#dcfce7' : '#fff', color: portalInviteSent.has(c.id) ? '#16a34a' : '#374151', cursor: 'pointer', fontWeight: 600 }}
                >
                  {portalInviting === c.id ? '…' : portalInviteSent.has(c.id) ? '✓ Invited' : '🔗 Portal'}
                </button>
                {btn('Edit', () => openEditContract(c), 'ghost', true)}
                {btn('Del', () => deleteContract(c.id), 'danger', true)}
              </div>
            </div>

            {/* Expanded content */}
            {isOpen && (
              <div className="sub-exp" style={{ borderTop: '1px solid #f3f4f6', padding: '14px 16px', background: '#fafafa' }}>
                {c.type === 'rate' ? (
                  <>
                    {/* ── Pending Review section ────────────────────────── */}
                    {(() => {
                      const pending = entries.filter(e => e.status === 'submitted' || e.status === 'queried')
                      if (!pending.length) return null
                      return (
                        <div style={{ marginBottom: 14, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '10px 12px' }}>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#92400e', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            ⏳ Pending Review ({pending.length})
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {pending.map(e => (
                              <div key={e.id} style={{ background: '#fff', border: '1px solid #fde68a', borderRadius: 6, padding: '8px 10px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                                  <span style={{ fontSize: 12, fontWeight: 600, color: '#374151' }}>{e.entry_date}</span>
                                  <span style={{ fontSize: 12, color: '#111827', fontWeight: 700 }}>{c.rate_type === 'daily' && e.submitted_by === 'subcontractor' ? hoursWords(contractPay(e, c)?.hours ?? 0) : `${e.units} ${rateLabel}`}</span>
                                  <span style={{ fontSize: 12, color: '#111827' }}>= {fmt(entryWorth(e, c))}</span>
                                  {e.start_time && e.finish_time && (
                                    <span style={{ fontSize: 11, color: '#9ca3af' }}>{e.start_time.slice(0,5)}–{e.finish_time.slice(0,5)}{e.break_mins > 0 ? ` (${e.break_mins}min break)` : ''}</span>
                                  )}
                                </div>
                                {e.notes && <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 6 }}>{e.notes}</div>}
                                {queryBlock(e)}
                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                                  <button
                                    disabled={approvingEntry === e.id}
                                    onClick={() => approveEntry(e, c)}
                                    style={{ fontSize: 11, padding: '3px 10px', background: '#dcfce7', color: '#16a34a', border: '1px solid #86efac', borderRadius: 5, cursor: 'pointer', fontWeight: 600, opacity: approvingEntry === e.id ? 0.5 : 1 }}
                                  >
                                    {approvingEntry === e.id ? '…' : '✓ Approve'}
                                  </button>
                                  <button
                                    onClick={() => toggleNotes(e.id)}
                                    style={{ fontSize: 11, padding: '3px 10px', background: '#ffedd5', color: '#9a3412', border: '1px solid #fdba74', borderRadius: 5, cursor: 'pointer', fontWeight: 600 }}
                                  >
                                    💬 Query
                                  </button>
                                  <button
                                    onClick={() => updateEntryStatus(e.id, 'rejected', entryNotes[e.id] ?? '')}
                                    style={{ fontSize: 11, padding: '3px 10px', background: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5', borderRadius: 5, cursor: 'pointer', fontWeight: 600 }}
                                  >
                                    ✕ Reject
                                  </button>
                                </div>
                                {notesOpen.has(e.id) && (
                                  <div style={{ marginTop: 6, display: 'flex', gap: 6 }}>
                                    <input
                                      value={entryNotes[e.id] ?? ''}
                                      onChange={ev => setEntryNotes(prev => ({ ...prev, [e.id]: ev.target.value }))}
                                      placeholder="Message to subcontractor…"
                                      style={{ flex: 1, padding: '5px 8px', border: '1px solid #d1d5db', borderRadius: 5, fontSize: 12 }}
                                      onKeyDown={ev => { if (ev.key === 'Enter') updateEntryStatus(e.id, 'queried', entryNotes[e.id] ?? '') }}
                                    />
                                    <button
                                      onClick={() => updateEntryStatus(e.id, 'queried', entryNotes[e.id] ?? '')}
                                      style={{ fontSize: 11, padding: '5px 10px', background: '#ffedd5', color: '#9a3412', border: '1px solid #fdba74', borderRadius: 5, cursor: 'pointer', fontWeight: 600 }}
                                    >
                                      Send
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )
                    })()}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: '#374151' }}>Time Entries ({c.rate_type === 'hourly' ? 'hours' : 'days'})</div>
                      <button onClick={() => openNewEntry(c.id)} style={{ fontSize: 11, padding: '4px 10px', background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: 5, cursor: 'pointer' }}>+ Log Time</button>
                    </div>
                    {entries.length === 0 && <div style={{ fontSize: 12, color: '#9ca3af', marginBottom: 8 }}>No entries yet.</div>}
                    {entries.length > 0 && (
                      <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse', marginBottom: 10 }}>
                        <thead>
                          <tr style={{ color: '#6b7280', borderBottom: '1px solid #e5e7eb' }}>
                            <th style={{ textAlign: 'left', padding: '4px 8px', fontWeight: 500 }}>Date</th>
                            <th style={{ textAlign: 'right', padding: '4px 8px', fontWeight: 500 }}>Units</th>
                            <th style={{ textAlign: 'right', padding: '4px 8px', fontWeight: 500 }}>Amount</th>
                            <th style={{ textAlign: 'left', padding: '4px 8px', fontWeight: 500 }}>Notes</th>
                            <th style={{ textAlign: 'left', padding: '4px 8px', fontWeight: 500 }}>Status</th>
                            <th style={{ padding: '4px 4px' }}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {entries.filter(e => e.status !== 'submitted' && e.status !== 'queried').map(e => (
                            <tr key={e.id} style={{ borderBottom: '1px solid #f3f4f6', background: e.status === 'rejected' ? '#fff5f5' : 'transparent' }}>
                              <td style={{ padding: '5px 8px' }}>{e.entry_date}</td>
                              <td style={{ padding: '5px 8px', textAlign: 'right' }}>{e.units} {rateLabel}</td>
                              <td style={{ padding: '5px 8px', textAlign: 'right', fontWeight: 500 }}>{fmt(entryWorth(e, c))}</td>
                              <td style={{ padding: '5px 8px', color: '#6b7280' }}>
                                {e.notes}
                                {e.admin_notes && <div style={{ fontSize: 10, color: '#9a3412', marginTop: 2 }}>💬 {e.admin_notes}</div>}
                              </td>
                              <td style={{ padding: '5px 8px' }}>
                                {e.submitted_by === 'subcontractor'
                                  ? <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 9, background: e.status === 'approved' ? '#dcfce7' : e.status === 'rejected' ? '#fee2e2' : '#f1f5f9', color: e.status === 'approved' ? '#16a34a' : e.status === 'rejected' ? '#dc2626' : '#64748b', fontWeight: 600 }}>{e.status}</span>
                                  : null}
                              </td>
                              <td style={{ padding: '5px 4px' }}>
                                <button onClick={() => deleteEntry(e.id)} style={{ fontSize: 10, padding: '2px 6px', background: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5', borderRadius: 4, cursor: 'pointer' }}>✕</button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', fontSize: 13, fontWeight: 600, color: '#111827' }}>
                      Total: {fmt(total)}
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: '#374151' }}>Payments</div>
                      <button onClick={() => openNewStage(c.id)} style={{ fontSize: 11, padding: '4px 10px', background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: 5, cursor: 'pointer' }}>+ Add Payment</button>
                    </div>
                    {cStages.length === 0 && <div style={{ fontSize: 12, color: '#9ca3af', marginBottom: 8 }}>No payments yet. Click "+ Add Payment" to plan one, or to record one you have already made.</div>}
                    {cStages.length > 0 && (
                      <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse', marginBottom: 10 }}>
                        <thead>
                          <tr style={{ color: '#6b7280', borderBottom: '1px solid #e5e7eb' }}>
                            <th style={{ textAlign: 'left', padding: '4px 8px', fontWeight: 500 }}>Description</th>
                            <th style={{ textAlign: 'right', padding: '4px 8px', fontWeight: 500 }}>Amount</th>
                            <th style={{ textAlign: 'left', padding: '4px 8px', fontWeight: 500 }}>Due</th>
                            <th style={{ textAlign: 'left', padding: '4px 8px', fontWeight: 500 }}>Paid</th>
                            <th style={{ textAlign: 'center', padding: '4px 8px', fontWeight: 500 }}>Xero</th>
                            <th style={{ padding: '4px 4px' }}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {cStages.map(s => (
                            <tr key={s.id} style={{ borderBottom: '1px solid #f3f4f6', background: s.paid_date ? '#f0fdf4' : 'transparent' }}>
                              <td style={{ padding: '5px 8px' }}>{s.description}</td>
                              <td style={{ padding: '5px 8px', textAlign: 'right', fontWeight: 500 }}>{fmt(Number(s.amount))}</td>
                              <td style={{ padding: '5px 8px', color: '#6b7280' }}>{s.due_date ?? '—'}</td>
                              <td style={{ padding: '5px 8px' }}>
                                {s.paid_date
                                  ? (
                                    <span style={{ color: '#16a34a', fontWeight: 500 }}>
                                      ✓ {s.paid_date}
                                      {s.payment_method && (
                                        <span style={{ display: 'block', fontWeight: 400, fontSize: 11, color: '#6b7280' }}>
                                          {STAGE_PAYMENT_METHODS[s.payment_method]}
                                        </span>
                                      )}
                                      {s.job_cost_id && (
                                        <span style={{ display: 'inline-block', marginTop: 2, fontSize: 10, padding: '1px 5px', borderRadius: 6, background: '#dcfce7', color: '#166534', fontWeight: 600 }}>
                                          ✓ On job
                                        </span>
                                      )}
                                    </span>
                                  )
                                  : <button onClick={() => openMarkPaid(s)} title="Record this payment as paid" style={{ fontSize: 11, padding: '2px 8px', background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}>Mark paid</button>}
                              </td>
                              <td style={{ padding: '5px 8px', textAlign: 'center' }}>
                                {s.xero_bill_id
                                  ? <span style={{ fontSize: 11, color: '#16a34a', fontWeight: 500 }}>✓ Synced</span>
                                  : (
                                    <button onClick={() => pushStageToXero(s)} disabled={xeroPushing === s.id}
                                      style={{ fontSize: 11, padding: '2px 8px', background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: 4, cursor: 'pointer', opacity: xeroPushing === s.id ? 0.5 : 1 }}>
                                      {xeroPushing === s.id ? '…' : '→ Xero'}
                                    </button>
                                  )}
                              </td>
                              <td style={{ padding: '5px 4px', whiteSpace: 'nowrap' }}>
                                <button onClick={() => openEditStage(s)} style={{ fontSize: 10, padding: '2px 6px', background: '#f9fafb', color: '#374151', border: '1px solid #d1d5db', borderRadius: 4, cursor: 'pointer', marginRight: 4 }}>✎</button>
                                <button onClick={() => deleteStage(s)} style={{ fontSize: 10, padding: '2px 6px', background: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5', borderRadius: 4, cursor: 'pointer' }}>✕</button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 20, fontSize: 13 }}>
                      <span style={{ color: '#6b7280' }}>Paid: <strong style={{ color: '#16a34a' }}>{fmt(paid ?? 0)}</strong></span>
                      <span style={{ color: '#6b7280' }}>Quoted: <strong style={{ color: '#111827' }}>{fmt(c.quoted_amount ?? 0)}</strong></span>
                      <span style={{ color: '#6b7280' }}>Outstanding: <strong style={{ color: '#dc2626' }}>{fmt((c.quoted_amount ?? 0) - (paid ?? 0))}</strong></span>
                    </div>
                  </>
                )}

                {/* Quote document */}
                <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                  <span style={{ color: '#6b7280' }}>📄 Quote:</span>
                  {c.quote_document_id ? (
                    <>
                      <button onClick={() => viewQuoteDoc(c.quote_document_id!)}
                        style={{ fontSize: 11, padding: '2px 8px', background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: 4, cursor: 'pointer' }}>
                        View document
                      </button>
                      <button onClick={() => unlinkQuoteDoc(c.id)}
                        style={{ fontSize: 11, padding: '2px 6px', background: 'none', color: '#9ca3af', border: 'none', cursor: 'pointer' }}>
                        Unlink
                      </button>
                    </>
                  ) : (
                    <span style={{ color: '#9ca3af', fontStyle: 'italic' }}>None — open the document in Document Inbox and link it to this contract</span>
                  )}
                </div>

                {c.notes && <div style={{ marginTop: 8, fontSize: 12, color: '#6b7280', fontStyle: 'italic' }}>📝 {c.notes}</div>}
              </div>
            )}
          </div>
        )
      })}

      {/* ── Admin Time Logs — weekly timesheets ──────────────────── */}
      {(() => {
        const filteredLogs = timeLogs.filter(l => !logFilter || l.contact_id === logFilter)
        const weekGroupMap = new Map<string, { contactId: string; ws: string; logs: AdminTimeLog[] }>()
        for (const log of filteredLogs) {
          const ws = log.week_start ?? getWeekStart(log.entry_date)
          const key = `${log.contact_id}_${ws}`
          if (!weekGroupMap.has(key)) weekGroupMap.set(key, { contactId: log.contact_id, ws, logs: [] })
          weekGroupMap.get(key)!.logs.push(log)
        }
        const weekGroups = [...weekGroupMap.values()].sort((a, b) => b.ws.localeCompare(a.ws))
        // One section per week (newest first), the subcontractors' timesheets for that week under it, in name order
        const weekSections: { ws: string; groups: typeof weekGroups }[] = []
        for (const g of weekGroups) {
          let sec = weekSections.find(x => x.ws === g.ws)
          if (!sec) { sec = { ws: g.ws, groups: [] }; weekSections.push(sec) }
          sec.groups.push(g)
        }
        for (const sec of weekSections) sec.groups.sort((a, b) => contactName(a.contactId).localeCompare(contactName(b.contactId)))
        return (
          <div className="sub-weeks" style={{ marginTop: 40, borderTop: '2px solid #e5e7eb', paddingTop: 28 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: '#111827' }}>⏱ Weekly Timesheets</div>
                <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
                  {weekGroups.length} week{weekGroups.length === 1 ? '' : 's'} · Total payable: {fmt(timeLogs.reduce((s, l) => s + Number(l.amount), 0))}
                </div>
              </div>
              <select value={logFilter} onChange={e => setLogFilter(e.target.value)}
                style={{ padding: '7px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 12 }}>
                <option value="">All subs</option>
                {subs.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>

            {weekGroups.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 32, color: '#9ca3af', fontSize: 14, border: '1px dashed #d1d5db', borderRadius: 8 }}>
                No time logs yet. Click &quot;Log Time&quot; or &quot;⏱ Log Time&quot; in the toolbar to enter the first weekly timesheet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 30 }}>
                {weekSections.map(section => {
                  const secLogs = section.groups.flatMap(g => g.logs)
                  const secTotal = secLogs.reduce((t, l) => t + Number(l.amount), 0)
                  const secPending = secLogs.filter(l => l.status === 'pending').length
                  const secClosed = closedWeeks.has(section.ws)
                  return (
                  <div key={section.ws} className="sub-week-section">
                    {/* The week's heading: its dates, how many people and days, and the week's total */}
                    <div
                      onClick={() => setClosedWeeks(prev => { const n = new Set(prev); n.has(section.ws) ? n.delete(section.ws) : n.add(section.ws); return n })}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, cursor: 'pointer', padding: '9px 14px', marginBottom: secClosed ? 0 : 10, background: '#eef2f7', borderLeft: '4px solid #7ab533', borderRadius: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 11, color: '#64748b' }}>{secClosed ? '▶' : '▼'}</span>
                        <span style={{ fontSize: 15, fontWeight: 800, color: '#111827' }}>Week of {fmtWeekRange(section.ws)}</span>
                        <span style={{ fontSize: 12, color: '#6b7280' }}>{section.groups.length} {section.groups.length === 1 ? 'person' : 'people'} · {secLogs.length} day{secLogs.length === 1 ? '' : 's'}</span>
                        {secPending > 0 && <span style={{ fontSize: 11, padding: '1px 7px', borderRadius: 10, background: '#fef9c3', color: '#854d0e', fontWeight: 600 }}>⏳ {secPending} pending</span>}
                      </div>
                      <span style={{ fontSize: 15, fontWeight: 800, fontFamily: 'monospace', color: '#111827' }} title="Everything logged for this week">{fmt(secTotal)}</span>
                    </div>
                    {!secClosed && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {section.groups.map(({ contactId, ws, logs }) => {
                  const key = `${contactId}_${ws}`
                  const subName = contactName(contactId)
                  const total = logs.reduce((s, l) => s + Number(l.amount), 0)
                  const allApproved = logs.every(l => l.status !== 'pending')
                  const allPaid = logs.every(l => l.status === 'paid')
                  const anyXero = logs.some(l => l.xero_bill_id)
                  const wb = weekBill(contactId, ws)
                  const billPaid = wb?.status === 'paid'
                  const billSent = !!wb && wb.status !== 'paid'
                  const cashCount = logs.filter(l => l.status === 'paid' && !l.xero_bill_id).length
                  const paidBy = (m: PaidMethod | null) => logs.filter(l => l.status === 'paid' && !l.xero_bill_id && (l.paid_method ?? null) === m).length
                  const pendingCount = logs.filter(l => l.status === 'pending').length
                  const approvedCount = logs.filter(l => l.status === 'approved' && !l.xero_bill_id).length
                  const billableCount = logs.filter(l => l.status !== 'paid' && !l.xero_bill_id).length
                  const isExpanded = expandedWeeks.has(key)
                  return (
                    <div key={key} className="tsw-card" style={{ border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden' }}>
                      <div
                        className="tsw-head"
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '11px 14px', background: '#f9fafb', cursor: 'pointer', flexWrap: 'wrap', gap: 8 }}
                        onClick={() => setExpandedWeeks(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n })}
                      >
                        <div className="tsw-left" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 11, color: '#9ca3af' }}>{isExpanded ? '▲' : '▼'}</span>
                          <span style={{ fontWeight: 700, color: '#111827' }}>{subName}</span>
                          <button
                            onClick={e => { e.stopPropagation(); togglePaye(contactId) }}
                            title={isPaye(contactId) ? 'Direct Labour — costs recorded as Labour. Click to switch to Subcontractor' : 'Subcontractor — click to mark as Direct Labour'}
                            style={{ fontSize: 10, padding: '1px 7px', borderRadius: 10, background: isPaye(contactId) ? '#e0e7ff' : '#f3f4f6', color: isPaye(contactId) ? '#4338ca' : '#9ca3af', border: `1px solid ${isPaye(contactId) ? '#c7d2fe' : '#e5e7eb'}`, cursor: 'pointer', fontWeight: 600 }}
                          >
                            {isPaye(contactId) ? 'Labour' : 'Sub'}
                          </button>
                          <span style={{ fontSize: 12, color: '#9ca3af' }}>· {logs.length} day{logs.length !== 1 ? 's' : ''}</span>
                          {isPayroll(contactId) ? (
                            <>
                              {paidBy('cash') > 0 && <span style={{ fontSize: 11, padding: '1px 7px', borderRadius: 10, background: '#dcfce7', color: '#166534', fontWeight: 600 }}>💵 {paidBy('cash')} cash</span>}
                              {paidBy('paye') > 0 && <span style={{ fontSize: 11, padding: '1px 7px', borderRadius: 10, background: '#e0e7ff', color: '#4338ca', fontWeight: 600 }}>✓ {paidBy('paye')} PAYE</span>}
                              {paidBy(null) > 0 && <span style={{ fontSize: 11, padding: '1px 7px', borderRadius: 10, background: '#dcfce7', color: '#166534', fontWeight: 600 }}>✓ {paidBy(null)} paid</span>}
                            </>
                          ) : (
                            cashCount > 0 && <span style={{ fontSize: 11, padding: '1px 7px', borderRadius: 10, background: '#dcfce7', color: '#166534', fontWeight: 600 }}>💵 {cashCount} cash</span>
                          )}
                          {pendingCount > 0 && <span style={{ fontSize: 11, padding: '1px 7px', borderRadius: 10, background: '#fef9c3', color: '#854d0e', fontWeight: 600 }}>⏳ {pendingCount} pending</span>}
                          {billPaid && approvedCount > 0 && <span style={{ fontSize: 11, padding: '1px 7px', borderRadius: 10, background: '#dcfce7', color: '#166534', fontWeight: 600 }}>✓ Bill paid</span>}
                          {billSent && !billPaid && approvedCount > 0 && <span style={{ fontSize: 11, padding: '1px 7px', borderRadius: 10, background: '#ede9fe', color: '#6d28d9', fontWeight: 600 }}>↗ In bills</span>}
                        </div>
                        <div className="tsw-right" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }} onClick={e => e.stopPropagation()}>
                          <span className="tsw-total" style={{ fontWeight: 700, fontSize: 14 }}>{fmt(total)}</span>
                          {anyXero
                            ? <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 10, background: '#dbeafe', color: '#1e40af', fontWeight: 600 }}>✓ Xero</span>
                            : billPaid
                              ? null
                              : allPaid
                                ? <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 10, background: '#f3f4f6', color: '#374151', fontWeight: 600 }}>{isPayroll(contactId) ? '✓ Paid' : '✓ Cash paid'}</span>
                                : billableCount > 0 && !wb && isPayroll(contactId)
                                  ? <>
                                      <button onClick={() => markWeekPaid(contactId, ws, 'cash')} title="Marks every unpaid day this week as paid in cash and records it on the job. Nothing is sent to Xero." style={{ fontSize: 11, padding: '3px 10px', background: '#fff', border: '1px solid #d1d5db', color: '#374151', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}>💵 All cash</button>
                                      <button onClick={() => markWeekPaid(contactId, ws, 'paye')} title="Marks every unpaid day this week as paid through PAYE and records it on the job. Nothing is sent to Xero." style={{ fontSize: 11, padding: '3px 10px', background: '#fff', border: '1px solid #d1d5db', color: '#374151', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}>All PAYE</button>
                                    </>
                                  : null
                          }
                          {billableCount > 0 && !wb && !isPayroll(contactId) && (
                            <button
                              onClick={() => sendToBills(contactId, ws)}
                              disabled={sendingToBills === key}
                              style={{ fontSize: 11, padding: '3px 10px', background: '#f5f3ff', border: '1px solid #c4b5fd', color: '#6d28d9', borderRadius: 6, cursor: 'pointer', fontWeight: 600, opacity: sendingToBills === key ? 0.6 : 1 }}
                            >
                              {sendingToBills === key ? '…' : '→ Bills'}
                            </button>
                          )}
                          {billableCount > 0 && !wb && !isPayroll(contactId) && (
                            <button
                              onClick={() => { if (confirm(`Mark every unpaid day this week for ${contactName(contactId)} as paid in cash?\n\nIt is recorded on the job and nothing is sent to Xero.`)) markWeekPaid(contactId, ws, 'cash') }}
                              title="Paid in cash: marks every unpaid day this week as paid and records it on the job. No bill, nothing is sent to Xero."
                              style={{ fontSize: 11, padding: '3px 10px', background: '#fff', border: '1px solid #d1d5db', color: '#374151', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}
                            >
                              💵 Cash
                            </button>
                          )}
                          {billPaid && approvedCount === 0 && cashCount > 0 && (
                            <button
                              onClick={() => { if (confirm('Reset these days from Cash to Bill paid? Only do this if they were sent to a bill, not paid in cash.')) repairWeekBillStatus(contactId, ws) }}
                              style={{ fontSize: 11, padding: '3px 10px', background: '#fef9c3', border: '1px solid #fde68a', color: '#92400e', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}
                              title="Fix days incorrectly marked as cash — resets them so Bill paid shows correctly"
                            >⚠ Fix status</button>
                          )}
                          {!isPayroll(contactId) && (() => {
                            const invLogs = logs.filter(isInvoiceDay)
                            if (invLogs.length === 0) return null
                            return (
                              <button
                                onClick={() => downloadWeekInvoice(contactId, ws, invLogs.map(l => l.id), wb?.id)}
                                disabled={invoiceBusy === key}
                                title="Download this subcontractor's invoice for the week as a PDF (days paid in cash and days still pending are left off)"
                                style={{ fontSize: 11, padding: '3px 10px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', borderRadius: 6, cursor: 'pointer', fontWeight: 600, opacity: invoiceBusy === key ? 0.6 : 1 }}
                              >
                                {invoiceBusy === key ? '…' : '🧾 Invoice'}
                              </button>
                            )
                          })()}
                          <button onClick={() => openWeekSheet(contactId, ws)} style={{ fontSize: 11, padding: '3px 10px', background: '#fff', border: '1px solid #d1d5db', color: '#374151', borderRadius: 6, cursor: 'pointer' }}>Edit</button>
                          <button onClick={() => deleteWeek(contactId, ws)} style={{ fontSize: 11, padding: '3px 10px', background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', borderRadius: 6, cursor: 'pointer' }}>Delete</button>
                        </div>
                      </div>
                      {isExpanded && (
                        <div>
                          {[...logs].sort((a, b) => a.entry_date.localeCompare(b.entry_date)).map((log) => {
                            const dow = new Date(log.entry_date + 'T12:00:00').getDay()
                            const dayLabel = DAY_LABELS[dow === 0 ? 6 : dow - 1]
                            const jName = log.job_id ? jobName(log.job_id) : '—'
                            const rateLabel: Record<AdminTimeLog['rate_type'], string> = { day: 'Day', half_day: '½ Day', hourly: `${log.total_hours ?? '?'}h`, custom: 'Custom' }
                            const hasXero = !!log.xero_bill_id
                            const isPaid = log.status === 'paid'
                            return (
                              <div key={log.id} className="tsd-row" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderTop: '1px solid #f3f4f6', fontSize: 13, flexWrap: 'wrap' }}>
                                <span style={{ color: '#6b7280', minWidth: 90, fontSize: 12 }}>{dayLabel} {new Date(log.entry_date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                                <span className="tsd-job" style={{ color: '#374151', flex: 1, minWidth: 100 }}>{jName}</span>
                                {dayTimes(log) && <span style={{ color: '#111827', fontSize: 12 }}>🕒 {dayTimes(log)}{log.total_hours ? ` = ${hoursWords(Number(log.total_hours))}` : ''}</span>}
                                <span style={{ color: '#6b7280', fontSize: 12 }}>{rateLabel[log.rate_type]} · {fmt(log.rate_amount)}</span>
                                <span style={{ fontWeight: 600, minWidth: 64, textAlign: 'right' }}>{fmt(log.amount)}</span>
                                {log.notes && <span title={log.notes} style={{ cursor: 'default' }}>📝</span>}
                                {log.job_cost_id && <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 6, background: '#dcfce7', color: '#166534', fontWeight: 600 }}>✓ Cost</span>}
                                {hasXero
                                  ? <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 6, background: '#dbeafe', color: '#1e40af', fontWeight: 600 }}>✓ Xero</span>
                                  : isPaid
                                    ? <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 6, background: '#f3f4f6', color: '#374151', fontWeight: 600 }}>{isPayroll(log.contact_id) ? (log.paid_method === 'cash' ? '✓ Cash' : log.paid_method === 'paye' ? '✓ PAYE' : '✓ Paid') : '✓ Cash'}</span>
                                    : billPaid
                                      ? <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 6, background: '#dcfce7', color: '#166534', fontWeight: 600 }}>✓ Bill paid</span>
                                      : billSent
                                        ? <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 6, background: '#ede9fe', color: '#6d28d9', fontWeight: 600 }}>↗ In bills</span>
                                        : <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                            <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 6, background: '#fef9c3', color: '#854d0e', fontWeight: 600 }}>⏳ Pending</span>
                                            {!isPayroll(log.contact_id) && (
                                              <button onClick={() => { if (confirm('Mark this day as paid in cash? It is recorded on the job and nothing is sent to Xero.')) markDayPaid(log, 'cash') }} title="Paid in cash: records it on the job (no bill, nothing goes to Xero)" style={{ fontSize: 10, padding: '2px 7px', background: '#f9fafb', border: '1px solid #d1d5db', color: '#374151', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}>💵 Cash</button>
                                            )}
                                            {isPayroll(log.contact_id) && (
                                              <>
                                                <button onClick={() => markDayPaid(log, 'cash')} title="Paid in cash — records it on the job (nothing goes to Xero)" style={{ fontSize: 10, padding: '2px 7px', background: '#f9fafb', border: '1px solid #d1d5db', color: '#374151', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}>💵 Cash</button>
                                                <button onClick={() => markDayPaid(log, 'paye')} title="Paid through PAYE — records it on the job (nothing goes to Xero)" style={{ fontSize: 10, padding: '2px 7px', background: '#f9fafb', border: '1px solid #d1d5db', color: '#374151', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}>PAYE</button>
                                              </>
                                            )}
                                          </div>
                                }
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
                    </div>
                    )}
                  </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })()}

      {/* ── Contract Modal ─────────────────────────────────────────── */}
      {contractModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#fff', borderRadius: 10, padding: 24, width: '100%', maxWidth: 520, maxHeight: '90vh', overflow: 'auto' }}>
            <h3 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 700 }}>{editingContract ? 'Edit Fixed Quote' : 'New Fixed Quote'}</h3>

            <div style={{ display: 'grid', gap: 14 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <label style={{ fontSize: 12, color: '#374151', fontWeight: 500 }}>Subcontractor *</label>
                  <button
                    type="button"
                    onClick={() => { setQuickAddOpen(o => !o); setQuickAdd({ name: '', email: '', phone: '' }) }}
                    style={{ fontSize: 11, color: '#2563eb', background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontWeight: 600 }}
                  >
                    {quickAddOpen ? '✕ Cancel' : '+ New Subcontractor'}
                  </button>
                </div>
                <ContactPicker
                  value={form.contactId}
                  onChange={id => setForm(f => ({ ...f, contactId: id }))}
                  contacts={subs}
                  placeholder="Search subcontractor…"
                />
                {quickAddOpen && (
                  <div style={{ marginTop: 10, padding: '12px 14px', background: '#f0f7ff', border: '1px solid #bfdbfe', borderRadius: 8 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#1d4ed8', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.5px' }}>New Subcontractor</div>
                    <div style={{ display: 'grid', gap: 8 }}>
                      <input
                        value={quickAdd.name}
                        onChange={e => setQuickAdd(q => ({ ...q, name: e.target.value }))}
                        placeholder="Full name *"
                        style={{ width: '100%', padding: '7px 10px', border: '1px solid #bfdbfe', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }}
                      />
                      <input
                        type="email"
                        value={quickAdd.email}
                        onChange={e => setQuickAdd(q => ({ ...q, email: e.target.value }))}
                        placeholder="Email address"
                        style={{ width: '100%', padding: '7px 10px', border: '1px solid #bfdbfe', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }}
                      />
                      <input
                        value={quickAdd.phone}
                        onChange={e => setQuickAdd(q => ({ ...q, phone: e.target.value }))}
                        placeholder="Phone number"
                        style={{ width: '100%', padding: '7px 10px', border: '1px solid #bfdbfe', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }}
                      />
                      <button
                        type="button"
                        disabled={!quickAdd.name.trim() || quickAddSaving}
                        onClick={async () => {
                          if (!quickAdd.name.trim()) return
                          setQuickAddSaving(true)
                          try {
                            const name = quickAdd.name.trim()
                            const parts = name.split(' ')
                            const first = parts.slice(0, -1).join(' ') || parts[0]
                            const last = parts.length > 1 ? parts[parts.length - 1] : ''
                            await addClient({
                              name, first, last,
                              email: quickAdd.email.trim(), phone: quickAdd.phone.trim(),
                              address: '', notes: '', paymentTerms: '30 days',
                              clientType: 'subcontractor',
                              portalStatus: 'no_email', addedFrom: 'subcontractors',
                              portalSettings: undefined as never,
                            })
                            // useEffect will auto-select once clients list updates
                            setPendingSelectName(name)
                            setQuickAddOpen(false)
                          } finally {
                            setQuickAddSaving(false)
                          }
                        }}
                        style={{ padding: '7px 14px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer', opacity: !quickAdd.name.trim() || quickAddSaving ? 0.5 : 1 }}
                      >
                        {quickAddSaving ? 'Saving…' : 'Add & Select'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Job</label>
                <select value={form.jobId} onChange={e => setForm(f => ({ ...f, jobId: e.target.value }))} style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13 }}>
                  <option value="">No specific job</option>
                  {jobs.filter(j => !j.archived).map(j => <option key={j.id} value={j.id}>{j.client ? `${j.client} — ${jobDisplayTitle(j)}` : jobDisplayTitle(j)}</option>)}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Description / Scope *</label>
                <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="e.g. Plastering works, First fix plumbing…"
                  style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Quoted Amount (£) *</label>
                <NumInput type="number" min="0" step="0.01" value={form.quotedAmount} onChange={e => setForm(f => ({ ...f, quotedAmount: e.target.value }))} placeholder="e.g. 4500"
                  style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Notes</label>
                <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Any notes about this sub contract…"
                  style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, minHeight: 64, resize: 'vertical', boxSizing: 'border-box' }} />
              </div>

              {editingContract && (
                <div>
                  <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Status</label>
                  <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value as typeof form.status }))} style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13 }}>
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              )}
            </div>

            {error && <div style={{ color: '#dc2626', fontSize: 12, marginTop: 12 }}>{error}</div>}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
              <button onClick={() => { setContractModal(false); setError('') }} style={{ padding: '8px 16px', background: '#f9fafb', color: '#374151', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, cursor: 'pointer' }}>Cancel</button>
              <button onClick={saveContract} disabled={saving} style={{ padding: '8px 20px', background: '#111827', color: '#fff', border: 'none', borderRadius: 6, fontSize: 13, cursor: 'pointer', opacity: saving ? 0.6 : 1 }}>
                {saving ? 'Saving…' : editingContract ? 'Save Changes' : 'Create Fixed Quote'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── New Contact Modal ──────────────────────────────────────── */}
      {newContactModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#fff', borderRadius: 10, padding: 24, width: '100%', maxWidth: 420 }}>
            <h3 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 700 }}>New Subcontractor Contact</h3>
            <div style={{ display: 'grid', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Full Name *</label>
                <input
                  value={newContactForm.name}
                  onChange={e => setNewContactForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. John Smith"
                  style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Email</label>
                <input
                  type="email"
                  value={newContactForm.email}
                  onChange={e => setNewContactForm(f => ({ ...f, email: e.target.value }))}
                  placeholder="john@example.com"
                  style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Phone</label>
                <input
                  value={newContactForm.phone}
                  onChange={e => setNewContactForm(f => ({ ...f, phone: e.target.value }))}
                  placeholder="07700 000000"
                  style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }}
                />
              </div>
            </div>
            {error && <div style={{ color: '#dc2626', fontSize: 12, marginTop: 12 }}>{error}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
              <button onClick={() => { setNewContactModal(false); setError('') }} style={{ padding: '8px 16px', background: '#f9fafb', color: '#374151', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, cursor: 'pointer' }}>Cancel</button>
              <button
                onClick={saveNewContact}
                disabled={!newContactForm.name.trim() || newContactSaving}
                style={{ padding: '8px 20px', background: '#111827', color: '#fff', border: 'none', borderRadius: 6, fontSize: 13, cursor: 'pointer', opacity: !newContactForm.name.trim() || newContactSaving ? 0.6 : 1 }}
              >
                {newContactSaving ? 'Saving…' : 'Add Contact'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Time Entry Modal ───────────────────────────────────────── */}
      {entryModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#fff', borderRadius: 10, padding: 24, width: '100%', maxWidth: 400 }}>
            <h3 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 700 }}>Log Time</h3>
            <div style={{ display: 'grid', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Date *</label>
                <input type="date" value={entryForm.entryDate} onChange={e => setEntryForm(f => ({ ...f, entryDate: e.target.value }))}
                  style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>
                  Units ({contracts.find(c => c.id === entryContractId)?.rate_type === 'hourly' ? 'hours' : 'days'}) *
                </label>
                <NumInput type="number" min="0.5" step="0.5" value={entryForm.units} onChange={e => setEntryForm(f => ({ ...f, units: e.target.value }))} placeholder="e.g. 1"
                  style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Notes</label>
                <input value={entryForm.notes} onChange={e => setEntryForm(f => ({ ...f, notes: e.target.value }))} placeholder="e.g. Foundation excavation"
                  style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }} />
              </div>
            </div>
            {error && <div style={{ color: '#dc2626', fontSize: 12, marginTop: 12 }}>{error}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
              <button onClick={() => { setEntryModal(false); setError('') }} style={{ padding: '8px 16px', background: '#f9fafb', color: '#374151', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, cursor: 'pointer' }}>Cancel</button>
              <button onClick={saveEntry} disabled={saving} style={{ padding: '8px 20px', background: '#111827', color: '#fff', border: 'none', borderRadius: 6, fontSize: 13, cursor: 'pointer', opacity: saving ? 0.6 : 1 }}>
                {saving ? 'Saving…' : 'Log Time'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Weekly Timesheet Modal ────────────────────────────────── */}
      {weekModal && (
        <div className="wk-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div className="wk-panel" style={{ background: '#fff', borderRadius: 10, padding: 24, width: '100%', maxWidth: 740, maxHeight: '92vh', overflow: 'auto' }}>
            <h3 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 700 }}>⏱ Weekly Timesheet</h3>

            <div className="wk-top" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 20 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Subcontractor *</label>
                <ContactPicker
                  value={weekSub}
                  onChange={id => { setWeekSub(id); setWeekRows(buildWeekRows(weekStart, id, timeLogs)) }}
                  contacts={subs}
                  placeholder="Search subcontractor…"
                  addNew={{ addedFrom: 'timesheet', clientType: 'subcontractor', onCreated: c => { setWeekSub(c.id); setWeekRows(buildWeekRows(weekStart, c.id, timeLogs)) } }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Week</label>
                <input
                  type="date"
                  value={weekStart}
                  onChange={e => {
                    const ws = getWeekStart(e.target.value)
                    setWeekStart(ws)
                    setWeekRows(buildWeekRows(ws, weekSub, timeLogs))
                  }}
                  style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' as const }}
                />
                <div style={{ fontSize: 11, color: '#6b7280', marginTop: 3 }}>{fmtWeekRange(weekStart)}</div>
              </div>
            </div>

            <div className="wk-box" style={{ border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden', marginBottom: 16 }}>
              <table className="wk-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                    <th style={{ padding: '8px 10px', textAlign: 'left', width: 110, fontWeight: 600, color: '#374151', fontSize: 11 }}>Day</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 600, color: '#374151', fontSize: 11 }}>Job</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', width: 160, fontWeight: 600, color: '#374151', fontSize: 11 }}>Rate</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right', width: 80, fontWeight: 600, color: '#374151', fontSize: 11 }}>Amount</th>
                    <th style={{ padding: '8px 10px', textAlign: 'center', width: 72, fontWeight: 600, color: '#374151', fontSize: 11 }}>{isPayroll(weekSub) ? 'Paid?' : 'Cash paid?'}</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 600, color: '#374151', fontSize: 11 }}>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {weekRows.map((row, i) => {
                    if (row.secondary && !row.active) return null   // an un-split day has no second row to show
                    const dayLabel = DAY_LABELS[(new Date(row.date + 'T12:00:00').getDay() + 6) % 7]
                    const dateLabel = new Date(row.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
                    const rowAmt = row.active ? (row.rateType === 'hourly' ? (Number(row.rateAmount) || 0) * (Number(row.hours) || 0) : (Number(row.rateAmount) || 0)) : 0
                    const hasSplit = weekRows.some(r => r.date === row.date && r.secondary && r.active)
                    const savedDay = row.active && row.existingId ? timeLogs.find(l => l.id === row.existingId) : undefined
                    const times = savedDay ? dayTimes(savedDay) : ''
                    return (
                      <tr key={`${row.date}-${row.secondary ? 2 : 1}`} className={`wk-row${row.active ? '' : ' wk-off'}${row.secondary ? ' wk-second' : ''}`} style={{ borderBottom: i < weekRows.length - 1 ? '1px solid #f3f4f6' : 'none', background: row.active ? '#fff' : '#fafafa' }}>
                        <td style={{ padding: '7px 10px' }}>
                          {row.secondary ? (
                            <div style={{ fontSize: 11, color: '#6b7280', paddingLeft: 4 }}>↳ 2nd job, {dayLabel}{times.split(', ').map(t => t && <div key={t} style={{ color: '#111827', whiteSpace: 'nowrap' }}>{t}</div>)}</div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                              <input type="checkbox" checked={row.active} onChange={e => setWeekRows(rows => rows.map((r, idx) => (idx === i || (!e.target.checked && r.date === row.date)) ? { ...r, active: e.target.checked } : r))} />
                              <div>
                                <div style={{ fontWeight: row.active ? 600 : 400, color: row.active ? '#111827' : '#9ca3af', fontSize: 12 }}>{dayLabel}</div>
                                <div style={{ fontSize: 11, color: '#9ca3af' }}>{dateLabel}</div>
                                {times.split(', ').map(t => t && <div key={t} style={{ fontSize: 11, color: '#111827', whiteSpace: 'nowrap' }}>{t}</div>)}
                                {row.active && (
                                  <label className="wk-split" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: '#6b7280', marginTop: 2, cursor: 'pointer' }} title="Worked on two jobs this day — adds a second job line">
                                    <input type="checkbox" checked={hasSplit} onChange={e => toggleSplitDay(row.date, e.target.checked)} style={{ width: 12, height: 12 }} />
                                    Split day
                                  </label>
                                )}
                              </div>
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '6px 8px' }}>
                          {row.active ? (
                            <select value={row.jobId} onChange={e => setWeekRows(rows => rows.map((r, idx) => idx === i ? { ...r, jobId: e.target.value } : r))}
                              style={{ width: '100%', padding: '5px 6px', border: '1px solid #d1d5db', borderRadius: 5, fontSize: 12 }}>
                              <option value="">No job</option>
                              {jobs.filter(j => !j.archived).map(j => <option key={j.id} value={j.id}>{j.client ? `${j.client} — ${jobDisplayTitle(j)}` : jobDisplayTitle(j)}</option>)}
                            </select>
                          ) : <span style={{ color: '#d1d5db', fontSize: 12 }}>—</span>}
                        </td>
                        <td style={{ padding: '6px 8px' }}>
                          {row.active ? (
                            <div className="wk-rate" style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                              <select value={row.rateType} onChange={e => setWeekRows(rows => rows.map((r, idx) => {
                                if (idx !== i) return r
                                const rt = e.target.value as AdminTimeLog['rate_type']
                                const contact = clients.find(c => c.id === weekSub)
                                let ra = r.rateAmount
                                if (rt === 'day' && contact?.subDayRate) ra = contact.subDayRate.toString()
                                else if (rt === 'half_day' && contact?.subHalfDayRate) ra = contact.subHalfDayRate.toString()
                                else if (rt === 'hourly' && contact?.subHourlyRate) ra = contact.subHourlyRate.toString()
                                return { ...r, rateType: rt, rateAmount: ra }
                              }))} style={{ padding: '5px 4px', border: '1px solid #d1d5db', borderRadius: 5, fontSize: 11, flex: '0 0 60px' }}>
                                <option value="day">Day</option>
                                <option value="half_day">Half</option>
                                <option value="hourly">Hourly</option>
                                <option value="custom">Custom</option>
                              </select>
                              <NumInput type="number" min="0" step="0.01" value={row.rateAmount}
                                onChange={e => setWeekRows(rows => rows.map((r, idx) => idx === i ? { ...r, rateAmount: e.target.value } : r))}
                                style={{ width: 58, padding: '5px 6px', border: '1px solid #d1d5db', borderRadius: 5, fontSize: 12 }} />
                              {row.rateType === 'hourly' && (
                                <NumInput type="number" min="0" step="0.5" value={row.hours} placeholder="hrs"
                                  onChange={e => setWeekRows(rows => rows.map((r, idx) => idx === i ? { ...r, hours: e.target.value } : r))}
                                  style={{ width: 42, padding: '5px 4px', border: '1px solid #d1d5db', borderRadius: 5, fontSize: 12 }} />
                              )}
                            </div>
                          ) : <span style={{ color: '#d1d5db', fontSize: 12 }}>—</span>}
                        </td>
                        <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 600, fontSize: 12, color: row.active ? '#111827' : '#d1d5db' }}>
                          {row.active ? fmt(rowAmt) : '—'}
                        </td>
                        <td className="wk-cash" style={{ padding: '6px 8px', textAlign: 'center' }}>
                          {row.active ? (<>
                            <span className="wk-lbl">{isPayroll(weekSub) ? 'Paid' : 'Cash paid'}</span>
                            {isPayroll(weekSub) ? (
                              <select
                                value={row.paidCash ? (row.paidMethod || 'paid') : ''}
                                title="How this day was paid — recorded on the job, nothing is sent to Xero"
                                onChange={e => {
                                  const v = e.target.value
                                  setWeekRows(rows => rows.map((r, idx) => idx === i ? { ...r, paidCash: v !== '', paidMethod: v === 'cash' || v === 'paye' ? v : '' } : r))
                                }}
                                style={{ fontSize: 12, padding: '3px 4px', minWidth: 78 }}
                              >
                                <option value="">Not paid</option>
                                <option value="cash">💵 Cash</option>
                                <option value="paye">PAYE</option>
                                {row.paidCash && !row.paidMethod && <option value="paid">Paid</option>}
                              </select>
                            ) : (
                              <input
                                type="checkbox"
                                checked={row.paidCash}
                                title={row.paidCash ? 'Paid in cash — will be linked to job, not sent to Xero' : 'Not yet paid — will generate a Xero bill'}
                                onChange={e => setWeekRows(rows => rows.map((r, idx) => idx === i ? { ...r, paidCash: e.target.checked } : r))}
                                style={{ accentColor: '#16a34a', width: 16, height: 16, cursor: 'pointer' }}
                              />
                            )}
                          </>) : <span style={{ color: '#d1d5db', fontSize: 12 }}>—</span>}
                        </td>
                        <td style={{ padding: '6px 8px' }}>
                          {row.active ? (
                            <input value={row.notes} onChange={e => setWeekRows(rows => rows.map((r, idx) => idx === i ? { ...r, notes: e.target.value } : r))}
                              placeholder="Notes…"
                              style={{ width: '100%', padding: '5px 6px', border: '1px solid #d1d5db', borderRadius: 5, fontSize: 12, boxSizing: 'border-box' as const }} />
                          ) : <span style={{ color: '#d1d5db', fontSize: 12 }}>—</span>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr className="wk-foot" style={{ background: '#f9fafb', borderTop: '2px solid #e5e7eb' }}>
                    <td colSpan={3} style={{ padding: '10px', fontWeight: 600, fontSize: 13, color: '#374151' }}>
                      Total · {new Set(weekRows.filter(r => r.active).map(r => r.date)).size} day{new Set(weekRows.filter(r => r.active).map(r => r.date)).size === 1 ? '' : 's'} worked
                      {weekRows.some(r => r.active && r.paidCash) && (
                        <span style={{ marginLeft: 10, fontSize: 11, color: '#16a34a', fontWeight: 500 }}>
                          · {weekRows.filter(r => r.active && r.paidCash).length} {isPayroll(weekSub) ? 'paid' : 'cash paid'}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700, fontSize: 14 }}>
                      {fmt(weekRows.filter(r => r.active).reduce((s, r) => s + (r.rateType === 'hourly' ? (Number(r.rateAmount) || 0) * (Number(r.hours) || 0) : (Number(r.rateAmount) || 0)), 0))}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>

            {error && <div style={{ color: '#dc2626', fontSize: 12, marginBottom: 12 }}>{error}</div>}
            <div className="wk-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button onClick={() => { setWeekModal(false); setError('') }} style={{ padding: '8px 16px', background: '#f9fafb', color: '#374151', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, cursor: 'pointer' }}>Cancel</button>
              <button onClick={saveWeekSheet} disabled={saving} style={{ padding: '8px 20px', background: '#1d4ed8', color: '#fff', border: 'none', borderRadius: 6, fontSize: 13, cursor: 'pointer', opacity: saving ? 0.6 : 1 }}>
                {saving ? 'Saving…' : 'Save Timesheet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Payment Stage Modal ────────────────────────────────────── */}
      {stageModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: '#fff', borderRadius: 10, padding: 24, width: '100%', maxWidth: 420 }}>
            <h3 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 700 }}>{editingStage ? (markingPaid ? 'Mark Payment as Paid' : 'Edit Payment') : 'Add Payment'}</h3>
            <div style={{ display: 'grid', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Description *</label>
                <input value={stageForm.description} onChange={e => setStageForm(f => ({ ...f, description: e.target.value }))} placeholder="e.g. Stage 1 — Rough-in complete"
                  style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Amount (£) *</label>
                <NumInput type="number" min="0" step="0.01" value={stageForm.amount} onChange={e => setStageForm(f => ({ ...f, amount: e.target.value }))} placeholder="e.g. 1500"
                  style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Due Date</label>
                  <input type="date" value={stageForm.dueDate} onChange={e => setStageForm(f => ({ ...f, dueDate: e.target.value }))}
                    style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Paid Date</label>
                  <input type="date" value={stageForm.paidDate} onChange={e => setStageForm(f => ({ ...f, paidDate: e.target.value }))}
                    style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }} />
                </div>
              </div>
              {stageForm.paidDate && (
                <div>
                  <label style={{ display: 'block', fontSize: 12, color: '#374151', marginBottom: 4, fontWeight: 500 }}>Paid By</label>
                  <select value={stageForm.paymentMethod} onChange={e => setStageForm(f => ({ ...f, paymentMethod: e.target.value as PaymentMethod }))}
                    style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }}>
                    <option value="">Select method…</option>
                    {(Object.entries(STAGE_PAYMENT_METHODS) as [PaymentMethod, string][]).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            {error && <div style={{ color: '#dc2626', fontSize: 12, marginTop: 12 }}>{error}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
              <button onClick={() => { setStageModal(false); setError('') }} style={{ padding: '8px 16px', background: '#f9fafb', color: '#374151', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, cursor: 'pointer' }}>Cancel</button>
              <button onClick={saveStage} disabled={saving} style={{ padding: '8px 20px', background: '#111827', color: '#fff', border: 'none', borderRadius: 6, fontSize: 13, cursor: 'pointer', opacity: saving ? 0.6 : 1 }}>
                {saving ? 'Saving…' : editingStage ? (markingPaid ? 'Mark as Paid' : 'Save Payment') : 'Add Payment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
