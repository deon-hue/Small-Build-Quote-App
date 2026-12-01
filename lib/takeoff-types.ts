/**
 * Types and constants for the Construction Take-off Tool.
 */

import type { PlanSymbol } from './layout-symbols'
import type { WallConstructionType, WallFinishType, CalculatedMaterial } from './material-recipes'
import type { CostedLine } from './assembly-calc'
import type { ElectricPoint } from './electric-points'
import type { PlumbPoint, PlumbPipe } from './plumb-points'
import type { DrainPoint } from './drain-points'
import type { KitchenRef, KitchenRun, KitchenPoint } from './kitchen-runs'
import type { BuildingAge } from './radiators'
import type { PlacedOpening } from './wall-openings'
import type { RoomLabel, DrawnRoomShape, RoomEdge } from './rooms-from-walls'
import type { Guide } from './guides'
import type { CalcStateSnapshot } from './calc-snapshot'

// ── Drawing tools ─────────────────────────────────────────────────────────────

export type DrawingTool = 'select' | 'line' | 'rect' | 'polygon' | 'floor' | 'click' | 'electric' | 'plumb' | 'drain' | 'kitchen' | 'symbol' | 'opening' | 'room' | 'join' | 'measure' | 'guide'

// ── Measurement categories (match quote parentPhase names) ────────────────────

export const TAKEOFF_PHASES = [
  'General Preliminaries',
  'Site Setup',
  'Demolition',
  'Foundations',
  'Structural Frame',
  'External Walls',
  'Roof',
  'Windows & Doors',
  'Internal Walls & Partitions',
  'Floors & Screeds',
  'Drainage & Services',
  'Electrics',
  'Plumbing & Heating',
  'Plastering & Boarding',
  'Joinery & Fixtures',
  'Tiling & Finishes',
  'Decoration',
  'External Works & Landscaping',
  'Other',
] as const

export type TakeoffPhase = typeof TAKEOFF_PHASES[number]

export const PHASE_COLORS: Record<TakeoffPhase, string> = {
  'General Preliminaries':       '#0277bd',
  'Site Setup':                  '#f59e0b',
  'Demolition':                  '#e74c3c',
  'Foundations':                  '#8e44ad',
  'Structural Frame':             '#2980b9',
  'External Walls':               '#16a085',
  'Roof':                         '#d35400',
  'Windows & Doors':              '#27ae60',
  'Internal Walls & Partitions':  '#2c3e50',
  'Floors & Screeds':             '#f39c12',
  'Drainage & Services':          '#7f8c8d',
  'Electrics':                    '#f1c40f',
  'Plumbing & Heating':           '#1abc9c',
  'Plastering & Boarding':        '#95a5a6',
  'Joinery & Fixtures':           '#6d4c41',
  'Tiling & Finishes':            '#ad1457',
  'Decoration':                   '#4a148c',
  'External Works & Landscaping': '#558b2f',
  'Other':                        '#546e7a',
}

/**
 * Maps take-off phases → quote parentPhase names.
 * Used when importing take-off items into the New Quote page.
 */
export const PHASE_TO_QUOTE_PARENT: Record<TakeoffPhase, string> = {
  'General Preliminaries':       'Phase 1 – Site Setup & Demolition',
  'Site Setup':                  'Phase 1 – Site Setup',
  'Demolition':                  'Phase 1 – Demolition',
  'Foundations':                  'Phase 2 – Foundations & Groundworks',
  'Structural Frame':             'Phase 3 – Structural Shell',
  'External Walls':               'Phase 3 – Structural Shell',
  'Roof':                         'Phase 4 – Roof & Weathertight',
  'Windows & Doors':              'Phase 5 – Windows & Doors',
  'Internal Walls & Partitions':  'Phase 6 – First Fix',
  'Floors & Screeds':             'Phase 6 – First Fix',
  'Drainage & Services':          'Phase 6 – First Fix',
  'Electrics':                    'Phase 6 – First Fix',
  'Plumbing & Heating':           'Phase 7 – Mechanical & Electrical',
  'Plastering & Boarding':        'Phase 8 – Second Fix & Finishes',
  'Joinery & Fixtures':           'Phase 8 – Second Fix & Finishes',
  'Tiling & Finishes':            'Phase 8 – Second Fix & Finishes',
  'Decoration':                   'Phase 9 – Decoration',
  'External Works & Landscaping': 'Phase 10 – External Works',
  'Other':                        'Phase 10 – External Works',
}

// ── Drawn element geometry ────────────────────────────────────────────────────

export interface TakeoffPoint { x: number; y: number }

/** A single element drawn on the canvas */
export interface DrawnElement {
  id:          string
  type:        'line' | 'rect' | 'polygon'
  points:      TakeoffPoint[]   // SVG coords (pixels)
  phase:       TakeoffPhase
  label:       string           // e.g. "South Wall". An automatic one (a phase and four characters) is shown as what the drawing is (lib/takeoff-labels.ts) until a label is typed
  /** true once a label has been typed in Drawing Label: it is then kept exactly as typed */
  labelCustom?: boolean
  color:       string           // hex
  // computed measurements (metres, set after drawing)
  length?:     number   // metres
  width?:      number   // metres
  height?:     number   // metres
  area?:       number   // m²
  volume?:     number   // m³
  qty?:        number   // count
  unit?:       string   // 'm', 'm²', 'm³', 'nr', 'item'
  /** the sheet (plan) it was drawn on; undefined = the first sheet (drawn before there were sheets) */
  sheetId?:    string
  /** the level (Foundations, Ground floor, First floor, Loft...) it belongs to; undefined = the first level (see lib/takeoff-sheets.ts) */
  levelId?:    string
  /** where the user dragged this drawing's name tag to, as an offset (plan pixels) from where it sits by itself */
  tagDx?:      number
  tagDy?:      number
}

// ── Wall openings ─────────────────────────────────────────────────────────────

export type WallOpeningType = 'window' | 'door' | 'bifold' | 'french_door' | 'garage_door' | 'other'

export const WALL_OPENING_LABELS: Record<WallOpeningType, string> = {
  window:      'Window',
  door:        'Door',
  bifold:      'Bifold Door',
  french_door: 'French Doors',
  garage_door: 'Garage Door',
  other:       'Other Opening',
}

/** Default width × height (metres) for quick-add */
export const WALL_OPENING_DEFAULTS: Record<WallOpeningType, { width: number; height: number }> = {
  window:      { width: 0.9,  height: 1.0  },
  door:        { width: 0.9,  height: 2.1  },
  bifold:      { width: 2.4,  height: 2.1  },
  french_door: { width: 1.5,  height: 2.1  },
  garage_door: { width: 2.4,  height: 2.1  },
  other:       { width: 1.0,  height: 1.0  },
}

/** An opening (window, door etc.) cut from a wall and deducted from gross area */
export interface WallOpening {
  id:     string
  type:   WallOpeningType
  label:  string
  width:  number   // metres
  height: number   // metres
}

// ── Labour cost lines (Back Office trade-rate based) ──────────────────────────

export type LabourRateType = 'hourly' | 'half_day' | 'day'

/** One trade/rate selection within a takeoff item's labour breakdown */
export interface TakeoffLabourLine {
  id:         string           // local uid
  tradeId:    string           // BOLabourTrade.id (snapshot — line survives trade deletion)
  tradeName:  string           // cached display name
  rateType:   LabourRateType
  rate:       number           // effective £ rate for the selected rateType
  quantity:   number           // hours (hourly) / half-days / days
  operatives: number           // number of people
  total:      number           // rate × quantity × operatives
  notes?:     string
}

// ── Take-off line item (attached to a drawn element or manually added) ─────────

export interface TakeoffItem {
  id:          string
  elementId?:  string           // linked drawn element (optional for manual items)
  name:        string
  phase:       TakeoffPhase
  subPhase?:   string           // sub-category (optional)
  spec?:       string           // specification / product description
  drawingRef?: string           // drawing reference e.g. "SK-01"
  roomName?:   string           // room / location name (e.g. "Kitchen", "Bedroom 1")
  buildingRegsNotes?: string

  // Dimensions (extracted from drawing)
  length?:     number   // m
  width?:      number   // m
  height?:     number   // m
  area?:       number   // m²  (gross wall area for wall items; floor area for floor items)
  volume?:     number   // m³
  qty:         number   // net area for wall items (gross minus openings)
  unit:        string   // 'm', 'm²', 'm³', 'nr', 'item', 'bag', etc.

  notes?: string

  // Build-up (floors, walls, foundations, plastering)
  floorMakeupId?:        string                      // references any FloorMakeup[].id
  perimeter?:            number                      // m, calculated from drawn geometry
  floorLayerToggles?:    Record<string, boolean>     // layerId → enabled override
  floorLayerThicknesses?: Record<string, number>     // layerId → thickness override (mm)

  // Wall-specific
  wallHeight?:   number           // metres — storey height for LINE-drawn walls
  openings?:     WallOpening[]    // deducted openings (windows, doors, bifolds, etc.)
  /** the doors and windows placed on this wall in the drawing (kept in step by Take-off, ids po-...): deducted like `openings`, but not edited here */
  drawnOpenings?: WallOpening[]
  wallBandPx?:   number           // half-width of wall band on canvas in pixels (default 9)
  /** a wall drawn at its real thickness builds to the right of the way it was drawn (the inside of a house drawn clockwise); true builds to the other side */
  wallFlip?:     boolean

  // Plastering-specific
  plasterFinishSides?: 1 | 2      // 1 = one face, 2 = both faces (boarding/skimming multiplier)

  // Wall Measurement Engine (Internal Walls & Partitions)
  wallConstructionType?: WallConstructionType  // block, stud, brick, drylining, existing
  wallFinishType?:       WallFinishType         // dot-dab, board-skim, hardwall, sand-cement, etc.
  finishSides?:          1 | 2                  // finish both faces (2 = full stud partition)
  calculatedMaterials?:  CalculatedMaterial[]  // per-m² recipe, editable before quote export
  materialsConfirmed?:   boolean               // user reviewed & confirmed → enabled for export

  // Demolition-specific
  demoSubphaseId?:     string     // e.g. 'structural'
  demoTaskId?:         string     // e.g. 'structural-masonry'
  demoMarkupPct?:      number     // override subphase markup (default from subphase)
  demoLabour?:         number     // total costs for this item (qty × unit rate)
  demoMaterials?:      number
  demoPlant?:          number
  demoWaste?:          number
  demoSubcontractor?:  number
  demoOther?:          number

  // Foundation line-specific (Foundations phase + line element)
  foundationWidth?: number    // mm — trench/footing width (default 600)
  /** how far the foundation is drawn to the right of the line (mm, negative = to the left, of the way the line was drawn), so it can sit centred under a wall that was drawn from its outside face */
  foundationOffsetMm?: number
  foundationDepth?: number    // mm — excavation/concrete depth (default 1000)
  foundationType?: string     // 'trench_fill' | 'strip' | 'pad_edge' | 'raft_edge' | 'other'

  // ── Back Office labour lines (available on every phase/tool) ─────────────────
  // Each line is one trade × rate-type × qty × operatives selection.
  // Stored as a snapshot so the line still shows if the trade is later deleted.
  labourLines?: TakeoffLabourLine[]

  // Generic phase task fields (Plastering, Roof, Electrics, Plumbing, etc.)
  taskSubphaseId?:     string     // PhaseSubphase.id
  taskId?:             string     // PhaseTask.id
  taskMarkupPct?:      number     // override subphase default markup
  taskLabour?:         number     // total labour cost (qty × unit rate)
  taskMaterials?:      number     // total materials cost
  taskPlant?:          number     // total plant cost
  taskSubcontractor?:  number     // total subcontractor cost
  taskOther?:          number     // total other cost

  // Per-layer cost records — Construction Layer Editor
  // Key = FloorLayer.id; stores the 5-category cost recipe for each layer
  layerCosts?: Record<string, LayerCostRecord>

  // Assembly calculator result (sub-phases with a built assembly — see lib/built-
  // assemblies.ts) — saved from the embedded calculator in the properties panel while
  // tracing. When present, applyTakeoffData() builds the quote phase straight from these
  // costed lines instead of the generic flat-task path.
  assemblyResult?: { name: string; location: string; description: string; detail?: string; lines: CostedLine[]; vaultedCeiling?: boolean }

  // Electrics: the one "Electrical installation" item holds every point placed on the plan (so they save with the project like everything else),
  // and what the electrics calculator was last saved as. Its price comes from the calculator (assemblyResult), not from the points.
  /** What was typed into the assembly calculator at the last Save & Price, so it opens again as it was left. */
  assemblyCalcState?: CalcStateSnapshot
  /** Set only on the copy sent to a quote: this item is drawn as a calculator (picked after it was drawn, so it still carries the Build-up Type it started with) but was never Saved & Priced, so the quote makes an unpriced line for that calculator instead of pricing the old Build-up Type */
  unpricedCalc?: { canonicalId: string; name: string }
  /** set only on the copy sent to a quote, and only when the take-off has two or more levels: the name of the level this item was drawn on ("Ground floor"), so the quote's sub-phase says which floor it is */
  levelName?: string
  electricsSummary?: boolean
  electricPoints?: ElectricPoint[]
  electricsState?: unknown
  /** the plan's points (as room counts) when the calculator was last saved, to say when the plan has changed since */
  electricsPricedKey?: string

  // Plumbing & Heating: the one "Plumbing installation" item holds every fitting and radiator placed on the plan (so they save with the project) and what the Plumbing Installation calculator was last saved as.
  plumbSummary?: boolean
  plumbPoints?: PlumbPoint[]
  /** heating pipe runs drawn from the radiators and the boiler: sized, and their elbows and tees counted, from what they carry */
  plumbPipes?: PlumbPipe[]
  /** the age of the building, which sets the heat loss radiators are sized from */
  plumbAge?: BuildingAge
  /** the plan's fittings (as room counts and radiator sizes) when the calculator was last saved, to say when the plan has changed since */
  plumbPricedKey?: string
  /** the boiler / heating system: one item holding the Heating Plant calculator for the boiler marker, priced as its own line */
  boilerSummary?: boolean

  // Drainage & Services: the one "Drainage chambers and gullies" item holds every chamber, manhole, rodding eye, gully and connection placed on the plan (so they save with the project) and what the
  // Chambers, Gullies & Connections calculator was last saved as.
  drainSummary?: boolean
  drainPoints?: DrainPoint[]
  /** the plan's items (their kinds, references, depths and covers) when the calculator was last saved, to say when the plan has changed since */
  drainPricedKey?: string
  // Joinery & Fixtures: the one "Kitchen installation" item holds every kitchen drawn on the plan (its base and wall runs and the appliances clicked into place, so they save with the project) and what the
  // Kitchen Installation calculator was last saved as.
  kitchenSummary?: boolean
  kitchenList?: KitchenRef[]
  kitchenRuns?: KitchenRun[]
  kitchenPoints?: KitchenPoint[]
  /** the counts the drawing came to when the calculator was last saved, to say when the plan has changed since */
  kitchenPricedKey?: string
  // The symbol library (kitchen units, bathroom fittings, furniture placed on the plan): one hidden item holds them, so they save, undo and clear with the project. It is never listed, priced or sent itself.
  symbolSummary?: boolean
  planSymbols?: PlanSymbol[]
  /** which part of a wall or foundation the line you drew is: its outside face (the usual for an outside wall), its middle (a partition or a foundation) or its inside face. It moves where the wall or foundation is painted and measured from; lengths still come from the drawn line. */
  lineAlign?: 'outside' | 'centre' | 'inside'
  /** a drawing only: shown on the plan (and used for rooms and snapping) but not estimated: no calculator, not in the quote, not priced */
  /** Tiling Preparation (by room): what the drawing is for: the floor of a room, its walls, or both. A line is always walls; an area is the floor when not said. */
  prepScope?: 'floor' | 'walls' | 'both'
  notEstimated?: boolean
  /** a block and beam floor: which way its beams run on the plan ('vertical' = up and down, 'horizontal' = left to right); missing = across the shorter side */
  beamDir?: 'vertical' | 'horizontal'
  /** a roof structure: which way its joists run on the plan ('vertical' = up and down, 'horizontal' = left to right); unset = across the shorter side. The calculator's length is the side the joists are spaced along and its span the side they run along. */
  joistDir?: 'vertical' | 'horizontal'
  /** a flat roof structure: which way the fall runs relative to the joists ('along' them, firrings on the joists, the start; or 'across' them, firrings the other way) */
  fallDir?: 'along' | 'across'
  /** a flat roof structure: joists added by hand, clicked onto the roof (plan position); each is a full-span joist running the roof's joist direction, counted by the calculator */
  extraJoists?: { id: string; x: number; y: number }[]
  /** the radiators and suggested boiler size when the heating system was last priced, to say when the plan has changed since */
  boilerPricedKey?: string

  // Windows & Doors: the one "Windows and doors" item holds every door and window placed on a drawn wall (so they save with the project) and what the Windows & Doors calculator was last saved as.
  wdSummary?: boolean
  placedOpenings?: PlacedOpening[]
  /** the openings on the plan when the calculator was last saved, to say when the plan has changed since */
  wdPricedKey?: string
  /** the Windows or the Doors calculator's own item: it holds that calculator's saved price and state (the placed openings themselves stay on the one wdSummary item), and the openings on the plan when it was last saved */
  wdScopeSummary?: 'windows' | 'doors'
  /** the Structural Openings calculator's own item for the structural openings placed on the walls (kept in the same list of placed openings as the doors and windows, with kind 'structural'): made the first time its card is opened or saved */
  structSummary?: boolean
}

// ── Construction Layer Cost Records ──────────────────────────────────────────
// Each FloorLayer can carry a full 5-category cost recipe stored on TakeoffItem.layerCosts

export interface LayerLabourItem {
  id:          string
  trade:       string         // e.g. "Bricklayer", "Labourer"
  description: string
  qty:         number         // hours or days
  unit:        'hr' | 'day'
  rate:        number         // £ / hr or day
  outputRate?: number         // informational — m²/hr etc.
  total:       number         // qty × rate
}

export interface LayerMaterialItem {
  id:          string
  name:        string
  unit:        string         // m², m³, nr, lm, bag, tonne, kg, etc.
  qty:         number         // net quantity (before waste)
  unitCost:    number         // £ per unit
  wastePct:    number         // % waste allowance
  supplier?:   string
  description?: string
  total:       number         // qty × (1 + wastePct/100) × unitCost
}

export interface LayerPlantItem {
  id:        string
  name:      string
  unit:      string           // day | week | item | hr
  qty:       number
  hireRate:  number           // £ / unit
  total:     number
}

export interface LayerSubItem {
  id:          string
  trade:       string
  description: string
  basis:       'fixed' | 'per_unit'
  qty:         number
  unit:        string
  rate:        number
  total:       number
}

export interface LayerOtherItem {
  id:          string
  description: string
  unit:        string
  qty:         number
  unitCost:    number
  total:       number
}

export interface LayerCostRecord {
  labourItems:   LayerLabourItem[]
  materialItems: LayerMaterialItem[]
  plantItems:    LayerPlantItem[]
  subItems:      LayerSubItem[]
  otherItems:    LayerOtherItem[]
}

// ── Calibration ───────────────────────────────────────────────────────────────

export interface ScaleCalibration {
  /** meters per pixel */
  mpp: number
  /** human-readable description e.g. "1 : 100 (A3 print)" */
  label?: string
}

/** One plan in a take-off: its own picture (kept on this device, see lib/takeoff-sheet-images.ts) and its own scale. Drawings belong to the sheet they were drawn on. */
export interface TakeoffSheet {
  id:          string
  name:        string
  calibration: ScaleCalibration
  /** the scale has been set for this sheet (a new sheet starts at 1:100 until it is) */
  scaleSet:    boolean
  /** how many mm of paper one pixel of this plan's picture is, once known (a PDF page: always 25.4/144; a plain image: from the paper size the user said). The scale presets need it. */
  paperMmPerPx?: number
  /** the paper size name (A1 ...) when known, for display */
  paper?:      string
  /** the names given to the rooms the walls on this sheet make (each anchored to a point inside its room) */
  roomLabels?: RoomLabel[]
  /** rooms drawn on this sheet as shapes (not found from walls) */
  roomShapes?: DrawnRoomShape[]
  /** the room edges drawn on this sheet */
  roomEdges?: RoomEdge[]
  /** construction guides on this sheet (endless lines the drawing points snap to; on every level, never priced) */
  guides?: Guide[]
}

export const SCALE_PRESETS: { label: string; mpp: number }[] = [
  { label: '1:50  (A3)',   mpp: 0.05  / 50   },    // 1px ≈ 0.05m at 50dpi — approximate
  { label: '1:100 (A3)',   mpp: 0.10  / 50   },
  { label: '1:50  (A1)',   mpp: 0.05  / 96   },    // 1:50 on A1 at 96dpi
  { label: '1:100 (A1)',   mpp: 0.10  / 96   },
  { label: '1:200 (A1)',   mpp: 0.20  / 96   },
  { label: 'Custom…',      mpp: 0             },
]

// Better defaults: use sensible mpp values
// A3 at 96dpi ≈ 313×442px. 1:100 means 1mm on paper = 100mm real.
// At 96dpi, 1px = 0.265mm. At 1:100 scale: 1px = 26.5mm = 0.0265m
export const DEFAULT_MPP = 0.0265  // 1:100 scale, A3, 96dpi

// ── Top-level project state (persisted to localStorage) ──────────────────────

export interface TakeoffClient {
  id:          string
  name:        string
  email?:      string
  phone?:      string
  address?:    string
}

/** A level of the building (Foundations, Ground floor, First floor, Loft...), named by the user and kept bottom to top. Each drawing belongs to one level and only the showing level's drawings are shown and worked on. */
export interface TakeoffLevel {
  id: string
  name: string
  /** the wall height new walls drawn on this level start with, mm (blank = the usual height for the kind of wall) */
  heightMm?: number
}

export interface TakeoffProject {
  id:           string
  name:         string
  address:      string
  jobType:      string
  planImageUrl?: string  // data: URI or object URL (only a project from before sheets, until it is moved into Sheet 1)
  /** The plans (sheets) in this take-off. Empty/undefined until a plan is loaded. `calibration` below is always the ACTIVE sheet's scale. */
  sheets?:        TakeoffSheet[]
  activeSheetId?: string
  /** The levels of the building, bottom to top. Empty/undefined = no levels (everything is shown together, as before). A level applies to every sheet. */
  levels?:        TakeoffLevel[]
  activeLevelId?: string
  /** the saved quote this take-off was opened from (Open in Take-off on the quote): Send to Quote then goes back INTO that quote, adding the take-off's sub-phases to it */
  quoteId?:       string
  quoteRef?:      string
  /** measurements on the plan that were pulled in or out (o, plan pixels from the wall) or slid along their side (s), by measurement (see dimKey in Take-off) */
  dimAdjust?:     Record<string, { o?: number; s?: number }>
  calibration:  ScaleCalibration
  elements:     DrawnElement[]
  items:        TakeoffItem[]
  createdAt:    string
  updatedAt:    string
  // Optional enrichment fields
  clientId?:     string
  client?:       TakeoffClient   // snapshot at time of project creation/save
  projectName?:  string
  takeoffRef?:   string
  siteAddress?:  string
  /** room names for a take-off with no plan loaded yet (once there is a sheet they are kept on it) */
  roomLabels?:   RoomLabel[]
  roomShapes?:   DrawnRoomShape[]
  roomEdges?:    RoomEdge[]
  /** construction guides for a take-off with no plan loaded yet (once there is a sheet they are kept on it) */
  guides?:       Guide[]
}

// ── Export format ─────────────────────────────────────────────────────────────

export interface TakeoffExport {
  version:  1
  project:  Omit<TakeoffProject, 'planImageUrl'>  // exclude blob
  items:    TakeoffItem[]
  elements: DrawnElement[]
}

// ── Floor build-up types ──────────────────────────────────────────────────────

/** How a floor layer's quantity is derived from drawn geometry */
export type LayerQtyType =
  | 'area'       // qty = floor area (m²)
  | 'volume'     // qty = area × thickness ÷ 1000 (m³)
  | 'perimeter'  // qty = perimeter (lm)
  | 'ufh_pipe'   // qty = area ÷ (spacing mm ÷ 1000) × 1.15 overage (lm)
  | 'count'      // qty = 1 (nr) — e.g. manifold

/** A single layer within a floor build-up */
export interface FloorLayer {
  id:             string
  name:           string
  thickness:      number          // mm; 0 for area/perimeter/count items
  unit:           string          // display: 'm²' | 'm³' | 'lm' | 'nr'
  qtyType:        LayerQtyType
  spacing?:       number          // mm pipe/joist spacing — used by ufh_pipe
  description:    string          // estimator note / product description
  category:       'labour' | 'materials' | 'plant' | 'other'
  defaultEnabled: boolean
}

/** A complete UK floor build-up specification */
export interface FloorMakeup {
  id:                string
  name:              string
  clientDescription: string       // client-facing line for the quote
  layers:            FloorLayer[]
  labourHrsPerM2:    number       // indicative hours/m² for labour pricing
  wastePercent:      number       // % waste to add to material quantities
}

/** UK-standard domestic floor build-up types */
export const FLOOR_MAKEUPS: FloorMakeup[] = [
  {
    id: 'block_beam',
    name: 'Block and Beam Floor',
    clientDescription:
      'Supply and install block and beam suspended floor including compacted hardcore sub-base, sand blinding, DPM, PIR insulation and sand:cement screed finish, ready to receive final floor covering.',
    labourHrsPerM2: 2.8,
    wastePercent: 10,
    layers: [
      { id: 'hardcore',    name: 'Hardcore sub-base',        thickness: 200, unit: 'm³', qtyType: 'volume',   description: 'Compacted MOT Type 1 hardcore',                         category: 'materials', defaultEnabled: true  },
      { id: 'sand_blind',  name: 'Sand blinding',            thickness: 50,  unit: 'm²', qtyType: 'area',     description: 'Sand blinding layer to hardcore',                        category: 'materials', defaultEnabled: true  },
      { id: 'dpm',         name: 'DPC / DPM',                thickness: 0,   unit: 'm²', qtyType: 'area',     description: '1200g polythene DPM',                                    category: 'materials', defaultEnabled: true  },
      { id: 'beam_block',  name: 'Beam and block structure', thickness: 225, unit: 'm²', qtyType: 'area',     description: 'Pre-stressed T-beams with dense concrete block infill',   category: 'materials', defaultEnabled: true  },
      { id: 'insulation',  name: 'PIR insulation',           thickness: 100, unit: 'm²', qtyType: 'area',     description: '100mm rigid PIR boards (Part L compliant)',               category: 'materials', defaultEnabled: true  },
      { id: 'screed',      name: 'Sand:cement screed',       thickness: 65,  unit: 'm²', qtyType: 'area',     description: '65mm sand:cement floor screed',                           category: 'materials', defaultEnabled: true  },
      { id: 'floor_finish',name: 'Floor finish allowance',   thickness: 0,   unit: 'm²', qtyType: 'area',     description: 'PC sum — client to specify floor finish',                 category: 'other',     defaultEnabled: true  },
    ],
  },
  {
    id: 'concrete_slab',
    name: 'Concrete Slab Floor',
    clientDescription:
      'Supply and install reinforced concrete ground floor slab including sub-base preparation, DPM, PIR insulation and screed finish, ready to receive final floor covering.',
    labourHrsPerM2: 3.2,
    wastePercent: 10,
    layers: [
      { id: 'hardcore',    name: 'Hardcore sub-base',        thickness: 150, unit: 'm³', qtyType: 'volume',   description: 'Compacted MOT Type 1 hardcore',                         category: 'materials', defaultEnabled: true  },
      { id: 'sand_blind',  name: 'Sand blinding',            thickness: 50,  unit: 'm²', qtyType: 'area',     description: 'Sand blinding layer',                                    category: 'materials', defaultEnabled: true  },
      { id: 'dpm',         name: 'DPC / DPM',                thickness: 0,   unit: 'm²', qtyType: 'area',     description: '1200g polythene DPM',                                    category: 'materials', defaultEnabled: true  },
      { id: 'insulation',  name: 'PIR insulation',           thickness: 100, unit: 'm²', qtyType: 'area',     description: '100mm rigid PIR boards (Part L compliant)',               category: 'materials', defaultEnabled: true  },
      { id: 'concrete',    name: 'Concrete slab',            thickness: 150, unit: 'm³', qtyType: 'volume',   description: 'C25/30 reinforced concrete slab with A142 mesh',          category: 'materials', defaultEnabled: true  },
      { id: 'screed',      name: 'Sand:cement screed',       thickness: 65,  unit: 'm²', qtyType: 'area',     description: '65mm sand:cement floor screed',                           category: 'materials', defaultEnabled: true  },
      { id: 'floor_finish',name: 'Floor finish allowance',   thickness: 0,   unit: 'm²', qtyType: 'area',     description: 'PC sum — client to specify floor finish',                 category: 'other',     defaultEnabled: true  },
    ],
  },
  {
    id: 'suspended_timber',
    name: 'Suspended Timber Floor',
    clientDescription:
      'Supply and install suspended timber floor including sleeper walls, DPC, C16 timber joists, mineral wool insulation, vapour control layer and T&G chipboard decking, ready to receive final floor covering.',
    labourHrsPerM2: 3.5,
    wastePercent: 12,
    layers: [
      { id: 'sleeper_walls',name: 'Honeycomb sleeper walls', thickness: 0,   unit: 'lm', qtyType: 'perimeter',description: 'Half-brick honeycomb sleeper walls at DPC level',          category: 'materials', defaultEnabled: true  },
      { id: 'dpc',          name: 'DPC to sleeper walls',    thickness: 0,   unit: 'lm', qtyType: 'perimeter',description: 'DPC strip to all sleeper walls',                          category: 'materials', defaultEnabled: true  },
      { id: 'joists',       name: 'Timber floor joists',     thickness: 200, unit: 'm²', qtyType: 'area',     description: '50×200 C16 joists at 400mm centres',                     category: 'materials', defaultEnabled: true  },
      { id: 'insulation',   name: 'Mineral wool insulation', thickness: 200, unit: 'm²', qtyType: 'area',     description: '200mm mineral wool between joists (Part L)',              category: 'materials', defaultEnabled: true  },
      { id: 'vcl',          name: 'Vapour control layer',    thickness: 0,   unit: 'm²', qtyType: 'area',     description: 'Polythene VCL over joists',                               category: 'materials', defaultEnabled: true  },
      { id: 'chipboard',    name: 'T&G chipboard deck',      thickness: 22,  unit: 'm²', qtyType: 'area',     description: '22mm T&G moisture-resistant P5 chipboard',                category: 'materials', defaultEnabled: true  },
      { id: 'floor_finish', name: 'Floor finish allowance',  thickness: 0,   unit: 'm²', qtyType: 'area',     description: 'PC sum — client to specify floor finish',                 category: 'other',     defaultEnabled: true  },
    ],
  },
  {
    id: 'insulated_concrete',
    name: 'Insulated Concrete Floor',
    clientDescription:
      'Supply and install insulated concrete floor slab including sub-base preparation, DPM, high-performance PIR insulation and screed finish, ready to receive final floor covering.',
    labourHrsPerM2: 3.5,
    wastePercent: 10,
    layers: [
      { id: 'hardcore',    name: 'Hardcore sub-base',        thickness: 150, unit: 'm³', qtyType: 'volume',   description: 'Compacted MOT Type 1 hardcore',                         category: 'materials', defaultEnabled: true  },
      { id: 'sand_blind',  name: 'Sand blinding',            thickness: 50,  unit: 'm²', qtyType: 'area',     description: 'Sand blinding layer',                                    category: 'materials', defaultEnabled: true  },
      { id: 'dpm',         name: 'DPC / DPM',                thickness: 0,   unit: 'm²', qtyType: 'area',     description: '1200g polythene DPM',                                    category: 'materials', defaultEnabled: true  },
      { id: 'insulation',  name: 'PIR insulation',           thickness: 150, unit: 'm²', qtyType: 'area',     description: '150mm rigid PIR — enhanced Part L compliance',            category: 'materials', defaultEnabled: true  },
      { id: 'concrete',    name: 'Concrete slab',            thickness: 100, unit: 'm³', qtyType: 'volume',   description: 'C25 concrete slab on insulation',                         category: 'materials', defaultEnabled: true  },
      { id: 'screed',      name: 'Sand:cement screed',       thickness: 65,  unit: 'm²', qtyType: 'area',     description: '65mm sand:cement floor screed',                           category: 'materials', defaultEnabled: true  },
      { id: 'floor_finish',name: 'Floor finish allowance',   thickness: 0,   unit: 'm²', qtyType: 'area',     description: 'PC sum — client to specify floor finish',                 category: 'other',     defaultEnabled: true  },
    ],
  },
  {
    id: 'screeded_floor',
    name: 'Screeded Floor',
    clientDescription:
      'Supply and apply sand:cement screed to existing structural floor, including surface preparation and bonding treatment, ready to receive final floor covering.',
    labourHrsPerM2: 1.2,
    wastePercent: 8,
    layers: [
      { id: 'preparation', name: 'Surface preparation',      thickness: 0,   unit: 'm²', qtyType: 'area',     description: 'Clean, prime and prepare existing floor surface',         category: 'labour',    defaultEnabled: true  },
      { id: 'bonding',     name: 'Bonding agent',            thickness: 0,   unit: 'm²', qtyType: 'area',     description: 'SBR bonding agent to existing slab',                     category: 'materials', defaultEnabled: true  },
      { id: 'screed',      name: 'Sand:cement screed',       thickness: 65,  unit: 'm²', qtyType: 'area',     description: '65mm sand:cement screed (1:3.5 mix)',                    category: 'materials', defaultEnabled: true  },
      { id: 'floor_finish',name: 'Floor finish allowance',   thickness: 0,   unit: 'm²', qtyType: 'area',     description: 'PC sum — client to specify floor finish',                 category: 'other',     defaultEnabled: true  },
    ],
  },
  {
    id: 'ufh_screed',
    name: 'Screed with Underfloor Heating',
    clientDescription:
      'Supply and install underfloor heating system including UFH pipework, manifold, controls and specialist screed finish, ready to receive final floor covering.',
    labourHrsPerM2: 2.0,
    wastePercent: 10,
    layers: [
      { id: 'preparation', name: 'Surface preparation',      thickness: 0,   unit: 'm²', qtyType: 'area',     description: 'Clean and prepare existing floor surface',                category: 'labour',    defaultEnabled: true  },
      { id: 'edge_strip',  name: 'Edge insulation strip',    thickness: 10,  unit: 'lm', qtyType: 'perimeter',description: '10mm perimeter edge insulation strip',                    category: 'materials', defaultEnabled: true  },
      { id: 'ufh_pipe',    name: 'UFH pipework',             thickness: 0,   unit: 'lm', qtyType: 'ufh_pipe', description: '16mm PERT-AL-PERT UFH pipe at 200mm centres', spacing: 200, category: 'materials', defaultEnabled: true },
      { id: 'manifold',    name: 'UFH manifold & controls',  thickness: 0,   unit: 'nr', qtyType: 'count',    description: 'Stainless manifold, actuators, thermostat & controls',    category: 'materials', defaultEnabled: true  },
      { id: 'screed',      name: 'Liquid screed (UFH grade)',thickness: 75,  unit: 'm²', qtyType: 'area',     description: '75mm calcium sulphate liquid screed',                    category: 'materials', defaultEnabled: true  },
      { id: 'floor_finish',name: 'Floor finish allowance',   thickness: 0,   unit: 'm²', qtyType: 'area',     description: 'PC sum — client to specify floor finish',                 category: 'other',     defaultEnabled: true  },
    ],
  },
  {
    id: 'floor_overlay',
    name: 'Existing Floor Overlay',
    clientDescription:
      'Supply and apply self-levelling compound to existing floor, including surface preparation and priming, ready to receive final floor covering.',
    labourHrsPerM2: 0.8,
    wastePercent: 8,
    layers: [
      { id: 'preparation', name: 'Surface preparation',      thickness: 0,   unit: 'm²', qtyType: 'area',     description: 'Clean, prime and prepare existing floor',                 category: 'labour',    defaultEnabled: true  },
      { id: 'self_level',  name: 'Self-levelling compound',  thickness: 10,  unit: 'm²', qtyType: 'area',     description: '10mm self-levelling compound (Ardex or similar)',         category: 'materials', defaultEnabled: true  },
      { id: 'floor_finish',name: 'Floor finish allowance',   thickness: 0,   unit: 'm²', qtyType: 'area',     description: 'PC sum — client to specify floor finish',                 category: 'other',     defaultEnabled: true  },
    ],
  },
]

// ── Wall build-up types ───────────────────────────────────────────────────────

export const WALL_MAKEUPS: FloorMakeup[] = [
  {
    id: 'cav_wall_partial',
    name: 'Cavity Wall – Partial Fill',
    clientDescription:
      'Supply and build cavity wall construction with 102.5mm facing brick outer leaf, 75mm partial-fill mineral wool cavity batts, stainless wall ties and 100mm blockwork inner leaf, including DPC at base of wall, ready to receive internal finishes.',
    labourHrsPerM2: 3.5,
    wastePercent: 10,
    layers: [
      { id: 'w_labour',       name: 'Brickwork & blockwork labour',          thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Labour – build outer brick leaf, cavity, inner block leaf',           category: 'labour',    defaultEnabled: true  },
      { id: 'w_outer_brick',  name: 'Outer leaf brickwork 102.5mm',          thickness: 102, unit: 'm²', qtyType: 'area',      description: 'Facing brickwork 102.5mm (client to specify brick type & bond)',      category: 'materials', defaultEnabled: true  },
      { id: 'w_cavity_batt',  name: 'Cavity insulation – partial fill 75mm', thickness: 75,  unit: 'm²', qtyType: 'area',      description: 'Rockwool or Knauf partial-fill cavity batts 75mm (Part L compliant)', category: 'materials', defaultEnabled: true  },
      { id: 'w_wall_ties',    name: 'Stainless steel wall ties',             thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'SS double-triangle wall ties at 900×450mm centres',                  category: 'materials', defaultEnabled: true  },
      { id: 'w_inner_block',  name: 'Inner leaf blockwork 100mm',            thickness: 100, unit: 'm²', qtyType: 'area',      description: '7.3N/mm² medium-density concrete block 100mm',                      category: 'materials', defaultEnabled: true  },
      { id: 'w_dpc',          name: 'DPC to base of wall',                   thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: '112mm polythene DPC at base of cavity wall',                         category: 'materials', defaultEnabled: true  },
    ],
  },
  {
    id: 'cav_wall_full',
    name: 'Cavity Wall – Full Fill',
    clientDescription:
      'Supply and build cavity wall with 102.5mm facing brick outer leaf, full-fill mineral wool cavity insulation, stainless wall ties and 100mm blockwork inner leaf, including DPC at base, ready to receive internal finishes.',
    labourHrsPerM2: 3.5,
    wastePercent: 10,
    layers: [
      { id: 'cwf_labour',      name: 'Brickwork & blockwork labour',          thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Labour – build outer brick, full-fill cavity, inner block',          category: 'labour',    defaultEnabled: true  },
      { id: 'cwf_outer_brick', name: 'Outer leaf brickwork 102.5mm',          thickness: 102, unit: 'm²', qtyType: 'area',      description: 'Facing brickwork 102.5mm (client to specify brick type)',            category: 'materials', defaultEnabled: true  },
      { id: 'cwf_full_fill',   name: 'Full-fill mineral wool batts 100mm',    thickness: 100, unit: 'm²', qtyType: 'area',      description: 'Full-fill mineral wool cavity batts 100mm (Part L compliant)',       category: 'materials', defaultEnabled: true  },
      { id: 'cwf_wall_ties',   name: 'Stainless steel wall ties',             thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'SS wall ties at 900×450mm centres',                                 category: 'materials', defaultEnabled: true  },
      { id: 'cwf_inner_block', name: 'Inner leaf blockwork 100mm',            thickness: 100, unit: 'm²', qtyType: 'area',      description: '7.3N/mm² medium-density concrete block 100mm',                      category: 'materials', defaultEnabled: true  },
      { id: 'cwf_dpc',         name: 'DPC to base of wall',                   thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: '112mm polythene DPC at base of cavity wall',                         category: 'materials', defaultEnabled: true  },
    ],
  },
  {
    id: 'solid_brick_225',
    name: 'Solid Brick 225mm',
    clientDescription:
      'Supply and build solid brick 225mm wall with insulated internal dry-lining, DPC and associated work, ready to receive finishes.',
    labourHrsPerM2: 4.0,
    wastePercent: 10,
    layers: [
      { id: 'sb_labour',      name: 'Brickwork labour',                      thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Labour – build 225mm solid brick wall',                             category: 'labour',    defaultEnabled: true  },
      { id: 'sb_brickwork',   name: 'Solid brickwork 225mm',                 thickness: 225, unit: 'm²', qtyType: 'area',      description: 'Engineering or facing brick 225mm solid wall',                      category: 'materials', defaultEnabled: true  },
      { id: 'sb_dpc',         name: 'DPC to base of wall',                   thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: 'Polythene DPC at base of wall',                                      category: 'materials', defaultEnabled: true  },
      { id: 'sb_dry_lining',  name: 'Insulated dry-lining (internal) 72mm',  thickness: 72,  unit: 'm²', qtyType: 'area',      description: '50mm PIR insulated plasterboard dry-lining to internal face',        category: 'materials', defaultEnabled: true  },
    ],
  },
  {
    id: 'timber_frame_wall',
    name: 'Timber Frame Wall',
    clientDescription:
      'Supply and erect timber frame wall including treated sole plate, 140×38mm C16 studwork at 400/600mm centres, mineral wool insulation, OSB sheathing, vapour control layer and breather membrane externally, ready to receive cladding and internal finishes.',
    labourHrsPerM2: 2.8,
    wastePercent: 12,
    layers: [
      { id: 'tfw_labour',     name: 'Frame erection labour',                 thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Labour – erect stud frame, insulate, board and membrane',           category: 'labour',    defaultEnabled: true  },
      { id: 'tfw_sole_plate', name: 'Sole plate treated timber',             thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: '75×50mm treated timber sole plate with DPC underneath',             category: 'materials', defaultEnabled: true  },
      { id: 'tfw_studs',      name: 'Timber studwork 140×38 C16',            thickness: 140, unit: 'm²', qtyType: 'area',      description: '140×38mm C16 timber studs at 400mm or 600mm centres',              category: 'materials', defaultEnabled: true  },
      { id: 'tfw_insulation', name: 'Mineral wool insulation 140mm',         thickness: 140, unit: 'm²', qtyType: 'area',      description: '140mm mineral wool between studs (Part L compliant)',               category: 'materials', defaultEnabled: true  },
      { id: 'tfw_osb',        name: 'OSB structural sheathing 11mm',         thickness: 11,  unit: 'm²', qtyType: 'area',      description: '11mm OSB3 structural sheathing to external face',                   category: 'materials', defaultEnabled: true  },
      { id: 'tfw_vcl',        name: 'Vapour control layer',                  thickness: 0,   unit: 'm²', qtyType: 'area',      description: '500g polythene VCL to warm side of insulation',                     category: 'materials', defaultEnabled: true  },
      { id: 'tfw_membrane',   name: 'Breather membrane',                     thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Tyvek or similar breather membrane to external face',               category: 'materials', defaultEnabled: true  },
    ],
  },
  {
    id: 'blockwork_100',
    name: 'Concrete Blockwork 100mm',
    clientDescription:
      'Supply and build 100mm dense concrete blockwork partition or external leaf with associated DPC, mortar and sundries, ready to receive finishes.',
    labourHrsPerM2: 2.2,
    wastePercent: 8,
    layers: [
      { id: 'bk_labour',      name: 'Blockwork labour',                      thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Labour – build 100mm concrete blockwork wall',                      category: 'labour',    defaultEnabled: true  },
      { id: 'bk_blocks',      name: 'Dense concrete blocks 100mm',           thickness: 100, unit: 'm²', qtyType: 'area',      description: '7.3N/mm² dense concrete block 100mm, mortar-set',                  category: 'materials', defaultEnabled: true  },
      { id: 'bk_dpc',         name: 'DPC to base of wall',                   thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: 'Polythene DPC at base of blockwork wall',                            category: 'materials', defaultEnabled: true  },
    ],
  },
]

// ── Foundation build-up types ─────────────────────────────────────────────────

export const FOUNDATION_MAKEUPS: FloorMakeup[] = [
  {
    id: 'strip_found',
    name: 'Strip Foundation (Traditional)',
    clientDescription:
      'Excavate trenches to required depth, lay mass concrete strip foundations to structural engineer\'s design, build blockwork from foundation to DPC level including all associated earthwork and make-good.',
    labourHrsPerM2: 0,
    wastePercent: 10,
    layers: [
      { id: 'sf_excavation',  name: 'Trench excavation',                     thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: 'Machine & hand excavate foundation trench (rate per lm of wall run)', category: 'labour',    defaultEnabled: true  },
      { id: 'sf_concrete',    name: 'Mass concrete C15/20',                  thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: 'Mass concrete strip foundation (rate per lm, includes concrete volume)', category: 'materials', defaultEnabled: true  },
      { id: 'sf_blockwork',   name: 'Blockwork to DPC level',                thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: 'Solid concrete blockwork from foundation to DPC level',              category: 'materials', defaultEnabled: true  },
      { id: 'sf_dpc',         name: 'DPC at floor level',                    thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: 'Polythene DPC at ground floor slab / screed level',                  category: 'materials', defaultEnabled: true  },
      { id: 'sf_backfill',    name: 'Backfill & compaction',                 thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: 'Backfill trench sides, compact and make good',                       category: 'labour',    defaultEnabled: true  },
    ],
  },
  {
    id: 'trench_fill',
    name: 'Trench Fill Foundation',
    clientDescription:
      'Excavate trenches and fill with mass concrete to within 150mm of finished ground level, including all associated earthwork, DPC and make-good.',
    labourHrsPerM2: 0,
    wastePercent: 10,
    layers: [
      { id: 'trf_excavation', name: 'Trench excavation',                     thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: 'Machine excavate trench to required depth (rate per lm)',            category: 'labour',    defaultEnabled: true  },
      { id: 'trf_concrete',   name: 'Trench fill concrete C25',              thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: 'Trench fill mass concrete C25 (rate per lm, includes volume)',       category: 'materials', defaultEnabled: true  },
      { id: 'trf_dpc',        name: 'DPC at ground floor level',             thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: 'Polythene DPC strip at ground floor level',                          category: 'materials', defaultEnabled: true  },
    ],
  },
  {
    id: 'raft_found',
    name: 'Raft Foundation',
    clientDescription:
      'Supply and construct reinforced concrete raft foundation including bulk excavation, 150mm compacted hardcore, DPM, EPS edge insulation, A393 reinforcement mesh and C30 concrete raft slab.',
    labourHrsPerM2: 3.5,
    wastePercent: 10,
    layers: [
      { id: 'rf_excavation',  name: 'Bulk excavation & formation',           thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Bulk excavation and trim to formation level',                       category: 'labour',    defaultEnabled: true  },
      { id: 'rf_hardcore',    name: 'Hardcore sub-base 150mm',               thickness: 150, unit: 'm³', qtyType: 'volume',    description: 'Compacted MOT Type 1 hardcore 150mm',                               category: 'materials', defaultEnabled: true  },
      { id: 'rf_blinding',    name: 'Sand blinding 50mm',                    thickness: 50,  unit: 'm²', qtyType: 'area',      description: 'Sand blinding layer to hardcore',                                    category: 'materials', defaultEnabled: true  },
      { id: 'rf_dpm',         name: 'DPM',                                   thickness: 0,   unit: 'm²', qtyType: 'area',      description: '1200g polythene DPM',                                               category: 'materials', defaultEnabled: true  },
      { id: 'rf_edge_ins',    name: 'EPS edge insulation 100mm',             thickness: 100, unit: 'lm', qtyType: 'perimeter', description: 'EPS edge insulation board 100mm to perimeter upstand',               category: 'materials', defaultEnabled: true  },
      { id: 'rf_mesh',        name: 'Reinforcement mesh A393',               thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'A393 fabric reinforcement mesh (2 layers as required)',             category: 'materials', defaultEnabled: true  },
      { id: 'rf_concrete',    name: 'Concrete raft C30 (200mm)',             thickness: 200, unit: 'm³', qtyType: 'volume',    description: 'C30/37 concrete raft slab 200mm minimum thickness',                 category: 'materials', defaultEnabled: true  },
    ],
  },
  {
    id: 'pad_found',
    name: 'Pad Foundations',
    clientDescription:
      'Excavate individual pad positions, form formwork, place reinforcement cage and pour C30 concrete pad foundations to structural engineer\'s design.',
    labourHrsPerM2: 4.0,
    wastePercent: 12,
    layers: [
      { id: 'pf_excavation',  name: 'Excavation to pad positions',           thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Excavate each pad position (qty = overall foundation zone m²)',    category: 'labour',    defaultEnabled: true  },
      { id: 'pf_blinding',    name: 'Blinding concrete 75mm',                thickness: 75,  unit: 'm³', qtyType: 'volume',    description: 'C10 blinding concrete 75mm to pad base',                            category: 'materials', defaultEnabled: true  },
      { id: 'pf_formwork',    name: 'Formwork to pads',                      thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Plywood formwork to sides of pads',                                 category: 'materials', defaultEnabled: true  },
      { id: 'pf_rebar',       name: 'Reinforcement cage',                    thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Steel reinforcement cage to SE design (adjust qty for pad count)',  category: 'materials', defaultEnabled: true  },
      { id: 'pf_concrete',    name: 'Pad concrete C30',                      thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'C30 structural concrete to pad foundations',                        category: 'materials', defaultEnabled: true  },
    ],
  },
  {
    id: 'piled_found',
    name: 'Piled Foundation',
    clientDescription:
      'Install CFA or mini-piles to structural engineer\'s design, including pile caps, ring beam / ground beam and associated DPM.',
    labourHrsPerM2: 0,
    wastePercent: 5,
    layers: [
      { id: 'pl_piling',      name: 'Piling works (sub-contract)',           thickness: 0,   unit: 'nr', qtyType: 'count',     description: 'CFA or mini-pile installation — specialist sub-contractor (adjust nr)', category: 'other',    defaultEnabled: true  },
      { id: 'pl_pile_caps',   name: 'Pile caps concrete',                    thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Reinforced concrete pile caps to SE design',                        category: 'materials', defaultEnabled: true  },
      { id: 'pl_ring_beam',   name: 'Ring beam / ground beam',               thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: 'Reinforced concrete ring or ground beam perimeter',                  category: 'materials', defaultEnabled: true  },
      { id: 'pl_dpm',         name: 'DPM to beam zone',                      thickness: 0,   unit: 'm²', qtyType: 'area',      description: '1200g polythene DPM',                                               category: 'materials', defaultEnabled: true  },
    ],
  },
]

// ── Plastering & Boarding build-up types ──────────────────────────────────────

export const PLASTER_MAKEUPS: FloorMakeup[] = [
  {
    id: 'dot_dab',
    name: 'Dot & Dab Plasterboard (to masonry)',
    clientDescription:
      'Supply and fix 12.5mm tapered-edge plasterboard to masonry walls using adhesive dabs, including skim finish plaster, scrim tape and all associated surface preparation.',
    labourHrsPerM2: 0.9,
    wastePercent: 10,
    layers: [
      { id: 'dd_prep',        name: 'Surface preparation',                   thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Clean, dust and PVA prime masonry surface',                         category: 'labour',    defaultEnabled: true  },
      { id: 'dd_adhesive',    name: 'Plasterboard adhesive (dabs)',          thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Thistle Bond-It or Gyproc Dri-Wall adhesive dabs',                  category: 'materials', defaultEnabled: true  },
      { id: 'dd_board',       name: 'Plasterboard 12.5mm',                   thickness: 12,  unit: 'm²', qtyType: 'area',      description: 'Gyproc Wallboard 12.5mm tapered-edge',                              category: 'materials', defaultEnabled: true  },
      { id: 'dd_tape',        name: 'Joint scrim tape & compound',           thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Paper tape and jointing compound to all joints and angles',          category: 'materials', defaultEnabled: true  },
      { id: 'dd_skim',        name: 'Finish plaster skim 2mm',               thickness: 2,   unit: 'm²', qtyType: 'area',      description: 'Thistle MultiFinish skim coat approx 2mm',                          category: 'materials', defaultEnabled: true  },
    ],
  },
  {
    id: 'skim_only',
    name: 'Skim Coat (to existing surface)',
    clientDescription:
      'Supply and apply finish plaster skim coat to existing plasterboard or bonded masonry surface, including surface preparation and PVA bonding.',
    labourHrsPerM2: 0.5,
    wastePercent: 8,
    layers: [
      { id: 'sk_prep',        name: 'Surface preparation & PVA bond',        thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Prepare existing surface, apply PVA bonding agent',                category: 'labour',    defaultEnabled: true  },
      { id: 'sk_skim',        name: 'Finish plaster skim 2mm',               thickness: 2,   unit: 'm²', qtyType: 'area',      description: 'Thistle MultiFinish skim coat — 2 coats to 2mm',                    category: 'materials', defaultEnabled: true  },
    ],
  },
  {
    id: 'metal_stud_partition',
    name: 'Metal Stud Partition',
    clientDescription:
      'Supply and erect metal stud partition including floor and ceiling track, 70mm studs at 600mm centres, 50mm acoustic mineral wool, 12.5mm plasterboard to both faces and skim finish.',
    labourHrsPerM2: 1.2,
    wastePercent: 10,
    layers: [
      { id: 'ms_labour',      name: 'Partition erection labour',             thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Labour – erect stud, board both faces and skim finish',             category: 'labour',    defaultEnabled: true  },
      { id: 'ms_track',       name: 'Floor & ceiling track 48mm',            thickness: 0,   unit: 'lm', qtyType: 'perimeter', description: 'Knauf or British Gypsum 48mm steel floor / ceiling track',           category: 'materials', defaultEnabled: true  },
      { id: 'ms_studs',       name: 'Metal studs 70mm',                      thickness: 70,  unit: 'm²', qtyType: 'area',      description: '70mm metal studs at 600mm centres',                                 category: 'materials', defaultEnabled: true  },
      { id: 'ms_insulation',  name: 'Acoustic mineral wool 50mm',            thickness: 50,  unit: 'm²', qtyType: 'area',      description: '50mm Knauf Earthwool acoustic mineral wool between studs',           category: 'materials', defaultEnabled: true  },
      { id: 'ms_board_a',     name: 'Plasterboard 12.5mm (face A)',          thickness: 12,  unit: 'm²', qtyType: 'area',      description: '12.5mm Gyproc Wallboard to one face',                               category: 'materials', defaultEnabled: true  },
      { id: 'ms_board_b',     name: 'Plasterboard 12.5mm (face B)',          thickness: 12,  unit: 'm²', qtyType: 'area',      description: '12.5mm Gyproc Wallboard to other face',                             category: 'materials', defaultEnabled: true  },
      { id: 'ms_skim',        name: 'Scrim tape & skim both faces',          thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Scrim, tape and Thistle MultiFinish skim coat — both faces',         category: 'materials', defaultEnabled: true  },
    ],
  },
  {
    id: 'wet_plaster_two_coat',
    name: 'Wet Plaster Two-coat',
    clientDescription:
      'Supply and apply traditional two-coat wet plaster system: 11mm sand:cement scratch coat and 2mm Thistle finish coat to masonry backgrounds, ready to decorate.',
    labourHrsPerM2: 1.4,
    wastePercent: 12,
    layers: [
      { id: 'wp_prep',        name: 'Surface preparation & dubbing',         thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Clean surface, dub out voids, fix angle beads and render stops',    category: 'labour',    defaultEnabled: true  },
      { id: 'wp_scratch',     name: 'Scratch coat sand:cement 11mm',         thickness: 11,  unit: 'm³', qtyType: 'volume',    description: 'Sand:cement scratch coat 11mm to masonry (1:3 mix)',                category: 'materials', defaultEnabled: true  },
      { id: 'wp_finish',      name: 'Finish coat Thistle 2mm',               thickness: 2,   unit: 'm²', qtyType: 'area',      description: 'Thistle MultiFinish 2mm finish coat',                               category: 'materials', defaultEnabled: true  },
    ],
  },
  {
    id: 'ext_render_three_coat',
    name: 'External Render Three-coat',
    clientDescription:
      'Supply and apply three-coat external render system to masonry: key / bonding coat, 11mm sand:cement render base coat, 6mm float coat and through-colour silicone or monocouche finish coat.',
    labourHrsPerM2: 1.8,
    wastePercent: 12,
    layers: [
      { id: 'er_prep',        name: 'Surface preparation & key coat',        thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Clean masonry, apply bonding agent / key coat, fix render beads',   category: 'labour',    defaultEnabled: true  },
      { id: 'er_base_coat',   name: 'Render base coat (sand:cement) 11mm',   thickness: 11,  unit: 'm³', qtyType: 'volume',    description: 'Sand:cement render base coat 11mm',                                 category: 'materials', defaultEnabled: true  },
      { id: 'er_float',       name: 'Float coat 6mm',                        thickness: 6,   unit: 'm²', qtyType: 'area',      description: 'Float and scratch render coat 6mm',                                 category: 'materials', defaultEnabled: true  },
      { id: 'er_finish',      name: 'Finish coat (silicone render)',          thickness: 0,   unit: 'm²', qtyType: 'area',      description: 'Through-colour silicone render or monocouche finish coat',           category: 'materials', defaultEnabled: true  },
    ],
  },
]

// ── Dwarf Load-Bearing Wall build-ups ─────────────────────────────────────────
// All layers use qtyType:'perimeter' so quantities are calculated from the
// drawn wall length (linear metres).  Toggleable items default to false so
// the user only pays for what they select.

export const DWARF_WALL_MAKEUPS: FloorMakeup[] = [
  {
    id:   'dwarf_block100',
    name: 'Dwarf Wall – 100mm Blockwork',
    clientDescription: 'Supply and build 100mm concrete blockwork dwarf wall including strip foundation, DPC, pointing and coping, ready to receive structure above.',
    labourHrsPerM2: 0, wastePercent: 10,
    layers: [
      { id: 'dw100_setout',    name: 'Set out & excavate foundation',       thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Set out wall line, excavate strip foundation trench',           category: 'labour',    defaultEnabled: true  },
      { id: 'dw100_concrete',  name: 'Concrete strip foundation',           thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'C20/25 concrete foundation (rate per lm)',                       category: 'materials', defaultEnabled: true  },
      { id: 'dw100_fnd_block', name: 'Foundation blockwork to DPC',         thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Dense concrete blockwork from foundation to DPC level',          category: 'materials', defaultEnabled: true  },
      { id: 'dw100_dpc',       name: 'DPC course',                          thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Polythene or engineering brick DPC at required level',            category: 'materials', defaultEnabled: true  },
      { id: 'dw100_masonry',   name: '100mm blockwork dwarf wall',          thickness: 0, unit: 'lm', qtyType: 'perimeter', description: '100mm concrete blockwork courses to specified height',            category: 'materials', defaultEnabled: true  },
      { id: 'dw100_labour',    name: 'Bricklaying / blockwork labour',      thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Labour to build dwarf wall including pointing and finishing',     category: 'labour',    defaultEnabled: true  },
      { id: 'dw100_coping',    name: 'Coping stones / capping',             thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Precast concrete or natural stone coping to top of wall',        category: 'materials', defaultEnabled: false },
    ],
  },
  {
    id:   'dwarf_block215',
    name: 'Dwarf Wall – 215mm Blockwork',
    clientDescription: 'Supply and build 215mm solid concrete blockwork dwarf wall including strip foundation, DPC, pointing and coping.',
    labourHrsPerM2: 0, wastePercent: 10,
    layers: [
      { id: 'dw215_setout',    name: 'Set out & excavate foundation',       thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Set out wall line, excavate strip foundation trench',           category: 'labour',    defaultEnabled: true  },
      { id: 'dw215_concrete',  name: 'Concrete strip foundation',           thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'C20/25 concrete foundation (rate per lm)',                       category: 'materials', defaultEnabled: true  },
      { id: 'dw215_fnd_block', name: 'Foundation blockwork to DPC',         thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Dense concrete blockwork from foundation to DPC level',          category: 'materials', defaultEnabled: true  },
      { id: 'dw215_dpc',       name: 'DPC course',                          thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Polythene or engineering brick DPC at required level',            category: 'materials', defaultEnabled: true  },
      { id: 'dw215_masonry',   name: '215mm blockwork dwarf wall',          thickness: 0, unit: 'lm', qtyType: 'perimeter', description: '215mm solid blockwork courses to specified height',               category: 'materials', defaultEnabled: true  },
      { id: 'dw215_labour',    name: 'Bricklaying / blockwork labour',      thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Labour to build dwarf wall including pointing and finishing',     category: 'labour',    defaultEnabled: true  },
      { id: 'dw215_coping',    name: 'Coping stones / capping',             thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Precast concrete or natural stone coping to top of wall',        category: 'materials', defaultEnabled: false },
    ],
  },
  {
    id:   'dwarf_brick_block',
    name: 'Dwarf Wall – Brick Outer / Block Inner (Cavity)',
    clientDescription: 'Supply and build cavity dwarf wall with facing brick outer leaf, blockwork inner leaf, wall ties, cavity insulation and DPC.',
    labourHrsPerM2: 0, wastePercent: 12,
    layers: [
      { id: 'dwbb_setout',     name: 'Set out & excavate foundation',       thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Set out wall line, excavate strip foundation trench',           category: 'labour',    defaultEnabled: true  },
      { id: 'dwbb_concrete',   name: 'Concrete strip foundation',           thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'C20/25 concrete foundation (rate per lm)',                       category: 'materials', defaultEnabled: true  },
      { id: 'dwbb_fnd_block',  name: 'Foundation blockwork to DPC',         thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Dense concrete blockwork from foundation to DPC level',          category: 'materials', defaultEnabled: true  },
      { id: 'dwbb_dpc',        name: 'DPC course',                          thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Polythene DPC at required level — both leaves',                  category: 'materials', defaultEnabled: true  },
      { id: 'dwbb_inner_block','name': 'Inner leaf 100mm blockwork',        thickness: 0, unit: 'lm', qtyType: 'perimeter', description: '100mm concrete blockwork inner leaf',                            category: 'materials', defaultEnabled: true  },
      { id: 'dwbb_ties',       name: 'Stainless steel wall ties',           thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'SS wall ties at 900×450mm centres',                              category: 'materials', defaultEnabled: true  },
      { id: 'dwbb_insulation', name: 'Cavity insulation',                   thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Partial fill mineral wool cavity batts',                         category: 'materials', defaultEnabled: false },
      { id: 'dwbb_brick',      name: 'Facing brick outer leaf',             thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Facing brickwork outer leaf 102.5mm (client to select brick)',   category: 'materials', defaultEnabled: true  },
      { id: 'dwbb_labour',     name: 'Bricklaying labour',                  thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Labour to build cavity dwarf wall and point all faces',          category: 'labour',    defaultEnabled: true  },
      { id: 'dwbb_coping',     name: 'Coping stones / capping',             thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Precast concrete or natural stone coping to top of wall',        category: 'materials', defaultEnabled: false },
    ],
  },
  {
    id:   'dwarf_engineering_brick',
    name: 'Dwarf Wall – Engineering Brick',
    clientDescription: 'Supply and build engineering brick dwarf wall including strip foundation, DPC and pointing, suitable for high-exposure or below-ground applications.',
    labourHrsPerM2: 0, wastePercent: 10,
    layers: [
      { id: 'dweb_setout',     name: 'Set out & excavate foundation',       thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Set out wall line, excavate strip foundation trench',           category: 'labour',    defaultEnabled: true  },
      { id: 'dweb_concrete',   name: 'Concrete strip foundation',           thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'C20/25 concrete foundation (rate per lm)',                       category: 'materials', defaultEnabled: true  },
      { id: 'dweb_dpc',        name: 'DPC course',                          thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Engineering brick DPC course or polythene strip',                category: 'materials', defaultEnabled: true  },
      { id: 'dweb_masonry',    name: 'Engineering brick dwarf wall',        thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Class B engineering brick dwarf wall — frost resistant',         category: 'materials', defaultEnabled: true  },
      { id: 'dweb_labour',     name: 'Bricklaying labour',                  thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Labour to build engineering brick wall, rake and point joints',  category: 'labour',    defaultEnabled: true  },
      { id: 'dweb_coping',     name: 'Coping / weathered cap',              thickness: 0, unit: 'lm', qtyType: 'perimeter', description: 'Engineering brick or natural stone coping to top of wall',       category: 'materials', defaultEnabled: false },
    ],
  },
]

// ── Combined lookup ───────────────────────────────────────────────────────────

/** All makeups from every phase combined — use for ID lookups (e.g. quote import) */
// ── Roof build-up types ──────────────────────────────────────────────────────

export const ROOF_MAKEUPS: FloorMakeup[] = [
  {
    id: 'cold_flat_roof',
    name: 'Cold Flat Roof (EPDM)',
    clientDescription:
      'Supply and construct cold flat roof including structural timber deck, vapour control layer, mineral wool insulation between joists, breathable underlay, EPDM single-ply membrane, edge trims and all associated upstands and flashings.',
    labourHrsPerM2: 1.8,
    wastePercent: 10,
    layers: [
      // ── Core build-up (always included) ─────────────────────────────────
      { id: 'cfr_firrings',    name: 'Timber firrings (falls)',          thickness: 0,   unit: 'm²',  qtyType: 'area',      description: 'Sawn timber firrings to form 1:80 falls min',                          category: 'materials', defaultEnabled: true  },
      { id: 'cfr_deck',        name: 'Structural deck – 18mm WBP ply',   thickness: 18,  unit: 'm²',  qtyType: 'area',      description: '18mm WBP plywood structural deck, fixed to joists',                    category: 'materials', defaultEnabled: true  },
      { id: 'cfr_vcl',         name: 'Vapour control layer',             thickness: 0,   unit: 'm²',  qtyType: 'area',      description: '500g polythene VCL, laps taped',                                       category: 'materials', defaultEnabled: true  },
      { id: 'cfr_insulation',  name: 'Mineral wool insulation 100mm',    thickness: 100, unit: 'm²',  qtyType: 'area',      description: '100mm mineral wool between joists (cold deck spec)',                   category: 'materials', defaultEnabled: true  },
      { id: 'cfr_underlay',    name: 'Breathable underlay',              thickness: 0,   unit: 'm²',  qtyType: 'area',      description: 'Breathable sarking felt over deck',                                    category: 'materials', defaultEnabled: true  },
      { id: 'cfr_epdm',        name: 'EPDM membrane (1.2mm)',            thickness: 0,   unit: 'm²',  qtyType: 'area',      description: '1.2mm EPDM single-ply fully adhered membrane',                        category: 'materials', defaultEnabled: true  },
      { id: 'cfr_upstand',     name: 'EPDM upstand to abutments',        thickness: 0,   unit: 'lm',  qtyType: 'perimeter', description: 'EPDM turn-up min 150mm to all abutments and kerbs',                    category: 'materials', defaultEnabled: true  },
      { id: 'cfr_edge_trim',   name: 'Aluminium edge trim / drip',       thickness: 0,   unit: 'lm',  qtyType: 'perimeter', description: 'Pre-formed aluminium drip trim to all exposed edges',                  category: 'materials', defaultEnabled: true  },
      { id: 'cfr_labour',      name: 'Carpentry & roofing labour',       thickness: 0,   unit: 'm²',  qtyType: 'area',      description: 'Carpenter/flat roofer to form deck, lay membrane and trim',            category: 'labour',    defaultEnabled: true  },
      // ── Drainage (enabled by default) ────────────────────────────────────
      { id: 'cfr_gutter',      name: 'PVC guttering & downpipes',        thickness: 0,   unit: 'lm',  qtyType: 'perimeter', description: 'Half-round 112mm PVC guttering, brackets and downpipes',               category: 'materials', defaultEnabled: true  },
      // ── Optional extras (disabled by default — tick to include) ──────────
      { id: 'cfr_rooflight',   name: 'Rooflight (Velux or similar)',     thickness: 0,   unit: 'nr',  qtyType: 'count',     description: 'Fixed or openable rooflight inc. kerb, flashing and labour',           category: 'materials', defaultEnabled: false },
      { id: 'cfr_access',      name: 'Roof access hatch',                thickness: 0,   unit: 'nr',  qtyType: 'count',     description: 'Insulated roof access hatch with ladder',                              category: 'materials', defaultEnabled: false },
      { id: 'cfr_lead',        name: 'Lead soaker / stepped flashing',   thickness: 0,   unit: 'lm',  qtyType: 'perimeter', description: 'Code 4 lead flashing to brickwork abutments',                          category: 'materials', defaultEnabled: false },
      { id: 'cfr_solar_prep',  name: 'Solar panel prep / zone',          thickness: 0,   unit: 'nr',  qtyType: 'count',     description: 'Structural zone and conduit provision for future solar panels',        category: 'other',     defaultEnabled: false },
    ],
  },
  {
    id: 'warm_flat_roof',
    name: 'Warm Flat Roof (PIR)',
    clientDescription:
      'Supply and construct warm flat roof with PIR insulation above structural deck, single-ply waterproof membrane, edge trims and drainage.',
    labourHrsPerM2: 1.6,
    wastePercent: 10,
    layers: [
      { id: 'wfr_firrings',   name: 'Timber firrings (falls)',           thickness: 0,   unit: 'm²',  qtyType: 'area',      description: 'Sawn timber firrings to form 1:80 falls min',                         category: 'materials', defaultEnabled: true  },
      { id: 'wfr_deck',       name: 'Structural deck – 18mm WBP ply',    thickness: 18,  unit: 'm²',  qtyType: 'area',      description: '18mm WBP plywood structural deck',                                    category: 'materials', defaultEnabled: true  },
      { id: 'wfr_vcl',        name: 'Vapour control layer',              thickness: 0,   unit: 'm²',  qtyType: 'area',      description: 'Vapour control layer bonded to deck',                                 category: 'materials', defaultEnabled: true  },
      { id: 'wfr_pir',        name: 'PIR insulation 120mm',              thickness: 120, unit: 'm²',  qtyType: 'area',      description: '120mm PIR foam insulation board above deck (warm deck spec)',          category: 'materials', defaultEnabled: true  },
      { id: 'wfr_membrane',   name: 'Single-ply membrane (GRP/TPO)',     thickness: 0,   unit: 'm²',  qtyType: 'area',      description: 'GRP fibreglass or TPO single-ply waterproof membrane',                category: 'materials', defaultEnabled: true  },
      { id: 'wfr_edge_trim',  name: 'Aluminium edge trim / drip',        thickness: 0,   unit: 'lm',  qtyType: 'perimeter', description: 'Pre-formed aluminium drip trim to all exposed edges',                 category: 'materials', defaultEnabled: true  },
      { id: 'wfr_upstand',    name: 'Membrane upstand to abutments',     thickness: 0,   unit: 'lm',  qtyType: 'perimeter', description: 'Membrane turn-up min 150mm to all abutments',                         category: 'materials', defaultEnabled: true  },
      { id: 'wfr_labour',     name: 'Carpentry & roofing labour',        thickness: 0,   unit: 'm²',  qtyType: 'area',      description: 'Carpenter/flat roofer to form deck, insulate and lay membrane',      category: 'labour',    defaultEnabled: true  },
      { id: 'wfr_gutter',     name: 'PVC guttering & downpipes',         thickness: 0,   unit: 'lm',  qtyType: 'perimeter', description: 'Half-round 112mm PVC guttering, brackets and downpipes',              category: 'materials', defaultEnabled: true  },
      { id: 'wfr_rooflight',  name: 'Rooflight (Velux or similar)',      thickness: 0,   unit: 'nr',  qtyType: 'count',     description: 'Fixed or openable rooflight inc. kerb, upstand flashing and labour', category: 'materials', defaultEnabled: false },
      { id: 'wfr_access',     name: 'Roof access hatch',                 thickness: 0,   unit: 'nr',  qtyType: 'count',     description: 'Insulated roof access hatch',                                         category: 'materials', defaultEnabled: false },
      { id: 'wfr_lead',       name: 'Lead soaker / stepped flashing',    thickness: 0,   unit: 'lm',  qtyType: 'perimeter', description: 'Code 4 lead flashing to brickwork abutments',                         category: 'materials', defaultEnabled: false },
      { id: 'wfr_green',      name: 'Green / sedum roof system',         thickness: 0,   unit: 'm²',  qtyType: 'area',      description: 'Drainage layer, filter fleece and sedum blanket over membrane',       category: 'materials', defaultEnabled: false },
    ],
  },
]

export const ALL_MAKEUPS: FloorMakeup[] = [
  ...FLOOR_MAKEUPS,
  ...WALL_MAKEUPS,
  ...DWARF_WALL_MAKEUPS,
  ...FOUNDATION_MAKEUPS,
  ...PLASTER_MAKEUPS,
  ...ROOF_MAKEUPS,
]

/** External Walls makeups: standard wall types + dwarf wall types */
export const ALL_WALL_MAKEUPS: FloorMakeup[] = [
  ...WALL_MAKEUPS,
  ...DWARF_WALL_MAKEUPS,
]

/** Maps TakeoffPhase → its array of build-up makeups (only phases that support them) */
export const PHASE_MAKEUPS: Partial<Record<TakeoffPhase, FloorMakeup[]>> = {
  'Floors & Screeds':      FLOOR_MAKEUPS,
  'External Walls':        ALL_WALL_MAKEUPS,
  'Foundations':           FOUNDATION_MAKEUPS,
  'Plastering & Boarding': PLASTER_MAKEUPS,
  'Roof':                  ROOF_MAKEUPS,
}

// ── Custom wall type storage (localStorage) ───────────────────────────────────

const CUSTOM_WALL_TYPES_KEY = 'sbc_custom_wall_types'

/** Load user-defined custom wall types from localStorage */
export function loadCustomWallTypes(): FloorMakeup[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(CUSTOM_WALL_TYPES_KEY)
    return raw ? JSON.parse(raw) : []
  } catch { return [] }
}

/** Persist custom wall types to localStorage */
export function saveCustomWallTypes(types: FloorMakeup[]): void {
  if (typeof window === 'undefined') return
  try { localStorage.setItem(CUSTOM_WALL_TYPES_KEY, JSON.stringify(types)) } catch {}
}

/** Return all wall types: built-in WALL_MAKEUPS + any saved custom types */
export function getAllWallTypes(): FloorMakeup[] {
  return [...WALL_MAKEUPS, ...loadCustomWallTypes()]
}

// ── Layer quantity calculator (shared between take-off tool and quote import) ──

export function calcLayerQty(
  layer: FloorLayer,
  area: number,
  perimeter: number,
  thicknessOverride?: number,
): { qty: number; unit: string } {
  const thickness = (thicknessOverride != null ? thicknessOverride : layer.thickness) / 1000
  switch (layer.qtyType) {
    case 'area':
      return { qty: +area.toFixed(3), unit: 'm²' }
    case 'volume':
      return { qty: +(area * thickness).toFixed(3), unit: 'm³' }
    case 'perimeter':
      return { qty: +perimeter.toFixed(2), unit: 'lm' }
    case 'ufh_pipe': {
      const spacingM = (layer.spacing ?? 200) / 1000
      return { qty: +(area / spacingM * 1.15).toFixed(1), unit: 'lm' }
    }
    case 'count':
      return { qty: 1, unit: 'nr' }
    default:
      return { qty: +area.toFixed(3), unit: 'm²' }
  }
}
