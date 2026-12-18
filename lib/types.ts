import type { EstimatorItem, EstimatorItemTemplate } from './estimator'
import type { LabourTrade, TaskLabourLine } from './tradeRates'
import type { CostedLine } from './assembly-calc'
import type { AssemblyBasics } from './assembly-basics'
import type { ElectricsSavedState } from './electrics-units'
import type { CalcStateSnapshot } from './calc-snapshot'
import type { PaymentPlan } from './payment-plan'
export type { EstimatorItem, EstimatorItemTemplate, LabourTrade, TaskLabourLine }

export interface QuoteItem {
  id: number
  desc: string
  qty: number
  unit: string
  labour: number
  materials: number
  plantHire?: number
  subcontractors?: number
  other?: number
  itemType?: 'labour' | 'materials' | 'plant' | 'subcontractors' | 'other'
  notes: string
  /** Groups rows within a sub-phase into a named task (e.g. a layer name or task description) */
  taskGroup?: string
  /** Back Office task ID — set when the row originated from a bo_tasks row */
  boTaskId?: string
  /** Whether this row is included in totals — default true when not set */
  enabled?: boolean
  /** Only on the copy of a quote sent to a CLIENT (lib/client-safe-quote.ts): a line to be listed even with no price, and the unlisted row that makes up the sub-phase's total */
  clientLine?: boolean
  clientTotal?: boolean
}

/** A plant/equipment hire line item within a quote sub-phase, sourced from Back Office plant */
export interface QuotePlantItem {
  id:           string
  boPlantId?:   string     // bo_plant_items.id
  name:         string
  unit:         string
  qty:          number
  costPrice:    number
  sellPrice:    number
  notes?:       string
  enabled?:     boolean
}

/** An ad-hoc line item within a quote sub-phase — free-text description with its own
 *  cost and markup %, for one-off costs that don't fit the structured labour/materials/
 *  plant/subcontractors/other rows or any Back Office catalogue. Sell price is always
 *  derived as cost × (1 + markupPct/100) — never stored/overridden separately, so it
 *  can never go stale relative to cost/markup. */
export interface QuoteMiscItem {
  id:          string     // local uid
  desc:        string     // free-text description
  cost:        number     // cost (£)
  markupPct:   number     // markup %
  notes?:      string
  enabled?:    boolean    // toggle in/out of totals (default true)
}

/** A product/material line item within a quote sub-phase, sourced from Back Office products */
export interface QuoteProduct {
  id:           string     // local uid
  boProductId?: string     // bo_products.id — set when added from BO picker
  name:         string
  unit:         string
  qty:          number
  costPrice:    number     // cost per unit (from BO or overridden)
  sellPrice:    number     // sell price per unit (BO markup applied, or overridden)
  supplier?:    string
  category?:    string
  notes?:       string
  enabled?:     boolean    // toggle in/out of totals (default true)
  wastePercent?:number     // extra waste allowance
}

/** Metadata stamped on phases that were imported from the Takeoff tool */
export interface TakeoffPhaseMeta {
  importedFrom:  'takeoff'
  phaseName:     string          // original takeoff phase e.g. "External Walls"
  buildupType?:  string          // build-up name e.g. "Cavity Wall – Partial Fill"
  taskType?:     string          // task sub-phase name e.g. "Demolition"
  roomName?:     string          // location label e.g. "Rear Garden"
  drawingLabel?: string          // drawing element label e.g. "South Wall"
  measurements?: {
    length?:  number   // m
    area?:    number   // m²
    volume?:  number   // m³
    qty?:     number
    unit?:    string
    height?:  number   // m
    width?:   number   // m (foundation/trench)
    depth?:   number   // m (foundation/trench)
  }
}

export interface QuotePhase {
  id: number
  phase: string          // Sub-phase / category name
  parentPhase?: string   // Main phase grouping header
  /** Area / Room / Drawing-label grouping between Phase and Sub-phase */
  roomLabel?: string
  /** Free-text task name / description shown in the quote builder to explain what this sub-phase covers */
  taskName?: string
  /** The full, part-by-part "What's included" description for the customer — several short paragraphs.
   * Written by an assembly calculator (e.g. the flat roof) alongside the one-line `taskName`, which stays
   * the short version shown everywhere. The quote screen edits it; the online quote and the HTML quote show
   * it behind a "What's included" toggle, and printing leaves it out unless asked. Optional and absent on
   * every existing quote and phase, so nothing changes for those. */
  scopeDetail?: string
  /** A pitched roof structure saved with a VAULTED ceiling. Its insulation and plasterboard lining are priced under Plastering & Boarding, not in the roof, so the quote reminds you to add them until a vaulted ceiling line is there (lib/quote-warnings.ts). */
  vaultedCeiling?: boolean
  items: QuoteItem[]
  estimatorItems?: EstimatorItem[]
  useEstimator?: boolean  // true = lump sums auto-computed from estimatorItems
  labourTrades?: LabourTrade[]  // explicit day-rate trade entries for this phase
  meta?: TakeoffPhaseMeta       // set when imported from the Takeoff tool
  /** Where this sub-phase originated */
  source?: 'takeoff' | 'ai' | 'manual'
  /**
   * Provenance/edit status — drives the status badge in the workspace.
   * bo-default  = unmodified copy of a Back Office default
   * edited      = started as bo-default but has been changed in this quote
   * manual      = added manually in this quote (no BO equivalent)
   * takeoff     = imported from the Takeoff tool
   * ai          = generated by AI scope writer
   */
  itemStatus?: 'bo-default' | 'edited' | 'manual' | 'takeoff' | 'ai'
  /** Back Office sub-phase ID — set when the phase originated from a bo_sub_phases row */
  boSubPhaseId?: string
  /** The id of the Take-off item this sub-phase was made from, when it was sent from Take-off: a second send into the same quote refreshes it in place instead of doubling it */
  takeoffItemId?: string
  /** The level ("First floor") this sub-phase's Take-off item was drawn on, when the take-off had two or more levels: the name of the sub-phase ends with it ("External Cavity Wall – First floor"), and this lets a second send tell the level apart from the name */
  takeoffLevel?: string
  /** The assembly calculator's full costed-line snapshot, saved alongside the flattened
   * QuoteItem[] above — QuoteItem doesn't keep purchaseQty/unit/wastePct as separate
   * fields (they're folded into `notes` as text), so this is what a "print/download the
   * materials list" report reads from. Set whenever a calculator's Save & Price is used,
   * from a real quote sub-phase or via Take-off. */
  assemblyLines?: CostedLine[]
  /** The size the AI heard for a calculator wall (mm). The calculator opens on it, with no sample openings, so reopening it agrees with the price the AI put in. */
  assemblySize?: AssemblyBasics
  /** The electrics calculator's rooms and settings (from the AI quote, or the last Save & Price), so reopening it shows what was priced. */
  electricsState?: ElectricsSavedState
  /** What was typed into the assembly calculator at the last Save & Price, so it opens again as it was left. */
  calcState?: CalcStateSnapshot
  /** The one-line description the calculator last wrote, so a Task Name you have typed over is not overwritten when the calculator is saved again. */
  calcDescription?: string
  /** Notes from the AI review on a calculator sub-phase (its rows are replaced when the calculator is saved, so a suggestion is kept as a note to add then). */
  reviewNotes?: { id: string; text: string; done?: boolean; card?: string }[]
  /** This sub-phase's own margin, % added on top of its cost. A calculator sets it (its profit slider); without one the quote's overall markup applies. */
  markupPct?: number
  /** AI-generated item that couldn't be matched to Back Office master data */
  needsReview?: boolean
  reviewNote?: string
  /** Products/materials from Back Office product database */
  products?: QuoteProduct[]
  /** Plant & equipment hire items from Back Office plant database */
  plantItems?: QuotePlantItem[]
  /** Ad-hoc miscellaneous cost lines that don't fit any structured item type or BO catalogue */
  miscItems?: QuoteMiscItem[]
  /** Set true when the AI phase-review has been run and "Complete Phase" clicked */
  aiReviewed?: boolean
  /** The estimator has priced this sub-phase and checked it is finished (the green tick in the quote builder). Internal progress only: never shown to the client. */
  checked?: boolean
  /** Visual assigned during AI phase review — shown in workspace + client quote */
  phaseImage?: { emoji: string; color: string; photoUrl?: string }
}

export interface QuoteCustomer {
  name: string
  address: string
  email: string
  phone: string
}

export interface Quote {
  /** the contact this quote is linked to (supabase/contact-link.sql); empty or missing = matched by name and email */
  clientId?: string | null
  id: string
  ref: string
  savedDate: string
  lastEdited: string
  status:
    | 'draft'        // saved but incomplete — not yet ready to send
    | 'pending'      // ready, not yet sent (legacy)
    | 'in-progress'  // actively being worked on
    | 'review'       // ready for internal review
    | 'sent'         // sent to client
    | 'approved'     // client approved
    | 'rejected'     // client rejected
    | 'archived'     // closed / filed
    | 'accepted'     // legacy alias for approved
    | 'declined'     // legacy alias for rejected
    | 'deleted'      // moved to Recently deleted: kept, hidden from every list and from the client portal until restored or deleted for good
  /** How the quote was created */
  quoteSource?: 'takeoff' | 'ai' | 'manual' | 'quick'
  jobType: string
  /** A free-text job name, captured up front alongside Job Type. Carried straight over
   *  to Job.title when the quote is converted, so it never needs typing twice. */
  title: string
  markup: number
  vatIncluded: boolean
  scope: string
  /** Dated notes describing changes to the scope agreed after the quote was accepted. The original `scope` is never altered.
   *  undefined = the database column doesn't exist yet (supabase/quote-scope-notes.sql not run) — then the feature stays hidden. */
  scopeNotes?: string
  /** The payment plan: when each part of the price falls due (deposit, stages, retention), worked out from rough timescales for each sub-phase (lib/payment-plan.ts). null = none made; undefined = the payment_plan column has not been added yet (supabase/quote-payment-plan.sql). */
  paymentPlan?: PaymentPlan | null
  /** The view of this quote chosen when it was last sent. null = none yet (the contact's Quote Display setting is used); undefined = the client_view column has not been added yet (supabase/client-quote-view.sql). */
  clientView?: QuoteView | null
  /** the property photo (a data URL). undefined = not fetched yet: it is left out when the app opens (lib/quote-photo.ts); '' = no photo */
  photo?: string
  convertedToJob: boolean
  customer: QuoteCustomer
  phases: QuotePhase[]
  clientApprovedAt?: string | null
  clientApprovedBy?: string | null
  /** Versioning fields */
  versionNumber?: number           // Version number within this quote series (1, 2, 3, etc)
  parentQuoteId?: string | null    // Parent quote ID if this is a version; null if original
  createdFromVersionId?: string | null  // Which version this was created from
  /** How many days after savedDate this quote's price is valid for. Per-quote override —
   *  falls back to 30 when unset. Use quoteExpiryDays()/isQuoteExpired() from lib/utils. */
  expiryDays?: number | null
  /** The status this quote had right before it was archived, so Reinstate can restore it
   *  instead of always assuming it had been accepted. Cleared once reinstated. */
  preArchiveStatus?: Quote['status'] | null
}

// ── Quote Comments — client/contractor communication on quotes ──────────────

export interface QuoteComment {
  id: string
  quoteId: string
  userId: string
  authorName: string  // "You" for contractor, client name for portal users
  message: string
  isInternal: boolean  // Only visible to contractor if true
  /** Which phase this message is about, if the poster tagged one (plain label, not a foreign key) */
  phaseLabel?: string | null
  createdAt: string
  updatedAt: string
}

export interface Job {
  /** the contact this job is linked to (supabase/contact-link.sql); empty or missing = matched by name */
  clientId?: string | null
  id: string
  client: string
  type: string
  /** A free-text name the estimator gives the job (e.g. "Rear extension for the
   *  Pattersons"), separate from `type` (the template category). Wherever the app
   *  shows a job's "name", use `jobDisplayTitle()` from lib/utils — it falls back
   *  to `type` for jobs that don't have a title set yet. */
  title: string
  address: string
  value: number
  stage: 'planning' | 'active' | 'onhold' | 'complete'
  start: string
  weeks: number
  done: number
  notes: string
  quoteId?: string
  /** Set once a completed job is archived — hides it from the Jobs list but keeps every
   *  linked record (notes, documents, payments, variations, invoices, Gantt) intact. */
  archived?: boolean
  /** One of the 10 JOB_COLORS swatches, picked by the estimator on the job's own edit
   *  form — overrides the automatic per-id colour everywhere the job is shown in colour.
   *  Empty/unset falls back to that automatic colour (see resolveJobColor in lib/utils). */
  color?: string
}

// ── Job attachments (client-visible: plans, photos, documents) ───────────────

export type AttachmentCategory = 'document' | 'plan' | 'photo' | 'contract'

export interface JobAttachment {
  id: string
  jobId: string
  fileName: string
  storagePath: string
  mimeType: string
  fileSize: number
  category: AttachmentCategory
  label: string
  createdAt?: string
  /** the "Client can see" tick: true or false once chosen, null = not chosen, undefined = supabase/portal-file-visibility.sql not run */
  showToClient?: boolean | null
}

/** A file attached while building a quote — 'document' | 'plan' | 'photo' only, never
 *  'contract' (that only ever exists on a job, generated after acceptance). Carries over to
 *  job_attachments automatically when the quote is converted (app/api/copy-quote-plans). */
export interface QuoteDocument {
  id: string
  /** The quote's real id, or 'draft' for one attached before the quote has ever been
   *  saved — reassigned to the real id the first time that quote is saved, see
   *  reassignQuoteDocuments() in lib/quote-documents.ts. */
  quoteId: string
  fileName: string
  storagePath: string
  mimeType: string
  fileSize: number
  category: Exclude<AttachmentCategory, 'contract'>
  label: string
  createdAt?: string
  /** the "Client can see" tick: true or false once chosen, null = not chosen, undefined = supabase/portal-file-visibility.sql not run */
  showToClient?: boolean | null
}

// ── FMB contract (fill, send, digitally sign) ────────────────────────────────

/** A single payment milestone in a staged payment schedule (contract page 16). */
export interface ContractPaymentStage {
  date: string    // dd/mm/yyyy
  amount: number
}

/** Every value the estimator fills in on the contract's own pages (3-4), keyed by
 *  the field names lib/fmb-contract.ts uses — a mix auto-filled from the quote/job/
 *  settings and manually entered (drawings/spec references, CDM roles, liability
 *  period, site facilities, etc). Free-form on purpose — see lib/fmb-contract.ts
 *  for the definitive list of keys this can hold. */
export type ContractFields = Record<string, string | boolean>

export interface Contract {
  id: string
  jobId: string
  quoteId?: string | null
  status: 'draft' | 'sent' | 'signed'
  fields: ContractFields
  paymentMode: 'simple' | 'staged'
  paymentSchedule: ContractPaymentStage[]
  /** Set when there's a second (joint) client who also needs to sign. */
  secondClientName?: string | null
  draftAttachmentId?: string | null
  signedAttachmentId?: string | null
  builderSignedAt?: string | null
  builderSignedBy?: string | null
  clientSignedAt?: string | null
  clientSignedBy?: string | null
  client2SignedAt?: string | null
  client2SignedBy?: string | null
  createdAt?: string
  updatedAt?: string
}

// ── Job documents & cost ledger (doc-scan feature) ────────────────────────────

export type JobCostCategory = 'labour' | 'materials' | 'plant' | 'subcontractors' | 'other'
export type PaymentStatus = 'unknown' | 'unpaid' | 'partial' | 'paid'

export interface JobDocument {
  id: string
  jobId?: string
  quoteId?: string
  fileName: string
  storagePath: string
  mimeType: string
  fileSize: number
  status: 'uploaded' | 'extracted' | 'reviewed' | 'error'
  createdAt?: string
}

export interface JobCost {
  id: string
  jobId?: string
  quoteId?: string
  documentId?: string
  supplier: string
  docDate: string        // YYYY-MM-DD or ''
  docNumber: string
  description: string
  costCategory: JobCostCategory
  netAmount: number
  vatAmount: number
  grossAmount: number
  paymentStatus: PaymentStatus
  source: 'document' | 'manual' | 'timesheet'
  chargeToClient?: boolean
  /** The purchase order this cost came from or was matched to ("PO-0142"), when it has one */
  poRef?: string
  createdAt?: string
}

export interface InboxDocument {
  id: string
  jobId?: string
  fileName: string
  storagePath: string
  mimeType: string
  fileSize: number
  status: 'unallocated' | 'allocated' | 'archived' | 'error'
  extraction?: Record<string, unknown> | null   // raw_extraction snapshot
  xeroBillId?: string                           // set after publishing to Xero
  createdAt?: string
}

export interface Supplier {
  id: string
  name: string
  contactName: string
  phone: string
  email: string
  address: string
  /** postcode, kept on its own so it can be used for finding the nearest supplier and the like (supabase/client-postcode.sql) */
  postcode?: string
  notes: string
  accountNumber: string
  addedFrom: string
  xeroContactId?: string | null   // reserved for Xero sync
}

export type PortalStatus = 'no_email' | 'not_invited' | 'invited' | 'active'

/** How much of a quote a client is shown (lib/client-quote-view.ts): summary (main phase prices and a description of each sub-phase), phases (the same without phase prices), phase_totals (full details: every item, no line prices), full (every item with its price), total_only */
export type QuoteView = 'summary' | 'phases' | 'phase_totals' | 'full' | 'total_only'

/**
 * Per-client settings controlling what the client sees in their portal,
 * in emailed PDFs, and in HTML quote views.
 */
export interface ClientPortalSettings {
  /** How much quote detail the client sees, in the portal, online quote and PDF alike */
  quoteView: QuoteView
  /** Show the Scope of Works section in PDFs and HTML quotes */
  showScope: boolean
  /** Show the Payment Terms & Conditions section in PDFs and HTML quotes */
  showPaymentTerms: boolean
  /** Show the Quotes tab in the client portal */
  showQuotesTab: boolean
  /** Show the Jobs tab in the client portal */
  showJobsTab: boolean
  /** Show the Invoices tab in the client portal */
  showInvoicesTab: boolean
  /** Show the Variations tab in the client portal */
  showVariationsTab: boolean
  /** Show the Selections tab (the client's ideas board) in the client portal. Missing = shown. */
  showSelectionsTab?: boolean
  /** Show the Programme (Gantt chart) on the Jobs page */
  showProgramme: boolean
  /** Allow client to digitally approve quotes via the portal */
  allowOnlineApproval: boolean
  /** Show the Next payment / Project progress / Upcoming works cards on the portal dashboard */
  showDashboardProgress: boolean
  /** Subcontractors only: the Calendar tab also shows the company's other jobs and phases (job name, address and phase — never clients, prices or people) */
  showCompanyCalendar: boolean
  /** Subcontractors only: they can use the Roof cutting list in their portal, on the jobs on site. OFF unless ticked. */
  roofCutLists?: boolean
  /** Subcontractors only: they can change the electrical schedule on site (tap + or - against what the quote includes) and the app drafts a variation for the office. OFF unless ticked. */
  electricsSchedule?: boolean
  /** Subcontractors only, with the above: they also see the client's price for one more of each thing. OFF unless ticked. */
  electricsPrices?: boolean
}

export const DEFAULT_CLIENT_PORTAL_SETTINGS: ClientPortalSettings = {
  quoteView:          'summary',
  showScope:          true,
  showPaymentTerms:   true,
  showQuotesTab:      true,
  showJobsTab:        true,
  showInvoicesTab:    true,
  showVariationsTab:  true,
  showSelectionsTab:  true,
  showProgramme:      true,
  allowOnlineApproval: true,
  showDashboardProgress: true,
  showCompanyCalendar: true,
}

export const PAYMENT_TERMS_OPTIONS = [
  'Payment on receipt',
  '7 days',
  '14 days',
  '30 days',
  '60 days',
  '90 days',
] as const

export interface Client {
  id: string
  name: string
  first: string
  last: string
  phone: string
  email: string
  address: string
  notes: string
  paymentTerms: string
  clientType: 'client' | 'supplier' | 'subcontractor'
  addedFrom: string
  portalInvitedAt?: string | null
  portalStatus?: PortalStatus
  portalLastLogin?: string | null
  portalSettings?: ClientPortalSettings
  subHourlyRate?: number | null
  subDayRate?: number | null
  subHalfDayRate?: number | null
  cisRegistered?: boolean
  cisPercentage?: number | null
  subPaymentType?: string
  isPaye?: boolean
  /** paid through PAYE payroll (no bill, never sent to Xero). Empty = never set: a Direct Labour worker counts as on payroll, as always. See lib/payroll.ts */
  paidViaPayroll?: boolean | null
  /** our own account number with this supplier (suppliers and subcontractors), quoted on price requests and orders */
  accountNumber?: string
  /** postcode, kept on its own (supabase/client-postcode.sql) */
  postcode?: string
  /** The contact's ID in Xero, once the Xero contact sync has linked it (null = not linked) */
  xeroContactId?: string | null
}

export interface SubContract {
  id: string
  jobId: string | null
  contactId: string | null
  type: 'rate' | 'fixed'
  description: string
  rateType: 'hourly' | 'daily' | null
  rateAmount: number | null
  quotedAmount: number | null
  status: 'active' | 'completed' | 'cancelled'
  notes: string
  createdAt: string
}

export interface SubTimeEntry {
  id: string
  subContractId: string
  entryDate: string
  units: number
  notes: string
  createdAt: string
}

export interface SubPaymentStage {
  id: string
  subContractId: string
  description: string
  amount: number
  dueDate: string | null
  paidDate: string | null
  xeroBillId: string | null
  createdAt: string
}

export interface SubAdminTimeLog {
  id: string
  contactId: string
  jobId?: string | null
  entryDate: string
  startTime?: string | null
  finishTime?: string | null
  totalHours?: number | null
  rateType: 'hourly' | 'day' | 'half_day' | 'custom'
  rateAmount: number
  amount: number
  amountOverridden?: boolean
  notes: string
  entryType: 'payable' | 'billable' | 'internal'
  status: 'pending' | 'approved' | 'paid'
  createdAt: string
}

export interface XeroAccountCodes {
  invoiceSales: string   // default '200'
  billLabour: string     // default '400'
  billMaterials: string  // default '300'
  billPlant: string      // default '300'
  billOther: string      // default '400'
  billCis: string        // default '820'
}

export const DEFAULT_XERO_ACCOUNT_CODES: XeroAccountCodes = {
  invoiceSales:  '200',
  billLabour:    '400',
  billMaterials: '300',
  billPlant:     '300',
  billOther:     '400',
  billCis:       '820',
}

export interface Settings {
  name: string
  tagline: string
  contact: string
  phone: string
  email: string
  address: string
  terms: string
  extra: string
  logo: string
  // Registration details printed on quotes/invoices — each line only appears when filled in
  vatNumber?: string
  companyNumber?: string
  website?: string
  /** Platform owner has paused this company (set from the owner area) */
  paused?: boolean
  /** Terms version this company accepted: undefined = not loaded / column missing, null = never recorded */
  termsVersion?: string | null
  // Public Get-a-Quote estimate: markup added to the AI's costs, and whether/how VAT is added on top
  defaultMarkup?: number   // % (default 20)
  vatRegistered?: boolean
  vatRate?: number         // % (default 20)
  // Invoice defaults
  invoiceVatDefault?: boolean        // pre-tick VAT on new invoices (default true)
  invoicePaymentDays?: number        // days until due date on new invoices (default 30)
  invoicePaymentMethods?: string[]   // e.g. ['Bank Transfer', 'BACS']
  invoiceBankName?: string
  invoiceAccountName?: string
  invoiceSortCode?: string
  invoiceAccountNumber?: string
  invoiceDefaultNotes?: string       // pre-fills the invoice notes field
  xeroAccountCodes?: XeroAccountCodes
}

/** A subcontractor / worker (a Contact) booked on one row of a job's schedule. Private to the contractor — never sent to the client portal. */
export interface TaskAssignment {
  id: string
  jobId: string
  /** id of the schedule row (GanttPhase.id) this person is booked on */
  phaseId: string
  /** the Contact; null when that contact has since been deleted (the name is kept) */
  assigneeId: string | null
  assigneeName: string
  /** The days they are on site, as calendar-day offsets from the task's first day (0 = first day). null = every working day of the task. */
  dayOffsets: number[] | null
}

export interface GanttPhase {
  label: string
  startDay: number
  durDays: number
  id?: string
  level?: 0 | 1 | 2   // 0 = parentPhase group header, 1 = phase bar, 2 = task bar
  parentId?: string
  collapsed?: boolean
  percentComplete?: number  // 0–100
  isComplete?: boolean      // forces green bar colour regardless of date position
  /** This task's own override: counts Saturday as a working day for its duration math.
   *  Off by default — Sunday is never workable, Saturday only when a task explicitly opts in.
   *  See workingDaySpanInCalendarDays() in lib/gantt-utils.ts. */
  allowSaturday?: boolean
}

export interface GanttState {
  phases: GanttPhase[]
  totalDays: number
}

export interface InvoiceLineItem {
  id: number
  desc: string
  qty: number
  unitPrice: number
  total: number
  percentage?: number  // 0-100; default 100 for full invoice, <100 for partial
}

export interface PaymentMilestone {
  id: number
  description: string
  amount: number
  dueDate: string
  paid: boolean
  paidDate: string
  /** Set when this milestone was pulled in from an approved variation — lets invoicing
   *  it mark that variation as 'invoiced' rather than leaving it stuck at 'approved'. */
  variationId?: string
}

export interface Invoice {
  id: string
  ref: string
  jobId: string
  quoteId: string
  clientName: string
  clientAddress: string
  clientEmail: string
  lineItems: InvoiceLineItem[]
  subtotal: number
  vatIncluded: boolean
  vatAmount: number
  total: number
  status: 'draft' | 'sent' | 'paid' | 'overdue'
  issueDate: string
  dueDate: string
  notes: string
  createdAt: string
  paymentPlan: PaymentMilestone[] | null
  /** When true the invoice is pushed to Xero Accounting on save */
  syncToXero?: boolean
  /** Xero InvoiceID once the invoice has been successfully pushed */
  xeroInvoiceId?: string
  /** Total of all prior invoices on the same job (excluding this one) at time of creation */
  priorInvoicedTotal?: number
  /** Total paid on prior invoices on the same job at time of creation */
  priorPaidTotal?: number
}

/** Snag/instruction/material/safety/general — picked by the AI when a note is processed. */
export type NoteTag = 'snag' | 'instruction' | 'material' | 'safety' | 'general'

export interface NoteActionItem {
  id: string
  text: string
  done: boolean
}

export interface JobNote {
  id: string
  jobId: string
  /** What's shown — starts as the raw text, gets overwritten with the AI-cleaned version
   * once /api/process-note responds. */
  note: string
  /** What was actually typed/dictated, preserved in case the AI cleanup gets something wrong. */
  rawNote?: string
  tag?: NoteTag
  actionItems?: NoteActionItem[]
  source?: 'typed' | 'voice' | 'subcontractor'
  /** Set when a subcontractor wrote the note from their portal: who */
  authorName?: string
  /** When the builder opened a subcontractor's note (null = not yet: it shows as NEW) */
  seenAt?: string | null
  createdAt: string
}

export interface JobNotePhoto {
  id: string
  noteId: string
  jobId: string
  storagePath: string
  createdAt?: string
}

export type PaymentMethod = 'cash' | 'cheque' | 'bank_transfer' | 'other'

export interface JobPayment {
  id: string
  jobId: string
  amount: number
  paymentDate: string
  method: PaymentMethod
  notes?: string
  createdAt: string
}

export interface TemplatePhaseData {
  parentPhase: string
  phase: string
  items: Omit<QuoteItem, 'id'>[]
  estimatorItems?: EstimatorItemTemplate[]
}

// ── Team Members & Permissions ────────────────────────────────

export interface UserPermissions {
  dashboard:   boolean
  calendar:    boolean
  jobs:        boolean
  quotes:      boolean
  invoices:    boolean
  clients:     boolean
  settings:    boolean
  back_office: boolean
  team:        boolean
}

export type TeamMemberRole   = 'admin' | 'manager' | 'staff' | 'view_only'
export type TeamMemberStatus = 'invited' | 'active' | 'disabled'

export interface TeamMember {
  id:           string
  ownerId:      string
  authUserId:   string | null
  email:        string
  name:         string
  role:         TeamMemberRole
  status:       TeamMemberStatus
  permissions:  UserPermissions
  inviteToken:  string | null
  invitedAt:    string | null
  lastActiveAt: string | null
  createdAt:    string
}

export const FULL_PERMISSIONS: UserPermissions = {
  dashboard: true, calendar: true, jobs: true, quotes: true,
  invoices: true, clients: true, settings: true, back_office: true, team: true,
}

export const ROLE_PERMISSIONS: Record<TeamMemberRole, UserPermissions> = {
  admin: {
    dashboard: true, calendar: true, jobs: true, quotes: true,
    invoices: true, clients: true, settings: true, back_office: true, team: true,
  },
  manager: {
    dashboard: true, calendar: true, jobs: true, quotes: true,
    invoices: true, clients: true, settings: false, back_office: false, team: false,
  },
  staff: {
    dashboard: true, calendar: true, jobs: true, quotes: false,
    invoices: false, clients: false, settings: false, back_office: false, team: false,
  },
  view_only: {
    dashboard: true, calendar: true, jobs: false, quotes: false,
    invoices: false, clients: false, settings: false, back_office: false, team: false,
  },
}

// ── Variations / Change Orders ───────────────────────────────

export type VariationStatus =
  | 'draft'
  | 'sent'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'invoiced'
  | 'paid'

export interface VariationLineItem {
  id: number
  itemType: 'labour' | 'materials' | 'plant' | 'subcontractors' | 'other'
  desc: string
  qty: number
  unit: string
  rate: number   // cost rate per unit; selling price = rate × (1 + markup/100)
  notes: string
}

// ── Bill Payments (accounts payable) ─────────────────────────────────────────

export type BillStatus = 'draft' | 'approved' | 'paid'

export interface BillLineItem {
  id: number
  desc: string
  category: 'labour' | 'materials' | 'plant' | 'other'
  amount: number
}

export interface Bill {
  id: string
  ref: string
  supplierId: string
  supplierName: string
  jobId: string
  billDate: string
  dueDate: string
  description: string
  lineItems: BillLineItem[]
  labourAmount: number
  materialsAmount: number
  plantAmount: number
  otherAmount: number
  subtotal: number
  /** CIS deduction rate: 0 = no CIS, 20 = registered, 30 = unregistered */
  cisRate: number
  /** Deduction on labour only: labourAmount × cisRate / 100 */
  cisDeduction: number
  /** Amount actually paid to supplier: subtotal − cisDeduction */
  totalPayable: number
  status: BillStatus
  notes: string
  /** When true the bill is pushed to Xero on save */
  syncToXero?: boolean
  /** Xero InvoiceID once the bill has been successfully pushed */
  xeroBillId?: string
  /** Linked source document from the Document Inbox */
  documentId?: string
  createdAt: string
}

export interface Variation {
  id: string
  jobId: string
  ref: string
  title: string
  description: string
  status: VariationStatus
  items: VariationLineItem[]
  markup: number
  vatIncluded: boolean
  total: number           // final total (sell + VAT if applicable)
  notes: string
  locked: boolean
  clientApprovedAt: string | null
  clientApprovedBy: string | null
  clientRejectedAt: string | null
  clientRejectionReason: string | null
  sentAt: string | null
  resentAt?: string | null  // when resent after updates
  createdAt: string
}
