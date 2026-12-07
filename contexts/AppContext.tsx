'use client'

import { createContext, useContext, useEffect, useState, useCallback, useRef, ReactNode } from 'react'
import { accountState, neverArrived, portalFor, retryDelayMs, within } from '@/lib/account-check'
import { createClient } from '@/lib/supabase/client'
import { contactIdFor, linkAfterSave, linkForNewJob } from '@/lib/contact-link'
import { CURRENT_TERMS_VERSION } from '@/lib/legal'
import type { Job, Quote, Client, Supplier, Settings, GanttState, Invoice, JobNote, JobPayment, PaymentMethod, PortalStatus, TemplatePhaseData, Variation, VariationStatus, TeamMember, TeamMemberRole, UserPermissions, ClientPortalSettings, Bill, BillStatus, XeroAccountCodes, Contract, TaskAssignment } from '@/lib/types'
import { FULL_PERMISSIONS, DEFAULT_CLIENT_PORTAL_SETTINGS } from '@/lib/types'
import { assignmentsFor, diffAssignments, type AssigneePick } from '@/lib/task-assignments'
import { uid, JOB_TEMPLATES } from '@/lib/utils'
import { escapeLike } from '@/lib/email-match'
import { QuoteGoneError } from '@/lib/quote-errors'
import { removeAllClientFiles } from '@/lib/client-files'
import { cleanPlan } from '@/lib/payment-plan'
import { invoiceRef, nextInvoiceRef } from '@/lib/invoice-number'
import { QUOTE_LIST_COLUMNS, photoFromRow, photoToWrite } from '@/lib/quote-photo'

interface AppContextType {
  jobs: Job[]
  quotes: Quote[]
  /** quotes in Recently deleted: kept in the database with the status 'deleted', in no list but that one */
  deletedQuotes: Quote[]
  clients: Client[]
  settings: Settings
  ganttStates: Record<string, GanttState>
  invoices: Invoice[]
  jobNotes: JobNote[]
  variations: Variation[]
  customTemplates: Record<string, TemplatePhaseData[]>
  loading: boolean
  pageTitle: string | null
  setPageTitle: (title: string | null) => void

  // Team / permissions
  teamMembers: TeamMember[]
  currentMember: TeamMember | null   // null = this user is the owner
  isOwner: boolean
  /** null until the first load finishes; false = signed in but has no company yet (customer, subcontractor, or a new registrant) */
  hasCompany: boolean | null
  /** the account could not be reached (a weak signal) and is being tried again */
  loadFailed?: boolean
  permissions: UserPermissions

  addJob: (job: Omit<Job, 'id'>) => Promise<Job>
  updateJob: (job: Job) => Promise<void>
  deleteJob: (id: string) => Promise<void>

  addQuote: (quote: Omit<Quote, 'id' | 'ref' | 'savedDate'>) => Promise<Quote>
  updateQuote: (quote: Quote) => Promise<void>
  /** the property photo of a quote, fetched when first wanted ('' = none) */
  loadQuotePhoto: (id: string) => Promise<string>
  /** moves the quote (and any versions made from it) to Recently deleted */
  deleteQuote: (id: string) => Promise<void>
  restoreQuote: (id: string) => Promise<void>
  /** deletes a quote that is in Recently deleted for good */
  purgeQuote: (id: string) => Promise<void>

  /** saves the contact and hands the saved client back (with its new id), so a screen can use it straight away */
  addClient: (client: Omit<Client, 'id'>) => Promise<Client>
  updateClient: (client: Client) => Promise<void>
  deleteClient: (id: string) => Promise<void>
  upsertClientFromQuote: (customer: Quote['customer'], quoteId?: string) => Promise<void>
  /** links (or unlinks) one existing quote or job; false when the database would not take it */
  setContactLink: (kind: 'quote' | 'job', id: string, clientId: string | null) => Promise<boolean>
  markPortalInvite: (clientId: string) => Promise<void>

  suppliers: Supplier[]
  addSupplier: (supplier: Omit<Supplier, 'id'>) => Promise<void>
  updateSupplier: (supplier: Supplier) => Promise<void>
  deleteSupplier: (id: string) => Promise<void>

  saveSettings: (s: Settings) => Promise<void>
  /** Record that the company's owner accepted the current terms version */
  acceptTerms: () => Promise<void>
  saveGanttState: (jobId: string, state: GanttState) => Promise<boolean>
  getGanttState: (jobId: string) => GanttState | null

  addInvoice: (inv: Omit<Invoice, 'id' | 'ref' | 'createdAt'>) => Promise<Invoice>
  updateInvoice: (inv: Invoice) => Promise<void>
  deleteInvoice: (id: string) => Promise<void>

  addJobNote: (jobId: string, text: string, source?: 'typed' | 'voice') => Promise<JobNote>
  updateJobNote: (note: JobNote) => Promise<void>
  deleteJobNote: (id: string) => Promise<void>

  jobPayments: JobPayment[]
  addJobPayment: (jobId: string, amount: number, paymentDate: string, method: PaymentMethod, notes?: string) => Promise<JobPayment>
  deleteJobPayment: (id: string) => Promise<void>

  addVariation: (jobId: string, v: Omit<Variation, 'id' | 'ref' | 'createdAt' | 'jobId'>) => Promise<Variation>
  updateVariation: (v: Variation) => Promise<void>
  deleteVariation: (id: string) => Promise<void>

  /** Who is booked on which task. Empty and 'not ready' until supabase/task-assignments.sql has been run. */
  taskAssignments: TaskAssignment[]
  taskAssignmentsReady: boolean
  setTaskAssignees: (jobId: string, phaseId: string, picks: AssigneePick[]) => Promise<boolean>

  contracts: Contract[]
  /** Re-read the contracts from the database: a client can sign in their portal while the builder's app is open, and nothing else tells the app. */
  refreshContracts: () => Promise<void>
  /** Re-read the job notes: a subcontractor can add one from their portal while the builder's app is open. */
  refreshJobNotes: () => Promise<void>
  /** Mark a job's subcontractor notes as looked at (they stop showing as NEW). */
  markJobNotesSeen: (jobId: string) => Promise<void>
  addContract: (jobId: string, quoteId: string | null) => Promise<Contract>
  updateContract: (c: Contract) => Promise<void>
  deleteContract: (id: string) => Promise<void>

  bills: Bill[]
  addBill: (bill: Omit<Bill, 'id' | 'ref' | 'createdAt'>) => Promise<Bill>
  updateBill: (bill: Bill) => Promise<void>
  deleteBill: (id: string) => Promise<void>

  saveJobTypeTemplate: (jobType: string, template: TemplatePhaseData[]) => Promise<void>
  resetJobTypeTemplate: (jobType: string) => Promise<void>
  getTemplate: (jobType: string) => TemplatePhaseData[]

  nextQuoteRef: () => string

  // Team management (owner only)
  inviteTeamMember: (data: { email: string; name: string; role: TeamMemberRole; permissions: UserPermissions }) => Promise<TeamMember>
  updateTeamMember: (member: TeamMember) => Promise<void>
  deleteTeamMember: (id: string) => Promise<void>
  resendInvite: (id: string) => Promise<string>   // returns new invite token
  disableTeamMember: (id: string) => Promise<void>
  enableTeamMember: (id: string) => Promise<void>
}

const AppContext = createContext<AppContextType | null>(null)

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}

const DEFAULT_SETTINGS: Settings = {
  name: '',
  tagline: 'Building Extensions & Renovations',
  contact: '', phone: '', email: '', address: '',
  terms: 'A deposit of 25% is required prior to commencement of works. Stage payments are then due at agreed milestones throughout the project. Final payment is due upon practical completion.',
  extra: 'All works are carried out in accordance with current Building Regulations. Any variations to the agreed scope of works will be priced and agreed in writing prior to proceeding.',
  logo: '',
  invoiceVatDefault: true,
  invoicePaymentDays: 30,
  invoicePaymentMethods: ['Bank Transfer'],
  invoiceBankName: '',
  invoiceAccountName: '',
  invoiceSortCode: '',
  invoiceAccountNumber: '',
  invoiceDefaultNotes: '',
}

function mapTeamMember(r: Record<string, unknown>): TeamMember {
  return {
    id:           r.id as string,
    ownerId:      r.owner_id as string,
    authUserId:   (r.auth_user_id as string | null) ?? null,
    email:        r.email as string,
    name:         r.name as string,
    role:         r.role as TeamMemberRole,
    status:       r.status as TeamMember['status'],
    permissions:  (r.permissions as UserPermissions) || FULL_PERMISSIONS,
    inviteToken:  (r.invite_token as string | null) ?? null,
    invitedAt:    (r.invited_at as string | null) ?? null,
    lastActiveAt: (r.last_active_at as string | null) ?? null,
    createdAt:    r.created_at as string,
  }
}

// A supplier or subcontractor is one row in the clients table but is kept in two lists here: `clients` (Contacts, Subcontractors) and `suppliers` (orders, price requests, the Suppliers page).
// Both are filled once when the app loads, so whenever one list is changed the other has to be changed with it, or the second shows the old details until the page is reloaded.
const isSupplierType = (t?: string) => t === 'supplier' || t === 'subcontractor'
const supplierFromClient = (c: Client, prev?: Supplier): Supplier => ({
  id: c.id, name: c.name || '', contactName: [c.first, c.last].filter(Boolean).join(' '),
  phone: c.phone || '', email: c.email || '', address: c.address || '', notes: c.notes || '',
  accountNumber: c.accountNumber ?? prev?.accountNumber ?? '', postcode: c.postcode ?? prev?.postcode ?? '', addedFrom: c.addedFrom || '', xeroContactId: c.xeroContactId ?? null,
})
const withSupplier = (list: Supplier[], s: Supplier): Supplier[] => (list.some(x => x.id === s.id) ? list.map(x => (x.id === s.id ? s : x)) : [...list, s]).sort((a, b) => (a.name || '').localeCompare(b.name || ''))

// a supplier added from the Suppliers page, as it is shown in Contacts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const clientFromSupplierRow = (d: { [k: string]: any }): Client => ({
  id: d.id, name: d.name || '', first: d.first_name || '', last: d.last_name || '', phone: d.phone || '', email: d.email || '', address: d.address || '', notes: d.notes || '',
  paymentTerms: d.payment_terms || 'Payment on receipt', clientType: d.client_type === 'subcontractor' ? 'subcontractor' : 'supplier', addedFrom: d.added_from || '',
  portalInvitedAt: null, portalStatus: 'not_invited', portalLastLogin: null, portalSettings: DEFAULT_CLIENT_PORTAL_SETTINGS,
  subHourlyRate: d.sub_hourly_rate ?? null, subDayRate: d.sub_day_rate ?? null, subHalfDayRate: d.sub_half_day_rate ?? null, cisRegistered: d.cis_registered ?? false,
  cisPercentage: d.cis_percentage ?? null, subPaymentType: d.sub_payment_type || 'invoice', isPaye: d.is_paye ?? false, xeroContactId: d.xero_contact_id || null, accountNumber: d.account_number || '', postcode: d.postcode || '',
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const quoteFromRow = (r: { [k: string]: any }): Quote => ({
  id: r.id, ref: r.ref, savedDate: r.saved_date, lastEdited: r.last_edited,
  status: r.status, jobType: r.job_type, title: r.title || '', markup: Number(r.markup),
  vatIncluded: r.vat_included, scope: r.scope, photo: photoFromRow(r),
  scopeNotes: 'scope_notes' in r ? (r.scope_notes || '') : undefined,   // undefined = column not added yet
  paymentPlan: 'payment_plan' in r ? cleanPlan(r.payment_plan) : undefined,   // undefined = column not added yet (quote-payment-plan.sql)
  clientView: 'client_view' in r ? (r.client_view || null) : undefined,   // undefined = column not added yet (client-quote-view.sql)
  convertedToJob: r.converted_to_job, customer: r.customer, phases: r.phases,
  quoteSource: r.quote_source || undefined,
  clientApprovedAt: r.client_approved_at || null,
  clientApprovedBy: r.client_approved_by || null,
  versionNumber: r.version_number || undefined,
  parentQuoteId: r.parent_quote_id || null,
  createdFromVersionId: r.created_from_version_id || null,
  expiryDays: r.expiry_days ?? null,
  clientId: r.client_id ?? null,
  preArchiveStatus: r.pre_archive_status || null,
})

export function AppProvider({ children }: { children: ReactNode }) {
  const supabase = createClient()
  const [jobs, setJobs] = useState<Job[]>([])
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [deletedQuotes, setDeletedQuotes] = useState<Quote[]>([])
  // the same lists as refs, so delete and restore can read them without being remade on every change
  const quotesRef = useRef<Quote[]>([])
  const deletedQuotesRef = useRef<Quote[]>([])
  useEffect(() => { quotesRef.current = quotes }, [quotes])
  useEffect(() => { deletedQuotesRef.current = deletedQuotes }, [deletedQuotes])
  const [clients, setClients] = useState<Client[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [ganttStates, setGanttStates] = useState<Record<string, GanttState>>({})
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [jobNotes, setJobNotes] = useState<JobNote[]>([])
  const [jobPayments, setJobPayments] = useState<JobPayment[]>([])
  const [variations, setVariations] = useState<Variation[]>([])
  const [contracts, setContracts] = useState<Contract[]>([])
  const [taskAssignments, setTaskAssignments] = useState<TaskAssignment[]>([])
  const [taskAssignmentsReady, setTaskAssignmentsReady] = useState(false)
  const taskAssignmentsRef = useRef<TaskAssignment[]>([])
  taskAssignmentsRef.current = taskAssignments   // the latest bookings, for the save function below
  const [customTemplates, setCustomTemplates] = useState<Record<string, TemplatePhaseData[]>>({})
  const [bills, setBills] = useState<Bill[]>([])
  const [loading, setLoading] = useState(true)
  const [pageTitle, setPageTitle] = useState<string | null>(null)
  // Team state
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([])
  const [currentMember, setCurrentMember] = useState<TeamMember | null>(null)
  const [isOwner, setIsOwner] = useState(true)
  const [hasCompany, setHasCompany] = useState<boolean | null>(null)
  // the account could not be reached (a weak signal): it is being tried again
  const [loadFailed, setLoadFailed] = useState(false)
  const [permissions, setPermissions] = useState<UserPermissions>(FULL_PERMISSIONS)
  // Resolved owner ID used for all data inserts (ref avoids stale-closure in callbacks)
  const dataOwnerIdRef = useRef<string | null>(null)

  // ── Load all data on mount ──────────────────────────────────
  // If the account or its main records cannot be reached (a weak signal on a phone) it is tried again, soon at first and then every 15 seconds, and at once when the phone is back online or the app is looked at again.
  useEffect(() => {
    let stopped = false, running = false, failed = false, attempt = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    async function load(): Promise<'done' | 'retry' | 'left'> {
      const who = await within(supabase.auth.getUser(), 15000, { data: { user: null }, error: { name: 'TooSlow' } } as never)
      const user = who.data.user
      const state = accountState(!!user, who.error)
      if (state === 'unreachable') return 'retry'
      if (!user) {
        // certainly not signed in: clear what is left on this device and go to the sign-in page (onboarding does its own)
        if (window.location.pathname === '/onboarding') { setLoading(false); return 'done' }
        try { await supabase.auth.signOut({ scope: 'local' }) } catch { /* nothing to clear */ }
        window.location.replace('/login')
        return 'left'
      }
      // a subcontractor or customer who has opened the builder's app goes straight to their own portal, before anything else is loaded (not asked on a device already known to be a builder's)
      let knownBuilder = false
      try { knownBuilder = localStorage.getItem('sbc-is-builder') === '1' } catch { /* storage blocked: ask */ }
      if (!knownBuilder && window.location.pathname !== '/onboarding') {
        const [contractor, role] = await Promise.all([supabase.rpc('is_contractor'), supabase.rpc('get_my_role')])
        if (neverArrived([contractor, role])) return 'retry'
        const portal = contractor.error || role.error ? null : portalFor(contractor.data, role.data, user.user_metadata?.invite_code)
        if (portal) { window.location.replace(portal); return 'left' }
      }

      // ── Resolve effective owner ID (sub-users get their owner's ID) ──
      let resolvedOwnerId = user.id
      try {
        const { data: ownerIdData } = await supabase.rpc('get_effective_owner_id')
        if (ownerIdData) resolvedOwnerId = ownerIdData as string
      } catch { /* phase10.sql not run yet — use own ID */ }
      dataOwnerIdRef.current = resolvedOwnerId

      // ── Check if this user is a team member ──
      try {
        const { data: memberRow } = await supabase
          .from('team_members').select('*').eq('auth_user_id', user.id).maybeSingle()
        if (memberRow) {
          const member = mapTeamMember(memberRow as Record<string, unknown>)
          setCurrentMember(member)
          setIsOwner(false)
          setPermissions(member.permissions || FULL_PERMISSIONS)
          // fire-and-forget — don't block the data load
          // (a database function, so members never need write access to their own team record)
          supabase.rpc('touch_team_member_activity').then(() => {}, () => {})
        } else {
          setIsOwner(true)
          setPermissions(FULL_PERMISSIONS)
          // Load team members for the owner
          const { data: teamData } = await supabase
            .from('team_members').select('*').order('created_at', { ascending: true })
          if (Array.isArray(teamData)) {
            setTeamMembers(teamData.map(r => mapTeamMember(r as Record<string, unknown>)))
          }
        }
      } catch { /* phase10.sql not run yet — single-user mode */ }

      const [jobsRes, quotesRes, clientsRes, settingsRes, ganttRes, invoicesRes, notesRes, variationsRes, billsRes, paymentsRes, portalStatusRes, templatesRes, contractsRes, assignRes] = await Promise.all([
        supabase.from('jobs').select('*').order('created_at', { ascending: true }),
        // without the property photos, which are most of the size of the quotes: each is fetched when its quote is looked at. A database missing a column gets everything, as before
        (async () => {
          const lean = await supabase.from('quotes').select(QUOTE_LIST_COLUMNS).order('created_at', { ascending: true })
          return lean.error ? await supabase.from('quotes').select('*').order('created_at', { ascending: true }) : lean
        })(),
        supabase.from('clients').select('*').order('created_at', { ascending: true }),
        supabase.from('settings').select('*').eq('user_id', resolvedOwnerId).maybeSingle(),
        supabase.from('gantt_states').select('*'),
        supabase.from('invoices').select('*').order('created_at', { ascending: false }),
        supabase.from('job_notes').select('*').order('created_at', { ascending: true }),
        supabase.from('variations').select('*').order('created_at', { ascending: true }),
        supabase.from('bills').select('*').order('created_at', { ascending: false }),
        (async () => { try { return await supabase.from('job_payments').select('*').order('payment_date', { ascending: false }) } catch { return { data: null } } })(),
        (async () => { try { return await supabase.rpc('get_clients_with_portal_status') } catch { return { data: null } } })(),
        (async () => { try { return await supabase.from('job_type_templates').select('*') } catch { return { data: null } } })(),
        (async () => { try { return await supabase.from('contracts').select('*').order('created_at', { ascending: true }) } catch { return { data: null } } })(),
        (async () => { try { return await supabase.from('task_assignments').select('*') } catch { return { data: null, error: { message: 'unavailable' } } } })(),
      ])

      // never carry on with an empty app because the signal dropped part-way
      if (neverArrived([jobsRes, quotesRes, clientsRes, settingsRes])) return 'retry'

      // task_assignments only exists once supabase/task-assignments.sql has been run; until then the feature stays switched off
      if (assignRes && !('error' in assignRes && assignRes.error) && Array.isArray(assignRes.data)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        setTaskAssignments((assignRes.data as any[]).map(r => ({ id: r.id, jobId: r.job_id, phaseId: r.phase_id, assigneeId: r.assignee_id || null, assigneeName: r.assignee_name, dayOffsets: Array.isArray(r.day_offsets) ? r.day_offsets : null })))
        setTaskAssignmentsReady(true)
      } else {
        setTaskAssignmentsReady(false)
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const portalStatusMap: Record<string, any> = {}
      if (Array.isArray(portalStatusRes?.data)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ;(portalStatusRes.data as any[]).forEach((r: any) => { portalStatusMap[r.id] = r })
      }

      if (jobsRes.data) {
        setJobs(jobsRes.data.map(r => ({
          id: r.id, clientId: r.client_id ?? null, client: r.client, type: r.type, title: r.title || '', address: r.address,
          value: Number(r.value), stage: r.stage, start: r.start_date || '',
          weeks: r.weeks, done: r.done, notes: r.notes, quoteId: r.quote_id || undefined,
          archived: !!r.archived, color: r.color || undefined,
        })))
      }

      if (quotesRes.data) {
        // a deleted quote is kept (status 'deleted') but is in no list but Recently deleted
        setQuotes(quotesRes.data.filter(r => r.status !== 'deleted').map(quoteFromRow))
        setDeletedQuotes(quotesRes.data.filter(r => r.status === 'deleted').map(quoteFromRow))
      }

      if (clientsRes.data) {
        setClients(clientsRes.data.map(r => ({
          id: r.id, name: r.name, first: r.first_name || '', last: r.last_name || '',
          phone: r.phone || '', email: r.email || '', address: r.address || '',
          notes: r.notes || '', paymentTerms: r.payment_terms || 'Payment on receipt',
          clientType: (['supplier', 'subcontractor'].includes(r.client_type) ? r.client_type : 'client') as 'client' | 'supplier' | 'subcontractor',
          addedFrom: r.added_from || '',
          portalInvitedAt: portalStatusMap[r.id]?.portal_invited_at || null,
          portalStatus: (portalStatusMap[r.id]?.portal_status || (r.email ? 'not_invited' : 'no_email')) as PortalStatus,
          portalLastLogin: portalStatusMap[r.id]?.portal_last_login || null,
          portalSettings: (r.portal_settings && typeof r.portal_settings === 'object'
            ? { ...DEFAULT_CLIENT_PORTAL_SETTINGS, ...(r.portal_settings as Partial<ClientPortalSettings>) }
            : DEFAULT_CLIENT_PORTAL_SETTINGS),
          subHourlyRate: r.sub_hourly_rate ?? null,
          subDayRate: r.sub_day_rate ?? null,
          subHalfDayRate: r.sub_half_day_rate ?? null,
          cisRegistered: r.cis_registered ?? false,
          cisPercentage: r.cis_percentage ?? null,
          subPaymentType: r.sub_payment_type || 'invoice',
          isPaye: r.is_paye ?? false,
          paidViaPayroll: typeof r.paid_via_payroll === 'boolean' ? r.paid_via_payroll : null,
          xeroContactId: r.xero_contact_id || null,
          accountNumber: r.account_number || '',
          postcode: r.postcode || '',
        })))
      }

      if (clientsRes.data) {
        setSuppliers(clientsRes.data
          .filter(r => ['supplier', 'subcontractor'].includes(r.client_type))
          .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
          .map(r => ({
            id: r.id, name: r.name || '',
            contactName: [r.first_name, r.last_name].filter(Boolean).join(' '),
            phone: r.phone || '', email: r.email || '', address: r.address || '',
            notes: r.notes || '', accountNumber: r.account_number || '', postcode: r.postcode || '', addedFrom: r.added_from || '',
            xeroContactId: r.xero_contact_id || null,
          })))
      }

      if (settingsRes.data) {
        const sd = settingsRes.data
        setSettings({
          name: sd.company_name, tagline: sd.tagline,
          contact: sd.contact, phone: sd.phone,
          email: sd.email, address: sd.address,
          terms: sd.terms, extra: sd.extra,
          logo: sd.logo,
          vatNumber:     sd.vat_number     ?? '',
          companyNumber: sd.company_number ?? '',
          website:       sd.website        ?? '',
          paused:        sd.paused === true,
          termsVersion:  sd.terms_version,
          defaultMarkup: sd.default_markup != null ? Number(sd.default_markup) : 20,
          vatRegistered: sd.vat_registered ?? false,
          vatRate:       sd.vat_rate != null ? Number(sd.vat_rate) : 20,
          invoiceVatDefault:      sd.invoice_vat_default     ?? true,
          invoicePaymentDays:     sd.invoice_payment_days    ?? 30,
          invoicePaymentMethods:  sd.invoice_payment_methods ?? ['Bank Transfer'],
          invoiceBankName:        sd.invoice_bank_name       ?? '',
          invoiceAccountName:     sd.invoice_account_name    ?? '',
          invoiceSortCode:        sd.invoice_sort_code       ?? '',
          invoiceAccountNumber:   sd.invoice_account_number  ?? '',
          invoiceDefaultNotes:    sd.invoice_default_notes   ?? '',
          xeroAccountCodes: (sd.xero_account_codes as XeroAccountCodes | null) ?? undefined,
        })
      }

      // "Has a company": a settings row, or (older accounts) any existing jobs/quotes/clients. If the settings lookup itself
      // failed we assume yes — never send an established owner to onboarding because of a transient error.
      setHasCompany(settingsRes.error ? true : !!settingsRes.data || !!jobsRes.data?.length || !!quotesRes.data?.length || !!clientsRes.data?.length)

      if (ganttRes.data) {
        const map: Record<string, GanttState> = {}
        ganttRes.data.forEach(r => { map[r.job_id] = r.state })
        setGanttStates(map)
      }

      if (invoicesRes.data) {
        setInvoices(invoicesRes.data.map(r => ({
          id: r.id, ref: r.ref, jobId: r.job_id || '', quoteId: r.quote_id || '',
          clientName: r.client_name, clientAddress: r.client_address || '',
          clientEmail: r.client_email || '', lineItems: r.line_items || [],
          subtotal: Number(r.subtotal), vatIncluded: r.vat_included,
          vatAmount: Number(r.vat_amount), total: Number(r.total),
          status: r.status, issueDate: r.issue_date || '', dueDate: r.due_date || '',
          notes: r.notes || '', createdAt: r.created_at,
          paymentPlan: r.payment_plan || null,
          syncToXero: r.sync_to_xero ?? false,
          xeroInvoiceId: r.xero_invoice_id || undefined,
        })))
      }

      if (notesRes.data) {
        setJobNotes(notesRes.data.map(r => ({
          id: r.id, jobId: r.job_id, note: r.note, rawNote: r.raw_note ?? undefined,
          tag: r.tag ?? undefined, actionItems: r.action_items ?? [], source: r.source ?? 'typed',
          authorName: r.author_name ?? undefined,
          seenAt: 'seen_at' in r ? (r.seen_at ?? null) : r.created_at,
          createdAt: r.created_at,
        })))
      }

      if (paymentsRes.data) {
        setJobPayments(paymentsRes.data.map(r => ({
          id: r.id, jobId: r.job_id, amount: Number(r.amount),
          paymentDate: r.payment_date, method: r.method as PaymentMethod,
          notes: r.notes || undefined, createdAt: r.created_at,
        })))
      }

      if (variationsRes.data) {
        setVariations(variationsRes.data.map(r => ({
          id: r.id, jobId: r.job_id, ref: r.ref, title: r.title,
          description: r.description, status: r.status as VariationStatus,
          items: r.items || [], markup: Number(r.markup), vatIncluded: r.vat_included,
          total: Number(r.total), notes: r.notes || '', locked: r.locked,
          clientApprovedAt: r.client_approved_at || null,
          clientApprovedBy: r.client_approved_by || null,
          clientRejectedAt: r.client_rejected_at || null,
          clientRejectionReason: r.client_rejection_reason || null,
          sentAt: r.sent_at || null,
          resentAt: r.resent_at || null,
          createdAt: r.created_at,
        })))
      }

      if (contractsRes.data) {
        setContracts(contractsRes.data.map(r => ({
          id: r.id, jobId: r.job_id, quoteId: r.quote_id || null,
          status: r.status, fields: r.fields || {},
          paymentMode: r.payment_mode || 'simple', paymentSchedule: r.payment_schedule || [],
          secondClientName: r.second_client_name || null,
          draftAttachmentId: r.draft_attachment_id || null,
          signedAttachmentId: r.signed_attachment_id || null,
          builderSignedAt: r.builder_signed_at || null, builderSignedBy: r.builder_signed_by || null,
          clientSignedAt: r.client_signed_at || null, clientSignedBy: r.client_signed_by || null,
          client2SignedAt: r.client2_signed_at || null, client2SignedBy: r.client2_signed_by || null,
          createdAt: r.created_at, updatedAt: r.updated_at,
        })))
      }

      if (billsRes.data) {
        setBills(billsRes.data.map(r => ({
          id: r.id, ref: r.ref,
          supplierId: r.contact_id || r.supplier_id || '', supplierName: r.supplier_name || '',
          jobId: r.job_id || '',
          billDate: r.bill_date || '', dueDate: r.due_date || '',
          description: r.description || '',
          lineItems: r.line_items || [],
          labourAmount: Number(r.labour_amount), materialsAmount: Number(r.materials_amount),
          plantAmount: Number(r.plant_amount), otherAmount: Number(r.other_amount),
          subtotal: Number(r.subtotal),
          cisRate: Number(r.cis_rate), cisDeduction: Number(r.cis_deduction),
          totalPayable: Number(r.total_payable),
          status: r.status as BillStatus, notes: r.notes || '',
          syncToXero: r.sync_to_xero ?? false,
          xeroBillId: r.xero_bill_id || undefined,
          documentId: r.document_id || undefined,
          createdAt: r.created_at,
        })))
      }

      if (Array.isArray(templatesRes?.data)) {
        const map: Record<string, TemplatePhaseData[]> = {}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ;(templatesRes.data as any[]).forEach((r: any) => { map[r.job_type] = r.template })
        setCustomTemplates(map)
      }

      setLoading(false)
      return 'done'
    }
    async function run() {
      if (stopped || running) return
      running = true
      clearTimeout(timer)
      let outcome: 'done' | 'retry' | 'left' = 'retry'
      try { outcome = await load() } catch (err) { console.error('Could not load the account:', err) }
      running = false
      if (stopped) return
      failed = outcome === 'retry'
      setLoadFailed(failed)
      if (failed) timer = setTimeout(run, retryDelayMs(attempt++))
    }
    const wake = () => { if (failed && document.visibilityState !== 'hidden') run() }
    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', wake)
    run()
    return () => { stopped = true; clearTimeout(timer); window.removeEventListener('online', wake); document.removeEventListener('visibilitychange', wake) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const jobsRef = useRef<Job[]>([])
  useEffect(() => { jobsRef.current = jobs }, [jobs])
  const clientsRef = useRef<Client[]>([])
  useEffect(() => { clientsRef.current = clients }, [clients])
  // Which contact a quote or job is linked to (lib/contact-link.ts). Written on its own, so a database without supabase/contact-link.sql saves everything else as before.
  const writeLink = useCallback(async (table: 'quotes' | 'jobs', id: string, clientId: string | null): Promise<boolean> => {
    const { error } = await supabase.from(table).update({ client_id: clientId }).eq('id', id)
    return !error
  }, [supabase])

  const setContactLink = useCallback(async (kind: 'quote' | 'job', id: string, clientId: string | null): Promise<boolean> => {
    if (!(await writeLink(kind === 'quote' ? 'quotes' : 'jobs', id, clientId))) return false
    if (kind === 'quote') setQuotes(prev => prev.map(q => q.id === id ? { ...q, clientId } : q))
    else setJobs(prev => prev.map(j => j.id === id ? { ...j, clientId } : j))
    return true
  }, [writeLink])

  // ── Jobs ─────────────────────────────────────────────────────
  const addJob = useCallback(async (job: Omit<Job, 'id'>): Promise<Job> => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    const { data, error } = await supabase.from('jobs').insert({
      user_id: ownerId, client: job.client, type: job.type, title: job.title || '', address: job.address,
      value: job.value, stage: job.stage, start_date: job.start || null,
      weeks: job.weeks, done: job.done, notes: job.notes, quote_id: job.quoteId || null,
      color: job.color || null,
    }).select().single()
    if (error) throw error
    const newJob: Job = {
      id: data.id, client: data.client, type: data.type, title: data.title || '', address: data.address,
      value: Number(data.value), stage: data.stage, start: data.start_date || '',
      weeks: data.weeks, done: data.done, notes: data.notes, quoteId: data.quote_id || undefined,
      archived: !!data.archived, color: data.color || undefined,
    }
    const link = linkForNewJob(job, quotesRef.current.find(q => q.id === job.quoteId), clientsRef.current)
    if (link && await writeLink('jobs', newJob.id, link)) newJob.clientId = link
    setJobs(prev => [...prev, newJob])
    return newJob
  }, [supabase])

  const updateJob = useCallback(async (job: Job) => {
    await supabase.from('jobs').update({
      client: job.client, type: job.type, title: job.title || '', address: job.address, value: job.value,
      stage: job.stage, start_date: job.start || null, weeks: job.weeks,
      done: job.done, notes: job.notes, quote_id: job.quoteId || null,
      archived: !!job.archived, color: job.color || null,
    }).eq('id', job.id)
    const before = jobsRef.current.find(j => j.id === job.id)
    let clientId = before?.clientId ?? null
    if (before) {
      const link = linkAfterSave({ name: before.client, clientId }, { name: job.client }, clientsRef.current)
      if (link !== clientId && await writeLink('jobs', job.id, link)) clientId = link
    }
    setJobs(prev => prev.map(j => j.id === job.id ? { ...job, clientId } : j))
  }, [supabase])

  const deleteJob = useCallback(async (id: string) => {
    await supabase.from('jobs').delete().eq('id', id)
    await supabase.from('gantt_states').delete().eq('job_id', id)
    await supabase.from('job_notes').delete().eq('job_id', id)
    try { await supabase.from('job_payments').delete().eq('job_id', id) } catch { /* table may not exist yet */ }
    await supabase.from('variations').delete().eq('job_id', id)
    setJobs(prev => prev.filter(j => j.id !== id))
    setGanttStates(prev => { const n = { ...prev }; delete n[id]; return n })
    setJobNotes(prev => prev.filter(n => n.jobId !== id))
    setVariations(prev => prev.filter(v => v.jobId !== id))
  }, [supabase])

  // ── Quotes ───────────────────────────────────────────────────
  const nextQuoteRef = useCallback(() => {
    return 'QT-' + String(Math.floor(Math.random() * 9000) + 1000)
  }, [])

  const addQuote = useCallback(async (q: Omit<Quote, 'id' | 'ref' | 'savedDate'>): Promise<Quote> => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    const ref = 'QT-' + String(Math.floor(Math.random() * 9000) + 1000)
    const savedDate = new Date().toLocaleDateString('en-GB')
    const { data, error } = await supabase.from('quotes').insert({
      user_id: ownerId, ref, saved_date: savedDate, last_edited: '',
      status: q.status || 'pending', job_type: q.jobType, title: q.title || '', markup: q.markup,
      vat_included: q.vatIncluded, scope: q.scope, photo: q.photo ?? '',
      converted_to_job: false, customer: q.customer, phases: q.phases,
      quote_source: q.quoteSource || null,
      expiry_days: q.expiryDays ?? null,
      // only when there is a plan to save (so a database without quote-payment-plan.sql still saves new quotes)
      ...(q.paymentPlan ? { payment_plan: q.paymentPlan } : {}),
    }).select().single()
    if (error) throw error
    const newQuote: Quote = {
      id: data.id, ref: data.ref, savedDate: data.saved_date, lastEdited: data.last_edited,
      status: data.status, jobType: data.job_type, title: data.title || '', markup: Number(data.markup),
      vatIncluded: data.vat_included, scope: data.scope, photo: photoFromRow(data),
      convertedToJob: data.converted_to_job, customer: data.customer, phases: data.phases,
      quoteSource: data.quote_source || undefined,
      expiryDays: data.expiry_days ?? null,
      paymentPlan: 'payment_plan' in data ? cleanPlan(data.payment_plan) : undefined,
      clientView: 'client_view' in data ? (data.client_view || null) : undefined,
    }
    const link = contactIdFor(q.customer, clientsRef.current)
    if (link && await writeLink('quotes', newQuote.id, link)) newQuote.clientId = link
    setQuotes(prev => [...prev, newQuote])
    return newQuote
  }, [supabase])

  // Saving a quote checks what the database said: an error, or an update that changed no quote at all (it has been deleted, or is not yours), is thrown, so the screen can say so
  // instead of "updated successfully".
  const updateQuote = useCallback(async (q: Quote) => {
    // the photo is only sent when it has really changed (it is large, and a quote opened without it must never lose it)
    const photo = photoToWrite(q.photo, quotesRef.current.find(x => x.id === q.id)?.photo)
    const { data: changed, error } = await supabase.from('quotes').update({
      status: q.status, job_type: q.jobType, title: q.title || '', markup: q.markup,
      vat_included: q.vatIncluded, scope: q.scope, ...photo,
      converted_to_job: q.convertedToJob, customer: q.customer, phases: q.phases,
      quote_source: q.quoteSource || null,
      expiry_days: q.expiryDays ?? null,
      pre_archive_status: q.preArchiveStatus || null,
      // only sent when the column is known to exist, so an update never fails on a database that hasn't had quote-scope-notes.sql run
      ...(q.scopeNotes !== undefined ? { scope_notes: q.scopeNotes } : {}),
      // likewise for supabase/quote-payment-plan.sql
      ...(q.paymentPlan !== undefined ? { payment_plan: q.paymentPlan } : {}),
      // the view chosen when it was sent: only written when there is one, so an edit elsewhere never wipes it
      ...(q.clientView ? { client_view: q.clientView } : {}),
      last_edited: new Date().toLocaleDateString('en-GB'),
    }).eq('id', q.id).select('id')
    if (error) throw error
    if (!changed || changed.length === 0) throw new QuoteGoneError()
    const before = quotesRef.current.find(x => x.id === q.id)
    let clientId = before?.clientId ?? null
    if (before) {
      const link = linkAfterSave({ ...before.customer, clientId }, q.customer, clientsRef.current)
      if (link !== clientId && await writeLink('quotes', q.id, link)) clientId = link
    }
    setQuotes(prev => prev.map(x => x.id === q.id ? { ...q, photo: photo.photo ?? x.photo, clientId, clientView: q.clientView !== undefined ? q.clientView : x.clientView, lastEdited: new Date().toLocaleDateString('en-GB') } : x))
  }, [supabase])

  // The property photo of one quote, fetched the first time it is wanted and then kept with the quote
  const loadQuotePhoto = useCallback(async (id: string): Promise<string> => {
    const have = [...quotesRef.current, ...deletedQuotesRef.current].find(q => q.id === id)
    if (have?.photo !== undefined) return have.photo
    const { data, error } = await supabase.from('quotes').select('photo').eq('id', id).maybeSingle()
    if (error) throw error
    if (!data) return ''
    const photo = (data.photo as string | null) || ''
    const put = (q: Quote) => (q.id === id && q.photo === undefined ? { ...q, photo } : q)
    setQuotes(prev => prev.map(put))
    setDeletedQuotes(prev => prev.map(put))
    return photo
  }, [supabase])

  // Delete moves a quote (and any versions made from it) to Recently deleted: its status becomes 'deleted' and the status it had is kept in pre_archive_status, so it can be put back.
  // A deleted quote is hidden everywhere, including from the client portal, which only ever shows sent / approved / rejected quotes.
  const deleteQuote = useCallback(async (id: string) => {
    const group = quotesRef.current.filter(q => q.id === id || q.parentQuoteId === id)
    if (group.length === 0) return
    for (const q of group) {
      // an archived quote keeps the status it was archived from, so putting it back reinstates it
      const was = q.status === 'archived' ? (q.preArchiveStatus || 'accepted') : q.status
      const { data, error } = await supabase.from('quotes').update({ status: 'deleted', pre_archive_status: was }).eq('id', q.id).select('id')
      if (error) throw error
      if (!data || data.length === 0) throw new QuoteGoneError()
    }
    const ids = new Set(group.map(q => q.id))
    setQuotes(prev => prev.filter(q => !ids.has(q.id)))
    setDeletedQuotes(prev => [...group.map(q => ({ ...q, status: 'deleted' as const, preArchiveStatus: q.status === 'archived' ? (q.preArchiveStatus || 'accepted') : q.status })), ...prev])
  }, [supabase])

  const restoreQuote = useCallback(async (id: string) => {
    const group = deletedQuotesRef.current.filter(q => q.id === id || q.parentQuoteId === id)
    if (group.length === 0) return
    const back: Quote[] = []
    for (const q of group) {
      const to = (q.preArchiveStatus || 'draft') as Quote['status']
      const { data, error } = await supabase.from('quotes').update({ status: to, pre_archive_status: null }).eq('id', q.id).select('id')
      if (error) throw error
      if (!data || data.length === 0) throw new QuoteGoneError()
      back.push({ ...q, status: to, preArchiveStatus: null })
    }
    const ids = new Set(group.map(q => q.id))
    setDeletedQuotes(prev => prev.filter(q => !ids.has(q.id)))
    setQuotes(prev => [...prev, ...back])
  }, [supabase])

  // Only a quote that is already in Recently deleted can be destroyed here, never a live one
  const purgeQuote = useCallback(async (id: string) => {
    const { error } = await supabase.from('quotes').delete().eq('id', id).eq('status', 'deleted')
    if (error) throw error
    setDeletedQuotes(prev => prev.filter(q => q.id !== id && q.parentQuoteId !== id))
  }, [supabase])

  // ── Clients ──────────────────────────────────────────────────
  const addClient = useCallback(async (c: Omit<Client, 'id'>): Promise<Client> => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    const portalSettings = c.portalSettings || DEFAULT_CLIENT_PORTAL_SETTINGS
    const basePayload = {
      user_id: ownerId, name: c.name, first_name: c.first, last_name: c.last,
      phone: c.phone, email: c.email, address: c.address,
      notes: c.notes, payment_terms: c.paymentTerms || 'Payment on receipt',
      client_type: c.clientType || 'client',
      added_from: c.addedFrom,
      updated_at: new Date().toISOString(),
      sub_hourly_rate: c.subHourlyRate ?? null,
      sub_day_rate: c.subDayRate ?? null,
      sub_half_day_rate: c.subHalfDayRate ?? null,
      cis_registered: c.cisRegistered ?? false,
      cis_percentage: c.cisPercentage ?? null,
      sub_payment_type: c.subPaymentType || 'invoice',
      is_paye: c.isPaye ?? false,
    }
    // Try with portal_settings column; fall back without it if column doesn't exist yet
    let res = await supabase.from('clients').insert({ ...basePayload, portal_settings: portalSettings }).select().single()
    if (res.error) {
      res = await supabase.from('clients').insert(basePayload).select().single()
    }
    if (res.error) throw res.error
    const data = res.data
    // a contact added by hand on purpose is wanted again: forget any "deleted" record for the same name or email
    try {
      const nm = (c.name || '').trim(), em = (c.email || '').trim()
      if (nm) await supabase.from('deleted_contacts').delete().eq('user_id', ownerId).ilike('name', escapeLike(nm))
      if (em) await supabase.from('deleted_contacts').delete().eq('user_id', ownerId).ilike('email', escapeLike(em))
    } catch { /* nothing to forget */ }
    if (c.accountNumber) await supabase.from('clients').update({ account_number: c.accountNumber }).eq('id', data.id)
    // the postcode is written on its own, so a database without the column (supabase/client-postcode.sql) still saves everything else
    if (c.postcode) await supabase.from('clients').update({ postcode: c.postcode }).eq('id', data.id)
    if (c.paidViaPayroll !== undefined && c.paidViaPayroll !== null) await supabase.from('clients').update({ paid_via_payroll: c.paidViaPayroll }).eq('id', data.id)
    const created: Client = {
      id: data.id, name: data.name, first: data.first_name || '', last: data.last_name || '',
      phone: data.phone || '', email: data.email || '', address: data.address || '',
      notes: data.notes || '', paymentTerms: data.payment_terms || 'Payment on receipt',
      clientType: (['supplier', 'subcontractor'].includes(data.client_type) ? data.client_type : 'client') as 'client' | 'supplier' | 'subcontractor',
      addedFrom: data.added_from || '',
      portalInvitedAt: null, portalStatus: 'not_invited', portalLastLogin: null,
      portalSettings,
      accountNumber: c.accountNumber || '',
      postcode: c.postcode || '',
      subHourlyRate: data.sub_hourly_rate ?? null,
      subDayRate: data.sub_day_rate ?? null,
      subHalfDayRate: data.sub_half_day_rate ?? null,
      cisRegistered: data.cis_registered ?? false,
      cisPercentage: data.cis_percentage ?? null,
      subPaymentType: data.sub_payment_type || 'invoice',
      isPaye: data.is_paye ?? false,
      xeroContactId: data.xero_contact_id || null,
    }
    setClients(prev => [...prev, created])
    if (isSupplierType(data.client_type)) setSuppliers(prev => withSupplier(prev, supplierFromClient({
      id: data.id, name: data.name, first: data.first_name || '', last: data.last_name || '', phone: data.phone || '', email: data.email || '', address: data.address || '',
      notes: data.notes || '', addedFrom: data.added_from || '', xeroContactId: data.xero_contact_id || null, accountNumber: c.accountNumber || '', postcode: c.postcode || '',
    } as Client)))
    return created
  }, [supabase])

  const updateClient = useCallback(async (c: Client) => {
    const basePayload = {
      name: c.name, first_name: c.first, last_name: c.last,
      phone: c.phone, email: c.email, address: c.address, notes: c.notes,
      payment_terms: c.paymentTerms || 'Payment on receipt',
      client_type: c.clientType || 'client',
      updated_at: new Date().toISOString(),
      sub_hourly_rate: c.subHourlyRate ?? null,
      sub_day_rate: c.subDayRate ?? null,
      sub_half_day_rate: c.subHalfDayRate ?? null,
      cis_registered: c.cisRegistered ?? false,
      cis_percentage: c.cisPercentage ?? null,
      sub_payment_type: c.subPaymentType || 'invoice',
      is_paye: c.isPaye ?? false,
    }
    // Try with portal_settings column; fall back without it if column doesn't exist yet
    const { error } = await supabase.from('clients').update({
      ...basePayload,
      portal_settings: c.portalSettings || DEFAULT_CLIENT_PORTAL_SETTINGS,
    }).eq('id', c.id)
    if (error) {
      await supabase.from('clients').update(basePayload).eq('id', c.id)
    }
    // paid through payroll or billed: written on its own so a database without the column (supabase/sub-payroll.sql) still saves everything else
    if (c.paidViaPayroll !== undefined) await supabase.from('clients').update({ paid_via_payroll: c.paidViaPayroll }).eq('id', c.id)
    // our account number with a supplier, written on its own so a database without the column still saves everything else
    if (c.accountNumber !== undefined) await supabase.from('clients').update({ account_number: c.accountNumber }).eq('id', c.id)
    if (c.postcode !== undefined) await supabase.from('clients').update({ postcode: c.postcode }).eq('id', c.id)
    setClients(prev => prev.map(x => x.id === c.id ? c : x))
    // the same person in the suppliers list (orders, price requests): follow the change, or drop it if it is no longer a supplier or subcontractor
    setSuppliers(prev => isSupplierType(c.clientType) ? withSupplier(prev, supplierFromClient(c, prev.find(x => x.id === c.id))) : prev.filter(x => x.id !== c.id))
  }, [supabase])

  const deleteClient = useCallback(async (id: string) => {
    // Remember it first, so the Xero contact sync does not bring it back. (If the table has not been created yet this quietly does nothing.)
    try {
      const { data: row } = await supabase.from('clients').select('user_id, name, email, client_type, xero_contact_id').eq('id', id).maybeSingle()
      if (row) await supabase.from('deleted_contacts').insert({ user_id: row.user_id, name: row.name, email: row.email, client_type: row.client_type, xero_contact_id: row.xero_contact_id })
    } catch { /* not remembered this time */ }
    // the files kept on the contact go too (their storage would otherwise be left behind, using space)
    await removeAllClientFiles(supabase, id)
    await supabase.from('clients').delete().eq('id', id)
    setClients(prev => prev.filter(c => c.id !== id))
    setSuppliers(prev => prev.filter(s => s.id !== id))
  }, [supabase])

  const markPortalInvite = useCallback(async (clientId: string) => {
    await supabase.rpc('mark_portal_invite', { p_client_id: clientId })
    const now = new Date().toISOString()
    setClients(prev => prev.map(c => c.id === clientId
      ? { ...c, portalInvitedAt: now, portalStatus: c.portalStatus === 'active' ? 'active' : 'invited' }
      : c
    ))
  }, [supabase])

  const upsertClientFromQuote = useCallback(async (customer: Quote['customer'], quoteId?: string) => {
    if (!customer.name) return
    const linkQuote = async (contact: Client) => {
      const link = quoteId ? contactIdFor(customer, [contact]) : null
      if (link && await writeLink('quotes', quoteId!, link)) setQuotes(prev => prev.map(x => x.id === quoteId ? { ...x, clientId: link } : x))
    }
    const nameLower = customer.name.trim().toLowerCase()
    const existing = clients.find(c =>
      (c.name || '').toLowerCase() === nameLower ||
      ((c.first + ' ' + c.last).trim()).toLowerCase() === nameLower
    )
    if (existing) {
      const updated = {
        ...existing,
        email: customer.email && !existing.email ? customer.email : existing.email,
        phone: customer.phone && !existing.phone ? customer.phone : existing.phone,
        address: customer.address && !existing.address ? customer.address : existing.address,
      }
      await updateClient(updated)
      // only when nobody else could be meant
      if (contactIdFor(customer, clientsRef.current) === existing.id) await linkQuote(updated)
    } else {
      const salutations = ['mr','mrs','ms','miss','dr']
      const parts = customer.name.trim().split(' ')
      const nameParts = parts.filter(p => !salutations.includes(p.replace(/[^a-z]/gi,'').toLowerCase()))
      const useParts = nameParts.length ? nameParts : parts
      const first = useParts.slice(0, -1).join(' ') || useParts[0] || customer.name
      const last = useParts.length > 1 ? useParts[useParts.length - 1] : ''
      const made = await addClient({
        name: customer.name, first, last,
        phone: customer.phone || '', email: customer.email || '',
        address: customer.address || '', notes: '', paymentTerms: 'Payment on receipt',
        clientType: 'client',
        addedFrom: 'quote',
      })
      await linkQuote(made)
    }
  }, [clients, addClient, updateClient, writeLink])

  // ── Suppliers (now stored in clients table with client_type='supplier') ───────
  const addSupplier = useCallback(async (s: Omit<Supplier, 'id'>) => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    const nameParts = s.contactName.trim().split(' ')
    const { data, error } = await supabase.from('clients').insert({
      user_id: ownerId, name: s.name,
      first_name: nameParts[0] || '', last_name: nameParts.slice(1).join(' ') || '',
      phone: s.phone, email: s.email, address: s.address, notes: s.notes,
      account_number: s.accountNumber, client_type: 'supplier',
      added_from: s.addedFrom, updated_at: new Date().toISOString(),
    }).select().single()
    if (error) throw error
    if (s.postcode) await supabase.from('clients').update({ postcode: s.postcode }).eq('id', data.id)
    setSuppliers(prev => [...prev, {
      id: data.id, name: data.name || '',
      contactName: [data.first_name, data.last_name].filter(Boolean).join(' '),
      phone: data.phone || '', email: data.email || '', address: data.address || '', postcode: s.postcode || '',
      notes: data.notes || '', accountNumber: data.account_number || '', addedFrom: data.added_from || '',
      xeroContactId: data.xero_contact_id || null,
    }])
    // and in Contacts
    setClients(prev => prev.some(x => x.id === data.id) ? prev : [...prev, clientFromSupplierRow(data)])
  }, [supabase])

  const updateSupplier = useCallback(async (s: Supplier) => {
    const nameParts = s.contactName.trim().split(' ')
    await supabase.from('clients').update({
      name: s.name, first_name: nameParts[0] || '', last_name: nameParts.slice(1).join(' ') || '',
      phone: s.phone, email: s.email, address: s.address, notes: s.notes,
      account_number: s.accountNumber, updated_at: new Date().toISOString(),
    }).eq('id', s.id)
    if (s.postcode !== undefined) await supabase.from('clients').update({ postcode: s.postcode }).eq('id', s.id)
    setSuppliers(prev => prev.map(x => x.id === s.id ? s : x))
    // and in Contacts: the same person, with the same details (their portal and rate settings stay as they are)
    setClients(prev => prev.map(x => x.id === s.id ? { ...x, name: s.name, first: nameParts[0] || '', last: nameParts.slice(1).join(' ') || '', phone: s.phone, email: s.email, address: s.address, postcode: s.postcode ?? x.postcode, notes: s.notes, accountNumber: s.accountNumber } : x))
  }, [supabase])

  const deleteSupplier = useCallback(async (id: string) => {
    await supabase.from('clients').delete().eq('id', id)
    setSuppliers(prev => prev.filter(s => s.id !== id))
    setClients(prev => prev.filter(c => c.id !== id))
  }, [supabase])

  // ── Settings ─────────────────────────────────────────────────
  const acceptTerms = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    const { error } = await supabase.from('settings')
      .update({ terms_version: CURRENT_TERMS_VERSION, terms_accepted_at: new Date().toISOString() })
      .eq('user_id', ownerId)
    if (error) throw error
    setSettings(prev => ({ ...prev, termsVersion: CURRENT_TERMS_VERSION }))
  }, [supabase])

  const saveSettings = useCallback(async (s: Settings) => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    await supabase.from('settings').upsert({
      user_id: ownerId, company_name: s.name, tagline: s.tagline,
      contact: s.contact, phone: s.phone, email: s.email, address: s.address,
      terms: s.terms, extra: s.extra, logo: s.logo,
      invoice_vat_default:      s.invoiceVatDefault     ?? true,
      invoice_payment_days:     s.invoicePaymentDays    ?? 30,
      invoice_payment_methods:  s.invoicePaymentMethods ?? ['Bank Transfer'],
      invoice_bank_name:        s.invoiceBankName       ?? '',
      invoice_account_name:     s.invoiceAccountName    ?? '',
      invoice_sort_code:        s.invoiceSortCode       ?? '',
      invoice_account_number:   s.invoiceAccountNumber  ?? '',
      invoice_default_notes:    s.invoiceDefaultNotes   ?? '',
      xero_account_codes:       s.xeroAccountCodes      ?? null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' })
    // Registration details live in their own save: if supabase/company-details.sql hasn't been run yet,
    // only these three fields fail to save — everything above still does.
    const { error: legalErr } = await supabase.from('settings').update({
      vat_number: s.vatNumber ?? '', company_number: s.companyNumber ?? '', website: s.website ?? '',
      default_markup: s.defaultMarkup ?? 20, vat_registered: s.vatRegistered ?? false, vat_rate: s.vatRate ?? 20,
    }).eq('user_id', ownerId)
    if (legalErr) console.error('[saveSettings] VAT/company number/website not saved — run supabase/company-details.sql:', legalErr.message)
    setSettings(s)
  }, [supabase])

  // ── Gantt ────────────────────────────────────────────────────
  const saveGanttState = useCallback(async (jobId: string, state: GanttState): Promise<boolean> => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { console.error('[saveGanttState] No authenticated user'); return false }
    const ownerId = dataOwnerIdRef.current || user.id
    const { error } = await supabase.from('gantt_states').upsert(
      { job_id: jobId, user_id: ownerId, state },
      { onConflict: 'job_id,user_id' }
    )
    if (error) {
      console.error('[saveGanttState] Supabase error:', error)
      return false
    }
    setGanttStates(prev => ({ ...prev, [jobId]: state }))
    return true
  }, [supabase])

  const getGanttState = useCallback((jobId: string): GanttState | null => {
    return ganttStates[jobId] || null
  }, [ganttStates])

  // ── Invoices ─────────────────────────────────────────────────
  const addInvoice = useCallback(async (inv: Omit<Invoice, 'id' | 'ref' | 'createdAt'>): Promise<Invoice> => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    // numbers run in order: the database counter, or (before supabase/invoice-numbers.sql is run) one more than the highest there is
    let ref: string
    const counted = await supabase.rpc('next_invoice_number')
    if (!counted.error && Number(counted.data) > 0) ref = invoiceRef(Number(counted.data))
    else {
      const had = await supabase.from('invoices').select('ref').eq('user_id', ownerId)
      if (had.error) throw had.error
      ref = nextInvoiceRef(had.data.map(r => r.ref as string))
    }
    const { data, error } = await supabase.from('invoices').insert({
      user_id: ownerId, ref,
      job_id: inv.jobId || '', quote_id: inv.quoteId || '',
      client_name: inv.clientName, client_address: inv.clientAddress,
      client_email: inv.clientEmail, line_items: inv.lineItems,
      subtotal: inv.subtotal, vat_included: inv.vatIncluded,
      vat_amount: inv.vatAmount, total: inv.total,
      status: inv.status, issue_date: inv.issueDate, due_date: inv.dueDate,
      notes: inv.notes, payment_plan: inv.paymentPlan || null,
      sync_to_xero: inv.syncToXero ?? false,
      xero_invoice_id: inv.xeroInvoiceId || null,
    }).select().single()
    if (error) throw error
    const newInv: Invoice = {
      id: data.id, ref: data.ref, jobId: data.job_id || '', quoteId: data.quote_id || '',
      clientName: data.client_name, clientAddress: data.client_address || '',
      clientEmail: data.client_email || '', lineItems: data.line_items || [],
      subtotal: Number(data.subtotal), vatIncluded: data.vat_included,
      vatAmount: Number(data.vat_amount), total: Number(data.total),
      status: data.status, issueDate: data.issue_date || '', dueDate: data.due_date || '',
      notes: data.notes || '', createdAt: data.created_at,
      paymentPlan: data.payment_plan || null,
      syncToXero: data.sync_to_xero ?? false,
      xeroInvoiceId: data.xero_invoice_id || undefined,
    }
    setInvoices(prev => [newInv, ...prev])
    return newInv
  }, [supabase])

  const updateInvoice = useCallback(async (inv: Invoice) => {
    await supabase.from('invoices').update({
      client_name: inv.clientName, client_address: inv.clientAddress,
      client_email: inv.clientEmail, line_items: inv.lineItems,
      subtotal: inv.subtotal, vat_included: inv.vatIncluded,
      vat_amount: inv.vatAmount, total: inv.total,
      status: inv.status, issue_date: inv.issueDate, due_date: inv.dueDate,
      notes: inv.notes, payment_plan: inv.paymentPlan || null,
      sync_to_xero: inv.syncToXero ?? false,
      xero_invoice_id: inv.xeroInvoiceId || null,
    }).eq('id', inv.id)
    setInvoices(prev => prev.map(x => x.id === inv.id ? inv : x))
  }, [supabase])

  const deleteInvoice = useCallback(async (id: string) => {
    await supabase.from('invoices').delete().eq('id', id)
    setInvoices(prev => prev.filter(i => i.id !== id))
  }, [supabase])

  // ── Variations ───────────────────────────────────────────────
  const addVariation = useCallback(async (
    jobId: string,
    v: Omit<Variation, 'id' | 'ref' | 'createdAt' | 'jobId'>
  ): Promise<Variation> => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    const ref = 'VAR-' + String(Math.floor(Math.random() * 9000) + 1000)
    const { data, error } = await supabase.from('variations').insert({
      user_id: ownerId, job_id: jobId, ref,
      title: v.title, description: v.description, status: v.status,
      items: v.items, markup: v.markup, vat_included: v.vatIncluded,
      total: v.total, notes: v.notes, locked: v.locked,
      client_approved_at: v.clientApprovedAt, client_approved_by: v.clientApprovedBy,
      client_rejected_at: v.clientRejectedAt, client_rejection_reason: v.clientRejectionReason,
      sent_at: v.sentAt, resent_at: v.resentAt || null,
    }).select().single()
    if (error) throw error
    const newVar: Variation = {
      id: data.id, jobId: data.job_id, ref: data.ref, title: data.title,
      description: data.description, status: data.status as VariationStatus,
      items: data.items || [], markup: Number(data.markup), vatIncluded: data.vat_included,
      total: Number(data.total), notes: data.notes || '', locked: data.locked,
      clientApprovedAt: data.client_approved_at || null,
      clientApprovedBy: data.client_approved_by || null,
      clientRejectedAt: data.client_rejected_at || null,
      clientRejectionReason: data.client_rejection_reason || null,
      sentAt: data.sent_at || null, resentAt: data.resent_at || null, createdAt: data.created_at,
    }
    setVariations(prev => [...prev, newVar])
    return newVar
  }, [supabase])

  const updateVariation = useCallback(async (v: Variation) => {
    const { error } = await supabase.from('variations').update({
      title: v.title, description: v.description, status: v.status,
      items: v.items, markup: v.markup, vat_included: v.vatIncluded,
      total: v.total, notes: v.notes, locked: v.locked,
      client_approved_at: v.clientApprovedAt, client_approved_by: v.clientApprovedBy,
      client_rejected_at: v.clientRejectedAt, client_rejection_reason: v.clientRejectionReason,
      sent_at: v.sentAt, resent_at: v.resentAt || null, updated_at: new Date().toISOString(),
    }).eq('id', v.id)
    if (error) throw error
    setVariations(prev => prev.map(x => x.id === v.id ? v : x))
  }, [supabase])

  const deleteVariation = useCallback(async (id: string) => {
    const { error } = await supabase.from('variations').delete().eq('id', id)
    if (error) throw error
    setVariations(prev => prev.filter(v => v.id !== id))
  }, [supabase])

  // ── Task assignments ─────────────────────────────────────────
  // Several people can be booked on one task. This sets the whole list for a row: people no longer wanted are removed, new ones added.
  const setTaskAssignees = useCallback(async (jobId: string, phaseId: string, picks: AssigneePick[]): Promise<boolean> => {
    if (!phaseId) return false
    const current = assignmentsFor(taskAssignmentsRef.current, jobId, phaseId)
    const { remove, add, update } = diffAssignments(current, picks)
    if (remove.length === 0 && add.length === 0 && update.length === 0) return true
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return false
    const ownerId = dataOwnerIdRef.current || user.id
    let ok = true
    if (remove.length) {
      const { error } = await supabase.from('task_assignments').delete().in('id', remove.map(r => r.id))
      if (error) ok = false
      else setTaskAssignments(prev => prev.filter(a => !remove.some(r => r.id === a.id)))
    }
    if (add.length) {
      const { data, error } = await supabase.from('task_assignments')
        .insert(add.map(a => ({ user_id: ownerId, job_id: jobId, phase_id: phaseId, assignee_id: a.id, assignee_name: a.name, ...(a.dayOffsets ? { day_offsets: a.dayOffsets } : {}) })))
        .select()
      if (error || !data) ok = false
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      else setTaskAssignments(prev => [...prev, ...(data as any[]).map(r => ({ id: r.id, jobId: r.job_id, phaseId: r.phase_id, assigneeId: r.assignee_id || null, assigneeName: r.assignee_name, dayOffsets: Array.isArray(r.day_offsets) ? r.day_offsets : null }))])
    }
    // days changed for people who were already booked
    for (const u of update) {
      const { error } = await supabase.from('task_assignments').update({ day_offsets: u.dayOffsets, updated_at: new Date().toISOString() }).eq('id', u.assignment.id)
      if (error) ok = false
      else setTaskAssignments(prev => prev.map(a => (a.id === u.assignment.id ? { ...a, dayOffsets: u.dayOffsets } : a)))
    }
    return ok
  }, [supabase])

  // ── Contracts ────────────────────────────────────────────────
  // The app loads everything once when it opens. A client signing a contract in their portal changes the contract in the database, but
  // the builder's open app would keep showing "sent" with no signed PDF until the page was reloaded. So contracts are re-read when the
  // builder comes back to the tab, every minute while it is open, and whenever the contract window opens.
  const refreshJobNotes = useCallback(async () => {
    const { data, error } = await supabase.from('job_notes').select('*').order('created_at', { ascending: true })
    if (error || !data) return
    setJobNotes(data.map(r => ({
      id: r.id, jobId: r.job_id, note: r.note, rawNote: r.raw_note ?? undefined,
      tag: r.tag ?? undefined, actionItems: r.action_items ?? [], source: r.source ?? 'typed',
      authorName: r.author_name ?? undefined,
          seenAt: 'seen_at' in r ? (r.seen_at ?? null) : r.created_at,
      createdAt: r.created_at,
    })))
  }, [supabase])

  const markJobNotesSeen = useCallback(async (jobId: string) => {
    const stamp = new Date().toISOString()
    setJobNotes(prev => prev.map(n => n.jobId === jobId && n.source === 'subcontractor' && !n.seenAt ? { ...n, seenAt: stamp } : n))
    await supabase.from('job_notes').update({ seen_at: stamp }).eq('job_id', jobId).eq('source', 'subcontractor').is('seen_at', null)
  }, [supabase])

  const refreshContracts = useCallback(async () => {
    const { data, error } = await supabase.from('contracts').select('*').order('created_at', { ascending: true })
    if (error || !data) return
    setContracts(data.map(r => ({
      id: r.id, jobId: r.job_id, quoteId: r.quote_id || null,
      status: r.status, fields: r.fields || {},
      paymentMode: r.payment_mode || 'simple', paymentSchedule: r.payment_schedule || [],
      secondClientName: r.second_client_name || null,
      draftAttachmentId: r.draft_attachment_id || null,
      signedAttachmentId: r.signed_attachment_id || null,
      builderSignedAt: r.builder_signed_at || null, builderSignedBy: r.builder_signed_by || null,
      clientSignedAt: r.client_signed_at || null, clientSignedBy: r.client_signed_by || null,
      client2SignedAt: r.client2_signed_at || null, client2SignedBy: r.client2_signed_by || null,
      createdAt: r.created_at, updatedAt: r.updated_at,
    })))
  }, [supabase])

  useEffect(() => {
    if (loading) return
    const refreshAll = () => { void refreshContracts(); void refreshJobNotes() }
    const onVisible = () => { if (document.visibilityState === 'visible') refreshAll() }
    document.addEventListener('visibilitychange', onVisible)
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refreshAll() }, 60_000)
    return () => { document.removeEventListener('visibilitychange', onVisible); clearInterval(timer) }
  }, [loading, refreshContracts, refreshJobNotes])
  const addContract = useCallback(async (jobId: string, quoteId: string | null): Promise<Contract> => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    const { data, error } = await supabase.from('contracts').insert({
      user_id: ownerId, job_id: jobId, quote_id: quoteId,
      status: 'draft', fields: {}, payment_mode: 'simple', payment_schedule: [],
    }).select().single()
    if (error) throw error
    const newContract: Contract = {
      id: data.id, jobId: data.job_id, quoteId: data.quote_id || null,
      status: data.status, fields: data.fields || {},
      paymentMode: data.payment_mode || 'simple', paymentSchedule: data.payment_schedule || [],
      secondClientName: data.second_client_name || null,
      draftAttachmentId: data.draft_attachment_id || null,
      signedAttachmentId: data.signed_attachment_id || null,
      builderSignedAt: data.builder_signed_at || null, builderSignedBy: data.builder_signed_by || null,
      clientSignedAt: data.client_signed_at || null, clientSignedBy: data.client_signed_by || null,
      client2SignedAt: data.client2_signed_at || null, client2SignedBy: data.client2_signed_by || null,
      createdAt: data.created_at, updatedAt: data.updated_at,
    }
    setContracts(prev => [...prev, newContract])
    return newContract
  }, [supabase])

  const updateContract = useCallback(async (c: Contract) => {
    const { error } = await supabase.from('contracts').update({
      status: c.status, fields: c.fields,
      payment_mode: c.paymentMode, payment_schedule: c.paymentSchedule,
      second_client_name: c.secondClientName || null,
      draft_attachment_id: c.draftAttachmentId || null,
      signed_attachment_id: c.signedAttachmentId || null,
      builder_signed_at: c.builderSignedAt || null, builder_signed_by: c.builderSignedBy || null,
      client_signed_at: c.clientSignedAt || null, client_signed_by: c.clientSignedBy || null,
      client2_signed_at: c.client2SignedAt || null, client2_signed_by: c.client2SignedBy || null,
      updated_at: new Date().toISOString(),
    }).eq('id', c.id)
    if (error) throw error
    setContracts(prev => prev.map(x => x.id === c.id ? c : x))
  }, [supabase])

  const deleteContract = useCallback(async (id: string) => {
    const { error } = await supabase.from('contracts').delete().eq('id', id)
    if (error) throw error
    setContracts(prev => prev.filter(c => c.id !== id))
  }, [supabase])

  // ── Job Notes ────────────────────────────────────────────────
  // `note` and `raw_note` start identical — the raw text as typed/dictated. `note` gets
  // overwritten (via updateJobNote) once /api/process-note returns a cleaned version;
  // `raw_note` is kept untouched as a reference in case the AI gets something wrong.
  const addJobNote = useCallback(async (jobId: string, text: string, source: 'typed' | 'voice' = 'typed'): Promise<JobNote> => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    const { data, error } = await supabase.from('job_notes').insert({
      user_id: ownerId, job_id: jobId, note: text, raw_note: text, source,
    }).select().single()
    if (error) throw error
    const newNote: JobNote = {
      id: data.id, jobId: data.job_id, note: data.note, rawNote: data.raw_note ?? undefined,
      tag: data.tag ?? undefined, actionItems: data.action_items ?? [], source: data.source ?? 'typed',
      createdAt: data.created_at,
    }
    setJobNotes(prev => [...prev, newNote])
    return newNote
  }, [supabase])

  // Used both for the AI-enhancement write-back (cleaned text/tag/action items) and for
  // toggling an action item's done state.
  const updateJobNote = useCallback(async (note: JobNote) => {
    const { error } = await supabase.from('job_notes').update({
      note: note.note, tag: note.tag ?? null, action_items: note.actionItems ?? [],
    }).eq('id', note.id)
    if (error) throw error
    setJobNotes(prev => prev.map(n => n.id === note.id ? note : n))
  }, [supabase])

  const deleteJobNote = useCallback(async (id: string) => {
    const { error } = await supabase.from('job_notes').delete().eq('id', id)
    if (error) throw error
    setJobNotes(prev => prev.filter(n => n.id !== id))
  }, [supabase])

  // ── Job Payments ──────────────────────────────────────────────
  const addJobPayment = useCallback(async (jobId: string, amount: number, paymentDate: string, method: PaymentMethod, notes?: string): Promise<JobPayment> => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    const { data, error } = await supabase.from('job_payments').insert({
      user_id: ownerId, job_id: jobId, amount, payment_date: paymentDate, method, notes: notes || null,
    }).select().single()
    if (error) throw error
    const p: JobPayment = { id: data.id, jobId: data.job_id, amount: Number(data.amount), paymentDate: data.payment_date, method: data.method, notes: data.notes || undefined, createdAt: data.created_at }
    setJobPayments(prev => [p, ...prev])
    return p
  }, [supabase])

  const deleteJobPayment = useCallback(async (id: string) => {
    await supabase.from('job_payments').delete().eq('id', id)
    setJobPayments(prev => prev.filter(p => p.id !== id))
  }, [supabase])

  // ── Job Type Templates ────────────────────────────────────────
  const saveJobTypeTemplate = useCallback(async (jobType: string, template: TemplatePhaseData[]) => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    await supabase.from('job_type_templates').upsert({
      user_id: ownerId, job_type: jobType, template,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,job_type' })
    setCustomTemplates(prev => ({ ...prev, [jobType]: template }))
  }, [supabase])

  const resetJobTypeTemplate = useCallback(async (jobType: string) => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    await supabase.from('job_type_templates').delete().eq('user_id', ownerId).eq('job_type', jobType)
    setCustomTemplates(prev => {
      const next = { ...prev }
      delete next[jobType]
      return next
    })
  }, [supabase])

  const getTemplate = useCallback((jobType: string): TemplatePhaseData[] => {
    return customTemplates[jobType] || JOB_TEMPLATES[jobType] || []
  }, [customTemplates])

  // ── Bills ────────────────────────────────────────────────────

  // Syncs job_cost rows for a bill (delete + re-insert). Called after save.
  const syncBillCosts = useCallback(async (billId: string, b: Omit<Bill, 'id' | 'ref' | 'createdAt'>, ownerId: string) => {
    // Remove any existing cost lines tied to this bill
    await supabase.from('job_costs').delete().eq('bill_id', billId)
    if (!b.jobId) return

    const paymentStatus: 'unknown' | 'unpaid' | 'paid' =
      b.status === 'paid' ? 'paid' : b.status === 'approved' ? 'unpaid' : 'unknown'

    // Insert one row per non-zero line item
    const rows = b.lineItems
      .filter(l => (Number(l.amount) || 0) > 0)
      .map(l => ({
        user_id: ownerId,
        job_id: b.jobId,
        bill_id: billId,
        supplier: b.supplierName,
        doc_date: b.billDate || null,
        doc_number: b.lineItems.length === 1 ? (b.description || '') : (l.desc || b.description || ''),
        description: l.desc || b.description || '',
        cost_category: l.category === 'plant' ? 'plant' : l.category,
        net_amount: Number(l.amount),
        vat_amount: 0,
        gross_amount: Number(l.amount),
        payment_status: paymentStatus,
        source: 'manual',
      }))

    if (rows.length) await supabase.from('job_costs').insert(rows)
  }, [supabase])

  const addBill = useCallback(async (b: Omit<Bill, 'id' | 'ref' | 'createdAt'>): Promise<Bill> => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    const ref = 'BILL-' + String(Math.floor(Math.random() * 9000) + 1000)
    const { data, error } = await supabase.from('bills').insert({
      user_id: ownerId, ref,
      contact_id: b.supplierId || null, supplier_name: b.supplierName,
      job_id: b.jobId || null,
      bill_date: b.billDate, due_date: b.dueDate,
      description: b.description, line_items: b.lineItems,
      labour_amount: b.labourAmount, materials_amount: b.materialsAmount,
      plant_amount: b.plantAmount, other_amount: b.otherAmount,
      subtotal: b.subtotal, cis_rate: b.cisRate,
      cis_deduction: b.cisDeduction, total_payable: b.totalPayable,
      status: b.status, notes: b.notes,
      sync_to_xero: b.syncToXero ?? false,
      xero_bill_id: b.xeroBillId || null,
      document_id: b.documentId || null,
    }).select().single()
    if (error) throw error
    await syncBillCosts(data.id, b, ownerId)
    const newBill: Bill = {
      id: data.id, ref: data.ref,
      supplierId: data.contact_id || data.supplier_id || '', supplierName: data.supplier_name || '',
      jobId: data.job_id || '',
      billDate: data.bill_date || '', dueDate: data.due_date || '',
      description: data.description || '', lineItems: data.line_items || [],
      labourAmount: Number(data.labour_amount), materialsAmount: Number(data.materials_amount),
      plantAmount: Number(data.plant_amount), otherAmount: Number(data.other_amount),
      subtotal: Number(data.subtotal),
      cisRate: Number(data.cis_rate), cisDeduction: Number(data.cis_deduction),
      totalPayable: Number(data.total_payable),
      status: data.status as BillStatus, notes: data.notes || '',
      syncToXero: data.sync_to_xero ?? false,
      xeroBillId: data.xero_bill_id || undefined,
      documentId: data.document_id || undefined,
      createdAt: data.created_at,
    }
    setBills(prev => [newBill, ...prev])
    return newBill
  }, [supabase, syncBillCosts])

  const updateBill = useCallback(async (b: Bill) => {
    const { data: { user } } = await supabase.auth.getUser()
    const ownerId = dataOwnerIdRef.current || user!.id
    const { error } = await supabase.from('bills').update({
      contact_id: b.supplierId || null, supplier_name: b.supplierName,
      job_id: b.jobId || null,
      bill_date: b.billDate, due_date: b.dueDate,
      description: b.description, line_items: b.lineItems,
      labour_amount: b.labourAmount, materials_amount: b.materialsAmount,
      plant_amount: b.plantAmount, other_amount: b.otherAmount,
      subtotal: b.subtotal, cis_rate: b.cisRate,
      cis_deduction: b.cisDeduction, total_payable: b.totalPayable,
      status: b.status, notes: b.notes,
      sync_to_xero: b.syncToXero ?? false,
      xero_bill_id: b.xeroBillId || null,
      document_id: b.documentId || null,
      updated_at: new Date().toISOString(),
    }).eq('id', b.id)
    if (error) throw error
    await syncBillCosts(b.id, b, ownerId)
    setBills(prev => prev.map(x => x.id === b.id ? b : x))
  }, [supabase, syncBillCosts])

  const deleteBill = useCallback(async (id: string) => {
    // Fetch the document link before deleting
    const { data: billRow } = await supabase.from('bills').select('document_id').eq('id', id).single()
    // Remove the bill's cost lines explicitly (don't rely on the FK cascade), then the bill itself
    await supabase.from('job_costs').delete().eq('bill_id', id)
    await supabase.from('bills').delete().eq('id', id)
    // Clean up document-allocated job_costs (linked via document_id, no cascade) and reset document to inbox
    if (billRow?.document_id) {
      await supabase.from('job_costs').delete().eq('document_id', billRow.document_id)
      await supabase.from('job_documents')
        .update({ status: 'unallocated', updated_at: new Date().toISOString() })
        .eq('id', billRow.document_id)
    }
    setBills(prev => prev.filter(b => b.id !== id))
  }, [supabase])

  // ── Team Management (owner only) ─────────────────────────────
  const inviteTeamMember = useCallback(async (data: {
    email: string; name: string; role: TeamMemberRole; permissions: UserPermissions
  }): Promise<TeamMember> => {
    const { data: { user } } = await supabase.auth.getUser()
    const { data: row, error } = await supabase.from('team_members').insert({
      owner_id: user!.id,
      email: data.email.trim().toLowerCase(),
      name: data.name.trim(),
      role: data.role,
      permissions: data.permissions,
      status: 'invited',
    }).select().single()
    if (error) throw error
    const member = mapTeamMember(row as Record<string, unknown>)
    setTeamMembers(prev => [...prev, member])
    return member
  }, [supabase])

  const updateTeamMember = useCallback(async (member: TeamMember) => {
    const { error } = await supabase.from('team_members').update({
      name: member.name, role: member.role, permissions: member.permissions,
    }).eq('id', member.id)
    if (error) throw error
    setTeamMembers(prev => prev.map(m => m.id === member.id ? member : m))
  }, [supabase])

  const deleteTeamMember = useCallback(async (id: string) => {
    await supabase.from('team_members').delete().eq('id', id)
    setTeamMembers(prev => prev.filter(m => m.id !== id))
  }, [supabase])

  const resendInvite = useCallback(async (id: string): Promise<string> => {
    // Generate a fresh invite token
    const newToken = crypto.randomUUID()
    const { error } = await supabase.from('team_members').update({
      invite_token: newToken, invited_at: new Date().toISOString(), status: 'invited',
    }).eq('id', id)
    if (error) throw error
    setTeamMembers(prev => prev.map(m => m.id === id
      ? { ...m, inviteToken: newToken, status: 'invited' as const }
      : m
    ))
    return newToken
  }, [supabase])

  const disableTeamMember = useCallback(async (id: string) => {
    await supabase.from('team_members').update({ status: 'disabled' }).eq('id', id)
    setTeamMembers(prev => prev.map(m => m.id === id ? { ...m, status: 'disabled' as const } : m))
  }, [supabase])

  const enableTeamMember = useCallback(async (id: string) => {
    await supabase.from('team_members').update({ status: 'active' }).eq('id', id)
    setTeamMembers(prev => prev.map(m => m.id === id ? { ...m, status: 'active' as const } : m))
  }, [supabase])

  return (
    <AppContext.Provider value={{
      jobs, quotes, deletedQuotes, clients, settings, ganttStates, invoices, jobNotes, jobPayments, variations, contracts, customTemplates, loading, pageTitle, setPageTitle,
      teamMembers, currentMember, isOwner, hasCompany, loadFailed, permissions,
      addJob, updateJob, deleteJob,
      addQuote, updateQuote, loadQuotePhoto, deleteQuote, restoreQuote, purgeQuote,
      addClient, updateClient, deleteClient, upsertClientFromQuote, setContactLink, markPortalInvite,
      suppliers, addSupplier, updateSupplier, deleteSupplier,
      saveSettings,
      acceptTerms,
      saveGanttState, getGanttState,
      addInvoice, updateInvoice, deleteInvoice,
      addJobNote, updateJobNote, deleteJobNote,
      addJobPayment, deleteJobPayment,
      addVariation, updateVariation, deleteVariation,
      addContract, updateContract, deleteContract, refreshContracts, refreshJobNotes, markJobNotesSeen,
      taskAssignments, taskAssignmentsReady, setTaskAssignees,
      bills, addBill, updateBill, deleteBill,
      saveJobTypeTemplate, resetJobTypeTemplate, getTemplate,
      nextQuoteRef,
      inviteTeamMember, updateTeamMember, deleteTeamMember, resendInvite,
      disableTeamMember, enableTeamMember,
    }}>
      {children}
    </AppContext.Provider>
  )
}
