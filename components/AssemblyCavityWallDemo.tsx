'use client'

/**
 * Assembly Calculator — External Cavity Wall, DPC up to the wall plate.
 *
 * One component serves both Back Office cavity sub-phases (Partial Fill and Full Fill); the
 * `insulationDefault` prop just sets which insulation and cavity it starts on. Everything is
 * adjustable on screen:
 *   - outer leaf: facing brick, or block (block/block walls take a finish — render, brick slip,
 *     painted block — priced from the same list the masonry calculator uses),
 *   - inner leaf: thermal or dense block, 100mm or 140mm,
 *   - cavity width, and the insulation in it: none, rigid board (partial fill) at a chosen
 *     thickness, or mineral wool (full fill, which always fills the cavity),
 *   - openings: window or door, each with its own lintel type.
 *
 * It counts and prices what's drawn — bricks/blocks, mortar, ties, insulation, lintels, cavity
 * trays and weep vents, cavity closers, DPC, and the wall plate and restraint straps at the
 * top. It doesn't size lintels or check the wall against Building Regulations. Everything
 * below the DPC is a separate calculator. See calculateCavityGeometry in lib/assembly-calc.ts.
 */

import React, { useMemo, useState, useEffect } from 'react'
import LocationInput from './LocationInput'
import NumInput from '@/components/NumInput'
import { useCalcState } from '@/components/calc-state'
import {
  calculateCavityGeometry, calculateCavityWallCost,
  BRICK_OUTER_LEAF_MM, BLOCK_OUTER_LEAF_MM, DEFAULT_STEEL_BEAM,
  type CavityWallInput, type CavityOpening, type CavityLeafType, type CavityInsulationType,
  type LintelType, type AssemblyLayerDef, type CostedLine,
} from '@/lib/assembly-calc'
import { fmt } from '@/lib/utils'
import { BEAM_CHOICES, BEAM_CHOICE_BY_LABEL, beamFor, RATES as STEEL_RATES } from '@/lib/structural-openings-units'
import { parseStockLengths } from '@/lib/steel-stock'
import { priceWallSteel, newWallSteel, cleanWallSteel, wallSteelWords, type WallSteel, type WallSteelItem, type WallSteelLine } from '@/lib/wall-steel'
import { switchedOff } from '@/lib/switched-off'
import WallSteelFields from '@/components/WallSteelFields'
import WallSteelModal from '@/components/WallSteelModal'
import { mergePlanWallOpenings, planWallSig, type PlanWallOpening } from '@/lib/wall-openings'
import { openingName, namePlanOpenings } from '@/components/usePlanWallOpenings'
import type { BOLabourTrade } from '@/lib/back-office-types'
import {
  propInput, miniInput, PropRow, BreakdownTable, HDim,
  LabourSection, type LabourLine, newLabourLineId, hourlyRate,
  MiscMaterialsSection, type MiscMaterialLine, newMiscMaterialLineId,
  OpeningsEditor, newOpeningId, MaterialsListButtons,
} from '@/components/assembly-ui'
import {
  FINISH_TYPE_CONFIG, EXTERNAL_FINISH_CONFIG, CEMENT_M2_PER_BAG, SAND_M2_PER_TONNE, MasonryElevationSvg,
  excludingSentence, mortarLeftOut, insideFinishPriced, outsideFinishPriced, labourIsPriced, notSupplied,
  type FinishType, type FinishTypeConfig, type ExternalFinishType, type ExternalFinishTypeConfig,
} from '@/components/AssemblyMasonryWallDemo'

// Brickwork takes about 0.03 m³ of mortar per m² against blockwork's 0.013 (see the mortar note
// in AssemblyMasonryWallDemo) — same 1:5 mix, so one bag / one tonne covers proportionally less.
const BRICK_MORTAR_SCALE = 0.013 / 0.03
const CEMENT_M2_PER_BAG_BRICK = +(CEMENT_M2_PER_BAG * BRICK_MORTAR_SCALE).toFixed(2)
const SAND_M2_PER_TONNE_BRICK = +(SAND_M2_PER_TONNE * BRICK_MORTAR_SCALE).toFixed(1)

// Sample rates, like every calculator here — editable per line in the breakdown until Back
// Office products/plant replace them.
type InnerBlockType = 'thermal' | 'dense'
const INNER_BLOCK: Record<InnerBlockType, { label: string; cost: Record<number, number> }> = {
  thermal: { label: 'Thermal lightweight block', cost: { 100: 2.10, 140: 2.95 } },
  dense:   { label: 'Dense concrete block',      cost: { 100: 1.35, 140: 1.95 } },
}
const OUTER_BLOCK_COST = 1.35  // dense concrete block, 100mm
const BRICK_COST = 0.75
const PIR_PER_M2_PER_MM = 0.21
const WOOL_PER_M2_PER_MM = 0.095
const BOARD_THICKNESSES = [25, 40, 50, 60, 75, 90, 100, 120, 150]

const LINTEL_LABEL: Record<LintelType, string> = {
  'steel-cavity': 'Steel cavity lintel (one, spans both leaves)',
  'concrete-pair': 'Two concrete lintels (one per leaf)',
  'concrete-steel-angle': 'Concrete inner lintel + steel angle for the outer leaf',
  'steel-beam': 'Steel beam over (specified size, with padstones and a tray)',
}
// The steel beams over an opening are chosen from the SAME sections as the Structural Openings and Steel Beams calculators (`BEAM_CHOICES`: 14 universal beams) and priced the same way: the section's weight a metre times the steel
// rate per kg (`RATES.steelPerKg`), so a beam costs the same here as there. The size itself is the designer's choice. A wall saved before used the five older names ('UB 178x102x19'): they read as the same sections.
const LEGACY_BEAM: Record<string, string> = { 'UB 152x89x16': '152 × 89 UB 16', 'UB 178x102x19': '178 × 102 UB 19', 'UB 203x133x25': '203 × 133 UB 25', 'UB 254x146x31': '254 × 146 UB 31', 'UB 305x165x40': '305 × 165 UB 40' }
const LEGACY_BEAM_ID: Record<string, string> = Object.fromEntries(Object.entries(LEGACY_BEAM).map(([id, label]) => [label, id]))
/** the section as the steel calculators name it ('178 × 102 UB 19'), whichever way it was saved; anything unknown is the usual one */
export const beamLabelOf = (size: string | undefined): string => (size && LEGACY_BEAM[size]) || (size && BEAM_CHOICE_BY_LABEL[size] ? size : LEGACY_BEAM[DEFAULT_STEEL_BEAM])
/** £ per metre of beam, with its bearing: weight a metre times the steel rate per kg */
export const beamPerM = (size: string | undefined): number => +(BEAM_CHOICE_BY_LABEL[beamLabelOf(size)].kgPerM * STEEL_RATES.steelPerKg).toFixed(2)
/** the openings whose steel is set up with the steel calculators' options, as the engine wants them (a bi-fold or a door is named for what it is) */
const steelItemsOf = (openings: CavityOpening[]): WallSteelItem[] => openings.filter(o => o.lintelType === 'steel-beam' && o.steelSpec).map(o => ({
  id: o.id, ref: `${o.kind === 'bifold' ? 'Bi-fold' : o.kind === 'door' ? 'Door' : o.kind === 'window' ? 'Window' : 'Opening'} ${(o.widthMm / 1000).toFixed(2)}m`, widthMm: o.widthMm, heightMm: o.heightMm, steel: cleanWallSteel(o.steelSpec),
}))
/** the steel words for the openings that have the steel calculators' options (the whole wall's thickness only sets the width of a welded plate) */
const steelWordsOf = (openings: CavityOpening[], wallMm: number): Record<string, string> => {
  try { const r = priceWallSteel(steelItemsOf(openings), wallMm); return Object.fromEntries(Object.entries(r.byOpening).map(([id, v]) => [id, v.words])) } catch { return {} }
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const INSULATION_LABEL: Record<CavityInsulationType, string> = {
  none: 'None (empty cavity)',
  pir: 'Partial fill — rigid board',
  wool: 'Full fill — mineral wool',
}

interface LayerOpts {
  wastePct: number
  outerLeaf: CavityLeafType
  innerType: InnerBlockType
  innerThicknessMm: number
  insulation: CavityInsulationType
  insulationThicknessMm: number
  tieLengthMm: number
  externalFinish: ExternalFinishType
  finishType: FinishType
  counts: { steelCavity: number; concrete: number; angles: number; trays: number; weeps: number; closerLm: number }
  /** Steel beams over openings (the section and the length of each with its bearing) and the padstones under them */
  steel?: { size: string; lengthM: number }[]
  padstones?: number
  /** the lines for steel set up with the steel calculators' options, priced by lib/wall-steel.ts (the beam, its plate, connections, posts, casing ...) */
  steelLines?: WallSteelLine[]
  /** The inside reveals of the openings finished with board (or plaster) returns and beads: their length and area. Left out: no reveal finish is priced. */
  reveals?: { lm: number; areaM2: number } | null
}

function buildCavityLayers(o: LayerOpts): AssemblyLayerDef[] {
  const w = o.wastePct
  const inner = INNER_BLOCK[o.innerType]
  const layers: AssemblyLayerDef[] = []

  // Inner leaf
  layers.push(
    { id: 'inner_blocks', name: `${inner.label} ${o.innerThicknessMm}mm (inner leaf)`, category: 'materials', source: 'innerBlockCount', unit: 'nr', unitCost: inner.cost[o.innerThicknessMm] ?? inner.cost[100], roundToWhole: true, wastePct: w },
    { id: 'inner_cement', name: 'Cement — inner leaf mortar', category: 'materials', source: 'netAreaM2', unit: 'bag', unitCost: 6.50, coveragePerUnit: CEMENT_M2_PER_BAG, roundToWhole: true, wastePct: w },
    { id: 'inner_sand', name: 'Building sand — inner leaf mortar', category: 'materials', source: 'netAreaM2', unit: 'tonne', unitCost: 32.00, coveragePerUnit: SAND_M2_PER_TONNE, wastePct: w },
  )

  // The cavity — ties, clips, insulation
  layers.push(
    { id: 'ties', name: `Stainless steel wall tie ${o.tieLengthMm}mm`, category: 'materials', source: 'tieCount', unit: 'nr', unitCost: 0.28, roundToWhole: true, wastePct: 5 },
  )
  if (o.insulation === 'pir') {
    layers.push({ id: 'tie_clips', name: 'Insulation retaining clip', category: 'materials', source: 'tieCount', unit: 'nr', unitCost: 0.12, roundToWhole: true, wastePct: 5 })
  }
  if (o.insulation !== 'none') {
    const rate = o.insulation === 'pir' ? PIR_PER_M2_PER_MM : WOOL_PER_M2_PER_MM
    layers.push({
      id: 'insulation',
      name: o.insulation === 'pir' ? `Rigid PIR insulation board ${o.insulationThicknessMm}mm` : `Mineral wool full-fill batt ${o.insulationThicknessMm}mm`,
      category: 'materials', source: 'netAreaM2', unit: 'm²', unitCost: +(rate * o.insulationThicknessMm).toFixed(2), wastePct: w,
    })
  }

  // Outer leaf
  if (o.outerLeaf === 'brick') {
    layers.push(
      { id: 'outer_bricks', name: 'Facing bricks (outer leaf)', category: 'materials', source: 'brickCount', unit: 'nr', unitCost: BRICK_COST, roundToWhole: true, wastePct: w },
      { id: 'outer_cement', name: 'Cement — outer leaf mortar', category: 'materials', source: 'netAreaM2', unit: 'bag', unitCost: 6.50, coveragePerUnit: CEMENT_M2_PER_BAG_BRICK, roundToWhole: true, wastePct: w },
      { id: 'outer_sand', name: 'Building sand — outer leaf mortar', category: 'materials', source: 'netAreaM2', unit: 'tonne', unitCost: 32.00, coveragePerUnit: SAND_M2_PER_TONNE_BRICK, wastePct: w },
    )
  } else {
    layers.push(
      { id: 'outer_blocks', name: `Dense concrete block ${BLOCK_OUTER_LEAF_MM}mm (outer leaf)`, category: 'materials', source: 'outerBlockCount', unit: 'nr', unitCost: OUTER_BLOCK_COST, roundToWhole: true, wastePct: w },
      { id: 'outer_cement', name: 'Cement — outer leaf mortar', category: 'materials', source: 'netAreaM2', unit: 'bag', unitCost: 6.50, coveragePerUnit: CEMENT_M2_PER_BAG, roundToWhole: true, wastePct: w },
      { id: 'outer_sand', name: 'Building sand — outer leaf mortar', category: 'materials', source: 'netAreaM2', unit: 'tonne', unitCost: 32.00, coveragePerUnit: SAND_M2_PER_TONNE, wastePct: w },
      ...EXTERNAL_FINISH_CONFIG[o.externalFinish].buildLayers(w),
    )
  }

  // Openings
  const c = o.counts
  if (c.steelCavity > 0) layers.push({ id: 'lintel_steel', name: 'Steel cavity lintel', category: 'materials', source: 'steelCavityLintelCount', unit: 'nr', unitCost: 68.00, roundToWhole: true })
  if (c.concrete > 0)    layers.push({ id: 'lintel_concrete', name: 'Precast concrete lintel', category: 'materials', source: 'concreteLintelCount', unit: 'nr', unitCost: 38.00, roundToWhole: true })
  if (c.angles > 0)      layers.push({ id: 'lintel_angle', name: 'Steel support angle (outer leaf)', category: 'materials', source: 'steelAngleCount', unit: 'nr', unitCost: 24.00, roundToWhole: true })
  if (c.trays > 0)       layers.push({ id: 'cavity_tray', name: 'Cavity tray (over separate lintels)', category: 'materials', source: 'trayCount', unit: 'nr', unitCost: 9.50, roundToWhole: true })
  if (c.weeps > 0)       layers.push({ id: 'weeps', name: 'Weep vent (over openings)', category: 'materials', source: 'weepCount', unit: 'nr', unitCost: 0.85, roundToWhole: true })
  if (c.closerLm > 0)    layers.push({ id: 'closers', name: 'Cavity closer (down both reveals of each opening)', category: 'materials', source: 'closerLm', unit: 'm', unitCost: 3.20, wastePct: w })
  // Steel beams over wide openings: one line for each section used, then the padstones under their ends
  const bySize = new Map<string, number>()
  for (const b of o.steel ?? []) { const label = beamLabelOf(b.size); bySize.set(label, (bySize.get(label) ?? 0) + b.lengthM) }
  for (const [size, lm] of bySize) layers.push({ id: 'steel_' + slug(LEGACY_BEAM_ID[size] ?? size), name: `Steel beam ${size} over openings (with bearing)`, category: 'materials', source: 'fixed', fixedQty: +lm.toFixed(3), unit: 'm', unitCost: beamPerM(size) })
  for (const l of o.steelLines ?? []) layers.push({ id: 'ws_' + slug(l.id), name: l.name, category: l.category, source: 'fixed', fixedQty: l.qty, unit: l.unit, unitCost: l.unitCost })
  if ((o.padstones ?? 0) > 0) layers.push({ id: 'padstones', name: 'Concrete padstones (under the steel beam ends)', category: 'materials', source: 'fixed', fixedQty: o.padstones!, unit: 'nr', unitCost: 22.00, roundToWhole: true })
  // The inside reveals: returns finished the same way as the wall's inside face, and beads on their arrises
  // (with "No finish (bare block)" inside, the reveals get none either: they used to be charged as plasterboard)
  if (o.reveals && o.reveals.areaM2 > 0 && o.finishType !== 'none') {
    const rv = o.reveals
    if (o.finishType === 'wet-plaster') {
      layers.push({ id: 'reveal_plaster', name: 'Plaster to the opening reveals', category: 'materials', source: 'fixed', fixedQty: rv.areaM2, unit: 'm²', unitCost: 9.00, wastePct: w })
    } else {
      layers.push({ id: 'reveal_board', name: 'Plasterboard returns to the opening reveals', category: 'materials', source: 'fixed', fixedQty: rv.areaM2, unit: 'm²', unitCost: 6.90, wastePct: w })
      if (o.finishType === 'dot-dab') layers.push({ id: 'reveal_adhesive', name: 'Dot & dab adhesive (reveal returns)', category: 'materials', source: 'fixed', fixedQty: rv.areaM2, unit: 'bag', unitCost: 9.50, coveragePerUnit: 12, roundToWhole: true, wastePct: w })
    }
    layers.push(
      { id: 'reveal_bead', name: 'Angle bead on the reveal arrises', category: 'materials', source: 'fixed', fixedQty: rv.lm, unit: 'm', unitCost: 1.20, wastePct: w },
      { id: 'reveal_stop', name: 'Stop bead against the frames', category: 'materials', source: 'fixed', fixedQty: rv.lm, unit: 'm', unitCost: 1.10, wastePct: w },
    )
  }

  // Base and top of the wall
  layers.push(
    { id: 'dpc', name: 'DPC (damp-proof course), both leaves', category: 'materials', source: 'lengthM', unit: 'm', unitCost: 1.80, sidesMultiplier: 2, wastePct: w },
    { id: 'head_closure', name: 'Cavity closure at wall head', category: 'materials', source: 'headClosureLm', unit: 'm', unitCost: 3.20, wastePct: w },
    { id: 'wall_plate', name: 'Timber wall plate 100×50', category: 'materials', source: 'wallPlateLm', unit: 'm', unitCost: 2.80, wastePct: w },
    { id: 'straps', name: 'Roof restraint strap', category: 'materials', source: 'strapCount', unit: 'nr', unitCost: 3.40, roundToWhole: true },
  )

  // Inside face
  layers.push(...FINISH_TYPE_CONFIG[o.finishType].buildLayers(w))
  return layers
}

interface Props {
  /** Which insulation the calculator opens on — 'pir' for the Partial Fill sub-phase, 'wool' for Full Fill. */
  insulationDefault?: 'pir' | 'wool'
  onClose?: () => void
  onSave?: (result: { name: string; qty: number; location: string; description: string; lines: CostedLine[] }) => void
  labourTrades?: BOLabourTrade[]
  externalLengthMm?: number
  /** Starting height (mm) when it is known, e.g. the size the AI quote heard. */
  initialHeightMm?: number
  /** Start with no sample window (the AI quote's wall has none). */
  noSampleOpenings?: boolean
  /** The doors and windows drawn on this wall in Take-off: added to the openings, and kept in step with the drawing until typed over. */
  planOpenings?: PlanWallOpening[]
}

function sampleOpenings(): CavityOpening[] {
  return [{ id: newOpeningId(), kind: 'window', widthMm: 1200, heightMm: 1200, offsetMm: 2000, sillHeightMm: 900, lintelType: 'steel-cavity' }]
}

/** the calculator's own sample window, exactly as it starts (no drawing behind it, nothing changed) */
function isUntouchedSampleOpening(o: CavityOpening): boolean {
  return !o.planId && o.kind === 'window' && o.widthMm === 1200 && o.heightMm === 1200 && o.offsetMm === 2000 && o.sillHeightMm === 900 && o.lintelType === 'steel-cavity'
}

interface DescribeOpts {
  lengthMm: number; heightMm: number; outerLeaf: CavityLeafType; externalFinish: ExternalFinishType
  insulation: CavityInsulationType; boardThicknessMm: number; cavityWidthMm: number
  innerThicknessMm: number; innerType: InnerBlockType; finishType: FinishType; openings: CavityOpening[]
  /** the reveals are finished (board returns and beads) */
  reveals?: boolean
  /** the steel over an opening set up with the steel calculators' options, in words, by opening id (lib/wall-steel.ts) */
  steelWords?: Record<string, string>
  /** the breakdown's unticked lines, with the ids of the wall's priced lines and the steel lines behind them: nothing unticked is claimed. With `labour` priced the wall's own materials are still built or fitted, so only their supply is left out (the steel's work is not in the wall's labour). Left out: everything is in the price. */
  unticked?: { ids: string[]; off: ReadonlySet<string>; steelLines: WallSteelLine[]; wallMm: number; labour?: boolean }
}

/** The steel over one opening with whatever has been unticked taken out of it, so its words claim only what is priced; and what to name as left out (`at` says which opening, e.g. '3000mm bi-fold door'). */
function pricedSteel(openingId: string, at: string, saved: WallSteel, lines: WallSteelLine[], off: ReadonlySet<string>): { steel: WallSteel; changed: boolean; leftOut: string[] } {
  const missing: string[] = []
  // true when there are lines of this key for this member (or opening) and every one is unticked
  const gone = (suffix: string, key: RegExp) => {
    const found = lines.filter(l => l.id.endsWith('|' + suffix) && key.test(l.id.slice(0, l.id.indexOf('|'))))
    return found.length > 0 && found.every(l => off.has('ws_' + slug(l.id)))
  }
  const members: WallSteel['members'] = []
  for (const m of saved.members) {
    const key = openingId + '~' + m.id
    const post = m.kind === 'column' || m.kind === 'hollow' || m.kind === 'timber-post'
    if (gone(key, /^(steel|steel-sub|timber)$/)) {
      missing.push(m.kind === 'beam' ? 'the steel beam' : m.kind === 'lvl' ? 'the timber beam' : m.kind === 'timber-post' ? 'the timber posts' : 'the steel posts')
      continue
    }
    let next = m
    if (gone(key, /^padstone$/)) { next = { ...next, padstones: 0 }; missing.push('the padstones') }
    if (gone(key, /^endplates$/)) { next = { ...next, ends: 'masonry', padstones: 0 }; missing.push('the end plates') }
    if (gone(key, /^(plate|plate-sub)$/) || gone(key, /^plate-weld$/)) { next = { ...next, plate: null }; missing.push('the welded plate') }
    const dropped = (m.processes ?? []).filter(p => gone(key, new RegExp(`^proc-${p.kind}\\d*$`)) || gone(key, new RegExp(`^proc-${p.kind}\\d*-mat$`)))
    if (dropped.length) { next = { ...next, processes: m.processes.filter(p => !dropped.includes(p)) }; missing.push('some of the steel fabrication') }
    if (m.finish === 'cased' && gone(key, /^case-board$/)) { next = { ...next, finish: 'none' }; missing.push('the fire casing to the steel') }
    if (m.finish === 'intumescent' && gone(key, /^intumescent$/)) { next = { ...next, finish: 'none' }; missing.push('the intumescent coating') }
    if (m.finish === 'galvanised' && gone(key, /^galv$/)) { next = { ...next, finish: 'none' }; missing.push('galvanising') }
    if (post && m.pad && gone(key, /^pad-concrete$/)) { next = { ...next, pad: false }; missing.push('the concrete pads under the posts') }
    members.push(next)
  }
  const connections = saved.connections.filter(c => !gone(openingId, new RegExp(`^conn-${c.kind}$`)))
  if (connections.length < saved.connections.length) missing.push('some of the steel connections')
  const leftOut = missing.map(x => `${x} at the ${at}`)
  let hiab = saved.hiab
  const hiabLine = lines.find(l => l.id === 'hiab|job')
  if (hiab && hiabLine && off.has('ws_' + slug(hiabLine.id))) { hiab = false; leftOut.push('the Hiab lift') }
  return { steel: { ...saved, members, connections, hiab }, changed: leftOut.length > 0, leftOut }
}

/** The one-line quote description. Shared by the screen and by priceCavityWallFromBasics so the two never word it differently. */
export function cavityAutoDescription(o: DescribeOpts): string {
  const u = o.unticked
  const labour = !!u?.labour
  const out = (m: string | RegExp) => !!u && switchedOff(u.ids, u.off, m)   // unticked: its supply is not in the price
  const gone = (m: string | RegExp) => !labour && out(m)                    // not claimed at all: with labour priced we still build or fit it
  const left = (m: string | RegExp, what: string, weStill: string): string | null => (out(m) ? notSupplied(what, weStill, labour) : null)
  const outside = u && o.externalFinish !== 'none' ? outsideFinishPriced(o.externalFinish, u.ids, u.off, labour) : { claim: EXTERNAL_FINISH_CONFIG[o.externalFinish].label.toLowerCase(), leftOut: [] }
  const inside = u ? insideFinishPriced(o.finishType, u.ids, u.off, ' inside', labour) : { claim: FINISH_TYPE_CONFIG[o.finishType].label.toLowerCase(), leftOut: [] }
  const noOuterBlocks = gone('outer_blocks'), noInnerBlocks = gone('inner_blocks')
  const outer = o.outerLeaf === 'brick'
    ? (gone('outer_bricks') ? null : 'facing brick outer leaf')
    : [noOuterBlocks ? null : 'block outer leaf', outside.claim && !(noOuterBlocks && o.externalFinish === 'none') ? `${outside.claim} outside` : null].filter(Boolean).join(', ')
  const fill = o.insulation === 'none' ? 'empty cavity'
    : gone('insulation') ? null
    : o.insulation === 'pir' ? `${Math.min(o.boardThicknessMm, o.cavityWidthMm)}mm rigid board (partial fill)`   // (a board thicker than the cavity is priced at the cavity width)
    : 'mineral wool full fill'
  const parts = [
    `${(o.lengthMm / 1000).toFixed(2)}m long × ${(o.heightMm / 1000).toFixed(2)}m high external cavity wall${gone('dpc') || gone('wall_plate') ? '' : ', DPC to wall plate'}`,
    outer,
    `${o.cavityWidthMm}mm cavity${fill ? `, ${fill}` : ''}`,
    noInnerBlocks ? null : `${o.innerThicknessMm}mm ${INNER_BLOCK[o.innerType].label.toLowerCase()} inner leaf`,
    inside.claim && !(noInnerBlocks && o.finishType === 'none') ? `${inside.claim} inside` : null,
  ].filter(Boolean)
  let text = parts.join(', ') + '.'
  const leftOut: (string | null)[] = []
  if (u) {
    const innerMortar = [out('inner_cement'), out('inner_sand')], outerMortar = [out('outer_cement'), out('outer_sand')]
    leftOut.push(
      o.outerLeaf === 'brick' ? left('outer_bricks', 'the facing bricks of the outer leaf', 'lay them') : null,
      left('outer_blocks', 'the outer leaf blocks', 'lay them'),
      left('inner_blocks', 'the inner leaf blocks', 'lay them'),
      ...([...innerMortar, ...outerMortar].every(Boolean) ? [notSupplied('the mortar materials', 'mix them', labour)] : [mortarLeftOut(innerMortar[0], innerMortar[1], 'inner leaf ', labour), mortarLeftOut(outerMortar[0], outerMortar[1], 'outer leaf ', labour)]),
      left('ties', 'the wall ties', 'fit them'),
      left('insulation', 'the cavity insulation', 'fit it'),
      left('dpc', 'the damp-proof course', 'lay it'),
      left('wall_plate', 'the timber wall plate', 'fix it'),
      ...(o.outerLeaf === 'block' ? outside.leftOut : []),
      ...inside.leftOut,
    )
  }
  if (o.openings.length) {
    const kindName = (op: CavityOpening) => (op.kind === 'bifold' ? 'bi-fold door' : openingName(op))
    const lintelName = (op: CavityOpening): string | null => {
      if (op.lintelType === 'steel-beam') {
        if (op.steelSpec) {
          const saved = cleanWallSteel(op.steelSpec)
          const at = `${op.widthMm}mm ${kindName(op)}`
          const p = u ? pricedSteel(op.id, at, saved, u.steelLines, u.off) : null
          if (p) leftOut.push(...p.leftOut)
          // every steel member removed: no beam is priced over this opening, so none is claimed (connections still priced are)
          if (saved.members.length === 0) { leftOut.push(`the steel beam at the ${at}`); return wallSteelWords(p?.steel ?? saved, op.widthMm, u?.wallMm ?? 0) || null }
          if (p?.changed) return wallSteelWords(p.steel, op.widthMm, u!.wallMm) || null
        }
        if (u && !op.steelSpec) {
          if (out('padstones')) leftOut.push(notSupplied('the padstones under the steel beams', 'fit them', labour))
          const label = beamLabelOf(op.steelSize)
          const beam = 'steel_' + slug(LEGACY_BEAM_ID[label] ?? label)
          if (out(beam)) leftOut.push(notSupplied(`the steel beam at the ${op.widthMm}mm ${kindName(op)}`, 'fit it', labour))
          if (gone(beam)) return null
        }
        return o.steelWords?.[op.id] || `${beamLabelOf(op.steelSize)} steel beam over`
      }
      const full = LINTEL_LABEL[op.lintelType].split(' (')[0].toLowerCase()
      if (op.lintelType === 'steel-cavity') {
        if (out('lintel_steel')) leftOut.push(notSupplied('the steel cavity lintels', 'fit them', labour))
        return gone('lintel_steel') ? null : full
      }
      if (out('lintel_concrete')) leftOut.push(notSupplied('the concrete lintels', 'fit them', labour))
      const noConcrete = gone('lintel_concrete')
      if (op.lintelType === 'concrete-pair') return noConcrete ? null : full
      if (out('lintel_angle')) leftOut.push(notSupplied('the steel angle for the outer leaf', 'fit it', labour))
      const noAngle = gone('lintel_angle')
      return noConcrete && noAngle ? null : noConcrete ? 'steel angle for the outer leaf' : noAngle ? 'concrete inner lintel' : full
    }
    const list = o.openings.map(op => { const lintel = lintelName(op); return `${kindName(op)} (${op.widthMm}×${op.heightMm}mm${lintel ? `, ${lintel}` : ''})` }).join(', ')
    // with 'No finish (bare block)' chosen no finish to the reveals is claimed, whatever the reveal tick says
    const revealFinish = /^reveal_(plaster|board)$/
    const revealsChosen = !!o.reveals && o.finishType !== 'none'
    const closers = !gone('closers'), reveals = revealsChosen && !gone(revealFinish)
    const withWhat = [closers ? 'cavity closers' : null, reveals ? 'plastered or boarded reveals' : null].filter(Boolean).join(' and ')
    if (out('closers')) leftOut.push(notSupplied('the cavity closers', 'fit them', labour))
    if (o.reveals && out(revealFinish)) {
      const wet = o.finishType === 'wet-plaster'
      leftOut.push(revealsChosen && labour ? notSupplied(`the ${wet ? 'plaster' : 'plasterboard'} to the opening reveals`, wet ? 'apply it' : 'fix it', labour) : 'finishing the opening reveals')
    }
    text += ` Includes ${o.openings.length} opening${o.openings.length !== 1 ? 's' : ''}: ${list}${withWhat ? `, with ${withWhat}` : ''}.`
  }
  return text + excludingSentence([...new Set(leftOut.filter(Boolean) as string[])])
}

/** The labour a cavity wall starts with, on the screen and in the AI quote: one line, 1 hour per m² of wall (net of openings, at least 1), the bricklayer trade if one is set up (otherwise the first active trade; none if there are no trades). */
export function cavityStartingLabour(netAreaM2: number, trades: BOLabourTrade[]): { tradeId: string; task: string; hours: number } {
  const trade = trades.find(t => t.active !== false && /brick/i.test(t.name)) ?? trades.find(t => t.active !== false)
  return { tradeId: trade?.id ?? '', task: 'Build cavity wall (brick & block)', hours: Math.max(1, Math.round(netAreaM2)) }
}

/**
 * Prices a cavity wall from just its length and height, with the calculator's own standard settings (facing brick outer leaf, 100mm thermal inner
 * leaf, dot-and-dab inside, 10% waste, 20% profit, no openings). Used when the AI quote hears a size, so the wall arrives priced the way "Save &
 * Price" would price it; the calculator can still be opened and changed. Labour: the screen's own sample is 12 hours for a 5m x 2.4m wall, so
 * this uses 1 hour per m² of wall, with the bricklayer trade if one is set up (otherwise the first trade); with no trades there is no labour line,
 * the same as the screen. Returns null when the size doesn't make a valid wall.
 */
export function priceCavityWallFromBasics(o: { lengthMm: number; heightMm: number; insulation: 'pir' | 'wool'; labourTrades: BOLabourTrade[]; openings?: CavityOpening[] }):
  { name: string; qty: number; location: string; description: string; lines: CostedLine[] } | null {
  const isFull = o.insulation === 'wool'
  const cavityWidthMm = isFull ? 100 : 125
  const boardThicknessMm = 75
  const wastePct = 10
  const outerLeaf: CavityLeafType = 'brick', innerType: InnerBlockType = 'thermal', innerThicknessMm = 100
  const externalFinish: ExternalFinishType = 'render', finishType: FinishType = 'dot-dab'
  const openings = o.openings ?? []
  const input: CavityWallInput = {
    lengthMm: o.lengthMm, heightMm: o.heightMm, outerLeaf, innerLeafThicknessMm: innerThicknessMm, cavityWidthMm,
    insulation: o.insulation, insulationThicknessMm: boardThicknessMm, openings,
  }
  let g
  try { g = calculateCavityGeometry(input) } catch { return null }
  let steelLines: WallSteelLine[] = []
  try { steelLines = priceWallSteel(steelItemsOf(openings), g.overallThicknessMm).lines } catch { steelLines = [] }
  const layers = buildCavityLayers({
    wastePct, outerLeaf, innerType, innerThicknessMm, insulation: o.insulation,
    insulationThicknessMm: g.insulationThicknessMm, tieLengthMm: g.tieLengthMm, externalFinish, finishType,
    counts: { steelCavity: g.steelCavityLintels, concrete: g.concreteLintels, angles: g.steelAngles, trays: g.trayCount, weeps: g.weepCount, closerLm: g.closerLm },
    steel: g.steelBeams, padstones: g.padstones, steelLines, reveals: g.revealAreaM2 > 0 ? { lm: g.revealLm, areaM2: g.revealAreaM2 } : null,
  })
  let cost
  try { cost = calculateCavityWallCost(input, layers) } catch { return null }

  const lines: CostedLine[] = [...cost.lines]
  const start = cavityStartingLabour(g.netAreaM2, o.labourTrades)
  const trade = o.labourTrades.find(t => t.id === start.tradeId)
  if (trade) {
    const rate = hourlyRate(trade)
    lines.push({
      layerId: 'labour_basic', name: `${trade.name} — ${start.task}`, category: 'labour', source: 'fixed', wastePct: 0,
      rawQty: start.hours, purchaseQty: start.hours, unit: 'hr', unitCost: rate, cost: +(start.hours * rate).toFixed(2),
    })
  }
  const profitPct = 20
  const subtotal = lines.reduce((s, l) => s + l.cost, 0)
  const profitAmount = +(subtotal * profitPct / 100).toFixed(2)
  lines.push({ layerId: 'profit', name: `Profit (${profitPct}%)`, category: 'other', source: 'fixed', wastePct: 0, rawQty: 1, purchaseQty: 1, unit: 'item', unitCost: profitAmount, cost: profitAmount })

  return {
    name: isFull ? 'Cavity Wall — Full Fill' : 'Cavity Wall — Partial Fill', qty: 1, location: '',
    description: cavityAutoDescription({ lengthMm: o.lengthMm, heightMm: o.heightMm, outerLeaf, externalFinish, insulation: o.insulation, boardThicknessMm, cavityWidthMm, innerThicknessMm, innerType, finishType, openings, reveals: g.revealAreaM2 > 0, steelWords: steelWordsOf(openings, g.overallThicknessMm) }),
    lines,
  }
}

export default function AssemblyCavityWallDemo({ insulationDefault = 'pir', onClose, onSave, labourTrades = [], externalLengthMm, initialHeightMm, noSampleOpenings, planOpenings }: Props) {
  const isFullFill = insulationDefault === 'wool'
  const [name, setName] = useCalcState('AssemblyCavityWallDemo', 'name', isFullFill ? 'Cavity Wall — Full Fill' : 'Cavity Wall — Partial Fill')
  const [qty, setQty] = useCalcState('AssemblyCavityWallDemo', 'qty', 1)
  const [lengthMm, setLengthMm] = useCalcState('AssemblyCavityWallDemo', 'lengthMm', externalLengthMm ?? 5000)
  useEffect(() => {
    if (externalLengthMm != null) setLengthMm(externalLengthMm)
  }, [externalLengthMm])
  const [heightMm, setHeightMm] = useCalcState('AssemblyCavityWallDemo', 'heightMm', initialHeightMm ?? 2400)
  const [outerLeaf, setOuterLeaf] = useCalcState<CavityLeafType>('AssemblyCavityWallDemo', 'outerLeaf', 'brick')
  const [externalFinish, setExternalFinish] = useCalcState<ExternalFinishType>('AssemblyCavityWallDemo', 'externalFinish', 'render')
  const [innerType, setInnerType] = useCalcState<InnerBlockType>('AssemblyCavityWallDemo', 'innerType', 'thermal')
  const [innerThicknessMm, setInnerThicknessMm] = useCalcState('AssemblyCavityWallDemo', 'innerThicknessMm', 100)
  const [cavityWidthMm, setCavityWidthMm] = useCalcState('AssemblyCavityWallDemo', 'cavityWidthMm', isFullFill ? 100 : 125)
  const [insulation, setInsulation] = useCalcState<CavityInsulationType>('AssemblyCavityWallDemo', 'insulation', insulationDefault)
  const [boardThicknessMm, setBoardThicknessMm] = useCalcState('AssemblyCavityWallDemo', 'boardThicknessMm', 75)
  const [finishType, setFinishType] = useCalcState<FinishType>('AssemblyCavityWallDemo', 'finishType', 'dot-dab')
  const [wastePct, setWastePct] = useCalcState('AssemblyCavityWallDemo', 'wastePct', 10)
  // the steel bought in whole stock bars across this wall's openings (off to start: priced by the cut length)
  const [steelStock, setSteelStock] = useCalcState('AssemblyCavityWallDemo', 'steelStock', { on: false, bars: '6100, 9100, 12200', offcutPct: 100 })
  // which opening's steel window is open (none to start)
  const [steelOpenId, setSteelOpenId] = useState<string | null>(null)
  const [openings, setOpenings] = useCalcState<CavityOpening[]>('AssemblyCavityWallDemo', 'openings', noSampleOpenings || planOpenings !== undefined ? [] : sampleOpenings)
  // the doors and windows drawn on this wall: added with their kind's usual lintel, and they follow the drawing (position, size, kind) until typed over
  const planKey = planOpenings ? planOpenings.map(planWallSig).join(';') + '#' + planOpenings.map(p => p.id).join(',') : null
  useEffect(() => {
    if (!planOpenings) return
    // a door and its side panels drawn as one wide opening (over 2.4m) starts under a steel beam, like a bi-fold, since a standard lintel does not span it
    const make = (p: PlanWallOpening): CavityOpening => (p.kind === 'bifold' || (p.kind === 'door' && p.widthMm > 2400)
      ? { id: newOpeningId(), kind: p.kind === 'bifold' ? 'bifold' : 'door', widthMm: p.widthMm, heightMm: p.heightMm, offsetMm: p.offsetMm, sillHeightMm: 0, lintelType: 'steel-beam', steelSize: DEFAULT_STEEL_BEAM, steelSpec: newWallSteel() }
      : { id: newOpeningId(), kind: p.kind, widthMm: p.widthMm, heightMm: p.heightMm, offsetMm: p.offsetMm, sillHeightMm: p.kind === 'window' ? 900 : 0, lintelType: 'steel-cavity' })
    // a wall from Take-off has the openings that are DRAWN on it, so the calculator's own sample window (put there by a calculator opened before this) is taken off: no windows or doors drawn means none
    setOpenings(prev => namePlanOpenings(mergePlanWallOpenings(prev.filter(o => !isUntouchedSampleOpening(o)), planOpenings, make), planOpenings))
  }, [planKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const [location, setLocation] = useCalcState('AssemblyCavityWallDemo', 'location', '')
  // The inside reveals of the openings (board or plaster returns and beads): on by default, how deep they are is typed
  const [finishReveals, setFinishReveals] = useCalcState('AssemblyCavityWallDemo', 'finishReveals', true)
  const [revealDepthMm, setRevealDepthMm] = useCalcState('AssemblyCavityWallDemo', 'revealDepthMm', 150)

  const [miscMaterialLines, setMiscMaterialLines] = useCalcState<MiscMaterialLine[]>('AssemblyCavityWallDemo', 'miscMaterialLines', [])
  function addMiscMaterialLine() {
    setMiscMaterialLines(prev => [...prev, { id: newMiscMaterialLineId(), name: '', qty: 1, unit: 'item', unitCost: 0 }])
  }
  function updateMiscMaterialLine(id: string, patch: Partial<MiscMaterialLine>) {
    setMiscMaterialLines(prev => prev.map(m => m.id === id ? { ...m, ...patch } : m))
  }
  function removeMiscMaterialLine(id: string) {
    setMiscMaterialLines(prev => prev.filter(m => m.id !== id))
  }

  const [profitPct, setProfitPct] = useCalcState('AssemblyCavityWallDemo', 'profitPct', 20)   // default profit margin
  const [rateOverrides, setRateOverrides] = useCalcState<Record<string, number>>('AssemblyCavityWallDemo', 'rateOverrides', {})
  const [disabledLayerIds, setDisabledLayerIds] = useCalcState<Set<string>>('AssemblyCavityWallDemo', 'disabledLayerIds', new Set())
  function toggleLayer(layerId: string) {
    setDisabledLayerIds(prev => {
      const next = new Set(prev)
      next.has(layerId) ? next.delete(layerId) : next.add(layerId)
      return next
    })
  }
  // No per-line "both faces" toggle — every layer here already accounts for its own faces.
  const noSidesLayers = useMemo(() => new Set<string>(), [])

  const input: CavityWallInput = {
    lengthMm, heightMm, outerLeaf, innerLeafThicknessMm: innerThicknessMm, cavityWidthMm,
    insulation, insulationThicknessMm: boardThicknessMm, openings, revealDepthMm,
  }
  const openingsKey = JSON.stringify(openings)

  const geometryResult = useMemo(() => {
    try { return { ok: true as const, geometry: calculateCavityGeometry(input) } }
    catch (e: any) { return { ok: false as const, error: e.message as string } }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lengthMm, heightMm, outerLeaf, innerThicknessMm, cavityWidthMm, insulation, boardThicknessMm, openingsKey, revealDepthMm])

  // Labour starts as one line sized from the wall (1 hour per m², the bricklayer trade if there is one) and follows the wall until it is edited by hand
  const startingLabour = cavityStartingLabour(geometryResult.ok ? geometryResult.geometry.netAreaM2 : 0, labourTrades)
  const suggestedLabour: LabourLine[] = [{ id: 'suggested-cavity', ...startingLabour }]
  const [labourOverride, setLabourOverride] = useCalcState<LabourLine[] | null>('AssemblyCavityWallDemo', 'labourOverride', null)
  const suggestedRef = React.useRef<LabourLine[]>([])
  suggestedRef.current = suggestedLabour
  const labourLines: LabourLine[] = labourOverride ?? suggestedLabour
  function addLabourLine() {
    setLabourOverride(prev => { const b = prev ?? suggestedRef.current; return [...b, { id: newLabourLineId(), tradeId: b[0]?.tradeId ?? '', task: '', hours: 0 }] })
  }
  function updateLabourLine(id: string, patch: Partial<LabourLine>) {
    setLabourOverride(prev => (prev ?? suggestedRef.current).map(l => l.id === id ? { ...l, ...patch } : l))
  }
  function removeLabourLine(id: string) {
    setLabourOverride(prev => (prev ?? suggestedRef.current).filter(l => l.id !== id))
  }

  // the steel set up with the steel calculators' options, priced by the Structural Openings engine (the wall prices only its own tray and weeps for those openings)
  const wallSteel = useMemo(() => {
    if (!geometryResult.ok) return { ok: true as const, value: priceWallSteel([], 0) }
    try { return { ok: true as const, value: priceWallSteel(steelItemsOf(JSON.parse(openingsKey) as CavityOpening[]), geometryResult.geometry.overallThicknessMm, steelStock.on ? { barsMm: parseStockLengths(steelStock.bars), offcutPct: steelStock.offcutPct } : undefined) } }
    catch (e: any) { return { ok: false as const, error: e.message as string } }
  }, [geometryResult, openingsKey, steelStock])
  const layers = useMemo(() => {
    if (!geometryResult.ok) return []
    const g = geometryResult.geometry
    const base = buildCavityLayers({
      wastePct, outerLeaf, innerType, innerThicknessMm, insulation,
      insulationThicknessMm: g.insulationThicknessMm, tieLengthMm: g.tieLengthMm,
      externalFinish, finishType,
      counts: { steelCavity: g.steelCavityLintels, concrete: g.concreteLintels, angles: g.steelAngles, trays: g.trayCount, weeps: g.weepCount, closerLm: g.closerLm },
      steel: g.steelBeams, padstones: g.padstones, steelLines: wallSteel.ok ? wallSteel.value.lines : [], reveals: finishReveals && g.revealAreaM2 > 0 ? { lm: g.revealLm, areaM2: g.revealAreaM2 } : null,
    })
    return base.map(l => rateOverrides[l.id] != null ? { ...l, unitCost: rateOverrides[l.id] } : l)
  }, [geometryResult, wastePct, outerLeaf, innerType, innerThicknessMm, insulation, externalFinish, finishType, rateOverrides, finishReveals, wallSteel])

  const labourPriced = labourIsPriced(labourLines, labourTrades)
  function buildAutoDescription(off: ReadonlySet<string> = disabledLayerIds, labour = labourPriced): string {
    const wallMm = innerThicknessMm + cavityWidthMm + (outerLeaf === 'brick' ? BRICK_OUTER_LEAF_MM : BLOCK_OUTER_LEAF_MM)
    return cavityAutoDescription({ lengthMm, heightMm, outerLeaf, externalFinish, insulation, boardThicknessMm, cavityWidthMm, innerThicknessMm, innerType, finishType, openings, reveals: finishReveals && revealDepthMm > 0, steelWords: steelWordsOf(openings, wallMm), unticked: { ids: layers.map(l => l.id), off, steelLines: wallSteel.ok ? wallSteel.value.lines : [], wallMm, labour } })
  }
  const [description, setDescription] = useCalcState('AssemblyCavityWallDemo', 'description', () => buildAutoDescription())
  // the quote words follow the settings (the steel over an opening included) until they are edited by hand; Regenerate puts them back.
  // One saved with a line unticked, before the words knew about that (or about the labour), is the generated text of that time: it follows too.
  const autoDescription = buildAutoDescription()
  const [openedPlain] = React.useState(() => description === buildAutoDescription(new Set()) || description === buildAutoDescription(disabledLayerIds, false))
  const lastAutoDescription = React.useRef(openedPlain ? description : autoDescription)
  useEffect(() => {
    if (autoDescription === lastAutoDescription.current) return
    if (description === lastAutoDescription.current) setDescription(autoDescription)
    lastAutoDescription.current = autoDescription
  }, [autoDescription]) // eslint-disable-line react-hooks/exhaustive-deps

  function setRate(layerId: string, unitCost: number) {
    setRateOverrides(prev => ({ ...prev, [layerId]: Math.max(0, unitCost) }))
  }
  function handleBreakdownRateChange(layerId: string, unitCost: number) {
    if (miscMaterialLines.some(m => m.id === layerId)) {
      updateMiscMaterialLine(layerId, { unitCost: Math.max(0, unitCost) })
    } else {
      setRate(layerId, unitCost)
    }
  }

  const result = useMemo(() => {
    if (!geometryResult.ok) return { ok: false as const, error: geometryResult.error }
    try { return { ok: true as const, value: calculateCavityWallCost(input, layers) } }
    catch (e: any) { return { ok: false as const, error: e.message as string } }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geometryResult, layers])

  const miscCostedLines: CostedLine[] = miscMaterialLines
    .filter(m => m.name.trim() !== '' && m.qty > 0)
    .map(m => ({
      layerId: m.id, name: m.name, category: 'materials', source: 'fixed',
      wastePct: 0, rawQty: m.qty, purchaseQty: m.qty, unit: m.unit || 'item',
      unitCost: m.unitCost, cost: +(m.qty * m.unitCost).toFixed(2),
    }))
  const materialLines = [...(result.ok ? result.value.lines : []), ...miscCostedLines]
  const enabledMaterialLines = materialLines.filter(l => !disabledLayerIds.has(l.layerId))

  const labourCostedLines: CostedLine[] = labourLines
    .map(l => {
      const trade = labourTrades.find(t => t.id === l.tradeId)
      if (!trade || l.hours <= 0) return null
      const rate = hourlyRate(trade)
      const line: CostedLine = {
        layerId: l.id, name: `${trade.name} — ${l.task || 'Labour'}`, category: 'labour',
        source: 'fixed', wastePct: 0, rawQty: l.hours, purchaseQty: l.hours, unit: 'hr',
        unitCost: rate, cost: +(l.hours * rate).toFixed(2),
      }
      return line
    })
    .filter((l): l is CostedLine => l !== null)

  const costSubtotal = enabledMaterialLines.reduce((s, l) => s + l.cost, 0) + labourCostedLines.reduce((s, l) => s + l.cost, 0)
  const profitAmount = +(costSubtotal * profitPct / 100).toFixed(2)
  const profitLine: CostedLine | null = profitPct > 0 ? {
    layerId: 'profit', name: `Profit (${profitPct}%)`, category: 'other', source: 'fixed',
    wastePct: 0, rawQty: 1, purchaseQty: 1, unit: 'item', unitCost: profitAmount, cost: profitAmount,
  } : null
  const totalCost = costSubtotal + profitAmount

  function updateOpening(id: string, patch: Partial<CavityOpening>) {
    // a bi-fold door starts as a wide opening to the floor under a steel beam (all of it editable after)
    const withBifold: Partial<CavityOpening> = patch.kind === 'bifold' ? { widthMm: 3000, heightMm: 2100, sillHeightMm: 0, lintelType: 'steel-beam', steelSize: DEFAULT_STEEL_BEAM, steelSpec: newWallSteel(), ...patch } : patch
    setOpenings(prev => prev.map(o => o.id === id ? { ...o, ...withBifold } : o))
  }
  function removeOpening(id: string) {
    setOpenings(prev => prev.filter(o => o.id !== id))
  }
  function addOpening() {
    setOpenings(prev => [...prev, { id: newOpeningId(), kind: 'window', widthMm: 1200, heightMm: 1200, offsetMm: 0, sillHeightMm: 900, lintelType: 'steel-cavity' }])
  }

  const g = geometryResult.ok ? geometryResult.geometry : null
  // choices the price and the quote words do not agree with, said to the estimator (the price is not changed)
  const choiceWarnings: string[] = []
  if (g && openings.length > 0 && finishReveals) {
    if (revealDepthMm <= 0) choiceWarnings.push('The reveal depth is 0, so no finish to the reveals is priced, and the quote does not mention one.')
    else if (finishType === 'none') choiceWarnings.push('No finish (bare block) is chosen inside, so no finish to the reveals is priced either.')
  }
  for (const o of openings) {
    if (o.lintelType === 'steel-beam' && o.steelSpec && cleanWallSteel(o.steelSpec).members.length === 0) choiceWarnings.push(`No steel member is set up over the ${(o.widthMm / 1000).toFixed(2)}m ${o.kind === 'bifold' ? 'bi-fold door' : o.kind}: no beam or lintel is priced for it. Add one under "Set up the steel", or choose another lintel.`)
  }

  return (
    <div style={{ border: '2px dashed #b45309', borderRadius: 10, background: '#fffbeb', padding: 14, marginBottom: 20 }}>
      {/* Preview banner */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 4, background: '#b45309', color: '#fff' }}>
          🧪 PREVIEW
        </span>
        <span style={{ fontSize: 12, color: '#b45309', fontWeight: 600 }}>
          Assembly Calculator — sample data and sample rates, nothing here is saved yet
        </span>
        <div style={{ flex: 1 }} />
        {onClose && (
          <button onClick={onClose}
            style={{ background: 'none', border: '1px solid #fde68a', borderRadius: 5, color: '#b45309', fontSize: 12, cursor: 'pointer', padding: '3px 10px' }}>
            Close preview
          </button>
        )}
      </div>

      {/* Card header — mirrors a real sp-card */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <input value={name} onChange={e => setName(e.target.value)}
          style={{ fontWeight: 700, fontSize: 14, color: '#1e293b', flex: 1, border: 'none', outline: 'none', background: 'transparent' }} />
        <LocationInput value={location} onChange={setLocation}
          placeholder="Room / location"
          title="Which room or location this is — becomes the quote's room grouping when saved"
          style={{ fontSize: 12, color: '#b45309', width: 140, padding: '4px 8px', border: '1px solid #fde68a', borderRadius: 5, background: '#fffbeb' }} />
        <label style={{ fontSize: 11, color: '#64748b' }}>Qty</label>
        <NumInput type="number" min={1} value={qty} onChange={e => setQty(Math.max(1, +e.target.value || 1))}
          style={{ width: 48, fontSize: 12, padding: '3px 5px', border: '1px solid #e2e8f0', borderRadius: 4 }} />
        {result.ok && (
          <span style={{ fontFamily: 'monospace', fontSize: 14, fontWeight: 700, color: '#7ab533' }}>
            {fmt(totalCost * qty)}
          </span>
        )}
        {result.ok && (
          <MaterialsListButtons lines={enabledMaterialLines} title={name} location={location} description={description} compact />
        )}
        {onSave && result.ok && (
          <button
            onClick={() => onSave({ name, qty, location, description, lines: [...enabledMaterialLines, ...labourCostedLines, ...(profitLine ? [profitLine] : [])] })}
            title="Replace this sub-phase's cost items with this calculation's costed lines"
            style={{ background: '#16a34a', border: 'none', borderRadius: 6, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', padding: '6px 12px' }}>
            💾 Save &amp; Price
          </button>
        )}
      </div>

      <div style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
          <label style={{ fontSize: 10, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.4 }}>Description (for the quote)</label>
          <button onClick={() => setDescription(buildAutoDescription())}
            title="Regenerate from the current sizing and openings — overwrites any edits below"
            style={{ fontSize: 10, color: '#b45309', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
            ↻ Regenerate
          </button>
        </div>
        <textarea value={description} onChange={e => setDescription(e.target.value)} rows={2}
          style={{ width: '100%', fontSize: 12, color: '#1e293b', padding: '6px 9px', border: '1px solid #e2e8f0', borderRadius: 5, boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit' }} />
      </div>

      {!result.ok || !g ? (
        <div style={{ color: '#c0392b', fontSize: 12, padding: 8 }}>⚠ {result.ok ? 'Could not calculate' : result.error}</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 16 }}>
          <div>
            <MasonryElevationSvg
              input={{
                lengthMm, heightMm, openings,
                blockLengthMm: outerLeaf === 'brick' ? 225 : 450,
                blockHeightMm: outerLeaf === 'brick' ? 75 : 225,
              }}
              onOpeningOffsetChange={(id, offsetMm) => updateOpening(id, { offsetMm })}
            />
            <CavitySectionSvg
              innerMm={innerThicknessMm} cavityMm={cavityWidthMm} insulationMm={g.insulationThicknessMm}
              retainedMm={g.retainedCavityMm} outerMm={g.outerLeafThicknessMm} outerLeaf={outerLeaf}
              insulation={insulation} overallMm={g.overallThicknessMm}
            />
            {g.warnings.length + choiceWarnings.length > 0 && (
              <div style={{ marginTop: 6 }}>
                {[...g.warnings, ...choiceWarnings].map((w, i) => (
                  <div key={i} style={{ fontSize: 11, color: '#c0392b', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 4, padding: '4px 8px', marginBottom: 3 }}>
                    ⚠ {w}
                  </div>
                ))}
              </div>
            )}
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 8, lineHeight: 1.5 }}>
              {(lengthMm / 1000).toFixed(2)}m long × {(heightMm / 1000).toFixed(2)}m high (DPC to wall plate),
              {' '}{openings.length} opening{openings.length !== 1 ? 's' : ''}.
              Net area {g.netAreaM2.toFixed(2)} m² ·{' '}
              {outerLeaf === 'brick' ? `${Math.ceil(g.brickCount)} bricks` : `${Math.ceil(g.outerBlockCount)} outer blocks`} ·{' '}
              {Math.ceil(g.innerBlockCount)} inner blocks · {g.tieCount} ties ({g.tieLengthMm}mm) ·{' '}
              {g.weepCount} weep vents · overall thickness {+g.overallThicknessMm.toFixed(1)}mm.
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <PropRow label="Length (mm)">
              <NumInput type="number" value={lengthMm} onChange={e => setLengthMm(Math.max(1, +e.target.value || 0))} style={propInput} />
            </PropRow>
            <PropRow label="Height — DPC to wall plate (mm)">
              <NumInput type="number" value={heightMm} onChange={e => setHeightMm(Math.max(1, +e.target.value || 0))} style={propInput} />
            </PropRow>
            <PropRow label="Outer leaf">
              <select value={outerLeaf} onChange={e => setOuterLeaf(e.target.value as CavityLeafType)} style={propInput}>
                <option value="brick">Facing brick ({BRICK_OUTER_LEAF_MM}mm)</option>
                <option value="block">Block ({BLOCK_OUTER_LEAF_MM}mm) + external finish</option>
              </select>
            </PropRow>
            {outerLeaf === 'block' && (
              <PropRow label="External finish">
                <select value={externalFinish} onChange={e => setExternalFinish(e.target.value as ExternalFinishType)} style={propInput}>
                  {(Object.entries(EXTERNAL_FINISH_CONFIG) as [ExternalFinishType, ExternalFinishTypeConfig][]).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </PropRow>
            )}
            <PropRow label="Inner leaf">
              <div style={{ display: 'flex', gap: 6 }}>
                <select value={innerType} onChange={e => setInnerType(e.target.value as InnerBlockType)} style={propInput}>
                  {(Object.entries(INNER_BLOCK) as [InnerBlockType, { label: string }][]).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
                <select value={innerThicknessMm} onChange={e => setInnerThicknessMm(+e.target.value)} style={{ ...propInput, width: 84 }}>
                  <option value={100}>100mm</option>
                  <option value={140}>140mm</option>
                </select>
              </div>
            </PropRow>
            <PropRow label="Cavity width (mm)">
              <NumInput type="number" min={50} max={300} step={5} value={cavityWidthMm}
                onChange={e => setCavityWidthMm(Math.max(1, +e.target.value || 0))} style={propInput} />
            </PropRow>
            <PropRow label="Cavity insulation">
              <select value={insulation} onChange={e => setInsulation(e.target.value as CavityInsulationType)} style={propInput}>
                {(Object.keys(INSULATION_LABEL) as CavityInsulationType[]).map(k => (
                  <option key={k} value={k}>{INSULATION_LABEL[k]}</option>
                ))}
              </select>
            </PropRow>
            {insulation === 'pir' && (
              <PropRow label="Board thickness">
                <select value={boardThicknessMm} onChange={e => setBoardThicknessMm(+e.target.value)} style={propInput}>
                  {BOARD_THICKNESSES.map(t => <option key={t} value={t}>{t}mm</option>)}
                </select>
              </PropRow>
            )}
            {insulation === 'wool' && (
              <div style={{ fontSize: 11, color: '#64748b' }}>Full fill: the insulation fills the whole cavity, so it follows the cavity width ({cavityWidthMm}mm).</div>
            )}
            <PropRow label="Internal finish">
              <select value={finishType} onChange={e => setFinishType(e.target.value as FinishType)} style={propInput}>
                {(Object.entries(FINISH_TYPE_CONFIG) as [FinishType, FinishTypeConfig][]).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </PropRow>
            <PropRow label={`Waste % (${wastePct}%)`}>
              <input type="range" min={0} max={25} value={wastePct} onChange={e => setWastePct(+e.target.value)} style={{ width: '100%' }} />
            </PropRow>
            <PropRow label={`Profit % (${profitPct}%)`}>
              <input type="range" min={0} max={50} value={profitPct} onChange={e => setProfitPct(+e.target.value)} style={{ width: '100%' }} />
            </PropRow>

            <OpeningsEditor
              openings={openings} onAdd={addOpening} onUpdate={updateOpening} onRemove={removeOpening} withBifold
              extraRow={o => (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '0 0 8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 9, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.3, width: 34 }}>Lintel</span>
                  <select value={(o as CavityOpening).lintelType}
                    onChange={e => { const lt = e.target.value as LintelType; updateOpening(o.id, lt === 'steel-beam' && !(o as CavityOpening).steelSpec ? { lintelType: lt, steelSpec: newWallSteel(beamLabelOf((o as CavityOpening).steelSize)) } : { lintelType: lt }) }} style={{ ...miniInput, flex: 1, minWidth: 160 }}>
                    {(Object.keys(LINTEL_LABEL) as LintelType[]).map(k => <option key={k} value={k}>{LINTEL_LABEL[k]}</option>)}
                  </select>
                  {(o as CavityOpening).lintelType === 'steel-beam' && (() => {
                    const co = o as CavityOpening
                    if (co.steelSpec) {
                      // the steel opens in its own pop-up window, so a wall with several doors and windows stays short: a one-line summary here, the full options there
                      const sum = wallSteel.ok ? wallSteel.value.byOpening[co.id] : undefined
                      const cost = wallSteel.ok ? +wallSteel.value.lines.filter(l => l.id.endsWith('|' + co.id) || l.id.includes('|' + co.id + '~')).reduce((t, l) => t + l.unitCost * l.qty, 0).toFixed(2) : undefined
                      const kindWord = co.kind === 'bifold' ? 'Bi-fold' : co.kind === 'door' ? 'Door' : co.kind === 'window' ? 'Window' : 'Opening'
                      return (
                        <>
                          <div style={{ flexBasis: '100%', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6, padding: '6px 8px' }}>
                            <span style={{ fontSize: 11, color: '#334155', flex: '1 1 220px', lineHeight: 1.4 }}>
                              <b>Steel:</b> {sum?.words || 'none set up yet'}{sum?.steelKg ? ` · ${sum.steelKg}kg` : ''}{cost ? ` · £${cost.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''}
                            </span>
                            <button type="button" data-open-wall-steel onClick={() => setSteelOpenId(co.id)} style={{ ...miniInput, width: 'auto', cursor: 'pointer', padding: '4px 12px', background: '#eff6ff', borderColor: '#bfdbfe' }}>Set up the steel…</button>
                          </div>
                          {steelOpenId === co.id && (
                            <WallSteelModal title={`Steel over the ${kindWord.toLowerCase()} (${(co.widthMm / 1000).toFixed(2)} × ${(co.heightMm / 1000).toFixed(2)}m)`} subtitle="Beams, columns, box section posts and timber, priced the way the Steel Beams, Columns & Posts calculator prices them." cost={cost} onClose={() => setSteelOpenId(null)}>
                              <WallSteelFields steel={cleanWallSteel(co.steelSpec)} onChange={st => updateOpening(o.id, { steelSpec: st })} widthMm={co.widthMm} heightMm={co.heightMm} wallMm={g?.overallThicknessMm ?? 300} summary={sum ? { beamLabel: sum.beamLabel, steelKg: sum.steelKg } : undefined} />
                            </WallSteelModal>
                          )}
                        </>
                      )
                    }
                    // a beam saved before: the short list, with a way to move it to the steel calculators' options
                    return (
                      <>
                        <select value={beamLabelOf(co.steelSize)} title="The steel section the designer has specified (this only prices it). The same sections and the same price per kg as the Structural Openings and Steel Beams calculators."
                          onChange={e => updateOpening(o.id, { steelSize: e.target.value })} style={{ ...miniInput, width: 190 }}>
                          {BEAM_CHOICES.map(b => <option key={b.label} value={b.label}>{b.label} ({b.kgPerM} kg/m)</option>)}
                        </select>
                        <button type="button" onClick={() => updateOpening(o.id, { steelSpec: newWallSteel(beamLabelOf(co.steelSize)) })} title="Set the steel up like the steel calculators: one beam or a pair, a welded plate, connections, posts, who supplies it. It is then priced by the Structural Openings engine."
                          style={{ ...miniInput, width: 'auto', cursor: 'pointer', padding: '3px 8px', background: '#eff6ff', borderColor: '#bfdbfe' }}>Use the steel calculator&apos;s options</button>
                      </>
                    )
                  })()}
                </div>
              )}
            />
            {wallSteel.ok && wallSteel.value.totalSteelKg > 0 && (
              <div style={{ fontSize: 11, color: '#334155', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6, padding: '6px 8px', marginTop: 6, lineHeight: 1.5 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                  <input type="checkbox" checked={steelStock.on} onChange={e => setSteelStock(p => ({ ...p, on: e.target.checked }))} style={{ width: 'auto' }} />
                  Buy the steel in stock lengths (cuts of the same section share bars across these openings, and the offcut is paid for)
                </label>
                {steelStock.on && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 4 }}>
                    <span style={{ fontSize: 10, color: '#94a3b8' }}>BAR LENGTHS (MM)</span>
                    <input value={steelStock.bars} onChange={e => setSteelStock(p => ({ ...p, bars: e.target.value }))} style={{ ...miniInput, width: 150 }} />
                    <span style={{ fontSize: 10, color: '#94a3b8' }}>OFFCUT CHARGED (%)</span>
                    <input type="number" min={0} max={100} value={steelStock.offcutPct} onChange={e => setSteelStock(p => ({ ...p, offcutPct: Math.min(100, Math.max(0, +e.target.value || 0)) }))} style={{ ...miniInput, width: 60 }} />
                  </div>
                )}
                {steelStock.on && wallSteel.value.cutting.map(g => (
                  <div key={g.section} style={{ marginTop: 4 }}>
                    <b>{g.section}</b>: {g.bars.length === 0 ? 'nothing to order from stock' : `${g.bars.length} bar${g.bars.length === 1 ? '' : 's'} (${g.bars.map(b => (b.lengthMm / 1000).toFixed(2) + 'm').join(', ')}), ${(g.cutMm / 1000).toFixed(2)}m cut, ${(g.offcutMm / 1000).toFixed(2)}m left over${g.offcutCost > 0 ? `, £${g.offcutCost.toFixed(2)} charged` : ''}`}
                    {g.tooLong.length > 0 && <span style={{ color: '#b45309' }}> {g.tooLong.map(c => (c / 1000).toFixed(2) + 'm').join(', ')} is longer than the longest bar: priced by cut length (needs a splice).</span>}
                  </div>
                ))}
              </div>
            )}
            {!wallSteel.ok && <div style={{ fontSize: 11, color: '#b91c1c', marginTop: 6 }}>The steel over an opening could not be priced: {wallSteel.error}</div>}
            {wallSteel.ok && wallSteel.value.totalSteelKg > 0 && (() => {
              const h = wallSteel.value.hours
              const bits = [h.bricklayer > 0 && `${h.bricklayer}h of bricklayer`, h.labourer > 0 && `${h.labourer}h of labourer`, h.carpenter > 0 && `${h.carpenter}h of carpenter`].filter(Boolean) as string[]
              return (
                <div style={{ fontSize: 11, color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 6, padding: '6px 8px', marginTop: 6, lineHeight: 1.5 }}>
                  {bits.length > 0 && <div>The steel also needs about {bits.join(', ')} (setting the beams and padstones, and any pads or casing). The wall&apos;s labour below does not include it: add it under Labour.</div>}
                  {wallSteel.value.warnings.map((w, i) => <div key={i}>• {w}</div>)}
                </div>
              )
            })()}
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#334155', cursor: 'pointer', marginTop: 8 }}>
              <input type="checkbox" checked={finishReveals} onChange={e => setFinishReveals(e.target.checked)} style={{ width: 'auto' }} />
              Finish the inside reveals (board or plaster returns, and beads)
            </label>
            {finishReveals && openings.length > 0 && (
              <PropRow label="Reveal depth, inside face to the frame (mm)">
                <NumInput type="number" min={0} value={revealDepthMm} onChange={e => setRevealDepthMm(Math.max(0, +e.target.value || 0))} style={propInput} />
              </PropRow>
            )}
            {g && openings.length > 0 && (
              <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 4, lineHeight: 1.4 }}>
                Cavity closers are counted down both reveals of every opening ({g.closerLm.toFixed(1)}m).{finishReveals && finishType !== 'none' ? ` The reveals are ${g.revealLm.toFixed(1)}m round the openings, ${g.revealAreaM2.toFixed(2)} m² of returns.` : ''}
                {g.steelBeams.length > 0 ? ` ${g.steelBeams.length} steel beam${g.steelBeams.length > 1 ? 's' : ''}: the section is for the designer to specify.` : ''}
              </div>
            )}
          </div>

          <LabourSection labourLines={labourLines} labourTrades={labourTrades}
            onAdd={addLabourLine} onUpdate={updateLabourLine} onRemove={removeLabourLine} />

          <MiscMaterialsSection miscMaterialLines={miscMaterialLines}
            onAdd={addMiscMaterialLine} onUpdate={updateMiscMaterialLine} onRemove={removeMiscMaterialLine} />

          <div style={{ gridColumn: '1 / -1', marginTop: 4 }}>
            <BreakdownTable lines={materialLines} onRateChange={handleBreakdownRateChange} disabledLayerIds={disabledLayerIds} onToggleLayer={toggleLayer}
              layerSides={{}} onSidesChange={() => {}} sidesEligibleLayerIds={noSidesLayers} />
            {profitPct > 0 && (
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 6, textAlign: 'right' }}>
                Cost: £{costSubtotal.toFixed(2)} + {profitPct}% profit (£{profitAmount.toFixed(2)}) ={' '}
                <strong style={{ color: '#7ab533' }}>£{totalCost.toFixed(2)}</strong>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Cross-section — a slice through the wall from the inside finish to the outer leaf, so the
// effect of the leaf choices, cavity width and insulation is visible at a glance. Visual only:
// none of it feeds the quantities in the breakdown.
function CavitySectionSvg({ innerMm, cavityMm, insulationMm, retainedMm, outerMm, outerLeaf, insulation, overallMm }: {
  innerMm: number
  cavityMm: number
  insulationMm: number
  retainedMm: number
  outerMm: number
  outerLeaf: CavityLeafType
  insulation: CavityInsulationType
  overallMm: number
}) {
  const FINISH_MM = 15
  const K = 1.35, x0 = 30, y0 = 26, h = 62
  const segs: { key: string; mm: number; fill: string; stroke: string; dash?: boolean; label: string }[] = [
    { key: 'finish', mm: FINISH_MM, fill: '#fef3c7', stroke: '#d6a86a', label: '' },
    { key: 'inner', mm: innerMm, fill: '#d1d5db', stroke: '#94a3b8', label: `${innerMm}` },
    ...(insulationMm > 0 ? [{ key: 'ins', mm: insulationMm, fill: '#99f6e4', stroke: '#2dd4bf', label: `${+insulationMm.toFixed(0)}` }] : []),
    ...(retainedMm > 0 ? [{ key: 'gap', mm: retainedMm, fill: 'none', stroke: '#94a3b8', dash: true, label: `${+retainedMm.toFixed(0)}` }] : []),
    { key: 'outer', mm: outerMm, fill: outerLeaf === 'brick' ? '#f0997b' : '#d1d5db', stroke: outerLeaf === 'brick' ? '#d85a30' : '#94a3b8', label: `${+outerMm.toFixed(1)}` },
  ]
  let x = x0
  const rects = segs.map(s => {
    const w = s.mm * K
    const r = { ...s, x, w }
    x += w
    return r
  })
  const tieX1 = x0 + (FINISH_MM + innerMm) * K - 10
  const tieX2 = x0 + (FINISH_MM + innerMm + cavityMm) * K + 14
  return (
    <div style={{ marginTop: 8 }}>
      <svg viewBox="0 0 640 138" style={{ width: '100%', height: 116, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6 }}>
        <text x={x0} y={16} fontSize={9} fill="#94a3b8">Inside</text>
        <text x={x} y={16} fontSize={9} fill="#94a3b8" textAnchor="end">Outside</text>
        {rects.map(r => (
          <g key={r.key}>
            <rect x={r.x} y={y0} width={r.w} height={h} fill={r.fill} stroke={r.stroke} strokeWidth={1} strokeDasharray={r.dash ? '4 3' : undefined} />
            {r.w >= 26 && r.label && (
              <text x={r.x + r.w / 2} y={y0 + h / 2 + 4} fontSize={10} fill="#475569" textAnchor="middle">{r.label}</text>
            )}
          </g>
        ))}
        <line x1={tieX1} y1={y0 + h * 0.3} x2={tieX2} y2={y0 + h * 0.3} stroke="#475569" strokeWidth={1.6} />
        <line x1={tieX1} y1={y0 + h * 0.75} x2={tieX2} y2={y0 + h * 0.75} stroke="#475569" strokeWidth={1.6} />
        <text x={(tieX1 + tieX2) / 2} y={y0 - 5} fontSize={9} fill="#64748b" textAnchor="middle">wall ties</text>
        <HDim x1={x0} x2={x} y={y0 + h + 22} label={`${+overallMm.toFixed(1)}mm overall + 15mm inside finish`} />
        <g transform={`translate(${x0}, 128)`} fontSize={8} fill="#64748b">
          <rect x={0} y={-6} width={8} height={8} fill="#d1d5db" stroke="#94a3b8" />
          <text x={12} y={1}>Block</text>
          {outerLeaf === 'brick' && <><rect x={50} y={-6} width={8} height={8} fill="#f0997b" stroke="#d85a30" /><text x={62} y={1}>Facing brick</text></>}
          {insulation !== 'none' && <><rect x={120} y={-6} width={8} height={8} fill="#99f6e4" stroke="#2dd4bf" /><text x={132} y={1}>{insulation === 'pir' ? 'Rigid board' : 'Mineral wool'}</text></>}
          {retainedMm > 0 && <><rect x={200} y={-6} width={8} height={8} fill="none" stroke="#94a3b8" strokeDasharray="2 2" /><text x={212} y={1}>Clear cavity</text></>}
        </g>
      </svg>
    </div>
  )
}
