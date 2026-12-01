// Back Office CRUD helpers + sync from product defaults
// All functions take a Supabase browser client and userId.

import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  BOLabourTrade, BOPhase, BOSubPhase, BOTask,
  BOProduct, BOPlantItem, BOTakeoffTool, BOTakeoffSubtype,
  BOToolTaskMapping, BOFormulaRule, BOAIScopeMapping,
  BOWallType, BOWallLayer,
} from './back-office-types'
import { TAKEOFF_PHASES, WALL_MAKEUPS, DWARF_WALL_MAKEUPS, PHASE_MAKEUPS, type FloorMakeup, type LayerQtyType } from './takeoff-types'
import { CANONICAL_PHASE_IDS } from './product-config'
import { ALL_PHASE_SUBPHASES } from './phase-tasks'
import { DEFAULT_DEMO_SUBPHASES } from './demolition-data'
import { BUILT_ASSEMBLY_CANONICAL_IDS } from './built-assembly-ids'
import { swapForCalculators } from './ai-calc-first'
import { PLANT_LIBRARY } from './plant-library'
import { buildDeletedIndex, BO_TABLE_KIND, type BoDeletedIndex } from './bo-deleted'

// ── Deleted standard items ────────────────────────────────────────────────────
// A standard (built-in) phase, sub-phase or task that the company deletes is remembered here so the sync below does not put it back the next time
// Back Office opens. Items the company made itself have no canonical_id and are not recorded. Without the table (supabase/bo-deleted-items.sql) this
// does nothing and the old behaviour stays.

async function rememberDeletedStandard(sb: SupabaseClient, table: 'bo_phases' | 'bo_sub_phases' | 'bo_tasks', id: string): Promise<void> {
  try {
    const { data } = await sb.from(table).select('user_id, canonical_id, name').eq('id', id).maybeSingle()
    if (!data?.canonical_id) return
    await sb.from('bo_deleted_items').upsert(
      { user_id: data.user_id, kind: BO_TABLE_KIND[table], canonical_id: data.canonical_id, name: data.name ?? null },
      { onConflict: 'user_id,kind,canonical_id' },
    )
  } catch { /* the table is not there yet: nothing to remember */ }
}

async function loadDeletedIndex(sb: SupabaseClient, userId: string): Promise<BoDeletedIndex> {
  try {
    const { data, error } = await sb.from('bo_deleted_items').select('kind, canonical_id').eq('user_id', userId)
    return buildDeletedIndex(error ? [] : (data as { kind: string; canonical_id: string }[] | null))
  } catch { return buildDeletedIndex([]) }
}

/** The standard items this company has deleted, for the Restore list. */
export async function fetchDeletedStandardItems(sb: SupabaseClient, userId: string): Promise<{ id: string; kind: string; canonical_id: string; name: string | null; deleted_at: string }[]> {
  try {
    const { data, error } = await sb.from('bo_deleted_items').select('id, kind, canonical_id, name, deleted_at').eq('user_id', userId).order('deleted_at', { ascending: false })
    return error ? [] : (data ?? [])
  } catch { return [] }
}

/** Let a deleted standard item come back: forget it, and the next sync puts it (and, for a phase or sub-phase, what was under it) back. */
export async function restoreDeletedStandardItem(sb: SupabaseClient, tombstoneId: string): Promise<void> {
  await sb.from('bo_deleted_items').delete().eq('id', tombstoneId)
}

// ── Labour Trades ─────────────────────────────────────────────────────────────

export async function fetchLabourTrades(sb: SupabaseClient, userId: string): Promise<BOLabourTrade[]> {
  const { data } = await sb.from('bo_labour_trades').select('*').eq('user_id', userId).order('display_order')
  return data ?? []
}

export async function upsertLabourTrade(sb: SupabaseClient, trade: Partial<BOLabourTrade> & { user_id: string }): Promise<BOLabourTrade | null> {
  const { id, ...rest } = trade as BOLabourTrade
  const row = id ? { id, ...rest } : rest
  const { data } = await sb.from('bo_labour_trades').upsert({ ...row, updated_at: new Date().toISOString() }).select().single()
  return data
}

export async function deleteLabourTrade(sb: SupabaseClient, id: string): Promise<void> {
  await sb.from('bo_labour_trades').delete().eq('id', id)
}

// ── Phases ────────────────────────────────────────────────────────────────────

export async function fetchPhases(sb: SupabaseClient, userId: string): Promise<BOPhase[]> {
  const { data } = await sb.from('bo_phases').select('*').eq('user_id', userId).order('display_order')
  return data ?? []
}

export async function upsertPhase(sb: SupabaseClient, phase: Partial<BOPhase> & { user_id: string }): Promise<BOPhase | null> {
  const { id, ...rest } = phase as BOPhase
  const row = id ? { id, ...rest } : rest
  const { data } = await sb.from('bo_phases').upsert(row).select().single()
  return data
}

export async function deletePhase(sb: SupabaseClient, id: string): Promise<void> {
  await rememberDeletedStandard(sb, 'bo_phases', id)
  await sb.from('bo_phases').delete().eq('id', id)
}

// ── Sub-Phases ────────────────────────────────────────────────────────────────

export async function fetchSubPhases(sb: SupabaseClient, userId: string, phaseId?: string): Promise<BOSubPhase[]> {
  let q = sb.from('bo_sub_phases').select('*').eq('user_id', userId).order('display_order')
  if (phaseId) q = q.eq('phase_id', phaseId)
  const { data } = await q
  return data ?? []
}

export async function upsertSubPhase(sb: SupabaseClient, sp: Partial<BOSubPhase> & { user_id: string }): Promise<BOSubPhase | null> {
  const { id, ...rest } = sp as BOSubPhase
  const row = id ? { id, ...rest } : rest
  const { data } = await sb.from('bo_sub_phases').upsert(row).select().single()
  return data
}

export async function deleteSubPhase(sb: SupabaseClient, id: string): Promise<void> {
  // Tasks aren't cascade-deleted by the DB (their FK just nulls sub_phase_id),
  // which silently turns them into orphaned "Direct Tasks" — delete them explicitly first.
  await rememberDeletedStandard(sb, 'bo_sub_phases', id)
  await sb.from('bo_tasks').delete().eq('sub_phase_id', id)
  await sb.from('bo_sub_phases').delete().eq('id', id)
}

// ── Tasks ─────────────────────────────────────────────────────────────────────

export async function fetchTasks(sb: SupabaseClient, userId: string, phaseId?: string, subPhaseId?: string): Promise<BOTask[]> {
  let q = sb.from('bo_tasks').select('*').eq('user_id', userId).order('display_order')
  if (phaseId) q = q.eq('phase_id', phaseId)
  if (subPhaseId) q = q.eq('sub_phase_id', subPhaseId)
  const { data } = await q
  return data ?? []
}

/**
 * Fetch the Back Office default phases/sub-phases/tasks for a given job type,
 * returned as a structured object ready to be converted into QuotePhase[].
 *
 * Phases are filtered to those with no job_types restriction OR those that
 * explicitly include the requested jobType.
 */
export async function fetchQuoteDefaults(
  sb: SupabaseClient,
  userId: string,
  jobType: string,
): Promise<Array<{
  phaseName:   string
  phaseId:     string
  subPhaseName:string
  subPhaseId:  string
  /** the sub-phase's built-in id; a built-in calculator sub-phase is priced by its calculator, not by tasks */
  canonicalId: string | null
  markupPct:   number
  tasks: BOTask[]
}>> {
  const [{ data: phases }, { data: subPhases }, { data: tasks }] = await Promise.all([
    sb.from('bo_phases').select('*').eq('user_id', userId).eq('active', true).order('display_order'),
    sb.from('bo_sub_phases').select('*').eq('user_id', userId).eq('active', true).order('display_order'),
    sb.from('bo_tasks').select('*').eq('user_id', userId).eq('active', true).order('display_order'),
  ])

  if (!phases?.length) return []

  // Filter phases to those relevant to this job type (empty = all job types)
  const relevant = (phases ?? []).filter(p =>
    !p.job_types?.length || (p.job_types as string[]).includes(jobType)
  )

  const result: Array<{
    phaseName: string; phaseId: string
    subPhaseName: string; subPhaseId: string; canonicalId: string | null
    markupPct: number; tasks: BOTask[]
  }> = []

  // every sub-phase, the calculators too (they have no tasks), so that an old price list can be swapped for its calculator
  const every: typeof result = []
  for (const phase of phases) {
    const wanted = relevant.includes(phase)
    const phaseSubs = (subPhases ?? []).filter(sp => sp.phase_id === phase.id)
    for (const sp of phaseSubs) {
      const spTasks = (tasks ?? []).filter(t => t.sub_phase_id === sp.id)
      const row = {
        phaseName:    phase.name,
        phaseId:      phase.id,
        subPhaseName: sp.name,
        subPhaseId:   sp.id,
        canonicalId:  sp.canonical_id ?? null,
        markupPct:    sp.markup_pct ?? 0,
        tasks:        spTasks as BOTask[],
      }
      every.push(row)
      if (wanted && spTasks.length) result.push(row)
    }
  }

  return swapForCalculators(result, every)
}

/** Same as fetchQuoteDefaults but returns ALL sub-phases regardless of job type */
export async function fetchAllQuoteDefaults(
  sb: SupabaseClient,
  userId: string,
): Promise<Array<{
  phaseName:   string
  phaseId:     string
  subPhaseName:string
  subPhaseId:  string
  canonicalId: string | null
  markupPct:   number
  tasks: BOTask[]
}>> {
  const [{ data: phases }, { data: subPhases }, { data: tasks }] = await Promise.all([
    sb.from('bo_phases').select('*').eq('user_id', userId).eq('active', true).order('display_order'),
    sb.from('bo_sub_phases').select('*').eq('user_id', userId).eq('active', true).order('display_order'),
    sb.from('bo_tasks').select('*').eq('user_id', userId).eq('active', true).order('display_order'),
  ])
  if (!phases?.length) return []
  const result: Array<{ phaseName: string; phaseId: string; subPhaseName: string; subPhaseId: string; canonicalId: string | null; markupPct: number; tasks: BOTask[] }> = []
  for (const phase of phases ?? []) {
    const phaseSubs = (subPhases ?? []).filter(sp => sp.phase_id === phase.id)
    for (const sp of phaseSubs) {
      const spTasks = (tasks ?? []).filter(t => t.sub_phase_id === sp.id)
      result.push({ phaseName: phase.name, phaseId: phase.id, subPhaseName: sp.name, subPhaseId: sp.id, canonicalId: sp.canonical_id ?? null, markupPct: sp.markup_pct ?? 0, tasks: spTasks as BOTask[] })
    }
  }
  return result
}

export async function upsertTask(sb: SupabaseClient, task: Partial<BOTask> & { user_id: string }): Promise<BOTask | null> {
  const { data } = await upsertTaskWithError(sb, task)
  return data
}

export async function upsertTaskWithError(sb: SupabaseClient, task: Partial<BOTask> & { user_id: string }): Promise<{ data: BOTask | null; error: string | null }> {
  // Strip empty id (causes "invalid uuid" error) and empty timestamp strings
  // (empty string is invalid for TIMESTAMPTZ — same root cause as the product save bug).
  // recipe_items (the per-line labour/material/plant breakdown) is saved too now that supabase/phase15.sql has been
  // run; it used to be stripped because the column didn't exist on the live database.
  const { id, created_at, updated_at: _u, ...rest } = task as BOTask & { created_at?: string; updated_at?: string }
  const payload: Record<string, unknown> = { ...rest, updated_at: new Date().toISOString() }
  if (id)         payload.id         = id
  if (created_at) payload.created_at = created_at

  const { data, error } = await sb.from('bo_tasks').upsert(payload).select().single()
  if (error) console.error('[upsertTask]', error.message, error.details)
  return { data, error: error ? (error.message || 'Database error') : null }
}

export async function deleteTask(sb: SupabaseClient, id: string): Promise<void> {
  await rememberDeletedStandard(sb, 'bo_tasks', id)
  await sb.from('bo_tasks').delete().eq('id', id)
}

// ── Products ──────────────────────────────────────────────────────────────────

export async function fetchProducts(sb: SupabaseClient, userId: string): Promise<BOProduct[]> {
  const { data } = await sb.from('bo_products').select('*').eq('user_id', userId).order('name')
  return data ?? []
}

export async function upsertProduct(sb: SupabaseClient, product: Partial<BOProduct> & { user_id: string }): Promise<{ data: BOProduct | null; error: string | null }> {
  // Strip empty-string id (causes "invalid uuid" error) and empty timestamp fields
  // (empty string is invalid for TIMESTAMPTZ columns in Postgres).
  const { id, created_at, updated_at: _u, ...rest } = product as BOProduct
  const payload: Record<string, unknown> = { ...rest, updated_at: new Date().toISOString() }
  if (id)         payload.id         = id
  if (created_at) payload.created_at = created_at

  const { data, error } = await sb.from('bo_products')
    .upsert(payload).select().single()
  if (error) console.error('[upsertProduct]', error.message, error.details)
  return { data, error: error?.message ?? null }
}

export async function deleteProduct(sb: SupabaseClient, id: string): Promise<void> {
  await sb.from('bo_products').delete().eq('id', id)
}

// ── Plant Items ───────────────────────────────────────────────────────────────

export async function fetchPlantItems(sb: SupabaseClient, userId: string): Promise<BOPlantItem[]> {
  const { data } = await sb.from('bo_plant_items').select('*').eq('user_id', userId).order('display_order')
  return data ?? []
}

export async function upsertPlantItem(sb: SupabaseClient, item: Partial<BOPlantItem> & { user_id: string }): Promise<BOPlantItem | null> {
  const { id, ...rest } = item as BOPlantItem
  const row = id ? { id, ...rest } : rest
  const { data } = await sb.from('bo_plant_items').upsert({ ...row, updated_at: new Date().toISOString() }).select().single()
  return data
}

export async function deletePlantItem(sb: SupabaseClient, id: string): Promise<void> {
  await sb.from('bo_plant_items').delete().eq('id', id)
}

// Seed the standard UK plant library into a user's bo_plant_items.
// Skips items whose name already exists (case-insensitive) so it is safe to
// re-run and never overwrites or duplicates the user's edited rows.
export async function seedPlantLibrary(sb: SupabaseClient, userId: string, existing: BOPlantItem[]): Promise<BOPlantItem[]> {
  const existingNames = new Set(existing.map(i => i.name.trim().toLowerCase()))
  let order = existing.reduce((m, i) => Math.max(m, i.display_order), -1) + 1
  const rows: Array<Partial<BOPlantItem> & { user_id: string }> = []
  for (const [category, items] of Object.entries(PLANT_LIBRARY)) {
    for (const it of items) {
      if (existingNames.has(it.name.trim().toLowerCase())) continue
      const markup = it.markup ?? 25
      rows.push({
        user_id: userId,
        category,
        name: it.name,
        description: it.description,
        unit: it.unit,
        default_cost: it.cost,
        charge_rate: Math.round(it.cost * (1 + markup / 100)),
        markup_pct: markup,
        supplier: '',
        operator_required: !!it.operator,
        notes: '',
        ownership: 'hired',
        transport_cost: 0,
        fuel_cost_per_unit: 0,
        phase_id: null,
        active: true,
        display_order: order++,
      })
    }
  }
  if (rows.length === 0) return []
  const { data } = await sb.from('bo_plant_items').insert(rows).select()
  return data ?? []
}

// ── Takeoff Tools ─────────────────────────────────────────────────────────────

export async function fetchTakeoffTools(sb: SupabaseClient, userId: string): Promise<BOTakeoffTool[]> {
  const { data } = await sb.from('bo_takeoff_tools').select('*').eq('user_id', userId).order('display_order')
  return data ?? []
}

export async function upsertTakeoffTool(sb: SupabaseClient, tool: Partial<BOTakeoffTool> & { user_id: string }): Promise<BOTakeoffTool | null> {
  const { data } = await sb.from('bo_takeoff_tools').upsert(tool).select().single()
  return data
}

export async function deleteTakeoffTool(sb: SupabaseClient, id: string): Promise<void> {
  await sb.from('bo_takeoff_tools').delete().eq('id', id)
}

export async function fetchTakeoffSubtypes(sb: SupabaseClient, userId: string, toolId?: string): Promise<BOTakeoffSubtype[]> {
  let q = sb.from('bo_takeoff_subtypes').select('*').eq('user_id', userId).order('display_order')
  if (toolId) q = q.eq('tool_id', toolId)
  const { data } = await q
  return data ?? []
}

export async function upsertTakeoffSubtype(sb: SupabaseClient, st: Partial<BOTakeoffSubtype> & { user_id: string }): Promise<BOTakeoffSubtype | null> {
  const { data } = await sb.from('bo_takeoff_subtypes').upsert(st).select().single()
  return data
}

export async function deleteTakeoffSubtype(sb: SupabaseClient, id: string): Promise<void> {
  await sb.from('bo_takeoff_subtypes').delete().eq('id', id)
}

export async function fetchToolTaskMappings(sb: SupabaseClient, subtypeId: string): Promise<BOToolTaskMapping[]> {
  const { data } = await sb.from('bo_tool_task_mappings').select('*, task:bo_tasks(*)').eq('subtype_id', subtypeId).order('display_order')
  return (data ?? []) as BOToolTaskMapping[]
}

export async function upsertToolTaskMapping(sb: SupabaseClient, m: Partial<BOToolTaskMapping> & { user_id: string }): Promise<BOToolTaskMapping | null> {
  const { task: _task, ...row } = m as BOToolTaskMapping
  const { data } = await sb.from('bo_tool_task_mappings').upsert(row).select().single()
  return data
}

export async function deleteToolTaskMapping(sb: SupabaseClient, id: string): Promise<void> {
  await sb.from('bo_tool_task_mappings').delete().eq('id', id)
}

// ── Formula Rules ─────────────────────────────────────────────────────────────

export async function fetchFormulaRules(sb: SupabaseClient, userId: string): Promise<BOFormulaRule[]> {
  const { data } = await sb.from('bo_formula_rules').select('*').eq('user_id', userId).order('name')
  return (data ?? []).map(r => ({ ...r, variables: r.variables ?? [] }))
}

export async function upsertFormulaRule(sb: SupabaseClient, rule: Partial<BOFormulaRule> & { user_id: string }): Promise<BOFormulaRule | null> {
  const { data } = await sb.from('bo_formula_rules').upsert({ ...rule, updated_at: new Date().toISOString() }).select().single()
  return data
}

export async function deleteFormulaRule(sb: SupabaseClient, id: string): Promise<void> {
  await sb.from('bo_formula_rules').delete().eq('id', id)
}

// ── AI Scope Mappings ─────────────────────────────────────────────────────────

export async function fetchAIScopeMappings(sb: SupabaseClient, userId: string): Promise<BOAIScopeMapping[]> {
  const { data } = await sb.from('bo_ai_scope_mappings').select('*, phase:bo_phases(*), sub_phase:bo_sub_phases(*), task:bo_tasks(*)').eq('user_id', userId).order('weight', { ascending: false })
  return (data ?? []) as BOAIScopeMapping[]
}

export async function upsertAIScopeMapping(sb: SupabaseClient, m: Partial<BOAIScopeMapping> & { user_id: string }): Promise<BOAIScopeMapping | null> {
  const { phase: _p, sub_phase: _sp, task: _t, ...row } = m as BOAIScopeMapping
  const { data } = await sb.from('bo_ai_scope_mappings').upsert(row).select().single()
  return data
}

export async function deleteAIScopeMapping(sb: SupabaseClient, id: string): Promise<void> {
  await sb.from('bo_ai_scope_mappings').delete().eq('id', id)
}

// ── Seed Defaults ─────────────────────────────────────────────────────────────
// Called on first Back Office visit. Inserts built-in defaults if tables are empty.

// ── Wall Types ────────────────────────────────────────────────────────────────

/**
 * Fetch all wall types with their layers for a user.
 * Returns types ordered by display_order, layers ordered within each type.
 */
export async function fetchWallTypesWithLayers(sb: SupabaseClient, userId: string): Promise<BOWallType[]> {
  const [{ data: types }, { data: layers }] = await Promise.all([
    sb.from('bo_wall_types').select('*').eq('user_id', userId).eq('active', true).order('display_order'),
    sb.from('bo_wall_layers').select('*').eq('user_id', userId).order('display_order'),
  ])
  const layerMap = new Map<string, BOWallLayer[]>()
  ;(layers ?? []).forEach(l => {
    const arr = layerMap.get(l.wall_type_id) ?? []
    arr.push(l as BOWallLayer)
    layerMap.set(l.wall_type_id, arr)
  })
  return (types ?? []).map(t => ({ ...t, layers: layerMap.get(t.id) ?? [] } as BOWallType))
}

export async function upsertWallType(sb: SupabaseClient, wt: Partial<BOWallType> & { user_id: string }): Promise<BOWallType | null> {
  const { layers: _layers, ...row } = wt as BOWallType
  const { data } = await sb.from('bo_wall_types').upsert({ ...row, updated_at: new Date().toISOString() }).select().single()
  return data
}

export async function deleteWallType(sb: SupabaseClient, id: string): Promise<void> {
  await sb.from('bo_wall_types').delete().eq('id', id)
}

export async function upsertWallLayer(sb: SupabaseClient, layer: Partial<BOWallLayer> & { user_id: string; wall_type_id: string }): Promise<BOWallLayer | null> {
  const { data } = await sb.from('bo_wall_layers').upsert(layer).select().single()
  return data
}

export async function deleteWallLayer(sb: SupabaseClient, id: string): Promise<void> {
  await sb.from('bo_wall_layers').delete().eq('id', id)
}

/**
 * Convert DB wall types (BOWallType[]) to FloorMakeup[] so the takeoff tool
 * and quote import can use them with zero changes to their existing logic.
 *
 * ID strategy: FloorMakeup.id = canonical_id (if set) or UUID.
 *   - canonical_id keeps backward compat with existing project data that
 *     stored static string IDs like 'cav_wall_partial'.
 *   - Custom (user-added) types have no canonical_id so their UUID is used.
 */
export function wallTypesToMakeups(types: BOWallType[]): FloorMakeup[] {
  return types.map(t => ({
    id:                t.canonical_id ?? t.id,
    name:              t.name,
    clientDescription: t.client_description,
    labourHrsPerM2:    t.labour_hrs_per_m2,
    wastePercent:      t.waste_percent,
    layers: (t.layers ?? []).map(l => ({
      id:             l.canonical_id ?? l.id,
      name:           l.name,
      thickness:      l.thickness_mm,
      unit:           l.unit as FloorMakeup['layers'][0]['unit'],
      qtyType:        l.qty_type as LayerQtyType,
      spacing:        l.spacing_mm ?? undefined,
      description:    l.description,
      category:       l.category as 'labour' | 'materials' | 'plant' | 'other',
      defaultEnabled: l.default_enabled,
    })),
  }))
}

// ── Seed Defaults ─────────────────────────────────────────────────────────────

const DEFAULT_PHASES = [
  'Preliminaries', 'Demolition', 'Groundworks', 'Foundations', 'Drainage',
  'Oversite & Floors', 'External Walls', 'Structural Steel', 'Roof Structure',
  'Roofing', 'Windows & Doors', 'First Fix Plumbing', 'First Fix Electrical',
  'Insulation', 'Plasterboarding', 'Plastering', 'Screed', 'Underfloor Heating',
  'Kitchen', 'Second Fix Carpentry', 'Second Fix Plumbing', 'Second Fix Electrical',
  'Decoration', 'External Works', 'Waste / Clearance', 'Handover',
]

const DEFAULT_SUB_PHASES: Record<string, string[]> = {
  'Demolition': ['Strip out', 'Wall removal', 'Ceiling removal', 'Floor removal', 'Plaster removal', 'Waste removal'],
  'Roofing': ['Flat roof', 'Warm roof', 'Cold roof', 'Pitched roof', 'Vaulted roof', 'Roof lanterns', 'Roof windows'],
  'External Walls': ['Brick and block cavity wall', 'Blockwork', 'Timber frame wall', 'Garden room wall build-up', 'Render finish'],
  'Oversite & Floors': ['Concrete slab', 'Beam and block', 'Timber floor', 'Screed', 'Insulated slab', 'UFH overlay'],
  'Foundations': ['Strip foundation', 'Trench fill', 'Pad foundation', 'Raft foundation', 'Piled foundation'],
  'Groundworks': ['Excavation', 'Spoil removal', 'Hardcore fill', 'Sand blinding'],
  'Drainage': ['Foul drainage', 'Surface water drainage', 'Soakaway', 'Manholes'],
  'Roof Structure': ['Flat roof joists', 'Pitched roof rafters', 'Ridge beam', 'Structural beam'],
  'Insulation': ['Floor insulation', 'Wall insulation', 'Roof insulation', 'Cavity insulation'],
  'Plastering': ['Skim coat', 'Hard wall plaster', 'Dry lining', 'Coving'],
  'First Fix Plumbing': ['Soil stack', 'Hot/cold pipework', 'Boiler/plant connections'],
  'First Fix Electrical': ['Consumer unit', 'Cable runs', 'Back boxes'],
  'Decoration': ['Primer/undercoat', 'Emulsion', 'Gloss / satin', 'External masonry paint'],
  'External Works': ['Paving', 'Decking', 'Fencing', 'Landscaping', 'Drainage'],
}

const DEFAULT_TASKS: Array<{ phase: string; subPhase?: string; name: string; unit: string; labour: number; materials: number; plant: number; sub: number; waste: number }> = [
  // Demolition
  { phase: 'Demolition', subPhase: 'Strip out', name: 'Strip out existing finishes', unit: 'm2', labour: 18, materials: 0, plant: 2, sub: 0, waste: 5 },
  { phase: 'Demolition', subPhase: 'Wall removal', name: 'Remove non-structural wall', unit: 'item', labour: 280, materials: 0, plant: 50, sub: 0, waste: 40 },
  { phase: 'Demolition', subPhase: 'Waste removal', name: 'Skip hire and loading', unit: 'item', labour: 120, materials: 0, plant: 280, sub: 0, waste: 0 },
  // Groundworks
  { phase: 'Groundworks', subPhase: 'Excavation', name: 'Excavate to formation level', unit: 'm3', labour: 45, materials: 0, plant: 35, sub: 0, waste: 0 },
  { phase: 'Groundworks', subPhase: 'Spoil removal', name: 'Remove and dispose of spoil', unit: 'm3', labour: 0, materials: 0, plant: 28, sub: 0, waste: 0 },
  { phase: 'Groundworks', subPhase: 'Hardcore fill', name: 'Supply and compact hardcore', unit: 'm3', labour: 25, materials: 38, plant: 15, sub: 0, waste: 5 },
  // Foundations
  { phase: 'Foundations', subPhase: 'Strip foundation', name: 'Excavate strip foundations', unit: 'm', labour: 55, materials: 0, plant: 30, sub: 0, waste: 0 },
  { phase: 'Foundations', subPhase: 'Strip foundation', name: 'Pour concrete to foundations', unit: 'm3', labour: 65, materials: 95, plant: 25, sub: 0, waste: 8 },
  { phase: 'Foundations', subPhase: 'Strip foundation', name: 'Build foundation blockwork to DPC', unit: 'm2', labour: 45, materials: 28, plant: 0, sub: 0, waste: 5 },
  // External Walls
  { phase: 'External Walls', subPhase: 'Brick and block cavity wall', name: 'Brick outer leaf', unit: 'm2', labour: 65, materials: 48, plant: 0, sub: 0, waste: 8 },
  { phase: 'External Walls', subPhase: 'Brick and block cavity wall', name: 'Block inner leaf', unit: 'm2', labour: 45, materials: 28, plant: 0, sub: 0, waste: 5 },
  { phase: 'External Walls', subPhase: 'Brick and block cavity wall', name: 'Cavity insulation', unit: 'm2', labour: 12, materials: 18, plant: 0, sub: 0, waste: 3 },
  { phase: 'External Walls', subPhase: 'Render finish', name: 'External render two-coat', unit: 'm2', labour: 28, materials: 18, plant: 0, sub: 0, waste: 5 },
  // Roof Structure
  { phase: 'Roof Structure', subPhase: 'Flat roof joists', name: 'Supply and fix flat roof joists', unit: 'm2', labour: 35, materials: 42, plant: 0, sub: 0, waste: 5 },
  { phase: 'Roof Structure', subPhase: 'Flat roof joists', name: 'Firrings and decking', unit: 'm2', labour: 22, materials: 28, plant: 0, sub: 0, waste: 5 },
  // Roofing
  { phase: 'Roofing', subPhase: 'Warm roof', name: 'Warm roof insulation board', unit: 'm2', labour: 18, materials: 45, plant: 0, sub: 0, waste: 5 },
  { phase: 'Roofing', subPhase: 'Warm roof', name: 'EPDM membrane', unit: 'm2', labour: 25, materials: 55, plant: 0, sub: 0, waste: 3 },
  { phase: 'Roofing', subPhase: 'Roof lanterns', name: 'Supply and install roof lantern', unit: 'item', labour: 480, materials: 0, plant: 0, sub: 2400, waste: 0 },
  // Oversite & Floors
  { phase: 'Oversite & Floors', subPhase: 'Concrete slab', name: 'Sand blinding layer', unit: 'm2', labour: 8, materials: 6, plant: 0, sub: 0, waste: 5 },
  { phase: 'Oversite & Floors', subPhase: 'Concrete slab', name: 'DPM membrane', unit: 'm2', labour: 5, materials: 4, plant: 0, sub: 0, waste: 5 },
  { phase: 'Oversite & Floors', subPhase: 'Concrete slab', name: 'Floor insulation', unit: 'm2', labour: 10, materials: 22, plant: 0, sub: 0, waste: 5 },
  { phase: 'Oversite & Floors', subPhase: 'Concrete slab', name: 'Pour and power float slab', unit: 'm2', labour: 22, materials: 38, plant: 18, sub: 0, waste: 5 },
  // Windows & Doors
  { phase: 'Windows & Doors', name: 'Supply and fit bifold doors', unit: 'item', labour: 480, materials: 0, plant: 0, sub: 3200, waste: 0 },
  { phase: 'Windows & Doors', name: 'Supply and fit window', unit: 'item', labour: 240, materials: 0, plant: 0, sub: 850, waste: 0 },
  // Plastering
  { phase: 'Plastering', subPhase: 'Skim coat', name: 'Plasterboard and skim walls', unit: 'm2', labour: 22, materials: 14, plant: 0, sub: 0, waste: 5 },
  { phase: 'Plastering', subPhase: 'Skim coat', name: 'Skim coat ceiling', unit: 'm2', labour: 18, materials: 8, plant: 0, sub: 0, waste: 5 },
  // Decoration
  { phase: 'Decoration', subPhase: 'Emulsion', name: 'Mist coat and two coat emulsion walls', unit: 'm2', labour: 8, materials: 3, plant: 0, sub: 0, waste: 0 },
  { phase: 'Decoration', subPhase: 'Emulsion', name: 'Emulsion ceiling', unit: 'm2', labour: 7, materials: 2, plant: 0, sub: 0, waste: 0 },
  // UFH
  { phase: 'Underfloor Heating', name: 'UFH pipe and manifold', unit: 'm2', labour: 18, materials: 28, plant: 0, sub: 0, waste: 3 },
  { phase: 'Underfloor Heating', name: 'UFH controls and commissioning', unit: 'item', labour: 240, materials: 180, plant: 0, sub: 0, waste: 0 },
  // Screed
  { phase: 'Screed', name: 'Liquid screed (pump)', unit: 'm2', labour: 8, materials: 22, plant: 35, sub: 0, waste: 5 },
  { phase: 'Screed', name: 'Sand and cement screed', unit: 'm2', labour: 18, materials: 14, plant: 8, sub: 0, waste: 5 },
  // Drainage
  { phase: 'Drainage', subPhase: 'Foul drainage', name: 'Excavate and lay foul drain', unit: 'm', labour: 45, materials: 28, plant: 25, sub: 0, waste: 0 },
  { phase: 'Drainage', subPhase: 'Foul drainage', name: 'Inspection chamber', unit: 'item', labour: 240, materials: 180, plant: 0, sub: 0, waste: 0 },
  // Structural Steel
  { phase: 'Structural Steel', name: 'Supply and install RSJ beam', unit: 'item', labour: 0, materials: 0, plant: 0, sub: 1200, waste: 0 },
  { phase: 'Structural Steel', name: 'Padstones', unit: 'item', labour: 45, materials: 35, plant: 0, sub: 0, waste: 5 },
  // Handover
  { phase: 'Handover', name: 'Snagging and defects', unit: 'day', labour: 240, materials: 50, plant: 0, sub: 0, waste: 0 },
  { phase: 'Handover', name: 'Final clean', unit: 'item', labour: 360, materials: 0, plant: 0, sub: 0, waste: 0 },
]

const DEFAULT_PRODUCTS = [
  { name: 'Ready mix concrete C25', category: 'Concrete & Masonry', unit: 'm3', cost: 95, supplier: '', waste: 8, markup: 15 },
  { name: 'Dense aggregate blocks 100mm', category: 'Concrete & Masonry', unit: 'item', cost: 2.20, supplier: '', waste: 5, markup: 15 },
  { name: 'Facing bricks (standard)', category: 'Concrete & Masonry', unit: 'item', cost: 0.45, supplier: '', waste: 10, markup: 15 },
  { name: 'Building sand (bulk bag)', category: 'Concrete & Masonry', unit: 'item', cost: 45, supplier: '', waste: 5, markup: 15 },
  { name: 'Cement (25kg bag)', category: 'Concrete & Masonry', unit: 'bag', cost: 7.50, supplier: '', waste: 5, markup: 15 },
  { name: 'PIR insulation 50mm', category: 'Insulation', unit: 'm2', cost: 8.50, supplier: '', waste: 5, markup: 20 },
  { name: 'PIR insulation 100mm', category: 'Insulation', unit: 'm2', cost: 16.00, supplier: '', waste: 5, markup: 20 },
  { name: 'Mineral wool batt 100mm', category: 'Insulation', unit: 'm2', cost: 4.80, supplier: '', waste: 5, markup: 15 },
  { name: 'Plasterboard 12.5mm', category: 'Plasterboard & Plaster', unit: 'm2', cost: 4.80, supplier: '', waste: 8, markup: 15 },
  { name: 'Plasterboard 15mm', category: 'Plasterboard & Plaster', unit: 'm2', cost: 6.20, supplier: '', waste: 8, markup: 15 },
  { name: 'Multi-finish plaster (25kg)', category: 'Plasterboard & Plaster', unit: 'bag', cost: 9.50, supplier: '', waste: 5, markup: 15 },
  { name: 'Timber C16 47x150mm', category: 'Timber & Sheet', unit: 'm', cost: 4.20, supplier: '', waste: 10, markup: 15 },
  { name: 'OSB3 18mm', category: 'Timber & Sheet', unit: 'm2', cost: 9.80, supplier: '', waste: 8, markup: 15 },
  { name: 'DPM membrane 1200g', category: 'Waterproofing & DPM', unit: 'm2', cost: 1.20, supplier: '', waste: 10, markup: 20 },
  { name: 'EPDM membrane 1.2mm', category: 'Roofing', unit: 'm2', cost: 28.00, supplier: '', waste: 10, markup: 20 },
  { name: 'Lead flashing code 4', category: 'Roofing', unit: 'm', cost: 18.50, supplier: '', waste: 10, markup: 20 },
  { name: 'Hardcore (bulk bag)', category: 'Concrete & Masonry', unit: 'item', cost: 55, supplier: '', waste: 5, markup: 10 },
  { name: 'Sand blinding (bulk bag)', category: 'Concrete & Masonry', unit: 'item', cost: 38, supplier: '', waste: 5, markup: 10 },
  { name: 'Wall ties (bag of 250)', category: 'Concrete & Masonry', unit: 'item', cost: 14, supplier: '', waste: 5, markup: 15 },
  { name: 'Screed (per m2 @ 65mm)', category: 'Concrete & Masonry', unit: 'm2', cost: 22, supplier: '', waste: 5, markup: 15 },
]

const DEFAULT_PLANT = [
  { name: 'Mini digger 1.5t', unit: 'day', cost: 280, markup: 20 },
  { name: 'Mini digger 3t', unit: 'day', cost: 380, markup: 20 },
  { name: 'Dumper 1t', unit: 'day', cost: 150, markup: 20 },
  { name: 'Mixer 130L', unit: 'day', cost: 55, markup: 20 },
  { name: 'Acrow props x4', unit: 'day', cost: 40, markup: 20 },
  { name: 'Scaffold (full kit)', unit: 'week', cost: 650, markup: 20 },
  { name: 'Tower scaffold', unit: 'week', cost: 130, markup: 20 },
  { name: 'Skip 6 yard', unit: 'item', cost: 280, markup: 15 },
  { name: 'Skip 8 yard', unit: 'item', cost: 320, markup: 15 },
  { name: 'Grab lorry hire', unit: 'item', cost: 350, markup: 15 },
  { name: 'Wacker plate', unit: 'day', cost: 65, markup: 20 },
  { name: 'Rotary laser level', unit: 'day', cost: 45, markup: 20 },
  { name: 'Concrete pump', unit: 'day', cost: 850, markup: 15 },
  { name: 'Telehandler', unit: 'day', cost: 420, markup: 20 },
]

const DEFAULT_LABOUR = [
  { name: 'Labourer', day_rate: 160, markup: 20 },
  { name: 'Builder', day_rate: 240, markup: 20 },
  { name: 'Carpenter', day_rate: 280, markup: 20 },
  { name: 'Bricklayer', day_rate: 280, markup: 20 },
  { name: 'Plasterer', day_rate: 260, markup: 20 },
  { name: 'Electrician', day_rate: 320, markup: 20 },
  { name: 'Plumber', day_rate: 320, markup: 20 },
  { name: 'Decorator', day_rate: 220, markup: 20 },
  { name: 'Roofer', day_rate: 280, markup: 20 },
  { name: 'Groundworker', day_rate: 260, markup: 20 },
  { name: 'Tiler', day_rate: 260, markup: 20 },
  { name: 'Kitchen fitter', day_rate: 280, markup: 20 },
  { name: 'Site manager', day_rate: 380, markup: 20 },
]

const DEFAULT_FORMULAS = [
  { name: 'Wall area', expression: 'length * height', variables: [{ name: 'length', label: 'Length (m)', defaultValue: 0 }, { name: 'height', label: 'Height (m)', defaultValue: 2.4 }], description: 'Calculate wall area from length × height' },
  { name: 'Floor area', expression: 'length * width', variables: [{ name: 'length', label: 'Length (m)', defaultValue: 0 }, { name: 'width', label: 'Width (m)', defaultValue: 0 }], description: 'Calculate floor area from length × width' },
  { name: 'Volume', expression: 'length * width * depth', variables: [{ name: 'length', label: 'Length (m)', defaultValue: 0 }, { name: 'width', label: 'Width (m)', defaultValue: 0 }, { name: 'depth', label: 'Depth (m)', defaultValue: 0 }], description: 'Calculate volume from length × width × depth' },
  { name: 'Labour days', expression: 'measured_qty / productivity_rate', variables: [{ name: 'measured_qty', label: 'Quantity', defaultValue: 0 }, { name: 'productivity_rate', label: 'Productivity (units/day)', defaultValue: 10 }], description: 'Labour days = quantity / productivity rate' },
  { name: 'Waste allowance', expression: 'base_qty * (1 + waste_pct / 100)', variables: [{ name: 'base_qty', label: 'Base quantity', defaultValue: 0 }, { name: 'waste_pct', label: 'Waste %', defaultValue: 10 }], description: 'Order quantity including waste allowance' },
  { name: 'Linear metres', expression: 'length', variables: [{ name: 'length', label: 'Length (m)', defaultValue: 0 }], description: 'Simple linear measurement' },
]

const DEFAULT_TAKEOFF_TOOLS = [
  {
    name: 'Foundation Tool',
    phaseName: 'Foundations',
    description: 'Measure and price foundations',
    subtypes: [
      { name: 'Strip foundation', description: 'Concrete strip along walls' },
      { name: 'Trench fill', description: 'Fully filled concrete trench' },
      { name: 'Pad foundation', description: 'Isolated concrete pads' },
      { name: 'Raft foundation', description: 'Reinforced slab across full footprint' },
      { name: 'Piled foundation', description: 'Driven or bored concrete piles' },
    ],
  },
  {
    name: 'External Wall Tool',
    phaseName: 'External Walls',
    description: 'Measure and price external walls',
    subtypes: [
      { name: 'Brick and block cavity wall', description: '102.5mm brick + 100mm block + 75mm cavity' },
      { name: 'Blockwork wall', description: '100mm or 140mm dense block' },
      { name: 'Timber frame wall', description: 'Structural timber frame with sheathing' },
      { name: 'Garden room wall build-up', description: 'Timber clad garden room construction' },
      { name: 'Rendered external wall', description: 'Block wall with external render finish' },
    ],
  },
  {
    name: 'Roof Tool',
    phaseName: 'Roofing',
    description: 'Measure and price roof structures and coverings',
    subtypes: [
      { name: 'Warm flat roof', description: 'Insulation above decking — preferred modern spec' },
      { name: 'Cold flat roof', description: 'Insulation between joists' },
      { name: 'Pitched roof', description: 'Traditional rafters or trussed rafter roof' },
      { name: 'Vaulted roof', description: 'Exposed structural roof — insulated rafters' },
    ],
  },
  {
    name: 'Floor Tool',
    phaseName: 'Oversite & Floors',
    description: 'Measure and price floor construction',
    subtypes: [
      { name: 'Concrete slab', description: 'RC slab on hardcore and insulation' },
      { name: 'Beam and block', description: 'Pre-stressed concrete beams with infill blocks' },
      { name: 'Timber floor', description: 'Suspended timber joists' },
      { name: 'Liquid screed', description: 'Pumped anhydrite or cementitious screed' },
      { name: 'UFH overlay screed', description: 'Screed incorporating underfloor heating pipes' },
    ],
  },
]

export async function seedBackOfficeDefaults(sb: SupabaseClient, userId: string): Promise<void> {
  const [
    { count: tradeCount },
    { count: phaseCount },
    { count: productCount },
    { count: plantCount },
    { count: formulaCount },
    { count: toolCount },
  ] = await Promise.all([
    sb.from('bo_labour_trades').select('*', { count: 'exact', head: true }).eq('user_id', userId),
    sb.from('bo_phases').select('*', { count: 'exact', head: true }).eq('user_id', userId),
    sb.from('bo_products').select('*', { count: 'exact', head: true }).eq('user_id', userId),
    sb.from('bo_plant_items').select('*', { count: 'exact', head: true }).eq('user_id', userId),
    sb.from('bo_formula_rules').select('*', { count: 'exact', head: true }).eq('user_id', userId),
    sb.from('bo_takeoff_tools').select('*', { count: 'exact', head: true }).eq('user_id', userId),
  ])

  // Seed labour trades
  if (!tradeCount) {
    await sb.from('bo_labour_trades').insert(
      DEFAULT_LABOUR.map((t, i) => ({ user_id: userId, name: t.name, day_rate: t.day_rate, markup_pct: t.markup, display_order: i }))
    )
  }

  // Seed phases, sub-phases, tasks
  if (!phaseCount) {
    const phases = DEFAULT_PHASES.map((name, i) => ({ user_id: userId, name, display_order: i }))
    const { data: insertedPhases } = await sb.from('bo_phases').insert(phases).select()
    if (insertedPhases) {
      const phaseMap = Object.fromEntries(insertedPhases.map(p => [p.name, p.id]))

      // Sub-phases
      const subPhaseRows: Array<{ user_id: string; phase_id: string; name: string; display_order: number }> = []
      for (const [phaseName, subs] of Object.entries(DEFAULT_SUB_PHASES)) {
        const phaseId = phaseMap[phaseName]
        if (!phaseId) continue
        subs.forEach((name, i) => subPhaseRows.push({ user_id: userId, phase_id: phaseId, name, display_order: i }))
      }
      const { data: insertedSubPhases } = await sb.from('bo_sub_phases').insert(subPhaseRows).select()
      const subPhaseMap = Object.fromEntries((insertedSubPhases ?? []).map(sp => [`${sp.phase_id}:${sp.name}`, sp.id]))

      // Tasks
      const taskRows = DEFAULT_TASKS.map((t, i) => {
        const phaseId = phaseMap[t.phase] ?? null
        const subPhaseId = t.subPhase && phaseId ? (subPhaseMap[`${phaseId}:${t.subPhase}`] ?? null) : null
        return {
          user_id: userId,
          phase_id: phaseId,
          sub_phase_id: subPhaseId,
          name: t.name,
          unit: t.unit,
          labour_cost: t.labour,
          materials_cost: t.materials,
          plant_cost: t.plant,
          subcontract_cost: t.sub,
          waste_cost: t.waste,
          from_takeoff: true,
          from_ai: true,
          display_order: i,
        }
      })
      await sb.from('bo_tasks').insert(taskRows)
    }
  }

  // Seed products
  if (!productCount) {
    await sb.from('bo_products').insert(
      DEFAULT_PRODUCTS.map(p => ({
        user_id: userId, name: p.name, category: p.category, unit: p.unit,
        default_cost: p.cost, supplier: p.supplier, waste_pct: p.waste, markup_pct: p.markup,
      }))
    )
  }

  // Seed plant
  if (!plantCount) {
    await sb.from('bo_plant_items').insert(
      DEFAULT_PLANT.map((p, i) => ({ user_id: userId, name: p.name, unit: p.unit, default_cost: p.cost, markup_pct: p.markup, display_order: i }))
    )
  }

  // Seed formula rules
  if (!formulaCount) {
    await sb.from('bo_formula_rules').insert(
      DEFAULT_FORMULAS.map(f => ({ user_id: userId, ...f }))
    )
  }

  // Seed takeoff tools + subtypes
  if (!toolCount) {
    // Fetch phase IDs so we can link tools to their phase
    const { data: allPhases } = await sb.from('bo_phases').select('id, name').eq('user_id', userId)
    const phaseNameToId = Object.fromEntries((allPhases ?? []).map(p => [p.name, p.id]))

    for (let i = 0; i < DEFAULT_TAKEOFF_TOOLS.length; i++) {
      const tool = DEFAULT_TAKEOFF_TOOLS[i]
      const phaseId = phaseNameToId[tool.phaseName] ?? null
      const { data: inserted } = await sb.from('bo_takeoff_tools').insert({
        user_id: userId, name: tool.name, description: tool.description, display_order: i, phase_id: phaseId,
      }).select().single()
      if (inserted) {
        await sb.from('bo_takeoff_subtypes').insert(
          tool.subtypes.map((st, j) => ({ user_id: userId, tool_id: inserted.id, name: st.name, description: st.description, display_order: j }))
        )
      }
    }
  }
}

// ── Sync from Product Defaults ────────────────────────────────────────────────
//
// Called on every Back Office page load (not just first visit).
// Reads directly from the product lib files so that any code change to
// phases, sub-phases or tasks automatically propagates to the Back Office DB.
//
// Rules:
//   • New phase / sub-phase / task in code  → INSERT with default rates
//   • Existing item renamed in code          → UPDATE name only (preserve rates)
//   • Item removed from code                 → left in DB untouched (may be customer data)
//   • Customer-set rates / markup_pct        → NEVER overwritten
//
// Requires supabase/phase12.sql to have been run (adds canonical_id columns).

export async function syncBackOfficeFromProduct(sb: SupabaseClient, userId: string): Promise<void> {
  // Standard items the company deleted on purpose are never put back, and names and order the company has set are never overwritten (the sync only
  // creates what is missing and fills blanks): Small Build is also the testing company, so what is changed there has to stay changed.
  const deletedStd = await loadDeletedIndex(sb, userId)

  // ── 1. Phases ────────────────────────────────────────────────────────────────
  const { data: dbPhases } = await sb
    .from('bo_phases')
    .select('id, canonical_id, name, display_order')
    .eq('user_id', userId)

  const phaseByCanon = new Map(
    (dbPhases ?? []).filter(p => p.canonical_id).map(p => [p.canonical_id as string, p as { id: string; name: string; display_order: number }])
  )
  const phaseCanonToId = new Map<string, string>(
    (dbPhases ?? []).filter(p => p.canonical_id).map(p => [p.canonical_id as string, p.id as string])
  )

  const desiredPhases = (TAKEOFF_PHASES as readonly string[]).map((name, i) => ({
    canonical_id: CANONICAL_PHASE_IDS[name] ?? null,
    name,
    display_order: i,
  })).filter(p => p.canonical_id !== null && !deletedStd.has('phase', p.canonical_id)) as Array<{ canonical_id: string; name: string; display_order: number }>

  // ── Heal phases with null canonical_id by matching name ──────────────────────
  const unmappedPhases = (dbPhases ?? []).filter(p => !p.canonical_id)
  console.log('[sync] phases in DB:', (dbPhases ?? []).length, '| with canonical_id:', phaseCanonToId.size, '| without:', unmappedPhases.length)
  console.log('[sync] sample unmapped phases:', unmappedPhases.slice(0, 3).map(p => p.name))
  if (unmappedPhases.length > 0) {
    for (const desired of desiredPhases) {
      if (phaseCanonToId.has(desired.canonical_id)) continue
      const match = unmappedPhases.find(p => p.name === desired.name)
      if (match) {
        const { error: phaseHealErr } = await sb.from('bo_phases').update({ canonical_id: desired.canonical_id }).eq('id', match.id)
        if (phaseHealErr) console.error('[sync] phase heal error:', phaseHealErr.message)
        else {
          phaseCanonToId.set(desired.canonical_id, match.id)
          phaseByCanon.set(desired.canonical_id, match as { id: string; name: string; display_order: number })
          console.log('[sync] healed phase:', desired.name)
        }
      } else {
        console.log('[sync] no match for phase:', desired.name)
      }
    }
  }
  console.log('[sync] phaseCanonToId after heal:', phaseCanonToId.size)

  // ── Cleanup: remove built-in phases that no longer belong ───────────────────
  //    Only a phase whose canonical_id has been removed from CANONICAL_PHASE_IDS. Cascades to sub-phases and tasks automatically.
  //    A phase with NO canonical_id is one the company added itself in Back Office (it never gets one) and is never removed here:
  //    this used to delete it, with its sub-phases and tasks, the next time Back Office was opened.
  const validCanonicalIds  = new Set<string>(Object.values(CANONICAL_PHASE_IDS))
  const legacyPhases = (dbPhases ?? []).filter(p =>
    p.canonical_id && !validCanonicalIds.has(p.canonical_id as string)
  )
  if (legacyPhases.length > 0) {
    console.log('[sync] removing legacy phases:', legacyPhases.map(p => p.name))
    for (const lp of legacyPhases) {
      await sb.from('bo_phases').delete().eq('id', lp.id)
    }
  }

  // Insert new phases (batch)
  const newPhases = desiredPhases.filter(p => !phaseByCanon.has(p.canonical_id))
  if (newPhases.length > 0) {
    const { data: inserted } = await sb.from('bo_phases').insert(
      newPhases.map(p => ({ user_id: userId, canonical_id: p.canonical_id, name: p.name, display_order: p.display_order, active: true, job_types: [] }))
    ).select('id, canonical_id')
    ;(inserted ?? []).forEach(r => { if (r.canonical_id) phaseCanonToId.set(r.canonical_id as string, r.id as string) })
  }

  // (A phase that already exists keeps the name and order the company has given it.)

  // ── 2. Sub-Phases ────────────────────────────────────────────────────────────
  // Sources:
  //   • ALL_PHASE_SUBPHASES (phase-tasks.ts) — canonical_id = subphase.id
  //   • DEFAULT_DEMO_SUBPHASES (demolition-data.ts) — canonical_id = 'demo-' + subphase.id

  // Fetch with phase_id so we can match by name+phase for rows missing canonical_id
  const { data: dbSubs } = await sb
    .from('bo_sub_phases')
    .select('id, canonical_id, name, display_order, phase_id')
    .eq('user_id', userId)

  const subByCanon = new Map(
    (dbSubs ?? []).filter(s => s.canonical_id).map(s => [s.canonical_id as string, s as { id: string; name: string; display_order: number }])
  )
  const subCanonToId = new Map<string, string>(
    (dbSubs ?? []).filter(s => s.canonical_id).map(s => [s.canonical_id as string, s.id as string])
  )

  interface SubRow { canonical_id: string; phase_canonical: string; name: string; display_order: number; markup_pct: number }
  const desiredSubs: SubRow[] = []

  ALL_PHASE_SUBPHASES.forEach((sub, i) => {
    const pc = CANONICAL_PHASE_IDS[sub.phase]
    if (pc && !deletedStd.has('sub_phase', sub.id)) desiredSubs.push({ canonical_id: sub.id, phase_canonical: pc, name: sub.name, display_order: i, markup_pct: sub.markupPct })
  })
  DEFAULT_DEMO_SUBPHASES.forEach((sub, i) => {
    // Use 'Demolition' canonical ID (new split phase). Falls back to legacy 'Site Setup & Demolition' ID.
    const pc = CANONICAL_PHASE_IDS['Demolition'] ?? CANONICAL_PHASE_IDS['Site Setup & Demolition']
    if (pc && !deletedStd.has('sub_phase', `demo-${sub.id}`)) desiredSubs.push({ canonical_id: `demo-${sub.id}`, phase_canonical: pc, name: sub.name, display_order: i, markup_pct: sub.markupPct })
  })

  // ── Cleanup: remove old subphases replaced by room-based systems ─────────────
  const RETIRED_SUB_CANON_IDS = [
    'elec-first-fix', 'elec-second-fix', 'elec-external', 'plumb-first-fix', 'plumb-second-fix',
    // Preliminaries restructure — superseded by the reference-list sub-phases; their content
    // (hoarding, scaffold, welfare hire, skip hire, temp electric/water, floor protection)
    // duplicated what's already modelled under the Site Setup phase.
    'prelim-site-setup', 'prelim-accommodation', 'prelim-plant-logistics',
    // Disposal Waste moved from General Preliminaries to Site Setup (as 'site_disposal_waste').
    'prelim-disposal-waste',
  ]
  const retiredSubs = (dbSubs ?? []).filter(s => s.canonical_id && RETIRED_SUB_CANON_IDS.includes(s.canonical_id as string))
  if (retiredSubs.length > 0) {
    console.log('[sync] removing retired subphases:', retiredSubs.map(s => s.canonical_id))
    for (const rs of retiredSubs) {
      // Delete child tasks first — the FK only nulls sub_phase_id on delete,
      // which would otherwise orphan them into "Direct Tasks" under the phase.
      await sb.from('bo_tasks').delete().eq('sub_phase_id', rs.id)
      await sb.from('bo_sub_phases').delete().eq('id', rs.id)
    }
  }

  // ── Heal sub-phases that exist in DB but have no canonical_id ─────────────────
  // Match by name + phase_id and write the canonical_id back so task insertion works.
  const unmappedSubs = (dbSubs ?? []).filter(s => !s.canonical_id)
  if (unmappedSubs.length > 0) {
    for (const desired of desiredSubs) {
      if (subCanonToId.has(desired.canonical_id)) continue   // already mapped
      const phaseDbId = phaseCanonToId.get(desired.phase_canonical)
      if (!phaseDbId) continue
      const match = unmappedSubs.find(s => s.name === desired.name && s.phase_id === phaseDbId)
      if (match) {
        await sb.from('bo_sub_phases').update({ canonical_id: desired.canonical_id }).eq('id', match.id)
        subCanonToId.set(desired.canonical_id, match.id)
        subByCanon.set(desired.canonical_id, match as { id: string; name: string; display_order: number })
      }
    }
  }

  // Insert new sub-phases (those still not in DB after heal)
  const newSubs = desiredSubs.filter(s => !subByCanon.has(s.canonical_id) && phaseCanonToId.has(s.phase_canonical))
  if (newSubs.length > 0) {
    const { data: inserted } = await sb.from('bo_sub_phases').insert(
      newSubs.map(s => ({
        user_id: userId,
        canonical_id: s.canonical_id,
        phase_id: phaseCanonToId.get(s.phase_canonical)!,
        name: s.name,
        display_order: s.display_order,
        markup_pct: s.markup_pct,
        active: true,
      }))
    ).select('id, canonical_id')
    ;(inserted ?? []).forEach(r => { if (r.canonical_id) subCanonToId.set(r.canonical_id as string, r.id as string) })
  }

  // (A sub-phase that already exists keeps the name, order and markup the company has given it.)

  // ── 3. Tasks ─────────────────────────────────────────────────────────────────
  // Sources:
  //   • PhaseSubphase.tasks (phase-tasks.ts)       — canonical_id = task.id
  //   • DemoSubphase.tasks  (demolition-data.ts)   — canonical_id = 'demo-' + task.id

  const { data: dbTasks } = await sb
    .from('bo_tasks')
    .select('id, canonical_id, name, unit, sub_phase_id, description, client_description')
    .eq('user_id', userId)

  const taskByCanon = new Map(
    (dbTasks ?? []).filter(t => t.canonical_id).map(t => [t.canonical_id as string, t as { id: string; name: string; unit: string; description: string; client_description: string }])
  )

  interface TaskRow {
    canonical_id:       string
    sub_canonical:      string
    phase_canonical:    string
    name:               string
    unit:               string
    display_order:      number
    description:        string
    client_description: string
    default_qty:        number
    markup_pct:         number
    labour_cost:        number
    materials_cost:     number
    plant_cost:         number
    subcontract_cost:   number
    waste_cost:         number
    other_cost:         number
  }
  const desiredTasks: TaskRow[] = []

  ALL_PHASE_SUBPHASES.forEach(sub => {
    // A sub-phase with a built assembly calculator is fully calculator-owned now — its old
    // flat-rate tasks are superseded, deletable from Phases & Tasks, and must stay deleted.
    // Without this, every sync (which runs on every Back Office page load) would see the
    // deleted task's canonical_id missing from the DB and treat it as "new", re-inserting it.
    if (BUILT_ASSEMBLY_CANONICAL_IDS.has(sub.id)) return
    const pc = CANONICAL_PHASE_IDS[sub.phase]
    sub.tasks.forEach((task, i) => {
      desiredTasks.push({
        canonical_id:       task.id,
        sub_canonical:      sub.id,
        phase_canonical:    pc ?? '',
        name:               task.name,
        unit:               task.unit,
        display_order:      i,
        description:        task.notes || task.name,
        client_description: task.notes || task.name,
        default_qty:        task.defaultQty,
        markup_pct:         sub.markupPct,
        labour_cost:        task.labour,
        materials_cost:     task.materials,
        plant_cost:         task.plant,
        subcontract_cost:   task.subcontractor,
        waste_cost:         0,
        other_cost:         task.other,
      })
    })
  })

  DEFAULT_DEMO_SUBPHASES.forEach(sub => {
    const pc = CANONICAL_PHASE_IDS['Demolition'] ?? CANONICAL_PHASE_IDS['Site Setup & Demolition'] ?? ''
    sub.tasks.forEach((task, i) => {
      desiredTasks.push({
        canonical_id:       `demo-${task.id}`,
        sub_canonical:      `demo-${sub.id}`,
        phase_canonical:    pc,
        name:               task.name,
        unit:               task.unit,
        display_order:      i,
        description:        task.clientDescription,
        client_description: task.clientDescription,
        default_qty:        task.defaultQty,
        markup_pct:         sub.markupPct,
        labour_cost:        task.labourCost,
        materials_cost:     task.materialCost,
        plant_cost:         task.plantCost,
        subcontract_cost:   task.subcontractorCost,
        waste_cost:         task.wasteCost,
        other_cost:         task.otherCost,
      })
    })
  })

  // Standard tasks the company deleted stay deleted
  for (let i = desiredTasks.length - 1; i >= 0; i--) if (deletedStd.has('task', desiredTasks[i].canonical_id)) desiredTasks.splice(i, 1)

  // Insert new tasks (batch)
  const newTasks = desiredTasks.filter(t =>
    !taskByCanon.has(t.canonical_id) &&
    subCanonToId.has(t.sub_canonical)
  )
  console.log('[sync] desiredTasks:', desiredTasks.length,
    '| newTasks:', newTasks.length,
    '| taskByCanon size:', taskByCanon.size,
    '| subCanonToId size:', subCanonToId.size)
  // Log any tasks blocked because their sub-phase isn't in subCanonToId
  const blockedTasks = desiredTasks.filter(t => !subCanonToId.has(t.sub_canonical))
  if (blockedTasks.length > 0) {
    console.warn('[sync] tasks blocked (sub not in DB):', [...new Set(blockedTasks.map(t => t.sub_canonical))])
  }
  if (newTasks.length > 0) {
    // Insert in chunks of 100 to stay within Supabase payload limits
    for (let i = 0; i < newTasks.length; i += 100) {
      const { error: taskInsertError } = await sb.from('bo_tasks').insert(
        newTasks.slice(i, i + 100).map(t => ({
          user_id:            userId,
          canonical_id:       t.canonical_id,
          phase_id:           phaseCanonToId.get(t.phase_canonical) ?? null,
          sub_phase_id:       subCanonToId.get(t.sub_canonical)!,
          name:               t.name,
          unit:               t.unit,
          description:        t.description,
          client_description: t.client_description,
          default_qty:        t.default_qty,
          markup_pct:         t.markup_pct,
          display_order:      t.display_order,
          labour_cost:        t.labour_cost,
          materials_cost:     t.materials_cost,
          plant_cost:         t.plant_cost,
          subcontract_cost:   t.subcontract_cost,
          waste_cost:         t.waste_cost,
          other_cost:         t.other_cost,
          from_takeoff:       true,
          from_ai:            false,
          active:             true,
        }))
      )
      if (taskInsertError) {
        console.error('[syncBackOfficeFromProduct] task insert failed:', taskInsertError.message, taskInsertError.details, taskInsertError.hint)
      }
    }
  }

  // Existing tasks keep their name, unit, costs and descriptions. Only a blank description is filled (with the task name).
  for (const t of desiredTasks.filter(t => taskByCanon.has(t.canonical_id))) {
    const ex = taskByCanon.get(t.canonical_id)!
    const needsDescFill = !ex.description || !ex.client_description
    if (needsDescFill) {
      await sb.from('bo_tasks')
        .update({
          description:        ex.description        || ex.name || t.name,
          client_description: ex.client_description || ex.name || t.name,
          updated_at: new Date().toISOString(),
        })
        .eq('id', ex.id)
    }
  }

  // ── 4. Wall Types ─────────────────────────────────────────────────────────────
  // Sync WALL_MAKEUPS from takeoff-types.ts → bo_wall_types + bo_wall_layers.
  // Rules: insert new types/layers; update names of existing ones; preserve nothing
  // (there are no customer-set rate fields on wall types — they're structural specs).

  const { data: dbWallTypes } = await sb
    .from('bo_wall_types')
    .select('id, canonical_id, name')
    .eq('user_id', userId)

  const wallTypeByCanon = new Map(
    (dbWallTypes ?? []).filter(w => w.canonical_id).map(w => [w.canonical_id as string, w as { id: string; name: string }])
  )

  for (let i = 0; i < WALL_MAKEUPS.length; i++) {
    const wm = WALL_MAKEUPS[i]
    const existing = wallTypeByCanon.get(wm.id)

    let wallTypeDbId: string

    if (existing) {
      // Update name if it changed
      if (existing.name !== wm.name) {
        await sb.from('bo_wall_types').update({
          name: wm.name,
          client_description: wm.clientDescription,
          labour_hrs_per_m2: wm.labourHrsPerM2,
          waste_percent: wm.wastePercent,
          display_order: i,
          updated_at: new Date().toISOString(),
        }).eq('id', existing.id)
      }
      wallTypeDbId = existing.id
    } else {
      // Insert new wall type
      const { data: inserted } = await sb.from('bo_wall_types').insert({
        user_id: userId,
        canonical_id: wm.id,
        name: wm.name,
        client_description: wm.clientDescription,
        labour_hrs_per_m2: wm.labourHrsPerM2,
        waste_percent: wm.wastePercent,
        display_order: i,
        active: true,
      }).select('id').single()
      if (!inserted?.id) continue
      wallTypeDbId = inserted.id
    }

    // Sync layers for this wall type
    const { data: dbLayers } = await sb
      .from('bo_wall_layers')
      .select('id, canonical_id, name')
      .eq('wall_type_id', wallTypeDbId)

    const layerByCanon = new Map(
      (dbLayers ?? []).filter(l => l.canonical_id).map(l => [l.canonical_id as string, l as { id: string; name: string }])
    )

    const newLayers = wm.layers.filter(l => !layerByCanon.has(l.id))
    if (newLayers.length > 0) {
      await sb.from('bo_wall_layers').insert(
        newLayers.map((l, j) => ({
          user_id:         userId,
          wall_type_id:    wallTypeDbId,
          canonical_id:    l.id,
          name:            l.name,
          thickness_mm:    l.thickness,
          unit:            l.unit,
          qty_type:        l.qtyType,
          spacing_mm:      l.spacing ?? null,
          description:     l.description,
          category:        l.category,
          default_enabled: l.defaultEnabled,
          display_order:   (dbLayers?.length ?? 0) + j,
        }))
      )
    }

    // Update layer names that changed
    for (const l of wm.layers.filter(l => layerByCanon.has(l.id))) {
      const exL = layerByCanon.get(l.id)!
      if (exL.name !== l.name) {
        await sb.from('bo_wall_layers').update({ name: l.name, description: l.description }).eq('id', exL.id)
      }
    }
  }

  // ── 4c. Dwarf Wall Types ──────────────────────────────────────────────────────
  // Sync DWARF_WALL_MAKEUPS → bo_wall_types + bo_wall_layers (canonical_id prefix 'dwarf_').

  for (let i = 0; i < DWARF_WALL_MAKEUPS.length; i++) {
    const dm = DWARF_WALL_MAKEUPS[i]
    const existing = wallTypeByCanon.get(dm.id)
    let dwarfTypeDbId: string

    if (existing) {
      if (existing.name !== dm.name) {
        await sb.from('bo_wall_types').update({
          name: dm.name, client_description: dm.clientDescription,
          labour_hrs_per_m2: dm.labourHrsPerM2, waste_percent: dm.wastePercent,
          display_order: WALL_MAKEUPS.length + 10 + i,   // after WALL_MAKEUPS and any turf types
          updated_at: new Date().toISOString(),
        }).eq('id', existing.id)
      }
      dwarfTypeDbId = existing.id
    } else {
      const { data: inserted } = await sb.from('bo_wall_types').insert({
        user_id: userId, canonical_id: dm.id, name: dm.name,
        client_description: dm.clientDescription,
        labour_hrs_per_m2: dm.labourHrsPerM2, waste_percent: dm.wastePercent,
        display_order: WALL_MAKEUPS.length + 10 + i, active: true,
      }).select('id').single()
      if (!inserted?.id) continue
      dwarfTypeDbId = inserted.id
    }

    const { data: dbDwarfLayers } = await sb
      .from('bo_wall_layers').select('id, canonical_id, name').eq('wall_type_id', dwarfTypeDbId)
    const dwarfLayerByCanon = new Map(
      (dbDwarfLayers ?? []).filter(l => l.canonical_id).map(l => [l.canonical_id as string, l as { id: string; name: string }])
    )
    const newDwarfLayers = dm.layers.filter(l => !dwarfLayerByCanon.has(l.id))
    if (newDwarfLayers.length > 0) {
      await sb.from('bo_wall_layers').insert(
        newDwarfLayers.map((l, j) => ({
          user_id: userId, wall_type_id: dwarfTypeDbId, canonical_id: l.id,
          name: l.name, thickness_mm: l.thickness, unit: l.unit, qty_type: l.qtyType,
          spacing_mm: l.spacing ?? null, description: l.description,
          category: l.category, default_enabled: l.defaultEnabled,
          display_order: (dbDwarfLayers?.length ?? 0) + j,
        }))
      )
    }
    for (const l of dm.layers.filter(l => dwarfLayerByCanon.has(l.id))) {
      const exL = dwarfLayerByCanon.get(l.id)!
      if (exL.name !== l.name) {
        await sb.from('bo_wall_layers').update({ name: l.name, description: l.description }).eq('id', exL.id)
      }
    }
  }

  // ── 5. Buildup construction layers → bo_sub_phases + bo_tasks ────────────────
  // For each phase in PHASE_MAKEUPS (External Walls, Floors, Foundations, Plastering):
  //   FloorMakeup  → bo_sub_phase  (canonical_id = 'makeup_' + makeup.id)
  //   FloorLayer   → bo_task       (canonical_id = 'layer_'  + makeup.id + '_' + layer.id)
  //
  // Rules: insert new; never overwrite what is already there (name, description or costs); skip anything the company deleted.
  // This ensures Back Office sub-phase shows Construction Layers, not generic tasks.

  // Fresh sub-phase list for name-based matching (includes anything just inserted in step 2)
  const { data: freshSubPhases } = await sb
    .from('bo_sub_phases')
    .select('id, canonical_id, name, phase_id')
    .eq('user_id', userId)

  for (const [phaseName, makeups] of Object.entries(PHASE_MAKEUPS)) {
    const phaseCanon = CANONICAL_PHASE_IDS[phaseName as string]
    if (!phaseCanon) continue
    const phaseDbId = phaseCanonToId.get(phaseCanon)
    if (!phaseDbId) continue

    for (let mi = 0; mi < makeups.length; mi++) {
      const makeup = makeups[mi]
      const subCanonId = `makeup_${makeup.id}`
      // a build-up the company deleted stays deleted (the External Walls / Floors / Foundations / Plastering build-ups come from here)
      if (deletedStd.has('sub_phase', subCanonId)) continue

      // Find matching sub-phase: first by canonical_id, then by name+phase
      let subPhaseDbId: string | undefined =
        (freshSubPhases ?? []).find(s => s.canonical_id === subCanonId)?.id ??
        (freshSubPhases ?? []).find(s => s.phase_id === phaseDbId && s.name === makeup.name)?.id

      if (!subPhaseDbId) {
        // Create the sub-phase (shouldn't happen if ALL_PHASE_SUBPHASES is in sync)
        const { data: ns } = await sb.from('bo_sub_phases').insert({
          user_id: userId, canonical_id: subCanonId, phase_id: phaseDbId,
          name: makeup.name, display_order: 200 + mi, markup_pct: 20, active: true,
        }).select('id').single()
        subPhaseDbId = ns?.id
        console.log('[sync] created sub-phase for makeup:', makeup.name)
      } else {
        // Stamp canonical_id if missing (heals old rows)
        const existing = (freshSubPhases ?? []).find(s => s.id === subPhaseDbId)
        if (existing && !existing.canonical_id) {
          await sb.from('bo_sub_phases').update({ canonical_id: subCanonId }).eq('id', subPhaseDbId)
        }
      }

      if (!subPhaseDbId) continue

      // Sync each FloorLayer as a bo_task under this sub-phase
      for (let li = 0; li < makeup.layers.length; li++) {
        const layer = makeup.layers[li]
        const layerCanonId = `layer_${makeup.id}_${layer.id}`
        if (deletedStd.has('task', layerCanonId)) continue   // a layer the company deleted stays deleted

        if (taskByCanon.has(layerCanonId)) {
          // Already there: leave it exactly as the company has it (name, description and every cost).
        } else {
          // Check if a row exists by name + sub_phase_id (for healing rows without canonical_id)
          const existByName = (dbTasks ?? []).find(
            t => (t as { sub_phase_id?: string }).sub_phase_id === subPhaseDbId && t.name === layer.name && !t.canonical_id
          )
          if (existByName) {
            await sb.from('bo_tasks').update({ canonical_id: layerCanonId }).eq('id', existByName.id)
            taskByCanon.set(layerCanonId, existByName)
          } else {
            const { error } = await sb.from('bo_tasks').insert({
              user_id:            userId,
              canonical_id:       layerCanonId,
              phase_id:           phaseDbId,
              sub_phase_id:       subPhaseDbId,
              name:               layer.name,
              description:        layer.description,
              client_description: layer.description,
              unit:               layer.unit,
              default_qty:        1,
              display_order:      li,
              labour_cost:        0,
              materials_cost:     0,
              plant_cost:         0,
              subcontract_cost:   0,
              waste_cost:         0,
              other_cost:         0,
              markup_pct:         20,
              from_takeoff:       false,
              from_ai:            false,
              active:             layer.defaultEnabled,
              trade_name:         null,
              productivity_rate:  null,
            })
            if (error) console.error('[sync] layer task insert error:', layer.name, error.message)
          }
        }
      }
    }
  }
}

// ── Backfill electrical item descriptions ──────────────────────────────────────
// Copy task name into description for all electrical items that are missing descriptions
export async function backfillElectricalDescriptions(sb: SupabaseClient, userId: string): Promise<void> {
  const electricsPhase = await sb
    .from('bo_phases')
    .select('id')
    .eq('user_id', userId)
    .eq('name', 'Electrics')
    .single()

  if (!electricsPhase.data) return

  const tasks = await sb
    .from('bo_tasks')
    .select('id, name, description, phase_id')
    .eq('user_id', userId)
    .eq('phase_id', electricsPhase.data.id)

  if (!tasks.data) return

  for (const task of tasks.data) {
    if (!task.description || task.description.trim() === '') {
      await sb
        .from('bo_tasks')
        .update({ description: task.name })
        .eq('id', task.id)
      console.log('[backfill] set description for', task.name)
    }
  }
}

// ── Backfill quote item descriptions ───────────────────────────────────────────
// For all quote items missing descriptions, try to match them to BO tasks by cost
// and populate the description with the task name
export async function backfillQuoteItemDescriptions(sb: SupabaseClient, userId: string): Promise<void> {
  // Get all BO tasks for cost matching
  const { data: boTasks } = await sb
    .from('bo_tasks')
    .select('id, name, labour_cost, materials_cost, plant_cost, subcontract_cost, waste_cost, other_cost')
    .eq('user_id', userId)

  if (!boTasks || boTasks.length === 0) return

  // Get all quotes for this user
  const { data: quotes } = await sb
    .from('quotes')
    .select('id, phases')
    .eq('user_id', userId)

  if (!quotes || quotes.length === 0) return

  for (const quote of quotes) {
    const phases = quote.phases as any[]
    if (!phases || phases.length === 0) continue

    let changed = false
    const updatedPhases = phases.map(p => ({
      ...p,
      items: (p.items || []).map((i: any) => {
        if (i.desc && i.desc.trim() !== '') return i

        // Try to match by cost (all 6 cost fields)
        const match = boTasks.find(t =>
          t.labour_cost === i.labour &&
          t.materials_cost === i.materials &&
          t.plant_cost === i.plantHire &&
          t.subcontract_cost === i.subcontractors &&
          (t.waste_cost ?? 0) === (i.waste ?? 0) &&
          t.other_cost === i.other
        )

        if (match) {
          changed = true
          console.log('[backfill-quotes] matched item to task:', match.name)
          return { ...i, desc: match.name }
        }
        return i
      })
    }))

    if (changed) {
      await sb
        .from('quotes')
        .update({ phases: updatedPhases })
        .eq('id', quote.id)
      console.log('[backfill-quotes] updated items for quote', quote.id)
    }
  }
}

// ── Starter data for a brand-new company (called once, from onboarding) ─────────────────────────────────
// Gives a new account a usable Back Office: the standard phases/sub-phases/tasks and wall types (the same idempotent sync the
// Back Office page runs), standard labour trades, a starter plant & equipment list and starter materials. Placeholder UK rates
// only — nothing is copied from another company. Every step skips what already exists, so it is safe to run twice.
// Returns the steps that failed (empty = all good); a failed step never stops the later ones.
export async function seedStarterData(
  sb: SupabaseClient,
  userId: string,
  onStep?: (message: string) => void,
): Promise<string[]> {
  const failed: string[] = []
  const step = async (message: string, run: () => Promise<void>) => {
    onStep?.(message)
    try { await run() } catch (err) { console.error('[seedStarterData]', message, err); failed.push(message) }
  }

  await step('Setting up phases, tasks and wall types…', async () => { await syncBackOfficeFromProduct(sb, userId) })

  await step('Adding standard labour rates…', async () => {
    const { count } = await sb.from('bo_labour_trades').select('*', { count: 'exact', head: true }).eq('user_id', userId)
    if (count) return
    const { error } = await sb.from('bo_labour_trades').insert(
      DEFAULT_LABOUR.map((t, i) => ({ user_id: userId, name: t.name, day_rate: t.day_rate, markup_pct: t.markup, display_order: i }))
    )
    if (error) throw error
  })

  await step('Adding a starter plant and equipment list…', async () => {
    const existing = await fetchPlantItems(sb, userId)
    await seedPlantLibrary(sb, userId, existing)
  })

  await step('Adding starter materials…', async () => {
    const { count } = await sb.from('bo_products').select('*', { count: 'exact', head: true }).eq('user_id', userId)
    if (count) return
    const { error } = await sb.from('bo_products').insert(
      DEFAULT_PRODUCTS.map(p => ({
        user_id: userId, name: p.name, category: p.category, unit: p.unit,
        default_cost: p.cost, supplier: p.supplier, waste_pct: p.waste, markup_pct: p.markup,
      }))
    )
    if (error) throw error
  })

  return failed
}
