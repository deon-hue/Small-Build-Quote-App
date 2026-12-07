'use client'

import React, { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useApp } from '@/contexts/AppContext'
import { QuoteGoneError, quoteSaveMessage } from '@/lib/quote-errors'
import VaultedCeilingReminder from '@/components/VaultedCeilingReminder'
import { fmt, VAT, JOB_TYPES, calcPhase, calcPhaseSell, uid, quoteDiscount } from '@/lib/utils'
import { statusAfterUpdate, draftWouldHideFromClient, isQuoteVisibleToClient } from '@/lib/portal-visibility'
import { unpublishedSignature, unpublishedDraftKey, parseUnpublishedDraft, serialiseUnpublishedDraft, shouldOfferUnpublishedDraft, draftValues, type QuoteEditValues } from '@/lib/unpublished-quote'
import { PRODUCT_NAME } from '@/lib/product-config'
import type { QuotePhase, QuoteItem, Quote, TakeoffPhaseMeta, QuoteDocument, QuoteMiscItem, Client } from '@/lib/types'
import { NewClientModal, clientAddressBlock } from '@/components/NewClientModal'
import QuoteAttachments from '@/components/QuoteAttachments'
import QuotePhotosFiles from '@/components/QuotePhotosFiles'
import PaymentPlanModal from '@/components/PaymentPlanModal'
import { planProblems, planSum, type PaymentPlan } from '@/lib/payment-plan'
import { planQuoteTotal } from '@/lib/payment-plan-quote'
import QuickQuoteItemsEditor from '@/components/QuickQuoteItemsEditor'
import { reassignQuoteDocuments, reassignDraftDocuments } from '@/lib/quote-documents'
import { shrinkImage } from '@/lib/image-shrink'
import { linkLeadToQuote, linkOpenLeadForCustomer } from '@/lib/leads-db'
import { useLeadOptions } from '@/components/useLeadOptions'
import LeadPickRows from '@/components/LeadPickRows'
import { filterLeadOptions, type LeadOption } from '@/lib/lead-options'
import { takeoffScopeLine } from '@/lib/takeoff-scope'
import { itemFromTemplate, estimatorAggregates } from '@/lib/estimator'
import type { EstimatorItem, EstimatorItemTemplate, MeasurementType } from '@/lib/estimator'
import { getPhaseEstimatorDefaults } from '@/lib/estimatorDefaults'
import QuotePreviewModal from '@/components/QuotePreviewModal'
import ScopeChat from '@/components/ScopeChat'
import EstimatorBreakdown from '@/components/EstimatorBreakdown'
import TakeoffBreakdownView from '@/components/TakeoffBreakdownView'
import QuoteWorkspace from '@/components/QuoteWorkspace'
import QuoteLandingWizard, { type QuoteCreationMode } from '@/components/QuoteLandingWizard'
import AIScopeWorkspace from '@/components/AIScopeWorkspace'
import QuoteVersionHistory from '@/components/QuoteVersionHistory'
import { useDraggableModal } from '@/components/useDraggableModal'
import ModalResizeHandle from '@/components/ModalResizeHandle'
import ModalMaximizeButton from '@/components/ModalMaximizeButton'
import type { TakeoffItem, TakeoffPhase, LayerCostRecord } from '@/lib/takeoff-types'
import { PHASE_TO_QUOTE_PARENT, ALL_MAKEUPS, calcLayerQty, WALL_OPENING_LABELS, type TakeoffLabourLine } from '@/lib/takeoff-types'
import { DEFAULT_DEMO_SUBPHASES, calcDemoSellingPrice, DEMO_UNIT_LABELS, type DemoUnit } from '@/lib/demolition-data'
import { ALL_PHASE_SUBPHASES, calcPhaseTaskSellingPrice } from '@/lib/phase-tasks'
import { sumByCategory } from '@/lib/material-recipes'
import { createClient } from '@/lib/supabase/client'
import { fetchQuoteTemplates, pickTemplateRows } from '@/lib/quote-templates'
import { swapForCalculators, withoutReplacedRows } from '@/lib/ai-calc-first'
import { BUILT_ASSEMBLY_CANONICAL_IDS } from '@/lib/built-assembly-ids'
import { assemblyLinesToItems, profitPctOf } from '@/lib/assembly-quote-items'
import { basicsFor, describeBasics, BASICS_NEEDS } from '@/lib/assembly-basics'
import { priceFromBasics, priceElectricsFromScope } from '@/components/ai-priced-calculators'
import { pricePlumbingCalcFromScope, PLUMBING_AI_IDS } from '@/components/ai-plumbing-pricing'
import { priceDrainageCalcFromScope, DRAINAGE_AI_IDS } from '@/components/ai-drainage-pricing'
import { priceDemolitionCalcFromScope, DEMOLITION_AI_IDS } from '@/components/ai-demolition-pricing'
import { pricePlasterCalcFromScope, PLASTER_AI_IDS } from '@/components/ai-plaster-pricing'
import { priceTilingCalcFromScope, TILING_AI_IDS } from '@/components/ai-tiling-pricing'
import { priceDecorationCalcFromScope, DECORATION_AI_IDS } from '@/components/ai-decoration-pricing'
import { priceSolidBrickCalcFromScope, SOLID_BRICK_AI_IDS } from '@/components/ai-solid-brick-pricing'
import { priceFloorRoofPhases, FLOOR_ROOF_AI_IDS } from '@/components/ai-floor-roof-pricing'
import type { PricedCalc } from '@/components/ai-drainage-pricing'
import { prepSpecWithWallTilingAreas, ufhSpecWithPrepMembrane } from '@/lib/tiling-ai'
import { planTakeoffMerge, applyTakeoffMerge, levelSuffix, type MergeChoice } from '@/lib/takeoff-merge'
import { listTakeoffsForQuote, type TakeoffSummary } from '@/lib/takeoff-sync'
import type { QuoteLink } from '@/lib/takeoff-link'
import { fetchWallTypesWithLayers, wallTypesToMakeups, fetchQuoteDefaults, fetchAllQuoteDefaults, upsertTask, fetchLabourTrades, fetchProducts, fetchPlantItems, fetchPhases, fetchSubPhases, fetchTasks } from '@/lib/back-office-queries'
import type { BOLabourTrade, BOProduct, BOPlantItem, BOPhase, BOSubPhase, BOTask } from '@/lib/back-office-types'
import type { FloorMakeup } from '@/lib/takeoff-types'
import ScopeEditor from '@/components/ScopeEditor'
import ScopeContradictionWarning from '@/components/ScopeContradictionWarning'

let phaseCounter = 0
let itemCounter = 0

function makePhase(
  phase: string,
  items: Omit<QuoteItem, 'id'>[],
  parentPhase?: string,
  estimatorItems?: EstimatorItem[],
  meta?: TakeoffPhaseMeta,
): QuotePhase {
  return {
    id: ++phaseCounter,
    phase,
    parentPhase,
    // Derive roomLabel from meta if available
    ...(meta?.roomName && { roomLabel: meta.roomName }),
    items: items.map(i => ({ ...i, id: ++itemCounter })),
    estimatorItems: estimatorItems ?? [],
    useEstimator: true,
    ...(meta && { meta }),
    // Auto-stamp source + itemStatus from meta so the workspace can show badges
    ...(meta?.importedFrom === 'takeoff' && { source: 'takeoff' as const, itemStatus: 'takeoff' as const }),
  }
}

/** A Phases & Tasks sub-phase with a built-in assembly calculator is priced by that calculator; any leftover flat task lines under it are not a price. */
const isCalcRow = (row: { canonicalId?: string | null }) => !!(row.canonicalId && BUILT_ASSEMBLY_CANONICAL_IDS.has(row.canonicalId))

function defaultTypedItems(): Omit<QuoteItem, 'id'>[] {
  return [
    { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'labour' as const },
    { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'materials' as const },
    { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'plant' as const },
    { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'subcontractors' as const },
    { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'other' as const },
  ]
}


// Shape returned by /api/scope-to-quote
interface ScopeToQuotePhase {
  parentPhase: string
  phase: string
  selectedTasks: string[]
  /** the sizes the AI heard, in metres (and a count), for a calculator it can price: wall length/height, foundation length/width/depth, number of pads or piles */
  measurements?: { lengthM?: number; widthM?: number; heightM?: number; depthM?: number; count?: number }
  /** the rooms, points and special fittings the AI heard, for the electrical installation calculator */
  electrics?: unknown
  /** what the AI heard for a plumbing, drainage or demolition calculator line (rooms and fittings, boiler, drain runs, soakaway areas, services, a wall, strip-out rooms, waste, outbuildings, plastered rooms, rendered or insulated walls...), checked in lib/plumbing-ai.ts, lib/drainage-ai.ts, lib/demolition-ai.ts or lib/plaster-ai.ts */
  calc?: unknown
  extraTasks?: {
    name: string
    description?: string
    measurementType?: string
    unit?: string
    labourRate?: number
    materialsRate?: number
    plantRate?: number
    subRate?: number
    otherRate?: number
    wastePercent?: number
  }[]
}

// Per-task rate data returned from scope-to-quote (populated from Back Office when available)
interface TaskRateEntry {
  description: string
  unit: string
  labourRate: number
  materialsRate: number
  plantRate: number
  subRate: number
  otherRate: number
  wastePercent: number
  measurementType: string
}

// Maps a /api/scope-to-quote response into QuotePhase[], preferring real Back Office
// rates and flagging anything the AI had to invent or couldn't match for human review.
// Shared by generatePhases() (new-quote landing flow) and handleBuildEstimate()
// (in-workspace "Edit with AI") so both entry points behave identically instead of
// one silently letting the AI invent its own pricing.
function buildPhasesFromScopeToQuote(
  scopePhases: ScopeToQuotePhase[],
  taskRates: Record<string, TaskRateEntry>,
  boSubPhases: BOSubPhase[] = [],
  labourTrades: BOLabourTrade[] = [],
  /** the floor and roof calculator lines, already priced by their calculators (a calculator is mounted for a moment each, which is async: see components/ai-floor-roof-pricing.ts), by the scope's own phase object */
  headless?: Map<object, PricedCalc | null>,
): QuotePhase[] {
  const VALID_TYPES: MeasurementType[] = ['area', 'volume', 'linear', 'quantity']
  // the Wall Tiling line's tiled areas, shared with the Tiling Preparation line so the same bath surround or shower walls are not typed (or guessed) twice
  const wallTilingCalc = scopePhases.find(p => boSubPhases.some(s => s.name === p.phase && s.canonical_id === 'tile-wall-rooms'))?.calc
  const prepTilingCalc = scopePhases.find(p => boSubPhases.some(s => s.name === p.phase && s.canonical_id === 'tile-prep-rooms'))?.calc

  return scopePhases.map(sp => {
    // A sub-phase with a built-in assembly calculator is priced by that calculator, never from flat task lines (a few pence of leftover task
    // lines read as a real price). If the AI heard the sizes a calculator needs (a wall's length and height, a foundation's length, a count of pads...)
    // it prices the sub-phase now with the calculator's standard settings; otherwise the sub-phase starts at nothing and says "Not yet calculated".
    const sameName = boSubPhases.filter(s => s.name === sp.phase)
    const calcSub = sameName.find(s => s.canonical_id && BUILT_ASSEMBLY_CANONICAL_IDS.has(s.canonical_id))
    if (calcSub && calcSub.canonical_id === 'elec-install') {
      // The electrical installation is priced room by room from what the scope says (rooms, points, special fittings, whole-house items). A room
      // named with no points gets the usual set for that kind of room; it is said so in the note, for the estimator to check.
      const el = priceElectricsFromScope({ spec: sp.electrics, labourTrades })
      const elPhase = makePhase(sp.phase, el ? assemblyLinesToItems(el.lines) : defaultTypedItems(), sp.parentPhase || undefined)
      return {
        ...elPhase,
        source: 'ai' as const,
        itemStatus: 'ai' as const,
        boSubPhaseId: calcSub.id,
        needsReview: true,
        ...(el
          ? {
              taskName: el.description, calcDescription: el.description, markupPct: profitPctOf(el.lines), ...(el.detail && { scopeDetail: el.detail }), assemblyLines: el.lines, electricsState: el.state,
              reviewNote: `Priced by the electrical calculator from the rooms in your scope (${el.summary}) with the calculator's standard rates, per point.${el.usualRooms.length > 0 ? ` No points were stated for ${el.usualRooms.join(', ')}, so those use the usual points for that kind of room.` : ''} Open the calculator to check the points and change anything.`,
            }
          : { reviewNote: 'Priced by its calculator, but no electrical rooms or points were found in the scope. Open the calculator and add the rooms.' }),
      }
    }
    if (calcSub && calcSub.canonical_id && (PLUMBING_AI_IDS.has(calcSub.canonical_id) || DRAINAGE_AI_IDS.has(calcSub.canonical_id) || DEMOLITION_AI_IDS.has(calcSub.canonical_id) || PLASTER_AI_IDS.has(calcSub.canonical_id) || TILING_AI_IDS.has(calcSub.canonical_id) || DECORATION_AI_IDS.has(calcSub.canonical_id) || SOLID_BRICK_AI_IDS.has(calcSub.canonical_id) || FLOOR_ROOF_AI_IDS.has(calcSub.canonical_id))) {
      // The plumbing, drainage and demolition calculators are priced from what the scope says (rooms and fittings, the boiler, zones with an area, runs with a length, a wall with a length,
      // rooms to strip out, volumes of waste, buildings with a size...), with the calculator's standard settings. Nothing is invented: what was not stated is left out or said in the note,
      // for the estimator to check.
      const pricer = PLUMBING_AI_IDS.has(calcSub.canonical_id) ? pricePlumbingCalcFromScope : DRAINAGE_AI_IDS.has(calcSub.canonical_id) ? priceDrainageCalcFromScope : PLASTER_AI_IDS.has(calcSub.canonical_id) ? pricePlasterCalcFromScope : TILING_AI_IDS.has(calcSub.canonical_id) ? priceTilingCalcFromScope : DECORATION_AI_IDS.has(calcSub.canonical_id) ? priceDecorationCalcFromScope : SOLID_BRICK_AI_IDS.has(calcSub.canonical_id) ? priceSolidBrickCalcFromScope : priceDemolitionCalcFromScope
      const pl = FLOOR_ROOF_AI_IDS.has(calcSub.canonical_id) ? (headless?.get(sp) ?? null) : pricer({ canonicalId: calcSub.canonical_id, spec: calcSub.canonical_id === 'tile-prep-rooms' ? prepSpecWithWallTilingAreas(sp.calc, wallTilingCalc) : calcSub.canonical_id === 'tile-ufh-electric' ? ufhSpecWithPrepMembrane(sp.calc, prepTilingCalc) : sp.calc, labourTrades })
      const plPhase = makePhase(sp.phase, pl ? assemblyLinesToItems(pl.lines) : defaultTypedItems(), sp.parentPhase || undefined)
      return {
        ...plPhase,
        source: 'ai' as const,
        itemStatus: 'ai' as const,
        boSubPhaseId: calcSub.id,
        needsReview: true,
        ...(pl
          ? { taskName: pl.description, calcDescription: pl.description, markupPct: profitPctOf(pl.lines), ...(pl.detail && { scopeDetail: pl.detail }), assemblyLines: pl.lines, calcState: pl.calcState, reviewNote: pl.note }
          : { reviewNote: 'Priced by its calculator, but nothing for it was found in the scope. Open the calculator and add what the job needs.' }),
      }
    }
    if (calcSub) {
      const size = basicsFor(calcSub.canonical_id, sp.measurements)
      const priced = size && calcSub.canonical_id ? priceFromBasics(calcSub.canonical_id, size, labourTrades) : null
      const calcPhase = makePhase(sp.phase, priced ? assemblyLinesToItems(priced.lines) : defaultTypedItems(), sp.parentPhase || undefined)
      return {
        ...calcPhase,
        source: 'ai' as const,
        itemStatus: 'ai' as const,
        boSubPhaseId: calcSub.id,
        needsReview: true,
        ...(priced && size
          ? {
              taskName: priced.description, calcDescription: priced.description, markupPct: profitPctOf(priced.lines), ...(priced.detail && { scopeDetail: priced.detail }), assemblyLines: priced.lines, assemblySize: size,
              reviewNote: `Priced by its calculator from the size in your scope (${describeBasics(size)}) with the calculator's standard settings and sample rates. Open the calculator to check it and change anything.`,
            }
          : { reviewNote: BASICS_NEEDS[calcSub.canonical_id ?? ''] ? 'Priced by its calculator, but the size it needs was not found in the scope. Open the calculator and enter the size.' : 'Priced by its calculator. Open the calculator to size and price it.' }),
      }
    }

    const selectedSet = new Set(sp.selectedTasks ?? [])

    // Build template items — prefer Back Office rates, fall back to static defaults
    const templateItems: EstimatorItemTemplate[] = []
    for (const taskName of sp.selectedTasks ?? []) {
      if (taskRates[taskName]) {
        const r = taskRates[taskName]
        templateItems.push({
          id: `bo-${taskName}`,
          name: taskName,
          description: r.description,
          measurementType: VALID_TYPES.includes(r.measurementType as MeasurementType)
            ? (r.measurementType as MeasurementType)
            : 'quantity',
          unit: r.unit,
          labourRate:    r.labourRate,
          materialsRate: r.materialsRate,
          plantRate:     r.plantRate,
          subRate:       r.subRate,
          otherRate:     r.otherRate,
          wastePercent:  r.wastePercent,
        })
      } else {
        const allDefaults = getPhaseEstimatorDefaults(sp.phase)
        const match = allDefaults.find(t => selectedSet.has(t.name) && t.name === taskName)
        if (match) templateItems.push(match)
      }
    }

    // Convert extra tasks (genuinely out-of-library work) to EstimatorItemTemplate
    const extraTemplates: EstimatorItemTemplate[] = (sp.extraTasks ?? []).map(et => ({
      id: `extra-${Date.now()}-${Math.floor(Math.random() * 99999)}`,
      name: et.name,
      description: et.description ?? '',
      measurementType: VALID_TYPES.includes(et.measurementType as MeasurementType)
        ? (et.measurementType as MeasurementType)
        : 'quantity',
      unit: et.unit ?? 'nr',
      labourRate:    et.labourRate    ?? 0,
      materialsRate: et.materialsRate ?? 0,
      plantRate:     et.plantRate     ?? 0,
      subRate:       et.subRate       ?? 0,
      otherRate:     et.otherRate     ?? 0,
      wastePercent:  et.wastePercent  ?? 0,
    }))

    const estimatorItems = [...templateItems, ...extraTemplates].map(itemFromTemplate)

    // Sync the 5 typed QuoteItem rows from estimator aggregates
    const agg = estimatorAggregates(estimatorItems, [])
    const typedItems: Omit<QuoteItem, 'id'>[] = [
      { desc: '', qty: 1, unit: 'Item', labour: agg.labour,         materials: 0, plantHire: 0, subcontractors: 0, other: 0,         notes: '', itemType: 'labour'         as const },
      { desc: '', qty: 1, unit: 'Item', labour: 0, materials: agg.materials,      plantHire: 0, subcontractors: 0, other: 0,         notes: '', itemType: 'materials'      as const },
      { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0,    plantHire: agg.plant,        subcontractors: 0, other: 0,         notes: '', itemType: 'plant'          as const },
      { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0,    plantHire: 0, subcontractors: agg.subcontractors, other: 0,       notes: '', itemType: 'subcontractors' as const },
      { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0,    plantHire: 0, subcontractors: 0, other: agg.other,                notes: '', itemType: 'other'          as const },
    ]

    const hasExtraTasks = (sp.extraTasks ?? []).length > 0
    const allTasksFound = (sp.selectedTasks ?? []).every(t => !!taskRates[t])
    const ph = makePhase(sp.phase, typedItems, sp.parentPhase || undefined, estimatorItems)
    // Link back to the real Back Office sub-phase by name, so a sub-phase with a built
    // assembly calculator (see lib/built-assemblies.ts) can be opened from this quote item.
    const boSub = boSubPhases.find(s => s.name === sp.phase)
    return {
      ...ph,
      source: 'ai' as const,
      itemStatus: 'ai' as const,
      ...(boSub && { boSubPhaseId: boSub.id }),
      // Flag if AI had to invent tasks (extraTasks) or couldn't find BO rates
      ...(hasExtraTasks && {
        needsReview: true,
        reviewNote: `Contains ${(sp.extraTasks ?? []).length} task(s) not found in Back Office master data`,
      }),
      ...(!allTasksFound && !hasExtraTasks && {
        needsReview: true,
        reviewNote: 'Some tasks could not be matched to Back Office rates — verify costs',
      }),
    }
  })
}

// Snapshots a quote as a new version before an AI action replaces its phases, so the
// prior state is never silently lost. Best-effort — a failure here doesn't block the
// AI action itself, same as the existing (non-blocking) document-upload pattern.
async function backupQuoteBeforeReplace(quoteId: string): Promise<void> {
  try {
    await fetch('/api/quotes/create-version', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quoteId }),
    })
  } catch (err) {
    console.error('[backupQuoteBeforeReplace] snapshot failed (non-blocking):', err)
  }
}

export default function NewQuotePage() {
  const { quotes, clients, addQuote, updateQuote, upsertClientFromQuote, getTemplate, loading, setPageTitle, loadQuotePhoto } = useApp()
  const router = useRouter()

  const [custName, setCustName] = useState('')
  const [custAddr, setCustAddr] = useState('')
  const [custEmail, setCustEmail] = useState('')
  const [custPhone, setCustPhone] = useState('')
  const [jobType, setJobType] = useState('Rear Extension')
  const [jobTitle, setJobTitle] = useState('')
  const [markup, setMarkup] = useState(15)
  const [vatOn, setVatOn] = useState(true)
  const [scope, setScope] = useState('')
  // Dated notes on changes to the scope agreed after acceptance (undefined = database column not added yet)
  const [scopeNotes, setScopeNotes] = useState<string | undefined>(undefined)
  // The payment plan (deposit, stages, retention). null = none made; undefined = the payment_plan column has not been added yet (supabase/quote-payment-plan.sql)
  const [paymentPlan, setPaymentPlan] = useState<PaymentPlan | null | undefined>(undefined)
  const [planOpen, setPlanOpen] = useState(false)
  // the photo as CHANGED on this screen: undefined = not touched, '' = removed. The saved one belongs to the quote and is fetched when the quote is opened
  const [photoChange, setPhotoChange] = useState<string | undefined>(undefined)
  const [phases, setPhases] = useState<QuotePhase[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  // sending a take-off INTO this quote: what it will add, refresh and clash with, shown for the estimator to answer (keep both or replace) before anything changes
  // "Open in Take-off": the take-offs already linked to this quote, to open one, start a new one, or link the one already open in Take-off
  const [takeoffPicker, setTakeoffPicker] = useState<null | { loading: boolean; list: TakeoffSummary[]; error?: string }>(null)
  const [mergeAsk, setMergeAsk] = useState<null | { ref: string; added: number; refreshed: number; conflicts: { key: number; name: string; count: number }[]; done: (c: Record<number, MergeChoice> | null) => void }>(null)
  const [mergePick, setMergePick] = useState<Record<number, MergeChoice>>({})
  const [attachments, setAttachments] = useState<QuoteDocument[]>([])
  // Per-session key so a brand-new, not-yet-saved quote's attachments never collide with
  // a different abandoned draft's — see lib/quote-documents.ts.
  const [draftKey] = useState(() => 'draft-' + uid())
  /** files the AI scope chat saves are added to the quote's Attachments list too */
  const mergeChatFiles = (docs: QuoteDocument[]) => setAttachments(prev => { const have = new Set(prev.map(a => a.id)); const add = docs.filter(d => !have.has(d.id)); return add.length ? [...prev, ...add] : prev })
  const [isLockedQuote, setIsLockedQuote] = useState(false)
  const savedPhoto = editingId ? quotes.find(q => q.id === editingId)?.photo : ''   // undefined = still to be fetched
  const photo = photoChange ?? savedPhoto                                           // what the screen shows
  const photoEdit = photoChange !== savedPhoto ? photoChange : undefined             // what a save writes: only a real change
  useEffect(() => {
    if (editingId && savedPhoto === undefined) loadQuotePhoto(editingId).catch(() => { /* shown as none for now; nothing is written */ })
  }, [editingId, savedPhoto, loadQuotePhoto])
  const [showPreview, setShowPreview] = useState(false)
  const [saving, setSaving] = useState(false)
  const [autoSaving,  setAutoSaving]  = useState(false)
  const [lastSaved,   setLastSaved]   = useState<Date | null>(null)
  const [autoSaveFailed, setAutoSaveFailed] = useState(false)
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // A quote the client can already see is not autosaved: edits wait on this computer until Update Quote. `baselineRef` is what the quote looked like when it was opened or last published,
  // `unpublished` says the screen now differs from it, and `draftOfferedFor` makes sure a leftover safety copy is offered back once per opening.
  const baselineRef = useRef<{ id: string | null; sig: string }>({ id: null, sig: '' })
  const draftOfferedFor = useRef<string | null>(null)
  const [unpublished, setUnpublished] = useState(false)
  // Guards the one-shot init effect below against running twice for the same
  // mount. Must be a ref, not state — a second invocation can happen before
  // React has re-rendered with state set by the first, so a state-based guard
  // sees stale (pre-update) values on both calls. A ref mutates synchronously
  // and is shared across both, so it reliably blocks the second run.
  const initRanRef = useRef(false)
  const [generatingScope, setGeneratingScope] = useState(false)
  const [generatingPhases, setGeneratingPhases] = useState(false)
  const [showScopeChat, setShowScopeChat] = useState(false)
  const [buildingEstimate, setBuildingEstimate] = useState(false)
  // Quick Quote pricing (only used when quoteSource === 'quick')
  const [quickItems, setQuickItems] = useState<QuoteMiscItem[]>([])
  const [loadingBO, setLoadingBO] = useState(false)   // true while fetching BO defaults for manual quotes
  const [estimateUsedDB, setEstimateUsedDB] = useState(false)
  const [showScopeHelp, setShowScopeHelp] = useState(false)
  const scopeHelpModal = useDraggableModal()
  const [clientDrop, setClientDrop] = useState(false)
  const [clientSearch, setClientSearch] = useState('')
  // the leads, offered below the clients; one picked here is the lead this quote is for (linked at the first save, as when the quote is started from the lead)
  const leadOpts = useLeadOptions(clients)
  const pickedLeadRef = useRef<string | null>(null)
  const [contactSaved, setContactSaved] = useState(false)
  const [newClientOpen, setNewClientOpen] = useState(false)   // the 'Add a new client' pop-up
  const [collapsedPhases, setCollapsedPhases] = useState<Set<number>>(new Set())
  const [labourTrades,  setLabourTrades]  = useState<BOLabourTrade[]>([])
  const [boProducts,    setBoProducts]    = useState<BOProduct[]>([])
  const [boPlantItems,  setBoPlantItems]  = useState<BOPlantItem[]>([])
  const [boPhases,      setBoPhases]      = useState<BOPhase[]>([])
  const [boSubPhases,   setBoSubPhases]   = useState<BOSubPhase[]>([])
  const [boTasks,       setBoTasks]       = useState<BOTask[]>([])
  const [showLibrary,   setShowLibrary]   = useState(false)
  const [libraryData,   setLibraryData]   = useState<Awaited<ReturnType<typeof fetchAllQuoteDefaults>>>([])
  const [libraryLoading, setLibraryLoading] = useState(false)
  // 'breakdown' = structured visual view (after takeoff import); 'edit' = normal editable rows
  const [viewMode, setViewMode] = useState<'breakdown' | 'edit'>('edit')
  const hasTakeoffPhases = phases.some(p => p.meta?.importedFrom === 'takeoff')
  // Landing wizard step:
  //   'landing'   → 3-card selection
  //   'ai-scope'  → dedicated AI scope writing screen
  //   'workspace' → full quoting workspace
  const [step, setStep] = useState<'landing' | 'ai-scope' | 'workspace'>('landing')
  // the lead (quote_requests row) this quote was started from, when it was: linked to the quote at the first save (lib/leads-db.ts)
  const leadIdRef = useRef<string | null>(null)
  const [quoteSource, setQuoteSource] = useState<QuoteCreationMode | null>(null)
  const photoInputRef = useRef<HTMLInputElement>(null)
  const takeoffInputRef = useRef<HTMLInputElement>(null)
  const [clientRequestFiles, setClientRequestFiles] = useState<{name: string; url: string; isImage: boolean}[]>([])
  const [clientFilesExpanded, setClientFilesExpanded] = useState(true)

  // DB wall types — loaded from Back Office on mount for quote import lookups
  const [dbWallTypes, setDbWallTypes] = useState<FloorMakeup[]>([])
  useEffect(() => {
    const sb = createClient()
    sb.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      const types = await fetchWallTypesWithLayers(sb, data.user.id)
      const makeups = wallTypesToMakeups(types)
      if (makeups.length > 0) setDbWallTypes(makeups)
      // Load BO labour trades and products for the quote workspace
      fetchLabourTrades(sb, data.user.id).then(trades => setLabourTrades(trades.filter(t => t.active)))
      fetchProducts(sb, data.user.id).then(prods => setBoProducts(prods.filter(p => p.active)))
      fetchPlantItems(sb, data.user.id).then(items => setBoPlantItems(items.filter(i => i.active)))
      fetchPhases(sb, data.user.id).then(ps => setBoPhases(ps.filter(p => p.active)))
      fetchSubPhases(sb, data.user.id).then(sp => setBoSubPhases(sp.filter(s => s.active)))
      fetchTasks(sb, data.user.id).then(tasks => setBoTasks(tasks.filter(t => t.active)))
    })
  }, [])

  // ── Phase collapse helpers ────────────────────────────────────────────────
  function togglePhase(id: number) {
    setCollapsedPhases(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }
  function collapseAllPhases() { setCollapsedPhases(new Set(phases.map(p => p.id))) }
  function expandAllPhases()   { setCollapsedPhases(new Set()) }
  const allCollapsed = phases.length > 0 && phases.every(p => collapsedPhases.has(p.id))

  // Wait for ALL context data (including customTemplates) to finish loading before
  // calling loadTemplate. Previously this depended on [quotes] which fires before
  // customTemplates is populated — causing the hardcoded JOB_TEMPLATES to be used
  // instead of the saved Back Office template with zeroed rates.
  useEffect(() => {
    if (loading) return

    // Guard against this effect running twice for the same mount (observed:
    // React invokes it a second time using the SAME pre-update closure before
    // the first invocation's state changes have been re-rendered — a
    // state-based guard can't see that, hence the ref). sessionStorage's
    // 'sbc_edit_quote' flag is consumed (deleted) on first read below, so a
    // second run would find it gone and fall through to the blank "new quote"
    // branch — resetting phases to [] while editingId stays pointed at the
    // real quote, which the auto-save would then persist over real data.
    // This exact bug wiped a live customer quote (QT-1282, Sept 2026).
    if (initRanRef.current) return
    initRanRef.current = true

    // A take-off sent back INTO the saved quote it was opened from: open that quote and add the take-off to it
    const intoId = sessionStorage.getItem('sbc_takeoff_into_quote')
    const intoData = sessionStorage.getItem('sbc_takeoff_for_quote')
    if (intoId && intoData) {
      sessionStorage.removeItem('sbc_takeoff_into_quote')
      sessionStorage.removeItem('sbc_takeoff_for_quote')
      const iq = quotes.find(x => x.id === intoId)
      if (!iq) { alert('That quote could not be found, so the take-off was not sent. Open Take-off and send it to a new quote, or open the quote and try again.'); setStep('landing'); return }
      loadQuoteForEdit(iq); setStep('workspace')
      if (iq.status === 'accepted') { alert('This quote has been accepted and is locked, so the take-off was not added. Make a copy or a variation, link the take-off to that and send it again.'); return }
      if (iq.quoteSource === 'quick') { alert('This is a Quick Quote (one lump sum), so it cannot take the take-off\'s sub-phases. Send the take-off to a new quote instead.'); return }
      ;(async () => {
        try { await applyTakeoffData(JSON.parse(intoData), { into: iq }) } catch { alert('Could not add the take-off to the quote: the quote was not changed.') }
      })()
      return
    }

    // Resume editing an existing saved quote
    const editId = sessionStorage.getItem('sbc_edit_quote')
    if (editId) {
      sessionStorage.removeItem('sbc_edit_quote')
      const q = quotes.find(x => x.id === editId)
      if (q) { loadQuoteForEdit(q); setStep('workspace'); return }
    }

    // Sent directly from the Takeoff tool — auto-import without file dialog
    const rawTakeoff = sessionStorage.getItem('sbc_takeoff_for_quote')
    if (rawTakeoff) {
      sessionStorage.removeItem('sbc_takeoff_for_quote')
      ;(async () => {
        try {
          const data = JSON.parse(rawTakeoff)
          await applyTakeoffData(data)
          setStep('workspace')
        } catch {
          alert('Could not process takeoff data.')
          setStep('landing')
        }
      })()
      return
    }

    // Client files from a quote request — load alongside the quote
    const rawFiles = sessionStorage.getItem('sbc_quote_request_files')
    if (rawFiles) {
      sessionStorage.removeItem('sbc_quote_request_files')
      try { setClientRequestFiles(JSON.parse(rawFiles)) } catch { /* ignore */ }
    }

    // Quote request — URL params mean we came from the quote requests page.
    const params = new URLSearchParams(window.location.search)
    const reqClientName = params.get('clientName') || ''
    leadIdRef.current = params.get('lead') || null   // the lead this quote is for: it is linked to the quote when the quote is first saved
    // A lead with no estimate behind it (typed in, or from a call or message): the quote starts from scratch with the customer filled in, on the first screen where you choose how to build it
    if (reqClientName && params.get('manual')) {
      setCustName(reqClientName)
      setCustEmail(params.get('email') || '')
      setCustPhone(params.get('phone') || '')
      setCustAddr(params.get('address') || '')
      const jt = params.get('jobType') || ''
      if (jt) setJobType(jt)
      setPhases([])
      setStep('landing')
      return
    }
    if (reqClientName) {
      const reqEmail   = params.get('email')   || ''
      const reqPhone   = params.get('phone')   || ''
      const reqAddress = params.get('address') || ''
      const reqJobType = params.get('jobType') || 'Rear Extension'
      const reqScope   = sessionStorage.getItem('sbc_quote_request_scope') || ''
      sessionStorage.removeItem('sbc_quote_request_scope')

      setCustName(reqClientName)
      setCustEmail(reqEmail)
      setCustPhone(reqPhone)
      setCustAddr(reqAddress)
      setJobType(reqJobType)
      if (reqScope) setScope(reqScope)
      setQuoteSource('ai')
      setMarkup(0)    // phases already priced at sell price (markup applied by the customer quote API)
      setVatOn(true)  // VAT is separate — QB adds it on top of the sell prices
      setStep('workspace')

      // Preferred path: customer's AI estimate phases are stored directly — no re-call needed.
      const rawPhases = sessionStorage.getItem('sbc_quote_request_phases')
      sessionStorage.removeItem('sbc_quote_request_phases')
      if (rawPhases) {
        try {
          const aiPhases = JSON.parse(rawPhases) as Array<{
            parentPhase?: string; phase: string
            labour: number;        labourNotes?: string
            materials: number;     materialsNotes?: string
            plant: number;         plantNotes?: string
            subcontractors?: number; subNotes?: string
            other?: number;        otherNotes?: string
          }>
          setPhases(aiPhases.map(p => {
            const ph = makePhase(p.phase, [
              { desc: p.labourNotes        || 'Labour',       qty: 1, unit: 'Item', labour: Number(p.labour)         || 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'labour'         as const },
              { desc: p.materialsNotes     || 'Materials',    qty: 1, unit: 'Item', labour: 0, materials: Number(p.materials)      || 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'materials'      as const },
              { desc: p.plantNotes         || 'Plant hire',   qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: Number(p.plant)          || 0, subcontractors: 0, other: 0, notes: '', itemType: 'plant'          as const },
              { desc: p.subNotes           || 'Subcontract',  qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: 0, subcontractors: Number(p.subcontractors) || 0, other: 0, notes: '', itemType: 'subcontractors' as const },
              { desc: p.otherNotes         || 'Other',        qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: Number(p.other)         || 0, notes: '', itemType: 'other'          as const },
            ], p.parentPhase || undefined)
            return { ...ph, source: 'ai' as const, itemStatus: 'ai' as const }
          }))
          return
        } catch { /* fall through to AI re-generate */ }
      }

      // Fallback: no stored phases — re-generate from scope text via AI.
      if (reqScope) {
        ;(async () => {
          const ok = await generatePhases({ scope: reqScope, jobType: reqJobType })
          if (!ok) loadTemplate(reqJobType)
        })()
      } else {
        loadTemplate(reqJobType)
      }
      return
    }

    // New quote — show landing wizard
    setPhases([])
    setStep('landing')
  }, [loading]) // eslint-disable-line react-hooks/exhaustive-deps

  // Update page title based on editing state
  useEffect(() => {
    if (editingId) {
      const quote = quotes.find(q => q.id === editingId)
      setPageTitle(`Editing: ${quote?.ref || 'Quote'}`)
      document.title = `Editing: ${quote?.ref || 'Quote'} - ${PRODUCT_NAME}`
    } else {
      setPageTitle(null)
      document.title = `New Quote - ${PRODUCT_NAME}`
    }
  }, [editingId, quotes, setPageTitle])

  // ── Auto-save when editing an existing saved quote ───────────────────────────
  // Debounced 2s — fires silently on any change to phases, customer data or settings.
  // Does NOT fire for new unsaved quotes, locked quotes, or during initial load.
  useEffect(() => {
    if (!editingId || isLockedQuote || loading) return
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current)
    // A quote that is already with the client (sent, approved or declined) is NOT saved while it is being edited: the client's portal reads the saved quote, so half-typed changes would show there.
    // The edits are kept on this computer (a safety copy) and reach the client when Update Quote is pressed.
    const existingNow = quotes.find(q => q.id === editingId)
    if (existingNow && isQuoteVisibleToClient(existingNow.status)) {
      const values = (): QuoteEditValues => ({ phases, custName, custAddr, custEmail, custPhone, jobType, jobTitle, markup, vatOn, scope, photo: photoEdit, paymentPlan: paymentPlan ?? null })
      if (baselineRef.current.id !== editingId) { baselineRef.current = { id: editingId, sig: unpublishedSignature(values()) }; setUnpublished(false) }
      // A safety copy left from an earlier visit that was never published is offered back, once for each time the quote is opened
      if (draftOfferedFor.current !== editingId) {
        draftOfferedFor.current = editingId
        try {
          const key = unpublishedDraftKey(editingId)
          const draft = parseUnpublishedDraft(localStorage.getItem(key))
          if (draft && shouldOfferUnpublishedDraft(values(), draft)) {
            const when = new Date(draft.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
            const changedSince = existingNow.lastEdited && new Date(existingNow.lastEdited).getTime() > new Date(draft.at).getTime()
            if (confirm('You have changes to this quote from ' + when + ' that were never published to your client.' + (changedSince ? '\n\nThe saved quote has been changed since then, so these would replace those changes.' : '') + '\n\nPut those changes back on screen? (Your client does not see them until you press Update.)')) {
              const v = draftValues(values(), draft)
              setCustName(v.custName); setCustAddr(v.custAddr); setCustEmail(v.custEmail); setCustPhone(v.custPhone)
              setJobType(v.jobType); setJobTitle(v.jobTitle); setMarkup(v.markup); setVatOn(v.vatOn); setScope(v.scope); setPhotoChange(v.photo)
              if (v.paymentPlan !== undefined && paymentPlan !== undefined) setPaymentPlan(v.paymentPlan as PaymentPlan | null)
              setPhases((v.phases as QuotePhase[]).map(p => ({ ...p, id: ++phaseCounter, items: (p.items ?? []).map(i => ({ ...i, id: ++itemCounter })) })))
              if (quoteSource === 'quick') { const misc = (v.phases as QuotePhase[])[0]?.miscItems; if (misc) setQuickItems(misc) }
              return   // the change of state runs this effect again and marks the quote as having unpublished changes
            }
            localStorage.removeItem(key)
          }
        } catch { /* storage unavailable: nothing to offer */ }
      }
      autoSaveTimer.current = setTimeout(() => {
        const differs = unpublishedSignature(values()) !== baselineRef.current.sig
        setUnpublished(differs)
        try {
          const key = unpublishedDraftKey(editingId)
          if (differs) localStorage.setItem(key, serialiseUnpublishedDraft(values()))
          else localStorage.removeItem(key)
        } catch { /* storage full or blocked: the warning below still protects the screen */ }
      }, 800)
      return () => { if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current) }
    }
    setUnpublished(false)
    autoSaveTimer.current = setTimeout(async () => {
      const existing = quotes.find(q => q.id === editingId)
      if (!existing) return
      // Never let a silent, unattended save wipe out phases that are still
      // saved in the database — this exact scenario caused a real quote to
      // lose all its data (QT-1282, Sept 2026). If the local state somehow
      // ends up empty while the DB still has phases, skip this save cycle
      // rather than overwrite good data with a race condition or stale state.
      if (phases.length === 0 && existing.phases.length > 0) {
        console.error('[autosave] refusing to save empty phases over existing data for quote', editingId)
        return
      }
      setAutoSaving(true)
      try {
        const customer = { name: custName, address: custAddr, email: custEmail, phone: custPhone }
        const qData = {
          status: existing.status,
          jobType, title: jobTitle, markup, vatIncluded: vatOn, scope, photo: photoEdit,
          convertedToJob: existing.convertedToJob ?? false,
          lastEdited: new Date().toISOString(),
          customer,
          phases: JSON.parse(JSON.stringify(phases)),
          quoteSource: quoteSource ?? undefined,
          ...(paymentPlan !== undefined ? { paymentPlan } : {}),
        }
        await updateQuote({ ...existing, ...qData })
        setLastSaved(new Date())
        setAutoSaveFailed(false)
      } catch { setAutoSaveFailed(true) }   // shown beside the Saved tick: the quote is NOT saved yet
      finally { setAutoSaving(false) }
    }, 2000)
    return () => { if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phases, custName, custAddr, custEmail, custPhone, jobType, jobTitle, markup, vatOn, scope, photoChange, paymentPlan, editingId])

  // ── Leaving a quote that has edits not yet published to the client ───────────
  // Closing or reloading the tab asks first (the browser's own question), and so does clicking a link to another page of the app. The edits are also kept on this computer
  // (the safety copy above), so even leaving anyway loses nothing: they are offered back the next time the quote is opened.
  useEffect(() => {
    if (!unpublished) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return
      let url: URL
      try { url = new URL(a.href, window.location.href) } catch { return }
      if (url.origin !== window.location.origin) return
      if (url.pathname === window.location.pathname && url.search === window.location.search) return
      if (!confirm('This quote has changes that are NOT published to your client yet.\n\nLeave without pressing Update? (The changes are kept on this computer and offered back when you open the quote again, but your client will not see them.)')) {
        e.preventDefault(); e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => { window.removeEventListener('beforeunload', onBeforeUnload); document.removeEventListener('click', onClick, true) }
  }, [unpublished])

  /** Phases & Tasks rows -> quote phases (one per sub-phase, five typed rows per task, stamped so the quote can save back to Back Office). A sub-phase with no tasks still gets its five empty rows. */
  function phasesFromBORows(defaults: Awaited<ReturnType<typeof fetchAllQuoteDefaults>>): QuotePhase[] {
    const built: QuotePhase[] = []
    for (const row of defaults) {
      const items: Omit<QuoteItem, 'id'>[] = []
      for (const task of (isCalcRow(row) ? [] : row.tasks)) {
        const tg = task.name
        items.push(
          { desc: task.description || task.name, qty: task.default_qty, unit: task.unit, labour: task.labour_cost, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: task.client_description || '', itemType: 'labour'         as const, taskGroup: tg, boTaskId: task.id },
          { desc: '',                              qty: task.default_qty, unit: task.unit, labour: 0, materials: task.materials_cost,   plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'materials'      as const, taskGroup: tg, boTaskId: task.id },
          { desc: '',                              qty: task.default_qty, unit: task.unit, labour: 0, materials: 0, plantHire: task.plant_cost,  subcontractors: 0, other: 0, notes: '', itemType: 'plant'          as const, taskGroup: tg, boTaskId: task.id },
          { desc: '',                              qty: task.default_qty, unit: task.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: task.subcontract_cost, other: 0, notes: '', itemType: 'subcontractors' as const, taskGroup: tg, boTaskId: task.id },
          { desc: '',                              qty: task.default_qty, unit: task.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: task.other_cost, notes: '', itemType: 'other'          as const, taskGroup: tg, boTaskId: task.id },
        )
      }
      if (!items.length) items.push(...defaultTypedItems())   // a sub-phase with no tasks yet still gets its five typed rows
      const ph = makePhase(row.subPhaseName, items, row.phaseName)
      // Use task description (preferred — more human-readable) then name as fallback
      const taskNames = Array.from(new Set(
        (isCalcRow(row) ? [] : row.tasks).map(t => (t.description?.trim() || t.client_description?.trim() || t.name)?.trim()).filter(Boolean)
      ))
      built.push({ ...ph, source: 'manual', itemStatus: 'bo-default', boSubPhaseId: row.subPhaseId, taskName: taskNames.join(' · ') || undefined })
    }
    return built
  }

  // ── Load from Back Office (primary path for manual quotes) ───────────────────
  // Fetches live bo_phases → bo_sub_phases → bo_tasks for the selected job type
  // and builds QuotePhase[] with itemStatus:'bo-default' and boTaskId stamped.
  // Falls back to loadTemplate() if no BO data exists.
  async function loadFromBackOffice(type: string) {
    setLoadingBO(true)
    try {
      const sb = createClient()
      const { data: { user } } = await sb.auth.getUser()
      if (!user) { loadTemplateStamped(type); return }

      const defaults = await fetchQuoteDefaults(sb, user.id, type)
      if (!defaults.length) {
        console.warn('[loadFromBackOffice] No BO defaults found for', type, '— falling back to template')
        loadTemplateStamped(type)
        return
      }

      const built = phasesFromBORows(defaults)
      console.log('[loadFromBackOffice] Loaded', built.length, 'sub-phases from Back Office for', type)
      setPhases(built)
    } catch (err) {
      console.error('[loadFromBackOffice] Error:', err)
      loadTemplateStamped(type)
    } finally {
      setLoadingBO(false)
    }
  }

  async function openLibrary() {
    setShowLibrary(true)
    if (libraryData.length) return  // already loaded
    setLibraryLoading(true)
    try {
      const sb = createClient()
      const { data: { user } } = await sb.auth.getUser()
      if (!user) return
      const data = await fetchAllQuoteDefaults(sb, user.id)
      setLibraryData(withoutReplacedRows(data))   // an old price list that a calculator now prices is not offered
    } finally {
      setLibraryLoading(false)
    }
  }

  /** The escape hatch inside the library modal — a genuinely custom one-off phase that
   * isn't in Back Office at all, rather than a separate top-level "+ Add Phase" button. */
  function addBlankPhase() {
    const newPhase: QuotePhase = {
      id: ++phaseCounter, phase: 'New Sub-Phase', parentPhase: 'New Phase',
      items: [], estimatorItems: [], useEstimator: false,
    }
    setPhases(prev => [...prev, newPhase])
    setShowLibrary(false)
  }

  function addFromLibrary(selectedSubPhaseIds: string[]) {
    const toAdd = libraryData.filter(row => selectedSubPhaseIds.includes(row.subPhaseId))
    const newPhases: QuotePhase[] = toAdd.map(row => {
      const items: Omit<QuoteItem, 'id'>[] = []
      for (const task of (isCalcRow(row) ? [] : row.tasks)) {
        const tg = task.name
        items.push(
          { desc: task.description || task.name, qty: task.default_qty, unit: task.unit, labour: task.labour_cost, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: task.client_description || '', itemType: 'labour'         as const, taskGroup: tg, boTaskId: task.id },
          { desc: '',                              qty: task.default_qty, unit: task.unit, labour: 0, materials: task.materials_cost,   plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'materials'      as const, taskGroup: tg, boTaskId: task.id },
          { desc: '',                              qty: task.default_qty, unit: task.unit, labour: 0, materials: 0, plantHire: task.plant_cost,  subcontractors: 0, other: 0, notes: '', itemType: 'plant'          as const, taskGroup: tg, boTaskId: task.id },
          { desc: '',                              qty: task.default_qty, unit: task.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: task.subcontract_cost, other: 0, notes: '', itemType: 'subcontractors' as const, taskGroup: tg, boTaskId: task.id },
          { desc: '',                              qty: task.default_qty, unit: task.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: task.other_cost, notes: '', itemType: 'other'          as const, taskGroup: tg, boTaskId: task.id },
        )
      }
      if (!items.length) {
        items.push(
          { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'labour'         as const },
          { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'materials'      as const },
          { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'plant'          as const },
          { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'subcontractors' as const },
          { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'other'          as const },
        )
      }
      const ph = makePhase(row.subPhaseName, items, row.phaseName)
      return { ...ph, source: 'manual' as const, itemStatus: 'bo-default' as const, boSubPhaseId: row.subPhaseId }
    })
    setPhases(prev => [...prev, ...newPhases])
    setShowLibrary(false)
  }

  /** A template from Back Office > Job Templates ("My templates"): its sub-phases, in Phases & Tasks order, with the prices from Phases & Tasks. */
  async function loadFromTemplate(templateId: string, baseType: string) {
    setLoadingBO(true)
    try {
      const sb = createClient()
      const { data: { user } } = await sb.auth.getUser()
      if (!user) { loadTemplateStamped(baseType); return }
      const [{ templates }, all] = await Promise.all([fetchQuoteTemplates(sb), fetchAllQuoteDefaults(sb, user.id)])
      const tpl = templates.find(t => t.id === templateId)
      if (!tpl) { alert('That template could not be found, so the standard ' + baseType + ' phases were loaded instead.'); await loadFromBackOffice(baseType); return }
      const picked = pickTemplateRows(all, tpl.subPhaseIds)
      const rows = swapForCalculators(picked.rows, all), missingIds = picked.missingIds   // an old price list in a template loads as its calculator
      if (!tpl.subPhaseIds.length) {
        // a template nobody has filled in yet (a standard job type to start with): quote it the way that job type has always been quoted
        if (baseType === 'Other') setPhases([]); else await loadFromBackOffice(baseType)
        return
      }
      if (!rows.length) { alert('None of the sub-phases in the template "' + tpl.name + '" exist in Phases & Tasks any more. Update it in Back Office > Job Templates.'); setPhases([]); return }
      setPhases(phasesFromBORows(rows))
      if (missingIds.length) console.warn('[loadFromTemplate]', missingIds.length, 'sub-phase(s) in the template no longer exist in Phases & Tasks')
    } catch (err) {
      console.error('[loadFromTemplate] Error:', err)
      loadTemplateStamped(baseType)
    } finally {
      setLoadingBO(false)
    }
  }

  /** Fallback: load hardcoded template but stamp itemStatus:'manual' so badges always show */
  function loadTemplateStamped(type: string) {
    const tpl = getTemplate(type)
    setPhases(tpl.map(p => {
      const estimatorItems = p.estimatorItems?.map(itemFromTemplate) ?? []
      let typedItems: Omit<QuoteItem, 'id'>[] = p.items
      if (estimatorItems.length > 0) {
        const agg = estimatorAggregates(estimatorItems, [])
        typedItems = p.items.map(qi => {
          if (qi.itemType === 'labour')         return { ...qi, labour:         agg.labour }
          if (qi.itemType === 'materials')      return { ...qi, materials:      agg.materials }
          if (qi.itemType === 'plant')          return { ...qi, plantHire:      agg.plant }
          if (qi.itemType === 'subcontractors') return { ...qi, subcontractors: agg.subcontractors }
          if (qi.itemType === 'other')          return { ...qi, other:          agg.other }
          return qi
        })
      }
      const ph = makePhase(p.phase, typedItems, p.parentPhase || undefined, estimatorItems)
      return { ...ph, source: 'manual' as const, itemStatus: 'manual' as const }
    }))
    setLoadingBO(false)
  }

  // ── Save a sub-phase's costs back to BO default tasks ────────────────────────
  async function handleSaveToBO(phase: QuotePhase) {
    const sb = createClient()
    const { data: { user } } = await sb.auth.getUser()
    if (!user) return

    // Group items by boTaskId and upsert each
    const byTaskId = new Map<string, QuoteItem[]>()
    for (const item of phase.items) {
      if (!item.boTaskId) continue
      const arr = byTaskId.get(item.boTaskId) ?? []
      arr.push(item)
      byTaskId.set(item.boTaskId, arr)
    }

    for (const [taskId, items] of byTaskId.entries()) {
      const labour        = items.find(i => i.itemType === 'labour')?.labour ?? 0
      const materials     = items.find(i => i.itemType === 'materials')?.materials ?? 0
      const plant         = items.find(i => i.itemType === 'plant')?.plantHire ?? 0
      const subcontract   = items.find(i => i.itemType === 'subcontractors')?.subcontractors ?? 0
      const other         = items.find(i => i.itemType === 'other')?.other ?? 0
      const firstItem     = items[0]
      await upsertTask(sb, {
        id:               taskId,
        user_id:          user.id,
        labour_cost:      labour,
        materials_cost:   materials,
        plant_cost:       plant,
        subcontract_cost: subcontract,
        other_cost:       other,
        default_qty:      firstItem.qty,
        unit:             firstItem.unit,
      })
    }
    // Mark the phase as bo-default again since it now matches BO
    setPhases(prev => prev.map(p => p.id === phase.id ? { ...p, itemStatus: 'bo-default' as const } : p))
    alert('Saved back to Back Office defaults.')
  }

  function loadTemplate(type: string) {
    const tpl = getTemplate(type)
    setPhases(tpl.map(p => {
      const estimatorItems = p.estimatorItems?.map(itemFromTemplate) ?? []

      // Synchronously sync typed QuoteItems from current estimator aggregates.
      // This ensures stale hardcoded template amounts (e.g. labour=£800) are
      // replaced by the actual estimator values immediately — including £0
      // when Back Office defaults have been zeroed. Zero is a valid cost value.
      let typedItems: Omit<QuoteItem, 'id'>[] = p.items
      if (estimatorItems.length > 0) {
        const agg = estimatorAggregates(estimatorItems, [])
        typedItems = p.items.map(qi => {
          if (qi.itemType === 'labour')         return { ...qi, labour:         agg.labour }
          if (qi.itemType === 'materials')      return { ...qi, materials:      agg.materials }
          if (qi.itemType === 'plant')          return { ...qi, plantHire:      agg.plant }
          if (qi.itemType === 'subcontractors') return { ...qi, subcontractors: agg.subcontractors }
          if (qi.itemType === 'other')          return { ...qi, other:          agg.other }
          return qi
        })
      }

      return makePhase(p.phase, typedItems, p.parentPhase || undefined, estimatorItems)
    }))
  }

  function toTypedItems(items: QuoteItem[]): Omit<QuoteItem, 'id'>[] {
    if (items.length > 0 && items.every(i => !i.itemType)) {
      // Legacy: aggregate old-format items into 5 typed rows
      const l = items.reduce((s, i) => s + (Number(i.labour) || 0), 0)
      const m = items.reduce((s, i) => s + (Number(i.materials) || 0), 0)
      const p = items.reduce((s, i) => s + (Number(i.plantHire) || 0), 0)
      return [
        { desc: '', qty: 1, unit: 'Item', labour: l, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'labour' as const },
        { desc: '', qty: 1, unit: 'Item', labour: 0, materials: m, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'materials' as const },
        { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: p, subcontractors: 0, other: 0, notes: '', itemType: 'plant' as const },
        { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'subcontractors' as const },
        { desc: '', qty: 1, unit: 'Item', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'other' as const },
      ]
    }
    return items
  }

  function loadQuoteForEdit(q: Quote) {
    setCustName(q.customer.name || '')
    setCustAddr(q.customer.address || '')
    setCustEmail(q.customer.email || '')
    setCustPhone(q.customer.phone || '')
    setJobType(q.jobType || 'Rear Extension')
    setJobTitle(q.title || '')
    setMarkup(q.markup || 15)
    setVatOn(q.vatIncluded !== false)
    setScope(q.scope || '')
    setScopeNotes(q.scopeNotes)
    setPaymentPlan(q.paymentPlan)
    setPhotoChange(undefined)
    // Detect Quick Quotes by structure when quoteSource wasn't persisted (legacy saves)
    const isQuickByStructure =
      q.phases.length === 1 &&
      q.phases[0]?.parentPhase === 'Project Works' &&
      q.phases[0]?.phase === 'Lump Sum'
    const resolvedSource = q.quoteSource ?? (isQuickByStructure ? 'quick' : 'manual')
    setQuoteSource(resolvedSource)
    // Quick Quote: load its items — the current miscItems-based shape directly, or
    // synthesize one item from a legacy single-"other"-row save (cost may be split
    // across labour/materials/other in very old legacy saves, so sum every type)
    if (resolvedSource === 'quick' && q.phases.length > 0) {
      const lump = q.phases[0]
      if (lump.miscItems && lump.miscItems.length > 0) {
        setQuickItems(lump.miscItems)
      } else {
        const costVal = lump.items.reduce((sum: number, i: QuoteItem) =>
          sum + (i.labour || 0) + (i.materials || 0) + (i.plantHire || 0) + (i.subcontractors || 0) + (i.other || 0), 0)
        const sellVal = calcPhaseSell(lump, q.markup || 0)
        const legacyDesc = lump.items.find(i => i.itemType === 'other')?.desc || ''
        // A legacy discount save stores the (negative) sell directly as cost with
        // markup 0 — costVal is 0 in that case, so fall back to sellVal as the cost.
        setQuickItems(costVal > 0 || sellVal !== 0
          ? [{ id: uid(), desc: legacyDesc, cost: costVal > 0 ? costVal : sellVal,
               markupPct: costVal > 0 ? ((sellVal / costVal) - 1) * 100 : 0 }]
          : [])
      }
    }
    const loadedPhases: QuotePhase[] = JSON.parse(JSON.stringify(q.phases)).map((p: QuotePhase) => ({
      ...p, id: ++phaseCounter,
      items: toTypedItems(p.items).map((i: Omit<QuoteItem,'id'>) => ({ ...i, id: ++itemCounter })),
    }))
    setPhases(loadedPhases)
    // What the quote looked like when it was opened: for a quote the client can already see, anything different on screen is an edit that is not published yet
    baselineRef.current = { id: q.id, sig: unpublishedSignature({
      phases: loadedPhases, custName: q.customer.name || '', custAddr: q.customer.address || '', custEmail: q.customer.email || '', custPhone: q.customer.phone || '',
      jobType: q.jobType || 'Rear Extension', jobTitle: q.title || '', markup: q.markup || 15, vatOn: q.vatIncluded !== false, scope: q.scope || '', photo: undefined, paymentPlan: q.paymentPlan ?? null,
    }) }
    setEditingId(q.id)
    setIsLockedQuote(q.status === 'accepted')
  }

  // ── Quick Quote items update ──────────────────────────────────────────────
  function onQuickItemsChange(next: QuoteMiscItem[]) {
    setQuickItems(next)
    setPhases(prev => prev.map((p, idx) => idx === 0 ? { ...p, items: [], miscItems: next } : p))
  }

  function onJobTypeChange(type: string) {
    setJobType(type)
    if (phases.length && !confirm('Load the ' + type + ' template? This replaces current lines.')) return
    loadTemplate(type)
  }

  // ── Landing wizard selection ───────────────────────────────────────────────
  function handleLandingSelect(mode: QuoteCreationMode, selectedJobType?: string, templateId?: string) {
    setQuoteSource(mode)
    if (mode === 'ai') {
      // Go to the dedicated AI Scope screen first
      setStep('ai-scope')
    } else if (mode === 'manual' && selectedJobType) {
      setJobType(selectedJobType)
      setStep('workspace')
      if (templateId) {
        loadFromTemplate(templateId, selectedJobType)   // one of "My templates"
      } else if (selectedJobType === 'Other') {
        // "Other" starts blank — user builds from scratch
        setPhases([])
      } else {
        loadFromBackOffice(selectedJobType)  // async — BO defaults first, template fallback
      }
    } else if (mode === 'takeoff') {
      // Navigate to the Takeoff tool — user draws plans there, then
      // clicks "Send to Quote" which stores data in sessionStorage and
      // redirects back here with the takeoff data pre-loaded.
      router.push('/takeoff')
    } else {
      setStep('workspace')
    }
  }

  // Called from AIScopeWorkspace when user clicks "Export to Quote"
  // scopeText is passed directly to avoid relying on React state having committed yet
  async function handleBuildFromScope(scopeText?: string) {
    const ok = await generatePhases(scopeText ? { scope: scopeText } : undefined)
    // Only transition to workspace if phases were actually generated
    if (ok) setStep('workspace')
  }

  // Save as draft
  async function handleSaveDraft() {
    if (!custName && !confirm('No customer name — save draft anyway?')) return
    setSaving(true)
    try {
      const customer = { name: custName, address: custAddr, email: custEmail, phone: custPhone }
      const qData = { status: 'draft' as const, jobType, title: jobTitle, markup, vatIncluded: vatOn, scope, photo: photoEdit, convertedToJob: false, lastEdited: '', customer, phases: JSON.parse(JSON.stringify(phases)), quoteSource: quoteSource ?? undefined, ...(editingId && paymentPlan !== undefined ? { paymentPlan } : {}) }
      if (editingId) {
        const existing = quotes.find(q => q.id === editingId)!
        if (!phases.length && existing.phases.length > 0) {
          alert('This quote currently has no lines — refusing to overwrite the saved version, which still has data. Reload the page before continuing.')
          return
        }
        if (draftWouldHideFromClient(existing.status) && !confirm('This quote has already been sent to your client, so they can see it in their portal.\n\nSaving it as a draft takes it out of their portal until you send it again. Save as a draft anyway?\n\n(To keep it visible to them, use Update Quote instead.)')) return
        try { await updateQuote({ ...existing, ...qData }) }
        catch (e) {
          if (e instanceof QuoteGoneError && confirm(quoteSaveMessage(e) + '\n\nSave what is on screen as a NEW draft quote instead?')) {
            const newQuote = await addQuote({ ...qData, photo: photo ?? '' })
            setEditingId(newQuote.id)
            alert('Saved as a new draft — ref: ' + newQuote.ref)
          } else if (!(e instanceof QuoteGoneError)) alert(quoteSaveMessage(e))
          return
        }
        clearUnpublished(editingId)   // saved as a draft: it is no longer visible to the client, so nothing is waiting to be published
        alert('Draft updated.')
      } else {
        const newQuote = await addQuote({ ...qData, photo: photo ?? '' })
        await upsertClientFromQuote(customer, newQuote.id)
        if (attachments.length) await reassignQuoteDocuments(createClient(), attachments.map(a => a.id), newQuote.id)
        await reassignDraftDocuments(createClient(), draftKey, newQuote.id)
        if (leadIdRef.current) await linkLeadToQuote(createClient(), leadIdRef.current, newQuote.id)
        else await linkOpenLeadForCustomer(createClient(), customer, newQuote.id)
        leadIdRef.current = null
        alert('Saved as draft — ref: ' + newQuote.ref)
      }
    } finally {
      setSaving(false)
    }
  }

  // AI generate phases from scope.
  // opts can override scope/jobType/address when called before React state has committed
  // (e.g. straight from the initialization useEffect when coming from a quote request).
  // Builds phases from a written scope by selecting real tasks from the contractor's
  // Back Office library (falling back to static UK-standard defaults only when no
  // Back Office data exists for that job type) — the AI never invents prices itself.
  // Shares its response-mapping logic with handleBuildEstimate() below so both
  // "Build Estimate" entry points behave identically.
  async function generatePhases(opts?: { scope?: string; jobType?: string }): Promise<boolean> {
    const effectiveScope   = opts?.scope   ?? scope
    const effectiveJobType = opts?.jobType ?? jobType
    if (!effectiveScope.trim()) { alert('Write a scope of works first — then click Generate Phases.'); return false }
    if (phases.length) {
      if (!confirm('Replace current phases with AI-generated ones? (Your current version will be saved first.)')) return false
      if (editingId) await backupQuoteBeforeReplace(editingId)
    }
    setGeneratingPhases(true)
    try {
      const res = await fetch('/api/scope-to-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: effectiveScope, jobType: effectiveJobType }),
      })
      const data = await res.json()
      if (data.error) { alert('Could not generate phases: ' + data.error); return false }
      if (!Array.isArray(data.phases)) { alert('Unexpected response from AI.'); return false }

      const headless = await priceFloorRoofPhases(data.phases as ScopeToQuotePhase[], boSubPhases, labourTrades)
      const built = buildPhasesFromScopeToQuote(data.phases as ScopeToQuotePhase[], data.taskRates ?? {}, boSubPhases, labourTrades, headless)
      setPhases(built)
      setEstimateUsedDB(!!data.usingDB)
      return true   // phases were set — safe to transition
    } catch {
      alert('Failed to generate phases — check your connection.')
      return false
    } finally {
      setGeneratingPhases(false)
    }
  }

  // ── Fetch Back Office task rates grouped by phase name ─────────────────────
  async function fetchBOTakeoffRates(): Promise<Record<string, Array<{
    name: string; unit: string;
    labour: number; materials: number; plant: number; sub: number; other: number; markup: number;
  }>>> {
    const sb = createClient()
    const { data: { user } } = await sb.auth.getUser()
    if (!user) return {}

    const [{ data: phases }, { data: subPhases }, { data: tasks }] = await Promise.all([
      sb.from('bo_phases').select('id, name').eq('user_id', user.id).eq('active', true),
      sb.from('bo_sub_phases').select('id, name, phase_id').eq('user_id', user.id).eq('active', true),
      sb.from('bo_tasks').select('name, unit, labour_cost, materials_cost, plant_cost, subcontract_cost, other_cost, markup_pct, phase_id, sub_phase_id')
        .eq('user_id', user.id).eq('active', true).eq('from_takeoff', true),
    ])

    if (!tasks || tasks.length === 0) return {}

    const phaseById = Object.fromEntries((phases ?? []).map(p => [p.id, p.name]))
    const subPhaseToPhase = Object.fromEntries((subPhases ?? []).map(sp => [sp.id, sp.phase_id]))

    const result: Record<string, Array<{ name: string; unit: string; labour: number; materials: number; plant: number; sub: number; other: number; markup: number }>> = {}

    for (const t of tasks) {
      // Resolve the top-level phase name (go through sub-phase if needed)
      const phaseId = t.sub_phase_id ? (subPhaseToPhase[t.sub_phase_id] ?? t.phase_id) : t.phase_id
      const phaseName = phaseId ? phaseById[phaseId] : null
      if (!phaseName) continue

      if (!result[phaseName]) result[phaseName] = []
      result[phaseName].push({
        name: t.name,
        unit: t.unit,
        labour: t.labour_cost,
        materials: t.materials_cost,
        plant: t.plant_cost,
        sub: t.subcontract_cost,
        other: t.other_cost,
        markup: t.markup_pct,
      })
    }
    return result
  }

  // ── Save estimator item rates back to Back Office ─────────────────────────
  async function savePhaseRatesToBO(phase: QuotePhase) {
    const items = phase.estimatorItems ?? []
    if (items.length === 0) {
      alert('No estimator items in this phase — rates are set using the Estimator panel.')
      return
    }
    const sb = createClient()
    const { data: { user } } = await sb.auth.getUser()
    if (!user) { alert('Not logged in.'); return }

    const taskNames = items.map(i => i.name)

    // Fetch all matching tasks in one query
    const { data: existing } = await sb
      .from('bo_tasks')
      .select('id, name')
      .eq('user_id', user.id)
      .in('name', taskNames)

    const existingByName = Object.fromEntries((existing ?? []).map(t => [t.name, t.id]))

    let updated = 0
    let created = 0
    const toCreate: object[] = []

    for (const item of items) {
      const taskId = existingByName[item.name]
      if (taskId) {
        await sb.from('bo_tasks').update({
          labour_cost: item.labourRate,
          materials_cost: item.materialsRate,
          plant_cost: item.plantRate,
          subcontract_cost: item.subRate,
          other_cost: item.otherRate,
          unit: item.unit,
        }).eq('id', taskId)
        updated++
      } else {
        // Create new task — resolve phase_id by matching phase name
        const { data: boPhase } = await sb
          .from('bo_phases')
          .select('id')
          .eq('user_id', user.id)
          .ilike('name', phase.phase)
          .single()

        toCreate.push({
          user_id: user.id,
          name: item.name,
          description: item.description ?? '',
          unit: item.unit,
          labour_cost: item.labourRate,
          materials_cost: item.materialsRate,
          plant_cost: item.plantRate,
          subcontract_cost: item.subRate,
          other_cost: item.otherRate,
          markup_pct: 0,
          from_takeoff: true,
          from_ai: true,
          phase_id: boPhase?.id ?? null,
          display_order: 999,
        })
        created++
      }
    }

    if (toCreate.length > 0) {
      await sb.from('bo_tasks').insert(toCreate)
    }

    const parts = []
    if (updated > 0) parts.push(`${updated} task${updated !== 1 ? 's' : ''} updated`)
    if (created > 0) parts.push(`${created} new task${created !== 1 ? 's' : ''} added`)
    alert(`✓ Back Office updated — ${parts.join(', ')}.`)
  }

  // ── Import from Take-off tool ─────────────────────────────────────────────
  // ── Core take-off processing (shared by file import + direct send) ──────────
  async function applyTakeoffData(data: {
    version:      number
    items:        TakeoffItem[]
    address?:     string
    jobType?:     string
    client?:      { name?: string; email?: string; phone?: string; addressLine1?: string; town?: string; postcode?: string }
    siteAddress?: string
    projectName?: string
    takeoffRef?:  string
  }, opts?: { into?: Quote }) {
    // Fetch Back Office task rates (from_takeoff=true tasks, grouped by phase)
    const boRates = await fetchBOTakeoffRates()
    const hasBORates = Object.keys(boRates).length > 0

    try {
        if (data.version !== 1 || !Array.isArray(data.items)) {
          alert('Not a valid take-off file. Export a take-off from the Take-off tool first.')
          return
        }

        if (!opts?.into && phases.length && !confirm('Import take-off? This will replace your current phases.')) return

        const newPhases: QuotePhase[] = []
        // every sub-phase made from a take-off item carries that item's id, so a second send into the same quote refreshes it in place
        let tagStart = 0
        let tagItem: TakeoffItem | null = null
        // (and, on a take-off with two or more levels, the level the item was drawn on: the name ends with it, "External Cavity Wall – First floor")
        const tagPending = () => { if (tagItem) { const lvl = (tagItem.levelName || '').trim(); for (let k = tagStart; k < newPhases.length; k++) newPhases[k] = { ...newPhases[k], takeoffItemId: tagItem.id, ...(lvl ? { phase: newPhases[k].phase + levelSuffix(lvl), takeoffLevel: lvl } : {}) } } }

        for (const item of data.items as TakeoffItem[]) {
          tagPending(); tagStart = newPhases.length; tagItem = item
          // Use the original takeoff phase name as the parent so the hierarchy is clear
          // (e.g. "External Walls" not "Phase 3 – Structural Shell")
          const parentPhase = item.phase
          // sub-phase name = the take-off phase name (matches back-office template)
          const subPhaseName = item.phase

          // Build notes string; for wall items include opening deductions
          const openingsSummary = item.openings && item.openings.length > 0
            ? `Openings: ${item.openings.map(o => `${WALL_OPENING_LABELS[o.type as keyof typeof WALL_OPENING_LABELS] ?? o.type} ${o.width.toFixed(2)}×${o.height.toFixed(2)}m`).join(', ')} (−${item.openings.reduce((s, o) => s + o.width * o.height, 0).toFixed(2)}m² deducted)`
            : ''
          const wallAreaSummary = item.phase === 'External Walls' && item.wallHeight != null
            ? `Gross ${(item.area ?? 0).toFixed(2)}m² → net ${item.qty.toFixed(2)}m² | H=${item.wallHeight.toFixed(2)}m`
            : ''

          const notes = [
            item.name,  // drawing label as a note so it's not lost
            wallAreaSummary,
            openingsSummary,
            item.buildingRegsNotes ? `Bldg Regs: ${item.buildingRegsNotes}` : '',
            item.notes ?? '',
          ].filter(Boolean).join(' | ')

          if (item.assemblyResult) {
            // ── Assembly-calculator item (e.g. Timber Stud Partitions traced in Take-off) ──
            // Already computed and saved by the embedded calculator in Take-off's
            // properties panel — build the phase straight from its costed lines, same
            // conversion as applyAssemblyCalculation() in QuoteWorkspace.tsx. taskSubphaseId
            // here is already a real bo_sub_phases id (Take-off's picker is live now), so no
            // name lookup is needed the way scope-to-quote/From Library/the generic take-off
            // branch below need one.
            const asmResult = item.assemblyResult
            // The calculator's profit line is not a cost: it becomes this sub-phase's margin (markupPct)
            const assemblyItems: Omit<QuoteItem, 'id'>[] = assemblyLinesToItems(asmResult.lines)
            const asmMargin = profitPctOf(asmResult.lines)
            const ph = makePhase(item.subPhase || asmResult.name || item.phase, assemblyItems, parentPhase)
            newPhases.push({
              ...ph,
              source: 'manual', itemStatus: 'bo-default',
              ...(asmMargin !== undefined && { markupPct: asmMargin }),
              ...(asmResult.vaultedCeiling && { vaultedCeiling: true }),
              taskName: asmResult.description,
              ...(asmResult.detail?.trim() && { scopeDetail: asmResult.detail }),
              assemblyLines: asmResult.lines,
              // what was typed into the calculator comes too, so the quote opens it as it was left (rooms, fittings, pipes, rates)
              ...(item.assemblyCalcState && { calcState: item.assemblyCalcState }),
              ...(item.electricsState ? { electricsState: item.electricsState as QuotePhase['electricsState'] } : {}),
              ...(item.taskSubphaseId && { boSubPhaseId: item.taskSubphaseId }),
              ...(asmResult.location.trim() && { roomLabel: asmResult.location.trim() }),
            })
            continue
          }

          // the combined Windows and Doors item with no price of its own only stores the openings on the plan (an exported take-off carries it): it is not a line
          if (item.wdSummary && !item.assemblyResult) continue

          if (item.unpricedCalc) {
            // ── A calculator item that was never priced in Take-off ──
            // It was drawn as (say) the default cavity wall and then switched to a calculator, so it still carries the cavity wall Build-up Type.
            // Pricing that would put a cavity wall in the quote for what is drawn as something else (a single skin garage wall), so make the line for
            // the calculator it IS: named for it, linked to it, opening at the drawn size, with no price until the calculator is Saved & Priced.
            const isWall = item.phase === 'External Walls'
            const lengthMm = item.length && item.length > 0 ? Math.round(item.length * 1000) : undefined
            const heightMm = isWall && item.wallHeight && item.wallHeight > 0 ? Math.round(item.wallHeight * 1000) : undefined
            const sizeNote = [lengthMm ? `${(lengthMm / 1000).toFixed(2)} m long` : '', heightMm ? `${(heightMm / 1000).toFixed(2)} m high` : ''].filter(Boolean).join(', ')
            const ph = makePhase(item.unpricedCalc.name, defaultTypedItems(), parentPhase)
            newPhases.push({
              ...ph,
              source: 'manual', itemStatus: 'bo-default',
              needsReview: true,
              ...(item.taskSubphaseId && { boSubPhaseId: item.taskSubphaseId }),
              ...(item.assemblyCalcState && { calcState: item.assemblyCalcState }),
              ...(isWall && lengthMm && !item.assemblyCalcState ? { assemblySize: { lengthMm, ...(heightMm ? { heightMm } : {}) } } : {}),
              reviewNote: `Drawn in Take-off as ${item.unpricedCalc.name}${sizeNote ? ` (${sizeNote})` : ''}, but its calculator was not priced there. Open the calculator on this line and Save & Price it.`,
            })
            continue
          }

          if (item.floorMakeupId) {
            // ── Build-up item: one sub-phase per build-up type, layers as rows ──
            // DB wall types take precedence (Back Office master); ALL_MAKEUPS is the static fallback
            const makeup = dbWallTypes.find(m => m.id === item.floorMakeupId) ?? ALL_MAKEUPS.find(m => m.id === item.floorMakeupId)
            if (makeup) {
              // For wall items: area = gross, qty = net (after openings); use net for layers
              const grossArea  = item.area ?? item.qty ?? 0
              const area       = item.phase === 'External Walls' ? item.qty : grossArea
              const perimeter  = item.phase === 'External Walls'
                ? (item.length ?? item.perimeter ?? 0)   // wall run for DPC/perimeter layers
                : (item.perimeter ?? 0)
              const toggles    = item.floorLayerToggles    ?? {}
              const thicknesses = item.floorLayerThicknesses ?? {}

              // Build one row per enabled layer — categorised by layer.category
              const layerRows: Omit<QuoteItem, 'id'>[] = []
              for (const layer of makeup.layers) {
                const enabled = toggles[layer.id] ?? layer.defaultEnabled
                if (!enabled) continue
                const thkOverride = thicknesses[layer.id]
                const { qty, unit } = calcLayerQty(layer, area, perimeter, thkOverride)
                const desc = `${layer.name} — ${qty} ${unit}`
                // Use layerCosts from the Construction Layer Editor if available
                const lc = (item.layerCosts ?? {})[layer.id] as LayerCostRecord | undefined
                const lcLabour    = lc ? lc.labourItems.reduce((s, x) => s + x.total, 0)    : 0
                const lcMaterials = lc ? lc.materialItems.reduce((s, x) => s + x.total, 0)  : 0
                const lcPlant     = lc ? lc.plantItems.reduce((s, x) => s + x.total, 0)     : 0
                const lcSub       = lc ? lc.subItems.reduce((s, x) => s + x.total, 0)       : 0
                const lcOther     = lc ? lc.otherItems.reduce((s, x) => s + x.total, 0)     : 0

                layerRows.push({
                  desc,
                  qty,
                  unit,
                  labour:         lcLabour,
                  materials:      lcMaterials,
                  plantHire:      lcPlant,
                  subcontractors: lcSub,
                  other:          lcOther,
                  notes:          layerRows.length === 0 ? notes : layer.description,
                  itemType:       (layer.category === 'plant' ? 'plant'
                                : layer.category === 'other'  ? 'other'
                                : layer.category === 'labour' ? 'labour'
                                : 'materials') as QuoteItem['itemType'],
                  taskGroup: layer.name,
                })
              }

              if (layerRows.length > 0) {
                // Sub-phase name = just the build-up type (no phase prefix)
                const meta: TakeoffPhaseMeta = {
                  importedFrom: 'takeoff',
                  phaseName:    item.phase,
                  buildupType:  makeup.name,
                  roomName:     item.roomName,
                  drawingLabel: item.name,
                  measurements: {
                    length: item.length, area: item.area ?? (item.phase === 'External Walls' ? undefined : area),
                    volume: item.volume, qty: item.qty, unit: item.unit,
                    height: item.wallHeight,
                  },
                }
                const p = makePhase(makeup.name, layerRows, parentPhase, undefined, meta)
                newPhases.push({ ...p, source: 'takeoff' })
              }
              continue
            }
          }

          // ── Demolition item: pre-fill costs from takeoff ──
          if (item.demoSubphaseId && item.demoTaskId) {
            const demoSub = DEFAULT_DEMO_SUBPHASES.find(s => s.id === item.demoSubphaseId)
            const demoTask = demoSub?.tasks.find(t => t.id === item.demoTaskId)
            const markupPct = item.demoMarkupPct ?? demoSub?.markupPct ?? 20
            const labour    = item.demoLabour        ?? 0
            const materials = item.demoMaterials     ?? 0
            const plant     = item.demoPlant         ?? 0
            const waste     = item.demoWaste         ?? 0
            const subCost   = item.demoSubcontractor ?? 0
            const other     = item.demoOther         ?? 0
            const selling   = calcDemoSellingPrice(labour, materials, plant, waste, subCost, other, markupPct)
            const unitLabel = DEMO_UNIT_LABELS[item.unit as DemoUnit] ?? item.unit
            const taskDesc  = item.spec || demoTask?.clientDescription || item.name
            const refStr    = item.drawingRef ? ` [${item.drawingRef}]` : ''
            const demoPhaseName = demoSub?.name ?? item.subPhase ?? 'Demolition'

            // Build meta for this takeoff item
            const demoMeta: TakeoffPhaseMeta = {
              importedFrom: 'takeoff', phaseName: item.phase, taskType: demoPhaseName,
              roomName: item.roomName, drawingLabel: item.name,
              measurements: { qty: item.qty, unit: item.unit, length: item.length, area: item.area },
            }
            newPhases.push(makePhase(
              demoPhaseName,
              [
                { desc: `${item.qty} ${unitLabel} — ${taskDesc}${refStr}`, qty: item.qty, unit: item.unit, labour, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes, itemType: 'labour' },
                { desc: '', qty: item.qty, unit: item.unit, labour: 0, materials, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'materials' },
                { desc: '', qty: item.qty, unit: item.unit, labour: 0, materials: 0, plantHire: plant, subcontractors: 0, other: 0, notes: `Plant inc.`, itemType: 'plant' },
                { desc: '', qty: item.qty, unit: item.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: subCost, other: 0, notes: '', itemType: 'subcontractors' },
                { desc: '', qty: item.qty, unit: item.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: waste + other, notes: `Waste £${waste.toFixed(0)} | Other £${other.toFixed(0)} | Markup ${markupPct}% → sell £${selling.toFixed(2)}`, itemType: 'other' },
              ],
              parentPhase, undefined, demoMeta,
            ))
            continue
          }

          // ── Generic phase task item: pre-fill costs from takeoff ──
          if (item.taskSubphaseId && item.taskId) {
            const phaseSub  = ALL_PHASE_SUBPHASES.find(s => s.id === item.taskSubphaseId)
            const phaseTask = phaseSub?.tasks.find(t => t.id === item.taskId)
            const markupPct = item.taskMarkupPct ?? phaseSub?.markupPct ?? 20
            const labour    = item.taskLabour        ?? 0
            const materials = item.taskMaterials     ?? 0
            const plant     = item.taskPlant         ?? 0
            const subCost   = item.taskSubcontractor ?? 0
            const other     = item.taskOther         ?? 0
            const selling   = calcPhaseTaskSellingPrice(labour, materials, plant, subCost, other, markupPct)
            const taskDesc  = item.spec || phaseTask?.notes || item.name
            const refStr    = item.drawingRef ? ` [${item.drawingRef}]` : ''
            const taskSubName = phaseSub?.name ?? item.subPhase ?? item.phase
            const taskMeta: TakeoffPhaseMeta = {
              importedFrom: 'takeoff', phaseName: item.phase, taskType: taskSubName,
              roomName: item.roomName, drawingLabel: item.name,
              measurements: { qty: item.qty, unit: item.unit, length: item.length, area: item.area, volume: item.volume },
            }
            // Link back to the real Back Office sub-phase by name, same as scope-to-quote
            // and "From Library" — so a sub-phase with a built assembly calculator (see
            // lib/built-assemblies.ts) can be opened from a take-off-drawn item too.
            const boSub = boSubPhases.find(s => s.name === taskSubName)
            newPhases.push({
              ...makePhase(
                taskSubName,
                [
                  { desc: `${item.qty} ${item.unit} — ${taskDesc}${refStr}`, qty: item.qty, unit: item.unit, labour, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes, itemType: 'labour' },
                  { desc: '', qty: item.qty, unit: item.unit, labour: 0, materials, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'materials' },
                  { desc: '', qty: item.qty, unit: item.unit, labour: 0, materials: 0, plantHire: plant, subcontractors: 0, other: 0, notes: plant > 0 ? 'Plant/equipment' : '', itemType: 'plant' },
                  { desc: '', qty: item.qty, unit: item.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: subCost, other: 0, notes: '', itemType: 'subcontractors' },
                  { desc: '', qty: item.qty, unit: item.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other, notes: `Markup ${markupPct}% → sell £${selling.toFixed(2)}`, itemType: 'other' },
                ],
                parentPhase, undefined, taskMeta,
              ),
              ...(boSub && { boSubPhaseId: boSub.id }),
            })
            continue
          }

          // ── Wall Measurement Engine item: pre-fill costs from confirmed recipe ──
          if (item.calculatedMaterials && item.calculatedMaterials.length > 0 && item.materialsConfirmed) {
            const matTotals  = sumByCategory(item.calculatedMaterials)
            const refStr     = item.drawingRef ? ` [${item.drawingRef}]` : ''
            const wallSummary = [
              item.wallConstructionType ? `${item.wallConstructionType}` : '',
              item.wallFinishType       ? `finish: ${item.wallFinishType}` : '',
              item.finishSides          ? `${item.finishSides}-sided` : '',
              item.area != null         ? `gross ${item.area.toFixed(2)}m²` : '',
              item.qty  != null         ? `net ${item.qty.toFixed(2)}m²` : '',
            ].filter(Boolean).join(' | ')
            const wallDesc = `${item.qty?.toFixed(2) ?? '?'} m² — ${item.name}${refStr}`
            const wallSubName = item.subPhase || item.phase
            const wallMeta: TakeoffPhaseMeta = {
              importedFrom: 'takeoff', phaseName: item.phase,
              roomName: item.roomName, drawingLabel: item.name,
              measurements: { area: item.area, qty: item.qty, unit: 'm²', height: item.wallHeight, length: item.length },
            }
            newPhases.push(makePhase(
              wallSubName,
              [
                { desc: wallDesc, qty: item.qty ?? 1, unit: 'm²', labour: matTotals.labour, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: [wallSummary, notes].filter(Boolean).join(' | '), itemType: 'labour' },
                { desc: '',       qty: item.qty ?? 1, unit: 'm²', labour: 0, materials: matTotals.materials, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'materials' },
                { desc: '',       qty: item.qty ?? 1, unit: 'm²', labour: 0, materials: 0, plantHire: matTotals.plant, subcontractors: 0, other: 0, notes: matTotals.plant > 0 ? 'Plant/equipment' : '', itemType: 'plant' },
                { desc: '',       qty: item.qty ?? 1, unit: 'm²', labour: 0, materials: 0, plantHire: 0, subcontractors: matTotals.subcontractors, other: 0, notes: '', itemType: 'subcontractors' },
                { desc: '',       qty: item.qty ?? 1, unit: 'm²', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: matTotals.other, notes: matTotals.other > 0 ? 'Other costs' : '', itemType: 'other' },
              ],
              parentPhase, undefined, wallMeta,
            ))
            continue
          }

          // ── Regular item — use Back Office task rates if available ──
          const refStr = item.drawingRef ? ` [${item.drawingRef}]` : ''
          const specStr = item.spec ? ` · ${item.spec}` : ''
          const desc = `${item.qty} ${item.unit}${specStr}${refStr}`
          const regularMeta: TakeoffPhaseMeta = {
            importedFrom: 'takeoff', phaseName: item.phase,
            roomName: item.roomName, drawingLabel: item.name,
            measurements: { qty: item.qty, unit: item.unit, length: item.length, area: item.area, volume: item.volume },
          }

          const boTasksForPhase = boRates[item.phase] ?? []

          if (hasBORates && boTasksForPhase.length > 0) {
            // Create one sub-phase row per Back Office task, with costs = qty × rate
            for (const boTask of boTasksForPhase) {
              const taskDesc = `${item.qty} ${item.unit} — ${boTask.name}${refStr}`
              newPhases.push(makePhase(
                boTask.name,
                [
                  { desc: taskDesc, qty: item.qty, unit: boTask.unit, labour: +(item.qty * boTask.labour).toFixed(2), materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes, itemType: 'labour' },
                  { desc: '', qty: item.qty, unit: boTask.unit, labour: 0, materials: +(item.qty * boTask.materials).toFixed(2), plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'materials' },
                  { desc: '', qty: item.qty, unit: boTask.unit, labour: 0, materials: 0, plantHire: +(item.qty * boTask.plant).toFixed(2), subcontractors: 0, other: 0, notes: '', itemType: 'plant' },
                  { desc: '', qty: item.qty, unit: boTask.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: +(item.qty * boTask.sub).toFixed(2), other: 0, notes: '', itemType: 'subcontractors' },
                  { desc: '', qty: item.qty, unit: boTask.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: +(item.qty * boTask.other).toFixed(2), notes: `Markup ${boTask.markup}%`, itemType: 'other' },
                ],
                parentPhase, undefined, regularMeta,
              ))
            }
          } else {
            // No Back Office data — create empty phase (user fills rates manually)
            newPhases.push(makePhase(
              subPhaseName,
              [
                { desc, qty: item.qty, unit: item.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes, itemType: 'labour' },
                { desc: '', qty: item.qty, unit: item.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'materials' },
                { desc: '', qty: item.qty, unit: item.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'plant' },
                { desc: '', qty: item.qty, unit: item.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'subcontractors' },
                { desc: '', qty: item.qty, unit: item.unit, labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'other' },
              ],
              parentPhase, undefined, regularMeta,
            ))
          }
        }

        tagPending()
        // ── Labour lines pass: add BO trade-labour sub-phases for any item
        //    that has labourLines saved on it.  These are ADDITIVE to the
        //    material/task rows already created above.
        for (const item of data.items as TakeoffItem[]) {
          if (!item.labourLines?.length) continue
          const labTotal = item.labourLines.reduce((s, l) => s + l.total, 0)
          if (labTotal <= 0) continue
          const labParent = PHASE_TO_QUOTE_PARENT[item.phase as TakeoffPhase] || item.phase
          const labDesc = item.labourLines
            .map(l => `${l.tradeName} (${l.rateType}): ${l.quantity} × £${l.rate.toFixed(2)}${l.operatives > 1 ? ` × ${l.operatives} ops` : ''} = £${l.total.toFixed(2)}`)
            .join(' | ')
          const labSubPhase = `Labour — ${item.name || item.phase}`
          newPhases.push({ ...makePhase(
            labSubPhase,
            [
              { desc: labDesc, qty: 1, unit: 'sum', labour: labTotal, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: labDesc, itemType: 'labour' },
              { desc: '', qty: 1, unit: 'sum', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'materials' },
              { desc: '', qty: 1, unit: 'sum', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'plant' },
              { desc: '', qty: 1, unit: 'sum', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'subcontractors' },
              { desc: '', qty: 1, unit: 'sum', labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0, notes: '', itemType: 'other' },
            ],
            labParent,
          ), takeoffItemId: item.id + '|labour' })
        }

        // The scope of works is only started with one line (what and where): the detail is in each sub-phase's own description, so it is not written twice
        const draftAddr = data.siteAddress
          || (data.client && [data.client.addressLine1, data.client.town, data.client.postcode].filter(Boolean).join(', '))
          || data.address
          || ''
        const scopeStart = takeoffScopeLine({ jobType: data.jobType, address: draftAddr })

        // sent INTO a saved quote: add to what is there (nothing is replaced unless the estimator says so)
        if (opts?.into) { await mergeIntoQuote(newPhases, opts.into, scopeStart); return }

        setPhases(newPhases)
        setViewMode('breakdown')  // switch to structured view after import

        // Prefill address / job type if blank
        const resolvedAddr = data.siteAddress
          || (data.client && [data.client.addressLine1, data.client.town, data.client.postcode].filter(Boolean).join(', '))
          || data.address
          || ''
        if (!custAddr && resolvedAddr) setCustAddr(resolvedAddr)
        if (data.jobType) setJobType(data.jobType)

        // Prefill client fields if blank
        if (!custName && data.client?.name)  setCustName(data.client.name)
        if (!custEmail && data.client?.email) setCustEmail(data.client.email)
        if (!custPhone && data.client?.phone) setCustPhone(data.client.phone)

        // The scope of works: a blank one (or one that is only the project name or the take-off reference) is started with the one line; a scope already written is left as it is
        let scopeNote = ''
        const curScope = scope.trim()
        const placeholderOnly = !curScope || (!!data.projectName && curScope === data.projectName.trim()) || /^\[Ref:[^\]]*\]$/.test(curScope)
        if (scopeStart && placeholderOnly) { setScope(scopeStart); scopeNote = ' The Scope of Works was started with one line: add your overview there. The detail is in each sub-phase\'s description.' }
        else if (data.projectName && !scope) setScope(data.projectName)

        // Prepend takeoff ref to scope so it's visible in the quote
        if (data.takeoffRef) {
          setScope(prev => {
            const prefix = `[Ref: ${data.takeoffRef}]`
            return prev.startsWith(prefix) ? prev : `${prefix}${prev ? ' — ' + prev : ''}`
          })
        }

        const buildupCount = (data.items as TakeoffItem[]).filter((i: TakeoffItem) => i.floorMakeupId && !i.assemblyResult && !i.unpricedCalc).length
        const ratesNote = hasBORates ? ' Back Office rates applied.' : ' Add your rates to complete the estimate.'
        const msg = buildupCount > 0
          ? `✓ Imported ${newPhases.length} sub-phases (including ${buildupCount} build-up${buildupCount !== 1 ? 's' : ''} expanded into layers).${ratesNote}${scopeNote}`
          : `✓ Imported ${newPhases.length} sub-phases.${ratesNote}${scopeNote}`
        alert(msg)
      } catch {
        alert('Could not process take-off data. Make sure it was exported from the Take-off tool.')
      }
  }

  /** Asks the estimator, before anything changes, what to do where the take-off clashes with the quote's own sub-phases; resolves with the answers, or null if they cancel. */
  function askMerge(ref: string, added: number, refreshed: number, conflicts: { key: number; name: string; count: number }[]): Promise<Record<number, MergeChoice> | null> {
    return new Promise(resolve => {
      setMergePick(Object.fromEntries(conflicts.map(c => [c.key, 'both' as MergeChoice])))
      setMergeAsk({ ref, added, refreshed, conflicts, done: resolve })
    })
  }

  /**
   * The take-off's sub-phases go INTO the saved quote `q`: what is in the quote stays, the take-off ones are added beside it (a sub-phase sent before is refreshed in place), and where the quote already has a sub-phase
   * of the same kind (one priced by hand, say) the estimator chooses to keep both or replace the quote's, each time. A copy of the quote is saved as a version ONLY when the estimator chose to replace one of the quote's own sub-phases; adding and refreshing take nothing away, so they never make a version (they used to, which left a stray v2 after every send).
   */
  async function mergeIntoQuote(incoming: QuotePhase[], q: Quote, scopeStart = '') {
    const existing = (JSON.parse(JSON.stringify(q.phases)) as QuotePhase[]).map(p => ({ ...p, id: ++phaseCounter, items: toTypedItems(p.items).map((i: Omit<QuoteItem, 'id'>) => ({ ...i, id: ++itemCounter })) }))
    const plan = planTakeoffMerge(existing, incoming)
    const conflicts = plan.conflicts.map(c => ({ key: c.existing, name: existing[c.existing].phase, count: c.incoming.length }))
    const picked = await askMerge(q.ref, plan.fresh.length, plan.refresh.length, conflicts)
    if (!picked) return   // cancelled: the quote is as it was
    const replacing = conflicts.some(c => picked[c.key] === 'replace')
    if (replacing && (editingId || q.id)) await backupQuoteBeforeReplace(q.id)
    const merged = applyTakeoffMerge(existing, incoming, plan, picked)
    if (merged.length < existing.length - conflicts.filter(c => picked[c.key] === 'replace').length) { alert('Something went wrong merging the take-off: the quote was not changed.'); return }
    setPhases(merged)
    setViewMode('breakdown')
    // the quote's own scope of works is never changed; only a quote with none is started with the one line
    let scopeNote = ''
    if ((q.scope || '').trim()) scopeNote = ' Your own scope of works was left as it is.'
    else if (scopeStart) { setScope(scopeStart); scopeNote = ' This quote had no scope of works, so it was started with one line: add your overview in the Scope of Works box.' }
    const replaced = conflicts.filter(c => picked[c.key] === 'replace').length
    alert(`✓ Added to ${q.ref}: ${plan.fresh.length} new sub-phase${plan.fresh.length === 1 ? '' : 's'}${plan.refresh.length ? `, ${plan.refresh.length} refreshed` : ''}${conflicts.length ? `, ${conflicts.length - replaced} kept beside the quote's own${replaced ? `, ${replaced} replaced` : ''}` : ''}.${replaced ? ' A copy of the quote as it was is saved in its version history.' : ''}${scopeNote}`)
  }

  /** What this quote tells Take-off about itself: its id and reference, its job name, and its customer's name and address (they fill the blanks of the take-off it is linked to). */
  function quoteLinkForTakeoff(): QuoteLink | null {
    const q = quotes.find(x => x.id === editingId)
    return q ? { id: q.id, ref: q.ref, title: q.title || '', customer: { name: custName, address: custAddr } } : null
  }

  /** "Open in Take-off": lists the take-offs already linked to this saved quote (open one, start a new one for it, or link the take-off already open in Take-off), then goes to Take-off. */
  async function openInTakeoff() {
    if (!quoteLinkForTakeoff()) return
    setTakeoffPicker({ loading: true, list: [] })
    try {
      const sb = createClient()
      const { data } = await sb.auth.getUser()
      if (!data.user) throw new Error('not signed in')
      setTakeoffPicker({ loading: false, list: await listTakeoffsForQuote(sb, data.user.id, editingId as string) })
    } catch {
      setTakeoffPicker({ loading: false, list: [], error: 'Could not load this quote\'s take-offs. You can still start a new one or use the take-off already open.' })
    }
  }

  /** Goes to Take-off: `open` is one of the quote's take-offs, `fresh` starts a new one for the quote, neither links whatever take-off is already open there (it asks first if that has drawings). */
  function goToTakeoff(how: { open?: string; fresh?: boolean }) {
    const link = quoteLinkForTakeoff()
    if (!link) return
    try {
      if (how.open || how.fresh) sessionStorage.setItem('sbc_takeoff_open', JSON.stringify({ id: how.open, fresh: !!how.fresh, link }))
      else sessionStorage.setItem('sbc_takeoff_link_quote', JSON.stringify(link))
    } catch { alert('Could not open Take-off from here. Open Take-off from the menu instead.'); return }
    setTakeoffPicker(null)
    router.push('/takeoff')
  }

  async function importTakeoff(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const data = JSON.parse(text)
      await applyTakeoffData(data)
    } catch {
      alert('Could not parse take-off file. Make sure it was exported from the Take-off tool.')
    }
    e.target.value = ''
  }

  // ── AI Scope → fully-populated estimate ───────────────────────────────────
  async function handleBuildEstimate(scopeText: string) {
    if (phases.length) {
      if (!confirm('Replace current phases with AI-generated estimate from scope? (Your current version will be saved first.)')) return
      if (editingId) await backupQuoteBeforeReplace(editingId)
    }
    setBuildingEstimate(true)
    try {
      const res = await fetch('/api/scope-to-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: scopeText, jobType }),
      })
      const data = await res.json()
      if (data.error) { alert('Could not build estimate: ' + data.error); return }
      if (!Array.isArray(data.phases)) { alert('Unexpected response from AI.'); return }

      const headless = await priceFloorRoofPhases(data.phases as ScopeToQuotePhase[], boSubPhases, labourTrades)
      const built = buildPhasesFromScopeToQuote(data.phases as ScopeToQuotePhase[], data.taskRates ?? {}, boSubPhases, labourTrades, headless)
      setPhases(built)
      setScope(scopeText)
      setEstimateUsedDB(!!data.usingDB)
    } catch {
      alert('Failed to build estimate — check your connection.')
    } finally {
      setBuildingEstimate(false)
    }
  }

  // ── Main phase / sub-phase management ─────────────────────────────────────
  function addMainPhase() {
    const name = 'New Phase'
    setPhases(prev => [...prev, makePhase('New Sub-Phase', defaultTypedItems(), name)])
  }

  function addSubPhase(parentPhase: string) {
    setPhases(prev => [...prev, makePhase('New Sub-Phase', defaultTypedItems(), parentPhase)])
  }

  function removeMainPhase(parentPhase: string) {
    if (!confirm(`Remove "${parentPhase}" and all its sub-phases?`)) return
    setPhases(prev => prev.filter(p => p.parentPhase !== parentPhase))
  }

  function updateMainPhaseName(oldName: string, newName: string) {
    setPhases(prev => prev.map(p => p.parentPhase === oldName ? { ...p, parentPhase: newName } : p))
  }

  function removePhase(id: number) { setPhases(prev => prev.filter(p => p.id !== id)) }
  function updatePhaseName(id: number, name: string) {
    setPhases(prev => prev.map(p => p.id === id ? { ...p, phase: name } : p))
  }

  // ── Full-phase update (used by EstimatorBreakdown) ───────────────────────
  function updatePhase(updated: QuotePhase) {
    setPhases(prev => prev.map(p => p.id === updated.id ? updated : p))
  }

  // ── Totals ─────────────────────────────────────────────────────────────────
  const cost = phases.reduce((s, p) => s + calcPhase(p), 0)
  const sell = phases.reduce((s, p) => s + calcPhaseSell(p, markup), 0)
  const mu = sell - cost
  // the customer discount from the payment plan (only a plan shown to the customer counts): it comes off before VAT, so the total follows it
  const discount = quoteDiscount({ phases, markup, vatIncluded: vatOn, paymentPlan }).exVat
  const vatAmt = vatOn ? (sell - discount) * VAT : 0
  const total = sell - discount + vatAmt

  function mainPhaseTotal(parentPhase: string) {
    return phases.filter(p => p.parentPhase === parentPhase).reduce((s, p) => s + calcPhaseSell(p, markup), 0)
  }

  // ── Save ───────────────────────────────────────────────────────────────────
  async function handleSave() {
    if (isLockedQuote) { alert('This quote has been accepted and is locked — it cannot be modified.'); return }
    if (!custName && !confirm('No customer name — save anyway?')) return
    if (!phases.length) { alert('Add some quote lines first.'); return }
    setSaving(true)
    try {
      const customer = { name: custName, address: custAddr, email: custEmail, phone: custPhone }
      // A quote that is already out with the client stays 'sent' when it is updated, so they see the update in their portal (it used to go back to 'pending' and vanish from the portal until it was sent again)
      const statusBefore = editingId ? quotes.find(q => q.id === editingId)?.status : undefined
      const qData = { status: (editingId ? statusAfterUpdate(statusBefore) : 'pending') as 'sent' | 'pending', jobType, title: jobTitle, markup, vatIncluded: vatOn, scope, photo: photoEdit, convertedToJob: false, lastEdited: '', customer, phases: JSON.parse(JSON.stringify(phases)), quoteSource: quoteSource ?? undefined,
        ...(editingId && scopeNotes !== undefined ? { scopeNotes } : {}), ...(editingId && paymentPlan !== undefined ? { paymentPlan } : {}) }
      if (editingId) {
        const existing = quotes.find(q => q.id === editingId)!
        // the answer is checked: "updated" is only said when the database took it, and what is on screen is kept when it did not
        try { await updateQuote({ ...existing, ...qData }) }
        catch (e) {
          if (e instanceof QuoteGoneError && confirm(quoteSaveMessage(e) + '\n\nSave what is on screen as a NEW quote instead?')) {
            const newQuote = await addQuote({ ...qData, photo: photo ?? '' })
            setEditingId(newQuote.id)
            alert('Saved as a new quote — ref: ' + newQuote.ref)
          } else if (!(e instanceof QuoteGoneError)) alert(quoteSaveMessage(e))
          return
        }
        clearUnpublished(editingId)   // published: the safety copy is no longer needed
        setEditingId(null)
        alert(statusBefore === 'sent' ? 'Quote updated. It has already been sent, so your client sees the changes in their portal now. Use Send Quote if you also want to email them to say it has changed.' : 'Quote updated successfully.')
      } else {
        const newQuote = await addQuote({ ...qData, photo: photo ?? '' })
        await upsertClientFromQuote(customer, newQuote.id)
        if (attachments.length) await reassignQuoteDocuments(createClient(), attachments.map(a => a.id), newQuote.id)
        await reassignDraftDocuments(createClient(), draftKey, newQuote.id)
        if (leadIdRef.current) await linkLeadToQuote(createClient(), leadIdRef.current, newQuote.id)
        else await linkOpenLeadForCustomer(createClient(), customer, newQuote.id)
        leadIdRef.current = null
        alert('Quote saved! Reference: ' + newQuote.ref)
      }
      setCustName(''); setCustAddr(''); setCustEmail(''); setCustPhone('')
      setScope(''); setPhotoChange(undefined); setAttachments([])
      loadTemplate(jobType)
    } finally {
      setSaving(false)
    }
  }

  // Locked/accepted quotes can't change prices, but the admin may still need to
  // correct WHICH customer the quote is linked to. This saves only the customer.
  async function saveCustomerOnly() {
    if (!editingId) return
    const existing = quotes.find(q => q.id === editingId)
    if (!existing) return
    setSaving(true)
    try {
      const customer = { name: custName, address: custAddr, email: custEmail, phone: custPhone }
      try { await updateQuote({ ...existing, customer }) } catch (e) { alert(quoteSaveMessage(e)); return }
      alert('Customer updated for this quote.')
    } finally {
      setSaving(false)
    }
  }

  // The scope-changes notes can always be saved, even on an accepted (locked) quote: the original scope and the prices stay untouched.
  async function saveScopeNotesOnly() {
    if (!editingId) return
    const existing = quotes.find(q => q.id === editingId)
    if (!existing) return
    if (existing.scopeNotes === undefined) {
      alert('This needs a one-off database update first (supabase/quote-scope-notes.sql). Ask Claude for the steps.')
      return
    }
    setSaving(true)
    try {
      try { await updateQuote({ ...existing, scopeNotes: (scopeNotes ?? '').trim() }) } catch (e) { alert(quoteSaveMessage(e)); return }
      setScopeNotes((scopeNotes ?? '').trim())
      alert('Changes to the scope saved. They will show on the quote, the client portal and the contract.')
    } finally {
      setSaving(false)
    }
  }

  // Starts a new dated entry in the notes box, e.g. "12 October 2026 — "
  function addScopeNoteEntry() {
    const d = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    setScopeNotes(prev => ((prev ?? '').trim() ? (prev ?? '').trimEnd() + '\n\n' : '') + d + ' — ')
  }

  /** Forgets the safety copy and the 'not published yet' state of a quote (it was published, saved as a draft, or its edits were thrown away). */
  function clearUnpublished(id: string | null) {
    if (id) { try { localStorage.removeItem(unpublishedDraftKey(id)) } catch { /* nothing stored */ } }
    baselineRef.current = { id: null, sig: '' }
    draftOfferedFor.current = null
    setUnpublished(false)
  }

  function cancelEdit() {
    if (unpublished && !confirm('This quote has changes that are not published to your client yet. Cancel the edit and throw them away?')) return
    clearUnpublished(editingId)
    setEditingId(null)
    setIsLockedQuote(false)
    setScopeNotes(undefined)
    setPaymentPlan(undefined)
    setCustName(''); setCustAddr(''); setCustEmail(''); setCustPhone('')
    setScope(''); setPhotoChange(undefined); setAttachments([])
    loadTemplate(jobType)
  }

  async function handlePhotoFile(file: File) {
    if (!file.type.startsWith('image/')) return
    const small = await shrinkImage(file)   // a phone picture is several MB, and it is kept inside the quote
    if (small.size > 4 * 1024 * 1024) { alert('Photo too large — max 4MB.'); return }
    const reader = new FileReader()
    reader.onload = e => setPhotoChange(e.target?.result as string)
    reader.readAsDataURL(small)
  }

  const customers = clients.filter(c => !c.clientType || c.clientType === 'client')

  const filteredClients = clientSearch.trim()
    ? customers.filter(c => {
        const n = c.name || ''
        const q = clientSearch.toLowerCase()
        return n.toLowerCase().includes(q) || (c.email || '').toLowerCase().includes(q) || (c.phone || '').includes(q)
      })
    : customers

  const filteredLeads = filterLeadOptions(leadOpts, clientSearch)
  function selectLead(l: LeadOption) {
    setCustName(l.name); setCustEmail(l.email); setCustPhone(l.phone); setCustAddr(l.address)
    leadIdRef.current = l.id; pickedLeadRef.current = l.id
    setClientDrop(false); setClientSearch('')
  }
  function selectClient(cid: string) {
    const c = clients.find(x => x.id === cid)
    if (!c) return
    // a client picked after a lead, in the same quote, takes the lead's link off again (only a link made here: one from 'Start quote' on the lead stays)
    if (pickedLeadRef.current && leadIdRef.current === pickedLeadRef.current) leadIdRef.current = null
    pickedLeadRef.current = null
    setCustName(c.name || ''); setCustEmail(c.email || '')
    setCustPhone(c.phone || ''); setCustAddr(c.address || '')
    setClientDrop(false); setClientSearch('')
  }

  // a client who is not in the list is added in the pop-up (name, email, phone and address typed so far are filled in) and then fills these boxes
  function clientAdded(c: Client) {
    setCustName(c.name || ''); setCustEmail(c.email || ''); setCustPhone(c.phone || '')
    setCustAddr(clientAddressBlock(c) || custAddr)
    setNewClientOpen(false); setClientDrop(false); setClientSearch('')
    setContactSaved(true)
    setTimeout(() => setContactSaved(false), 3000)
  }

  const clientNameIsNew = custName.trim().length > 0 &&
    !clients.some(c => (c.name || '').toLowerCase() === custName.trim().toLowerCase())

  async function generateScope() {
    if (!jobType || !custAddr) { alert('Please fill in the job type and address first.'); return }
    setGeneratingScope(true)
    try {
      const res = await fetch('/api/generate-scope', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobType, address: custAddr, phases: phases.map(p => p.phase) }),
      })
      const data = await res.json()
      if (data.scope) setScope(data.scope)
      else alert('Could not generate scope — check your API key in settings.')
    } catch {
      alert('Failed to generate scope.')
    } finally {
      setGeneratingScope(false)
    }
  }

  // Build ordered list of unique main phase names
  const mainPhaseOrder: string[] = []
  const seenMain = new Set<string>()
  for (const p of phases) {
    const mp = p.parentPhase || ''
    if (mp && !seenMain.has(mp)) { seenMain.add(mp); mainPhaseOrder.push(mp) }
  }
  const orphanPhases = phases.filter(p => !p.parentPhase)

  const previewQuote: Quote = {
    id: editingId || 'preview', ref: 'PREVIEW',
    savedDate: new Date().toLocaleDateString('en-GB'), lastEdited: '',
    status: 'pending', jobType, title: jobTitle, markup, vatIncluded: vatOn, scope, photo,
    convertedToJob: false,
    customer: { name: custName, address: custAddr, email: custEmail, phone: custPhone },
    phases: JSON.parse(JSON.stringify(phases)),
  }



  if (loading) return <div style={{ padding: 40, color: 'var(--muted)' }}>Loading…</div>

  // ── Landing wizard ─────────────────────────────────────────────────────────
  if (step === 'landing') {
    return <QuoteLandingWizard onSelect={handleLandingSelect} />
  }

  // ── AI Scope Workspace ─────────────────────────────────────────────────────
  if (step === 'ai-scope') {
    return (
      <>
        <AIScopeWorkspace
          onScopeChange={setScope}
          onJobTypeChange={jt => setJobType(jt)}
          onBuildEstimate={handleBuildFromScope}
          onBack={() => setStep('landing')}
          generating={generatingPhases}
          initialJobType={jobType !== 'Rear Extension' ? jobType : undefined}
          quoteId={editingId || draftKey}
          onFilesChanged={mergeChatFiles}
          customer={{ name: custName, email: custEmail, phone: custPhone }}
          leadId={leadIdRef.current}
        />
        {/* Interview is now embedded in AIScopeWorkspace — no separate modal needed */}
      </>
    )
  }

  return (
    <>
      {editingId && isLockedQuote && (
        <div style={{ background: '#f0f9e8', border: '1.5px solid #7ab533', borderRadius: 6, padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
          <span>
            🔒 <strong>Accepted quote — prices locked.</strong>{' '}
            <span style={{ color: 'var(--muted)' }}>
              {quotes.find(q => q.id === editingId)?.ref || editingId} · Prices &amp; scope can&apos;t change, but you can still fix the linked customer.
            </span>
          </span>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button
              className="btn-sm btn-primary"
              onClick={saveCustomerOnly}
              disabled={saving}
              title="Update which customer this quote is linked to (does not change prices or scope)"
            >
              {saving ? 'Saving…' : '💾 Update customer'}
            </button>
            <button className="btn-sm btn-outline" onClick={cancelEdit}>Close</button>
          </div>
        </div>
      )}
      {editingId && !isLockedQuote && (
        <div style={{ background: 'rgba(74,144,164,0.1)', border: '1px solid #4a90a4', borderRadius: 6, padding: '10px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span>✎ Editing: <strong>{quotes.find(q => q.id === editingId)?.ref || editingId}</strong></span>
            <QuoteVersionHistory
              quoteId={editingId}
              currentVersion={quotes.find(q => q.id === editingId)?.versionNumber}
            />
            {autoSaving && (
              <span style={{ fontSize: 11, color: '#4a90a4' }}>⟳ Saving…</span>
            )}
            {!autoSaving && autoSaveFailed && (
              <span style={{ fontSize: 11, color: '#b91c1c', fontWeight: 700 }} title="The last automatic save did not go through. Press Save to try again: your changes are still on this screen.">⚠ Not saved</span>
            )}
            {isQuoteVisibleToClient(quotes.find(q => q.id === editingId)?.status) && (
              unpublished
                ? <span style={{ fontSize: 11, color: '#b45309', fontWeight: 700 }} title="Your client sees the quote as it was when you opened it. These changes are kept on this computer and reach their portal when you press Update.">● Changes not published to your client yet: press Update</span>
                : <span style={{ fontSize: 11, color: '#64748b' }} title="This quote is already with your client. Changes you make are not shown to them until you press Update.">Your client sees this version</span>
            )}
            {!isQuoteVisibleToClient(quotes.find(q => q.id === editingId)?.status) && !autoSaving && !autoSaveFailed && lastSaved && (
              <span style={{ fontSize: 11, color: '#64748b' }}>
                ✓ Saved {Math.round((Date.now() - lastSaved.getTime()) / 1000)}s ago
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-sm btn-outline" onClick={openInTakeoff} title="Open Take-off linked to this quote: choose one of its take-offs or start a new one, draw and price there, then send it back into this quote">✏️ Open in Take-off</button>
            <button className="btn-sm btn-outline" onClick={cancelEdit}>Cancel Edit</button>
          </div>
        </div>
      )}
      {takeoffPicker && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={e => { if (e.target === e.currentTarget) setTakeoffPicker(null) }}>
          <div style={{ background: 'var(--surface-2, #fff)', color: 'var(--text, #1e293b)', borderRadius: 10, padding: 20, width: 'min(560px, 100%)', maxHeight: '88vh', overflowY: 'auto', boxShadow: '0 12px 40px rgba(0,0,0,0.3)' }}>
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Take-offs for {quotes.find(x => x.id === editingId)?.ref ?? 'this quote'}</div>
            <div style={{ fontSize: 13, color: 'var(--muted, #64748b)', lineHeight: 1.5, marginBottom: 12 }}>
              The take-offs linked to this quote. Open one to carry on drawing and pricing, then send it back into the quote.
            </div>
            {takeoffPicker.loading && <div style={{ fontSize: 13, color: 'var(--muted, #64748b)', marginBottom: 12 }}>Looking for this quote&apos;s take-offs…</div>}
            {takeoffPicker.error && <div style={{ fontSize: 13, color: '#b45309', marginBottom: 12 }}>{takeoffPicker.error}</div>}
            {!takeoffPicker.loading && !takeoffPicker.error && takeoffPicker.list.length === 0 && (
              <div style={{ fontSize: 13, color: 'var(--muted, #64748b)', marginBottom: 12 }}>No take-off is linked to this quote yet. Start a new one for it, or link the take-off you already have open in Take-off.</div>
            )}
            {takeoffPicker.list.map(t => (
              <div key={t.id} style={{ border: '1px solid var(--border, #e2e8f0)', borderRadius: 8, padding: '8px 10px', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted, #64748b)' }}>{[t.address, t.sheetNames.length ? t.sheetNames.length + ' plan' + (t.sheetNames.length === 1 ? '' : 's') : '', 'changed ' + String(t.updatedAt).slice(0, 10)].filter(Boolean).join(' · ')}</div>
                </div>
                <button className="btn-sm btn-primary" onClick={() => goToTakeoff({ open: t.id })}>Open</button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12, flexWrap: 'wrap' }}>
              <button className="btn-sm btn-outline" onClick={() => setTakeoffPicker(null)}>Cancel</button>
              <button className="btn-sm btn-outline" title="Link the take-off that is already open in Take-off (it asks first if it has drawings in it)" onClick={() => goToTakeoff({})}>Use the take-off already open</button>
              <button className="btn-sm btn-primary" onClick={() => goToTakeoff({ fresh: true })}>➕ New take-off for this quote</button>
            </div>
          </div>
        </div>
      )}
      {mergeAsk && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ background: 'var(--surface-2, #fff)', color: 'var(--text, #1e293b)', borderRadius: 10, padding: 20, width: 'min(560px, 100%)', maxHeight: '88vh', overflowY: 'auto', boxShadow: '0 12px 40px rgba(0,0,0,0.3)' }}>
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Send the take-off into {mergeAsk.ref}</div>
            <div style={{ fontSize: 13, color: 'var(--muted, #64748b)', lineHeight: 1.5, marginBottom: 12 }}>
              Everything already in the quote stays. {mergeAsk.added} new sub-phase{mergeAsk.added === 1 ? '' : 's'} will be added{mergeAsk.refreshed > 0 ? `, and ${mergeAsk.refreshed} sent from this take-off before ${mergeAsk.refreshed === 1 ? 'is' : 'are'} refreshed where ${mergeAsk.refreshed === 1 ? 'it stands' : 'they stand'}` : ''}.
              A copy of the quote as it is now is saved first.
            </div>
            {mergeAsk.conflicts.length > 0 && (
              <>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>The quote already has these. Keep both, or replace the quote&apos;s own?</div>
                {mergeAsk.conflicts.map(c => (
                  <div key={c.key} style={{ border: '1px solid var(--border, #e2e8f0)', borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{c.name} <span style={{ fontWeight: 400, color: 'var(--muted, #64748b)' }}>· the take-off adds {c.count} sub-phase{c.count === 1 ? '' : 's'} for it</span></div>
                    <div style={{ display: 'flex', gap: 14, marginTop: 4, flexWrap: 'wrap', fontSize: 13 }}>
                      <label style={{ display: 'flex', gap: 5, alignItems: 'center', cursor: 'pointer' }}>
                        <input type="radio" name={'merge-' + c.key} checked={(mergePick[c.key] ?? 'both') === 'both'} onChange={() => setMergePick(p => ({ ...p, [c.key]: 'both' }))} />
                        Keep both (the take-off one goes in beside it)
                      </label>
                      <label style={{ display: 'flex', gap: 5, alignItems: 'center', cursor: 'pointer' }}>
                        <input type="radio" name={'merge-' + c.key} checked={mergePick[c.key] === 'replace'} onChange={() => setMergePick(p => ({ ...p, [c.key]: 'replace' }))} />
                        Replace the quote&apos;s one
                      </label>
                    </div>
                  </div>
                ))}
              </>
            )}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
              <button className="btn-sm btn-outline" onClick={() => { const d = mergeAsk.done; setMergeAsk(null); d(null) }}>Cancel</button>
              <button className="btn-sm btn-primary" onClick={() => { const d = mergeAsk.done; const pick = mergePick; setMergeAsk(null); d(pick) }}>Add to {mergeAsk.ref}</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Client Plans & Photos (from quote request) ── */}
      {clientRequestFiles.length > 0 && (
        <div style={{ background: '#f0f7ff', border: '1.5px solid #bfdbfe', borderRadius: 8, marginBottom: 16, overflow: 'hidden' }}>
          <button
            onClick={() => setClientFilesExpanded(v => !v)}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}
          >
            <span style={{ fontSize: 14 }}>📎</span>
            <span style={{ fontWeight: 700, fontSize: 13, color: '#1e40af' }}>Client Plans &amp; Photos</span>
            <span style={{ fontSize: 11, color: '#60a5fa', marginLeft: 4 }}>{clientRequestFiles.length} file{clientRequestFiles.length !== 1 ? 's' : ''}</span>
            <span style={{ marginLeft: 'auto', fontSize: 10, color: '#93c5fd' }}>{clientFilesExpanded ? '▲' : '▼'}</span>
          </button>
          {clientFilesExpanded && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, padding: '4px 16px 14px' }}>
              {clientRequestFiles.map((f, i) => (
                f.isImage ? (
                  <a key={i} href={f.url} target="_blank" rel="noopener noreferrer" title={f.name}
                    style={{ display: 'block', borderRadius: 6, overflow: 'hidden', border: '1px solid #bfdbfe', flexShrink: 0 }}>
                    <img src={f.url} alt={f.name} style={{ width: 100, height: 100, objectFit: 'cover', display: 'block' }} />
                  </a>
                ) : (
                  <a key={i} href={f.url} target="_blank" rel="noopener noreferrer"
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: 100, height: 100, borderRadius: 6, border: '1px solid #bfdbfe', background: '#fff', gap: 4, textDecoration: 'none', color: '#1e40af', flexShrink: 0 }}>
                    <span style={{ fontSize: 28 }}>📄</span>
                    <span style={{ fontSize: 9, textAlign: 'center', maxWidth: 90, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#60a5fa' }}>{f.name}</span>
                  </a>
                )
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Photos & files — at the top, the same list as the Attachments box in the left-hand column ── */}
      <QuotePhotosFiles quoteId={editingId || draftKey} attachments={attachments} onAttachmentsChange={setAttachments} customer={{ name: custName, email: custEmail, phone: custPhone }} leadId={leadIdRef.current} />

      {/* ── Scope of Works — full-width, above the two-column grid ── */}
      {(quoteSource === 'manual' || quoteSource === 'ai' || quoteSource === 'quick' || !quoteSource) && (
        <div style={{ background: 'var(--cream)', border: '1.5px solid var(--border)', borderRadius: 8, padding: '14px 18px', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {quoteSource === 'manual' && !editingId && (
                <button
                  onClick={() => { if (!phases.length || confirm('Go back to selection? Current lines will be cleared.')) { setPhases([]); setStep('landing'); setQuoteSource(null) } }}
                  style={{ background: 'none', border: 'none', fontSize: 12, color: 'var(--muted)', cursor: 'pointer', padding: '0 4px' }}
                >← Change</button>
              )}
              {quoteSource === 'manual' && (
                <select
                  value={jobType}
                  onChange={e => onJobTypeChange(e.target.value)}
                  style={{ padding: '6px 10px', border: '1.5px solid var(--border)', borderRadius: 6, fontSize: 13, fontWeight: 600, background: 'white', minWidth: 180 }}
                >
                  {JOB_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              )}
              {quoteSource === 'ai' && (
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>✦ AI-Generated Scope of Works</span>
              )}
              {quoteSource === 'quick' && (
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>⚡ Quick Quote — Scope of Works</span>
              )}
              {(quoteSource === 'manual' || !quoteSource) && (
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Scope of Works</span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>Editable — included on the quote PDF</span>
              <button
                onClick={() => setShowScopeChat(true)}
                style={{
                  padding: '4px 12px', fontSize: 11, fontWeight: 600, borderRadius: 6, border: 'none',
                  background: '#2b3a2b', color: '#fff', cursor: 'pointer', fontFamily: 'inherit',
                  display: 'flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap',
                }}
              >
                💬 {scope.trim() ? 'Edit with AI' : 'Write with AI'}
              </button>
            </div>
          </div>
          <ScopeEditor
            value={scope}
            onChange={setScope}
            readOnly={isLockedQuote}
            minHeight={88}
            placeholder={quoteSource === 'ai' ? 'AI-generated scope will appear here — you can edit it freely.' : 'Describe the scope of works… or click "Write with AI" to build it conversationally'}
          />
          <ScopeContradictionWarning scope={scope} />
        </div>
      )}

      {/* ── Changes to the scope — agreed after the quote; the original scope above stays exactly as the client accepted it ── */}
      {editingId && scopeNotes !== undefined && (
        <div style={{ background: '#fffdf5', border: '1.5px solid #f0d080', borderRadius: 8, padding: '14px 18px', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>📝 Changes to the scope</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn-sm btn-outline" onClick={addScopeNoteEntry}>+ Add dated entry</button>
              <button type="button" className="btn-sm btn-primary" onClick={saveScopeNotesOnly} disabled={saving}>{saving ? 'Saving…' : '💾 Save scope changes'}</button>
            </div>
          </div>
          <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 8, lineHeight: 1.5 }}>
            Changes agreed after the quote was accepted. The scope above stays as the client approved it; these notes are shown underneath it on the quote, in the client portal and on the contract.
            Anything that changes the price should be a Variation.
          </div>
          <textarea
            value={scopeNotes}
            onChange={e => setScopeNotes(e.target.value)}
            rows={4}
            placeholder="e.g. 12 October 2026 — Omit the bay window; add a rear French door (client request)."
            style={{ width: '100%', resize: 'vertical', fontSize: 13, padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 6, boxSizing: 'border-box', fontFamily: 'inherit', color: 'var(--text)', lineHeight: 1.6 }}
          />
        </div>
      )}

      {/* ── Payment plan: deposit, stages and retention, worked out from the sub-phases' timescales; shown to the customer in the quote and their portal ── */}
      {editingId && quoteSource !== 'quick' && (
        <div style={{ background: '#f6fbf1', border: '1.5px solid #c9e2b3', borderRadius: 8, padding: '14px 18px', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>💳 Payment plan</span>
            {paymentPlan !== undefined && !isLockedQuote && (
              <button type="button" className="btn-sm btn-primary" onClick={() => setPlanOpen(true)} disabled={!phases.length}>{paymentPlan ? '✏️ Edit the payment plan' : '＋ Make a payment plan'}</button>
            )}
          </div>
          {paymentPlan === undefined ? (
            <div style={{ fontSize: 12, color: '#92400e', lineHeight: 1.5 }}>To use payment plans, run <strong>supabase/quote-payment-plan.sql</strong> in the database once (it adds one column), then reload this page.</div>
          ) : !paymentPlan ? (
            <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>No payment plan yet. Give each sub-phase a rough number of days and the app works out when each payment falls due (a deposit, a payment as each phase finishes or each week for the work done, and a retention on the last payment), so your customer can plan their cash flow. It is shown in the quote and in their portal.</div>
          ) : (
            <div style={{ fontSize: 13, lineHeight: 1.6 }}>
              <strong>{paymentPlan.rows.length} payments</strong> totalling £{planSum(paymentPlan.rows).toFixed(2)}
              {' · '}{paymentPlan.mode === 'phase-end' ? 'a payment at the end of each phase' : `for the work done every ${paymentPlan.everyWeeks === 1 ? 'week' : paymentPlan.everyWeeks + ' weeks'}`}
              {' · '}deposit {paymentPlan.depositPct}%, retention {paymentPlan.retentionPct}%{paymentPlan.discountTotal > 0 ? ` · customer discount £${paymentPlan.discountTotal.toFixed(2)}` : ''}
              {' · '}{paymentPlan.showToClient ? 'shown to the customer' : <span style={{ color: '#92400e' }}>hidden from the customer</span>}
              {planProblems(paymentPlan, planQuoteTotal(phases, markup, vatOn)).filter(p => /come to|changed since/.test(p)).map((p, i) => (
                <div key={i} style={{ fontSize: 12, color: '#b91c1c', fontWeight: 700 }}>⚠ {p} Open the plan and work the payments out again.</div>
              ))}
            </div>
          )}
        </div>
      )}
      {planOpen && paymentPlan !== undefined && (
        <PaymentPlanModal phases={phases} markup={markup} vatOn={vatOn} plan={paymentPlan} onClose={() => setPlanOpen(false)} onSave={p => { setPaymentPlan(p); setPlanOpen(false) }} />
      )}

      {/* ── Quick Quote Pricing ── only shown for quick-source quotes ── */}
      {quoteSource === 'quick' && (
        <div style={{ background: 'var(--cream)', border: '1.5px solid var(--border)', borderRadius: 8, padding: '14px 18px', marginBottom: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 12 }}>
            ⚡ Quick Quote Pricing
          </div>
          <QuickQuoteItemsEditor items={quickItems} onChange={onQuickItemsChange} vatOn={vatOn} locked={isLockedQuote} />
        </div>
      )}

      <div className="qb-grid" style={{ gridTemplateColumns: '270px 1fr' }}>
        {/* Left panel */}
        <div className="qb-left">
          <div className="card">
            <div className="card-hd">Customer Details</div>
            <div style={{ padding: '14px 16px' }}>
              <div className="fg" style={{ position: 'relative' }}>
                <label>Client Name</label>
                <input
                  value={custName}
                  onChange={e => { setCustName(e.target.value); setClientSearch(e.target.value) }}
                  onFocus={() => setClientDrop(true)}
                  onBlur={() => setTimeout(() => setClientDrop(false), 200)}
                  placeholder="Search or type name…"
                  autoComplete="off"
                />
                {clientDrop && (
                  <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'white', border: '1.5px solid var(--border)', borderRadius: 6, zIndex: 100, boxShadow: '0 4px 12px rgba(0,0,0,0.12)', maxHeight: 220, overflowY: 'auto' }}>
                    {filteredClients.map(c => (
                      <div key={c.id} onMouseDown={e => { e.preventDefault(); selectClient(c.id) }}
                        style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid var(--border)', display: 'flex', gap: 10, alignItems: 'center' }}>
                        <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--slate)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 600, flexShrink: 0 }}>
                          {(c.name[0] || '').toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 500 }}>{c.name}</div>
                          {c.phone && <div style={{ fontSize: 11, color: 'var(--muted)' }}>{c.phone}</div>}
                        </div>
                      </div>
                    ))}
                    <LeadPickRows leads={filteredLeads} onPick={selectLead} />
                    {(clientNameIsNew || filteredClients.length === 0) && (
                      <div onMouseDown={e => { e.preventDefault(); setClientDrop(false); setNewClientOpen(true) }}
                        style={{ padding: '9px 12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, color: '#16a34a', fontWeight: 600, fontSize: 12, borderTop: filteredClients.length > 0 ? '1px solid var(--border)' : 'none', background: '#f0fdf4', position: 'sticky', bottom: 0 }}>
                        <span style={{ fontSize: 14 }}>＋</span> {custName.trim() ? <>Add &ldquo;{custName}&rdquo; as a new client</> : 'Add a new client'}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="fg">
                <label>Address</label>
                <textarea value={custAddr} onChange={e => setCustAddr(e.target.value)} rows={2} placeholder="14 Thornton Road&#10;London SW1 2AB" />
              </div>
              <div className="fg">
                <label>Email</label>
                <input type="email" value={custEmail} onChange={e => setCustEmail(e.target.value)} placeholder="client@email.com" />
              </div>
              <div className="fg">
                <label>Phone</label>
                <input value={custPhone} onChange={e => setCustPhone(e.target.value)} placeholder="07700 900000" />
              </div>
              {contactSaved && (
                <div style={{ fontSize: 12, color: '#16a34a', fontWeight: 600, marginBottom: 4 }}>✓ Contact saved</div>
              )}
              {clientNameIsNew && !contactSaved && (
                <button type="button" onClick={() => setNewClientOpen(true)}
                  style={{ width: '100%', padding: '6px 12px', fontSize: 12, fontWeight: 600, color: '#16a34a', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 6, cursor: 'pointer', marginBottom: 4 }}>
                  ＋ Add &ldquo;{custName}&rdquo; as a new client
                </button>
              )}
              {newClientOpen && (
                <NewClientModal
                  prefill={{ name: custName, email: custEmail, phone: custPhone, address: custAddr }}
                  addedFrom="quote"
                  onClose={() => setNewClientOpen(false)}
                  onCreated={clientAdded}
                />
              )}
              <div className="fg">
                <label>Job Title</label>
                <input
                  value={jobTitle}
                  onChange={e => setJobTitle(e.target.value)}
                  placeholder="Give the job a name — carries over to the job once converted"
                  style={{ width: '100%', padding: '7px 10px', border: '1.5px solid var(--border)', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' }}
                />
              </div>
              <div className="fg">
                <label>Job Type</label>
                <select
                  value={jobType}
                  onChange={e => setJobType(e.target.value)}
                  style={{ width: '100%', padding: '7px 10px', border: '1.5px solid var(--border)', borderRadius: 6, fontSize: 13, fontWeight: 600, background: 'white' }}
                >
                  {JOB_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              {custAddr && (
                <a href={`https://www.google.com/maps/search/${encodeURIComponent(custAddr)}`}
                  target="_blank" rel="noreferrer"
                  style={{ fontSize: 11, color: 'var(--sky)', display: 'inline-block', marginBottom: 8 }}>
                  🗺 View on Maps
                </a>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-hd">Property Photo</div>
            <div style={{ padding: '14px 16px' }}>
              {photo
                ? <div>
                    <img src={photo} alt="Property" style={{ width: '100%', borderRadius: 4, objectFit: 'cover', maxHeight: 140, marginBottom: 8 }} />
                    <button className="btn-sm btn-danger" onClick={() => setPhotoChange('')}>Remove Photo</button>
                  </div>
                : <div
                    onDragOver={e => e.preventDefault()}
                    onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handlePhotoFile(f) }}
                    onClick={() => photoInputRef.current?.click()}
                    style={{ border: '2px dashed var(--border)', borderRadius: 6, padding: 24, textAlign: 'center', cursor: 'pointer', fontSize: 12, color: 'var(--muted)' }}>
                    Drag & drop or click to upload
                    <input ref={photoInputRef} type="file" accept="image/*" style={{ display: 'none' }}
                      onChange={e => { const f = e.target.files?.[0]; if (f) handlePhotoFile(f) }} />
                  </div>
              }
            </div>
          </div>

          <div className="card">
            <div className="card-hd">Attachments</div>
            <div style={{ padding: '14px 16px' }}>
              <QuoteAttachments quoteId={editingId || draftKey} attachments={attachments} onAttachmentsChange={setAttachments} customer={{ name: custName, email: custEmail, phone: custPhone }} leadId={leadIdRef.current} />
            </div>
          </div>

          {/* Summary */}
          <div className="totals-box">
            <div style={{ marginBottom: 12, fontWeight: 600, fontSize: 13 }}>
              Quote Summary
              <span className="mono" style={{ marginLeft: 10, fontSize: 16, color: '#7ab533' }}>{fmt(total)}</span>
            </div>
            <div className="tot-row"><span>Your Cost</span><span className="mono" style={{ color: '#e67e22' }}>{fmt(cost)}</span></div>
            {quoteSource !== 'quick' && <div className="tot-row"><span>Markup ({markup}%)</span><span className="mono" style={{ color: '#7ab533' }}>{fmt(mu)}</span></div>}
            <div className="tot-row"><span>Sell Price (ex-VAT)</span><span className="mono">{fmt(sell)}</span></div>
            {discount > 0.004 && <div className="tot-row" title="From the payment plan. It comes off the price before VAT, and off your profit."><span>Customer discount</span><span className="mono" style={{ color: '#b45309' }}>-{fmt(discount)}</span></div>}
            {vatOn && <div className="tot-row"><span>VAT (20%)</span><span className="mono" style={{ color: '#4a90a4' }}>{fmt(vatAmt)}</span></div>}
            <div className="tot-final">
              <span style={{ fontWeight: 700 }}>TOTAL</span>
              <span className="mono" style={{ fontSize: 20, fontWeight: 700 }}>{fmt(total)}</span>
            </div>
          </div>

          <div style={{ marginTop: 14, background: 'var(--cream)', border: '1.5px solid var(--border)', borderRadius: 8, padding: '14px 16px' }}>
            {quoteSource === 'quick' ? (
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>Markup is set per item above.</div>
            ) : (
              <div className="fg" style={{ marginBottom: 8 }}>
                <label>Markup: {markup}%</label>
                <input type="range" min={0} max={40} value={markup} onChange={e => setMarkup(Number(e.target.value))} style={{ padding: 0, border: 'none', background: 'none' }} />
              </div>
            )}
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 14 }}>
              <input type="checkbox" checked={vatOn} onChange={e => setVatOn(e.target.checked)} style={{ width: 'auto' }} />
              Include VAT (20%)
            </label>
          </div>

          <div style={{ marginTop: 16, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-outline" onClick={() => setShowPreview(true)} style={{ flex: 1 }}>👁 Preview</button>
            {!isLockedQuote && (
              <button className="btn btn-outline" onClick={handleSaveDraft} disabled={saving} style={{ flex: 1 }}>
                {saving ? 'Saving…' : '📝 Save Draft'}
              </button>
            )}
            <button className="btn btn-primary" onClick={handleSave} disabled={saving || isLockedQuote}
              style={{ flex: 1, opacity: isLockedQuote ? 0.45 : 1 }}
              title={isLockedQuote ? 'Accepted quotes are locked and cannot be modified' : undefined}>
              {saving ? 'Saving…' : isLockedQuote ? '🔒 Locked' : editingId ? '💾 Update' : '💾 Save Quote'}
            </button>
          </div>
        </div>

        {/* Right panel — Quote Workspace */}
        <div className="qb-right">

          {(buildingEstimate || loadingBO || generatingPhases) ? (
            <div className="empty-dashed" style={{ textAlign: 'center', padding: '40px 20px' }}>
              <div style={{ fontSize: 28, marginBottom: 10 }}>⏳</div>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>
                {loadingBO ? 'Loading Back Office defaults…' : generatingPhases ? 'Building Estimate…' : 'Building Estimate…'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                {loadingBO ? 'Fetching phases, sub-phases and task rates from Back Office.' : 'Analysing scope and generating phases. This takes a few seconds.'}
              </div>
            </div>
          ) : (
            <>
              {estimateUsedDB && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 6, marginBottom: 12, fontSize: 12, color: '#1d4ed8' }}>
                  <span style={{ fontWeight: 700 }}>✓ Back Office rates applied</span>
                  <span style={{ color: '#64748b' }}>— costs based on your configured defaults</span>
                </div>
              )}
              <VaultedCeilingReminder phases={phases} />
              <QuoteWorkspace
                customerDiscountExVat={discount}
                phases={phases}
                markup={markup}
                vatOn={vatOn}
                isLocked={isLockedQuote}
                onChange={setPhases}
                onAIGenerate={generatePhases}
                aiGenerating={generatingPhases}
                onLoadTemplate={loadTemplate}
                jobType={jobType}
                onSaveToBO={handleSaveToBO}
                labourTrades={labourTrades}
                boProducts={boProducts}
                boPlantItems={boPlantItems}
                boPhases={boPhases}
                boSubPhases={boSubPhases}
                boTasks={boTasks}
                quoteSource={quoteSource ?? undefined}
                quoteRefs={[editingId ?? undefined, quotes.find(q => q.id === editingId)?.ref]}
                onOpenLibrary={openLibrary}
              />
            </>
          )}
        </div>
      </div>

      {showPreview && (
        <QuotePreviewModal quote={previewQuote} onClose={() => setShowPreview(false)} />
      )}

      {showLibrary && (
        <BOLibraryModal
          data={libraryData}
          loading={libraryLoading}
          onAdd={addFromLibrary}
          onAddBlank={addBlankPhase}
          onClose={() => setShowLibrary(false)}
        />
      )}

      {/* ── Scope of Works AI help modal ── */}
      {showScopeHelp && (
        <div className="modal-overlay" onClick={e => scopeHelpModal.onOverlayClick(e, () => setShowScopeHelp(false))}>
          <div ref={scopeHelpModal.boxRef} className="form-modal" style={{ width: 'min(500px, 96vw)', maxHeight: '90vh', overflowY: 'auto', ...scopeHelpModal.draggableStyle }}>
            <div className="form-modal-hd" onMouseDown={scopeHelpModal.onHeaderMouseDown}>
              <div style={{ fontWeight: 700, fontSize: 17 }}>✦ How to use the AI Scope Writer</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <ModalMaximizeButton isMaximized={scopeHelpModal.isMaximized} onClick={scopeHelpModal.toggleMaximize} />
                <button className="modal-close" onClick={() => setShowScopeHelp(false)}>×</button>
              </div>
            </div>
            <div className="form-modal-bd" style={{ fontSize: 13, lineHeight: 1.7 }}>

              {/* Step list */}
              {[
                {
                  n: '1', icon: '🖊️', title: 'Open the chat',
                  body: 'Click the “✦ AI Chat” button on the Scope of Works card. A chat panel will open — this is your pre-estimate interview.',
                },
                {
                  n: '2', icon: '💬', title: 'Describe the job',
                  body: 'Tell the AI about the project in plain English — job type, approximate size, and the main works. For example: "Single storey rear extension, roughly 4m wide × 5m out, flat roof, bifold doors, open-plan kitchen."',
                },
                {
                  n: '3', icon: '❓', title: 'Answer the follow-up questions',
                  body: "The AI will ask a few targeted questions about things it needs to know — roof type, structural works, drainage, finishes, etc. Answer naturally. If you're unsure, say \"not sure\" or \"make an allowance\" and the AI will use a sensible standard assumption.",
                },
                {
                  n: '4', icon: '📎', title: 'Attach plans or photos (optional)',
                  body: 'Click the paperclip button to attach building plans, architect drawings, or site photos. The AI will extract dimensions, room names and structural details automatically. Supports PDF, JPG and PNG (max 3 files, 8 MB each).',
                },
                {
                  n: '5', icon: '🎤', title: 'Or speak it (optional)',
                  body: 'Click the microphone button and describe the job aloud instead of typing. Works in Chrome and Edge.',
                },
                {
                  n: '6', icon: '✦', title: 'Build the estimate',
                  body: `Once the AI has enough information it generates a scope and shows a green "✦ Build Estimate" button. Click it — the system automatically creates all phases, selects tasks from your library, and populates labour, materials, plant and subcontractor allowances from Back Office rates.`,
                },
                {
                  n: '7', icon: '✏️', title: 'Review and adjust',
                  body: 'The estimate is now live. Add or remove phases, adjust quantities and rates on any task — totals update instantly. Nothing is locked before you save.',
                },
                {
                  n: '8', icon: '💬', title: 'Refine the scope text',
                  body: `Re-open the chat at any time to tweak the scope wording. Try: "Add a list of exclusions", "Add a provisional sums paragraph", or "Simplify the language."`,
                },
              ].map(step => (
                <div key={step.n} style={{ display: 'flex', gap: 14, marginBottom: 18 }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: '50%', background: 'var(--accent)',
                    color: '#fff', fontWeight: 700, fontSize: 13, flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>{step.n}</div>
                  <div>
                    <div style={{ fontWeight: 600, marginBottom: 2 }}>{step.icon} {step.title}</div>
                    <div style={{ color: 'var(--muted)' }}>{step.body}</div>
                  </div>
                </div>
              ))}

              {/* Tip box */}
              <div style={{
                background: 'rgba(74,144,164,0.08)', border: '1px solid rgba(74,144,164,0.25)',
                borderRadius: 8, padding: '12px 14px', marginTop: 4,
              }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>💡 Tips</div>
                <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--muted)' }}>
                  <li>Fill in <strong>job type</strong> and <strong>client address</strong> first — the AI reads them automatically.</li>
                  <li>You don't need to write a long description — a sentence or two is enough to start the interview.</li>
                  <li>If you answer “not sure” or “skip”, the AI makes a sensible industry-standard assumption and notes it in the scope.</li>
                  <li>The <strong>✦ Build Estimate</strong> button appears once the AI has enough info — clicking it auto-populates all phases and tasks from your Back Office rates.</li>
                  <li>Nothing is saved until you click <strong>”Save Quote”</strong> — you can keep adjusting.</li>
                </ul>
              </div>
            </div>
            <div className="form-modal-ft">
              <button className="btn btn-primary" onClick={() => { setShowScopeHelp(false); setShowScopeChat(true) }}>
                ✦ Open AI Chat
              </button>
              <button className="btn btn-outline" onClick={() => setShowScopeHelp(false)}>Close</button>
            </div>
            {!scopeHelpModal.isMaximized && <ModalResizeHandle onMouseDown={scopeHelpModal.onResizeMouseDown} />}
          </div>
        </div>
      )}

      {showScopeChat && (
        <ScopeChat
          quoteId={editingId || draftKey}
          onFilesChanged={mergeChatFiles}
          customer={{ name: custName, email: custEmail, phone: custPhone }}
          leadId={leadIdRef.current}
          jobType={jobType}
          address={custAddr}
          phases={phases.map(p => p.phase)}
          onInsert={text => setScope(text)}
          onClose={() => setShowScopeChat(false)}
          onBuildEstimate={handleBuildEstimate}
          initialScope={scope || undefined}
          liveScope={scope}
        />
      )}

      {/* A touchscreen (phone or tablet): the total and Preview / Save always in reach along the bottom, since the Save buttons are otherwise far down a long page. Hidden on a computer (globals.css). */}
      <div className="qb-stickybar">
        <div className="qb-total">
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>{vatOn ? 'Total inc VAT' : 'Total'}</div>
          <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>{fmt(total)}</div>
        </div>
        <button className="btn btn-outline" onClick={() => setShowPreview(true)}>👁 Preview</button>
        {!isLockedQuote && <button className="btn btn-outline" onClick={handleSaveDraft} disabled={saving}>{saving ? 'Saving…' : '📝 Save Draft'}</button>}
        <button className="btn btn-primary" onClick={handleSave} disabled={saving || isLockedQuote} style={{ opacity: isLockedQuote ? 0.45 : 1 }}>
          {saving ? 'Saving…' : isLockedQuote ? '🔒 Locked' : editingId ? '💾 Update' : '💾 Save Quote'}
        </button>
      </div>
    </>
  )
}

// ── BO Library picker modal ───────────────────────────────────────────────────
function BOLibraryModal({
  data, loading, onAdd, onAddBlank, onClose,
}: {
  data: Array<{ phaseName: string; phaseId: string; subPhaseName: string; subPhaseId: string; tasks: { id: string }[] }>
  loading: boolean
  onAdd: (ids: string[]) => void
  onAddBlank: () => void
  onClose: () => void
}) {
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const { boxRef, draggableStyle, onHeaderMouseDown, onResizeMouseDown, onOverlayClick, isMaximized, toggleMaximize } = useDraggableModal()

  // Group sub-phases by main phase
  const grouped = React.useMemo(() => {
    const map = new Map<string, typeof data>()
    for (const row of data) {
      if (!map.has(row.phaseName)) map.set(row.phaseName, [])
      map.get(row.phaseName)!.push(row)
    }
    return map
  }, [data])

  // Every phase starts collapsed — the library can list a lot of phases, most with nothing
  // selected, so scrolling a compact list beats scrolling every sub-phase of every phase.
  // null = not yet defaulted (data may still be loading when this first renders).
  const [collapsedPhases, setCollapsedPhases] = React.useState<Set<string> | null>(null)
  const effectiveCollapsed = collapsedPhases ?? new Set(grouped.keys())
  function togglePhase(phaseName: string) {
    setCollapsedPhases(prev => {
      const next = new Set(prev ?? grouped.keys())
      next.has(phaseName) ? next.delete(phaseName) : next.add(phaseName)
      return next
    })
  }

  function toggleSub(id: string) {
    setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  }

  function toggleAll(phaseSubIds: string[]) {
    const allOn = phaseSubIds.every(id => selected.has(id))
    setSelected(prev => {
      const n = new Set(prev)
      phaseSubIds.forEach(id => allOn ? n.delete(id) : n.add(id))
      return n
    })
  }

  return (
    <div className="modal-overlay" onClick={e => onOverlayClick(e, onClose)}>
      <div ref={boxRef} className="modal-box" style={{ width: 'min(580px,96vw)', maxHeight: '85vh', display: 'flex', flexDirection: 'column', ...draggableStyle }}>
        <div className="modal-hd" onMouseDown={onHeaderMouseDown}>
          <div>
            <div style={{ fontWeight: 700 }}>📚 Add from Back Office Library</div>
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>Select sub-phases to add to this quote</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <ModalMaximizeButton isMaximized={isMaximized} onClick={toggleMaximize} />
            <button className="modal-close" onClick={onClose}>×</button>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto' }}>
          {loading && <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>⏳ Loading library…</div>}
          {!loading && grouped.size === 0 && (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>
              No phases found in Back Office.<br/>Add phases in <strong>Back Office → Phases &amp; Tasks</strong> first.
            </div>
          )}
          {!loading && Array.from(grouped.entries()).map(([phaseName, subs]) => {
            const subIds = subs.map(s => s.subPhaseId)
            const allChecked = subIds.every(id => selected.has(id))
            const someChecked = subIds.some(id => selected.has(id))
            const selectedCount = subIds.filter(id => selected.has(id)).length
            const isCollapsed = effectiveCollapsed.has(phaseName)
            return (
              <div key={phaseName} style={{ borderBottom: '1px solid #e2e8f0' }}>
                {/* Main phase header — collapsed by default, click to expand */}
                <div
                  onClick={() => togglePhase(phaseName)}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 16px', background: '#1e293b', cursor: 'pointer' }}
                >
                  <span style={{ flexShrink: 0, fontSize: 11, color: 'rgba(255,255,255,0.6)' }}>{isCollapsed ? '▸' : '▾'}</span>
                  <input
                    type="checkbox"
                    checked={allChecked}
                    ref={el => { if (el) el.indeterminate = someChecked && !allChecked }}
                    onChange={() => toggleAll(subIds)}
                    onClick={e => e.stopPropagation()}
                    style={{ flexShrink: 0, width: 15, height: 15, cursor: 'pointer' }}
                  />
                  <span style={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: 13, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {phaseName}
                  </span>
                  {selectedCount > 0 && (
                    <span style={{ flexShrink: 0, fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 99, background: '#7ab533', color: '#fff' }}>
                      {selectedCount} selected
                    </span>
                  )}
                  <span style={{ flexShrink: 0, fontSize: 11, color: 'rgba(255,255,255,0.45)', marginLeft: 6 }}>
                    {subs.length} sub-phase{subs.length !== 1 ? 's' : ''}
                  </span>
                </div>
                {/* Sub-phases — shown once this phase is expanded */}
                {!isCollapsed && subs.map(sub => (
                  <label
                    key={sub.subPhaseId}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 16px 7px 38px', cursor: 'pointer', borderTop: '1px solid #f0f4f8', background: '#fff' }}
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(sub.subPhaseId)}
                      onChange={() => toggleSub(sub.subPhaseId)}
                      style={{ flexShrink: 0, width: 15, height: 15 }}
                    />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: '#1e293b' }}>{sub.subPhaseName}</span>
                    {sub.tasks.length > 0 && (
                      <span style={{ flexShrink: 0, fontSize: 11, color: '#94a3b8' }}>{sub.tasks.length} task{sub.tasks.length !== 1 ? 's' : ''}</span>
                    )}
                  </label>
                ))}
              </div>
            )
          })}
        </div>

        <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0, gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span style={{ fontSize: 12, color: 'var(--muted)', flexShrink: 0 }}>{selected.size} sub-phase{selected.size !== 1 ? 's' : ''} selected</span>
            <button onClick={onAddBlank}
              title="For a genuinely custom one-off phase that isn't in Back Office at all"
              style={{ fontSize: 11, color: '#4a90a4', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline', padding: 0, whiteSpace: 'nowrap' }}>
              + Create blank phase instead
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <button className="btn-sm btn-outline" onClick={onClose}>Cancel</button>
            <button
              className="btn-sm btn-primary"
              disabled={selected.size === 0}
              onClick={() => onAdd(Array.from(selected))}
              style={{ opacity: selected.size === 0 ? 0.5 : 1 }}
            >
              + Add {selected.size > 0 ? selected.size : ''} to Quote
            </button>
          </div>
        </div>
        {!isMaximized && <ModalResizeHandle onMouseDown={onResizeMouseDown} />}
      </div>
    </div>
  )
}

// ── Sub-phase block component ─────────────────────────────────────────────────
interface SubPhaseBlockProps {
  p: QuotePhase
  pi: number
  markup: number
  vatOn: boolean
  collapsed: boolean
  onToggleCollapse: () => void
  onUpdatePhaseName: (id: number, name: string) => void
  onRemovePhase: (id: number) => void
  onUpdatePhase: (updated: QuotePhase) => void
  onSaveToBO: () => void
}

function SubPhaseBlock({ p, pi, markup, collapsed, onToggleCollapse, onUpdatePhaseName, onRemovePhase, onUpdatePhase, onSaveToBO }: SubPhaseBlockProps) {
  const subSell = calcPhaseSell(p, markup)
  const hasEstimatorItems = (p.estimatorItems?.length ?? 0) > 0

  return (
    <div className="phase-block" style={{ borderRadius: p.parentPhase ? '0' : undefined, marginBottom: 2 }}>
      <div className="phase-hd" style={{ background: '#f7f9f7', borderTop: '1px solid #e8ede8' }}>
        {/* Collapse / expand toggle */}
        <button
          onClick={onToggleCollapse}
          title={collapsed ? 'Expand phase' : 'Collapse phase'}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'var(--muted)', fontSize: 10, padding: '0 2px',
            lineHeight: 1, flexShrink: 0,
          }}
        >
          {collapsed ? '▶' : '▼'}
        </button>
        <span style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 600, minWidth: 16 }}>{pi + 1}.</span>
        <input value={p.phase} onChange={e => onUpdatePhaseName(p.id, e.target.value)} style={{ fontSize: 13 }} />
        <span className="mono" style={{ fontSize: 11, color: 'var(--slate)', fontWeight: 600, minWidth: 70, textAlign: 'right' }}>{fmt(subSell)}</span>
        {hasEstimatorItems && (
          <button
            onClick={onSaveToBO}
            title="Save these rates back to your Back Office defaults"
            style={{
              background: 'none', border: '1px solid #bfdbfe', borderRadius: 4,
              color: '#3b82f6', fontSize: 10, padding: '1px 6px', cursor: 'pointer',
              fontWeight: 600, whiteSpace: 'nowrap', lineHeight: 1.4,
            }}
          >💾 BO</button>
        )}
        <button className="rm-btn" onClick={() => onRemovePhase(p.id)} title="Remove this sub-phase">×</button>
      </div>

      {/* Cost breakdown — estimator is the sole pricing engine */}
      {!collapsed && (
        <EstimatorBreakdown phase={p} onUpdatePhase={onUpdatePhase} markup={markup} />
      )}
    </div>
  )
}
