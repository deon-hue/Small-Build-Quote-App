'use client'

/**
 * QuoteWorkspace — clean 5-level hierarchical quote builder.
 *
 * Hierarchy:
 *   Phase (parentPhase)
 *     Area/Room (roomLabel)
 *       Sub-phase (phase)
 *         Task (taskGroup)
 *           Cost row (QuoteItem)
 *
 * Works for all data sources: takeoff import, AI-generated, manual.
 */

import React, { useState, useCallback, useEffect, useRef } from 'react'
import NumInput from '@/components/NumInput'
import type { QuotePhase, QuoteItem, QuoteProduct, QuotePlantItem, QuoteMiscItem } from '@/lib/types'
import type { BOLabourTrade, BOProduct, BOPlantItem, BOPhase, BOSubPhase, BOTask } from '@/lib/back-office-types'
import { fmt, calcPhase, calcPhaseSell, calcMiscItemSell, phaseMarkup } from '@/lib/utils'
import { useSpeechToText } from './useSpeechToText'
import ReviewNotes from './ReviewNotes'
import QuoteBreakdownCards from './QuoteBreakdownCards'
import ProductPicker      from '@/components/ProductPicker'
import PlantPicker        from '@/components/PlantPicker'
import PhaseReviewModal   from '@/components/PhaseReviewModal'
import { BUILT_ASSEMBLY_CANON_IDS, AssemblyIconGlyph, type AssemblySaveResult } from '@/lib/built-assemblies'
import type { ElectricsSavedState } from '@/lib/electrics-units'
import ElectricalScheduleButton from '@/components/ElectricalScheduleButton'
import { MaterialsListButtons } from '@/components/assembly-ui'
import { SharedWallAreasProvider } from '@/components/TilingShareContext'
import { sharedWallRoomsFrom, sharedPrepFloorsFrom } from '@/lib/tiling-share'
import { assemblyLinesToItems, profitPctOf } from '@/lib/assembly-quote-items'
import { isRetiredSubPhase } from '@/lib/retired-subphases'
import { replacedSubPhaseIds } from '@/lib/ai-calc-first'
import MovableBox from '@/components/MovableBox'

// ── IDs ────────────────────────────────────────────────────────────────────────
let _id = Date.now()
const uid = () => ++_id

// Placeholder labels given to rows that have no description. They're display fallbacks only, so
// anything deriving a real "task name" from row descriptions must skip them.
const GENERIC_ITEM_LABELS: Record<string, string> = {
  labour: 'Labour', materials: 'Materials', plant: 'Plant Work',
  subcontractors: 'Subcontractor Work', other: 'Other Cost',
}
const isGenericLabel = (d?: string) =>
  !d?.trim() || d.trim() === 'Item' || Object.values(GENERIC_ITEM_LABELS).includes(d.trim())

// Backfill descriptions for items missing them (match against boTasks by cost)
function backfillItemDescriptions(phases: QuotePhase[], boTasks: BOTask[]): QuotePhase[] {
  return phases.map(p => ({
    ...p,
    items: p.items.map(i => {
      if (i.desc) return i
      // Try to find matching back office task by boTaskId
      if (i.boTaskId) {
        const match = boTasks.find(t => t.id === i.boTaskId)
        if (match) return { ...i, desc: match.name }
      }
      // Legacy rows with no boTaskId: guess the task from its costs — but only when the row
      // has a real cost AND exactly one task matches. A blank row (all costs 0) used to match
      // whichever zero-cost Back Office task came first, so every empty row in a new or
      // task-less sub-phase (e.g. an Allowance sub-phase) got labelled with that task's name,
      // like "Combi boiler (supply & commission)".
      const hasCost = (i.labour ?? 0) > 0 || (i.materials ?? 0) > 0 || (i.plantHire ?? 0) > 0 ||
        (i.subcontractors ?? 0) > 0 || (i.other ?? 0) > 0
      if (hasCost) {
        const costMatches = boTasks.filter(t =>
          t.labour_cost === i.labour && t.materials_cost === i.materials &&
          t.plant_cost === i.plantHire && t.subcontract_cost === i.subcontractors &&
          t.other_cost === i.other
        )
        if (costMatches.length === 1) return { ...i, desc: costMatches[0].name }
      }
      // Fallback: generate label from itemType
      return { ...i, desc: (i.itemType ? GENERIC_ITEM_LABELS[i.itemType] : undefined) || 'Item' }
    })
  }))
}

/**
 * Pulls the current name/description and pricing from Back Office into every
 * item/product/plant-line in this quote that's linked to a Back Office record
 * (boTaskId/boProductId/boPlantId) — a manual, whole-quote action the user
 * triggers explicitly (nothing here runs automatically, and it never touches
 * any other quote). Quantity/unit are left alone — that's specific to this
 * job, not a Back Office fact. Items never linked to Back Office (typed by
 * hand) are untouched, since there's nothing to refresh them from.
 */
function refreshFromBackOffice(
  phases: QuotePhase[],
  boTasks: BOTask[],
  boProducts: BOProduct[],
  boPlantItems: BOPlantItem[],
): { phases: QuotePhase[]; updatedCount: number } {
  let updatedCount = 0
  const newPhases = phases.map(p => {
    // A Back Office task lands in a quote one of two ways: as a single row
    // holding all 5 costs (the manual "+ Add" picker), or as up to 5 sibling
    // rows sharing the same boTaskId + taskGroup, each holding only ONE
    // category — the exploded pattern used for AI-generated and electrical
    // items, where the other 4 rows sit at quantity 0 as placeholders.
    // Refreshing a sibling row must only touch its own matching field:
    // calcItem() treats an explicit quantity of 0 as 1 for costing, so
    // writing a real cost into every sibling (not just the one that's meant
    // to carry it) silently multiplies that item's true cost by up to 5x.
    const siblingKey = (i: QuoteItem) => `${i.boTaskId ?? ''}::${i.taskGroup ?? ''}`
    const siblingCount = new Map<string, number>()
    for (const i of p.items) {
      if (!i.boTaskId) continue
      siblingCount.set(siblingKey(i), (siblingCount.get(siblingKey(i)) ?? 0) + 1)
    }
    return {
    ...p,
    items: p.items.map(i => {
      if (!i.boTaskId) return i
      const task = boTasks.find(t => t.id === i.boTaskId)
      if (!task) return i
      updatedCount++
      const isSibling = (siblingCount.get(siblingKey(i)) ?? 1) > 1
      if (isSibling && i.itemType) {
        // Zero every category first, then set only this row's own — a
        // sibling row's non-matching fields should always be 0 by
        // definition, so this also self-heals a row that a previous,
        // buggy refresh had already miscategorised.
        const base = {
          ...i, desc: task.name, notes: task.description || '',
          labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0,
        }
        switch (i.itemType) {
          case 'labour':         return { ...base, labour: task.labour_cost || 0 }
          case 'materials':      return { ...base, materials: task.materials_cost || 0 }
          case 'plant':          return { ...base, plantHire: task.plant_cost || 0 }
          case 'subcontractors': return { ...base, subcontractors: task.subcontract_cost || 0 }
          case 'other':          return { ...base, other: task.other_cost || 0 }
          default:               return base
        }
      }
      return {
        ...i,
        desc: task.name,
        notes: task.description || '',
        labour: task.labour_cost || 0,
        materials: task.materials_cost || 0,
        plantHire: task.plant_cost || 0,
        subcontractors: task.subcontract_cost || 0,
        other: task.other_cost || 0,
      }
    }),
    products: (p.products ?? []).map(pr => {
      if (!pr.boProductId) return pr
      const bp = boProducts.find(b => b.id === pr.boProductId)
      if (!bp) return pr
      updatedCount++
      const costPrice = bp.default_cost
      const sellPrice = +(costPrice * (1 + (bp.markup_pct ?? 0) / 100)).toFixed(2)
      return { ...pr, name: bp.name, costPrice, sellPrice, supplier: bp.supplier || pr.supplier, wastePercent: bp.waste_pct || pr.wastePercent }
    }),
    plantItems: (p.plantItems ?? []).map(pl => {
      if (!pl.boPlantId) return pl
      const bp = boPlantItems.find(b => b.id === pl.boPlantId)
      if (!bp) return pl
      updatedCount++
      const costPrice = bp.default_cost
      const sellPrice = +(costPrice * (1 + (bp.markup_pct ?? 0) / 100)).toFixed(2)
      return { ...pl, name: bp.name, costPrice, sellPrice }
    }),
  }
  })
  return { phases: newPhases, updatedCount }
}

// ── Cost helpers ───────────────────────────────────────────────────────────────
const ITEM_TYPES = ['labour','materials','plant','subcontractors','other'] as const
type ItemType = typeof ITEM_TYPES[number]

const TYPE_LABEL: Record<ItemType, string> = {
  labour: 'Labour', materials: 'Materials', plant: 'Plant',
  subcontractors: 'Subcontract', other: 'Other',
}
const TYPE_COLOR: Record<ItemType, { bg: string; text: string }> = {
  labour:         { bg: '#fef3c7', text: '#92400e' },
  materials:      { bg: '#dbeafe', text: '#1d4ed8' },
  plant:          { bg: '#f3e8ff', text: '#7c3aed' },
  subcontractors: { bg: '#fee2e2', text: '#991b1b' },
  other:          { bg: '#f1f5f9', text: '#475569' },
}

// Card-style presentation for each cost category (accordion tiles)
const CARD_META: Record<ItemType, { icon: string; label: string; accent: string; bg: string; border: string }> = {
  labour:         { icon: '🔨', label: 'Labour',          accent: '#92400e', bg: '#fffbeb', border: '#fde68a' },
  materials:      { icon: '📦', label: 'Materials',       accent: '#1d4ed8', bg: '#eff6ff', border: '#bfdbfe' },
  plant:          { icon: '🚜', label: 'Plant',           accent: '#7c3aed', bg: '#faf5ff', border: '#e9d5ff' },
  subcontractors: { icon: '👷', label: 'Subcontractors',  accent: '#991b1b', bg: '#fef2f2', border: '#fecaca' },
  other:          { icon: '📋', label: 'Other',           accent: '#475569', bg: '#f8fafc', border: '#e2e8f0' },
}

function itemCost(i: QuoteItem): number {
  if (i.enabled === false) return 0
  const base = (i.labour ?? 0) + (i.materials ?? 0) + (i.plantHire ?? 0) + (i.subcontractors ?? 0) + (i.other ?? 0)
  return base * Math.max(i.qty ?? 1, 1)
}
function phaseSell(p: QuotePhase, markup: number): number {
  return calcPhaseSell(p, markup)
}
function fmt2(n: number) { return n.toFixed(2) }

// ── Hierarchy builders ─────────────────────────────────────────────────────────

/** Ordered unique values preserving insertion order */
function ordered<T>(arr: T[]): T[] {
  return [...new Set(arr)]
}

function getMainPhases(phases: QuotePhase[]): string[] {
  return ordered(phases.map(p => p.parentPhase || '(No Phase)'))
}
function getRoomLabels(phases: QuotePhase[], mainPhase: string): string[] {
  const sub = phases.filter(p => (p.parentPhase || '(No Phase)') === mainPhase)
  return ordered(sub.map(p => p.roomLabel || ''))
}
function getSubPhases(phases: QuotePhase[], mainPhase: string, room: string): QuotePhase[] {
  return phases.filter(p =>
    (p.parentPhase || '(No Phase)') === mainPhase &&
    (p.roomLabel || '') === room
  )
}
function getTaskGroups(items: QuoteItem[]): string[] {
  return ordered(items.map(i => i.taskGroup || ''))
}
function getItemsInTask(items: QuoteItem[], tg: string): QuoteItem[] {
  return items.filter(i => (i.taskGroup || '') === tg)
}

// ── Totals ─────────────────────────────────────────────────────────────────────
function taskTotal(items: QuoteItem[], tg: string, markup: number): number {
  const cost = getItemsInTask(items, tg).reduce((s, i) => s + itemCost(i), 0)
  return +(cost * (1 + markup / 100)).toFixed(2)
}
function productLineSell(prod: QuoteProduct): number {
  if (prod.enabled === false) return 0
  return +(prod.sellPrice * prod.qty).toFixed(2)
}

function plantLineSell(pl: QuotePlantItem): number {
  if (pl.enabled === false) return 0
  return +(pl.sellPrice * pl.qty).toFixed(2)
}

function miscLineSell(mi: QuoteMiscItem): number {
  if (mi.enabled === false) return 0
  return +calcMiscItemSell(mi).toFixed(2)
}

function subPhaseTotalSell(p: QuotePhase, markup: number): number {
  // products and plantItems are now included in calcPhaseSell (via phaseSell)
  // so we must NOT add them again here — they were previously double-counted.
  return +phaseSell(p, markup).toFixed(2)
}
function roomTotalSell(phases: QuotePhase[], mainPhase: string, room: string, markup: number): number {
  return getSubPhases(phases, mainPhase, room).reduce((s, p) => s + phaseSell(p, markup), 0)
}
function mainPhaseTotalSell(phases: QuotePhase[], mainPhase: string, markup: number): number {
  return phases.filter(p => (p.parentPhase || '(No Phase)') === mainPhase)
    .reduce((s, p) => s + phaseSell(p, markup), 0)
}

// ── Shared styles ──────────────────────────────────────────────────────────────
const fldStyle: React.CSSProperties = {
  background: 'transparent', border: 'none', outline: 'none',
  fontFamily: 'inherit', fontSize: 'inherit', color: 'inherit',
  width: '100%', padding: 0,
}
const cellInp: React.CSSProperties = {
  width: '100%', background: 'transparent', border: 'none', outline: 'none',
  fontFamily: 'monospace', fontSize: 12, textAlign: 'right', padding: '2px 4px',
  borderRadius: 3,
}
const addBtn: React.CSSProperties = {
  background: 'transparent', border: '1px dashed #94a3b8', borderRadius: 4,
  color: '#64748b', fontSize: 11, cursor: 'pointer', padding: '3px 8px',
  display: 'inline-flex', alignItems: 'center', gap: 3,
}
const iconBtn = (color = '#64748b'): React.CSSProperties => ({
  background: 'none', border: 'none', cursor: 'pointer', color, fontSize: 13,
  padding: '1px 5px', borderRadius: 3, lineHeight: 1,
})

// ── Cost row ──────────────────────────────────────────────────────────────────

// ── Labour rate helpers (shared with BO task editor) ──────────────────────────
type LabourRateType = 'hourly' | 'half_day' | 'day'
const LABOUR_RATE_LABELS: Record<LabourRateType, string> = { hourly: 'Hourly', half_day: 'Half Day', day: 'Day' }
const LABOUR_QTY_LABELS:  Record<LabourRateType, string> = { hourly: 'hrs', half_day: 'half-days', day: 'days' }

function boLabourRate(trade: BOLabourTrade, rt: LabourRateType): number {
  if (rt === 'day')      return trade.day_rate
  if (rt === 'half_day') return trade.half_day_rate_override ?? +(trade.day_rate / 2).toFixed(2)
  return +(trade.day_rate / 8).toFixed(2)
}

interface CostRowProps {
  item: QuoteItem
  isLocked: boolean
  onUpdate: (item: QuoteItem) => void
  onDelete: () => void
  onDuplicate: () => void
  isFirst: boolean
  labourTrades?: BOLabourTrade[]
  boProducts?: BOProduct[]
  boPlantItems?: BOPlantItem[]
  /** When set, the row's category is fixed by the parent card — hides the category dropdown. */
  lockCategory?: boolean
}

function CostRow({ item, isLocked, onUpdate, onDelete, onDuplicate, isFirst, labourTrades = [], lockCategory = false }: CostRowProps) {
  const cat      = (item.itemType ?? 'other') as ItemType
  const cs       = TYPE_COLOR[cat]
  const enabled  = item.enabled !== false   // default true
  const cost     = itemCost(item)           // returns 0 when disabled
  const rawCost  = ((item.labour ?? 0) + (item.materials ?? 0) + (item.plantHire ?? 0) + (item.subcontractors ?? 0) + (item.other ?? 0)) * Math.max(item.qty ?? 1, 1)
  const isLabour = cat === 'labour'

  // Labour picker state (local — doesn't need to persist)
  const [showPicker,   setShowPicker]   = useState(false)

  // Multi-trade lines — each line is one trade × rate × qty × workers
  interface TradeLine { id: number; tradeId: string; rateType: LabourRateType; qty: number; workers: number }
  const [tradeLines, setTradeLines] = useState<TradeLine[]>([
    { id: 1, tradeId: labourTrades[0]?.id ?? '', rateType: 'day', qty: 1, workers: 1 }
  ])
  let tlCounter = tradeLines.length + 1

  // Local trade list — starts from prop, grows when user adds a new trade inline
  const [localTrades,  setLocalTrades]  = useState<typeof labourTrades>(labourTrades)
  // New-trade inline form
  const [addingTrade,  setAddingTrade]  = useState(false)
  const [newTradeName, setNewTradeName] = useState('')
  const [newTradeRate, setNewTradeRate] = useState<number>(200)
  const [savingTrade,  setSavingTrade]  = useState(false)

  function tradeLineTotal(tl: TradeLine): number {
    const trade = localTrades.find(t => t.id === tl.tradeId)
    if (!trade) return 0
    return +(boLabourRate(trade, tl.rateType) * tl.qty * tl.workers).toFixed(2)
  }
  const pickedTotal = +tradeLines.reduce((s, tl) => s + tradeLineTotal(tl), 0).toFixed(2)

  function updateTradeLine(id: number, patch: Partial<TradeLine>) {
    setTradeLines(prev => prev.map(tl => tl.id === id ? { ...tl, ...patch } : tl))
  }
  function removeTradeLine(id: number) {
    setTradeLines(prev => prev.length > 1 ? prev.filter(tl => tl.id !== id) : prev)
  }
  function addTradeLine() {
    setTradeLines(prev => [...prev, { id: tlCounter++, tradeId: localTrades[0]?.id ?? '', rateType: 'day', qty: 1, workers: 1 }])
  }

  async function saveNewTrade() {
    if (!newTradeName.trim()) return
    setSavingTrade(true)
    try {
      const { createClient } = await import('@/lib/supabase/client')
      const sb = createClient()
      const { data: { user } } = await sb.auth.getUser()
      if (!user) return
      const { data, error } = await sb.from('bo_labour_trades').insert({
        user_id: user.id,
        name: newTradeName.trim(),
        day_rate: newTradeRate,
        half_day_rate_override: null,
        markup_pct: 20,
        active: true,
        display_order: 999,
      }).select().single()
      if (error || !data) return
      const newTrade = data as typeof labourTrades[0]
      setLocalTrades(prev => [...prev, newTrade])
      // Auto-select the new trade in the last line
      setTradeLines(prev => prev.map((tl, i) => i === prev.length - 1 ? { ...tl, tradeId: newTrade.id } : tl))
      setAddingTrade(false)
      setNewTradeName('')
      setNewTradeRate(200)
    } finally { setSavingTrade(false) }
  }

  function applyPicker() {
    if (tradeLines.length === 0) return
    const noteParts = tradeLines.map(tl => {
      const trade = localTrades.find(t => t.id === tl.tradeId)
      if (!trade) return null
      const rate = boLabourRate(trade, tl.rateType)
      const unit = tl.rateType === 'hourly' ? 'hr' : tl.rateType === 'half_day' ? 'half-day' : 'day'
      const suffix = tl.workers > 1 ? ` × ${tl.workers} workers` : ''
      return `${trade.name} £${rate.toFixed(2)}/${unit} × ${tl.qty}${suffix} = £${tradeLineTotal(tl).toFixed(2)}`
    }).filter(Boolean)
    const firstTrade = localTrades.find(t => t.id === tradeLines[0]?.tradeId)
    onUpdate({
      ...item,
      labour: pickedTotal,
      qty: 1,
      desc: item.desc || (tradeLines.length === 1 && firstTrade ? firstTrade.name : 'Labour'),
      notes: noteParts.join(' | '),
    })
    setShowPicker(false)
  }

  function setField<K extends keyof QuoteItem>(k: K, v: QuoteItem[K]) {
    onUpdate({ ...item, [k]: v })
  }
  function setNum(k: 'labour' | 'materials' | 'plantHire' | 'subcontractors' | 'other', raw: string) {
    setField(k, +raw || 0)
  }

  const catKey: 'labour' | 'materials' | 'plantHire' | 'subcontractors' | 'other' =
    cat === 'plant' ? 'plantHire' : cat as 'labour' | 'materials' | 'subcontractors' | 'other'

  return (
    <>
    <tr style={{ borderBottom: showPicker ? 'none' : '1px solid #f1f5f9', opacity: enabled ? 1 : 0.45 }}>

      {/* Col 0: Toggle — 24px */}
      <td style={{ padding: '5px 4px', width: 24, verticalAlign: 'top', paddingTop: 7 }}>
        <button
          onClick={() => setField('enabled', !enabled)}
          disabled={isLocked}
          title={enabled ? 'Exclude from total' : 'Include in total'}
          style={{
            background: 'none', border: 'none', cursor: isLocked ? 'default' : 'pointer',
            fontSize: 13, lineHeight: 1, padding: 0, color: enabled ? '#22c55e' : '#cbd5e1',
          }}
        >
          {enabled ? '●' : '○'}
        </button>
      </td>

      {/* Col 1: Category chip — fixed 76px (hidden when the card already fixes the category) */}
      {!lockCategory && (
        <td style={{ padding: '5px 6px', width: 76, verticalAlign: 'top', paddingTop: 7 }}>
          <select value={cat} disabled={isLocked}
            onChange={e => setField('itemType', e.target.value as ItemType)}
            style={{ fontSize: 10, fontWeight: 700, padding: '2px 4px', borderRadius: 4,
              border: 'none', cursor: 'pointer', background: enabled ? cs.bg : '#f1f5f9', color: enabled ? cs.text : '#94a3b8',
              width: '100%', outline: 'none' }}>
            {ITEM_TYPES.map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </select>
        </td>
      )}

      {/* Col 2: Description + notes sub-line — flex grows */}
      <td style={{ padding: '4px 8px', verticalAlign: 'top' }}>
        <input
          style={{ ...fldStyle, fontSize: 12, width: '100%', display: 'block' }}
          value={item.desc} readOnly={isLocked}
          onChange={e => setField('desc', e.target.value)}
          placeholder={TYPE_LABEL[cat] || 'Description'}
          title={item.desc || TYPE_LABEL[cat]}
        />
        {/* Notes as subtle sub-line — avoids a whole extra column */}
        {(item.notes || !isLocked) && (
          <input
            style={{ ...fldStyle, fontSize: 10, color: '#94a3b8', width: '100%', display: 'block', marginTop: 1 }}
            value={item.notes} readOnly={isLocked}
            onChange={e => setField('notes', e.target.value)}
            placeholder={isLocked ? '' : 'Notes…'}
          />
        )}
      </td>

      {/* Col 3: Qty — 52px */}
      <td style={{ padding: '5px 4px', width: 52, verticalAlign: 'top' }}>
        <NumInput type="number"
          style={{ ...cellInp, width: '100%' }}
          value={item.qty} readOnly={isLocked}
          onChange={e => setField('qty', +e.target.value || 0)} />
      </td>

      {/* Col 4: Unit — 40px */}
      <td style={{ padding: '5px 4px', width: 40, verticalAlign: 'top' }}>
        <input
          style={{ ...fldStyle, fontSize: 11, textAlign: 'center', color: '#64748b' }}
          value={item.unit} readOnly={isLocked}
          onChange={e => setField('unit', e.target.value)} />
      </td>

      {/* Col 5: Rate — 88px (+ 🔨 for labour) */}
      <td style={{ padding: '5px 4px', width: 88, verticalAlign: 'top' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <span style={{ position: 'absolute', left: 4, top: '50%', transform: 'translateY(-50%)', fontSize: 10, color: '#cbd5e1', pointerEvents: 'none' }}>£</span>
            <NumInput type="number"
              style={{ ...cellInp, paddingLeft: 14, width: '100%' }}
              value={item[catKey] ?? 0} readOnly={isLocked}
              onChange={e => setNum(catKey, e.target.value)} />
          </div>
          {isLabour && !isLocked && (
            <button onClick={() => setShowPicker(p => !p)}
              title="Use Back Office labour rate"
              style={{ background: showPicker ? '#fef3c7' : 'transparent', border: `1px solid ${showPicker ? '#f59e0b' : '#e2e8f0'}`, borderRadius: 4, fontSize: 11, cursor: 'pointer', padding: '1px 3px', color: showPicker ? '#92400e' : '#94a3b8', flexShrink: 0, lineHeight: 1.4 }}>
              🔨
            </button>
          )}
        </div>
      </td>

      {/* Col 6: Total — 80px, right-aligned */}
      <td style={{ padding: '5px 6px', width: 80, textAlign: 'right', verticalAlign: 'top',
        fontFamily: 'monospace', fontSize: 12, whiteSpace: 'nowrap' }}>
        {!enabled && rawCost > 0 ? (
          <span style={{ textDecoration: 'line-through', color: '#cbd5e1' }}>£{fmt2(rawCost)}</span>
        ) : cost > 0 ? (
          <span style={{ fontWeight: 700, color: '#1e293b' }}>£{fmt2(cost)}</span>
        ) : '—'}
      </td>

      {/* Col 7: Actions — 36px */}
      {!isLocked ? (
        <td style={{ padding: '4px 2px', width: 36, textAlign: 'right', verticalAlign: 'top', whiteSpace: 'nowrap' }}>
          <button onClick={onDuplicate} style={iconBtn()} title="Duplicate">⧉</button>
          <button onClick={onDelete} style={iconBtn('#e74c3c')} title="Delete">×</button>
        </td>
      ) : <td />}
    </tr>

    {/* Labour rate picker — expands below the row when 🔨 is clicked */}
    {isLabour && showPicker && (
      <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
        <td colSpan={8} style={{ padding: '0 6px 10px 6px', background: '#fffbeb' }}>
          <div style={{ paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>

            {/* Column headers */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px 64px 56px 80px 24px', gap: 6, paddingLeft: 2, paddingRight: 2 }}>
              {['Trade', 'Rate', 'Qty', 'Workers', 'Total', ''].map(h => (
                <div key={h} style={{ fontSize: 9, color: '#92400e', textTransform: 'uppercase', letterSpacing: 0.5 }}>{h}</div>
              ))}
            </div>

            {/* One row per trade line */}
            {tradeLines.map(tl => {
              const trade = localTrades.find(t => t.id === tl.tradeId)
              const lineTotal = tradeLineTotal(tl)
              return (
                <div key={tl.id} style={{ display: 'grid', gridTemplateColumns: '1fr 90px 64px 56px 80px 24px', gap: 6, alignItems: 'center' }}>
                  <select value={tl.tradeId} onChange={e => updateTradeLine(tl.id, { tradeId: e.target.value })}
                    style={{ padding: '4px 6px', border: '1px solid #f59e0b', borderRadius: 5, fontSize: 12, background: '#fff', width: '100%' }}>
                    {localTrades.map(t => <option key={t.id} value={t.id}>{t.name} — £{t.day_rate}/day</option>)}
                  </select>
                  <select value={tl.rateType} onChange={e => updateTradeLine(tl.id, { rateType: e.target.value as LabourRateType })}
                    style={{ padding: '4px 6px', border: '1px solid #f59e0b', borderRadius: 5, fontSize: 12, background: '#fff', width: '100%' }}>
                    {(Object.keys(LABOUR_RATE_LABELS) as LabourRateType[]).map(rt => (
                      <option key={rt} value={rt}>{LABOUR_RATE_LABELS[rt]} £{trade ? boLabourRate(trade, rt).toFixed(0) : '—'}</option>
                    ))}
                  </select>
                  <NumInput type="number" min={0} step={0.5} value={tl.qty}
                    onChange={e => updateTradeLine(tl.id, { qty: Math.max(0, +e.target.value) })}
                    style={{ padding: '4px 6px', border: '1px solid #f59e0b', borderRadius: 5, fontSize: 12, width: '100%' }} />
                  <NumInput type="number" min={1} step={1} value={tl.workers}
                    onChange={e => updateTradeLine(tl.id, { workers: Math.max(1, +e.target.value) })}
                    style={{ padding: '4px 6px', border: '1px solid #f59e0b', borderRadius: 5, fontSize: 12, width: '100%' }} />
                  <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: '#92400e' }}>£{lineTotal.toFixed(2)}</span>
                  <button onClick={() => removeTradeLine(tl.id)} disabled={tradeLines.length === 1}
                    style={{ background: 'none', border: 'none', cursor: tradeLines.length > 1 ? 'pointer' : 'default', color: tradeLines.length > 1 ? '#ef4444' : '#d1d5db', fontSize: 14, lineHeight: 1, padding: 0 }}>×</button>
                </div>
              )
            })}

            {/* Add trade line + new trade form */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
              <button onClick={addTradeLine}
                style={{ padding: '4px 10px', border: '1px dashed #f59e0b', borderRadius: 5, background: '#fff', fontSize: 11, cursor: 'pointer', color: '#92400e', fontWeight: 600 }}>
                + Add Trade
              </button>
              <button onClick={() => setAddingTrade(a => !a)}
                style={{ padding: '4px 8px', border: '1px solid #f59e0b', borderRadius: 5, background: addingTrade ? '#fef3c7' : '#fff', fontSize: 11, cursor: 'pointer', color: '#92400e', fontWeight: 600 }}>
                + New Trade
              </button>
              <div style={{ flex: 1 }} />
              <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 14, color: '#92400e' }}>Total £{pickedTotal.toFixed(2)}</span>
              <button onClick={applyPicker}
                style={{ padding: '5px 14px', background: '#f59e0b', border: 'none', borderRadius: 5, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                Apply
              </button>
              <button onClick={() => setShowPicker(false)}
                style={{ padding: '5px 8px', background: 'transparent', border: '1px solid #d1d5db', borderRadius: 5, fontSize: 12, cursor: 'pointer', color: '#6b7280' }}>
                Cancel
              </button>
            </div>

            {/* Inline new-trade form */}
            {addingTrade && (
              <div style={{ padding: '8px 10px', background: '#fff', border: '1px solid #f59e0b', borderRadius: 6, display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 9, color: '#92400e', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 }}>Trade Name</div>
                  <input autoFocus value={newTradeName} onChange={e => setNewTradeName(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') saveNewTrade(); if (e.key === 'Escape') setAddingTrade(false) }}
                    placeholder="e.g. Bricklayer"
                    style={{ padding: '4px 7px', border: '1px solid #f59e0b', borderRadius: 5, fontSize: 12, width: 140, outline: 'none' }} />
                </div>
                <div>
                  <div style={{ fontSize: 9, color: '#92400e', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 }}>Day Rate (£)</div>
                  <NumInput type="number" min={0} step={10} value={newTradeRate} onChange={e => setNewTradeRate(+e.target.value)}
                    style={{ padding: '4px 7px', border: '1px solid #f59e0b', borderRadius: 5, fontSize: 12, width: 80, outline: 'none' }} />
                </div>
                <button onClick={saveNewTrade} disabled={savingTrade || !newTradeName.trim()}
                  style={{ padding: '5px 12px', background: '#f59e0b', border: 'none', borderRadius: 5, color: '#fff', fontSize: 12, fontWeight: 700, cursor: savingTrade ? 'wait' : 'pointer' }}>
                  {savingTrade ? 'Saving…' : 'Save Trade'}
                </button>
                <button onClick={() => setAddingTrade(false)}
                  style={{ padding: '5px 8px', background: 'transparent', border: '1px solid #d1d5db', borderRadius: 5, fontSize: 12, cursor: 'pointer', color: '#6b7280' }}>
                  Cancel
                </button>
              </div>
            )}
          </div>
        </td>
      </tr>
    )}
    </>
  )
}

// ── Task group (Level 4) ───────────────────────────────────────────────────────

interface TaskGroupProps {
  tg: string
  items: QuoteItem[]
  markup: number
  isLocked: boolean
  collapsed: Set<string>
  colKey: string
  toggle: (k: string) => void
  onUpdateItem: (item: QuoteItem) => void
  onDeleteItem: (id: number) => void
  onDuplicateItem: (item: QuoteItem) => void
  onAddRow: (tg: string, type: ItemType) => void
  onRenameTask: (oldName: string, newName: string) => void
  onDeleteTask: (tg: string) => void
  labourTrades?: BOLabourTrade[]
  boProducts?: BOProduct[]
  boPlantItems?: BOPlantItem[]
  /** When set, all rows in this task are one fixed category (hides the per-row dropdown & limits add buttons). */
  lockCategory?: ItemType
}

function TaskGroup({ tg, items, markup, isLocked, collapsed, colKey, toggle, onUpdateItem, onDeleteItem, onDuplicateItem, onAddRow, onRenameTask, onDeleteTask, labourTrades, boProducts, boPlantItems, lockCategory }: TaskGroupProps) {
  const open  = !collapsed.has(colKey)
  const cost  = items.reduce((s, i) => s + itemCost(i), 0)
  const sell  = +(cost * (1 + markup / 100)).toFixed(2)
  const hasName = !!tg

  return (
    <div style={{ marginBottom: 4 }}>
      {hasName && (
        <div
          style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '5px 8px 5px 16px',
            background: '#f0f4f0', borderRadius: 4,
            cursor: 'pointer', userSelect: 'none',
          }}
          onClick={() => toggle(colKey)}
        >
          <span style={{ fontSize: 11, color: '#94a3b8', width: 12 }}>{open ? '▾' : '▸'}</span>
          <input
            value={tg}
            readOnly={isLocked}
            onClick={e => e.stopPropagation()}
            onChange={e => onRenameTask(tg, e.target.value)}
            style={{ ...fldStyle, fontSize: 12, fontWeight: 600, color: '#374151', flex: 1 }}
          />
          <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#64748b', flexShrink: 0 }}>
            {sell > 0 ? `£${fmt2(sell)}` : '—'}
          </span>
          {!isLocked && (
            <button onClick={e => { e.stopPropagation(); onDeleteTask(tg) }} className="icon-btn-touch" style={iconBtn('#e74c3c')} title="Remove task">×</button>
          )}
        </div>
      )}

      {(!hasName || open) && (
        <div style={{ paddingLeft: hasName ? 12 : 0 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <tbody>
              {items.map(item => (
                <CostRow
                  key={item.id}
                  item={item}
                  isLocked={isLocked}
                  isFirst={false}
                  onUpdate={onUpdateItem}
                  onDelete={() => onDeleteItem(item.id)}
                  onDuplicate={() => onDuplicateItem(item)}
                  labourTrades={labourTrades}
                  boProducts={boProducts}
                  boPlantItems={boPlantItems}
                  lockCategory={!!lockCategory}
                />
              ))}
            </tbody>
          </table>
          {/* Add buttons. When the parent card fixes the category, only show a single
              "+ line" — and only for NAMED tasks (the card itself owns the ungrouped add). */}
          {!isLocked && (lockCategory
            ? hasName && (
                <div style={{ padding: '4px 0 2px' }}>
                  <button style={{ ...addBtn, fontSize: 10 }} onClick={() => onAddRow(tg, lockCategory)}>
                    + Line
                  </button>
                </div>
              )
            : (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', padding: '4px 0 2px' }}>
                {ITEM_TYPES.map(t => (
                  <button key={t} style={{ ...addBtn, fontSize: 10 }}
                    onClick={() => onAddRow(tg, t)}>
                    + {TYPE_LABEL[t]}
                  </button>
                ))}
              </div>
            ))}
        </div>
      )}
    </div>
  )
}

// ── Item status badge ─────────────────────────────────────────────────────────

// ── Source badge ──────────────────────────────────────────────────────────────

function SourceBadge({ source }: { source?: string }) {
  if (!source || source === 'manual') return null
  const config = {
    takeoff: { label: '📐 Takeoff', bg: '#eff6ff', text: '#1d4ed8' },
    ai:      { label: '✦ AI',      bg: '#fdf4ff', text: '#7c3aed' },
  }[source as 'takeoff' | 'ai']
  if (!config) return null
  return (
    <span style={{ fontSize: 9, fontWeight: 700, padding: '1px 6px', borderRadius: 3, background: config.bg, color: config.text, flexShrink: 0 }}>
      {config.label}
    </span>
  )
}

// ── Sub-phase block (Level 3) ──────────────────────────────────────────────────

interface SubPhaseBlockProps {
  p: QuotePhase
  markup: number
  jobType?: string
  isLocked: boolean
  collapsed: Set<string>
  toggle: (k: string) => void
  onUpdate: (p: QuotePhase) => void
  onDelete: () => void
  onDuplicate: () => void
  onAddTask: () => void
  onSaveToBO?: (p: QuotePhase) => void
  labourTrades?: BOLabourTrade[]
  boProducts?: BOProduct[]
  boPlantItems?: BOPlantItem[]
  boPhases?: BOPhase[]
  boSubPhases?: BOSubPhase[]
  boTasks?: BOTask[]
}

function SubPhaseBlock({ p, markup, jobType = '', isLocked, collapsed, toggle, onUpdate, onDelete, onDuplicate, onAddTask, onSaveToBO, labourTrades, boProducts = [], boPlantItems = [], boPhases = [], boSubPhases = [], boTasks = [] }: SubPhaseBlockProps) {
  const colKey = `sp_${p.id}`
  const open   = !collapsed.has(colKey)
  const sell   = subPhaseTotalSell(p, markup)
  const m      = p.meta?.measurements
  const [nameFocused, setNameFocused] = React.useState(false)
  // While the task name is being edited it shows exactly what is typed (even nothing); the fallback wording only shows when it isn't being edited
  const [nameDraft, setNameDraft] = React.useState<string | null>(null)

  // Say or type a few rough words about the work, then "Write it" has the AI turn them into the short scope-of-works description for the quote
  const [descBusy, setDescBusy] = React.useState(false)
  const [descMsg, setDescMsg] = React.useState('')
  const [descUndo, setDescUndo] = React.useState<string | null>(null)
  const pRef = React.useRef(p); pRef.current = p
  const onUpdateRef = React.useRef(onUpdate); onUpdateRef.current = onUpdate
  const dictBase = React.useRef(''); const dictLast = React.useRef('')
  const { listening: descListening, toggleMic: toggleDescMic } = useSpeechToText(t => {
    // the recogniser hands over everything it has heard in this go; if it restarted, what came before is kept
    if (t.length < dictLast.current.length) dictBase.current = (dictBase.current + ' ' + dictLast.current).trim()
    dictLast.current = t
    const text = (dictBase.current + ' ' + t).trim()
    setNameDraft(text)
    onUpdateRef.current({ ...pRef.current, taskName: text })
  })
  function startDescMic() {
    if (!descListening) { dictBase.current = (nameDraft ?? pRef.current.taskName ?? '').trim(); dictLast.current = ''; setDescMsg('') }
    toggleDescMic()
  }
  async function writeDescription() {
    const notes = (nameDraft ?? p.taskName ?? '').trim() || derivedTaskName
    if (!notes) { setDescMsg('Say or type a few words about the work first.'); return }
    setDescBusy(true); setDescMsg('')
    try {
      const res = await fetch('/api/describe-subphase', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes, phase: p.phase, parentPhase: p.parentPhase, jobType, roomLabel: p.roomLabel }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.description) { setDescMsg(data.error ?? 'The AI could not write that. Try again.'); return }
      setDescUndo(p.taskName ?? '')
      setNameDraft(null)
      onUpdate({ ...p, taskName: data.description })
    } catch {
      setDescMsg('The AI could not be reached. Check your connection and try again.')
    } finally { setDescBusy(false) }
  }

  // Task name shown to the user — priority order:
  //   1. Explicit p.taskName (user-edited or BO description)
  //   2. taskGroup values from cost rows (e.g. "Blockwork, DPC")
  //   3. desc from the first labour row (the most descriptive line)
  //   4. desc from any non-empty row
  const derivedTaskName =
    p.taskName?.trim() ||
    getTaskGroups(p.items).filter(Boolean).join(', ') ||
    p.items.find(i => i.itemType === 'labour' && !isGenericLabel(i.desc))?.desc?.trim() ||
    p.items.find(i => !isGenericLabel(i.desc))?.desc?.trim() ||
    ''

  // If this sub-phase came from a Back Office sub-phase that has a built assembly
  // calculator, offer a way to open it — see lib/built-assemblies.ts. Read-only for now:
  // the calculator's numbers don't write back into this sub-phase's items yet.
  const builtAssembly = React.useMemo(() => {
    const boSub = p.boSubPhaseId ? boSubPhases.find(sp => sp.id === p.boSubPhaseId) : undefined
    return boSub?.canonical_id ? BUILT_ASSEMBLY_CANON_IDS[boSub.canonical_id] : undefined
  }, [p.boSubPhaseId, boSubPhases])
  const [showAssemblyCalc, setShowAssemblyCalc] = useState(false)

  // Picker state
  const [showProductPicker, setShowProductPicker] = useState(false)
  const [showPlantPicker,   setShowPlantPicker]   = useState(false)
  // AI Review modal
  const [showReview,        setShowReview]        = useState(false)
  // Cost card modal
  const [openCard, setOpenCard] = useState<ItemType | null>(null)
  // Inline BO pickers inside the modal
  const [boMatSearch,   setBoMatSearch]   = useState('')
  const [boPlantSearch, setBoPlantSearch] = useState('')
  const [boLabourTrade, setBoLabourTrade] = useState('')
  const [boLabourRate,  setBoLabourRate]  = useState<'day' | 'half_day' | 'hourly'>('day')
  const [boLabourQty,   setBoLabourQty]   = useState(1)

  // Product CRUD
  function addProduct(prod: QuoteProduct) {
    onUpdate({ ...p, products: [...(p.products ?? []), prod] })
  }
  function updateProduct(prod: QuoteProduct) {
    onUpdate({ ...p, products: (p.products ?? []).map(pr => pr.id === prod.id ? prod : pr) })
  }
  function removeProduct(id: string) {
    onUpdate({ ...p, products: (p.products ?? []).filter(pr => pr.id !== id) })
  }
  function toggleProduct(id: string) {
    onUpdate({ ...p, products: (p.products ?? []).map(pr => pr.id === id ? { ...pr, enabled: pr.enabled === false ? true : false } : pr) })
  }

  // Plant CRUD
  function addPlant(pl: QuotePlantItem) {
    onUpdate({ ...p, plantItems: [...(p.plantItems ?? []), pl] })
  }
  function updatePlant(pl: QuotePlantItem) {
    onUpdate({ ...p, plantItems: (p.plantItems ?? []).map(x => x.id === pl.id ? pl : x) })
  }
  function removePlant(id: string) {
    onUpdate({ ...p, plantItems: (p.plantItems ?? []).filter(x => x.id !== id) })
  }
  function togglePlant(id: string) {
    onUpdate({ ...p, plantItems: (p.plantItems ?? []).map(x => x.id === id ? { ...x, enabled: x.enabled === false ? true : false } : x) })
  }

  // Misc item CRUD
  function addMiscItem() {
    const mi: QuoteMiscItem = { id: `${Date.now()}`, desc: '', cost: 0, markupPct: markup, enabled: true }
    onUpdate({ ...p, miscItems: [...(p.miscItems ?? []), mi] })
  }
  function updateMiscItem(mi: QuoteMiscItem) {
    onUpdate({ ...p, miscItems: (p.miscItems ?? []).map(x => x.id === mi.id ? mi : x) })
  }
  function removeMiscItem(id: string) {
    onUpdate({ ...p, miscItems: (p.miscItems ?? []).filter(x => x.id !== id) })
  }
  function toggleMiscItem(id: string) {
    onUpdate({ ...p, miscItems: (p.miscItems ?? []).map(x => x.id === id ? { ...x, enabled: x.enabled === false ? true : false } : x) })
  }

  // Mark phase as 'edited' when any cost field changes from a bo-default baseline
  function markEdited(updated: QuotePhase) {
    if (updated.itemStatus === 'bo-default') {
      return { ...updated, itemStatus: 'edited' as const }
    }
    return updated
  }

  function updateItem(item: QuoteItem) {
    onUpdate(markEdited({ ...p, items: p.items.map(i => i.id === item.id ? item : i) }))
  }
  function deleteItem(id: number) {
    onUpdate({ ...p, items: p.items.filter(i => i.id !== id) })
  }
  function duplicateItem(item: QuoteItem) {
    const idx = p.items.findIndex(i => i.id === item.id)
    const copy = { ...item, id: uid() }
    const next = [...p.items]
    next.splice(idx + 1, 0, copy)
    onUpdate({ ...p, items: next })
  }
  // A calculator's "Save & Price" replaces this sub-phase's items outright with its costed
  // lines — one QuoteItem per line, its cost in the single field matching its category (the
  // same "one category per row" shape used elsewhere, e.g. refreshFromBackOffice's siblings).
  function applyAssemblyCalculation(result: AssemblySaveResult) {
    const newItems: QuoteItem[] = assemblyLinesToItems(result.lines).map(i => ({ ...i, id: uid() }))
    onUpdate(markEdited({
      // A Task Name you typed over is kept; one still showing the calculator's own wording follows the calculator
      ...p, items: newItems, taskName: p.calcDescription !== undefined && p.taskName?.trim() && p.taskName !== p.calcDescription ? p.taskName : result.description, calcDescription: result.description, assemblyLines: result.lines,
      // Always set (even to undefined): re-saving a calculator that no longer writes a detail must not leave a stale one.
      scopeDetail: result.detail,
      // set (or cleared) every time: a roof saved again as a flat ceiling must lose the reminder
      vaultedCeiling: result.vaultedCeiling ? true : undefined,
      electricsState: result.state as ElectricsSavedState | undefined,
      calcState: result.calcState,
      // The calculator's profit % is this sub-phase's margin, applied like any other margin (not a cost row of its own)
      markupPct: result.profitPct ?? profitPctOf(result.lines),
      ...(result.location.trim() && { roomLabel: result.location.trim() }),
    }))
    setShowAssemblyCalc(false)
  }

  function addRow(tg: string, type: ItemType) {
    const newItem: QuoteItem = {
      id: uid(), desc: '', qty: 1, unit: 'item',
      labour: 0, materials: 0, plantHire: 0, subcontractors: 0, other: 0,
      notes: '', itemType: type, taskGroup: tg || undefined,
    }
    onUpdate({ ...p, items: [...p.items, newItem] })
  }
  function renameTask(oldName: string, newName: string) {
    onUpdate({ ...p, items: p.items.map(i => (i.taskGroup || '') === oldName ? { ...i, taskGroup: newName || undefined } : i) })
  }
  function deleteTask(tg: string) {
    onUpdate({ ...p, items: p.items.filter(i => (i.taskGroup || '') !== tg) })
  }

  // Measurement badges
  const badges: string[] = []
  if (m?.length)  badges.push(`${m.length?.toFixed(2)} m`)
  if (m?.area)    badges.push(`${m.area?.toFixed(2)} m²`)
  if (m?.volume)  badges.push(`${m.volume?.toFixed(3)} m³`)

  // ── Per-category cost roll-up (company cost, before markup) ──────────────────
  const itemsOfType   = (t: ItemType) => p.items.filter(i => (i.itemType ?? 'other') === t)
  const typeItemsCost = (t: ItemType) => itemsOfType(t).reduce((s, i) => s + itemCost(i), 0)
  const productsCost  = (p.products   ?? []).reduce((s, pr) => s + (pr.enabled === false ? 0 : pr.costPrice * pr.qty), 0)
  const plantCost     = (p.plantItems ?? []).reduce((s, pl) => s + (pl.enabled === false ? 0 : pl.costPrice * pl.qty), 0)
  const miscCost      = (p.miscItems  ?? []).reduce((s, mi) => s + (mi.enabled === false ? 0 : mi.cost), 0)
  const cardCost: Record<ItemType, number> = {
    labour:         typeItemsCost('labour'),
    materials:      typeItemsCost('materials') + productsCost,
    plant:          typeItemsCost('plant') + plantCost,
    subcontractors: typeItemsCost('subcontractors'),
    other:          typeItemsCost('other') + miscCost,
  }
  const cardCount: Record<ItemType, number> = {
    labour:         itemsOfType('labour').length,
    materials:      itemsOfType('materials').length + (p.products   ?? []).length,
    plant:          itemsOfType('plant').length      + (p.plantItems ?? []).length,
    subcontractors: itemsOfType('subcontractors').length,
    other:          itemsOfType('other').length + (p.miscItems ?? []).length,
  }
  const totalCost = ITEM_TYPES.reduce((s, t) => s + cardCost[t], 0)
  // A calculator sub-phase counts as calculated once the calculator has priced it (it saved its lines) or it carries a cost; one with nothing
  // priced yet says "Not yet calculated" (the AI quote and templates now start calculator sub-phases at nothing, see phasesFromBORows).
  const isCalculated = (p.assemblyLines?.length ?? 0) > 0 || totalCost > 0
  const totalSell = sell
  const margin    = +(totalSell - totalCost).toFixed(2)

  // Add a uniquely-named task seeded with one line of the given category
  function addCardTask(type: ItemType) {
    const existing = new Set(p.items.map(i => i.taskGroup || ''))
    let n = 1
    while (existing.has(`Task ${n}`)) n++
    addRow(`Task ${n}`, type)
  }

  // Catalogue button shared by the Materials / Plant cards
  function catalogueBtn(label: string, onClick: () => void, accent: string, bg: string, border: string) {
    return (
      <button onClick={onClick}
        style={{ fontSize: 11, padding: '4px 10px', background: bg, border: `1px solid ${border}`, borderRadius: 6, color: accent, fontWeight: 600, cursor: 'pointer' }}>
        {label}
      </button>
    )
  }

  // ── Editable body for an items-based card (Labour / Subcontractors / Other) ──
  function renderItemsCardBody(type: ItemType) {
    const typeItems = itemsOfType(type)
    const tgs = getTaskGroups(typeItems)
    return (
      <>
        {tgs.map(tg => (
          <TaskGroup
            key={tg || '__ungrouped'}
            tg={tg}
            items={getItemsInTask(typeItems, tg)}
            markup={markup}
            isLocked={isLocked}
            collapsed={collapsed}
            colKey={`tk_${p.id}_${type}_${tg}`}
            toggle={toggle}
            onUpdateItem={updateItem}
            onDeleteItem={deleteItem}
            onDuplicateItem={duplicateItem}
            onAddRow={addRow}
            onRenameTask={renameTask}
            onDeleteTask={deleteTask}
            labourTrades={labourTrades}
            boProducts={boProducts}
            boPlantItems={boPlantItems}
            lockCategory={type}
          />
        ))}
        {typeItems.length === 0 && (
          <div style={{ color: '#94a3b8', fontSize: 12, fontStyle: 'italic', padding: '2px 0 6px' }}>
            No {CARD_META[type].label.toLowerCase()} lines yet.
          </div>
        )}
        {!isLocked && (
          <div style={{ marginTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button style={{ ...addBtn, fontSize: 10 }} onClick={() => addRow('', type)}>+ Add line</button>
            <button style={{ ...addBtn, fontSize: 10 }} onClick={() => addCardTask(type)}>+ Add task</button>
          </div>
        )}
      </>
    )
  }

  // ── Materials catalogue table (Back Office products) ──
  function renderProductsTable() {
    if ((p.products ?? []).length === 0) return null
    return (
      <>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #dbeafe' }}>
              <th style={{ width: 20 }} />
              <th style={{ padding: '3px 6px', textAlign: 'left', fontSize: 10, color: '#64748b', fontWeight: 600 }}>Product</th>
              <th style={{ padding: '3px 4px', width: 50, textAlign: 'right', fontSize: 10, color: '#64748b', fontWeight: 600 }}>Qty</th>
              <th style={{ padding: '3px 4px', width: 36, fontSize: 10, color: '#64748b', fontWeight: 600 }}>Unit</th>
              <th style={{ padding: '3px 6px', width: 68, textAlign: 'right', fontSize: 10, color: '#64748b', fontWeight: 600 }}>Cost</th>
              <th style={{ padding: '3px 6px', width: 68, textAlign: 'right', fontSize: 10, color: '#64748b', fontWeight: 600 }}>Sell</th>
              <th style={{ padding: '3px 4px', width: 70, fontSize: 10, color: '#64748b', fontWeight: 600 }}>Supplier</th>
              <th style={{ width: 36 }} />
            </tr>
          </thead>
          <tbody>
            {(p.products ?? []).map(prod => {
              const en = prod.enabled !== false
              return (
                <tr key={prod.id} style={{ borderBottom: '1px solid #f0f9ff', opacity: en ? 1 : 0.45 }}>
                  <td style={{ padding: '4px 4px', textAlign: 'center' }}>
                    <button onClick={() => toggleProduct(prod.id)} disabled={isLocked}
                      style={{ background: 'none', border: 'none', cursor: isLocked ? 'default' : 'pointer', fontSize: 12, color: en ? '#3b82f6' : '#cbd5e1', padding: 0, lineHeight: 1 }}>
                      {en ? '●' : '○'}
                    </button>
                  </td>
                  <td style={{ padding: '4px 6px' }}>
                    <input value={prod.name} readOnly={isLocked}
                      onChange={e => updateProduct({ ...prod, name: e.target.value })}
                      style={{ ...fldStyle, fontSize: 12, fontWeight: 500 }} />
                    {prod.category && <div style={{ fontSize: 10, color: '#94a3b8' }}>{prod.category}</div>}
                  </td>
                  <td style={{ padding: '4px 4px' }}>
                    <NumInput type="number" min={0} step={0.1} value={prod.qty} readOnly={isLocked}
                      onChange={e => updateProduct({ ...prod, qty: Math.max(0, +e.target.value) })}
                      style={{ ...cellInp, width: '100%' }} />
                  </td>
                  <td style={{ padding: '4px 4px' }}>
                    <input value={prod.unit} readOnly={isLocked}
                      onChange={e => updateProduct({ ...prod, unit: e.target.value })}
                      style={{ ...fldStyle, fontSize: 11, color: '#64748b', textAlign: 'center' }} />
                  </td>
                  <td style={{ padding: '4px 6px' }}>
                    <div style={{ position: 'relative' }}>
                      <span style={{ position: 'absolute', left: 3, top: '50%', transform: 'translateY(-50%)', fontSize: 10, color: '#cbd5e1' }}>£</span>
                      <NumInput type="number" min={0} step={0.01} value={prod.costPrice} readOnly={isLocked}
                        onChange={e => updateProduct({ ...prod, costPrice: Math.max(0, +e.target.value) })}
                        style={{ ...cellInp, paddingLeft: 12, width: '100%' }} />
                    </div>
                  </td>
                  <td style={{ padding: '4px 6px' }}>
                    <div style={{ position: 'relative' }}>
                      <span style={{ position: 'absolute', left: 3, top: '50%', transform: 'translateY(-50%)', fontSize: 10, color: '#cbd5e1' }}>£</span>
                      <NumInput type="number" min={0} step={0.01} value={prod.sellPrice} readOnly={isLocked}
                        onChange={e => updateProduct({ ...prod, sellPrice: Math.max(0, +e.target.value) })}
                        style={{ ...cellInp, paddingLeft: 12, fontWeight: en ? 600 : 400, width: '100%', color: en ? '#16a34a' : '#94a3b8' }} />
                    </div>
                  </td>
                  <td style={{ padding: '4px 4px', fontSize: 10, color: '#94a3b8', overflow: 'hidden', maxWidth: 70, whiteSpace: 'nowrap', textOverflow: 'ellipsis' }} title={prod.supplier}>
                    {prod.supplier || '—'}
                  </td>
                  <td style={{ padding: '4px 2px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {!isLocked && (
                      <button onClick={() => removeProduct(prod.id)} className="icon-btn-touch" style={iconBtn('#e74c3c')} title="Remove">×</button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '4px 6px', borderTop: '1px solid #dbeafe', marginTop: 2 }}>
          <span style={{ fontSize: 11, color: '#64748b', marginRight: 8 }}>Catalogue sell total:</span>
          <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 12, color: '#16a34a' }}>
            £{(p.products ?? []).reduce((s, pr) => s + productLineSell(pr), 0).toFixed(2)}
          </span>
        </div>
      </>
    )
  }

  // ── Plant catalogue table (Back Office plant items) ──
  function renderPlantTable() {
    if ((p.plantItems ?? []).length === 0) return null
    return (
      <>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #e9d5ff' }}>
              <th style={{ width: 20 }} />
              <th style={{ padding: '3px 6px', textAlign: 'left', fontSize: 10, color: '#64748b', fontWeight: 600 }}>Item</th>
              <th style={{ padding: '3px 4px', width: 50, textAlign: 'right', fontSize: 10, color: '#64748b', fontWeight: 600 }}>Qty</th>
              <th style={{ padding: '3px 4px', width: 36, fontSize: 10, color: '#64748b', fontWeight: 600 }}>Unit</th>
              <th style={{ padding: '3px 6px', width: 68, textAlign: 'right', fontSize: 10, color: '#64748b', fontWeight: 600 }}>Cost</th>
              <th style={{ padding: '3px 6px', width: 68, textAlign: 'right', fontSize: 10, color: '#64748b', fontWeight: 600 }}>Sell</th>
              <th style={{ width: 24 }} />
            </tr>
          </thead>
          <tbody>
            {(p.plantItems ?? []).map(pl => {
              const en = pl.enabled !== false
              return (
                <tr key={pl.id} style={{ borderBottom: '1px solid #faf5ff', opacity: en ? 1 : 0.45 }}>
                  <td style={{ padding: '4px 4px', textAlign: 'center' }}>
                    <button onClick={() => togglePlant(pl.id)} disabled={isLocked}
                      style={{ background: 'none', border: 'none', cursor: isLocked ? 'default' : 'pointer', fontSize: 12, color: en ? '#7c3aed' : '#cbd5e1', padding: 0, lineHeight: 1 }}>
                      {en ? '●' : '○'}
                    </button>
                  </td>
                  <td style={{ padding: '4px 6px' }}>
                    <input value={pl.name} readOnly={isLocked}
                      onChange={e => updatePlant({ ...pl, name: e.target.value })}
                      style={{ ...fldStyle, fontSize: 12, fontWeight: 500 }} />
                  </td>
                  <td style={{ padding: '4px 4px' }}>
                    <NumInput type="number" min={0} step={0.5} value={pl.qty} readOnly={isLocked}
                      onChange={e => updatePlant({ ...pl, qty: Math.max(0, +e.target.value) })}
                      style={{ ...cellInp, width: '100%' }} />
                  </td>
                  <td style={{ padding: '4px 4px' }}>
                    <input value={pl.unit} readOnly={isLocked}
                      onChange={e => updatePlant({ ...pl, unit: e.target.value })}
                      style={{ ...fldStyle, fontSize: 11, color: '#64748b', textAlign: 'center' }} />
                  </td>
                  <td style={{ padding: '4px 6px' }}>
                    <div style={{ position: 'relative' }}>
                      <span style={{ position: 'absolute', left: 3, top: '50%', transform: 'translateY(-50%)', fontSize: 10, color: '#cbd5e1' }}>£</span>
                      <NumInput type="number" min={0} step={0.01} value={pl.costPrice} readOnly={isLocked}
                        onChange={e => updatePlant({ ...pl, costPrice: Math.max(0, +e.target.value) })}
                        style={{ ...cellInp, paddingLeft: 12, width: '100%' }} />
                    </div>
                  </td>
                  <td style={{ padding: '4px 6px' }}>
                    <div style={{ position: 'relative' }}>
                      <span style={{ position: 'absolute', left: 3, top: '50%', transform: 'translateY(-50%)', fontSize: 10, color: '#cbd5e1' }}>£</span>
                      <NumInput type="number" min={0} step={0.01} value={pl.sellPrice} readOnly={isLocked}
                        onChange={e => updatePlant({ ...pl, sellPrice: Math.max(0, +e.target.value) })}
                        style={{ ...cellInp, paddingLeft: 12, fontWeight: en ? 600 : 400, width: '100%', color: en ? '#7c3aed' : '#94a3b8' }} />
                    </div>
                  </td>
                  <td style={{ padding: '4px 2px', textAlign: 'right' }}>
                    {!isLocked && <button onClick={() => removePlant(pl.id)} className="icon-btn-touch" style={iconBtn('#e74c3c')} title="Remove">×</button>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '4px 6px', borderTop: '1px solid #e9d5ff', marginTop: 2 }}>
          <span style={{ fontSize: 11, color: '#64748b', marginRight: 8 }}>Catalogue sell total:</span>
          <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 12, color: '#7c3aed' }}>
            £{(p.plantItems ?? []).reduce((s, pl) => s + plantLineSell(pl), 0).toFixed(2)}
          </span>
        </div>
      </>
    )
  }

  // ── Miscellaneous items table (free-text ad-hoc lines: cost + markup % → sell) ──
  function renderMiscItemsTable() {
    return (
      <>
        {(p.miscItems ?? []).length > 0 && (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ width: 20 }} />
                <th style={{ padding: '3px 6px', textAlign: 'left', fontSize: 10, color: '#64748b', fontWeight: 600 }}>Description</th>
                <th style={{ padding: '3px 6px', width: 72, textAlign: 'right', fontSize: 10, color: '#64748b', fontWeight: 600 }}>Cost</th>
                <th style={{ padding: '3px 6px', width: 60, textAlign: 'right', fontSize: 10, color: '#64748b', fontWeight: 600 }}>Markup %</th>
                <th style={{ padding: '3px 6px', width: 72, textAlign: 'right', fontSize: 10, color: '#64748b', fontWeight: 600 }}>Sell</th>
                <th style={{ width: 24 }} />
              </tr>
            </thead>
            <tbody>
              {(p.miscItems ?? []).map(mi => {
                const en = mi.enabled !== false
                const sell = calcMiscItemSell(mi)
                return (
                  <tr key={mi.id} style={{ borderBottom: '1px solid #f1f5f9', opacity: en ? 1 : 0.45 }}>
                    <td style={{ padding: '4px 4px', textAlign: 'center' }}>
                      <button onClick={() => toggleMiscItem(mi.id)} disabled={isLocked}
                        style={{ background: 'none', border: 'none', cursor: isLocked ? 'default' : 'pointer', fontSize: 12, color: en ? '#475569' : '#cbd5e1', padding: 0, lineHeight: 1 }}>
                        {en ? '●' : '○'}
                      </button>
                    </td>
                    <td style={{ padding: '4px 6px' }}>
                      <input value={mi.desc} readOnly={isLocked} placeholder="Describe this item…"
                        onChange={e => updateMiscItem({ ...mi, desc: e.target.value })}
                        style={{ ...fldStyle, fontSize: 12, fontWeight: 500 }} />
                    </td>
                    <td style={{ padding: '4px 6px' }}>
                      <div style={{ position: 'relative' }}>
                        <span style={{ position: 'absolute', left: 3, top: '50%', transform: 'translateY(-50%)', fontSize: 10, color: '#cbd5e1' }}>£</span>
                        <NumInput type="number" min={0} step={0.01} value={mi.cost} readOnly={isLocked}
                          onChange={e => updateMiscItem({ ...mi, cost: Math.max(0, +e.target.value) })}
                          style={{ ...cellInp, paddingLeft: 12, width: '100%' }} />
                      </div>
                    </td>
                    <td style={{ padding: '4px 6px' }}>
                      <NumInput type="number" min={0} step={1} value={mi.markupPct} readOnly={isLocked}
                        onChange={e => updateMiscItem({ ...mi, markupPct: Math.max(0, +e.target.value) })}
                        style={{ ...cellInp, width: '100%' }} />
                    </td>
                    <td style={{ padding: '4px 6px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600, color: en ? '#475569' : '#94a3b8' }}>
                      £{sell.toFixed(2)}
                    </td>
                    <td style={{ padding: '4px 2px', textAlign: 'right' }}>
                      {!isLocked && <button onClick={() => removeMiscItem(mi.id)} className="icon-btn-touch" style={iconBtn('#e74c3c')} title="Remove">×</button>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        {(p.miscItems ?? []).length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '4px 6px', borderTop: '1px solid #e2e8f0', marginTop: 2 }}>
            <span style={{ fontSize: 11, color: '#64748b', marginRight: 8 }}>Misc items sell total:</span>
            <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 12, color: '#475569' }}>
              £{(p.miscItems ?? []).reduce((s, mi) => s + miscLineSell(mi), 0).toFixed(2)}
            </span>
          </div>
        )}
        {!isLocked && (
          <div style={{ marginTop: 6, marginBottom: (p.miscItems ?? []).length > 0 ? 12 : 0 }}>
            <button style={addBtn} onClick={addMiscItem}>+ Add Misc Item</button>
          </div>
        )}
      </>
    )
  }

  // ── Dispatch: editable body for the open card ──
  function renderCardBody(type: ItemType) {

    // ── Labour: show BO trades at the top ─────────────────────────────────────
    if (type === 'labour') {
      const trades = labourTrades ?? []
      const selTrade = trades.find(t => t.id === (boLabourTrade || trades[0]?.id))
      const rate = selTrade
        ? boLabourRate === 'day'      ? selTrade.day_rate
          : boLabourRate === 'half_day' ? (selTrade.half_day_rate_override ?? +(selTrade.day_rate / 2).toFixed(2))
          : +(selTrade.day_rate / 8).toFixed(2)
        : 0
      const total = +(rate * boLabourQty).toFixed(2)

      return (
        <>
          {trades.length > 0 && !isLocked && (
            <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '10px 12px', marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#92400e', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>Labour Rates — Back Office</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px 80px', gap: 8, marginBottom: 8 }}>
                <div>
                  <div style={{ fontSize: 10, color: '#92400e', marginBottom: 3 }}>Trade</div>
                  <select value={boLabourTrade || trades[0]?.id || ''} onChange={e => setBoLabourTrade(e.target.value)}
                    style={{ width: '100%', padding: '5px 8px', border: '1px solid #fde68a', borderRadius: 5, fontSize: 12 }}>
                    {trades.map(t => <option key={t.id} value={t.id}>{t.name} — £{t.day_rate}/day</option>)}
                  </select>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: '#92400e', marginBottom: 3 }}>Rate</div>
                  <select value={boLabourRate} onChange={e => setBoLabourRate(e.target.value as typeof boLabourRate)}
                    style={{ width: '100%', padding: '5px 8px', border: '1px solid #fde68a', borderRadius: 5, fontSize: 12 }}>
                    <option value="day">Day £{selTrade?.day_rate ?? 0}</option>
                    <option value="half_day">Half day £{selTrade ? (selTrade.half_day_rate_override ?? +(selTrade.day_rate / 2).toFixed(2)) : 0}</option>
                    <option value="hourly">Hourly £{selTrade ? +(selTrade.day_rate / 8).toFixed(2) : 0}</option>
                  </select>
                </div>
                <div>
                  <div style={{ fontSize: 10, color: '#92400e', marginBottom: 3 }}>Qty</div>
                  <NumInput type="number" min={0} step={0.5} value={boLabourQty} onChange={e => setBoLabourQty(Math.max(0, +e.target.value))}
                    style={{ width: '100%', padding: '5px 8px', border: '1px solid #fde68a', borderRadius: 5, fontSize: 12, textAlign: 'right' }} />
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 13, fontFamily: 'monospace', fontWeight: 700, color: '#92400e' }}>= £{total.toFixed(2)}</span>
                <button onClick={() => {
                  if (!selTrade || total <= 0) return
                  const desc = `${selTrade.name} × ${boLabourQty} ${boLabourRate === 'hourly' ? 'hr' : boLabourRate === 'half_day' ? 'half-day' : 'day'}`
                  // Create the fully-populated item in one onUpdate call
                  // (calling addRow then patching doesn't work — React state isn't updated yet)
                  const newItem = {
                    id: uid(),
                    desc,
                    qty: 1,
                    unit: boLabourRate === 'hourly' ? 'hr' : 'day',
                    labour: total,
                    materials: 0, plantHire: 0, subcontractors: 0, other: 0,
                    notes: `${selTrade.name} · £${rate.toFixed(2)}/${boLabourRate === 'hourly' ? 'hr' : boLabourRate === 'half_day' ? 'half-day' : 'day'}`,
                    itemType: 'labour' as const,
                  }
                  onUpdate(markEdited({ ...p, items: [...p.items, newItem] }))
                }}
                  style={{ padding: '5px 14px', background: '#f59e0b', border: 'none', borderRadius: 5, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                  + Add Trade
                </button>
              </div>
            </div>
          )}
          {renderItemsCardBody('labour')}
        </>
      )
    }

    // ── Materials: BO products inline ─────────────────────────────────────────
    if (type === 'materials') {
      const filtered = boProducts.filter(pr => pr.active && (!boMatSearch || pr.name.toLowerCase().includes(boMatSearch.toLowerCase()) || (pr.category ?? '').toLowerCase().includes(boMatSearch.toLowerCase())))
      return (
        <>
          {boProducts.length > 0 && (
            <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 8, padding: '10px 12px', marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#1d4ed8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>Products — Back Office</div>
              <input value={boMatSearch} onChange={e => setBoMatSearch(e.target.value)} placeholder="Search products…"
                style={{ width: '100%', padding: '6px 10px', border: '1px solid #bfdbfe', borderRadius: 6, fontSize: 12, marginBottom: 8, boxSizing: 'border-box' }} />
              <div style={{ maxHeight: 200, overflowY: 'auto', border: '1px solid #bfdbfe', borderRadius: 6 }}>
                {filtered.length === 0
                  ? <div style={{ padding: '10px', fontSize: 11, color: '#64748b', textAlign: 'center' }}>No matches</div>
                  : filtered.map(pr => {
                    const sell = +(pr.default_cost * (1 + (pr.markup_pct ?? 0) / 100)).toFixed(2)
                    return (
                      <div key={pr.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderBottom: '1px solid #e0f2fe', fontSize: 12 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pr.name}</div>
                          <div style={{ fontSize: 10, color: '#64748b' }}>{pr.unit} · £{pr.default_cost}{pr.waste_pct > 0 ? ` · ${pr.waste_pct}% waste` : ''}</div>
                        </div>
                        <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 600, color: '#16a34a', flexShrink: 0 }}>£{sell}</span>
                        {!isLocked && (
                          <button onClick={() => addProduct({ id: `${Date.now()}`, boProductId: pr.id, name: pr.name, unit: pr.unit, qty: 1, costPrice: pr.default_cost, sellPrice: sell, supplier: pr.supplier || undefined, category: pr.category || undefined, wastePercent: pr.waste_pct || undefined, enabled: true })}
                            style={{ padding: '3px 10px', background: '#1d4ed8', border: 'none', borderRadius: 5, color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>
                            + Add
                          </button>
                        )}
                      </div>
                    )
                  })
                }
              </div>
            </div>
          )}
          {renderProductsTable()}
          {renderItemsCardBody('materials')}
        </>
      )
    }

    // ── Plant: BO plant items inline ──────────────────────────────────────────
    if (type === 'plant') {
      const filtered = boPlantItems.filter(pl => pl.active && (!boPlantSearch || pl.name.toLowerCase().includes(boPlantSearch.toLowerCase())))
      return (
        <>
          {boPlantItems.length > 0 && (
            <div style={{ background: '#faf5ff', border: '1px solid #e9d5ff', borderRadius: 8, padding: '10px 12px', marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>Plant & Equipment — Back Office</div>
              <input value={boPlantSearch} onChange={e => setBoPlantSearch(e.target.value)} placeholder="Search plant & equipment…"
                style={{ width: '100%', padding: '6px 10px', border: '1px solid #e9d5ff', borderRadius: 6, fontSize: 12, marginBottom: 8, boxSizing: 'border-box' }} />
              <div style={{ maxHeight: 200, overflowY: 'auto', border: '1px solid #e9d5ff', borderRadius: 6 }}>
                {filtered.length === 0
                  ? <div style={{ padding: '10px', fontSize: 11, color: '#64748b', textAlign: 'center' }}>No matches</div>
                  : filtered.map(pl => {
                    const sell = +(pl.default_cost * (1 + (pl.markup_pct ?? 0) / 100)).toFixed(2)
                    return (
                      <div key={pl.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderBottom: '1px solid #f3e8ff', fontSize: 12 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pl.name}</div>
                          <div style={{ fontSize: 10, color: '#64748b' }}>{pl.unit} · £{pl.default_cost}/unit</div>
                        </div>
                        <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 600, color: '#16a34a', flexShrink: 0 }}>£{sell}</span>
                        {!isLocked && (
                          <button onClick={() => addPlant({ id: `${Date.now()}`, boPlantId: pl.id, name: pl.name, unit: pl.unit, qty: 1, costPrice: pl.default_cost, sellPrice: sell, enabled: true })}
                            style={{ padding: '3px 10px', background: '#7c3aed', border: 'none', borderRadius: 5, color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>
                            + Add
                          </button>
                        )}
                      </div>
                    )
                  })
                }
              </div>
            </div>
          )}
          {renderPlantTable()}
          {renderItemsCardBody('plant')}
        </>
      )
    }

    // ── Other: free-text miscellaneous ad-hoc items ───────────────────────────
    if (type === 'other') {
      return (
        <>
          {renderMiscItemsTable()}
          {renderItemsCardBody('other')}
        </>
      )
    }

    return renderItemsCardBody(type)
  }

  return (
    <div style={{ border: '1px solid #e2e8f0', borderRadius: 6, marginBottom: 6, overflow: 'hidden' }}>
      {/* Sub-phase header */}
      <div
        style={{
          display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', flexWrap: 'wrap',
          background: p.checked ? '#f0fdf4' : p.needsReview ? '#fffbeb' : '#f8fafc',
          cursor: 'pointer', userSelect: 'none',
          borderLeft: p.checked ? '3px solid #16a34a' : p.needsReview ? '3px solid #f59e0b' : 'none',
        }}
        onClick={() => toggle(colKey)}
      >
        <span style={{ color: '#94a3b8', fontSize: 11, width: 12, flexShrink: 0 }}>{open ? '▾' : '▸'}</span>
        {/* Checked: the estimator has priced this sub-phase and says it is finished. Ticking it also clears a 'Needs Review' flag, since checking it is the review. */}
        <button
          type="button"
          disabled={isLocked}
          aria-pressed={!!p.checked}
          aria-label={p.checked ? 'Checked and complete (click to untick)' : 'Mark this sub-phase as checked and complete'}
          title={isLocked ? (p.checked ? 'Checked and complete' : 'Not checked yet') : p.checked ? 'Checked and complete. Click to untick.' : 'Click when this sub-phase is priced, checked and complete'}
          onClick={e => { e.stopPropagation(); onUpdate(p.checked ? { ...p, checked: false } : { ...p, checked: true, needsReview: false, reviewNote: undefined }) }}
          style={{
            width: 22, height: 22, minWidth: 22, borderRadius: '50%', padding: 0, flexShrink: 0, lineHeight: 1, fontSize: 13, fontWeight: 800,
            border: p.checked ? '2px solid #16a34a' : '2px solid #cbd5e1', background: p.checked ? '#16a34a' : '#fff', color: '#fff',
            cursor: isLocked ? 'default' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          }}
        >{p.checked ? '✓' : ''}</button>
        <input
          value={p.phase}
          readOnly={isLocked}
          onClick={e => e.stopPropagation()}
          onChange={e => onUpdate({ ...p, phase: e.target.value })}
          onFocus={() => setNameFocused(true)}
          onBlur={() => setNameFocused(false)}
          style={{
            ...fldStyle, fontWeight: 700, fontSize: 13, color: '#1e293b', flex: 1, minWidth: 140,
            cursor: isLocked ? 'default' : 'text',
            borderBottom: !isLocked && nameFocused ? '2px solid #7ab533' : '2px solid transparent',
            paddingBottom: 1,
          }}
          placeholder="Sub-phase name"
          title={isLocked ? undefined : 'Rename for this quote only — this does not change Back Office'}
        />
        {!isLocked && !nameFocused && <span style={{ fontSize: 11, color: '#94a3b8', flexShrink: 0, pointerEvents: 'none' }}>✎</span>}
        {!open && derivedTaskName && (
          <span title={derivedTaskName} style={{ fontSize: 11, color: '#94a3b8', minWidth: 0, flexShrink: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>— {derivedTaskName}</span>
        )}
        {badges.map((b, i) => (
          <span key={i} style={{ fontSize: 9, padding: '1px 6px', borderRadius: 99, background: '#e0f2fe', color: '#0369a1', flexShrink: 0 }}>{b}</span>
        ))}
        {p.needsReview && (
          <span title={p.reviewNote ?? 'This item needs review'} style={{ fontSize: 9, fontWeight: 700, padding: '1px 6px', borderRadius: 3, background: '#fef3c7', color: '#92400e', flexShrink: 0, cursor: 'help' }}>
            ⚠️ Needs Review
          </span>
        )}
        {p.phaseImage && (
          <span title="AI reviewed — visual assigned" style={{ fontSize: 14, flexShrink: 0, lineHeight: 1 }}>{p.phaseImage.emoji}</span>
        )}
        {p.aiReviewed && !p.phaseImage && (
          <span style={{ fontSize: 9, padding: '1px 6px', borderRadius: 99, background: '#f0fdf4', color: '#16a34a', fontWeight: 700, flexShrink: 0 }}>✓ Reviewed</span>
        )}
        {open && (
          <>
            <span style={{ fontSize: 12, color: '#64748b', flexShrink: 0 }} title="What the work costs you, without VAT">Cost <strong style={{ fontFamily: 'monospace', color: '#1e293b' }}>£{totalCost.toFixed(2)}</strong></span>
            <span style={{ fontSize: 12, color: '#64748b', flexShrink: 0 }} title="The margin added on top of cost. It has to cover company costs and expenses, so the real profit on the job is lower.">Margin{' '}
              {builtAssembly || isLocked ? <>{phaseMarkup(p, markup)}%</> : (
                <>
                  {/* An ordinary sub-phase takes the quote's margin unless you give it its own here (a calculator sub-phase sets its margin in the calculator) */}
                  <NumInput type="number" min={0} max={200} step={1} value={phaseMarkup(p, markup)}
                    onClick={e => e.stopPropagation()}
                    onChange={e => onUpdate({ ...p, markupPct: Math.max(0, Math.min(200, +e.target.value || 0)) })}
                    title={p.markupPct === undefined ? `Uses the quote's margin (${markup}%). Type a number to give this sub-phase its own.` : `This sub-phase's own margin. The rest of the quote uses ${markup}%.`}
                    style={{ width: 46, fontSize: 12, padding: '1px 3px', textAlign: 'right', border: p.markupPct === undefined ? '1px solid #e2e8f0' : '1px solid #7ab533', borderRadius: 4, background: p.markupPct === undefined ? '#fff' : '#f7fee7' }} />%
                  {p.markupPct !== undefined && (
                    <button type="button" onClick={e => { e.stopPropagation(); onUpdate({ ...p, markupPct: undefined }) }}
                      title={`Go back to the quote's margin (${markup}%)`}
                      style={{ marginLeft: 3, border: 'none', background: 'none', color: '#0369a1', cursor: 'pointer', fontSize: 12, padding: 0 }}>↺</button>
                  )}
                </>
              )}{' '}<strong style={{ fontFamily: 'monospace', color: margin >= 0 ? '#16a34a' : '#dc2626' }}>£{margin.toFixed(2)}</strong></span>
          </>
        )}
        <span style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 700, color: '#7ab533', flexShrink: 0 }} title="Selling price, without VAT">
          {sell > 0 ? fmt(sell) : '—'}
        </span>
        <span style={{ fontSize: 10, color: '#94a3b8', flexShrink: 0 }}>ex VAT</span>
        {!isLocked && (
          <div className="icon-btn-row" style={{ display: 'flex', gap: 2, flexShrink: 0 }} onClick={e => e.stopPropagation()}>
            <button className="icon-btn-touch" style={iconBtn()} title="Duplicate" onClick={onDuplicate}>⧉</button>
            <button
              onClick={e => { e.stopPropagation(); setShowReview(true) }}
              title="AI Phase Review — check for missing items before completing"
              className="icon-btn-touch"
              style={{ ...iconBtn('#7c3aed'), fontSize: 11, border: '1px solid #ddd6fe', borderRadius: 4, padding: '2px 6px', background: p.aiReviewed ? '#f0fdf4' : undefined }}>
              🤖
            </button>
            {/* The "↑ BO" button (save this sub-phase's rates back to Back Office defaults) was taken out of the quote on purpose: Back Office is where defaults are edited.
                The onSaveToBO prop and handleSaveToBO in new-quote/page.tsx are left in place in case it is wanted again. */}
            <button className="icon-btn-touch" style={iconBtn('#e74c3c')} title="Delete" onClick={onDelete}>×</button>
          </div>
        )}
      </div>

      {/* Sub-phase body — card-style cost breakdown */}
      {open && (
        <div style={{ padding: '8px 10px 10px' }}>

          {/* Task description — tells the estimator what work this sub-phase covers */}
          <div style={{ marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3, flexWrap: 'wrap' }}>
              <label style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8' }}>
                Description <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>— shown under the sub-phase name on the quote</span>
              </label>
              <span style={{ flex: 1 }} />
              {!isLocked && (
                <>
                  <button type="button" onClick={startDescMic} title={descListening ? 'Stop recording' : 'Say a few words about the work'}
                    style={{ fontSize: 11, padding: '2px 8px', borderRadius: 5, cursor: 'pointer', border: `1px solid ${descListening ? '#e74c3c' : '#e2e8f0'}`, background: descListening ? '#e74c3c' : '#fff', color: descListening ? '#fff' : '#475569' }}>
                    {descListening ? '● Stop' : '🎤 Say it'}
                  </button>
                  <button type="button" onClick={writeDescription} disabled={descBusy} title="The AI turns your rough words into a short scope-of-works description for the quote"
                    style={{ fontSize: 11, padding: '2px 8px', borderRadius: 5, cursor: descBusy ? 'wait' : 'pointer', border: '1px solid #ddd6fe', background: '#faf5ff', color: '#7c3aed', fontWeight: 600 }}>
                    {descBusy ? 'Writing…' : '✦ Write it'}
                  </button>
                  {descUndo !== null && (
                    <button type="button" onClick={() => { setNameDraft(null); onUpdate({ ...p, taskName: descUndo || undefined }); setDescUndo(null) }} title="Put back what was there before"
                      style={{ fontSize: 11, padding: '2px 6px', border: 'none', background: 'none', color: '#64748b', cursor: 'pointer', textDecoration: 'underline' }}>↶ Undo</button>
                  )}
                </>
              )}
            </div>
            {descMsg && <div style={{ fontSize: 11.5, color: '#b45309', marginBottom: 4 }}>{descMsg}</div>}
            <textarea
              rows={2}
              value={nameDraft ?? derivedTaskName}
              readOnly={isLocked}
              onFocus={() => { if (!isLocked) setNameDraft(derivedTaskName) }}
              onBlur={() => setNameDraft(null)}
              onChange={e => { setNameDraft(e.target.value); onUpdate({ ...p, taskName: e.target.value.trim() ? e.target.value : undefined }) }}
              placeholder="Describe the work covered by this sub-phase…"
              style={{
                width: '100%', fontSize: 13, fontWeight: derivedTaskName ? 500 : 400, lineHeight: 1.45,
                color: derivedTaskName ? '#1e293b' : '#94a3b8',
                background: isLocked ? '#f8fafc' : '#fff',
                border: `1px solid ${derivedTaskName ? '#cbd5e1' : '#e2e8f0'}`,
                borderRadius: 5, padding: '7px 9px', boxSizing: 'border-box', outline: 'none', resize: 'vertical', fontFamily: 'inherit',
              }}
            />
          </div>

          {/* Full "What's included" text — written by a calculator; shown on the online quote behind a toggle */}
          {(p.scopeDetail || '').length > 0 && (
            <div style={{ marginBottom: 8 }}>
              <label style={{ display: 'block', fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8', marginBottom: 3 }}>
                What&apos;s included (full description — online quote)
              </label>
              <textarea
                value={p.scopeDetail}
                readOnly={isLocked}
                rows={Math.min(12, Math.max(4, (p.scopeDetail || '').split('\n').length + 1))}
                onChange={e => onUpdate({ ...p, scopeDetail: e.target.value || undefined })}
                style={{
                  width: '100%', fontSize: 12, lineHeight: 1.5, color: '#334155',
                  background: isLocked ? '#f8fafc' : '#fff', border: '1px solid #cbd5e1',
                  borderRadius: 5, padding: '7px 9px', boxSizing: 'border-box', outline: 'none', resize: 'vertical', fontFamily: 'inherit',
                }}
              />
            </div>
          )}

          {/* Needs-review banner */}
          {p.needsReview && p.reviewNote && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', marginBottom: 8, background: '#fffbeb', border: '1px solid #f59e0b', borderRadius: 5, fontSize: 11, color: '#92400e' }}>
              <span>⚠️</span>
              <span style={{ flex: 1 }}>{p.reviewNote}</span>
              {!isLocked && (
                <button
                  onClick={() => onUpdate({ ...p, needsReview: false, reviewNote: undefined })}
                  className="icon-btn-touch"
                  style={{ ...iconBtn('#92400e'), fontSize: 10, border: '1px solid #f59e0b', borderRadius: 3, padding: '1px 6px' }}>
                  Mark reviewed
                </button>
              )}
            </div>
          )}

          {/* Electrical items selector (for Electrics only) */}
          {p.phase === 'Electrics' && (() => {
            const electricsPhase = boPhases.find(ph => ph.name === 'Electrics')
            const electricsRooms = electricsPhase
              ? boSubPhases.filter(sp => sp.phase_id === electricsPhase.id)
              : []
            const [selectedRoom, setSelectedRoom] = React.useState<string>(electricsRooms[0]?.id || '')
            const roomItems = selectedRoom
              ? boTasks.filter(t => t.sub_phase_id === selectedRoom && t.active)
              : []

            return (
              <div style={{ padding: '12px', background: '#f0f9ff', border: '1px solid #bfdbfe', borderRadius: 8, marginBottom: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#1d4ed8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                  ⚡ Electrical Items Selection
                </div>

                {electricsRooms.length === 0 ? (
                  <div style={{ padding: 8, background: '#fff', border: '1px solid #e0e7ff', borderRadius: 6, color: '#94a3b8', fontSize: 11 }}>
                    No rooms configured in back office for Electrics. Please add rooms (sub-phases) first.
                  </div>
                ) : (
                  <>
                    <div style={{ marginBottom: 12 }}>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#1e293b', marginBottom: 6 }}>
                        Select Room:
                      </label>
                      <select
                        value={selectedRoom}
                        onChange={e => setSelectedRoom(e.target.value)}
                        style={{ width: '100%', padding: '8px 12px', fontSize: 12, border: '1px solid #bfdbfe', borderRadius: 6, background: '#fff' }}
                      >
                        {electricsRooms.map(room => (
                          <option key={room.id} value={room.id}>{room.name}</option>
                        ))}
                      </select>
                    </div>

                    {roomItems.length === 0 ? (
                      <div style={{ padding: 8, background: '#fff', border: '1px solid #e0e7ff', borderRadius: 6, color: '#94a3b8', fontSize: 11 }}>
                        No electrical items available for {electricsRooms.find(r => r.id === selectedRoom)?.name || 'this room'} in back office.
                      </div>
                    ) : (
                      <div style={{ background: '#fff', border: '1px solid #bfdbfe', borderRadius: 6, maxHeight: 250, overflowY: 'auto' }}>
                        {roomItems.map(item => (
                          <div key={item.id} style={{ padding: '10px 12px', borderBottom: '1px solid #e0e7ff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                            <div>
                              <div style={{ fontWeight: 500, color: '#1e293b' }}>{item.name}</div>
                              <div style={{ fontSize: 11, color: '#64748b' }}>£{item.subcontract_cost || 0}</div>
                            </div>
                            <button
                              onClick={() => {
                                // Determine itemType based on which cost field has the value
                                let itemType: 'labour' | 'materials' | 'plant' | 'subcontractors' | 'other' = 'other'
                                if (item.subcontract_cost) itemType = 'subcontractors'
                                else if (item.labour_cost) itemType = 'labour'
                                else if (item.materials_cost) itemType = 'materials'
                                else if (item.plant_cost) itemType = 'plant'

                                const newItem: QuoteItem = {
                                  id: uid(),
                                  desc: item.name,
                                  qty: 1,
                                  unit: 'item',
                                  labour: item.labour_cost || 0,
                                  materials: item.materials_cost || 0,
                                  plantHire: item.plant_cost || 0,
                                  subcontractors: item.subcontract_cost || 0,
                                  other: item.other_cost || 0,
                                  notes: item.description || '',
                                  itemType,
                                  boTaskId: item.id,
                                }
                                onUpdate({ ...p, items: [...p.items, newItem] })
                              }}
                              style={{ padding: '4px 10px', fontSize: 11, background: '#1d4ed8', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}
                            >
                              + Add
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )
          })()}

          {/* Assembly calculator summary — replaces the cost-category cards entirely when
              this sub-phase has a built assembly, since editing happens via the calculator. */}
          {builtAssembly && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px',
              background: '#fdfaff', border: '1px dashed #e9d5ff', borderRadius: 8,
            }}>
              <AssemblyIconGlyph icon={builtAssembly.icon} size={26} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#1e293b' }}>
                  {isCalculated ? `Priced via Assembly Calculator — ${p.items.length} line${p.items.length !== 1 ? 's' : ''}` : 'Not yet calculated'}
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>
                  {isCalculated ? 'Cost £' + totalCost.toFixed(2) + (p.calcState || p.electricsState ? ' — Recalculate opens the calculator as you left it, to change anything' : ' — open the calculator to recalculate') : 'Open the calculator to size this and price it'}
                </div>
              </div>
              {p.assemblyLines && p.assemblyLines.length > 0 && (
                <MaterialsListButtons lines={p.assemblyLines} title={p.phase} location={p.roomLabel} description={p.taskName} />
              )}
              {p.electricsState && (
                <ElectricalScheduleButton sources={[{ state: p.electricsState, marginPct: phaseMarkup(p, markup) }]}
                  style={{ padding: '6px 10px', background: '#fff', border: '1px solid #c4b5fd', borderRadius: 6, color: '#6d28d9', fontSize: 12, fontWeight: 700, cursor: 'pointer', flexShrink: 0 }} />
              )}
              <button
                onClick={() => setShowAssemblyCalc(true)}
                style={{ padding: '6px 14px', background: '#7c3aed', border: 'none', borderRadius: 6, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>
                {isCalculated ? 'Recalculate' : 'Open Calculator'}
              </button>
            </div>
          )}

          <ReviewNotes notes={p.reviewNotes ?? []} onChange={notes => onUpdate({ ...p, reviewNotes: notes.length ? notes : undefined })} readOnly={isLocked}
            onOpenCard={builtAssembly ? undefined : c => setOpenCard(c as ItemType)} />

          {/* Cost-category cards — accordion, one open at a time (not for Electrics) */}
          {p.phase !== 'Electrics' && !builtAssembly && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {ITEM_TYPES.map(t => {
                const meta   = CARD_META[t]
                const active = openCard === t
                return (
                  <button key={t} type="button" onClick={() => setOpenCard(active ? null : t)}
                    style={{
                      flex: '1 1 130px', minWidth: 112, textAlign: 'left', cursor: 'pointer',
                      border: `1.5px solid ${active ? meta.accent : meta.border}`,
                      background: meta.bg, borderRadius: 12, padding: '10px 12px',
                      boxShadow: active ? `0 4px 14px ${meta.accent}33` : 'none',
                      transition: 'box-shadow 0.15s, border-color 0.15s', outline: 'none',
                    }}>
                    {/* Icon chip + expand caret */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                      <span style={{
                        width: 30, height: 30, borderRadius: 9, background: '#fff',
                        border: `1px solid ${meta.border}`, display: 'inline-flex',
                        alignItems: 'center', justifyContent: 'center', fontSize: 16,
                      }}>
                        {meta.icon}
                      </span>
                      <span style={{ fontSize: 11, color: meta.accent, opacity: 0.6 }}>↗</span>
                    </div>
                    <div style={{ fontSize: 'clamp(10.5px, 3.2vw, 12px)', fontWeight: 800, color: meta.accent, textTransform: 'uppercase', letterSpacing: '0.03em', overflowWrap: 'anywhere' }}>
                      {meta.label}
                    </div>
                    <div style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 15, color: '#0f172a', marginTop: 2 }}>
                      {cardCost[t] > 0 ? `£${cardCost[t].toFixed(2)}` : '—'}
                    </div>
                    <div style={{ fontSize: 10, color: meta.accent, opacity: 0.7 }}>
                      {cardCount[t]} line{cardCount[t] === 1 ? '' : 's'}
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          {/* Summary of what's been added across all cost categories (not for Electrics) */}
          {p.phase !== 'Electrics' && !builtAssembly && (() => {
            const lines: { icon: string; color: string; text: string }[] = []

            // Labour — from cost rows
            const labourDescs = p.items
              .filter(i => (i.itemType === 'labour' || !i.itemType) && i.enabled !== false && i.desc?.trim())
              .map(i => i.desc.trim())
            if (labourDescs.length) lines.push({ icon: CARD_META.labour.icon, color: CARD_META.labour.accent, text: labourDescs.join('  ·  ') })

            // Materials — BO catalogue products + cost rows
            const matDescs: string[] = [
              ...(p.products ?? []).filter(pr => pr.enabled !== false).map(pr => pr.name),
              ...p.items.filter(i => i.itemType === 'materials' && i.enabled !== false && i.desc?.trim()).map(i => i.desc.trim()),
            ]
            if (matDescs.length) lines.push({ icon: CARD_META.materials.icon, color: CARD_META.materials.accent, text: matDescs.join('  ·  ') })

            // Plant — BO catalogue + cost rows
            const plantDescs: string[] = [
              ...(p.plantItems ?? []).filter(pl => pl.enabled !== false).map(pl => pl.name),
              ...p.items.filter(i => i.itemType === 'plant' && i.enabled !== false && i.desc?.trim()).map(i => i.desc.trim()),
            ]
            if (plantDescs.length) lines.push({ icon: CARD_META.plant.icon, color: CARD_META.plant.accent, text: plantDescs.join('  ·  ') })

            // Subcontractors + Other
            const subDescs = p.items.filter(i => i.itemType === 'subcontractors' && i.enabled !== false && i.desc?.trim()).map(i => i.desc.trim())
            if (subDescs.length) lines.push({ icon: CARD_META.subcontractors.icon, color: CARD_META.subcontractors.accent, text: subDescs.join('  ·  ') })

            const otherDescs = [
              ...(p.miscItems ?? []).filter(mi => mi.enabled !== false && mi.desc?.trim()).map(mi => mi.desc.trim()),
              ...p.items.filter(i => i.itemType === 'other' && i.enabled !== false && i.desc?.trim()).map(i => i.desc.trim()),
            ]
            if (otherDescs.length) lines.push({ icon: CARD_META.other.icon, color: CARD_META.other.accent, text: otherDescs.join('  ·  ') })

            if (!lines.length) return null
            return (
              <div style={{ marginTop: 8, padding: '8px 10px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 7, display: 'flex', flexDirection: 'column', gap: 4 }}>
                {lines.map((l, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'baseline', gap: 6, fontSize: 11 }}>
                    <span style={{ fontSize: 12, flexShrink: 0 }}>{l.icon}</span>
                    <span style={{ color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.text}</span>
                  </div>
                ))}
              </div>
            )
          })()}

          {/* Cost-category popup modal (not for Electrics) */}
          {openCard && p.phase !== 'Electrics' && (
            <div
              style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
              <MovableBox resizable style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 680, maxHeight: '88vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 64px rgba(0,0,0,0.3)' }}>
                {/* Modal header */}
                <div data-drag-handle style={{ cursor: 'move', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 18px', background: CARD_META[openCard].bg, borderBottom: `1px solid ${CARD_META[openCard].border}`, borderRadius: '12px 12px 0 0' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ width: 32, height: 32, borderRadius: 10, background: '#fff', border: `1px solid ${CARD_META[openCard].border}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
                      {CARD_META[openCard].icon}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 800, color: CARD_META[openCard].accent, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      {CARD_META[openCard].label}
                    </span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 14, color: CARD_META[openCard].accent, opacity: 0.8 }}>
                      {cardCost[openCard] > 0 ? `£${cardCost[openCard].toFixed(2)}` : '—'}
                    </span>
                  </span>
                  <button type="button" onClick={() => setOpenCard(null)}
                    style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: CARD_META[openCard].accent, lineHeight: 1, padding: 0, opacity: 0.7 }}
                    title="Close">×</button>
                </div>
                {/* Modal body */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '12px 18px' }}>
                  {renderCardBody(openCard)}
                </div>
              </MovableBox>
            </div>
          )}

        </div>
      )}

      {/* Product picker modal */}
      {showProductPicker && (
        <ProductPicker
          products={boProducts}
          onAdd={prod => { addProduct(prod) }}
          onClose={() => setShowProductPicker(false)}
        />
      )}

      {/* Plant picker modal */}
      {showPlantPicker && (
        <PlantPicker
          items={boPlantItems}
          onAdd={pl => { addPlant(pl) }}
          onClose={() => setShowPlantPicker(false)}
        />
      )}

      {/* AI Phase Review modal */}
      {showReview && (
        <PhaseReviewModal
          phase={p}
          jobType={jobType}
          markup={markup}
          addAsNotes={!!builtAssembly}
          onAddItem={item => {
            if (builtAssembly) {
              // A calculator replaces all of its cost rows when it is saved, so a suggestion would be lost as a row: keep it as a note
              const label: Record<string, string> = { labour: 'Labour', materials: 'Materials', plant: 'Plant', subcontractors: 'Subcontractor', other: 'Other' }
              const reason = (item.notes ?? '').replace(/^AI suggestion:\s*/, '').trim()
              const text = `${label[item.itemType ?? 'other'] ?? 'Other'}: ${item.desc}${reason ? ` — ${reason}` : ''}`
              if ((p.reviewNotes ?? []).some(n => n.text === text)) return
              onUpdate({ ...p, reviewNotes: [...(p.reviewNotes ?? []), { id: String(uid()), text }] })
              return
            }
            // A suggestion is added as a £0 line in its cost card, which is easy to miss (the cards are closed), so a note on the sub-phase
            // says what was added and opens the card to price it
            const label: Record<string, string> = { labour: 'Labour', materials: 'Materials', plant: 'Plant', subcontractors: 'Subcontractor', other: 'Other' }
            const reason = (item.notes ?? '').replace(/^AI suggestion:s*/, '').trim()
            const text = `${label[item.itemType ?? 'other'] ?? 'Other'}: ${item.desc}${reason ? ` — ${reason}` : ''}`
            const newItem: QuoteItem = { ...item, id: uid() }
            const already = (p.reviewNotes ?? []).some(n => n.text === text)
            onUpdate({
              ...p, items: [...p.items, newItem],
              reviewNotes: already ? p.reviewNotes : [...(p.reviewNotes ?? []), { id: String(uid()), text, card: item.itemType ?? 'other' }],
            })
          }}
          onComplete={image => {
            onUpdate({ ...p, aiReviewed: true, phaseImage: image })
            setShowReview(false)
            // Collapse when done, unless the review left notes to look at
            if (!(p.reviewNotes ?? []).some(n => !n.done)) toggle(colKey)
          }}
          onClose={() => setShowReview(false)}
        />
      )}

      {showAssemblyCalc && builtAssembly && (
        <div className="modal-overlay">
          <MovableBox resizable style={{
            background: 'var(--cream, #fff)', borderRadius: 8,
            width: '96vw', height: '92vh', maxWidth: 1400,
            display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.25)',
          }}>
            <div className="form-modal-hd" data-drag-handle>
              <span className="serif" style={{ fontSize: 17, display: 'flex', alignItems: 'center', gap: 8 }}>
                <AssemblyIconGlyph icon={builtAssembly.icon} size={18} /> {p.phase} — Assembly Calculator
              </span>
              <button className="modal-close" onClick={() => setShowAssemblyCalc(false)}>×</button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '18px 22px' }}>
              <div style={{ fontSize: 12, color: '#7c3aed', background: '#fdfaff', border: '1px dashed #e9d5ff', borderRadius: 6, padding: '8px 12px', marginBottom: 14 }}>
                🧪 Sample rates for now — playing with this doesn't change this quote's actual costs yet.
              </div>
              <ReviewNotes notes={p.reviewNotes ?? []} onChange={notes => onUpdate({ ...p, reviewNotes: notes.length ? notes : undefined })} />
              {builtAssembly.render({ onSave: applyAssemblyCalculation, labourTrades, ...(p.electricsState && { electrics: { initialState: p.electricsState } }), ...(p.calcState && { calcState: p.calcState }), ...(p.assemblySize && !p.calcState && { externalLengthMm: p.assemblySize.lengthMm, externalWidthMm: p.assemblySize.widthMm, initialHeightMm: p.assemblySize.heightMm, basics: p.assemblySize, noSampleOpenings: true }) })}
            </div>
          </MovableBox>
        </div>
      )}
    </div>
  )
}

// ── Room block (Level 2) ───────────────────────────────────────────────────────

interface RoomBlockProps {
  mainPhase: string
  room: string
  phases: QuotePhase[]
  markup: number
  jobType?: string
  isLocked: boolean
  collapsed: Set<string>
  toggle: (k: string) => void
  onUpdatePhase: (p: QuotePhase) => void
  onDeletePhase: (id: number) => void
  onDuplicatePhase: (p: QuotePhase) => void
  onAddSubPhase: (mainPhase: string, room: string) => void
  onAddTask: (phaseId: number) => void
  onRenameRoom: (mainPhase: string, oldRoom: string, newRoom: string) => void
  onSaveToBO?: (p: QuotePhase) => void
  labourTrades?: BOLabourTrade[]
  boProducts?: BOProduct[]
  boPlantItems?: BOPlantItem[]
  boPhases?: BOPhase[]
  boSubPhases?: BOSubPhase[]
  boTasks?: BOTask[]
}

/**
 * A name box that keeps what is being typed to itself and hands the new name over when you leave the box (or press Enter; Escape puts the old name back).
 * A phase or room is found by its name, so renaming on every key press rebuilt the block after the first letter and the cursor was lost.
 */
function CommitInput({ value, onCommit, readOnly, onFocus, onBlur, ...rest }: {
  value: string
  onCommit: (v: string) => void
  readOnly?: boolean
  onFocus?: () => void
  onBlur?: () => void
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onBlur' | 'onFocus' | 'readOnly'>) {
  const [draft, setDraft] = React.useState(value)
  const [editing, setEditing] = React.useState(false)
  React.useEffect(() => { if (!editing) setDraft(value) }, [value, editing])
  return (
    <input
      {...rest}
      value={draft}
      readOnly={readOnly}
      onChange={e => setDraft(e.target.value)}
      onFocus={() => { setEditing(true); onFocus?.() }}
      onBlur={() => {
        setEditing(false)
        if (!readOnly && draft !== value) onCommit(draft)
        onBlur?.()
      }}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur()
        else if (e.key === 'Escape') { setDraft(value); setEditing(false); e.currentTarget.blur() }
      }}
    />
  )
}

function RoomBlock({ mainPhase, room, phases, markup, jobType, isLocked, collapsed, toggle, onUpdatePhase, onDeletePhase, onDuplicatePhase, onAddSubPhase, onAddTask, onRenameRoom, onSaveToBO, labourTrades, boProducts, boPlantItems, boPhases = [], boSubPhases = [], boTasks = [] }: RoomBlockProps) {
  const hasRoom = !!room
  const total   = roomTotalSell(phases, mainPhase, room, markup)
  const subPhs  = getSubPhases(phases, mainPhase, room)

  return (
    <div style={{ marginBottom: hasRoom ? 10 : 0 }}>
      {/* Room header — only show if there IS a room label */}
      {hasRoom && (
        <div
          style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', background: '#f0f9f0', borderRadius: 5, marginBottom: 4 }}
        >
          <span style={{ fontSize: 11 }}>📍</span>
          <CommitInput
            value={room}
            readOnly={isLocked}
            onCommit={v => onRenameRoom(mainPhase, room, v)}
            style={{ ...fldStyle, fontWeight: 600, fontSize: 13, color: '#166534', flex: 1 }}
            placeholder="Area / Room label"
          />
          {subPhs.length > 1 && (
            <span style={{ fontFamily: 'monospace', fontSize: 12, color: '#16a34a', fontWeight: 700, flexShrink: 0 }} title="This room's total, without VAT">
              {total > 0 ? fmt(total) : '—'}
            </span>
          )}
        </div>
      )}

      {/* Sub-phases inside this room — always visible (room name is info only) */}
      <div style={{ paddingLeft: hasRoom ? 16 : 0 }}>
          {subPhs.map(p => (
            <SubPhaseBlock
              key={p.id}
              p={p}
              markup={markup}
              jobType={jobType}
              isLocked={isLocked}
              collapsed={collapsed}
              toggle={toggle}
              onUpdate={onUpdatePhase}
              onDelete={() => onDeletePhase(p.id)}
              onDuplicate={() => onDuplicatePhase(p)}
              onAddTask={() => onAddTask(p.id)}
              onSaveToBO={onSaveToBO}
              labourTrades={labourTrades}
              boProducts={boProducts}
              boPlantItems={boPlantItems}
              boPhases={boPhases}
              boSubPhases={boSubPhases}
              boTasks={boTasks}
            />
          ))}
        </div>
    </div>
  )
}

// ── Phase block (Level 1) ──────────────────────────────────────────────────────

interface PhaseBlockProps {
  mainPhase: string
  phases: QuotePhase[]
  markup: number
  jobType?: string
  isLocked: boolean
  collapsed: Set<string>
  toggle: (k: string) => void
  onUpdatePhase: (p: QuotePhase) => void
  /** tick or untick the 'checked' mark on several sub-phases at once (one change, so none is lost) */
  onSetChecked: (ids: number[], checked: boolean) => void
  onDeletePhase: (id: number) => void
  onDuplicatePhase: (p: QuotePhase) => void
  onAddSubPhase: (mainPhase: string, room: string) => void
  onAddRoom: (mainPhase: string) => void
  onAddTask: (phaseId: number) => void
  onRenameMain: (oldName: string, newName: string) => void
  onDeleteMain: (name: string) => void
  onRenameRoom: (mainPhase: string, oldRoom: string, newRoom: string) => void
  onSaveToBO?: (p: QuotePhase) => void
  labourTrades?: BOLabourTrade[]
  boProducts?: BOProduct[]
  boPlantItems?: BOPlantItem[]
  boPhases?: BOPhase[]
  boSubPhases?: BOSubPhase[]
  boTasks?: BOTask[]
}

function PhaseBlock({ mainPhase, phases, markup, jobType, isLocked, collapsed, toggle, onUpdatePhase, onSetChecked, onDeletePhase, onDuplicatePhase, onAddSubPhase, onAddRoom, onAddTask, onRenameMain, onDeleteMain, onRenameRoom, onSaveToBO, labourTrades, boProducts, boPlantItems, boPhases = [], boSubPhases = [], boTasks = [] }: PhaseBlockProps) {
  const colKey = `mp_${mainPhase}`
  const open   = !collapsed.has(colKey)
  const total  = mainPhaseTotalSell(phases, mainPhase, markup)
  const rooms  = getRoomLabels(phases, mainPhase)
  const [nameFocused, setNameFocused] = React.useState(false)
  // how many of this phase's sub-phases are ticked as checked and complete
  const subs = phases.filter(p => (p.parentPhase || '(No Phase)') === mainPhase)
  const nChecked = subs.filter(p => p.checked).length
  const allChecked = subs.length > 0 && nChecked === subs.length

  return (
    <div style={{ marginBottom: 16 }}>
      {/* Phase header */}
      <div
        style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, rowGap: 6, background: '#1e293b', color: '#fff', padding: '10px 16px', borderRadius: open ? '8px 8px 0 0' : 8, cursor: 'pointer', userSelect: 'none' }}
        onClick={() => toggle(colKey)}
      >
        <span style={{ fontSize: 12, width: 14 }}>{open ? '▾' : '▸'}</span>
        <CommitInput
          value={mainPhase}
          readOnly={isLocked}
          onClick={e => e.stopPropagation()}
          onCommit={v => onRenameMain(mainPhase, v)}
          onFocus={() => setNameFocused(true)}
          onBlur={() => setNameFocused(false)}
          style={{
            ...fldStyle, fontWeight: 700, fontSize: 14, color: '#fff', flex: '1 1 140px', minWidth: 0,
            cursor: isLocked ? 'default' : 'text',
            borderBottom: !isLocked && nameFocused ? '2px solid #7ab533' : '2px solid transparent',
            paddingBottom: 1,
          }}
          placeholder="Phase name"
          title={isLocked ? undefined : 'Click to rename'}
        />
        {!isLocked && !nameFocused && <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', flexShrink: 0, pointerEvents: 'none' }}>✎</span>}
        {subs.length > 0 && (
          <button
            type="button"
            disabled={isLocked}
            onClick={e => { e.stopPropagation(); onSetChecked(subs.map(p => p.id), !allChecked) }}
            title={isLocked ? `${nChecked} of ${subs.length} sub-phases checked` : allChecked ? 'Every sub-phase in this phase is checked. Click to untick them all.' : 'Tick every sub-phase in this phase as checked and complete'}
            style={{
              flexShrink: 0, fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 99, lineHeight: 1.5,
              border: allChecked ? '1px solid #16a34a' : '1px solid rgba(255,255,255,0.3)',
              background: allChecked ? '#16a34a' : 'transparent', color: allChecked ? '#fff' : 'rgba(255,255,255,0.85)',
              cursor: isLocked ? 'default' : 'pointer',
            }}
          >{allChecked ? '✓ All checked' : nChecked > 0 ? `✓ ${nChecked} of ${subs.length} checked` : 'Mark all checked'}</button>
        )}
        <span style={{ fontFamily: 'monospace', fontSize: 14, fontWeight: 700, color: '#7ab533', flexShrink: 0 }} title="This phase's total, without VAT">
          {total > 0 ? fmt(total) : '—'}
        </span>
        <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.55)', flexShrink: 0 }}>ex VAT</span>
        {!isLocked && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, flexShrink: 0 }} onClick={e => e.stopPropagation()}>
            <button style={{ ...addBtn, border: '1px solid rgba(255,255,255,0.2)', color: 'rgba(255,255,255,0.8)', fontSize: 11 }}
              onClick={() => onAddRoom(mainPhase)}>+ Room</button>
            <button style={{ ...addBtn, border: '1px solid rgba(255,255,255,0.2)', color: 'rgba(255,255,255,0.8)', fontSize: 11 }}
              onClick={() => onAddSubPhase(mainPhase, '')}>+ Sub-phase</button>
            <button className="icon-btn-touch" style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', fontSize: 14, padding: '0 2px' }}
              onClick={() => onDeleteMain(mainPhase)} title="Delete phase">×</button>
          </div>
        )}
      </div>

      {/* Phase body */}
      {open && (
        <div style={{ border: '1px solid #e2e8f0', borderTop: 'none', borderRadius: '0 0 8px 8px', padding: 12, background: '#fafafa' }}>
          {rooms.map(room => (
            <RoomBlock
              key={room}
              mainPhase={mainPhase}
              room={room}
              phases={phases}
              markup={markup}
              jobType={jobType}
              isLocked={isLocked}
              collapsed={collapsed}
              toggle={toggle}
              onUpdatePhase={onUpdatePhase}
              onDeletePhase={onDeletePhase}
              onDuplicatePhase={onDuplicatePhase}
              onAddSubPhase={onAddSubPhase}
              onAddTask={onAddTask}
              onRenameRoom={onRenameRoom}
              onSaveToBO={onSaveToBO}
              labourTrades={labourTrades}
              boProducts={boProducts}
              boPlantItems={boPlantItems}
              boPhases={boPhases}
              boSubPhases={boSubPhases}
              boTasks={boTasks}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// ── Main QuoteWorkspace ────────────────────────────────────────────────────────

export interface QuoteWorkspaceProps {
  phases:            QuotePhase[]
  markup:            number
  vatOn?:            boolean
  isLocked?:         boolean
  onChange:          (phases: QuotePhase[]) => void
  onAIGenerate?:     () => void
  aiGenerating?:     boolean
  /** why the quote started empty (an empty or missing template) */
  emptyNote?:        string
  jobType?:          string
  /** Called when user clicks "Save to BO" on a sub-phase */
  onSaveToBO?:       (phase: QuotePhase) => void
  /** Back Office labour trades — shown as a rate picker on Labour cost rows */
  labourTrades?:     BOLabourTrade[]
  /** Back Office products — used in the product picker */
  boProducts?:       BOProduct[]
  /** Back Office plant items — used in the plant picker */
  boPlantItems?:     BOPlantItem[]
  /** Back Office phases — for sub-phase picker grouping */
  boPhases?:         BOPhase[]
  /** Back Office sub-phases — shown in the sub-phase picker when adding */
  boSubPhases?:      BOSubPhase[]
  /** Back Office tasks — used for electrical items selector */
  boTasks?:          BOTask[]
  /** How the quote was created — drives empty-state messaging */
  quoteSource?:      'takeoff' | 'ai' | 'manual' | 'quick'
  /** Opens the BO library picker modal */
  onOpenLibrary?:    () => void
  /** This quote's reference and id, so the breakdown never compares it with itself */
  quoteRefs?:        (string | undefined)[]
  /** The customer discount (before VAT) the payment plan gives, shown in the footer and taken off its total */
  customerDiscountExVat?: number
}

/** The collapse keys (main phase, room, sub-phase, task) that close the given phases. */
function collapseKeysFor(list: QuotePhase[], keys: Set<string>): Set<string> {
  for (const p of list) {
    const mp = p.parentPhase || '(No Phase)'
    const rl = p.roomLabel  || ''
    keys.add(`mp_${mp}`)
    if (rl) keys.add(`rm_${mp}_${rl}`)
    keys.add(`sp_${p.id}`)
    getTaskGroups(p.items).filter(Boolean).forEach(tg => keys.add(`tk_${p.id}_${tg}`))
  }
  return keys
}

export default function QuoteWorkspace({ phases, markup, vatOn = true, isLocked = false, onChange, onAIGenerate, aiGenerating, emptyNote, jobType, onSaveToBO, labourTrades = [], boProducts = [], boPlantItems = [], boPhases = [], boSubPhases = [], boTasks = [], quoteSource, onOpenLibrary, quoteRefs = [], customerDiscountExVat = 0 }: QuoteWorkspaceProps) {
  // A quote opens with its phases collapsed (no flash of everything open first)
  const [collapsed, setCollapsed] = useState<Set<string>>(() => collapseKeysFor(phases, new Set<string>()))
  const [search,    setSearch]    = useState('')
  const [subPhasePicker, setSubPhasePicker] = useState<{ mainPhase: string; room: string } | null>(null)
  // Which room the sub-phase being picked goes in ('' = none), chosen in the picker when the phase already has rooms
  const [pickerRoom, setPickerRoom] = useState('')
  const [pickerSearch, setPickerSearch]     = useState('')
  // The picker opens on the phase you are adding to; 'show all' lists every phase's sub-phases
  const [pickerShowAll, setPickerShowAll]     = useState(false)
  useEffect(() => { setPickerShowAll(false) }, [subPhasePicker?.mainPhase])

  const toggle = useCallback((k: string) => {
    setCollapsed(prev => {
      const next = new Set(prev)
      next.has(k) ? next.delete(k) : next.add(k)
      return next
    })
  }, [])

  // ── Backfill item descriptions from back office or item type ───────────────
  const backfilledPhases = React.useMemo(
    () => backfillItemDescriptions(phases, boTasks),
    [phases, boTasks]
  )

  // ── Filter ───────────────────────────────────────────────────────────────
  const q = search.toLowerCase().trim()
  const visiblePhases = q
    ? backfilledPhases.filter(p =>
        (p.parentPhase ?? '').toLowerCase().includes(q) ||
        (p.roomLabel   ?? '').toLowerCase().includes(q) ||
        p.phase.toLowerCase().includes(q) ||
        p.items.some(i => i.desc.toLowerCase().includes(q) || (i.notes ?? '').toLowerCase().includes(q))
      )
    : backfilledPhases

  // ── Helpers for updating phases array ────────────────────────────────────
  function updatePhase(updated: QuotePhase) {
    onChange(phases.map(p => p.id === updated.id ? updated : p))
  }
  function deletePhase(id: number) {
    onChange(phases.filter(p => p.id !== id))
  }
  function duplicatePhase(p: QuotePhase) {
    const idx = phases.findIndex(x => x.id === p.id)
    const copy: QuotePhase = {
      ...JSON.parse(JSON.stringify(p)),
      id: uid(),
      items: p.items.map(i => ({ ...i, id: uid() })),
    }
    const next = [...phases]
    next.splice(idx + 1, 0, copy)
    onChange(next)
  }
  function addSubPhase(mainPhase: string, room: string) {
    if (boSubPhases.length > 0) {
      setPickerSearch('')
      setPickerRoom(room)
      setSubPhasePicker({ mainPhase, room })
    } else {
      createSubPhase(mainPhase, room, 'New Sub-Phase', undefined)
    }
  }

  function createSubPhase(mainPhase: string, room: string, name: string, boSubPhaseId: string | undefined) {
    const newPhase: QuotePhase = {
      id: uid(), phase: name, parentPhase: mainPhase,
      roomLabel: room || undefined,
      source: 'manual', itemStatus: 'manual',
      boSubPhaseId,
      items: [],
      estimatorItems: [], useEstimator: false,
    }
    onChange([...phases, newPhase])
    setSubPhasePicker(null)
  }
  function addRoom(mainPhase: string) {
    addSubPhase(mainPhase, 'New Room')
  }
  function addMainPhase() {
    const newPhase: QuotePhase = {
      id: uid(), phase: 'New Sub-Phase', parentPhase: 'New Phase',
      items: [],
      estimatorItems: [], useEstimator: false,
    }
    onChange([...phases, newPhase])
  }
  function handleRefreshFromBO() {
    const linkedCount = phases.reduce((s, p) =>
      s + p.items.filter(i => i.boTaskId).length
        + (p.products ?? []).filter(pr => pr.boProductId).length
        + (p.plantItems ?? []).filter(pl => pl.boPlantId).length, 0)
    if (linkedCount === 0) {
      alert('Nothing in this quote is linked to Back Office — nothing to refresh.')
      return
    }
    if (!confirm(
      `Refresh ${linkedCount} item${linkedCount !== 1 ? 's' : ''} in this quote with their current Back Office name and pricing?\n\n` +
      `This only changes this quote, right now — nothing else changes automatically, and nothing without a Back Office link is touched.`
    )) return
    const { phases: refreshed, updatedCount } = refreshFromBackOffice(phases, boTasks, boProducts, boPlantItems)
    onChange(refreshed)
    alert(`Updated ${updatedCount} item${updatedCount !== 1 ? 's' : ''} from Back Office.`)
  }
  function addTask(phaseId: number) {
    // Task groups are created implicitly when users add their first item
    // No placeholder items needed
  }
  // Only this quote's own phase name changes: Back Office and the master templates are never written to.
  function renameMain(oldName: string, rawName: string) {
    const newName = rawName.trim()
    if (!newName || newName === oldName) return
    if (getMainPhases(phases).includes(newName)) {
      alert(`This quote already has a phase called "${newName}". Pick a different name.`)
      return
    }
    onChange(phases.map(p => (p.parentPhase || '(No Phase)') === oldName ? { ...p, parentPhase: newName } : p))
    // a phase and its rooms are opened/closed by name, so carry that across the rename
    setCollapsed(prev => {
      const next = new Set<string>()
      prev.forEach(k => {
        if (k === `mp_${oldName}`) next.add(`mp_${newName}`)
        else if (k.startsWith(`rm_${oldName}_`)) next.add(`rm_${newName}_${k.slice(`rm_${oldName}_`.length)}`)
        else next.add(k)
      })
      return next
    })
  }
  // tick or untick 'checked' on several sub-phases in ONE change (calling updatePhase for each would keep only the last)
  function setChecked(ids: number[], checked: boolean) {
    const set = new Set(ids)
    onChange(phases.map(p => (set.has(p.id)
      ? (checked ? { ...p, checked: true, needsReview: false, reviewNote: undefined } : { ...p, checked: false })
      : p)))
  }
  function deleteMain(name: string) {
    if (!confirm(`Delete phase "${name}" and all its contents?`)) return
    onChange(phases.filter(p => (p.parentPhase || '(No Phase)') !== name))
  }
  function renameRoom(mainPhase: string, oldRoom: string, rawRoom: string) {
    const newRoom = rawRoom.trim()
    if (!newRoom || newRoom === oldRoom) return
    if (getRoomLabels(phases, mainPhase).includes(newRoom)) {
      alert(`This phase already has a room called "${newRoom}". Pick a different name.`)
      return
    }
    onChange(phases.map(p =>
      (p.parentPhase || '(No Phase)') === mainPhase && (p.roomLabel || '') === oldRoom
        ? { ...p, roomLabel: newRoom || undefined }
        : p
    ))
  }

  // ── Collapse all / expand all ─────────────────────────────────────────────
  function expandAll() { setCollapsed(new Set()) }
  function collapseAll() { setCollapsed(collapseKeysFor(phases, new Set<string>())) }

  // A quote opens with its phases collapsed (saved, or built by the AI, a template or a Take-off import). Phases that arrive together are collapsed;
  // a single sub-phase you add yourself stays open so you can work on it.
  const seenPhaseIds = useRef<Set<string>>(new Set(phases.map(p => String(p.id))))
  useEffect(() => {
    const fresh = phases.filter(p => !seenPhaseIds.current.has(String(p.id)))
    if (fresh.length === 0) return
    const first = seenPhaseIds.current.size === 0   // the quote was empty when opened and has just been filled
    fresh.forEach(p => seenPhaseIds.current.add(String(p.id)))
    if (first || fresh.length > 1) setCollapsed(prev => collapseKeysFor(fresh, new Set(prev)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phases])

  // ── Grand totals ──────────────────────────────────────────────────────────
  const grandCost = phases.reduce((s, p) => s + calcPhase(p), 0)
  const grandSell = phases.reduce((s, p) => s + calcPhaseSell(p, markup), 0)
  const grandDiscount = customerDiscountExVat > 0.004 ? customerDiscountExVat : 0
  const grandVat  = vatOn ? (grandSell - grandDiscount) * 0.2 : 0
  const grandTotal = grandSell - grandDiscount + grandVat

  const mainPhases = getMainPhases(visiblePhases)

  // the Wall Tiling areas saved in this quote, for the Tiling Preparation calculator's copy button
  const sharedWallRooms = sharedWallRoomsFrom(phases.map(p => p.calcState))

  return (
    <SharedWallAreasProvider rooms={sharedWallRooms} prepFloors={sharedPrepFloorsFrom(phases.map(p => p.calcState))}>
    <div style={{ fontSize: 13 }}>
      {/* Toolbar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        {/* Search */}
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: 12 }}>🔍</span>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Filter phases, rooms, tasks…"
            style={{ width: '100%', padding: '7px 10px 7px 30px', border: '1px solid #e2e8f0', borderRadius: 6, fontSize: 12, boxSizing: 'border-box', outline: 'none' }}
          />
          {search && <button onClick={() => setSearch('')} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 14 }}>×</button>}
        </div>
        <button style={{ ...addBtn, fontSize: 11 }} onClick={expandAll}>▼▼ Expand All</button>
        <button style={{ ...addBtn, fontSize: 11 }} onClick={collapseAll}>▶▶ Collapse All</button>
        {!isLocked && (
          <button style={{ ...addBtn, fontSize: 11, borderColor: '#7ab533', color: '#16a34a' }} onClick={onOpenLibrary ?? addMainPhase}>
            + Add Phase
          </button>
        )}
        {/* "Refresh from Back Office" was taken out of the toolbar on purpose: a quote is a saved record, new quotes start from current Back Office prices. handleRefreshFromBO is left in place. */}
      </div>

      {/* Empty / landing state */}
      {mainPhases.length === 0 && !search && (
        <div style={{ padding: '40px 20px', border: '2px dashed #e2e8f0', borderRadius: 12, textAlign: 'center' }}>

          {/* Manual mode empty state */}
          {quoteSource === 'manual' ? (
            <>
              <div style={{ fontSize: 32, marginBottom: 12 }}>📋</div>
              <div style={{ fontWeight: 700, fontSize: 17, color: '#1e293b', marginBottom: 8 }}>
                Select your phases to start the quote
              </div>
              <div style={{ fontSize: 13, color: '#64748b', margin: '0 auto', maxWidth: 360, lineHeight: 1.6 }}>
                Click <strong>+ Add Phase</strong> above to choose from your Back Office phases, or use the search to filter once phases are added.
              </div>
              {emptyNote && <div role="status" style={{ fontSize: 13, color: '#92400e', background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: 8, padding: '8px 12px', margin: '14px auto 0', maxWidth: 420, lineHeight: 1.5 }}>{emptyNote}</div>}
            </>
          ) : (
            <>
          <div style={{ fontSize: 28, marginBottom: 10 }}>📋</div>
          <div style={{ fontWeight: 700, fontSize: 16, color: '#1e293b', marginBottom: 6 }}>
            Your quote workspace is empty
          </div>
          <div style={{ fontSize: 13, color: '#64748b', marginBottom: 28, maxWidth: 420, margin: '0 auto 28px' }}>
            Start by importing from the Takeoff tool or generating from a scope of works.
          </div>

          {/* Primary CTAs */}
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 20 }}>
            <button
              onClick={onAIGenerate}
              disabled={aiGenerating || !onAIGenerate}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                padding: '18px 28px', background: '#fdf4ff',
                border: '2px solid #e9d5ff', borderRadius: 10,
                cursor: aiGenerating ? 'wait' : 'pointer', minWidth: 160,
              }}
            >
              <span style={{ fontSize: 28 }}>{aiGenerating ? '⏳' : '✦'}</span>
              <span style={{ fontWeight: 700, fontSize: 14, color: '#7c3aed' }}>
                {aiGenerating ? 'Generating…' : 'Generate from Scope'}
              </span>
              <span style={{ fontSize: 11, color: '#64748b', textAlign: 'center', lineHeight: 1.4 }}>
                Type your scope of works on the left, then click here to build the quote with AI
              </span>
            </button>
          </div>

            </> /* end non-manual empty state */
          )}
        </div>
      )}

      {/* Filtered empty state */}
      {mainPhases.length === 0 && !!search && (
        <div style={{ textAlign: 'center', padding: '40px 20px', border: '2px dashed #e2e8f0', borderRadius: 8, color: '#94a3b8' }}>
          No results for &ldquo;{search}&rdquo;
        </div>
      )}

      {/* How many sub-phases are ticked as checked and complete (internal progress, never shown to the client) */}
      {phases.length > 0 && (() => {
        const nAll = phases.length
        const nDone = phases.filter(p => p.checked).length
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '0 0 10px', fontSize: 12, color: '#475569' }} title="Tick a sub-phase's green circle when you have priced it and checked it is complete">
            <div style={{ flex: 1, maxWidth: 220, height: 6, borderRadius: 99, background: '#e2e8f0', overflow: 'hidden' }}>
              <div style={{ width: `${Math.round((100 * nDone) / nAll)}%`, height: '100%', background: '#16a34a' }} />
            </div>
            <span><strong style={{ color: nDone === nAll ? '#16a34a' : '#1e293b' }}>{nDone} of {nAll}</strong> sub-phases checked{nDone === nAll ? ' ✓' : ''}</span>
          </div>
        )
      })()}

      {/* Phase blocks */}
      {mainPhases.map(mp => (
        <PhaseBlock
          key={mp}
          mainPhase={mp}
          phases={visiblePhases}
          markup={markup}
          jobType={jobType}
          isLocked={isLocked}
          collapsed={collapsed}
          toggle={toggle}
          onUpdatePhase={updatePhase}
          onSetChecked={setChecked}
          onDeletePhase={deletePhase}
          onDuplicatePhase={duplicatePhase}
          onAddSubPhase={addSubPhase}
          onAddRoom={addRoom}
          onAddTask={addTask}
          onRenameMain={renameMain}
          onDeleteMain={deleteMain}
          onRenameRoom={renameRoom}
          onSaveToBO={onSaveToBO}
          labourTrades={labourTrades}
          boProducts={boProducts}
          boPlantItems={boPlantItems}
          boPhases={boPhases}
          boSubPhases={boSubPhases}
          boTasks={boTasks}
        />
      ))}

      {/* Grand total footer */}
      {/* ── Phase breakdown chart ─────────────────────────────────────────────── */}
      {phases.length > 0 && (() => {
        // Use all phases (not search-filtered) and group by parentPhase
        const allMainPhases = getMainPhases(phases)

        return (
          <div>
            <QuoteBreakdownCards phases={phases} markup={markup} jobType={jobType} quoteRefs={quoteRefs} />

            {/* Labour by trade + days per phase */}
            {(() => {
              // Trade data is stored as QuoteItems with desc like "Carpenter × 5 day"
              // Parse these to build trade and phase summaries
              type TradeRow = { days: number; cost: number; sell: number; dayRate: number }
              const byTrade = new Map<string, TradeRow>()
              const byPhase: { phase: string; trades: { trade: string; days: number; cost: number; sell: number }[] }[] = []

              for (const mp of allMainPhases) {
                const mpPhases = phases.filter(p => (p.parentPhase || '(No Phase)') === mp)
                const phaseTradeMap = new Map<string, { days: number; cost: number; sell: number }>()

                for (const p of mpPhases) {
                  const mkp = 1 + markup / 100
                  for (const item of p.items) {
                    if (item.enabled === false || item.itemType !== 'labour') continue
                    // Match trade picker format: "TradeName × N day/half-day/hr"
                    const m = (item.desc || '').match(/^(.+?)\s*[×x]\s*([\d.]+)\s*(day|half-day|hr)/i)
                    if (!m) continue
                    const tradeName = m[1].trim()
                    const qty = parseFloat(m[2])
                    const unit = m[3].toLowerCase()
                    const days = unit === 'day' ? qty : unit === 'half-day' ? qty * 0.5 : qty / 8
                    const cost = (Number(item.labour) || 0) * Math.max(item.qty ?? 1, 1)
                    const sell = cost * mkp
                    const rateMatch = (item.notes || '').match(/£([\d.]+)\//)
                    const dayRate = rateMatch ? parseFloat(rateMatch[1]) : (days > 0 ? Math.round(cost / days) : 0)
                    const ex = byTrade.get(tradeName) ?? { days: 0, cost: 0, sell: 0, dayRate }
                    byTrade.set(tradeName, { days: ex.days + days, cost: ex.cost + cost, sell: ex.sell + sell, dayRate: ex.dayRate || dayRate })
                    const pt = phaseTradeMap.get(tradeName) ?? { days: 0, cost: 0, sell: 0 }
                    phaseTradeMap.set(tradeName, { days: pt.days + days, cost: pt.cost + cost, sell: pt.sell + sell })
                  }
                }
                if (phaseTradeMap.size > 0) {
                  byPhase.push({ phase: mp, trades: [...phaseTradeMap.entries()].map(([trade, v]) => ({ trade, ...v })) })
                }
              }

              if (byTrade.size === 0) return null
              const tradeRows = [...byTrade.entries()].sort((a, b) => b[1].cost - a[1].cost)
              const totalDays = tradeRows.reduce((s, [, v]) => s + v.days, 0)
              const totalCost = tradeRows.reduce((s, [, v]) => s + v.cost, 0)
              const totalSell = tradeRows.reduce((s, [, v]) => s + v.sell, 0)
              const fmtDays = (d: number) => d % 1 === 0 ? `${d}d` : `${d.toFixed(1)}d`

              return (
                <div style={{ marginTop: 12, padding: '4px 14px 14px', background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                  {/* Trade summary */}
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.8px', textTransform: 'uppercase', color: '#64748b', marginBottom: 8 }}>
                      Labour by Trade
                    </div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                      <thead>
                        <tr style={{ background: '#f1f5f9' }}>
                          <th style={{ padding: '5px 8px', textAlign: 'left', color: '#64748b', fontWeight: 700 }}>Trade</th>
                          <th style={{ padding: '5px 8px', textAlign: 'right', color: '#64748b', fontWeight: 700 }}>Days</th>
                          <th style={{ padding: '5px 8px', textAlign: 'right', color: '#64748b', fontWeight: 700 }}>Day Rate</th>
                          <th style={{ padding: '5px 8px', textAlign: 'right', color: '#64748b', fontWeight: 700 }}>Cost</th>
                          <th style={{ padding: '5px 8px', textAlign: 'right', color: '#64748b', fontWeight: 700 }}>Sell</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tradeRows.map(([trade, v]) => (
                          <tr key={trade} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '6px 8px', fontWeight: 600, color: '#1e293b' }}>{trade}</td>
                            <td style={{ padding: '6px 8px', textAlign: 'right', fontFamily: 'monospace', color: '#7c3aed' }}>{fmtDays(v.days)}</td>
                            <td style={{ padding: '6px 8px', textAlign: 'right', fontFamily: 'monospace', color: '#64748b' }}>{fmt(v.dayRate)}</td>
                            <td style={{ padding: '6px 8px', textAlign: 'right', fontFamily: 'monospace', color: '#e67e22' }}>{fmt(v.cost)}</td>
                            <td style={{ padding: '6px 8px', textAlign: 'right', fontFamily: 'monospace', color: '#1e293b' }}>{fmt(v.sell)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr style={{ background: '#f1f5f9', fontWeight: 700 }}>
                          <td style={{ padding: '6px 8px', color: '#1e293b' }}>Total</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', fontFamily: 'monospace', color: '#7c3aed' }}>{fmtDays(totalDays)}</td>
                          <td style={{ padding: '6px 8px' }}></td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', fontFamily: 'monospace', color: '#e67e22' }}>{fmt(totalCost)}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', fontFamily: 'monospace', color: '#7ab533' }}>{fmt(totalSell)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Days per phase */}
                  {byPhase.length > 1 && (
                    <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.8px', textTransform: 'uppercase', color: '#64748b', marginBottom: 8 }}>
                        Labour Days by Phase
                      </div>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                        <thead>
                          <tr style={{ background: '#f1f5f9' }}>
                            <th style={{ padding: '5px 8px', textAlign: 'left', color: '#64748b', fontWeight: 700 }}>Phase</th>
                            <th style={{ padding: '5px 8px', textAlign: 'left', color: '#64748b', fontWeight: 700 }}>Trades</th>
                            <th style={{ padding: '5px 8px', textAlign: 'right', color: '#64748b', fontWeight: 700 }}>Days</th>
                            <th style={{ padding: '5px 8px', textAlign: 'right', color: '#64748b', fontWeight: 700 }}>Cost</th>
                            <th style={{ padding: '5px 8px', textAlign: 'right', color: '#64748b', fontWeight: 700 }}>Sell</th>
                          </tr>
                        </thead>
                        <tbody>
                          {byPhase.map(({ phase, trades }) => {
                            const pDays = trades.reduce((s, t) => s + t.days, 0)
                            const pCost = trades.reduce((s, t) => s + t.cost, 0)
                            const pSell = trades.reduce((s, t) => s + t.sell, 0)
                            return (
                              <tr key={phase} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '6px 8px', fontWeight: 600, color: '#1e293b', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{phase}</td>
                                <td style={{ padding: '6px 8px', color: '#64748b' }}>
                                  {trades.map(t => `${t.trade} (${fmtDays(t.days)})`).join(', ')}
                                </td>
                                <td style={{ padding: '6px 8px', textAlign: 'right', fontFamily: 'monospace', color: '#7c3aed', whiteSpace: 'nowrap' }}>{fmtDays(pDays)}</td>
                                <td style={{ padding: '6px 8px', textAlign: 'right', fontFamily: 'monospace', color: '#e67e22', whiteSpace: 'nowrap' }}>{fmt(pCost)}</td>
                                <td style={{ padding: '6px 8px', textAlign: 'right', fontFamily: 'monospace', color: '#1e293b', whiteSpace: 'nowrap' }}>{fmt(pSell)}</td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )
            })()}
          </div>
        )
      })()}

      {phases.length > 0 && (
        <div style={{ borderTop: '2px solid #e2e8f0', marginTop: 8, paddingTop: 12, display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center' }}>
          <div style={{ fontSize: 12, color: '#64748b' }}>Cost: <span style={{ fontFamily: 'monospace', color: '#e67e22', fontWeight: 600 }}>{fmt(grandCost)}</span></div>
          <div style={{ fontSize: 12, color: '#64748b' }}>Sell (ex-VAT): <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{fmt(grandSell)}</span></div>
          {grandDiscount > 0 && <div style={{ fontSize: 12, color: '#64748b' }} title="From the payment plan, before VAT">Customer discount: <span style={{ fontFamily: 'monospace', color: '#b45309', fontWeight: 600 }}>-{fmt(grandDiscount)}</span></div>}
          {vatOn && <div style={{ fontSize: 12, color: '#64748b' }}>VAT: <span style={{ fontFamily: 'monospace', color: '#4a90a4' }}>{fmt(grandVat)}</span></div>}
          <div style={{ fontSize: 16, fontWeight: 700, fontFamily: 'monospace', color: '#7ab533' }}>Total: {fmt(grandTotal)}</div>
        </div>
      )}

      {/* ── Sub-phase picker modal ──────────────────────────────────────────── */}
      {subPhasePicker && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
          onClick={() => setSubPhasePicker(null)}>
          <div style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 480, maxHeight: '70vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
            onClick={e => e.stopPropagation()}>
            <div style={{ padding: '16px 18px', borderBottom: '1px solid #e2e8f0' }}>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>Add Sub-Phase</div>
              {(() => {
                const existing = getRoomLabels(phases, subPhasePicker.mainPhase).filter(Boolean)
                const isNewRoom = !!subPhasePicker.room && !existing.includes(subPhasePicker.room)
                if (isNewRoom) return <div style={{ fontSize: 12, color: '#166534', marginBottom: 10 }}>📍 Goes in a new room: {subPhasePicker.room} (rename it afterwards)</div>
                if (existing.length === 0) return null
                return (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <label style={{ fontSize: 12, color: '#64748b' }}>📍 Put it in</label>
                    <select value={pickerRoom} onChange={e => setPickerRoom(e.target.value)} style={{ flex: 1, padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 7, fontSize: 13 }}>
                      <option value="">No room</option>
                      {existing.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                )
              })()}
              <input
                autoFocus
                value={pickerSearch}
                onChange={e => setPickerSearch(e.target.value)}
                placeholder="Search sub-phases…"
                style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 7, fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ overflowY: 'auto', flex: 1, padding: '8px 0' }}>
              {(() => {
                const q = pickerSearch.toLowerCase()
                const replaced = replacedSubPhaseIds(boSubPhases)   // old price lists that a calculator now prices
                const filtered = boSubPhases.filter(sp => !isRetiredSubPhase(sp.canonical_id) && !replaced.has(sp.id) && (!q || sp.name.toLowerCase().includes(q)))
                // The Back Office phase this quote phase is: from the sub-phases already in it (the one most of them come from), else by its name
                // ("Decoration", or an older "Phase 11 – Decoration")
                const inThisPhase = phases.filter(p => (p.parentPhase || '(No Phase)') === subPhasePicker.mainPhase)
                const votes = new Map<string, number>()
                for (const p of inThisPhase) {
                  const bo = p.boSubPhaseId ? boSubPhases.find(b => b.id === p.boSubPhaseId) : undefined
                  if (bo?.phase_id) votes.set(bo.phase_id, (votes.get(bo.phase_id) ?? 0) + 1)
                }
                const plain = (n: string) => n.toLowerCase().replace(/^phase\s*\d+\s*[-–—:]?\s*/, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
                const byVotes = [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
                const currentPhaseId = byVotes ?? boPhases.find(bp => plain(bp.name) === plain(subPhasePicker.mainPhase))?.id
                const currentPhase = currentPhaseId ? boPhases.find(bp => bp.id === currentPhaseId) : undefined
                const addedIds = new Set(inThisPhase.map(p => p.boSubPhaseId).filter(Boolean))
                const onlyThisPhase = !!currentPhase && !pickerShowAll && !q
                const shown = onlyThisPhase ? filtered.filter(sp => sp.phase_id === currentPhase!.id) : filtered
                const grouped = boPhases
                  .map(bp => ({ phase: bp, subs: shown.filter(sp => sp.phase_id === bp.id) }))
                  .filter(g => g.subs.length > 0)
                  .sort((a, b) => (a.phase.id === currentPhaseId ? -1 : 0) - (b.phase.id === currentPhaseId ? -1 : 0))
                // Also show sub-phases not matched to any known phase
                const ungrouped = onlyThisPhase ? [] : shown.filter(sp => !boPhases.find(bp => bp.id === sp.phase_id))
                return (
                  <>
                    {onlyThisPhase && (
                      <div style={{ padding: '2px 16px 6px', fontSize: 12, color: '#64748b' }}>
                        Sub-phases of <strong>{currentPhase!.name}</strong>. A tick means it is already in this phase (you can still add it again, for another room).
                      </div>
                    )}
                    {grouped.map(g => (
                      <div key={g.phase.id}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: '#94a3b8', padding: '6px 16px 2px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{g.phase.name}</div>
                        {g.subs.map(sp => (
                          <button key={sp.id}
                            onClick={() => createSubPhase(subPhasePicker.mainPhase, pickerRoom, sp.name, sp.id)}
                            style={{ display: 'block', width: '100%', textAlign: 'left', padding: '9px 16px', fontSize: 13, background: 'none', border: 'none', cursor: 'pointer', color: '#1e293b' }}
                            onMouseEnter={e => (e.currentTarget.style.background = '#f1f5f9')}
                            onMouseLeave={e => (e.currentTarget.style.background = 'none')}
                          >
                            {sp.name}{addedIds.has(sp.id) && <span style={{ marginLeft: 8, fontSize: 11, color: '#16a34a' }}>✓ in this phase</span>}
                          </button>
                        ))}
                      </div>
                    ))}
                    {onlyThisPhase && (
                      <button type="button" onClick={() => setPickerShowAll(true)}
                        style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 16px', fontSize: 12.5, background: 'none', border: 'none', borderTop: '1px solid #f1f5f9', cursor: 'pointer', color: '#0369a1' }}>
                        Show sub-phases from all the other phases…
                      </button>
                    )}
                    {ungrouped.map(sp => (
                      <button key={sp.id}
                        onClick={() => createSubPhase(subPhasePicker.mainPhase, pickerRoom, sp.name, sp.id)}
                        style={{ display: 'block', width: '100%', textAlign: 'left', padding: '9px 16px', fontSize: 13, background: 'none', border: 'none', cursor: 'pointer', color: '#1e293b' }}
                        onMouseEnter={e => (e.currentTarget.style.background = '#f1f5f9')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'none')}
                      >
                        {sp.name}
                      </button>
                    ))}
                    {shown.length === 0 && (
                      <div style={{ padding: '12px 16px', fontSize: 13, color: '#94a3b8' }}>No matches — use Custom below.</div>
                    )}
                  </>
                )
              })()}
            </div>
            <div style={{ borderTop: '1px solid #e2e8f0', padding: '10px 16px' }}>
              <button
                onClick={() => createSubPhase(subPhasePicker.mainPhase, pickerRoom, pickerSearch.trim() || 'New Sub-Phase', undefined)}
                style={{ width: '100%', padding: '9px', border: '1px dashed #d1d5db', borderRadius: 7, background: '#f8fafc', fontSize: 13, cursor: 'pointer', color: '#374151', textAlign: 'center' }}
              >
                + Custom{pickerSearch.trim() ? `: "${pickerSearch.trim()}"` : ' (blank)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </SharedWallAreasProvider>
  )
}
