// Suggested labour for a flat roof: which trades the roof as chosen needs, and roughly how many hours each.
// A flat roof is several trades' work — the carpenter (joists, deck, trimmers, kerbs), the roofer
// (insulation, covering, trims), the bricklayer (a parapet), the plasterer (a rendered parapet), the
// plumber or gutter fitter (gutters and downpipes), a labourer, and — if it's fitted under this roof —
// whoever fits the rooflights. Each suggestion is a quantity from the roof times a rate of hours per unit,
// shown with its working so it can be judged and changed.
//
// The hours-per-unit rates are ROUGH ESTIMATES for a small, easily reached roof — a starting point for the
// estimator, not a measured productivity. The suggestions are editable hours in the calculator's labour
// section. Pure, so it can be tested.

import type { RoofOpeningKind } from './assembly-calc'

export type LabourTradeKind = 'carpenter' | 'roofer' | 'bricklayer' | 'renderer' | 'plumber' | 'labourer' | 'fitter' | 'painter' | 'tiler' | 'floorer'

export const LABOUR_TRADE_LABEL: Record<LabourTradeKind, string> = {
  carpenter:  'Carpenter',
  roofer:     'Roofer',
  bricklayer: 'Bricklayer',
  renderer:   'Plasterer / renderer',
  plumber:    'Plumber / gutter fitter',
  labourer:   'Labourer',
  fitter:     'Window and door fitter',
  painter:    'Painter and decorator',
  tiler:      'Tiler',
  floorer:    'Flooring fitter',
}

/** Hours per unit — rough estimates, one operative. */
export const LABOUR_RATES = {
  carpenter: { joist: 0.4, posiJoist: 0.3, ledgerLm: 0.3, wallPlateLm: 0.15, strutPair: 0.1, firringLm: 0.12, deckM2: 0.3, trimmerLm: 0.25, kerbLm: 0.5, fasciaLm: 0.4, soffitLm: 0.3, bargeLm: 0.35, cornerNr: 0.2, endCapNr: 0.1, rafter: 0.45, hangerNr: 0.1, strapNr: 0.1, ridgeLm: 0.3, ceilingJoist: 0.35, hipRafter: 0.6, jackRafter: 0.35 },
  roofer: {
    insulationM2: 0.2, vclOnlyM2: 0.06, coveringM2: { grp: 0.55, epdm: 0.4, tpo: 0.45, 'concrete-tile': 0.5, 'clay-tile': 0.7, 'natural-slate': 0.8, 'fibre-cement-slate': 0.6 } as Record<string, number>,
    trimLm: 0.3, cornerNr: 0.2, leadLm: 0.5, outletNr: 0.75, overflowNr: 0.5,
    membraneM2: 0.15, battenLm: 0.08, ridgeLm: 0.35, hipLm: 0.4, vergeLm: 0.3, abutmentLm: 0.4, eavesLm: 0.15, chaseLm: 0.3, soakerNr: 0.05,
  },
  bricklayer: { cavityM2: 1.4, solidM2: 1.0, solidBrickM2: 1.8, copingLm: 0.35, trayLm: 0.15, outletOpeningNr: 0.5, dpcLm: 0.05, beamNr: 0.35, beamBlockNr: 0.025, beamGroutM2: 0.03 },
  groundworker: { trimLm: 0.25, concreteM3: 1.5, backfillM3: 0.5, cavityFillM3: 1.0, raftTrimM2: 0.06, raftHardcoreM2: 0.12, raftBlindM2: 0.10, raftInsulationM2: 0.08, raftMeshM2PerLayer: 0.12, raftFormworkLm: 0.3, raftFinishM2: 0.12, padPitNr: 0.4, padBlindNr: 0.3, padFormworkM2: 0.8, padRebarKg: 0.025, beamBlindLm: 0.15, beamFormworkM2: 0.35, beamCageLm: 0.2, pileCutNr: 0.5, underpinDigM3: 10, underpinShutterM2: 1.0, underpinPinNr: 2.0, underpinPourM3: 2.5, underpinPackNr: 1.0, underpinSteelKg: 0.025, slabTrimM2: 0.06, slabHardcoreM2: 0.12, slabBlindM2: 0.05, slabDpmM2: 0.04, slabInsulationM2: 0.08, slabMeshM2PerLayer: 0.1, slabEdgeLm: 0.03, slabFinishM2: 0.12, drainLayLm: 0.35, drainHandDigM3: 2.5, drainGravelM3: 0.8, drainSoftM2: 0.05, drainPavingM2: 0.5, drainTarmacM2: 0.3, drainConcreteM2: 0.4, drainShallowIc: 1.5, drainDeepIc: 3, drainManhole: 8, drainRoddingEye: 0.5, soakCrateM3: 3, soakStoneM3: 1.2, soakRing: 2.5, soakWrapM2: 0.05, soakSilt: 1, channelLm: 0.5, gullyNr: 1.2, dpConnNr: 0.8, buttNr: 0.5, servMeterBox: 1.5 },
  renderer: { renderM2: 0.6 },
  plumber: { gutterLm: 0.3, fittingNr: 0.15, downpipeLm: 0.35, shoeNr: 0.15, hopperNr: 0.5, offsetNr: 0.3 },
  labourer: { carryM2: 0.15, bricklayerShare: 0.5, screedPrepM2: 0.05, overlayPrepM2: 0.08, overlayPrimeM2: 0.02, overlayPourM2: 0.06, overlayEdgeLm: 0.02, screedInsulationM2: 0.1, screedDpmM2: 0.04, screedEdgeLm: 0.02, screedMeshM2: 0.08 },
  fitter: { lantern: 4, 'roof-window': 3, dome: 2, hatch: 1.5 } as Record<RoofOpeningKind, number>,
} as const

export interface FlatRoofLabourInput {
  buildUp: 'warm' | 'cold'
  /** False for an uninsulated roof (a garage): no insulation to lay. True when not given. */
  insulated?: boolean
  /** insulated, but at no thickness: only the vapour control layer is laid */
  vclOnly?: boolean
  /** The insulation is laid with the structure (a garage roof priced as its structure), so its hours belong to the structure's trades, not the covering's. */
  insulationWithStructure?: boolean
  covering: 'epdm' | 'grp' | 'tpo'
  joistSystem: 'c24' | 'c16' | 'posi'
  netAreaM2: number
  membraneAreaM2: number
  joistCount: number
  ledgerLm: number
  wallPlateLm: number
  strutCount: number
  firringLm: number
  /** Trimmers and headers round the openings, and the rooflight kerbs. */
  trimmerLm: number
  kerbLm: number
  openings: { kind: RoofOpeningKind }[]
  fasciaLm: number
  /** Trims for the covering: metres of edge and detail trim, numbers of preformed corners, metres of lead flashing. */
  coveringTrimLm: number
  coveringCorners: number
  leadLm: number
  parapet?: { lm: number; masonryAreaM2: number; type: 'cavity-brick-block' | 'solid-block'; renderAreaM2: number; rainwaterOutlets: number; overflowOutlets: number }
  drainage: { gutterLm: number; gutterFittings: number; downpipeLm: number; shoes: number; hoppers: number; offsets: number }
}

/** Which part of a roof the suggestion is for, when the roof is priced in parts: the structure (carpenter), the covering
 * (roofer and labourer), the gutters (plumber and fascia), the parapet (bricklayer, renderer). 'complete' is all of it. */
export type LabourScope = 'complete' | 'structure' | 'covering' | 'gutters' | 'parapet'

const SCOPE_OF_KEY: Record<string, Exclude<LabourScope, 'complete'>> = {
  'carp-joists': 'structure', 'carp-deck': 'structure', 'carp-openings': 'structure', 'fit-rooflights': 'structure',
  'roof-insulation': 'covering', 'roof-covering': 'covering', 'roof-trims': 'covering', 'lab-general': 'covering',
  'plumb-drainage': 'gutters', 'carp-fascia': 'gutters',
  'brick-parapet': 'parapet', 'render-parapet': 'parapet',
}

export interface LabourSuggestion {
  /** Stable, so an edited line can be told from a fresh suggestion. */
  key: string
  trade: LabourTradeKind
  task: string
  hours: number
  /** The working, e.g. "14 joists × 0.4h + 5.0 lm ledger × 0.3h". */
  basis: string
  /** A line only suggested when asked for (the rooflight fitter — often priced with the rooflights instead). */
  optional?: boolean
}

const hoursOf = (h: number) => (h <= 0 ? 0 : Math.max(0.5, Math.round(h * 2) / 2))
const n1 = (x: number) => (Math.round(x * 10) / 10).toString()

interface Part { qty: number; unit: string; what: string; rate: number }
/** One suggestion from its parts: only the parts with something in them, summed and rounded to the half hour. */
function line(key: string, trade: LabourTradeKind, task: string, parts: Part[], optional = false): LabourSuggestion | null {
  const used = parts.filter(p => p.qty > 0)
  if (used.length === 0) return null
  const total = used.reduce((s, p) => s + p.qty * p.rate, 0)
  const hours = hoursOf(total)
  if (hours === 0) return null
  return {
    key, trade, task, hours, optional: optional || undefined,
    basis: used.map(p => `${n1(p.qty)} ${p.unit}${p.what ? ` ${p.what}` : ''} × ${p.rate}h`).join(' + '),
  }
}

const COVERING_TASK = { grp: 'Lay the GRP covering (Cure It)', epdm: 'Lay the EPDM covering', tpo: 'Lay the TPO covering' } as const

export function suggestFlatRoofLabour(i: FlatRoofLabourInput, scope: LabourScope = 'complete'): LabourSuggestion[] {
  const c = LABOUR_RATES.carpenter, r = LABOUR_RATES.roofer, b = LABOUR_RATES.bricklayer, p = LABOUR_RATES.plumber
  const out: (LabourSuggestion | null)[] = []

  // Carpenter
  out.push(line('carp-joists', 'carpenter', 'Fix the ledger or wall plates, hang the joists and strut them', [
    { qty: i.joistCount, unit: 'joists', what: '', rate: i.joistSystem === 'posi' ? c.posiJoist : c.joist },
    { qty: i.ledgerLm, unit: 'lm', what: 'ledger', rate: c.ledgerLm },
    { qty: i.wallPlateLm, unit: 'lm', what: 'wall plate', rate: c.wallPlateLm },
    { qty: i.joistSystem === 'posi' ? 0 : i.strutCount, unit: 'strutting pairs', what: '', rate: c.strutPair },
  ]))
  out.push(line('carp-deck', 'carpenter', 'Lay the firrings and the deck', [
    { qty: i.firringLm, unit: 'lm', what: 'firrings', rate: c.firringLm },
    { qty: i.netAreaM2, unit: 'm²', what: 'deck', rate: c.deckM2 },
  ]))
  out.push(line('carp-openings', 'carpenter', 'Trim the rooflight openings and build the kerbs', [
    { qty: i.trimmerLm, unit: 'lm', what: 'trimmers and headers', rate: c.trimmerLm },
    { qty: i.kerbLm, unit: 'lm', what: 'kerb', rate: c.kerbLm },
  ]))
  out.push(line('carp-fascia', 'carpenter', 'Fix the fascia board', [{ qty: i.fasciaLm, unit: 'lm', what: 'fascia', rate: c.fasciaLm }]))

  // Roofer
  // (an insulated roof given no thickness has only the vapour control layer to lay)
  if (i.insulated !== false) out.push(line('roof-insulation', 'roofer', i.vclOnly ? 'Lay the vapour control layer' : i.buildUp === 'warm' ? 'Lay the vapour control layer and the insulation' : 'Fit the insulation and vapour control layer',
    [{ qty: i.netAreaM2, unit: 'm²', what: '', rate: i.vclOnly ? r.vclOnlyM2 : r.insulationM2 }]))
  out.push(line('roof-covering', 'roofer', COVERING_TASK[i.covering],
    [{ qty: i.membraneAreaM2, unit: 'm²', what: 'covering, upstands and kerbs', rate: r.coveringM2[i.covering] }]))
  const outlets = i.parapet ? i.parapet.rainwaterOutlets : 0
  const overflows = i.parapet ? i.parapet.overflowOutlets : 0
  out.push(line('roof-trims', 'roofer', 'Fit the edge trims, corners and flashings, and dress the outlets', [
    { qty: i.coveringTrimLm, unit: 'lm', what: 'trim', rate: r.trimLm },
    { qty: i.coveringCorners, unit: 'corners', what: '', rate: r.cornerNr },
    { qty: i.leadLm, unit: 'lm', what: 'lead flashing', rate: r.leadLm },
    { qty: outlets, unit: 'rainwater outlets', what: '', rate: r.outletNr },
    { qty: overflows, unit: 'overflow outlets', what: '', rate: r.overflowNr },
  ]))

  // Bricklayer, a labourer for them, and the renderer
  let bricklayerHours = 0
  if (i.parapet && i.parapet.lm > 0) {
    const pp = i.parapet
    const bl = line('brick-parapet', 'bricklayer', 'Build the parapet wall, the tray and the coping', [
      { qty: pp.masonryAreaM2, unit: 'm²', what: pp.type === 'cavity-brick-block' ? 'cavity wall' : 'solid block wall', rate: pp.type === 'cavity-brick-block' ? b.cavityM2 : b.solidM2 },
      { qty: pp.lm, unit: 'lm', what: 'coping', rate: b.copingLm },
      { qty: pp.lm, unit: 'lm', what: 'DPC and tray', rate: b.trayLm },
      { qty: pp.rainwaterOutlets + pp.overflowOutlets, unit: 'outlet openings', what: '', rate: b.outletOpeningNr },
    ])
    out.push(bl)
    bricklayerHours = bl?.hours ?? 0
    if (pp.type === 'solid-block') out.push(line('render-parapet', 'renderer', 'Render the parapet', [{ qty: pp.renderAreaM2, unit: 'm²', what: 'render', rate: LABOUR_RATES.renderer.renderM2 }]))
  }

  // Plumber or gutter fitter
  const d = i.drainage
  out.push(line('plumb-drainage', 'plumber', 'Fit the gutters, downpipes and hopper heads', [
    { qty: d.gutterLm, unit: 'lm', what: 'gutter', rate: p.gutterLm },
    { qty: d.gutterFittings, unit: 'gutter fittings', what: '', rate: p.fittingNr },
    { qty: d.downpipeLm, unit: 'lm', what: 'downpipe', rate: p.downpipeLm },
    { qty: d.shoes, unit: 'shoes', what: '', rate: p.shoeNr },
    { qty: d.hoppers, unit: 'hopper heads', what: '', rate: p.hopperNr },
    { qty: d.offsets, unit: 'offsets', what: '', rate: p.offsetNr },
  ]))

  // Labourer: carrying to the roof, and serving the bricklayer
  out.push(line('lab-general', 'labourer', 'Carry materials to the roof, mix and clear up', [
    { qty: i.netAreaM2, unit: 'm²', what: 'roof', rate: LABOUR_RATES.labourer.carryM2 },
    { qty: bricklayerHours, unit: 'h', what: 'bricklayer', rate: LABOUR_RATES.labourer.bricklayerShare },
  ]))

  // Fitting the rooflights — only if it's done under this roof
  const f = LABOUR_RATES.fitter
  const kinds = (['lantern', 'roof-window', 'dome', 'hatch'] as RoofOpeningKind[])
  out.push(line('fit-rooflights', 'fitter', 'Fit the rooflights (supplied separately)',
    kinds.map(k => ({ qty: i.openings.filter(o => o.kind === k).length, unit: k === 'roof-window' ? 'roof windows' : `${k}s`, what: '', rate: f[k] })), true))

  // (the insulation of a garage roof priced as its structure is the structure's, not the covering's)
  const scopeOf = (key: string) => (key === 'roof-insulation' && i.insulationWithStructure ? 'structure' : SCOPE_OF_KEY[key])
  return out.filter((x): x is LabourSuggestion => x !== null && (scope === 'complete' || scopeOf(x.key) === scope))
}

// ── Matching a trade to Back Office's own list ─────────────────────────────────

// A kind of work can list several patterns, most specific first: the first pattern that matches any trade in Back Office wins, so a "Window & Door Fitter" is found before a "Kitchen Fitter" or a "Gutter Fitter"
// whatever order the trades are listed in (a plain /fitter/ used to take whichever fitter came first).
const TRADE_PATTERN: Record<LabourTradeKind, RegExp | RegExp[]> = {
  carpenter:  /carpent|joiner/i,
  roofer:     /roof/i,
  bricklayer: /brick|mason|block ?lay/i,
  renderer:   /plaster|render/i,
  plumber:    /plumb|gutter|drain/i,
  labourer:   /labourer|general operative|site labour|^labour/i,
  fitter:     [/(window|door).*(window|door|fitter)|glaz/i, /window|rooflight/i, /^(?!.*(kitchen|gutter|bathroom)).*fitter/i],
  painter:    /paint|decorat/i,
  tiler:      /tiler|tiling|\btile/i,
  // a flooring fitter, else a carpenter or joiner (who lays most wood floors)
  floorer:    [/floor/i, /carpent|joiner/i],
}

/** The Back Office trade that suits a kind of work, judged by its name; undefined when none does. */
export function matchTrade<T extends { id: string; name: string }>(kind: LabourTradeKind, trades: T[]): T | undefined {
  const p = TRADE_PATTERN[kind]
  for (const re of Array.isArray(p) ? p : [p]) { const hit = trades.find(t => re.test(t.name)); if (hit) return hit }
  return undefined
}

export interface SuggestedLabourLine { id: string; tradeId: string; task: string; hours: number }

/** The suggestions as labour lines for the calculator: each with the matched trade, or — when Back Office has no
 * such trade — no trade and the trade's name in front of the task, so it's clear who it is for. */
export function toLabourLines(
  suggestions: LabourSuggestion[], trades: { id: string; name: string }[], includeOptional: boolean,
): { lines: SuggestedLabourLine[]; unmatched: LabourTradeKind[] } {
  const lines: SuggestedLabourLine[] = []
  const unmatched: LabourTradeKind[] = []
  for (const s of suggestions) {
    if (s.optional && !includeOptional) continue
    const trade = matchTrade(s.trade, trades)
    if (!trade && !unmatched.includes(s.trade)) unmatched.push(s.trade)
    lines.push({ id: `suggested-${s.key}`, tradeId: trade?.id ?? '', task: trade ? s.task : `${LABOUR_TRADE_LABEL[s.trade]} — ${s.task}`, hours: s.hours })
  }
  return { lines, unmatched }
}

/** The labour for a parapet wall priced on its own (External Walls → Parapet wall): the bricklayer, a labourer serving
 * them, and a renderer if it's rendered. */
export function suggestParapetLabour(p: {
  lm: number; masonryAreaM2: number; build: 'cavity-brick-block' | 'solid-block' | 'solid-brick'; renderAreaM2: number; outletOpenings: number
}): LabourSuggestion[] {
  const b = LABOUR_RATES.bricklayer
  const rate = p.build === 'cavity-brick-block' ? b.cavityM2 : p.build === 'solid-block' ? b.solidM2 : b.solidBrickM2
  const what = p.build === 'cavity-brick-block' ? 'cavity wall' : p.build === 'solid-block' ? 'solid block wall' : 'solid brick wall'
  const brick = line('brick-parapet', 'bricklayer', 'Build the parapet wall, the tray and the coping', [
    { qty: p.masonryAreaM2, unit: 'm²', what, rate },
    { qty: p.lm, unit: 'lm', what: 'coping', rate: b.copingLm },
    { qty: p.lm, unit: 'lm', what: 'DPC and tray', rate: b.trayLm },
    { qty: p.outletOpenings, unit: 'outlet openings', what: '', rate: b.outletOpeningNr },
  ])
  const out: (LabourSuggestion | null)[] = [brick]
  out.push(line('lab-parapet', 'labourer', 'Mix and carry for the bricklayer', [{ qty: brick?.hours ?? 0, unit: 'h', what: 'bricklayer', rate: LABOUR_RATES.labourer.bricklayerShare }]))
  if (p.build === 'solid-block') out.push(line('render-parapet', 'renderer', 'Render the parapet', [{ qty: p.renderAreaM2, unit: 'm²', what: 'render', rate: LABOUR_RATES.renderer.renderM2 }]))
  return out.filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for a strip foundation (Foundations → Strip Foundation): a labourer to trim the trench, place and level the concrete and backfill
 * it, the bricklayer for the blockwork up to DPC (with the DPC), and a labourer serving the bricklayer. The digging itself is the machine and its
 * operator, priced as plant in the calculator, so it is not in these hours. */
export function suggestStripFoundationLabour(g: {
  lm: number; concreteM3: number; backfillM3: number; masonryAreaM2: number; wall: 'solid-flat' | 'cavity-filled' | 'single-skin'; cavityFillM3: number
}): LabourSuggestion[] {
  const w = LABOUR_RATES.groundworker
  const b = LABOUR_RATES.bricklayer
  const ground = line('found-ground', 'labourer', 'Trim the trench, set the depth pegs, place and level the concrete, backfill and compact', [
    { qty: g.lm, unit: 'lm', what: 'trench trimmed and pegged', rate: w.trimLm },
    { qty: g.concreteM3, unit: 'm³', what: 'concrete placed and levelled', rate: w.concreteM3 },
    { qty: g.cavityFillM3, unit: 'm³', what: 'cavity fill', rate: w.cavityFillM3 },
    { qty: g.backfillM3, unit: 'm³', what: 'backfill compacted', rate: w.backfillM3 },
  ])
  const brick = line('found-brick', 'bricklayer', 'Build the foundation blockwork up to DPC and lay the DPC', [
    { qty: g.masonryAreaM2, unit: 'm²', what: g.wall === 'solid-flat' ? 'solid blockwork' : g.wall === 'single-skin' ? 'single skin blockwork' : 'cavity blockwork', rate: g.wall === 'cavity-filled' ? b.cavityM2 : b.solidM2 },
    { qty: g.lm, unit: 'lm', what: 'DPC', rate: b.dpcLm },
  ])
  const out: (LabourSuggestion | null)[] = [ground, brick]
  out.push(line('lab-found', 'labourer', 'Mix and carry for the bricklayer', [{ qty: brick?.hours ?? 0, unit: 'h', what: 'bricklayer', rate: LABOUR_RATES.labourer.bricklayerShare }]))
  return out.filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for a raft foundation (Foundations → Raft Foundation): a labour gang to trim the formation, spread and compact the hardcore, blind it and lay the
 * membrane (and any insulation), fix the mesh, form the edges, pour and level the concrete and power-float it. The digging is the machine and its operator,
 * priced as plant in the calculator, so it is not in these hours. */
export function suggestRaftFoundationLabour(g: {
  areaM2: number; perimeterLm: number; concreteM3: number; meshLayers: number; underSlabInsulation: boolean
}): LabourSuggestion[] {
  const w = LABOUR_RATES.groundworker
  const prep = line('raft-prep', 'labourer', 'Trim the formation, spread and compact the hardcore, blind it and lay the membrane', [
    { qty: g.areaM2, unit: 'm²', what: 'formation trimmed', rate: w.raftTrimM2 },
    { qty: g.areaM2, unit: 'm²', what: 'hardcore spread and compacted', rate: w.raftHardcoreM2 },
    { qty: g.areaM2, unit: 'm²', what: 'blinding and membrane', rate: w.raftBlindM2 },
    { qty: g.underSlabInsulation ? g.areaM2 : 0, unit: 'm²', what: 'insulation laid', rate: w.raftInsulationM2 },
  ])
  const steel = line('raft-steel', 'labourer', 'Form the edges and fix the mesh on chairs', [
    { qty: g.perimeterLm, unit: 'lm', what: 'edge formwork', rate: w.raftFormworkLm },
    { qty: g.areaM2 * g.meshLayers, unit: 'm² of mesh', what: 'fixed', rate: w.raftMeshM2PerLayer },
  ])
  const pour = line('raft-pour', 'labourer', 'Place and level the concrete and power-float the slab', [
    { qty: g.concreteM3, unit: 'm³', what: 'concrete placed and levelled', rate: w.concreteM3 },
    { qty: g.areaM2, unit: 'm²', what: 'power-floated', rate: w.raftFinishM2 },
  ])
  return [prep, steel, pour].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for pad foundations (Foundations → Pad Foundations): a labourer to trim each pit and lay its blinding, make and strike the formwork, fix the
 * steel, place and level the concrete and backfill. The digging is the machine and its operator, priced as plant in the calculator. */
export function suggestPadFoundationLabour(g: {
  padCount: number; concreteM3: number; formworkM2: number; rebarKg: number; backfillM3: number
}): LabourSuggestion[] {
  const w = LABOUR_RATES.groundworker
  const pits = line('pad-pits', 'labourer', 'Trim each pit and lay the blinding', [
    { qty: g.padCount, unit: 'pads', what: 'pit trimmed', rate: w.padPitNr },
    { qty: g.padCount, unit: 'pads', what: 'blinded', rate: w.padBlindNr },
  ])
  const form = line('pad-form', 'labourer', 'Make and strike the formwork, and fix the steel', [
    { qty: g.formworkM2, unit: 'm²', what: 'formwork made and struck', rate: w.padFormworkM2 },
    { qty: g.rebarKg, unit: 'kg', what: 'steel fixed', rate: w.padRebarKg },
  ])
  const pour = line('pad-pour', 'labourer', 'Place and level the concrete, and backfill', [
    { qty: g.concreteM3, unit: 'm³', what: 'concrete placed and levelled', rate: w.concreteM3 },
    { qty: g.backfillM3, unit: 'm³', what: 'backfilled', rate: w.backfillM3 },
  ])
  return [pits, form, pour].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for a piled foundation's ground beam (Foundations → Piled Foundation): a labourer to trim the trench, lay the blinding, cut down the pile heads,
 * shutter the beam, fix the cage, place the concrete and backfill. The piling itself is a subcontract (priced per pile) and the digging a machine, priced
 * in the calculator, so neither is in these hours. */
export function suggestPiledFoundationLabour(g: {
  lm: number; pileCount: number; beamConcreteM3: number; formworkM2: number; backfillM3: number
}): LabourSuggestion[] {
  const w = LABOUR_RATES.groundworker
  const prep = line('pile-prep', 'labourer', 'Trim the trench, cut down the pile heads and lay the blinding', [
    { qty: g.lm, unit: 'lm', what: 'trench trimmed', rate: w.trimLm },
    { qty: g.pileCount, unit: 'piles', what: 'cut down', rate: w.pileCutNr },
    { qty: g.lm, unit: 'lm', what: 'blinding', rate: w.beamBlindLm },
  ])
  const steel = line('pile-steel', 'labourer', 'Shutter the beam and fix the cage', [
    { qty: g.formworkM2, unit: 'm²', what: 'shuttering made and struck', rate: w.beamFormworkM2 },
    { qty: g.lm, unit: 'lm', what: 'cage fixed', rate: w.beamCageLm },
  ])
  const pour = line('pile-pour', 'labourer', 'Place and level the concrete and backfill', [
    { qty: g.beamConcreteM3, unit: 'm³', what: 'concrete placed and levelled', rate: w.concreteM3 },
    { qty: g.backfillM3, unit: 'm³', what: 'backfilled', rate: w.backfillM3 },
  ])
  return [prep, steel, pour].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for underpinning (Foundations → Underpinning): all by hand — digging under the old footing and barrowing the soil out, setting up each pin,
 * shuttering it, fixing any steel, pouring and levelling the concrete and packing the gap. There is no machine to price. */
export function suggestUnderpinningLabour(g: {
  digM3: number; pinCount: number; formworkM2: number; concreteM3: number; rebarKg: number
}): LabourSuggestion[] {
  const w = LABOUR_RATES.groundworker
  const dig = line('under-dig', 'labourer', 'Hand-dig the pins under the old footing and barrow the soil to the skips', [
    { qty: g.digM3, unit: 'm³', what: 'dug by hand and barrowed', rate: w.underpinDigM3 },
  ])
  const form = line('under-form', 'labourer', 'Set up each pin, shutter it and fix any steel', [
    { qty: g.pinCount, unit: 'pins', what: 'set up and struck', rate: w.underpinPinNr },
    { qty: g.formworkM2, unit: 'm²', what: 'shuttering', rate: w.underpinShutterM2 },
    { qty: g.rebarKg, unit: 'kg', what: 'steel fixed', rate: w.underpinSteelKg },
  ])
  const pour = line('under-pour', 'labourer', 'Pour and level the concrete and dry-pack the gap', [
    { qty: g.concreteM3, unit: 'm³', what: 'concrete placed and levelled', rate: w.underpinPourM3 },
    { qty: g.pinCount, unit: 'pins', what: 'dry-packed', rate: w.underpinPackNr },
  ])
  return [dig, form, pour].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for the rooflight units themselves (Roof → Rooflights & Dormers): the fitter's time, from a
 * total already worked out per kind by the caller (so this file, like every `lib/*-labour.ts` module, stays
 * a type-only import away from the engine it's costing — see `priceRooflightItem` in `rooflight-units.ts`)
 * — grouped so the working reads plainly ("2 roof windows × 3.0h + 1 roof lantern × 4.0h"). */
export function suggestRooflightLabour(groups: { label: string; qty: number; hours: number }[]): LabourSuggestion[] {
  const used = groups.filter(g => g.qty > 0 && g.hours > 0)
  const totalHours = used.reduce((s, g) => s + g.hours, 0)
  if (totalHours <= 0) return []
  const basis = used.map(g => `${n1(g.qty)} ${g.label.toLowerCase()}${g.qty === 1 ? '' : 's'} × ${(g.hours / g.qty).toFixed(1)}h`).join(' + ')
  return [{ key: 'fit-rooflight-units', trade: 'fitter', task: 'Fit the rooflights and dress the flashings', hours: hoursOf(totalHours), basis }]
}

/** The labour for a mono-pitch (lean-to) roof structure priced on its own (Roof → Roof Structure, mono-pitch):
 * the carpenter fixing the wall plate/ledger and hanging the rafters, trimming any rooflight openings and
 * building their kerbs, from the counts already worked out by the engine — and, only if asked for, the
 * fitter's time to install the rooflights themselves (normally priced under Roof → Rooflights & Dormers
 * instead, same as the flat roof). */
export function suggestMonoPitchRoofLabour(g: {
  rafterCount: number; ledgerLm: number; ledgerBoltCount: number; wallPlateLm: number; hangerCount: number; strapCount: number
  trimLm: number; kerbLm: number; openings: { kind: RoofOpeningKind }[]
}): LabourSuggestion[] {
  const c = LABOUR_RATES.carpenter, f = LABOUR_RATES.fitter
  const out: (LabourSuggestion | null)[] = []
  out.push(line('mono-carp-structure', 'carpenter', 'Fix the wall plate and ledger, and cut and fix the rafters', [
    { qty: g.rafterCount, unit: 'rafters', what: '', rate: c.rafter },
    { qty: g.ledgerLm, unit: 'lm', what: 'ledger', rate: c.ledgerLm },
    { qty: g.wallPlateLm, unit: 'lm', what: 'wall plate', rate: c.wallPlateLm },
    { qty: g.hangerCount, unit: 'hangers', what: '', rate: c.hangerNr },
    { qty: g.strapCount, unit: 'straps', what: '', rate: c.strapNr },
  ]))
  out.push(line('mono-carp-openings', 'carpenter', 'Trim the rooflight openings and build the kerbs', [
    { qty: g.trimLm, unit: 'lm', what: 'trimmers and headers', rate: c.trimmerLm },
    { qty: g.kerbLm, unit: 'lm', what: 'kerb', rate: c.kerbLm },
  ]))
  const kinds = (['lantern', 'roof-window', 'dome', 'hatch'] as RoofOpeningKind[])
  out.push(line('mono-fit-rooflights', 'fitter', 'Fit the rooflights (supplied separately)',
    kinds.map(k => ({ qty: g.openings.filter(o => o.kind === k).length, unit: k === 'roof-window' ? 'roof windows' : `${k}s`, what: '', rate: f[k] })), true))
  return out.filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for a gable roof structure priced on its own (Roof → Roof Structure, gable ends): the carpenter
 * fixing the wall plates, cutting and fixing the rafters to the ridge, and fitting the ceiling joists, from
 * the counts already worked out by the engine. */
export function suggestGableRoofLabour(g: {
  rafterCount: number; ridgeLm: number; wallPlateLm: number; strapCount: number; ceilingJoistCount: number
}): LabourSuggestion[] {
  const c = LABOUR_RATES.carpenter
  const line1 = line('gable-carp-structure', 'carpenter', 'Fix the wall plates and ridge board, and cut and fix the rafters', [
    { qty: g.rafterCount, unit: 'rafters', what: '', rate: c.rafter },
    { qty: g.ridgeLm, unit: 'lm', what: 'ridge', rate: c.ridgeLm },
    { qty: g.wallPlateLm, unit: 'lm', what: 'wall plate', rate: c.wallPlateLm },
    { qty: g.strapCount, unit: 'straps', what: '', rate: c.strapNr },
  ])
  const line2 = line('gable-carp-joists', 'carpenter', 'Fit the ceiling joists', [
    { qty: g.ceilingJoistCount, unit: 'joists', what: '', rate: c.ceilingJoist },
  ])
  return [line1, line2].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for a hip roof structure priced on its own (Roof → Roof Structure, hipped): the carpenter
 * fixing the wall plates and ridge (if there is one), cutting and fixing the common, hip and jack rafters,
 * and fitting the ceiling joists, from the counts already worked out by the engine. Hip and jack rafters
 * each take their own rate — the compound bevel cuts take longer per rafter than a common rafter's plain
 * cut, jack rafters more so per metre since there are more of them, shorter each. */
export function suggestHipRoofLabour(g: {
  commonRafterCount: number; hipRafterCount: number; jackRafterCount: number
  ridgeLm: number; wallPlateLm: number; strapCount: number; ceilingJoistCount: number
}): LabourSuggestion[] {
  const c = LABOUR_RATES.carpenter
  const line1 = line('hip-carp-structure', 'carpenter', 'Fix the wall plates and ridge, and cut and fix the common, hip and jack rafters', [
    { qty: g.commonRafterCount, unit: 'common rafters', what: '', rate: c.rafter },
    { qty: g.hipRafterCount, unit: 'hip rafters', what: '', rate: c.hipRafter },
    { qty: g.jackRafterCount, unit: 'jack rafters', what: '', rate: c.jackRafter },
    { qty: g.ridgeLm, unit: 'lm', what: 'ridge', rate: c.ridgeLm },
    { qty: g.wallPlateLm, unit: 'lm', what: 'wall plate', rate: c.wallPlateLm },
    { qty: g.strapCount, unit: 'straps', what: '', rate: c.strapNr },
  ])
  const line2 = line('hip-carp-joists', 'carpenter', 'Fit the ceiling joists', [
    { qty: g.ceilingJoistCount, unit: 'joists', what: '', rate: c.ceilingJoist },
  ])
  return [line1, line2].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for a pitched roof covering priced on its own (Roof → Roof Coverings, pitched): the roofer
 * laying the membrane, fixing the battens, then the tiles or slates, and dressing the ridge, hip, verge and
 * abutment trims, from the lengths and area already worked out by the engine. */
export function suggestPitchedRoofCoveringLabour(g: {
  material: string; slopeAreaM2: number; battenLm: number; ridgeLm: number; hipLm: number; vergeLm: number; abutmentLm: number; eavesLm: number
  /** lead soakers to fit up a sloping abutment (0 when there are none) */
  soakerCount?: number
}): LabourSuggestion[] {
  const r = LABOUR_RATES.roofer
  const line1 = line('pitch-cov-membrane-batten', 'roofer', 'Lay the breather membrane and fix the battens', [
    { qty: g.slopeAreaM2, unit: 'm²', what: 'membrane', rate: r.membraneM2 },
    { qty: g.battenLm, unit: 'lm', what: 'battens', rate: r.battenLm },
  ])
  const line2 = line('pitch-cov-tiling', 'roofer', 'Lay the tiles or slates', [
    { qty: g.slopeAreaM2, unit: 'm²', what: '', rate: r.coveringM2[g.material] ?? r.coveringM2['concrete-tile'] },
  ])
  const line3 = line('pitch-cov-trims', 'roofer', 'Dress the ridge, hip, verge and abutment trims', [
    { qty: g.ridgeLm, unit: 'lm', what: 'ridge', rate: r.ridgeLm },
    { qty: g.hipLm, unit: 'lm', what: 'hip', rate: r.hipLm },
    { qty: g.vergeLm, unit: 'lm', what: 'verge', rate: r.vergeLm },
    { qty: g.abutmentLm, unit: 'lm', what: 'abutment flashing', rate: r.abutmentLm },
    { qty: g.eavesLm, unit: 'lm', what: 'eaves', rate: r.eavesLm },
  ])
  // At a wall: cut the chase in the brickwork, fit the soakers and point the flashing in (the dressing itself is in the trims line above)
  const line4 = line('pitch-cov-flashing-chase', 'roofer', 'Cut the chase, fit the soakers and point in the flashing at the wall', [
    { qty: g.abutmentLm, unit: 'lm', what: 'chase and pointing', rate: r.chaseLm },
    { qty: g.soakerCount ?? 0, unit: 'soakers', what: '', rate: r.soakerNr },
  ])
  return [line1, line2, line3, line4].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for fascia, soffit and barge boards priced on their own (Roof → Fascias, Soffits & Barge
 * Boards): the carpenter fixing them, from the lengths and counts already worked out by the engine. */
export function suggestFasciaSoffitLabour(g: {
  eavesLm: number; vergeLm: number; cornerCount: number; eaveStopEnds: number; vergeStopEnds: number
}): LabourSuggestion[] {
  const c = LABOUR_RATES.carpenter
  const line1 = line('fix-fascia-soffit', 'carpenter', 'Fix the fascia, soffit and barge boards', [
    { qty: g.eavesLm, unit: 'lm', what: 'fascia and soffit', rate: c.fasciaLm + c.soffitLm },
    { qty: g.vergeLm, unit: 'lm', what: 'barge board', rate: c.bargeLm },
    { qty: g.cornerCount, unit: 'corners', what: '', rate: c.cornerNr },
    { qty: g.eaveStopEnds + g.vergeStopEnds, unit: 'end caps', what: '', rate: c.endCapNr },
  ])
  return line1 ? [line1] : []
}

/** The labour for a screeded floor (Floors & Screeds → Screeded Floor): ours is only the work round the screed. The screeding firm lays the screed with its own men, pump and materials, so none of that is in these hours.
 * A labourer clears and prepares the floor, lays the membrane and the insulation, fits the edge strip and lays any mesh. */
export function suggestScreedFloorLabour(g: { areaM2: number; perimeterLm: number; insulationAreaM2: number; dpmAreaM2: number; edgeStripLm: number; meshAreaM2: number }): LabourSuggestion[] {
  const l = LABOUR_RATES.labourer
  const prep = line('screed-prep', 'labourer', 'Clear and prepare the floor, lay the membrane, insulation and edge strip', [
    { qty: g.areaM2, unit: 'm²', what: 'cleared', rate: l.screedPrepM2 },
    { qty: g.dpmAreaM2, unit: 'm²', what: 'membrane', rate: l.screedDpmM2 },
    { qty: g.insulationAreaM2, unit: 'm²', what: 'insulation', rate: l.screedInsulationM2 },
    { qty: g.edgeStripLm, unit: 'lm', what: 'edge strip', rate: l.screedEdgeLm },
  ])
  const mesh = line('screed-mesh', 'labourer', 'Lay the reinforcing mesh', [{ qty: g.meshAreaM2, unit: 'm²', what: 'mesh', rate: l.screedMeshM2 }])
  return [prep, mesh].filter((x): x is LabourSuggestion => x !== null)
}

/** The extra labour a vaulted ceiling and a join to an existing roof bring to a pitched roof structure: the carpenter lifting and fixing the ridge beam, tying the new roof to the old (bearer, ties, valley rafters,
 * trimmers) and the roofer opening up and protecting the existing roof. Hours per unit are rough estimates, as everywhere here. Each join is one entry with a label for the task. */
export interface RoofJoinLabourInput { label: string; bearerLm: number; fixingCount: number; valleyRafterLm: number; trimmerLm: number; strippedAreaM2: number; protectionM2: number }
export function suggestRoofExtrasLabour(x: { ridgeBeamLm: number; joins: RoofJoinLabourInput[] }): LabourSuggestion[] {
  const out: (LabourSuggestion | null)[] = []
  out.push(line('carp-ridge-beam', 'carpenter', 'Lift and fix the ridge beam and its bearings', [
    { qty: x.ridgeBeamLm, unit: 'lm', what: 'ridge beam', rate: 0.8 },
    { qty: x.ridgeBeamLm > 0 ? 2 : 0, unit: 'bearings', what: '', rate: 0.75 },
  ]))
  x.joins.forEach((j, i) => {
    out.push(line('carp-join-' + i, 'carpenter', 'Tie the new roof to the existing roof (' + j.label + ')', [
      { qty: j.bearerLm, unit: 'lm', what: 'bearer', rate: 0.3 },
      { qty: j.fixingCount, unit: 'ties and hangers', what: '', rate: 0.1 },
      { qty: j.valleyRafterLm, unit: 'lm', what: 'valley rafters', rate: 0.6 },
      { qty: j.trimmerLm, unit: 'lm', what: 'trimmers', rate: 0.3 },
    ]))
    out.push(line('roof-open-' + i, 'roofer', 'Open up and protect the existing roof (' + j.label + ')', [
      { qty: j.strippedAreaM2, unit: 'm²', what: 'stripped', rate: 0.4 },
      { qty: j.protectionM2, unit: 'm²', what: 'protected', rate: 0.1 },
    ]))
  })
  return out.filter((v): v is LabourSuggestion => v !== null)
}

/** The roofer's extra work where a pitched covering meets an existing roof: lining the valleys, flashing the join, and relaying the existing tiling round it. Rough estimates, as everywhere here. */
export function suggestRoofJoinCoveringLabour(x: { valleyLm: number; joinAbutmentLm: number; makeGoodM2: number }): LabourSuggestion[] {
  const out = [
    line('cover-join', 'roofer', 'Line the valleys, flash the join to the existing roof and make good the existing tiling', [
      { qty: x.valleyLm, unit: 'lm', what: 'valley lining', rate: 0.8 },
      { qty: x.joinAbutmentLm, unit: 'lm', what: 'flashing', rate: 0.5 },
      { qty: x.makeGoodM2, unit: 'm²', what: 'existing tiling made good', rate: 0.6 },
    ]),
  ]
  return out.filter((v): v is LabourSuggestion => v !== null)
}

/** The labour for an existing floor overlay (Floors & Screeds → Existing Floor Overlay): a labourer prepares the floor, primes it, fits the edge strip and mixes and pours the self-levelling compound; a carpenter
 * lays and screws down a plywood overlay. Rough estimates, as everywhere here. */
export function suggestFloorOverlayLabour(g: { kind: 'self-levelling' | 'plywood'; areaM2: number; primerLitres: number; edgeStripLm: number }): LabourSuggestion[] {
  const l = LABOUR_RATES.labourer
  if (g.kind === 'plywood') {
    return [line('overlay-ply', 'carpenter', 'Secure the old floor and lay and screw down the plywood overlay', [{ qty: g.areaM2, unit: 'm²', what: 'ply overlay', rate: 0.35 }])]
      .filter((x): x is LabourSuggestion => x !== null)
  }
  return [line('overlay-slc', 'labourer', 'Prepare and prime the floor, fit the edge strip, and mix and pour the self-levelling compound', [
    { qty: g.areaM2, unit: 'm²', what: 'prepared', rate: l.overlayPrepM2 },
    { qty: g.primerLitres > 0 ? g.areaM2 : 0, unit: 'm²', what: 'primed', rate: l.overlayPrimeM2 },
    { qty: g.edgeStripLm, unit: 'lm', what: 'edge strip', rate: l.overlayEdgeLm },
    { qty: g.areaM2, unit: 'm²', what: 'poured', rate: l.overlayPourM2 },
  ])].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for a concrete slab floor (Floors & Screeds → Concrete Slab Floor): a labour gang to trim the formation, spread and compact the hardcore, blind it and lay the membrane and any insulation, fix the mesh and
 * edge strip, then place and level the concrete and power-float it. The digging is the machine and its operator, priced as plant in the calculator, so it is not in these hours. */
export function suggestConcreteSlabFloorLabour(g: {
  areaM2: number; hardcoreM3: number; blindingM3: number; dpmAreaM2: number; insulationAreaM2: number; meshAreaM2: number; edgeStripLm: number; concreteM3: number; powerFloatAreaM2: number
}): LabourSuggestion[] {
  const w = LABOUR_RATES.groundworker
  const prep = line('slab-prep', 'labourer', 'Trim the formation, spread and compact the hardcore, blind it and lay the membrane and insulation', [
    { qty: g.areaM2, unit: 'm²', what: 'formation trimmed', rate: w.slabTrimM2 },
    { qty: g.hardcoreM3 > 0 ? g.areaM2 : 0, unit: 'm²', what: 'hardcore spread and compacted', rate: w.slabHardcoreM2 },
    { qty: g.blindingM3 > 0 ? g.areaM2 : 0, unit: 'm²', what: 'blinding', rate: w.slabBlindM2 },
    { qty: g.dpmAreaM2, unit: 'm²', what: 'membrane', rate: w.slabDpmM2 },
    { qty: g.insulationAreaM2, unit: 'm²', what: 'insulation', rate: w.slabInsulationM2 },
  ])
  const steel = line('slab-steel', 'labourer', 'Fix the mesh on spacers and the edge strip', [
    { qty: g.meshAreaM2, unit: 'm² of mesh', what: 'fixed', rate: w.slabMeshM2PerLayer },
    { qty: g.edgeStripLm, unit: 'lm', what: 'edge strip', rate: w.slabEdgeLm },
  ])
  const pour = line('slab-pour', 'labourer', 'Place and level the concrete and finish the slab', [
    { qty: g.concreteM3, unit: 'm³', what: 'concrete placed and levelled', rate: w.concreteM3 },
    { qty: g.powerFloatAreaM2, unit: 'm²', what: 'power-floated', rate: w.slabFinishM2 },
  ])
  return [prep, steel, pour].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for a block and beam floor (Floors & Screeds → Block and Beam Floor): a bricklayer lays the beams (lifted in by the crane), the blocks and the grout and the DPC under the beam ends, with a labourer serving them;
 * a labourer trims and lays any hardcore and blinding, and lays the insulation, membrane and edge strip. The digging is the machine and its operator, priced as plant in the calculator, so it is not in these hours. Rough estimates, as everywhere here. */
export function suggestBlockBeamFloorLabour(g: {
  areaM2: number; beamNr: number; blockNr: number; groutAreaM2: number; dpcLm: number; hardcoreM3: number; blindingM3: number; insulationAreaM2: number; dpmAreaM2: number; edgeStripLm: number
}): LabourSuggestion[] {
  const b = LABOUR_RATES.bricklayer
  const w = LABOUR_RATES.groundworker
  const l = LABOUR_RATES.labourer
  const ground = line('bb-ground', 'labourer', 'Trim the ground and lay the hardcore and blinding under the floor', [
    { qty: g.hardcoreM3 > 0 || g.blindingM3 > 0 ? g.areaM2 : 0, unit: 'm²', what: 'ground trimmed', rate: w.slabTrimM2 },
    { qty: g.hardcoreM3 > 0 ? g.areaM2 : 0, unit: 'm²', what: 'hardcore spread and compacted', rate: w.slabHardcoreM2 },
    { qty: g.blindingM3 > 0 ? g.areaM2 : 0, unit: 'm²', what: 'blinding', rate: w.slabBlindM2 },
  ])
  const lay = line('bb-lay', 'bricklayer', 'Lay the DPC and the beams, lay the infill blocks and grout the joints', [
    { qty: g.dpcLm, unit: 'lm', what: 'DPC under the beam ends', rate: b.dpcLm },
    { qty: g.beamNr, unit: 'beams', what: 'laid and levelled', rate: b.beamNr },
    { qty: g.blockNr, unit: 'blocks', what: 'laid between the beams', rate: b.beamBlockNr },
    { qty: g.groutAreaM2, unit: 'm²', what: 'grouted', rate: b.beamGroutM2 },
  ])
  const out: (LabourSuggestion | null)[] = [ground, lay]
  out.push(line('bb-help', 'labourer', 'Lift and carry blocks and mix grout for the bricklayer', [{ qty: lay?.hours ?? 0, unit: 'h', what: 'bricklayer', rate: l.bricklayerShare }]))
  out.push(line('bb-top', 'labourer', 'Lay the insulation and membrane and fit the edge strip', [
    { qty: g.insulationAreaM2, unit: 'm²', what: 'insulation', rate: l.screedInsulationM2 },
    { qty: g.dpmAreaM2, unit: 'm²', what: 'membrane', rate: l.screedDpmM2 },
    { qty: g.edgeStripLm, unit: 'lm', what: 'edge strip', rate: l.screedEdgeLm },
  ]))
  return out.filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for a suspended timber floor (Floors & Screeds → Suspended Timber Floor — a ground, upper or loft floor): a carpenter lays the wall plates (and the DPC under them) or fixes the joist hangers, fits the joists and
 * strutting and fixes the decking; a labourer lays any ground cover, the insulation and the vapour control layer. Rough estimates, as everywhere here. */
export function suggestSuspendedTimberFloorLabour(g: {
  areaM2: number; joistNr: number; plateLm: number; dpcLm: number; hangerNr: number; struttingLm: number; deckAreaM2: number
  coverAreaM2: number; coverKind: 'none' | 'gravel' | 'concrete'; coverVolumeM3: number; insulationAreaM2: number; vclAreaM2: number
}): LabourSuggestion[] {
  const c = LABOUR_RATES.carpenter
  const l = LABOUR_RATES.labourer
  const w = LABOUR_RATES.groundworker
  const cover = line('st-cover', 'labourer', g.coverKind === 'concrete' ? 'Lay the membrane and pour and level the concrete oversite' : 'Lay the membrane and spread the gravel', [
    { qty: g.coverAreaM2, unit: 'm²', what: 'membrane', rate: l.screedDpmM2 },
    { qty: g.coverKind === 'gravel' ? g.coverAreaM2 : 0, unit: 'm²', what: 'gravel spread', rate: w.slabHardcoreM2 },
    { qty: g.coverKind === 'concrete' ? g.coverVolumeM3 : 0, unit: 'm³', what: 'concrete placed and levelled', rate: w.concreteM3 },
  ])
  const frame = line('st-frame', 'carpenter', 'Lay the wall plates and DPC or fix the joist hangers, fit the joists and strutting', [
    { qty: g.plateLm, unit: 'lm', what: 'wall plate', rate: c.wallPlateLm },
    { qty: g.dpcLm, unit: 'lm', what: 'DPC', rate: LABOUR_RATES.bricklayer.dpcLm },
    { qty: g.hangerNr, unit: 'hangers', what: 'fixed', rate: c.hangerNr },
    { qty: g.joistNr, unit: 'joists', what: 'cut and fixed', rate: c.joist },
    { qty: g.struttingLm, unit: 'lm', what: 'strutting', rate: c.firringLm },
  ])
  const fill = line('st-fill', 'labourer', 'Fit the insulation and lay the vapour control layer', [
    { qty: g.insulationAreaM2, unit: 'm²', what: 'insulation', rate: l.screedInsulationM2 },
    { qty: g.vclAreaM2, unit: 'm²', what: 'vapour control layer', rate: l.screedDpmM2 },
  ])
  const deck = line('st-deck', 'carpenter', 'Fix the decking', [{ qty: g.deckAreaM2, unit: 'm²', what: 'decking laid and screwed', rate: c.deckM2 }])
  return [cover, frame, fill, deck].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for underground drainage (Drainage & Services → Underground Drainage (by run)): a groundworker lays the pipe and its bed, hand-digs where the machine cannot reach, spreads the gravel, backfills and puts
 * the surface back, and builds the chambers. The machine digging is the digger and its operator, priced as plant in the calculator, so it is not in these hours. Rough estimates, as everywhere here. */
export function suggestUndergroundDrainageLabour(g: {
  layLm: number; handDigM3: number; gravelM3: number; backfillM3: number; softM2: number; pavingM2: number; tarmacM2: number; concreteM2: number
  /** chambers, manholes and rodding eyes are now their own calculator (Chambers, Gullies & Connections): these are only for a drainage line saved before the split, which still has them */
  shallowIc?: number; deepIc?: number; manholes?: number; roddingEyes?: number
}): LabourSuggestion[] {
  const w = LABOUR_RATES.groundworker
  const dig = line('drain-dig', 'labourer', 'Hand-dig the trench where the machine cannot reach', [{ qty: g.handDigM3, unit: 'm³', what: 'dug by hand', rate: w.drainHandDigM3 }])
  const lay = line('drain-lay', 'labourer', 'Lay the pipe on its bed, surround it, backfill and compact', [
    { qty: g.layLm, unit: 'lm', what: 'pipe laid and jointed', rate: w.drainLayLm },
    { qty: g.gravelM3, unit: 'm³', what: 'bed and surround spread', rate: w.drainGravelM3 },
    { qty: g.backfillM3, unit: 'm³', what: 'backfilled and compacted', rate: w.backfillM3 },
  ])
  const chambers = line('drain-chambers', 'labourer', 'Build in the chambers, manholes and rodding eyes', [
    { qty: g.shallowIc ?? 0, unit: 'nr', what: 'shallow inspection chambers', rate: w.drainShallowIc },
    { qty: g.deepIc ?? 0, unit: 'nr', what: 'deeper inspection chambers', rate: w.drainDeepIc },
    { qty: g.manholes ?? 0, unit: 'nr', what: 'manholes', rate: w.drainManhole },
    { qty: g.roddingEyes ?? 0, unit: 'nr', what: 'rodding eyes', rate: w.drainRoddingEye },
  ])
  const surface = line('drain-surface', 'labourer', 'Reinstate the surface over the trench', [
    { qty: g.softM2, unit: 'm²', what: 'soft ground', rate: w.drainSoftM2 },
    { qty: g.pavingM2, unit: 'm²', what: 'block paving relaid', rate: w.drainPavingM2 },
    { qty: g.tarmacM2, unit: 'm²', what: 'tarmac', rate: w.drainTarmacM2 },
    { qty: g.concreteM2, unit: 'm²', what: 'concrete', rate: w.drainConcreteM2 },
  ])
  return [dig, lay, chambers, surface].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for the Chambers, Gullies & Connections calculator (Drainage & Services → Chambers, Gullies & Connections (by item)): a labourer builds in the inspection chambers and manholes, fits the gullies and rodding eyes,
 * hand-digs the pits the machine does not, and places the beds, concrete and backfill, as the calculator's own engine works them out (the hours and the working come from its table and are passed in). The machine digging is the digger
 * and its operator, priced as plant in the calculator. Rough estimates, as everywhere here. */
export function suggestDrainItemsLabour(tasks: { key: string; trade: 'labourer'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'drain-items-' + t.key, trade: t.trade as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}

/** The labour for a soakaway and rainwater fittings (Drainage & Services → Soakaway & Rainwater): a groundworker builds the soakaway (crates, stone or rings, wrapped in geotextile, with its silt chamber), backfills it, lays the
 * channel drains and fits the gullies, downpipe connections and water butts. The digging is the machine and its operator, priced as plant in the calculator. Rough estimates, as everywhere here. */
export function suggestSoakawayLabour(g: {
  kind: 'crates' | 'stone' | 'rings'; installedM3: number; rings: number; wrapM2: number; silts: number; backfillM3: number; channelLm: number; gullies: number; downpipeConnections: number; waterButts: number
}): LabourSuggestion[] {
  const w = LABOUR_RATES.groundworker
  const build = line('soak-build', 'labourer', 'Build the soakaway, wrap it, fit the silt chamber and backfill', [
    { qty: g.kind === 'crates' ? g.installedM3 : 0, unit: 'm³', what: 'crates laid and connected', rate: w.soakCrateM3 },
    { qty: g.kind === 'stone' ? g.installedM3 : 0, unit: 'm³', what: 'stone placed', rate: w.soakStoneM3 },
    { qty: g.rings, unit: 'rings', what: 'set and surrounded with stone', rate: w.soakRing },
    { qty: g.wrapM2, unit: 'm²', what: 'geotextile wrapped', rate: w.soakWrapM2 },
    { qty: g.silts, unit: 'nr', what: 'silt chambers', rate: w.soakSilt },
    { qty: g.backfillM3, unit: 'm³', what: 'backfilled', rate: w.backfillM3 },
  ])
  const fit = line('soak-fit', 'labourer', 'Lay the channel drains and fit the gullies, downpipe connections and water butts', [
    { qty: g.channelLm, unit: 'lm', what: 'channel drain laid and haunched', rate: w.channelLm },
    { qty: g.gullies, unit: 'nr', what: 'gullies', rate: w.gullyNr },
    { qty: g.downpipeConnections, unit: 'nr', what: 'downpipe connections', rate: w.dpConnNr },
    { qty: g.waterButts, unit: 'nr', what: 'water butts', rate: w.buttNr },
  ])
  return [build, fit].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for services connections (Drainage & Services → Services Connections): a groundworker hand-digs where the machine cannot reach, lays the duct or pipe on its sand bed with the warning tape, backfills,
 * sets the meter boxes and puts the surface back. The machine digging is the digger and its operator, priced as plant in the calculator. The utility company's own work is its provisional charge, not these hours. */
export function suggestServicesLabour(g: {
  layLm: number; handDigM3: number; sandM3: number; backfillM3: number; softM2: number; pavingM2: number; tarmacM2: number; concreteM2: number; boxes: number
}): LabourSuggestion[] {
  const w = LABOUR_RATES.groundworker
  const dig = line('serv-dig', 'labourer', 'Hand-dig the trench where the machine cannot reach', [{ qty: g.handDigM3, unit: 'm³', what: 'dug by hand', rate: w.drainHandDigM3 }])
  const lay = line('serv-lay', 'labourer', 'Lay the duct or pipe on its sand bed with warning tape, backfill and set the meter boxes', [
    { qty: g.layLm, unit: 'lm', what: 'duct or pipe laid', rate: w.drainLayLm },
    { qty: g.sandM3, unit: 'm³', what: 'sand bed and cover', rate: w.drainGravelM3 },
    { qty: g.backfillM3, unit: 'm³', what: 'backfilled and compacted', rate: w.backfillM3 },
    { qty: g.boxes, unit: 'nr', what: 'meter boxes set', rate: w.servMeterBox },
  ])
  const surface = line('serv-surface', 'labourer', 'Reinstate the surface over the trench', [
    { qty: g.softM2, unit: 'm²', what: 'soft ground', rate: w.drainSoftM2 },
    { qty: g.pavingM2, unit: 'm²', what: 'block paving relaid', rate: w.drainPavingM2 },
    { qty: g.tarmacM2, unit: 'm²', what: 'tarmac', rate: w.drainTarmacM2 },
    { qty: g.concreteM2, unit: 'm²', what: 'concrete', rate: w.drainConcreteM2 },
  ])
  return [dig, lay, surface].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for removing a wall or knocking through (Demolition → Wall Removal / Knock-Through): a labourer takes the wall down and clears the rubble (hours for each m³ depend on what it is built of), a carpenter
 * puts up the needles and props, the beam is lifted in by a labourer and the padstones set by a bricklayer, and a plasterer and carpenter make good. Rough estimates, as everywhere here. */
export function suggestWallRemovalLabour(g: {
  wallVolumeM3: number; hoursPerM3: number; structural: boolean; lengthM: number; propWeeks: number; plasterM2: number; floorM2: number; boxInLm: number; dustProtection: boolean
}): LabourSuggestion[] {
  const demo = line('wall-demo', 'labourer', 'Take down the wall, clear and load the rubble to the skip', [
    { qty: g.dustProtection ? 1 : 0, unit: 'job', what: 'dust protection', rate: 0.75 },
    { qty: g.wallVolumeM3, unit: 'm³', what: 'wall taken down and loaded', rate: g.hoursPerM3 },
  ])
  const props = line('wall-props', 'carpenter', 'Put up the needles and props, and take them down again', [{ qty: g.structural && g.propWeeks > 0 ? g.lengthM : 0, unit: 'lm', what: 'needles and props', rate: 1.5 }])
  const beam = line('wall-beam', 'labourer', 'Lift the steel beam into place and pack it', [
    { qty: g.structural ? 1 : 0, unit: 'beam', what: 'set up and lifted', rate: 6 },
    { qty: g.structural ? g.lengthM : 0, unit: 'lm', what: 'beam positioned', rate: 1.2 },
  ])
  const pads = line('wall-pads', 'bricklayer', 'Set the padstones and make up the brickwork at the beam ends', [{ qty: g.structural ? 2 : 0, unit: 'padstones', what: 'set', rate: 1.5 }])
  const plaster = line('wall-plaster', 'renderer', 'Make good the plaster and box in the steel', [
    { qty: g.plasterM2, unit: 'm²', what: 'plaster make-good', rate: 0.8 },
    { qty: g.boxInLm, unit: 'lm', what: 'steel boxed in', rate: 0.4 },
  ])
  const floor = line('wall-floor', 'carpenter', 'Patch the floor where the wall stood', [{ qty: g.floorM2, unit: 'm²', what: 'floor patched', rate: 0.6 }])
  return [demo, props, beam, pads, plaster, floor].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for taking out chimney breasts and stacks (Demolition → Chimney Breast Removal): a labourer takes the masonry down by hand and carries it out, a bricklayer sets the beam or brackets and makes good
 * the wall, a plasterer plasters and patches the ceiling, a carpenter props and patches the floor, a roofer makes good where a stack comes down. `uplift` is the job's access uplift in %. Rough estimates. */
export function suggestChimneyLabour(g: {
  breastM3: number; stackM3: number; stacks: number; beams: number; brackets: number; propLm: number; brickM2: number; plasterM2: number; floorM2: number; ceilingM2: number; fireplaces: number; dust: boolean; uplift: number
}): LabourSuggestion[] {
  const f = 1 + g.uplift / 100
  const demo = line('chim-demo', 'labourer', 'Take down the chimney masonry by hand, carry it out and load the skip', [
    { qty: g.dust ? 1 : 0, unit: 'job', what: 'dust protection', rate: 0.75 * f },
    { qty: g.fireplaces, unit: 'fireplace', what: 'taken out', rate: 2 * f },
    { qty: g.breastM3, unit: 'm³', what: 'breast taken down', rate: 8 * f },
    { qty: g.stackM3, unit: 'm³', what: 'stack taken down', rate: 8 * f },
    { qty: g.stacks, unit: 'stack', what: 'lowered from the roof', rate: 6 * f },
    { qty: g.beams, unit: 'beam', what: 'lifted in', rate: 2 * f },
  ])
  const support = line('chim-support', 'bricklayer', 'Set the beam and padstones or brackets under the chimney above', [
    { qty: g.beams, unit: 'beam', what: 'on padstones', rate: 6 * f },
    { qty: g.brackets, unit: 'pair', what: 'gallows brackets', rate: 4 * f },
  ])
  const brick = line('chim-brick', 'bricklayer', 'Make good the brickwork where the chimney stood', [{ qty: g.brickM2, unit: 'm²', what: 'wall made good', rate: 0.7 * f }])
  const props = line('chim-props', 'carpenter', 'Put up the props and needles, and take them down again', [{ qty: g.propLm, unit: 'lm', what: 'propped', rate: 1.5 * f }])
  const floor = line('chim-floor', 'carpenter', 'Patch the floors where the chimney stood', [{ qty: g.floorM2, unit: 'm²', what: 'floor patched', rate: 1.2 * f }])
  const plaster = line('chim-plaster', 'renderer', 'Plaster the wall and patch the ceilings', [
    { qty: g.plasterM2, unit: 'm²', what: 'wall plastered', rate: 0.9 * f },
    { qty: g.ceilingM2, unit: 'm²', what: 'ceiling patched', rate: 1.5 * f },
  ])
  const roof = line('chim-roof', 'roofer', 'Take off the flashings and make good the roof where the stack was', [{ qty: g.stacks, unit: 'stack', what: 'roof made good', rate: 8 * f }])
  return [demo, support, brick, props, floor, plaster, roof].filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for a strip-out by room (Demolition → Strip-Out by Room): a labourer takes out each room's items (the hours for each unit come from the calculator's own table and are passed in), one task for each room. Rough
 * estimates, as everywhere here. */
export function suggestStripOutLabour(rooms: { id: string; name: string; parts: { qty: number; unit: string; what: string; rate: number }[] }[]): LabourSuggestion[] {
  return rooms
    .map(r => line('strip-' + r.id, 'labourer', 'Strip out ' + r.name, r.parts))
    .filter((x): x is LabourSuggestion => x !== null)
}

/** The labour to load skips (Demolition → Waste & Skips), when the job's own work does not already include it: a labourer, an hour for each m³ of waste. Rough estimates, as everywhere here. */
export function suggestWasteLabour(g: { loadM3: number }): LabourSuggestion[] {
  return [line('waste-load', 'labourer', 'Load the waste to the skips and sweep up', [{ qty: g.loadM3, unit: 'm³', what: 'waste loaded', rate: 1 }])]
    .filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for outbuildings and external demolition (Demolition → Outbuildings & External): a labourer takes each thing down and loads the waste, one task for each (the hours come from the calculator's own table and are
 * passed in). The mini excavator and breaker are plant, priced in the calculator. Rough estimates, as everywhere here. */
export function suggestExternalDemoLabour(items: { id: string; name: string; hours: number }[]): LabourSuggestion[] {
  return items
    .map(x => line('ext-' + x.id, 'labourer', 'Take down ' + x.name + ' and load the waste', [{ qty: x.hours, unit: 'h', what: 'hours', rate: 1 }]))
    .filter((x): x is LabourSuggestion => x !== null)
}

/** The labour for internal plastering and boarding by room (Plastering & Boarding → Internal Plastering & Boarding (by room)): the plasterer's tasks for each room and the labourer who carries the board and mixes, as the calculator's own
 * engine works them out (the hours and the working come from its table and are passed in). Rough estimates, as everywhere here. */
export function suggestPlasterLabour(tasks: { key: string; trade: 'plasterer' | 'labourer'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'plaster-' + t.key, trade: (t.trade === 'plasterer' ? 'renderer' : 'labourer') as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}

/** The labour for external rendering wall by wall (Plastering & Boarding → External Render (by wall)): the plasterer's tasks for each wall and the labourer who mixes and carries, as the calculator's own engine works them out
 * (the hours and the working come from its table and are passed in). Rough estimates, as everywhere here. */
export function suggestRenderLabour(tasks: { key: string; trade: 'plasterer' | 'labourer'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'render-' + t.key, trade: (t.trade === 'plasterer' ? 'renderer' : 'labourer') as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}

/** The labour for hacking off existing render wall by wall (Plastering & Boarding / Demolition → Render Hack-Off (by wall)): the labourer's tasks for each wall (sheeting up, hacking off, brushing down, clearing up) and a bricklayer for any
 * repointing, as the calculator's own engine works them out (the hours and the working come from its table and are passed in). Rough estimates, as everywhere here. */
export function suggestRenderHackoffLabour(tasks: { key: string; trade: 'labourer' | 'bricklayer'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'hackoff-' + t.key, trade: (t.trade === 'bricklayer' ? 'bricklayer' : 'labourer') as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}

/** The labour for wall insulation and backing wall by wall (Plastering & Boarding → Wall Insulation & Backing (by wall)): the fixer's tasks for each wall (the trade that does the plasterboard and insulation), a carpenter for any timber
 * backing, and the labourer who carries the boards, as the calculator's own engine works them out (the hours and the working come from its table and are passed in). Rough estimates, as everywhere here. */
export function suggestInsulationLabour(tasks: { key: string; trade: 'plasterer' | 'carpenter' | 'labourer'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'insul-' + t.key, trade: (t.trade === 'plasterer' ? 'renderer' : t.trade === 'carpenter' ? 'carpenter' : 'labourer') as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}

/** The labour for the four Tiling & Finishes calculators (floor tiling, wall tiling, preparation, electric underfloor heating): the tiler's tasks for each room, a plasterer/dryliner for any moisture-resistant ceiling board, and the labourer who
 * carries, mixes and clears up, as each calculator's own engine works them out (the hours and the working come from its table and are passed in). Rough estimates, as everywhere here. */
export function suggestTilingLabour(tasks: { key: string; trade: 'tiler' | 'plasterer' | 'labourer'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'tiling-' + t.key, trade: (t.trade === 'tiler' ? 'tiler' : t.trade === 'plasterer' ? 'renderer' : 'labourer') as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}

/** The labour for the Windows and Doors calculator (Windows & Doors → Windows & Doors Schedule (by opening)): the window fitter's time on each window and external door, a carpenter's on each internal door and its trims, and the
 * labourer who helps, as the calculator's own engine works them out (the hours and the working come from its table and are passed in). Rough estimates, as everywhere here. */
export function suggestWindowsDoorsLabour(tasks: { key: string; trade: 'fitter' | 'carpenter' | 'labourer' | 'bricklayer'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'wd-' + t.key, trade: t.trade as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}

/** The labour for the Skirtings, Architraves & Trim calculator (Joinery & Fixtures → Skirtings, Architraves & Trim (by room)): a carpenter's time in each room on the skirting, its corners, the architraves and the rails, as the
 * calculator's own engine works it out (the hours and the working come from its table and are passed in). Rough estimates, as everywhere here. */
export function suggestTrimLabour(tasks: { key: string; trade: 'carpenter'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'trim-' + t.key, trade: t.trade as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}

/** The labour for the Flooring (by room) calculator (Joinery & Fixtures → Flooring (by room)): a flooring fitter's time in each room (the floor, its preparation, or sanding and finishing the boards) and a labourer to carry boards,
 * rolls and bags, as the calculator's own engine works them out (the hours and the working come from its table and are passed in). Rough estimates, as everywhere here. */
export function suggestFlooringLabour(tasks: { key: string; trade: 'floorer' | 'labourer'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'flooring-' + t.key, trade: t.trade as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}

/** The labour for the Staircase & Balustrade calculator (Joinery & Fixtures → Staircase & Balustrade (by staircase)): a carpenter's time to fit or build each staircase, the balustrade and handrail, and a labourer to help carry
 * and lift it, as the calculator's own engine works them out (the hours and the working come from its table and are passed in). Rough estimates, as everywhere here. */
export function suggestStairsLabour(tasks: { key: string; trade: 'carpenter' | 'labourer'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'stairs-' + t.key, trade: t.trade as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}

/** The labour for the Kitchen Installation calculator (Joinery & Fixtures → Kitchen Installation (by kitchen)): the kitchen fitter's time on each kitchen (units, worktops, trims, appliances) and a labourer to carry and lift, as
 * the calculator's own engine works them out (the hours and the working come from its table and are passed in). Rough estimates, as everywhere here. */
export function suggestKitchenFitLabour(tasks: { key: string; trade: 'carpenter' | 'labourer'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'kitchen-' + t.key, trade: t.trade as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}

/** The labour for the Fitted Furniture & Wardrobes calculator (Joinery & Fixtures → Fitted Furniture & Wardrobes (by run)): the carpenter's time to make or fit each run (board, doors, rails, drawers, plinth, filler) and a labourer to
 * carry sheets and help lift, as the calculator's own engine works them out (the hours and the working come from its table and are passed in). Rough estimates, as everywhere here. */
export function suggestFurnitureLabour(tasks: { key: string; trade: 'carpenter' | 'labourer'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'furn-' + t.key, trade: t.trade as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}

/** The labour for the Boxing-in, Shelving & Second Fix calculator (Joinery & Fixtures → Boxing-in, Shelving & Second Fix (by item)): the carpenter's time on each item, with a labourer to help lift beam casing, as the
 * calculator's own engine works them out (the hours and the working come from its table and are passed in). Rough estimates, as everywhere here. */
export function suggestSecondFixLabour(tasks: { key: string; trade: 'carpenter' | 'labourer'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'secondfix-' + t.key, trade: t.trade as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}

/** The labour for the Steel Beams, Columns & Posts calculator (Structural Frame → Steel Beams, Columns & Posts (by member)): the bricklayer to set each beam, padstone and end plate, the labourer to help lift, prop and dig the pads, and the carpenter to case the steel in fire-resisting board or fix an engineered timber member, as the calculator's own engine works them out. Rough estimates, as everywhere here. */
export function suggestSteelworkLabour(tasks: { key: string; trade: 'bricklayer' | 'labourer' | 'carpenter'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'steelwork-' + t.key, trade: t.trade as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}

/** The labour for the Structural Openings calculator (Structural Frame → Structural Openings (by opening)): the bricklayer to cut or form each opening, set the steel and make good, the labourer to prop, break out, dig the
 * pads and clear the rubble, and the carpenter to case the steel in fire-resisting board, as the calculator's own engine works them out (the hours and the working come from its table and are passed in). Rough estimates, as everywhere here. */
export function suggestStructuralOpeningsLabour(tasks: { key: string; trade: 'bricklayer' | 'labourer' | 'carpenter'; task: string; hours: number; basis: string }[]): LabourSuggestion[] {
  return tasks
    .filter(t => t.hours > 0)
    .map(t => ({ key: 'structopen-' + t.key, trade: t.trade as LabourTradeKind, task: t.task, hours: t.hours, basis: t.basis }))
}
