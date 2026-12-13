'use client'

import { useState, useRef, useEffect, useCallback, useMemo, ChangeEvent } from 'react'
import { createPortal } from 'react-dom'
import NumInput from '@/components/NumInput'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useApp } from '@/contexts/AppContext'
import { linkProject, parseOpenForQuote, type OpenForQuote } from '@/lib/takeoff-link'
import { labelFor, isAutoName, numberSame, sideSuffix, type LabelInput } from '@/lib/takeoff-labels'
import { PREP_DRAWN_FOR_LABEL, type PrepDrawnFor } from '@/lib/tile-prep-units'
import { makeDebouncedSave, isEmptyTakeoff, isUuid, newProjectId, loadTakeoffFromSupabase, saveTakeoffToSupabase, listTakeoffSummaries, deleteTakeoffProject, type TakeoffSummary } from '@/lib/takeoff-sync'
import { sheetOf, roomLabelsOf, setRoomLabels, roomShapesOf, setRoomShapes, roomEdgesOf, setRoomEdges, activeSheetIdOf, onActiveSheet, onActiveLevel, activeLevelIdOf, levelOf, levelName, levelBelow, ghostLevel, elementsOnGhostLevel, viewKey, itemLevelId, addLevel, switchActiveLevel, renameLevel, setLevelHeight, removeLevel, moveElementToLevel, copyLevelContents, levelInsertIndex, LEVEL_PRESETS, elementsOnActiveSheet, activeSheetElementIds, itemSheetId, sheetName, makeSheet, sheetNameFromFile, parsePageList, addSheets, switchActiveSheet, setActiveSheetCalibration, renameSheet, removeSheet, setSheetPaper, guidesOf, setGuides } from '@/lib/takeoff-sheets'
import type { WallRef } from '@/lib/wall-drawing'
import { guideFromPoints, horizontalGuide, verticalGuide, clipToBox, guideSegments, guideCrossings, signedOffset, nearestGuide, moveGuideThrough, offsetLine, nearestLine, guideName, type Guide, type Box as GuideBox, type PickLine } from '@/lib/guides'
import { layoutTags, polylineMidpoint, textColorFor, tagText, TAG_HEIGHT_PX, type TagInput } from '@/lib/takeoff-tags'
import { PDF_RENDER_MM_PER_PX, PAPER_SIZES, SCALE_DENOMS, scaleLabel, denomFromLabel, mppForScale, paperFromMm, inferPdfPaper, mmPerPxForPaper } from '@/lib/takeoff-paper'
import { putSheetImage, getSheetImage, deleteProjectImages } from '@/lib/takeoff-sheet-images'
import { uploadSheetPicture, downloadSheetPicture, listCloudPictureSheetIds, deleteProjectPictures } from '@/lib/takeoff-sheet-cloud'
import { pdfjsResources } from '@/lib/pdfjs-resources'
import type { TakeoffSheet } from '@/lib/takeoff-types'
import { fetchWallTypesWithLayers, wallTypesToMakeups, fetchLabourTrades, fetchPhases, fetchSubPhases, fetchTasks } from '@/lib/back-office-queries'
import type { BOLabourTrade, BOPhase, BOSubPhase, BOTask } from '@/lib/back-office-types'
import { BUILT_ASSEMBLY_CANON_IDS, type AssemblyRenderOpts } from '@/lib/built-assemblies'
import { priceCalculatorHeadless } from '@/components/ai-headless-pricing'
import { WALL_MAKEUP_TO_SUBPHASE_CANONICAL } from '@/lib/built-assembly-ids'
import SymbolsPanel from './components/SymbolsPanel'
import WallViewModal, { type WallViewEntry } from './components/WallViewModal'
import Room3dModal, { type Room3dEntry } from './components/Room3dModal'
import { roomFaces, wallNames, makeFace, faceAlong, faceLengthPx, itemsOnFace, openingsOnFace, sideWord, MIN_FACE_M, type FaceOpeningIn } from '@/lib/wall-elevation'
import { inBox, connectedWalls, moveSelection, deleteSelection, copySelection, setEstimatedSelection, describeSelection, isWallPhase as isWallPhaseName, sameShift, type Selectable } from '@/lib/takeoff-select'
import { LAYOUT_SYMBOL_BY_ID, layoutShapes, snapSymbol, besideOf, startSize, symbolPlumbPoints, addSymbolKitchens, type PlanSymbol, type SymbolCategory, type SymbolSize } from '@/lib/layout-symbols'
import { isStair } from '@/lib/stair-symbols'
import AssemblyItemPanel from './components/AssemblyWindow'
import TakeoffPrintDialog, { DEFAULT_PRINT_OPTIONS, type PrintOptions, type PrintBuilt } from './components/TakeoffPrintDialog'
import { drawingsBox, readView, rasterise, type PrintRegion } from '@/lib/takeoff-print-capture'
import { buildTakeoffPdf } from '@/lib/takeoff-print-pdf'
import { printLayout, printFileName, printDate, rasterLongSide, stripPrices } from '@/lib/takeoff-print'
import { buildTakeoffScope } from '@/lib/takeoff-scope'
import ElectricalPointsPanel, { pointColour, pointName } from './components/ElectricalPointsPanel'
import OpeningsPanel, { type OpeningsCard } from './components/OpeningsPanel'
import StructOpeningsPanel from './components/StructOpeningsPanel'
import RoomsPanel from './components/RoomsPanel'
import { detectRooms, roomTextFit, shapeColour, nextRoomColour, madeByWalls, roomsAroundDrawn, pointClearOf, roomFromPolygon, splitDrawnRoom, sortRooms, roomIndexAt, pointInPolygon, isAxisRect, rectFromCorners, moveOutline, resizeRectOutline, labelAfterEdit, type DrawnRoomShape, describeRooms, labelIndexForRooms, ROOM_KIND_BY_ID, type DetectedRoom, type PlanRoomInfo, type RoomLabel, type RoomWithOpenings } from '@/lib/rooms-from-walls'
import { followWalls, reanchorLabels, newUnnamedRooms, type FollowWall } from '@/lib/room-follow'
import RoomNameCard from './components/RoomNameCard'
import { type ElectricsSavedState } from '@/lib/electrics-units'
import { planRoomsFromPoints, movePointsToRoom, planBoardsFromPoints, electricsPlanKey, roomAtPoint, rectToPolygon, POINT_SHORT, type ElectricPoint } from '@/lib/electric-points'
import PlumbingPointsPanel, { PLUMB_GROUP_COLOUR, HEAT_SOURCE_COLOUR } from './components/PlumbingPointsPanel'
import DrainPointsPanel from './components/DrainPointsPanel'
import { drainSymbol, DRAIN_GROUP_COLOUR } from '@/lib/drain-symbols'
import { DRAIN_ITEMS } from '@/lib/drain-items-units'
import { newDrainPoint, placedDrainOf, drainPricedKey, nearestDrainPoint, runEndsAt, type DrainPoint } from '@/lib/drain-points'
import { planKitchens, kitchenPricedKey, runShape, snapItemToRun, itemAngle, pathLengthPx, nearestOnPath, KITCHEN_ITEM_BY_ID, RUN_LABEL, ON_RUN_M, IN_TALL_M, type KitchenRun, type KitchenPoint, type KitchenRef, type KitchenItemKind, type KitchenRunType } from '@/lib/kitchen-runs'
import KitchenPanel from './components/KitchenPanel'
import { FITTING_BY_ID } from '@/lib/plumbing-units'
import { plumbSymbol, facingAngle, type SymShape, type SymRole } from '@/lib/plumb-symbols'
import { electricSymbol } from '@/lib/electric-symbols'
import { roofLookFromState, roofCoveringLookFromState, lengthAlongX, type RoofLook, type CoveringLook } from '@/lib/roof-look'
import { PLUMB_SHORT, HEAT_SOURCE, TOWEL_RAIL_W, placedRoomsFromPoints, type PlumbPoint, type PlumbPipe, type PlacedRoom } from '@/lib/plumb-points'
import { floorLookOf, ufhLoopPaths, blockBeamLook, boxOf, type FloorLook } from '@/lib/floor-look'
import { ufhLoopCount, MAX_LOOP_M, PIPE_WASTE } from '@/lib/ufh-units'
import { buildPipeNetwork, summariseNetworks, type NetResult, type PipeSummary } from '@/lib/pipe-network'
import { suggestCombiKw, roomHeatLoss, externalEdgeLengthPx, sizeRadiators, radiatorOutputW, radiatorLabel, type BuildingAge, type RadSizing } from '@/lib/radiators'

// The one Take-off item that holds every electrical point placed on the plan (and the electrics calculator's saved price).
const ELECTRICS_ITEM_ID = 'electrics-summary'
// The one Take-off item that holds every plumbing fitting and radiator placed on the plan (and the plumbing calculator's saved price).
const PLUMB_ITEM_ID = 'plumb-summary'
// The one Take-off item that holds the boiler / heating system (the Heating Plant calculator for the boiler marker and the radiators on the plan).
const BOILER_ITEM_ID = 'plumb-boiler'
const WD_ITEM_ID = 'wd-summary'
// The one Take-off item that holds every drainage chamber, manhole, rodding eye, gully and connection placed on the plan (and the Chambers, Gullies & Connections calculator's saved price).
const DRAIN_ITEM_ID = 'drain-summary'
// The one Take-off item that holds every kitchen drawn on the plan (its runs and appliances) and the Kitchen Installation calculator's saved price.
const KITCHEN_ITEM_ID = 'kitchen-summary'
const SYMBOL_ITEM_ID = 'layout-symbols'
/** the Windows and the Doors calculators each keep their saved price on an item of their own (the placed openings stay on the one above) */
const WD_WINDOWS_ID = 'wd-windows-summary'
const WD_DOORS_ID = 'wd-doors-summary'
/** the Structural Openings calculator's own item: it holds that calculator's saved price and state (the structural openings placed on the walls stay on the one wdSummary list, with kind 'structural') */
const STRUCT_ITEM_ID = 'struct-summary'
/** A selected drawing is shown in this blue (it used to be white, which cannot be seen on a white sheet) */
const SEL_COLOUR = '#1565c0'
const OPENING_COLOUR = { win: '#2b6cb0', ext: '#7c3aed', int: '#b45309' }
/** a structural opening's steel on the plan */
const STEEL_BLUE = '#1d4ed8'

// A drawn foundation line's Foundation Type -> its build-up id (see FOUNDATION_MAKEUPS). A type whose build-up has a calculator (WALL_MAKEUP_TO_SUBPHASE_CANONICAL) is priced by it.
const FOUNDATION_MAKEUP_BY_TYPE: Record<string, string | null> = { trench_fill: 'trench_fill', strip: 'strip_found', pad_edge: 'pad_found', raft_edge: 'raft_found', piled: 'piled_found', underpin: 'underpin', other: null }
// A drawn foundation LINE is priced by the strip or trench fill calculator; a raft is a SHAPE (its footprint), so a line - even one set to Raft Edge Beam - never gets the raft calculator.
const FOUNDATION_LINE_CALCS = new Set(['fnd-strip', 'fnd-trench-fill', 'fnd-piled', 'fnd-underpin'])
// A raft (sized from its box) and pad foundations (counted in the calculator: the shape is only a placemarker) are shapes.
const FOUNDATION_SHAPE_CALCS = new Set(['fnd-raft', 'fnd-pad'])
// A floor is a shape (its footprint) priced by its calculator from the area and perimeter drawn: the sub-phases of Floors & Screeds that have one
/** Phases where picking a calculator sub-phase makes the item a marker on the plan and the calculator card opens (Decoration, Plumbing & Heating, Drainage & Services): the sizes are typed in the calculator. */
const MARKER_CALC_PHASES = new Set<string>(['Decoration', 'Plumbing & Heating', 'Drainage & Services', 'Plastering & Boarding', 'Tiling & Finishes', 'Windows & Doors', 'Joinery & Fixtures', 'Structural Frame', 'Site Setup'])
/** calculators sized from an AREA drawn on the plan: picking one before drawing starts the Rectangle tool, not the Line tool a phase such as Plumbing & Heating starts with (its Line is a pipe) */
const AREA_DRAWN_CALCS = new Set(['plumb-ufh', 'tile-ufh-electric', 'tile-floor-rooms', 'tile-prep-rooms', 'join-skirting-rooms', 'join-flooring-rooms'])
/** calculators priced from the DRAWING alone (a wall's length, height and openings, a roof's box, a floor's area, a foundation's length): an item of one of these that was never Saved & Priced is priced by the calculator itself when it is sent to a quote, so it never reaches the quote as the old build-up. The room-by-room and item-by-item calculators are NOT here: what they price is typed in them. */
/** wall calculators that already price a lintel over each opening drawn on the wall (a door or window on one of these must not price a lintel again in Windows & Doors) */
const WALL_LINTEL_CALCS = new Set(['iw-block-masonry', 'ew-blockwork-100', 'ew-blockwork-215', 'ew-solid-brick-victorian', 'ew-single-skin-brick-piers', 'ew-timber-frame-brick', 'ew-cav-partial', 'ew-cav-full'])
const AUTO_PRICE_CALCS = new Set([
  'iw-stud-partition', 'iw-metal-stud', 'iw-block-masonry', 'ew-blockwork-100', 'ew-blockwork-215', 'ew-solid-brick-victorian', 'ew-single-skin-brick-piers', 'ew-timber-frame-brick', 'ew-garden-room-timber', 'ew-cav-partial', 'ew-cav-full', 'ew-dwarf-wall', 'ew-sleeper-wall', 'ew-parapet-wall',
  'roof-structure', 'roof-covering', 'roof-rainwater', 'roof-fascia-soffit', 'roof-flat',
  'fs-screeded-floor', 'fs-floor-overlay', 'fs-concrete-slab', 'fs-block-beam', 'fs-suspended-timber', 'fs-insulated-concrete',
  'fnd-strip', 'fnd-trench-fill', 'fnd-raft', 'fnd-piled', 'fnd-underpin',
  // structural openings placed on the walls: priced from the plan by the calculator itself
  'sf-openings-calc',
])
const FLOOR_SHAPE_CALCS = new Set(['fs-screeded-floor', 'fs-floor-overlay', 'fs-concrete-slab', 'fs-block-beam', 'fs-suspended-timber', 'fs-insulated-concrete'])
import LabourCostBuilder from './components/LabourCostBuilder'
import { SharedWallAreasProvider } from '@/components/TilingShareContext'
import { sharedWallRoomsFrom, sharedPrepFloorsFrom } from '@/lib/tiling-share'
import ClientProjectModal from './components/ClientProjectModal'
import ClientFilePicker from '@/components/ClientFilePicker'
import { planResize, applyResize } from '@/lib/calc-size'
import { defaultToolbars, mergeToolbars, toolbarsOn, setToolbarDock, renameToolbar, setToolbarLabels, setToolbarVisible, moveToolbar, allowedDocks, isSideDock, DOCK_LABEL, DEFAULT_TOOLBARS, type TbId, type TbDock, type TbPref } from '@/lib/takeoff-toolbars'
import { alignPointsToLower } from '@/lib/level-align'
import { mitreCuts, mergeCollinearSides, wallDrawing, wallBand, offsetPolyline, totalMm, signedArea, chainWalls, cavityWallSpec, solidBlockSpec, solidBrickSpec, singleSkinBrickSpec, timberFrameBrickSpec, calculatorOverridesMakeup, studWallSpec, masonryPartitionSpec, specFromMakeupLayers, defaultWallSpec, constructionWallSpec, paintedSides, LAYER_STYLE } from '@/lib/wall-drawing'
import { sidesOf, splitOpenings, planWallMerge, mergeOpenings, polyLen } from '@/lib/wall-split'
import type { CalcStateSnapshot } from '@/lib/calc-snapshot'
import { openingShape, locateOnPath, clampDist, snapBesideNeighbour, moveWithPanels, panelsAttachedTo, pathLength, nextOpeningRef, hasSwing, wallOpeningTypeFor, planWallOpenings, segmentMiddle, flippedSwing, pointAtDist, resizeOpeningEdge, STRUCTURAL_KIND, type PlacedOpening, type PlacedKind, type WdPlacedOpening, type WallBand } from '@/lib/wall-openings'
import { cleanOpeningChoice, mullionsFor, panelsFor, openingStyleWords, openingHasGlass, swatchOf, isColoured, isStyledKind } from '@/lib/opening-styles'
import { isRetiredSubPhase } from '@/lib/retired-subphases'
import { replacedSubPhaseIds } from '@/lib/ai-calc-first'
import { KIND_BY_ID as WD_KIND_BY_ID, SWING_LABEL as WD_SWING_LABEL, planOpeningSig, kindInScope, standardSizesFor, type OpeningKind, type WdSwing, type PlanOpening } from '@/lib/wd-units'
import { buildDragLinks, applyLink, joinCorner, type DragLink } from '@/lib/wall-links'
import { cornersOf, segmentsFor, snapPoint, anchorsFor, parseTyped, pointAtDistance, rectCornerAt, rotateShape, type SnapResult, type SnapAnchor } from '@/lib/takeoff-snap'
import { newHistory, observe as observeHistory, undoStep, redoStep, type History } from '@/lib/takeoff-history'
import ConstructionLayerModal, { saveLayerCostToBackOffice } from './components/ConstructionLayerModal'
import {
  TAKEOFF_PHASES, PHASE_COLORS, DEFAULT_MPP, SCALE_PRESETS,
  FLOOR_MAKEUPS, WALL_MAKEUPS, ALL_WALL_MAKEUPS, PLASTER_MAKEUPS, FOUNDATION_MAKEUPS, PHASE_MAKEUPS, calcLayerQty,
  loadCustomWallTypes, saveCustomWallTypes,
  WALL_OPENING_LABELS, WALL_OPENING_DEFAULTS,
  type TakeoffPhase, type DrawingTool, type TakeoffPoint,
  type DrawnElement, type TakeoffItem, type TakeoffProject, type ScaleCalibration,
  type FloorLayer, type FloorMakeup, type WallOpeningType, type WallOpening,
  type TakeoffLabourLine, type LayerCostRecord,
} from '@/lib/takeoff-types'
import {
  DEFAULT_DEMO_SUBPHASES, getAllDemoSubphases, loadCustomDemoSubphases,
  calcDemoSellingPrice,
  type DemoSubphase, type DemoTask,
} from '@/lib/demolition-data'
import {
  calcPhaseTaskSellingPrice, PHASE_TASK_UNIT_LABELS,
  type PhaseSubphase, type PhaseTask, type PhaseTaskUnit,
} from '@/lib/phase-tasks'
import {
  calcMaterialLines, recalcMaterial, sumByCategory,
  WALL_CONSTRUCTION_LABELS, WALL_FINISH_LABELS,
  type WallConstructionType, type WallFinishType, type CalculatedMaterial,
} from '@/lib/material-recipes'
import { beamFor as structuralBeamFor, planStructuralSig, type PlanStructural } from '@/lib/structural-openings-units'

// ── Smart Draw Mode: phase → default tool mapping ─────────────────────────────
// When the user selects a phase, the draw tool auto-resets to this default.
// Prevents "floor tool still active while Demolition is selected" bugs.
// Not exported — page files can only export Next.js special names
const PHASE_DEFAULT_TOOL: Record<string, DrawingTool> = {
  'Site Setup':                  'select',
  'Demolition':                  'line',
  'Site Setup & Demolition':     'line',  // legacy compat
  'Foundations':                  'line',
  'Structural Frame':             'line',
  'External Walls':               'line',
  'Roof':                         'polygon',
  'Windows & Doors':              'opening',
  'Internal Walls & Partitions':  'line',
  'Floors & Screeds':             'polygon',
  'Drainage & Services':          'line',
  'Electrics':                    'electric',
  'Plumbing & Heating':           'line',
  'Plastering & Boarding':        'line',
  'Joinery & Fixtures':           'rect',
  'Tiling & Finishes':            'rect',
  'Decoration':                   'rect',
  'External Works & Landscaping': 'polygon',
  'Preliminaries':                'select',
  'Other':                        'select',
}

// Human-readable measurement label per phase (shown in Active Draw Mode panel)
const PHASE_MEASURE_LABEL: Record<string, string> = {
  'Site Setup':                  'Items / Lump Sum',
  'Demolition':                  'Linear / Area',
  'Site Setup & Demolition':     'Linear / Area',  // legacy compat
  'Foundations':                  'Linear (m) → Volume (m³)',
  'Structural Frame':             'Linear (m)',
  'External Walls':               'Linear (m)',
  'Roof':                         'Area (m²)',
  'Windows & Doors':              'Count / Area',
  'Internal Walls & Partitions':  'Linear (m)',
  'Floors & Screeds':             'Area (m²)',
  'Drainage & Services':          'Linear (m)',
  'Electrics':                    'Linear / Count',
  'Plumbing & Heating':           'Count / Linear',
  'Plastering & Boarding':        'Linear (m) → Area',
  'Joinery & Fixtures':           'Count / Area',
  'Tiling & Finishes':            'Area (m²)',
  'Decoration':                   'Area (m²)',
  'External Works & Landscaping': 'Area (m²)',
  'Preliminaries':                'Sum / Count',
  'Other':                        'Count (nr)',
}

// Display name for each draw tool
const TOOL_DISPLAY: Record<DrawingTool, string> = {
  select:  'Selection',
  line:    'Line (Linear)',
  rect:    'Rectangle (Area)',
  polygon: 'Polygon (Area)',
  floor:   'Floor Area',
  symbol:  'Place Symbol',
  click:   'Click to Place Item',
  electric: 'Place Electrical Point',
  plumb: 'Place Plumbing Fitting',
  drain: 'Place Chamber / Manhole / Gully',
  kitchen: 'Kitchen',
  opening: 'Place Window / Door',
  room: 'Rooms',
  join: 'Join Corner',
  measure: 'Measure',
  guide: 'Guides',
}

// ── ID helpers ────────────────────────────────────────────────────────────────
function uid() { return Math.random().toString(36).slice(2, 10) }

type LineAlign = 'outside' | 'centre' | 'inside'

/** How the parts of a plumbing symbol on the plan are painted (the fitting, its bowl, water points, heating parts, thin lines) */
const SYM_PAINT: Record<Exclude<SymRole, 'accent' | 'accentLine'>, { fill: string; stroke: string; opacity?: number; sw?: number }> = {
  body: { fill: '#ffffff', stroke: '#1f2937' },
  inner: { fill: '#e8f1fb', stroke: '#1f2937' },
  water: { fill: 'none', stroke: '#2563eb' },
  waterDot: { fill: '#2563eb', stroke: 'none' },
  heat: { fill: '#ffffff', stroke: '#dc2626' },
  heatDot: { fill: '#dc2626', stroke: 'none' },
  line: { fill: 'none', stroke: '#1f2937' },
  faint: { fill: 'none', stroke: '#1f2937', opacity: 0.45, sw: 0.7 },
}
/** One shape of a plumbing symbol, drawn with a line the same width on screen at any zoom; `pick` colours the outline of the fitting itself when it is selected (or short of heat) */
function symShape(sh: SymShape, key: number, pick?: string, accent?: string): React.ReactElement {
  // 'accent' (a filled part) and 'accentLine' (a line) take the colour the screen gives them: an electrical point's group colour
  const p: { fill: string; stroke: string; opacity?: number; sw?: number } = sh.role === 'accent' ? { fill: accent ?? '#3b82f6', stroke: 'none' } : sh.role === 'accentLine' ? { fill: 'none', stroke: accent ?? '#3b82f6' } : SYM_PAINT[sh.role]
  const own = pick && (sh.role === 'body' || sh.role === 'heat')
  const common = { fill: p.fill, stroke: own ? pick : p.stroke, strokeWidth: own ? 2.2 : (p.sw ?? 1.3), opacity: p.opacity, vectorEffect: 'non-scaling-stroke' as const, strokeLinejoin: 'round' as const }
  if (sh.k === 'rect') return <rect key={key} x={sh.x} y={sh.y} width={sh.w} height={sh.h} rx={sh.r} {...common} />
  if (sh.k === 'circle') return <circle key={key} cx={sh.cx} cy={sh.cy} r={sh.r} {...common} />
  if (sh.k === 'ellipse') return <ellipse key={key} cx={sh.cx} cy={sh.cy} rx={sh.rx} ry={sh.ry} {...common} />
  return <path key={key} d={sh.d} {...common} />
}
/** the walls and foundations that can say which part of them the drawn line is */
const isAlignPhase = (phase: string) => phase === 'External Walls' || phase === 'Internal Walls & Partitions' || phase === 'Foundations'
/** an outside wall's line is its outside face; a partition's and a foundation's is its middle */
const defaultLineAlign = (phase: string): LineAlign => (phase === 'External Walls' ? 'outside' : 'centre')
/** the three choices, worded for what is being drawn (a partition has no inside or outside: its sides are Left and Right of the way it was drawn) */
function lineAlignOptions(phase: string): [LineAlign, string, string][] {
  const foundation = phase === 'Foundations'
  if (phase === 'Internal Walls & Partitions') return [['outside', 'Left', 'The line is the LEFT face of the partition (the way it was drawn): it is built to the right of the line'], ['centre', 'Centre', 'The line is the middle of the partition'], ['inside', 'Right', 'The line is the RIGHT face of the partition: it is built to the left of the line']]
  return [
    ['outside', 'Outside', 'The line is the OUTSIDE ' + (foundation ? 'edge of the foundation: it is laid inwards from the line' : 'face of the wall: it is built inwards from the line')],
    ['centre', 'Centre', 'The line is the MIDDLE of the ' + (foundation ? 'foundation' : 'wall') + ': half each side of it'],
    ['inside', 'Inside', 'The line is the INSIDE ' + (foundation ? 'edge of the foundation: it is laid outwards from the line' : 'face of the wall: it is built outwards from the line')],
  ]
}

// ── Measurement helpers ───────────────────────────────────────────────────────
function polylineLength(pts: TakeoffPoint[], mpp: number): number {
  let total = 0
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i - 1].x
    const dy = pts[i].y - pts[i - 1].y
    total += Math.sqrt(dx * dx + dy * dy)
  }
  return +(total * mpp).toFixed(3)
}

function rectArea(pts: TakeoffPoint[], mpp: number): number {
  if (pts.length < 2) return 0
  const w = Math.abs(pts[1].x - pts[0].x) * mpp
  const h = Math.abs(pts[1].y - pts[0].y) * mpp
  return +(w * h).toFixed(3)
}

function polygonArea(pts: TakeoffPoint[], mpp: number): number {
  let area = 0
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length
    area += pts[i].x * pts[j].y
    area -= pts[j].x * pts[i].y
  }
  return +(Math.abs(area) / 2 * mpp * mpp).toFixed(3)
}

function centroid(pts: TakeoffPoint[]): TakeoffPoint {
  const x = pts.reduce((s, p) => s + p.x, 0) / pts.length
  const y = pts.reduce((s, p) => s + p.y, 0) / pts.length
  return { x, y }
}

function fmt2(n: number | undefined) {
  return n != null ? n.toFixed(2) : '—'
}

function fmtM(n: number | undefined) {
  if (n == null) return '—'
  return n >= 1000 ? `${(n / 1000).toFixed(1)}km` : `${n.toFixed(2)}m`
}

// ── Floor helpers ─────────────────────────────────────────────────────────────

function rectPerimeter(pts: TakeoffPoint[], mpp: number): number {
  const w = Math.abs(pts[1].x - pts[0].x) * mpp
  const h = Math.abs(pts[1].y - pts[0].y) * mpp
  return +(2 * (w + h)).toFixed(3)
}

function polyPerimeter(pts: TakeoffPoint[], mpp: number): number {
  let total = 0
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length
    const dx = pts[j].x - pts[i].x
    const dy = pts[j].y - pts[i].y
    total += Math.sqrt(dx * dx + dy * dy)
  }
  return +(total * mpp).toFixed(3)
}

/**
 * Offset a polyline by d pixels perpendicular to its path.
 * Uses proper miter joins at interior vertices so the wall band stays
 * an even thickness around corners instead of flaring or pinching.
 * Miter length is clamped to 4× d to prevent spikes at very sharp angles.
 */
function offsetPoly(pts: TakeoffPoint[], d: number): TakeoffPoint[] {
  const n = pts.length
  if (n < 2) return pts

  // Unit normal for each segment (perpendicular, left of travel)
  const segNormals: TakeoffPoint[] = []
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1].x - pts[i].x
    const dy = pts[i + 1].y - pts[i].y
    const len = Math.hypot(dx, dy)
    segNormals.push(len > 0 ? { x: -dy / len, y: dx / len } : { x: 0, y: 0 })
  }

  return pts.map((pt, i) => {
    if (i === 0) {
      // Start: simple perpendicular offset from first segment
      const sn = segNormals[0]
      return { x: pt.x + sn.x * d, y: pt.y + sn.y * d }
    }
    if (i === n - 1) {
      // End: simple perpendicular offset from last segment
      const sn = segNormals[n - 2]
      return { x: pt.x + sn.x * d, y: pt.y + sn.y * d }
    }
    // Interior vertex — miter join
    const n1 = segNormals[i - 1]   // normal of incoming segment
    const n2 = segNormals[i]       // normal of outgoing segment
    // Bisector direction (sum of unit normals)
    const bx = n1.x + n2.x, by = n1.y + n2.y
    const bLen = Math.hypot(bx, by)
    if (bLen < 0.001) {
      // 180° turn (straight line) — just use either normal
      return { x: pt.x + n1.x * d, y: pt.y + n1.y * d }
    }
    // Scale factor: d / dot(bisector_unit, n1)
    // This keeps the wall face exactly d away from the centreline on both sides
    const dot = (bx / bLen) * n1.x + (by / bLen) * n1.y
    const scale = Math.abs(dot) > 0.1
      ? Math.max(-4 * Math.abs(d), Math.min(4 * Math.abs(d), d / dot))
      : Math.sign(d) * 4 * Math.abs(d)   // very sharp corner — clamp
    return { x: pt.x + (bx / bLen) * scale, y: pt.y + (by / bLen) * scale }
  })
}

/** Calculate a layer's qty from drawn geometry */
// calcLayerQty is imported from @/lib/takeoff-types

// ── High-visibility wall colours (readable on B&W / greyscale plans) ─────────
const WALL_LINE_COLOR = '#FF1111'   // vivid red face lines
const WALL_FILL_COLOR = '#FF8800'   // amber fill between the two leaves
const WALL_CAVI_COLOR = '#FF1111'   // red cavity centre dashes

const CAT_COLOR: Record<string, string> = {
  labour: '#f39c12', materials: '#3498db', plant: '#9b59b6', subcontractors: '#e74c3c', other: '#95a5a6',
}

// ── Theme ─────────────────────────────────────────────────────────────────────

const DARK_VARS: Record<string, string> = {
  '--to-bg':        '#0d1a0d',   // canvas / deepest bg
  '--to-panel':     '#162216',   // panels, topbar
  '--to-alt':       '#1a2a1a',   // secondary bg (rows, cards)
  '--to-hover':     '#1e2e1e',   // hover / tertiary
  '--to-active':    '#2b5a2b',   // active tool bg
  '--to-border':    '#2a3a2a',   // main border
  '--to-blt':       '#1e2a1e',   // light border
  '--to-active-bd': '#4a8a4a',   // active border
  '--to-btn-bd':    '#3a4a3a',   // button border
  '--to-text':      '#c8d8a8',   // primary text
  '--to-textb':     '#dde',      // bright text
  '--to-muted':     '#6a8a6a',   // muted text
  '--to-dim':       '#4a6a4a',   // dim / labels
  '--to-sub':       '#8aa',      // secondary text
  '--to-link':      '#9ab',      // links / dim accents
  '--to-input':     '#0d1a0d',   // input bg
  '--to-input-bd':  '#2a3a2a',   // input border
  '--to-accent':    '#7ab533',   // company green
  '--to-scrim':     'rgba(0,0,0,0.45)',
}

const LIGHT_VARS: Record<string, string> = {
  '--to-bg':        '#e8ecf0',
  '--to-panel':     '#ffffff',
  '--to-alt':       '#f5f6f8',
  '--to-hover':     '#f0f2f4',
  '--to-active':    'rgba(122,181,51,0.14)',
  '--to-border':    '#dde1e5',
  '--to-blt':       '#eaecef',
  '--to-active-bd': '#7ab533',
  '--to-btn-bd':    '#c8cdd5',
  '--to-text':      '#2b2f33',
  '--to-textb':     '#1e2022',
  '--to-muted':     '#6b7580',
  '--to-dim':       '#9aa0a8',
  '--to-sub':       '#6b7580',
  '--to-link':      '#4a7a9b',
  '--to-input':     '#ffffff',
  '--to-input-bd':  '#dde1e5',
  '--to-accent':    '#7ab533',
  '--to-scrim':     'rgba(30,32,34,0.6)',
}

// ── localStorage keys ─────────────────────────────────────────────────────────
const LS_KEY      = 'sbc_takeoff_project'
const LS_THEME    = 'sbc_takeoff_theme'
const LS_RECOVERY = 'sbc_takeoff_recovery'

// ── Recovery snapshot ─────────────────────────────────────────────────────────
interface RecoverySnapshot {
  id:          string
  label:       string      // "Recovery Snapshot - [name] - [datetime]"
  timestamp:   string      // ISO
  projectName: string
  project:     Omit<TakeoffProject, 'planImageUrl'>
  planImageUrl?: string    // included so full restore is possible
}

function saveRecoverySnapshot(snap: RecoverySnapshot) {
  try { localStorage.setItem(LS_RECOVERY, JSON.stringify(snap)) } catch {}
}

function loadRecoverySnapshot(): RecoverySnapshot | null {
  try {
    const raw = localStorage.getItem(LS_RECOVERY)
    return raw ? JSON.parse(raw) : null
  } catch { return null }
}

function loadProject(): TakeoffProject | null {
  try {
    const raw = localStorage.getItem(LS_KEY)
    return raw ? JSON.parse(raw) : null
  } catch { return null }
}

function saveProject(p: TakeoffProject) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(p)) } catch {}
}

function blankProject(): TakeoffProject {
  return {
    id: newProjectId(),
    name: '',
    address: '',
    jobType: 'Rear Extension',
    calibration: { mpp: DEFAULT_MPP, label: '1:100' },
    elements: [],
    items: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
}

// ── Export helpers ────────────────────────────────────────────────────────────
function exportJSON(project: TakeoffProject) {
  const { planImageUrl: _, ...rest } = project
  const blob = new Blob([JSON.stringify({ version: 1, ...rest }, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `takeoff-${project.name.replace(/\s+/g, '-')}.json`
  a.click()
}

function exportCSV(project: TakeoffProject) {
  const header = ['Name', 'Phase', 'Sub-Phase', 'Spec', 'Drawing Ref',
    'Length (m)', 'Width (m)', 'Height (m)', 'Area (m²)', 'Volume (m³)',
    'Qty', 'Unit', 'Building Regs Notes', 'Notes']

  const rows = project.items.map(item => [
    item.name, item.phase, item.subPhase ?? '', item.spec ?? '', item.drawingRef ?? '',
    item.length ?? '', item.width ?? '', item.height ?? '',
    item.area ?? '', item.volume ?? '',
    item.qty, item.unit,
    item.buildingRegsNotes ?? '', item.notes ?? '',
  ])

  const csv = [header, ...rows]
    .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n')

  const blob = new Blob([csv], { type: 'text/csv' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `takeoff-${project.name.replace(/\s+/g, '-')}.csv`
  a.click()
}

// ── SVG rect helper ───────────────────────────────────────────────────────────
function rectAttrs(pts: TakeoffPoint[]) {
  if (pts.length < 2) return { x: pts[0]?.x ?? 0, y: pts[0]?.y ?? 0, width: 0, height: 0 }
  const x = Math.min(pts[0].x, pts[1].x)
  const y = Math.min(pts[0].y, pts[1].y)
  const w = Math.abs(pts[1].x - pts[0].x)
  const h = Math.abs(pts[1].y - pts[0].y)
  return { x, y, width: w, height: h }
}

// ── Default item from element ─────────────────────────────────────────────────
function itemFromElement(el: DrawnElement, mpp: number): TakeoffItem {
  let length: number | undefined, area: number | undefined, qty = 1, unit = 'nr'

  if (el.type === 'line') {
    length = polylineLength(el.points, mpp)
    unit = 'm'; qty = length
  } else if (el.type === 'rect') {
    area = rectArea(el.points, mpp)
    unit = 'm²'; qty = area
  } else if (el.type === 'polygon') {
    area = polygonArea(el.points, mpp)
    unit = 'm²'; qty = area
  }

  return {
    id: uid(),
    elementId: el.id,
    name: el.label,
    phase: el.phase,
    qty: +(qty).toFixed(3),
    unit,
    length,
    area,
  }
}

/** A saved calculator's state with one number changed (its width, say), so it opens showing the new value; the state is left alone if it has none for that calculator */
function withCalcNumber(snap: CalcStateSnapshot | undefined, ns: string, key: string, value: number): CalcStateSnapshot | undefined {
  if (!snap || !snap.values?.[ns]) return snap
  return { ...snap, values: { ...snap.values, [ns]: { ...snap.values[ns], [key]: value } } }
}

/** The colours offered for a drawing on the plan */
/** a drawing that is not estimated is a flat shaded grey */
const NOT_ESTIMATED_FILL = '#b6bec9'
const NOT_ESTIMATED_LINE = '#6b7686'
const PLAN_COLOURS = ['#e74c3c', '#e67e22', '#f1c40f', '#27ae60', '#16a085', '#2980b9', '#8e44ad', '#2c3e50', '#7f8c8d', '#6d4c41', '#ad1457', '#000000']

// ── Openings a wall takes off: the ones typed in Properties and the doors and windows drawn on it ──────────
const openingsAreaOf = (item: TakeoffItem) => [...(item.openings ?? []), ...(item.drawnOpenings ?? [])].reduce((s, o) => s + o.width * o.height, 0)

/** The wall items kept in step with the doors and windows placed on their walls: each wall item carries the openings drawn on it (drawnOpenings) and its net area (and an internal wall's materials) follow. Nothing changes where nothing was drawn. */
const isWallPhase = (item: TakeoffItem) => item.phase === 'External Walls' || item.phase === 'Internal Walls & Partitions'

/**
 * A wall drawn as a line is first measured in METRES (its length). A door or window can only come off an AREA, so before anything is taken off, the wall is measured as length x height in m2
 * (an outside wall at its height, 2.7m if none; an inside wall 2.4m), as it is once its Properties have been opened. A wall that is already an area, or has no length, is returned as it is.
 * (A wall drawn after picking its phase from the list was left in metres, because it already had a height, so nothing ever came off it.)
 */
function asAreaWall(item: TakeoffItem): TakeoffItem {
  if (!isWallPhase(item) || item.length == null || (item.unit === 'm²' && item.area != null)) return item
  const h = item.phase === 'External Walls' ? (item.wallHeight ?? 2.7) : (item.wallConstructionType ? (item.wallHeight ?? 2.4) : 2.4)
  const area = +(item.length * h).toFixed(3)
  return { ...item, wallHeight: h, area, qty: area, unit: 'm²' }
}

/** An area-priced wall's quantity is its gross area less every opening (typed and drawn), and an inside wall's materials follow it. A wall priced another way keeps its own quantity. */
function netOfOpenings(item: TakeoffItem): TakeoffItem {
  if (item.unit !== 'm²' || item.area == null) return item
  const net = +Math.max(0, item.area - openingsAreaOf(item)).toFixed(3)
  const next: TakeoffItem = { ...item, qty: net }
  if (next.phase === 'Internal Walls & Partitions' && next.calculatedMaterials) {
    const sides = (next.finishSides ?? 2) as 1 | 2
    next.calculatedMaterials = calcMaterialLines((next.wallConstructionType ?? 'stud_metal_70') as WallConstructionType, (next.wallFinishType ?? 'board_skim') as WallFinishType, sides, net, next.calculatedMaterials)
    next.materialsConfirmed = false
  }
  return next
}

/** A wall with doors or windows drawn on it that is still measured in metres (made before the wall was measured as an area from the start): its area is worked out and the openings taken off */
const wallNeedsArea = (item: TakeoffItem) => isWallPhase(item) && (item.drawnOpenings?.length ?? 0) > 0 && item.length != null && !(item.unit === 'm²' && item.area != null)

function withDrawnOpenings(items: TakeoffItem[], placed: PlacedOpening[]): TakeoffItem[] {
  return items.map(item => {
    if (!item.elementId || !isWallPhase(item)) return item
    const drawn: WallOpening[] = placed.filter(o => o.wallId === item.elementId).map(o => ({
      id: 'po-' + o.id, type: wallOpeningTypeFor(o.kind), label: o.ref, width: o.widthMm / 1000, height: o.heightMm / 1000,
    }))
    const same = JSON.stringify(drawn) === JSON.stringify(item.drawnOpenings ?? [])
    const base = drawn.length > 0 ? asAreaWall(item) : item
    if (same && base === item) return item
    return netOfOpenings({ ...base, drawnOpenings: drawn.length ? drawn : undefined })
  })
}

// ── Recalculate all element-linked item quantities for a new mpp ──────────────
function recalcItemsForMpp(
  items: TakeoffItem[],
  elements: DrawnElement[],
  mpp: number,
  /** only remeasure the items drawn with these drawings (the showing sheet's: every other sheet has its own scale) */
  onlyElementIds?: Set<string>,
): TakeoffItem[] {
  return items.map(item => {
    if (!item.elementId) return item               // manual items: leave untouched
    if (onlyElementIds && !onlyElementIds.has(item.elementId)) return item
    const el = elements.find(e => e.id === item.elementId)
    if (!el) return item

    let length: number | undefined, area: number | undefined, volume: number | undefined
    let qty = item.qty
    let unit = item.unit

    if (el.type === 'line') {
      length = polylineLength(el.points, mpp)
      // Wall items: recalculate gross area and net area from new length
      if (item.phase === 'External Walls' && item.wallHeight != null) {
        unit = 'm²'   // the quantity below is an area, so the unit is too (a wall left in metres showed 7.95 m beside an area)
        area = +(length * item.wallHeight).toFixed(3)
        const openingsArea = openingsAreaOf(item)
        qty = +(Math.max(0, area - openingsArea)).toFixed(3)
      } else if (item.phase === 'Foundations' && item.foundationWidth != null) {
        // Foundation line: qty = lm; area = footprint; volume = excavation/concrete
        qty  = length
        const _wM = (item.foundationWidth ?? 600) / 1000
        const _dM = (item.foundationDepth ?? 1000) / 1000
        area   = +(length * _wM).toFixed(3)
        volume = +(length * _wM * _dM).toFixed(3)
      } else {
        qty = length
      }
    } else if (el.type === 'rect') {
      area = rectArea(el.points, mpp)
      // Wall items: preserve opening deductions
      if (item.phase === 'External Walls') {
        const openingsArea = openingsAreaOf(item)
        qty = +(Math.max(0, area - openingsArea)).toFixed(3)
      } else {
        qty = area
      }
    } else if (el.type === 'polygon') {
      area = polygonArea(el.points, mpp)
      // Wall items: preserve opening deductions
      if (item.phase === 'External Walls') {
        const openingsArea = openingsAreaOf(item)
        qty = +(Math.max(0, area - openingsArea)).toFixed(3)
      } else {
        qty = area
      }
    }

    const perimeter = item.perimeter != null
      ? (el.type === 'rect' && el.points.length >= 2
          ? rectPerimeter(el.points, mpp)
          : el.type === 'polygon' && el.points.length >= 3
            ? polyPerimeter(el.points, mpp)
            : undefined)
      : undefined

    return { ...item, qty: +(qty).toFixed(3), unit, length, area, perimeter, ...(volume !== undefined && { volume }) }
  })
}

// ── Panel modes ───────────────────────────────────────────────────────────────
type PanelMode = 'schedule' | 'properties'

// ── Component ─────────────────────────────────────────────────────────────────
// ── Layers panel component ────────────────────────────────────────────────────

interface LayersPanelProps {
  drawnPhases:  readonly string[]
  hiddenPhases: Set<string>
  phaseColors:  Record<string, string>
  onToggle:     (ph: TakeoffPhase) => void
  onShowAll:    () => void
  onHideAll:    () => void
  darkMode:     boolean
  hiddenCount:  number
}

function LayersPanel({ drawnPhases, hiddenPhases, phaseColors, onToggle, onShowAll, onHideAll, darkMode, hiddenCount }: LayersPanelProps) {
  const [open, setOpen] = useState(false)

  return (
    <div style={{ position: 'absolute', top: 10, left: 10, zIndex: 20 }}>
      {/* Trigger button */}
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '5px 10px', borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 600,
          background: open ? 'var(--to-panel)' : 'var(--to-alt)',
          border: `1px solid ${open ? 'var(--to-active-bd)' : 'var(--to-border)'}`,
          color: 'var(--to-text)', boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
          transition: 'all 0.12s',
        }}
        title="Toggle phase layer visibility"
      >
        <span>🗂</span>
        <span>Layers</span>
        {hiddenCount > 0 && (
          <span style={{ background: '#e74c3c', color: '#fff', borderRadius: 9, fontSize: 9, padding: '0 5px', fontWeight: 700 }}>
            {hiddenCount}
          </span>
        )}
        <span style={{ fontSize: 9, color: 'var(--to-muted)' }}>{open ? '▲' : '▼'}</span>
      </button>

      {/* Dropdown panel */}
      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, marginTop: 4, minWidth: 200,
          background: 'var(--to-panel)', border: '1px solid var(--to-border)', borderRadius: 8,
          boxShadow: '0 6px 24px rgba(0,0,0,0.28)', padding: '8px 0', zIndex: 30,
        }}>
          {/* Show all / Hide all */}
          <div style={{ display: 'flex', gap: 4, padding: '4px 10px 8px', borderBottom: '1px solid var(--to-border)' }}>
            <button onClick={onShowAll} style={{ flex: 1, fontSize: 10, padding: '3px 0', border: '1px solid var(--to-border)', borderRadius: 4, background: 'transparent', color: 'var(--to-accent)', cursor: 'pointer', fontWeight: 600 }}>
              Show All
            </button>
            <button onClick={onHideAll} style={{ flex: 1, fontSize: 10, padding: '3px 0', border: '1px solid var(--to-border)', borderRadius: 4, background: 'transparent', color: 'var(--to-muted)', cursor: 'pointer' }}>
              Hide All
            </button>
          </div>

          {/* Per-phase toggles */}
          {drawnPhases.map(ph => {
            const hidden = hiddenPhases.has(ph)
            return (
              <div
                key={ph}
                onClick={() => onToggle(ph as TakeoffPhase)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '6px 10px', cursor: 'pointer',
                  background: 'transparent', transition: 'background 0.1s',
                  opacity: hidden ? 0.5 : 1,
                }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--to-hover)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
              >
                {/* Colour swatch */}
                <div style={{
                  width: 10, height: 10, borderRadius: 2, flexShrink: 0,
                  background: phaseColors[ph] ?? '#888',
                  opacity: hidden ? 0.4 : 1,
                }} />
                {/* Phase name */}
                <span style={{ fontSize: 11, flex: 1, color: 'var(--to-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {ph.replace('External Works & Landscaping', 'Ext. Works')
                     .replace('Internal Walls & Partitions', 'Int. Walls')
                     .replace('Site Setup & Demolition', 'Demolition')  // legacy compat
                     .replace('Plastering & Boarding', 'Plastering')
                     .replace('Structural Frame', 'Struct. Frame')
                     .replace('Windows & Doors', 'Windows/Doors')
                     .replace('Plumbing & Heating', 'Plumbing')
                     .replace('Drainage & Services', 'Drainage')
                     .replace('Joinery & Fixtures', 'Joinery')
                     .replace('Tiling & Finishes', 'Tiling')
                     .replace('Floors & Screeds', 'Floors')
                     .replace('Preliminaries', 'Prelims')}
                </span>
                {/* Toggle indicator */}
                <span style={{ fontSize: 13, flexShrink: 0, color: hidden ? 'var(--to-muted)' : 'var(--to-accent)' }}>
                  {hidden ? '○' : '●'}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default function TakeoffPage() {
  const router = useRouter()

  // Project state
  const [project, setProject] = useState<TakeoffProject>(() => loadProject() ?? blankProject())
  // Restore plan image from saved project on first load
  const [planImage, setPlanImage] = useState<string | null>(() => {
    const saved = loadProject()
    return saved?.planImageUrl ?? null
  })

  // Supabase auth — userId loaded once on mount
  const [userId, setUserId] = useState<string | null>(null)
  // Debounced save function — stable ref, created once
  const debouncedSaveRef = useRef(makeDebouncedSave(2000))

  // Canvas / drawing state
  const [tool, setTool] = useState<DrawingTool>('select')
  const [drawPoints, setDrawPoints] = useState<TakeoffPoint[]>([])
  // The measure tool's finished line stays on the plan until it is cleared. It is never saved and never priced.
  const [measureDone, setMeasureDone] = useState<{ points: TakeoffPoint[] } | null>(null)
  useEffect(() => { if (tool !== 'measure') setMeasureDone(null) }, [tool])
  useEffect(() => { if (tool !== 'guide') { setGuideBase(null); setGuideTyped(''); setSelectedGuideId(null) } }, [tool])
  const [mousePos, setMousePos] = useState<TakeoffPoint>({ x: 0, y: 0 })
  const [isDrawing, setIsDrawing] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [activePhase, setActivePhase] = useState<TakeoffPhase>('External Walls')
  const [showGrid, setShowGrid] = useState(true)
  const [svgSize, setSvgSize] = useState({ w: 1200, h: 800 })

  // Panel
  const [panelMode, setPanelMode] = useState<PanelMode>('schedule')
  const [editingItem, setEditingItem] = useState<TakeoffItem | null>(null)
  const [editingElement, setEditingElement] = useState<DrawnElement | null>(null)
  const [phaseDefaults, setPhaseDefaults] = useState<TakeoffItem | null>(null)
  // The item whose assembly calculator window is open, if any. Tied to an item id so selecting a
  // different wall closes it without any extra bookkeeping.
  const [assemblyWindowItemId, setAssemblyWindowItemId] = useState<string | null>(null)
  // Electrics: the kind of point and room for the next click, and the placed point that is selected
  const [electricTypeId, setElectricTypeId] = useState('dbl-socket')
  const [electricRoom, setElectricRoom] = useState('')
  const [electricBatch, setElectricBatch] = useState<string[]>([])   // points placed since the last Done: they can be put in a room together
  const [selectedElectricPointId, setSelectedElectricPointId] = useState<string | null>(null)
  // Plumbing & Heating: the kind of fitting (and radiator type and height) for the next click, the room it goes in when it is outside any room, and the placed fitting that is selected
  const [plumbTypeId, setPlumbTypeId] = useState('radiator')
  const [plumbRadType, setPlumbRadType] = useState('k2')
  const [plumbRadHeight, setPlumbRadHeight] = useState(600)
  const [plumbRoom, setPlumbRoom] = useState('')
  const [selectedPlumbPointId, setSelectedPlumbPointId] = useState<string | null>(null)
  // Drainage & Services: the kind of chamber, manhole or gully for the next click, where it is (in words), and the placed item that is selected
  const [drainKind, setDrainKind] = useState<import('@/lib/drain-items-units').DrainItemKind>('ic')
  const [drainWhere, setDrainWhere] = useState('')
  const [selectedDrainPointId, setSelectedDrainPointId] = useState<string | null>(null)
  // Kitchens on the plan: the Line tool in 'draw a base or wall run' mode, the appliance the next click places, which kitchen they go into, and the run or appliance that is selected
  const [kitchenDraw, setKitchenDraw] = useState<KitchenRunType | false>(false)
  const [kitchenKind, setKitchenKind] = useState<KitchenItemKind>('sink')
  const [kitchenCurrentId, setKitchenCurrentId] = useState<string | null>(null)
  const [selectedKitchenId, setSelectedKitchenId] = useState<string | null>(null)
  // the symbol library: what the next click places, the one picked, and where the pointer is (for the ghost)
  const [selectedSymbolId, setSelectedSymbolId] = useState<string | null>(null)
  const [symbolCategory, setSymbolCategory] = useState<SymbolCategory>('kitchen')
  const [symbolTypeId, setSymbolTypeId] = useState('k-base')
  const [symbolSize, setSymbolSize] = useState<SymbolSize>(() => startSize(LAYOUT_SYMBOL_BY_ID['k-base']))
  const [symbolPlacing, setSymbolPlacing] = useState(false)
  const [symbolHover, setSymbolHover] = useState<TakeoffPoint | null>(null)
  const [viewSymbols, setViewSymbols] = useState(true)
  // heating pipe runs: the Line tool in 'draw a pipe run' mode, and the run that is selected
  const [pipeDraw, setPipeDraw] = useState(false)
  const [selectedPlumbPipeId, setSelectedPlumbPipeId] = useState<string | null>(null)
  // Windows & Doors: the kind, size and swing of the next opening, the placed opening that is selected, and where the pointer is (unsnapped) for the ghost
  const [openingKind, setOpeningKind] = useState<OpeningKind>('win-casement')
  const [openingNext, setOpeningNext] = useState<{ widthMm: number; heightMm: number; swing: WdSwing; style?: string; material?: PlacedOpening['material']; colour?: string; bars?: 'none' | 'georgian' | 'astragal' }>({ widthMm: 1200, heightMm: 1200, swing: 'in-left' })
  // the size the next structural opening is placed at (a doorway-sized knock-through to start)
  const [structNext, setStructNext] = useState<{ widthMm: number; heightMm: number }>({ widthMm: 2400, heightMm: 2100 })
  const [selectedOpeningId, setSelectedOpeningId] = useState<string | null>(null)
  // the little information pop-up when the mouse rests on a name tag (quick reference): which tag, and where the mouse was
  const [tagTip, setTagTip] = useState<{ id: string; x: number; y: number } | null>(null)
  const tagTipTimer = useRef<number | null>(null)
  const tagTipPos = useRef({ x: 0, y: 0 })
  const [rawMouse, setRawMouse] = useState<TakeoffPoint | null>(null)
  const [selectedTaskSubphaseId, setSelectedTaskSubphaseId] = useState<string | null>(null)
  // Send to Quote asks where it goes when the take-off is not linked to a saved quote: a new quote, or one of the saved quotes (it is then linked to it)
  const { quotes: savedQuotes, settings: appSettings } = useApp()
  // Print the drawing as a PDF (the options are kept per browser)
  const [printOpen, setPrintOpen] = useState(false)
  const [printOpts, setPrintOpts] = useState<PrintOptions>(DEFAULT_PRINT_OPTIONS)
  useEffect(() => { try { const s = localStorage.getItem('sbc_takeoff_print'); if (s) setPrintOpts({ ...DEFAULT_PRINT_OPTIONS, ...JSON.parse(s) }) } catch { /* the options start as usual */ } }, [])
  const changePrintOpts = (o: PrintOptions) => { setPrintOpts(o); try { localStorage.setItem('sbc_takeoff_print', JSON.stringify(o)) } catch { /* not kept */ } }
  const [sendChooser, setSendChooser] = useState(false)
  // a request from the quote page to open one of its take-offs (or a fresh one), acted on once the cloud sync has settled
  const [pendingQuoteOpen, setPendingQuoteOpen] = useState<OpenForQuote | null>(null)
  // Tiling Preparation: what the next drawing is for (the floor, the walls, or both), chosen before drawing and put on each item drawn
  const [drawPrepScope, setDrawPrepScope] = useState<PrepDrawnFor>('floor')
  const [sendQuoteSearch, setSendQuoteSearch] = useState('')
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)

  // Calibration dialog
  const [showCalib, setShowCalib] = useState(false)
  // Scale presets need the paper size: asked once per plan that is not a PDF page of a known size
  const [showPaperModal, setShowPaperModal] = useState(false)
  const [pendingDenom, setPendingDenom] = useState<number | null>(null)
  const [calibDrawing, setCalibDrawing] = useState(false)
  const [calibPts, setCalibPts] = useState<TakeoffPoint[]>([])
  const [calibReal, setCalibReal] = useState('')
  const [calibLabel, setCalibLabel] = useState('1:100')

  // Header edit
  const [editingName, setEditingName] = useState(false)
  const [showClientModal, setShowClientModal] = useState(false)

  // Theme
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try { return localStorage.getItem(LS_THEME) !== 'light' } catch { return true }
  })
  const toggleTheme = () => setDarkMode(d => {
    const next = !d
    try { localStorage.setItem(LS_THEME, next ? 'dark' : 'light') } catch {}
    return next
  })
  const TV = darkMode ? DARK_VARS : LIGHT_VARS   // theme vars shorthand

  // Toast notification
  const [toast, setToast] = useState<string | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  function showToast(msg: string) {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToast(msg)
    toastTimerRef.current = setTimeout(() => setToast(null), 2800)
  }

  // Construction Layer Editor modal
  const [layerModal, setLayerModal] = useState<{
    layer:   FloorLayer
    makeup:  FloorMakeup
    item:    TakeoffItem
    area:    number
    perim:   number
    accent:  string
  } | null>(null)

  // Reset / recovery state
  const [showClearModal, setShowClearModal]   = useState(false)
  const [showResetModal, setShowResetModal]   = useState(false)
  const [resetInProgress, setResetInProgress] = useState(false)
  const [recoverySnap, setRecoverySnap]       = useState<RecoverySnapshot | null>(() => loadRecoverySnapshot())

  // Floor tool state
  const [floorDrawMode, setFloorDrawMode] = useState<'rect' | 'polygon'>('rect')
  const [activeFloorMakeup, setActiveFloorMakeup] = useState<string>(FLOOR_MAKEUPS[1].id) // default: concrete slab

  // Custom wall types (localStorage — fallback when DB not available)
  const [customWallTypes, setCustomWallTypes] = useState<FloorMakeup[]>([])
  useEffect(() => { setCustomWallTypes(loadCustomWallTypes()) }, [])

  // DB wall types — master source of truth from Back Office (Supabase)
  const [dbWallTypes, setDbWallTypes] = useState<FloorMakeup[]>([])

  // Computed: DB takes precedence; localStorage fallback when DB not loaded yet
  // ALL_WALL_MAKEUPS = WALL_MAKEUPS + DWARF_WALL_MAKEUPS; DB takes precedence when loaded
  const allWallMakeups = dbWallTypes.length > 0 ? dbWallTypes : [...ALL_WALL_MAKEUPS, ...customWallTypes]

  // Back Office labour trades — loaded once, used by LabourCostBuilder in every panel
  const [labourTrades, setLabourTrades] = useState<BOLabourTrade[]>([])

  // Back Office Phases & Tasks — live, replaces the old static ALL_PHASE_SUBPHASES +
  // per-browser local-storage "custom sub-phase" layer entirely. This is deliberately the
  // same data Back Office → Phases & Tasks and Assemblies read/write (Assemblies is just a
  // different view onto these same tables, not a separate source) — so anything changed in
  // Back Office shows up here next time this page loads. Doesn't cover the separate wall/
  // floor "build-up" system (External Walls, Floors & Screeds, Foundations, Plastering &
  // Boarding, Roof) — that already has its own live fetch (fetchWallTypesWithLayers above).
  const [boPhases, setBoPhases] = useState<BOPhase[]>([])
  const [boSubPhases, setBoSubPhases] = useState<BOSubPhase[]>([])
  const [boTasks, setBoTasks] = useState<BOTask[]>([])

  // Map a live BOTask onto the same PhaseTask shape the old static data used, so every
  // call site below (which expects PhaseTask's field names) keeps working unchanged.
  function boTaskToPhaseTask(t: BOTask): PhaseTask {
    return {
      id: t.id, name: t.name, unit: (t.unit as PhaseTaskUnit) || 'nr', defaultQty: t.default_qty,
      labour: t.labour_cost, materials: t.materials_cost, plant: t.plant_cost,
      subcontractor: t.subcontract_cost, other: t.other_cost,
      notes: t.description || t.client_description || undefined,
    }
  }
  // Replaces the old static getAllSubphasesForPhase(phase) from lib/phase-tasks.ts — same
  // name and signature, so nothing below needed to change, just where the data comes from.
  const getAllSubphasesForPhase = useCallback((phaseName: string): PhaseSubphase[] => {
    const phase = boPhases.find(p => p.name === phaseName)
    if (!phase) return []
    // a retired sub-phase, or an old price list a calculator now prices, is not offered unless something in this take-off already uses it (the store of the openings on the plan does not count)
    const inUse = new Set(project.items.filter(it => !it.wdSummary || it.assemblyResult).map(it => it.taskSubphaseId))
    const replaced = replacedSubPhaseIds(boSubPhases)
    const isCalc = (c?: string | null) => (c && BUILT_ASSEMBLY_CANON_IDS[c] ? 0 : 1)
    return boSubPhases
      .filter(sp => sp.phase_id === phase.id && ((!isRetiredSubPhase(sp.canonical_id) && !replaced.has(sp.id)) || inUse.has(sp.id)))
      // the calculators come first (so the one a list starts on is a calculator), each group keeping its Back Office order
      .sort((a, b) => isCalc(a.canonical_id) - isCalc(b.canonical_id))
      .map((sp): PhaseSubphase => ({
        id: sp.id, phase: phaseName, name: sp.name, markupPct: sp.markup_pct,
        tasks: boTasks.filter(t => t.sub_phase_id === sp.id).map(boTaskToPhaseTask),
      }))
  }, [boPhases, boSubPhases, boTasks, project.items])
  // Replaces the old static getTasksForSubphase(subphaseId).
  function getTasksForSubphase(subphaseId: string): PhaseTask[] {
    return boTasks.filter(t => t.sub_phase_id === subphaseId).map(boTaskToPhaseTask)
  }
  // The phase list itself (left-hand sidebar, the phase-assignment dropdown, the layers
  // panel, the schedule summary) — live order + current names from Back Office, falling
  // back to the static canonical list before the fetch completes or if Back Office has no
  // phases yet, so the sidebar isn't empty on first paint.
  const livePhaseNames: TakeoffPhase[] = boPhases.length > 0
    ? [...boPhases].sort((a, b) => a.display_order - b.display_order).map(p => p.name as TakeoffPhase)
    : [...TAKEOFF_PHASES]

  // an old Demolition list that one of its calculators now prices (see lib/ai-calc-first.ts)
  function demoReplaced(demoId: string): boolean {
    const bo = boSubPhases.find(b => b.canonical_id === 'demo-' + demoId)
    return !!bo && replacedSubPhaseIds(boSubPhases).has(bo.id)
  }

  // Custom demolition subphases (loaded from localStorage on mount)
  const [customDemoSubphases, setCustomDemoSubphases] = useState<DemoSubphase[]>([])
  useEffect(() => { setCustomDemoSubphases(loadCustomDemoSubphases()) }, [])

  // The Demolition list (Construction Type) follows Back Office like every other phase: its names, order, prices and markups, and only what is kept (a sub-phase deleted or hidden there is gone here).
  // The ids stay the old built-in ones ('structural', 'wall-removal-calc' ...) for the standard entries, so take-off items saved before this still find theirs; a sub-phase or task added in Back Office
  // uses its own id. A calculator entry keeps its calculator. Until Back Office has loaded (or if it has no Demolition sub-phases at all) the built-in list is used, so the picker is never empty.
  const liveDemoSubs = useMemo((): DemoSubphase[] => {
    const phase = boPhases.find(p => p.name === 'Demolition') ?? boPhases.find(p => p.name === 'Site Setup & Demolition')
    const subs = phase ? boSubPhases.filter(sp => sp.phase_id === phase.id).sort((a, b) => a.display_order - b.display_order) : []
    if (subs.length === 0) return getAllDemoSubphases(customDemoSubphases)
    return subs.map((sp): DemoSubphase => {
      const id = sp.canonical_id?.startsWith('demo-') ? sp.canonical_id.slice(5) : sp.id
      const builtIn = DEFAULT_DEMO_SUBPHASES.find(d => d.id === id)
      const tasks = boTasks.filter(t => t.sub_phase_id === sp.id).sort((a, b) => a.display_order - b.display_order).map((t): DemoTask => {
        const tc = (t as unknown as { canonical_id?: string | null }).canonical_id
        return {
          id: tc?.startsWith('demo-') ? tc.slice(5) : t.id, name: t.name, clientDescription: t.client_description || t.description || '',
          unit: (t.unit || 'item') as DemoTask['unit'], defaultQty: t.default_qty || 1,
          labourCost: t.labour_cost, materialCost: t.materials_cost, plantCost: t.plant_cost, wasteCost: t.waste_cost, subcontractorCost: t.subcontract_cost, otherCost: t.other_cost,
          showInTakeoff: true, showInAiScope: true,
        }
      })
      return { id, name: sp.name, markupPct: sp.markup_pct, tasks, ...(builtIn?.calculatorId ? { calculatorId: builtIn.calculatorId } : {}) }
    })
  }, [boPhases, boSubPhases, boTasks, customDemoSubphases])

  // Refs
  const svgRef = useRef<SVGSVGElement>(null)
  const queuedFinishRef = useRef<DrawnElement | null>(null)
  const queuedFloorMakeupRef = useRef<string | null>(null)
  const queuedTaskSubphaseIdRef = useRef<string | null>(null)
  const queuedTaskIdRef = useRef<string | null>(null)
  const queuedTaskNameRef = useRef<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const importJsonRef = useRef<HTMLInputElement>(null)

  // Loading a plan (a PDF's pages take a moment to draw)
  const [pdfLoading, setPdfLoading] = useState(false)
  // Adding a plan: from this computer, or from a customer's files (the contact card's Files)
  const [planChooserOpen, setPlanChooserOpen] = useState(false)
  // a blank sheet to draw on with no plan behind it: its paper, scale and name while it is being asked for
  const [blankForm, setBlankForm] = useState<{ paper: string; denom: number; name: string } | null>(null)
  /** the roof item that is having joists clicked onto it (Esc or Done ends it) */
  const [addJoistFor, setAddJoistFor] = useState<string | null>(null)
  useEffect(() => {
    if (!addJoistFor) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setAddJoistFor(null) }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [addJoistFor])
  const [filePickerOpen, setFilePickerOpen] = useState(false)
  // Sheets (plans): the one showing, whether its picture is missing from this device, and a nudge to reload the picture after it is put back
  const activeSheetId = activeSheetIdOf(project)
  // Levels (Foundations, Ground floor, First floor, Loft...): the one showing, and whether the level underneath is shown faintly as a guide
  const activeLevelId = activeLevelIdOf(project)
  const [viewGhost, setViewGhost] = useState(true)
  const [levelMenuOpen, setLevelMenuOpen] = useState(false)
  // the toolbar's drop-down menus (one open at a time; a click anywhere else closes it) and whether the side panel (schedule / properties) is shown
  const [openMenu, setOpenMenu] = useState<null | 'phase' | 'more' | 'file' | 'view' | 'clear' | 'select'>(null)
  // several things selected at once (keys "kind:id", lib/takeoff-select.ts), and the box being dragged round some
  const [multi, setMulti] = useState<string[]>([])
  // the wall view (one wall seen straight on): open or not, and what was picked on the plan when it was opened (the wall to start on)
  const [wallView, setWallView] = useState<{ symbolId?: string | null; openingId?: string | null; elementId?: string | null; roomIdx?: number } | null>(null)
  // the 3D view of a room: open or not, and the room (or the symbol) picked when it was opened
  const [room3d, setRoom3d] = useState<{ symbolId?: string | null; roomIdx?: number } | null>(null)
  const [selBox, setSelBox] = useState<{ a: TakeoffPoint; b: TakeoffPoint } | null>(null)
  const selSwallow = useRef(false)   // the click that follows a selection gesture does nothing else
  const [panelOpen, setPanelOpen] = useState(true)
  // a tablet: the Menu sheet (every toolbar) and the pull-out Schedule / Properties panel, both closed to start so the drawing has the screen
  const [tabMenu, setTabMenu] = useState(false)
  const [tabPanel, setTabPanel] = useState(false)
  // the toolbars: where each is docked, its name, text or icons, order and whether it shows (kept per browser, see lib/takeoff-toolbars.ts), and the open right-click menu
  const [toolbars, setToolbars] = useState<TbPref[]>(() => defaultToolbars())
  const [tbMenu, setTbMenu] = useState<{ id: TbId | null; x: number; y: number } | null>(null)
  const tbLoaded = useRef(false)
  useEffect(() => { try { const r = JSON.parse(localStorage.getItem('sbc_takeoff_toolbars') ?? 'null'); if (r) setToolbars(mergeToolbars(r)) } catch {} }, [])
  useEffect(() => {
    if (!tbLoaded.current) { tbLoaded.current = true; return }
    try { localStorage.setItem('sbc_takeoff_toolbars', JSON.stringify(toolbars)) } catch {}
  }, [toolbars])
  useEffect(() => {
    if (!tbMenu) return
    const close = (e: MouseEvent) => { if (!(e.target as Element | null)?.closest?.('[data-tbmenu]')) setTbMenu(null) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setTbMenu(null) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [tbMenu])
  useEffect(() => {
    if (!openMenu) return
    const close = (e: MouseEvent) => { if (!(e.target as Element | null)?.closest?.('[data-menu]')) setOpenMenu(null) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenMenu(null) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [openMenu])
  // copying the showing level onto another: whether the box is open, where to, and which kinds of drawing
  const [copyOpen, setCopyOpen] = useState(false)
  const [copyTo, setCopyTo] = useState('')
  const [copyPhases, setCopyPhases] = useState<Set<string>>(new Set())
  const [sheetImageMissing, setSheetImageMissing] = useState(false)
  const [imageNonce, setImageNonce] = useState(0)
  // Plan pictures are kept on this device AND in the account (so a take-off's plans open on any computer): where each sheet's copy in the account has got to
  const [sheetImageLoading, setSheetImageLoading] = useState(false)
  const [pictureSync, setPictureSync] = useState<Record<string, 'saving' | 'saved' | 'failed' | 'too-big'>>({})
  const uploadAttempted = useRef(new Set<string>())
  const autosaveErrorShown = useRef(false)
  // How drawings show on a busy plan (kept per person in this browser, not in the take-off): a white halo under each, a name tag on each, and how much the plan picture is faded
  const [viewHalo, setViewHalo] = useState(true)
  const [viewTags, setViewTags] = useState(true)
  const [viewFade, setViewFade] = useState(30)
  const [viewRooms, setViewRooms] = useState(true)
  // measurements written on the plan: the outside length of each outside wall, the inside length of each side of a room, and the size of each room (kept per browser with the other View choices)
  const [viewDimOut, setViewDimOut] = useState(false)
  const [viewDimIn, setViewDimIn] = useState(false)
  const [viewRoomSize, setViewRoomSize] = useState(false)
  const [viewDimUnit, setViewDimUnit] = useState<'mm' | 'cm' | 'm'>('m')   // the unit the measurements are written in
  // a wall drawn as one run of several sides becomes one wall per side (so each can be clicked, edited and deleted on its own)
  const [splitWalls, setSplitWalls] = useState(true)
  // which part of a wall or foundation the line is, for the next one drawn in each phase (chosen in the panel before drawing; kept per browser)
  const [drawAlign, setDrawAlign] = useState<Record<string, LineAlign>>({})
  // snap the cursor to the grid (its spacing in metres); the grid itself is the Grid tick
  const [gridSnap, setGridSnap] = useState(false)
  const [gridStep, setGridStep] = useState(1)
  const [selectedRoomPt, setSelectedRoomPt] = useState<TakeoffPoint | null>(null)
  // the card that names a room on the plan: the point of the room it is for, and whether it came up by itself (a room just closed) or was asked for (its name was clicked)
  const [nameCard, setNameCard] = useState<{ x: number; y: number; auto: boolean } | null>(null)
  const [askNames, setAskNames] = useState(true)
  // the room edge being drawn was started with the 'Close a room' button (it goes back to Select afterwards)
  const closeRoomRef = useRef(false)
  // set when a wall, a room edge or a drawn room has just been made: the rooms as they were then, so a new one can be asked about
  const askNameRef = useRef<{ rooms: DetectedRoom[]; view: string; at: number } | null>(null)
  // the rectangle or polygon tool is drawing a ROOM (picked while the Rooms tool was active, or from the Rooms panel), not a priced drawing
  const [roomDraw, setRoomDraw] = useState<false | 'room' | 'edge'>(false)
  useEffect(() => { if (tool !== 'rect' && tool !== 'polygon' && tool !== 'line') setRoomDraw(false) }, [tool])
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null)
  // construction guides (endless lines the drawing points snap to): the Guides tool's way of working, the one picked, the line an offset is measured from and the distance typed for it (mm)
  const [guideMode, setGuideMode] = useState<'move' | 'h' | 'v' | 'angle' | 'offset'>('move')
  const [selectedGuideId, setSelectedGuideId] = useState<string | null>(null)
  const [guideBase, setGuideBase] = useState<PickLine | null>(null)
  const [guideTyped, setGuideTyped] = useState('')
  const [viewGuides, setViewGuides] = useState(true)
  const [guideSnapOn, setGuideSnapOn] = useState(true)
  const guideDragRef = useRef<{ id: string } | null>(null)
  // Join Corner: the first wall picked (its side), waiting for the second
  const [joinFirst, setJoinFirst] = useState<{ id: string; idx: number } | null>(null)
  // Select a wall, then Shift-click a second one: the two walls (and the sides nearest each other) wait here for the Join button
  const [joinPair, setJoinPair] = useState<{ aId: string; aIdx: number; bId: string; bIdx: number } | null>(null)
  useEffect(() => { if (tool !== 'join') setJoinFirst(null) }, [tool])
  const tagDragRef = useRef<{ id: string; sx: number; sy: number; dx0: number; dy0: number } | null>(null)
  // the View choices are read back before they are written (otherwise the first save would put the defaults over what was kept)
  const [viewPrefsReady, setViewPrefsReady] = useState(false)
  useEffect(() => {
    try {
      const r = JSON.parse(localStorage.getItem('sbc_takeoff_view') ?? 'null')
      if (r && typeof r === 'object') {
        if (typeof r.halo === 'boolean') setViewHalo(r.halo)
        if (typeof r.tags === 'boolean') setViewTags(r.tags)
        if (typeof r.rooms === 'boolean') setViewRooms(r.rooms)
        if (typeof r.symbols === 'boolean') setViewSymbols(r.symbols)
        if (typeof r.askNames === 'boolean') setAskNames(r.askNames)
        if (typeof r.ghost === 'boolean') setViewGhost(r.ghost)
        if (typeof r.dimOut === 'boolean') setViewDimOut(r.dimOut)
        if (typeof r.dimIn === 'boolean') setViewDimIn(r.dimIn)
        if (typeof r.roomSize === 'boolean') setViewRoomSize(r.roomSize)
        if (r.dimUnit === 'mm' || r.dimUnit === 'cm' || r.dimUnit === 'm') setViewDimUnit(r.dimUnit)
        if (typeof r.panel === 'boolean') setPanelOpen(r.panel)
        if (typeof r.splitWalls === 'boolean') setSplitWalls(r.splitWalls)
        if (r.drawAlign && typeof r.drawAlign === 'object') setDrawAlign(Object.fromEntries(Object.entries(r.drawAlign as Record<string, unknown>).filter(([k, v]) => isAlignPhase(k) && (v === 'outside' || v === 'centre' || v === 'inside'))) as Record<string, LineAlign>)
        if (typeof r.gridSnap === 'boolean') setGridSnap(r.gridSnap)
        if (typeof r.gridStep === 'number' && r.gridStep > 0) setGridStep(r.gridStep)
        if (typeof r.guides === 'boolean') setViewGuides(r.guides)
        if (typeof r.guideSnap === 'boolean') setGuideSnapOn(r.guideSnap)
        if (typeof r.fade === 'number' && r.fade >= 0 && r.fade <= 75) setViewFade(r.fade)
      }
    } catch {}
    setViewPrefsReady(true)
  }, [])
  useEffect(() => { if (!viewPrefsReady) return; try { localStorage.setItem('sbc_takeoff_view', JSON.stringify({ halo: viewHalo, tags: viewTags, fade: viewFade, rooms: viewRooms, askNames, ghost: viewGhost, panel: panelOpen, dimOut: viewDimOut, dimIn: viewDimIn, roomSize: viewRoomSize, dimUnit: viewDimUnit, splitWalls, gridSnap, gridStep, guides: viewGuides, guideSnap: guideSnapOn, drawAlign, symbols: viewSymbols })) } catch {} }, [viewSymbols, viewHalo, viewTags, viewFade, viewRooms, viewGhost, panelOpen, viewDimOut, viewDimIn, viewRoomSize, viewDimUnit, splitWalls, gridSnap, gridStep, viewGuides, guideSnapOn, drawAlign, askNames, viewPrefsReady])
  const lastSaveError = useRef('')
  const idMigration = useRef<string | null>(null)
  const oldPictureFolders = useRef<string[]>([])
  const cloudPictureIds = useRef<{ key: string; ids: Set<string> | null } | null>(null)
  const [scheduleSheetFilter, setScheduleSheetFilter] = useState<string>('all')
  // with levels, the schedule lists the showing level's items only (an item with no drawing, like the electrics or doors-and-windows summary, is job-wide and always listed) unless this is ticked
  const [scheduleAllLevels, setScheduleAllLevels] = useState(false)
  // My Take-offs: the list of take-offs saved to the account
  const [showTakeoffList, setShowTakeoffList] = useState(false)
  const [takeoffList, setTakeoffList] = useState<TakeoffSummary[] | null>(null)
  const [takeoffListError, setTakeoffListError] = useState('')
  const [newTakeoffName, setNewTakeoffName] = useState('')
  const [takeoffBusy, setTakeoffBusy] = useState(false)

  // Zoom / pan state
  const [zoom, setZoom] = useState(1)
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 })
  const [isPanning, setIsPanning] = useState(false)
  const [spaceHeld, setSpaceHeld] = useState(false)
  // Drawing aids: snap to the corners, ends and mid-points of drawings already on the plan, keep a line horizontal or vertical (Shift does it for one line), type an exact length while drawing, undo and redo
  const [snapOn, setSnapOn] = useState(true)
  const [orthoOn, setOrthoOn] = useState(false)
  const [shiftHeld, setShiftHeld] = useState(false)
  const [snapInfo, setSnapInfo] = useState<SnapResult | null>(null)
  const [typed, setTyped] = useState('')
  const [, setHistoryTick] = useState(0)
  const historyRef = useRef<History<{ elements: DrawnElement[]; items: TakeoffItem[] }> | null>(null)
  const [canvasImgSize, setCanvasImgSize] = useState<{ w: number; h: number } | null>(null)
  const panStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 })
  const hasPannedRef = useRef(false)
  // ── Touch (a tablet): a finger works as the mouse does, two fingers pan and pinch to zoom ────────────────────────────────────
  // 'coarse' is the hardware signal for a touchscreen as the main pointer (never the window size), so a mouse or a trackpad is unchanged. A single finger is turned into the same mouse events the drawing code
  // already handles (so drawing, picking, dragging a wall or a corner and panning all behave as with a mouse); a second finger cancels that and pans and zooms instead; a double tap is a double click.
  const [coarse, setCoarse] = useState(false)
  const [topOffset, setTopOffset] = useState(0)
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)')
    const measure = () => { setCoarse(mq.matches); const tb = document.querySelector('.topbar'); setTopOffset(tb ? Math.round(tb.getBoundingClientRect().bottom) : 0) }
    measure()
    mq.addEventListener('change', measure)
    window.addEventListener('resize', measure)
    window.addEventListener('orientationchange', measure)
    return () => { mq.removeEventListener('change', measure); window.removeEventListener('resize', measure); window.removeEventListener('orientationchange', measure) }
  }, [])
  const touchPtrs = useRef(new Map<number, { x: number; y: number }>())
  const touchGesture = useRef<{ cx: number; cy: number; dist: number } | null>(null)
  const touchTap = useRef<{ id: number; target: EventTarget; sx: number; sy: number; x: number; y: number; t: number; moved: boolean } | null>(null)
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null)
  const viewRef = useRef({ zoom: 1, pan: { x: 0, y: 0 } })
  viewRef.current = { zoom, pan: panOffset }
  const snapPx = coarse ? 22 : 10   // how close a point has to be to snap: a fingertip is wider than a mouse pointer

  // A take-off from before sheets keeps its one plan inside the project: move it into Sheet 1. The picture goes to the device's own database (off the 5MB localStorage, where one big plan could stop
  // the whole take-off from saving), and the project keeps only the sheet's name and scale.
  useEffect(() => {
    const saved = loadProject()
    if (!saved?.planImageUrl || saved.sheets?.length) return
    const sheetId = uid()
    ;(async () => {
      await putSheetImage(saved.id, sheetId, saved.planImageUrl!)
      setProject(p => {
        if (p.sheets?.length) return p
        const { planImageUrl: _moved, ...rest } = p
        return addSheets(rest as TakeoffProject, [makeSheet(sheetId, 'Plan 1')])
      })
    })()
  }, []) // run once on mount

  // Show the picture of the sheet that is showing: the copy on this device first, then the copy in the account (a take-off opened on another computer), which is kept on this device from then on.
  // A sheet whose picture is in neither place says so, and Add Plan fills it.
  const sheetImageLoadedOnce = useRef(false)
  useEffect(() => {
    setSheetImageLoading(false)
    if (!activeSheetId) return
    let alive = true
    ;(async () => {
      let url = await getSheetImage(project.id, activeSheetId)
      if (!url && userId) {
        if (!alive) return
        setSheetImageLoading(true)
        url = await downloadSheetPicture(createClient(), userId, project.id, activeSheetId)
        if (!alive) return
        setSheetImageLoading(false)
        if (url) {
          await putSheetImage(project.id, activeSheetId, url)
          setPictureSync(m => ({ ...m, [activeSheetId]: 'saved' }))
        }
      }
      if (!alive) return
      setSheetImageMissing(!url)
      setPlanImage(url)
      if (!url) { setCanvasImgSize(null); return }
      const img = new Image()
      img.onload = () => {
        if (!alive) return
        setCanvasImgSize({ w: img.naturalWidth, h: img.naturalHeight })
        // the first picture after opening the page keeps the view as it was; changing sheet fits the new plan to the screen
        if (sheetImageLoadedOnce.current) fitToScreen(img.naturalWidth, img.naturalHeight)
        sheetImageLoadedOnce.current = true
      }
      img.src = url
    })()
    return () => { alive = false }
  }, [activeSheetId, project.id, imageNonce, userId]) // eslint-disable-line react-hooks/exhaustive-deps

  // A take-off made before this fix has a short random id, which the account's database refuses (its id is a UUID), so it was only ever saved on this computer. Give it a real id, moving its plan pictures across, then it saves normally.
  useEffect(() => {
    if (isUuid(project.id) || idMigration.current === project.id) return
    if (!project.sheets?.length && project.planImageUrl) return   // a very old one-plan take-off is moved into a sheet first
    idMigration.current = project.id
    const oldId = project.id
    const newId = newProjectId()
    const sheetIds = (project.sheets ?? []).map(s => s.id)
    ;(async () => {
      for (const sid of sheetIds) {
        const url = await getSheetImage(oldId, sid)
        if (url) await putSheetImage(newId, sid, url)
      }
      oldPictureFolders.current.push(oldId)
      setProject(p => (p.id === oldId ? { ...p, id: newId } : p))
      deleteProjectImages(oldId)
    })()
  }, [project.id, project.sheets?.length, project.planImageUrl]) // eslint-disable-line react-hooks/exhaustive-deps

  // Pictures uploaded to the account under the old reference are removed once the account is known
  useEffect(() => {
    if (!userId) return
    for (const oldId of oldPictureFolders.current.splice(0)) deleteProjectPictures(createClient(), userId, oldId)
  }, [userId, project.id])

  /** Puts a sheet's picture in the account in the background (drawing never waits for it). */
  async function savePictureToAccount(projectId: string, sheetId: string, dataUrl: string) {
    if (!userId) return
    uploadAttempted.current.add(userId + ':' + projectId + ':' + sheetId)
    setPictureSync(m => ({ ...m, [sheetId]: 'saving' }))
    const result = await uploadSheetPicture(createClient(), userId, projectId, sheetId, dataUrl)
    setPictureSync(m => ({ ...m, [sheetId]: result }))
    if (result === 'saved') {
      if (cloudPictureIds.current?.ids) cloudPictureIds.current.ids.add(sheetId)
    } else if (result === 'too-big') {
      showToast('That plan is too big to save to your account (over 10MB even squeezed). It is kept on this computer only.')
    } else {
      showToast('Could not save a plan to your account just now. It is kept on this computer: press the warning on its sheet tab to try again.')
    }
  }

  async function retryPictureToAccount(sheetId: string) {
    const local = await getSheetImage(project.id, sheetId)
    if (local) await savePictureToAccount(project.id, sheetId, local)
  }

  // Plans loaded before pictures were kept in the account (or while offline) are put there once, when the take-off is open.
  useEffect(() => {
    if (!userId || !project.sheets?.length) return
    ;(async () => {
      const sb = createClient()
      const key = userId + ':' + project.id
      if (cloudPictureIds.current?.key !== key) cloudPictureIds.current = { key, ids: await listCloudPictureSheetIds(sb, userId, project.id) }
      const ids = cloudPictureIds.current.ids
      if (!ids) return   // could not read the account's list just now: try again next visit rather than upload blind
      for (const sh of project.sheets ?? []) {
        const k = key + ':' + sh.id
        if (uploadAttempted.current.has(k)) continue
        uploadAttempted.current.add(k)
        if (ids.has(sh.id)) { setPictureSync(m => (m[sh.id] ? m : { ...m, [sh.id]: 'saved' })); continue }
        const local = await getSheetImage(project.id, sh.id)
        if (local) await savePictureToAccount(project.id, sh.id, local)
      }
    })()
  }, [userId, project.id, project.sheets?.length]) // eslint-disable-line react-hooks/exhaustive-deps

  // Phase layer visibility — phases in this set are hidden on the canvas
  const [hiddenPhases, setHiddenPhases] = useState<Set<TakeoffPhase>>(new Set())
  function togglePhaseVisibility(ph: TakeoffPhase) {
    setHiddenPhases(prev => {
      const next = new Set(prev)
      next.has(ph) ? next.delete(ph) : next.add(ph)
      return next
    })
  }

  // Drag-to-move state
  const dragRef = useRef<{
    id: string
    startSvgX: number
    startSvgY: number
    origPoints: TakeoffPoint[]
    vertexIndex?: number   // set = drag single vertex; undefined = drag whole shape
    /** points of other walls that follow this drag (joined corners, tees) */
    links?: DragLink[]
  } | null>(null)
  const [isDraggingEl, setIsDraggingEl] = useState(false)

  // ── Persist on change ──────────────────────────────────────────────────────
  useEffect(() => {
    const p = { ...project, updatedAt: new Date().toISOString() }
    // Plans are kept in the device's own database once the take-off has sheets: never inside the saved project (localStorage holds about 5MB, and one big plan filling it stopped the whole take-off saving)
    if (p.sheets?.length) delete p.planImageUrl
    else if (planImage) p.planImageUrl = planImage
    // Tier 3 — synchronous write to localStorage (immediate cache + recovery)
    saveProject(p)
    // Tier 3 — debounced async write to Supabase (system of record)
    if (userId && !isEmptyTakeoff(p)) {
      const sb = createClient()
      debouncedSaveRef.current(sb, p, userId, msg => {
        if (autosaveErrorShown.current) return
        autosaveErrorShown.current = true
        showToast('Could not save this take-off to your account: ' + msg + ' It is still kept on this computer.')
      })
    }
  }, [project, planImage, userId])

  // ── Supabase auth + initial cloud sync ─────────────────────────────────────
  // Step 1: get the current user on mount.
  // Step 2: check if the cloud project is newer than localStorage and merge.
  useEffect(() => {
    const sb = createClient()
    sb.auth.getUser().then(async ({ data }) => {
      const uid = data.user?.id ?? null
      setUserId(uid)
      if (!uid) return

      // Load DB wall types (Back Office master source of truth)
      fetchWallTypesWithLayers(sb, uid).then(types => {
        const makeups = wallTypesToMakeups(types)
        if (makeups.length > 0) setDbWallTypes(makeups)
      })

      // Load Back Office labour trades (for LabourCostBuilder in every panel)
      fetchLabourTrades(sb, uid).then(trades => {
        setLabourTrades(trades.filter(t => t.active))
      })

      // Load Back Office Phases & Tasks live — see the boPhases/boSubPhases/boTasks
      // declaration above for why this replaces the old static + local-storage picker.
      Promise.all([fetchPhases(sb, uid), fetchSubPhases(sb, uid), fetchTasks(sb, uid)]).then(([ph, sp, tk]) => {
        setBoPhases(ph.filter(p => p.active))
        setBoSubPhases(sp.filter(s => s.active))
        setBoTasks(tk.filter(t => t.active))
      })

      // The quote page asked for one of its take-offs (or a fresh one) to be opened: read it now, act on it once the cloud sync below has settled (it could otherwise put the old take-off back over the one opened)
      let pendingOpen: OpenForQuote | null = null
      try { pendingOpen = parseOpenForQuote(sessionStorage.getItem('sbc_takeoff_open')); sessionStorage.removeItem('sbc_takeoff_open') } catch { /* no storage */ }

      // Async cloud sync — merge if the Supabase record has a newer updatedAt
      const syncCloud = async () => {
        const local = loadProject()
        if (!local?.id) return
        const remote = await loadTakeoffFromSupabase(sb, local.id, uid)
        if (!remote) return
        const remoteTime = new Date(remote.updatedAt).getTime()
        const localTime  = new Date(local.updatedAt ?? 0).getTime()
        if (remoteTime > localTime) {
          // Cloud is newer — restore remote data (keep planImageUrl from local)
          setProject(prev => ({
            ...remote,
            planImageUrl: prev.planImageUrl,
            sheets: remote.sheets ?? prev.sheets,
            activeSheetId: remote.activeSheetId ?? prev.activeSheetId,
          }))
        }
      }
      await syncCloud()
      if (pendingOpen) setPendingQuoteOpen(pendingOpen)
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // "Open in Take-off" on a saved quote, choosing one of the quote's take-offs (or a fresh one): the take-off on screen is put safely in your account first (and the switch is NOT made if that fails),
  // then the chosen one is opened, linked to the quote, with the quote's customer, address and job name filling its blanks.
  useEffect(() => {
    const pend = pendingQuoteOpen
    if (!pend || !userId) return
    setPendingQuoteOpen(null)
    ;(async () => {
      setTakeoffBusy(true)
      try {
        const saved = await saveCurrentToCloud()
        if (!saved) { alert('Could not save the take-off on screen to your account just now, so Take-off was not switched to ' + pend.link.ref + '. It is still here, unchanged. Check your connection and try Open in Take-off again.'); return }
        if (pend.id) {
          const remote = await loadTakeoffFromSupabase(createClient(), pend.id, userId)
          if (!remote) { alert('Could not open that take-off. Check your connection and try again.'); return }
          resetScreenForOtherTakeoff()
          setProject(linkProject({ ...remote, updatedAt: new Date().toISOString() }, pend.link))
          showToast('Opened "' + (remote.name || 'take-off') + '", linked to ' + pend.link.ref)
        } else {
          resetScreenForOtherTakeoff()
          setProject(linkProject({ ...blankProject(), name: '' }, pend.link))
          showToast('A new take-off for ' + pend.link.ref + ': Send to Quote will add it to that quote')
        }
      } finally {
        setTakeoffBusy(false)
      }
    })()
  }, [pendingQuoteOpen, userId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Opened from a saved quote ("Open in Take-off"): the take-off is linked to that quote, and Send to Quote goes back into it (the quote's customer, address and title fill the blanks)
  useEffect(() => {
    let raw: string | null = null
    try { raw = sessionStorage.getItem('sbc_takeoff_link_quote'); if (raw) sessionStorage.removeItem('sbc_takeoff_link_quote') } catch { /* no storage */ }
    if (!raw) return
    let link: { id: string; ref: string; title?: string; customer?: { name?: string; address?: string } }
    try { link = JSON.parse(raw) } catch { return }
    if (!link?.id) return
    const p0 = project
    if (p0.quoteId && p0.quoteId !== link.id && !window.confirm('This take-off is linked to ' + (p0.quoteRef || 'another quote') + '. Link it to ' + link.ref + ' instead?')) return
    if (!isEmptyTakeoff(p0) && !p0.quoteId && !window.confirm('Link the take-off on screen to ' + link.ref + '?\n\nOK links it (it keeps its drawings). Cancel leaves it as it is, not linked: press ✕ Close take-off for a fresh one, then use Open in Take-off on the quote again.')) return
    setProject(p => linkProject(p, link))
    showToast('Linked to ' + link.ref + ': Send to Quote will add this take-off to it')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Handle queued element (dblclick batching) ──────────────────────────────
  useEffect(() => {
    const el = queuedFinishRef.current
    if (!el) return
    queuedFinishRef.current = null
    const floorMakeupId = queuedFloorMakeupRef.current
    queuedFloorMakeupRef.current = null
    const taskSubphaseId = queuedTaskSubphaseIdRef.current
    queuedTaskSubphaseIdRef.current = null
    const taskId = queuedTaskIdRef.current
    queuedTaskIdRef.current = null
    const taskName = queuedTaskNameRef.current
    queuedTaskNameRef.current = null

    const item = itemFromElement(el, project.calibration.mpp)
    // With several plans, each priced item notes which sheet it was drawn on (editable, and it travels to the quote)
    if ((project.sheets?.length ?? 0) > 1) item.drawingRef = sheetName(project, el.sheetId) || item.drawingRef
    // which part of the wall or foundation the line is, as chosen in the panel before drawing (only when it is not the usual)
    const pickedAlign = drawAlign[item.phase]
    if (pickedAlign && isAlignPhase(item.phase) && pickedAlign !== defaultLineAlign(item.phase)) item.lineAlign = pickedAlign

    // Apply task info if this was a click-placed item
    if (taskSubphaseId && taskId) {
      item.taskSubphaseId = taskSubphaseId
      item.taskId = taskId
      if (taskName) item.name = taskName
      item.qty = 1
      item.unit = 'nr'
    }

    // Demolition: a Sub-Phase (and Task) picked before drawing, or a click-placed item, arrives as that Demolition type: a calculator entry opens its calculator, a task entry carries the task's pricing.
    // (Demolition items keep their own demo* fields, so the generic carry-over below does not apply to them.)
    if (item.phase === 'Demolition' && !item.demoSubphaseId) {
      const pickedSubId = taskSubphaseId ?? selectedTaskSubphaseId
      const pickedTaskId = taskId ?? selectedTaskId
      const bo = pickedSubId ? boSubPhases.find(sp => sp.id === pickedSubId) : undefined
      if (bo && boPhases.find(p => p.id === bo.phase_id)?.name === 'Demolition') {
        const dsId = bo.canonical_id?.startsWith('demo-') ? bo.canonical_id.slice(5) : bo.id
        const ds = liveDemoSubs.find(d => d.id === dsId)
        if (ds?.calculatorId) {
          Object.assign(item, { name: ds.name, spec: '', demoSubphaseId: ds.id, demoTaskId: undefined, demoMarkupPct: ds.markupPct, subPhase: ds.name, taskSubphaseId: bo.id, taskId: undefined,
            demoLabour: 0, demoMaterials: 0, demoPlant: 0, demoWaste: 0, demoSubcontractor: 0, demoOther: 0 })
        } else if (ds && ds.tasks.length > 0) {
          const boT = pickedTaskId ? boTasks.find(t => t.id === pickedTaskId) : undefined
          const dt = ds.tasks.find(t => t.name === boT?.name) ?? ds.tasks[0]
          const q = item.qty > 0 ? item.qty : dt.defaultQty
          Object.assign(item, { name: dt.name, spec: dt.clientDescription, demoSubphaseId: ds.id, demoTaskId: dt.id, demoMarkupPct: ds.markupPct, subPhase: ds.name, unit: dt.unit, qty: q,
            taskSubphaseId: undefined, taskId: undefined,
            demoLabour: +(dt.labourCost * q).toFixed(2), demoMaterials: +(dt.materialCost * q).toFixed(2), demoPlant: +(dt.plantCost * q).toFixed(2),
            demoWaste: +(dt.wasteCost * q).toFixed(2), demoSubcontractor: +(dt.subcontractorCost * q).toFixed(2), demoOther: +(dt.otherCost * q).toFixed(2) })
        }
      }
    }

    // A Sub-Phase picked in the properties panel before drawing carries onto the wall it draws.
    // Without this the wall screens ignored it and fell back to their own default (the first
    // build-up type for external walls, the first sub-phase for internal walls). Only an explicit
    // pick counts — the dropdown's un-touched default is what those screens already default to.
    // Walls are lines; a roof is a shape, so any roof element qualifies — but a roof only carries a
    // sub-phase that has a calculator (the others aren't used by the roof screen).
    if (!taskSubphaseId && selectedTaskSubphaseId &&
        ((el.type === 'line' && (item.phase === 'External Walls' || item.phase === 'Internal Walls & Partitions' || item.phase === 'Foundations')) ||
          item.phase === 'Roof' || MARKER_CALC_PHASES.has(item.phase) || (item.phase === 'Foundations' && el.type !== 'line'))) {
      const bo = boSubPhases.find(sp => sp.id === selectedTaskSubphaseId)
      const boPhaseName = bo ? boPhases.find(p => p.id === bo.phase_id)?.name : undefined
      const hasCalculator = !!(bo?.canonical_id && BUILT_ASSEMBLY_CANON_IDS[bo.canonical_id])
      const foundationFits = item.phase !== 'Foundations' || (el.type === 'line' ? FOUNDATION_LINE_CALCS.has(bo?.canonical_id ?? '') : FOUNDATION_SHAPE_CALCS.has(bo?.canonical_id ?? ''))
      if (bo && boPhaseName === item.phase && foundationFits && ((item.phase !== 'Roof' && item.phase !== 'Foundations' && (!MARKER_CALC_PHASES.has(item.phase) || item.phase === 'Joinery & Fixtures' || item.phase === 'Structural Frame' || item.phase === 'Site Setup')) || hasCalculator)) {
        item.taskSubphaseId = bo.id
        item.subPhase = bo.name
        if (bo.canonical_id === 'tile-prep-rooms') item.prepScope = el.type === 'line' ? 'walls' : drawPrepScope
        if (item.phase === 'Foundations') {
          if (el.type === 'line') {
            const pairedType = Object.entries(FOUNDATION_MAKEUP_BY_TYPE).find(([, mk]) => mk && WALL_MAKEUP_TO_SUBPHASE_CANONICAL[mk] === bo.canonical_id)?.[0]
            if (pairedType) item.foundationType = pairedType
          } else {
            const pairedMakeupId = Object.keys(WALL_MAKEUP_TO_SUBPHASE_CANONICAL).find(k => WALL_MAKEUP_TO_SUBPHASE_CANONICAL[k] === bo.canonical_id)
            const pairedMakeup = (PHASE_MAKEUPS['Foundations'] ?? []).find(m => m.id === pairedMakeupId)
            if (pairedMakeup) { item.floorMakeupId = pairedMakeup.id; item.spec = pairedMakeup.clientDescription }
          }
        }
        if (item.phase === 'External Walls' || item.phase === 'Roof') {
          // Some sub-phases pair with one of the Build-up Types (e.g. Cavity Wall – Full Fill, Flat
          // Roof) — set that too, so the item arrives as that type rather than the default one.
          const pairedMakeupId = Object.keys(WALL_MAKEUP_TO_SUBPHASE_CANONICAL)
            .find(k => WALL_MAKEUP_TO_SUBPHASE_CANONICAL[k] === bo.canonical_id)
          const pairedMakeup = pairedMakeupId
            ? (item.phase === 'Roof' ? (PHASE_MAKEUPS['Roof'] ?? []) : allWallMakeups).find(m => m.id === pairedMakeupId)
            : undefined
          if (pairedMakeup) { item.floorMakeupId = pairedMakeup.id; item.spec = pairedMakeup.clientDescription }
        }
      }
    }

    // A floor takes the Sub-Phase shown in the panel before it is drawn (the one picked, or the first in the list, which is what the dropdown shows): its Build-Up Type, and its calculator when it has one.
    // (It used to arrive as a concrete slab whatever the panel showed, so a block and beam floor had to be changed again after drawing.)
    if (item.phase === 'Floors & Screeds' && el.type !== 'line' && !floorMakeupId) {
      const subs = getAllSubphasesForPhase('Floors & Screeds')
      const pick = subs.find(sp => sp.id === selectedTaskSubphaseId) ?? subs[0]
      if (pick) {
        const bo = boSubPhases.find(b => b.id === pick.id)
        const canonical = bo?.canonical_id ?? undefined
        const pairedId = canonical ? Object.keys(WALL_MAKEUP_TO_SUBPHASE_CANONICAL).find(k => WALL_MAKEUP_TO_SUBPHASE_CANONICAL[k] === canonical) : undefined
        const makeup = (pairedId ? FLOOR_MAKEUPS.find(m => m.id === pairedId) : undefined) ?? FLOOR_MAKEUPS.find(m => m.name.trim().toLowerCase() === pick.name.trim().toLowerCase())
        if (makeup) { item.floorMakeupId = makeup.id; item.spec = makeup.clientDescription }
        if (bo && canonical && FLOOR_SHAPE_CALCS.has(canonical)) { item.taskSubphaseId = bo.id; item.subPhase = bo.name }
      }
    }

    // A line drawn in Drainage & Services is a drain run: it starts as the Underground Drainage (by run) calculator (its length is the first run), unless another sub-phase was picked first
    if (item.phase === 'Drainage & Services' && el.type === 'line' && !item.taskSubphaseId && !taskSubphaseId) {
      const drainPhase = boPhases.find(p => p.name === 'Drainage & Services')
      const bo = boSubPhases.find(b => b.canonical_id === 'drain-runs' && (!drainPhase || b.phase_id === drainPhase.id))
      if (bo) { item.taskSubphaseId = bo.id; item.subPhase = bo.name }
    }

    // An outline drawn with the Line tool for the Underfloor Heating calculator is an AREA (a polygon): it is measured, shown and snapped as a floor, not as a pipe
    if (item.phase === 'Plumbing & Heating' && el.type === 'line' && el.points.length >= 3 && item.taskSubphaseId && boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id === 'plumb-ufh') {
      el.type = 'polygon'
      const a = polygonArea(el.points, project.calibration.mpp)
      item.length = undefined; item.area = a; item.unit = 'm²'; item.qty = +a.toFixed(3)
    }

    // The same for the tiling calculators that are priced from a FLOOR: an outline of three or more points drawn with the Line tool for Floor Tiling (by room), Electric Underfloor Heating, or Tiling Preparation chosen as the floor or the
    // whole room is an AREA (a polygon), so the tag shows its m² and the calculator is sized from it, instead of showing the line's length while the calculator measures a closed shape. (Wall Tiling and Tiling Preparation for the walls keep a line: it is a wall's length.)
    if (item.phase === 'Tiling & Finishes' && el.type === 'line' && el.points.length >= 3 && item.taskSubphaseId) {
      const canon = boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id
      if (canon === 'tile-floor-rooms' || canon === 'tile-ufh-electric' || (canon === 'tile-prep-rooms' && drawPrepScope !== 'walls')) {
        el.type = 'polygon'
        const a = polygonArea(el.points, project.calibration.mpp)
        item.length = undefined; item.area = a; item.unit = 'm²'; item.qty = +a.toFixed(3)
        if (canon === 'tile-prep-rooms') item.prepScope = drawPrepScope
      }
    }

    // A line drawn in Plumbing & Heating is a pipe run: it starts as the Pipework Runs calculator (its length is the first run), unless another sub-phase was picked first
    if (item.phase === 'Plumbing & Heating' && el.type === 'line' && !item.taskSubphaseId && !taskSubphaseId) {
      const plumbPhase = boPhases.find(p => p.name === 'Plumbing & Heating')
      const bo = boSubPhases.find(b => b.canonical_id === 'plumb-pipework' && (!plumbPhase || b.phase_id === plumbPhase.id))
      if (bo) { item.taskSubphaseId = bo.id; item.subPhase = bo.name }
    }

    // Apply phase defaults to the new item
    if (phaseDefaults) {
      // Copy over phase default properties (but keep element-specific ones)
      const levelWallMm = (item.phase === 'External Walls' || item.phase === 'Internal Walls & Partitions') ? project.levels?.find(l => l.id === levelOf(el, project))?.heightMm : undefined
      item.wallHeight = item.wallHeight ?? (levelWallMm ? levelWallMm / 1000 : undefined) ?? phaseDefaults.wallHeight
      item.wallBandPx = item.wallBandPx ?? phaseDefaults.wallBandPx
      item.foundationWidth = item.foundationWidth ?? phaseDefaults.foundationWidth
      item.foundationDepth = item.foundationDepth ?? phaseDefaults.foundationDepth
      item.foundationType = item.foundationType ?? phaseDefaults.foundationType
      if (phaseDefaults.spec) item.spec = item.spec ?? phaseDefaults.spec
      if (phaseDefaults.subPhase) item.subPhase = item.subPhase ?? phaseDefaults.subPhase
    }

    // An outside wall drawn as a line is priced by area from the start (length x height), as it is once its Properties are opened: a phase picked from the list gives it a height straight away, which used to leave it
    // in metres, so a door or window placed on it had no area to come off
    if (item.phase === 'External Walls' && el.type === 'line' && item.wallHeight != null && item.length != null && item.area == null) {
      const a = +(item.length * item.wallHeight).toFixed(3)
      item.area = a; item.qty = a; item.unit = 'm²'
    }

    // Floor-specific enrichment
    if (floorMakeupId) {
      item.floorMakeupId = floorMakeupId
      const makeup = FLOOR_MAKEUPS.find(m => m.id === floorMakeupId)
      if (makeup) item.spec = makeup.clientDescription
      // Compute perimeter from geometry
      if (el.type === 'rect' && el.points.length >= 2) {
        item.perimeter = rectPerimeter(el.points, project.calibration.mpp)
      } else if (el.type === 'polygon' && el.points.length >= 3) {
        item.perimeter = polyPerimeter(el.points, project.calibration.mpp)
      }
    }

    // A wall drawn as one run of several sides (the three walls of an extension, say) becomes one wall for each side
    const isWallRun = splitWalls && el.type === 'line' && el.points.length > 2 && (el.phase === 'External Walls' || el.phase === 'Internal Walls & Partitions')
    const built = isWallRun ? buildWallSides(el, item) : null
    const newEls = built && built.els.length > 1 ? built.els : [el]
    const newItems = built && built.els.length > 1 ? built.items : [item]
    setProject(p => ({
      ...p,
      elements: [...p.elements, ...newEls],
      items: [...p.items, ...newItems],
    }))
    if (newEls.length > 1) showToast(`Drawn as ${newEls.length} separate walls: click any side to edit or delete it. (Turn this off under the tools if you want one wall.)`)
    setSelectedId(newEls[0].id)
    setPanelMode('properties')
    setEditingElement(newEls[0])
    setEditingItem(newItems[0])
    setPhaseDefaults(null)
    // Reset task selection after placing item
    setSelectedTaskSubphaseId(null)
    setSelectedTaskId(null)
  })

  // ── Keep editingItem in sync when project.items is recalculated ──────────────
  useEffect(() => {
    if (!editingItem) return
    const fresh = project.items.find(it => it.id === editingItem.id)
    if (fresh && fresh !== editingItem) setEditingItem(fresh)
  }, [project.items]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── SVG container resize ───────────────────────────────────────────────────
  const containerRef = useRef<HTMLDivElement>(null)
  const scheduleContainerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const obs = new ResizeObserver(entries => {
      const el = entries[0]?.contentRect
      if (el) setSvgSize({ w: el.width, h: el.height })
    })
    if (containerRef.current) obs.observe(containerRef.current)
    return () => obs.disconnect()
  }, [])

  // ── Fit image to canvas ────────────────────────────────────────────────────
  function fitToScreen(imgW?: number, imgH?: number) {
    const iw = imgW ?? canvasImgSize?.w
    const ih = imgH ?? canvasImgSize?.h
    if (!iw || !ih) { setZoom(1); setPanOffset({ x: 0, y: 0 }); return }
    const cw = svgSize.w
    const ch = svgSize.h
    const scale = Math.min(cw / iw, ch / ih) * 0.95
    setPanOffset({ x: (cw - iw * scale) / 2, y: (ch - ih * scale) / 2 })
    setZoom(scale)
  }

  // ── SVG coordinate helper (accounts for zoom/pan) ──────────────────────────
  // Accepts any mouse event (SVG-level or element-level)
  function svgCoords(e: React.MouseEvent): TakeoffPoint {
    const rect = svgRef.current!.getBoundingClientRect()
    const rawX = e.clientX - rect.left
    const rawY = e.clientY - rect.top
    return { x: (rawX - panOffset.x) / zoom, y: (rawY - panOffset.y) / zoom }
  }

  // ── Construction guides ────────────────────────────────────────────────────
  // Endless lines (kept with the sheet, on every level) that drawing points snap to: horizontal, vertical, angled, or a set distance off a wall, a drawing side or another guide. Never priced or scheduled.
  const guides = guidesOf(project)
  function guideBox(): GuideBox {
    const w = canvasImgSize?.w ?? svgSize.w / zoom, h = canvasImgSize?.h ?? svgSize.h / zoom
    return { x0: -300, y0: -300, x1: w + 300, y1: h + 300 }
  }
  /** what a point snaps to on the guides: the guides themselves, anywhere along them, and the places they cross (hidden guides, or snapping to them turned off, give nothing) */
  function guideSnapParts(excludeId?: string): { anchors: SnapAnchor[]; segments: [TakeoffPoint, TakeoffPoint][] } | null {
    if (!guideSnapOn || (!viewGuides && tool !== 'guide')) return null
    const gs = guides.filter(g => g.id !== excludeId)
    if (!gs.length) return null
    const box = guideBox()
    return { anchors: guideCrossings(gs, box).map(p => ({ ...p, kind: 'end' as const })), segments: guideSegments(gs, box) }
  }
  function addGuide(g: Guide | null) {
    if (!g) { showToast('Those two points are the same place: a guide needs a direction'); return }
    setProject(p => setGuides(p, [...guidesOf(p), g]))
    setSelectedGuideId(g.id)
  }
  function deleteGuide(id: string) {
    setProject(p => setGuides(p, guidesOf(p).filter(g => g.id !== id)))
    setSelectedGuideId(null)
    showToast('Guide deleted')
  }
  /** every line an offset guide can be measured from: the guides, the faces of the walls (the inside of the outside walls, both sides of the partitions) and the sides of every drawing */
  function guideBaseLines(): PickLine[] {
    const faces = [...insideFaces().segments, ...partitionFaces().segments]
    const sides = segmentsFor(elementsOnActiveSheet(project).filter(el => !hiddenPhases.has(el.phase)))
    return [
      ...guides.map(g => ({ a: g.a, b: g.b, endless: true })),
      ...faces.map(([a, b]) => ({ a, b, endless: false })),
      ...sides.map(([a, b]) => ({ a, b, endless: false })),
    ]
  }
  /** an offset guide, `distPx` plan pixels from the line being measured from, on the side the cursor is on */
  function placeOffsetGuide(distPx: number) {
    if (!guideBase) return
    if (!(distPx > 0)) { showToast('That is on the line itself: move the cursor off it, or type a distance'); return }
    const o = offsetLine(guideBase.a, guideBase.b, mousePos, distPx)
    addGuide(guideFromPoints(uid(), o.a, o.b))
    setGuideTyped('')
  }
  function commitGuideOffset() {
    const mm = parseFloat(guideTyped)
    if (!(mm > 0)) { showToast('Type a distance in millimetres, like 600'); return }
    if (project.sheets?.find(s => s.id === activeSheetId)?.scaleSet === false) { showToast('Set the scale for this sheet first: a distance needs it'); return }
    placeOffsetGuide(mm / 1000 / project.calibration.mpp)
  }
  /** a click with the Guides tool, by what it is doing */
  function guideClick(e: React.MouseEvent) {
    const raw = svgCoords(e)
    if (guideMode === 'move') { setSelectedGuideId(nearestGuide(guides, raw, 8 / zoom)?.id ?? null); return }
    if (guideMode === 'h' || guideMode === 'v') {
      const pt = drawingPoint(raw).pt
      addGuide(guideMode === 'h' ? horizontalGuide(uid(), pt.y, pt.x) : verticalGuide(uid(), pt.x, pt.y))
      return
    }
    if (guideMode === 'angle') {
      const pt = drawingPoint(raw).pt
      if (!isDrawing || drawPoints.length === 0) { setDrawPoints([pt]); setIsDrawing(true); return }
      addGuide(guideFromPoints(uid(), drawPoints[0], pt))
      setDrawPoints([]); setIsDrawing(false)
      return
    }
    // offset: first the line to measure from, then where the new guide goes (a click, or a distance typed in mm)
    if (!guideBase) {
      const lines = guideBaseLines()
      const r = nearestLine(raw, lines, 10 / zoom)
      if (r.index < 0) { showToast('Click a wall, the side of a drawing or a guide to measure from'); return }
      setGuideBase(lines[r.index]); setGuideTyped('')
      return
    }
    const pt = drawingPoint(raw).pt
    placeOffsetGuide(Math.abs(signedOffset(guideBase.a, guideBase.b, pt)))
  }
  /** pressing on a guide with the Guides tool (before whatever drawing is under it gets the click): it is picked and, dragged, moves sideways */
  /** Add joist: a click on the roof being edited puts a full-span joist there (running the roof's joist direction); the count goes to its calculator and its saved price is cleared */
  function handleAddJoistDown(e: React.MouseEvent<SVGSVGElement>) {
    if (!addJoistFor || e.button !== 0 || spaceHeld) return
    const it = project.items.find(i => i.id === addJoistFor)
    const el = it?.elementId ? project.elements.find(x => x.id === it.elementId) : undefined
    if (!it || !el) { setAddJoistFor(null); return }
    e.preventDefault(); e.stopPropagation()
    const pt = svgCoords(e)
    if (!pointInPolygon(pt, el.type === 'rect' ? cornersOf(el) : el.points)) { showToast('Click inside the roof to add a joist there'); return }
    setProject(p => ({ ...p, items: p.items.map(x => x.id === it.id ? { ...x, extraJoists: [...(x.extraJoists ?? []), { id: uid(), x: pt.x, y: pt.y }], assemblyResult: undefined } : x) }))
  }
  function handleGuideMouseDown(e: React.MouseEvent<SVGSVGElement>) {
    if (tool !== 'guide' || guideMode !== 'move' || e.button !== 0 || spaceHeld) return
    const g = nearestGuide(guides, svgCoords(e), 8 / zoom)
    if (!g) return
    e.preventDefault(); e.stopPropagation()
    guideDragRef.current = { id: g.id }
    setSelectedGuideId(g.id)
  }
  /** the guides on the plan: dashed teal lines running right across it (above the drawings, so one along a wall can still be seen) */
  function renderGuides() {
    if (!(viewGuides || tool === 'guide') || guides.length === 0) return null
    const box = guideBox()
    return (
      <g style={{ pointerEvents: 'none' }}>
        {guides.map(g => {
          const seg = clipToBox(g, box)
          if (!seg) return null
          const sel = tool === 'guide' && g.id === selectedGuideId
          return (
            <g key={'guide-' + g.id}>
              <line x1={seg[0].x} y1={seg[0].y} x2={seg[1].x} y2={seg[1].y} stroke="#ffffff" strokeOpacity={0.75} strokeWidth={3.5 / zoom} />
              <line x1={seg[0].x} y1={seg[0].y} x2={seg[1].x} y2={seg[1].y} stroke={sel ? SEL_COLOUR : '#0891b2'} strokeWidth={(sel ? 2 : 1.2) / zoom} strokeDasharray={`${10 / zoom} ${5 / zoom}`}><title>{guideName(g)}</title></line>
            </g>
          )
        })}
      </g>
    )
  }
  /** what the Guides tool is about to place: the guide following the cursor, the line an offset is measured from and the distance */
  function renderGuideGhost() {
    if (tool !== 'guide' || guideDragRef.current) return null
    const box = guideBox()
    const mpp = project.calibration.mpp
    const ghost = (l: { a: TakeoffPoint; b: TakeoffPoint }, key: string) => {
      const sg = clipToBox(l, box)
      return sg ? <line key={key} x1={sg[0].x} y1={sg[0].y} x2={sg[1].x} y2={sg[1].y} stroke="#0891b2" strokeWidth={1.3 / zoom} strokeDasharray={`${4 / zoom} ${4 / zoom}`} opacity={0.85} /> : null
    }
    const pick = (l: PickLine, key: string) => {
      const sg = l.endless ? clipToBox(l, box) : [l.a, l.b]
      return sg ? <line key={key} x1={sg[0].x} y1={sg[0].y} x2={sg[1].x} y2={sg[1].y} stroke="#f97316" strokeWidth={3.5 / zoom} opacity={0.8} /> : null
    }
    if (guideMode === 'h') return <g style={{ pointerEvents: 'none' }}>{ghost({ a: { x: 0, y: mousePos.y }, b: { x: 100, y: mousePos.y } }, 'gh')}</g>
    if (guideMode === 'v') return <g style={{ pointerEvents: 'none' }}>{ghost({ a: { x: mousePos.x, y: 0 }, b: { x: mousePos.x, y: 100 } }, 'gv')}</g>
    if (guideMode === 'angle') return isDrawing && drawPoints.length > 0 ? <g style={{ pointerEvents: 'none' }}>{ghost({ a: drawPoints[0], b: mousePos }, 'ga')}</g> : null
    if (guideMode !== 'offset') return null
    if (!guideBase) {
      const lines = guideBaseLines()
      const r = nearestLine(mousePos, lines, 10 / zoom)
      return r.index >= 0 ? <g style={{ pointerEvents: 'none' }}>{pick(lines[r.index], 'gp')}</g> : null
    }
    const typedMm = parseFloat(guideTyped)
    const dPx = typedMm > 0 ? typedMm / 1000 / mpp : Math.abs(signedOffset(guideBase.a, guideBase.b, mousePos))
    const o = offsetLine(guideBase.a, guideBase.b, mousePos, dPx)
    const sg = clipToBox(o, box)
    const mid = sg ? { x: (sg[0].x + sg[1].x) / 2, y: (sg[0].y + sg[1].y) / 2 } : null
    return (
      <g style={{ pointerEvents: 'none' }}>
        {pick(guideBase, 'gb')}
        {dPx > 0 && ghost(o, 'go')}
        {mid && dPx > 0 && <text x={mid.x + 6 / zoom} y={mid.y - 6 / zoom} fontSize={12 / zoom} fontWeight={700} fill="#0e7490" stroke="#ffffff" strokeWidth={3 / zoom} paintOrder="stroke">{Math.round(dPx * mpp * 1000)} mm</text>}
      </g>
    )
  }

  // ── Mouse handlers ─────────────────────────────────────────────────────────
  function handleMouseMove(e: React.MouseEvent<SVGSVGElement>) {
    if (tool === 'symbol' && symbolPlacing) setSymbolHover(svgCoords(e))
    // a name tag being dragged out of the way (the offset is kept on its drawing)
    if (tagDragRef.current) {
      const pt = svgCoords(e)
      const d = tagDragRef.current
      const dx = d.dx0 + (pt.x - d.sx), dy = d.dy0 + (pt.y - d.sy)
      if (d.id.startsWith('op:')) {
        const oid = d.id.slice(3)
        setProject(p => ({ ...p, items: p.items.map(it => (it.wdSummary ? { ...it, placedOpenings: (it.placedOpenings ?? []).map(o => (o.id === oid ? { ...o, tagDx: dx, tagDy: dy } : o)) } : it)) }))
      } else {
        setProject(p => ({ ...p, elements: p.elements.map(el => (el.id === d.id ? { ...el, tagDx: dx, tagDy: dy } : el)) }))
      }
      return
    }
    // a guide being dragged sideways (it snaps to corners and other guides, not to itself)
    if (guideDragRef.current) {
      const id = guideDragRef.current.id
      const pt = drawingPoint(svgCoords(e)).pt
      setProject(p => setGuides(p, guidesOf(p).map(g => (g.id === id ? moveGuideThrough(g, pt) : g))))
      return
    }
    // Element / vertex drag takes priority over everything
    if (dragRef.current) {
      const pt = svgCoords(e)
      let dx = pt.x - dragRef.current.startSvgX
      let dy = pt.y - dragRef.current.startSvgY
      const id = dragRef.current.id
      const orig = dragRef.current.origPoints
      const vi = dragRef.current.vertexIndex
      // a corner being dragged snaps to the corners, ends and mid-points of the other drawings
      if (vi !== undefined && (snapOn || gridSnap)) {
        const dragged = project.elements.find(el => el.id === id)
        const handle = dragged ? getElVertexHandles({ ...dragged, points: orig })[vi] : undefined
        if (dragged && handle) {
          const want = { x: handle.x + dx, y: handle.y + dy }
          // (the walls that are joined to this corner come with it, so they are not snapped to)
          const joined = new Set((dragRef.current?.links ?? []).map(l => l.elId))
          // an internal wall's end snaps to the inside face of the outside walls
          const floorDrag = snapOn && floorFaceSnap(dragged.type === 'line' ? 'line' : dragged.type === 'rect' ? 'rect' : 'polygon', dragged.phase, dragged.id)
          const inside = snapOn && (dragged.phase === 'Internal Walls & Partitions' || floorDrag) ? insideFaces() : null
          const parts2 = floorDrag ? partitionFaces() : null
          const anchors2 = [...anchorsFor(elementsOnActiveSheet(project).filter(el => el.id !== id && !joined.has(el.id) && !hiddenPhases.has(el.phase) && !(inside && el.phase === 'External Walls') && !(parts2 && el.phase === 'Internal Walls & Partitions'))), ...(inside ? inside.corners.map(c => ({ ...c, kind: 'end' as const })) : []), ...(parts2 ? parts2.corners.map(c => ({ ...c, kind: 'end' as const })) : [])]
          const segs2 = snapOn ? [...segmentsFor(wallsOnSheet().filter(el => el.id !== id && !joined.has(el.id) && !(inside && el.phase === 'External Walls') && !(parts2 && el.phase === 'Internal Walls & Partitions'))), ...(inside ? inside.segments : []), ...(parts2 ? parts2.segments : [])] : undefined
          const below = snapOn && dragged.phase === 'External Walls' ? lowerOuterWalls() : []
          const gp = snapOn ? guideSnapParts() : null
          const r = snapPoint(want, { anchors: [...(below.length ? [...anchors2, ...anchorsFor(below)] : anchors2), ...(gp ? gp.anchors : [])], radius: snapPx / zoom, snap: snapOn, ortho: false, grid: gridSnap ? { stepPx: gridMinorPx() } : undefined, segments: [...(below.length ? [...(segs2 ?? []), ...segmentsFor(below)] : (segs2 ?? [])), ...(gp ? gp.segments : [])] })
          // a corner of a drain run snaps to a placed chamber, manhole, gully or connection ahead of the usual snaps
          const dsn = snapOn && dragged.phase === 'Drainage & Services' && dragged.type === 'line' ? drainSnapPoint(want) : null
          const r2: SnapResult = dsn ? { pt: dsn, kind: 'end', target: dsn } : r
          dx += r2.pt.x - want.x; dy += r2.pt.y - want.y
          setSnapInfo(r2.kind === 'none' ? null : r2)
        }
      }
      const links = dragRef.current?.links ?? []
      setProject(prev => ({
        ...prev,
        elements: prev.elements.map(el => {
          if (el.id !== id) {
            // a wall joined to the one being moved: its joined end comes along (a tee end slides along its own line to stay on the moved wall)
            const mine = links.filter(l => l.elId === el.id)
            if (mine.length === 0) return el
            const pts = el.points.map(p => ({ ...p }))
            for (const l of mine) if (pts[l.k]) pts[l.k] = applyLink(l, dx, dy)
            return { ...el, points: pts }
          }
          if (vi === undefined) {
            // Whole-shape drag (existing behaviour)
            return { ...el, points: orig.map(p => ({ x: p.x + dx, y: p.y + dy })) }
          }
          // Single-vertex drag
          if (el.type === 'rect') {
            // Rect stores [p0, p1]. Virtual corners: 0=TL, 1=TR, 2=BR, 3=BL
            const p0 = { ...orig[0] }, p1 = { ...orig[1] }
            if      (vi === 0) { p0.x += dx; p0.y += dy }
            else if (vi === 1) { p1.x += dx; p0.y += dy }
            else if (vi === 2) { p1.x += dx; p1.y += dy }
            else if (vi === 3) { p0.x += dx; p1.y += dy }
            return { ...el, points: [p0, p1] }
          }
          // Line / polygon: move just the indexed point
          return { ...el, points: orig.map((p, i) => i === vi ? { x: p.x + dx, y: p.y + dy } : p) }
        }),
      }))
      return
    }
    if (isPanning) {
      const dx = e.clientX - panStart.current.x
      const dy = e.clientY - panStart.current.y
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) hasPannedRef.current = true
      setPanOffset({
        x: panStart.current.panX + dx,
        y: panStart.current.panY + dy,
      })
      return
    }
    if (tool === 'opening') setRawMouse(svgCoords(e))
    const snapped = drawingPoint(svgCoords(e))
    setMousePos(snapped.pt)
    setSnapInfo(snapped.kind === 'none' ? null : snapped)
  }

  function handleMouseDown(e: React.MouseEvent<SVGSVGElement>) {
    // Middle mouse, Space+left, or left button in select mode on canvas background = pan
    // (element onMouseDown calls stopPropagation so this won't fire for element clicks)
    if (!calibDrawing && (e.button === 1 || (e.button === 0 && spaceHeld) || (e.button === 0 && (tool === 'select' || (tool === 'guide' && guideMode === 'move'))))) {
      e.preventDefault()
      hasPannedRef.current = false
      setIsPanning(true)
      panStart.current = { x: e.clientX, y: e.clientY, panX: panOffset.x, panY: panOffset.y }
    }
  }

  function handleMouseUp() {
    if (guideDragRef.current) { guideDragRef.current = null; hasPannedRef.current = true; setSnapInfo(null); return }
    if (tagDragRef.current) { tagDragRef.current = null; hasPannedRef.current = true; return }
    if (dragRef.current) {
      // Mark as "panned" so handleSvgClick ignores the synthetic click that fires
      // after mouseup. When mousedown is on the vertex circle and mouseup lands on
      // the SVG background, the browser fires a click on the SVG (lowest common
      // ancestor), bypassing the circle's onClick stopPropagation. Without this,
      // that click would add a draw point in line/polygon mode.
      hasPannedRef.current = true
      dragRef.current = null
      setIsDraggingEl(false)
      setSnapInfo(null)
      // Recalculate measurements after move
      setProject(p => ({ ...p, items: recalcItemsForMpp(p.items, p.elements, p.calibration.mpp, activeSheetElementIds(p)) }))
      return
    }
    if (isPanning) setIsPanning(false)
  }

  /** A native mouse event sent to the drawing code at a screen point (React picks it up from the root, so every existing mouse handler runs as it does for a real mouse). */
  function fireMouse(type: 'mousemove' | 'mousedown' | 'mouseup' | 'click' | 'dblclick', target: EventTarget | null, x: number, y: number) {
    target?.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0, buttons: type === 'mousedown' || type === 'mousemove' ? 1 : 0, shiftKey: shiftHeld }))
  }
  function touchDown(e: React.PointerEvent<SVGSVGElement>) {
    if (e.pointerType !== 'touch') return
    e.preventDefault()   // no scrolling, no browser zoom, and no second set of emulated mouse events
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* not capturable */ }
    touchPtrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (touchPtrs.current.size === 1) {
      touchTap.current = { id: e.pointerId, target: e.target, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, t: Date.now(), moved: false }
      fireMouse('mousemove', svgRef.current, e.clientX, e.clientY)
      fireMouse('mousedown', e.target, e.clientX, e.clientY)
      return
    }
    // a second finger: let go of the first finger's press without clicking, and start a pan and pinch from the two
    const tap = touchTap.current
    if (tap) { hasPannedRef.current = true; fireMouse('mouseup', svgRef.current, tap.x, tap.y); touchTap.current = null }
    const [a, b] = Array.from(touchPtrs.current.values())
    touchGesture.current = { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }
  }
  function touchMove(e: React.PointerEvent<SVGSVGElement>) {
    if (e.pointerType !== 'touch' || !touchPtrs.current.has(e.pointerId)) return
    e.preventDefault()
    touchPtrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = touchGesture.current
    if (g && touchPtrs.current.size >= 2 && svgRef.current) {
      const [a, b] = Array.from(touchPtrs.current.values())
      const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
      const rect = svgRef.current.getBoundingClientRect()
      const v = viewRef.current
      const nz = Math.max(0.05, Math.min(20, v.zoom * (d / g.dist)))
      // the plan point that was under the middle of the two fingers stays under it
      const wx = (g.cx - rect.left - v.pan.x) / v.zoom, wy = (g.cy - rect.top - v.pan.y) / v.zoom
      const pan = { x: c.x - rect.left - wx * nz, y: c.y - rect.top - wy * nz }
      viewRef.current = { zoom: nz, pan }
      setZoom(nz); setPanOffset(pan)
      touchGesture.current = { cx: c.x, cy: c.y, dist: d }
      hasPannedRef.current = true
      return
    }
    const tap = touchTap.current
    if (!tap || tap.id !== e.pointerId) return
    tap.x = e.clientX; tap.y = e.clientY
    if (!tap.moved && Math.hypot(e.clientX - tap.sx, e.clientY - tap.sy) > 8) tap.moved = true
    fireMouse('mousemove', svgRef.current, e.clientX, e.clientY)
  }
  function touchUp(e: React.PointerEvent<SVGSVGElement>) {
    if (e.pointerType !== 'touch') return
    touchPtrs.current.delete(e.pointerId)
    if (touchPtrs.current.size < 2) touchGesture.current = null
    const tap = touchTap.current
    if (!tap || tap.id !== e.pointerId) return
    touchTap.current = null
    fireMouse('mouseup', svgRef.current, e.clientX, e.clientY)
    if (e.type === 'pointercancel' || tap.moved || Date.now() - tap.t > 800) return
    // a tap: a click where the finger went down, and a second tap close to it and soon after is a double click (it finishes a line, opens a calculator)
    fireMouse('click', tap.target, tap.sx, tap.sy)
    const now = Date.now(), prev = lastTap.current
    if (prev && now - prev.t < 350 && Math.hypot(tap.sx - prev.x, tap.sy - prev.y) < 30) { lastTap.current = null; fireMouse('dblclick', tap.target, tap.sx, tap.sy) }
    else lastTap.current = { t: now, x: tap.sx, y: tap.sy }
  }
  /** a key press for the on-screen buttons: the same handler as the keyboard, so a tablet with no keyboard does exactly what the keys do */
  function sendKey(key: string, o: KeyboardEventInit = {}) { window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...o })) }

  function handleWheel(e: React.WheelEvent<SVGSVGElement>) {
    e.preventDefault()
    const rect = svgRef.current!.getBoundingClientRect()
    const mx = e.clientX - rect.left
    const my = e.clientY - rect.top
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12
    const newZoom = Math.max(0.05, Math.min(20, zoom * factor))
    // Zoom toward cursor
    setPanOffset({
      x: mx - (mx - panOffset.x) * (newZoom / zoom),
      y: my - (my - panOffset.y) * (newZoom / zoom),
    })
    setZoom(newZoom)
  }

  function handleSvgClick(e: React.MouseEvent<SVGSVGElement>) {
    if (hasPannedRef.current) { hasPannedRef.current = false; return }
    // Calibration takes priority over everything else
    if (calibDrawing) {
      const pt = drawingPoint(svgCoords(e)).pt
      setCalibPts(prev => {
        const next = [...prev, pt]
        // After 2nd point, auto-reopen the dialog so user can enter the real length
        if (next.length >= 2) setShowCalib(true)
        return next.slice(0, 2)
      })
      return
    }
    if (tool === 'electric') {
      if (activePhase !== 'Electrics') { showToast('⚡ Choose the Electrics phase to place electrical points'); return }
      placeElectricPoint(svgCoords(e))
      return
    }
    if (tool === 'plumb') {
      if (activePhase !== 'Plumbing & Heating') { showToast('🚿 Choose the Plumbing & Heating phase to place fittings'); return }
      placePlumbPoint(svgCoords(e))
      return
    }
    if (tool === 'drain') {
      if (activePhase !== 'Drainage & Services') { showToast('🕳 Choose the Drainage & Services phase to place chambers and gullies'); return }
      placeDrainPoint(svgCoords(e))
      return
    }
    if (tool === 'symbol') {
      placeSymbol(svgCoords(e))
      return
    }
    if (tool === 'kitchen') {
      if (activePhase !== 'Joinery & Fixtures') { showToast('🍳 Choose the Joinery & Fixtures phase to place kitchen appliances'); return }
      placeKitchenItem(svgCoords(e))
      return
    }
    if (tool === 'opening') {
      if (activePhase === 'Structural Frame') placeStructuralOpening(svgCoords(e)); else placeOpening(svgCoords(e))
      return
    }
    if (tool === 'join') {
      joinClick(svgCoords(e))
      return
    }
    if (tool === 'room') {
      setSelectedEdgeId(null)
      const at = svgCoords(e)
      const i = roomData ? roomIndexAt(roomData.rooms, at) : -1
      setSelectedRoomPt(i >= 0 && roomData ? roomData.rooms[i].labelAt : null)
      return
    }
    if (tool === 'guide') { guideClick(e); return }
    if (tool === 'measure') {
      setMeasureDone(null)
      const mp = drawingPoint(svgCoords(e)).pt
      setDrawPoints(prev => [...prev, mp])
      setIsDrawing(true)
      return
    }
    if (tool === 'select') return
    const pt = drawingPoint(svgCoords(e)).pt
    setTyped('')

    // Click tool for item-based tasks
    if (tool === 'click') {
      if (!selectedTaskId || !selectedTaskSubphaseId) {
        showToast('⚠️ Please select a task from the Properties panel first')
        return
      }
      const taskSubs = getAllSubphasesForPhase(activePhase)
      const sub = taskSubs.find(s => s.id === selectedTaskSubphaseId)
      const task = sub?.tasks.find(t => t.id === selectedTaskId)
      if (!task) {
        showToast('⚠️ Could not find selected task')
        return
      }
      finishElement('rect', [pt, { x: pt.x + 20, y: pt.y + 20 }], false)
      // Mark this element as task-based so it renders as a point marker
      queuedTaskSubphaseIdRef.current = selectedTaskSubphaseId
      queuedTaskIdRef.current = selectedTaskId
      queuedTaskNameRef.current = task.name
      return
    }

    // Floor tool
    if (tool === 'floor') {
      if (floorDrawMode === 'rect') {
        if (!isDrawing) {
          setDrawPoints([pt]); setIsDrawing(true)
        } else {
          finishElement('rect', [drawPoints[0], pt], true)
        }
      } else {
        // polygon mode — accumulate points, finish on dblclick
        setDrawPoints(prev => [...prev, pt])
        setIsDrawing(true)
      }
      return
    }

    if (tool === 'rect') {
      if (!isDrawing) {
        setDrawPoints([pt])
        setIsDrawing(true)
      } else {
        // finish rect on second click
        const pts = [drawPoints[0], pt]
        finishElement('rect', pts)
      }
      return
    }
    // a room edge is two clicks: one side of the opening, then the other
    if (roomDraw === 'edge' && tool === 'line' && drawPoints.length > 0) {
      const from = drawPoints[drawPoints.length - 1]
      if (Math.hypot(pt.x - from.x, pt.y - from.y) > 4 / zoom) addRoomEdge([...drawPoints, pt])
      return
    }
    // line / polygon: accumulate points
    setDrawPoints(prev => [...prev, pt])
    setIsDrawing(true)
  }

  function handleSvgDblClick(e: React.MouseEvent<SVGSVGElement>) {
    if (tool === 'measure') {
      e.preventDefault()
      // the double-click's two clicks leave a repeated point at the end: drop points that sit on the one before
      const pts = drawPoints.filter((p, i) => i === 0 || Math.hypot(p.x - drawPoints[i - 1].x, p.y - drawPoints[i - 1].y) > 1.5)
      setDrawPoints([])
      setIsDrawing(false)
      if (pts.length >= 2) setMeasureDone({ points: pts })
      return
    }
    if (tool === 'select' || tool === 'rect' || tool === 'room') return
    if (tool === 'floor' && floorDrawMode === 'rect') return
    e.preventDefault()
    // the double-click's two clicks leave a repeated point (or one a pixel away) at the end: drop points within a few screen pixels of the one before, so there is no stub or zero length side
    const pts = drawPoints.filter((p, i) => i === 0 || Math.hypot(p.x - drawPoints[i - 1].x, p.y - drawPoints[i - 1].y) > 4 / zoom)
    if (pts.length < 2) { setDrawPoints([]); setIsDrawing(false); showToast('Nothing drawn: click at least two different points'); return }
    if (tool === 'floor') {
      if (pts.length < 3) { setDrawPoints([]); setIsDrawing(false); return }
      finishElement('polygon', pts, true)
    } else {
      finishElement(tool as 'line' | 'polygon', pts)
    }
  }

  /** A room drawn as a shape: just an outline on the sheet (no priced item), named and given a kind in the Rooms panel */
  function addDrawnRoom(type: 'rect' | 'polygon', pts: TakeoffPoint[]) {
    const poly = type === 'rect' ? cornersOf({ type: 'rect', points: pts } as DrawnElement) : pts
    const room = roomFromPolygon(poly, project.calibration.mpp)
    setDrawPoints([]); setIsDrawing(false); setTyped('')
    if (!room) { showToast('That shape has no area, so it is not a room'); return }
    // drawn inside a bigger space that has a name where this room now is: that name moves to what is left of the space
    const moveNames: { id: string; x: number; y: number }[] = []
    if (roomCore && roomData && roomCore.sheetId === viewKey(project) && !madeByWalls(poly, roomCore.whole, project.calibration.mpp)) {
      for (const l of roomLabelsOf(project)) {
        const was = roomData.rooms[roomIndexAt(roomData.rooms, l)]
        if (!was || was.drawnId || was.areaM2 <= room.areaM2 || !pointInPolygon(l, poly)) continue
        const at = pointClearOf(was.polygon, [poly, ...roomShapesOf(project).map(s => s.points)])
        if (at) moveNames.push({ id: l.id, x: at.x, y: at.y })
      }
    }
    setProject(p => {
      const q = setRoomShapes(p, [...roomShapesOf(p), { id: uid(), points: poly, colour: nextRoomColour(roomShapesOf(p)), ...(type === 'rect' ? { rect: true } : {}) }])
      return moveNames.length ? setRoomLabels(q, roomLabelsOf(q).map(l => { const m = moveNames.find(x => x.id === l.id); return m ? { ...l, x: m.x, y: m.y } : l })) : q
    })
    setRoomDraw(false); setTool('room'); setPanelMode('properties'); setEditingItem(null); setEditingElement(null); setSelectedId(null)
    setSelectedRoomPt(room.labelAt)
    if (askNames) setNameCard({ x: room.labelAt.x, y: room.labelAt.y, auto: true })
    showToast(`Room drawn: ${room.areaM2.toFixed(1)} m². Name it on the card or in the panel.`)
  }

  /** One wall for each side of a wall drawn as one run (a line of several sides, a rectangle or a polygon): each side keeps the wall's type, height and typed openings (on the first side), and starts with no priced calculator (its length has changed) */
  function buildWallSides(el: DrawnElement, item: TakeoffItem) {
    const sides = sidesOf(el, 0.05 / (project.calibration.mpp || DEFAULT_MPP))   // (a side under 5cm is a stub from a double-click, not a wall)
    const ext = el.phase === 'External Walls'
    const els: DrawnElement[] = sides.map((pts, i) => ({ ...el, id: uid(), type: 'line' as const, points: pts, label: `${labelOf(el)} ${i + 1}/${sides.length}`, tagDx: undefined, tagDy: undefined }))
    const made: TakeoffItem[] = els.map((e, i) => ({
      ...item, id: uid(), elementId: e.id, name: sides.length > 1 ? `${item.name} (side ${i + 1} of ${sides.length})` : item.name,
      assemblyResult: undefined, assemblyCalcState: undefined, openings: i === 0 ? item.openings : undefined, drawnOpenings: undefined,
      area: undefined, perimeter: undefined, volume: undefined,
      // a run of lines keeps the unit and height it had; a rectangle or polygon wall was measured as an area, so its sides become lines (an outside wall at its storey height)
      ...(el.type === 'line' ? {} : ext ? { wallHeight: item.wallHeight ?? 2.7, unit: 'm²' } : { unit: 'm' }),
    }))
    return { sides, els, items: recalcItemsForMpp(made, els, project.calibration.mpp) }
  }

  /** Splits a wall that was drawn as one run into one wall per side, moving its doors and windows onto the side they were on */
  function splitWallSides(elId: string) {
    const el = project.elements.find(e => e.id === elId)
    const item = project.items.find(it => it.elementId === elId)
    if (!el || !item || (el.phase !== 'External Walls' && el.phase !== 'Internal Walls & Partitions')) return
    const { sides, els, items } = buildWallSides(el, item)
    if (sides.length < 2) { showToast('That wall has only one side'); return }
    const newIds = els.map(e => e.id)
    setProject(p => {
      const rest = p.items.filter(it => it.elementId !== elId)
      let all = [...rest, ...items]
      const wd = p.items.find(it => it.wdSummary)
      if (wd?.placedOpenings?.length) {
        const placed = splitOpenings(wd.placedOpenings, elId, sides, newIds)
        all = withDrawnOpenings(all.map(it => (it.wdSummary ? { ...it, placedOpenings: placed } : it)), placed)
      }
      return { ...p, elements: [...p.elements.filter(e => e.id !== elId), ...els], items: all }
    })
    setSelectedId(els[0].id); setEditingElement(els[0]); setEditingItem(items[0])
    showToast(`Split into ${els.length} separate walls. Each starts from the wall type again, so open its calculator and Save & Price it.`)
  }

  /** The walls whose end meets an end of this wall (within 5 cm), of the same kind, each with its item: the ones that can be made one wall with it */
  function wallsMeeting(el: DrawnElement): { el: DrawnElement; item: TakeoffItem }[] {
    if (el.type !== 'line' || (el.phase !== 'External Walls' && el.phase !== 'Internal Walls & Partitions')) return []
    const tol = Math.max(3, 0.05 / (project.calibration.mpp || DEFAULT_MPP))
    return wallsOnSheet().flatMap(o => {
      if (o.id === el.id || o.type !== 'line' || o.phase !== el.phase) return []
      const item = project.items.find(it => it.elementId === o.id)
      return item && planWallMerge(el.points, o.points, tol).ok ? [{ el: o, item }] : []
    })
  }

  /** Makes two walls that meet end to end ONE wall (one run of several sides, one item, one calculator): the first keeps its type, height and direction, the second's doors and windows move onto it, and its saved price starts again because the length has changed */
  function mergeWalls(aId: string, bId: string) {
    const A = project.elements.find(e => e.id === aId), B = project.elements.find(e => e.id === bId)
    const ia = project.items.find(it => it.elementId === aId), ib = project.items.find(it => it.elementId === bId)
    if (!A || !B || !ia || !ib) { setJoinPair(null); return }
    if (A.type !== 'line' || B.type !== 'line') { showToast('A rectangle or polygon wall cannot be joined as one: split it into separate walls first'); setJoinPair(null); return }
    if (A.phase !== B.phase) { showToast('One is an outside wall and the other an inside wall, so they cannot be one wall'); setJoinPair(null); return }
    const mpp = project.calibration.mpp || DEFAULT_MPP
    const plan = planWallMerge(A.points, B.points, Math.max(3, 0.05 / mpp))
    if (!plan.ok) { showToast(plan.reason === 'apart' ? 'Those walls do not meet at an end yet: press Join (meet at the corner) first, then make them one wall' : 'A wall needs two points'); setJoinPair(null); return }
    const lenA = polyLen(A.points), lenB = polyLen(B.points)
    const label = (labelOf(A) || A.label).replace(/\s\d+\/\d+$/, '')
    const merged: DrawnElement = { ...A, points: plan.points, label, tagDx: undefined, tagDy: undefined }
    const hadPrice = !!(ia.assemblyResult || ib.assemblyResult)
    const differs = (ia.wallHeight ?? 0) !== (ib.wallHeight ?? 0) || (!!ia.floorMakeupId && !!ib.floorMakeupId && ia.floorMakeupId !== ib.floorMakeupId) || (!!ia.taskSubphaseId && !!ib.taskSubphaseId && ia.taskSubphaseId !== ib.taskSubphaseId)
    setProject(p => {
      const elements = p.elements.filter(e => e.id !== bId).map(e => (e.id === aId ? merged : e))
      const mergedItem: TakeoffItem = {
        ...ia, name: ia.name.replace(/\s*\(side \d+ of \d+\)$/, ''), assemblyResult: undefined, assemblyCalcState: undefined, drawnOpenings: undefined,
        openings: [...(ia.openings ?? []), ...(ib.openings ?? [])].length ? [...(ia.openings ?? []), ...(ib.openings ?? [])] : undefined,
        area: undefined, perimeter: undefined, volume: undefined,
      }
      let items = p.items.filter(it => it.elementId !== bId).map(it => (it.elementId === aId ? mergedItem : it))
      const wd = p.items.find(it => it.wdSummary)
      if (wd?.placedOpenings?.length) {
        const placed = mergeOpenings(wd.placedOpenings, aId, bId, lenA, lenB, plan)
        items = items.map(it => (it.wdSummary ? { ...it, placedOpenings: placed } : it))
        items = withDrawnOpenings(items, placed.filter(o => elements.some(e => e.id === o.wallId)))
      }
      return { ...p, elements, items: recalcItemsForMpp(items, elements, p.calibration.mpp, activeSheetElementIds(p)) }
    })
    setJoinFirst(null); setJoinPair(null)
    setSelectedId(aId); setEditingElement(merged); setEditingItem({ ...ia, assemblyResult: undefined, assemblyCalcState: undefined })
    showToast(`Now one wall of ${((lenA + lenB) * mpp).toFixed(2)} m.${hadPrice ? ' Open its calculator and Save & Price it again.' : ''}${differs ? ' It took the first wall\'s type and height.' : ''} Ctrl+Z undoes it.`)
  }

  /** A room edge: a line that closes a room where there is no wall (or splits an open space). Not a wall: nothing is painted or priced for it. */
  function addRoomEdge(pts: TakeoffPoint[]) {
    setDrawPoints([]); setIsDrawing(false); setTyped('')
    const mpp = project.calibration.mpp
    let len = 0
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    if (!(len * mpp > 0.05)) { showToast('That line is too short to be a room edge'); return }
    const id = uid()
    askNameRef.current = { rooms: roomData?.rooms ?? [], view: viewKey(project), at: Date.now() }
    setProject(p => setRoomEdges(p, [...roomEdgesOf(p), { id, points: pts }]))
    const fromButton = closeRoomRef.current
    closeRoomRef.current = false
    setRoomDraw(false); setTool(fromButton ? 'select' : 'room'); setPanelMode('properties'); setEditingItem(null); setEditingElement(null); setSelectedId(null)
    setSelectedEdgeId(fromButton ? null : id)
    showToast(fromButton ? `Closed with a ${(len * mpp).toFixed(2)} m line. To delete it, pick the Rooms tool and click it.` : `Room edge added (${(len * mpp).toFixed(2)} m). Rooms are found again a moment after.`)
  }

  function finishElement(type: 'line' | 'rect' | 'polygon', pts: TakeoffPoint[], isFloor = false) {
    if (roomDraw === 'room' && (type === 'rect' || type === 'polygon')) { addDrawnRoom(type, pts); return }
    if (roomDraw === 'edge' && type === 'line') { addRoomEdge(pts); return }
    if (pipeDraw && type === 'line') { addPlumbPipe(pts); return }
    if (kitchenDraw && type === 'line') { addKitchenRun(pts); return }
    const phase: TakeoffPhase = isFloor ? 'Floors & Screeds' : activePhase
    const color = PHASE_COLORS[phase]
    const shortId = Date.now().toString(36).slice(-4)
    const label = isFloor
      ? `Floor area ${shortId}`
      : `${activePhase} ${shortId}`
    const el: DrawnElement = { id: uid(), type, points: pts, phase, label, color, ...(activeSheetId ? { sheetId: activeSheetId } : {}), ...(activeLevelId ? { levelId: activeLevelId } : {}) }
    if (phase === 'External Walls' || phase === 'Internal Walls & Partitions') askNameRef.current = { rooms: roomData?.rooms ?? [], view: viewKey(project), at: Date.now() }
    setNameCard(null)
    // Capture floor makeup before state update
    if (isFloor) queuedFloorMakeupRef.current = activeFloorMakeup
    setDrawPoints(_ => {
      setIsDrawing(false)
      queuedFinishRef.current = el
      return []
    })
  }

  // ── Delete selected element + its item ────────────────────────────────────
  function deleteSelected() {
    if (!selectedId) return
    setProject(p => ({
      ...p,
      elements: p.elements.filter(el => el.id !== selectedId),
      items: p.items.filter(it => it.elementId !== selectedId),
    }))
    setSelectedId(null)
    setEditingElement(null)
    setEditingItem(null)
  }

  // ── Assembly calculators ───────────────────────────────────────────────────
  // Whether a drawn item has a real assembly calculator, and which. Internal walls resolve it
  // through the real Back Office sub-phase (taskSubphaseId); external walls through the Build-up
  // Type, which is keyed by floorMakeupId (WALL_MAKEUPS/bo_wall_types) — a separate id space from
  // bo_sub_phases, bridged by WALL_MAKEUP_TO_SUBPHASE_CANONICAL.
  // A demolition item picked on a calculator entry in the Construction Type list (Wall Removal / Knock-Through): the entry, or undefined
  function demoCalcSub(it: TakeoffItem) {
    if (!(it.phase === 'Demolition' || (it.phase as string) === 'Site Setup & Demolition') || !it.demoSubphaseId) return undefined
    return liveDemoSubs.find(s => s.id === it.demoSubphaseId && !!s.calculatorId)
  }
  function resolveBuiltAssembly(it: TakeoffItem) {
    if (it.electricsSummary) return BUILT_ASSEMBLY_CANON_IDS['elec-install']
    if (it.plumbSummary) return BUILT_ASSEMBLY_CANON_IDS['plumb-install']
    if (it.drainSummary) return BUILT_ASSEMBLY_CANON_IDS['drain-chambers-gullies']
    if (it.kitchenSummary) return BUILT_ASSEMBLY_CANON_IDS['join-kitchen-fit']
    if (it.boilerSummary) return BUILT_ASSEMBLY_CANON_IDS['plumb-heating-plant']
    if (it.structSummary) return BUILT_ASSEMBLY_CANON_IDS['sf-openings-calc']
    if (it.wdSummary) return BUILT_ASSEMBLY_CANON_IDS['wd-schedule']
    if (it.wdScopeSummary) return BUILT_ASSEMBLY_CANON_IDS[it.wdScopeSummary === 'windows' ? 'wd-windows' : 'wd-doors']
    const demoCalc = demoCalcSub(it)
    if (demoCalc?.calculatorId) return BUILT_ASSEMBLY_CANON_IDS[demoCalc.calculatorId]
    // External walls and roofs both: a calculator picked by sub-phase, else the Build-up Type.
    if (it.phase === 'External Walls' || it.phase === 'Roof') {
      // A calculator picked by Sub-Phase (dwarf wall, sleeper wall, ...) — those have no Build-up
      // Type of their own, so the sub-phase decides. Checked first; otherwise the Build-up Type.
      const boSub = it.taskSubphaseId ? boSubPhases.find(sp => sp.id === it.taskSubphaseId) : undefined
      const bySubPhase = boSub?.canonical_id ? BUILT_ASSEMBLY_CANON_IDS[boSub.canonical_id] : undefined
      if (bySubPhase) return bySubPhase
      const canonical = it.floorMakeupId ? WALL_MAKEUP_TO_SUBPHASE_CANONICAL[it.floorMakeupId] : undefined
      return canonical ? BUILT_ASSEMBLY_CANON_IDS[canonical] : undefined
    }
    if (MARKER_CALC_PHASES.has(it.phase) && !it.taskId) {
      // (an item that already carries a flat task from before the calculator existed stays a task item until its sub-phase is changed)
      const boSub = it.taskSubphaseId ? boSubPhases.find(sp => sp.id === it.taskSubphaseId) : undefined
      return boSub?.canonical_id ? BUILT_ASSEMBLY_CANON_IDS[boSub.canonical_id] : undefined
    }
    if (it.phase === 'Floors & Screeds') {
      // by the sub-phase picked (a calculator listed under the Build-Up Type), else by the Build-Up Type that pairs with one
      const boSub = it.taskSubphaseId ? boSubPhases.find(sp => sp.id === it.taskSubphaseId) : undefined
      if (boSub?.canonical_id && FLOOR_SHAPE_CALCS.has(boSub.canonical_id)) return BUILT_ASSEMBLY_CANON_IDS[boSub.canonical_id]
      const canonical = it.floorMakeupId ? WALL_MAKEUP_TO_SUBPHASE_CANONICAL[it.floorMakeupId] : undefined
      return canonical && FLOOR_SHAPE_CALCS.has(canonical) ? BUILT_ASSEMBLY_CANON_IDS[canonical] : undefined
    }
    const isLine = (it.elementId ? project.elements.find(e => e.id === it.elementId) : null)?.type === 'line'
    if (it.phase === 'Foundations' && isLine) {
      const mk = FOUNDATION_MAKEUP_BY_TYPE[it.foundationType ?? 'trench_fill']
      const canonical = mk ? WALL_MAKEUP_TO_SUBPHASE_CANONICAL[mk] : undefined
      return canonical && FOUNDATION_LINE_CALCS.has(canonical) ? BUILT_ASSEMBLY_CANON_IDS[canonical] : undefined
    }
    if (it.phase === 'Foundations') {
      // A shape in Foundations: a raft or pad foundations, by the sub-phase picked or the Build-Up Type
      const boSub = it.taskSubphaseId ? boSubPhases.find(sp => sp.id === it.taskSubphaseId) : undefined
      if (boSub?.canonical_id && FOUNDATION_SHAPE_CALCS.has(boSub.canonical_id)) return BUILT_ASSEMBLY_CANON_IDS[boSub.canonical_id]
      const canonical = it.floorMakeupId ? WALL_MAKEUP_TO_SUBPHASE_CANONICAL[it.floorMakeupId] : undefined
      return canonical && FOUNDATION_SHAPE_CALCS.has(canonical) ? BUILT_ASSEMBLY_CANON_IDS[canonical] : undefined
    }
    if (it.phase === 'Internal Walls & Partitions' && isLine) {
      const subs = getAllSubphasesForPhase('Internal Walls & Partitions')
      const sel = subs.find(s => s.id === it.taskSubphaseId) ?? subs[0]
      const bo = sel ? boSubPhases.find(sp => sp.id === sel.id) : undefined
      return bo?.canonical_id ? BUILT_ASSEMBLY_CANON_IDS[bo.canonical_id] : undefined
    }
    return undefined
  }

  // The box a drawn shape sits in, in mm: its longer side and its shorter. A roof calculator is sized
  // from this (the joists span the shorter side); for a shape that isn't a rectangle it's the
  // bounding box, so the calculator's own length and width are there to match it.
  function drawnBoxMm(it: TakeoffItem): { lengthMm: number; widthMm: number } | undefined {
    const el = it.elementId ? project.elements.find(e => e.id === it.elementId) : undefined
    if (!el || el.points.length < 2) return undefined
    const xs = el.points.map(p => p.x), ys = el.points.map(p => p.y)
    const w = (Math.max(...xs) - Math.min(...xs)) * project.calibration.mpp * 1000
    const h = (Math.max(...ys) - Math.min(...ys)) * project.calibration.mpp * 1000
    // a roof structure whose joists were turned: its length is the side the joists are spaced along, its width (span) the side they run along
    const lenX = it.phase === 'Roof' && it.joistDir ? lengthAlongX(w, h, it.joistDir) : undefined
    const long = lenX === undefined ? Math.max(w, h) : lenX ? w : h, short = lenX === undefined ? Math.min(w, h) : lenX ? h : w
    return long > 0 ? { lengthMm: Math.round(long), widthMm: Math.round(short) } : undefined
  }

  // The area and the perimeter of a drawn floor, in m² and m (the shoelace formula on its corners). A floor calculator is sized from these.
  function drawnAreaPerimeter(it: TakeoffItem): { areaM2: number; perimeterM: number } | undefined {
    const el = it.elementId ? project.elements.find(e => e.id === it.elementId) : undefined
    if (!el || el.points.length < 2) return undefined
    // (a rectangle is stored as its two opposite corners: its four corners are what is measured)
    const pts = el.type === 'rect' ? cornersOf(el) : el.points
    if (pts.length < 3) return undefined
    const mpp = project.calibration.mpp
    let a = 0, p = 0
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i], r = pts[(i + 1) % pts.length]
      a += q.x * r.y - r.x * q.y
      p += Math.hypot(r.x - q.x, r.y - q.y)
    }
    const areaM2 = Math.abs(a) / 2 * mpp * mpp
    return areaM2 > 0 ? { areaM2: +areaM2.toFixed(2), perimeterM: +(p * mpp).toFixed(2) } : undefined
  }

  // ── Electrical points (Electrics) ─────────────────────────────────────────
  // Points are kept on one "Electrical installation" item (created the first time one is needed) so they save and load with the project like
  // everything else. The electrics calculator is fed room counts worked out from them (planRoomsFromPoints) and its saved state is kept here too.
  const electricsItem = project.items.find(it => it.electricsSummary)
  const electricPoints: ElectricPoint[] = electricsItem?.electricPoints ?? []
  const plumbItem = project.items.find(it => it.plumbSummary)
  const plumbPoints: PlumbPoint[] = plumbItem?.plumbPoints ?? []
  const plumbAge: BuildingAge = plumbItem?.plumbAge ?? 'mid'
  const plumbPipes: PlumbPipe[] = plumbItem?.plumbPipes ?? []
  const boilerItem = project.items.find(it => it.boilerSummary)
  const drainItem = project.items.find(it => it.drainSummary)
  const drainPoints: DrainPoint[] = drainItem?.drainPoints ?? []
  const drainShowing = drainPoints.filter(q => onActiveSheet(q, project) && onActiveLevel(q, project))
  const drainPlaced = drainPoints.map(placedDrainOf)
  const drainKeyNow = drainPricedKey(drainPoints)

  function newElectricsItem(): TakeoffItem {
    const sub = boSubPhases.find(sp => sp.canonical_id === 'elec-install')
    return { id: ELECTRICS_ITEM_ID, name: 'Electrical installation', phase: 'Electrics', qty: 1, unit: 'item', electricsSummary: true, electricPoints: [], ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }) }
  }

  function changeElectricItem(fn: (it: TakeoffItem) => TakeoffItem) {
    setProject(p => {
      const items = p.items.some(it => it.electricsSummary) ? p.items : [...p.items, newElectricsItem()]
      return { ...p, items: items.map(it => it.electricsSummary ? fn(it) : it) }
    })
  }

  function changeElectricPoints(fn: (pts: ElectricPoint[]) => ElectricPoint[]) {
    changeElectricItem(it => ({ ...it, electricPoints: fn(it.electricPoints ?? []) }))
  }

  // Named rooms drawn in Floors, as shapes, so a point takes the room it falls in
  function electricRoomShapes() {
    const named = roomData ? roomData.rooms.map((r, i) => ({ name: roomLabels[roomLabelIdx[i]]?.name?.trim() ?? '', points: r.polygon })).filter(r => r.name) : []
    return named.concat(elementsOnActiveSheet(project)
      .filter(el => el.phase === 'Floors & Screeds' && el.points.length >= 2)
      .map(el => ({ name: project.items.find(it => it.elementId === el.id)?.roomName ?? '', points: el.type === 'rect' ? rectToPolygon(el.points) : el.points })))
  }

  function placeElectricPoint(pt: TakeoffPoint) {
    const room = roomAtPoint(pt, electricRoomShapes()) ?? electricRoom
    const id = uid()
    changeElectricPoints(pts => [...pts, { id, typeId: electricTypeId, roomName: room, x: pt.x, y: pt.y, ...(activeSheetId ? { sheetId: activeSheetId } : {}), ...(activeLevelId ? { levelId: activeLevelId } : {}) }])
    setSelectedElectricPointId(id)
    setElectricBatch(b => [...b, id])
  }

  function startElectricPointDrag(e: React.MouseEvent, pt: ElectricPoint) {
    if (tool !== 'select') return
    e.stopPropagation()
    setSelectedElectricPointId(pt.id)
    setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null)
    setSelectedId(null)   // one thing is picked at a time: the Delete key must not remove a wall that was picked before
    setSelectedOpeningId(null)
    setPanelMode('properties')
    setEditingItem(electricsItem ?? null)
    const rect = svgRef.current!.getBoundingClientRect()
    const pan = panOffset, z = zoom
    const move = (ev: MouseEvent) => {
      const x = (ev.clientX - rect.left - pan.x) / z, y = (ev.clientY - rect.top - pan.y) / z
      changeElectricPoints(pts => pts.map(q => q.id === pt.id ? { ...q, x, y } : q))
    }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  // ── Plumbing fittings and radiators (Plumbing & Heating) ──────────────────
  // Kept on one "Plumbing installation" item (created the first time one is needed), the same way as the electrical points. The Plumbing Installation calculator is fed room counts and radiator sizes worked out from them.
  function newPlumbItem(): TakeoffItem {
    const sub = boSubPhases.find(sp => sp.canonical_id === 'plumb-install')
    return { id: PLUMB_ITEM_ID, name: 'Plumbing installation', phase: 'Plumbing & Heating', qty: 1, unit: 'item', plumbSummary: true, plumbPoints: [], ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }) }
  }

  function newBoilerItem(): TakeoffItem {
    const sub = boSubPhases.find(sp => sp.canonical_id === 'plumb-heating-plant')
    return { id: BOILER_ITEM_ID, name: 'Heating system', phase: 'Plumbing & Heating', qty: 1, unit: 'item', boilerSummary: true, ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }) }
  }
  function changeBoilerItem(fn: (it: TakeoffItem) => TakeoffItem) {
    setProject(p => {
      const items = p.items.some(it => it.boilerSummary) ? p.items : [...p.items, newBoilerItem()]
      return { ...p, items: items.map(it => it.boilerSummary ? fn(it) : it) }
    })
  }

  function changePlumbItem(fn: (it: TakeoffItem) => TakeoffItem) {
    setProject(p => {
      const items = p.items.some(it => it.plumbSummary) ? p.items : [...p.items, newPlumbItem()]
      return { ...p, items: items.map(it => it.plumbSummary ? fn(it) : it) }
    })
  }

  function changePlumbPoints(fn: (pts: PlumbPoint[]) => PlumbPoint[]) {
    changePlumbItem(it => ({ ...it, plumbPoints: fn(it.plumbPoints ?? []) }))
  }

  function placePlumbPoint(pt: TakeoffPoint) {
    // inside a room found from the walls (or drawn), the fitting takes that room's name; otherwise the room typed in the panel
    const ri = roomData && roomData.sheetId === viewKey(project) ? roomIndexAt(roomData.rooms, pt) : -1
    const room = ri >= 0 && roomInfos[ri] ? roomInfos[ri].name : plumbRoom
    const id = uid()
    // one boiler / heat source on a level: placing another moves it
    const sameView = (q: PlumbPoint) => (sheetOf(q, project) ?? '') === (sheetOf({ sheetId: activeSheetId }, project) ?? '') && (levelOf(q, project) ?? '') === (activeLevelId ?? '')
    if (plumbTypeId === HEAT_SOURCE) changePlumbPoints(pts => pts.filter(q => !(q.typeId === HEAT_SOURCE && sameView(q))))
    changePlumbPoints(pts => [...pts, {
      id, typeId: plumbTypeId, roomName: room, x: pt.x, y: pt.y, ...(activeSheetId ? { sheetId: activeSheetId } : {}), ...(activeLevelId ? { levelId: activeLevelId } : {}),
      ...(plumbTypeId === 'radiator' ? { rad: { typeId: plumbRadType, heightMm: plumbRadHeight } } : {}),
    }])
    setSelectedPlumbPointId(id)
  }

  function startPlumbPointDrag(e: React.MouseEvent, pt: PlumbPoint) {
    if (tool !== 'select') return
    e.stopPropagation()
    setSelectedPlumbPointId(pt.id)
    setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null)
    setSelectedElectricPointId(null)
    setSelectedId(null)
    setSelectedOpeningId(null)
    setPanelMode('properties')
    setEditingItem(plumbItem ?? null)
    const rect = svgRef.current!.getBoundingClientRect()
    const pan = panOffset, z = zoom
    const move = (ev: MouseEvent) => {
      const x = (ev.clientX - rect.left - pan.x) / z, y = (ev.clientY - rect.top - pan.y) / z
      changePlumbPoints(pts => pts.map(q => q.id === pt.id ? { ...q, x, y } : q))
    }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  // ── Drainage chambers, manholes, gullies and connections (Drainage & Services) ───────────────────────────
  // Kept on one "Drainage chambers and gullies" item (created the first time one is needed), the same way as the plumbing fittings. The Chambers, Gullies & Connections calculator lists them and follows the plan.
  function newDrainSummaryItem(): TakeoffItem {
    const sub = boSubPhases.find(sp => sp.canonical_id === 'drain-chambers-gullies')
    return { id: DRAIN_ITEM_ID, name: 'Drainage chambers and gullies', phase: 'Drainage & Services', qty: 1, unit: 'item', drainSummary: true, drainPoints: [], ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }) }
  }

  function changeDrainItem(fn: (it: TakeoffItem) => TakeoffItem) {
    setProject(p => {
      const items = p.items.some(it => it.drainSummary) ? p.items : [...p.items, newDrainSummaryItem()]
      return { ...p, items: items.map(it => it.drainSummary ? fn(it) : it) }
    })
  }

  function changeDrainPoints(fn: (pts: DrainPoint[]) => DrainPoint[]) {
    changeDrainItem(it => ({ ...it, drainPoints: fn(it.drainPoints ?? []) }))
  }

  function placeDrainPoint(pt: TakeoffPoint) {
    const id = uid()
    changeDrainPoints(pts => [...pts, newDrainPoint(id, drainKind, pt, pts, drainWhere.trim(), activeSheetId ?? undefined, activeLevelId ?? undefined)])
    setSelectedDrainPointId(id)
  }

  /** The chamber, manhole, gully or connection a drain run snaps to: the nearest placed item on the showing sheet and level within the snap radius */
  function drainSnapPoint(raw: TakeoffPoint): TakeoffPoint | null {
    if (hiddenPhases.has('Drainage & Services')) return null
    const q = nearestDrainPoint(drainShowing, raw, snapPx / zoom)
    return q ? { x: q.x, y: q.y } : null
  }

  /** Moves a placed item. The ends and corners of the drain runs that sit on it (within 3 plan pixels) go with it, so a run stays joined to its chamber, and those runs are measured again. One change, so one undo. */
  function moveDrainPoint(id: string, x: number, y: number) {
    setProject(p => {
      const item = p.items.find(it => it.drainSummary)
      const q = item?.drainPoints?.find(r => r.id === id)
      if (!item || !q) return p
      const ends = runEndsAt(p.elements.filter(el => el.phase === 'Drainage & Services' && onActiveSheet(el, p) && onActiveLevel(el, p)), { x: q.x, y: q.y }, 3)
      const elements = ends.length === 0 ? p.elements : p.elements.map(el => {
        const mine = ends.filter(en => en.elId === el.id)
        if (mine.length === 0) return el
        const pts = el.points.map(pp => ({ ...pp }))
        for (const en of mine) pts[en.k] = { ...pts[en.k], x, y }
        return { ...el, points: pts }
      })
      const items = p.items.map(it => (it.drainSummary ? { ...it, drainPoints: (it.drainPoints ?? []).map(r => (r.id === id ? { ...r, x, y } : r)) } : it))
      return { ...p, elements, items: ends.length === 0 ? items : recalcItemsForMpp(items, elements, p.calibration.mpp, new Set(ends.map(en => en.elId))) }
    })
  }

  function startDrainPointDrag(e: React.MouseEvent, pt: DrainPoint) {
    if (tool !== 'select') return
    e.stopPropagation()
    setSelectedDrainPointId(pt.id)
    setSelectedPlumbPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null); setSelectedElectricPointId(null)
    setSelectedId(null)
    setSelectedOpeningId(null)
    setPanelMode('properties')
    setEditingItem(drainItem ?? null)
    const rect = svgRef.current!.getBoundingClientRect()
    const pan = panOffset, z = zoom
    const move = (ev: MouseEvent) => {
      const x = (ev.clientX - rect.left - pan.x) / z, y = (ev.clientY - rect.top - pan.y) / z
      moveDrainPoint(pt.id, x, y)
    }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  // ── The symbol library: kitchen units, appliances, bathroom fittings and furniture placed on the plan (lib/layout-symbols.ts) ──
  const symbolItem = project.items.find(it => it.symbolSummary)
  const planSymbols: PlanSymbol[] = symbolItem?.planSymbols ?? []
  const symbolsShowing = planSymbols.filter(q => onActiveSheet(q, project) && onActiveLevel(q, project))
  const selectedSymbol = symbolsShowing.find(q => q.id === selectedSymbolId) ?? null
  const symbolPlumb = symbolPlumbPoints(planSymbols)
  const symbolKitchenCount = planSymbols.filter(q => q.priced && LAYOUT_SYMBOL_BY_ID[q.typeId]?.price?.to === 'kitchen').length

  /** Changes the symbols (one change, one undo). A priced one needs its calculator's item to exist, so that it is listed, priced and sent. */
  function changeSymbols(fn: (list: PlanSymbol[]) => PlanSymbol[]) {
    setProject(p => {
      const had = p.items.find(it => it.symbolSummary)
      const next = fn(had?.planSymbols ?? [])
      const holder: TakeoffItem = had ?? { id: SYMBOL_ITEM_ID, name: 'Plan symbols', phase: 'Joinery & Fixtures', qty: 1, unit: 'item', symbolSummary: true }
      let items = had ? p.items.map(it => (it.symbolSummary ? { ...it, planSymbols: next } : it)) : [...p.items, { ...holder, planSymbols: next }]
      const to = new Set(next.filter(q => q.priced).map(q => LAYOUT_SYMBOL_BY_ID[q.typeId]?.price?.to))
      if (to.has('plumbing') && !items.some(it => it.plumbSummary)) items = [...items, newPlumbItem()]
      if (to.has('kitchen') && !items.some(it => it.kitchenSummary)) items = [...items, newKitchenSummaryItem()]
      return { ...p, items }
    })
  }
  const patchSymbol = (id: string, patch: Partial<PlanSymbol>) => changeSymbols(list => list.map(q => (q.id === id ? { ...q, ...patch } : q)))

  /** the name of the room a point is in, when that room has been given one */
  function symbolRoomAt(at: TakeoffPoint): string | undefined {
    const ri = roomData && roomData.sheetId === viewKey(project) ? roomIndexAt(roomData.rooms, at) : -1
    const name = ri >= 0 ? roomInfos[ri]?.name : undefined
    return name && !/^Room \d+$/.test(name) ? name : undefined
  }

  /** where a symbol of this size goes when put at a point: against a wall or beside its neighbour when Snap is on */
  function placeFor(at: TakeoffPoint, typeId: string, widthMm: number, depthMm: number, rot: number, skipId?: string) {
    const mpp = project.calibration.mpp
    if (!snapOn || !(mpp > 0)) return { x: at.x, y: at.y, rot }
    const px = (mm: number) => mm / 1000 / mpp
    const others = symbolsShowing.filter(q => q.id !== skipId).map(q => ({ x: q.x, y: q.y, rot: q.rot, widthPx: px(q.widthMm), depthPx: px(q.depthMm), overhead: !!LAYOUT_SYMBOL_BY_ID[q.typeId]?.overhead }))
    return snapSymbol(at, { widthPx: px(widthMm), depthPx: px(depthMm) }, rot, symbolFaces, others, Math.max(px(200), 10 / zoom), !!LAYOUT_SYMBOL_BY_ID[typeId]?.overhead)
  }

  function selectSymbol(id: string | null) {
    setSelectedElectricPointId(null); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null)
    setSelectedId(null); setSelectedOpeningId(null); setEditingElement(null); setEditingItem(null)
    if (id) setPanelMode('properties')
    setSelectedSymbolId(id)
  }

  function placeSymbol(raw: TakeoffPoint) {
    if (!(project.calibration.mpp > 0)) { showToast('Set the scale of the plan first, so symbols are drawn to size'); return }
    if (!symbolPlacing) { selectSymbol(null); showToast('Pick a symbol in the panel, then click the plan'); return }
    const at = placeFor(raw, symbolTypeId, symbolSize.w, symbolSize.d, 0)
    const id = uid()
    const room = symbolRoomAt(at)
    changeSymbols(list => [...list, { id, typeId: symbolTypeId, x: at.x, y: at.y, widthMm: symbolSize.w, depthMm: symbolSize.d, rot: at.rot, ...(room ? { room } : {}), ...onThisView() }])
    setViewSymbols(true)
    selectSymbol(id)
  }

  function deleteSymbol(id: string) {
    changeSymbols(list => list.filter(q => q.id !== id))
    setSelectedSymbolId(null)
  }
  const turnSymbol = (id: string, deg: number) => changeSymbols(list => list.map(q => (q.id === id ? { ...q, rot: (((q.rot + deg) % 360) + 360) % 360 } : q)))
  function copySymbol(id: string) {
    const s = planSymbols.find(q => q.id === id)
    if (!s || !(project.calibration.mpp > 0)) return
    const to = besideOf(s, s.widthMm / 1000 / project.calibration.mpp)
    const copy = { ...s, id: uid(), x: to.x, y: to.y }
    changeSymbols(list => [...list, copy])
    selectSymbol(copy.id)
  }

  function startSymbolDrag(e: React.MouseEvent, id: string) {
    if (tool !== 'select' && tool !== 'symbol') return
    e.stopPropagation()
    selectSymbol(id)
    const s = symbolsShowing.find(q => q.id === id)
    if (!s) return
    const rect = svgRef.current!.getBoundingClientRect()
    const pan = panOffset, z = zoom
    const at = (ev: { clientX: number; clientY: number }) => ({ x: (ev.clientX - rect.left - pan.x) / z, y: (ev.clientY - rect.top - pan.y) / z })
    const start = at(e)
    const move = (ev: MouseEvent) => {
      const now = at(ev), dx = now.x - start.x, dy = now.y - start.y
      if (Math.hypot(dx, dy) * z < 3) return   // a click is not a move
      const to = placeFor({ x: s.x + dx, y: s.y + dy }, s.typeId, s.widthMm, s.depthMm, s.rot, s.id)
      const room = symbolRoomAt(to)
      patchSymbol(id, { x: to.x, y: to.y, rot: to.rot, room })
    }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); hasPannedRef.current = true; setTimeout(() => { hasPannedRef.current = false }, 0) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  /** Dragging a staircase's handle makes it longer or wider: the other end (or side) stays where it is */
  function startStairResize(e: React.MouseEvent, id: string, side: 'length' | 'width') {
    e.stopPropagation()
    e.preventDefault()
    const s = symbolsShowing.find(q => q.id === id)
    const mpp = project.calibration.mpp
    if (!s || !(mpp > 0)) return
    const rect = svgRef.current!.getBoundingClientRect()
    const pan = panOffset, z = zoom
    const a = (s.rot * Math.PI) / 180
    // the way the dragged edge faces on the plan
    const dir = side === 'length' ? { x: Math.cos(a) * (s.mirrored ? -1 : 1), y: Math.sin(a) * (s.mirrored ? -1 : 1) } : { x: -Math.sin(a), y: Math.cos(a) }
    const px = (mm: number) => mm / 1000 / mpp
    const half = px(side === 'length' ? s.widthMm : s.depthMm) / 2
    const fixed = { x: s.x - dir.x * half, y: s.y - dir.y * half }
    const move = (ev: MouseEvent) => {
      const at = { x: (ev.clientX - rect.left - pan.x) / z, y: (ev.clientY - rect.top - pan.y) / z }
      const mm = Math.round((((at.x - fixed.x) * dir.x + (at.y - fixed.y) * dir.y) * mpp * 1000) / 10) * 10
      const size = Math.min(6000, Math.max(600, mm))
      if (s.typeId === 'st-spiral') { patchSymbol(id, { widthMm: size, depthMm: size, x: fixed.x + dir.x * px(size) / 2, y: fixed.y + dir.y * px(size) / 2 }); return }
      patchSymbol(id, { ...(side === 'length' ? { widthMm: size } : { depthMm: size }), x: fixed.x + dir.x * px(size) / 2, y: fixed.y + dir.y * px(size) / 2 })
    }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); hasPannedRef.current = true; setTimeout(() => { hasPannedRef.current = false }, 0) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  function renderSymbolsPanel() {
    const plumbOwn = (project.items.find(it => it.plumbSummary)?.plumbPoints?.length ?? 0) > 0
    const kitchenOwn = !!kitchenItem && ((kitchenItem.kitchenRuns?.length ?? 0) + (kitchenItem.kitchenPoints?.length ?? 0)) > 0
    return (
      <SymbolsPanel
        category={symbolCategory} onCategory={setSymbolCategory}
        typeId={symbolTypeId} nextSize={symbolSize} onNextSize={setSymbolSize}
        onType={id => { setSymbolTypeId(id); setSymbolSize(startSize(LAYOUT_SYMBOL_BY_ID[id])); setSelectedSymbolId(null) }}
        placing={tool === 'symbol' && symbolPlacing}
        onPlacing={on => { setSymbolPlacing(on); if (on) { setDrawPoints([]); setIsDrawing(false); setTool('symbol') } else setSymbolHover(null) }}
        showing={symbolsShowing} selected={selectedSymbol} onSelect={selectSymbol}
        onChange={patchSymbol} onTurn={turnSymbol} onCopy={copySymbol} onDelete={deleteSymbol}
        paint={(sh, k) => symShape(sh, k)}
        doubleKitchen={symbolKitchenCount > 0 && kitchenOwn} doubleBathroom={symbolPlumb.length > 0 && plumbOwn}
        shown={viewSymbols} onShow={() => setViewSymbols(true)}
        onWallView={() => openWallView()}
        on3d={() => openRoom3d()}
      />
    )
  }

  /** The symbols on the plan, drawn to size. Drag one in Select mode (or with the symbol tool); a priced one is outlined green, wall units and hoods are dashed so what is under them shows. */
  function renderSymbols() {
    const mpp = project.calibration.mpp
    if (!viewSymbols || !(mpp > 0)) return null
    const live = tool === 'select' || tool === 'symbol'
    const per10 = 0.01 / mpp   // plan pixels for 10mm
    const eat = (ev: React.MouseEvent) => { if (live) ev.stopPropagation() }
    const draw = (s: PlanSymbol, ghost: boolean) => {
      const t = LAYOUT_SYMBOL_BY_ID[s.typeId]
      if (!t) return null
      const sym = layoutShapes(s.typeId, s.widthMm, s.depthMm, s.stair)
      const chosen = !ghost && s.id === selectedSymbolId
      const pad = 5 / zoom / per10
      return (
        <g key={s.id} {...(ghost ? { 'data-print-hide': '1' } : { 'data-symbol-on-plan': s.typeId, 'data-sel': 'sym:' + s.id })} opacity={ghost ? 0.5 : 1}
          transform={`translate(${s.x} ${s.y}) rotate(${s.rot}) scale(${s.mirrored ? -per10 : per10} ${per10})`}
          style={{ cursor: live && !ghost ? 'move' : 'inherit', pointerEvents: live && !ghost ? undefined : 'none' }}
          onMouseDown={ghost ? undefined : ev => startSymbolDrag(ev, s.id)} onClick={ghost ? undefined : eat}>
          <title>{t.label + ' ' + s.widthMm + ' × ' + s.depthMm + 'mm' + (s.priced ? ' (priced)' : '')}</title>
          <rect x={-sym.w / 2} y={-sym.h / 2} width={sym.w} height={sym.h} fill="rgba(0,0,0,0.001)" />
          <g strokeDasharray={t.overhead ? '6 4' : undefined} fillOpacity={t.overhead ? 0.35 : 1}>
            {sym.shapes.map((sh, i) => symShape(sh, i, s.priced ? '#15803d' : undefined))}
          </g>
          {chosen && <rect x={-sym.w / 2 - pad} y={-sym.h / 2 - pad} width={sym.w + pad * 2} height={sym.h + pad * 2} fill="none" stroke={SEL_COLOUR} strokeWidth={1.8} strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />}
          {/* a picked staircase can be stretched: drag a round handle on its end or its side */}
          {chosen && live && isStair(s.typeId) && (['length', 'width'] as const).map(side => (
            <circle key={side} data-print-hide="1" data-stair-handle={side} cx={side === 'length' ? sym.w / 2 : 0} cy={side === 'length' ? 0 : sym.h / 2} r={(coarse ? 11 : 6) / zoom / per10}
              fill="#ffffff" stroke={SEL_COLOUR} strokeWidth={2} vectorEffect="non-scaling-stroke" style={{ cursor: 'nwse-resize' }}
              onMouseDown={ev => startStairResize(ev, s.id, side)} onClick={eat} />
          ))}
        </g>
      )
    }
    // what is fixed high up is drawn over what stands on the floor
    const order = [...symbolsShowing].sort((a, b) => Number(!!LAYOUT_SYMBOL_BY_ID[a.typeId]?.overhead) - Number(!!LAYOUT_SYMBOL_BY_ID[b.typeId]?.overhead))
    let ghost: PlanSymbol | null = null
    if (tool === 'symbol' && symbolPlacing && symbolHover) {
      const at = placeFor(symbolHover, symbolTypeId, symbolSize.w, symbolSize.d, 0)
      ghost = { id: 'ghost', typeId: symbolTypeId, x: at.x, y: at.y, rot: at.rot, widthMm: symbolSize.w, depthMm: symbolSize.d }
    }
    return <g>{order.map(s => draw(s, false))}{ghost && draw(ghost, true)}</g>
  }

  // ── Kitchens drawn on the plan (Joinery & Fixtures) ──────────────────────────────────────────────────────
  // Base and wall runs drawn as lines along the walls, and the tall units, sink, hob and appliances clicked into place, all on one "Kitchen installation" item (created the first time one is needed). The counts
  // worked out from them (lib/kitchen-runs.ts) feed the Kitchen Installation calculator, which follows the plan until a value is typed over.
  const kitchenItem = project.items.find(it => it.kitchenSummary)
  const kitchenList: KitchenRef[] = kitchenItem?.kitchenList ?? []
  const kitchenRuns: KitchenRun[] = kitchenItem?.kitchenRuns ?? []
  const kitchenPoints: KitchenPoint[] = kitchenItem?.kitchenPoints ?? []
  const kitchenRunsShowing = kitchenRuns.filter(q => onActiveSheet(q, project) && onActiveLevel(q, project))
  const kitchenPointsShowing = kitchenPoints.filter(q => onActiveSheet(q, project) && onActiveLevel(q, project))
  // every sheet has its own scale (the showing sheet's is the project's)
  const mppOfSheet = (sheetId?: string) => (sheetId && sheetId !== (sheetOf({ sheetId: activeSheetId }, project) ?? '') ? project.sheets?.find(s => s.id === sheetId)?.calibration.mpp : undefined) ?? project.calibration.mpp
  const kitchenPlan = addSymbolKitchens(planKitchens(kitchenList, kitchenRuns, kitchenPoints, mppOfSheet), planSymbols)
  const kitchenKeyNow = kitchenPricedKey(kitchenPlan)

  function newKitchenSummaryItem(): TakeoffItem {
    const sub = boSubPhases.find(sp => sp.canonical_id === 'join-kitchen-fit')
    return { id: KITCHEN_ITEM_ID, name: 'Kitchen installation', phase: 'Joinery & Fixtures', qty: 1, unit: 'item', kitchenSummary: true, kitchenList: [], kitchenRuns: [], kitchenPoints: [], ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }) }
  }

  function changeKitchenItem(fn: (it: TakeoffItem) => TakeoffItem) {
    setProject(p => {
      const items = p.items.some(it => it.kitchenSummary) ? p.items : [...p.items, newKitchenSummaryItem()]
      return { ...p, items: items.map(it => it.kitchenSummary ? fn(it) : it) }
    })
  }

  /** the kitchen a new run or appliance goes into: the one given (the run it sits on), else the one picked in the panel, else a new one named for the room the click is in */
  function intoKitchen(at: TakeoffPoint, given: string | undefined, add: (kitchenId: string, it: TakeoffItem) => TakeoffItem) {
    const have = given ?? (kitchenList.find(k => k.id === kitchenCurrentId) ?? kitchenList[kitchenList.length - 1])?.id
    const id = have ?? uid()
    const ri = roomData && roomData.sheetId === viewKey(project) ? roomIndexAt(roomData.rooms, at) : -1
    const room = ri >= 0 && roomInfos[ri] && !/^Room \d+$/.test(roomInfos[ri].name) ? roomInfos[ri].name : 'Kitchen'
    changeKitchenItem(it => {
      const list = it.kitchenList ?? []
      return add(id, list.some(k => k.id === id) ? it : { ...it, kitchenList: [...list, { id, name: room }] })
    })
    setKitchenCurrentId(id)
  }

  const onThisView = () => ({ ...(activeSheetId ? { sheetId: activeSheetId } : {}), ...(activeLevelId ? { levelId: activeLevelId } : {}) })

  function selectKitchenThing(id: string) {
    setSelectedSymbolId(null)
    const kitchenId = kitchenRuns.find(r => r.id === id)?.kitchenId ?? kitchenPoints.find(q => q.id === id)?.kitchenId
    setSelectedElectricPointId(null); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null)
    setSelectedId(null); setSelectedOpeningId(null); setPanelMode('properties'); setEditingItem(kitchenItem ?? null)
    if (kitchenId) setKitchenCurrentId(kitchenId)
    setSelectedKitchenId(id)
  }

  function addKitchenRun(pts: TakeoffPoint[]) {
    setDrawPoints([]); setIsDrawing(false); setTyped('')
    const type = kitchenDraw
    if (!type) return
    // a double-click that finishes a run leaves the last point twice
    const points = pts.filter((q, i) => i === 0 || Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y) > 2 / zoom).map(q => ({ x: q.x, y: q.y }))
    const mpp = project.calibration.mpp
    const len = pathLengthPx(points) * mpp
    if (!(len > 0.2)) { showToast('That run is too short'); return }
    const id = uid()
    intoKitchen(points[0], undefined, (kitchenId, it) => ({ ...it, kitchenRuns: [...(it.kitchenRuns ?? []), { id, kitchenId, type, points, ...onThisView() }] }))
    setSelectedElectricPointId(null); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null)
    setPanelMode('properties'); setEditingItem(kitchenItem ?? newKitchenSummaryItem()); setSelectedKitchenId(id)
    showToast(`${RUN_LABEL[type]} added (${len.toFixed(2)} m). Draw the next run, or press Esc to stop.`)
  }

  function placeKitchenItem(raw: TakeoffPoint) {
    const mpp = project.calibration.mpp
    if (!(mpp > 0)) { showToast('Set the scale of the plan first'); return }
    const at = (snapOn ? snapItemToRun(raw, kitchenKind, kitchenRunsShowing, mpp, symbolWallSides) : null) ?? raw
    // an appliance put on a run belongs to that run's kitchen
    let on: string | undefined, bd = ON_RUN_M / mpp
    for (const r of kitchenRunsShowing) { const near = nearestOnPath(at, r.points); if (near && near.d <= bd) { bd = near.d; on = r.kitchenId } }
    const id = uid()
    intoKitchen(at, on, (kitchenId, it) => ({ ...it, kitchenPoints: [...(it.kitchenPoints ?? []), { id, kitchenId, kind: kitchenKind, x: at.x, y: at.y, ...onThisView() }] }))
    setSelectedElectricPointId(null); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null)
    setEditingItem(kitchenItem ?? newKitchenSummaryItem()); setSelectedKitchenId(id)
  }

  function deleteKitchenThing(id: string) {
    changeKitchenItem(it => ({ ...it, kitchenRuns: (it.kitchenRuns ?? []).filter(r => r.id !== id), kitchenPoints: (it.kitchenPoints ?? []).filter(q => q.id !== id) }))
    setSelectedKitchenId(null); setSelectedSymbolId(null)
  }

  /** moves a run (every point of it, or one corner) or an appliance */
  function moveKitchenThing(id: string, dx: number, dy: number) {
    changeKitchenItem(it => ({
      ...it,
      kitchenRuns: (it.kitchenRuns ?? []).map(r => (r.id === id ? { ...r, points: r.points.map(q => ({ x: q.x + dx, y: q.y + dy })) } : r)),
      kitchenPoints: (it.kitchenPoints ?? []).map(q => (q.id === id ? { ...q, x: q.x + dx, y: q.y + dy } : q)),
    }))
  }

  function startKitchenDrag(e: React.MouseEvent, id: string) {
    if (tool !== 'select') return
    e.stopPropagation()
    selectKitchenThing(id)
    const rect = svgRef.current!.getBoundingClientRect()
    const pan = panOffset, z = zoom
    const at = (ev: { clientX: number; clientY: number }) => ({ x: (ev.clientX - rect.left - pan.x) / z, y: (ev.clientY - rect.top - pan.y) / z })
    const start = at(e), run = kitchenRunsShowing.find(r => r.id === id), point = kitchenPointsShowing.find(q => q.id === id)
    const mpp = project.calibration.mpp, others = kitchenRunsShowing, sides = symbolWallSides
    const move = (ev: MouseEvent) => {
      const now = at(ev), dx = now.x - start.x, dy = now.y - start.y
      if (Math.hypot(dx, dy) * z < 3) return   // a click is not a move
      if (run) changeKitchenItem(it => ({ ...it, kitchenRuns: (it.kitchenRuns ?? []).map(r => (r.id === id ? { ...r, points: run.points.map(q => ({ x: q.x + dx, y: q.y + dy })) } : r)) }))
      else if (point) {
        const to = { x: point.x + dx, y: point.y + dy }
        const s = (snapOn ? snapItemToRun(to, point.kind, others, mpp, sides) : null) ?? to
        changeKitchenItem(it => ({ ...it, kitchenPoints: (it.kitchenPoints ?? []).map(q => (q.id === id ? { ...q, x: s.x, y: s.y } : q)) }))
      }
    }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  function startKitchenVertexDrag(e: React.MouseEvent, runId: string, vi: number) {
    if (tool !== 'select') return
    e.stopPropagation()
    const rect = svgRef.current!.getBoundingClientRect()
    const pan = panOffset, z = zoom
    const move = (ev: MouseEvent) => {
      const q = roomSnapPoint({ x: (ev.clientX - rect.left - pan.x) / z, y: (ev.clientY - rect.top - pan.y) / z })
      changeKitchenItem(it => ({ ...it, kitchenRuns: (it.kitchenRuns ?? []).map(r => (r.id === runId ? { ...r, points: r.points.map((pt, i) => (i === vi ? { x: q.x, y: q.y } : pt)) } : r)) }))
    }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  // A pipe's end snaps to a radiator or the boiler, then to another pipe's bend or end, then onto the side of another pipe (a tee): within 10 screen pixels
  function pipeSnapPoint(raw: TakeoffPoint): TakeoffPoint | null {
    const r = 10 / zoom
    const heads = plumbPoints.filter(q => (q.typeId === 'radiator' || q.typeId === 'towel-rail' || q.typeId === HEAT_SOURCE) && onActiveSheet(q, project) && onActiveLevel(q, project))
    let best: TakeoffPoint | null = null, bd = r
    for (const q of heads) { const d = Math.hypot(q.x - raw.x, q.y - raw.y); if (d <= bd) { bd = d; best = { x: q.x, y: q.y } } }
    if (best) return best
    const mine = plumbPipes.filter(q => onActiveSheet(q, project) && onActiveLevel(q, project))
    for (const q of mine) for (const p of q.points) { const d = Math.hypot(p.x - raw.x, p.y - raw.y); if (d <= bd) { bd = d; best = { x: p.x, y: p.y } } }
    if (best) return best
    for (const q of mine) for (let i = 1; i < q.points.length; i++) {
      const a = q.points[i - 1], b = q.points[i], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy
      if (!(l2 > 0)) continue
      const t = Math.max(0, Math.min(1, ((raw.x - a.x) * dx + (raw.y - a.y) * dy) / l2))
      const px = a.x + t * dx, py = a.y + t * dy, d = Math.hypot(px - raw.x, py - raw.y)
      if (d <= bd) { bd = d; best = { x: px, y: py } }
    }
    return best
  }

  function addPlumbPipe(pts: TakeoffPoint[]) {
    setDrawPoints([]); setIsDrawing(false); setTyped('')
    const mpp = project.calibration.mpp
    let len = 0
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    if (!(len * mpp > 0.05)) { showToast('That pipe run is too short'); return }
    const id = uid()
    changePlumbItem(it => ({ ...it, plumbPipes: [...(it.plumbPipes ?? []), { id, points: pts.map(p => ({ x: p.x, y: p.y })), ...(activeSheetId ? { sheetId: activeSheetId } : {}), ...(activeLevelId ? { levelId: activeLevelId } : {}) }] }))
    setSelectedPlumbPipeId(id); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedKitchenId(null); setSelectedSymbolId(null)
    showToast(`Pipe run added (${(len * mpp).toFixed(2)} m). Draw the next run, or press Esc to stop.`)
  }

  function selectPlumbPipe(id: string) {
    setSelectedPlumbPipeId(id); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedElectricPointId(null); setSelectedKitchenId(null); setSelectedSymbolId(null)
    setSelectedId(null); setSelectedOpeningId(null); setPanelMode('properties'); setEditingItem(plumbItem ?? null)
  }

  function startPipeVertexDrag(e: React.MouseEvent, pipeId: string, vi: number) {
    if (tool !== 'select') return
    e.stopPropagation()
    const rect = svgRef.current!.getBoundingClientRect()
    const pan = panOffset, z = zoom
    const move = (ev: MouseEvent) => {
      const raw = { x: (ev.clientX - rect.left - pan.x) / z, y: (ev.clientY - rect.top - pan.y) / z }
      const p = pipeSnapPoint(raw) ?? raw
      changePlumbItem(it => ({ ...it, plumbPipes: (it.plumbPipes ?? []).map(q => (q.id === pipeId ? { ...q, points: q.points.map((pt, i) => (i === vi ? { x: p.x, y: p.y } : pt)) } : q)) }))
    }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  // ── Doors and windows placed on walls (Windows & Doors) ───────────────────
  // They are kept on one "Windows and doors" item (created the first time one is placed) so they save and load with the project; each is a distance along its wall's drawn line, so it keeps its place when the wall is reshaped.
  // The Windows & Doors calculator is fed them (PlanOpening) and keeps its own openings in step with the plan until one is typed over.
  const wdItem = project.items.find(it => it.wdSummary)
  const rawPlaced: PlacedOpening[] = wdItem?.placedOpenings ?? []
  // a door side panel placed while it was briefly listed under Windows has the old kind id: read it as the door side panel
  const allPlaced: PlacedOpening[] = rawPlaced.some(o => (o.kind as string) === 'win-side-panel') ? rawPlaced.map(o => ((o.kind as string) === 'win-side-panel' ? { ...o, kind: 'door-side-panel' as PlacedOpening['kind'] } : o)) : rawPlaced
  /** the steel the Structural Openings calculator holds for a placed structural opening (the calculator's opening that follows it): how many beams, how many posts and where, and the beam section */
  const structSteelFor = (o: PlacedOpening): { beams: number; posts: number; postRole: 'ends' | 'mid'; section: string; connections: number; choice: string; load: 'light' | 'floor' | 'heavy'; conns: { kind: string; qty: number }[]; plate: NonNullable<NonNullable<PlacedOpening['struct']>['plate']> | null; lintel: boolean } => {
    // what the calculator holds for this opening (anything typed over there) while it is in step with the plan; once the steel has been changed on the plan since the calculator last followed it, what is chosen on the plan wins (the calculator takes it when it is next opened); else the usual
    const arr = (((structItem?.assemblyCalcState?.values ?? {}) as Record<string, Record<string, unknown>>).AssemblyStructuralOpeningsDemo?.openings ?? []) as Record<string, unknown>[]
    const c = arr.find(x => x.planId === o.id)
    const pe = c ? structPlanList().find(q => q.id === o.id) : undefined
    const inStep = !!c && !!pe && c.fromPlan === planStructuralSig(pe)   // the calculator has followed the plan as it is now, so whatever is typed there is what counts
    const s = o.struct as Record<string, unknown> | undefined
    const pick = (k: string): unknown => (!c ? s?.[k] : inStep ? c[k] : (s?.[k] !== undefined ? s[k] : c[k]))
    const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
    const beams = Math.round(n(pick('beams'), 1))
    const sec = pick('section')
    const load = (pick('loadAbove') as 'light' | 'floor' | 'heavy' | undefined) ?? 'floor'
    const section = beams > 0 ? (typeof sec === 'string' && sec !== 'auto' ? sec : structuralBeamFor(o.widthMm / 1000, load).section.label) : ''
    const conns = pick('connections') as { kind?: string; qty?: number }[] | undefined
    const connections = Array.isArray(conns) ? conns.filter(q => q && q.kind !== 'fabrication').reduce((t, q) => t + (typeof q.qty === 'number' ? q.qty : 0), 0) : 0
    const list = Array.isArray(conns) ? conns.filter(q => q && typeof q.kind === 'string' && typeof q.qty === 'number').map(q => ({ kind: q.kind as string, qty: q.qty as number })) : []
    const plate = (pick('plate') ?? null) as NonNullable<NonNullable<PlacedOpening['struct']>['plate']> | null
    const lintel = typeof c?.over === 'string' && c.over !== 'steel'      // the calculator prices a lintel (or nothing) over this one, not steel
    return { lintel, plate, beams, posts: Math.round(n(pick('posts'), 0)), postRole: pick('postRole') === 'mid' ? 'mid' : 'ends', section, connections, choice: typeof sec === 'string' ? sec : 'auto', load, conns: list }
  }
  // an opening whose wall has been deleted is not shown or counted (and comes back with the wall if the deletion is undone)
  const livePlaced = allPlaced.filter(o => project.elements.some(e => e.id === o.wallId))
  // the doors and windows, and the structural openings (a wall opening with a steel beam over it, from Structural Frame), are placed the same way and kept in the same list: the walls, the drawing and the tags use them all, the Windows & Doors screens only the doors and windows
  const livePlacedWd: WdPlacedOpening[] = livePlaced.filter((o): o is WdPlacedOpening => o.kind !== STRUCTURAL_KIND)
  const livePlacedStruct = livePlaced.filter(o => o.kind === STRUCTURAL_KIND)
  const structItem = project.items.find(it => it.structSummary)
  // The Windows and Doors items (the older combined one, the Windows one and the Doors one) are made the first time an opening is placed and hold what is on the plan: once every opening is deleted and nothing was priced,
  // there is nothing to list in the schedule or send to the quote (a priced one stays, so its price is not lost without the estimator seeing it).
  const wdItemEmpty = (it: TakeoffItem): boolean => {
    if (it.symbolSummary) return true   // it only holds the symbols: never listed, priced or sent
    if (it.kitchenSummary) return !it.assemblyResult && !it.kitchenRuns?.length && !it.kitchenPoints?.length && symbolKitchenCount === 0
    if ((!it.wdSummary && !it.wdScopeSummary && !it.structSummary) || it.assemblyResult) return false
    if (it.structSummary) return livePlacedStruct.length === 0
    // the combined item with no price of its own only stores what is on the plan: the Windows and the Doors items are what is listed and sent
    if (it.wdSummary) return true
    // (a take-off priced with the older combined calculator keeps that one line, so nothing is counted twice)
    if (wdItem?.assemblyResult) return true
    const scope = it.wdScopeSummary!
    return !livePlacedWd.some(o => !o.notEstimated && kindInScope(o.kind, scope))
  }
  // a take-off with openings on the plan has a Windows and/or a Doors item (an older one is given them as it opens)
  const wdScopesMissing = withWdScopes(project.items, livePlacedWd) !== project.items
  useEffect(() => {
    if (!wdScopesMissing) return
    setProject(p => {
      const placed = (p.items.find(i => i.wdSummary)?.placedOpenings ?? []).filter(o => p.elements.some(e => e.id === o.wallId))
      const items = withWdScopes(p.items, placed)
      return items === p.items ? p : { ...p, items }
    })
  }, [wdScopesMissing]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Rooms made from the walls ─────────────────────────────────────────────
  // Every wall (joined where they meet, at real thickness) and the gap of every door and window is filled in on a fine grid; the enclosed empty space is a room (lib/rooms-from-walls.ts). Names are kept on the sheet.
  const shadeRooms = viewRooms || tool === 'room' || tool === 'plumb' || !!assemblyWindowItemId   // (a calculator being open needs them too)
  const roomsOn = shadeRooms || viewDimIn || viewRoomSize || tool === 'symbol' || !!wallView || !!room3d || planSymbols.some(q => q.priced) || (plumbPoints.length > 0 && activePhase === 'Plumbing & Heating')                          // the rooms are also needed to write the inside lengths and room sizes
  const roomLabels = roomLabelsOf(project)
  // the rooms are worked out a moment after the last change to the walls (not on every mouse move of a drag)
  const [roomTick, setRoomTick] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => setRoomTick(n => n + 1), 250)
    return () => clearTimeout(t)
  }, [roomsOn, project.elements, project.items, project.calibration.mpp, project.activeSheetId, project.sheets, project.roomEdges, project.roomShapes, project.levels, project.activeLevelId])
  // What each drawing is called on the plan and in the schedule: worked out from what it IS (the wall type, the foundation, the floor, the calculator, the task, and for Tiling Preparation the floor, the walls or both), with the room
  // first when it has one, and the same kind numbered when there are several. A label that was typed (or any that does not look automatic) is kept exactly as typed and is not in this map.
  const autoLabels = useMemo(() => {
    const phases = [...(TAKEOFF_PHASES as readonly string[]), 'Site Setup & Demolition', ...boPhases.map(p => p.name)]
    const makeups = [...allWallMakeups, ...Object.values(PHASE_MAKEUPS).flat(), ...FLOOR_MAKEUPS]
    const itemOf = new Map<string, TakeoffItem>()
    for (const it of project.items) if (it.elementId) itemOf.set(it.elementId, it)
    const entries: { id: string; label: string }[] = []
    for (const el of project.elements) {
      const it = itemOf.get(el.id)
      if (!it || !isAutoName(el.label, phases, el.labelCustom)) continue
      const canonical = it.taskSubphaseId ? boSubPhases.find(b => b.id === it.taskSubphaseId)?.canonical_id ?? undefined : undefined
      const input: LabelInput = {
        phase: el.phase, taskName: it.taskId ? it.name : undefined, subPhase: it.subPhase, canonicalId: canonical,
        prepScope: it.prepScope ?? (el.type === 'line' ? 'walls' : 'floor'),
        makeupName: it.floorMakeupId ? makeups.find(m => m.id === it.floorMakeupId)?.name : undefined,
        foundationType: it.phase === 'Foundations' ? it.foundationType : undefined, roomName: it.roomName,
      }
      entries.push({ id: el.id, label: labelFor(input) + sideSuffix(el.label) })
    }
    return numberSame(entries)
  }, [project.elements, project.items, boSubPhases, boPhases, allWallMakeups])
  /** the label a drawing shows: what it is, unless a label was typed for it */
  const labelOf = (el: DrawnElement) => autoLabels.get(el.id) ?? el.label
  /** the name an item shows in the schedule: its drawing's automatic label while the name is still the automatic one */
  const scheduleName = (it: TakeoffItem) => {
    if (!it.elementId) return it.name
    const m = / \(side \d+ of \d+\)$/.exec(it.name)
    const base = m ? it.name.slice(0, -m[0].length) : it.name
    const phases = [...(TAKEOFF_PHASES as readonly string[]), 'Site Setup & Demolition', ...boPhases.map(p => p.name)]
    return isAutoName(base, phases) ? (autoLabels.get(it.elementId) ?? it.name) : it.name
  }

  // Walls drawn as separate sides that make a CLOSED run are painted building INWARD whichever way round each side was drawn (the run's direction decides). A side on its own builds to the right of its own travel, which for a side
  // drawn the other way round is OUTWARD, so everything measured on a side (its doors and windows, the foundation under it, its selection outline) uses the direction the run actually paints it: this map, by wall id.
  const wallDirOverride = useMemo(() => {
    const map = new Map<string, 1 | -1>()
    const mpp = project.calibration.mpp
    if (!(mpp > 0)) return map
    const pieces: { id: string; points: TakeoffPoint[]; closed: boolean; flip: boolean; group: string; reachPx?: number }[] = []
    const flips = new Map<string, boolean>()
    const outsideIds = new Set<string>()   // the outside walls (only they are given a side by the rules below)
    const lineOf = new Map<string, DrawnElement>()
    for (const el of [...wallsOnSheet(), ...ghostWalls()]) {
      const w = wallSpecFor(el)
      if (!w) continue
      if (el.phase === 'External Walls' && el.type === 'line') { outsideIds.add(el.id); lineOf.set(el.id, el) }
      pieces.push({ id: el.id, points: el.type === 'rect' ? cornersOf(el) : el.points, closed: el.type !== 'line', flip: false, group: `${levelOf(el, project) ?? ''}|${el.phase === 'External Walls' ? '2-ext' : '1-int'}`,   // (the make-up is left out on purpose, and so is a wall the user flipped: the run is found from how the walls were DRAWN, the flip then only turns the one wall over)
 reachPx: (1.5 * totalMm(w.spec.layers)) / (mpp * 1000) })
      flips.set(el.id, w.flip)
    }
    const chains = chainWalls(pieces, 3)
    for (const ch of chains) {
      if (!ch.closed || ch.ids.length < 2) continue
      const dirChain: 1 | -1 = signedArea(ch.points) < 0 ? -1 : 1
      for (const id of ch.ids) map.set(id, (flips.get(id) ? -dirChain : dirChain) as 1 | -1)
    }
    const inRing = new Set(map.keys())
    // A run of outside walls that is NOT a closed ring (a wall taken out, as upstairs) still has an inside: a run that turns round (a U or an L) has its inside on the side it turns towards. Without this the walls of an open run were
    // painted to the right of the way they were drawn, which is OUTWARD for a house drawn anticlockwise (so the first floor stuck out past the ground floor).
    for (const ch of chains) {
      if (ch.closed || ch.ids.length < 1) continue
      let turn = 0
      for (let i = 1; i < ch.points.length - 1; i++) {
        const p = ch.points[i - 1], q = ch.points[i], r = ch.points[i + 1]
        const d1x = q.x - p.x, d1y = q.y - p.y, d2x = r.x - q.x, d2y = r.y - q.y
        turn += Math.atan2(d1x * d2y - d1y * d2x, d1x * d2x + d1y * d2y)
      }
      if (Math.abs(turn) < (70 * Math.PI) / 180) continue
      const inwardRight = turn > 0   // turning clockwise on screen: the inside is on the right of travel
      for (const id of ch.ids) if (outsideIds.has(id) && !map.has(id)) map.set(id, ((flips.get(id) ? !inwardRight : inwardRight) ? 1 : -1) as 1 | -1)
    }
    // An outside wall on an upper level that lies along an outside wall of the level BELOW is built to the same side of its line as that wall (the inside of the house is the same inside), so a first floor with a wall taken out
    // still goes exactly over the ground floor.
    const lowerIds = new Set(ghostWalls().map(g => g.id))
    const tol = 0.8 / mpp
    for (const [uid, u] of lineOf) {
      if (lowerIds.has(uid) || inRing.has(uid) || u.points.length < 2) continue
      // the longest piece of this wall
      let bi = 0, bl = -1
      for (let i = 0; i + 1 < u.points.length; i++) { const l = Math.hypot(u.points[i + 1].x - u.points[i].x, u.points[i + 1].y - u.points[i].y); if (l > bl) { bl = l; bi = i } }
      if (!(bl > 0)) continue
      const ua = u.points[bi], ub = u.points[bi + 1]
      const ux = (ub.x - ua.x) / bl, uy = (ub.y - ua.y) / bl
      const mx = (ua.x + ub.x) / 2, my = (ua.y + ub.y) / 2
      let best: { d: number; ix: number; iy: number } | null = null
      for (const lid of lowerIds) {
        const o = map.get(lid), l = lineOf.get(lid)
        if (o === undefined || !l) continue
        for (let i = 0; i + 1 < l.points.length; i++) {
          const a = l.points[i], b = l.points[i + 1]
          const ll = Math.hypot(b.x - a.x, b.y - a.y)
          if (!(ll > 0)) continue
          const lx = (b.x - a.x) / ll, ly = (b.y - a.y) / ll
          if (Math.abs(ux * ly - uy * lx) > 0.14) continue                       // not along it (more than about 8 degrees off)
          const along = (mx - a.x) * lx + (my - a.y) * ly
          if (along < -tol || along > ll + tol) continue
          const dist = Math.abs(-(mx - a.x) * ly + (my - a.y) * lx)             // how far its middle is from the wall below
          if (dist > tol) continue
          if (!best || dist < best.d) best = { d: dist, ix: -ly * o, iy: lx * o }   // the inside of the house at that wall: the right-hand normal, turned round when that wall is built to its left
        }
      }
      if (!best) continue
      const needsFlip = best.ix * -uy + best.iy * ux < 0   // is that inside on the LEFT of this wall's own direction?
      map.set(uid, ((needsFlip !== !!flips.get(uid)) ? -1 : 1) as 1 | -1)
    }
    return map
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.elements, project.items, project.calibration.mpp, project.activeSheetId, project.levels, project.activeLevelId, boSubPhases, allWallMakeups.length, hiddenPhases])
  /** where two runs of walls of DIFFERENT make-up meet at a corner, the cut each is given so their layers meet along one mitre line (lib/wall-drawing.ts mitreCuts); one entry per run */
  function cornerCuts(chains: ReturnType<typeof chainWalls>, kinds: Map<string, { spec: { layers: { kind: string; mm: number }[] }; ref: WallRef; flip: boolean }>, mpp: number) {
    return mitreCuts(chains.map(ch => {
      const w = kinds.get(ch.group)
      const band = w ? wallBand(ch.points, w.spec as Parameters<typeof wallBand>[1], mpp, { ref: w.ref, closed: ch.closed, flip: ch.flip }) : null
      return { points: ch.points, closed: ch.closed, group: ch.group, reach: w ? (1.5 * totalMm(w.spec.layers as Parameters<typeof totalMm>[0])) / (mpp * 1000) : 0, lo: band?.lo ?? 0, hi: band?.hi ?? 0 }
    }), 3)
  }
  /** whether a wall is painted building to the left of its own line: a side of a closed run is painted INWARD (the run decides, whatever the make-up of each side), any other wall as it was drawn or flipped */
  const paintFlip = (el: DrawnElement, w: { flip: boolean }): boolean => { const o = wallDirOverride.get(el.id); return o !== undefined && el.type === 'line' ? o === -1 : w.flip }
  // Which side of its own line each wall is PAINTED on, read from the very runs the screen paints (the same walls, grouped the same way as renderWallVisuals). The painting groups walls by make-up and builds a run that
  // closes into a loop inward, which can differ from wallDirOverride (found without the make-up): an extension against a house wall had the house wall painted one side of its line and its openings cut on the other.
  const paintedSide = useMemo(() => {
    const map = new Map<string, 1 | -1>()
    const mpp = project.calibration.mpp
    if (!(mpp > 0)) return map
    for (const els of [wallsOnSheet(), ghostWalls()]) {
      const pieces: { id: string; points: TakeoffPoint[]; closed: boolean; flip: boolean; group: string; reachPx?: number }[] = []
      for (const el of els) {
        const w = wallSpecFor(el)
        if (!w) continue
        const group = `${el.phase === 'External Walls' ? '2-ext' : '1-int'}|${w.ref}|${JSON.stringify(w.spec.layers)}`
        pieces.push({ id: el.id, points: el.type === 'rect' ? cornersOf(el) : el.points, closed: el.type !== 'line', flip: paintFlip(el, w), group, reachPx: (1.5 * totalMm(w.spec.layers)) / (mpp * 1000) })
      }
      for (const [id, side] of paintedSides(pieces, 3)) map.set(id, side)
    }
    return map
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.elements, project.items, project.calibration.mpp, project.activeSheetId, project.levels, project.activeLevelId, boSubPhases, allWallMakeups.length, hiddenPhases, wallDirOverride])
  /** how a wall's own band is worked out so it matches how it is painted: the side it is painted on (paintedSide), else the run's direction, else as it was drawn */
  function wallPaintOpts(el: DrawnElement, ws: { ref: WallRef; flip: boolean }) {
    const side = paintedSide.get(el.id)
    if (side !== undefined && el.type === 'line') return { ref: ws.ref, closed: false, flip: side === -1 }
    const o = wallDirOverride.get(el.id)
    return o !== undefined && el.type === 'line' ? { ref: ws.ref, closed: false, flip: o === -1 } : { ref: ws.ref, closed: el.type !== 'line', flip: ws.flip }
  }

  const roomCore = useMemo(() => {
    const mpp = project.calibration.mpp
    if (!roomsOn || !(mpp > 0)) return null
    const els = elementsOnActiveSheet(project)
    const solids = wallSolids(els)
    const gaps: { shape: NonNullable<ReturnType<typeof openingShape>>; band: WallBand; kind: string; w: number; h: number }[] = []
    for (const o of allPlaced) {
      const el = els.find(e => e.id === o.wallId)
      const g = el && wallGeometry(el)
      const shape = g ? openingShape(g.path, g.closed, o, mpp, g.band) : null
      if (shape && g) { solids.push([shape.gap]); gaps.push({ shape, band: g.band, kind: o.kind, w: o.widthMm / 1000, h: o.heightMm / 1000 }) }
    }
    const edges = roomEdgesOf(project).map(e => e.points)
    const det = detectRooms(solids, { mpp, edges })
    // a room drawn inside a space the walls make (a kitchen end of an open plan, a garage not quite closed off) is a room of its own: it is cut out of that space
    const own: TakeoffPoint[][] = []
    for (const sh of roomShapesOf(project)) {
      const whole = roomFromPolygon(sh.points, mpp, sh.id)
      for (const piece of (edges.length ? splitDrawnRoom(sh.points, edges, mpp, sh.id) : null) ?? (whole ? [whole] : [])) if (!madeByWalls(piece.polygon, det.rooms, mpp)) own.push(piece.polygon)
    }
    return { found: roomsAroundDrawn(solids, det.rooms, { mpp, edges, cuts: own }), whole: det.rooms, gaps, cellMm: det.cellMm, hasWalls: solids.length > 0, sheetId: viewKey(project) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomTick, boSubPhases, allWallMakeups.length])
  // the rooms drawn as shapes, each cut into pieces where a room edge crosses it (always as they are now, so dragging one is smooth)
  const drawnRooms = useMemo(() => {
    const mpp = project.calibration.mpp
    if (!roomsOn || !(mpp > 0)) return [] as DetectedRoom[]
    const edges = roomEdgesOf(project).map(e => e.points)
    const out: DetectedRoom[] = []
    for (const sh of roomShapesOf(project)) {
      const pieces = edges.length ? splitDrawnRoom(sh.points, edges, mpp, sh.id) : null
      if (pieces) out.push(...pieces)
      else { const r = roomFromPolygon(sh.points, mpp, sh.id); if (r) out.push(r) }
    }
    return out
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomsOn, project.sheets, project.roomShapes, project.roomEdges, project.activeSheetId, project.levels, project.activeLevelId, project.calibration.mpp])
  // the rooms found from walls (a moment behind the walls) and the rooms drawn as shapes, in reading order
  const roomData = (() => {
    if (!roomCore) return null
    const mpp = project.calibration.mpp
    // a room you drew and then built walls round is the same room twice: the room the walls make wins (it is measured between the wall faces), and the drawn one is left out of the list, the plan labels and the calculators.
    // A room drawn inside a bigger space is not that: it stays, as a room of its own.
    const coveredIds = new Set<string>()
    const drawnNow = drawnRooms.filter(d => {
      const covered = madeByWalls(d.polygon, roomCore.whole, mpp)
      if (covered && d.drawnId) coveredIds.add(d.drawnId)
      return !covered
    })
    const rooms = sortRooms([...roomCore.found, ...drawnNow], mpp)
    // the doors and windows that open into each room
    const counts: RoomWithOpenings[] = rooms.map(() => ({ doors: 0, windows: 0, doorWidthM: 0, doorAreaM2: 0, windowAreaM2: 0 }))
    const reach = 0.15 / mpp
    for (const gp of roomCore.gaps) {
      const N = { x: -gp.shape.tangent.y, y: gp.shape.tangent.x }, C = gp.shape.centre
      const seen = new Set<number>()
      for (const off of [gp.band.hi + reach, gp.band.lo - reach]) {
        const i = roomIndexAt(rooms, { x: C.x + N.x * off, y: C.y + N.y * off })
        if (i < 0 || seen.has(i)) continue
        seen.add(i)
        if (gp.kind.startsWith('win-') || gp.kind === 'door-side-panel') { counts[i].windows++; counts[i].windowAreaM2 += gp.w * gp.h }
        else { counts[i].doors++; counts[i].doorWidthM += gp.w; counts[i].doorAreaM2 += gp.w * gp.h }
      }
    }
    return { rooms, counts, cellMm: roomCore.cellMm, hasWalls: roomCore.hasWalls || drawnNow.length > 0, sheetId: roomCore.sheetId, coveredDrawn: Array.from(coveredIds).filter(id => !drawnNow.some(d => d.drawnId === id)) }
  })()
  const roomInfos: PlanRoomInfo[] = roomData ? describeRooms(roomData.rooms, roomLabels, roomData.counts) : []
  const roomLabelIdx = roomData ? labelIndexForRooms(roomData.rooms, roomLabels) : []

  // ── Plumbing: which room each fitting is in, and the size of each radiator ──
  // A radiator is sized for the room it stands in from a rough heat loss (lib/radiators.ts): the room's area and height, the length of it that lies along an outside wall, its windows, whether its floor is over the ground and
  // its ceiling under the roof, and the age of the building. An estimate to price from, not a heating design.
  const plumbViewRooms = !!roomData && roomData.sheetId === viewKey(project)
  const plumbRoomIdxOf = (q: { x: number; y: number }) => (plumbViewRooms ? roomIndexAt(roomData!.rooms, q) : -1)
  const plumbHeatCache = new Map<number, ReturnType<typeof plumbHeatOfRoom>>()
  function plumbHeatOfRoom(i: number) {
    const mpp = project.calibration.mpp
    const info = roomInfos[i], room = roomData?.rooms[i]
    if (!info || !room || !(mpp > 0)) return null
    const outside: [TakeoffPoint, TakeoffPoint][] = []
    for (const el of elementsOnActiveSheet(project)) {
      if (el.phase !== 'External Walls') continue
      const pts = el.type === 'rect' ? cornersOf(el) : el.points
      const n = el.type === 'line' ? pts.length - 1 : pts.length
      for (let k = 0; k < n; k++) outside.push([pts[k], pts[(k + 1) % pts.length]])
    }
    const externalWallLengthM = externalEdgeLengthPx(room.polygon, outside, 0.5 / mpp) * mpp
    const lv = project.levels ?? []
    const at = lv.findIndex(l => l.id === activeLevelId)
    const firstLiving = lv.findIndex(l => !/found|footing|basement/i.test(l.name))
    const floorLoss = lv.length === 0 || at === firstLiving
    const roofLoss = lv.length === 0 || at === lv.length - 1
    const h = roomHeatLoss({ kind: info.kind, areaM2: info.areaM2, heightM: info.heightM, externalWallLengthM, windowAreaM2: info.windowAreaM2, floorLoss, roofLoss, age: plumbAge })
    return { ...h, externalWallLengthM, windowAreaM2: info.windowAreaM2, floorLoss, roofLoss }
  }
  const plumbHeatOf = (i: number) => { if (!plumbHeatCache.has(i)) plumbHeatCache.set(i, plumbHeatOfRoom(i)); return plumbHeatCache.get(i)! }
  const plumbShowing = plumbPoints.filter(q => onActiveSheet(q, project) && onActiveLevel(q, project))
  const plumbLive: Map<string, RadSizing> = plumbViewRooms && plumbShowing.some(q => q.typeId === 'radiator' && q.rad)
    ? sizeRadiators(
      plumbShowing.filter(q => q.typeId === 'radiator' && q.rad).map(q => { const i = plumbRoomIdxOf(q); return { id: q.id, typeId: q.rad!.typeId, heightMm: q.rad!.heightMm, widthMm: q.rad!.widthMm, roomKey: i >= 0 ? String(i) : null } }),
      key => plumbHeatOf(+key)?.watts ?? null)
    : new Map<string, RadSizing>()
  // a radiator on a level that is not showing has no room to measure here, so it keeps the width it was last sized to
  const plumbSizeOf = (q: PlumbPoint): RadSizing => {
    const live = plumbLive.get(q.id)
    if (live) return live
    const t = q.rad?.typeId ?? 'k2', hgt = q.rad?.heightMm ?? 600, w = q.rad?.widthMm ?? q.rad?.autoW ?? 800, out = radiatorOutputW(t, hgt, w)
    return { widthMm: w, outputW: out, requiredW: null, short: false, auto: !q.rad?.widthMm, label: radiatorLabel(t, hgt, w, out) }
  }
  const plumbSizes = new Map(plumbPoints.filter(q => q.typeId === 'radiator').map(q => [q.id, plumbSizeOf(q)] as const))
  const plumbPlaced: PlacedRoom[] = placedRoomsFromPoints([...plumbPoints, ...symbolPlumb], q => { const s = plumbSizeOf(q); return { widthMm: s.widthMm, watts: s.outputW, label: s.label } })
  // Heating pipes: each floor's runs, with the radiators and boiler on it, are worked out together (every sheet has its own scale); the pipe sizes, lengths and fittings of all of them go to the calculator
  const plumbGroupKey = (x: { sheetId?: string; levelId?: string }) => (sheetOf(x, project) ?? '') + '|' + (levelOf(x, project) ?? '')
  const plumbNets = new Map<string, NetResult>()
  for (const k of new Set(plumbPipes.map(plumbGroupKey))) {
    const sheetId = k.split('|')[0]
    const mpp = (sheetId && sheetId !== (sheetOf({ sheetId: activeSheetId }, project) ?? '') ? project.sheets?.find(s => s.id === sheetId)?.calibration.mpp : undefined) ?? project.calibration.mpp
    const pts = plumbPoints.filter(q => plumbGroupKey(q) === k)
    const src = pts.find(q => q.typeId === HEAT_SOURCE)
    plumbNets.set(k, buildPipeNetwork({
      runs: plumbPipes.filter(q => plumbGroupKey(q) === k).map(q => ({ id: q.id, points: q.points })),
      radiators: pts.filter(q => q.typeId === 'radiator' || q.typeId === 'towel-rail').map(q => ({ id: q.id, x: q.x, y: q.y, watts: q.typeId === 'towel-rail' ? (q.watts ?? TOWEL_RAIL_W) : (plumbSizes.get(q.id)?.outputW ?? 0) })),
      source: src ? { x: src.x, y: src.y } : null, mpp,
    }))
  }
  const plumbPipeSummary: PipeSummary | undefined = plumbPipes.length ? summariseNetworks(Array.from(plumbNets.values()), plumbPipes.length) : undefined
  const plumbNetShowing = plumbNets.get(plumbGroupKey({ sheetId: activeSheetId, levelId: activeLevelId }))
  // what the plumbing on the plan comes to as the calculator is fed it: compared with what was priced, it says when the plan has changed since
  const plumbKeyNow = JSON.stringify([plumbPlaced, plumbPipeSummary ?? null])
  // the heat of every radiator and towel rail on the plan decides the boiler size suggested
  const plumbHeatW = plumbPoints.reduce((s, q) => s + (q.typeId === 'radiator' ? (plumbSizes.get(q.id)?.outputW ?? 0) : q.typeId === 'towel-rail' ? (q.watts ?? TOWEL_RAIL_W) : 0), 0)
  const plumbHeatCount = plumbPoints.filter(q => q.typeId === 'radiator' || q.typeId === 'towel-rail').length
  const boilerSuggestedKw = suggestCombiKw(plumbHeatW)
  const boilerKeyNow = plumbHeatCount + '|' + boilerSuggestedKw
  const plumbPipesShowing = plumbPipes.filter(q => onActiveSheet(q, project) && onActiveLevel(q, project))
  const plumbPipeLengthM = (q: PlumbPipe) => { let l = 0; for (let i = 1; i < q.points.length; i++) l += Math.hypot(q.points[i].x - q.points[i - 1].x, q.points[i].y - q.points[i - 1].y); return l * project.calibration.mpp }
  useEffect(() => { if (tool !== 'line' || activePhase !== 'Plumbing & Heating') setPipeDraw(false) }, [tool, activePhase])
  useEffect(() => { if (tool !== 'line' || activePhase !== 'Joinery & Fixtures') setKitchenDraw(false) }, [tool, activePhase])

  // the room name follows the plan (a room named or renamed later), and a radiator remembers the width it was sized to; applied once, after which there is nothing left to change
  const plumbFix: { id: string; patch: Partial<PlumbPoint> }[] = []
  if (plumbItem && plumbViewRooms) {
    for (const q of plumbShowing) {
      const i = plumbRoomIdxOf(q), nm = i >= 0 ? roomInfos[i]?.name : undefined
      const patch: Partial<PlumbPoint> = {}
      if (nm && nm !== q.roomName) patch.roomName = nm
      const live = plumbLive.get(q.id)
      if (q.rad && !q.rad.widthMm && live && live.widthMm !== q.rad.autoW) patch.rad = { ...q.rad, autoW: live.widthMm }
      if (Object.keys(patch).length) plumbFix.push({ id: q.id, patch })
    }
  }
  const plumbFixKey = JSON.stringify(plumbFix)
  useEffect(() => {
    if (plumbFix.length) changePlumbPoints(pts => pts.map(q => { const f = plumbFix.find(x => x.id === q.id); return f ? { ...q, ...f.patch } : q }))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plumbFixKey])
  const selectedRoomIdx = roomData && selectedRoomPt ? roomIndexAt(roomData.rooms, selectedRoomPt) : -1
  // a symbol's room follows the rooms on the plan (a room named or renamed later)
  const symbolFix: { id: string; room: string | undefined }[] = []
  if (roomData && roomData.sheetId === viewKey(project)) for (const q of symbolsShowing) { const room = symbolRoomAt(q); if (room !== q.room) symbolFix.push({ id: q.id, room }) }
  const symbolFixKey = JSON.stringify(symbolFix.map(f => [f.id, f.room ?? '']))
  useEffect(() => {
    if (symbolFix.length) changeSymbols(list => list.map(q => { const f = symbolFix.find(x => x.id === q.id); return f ? { ...q, room: f.room } : q }))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolFixKey])

  // a name stays with its room: when a wall moves past the point it was written at, it goes to the room as it is now
  const labelRoomsRef = useRef<{ view: string; rooms: Map<string, DetectedRoom> } | null>(null)
  useEffect(() => {
    if (!roomCore) return
    let kept = labelRoomsRef.current
    if (!kept || kept.view !== roomCore.sheetId) kept = labelRoomsRef.current = { view: roomCore.sheetId, rooms: new Map() }
    const labels = roomLabelsOf(project)
    const every = [...roomCore.found, ...drawnRooms.filter(d => !madeByWalls(d.polygon, roomCore.whole, project.calibration.mpp))]
    const isDrawns = (l: RoomLabel) => !!every[roomIndexAt(every, l)]?.drawnId
    const moved = reanchorLabels(labels, Array.from(kept.rooms.values()), roomCore.found, isDrawns)
    for (const l of moved ?? labels) {
      const r = roomCore.found.find(x => pointInPolygon(l, x.polygon))
      if (isDrawns(l)) kept.rooms.delete(l.id)
      else if (r) kept.rooms.set(l.id, r)
    }
    if (moved) setProject(p => setRoomLabels(p, moved))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCore])

  // a room drawn as a shape, and a room edge, keep to their walls: when a wall they sit on is moved (dragged, nudged, joined, resized, or put back by undo) they move with it
  const followRef = useRef<{ key: string; walls: FollowWall[]; seen: Set<string> } | null>(null)
  useEffect(() => {
    const mpp = project.calibration.mpp
    const key = project.id + '|' + viewKey(project)
    const walls: FollowWall[] = !(mpp > 0) ? [] : wallsOnSheet().map(el => {
      const pts = el.type === 'rect' ? cornersOf(el) : el.points
      const w = wallSpecFor(el)
      const band = w ? wallBand(pts, w.spec, mpp, wallPaintOpts(el, w)) : null
      const half = project.items.find(it => it.elementId === el.id)?.wallBandPx ?? 9
      return { id: el.id, points: pts.map(q => ({ x: q.x, y: q.y })), closed: el.type !== 'line', lo: band ? band.lo : -half, hi: band ? band.hi : half }
    })
    const sigOf = (p: typeof project) => JSON.stringify([roomShapesOf(p), roomEdgesOf(p)])
    const sig = sigOf(project)
    const prev = followRef.current
    const now = { key, walls, seen: new Set([sig]) }
    followRef.current = now
    // another take-off, sheet or level, or outlines that changed some other way (a take-off loaded from the account): nothing to follow
    if (!prev || prev.key !== key || !prev.seen.has(sig) || !(mpp > 0)) return
    // every wall moved by the same amount (the whole building dragged or nudged): the room names go with it
    const all = sameShift(prev.walls, walls)
    if (all) setProject(p => {
      const shapes = roomShapesOf(p)
      return setRoomLabels(p, roomLabelsOf(p).map(l => (shapes.some(s => pointInPolygon(l, s.points)) ? l : { ...l, x: l.x + all.x, y: l.y + all.y })))
    })
    const moved = (p: typeof project) => {
      const shapes = roomShapesOf(p), edges = roomEdgesOf(p)
      if (shapes.length + edges.length === 0) return null
      const res = followWalls(prev.walls, walls, [...shapes.map(s => ({ points: s.points, kind: 'room' as const, rect: s.rect ?? isAxisRect(s.points) })), ...edges.map(e => ({ points: e.points, kind: 'edge' as const }))], 0.12 / mpp)
      if (res.every(r => !r)) return null
      let labels = roomLabelsOf(p)
      shapes.forEach((s, i) => {
        const next = res[i]
        if (next) labels = labels.map(l => { if (!pointInPolygon(l, s.points)) return l; const at = labelAfterEdit(l, next, mpp); return { ...l, x: at.x, y: at.y } })
      })
      let q = setRoomShapes(p, shapes.map((s, i) => (res[i] ? { ...s, points: res[i]! } : s)))
      q = setRoomEdges(q, edges.map((e, i) => (res[shapes.length + i] ? { ...e, points: res[shapes.length + i]! } : e)))
      return setRoomLabels(q, labels)
    }
    if (!moved(project)) return
    setProject(p => { const q = moved(p) ?? p; now.seen.add(sigOf(q)); return q })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.elements, project.roomShapes, project.roomEdges, project.sheets, project.activeSheetId, project.levels, project.activeLevelId, project.id, project.calibration.mpp])

  // a room that has just been closed by a wall or a room edge: ask for its name
  const roomsSig = roomData ? roomData.sheetId + ';' + roomData.rooms.map(r => Math.round(r.areaM2 * 10) + ':' + Math.round(r.labelAt.x) + ',' + Math.round(r.labelAt.y)).join(';') : ''
  useEffect(() => {
    const asked = askNameRef.current
    if (!asked || !roomData) return
    if (asked.view !== roomData.sheetId || Date.now() - asked.at > 5000) { askNameRef.current = null; return }
    const fresh = newUnnamedRooms(asked.rooms, roomData.rooms, roomLabelsOf(project))
    if (fresh.length === 0) return
    askNameRef.current = null
    if (askNames && viewRooms) setNameCard({ x: fresh[0].labelAt.x, y: fresh[0].labelAt.y, auto: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomsSig])
  useEffect(() => { setNameCard(null) }, [activeSheetId, activeLevelId, project.id])

  /** every wall as the rings it fills (joined where walls meet, as they are painted) */
  function wallSolids(els: DrawnElement[]): TakeoffPoint[][][] {
    const mpp = project.calibration.mpp
    const pieces: { id: string; points: TakeoffPoint[]; closed: boolean; flip: boolean; group: string; reachPx?: number }[] = []
    const kinds = new Map<string, NonNullable<ReturnType<typeof wallSpecFor>>>()
    for (const el of els) {
      if (el.phase !== 'External Walls' && el.phase !== 'Internal Walls & Partitions') continue
      let w = wallSpecFor(el)
      if (!w) {
        const half = project.items.find(it => it.elementId === el.id)?.wallBandPx ?? 9   // a wall not drawn at real thickness is a band centred on the line
        w = { spec: { layers: [{ kind: 'solid', mm: 2 * half * mpp * 1000 }], label: '' }, ref: 'centre', flip: false }
      }
      const group = `${el.phase === 'External Walls' ? '2-ext' : '1-int'}|${w.ref}|${JSON.stringify(w.spec.layers)}`
      pieces.push({ id: el.id, points: el.type === 'rect' ? cornersOf(el) : el.points, closed: el.type !== 'line', flip: paintFlip(el, w), group, reachPx: (1.5 * totalMm(w.spec.layers)) / (mpp * 1000) })
      kinds.set(group, w)
    }
    const out: TakeoffPoint[][][] = []
    const runs = chainWalls(pieces, 3)
    const cuts = cornerCuts(runs, kinds, mpp)
    runs.forEach((ch, ci) => {
      const w = kinds.get(ch.group)
      const wd = w ? wallDrawing(ch.points, w.spec, mpp, { ref: w.ref, closed: ch.closed, flip: ch.flip, cuts: cuts[ci] }) : null
      if (wd) out.push(wd.rings)
    })
    return out
  }

  function roomLabelPatch(idx: number, patch: Partial<RoomLabel>) {
    if (!roomData) return
    const room = roomData.rooms[idx]
    if (!room) return
    const labels = roomLabelsOf(project)
    const li = roomLabelIdx[idx]
    setProject(p => setRoomLabels(p, li >= 0 ? labels.map((l, k) => (k === li ? { ...l, ...patch } : l)) : [...labels, { id: uid(), x: room.labelAt.x, y: room.labelAt.y, name: '', ...patch }]))
    setSelectedRoomPt(room.labelAt)
  }
  function roomKindPatch(idx: number, kindId: string) {
    const kind = ROOM_KIND_BY_ID[kindId]
    if (!kind) return
    const cur = roomLabels[roomLabelIdx[idx]]
    const sameKind = roomLabels.filter(l => l.kind === kindId && l !== cur).length
    const oldAuto = cur?.kind ? ROOM_KIND_BY_ID[cur.kind]?.label : ''
    const blank = !cur?.name?.trim() || (!!oldAuto && cur!.name.replace(/ \d+$/, '') === oldAuto)
    roomLabelPatch(idx, { kind: kindId, ...(blank ? { name: sameKind > 0 ? `${kind.label} ${sameKind + 1}` : kind.label } : {}) })
  }
  /** a room that was drawn as a shape is removed (with its name); a room found from walls goes when its walls do */
  function deleteDrawnRoom(idx: number) {
    const drawnId = roomData?.rooms[idx]?.drawnId
    if (!drawnId) return
    // the drawn room goes, with the names of every piece of it (a room cut in two by an edge has two)
    setProject(p => {
      const shape = roomShapesOf(p).find(s => s.id === drawnId)
      const q = setRoomShapes(p, roomShapesOf(p).filter(s => s.id !== drawnId))
      return shape ? setRoomLabels(q, roomLabelsOf(q).filter(l => !pointInPolygon(l, shape.points))) : q
    })
    setSelectedRoomPt(null)
  }
  /** edits a drawn room's outline (moved, a corner dragged, resized); the point its name is anchored at goes with it */
  function editDrawnShape(shapeId: string, points: TakeoffPoint[], delta?: { dx: number; dy: number }) {
    const mpp = project.calibration.mpp
    if (!roomFromPolygon(points, mpp)) return
    setProject(p => {
      const shapes = roomShapesOf(p)
      const old = shapes.find(s => s.id === shapeId)
      if (!old) return p
      const labels = roomLabelsOf(p)
      const q = setRoomShapes(p, shapes.map(s => (s.id === shapeId ? { ...s, points } : s)))
      // every name inside the room goes with it (a room cut in two by an edge has two)
      return setRoomLabels(q, labels.map(l => {
        if (!pointInPolygon(l, old.points)) return l
        const at = labelAfterEdit(l, points, mpp, delta)
        return { ...l, x: at.x, y: at.y }
      }))
    })
  }
  /** drag a drawn room by its middle to move it, or by a corner to reshape it (a rectangle stays a rectangle) */
  function startRoomShapeDrag(e: React.MouseEvent, shapeId: string, mode: { kind: 'move' } | { kind: 'vertex'; index: number }) {
    if (tool !== 'room') return
    e.stopPropagation()
    const shape = roomShapesOf(project).find(s => s.id === shapeId)
    if (!shape) return
    const mpp = project.calibration.mpp
    const box = svgRef.current!.getBoundingClientRect()
    const pan = panOffset, z = zoom
    const toPlan = (ev: { clientX: number; clientY: number }) => ({ x: (ev.clientX - box.left - pan.x) / z, y: (ev.clientY - box.top - pan.y) / z })
    const start = toPlan(e)
    const orig = shape.points.map(p => ({ ...p }))
    const isRect = shape.rect ?? isAxisRect(orig)
    const opposite = mode.kind === 'vertex' ? orig[(mode.index + 2) % orig.length] : null
    // the room (or piece of it) under the pointer is the selected one, and stays selected as the shape moves
    const sel0 = selectedRoomPt && roomData && roomData.rooms[roomIndexAt(roomData.rooms, selectedRoomPt)]?.drawnId === shapeId ? selectedRoomPt : (roomData ? (roomData.rooms[roomIndexAt(roomData.rooms, start)] ?? roomData.rooms.find(r => r.drawnId === shapeId))?.labelAt : undefined) ?? roomFromPolygon(orig, mpp)?.labelAt
    if (sel0) setSelectedRoomPt(sel0)
    const move = (ev: MouseEvent) => {
      const pt = toPlan(ev)
      let points: TakeoffPoint[], delta: { dx: number; dy: number } | undefined
      if (mode.kind === 'move') {
        delta = { dx: pt.x - start.x, dy: pt.y - start.y }
        // a room being moved settles against the walls: the nearest corner to a face pulls it flush, across and up and down
        let fx = 0, fy = 0, bx = Infinity, by = Infinity
        for (const c of moveOutline(orig, delta.dx, delta.dy)) {
          const to = roomSnapPoint(c), cx = to.x - c.x, cy = to.y - c.y
          if (Math.abs(cx) > 0.01 && Math.abs(cx) < bx) { bx = Math.abs(cx); fx = cx }
          if (Math.abs(cy) > 0.01 && Math.abs(cy) < by) { by = Math.abs(cy); fy = cy }
        }
        delta = { dx: delta.dx + fx, dy: delta.dy + fy }
        points = moveOutline(orig, delta.dx, delta.dy)
      }
      else {
        const to = roomSnapPoint(pt)
        points = isRect && opposite ? rectFromCorners(opposite, to) : orig.map((p, i) => (i === mode.index ? to : p))
      }
      editDrawnShape(shapeId, points, delta)
      if (sel0) setSelectedRoomPt(delta ? { x: sel0.x + delta.dx, y: sel0.y + delta.dy } : sel0)
    }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }
  function resizeDrawnRoom(idx: number, widthM: number, depthM: number) {
    const id = roomData?.rooms[idx]?.drawnId
    const mpp = project.calibration.mpp
    if (!id || !(mpp > 0)) return
    const old = roomShapesOf(project).find(s => s.id === id)
    if (old) {
      const next = resizeRectOutline(old.points, widthM / mpp, depthM / mpp)
      editDrawnShape(id, next)
      const r = roomFromPolygon(next, mpp)
      if (r) setSelectedRoomPt(r.labelAt)
    }
  }

  /** the handles and grab areas of the drawn rooms, over the walls: only while the Rooms tool is on */
  function renderRoomEditors() {
    if (tool !== 'room' || !roomData || roomData.sheetId !== viewKey(project)) return null
    return (
      <g>
        {roomEdgesOf(project).map(e => (
          <polyline key={'edge-hit-' + e.id} points={e.points.map(q => q.x + ',' + q.y).join(' ')} fill="none" stroke="rgba(0,0,0,0.001)" strokeWidth={12 / zoom} style={{ cursor: 'pointer' }}
            onMouseDown={ev => { ev.stopPropagation(); setSelectedEdgeId(e.id); setSelectedRoomPt(null) }} onClick={ev => ev.stopPropagation()} />
        ))}
        {roomShapesOf(project).map(sh => (
          <g key={'re-' + sh.id}>
            <polygon points={sh.points.map(q => q.x + ',' + q.y).join(' ')} fill="rgba(0,0,0,0.001)" style={{ cursor: 'move' }} onMouseDown={ev => startRoomShapeDrag(ev, sh.id, { kind: 'move' })} />
            {roomData.rooms[selectedRoomIdx]?.drawnId === sh.id && sh.points.map((q, k) => (
              <circle key={k} cx={q.x} cy={q.y} r={6 / zoom} fill="#fff" stroke="#1565c0" strokeWidth={2 / zoom} style={{ cursor: 'crosshair' }} onMouseDown={ev => startRoomShapeDrag(ev, sh.id, { kind: 'vertex', index: k })} />
            ))}
          </g>
        ))}
      </g>
    )
  }

  function deleteRoomEdge(id: string) {
    setProject(p => setRoomEdges(p, roomEdgesOf(p).filter(e => e.id !== id)))
    setSelectedEdgeId(null)
  }
  /** the rooms drawn under walls that now make the same room: only the drawn outlines go (the names stay, they belong to the rooms the walls make) */
  function deleteCoveredDrawn() {
    const ids = new Set(roomData?.coveredDrawn ?? [])
    if (ids.size === 0) return
    setProject(p => setRoomShapes(p, roomShapesOf(p).filter(s => !ids.has(s.id))))
    showToast('The drawn outline' + (ids.size > 1 ? 's' : '') + ' under the walls removed')
  }
  function startRoomDraw(kind: 'rect' | 'polygon' | 'edge') {
    if (kind !== 'edge') closeRoomRef.current = false
    setRoomDraw(kind === 'edge' ? 'edge' : 'room'); setTool(kind === 'edge' ? 'line' : kind); setDrawPoints([]); setIsDrawing(false); setTyped('')
    showToast(kind === 'edge' ? 'Close a room: click one side of the opening, then the other' : kind === 'rect' ? 'Click two opposite corners of the room (or type its size, like 4.5x3, and press Enter)' : 'Click each corner of the room, double-click to finish')
  }
  function roomRemoveName(idx: number) {
    const li = roomLabelIdx[idx]
    if (li < 0) return
    setProject(p => setRoomLabels(p, roomLabelsOf(p).filter((_, k) => k !== li)))
  }

  /** the rooms shaded on the plan, each with its name and floor area (clickable with the Rooms tool) */
  function renderRooms() {
    if (!roomData || !shadeRooms || roomData.sheetId !== viewKey(project)) return null
    return (
      <g style={{ pointerEvents: 'none' }}>
        {roomEdgesOf(project).map(e => (
          <polyline key={'edge-' + e.id} points={e.points.map(q => q.x + ',' + q.y).join(' ')} fill="none" stroke={e.id === selectedEdgeId ? '#1565c0' : '#7c3aed'} strokeWidth={(e.id === selectedEdgeId ? 3 : 2) / zoom} strokeDasharray={`${8 / zoom} ${4 / zoom}`} strokeLinecap="round" strokeLinejoin="round" />
        ))}
        {roomData.rooms.map((r, i) => {
          const info = roomInfos[i]
          const kind = info.kind ? ROOM_KIND_BY_ID[info.kind] : undefined
          // a drawn room has its own colour (and an outline, painted over the walls); a room the walls make is green, or blue when it is a wet room
          const colour = r.drawnId ? shapeColour(roomShapesOf(project), r.drawnId) : kind?.wet ? '#0ea5e9' : '#22c55e'
          const picked = i === selectedRoomIdx
          return (
            <g key={'rm-' + i}>
              <polygon points={r.polygon.map(q => q.x + ',' + q.y).join(' ')} fill={colour} fillOpacity={r.drawnId ? (picked ? 0.42 : 0.28) : picked ? 0.3 : 0.14} stroke={picked && !r.drawnId ? '#1565c0' : 'none'} strokeWidth={2.5 / zoom} strokeDasharray={picked ? `${6 / zoom} ${3 / zoom}` : undefined} />
            </g>
          )
        })}
      </g>
    )
  }

  /** the length x width written under a room's name (View menu, Room sizes) */
  function roomSizeText(r: DetectedRoom): string {
    return `${fmtDim(r.lengthM).replace(/ (mm|cm|m)$/, '')} × ${fmtDim(r.widthM)}${r.areaM2 < 0.97 * r.lengthM * r.widthM ? ' overall' : ''}`
  }
  /** how big a room's words are written at this zoom, so the name, area and (when shown) its size fit in it */
  function roomWords(r: DetectedRoom, info: { name: string; areaM2: number }) {
    return roomTextFit([info.name, info.areaM2.toFixed(1) + ' m²', ...(viewRoomSize ? [roomSizeText(r)] : [])], r.polygon, zoom)
  }

  /** Each room's name and floor area, sized to the room (painted over the walls and symbols) */
  function renderRoomWords() {
    if (!roomData || !shadeRooms || roomData.sheetId !== viewKey(project)) return null
    return (
      <g style={{ pointerEvents: 'none' }}>
        {roomData.rooms.map((r, i) => {
          const info = roomInfos[i]
          const fit = info ? roomWords(r, info) : null
          if (!info || !fit) return null
          return (
            <text key={'rw-' + i} data-testid="room-name" x={r.labelAt.x} y={r.labelAt.y} textAnchor="middle" fontSize={fit.size / zoom} fontWeight={700} fill={r.drawnId ? '#111827' : '#14532d'} stroke="#fff" strokeWidth={fit.size / 4 / zoom} paintOrder="stroke"
              transform={fit.turned ? `rotate(-90 ${r.labelAt.x} ${r.labelAt.y})` : undefined}>
              <tspan x={r.labelAt.x} dy={(-0.25 * fit.size) / zoom}>{info.name}</tspan>
              <tspan x={r.labelAt.x} dy={(1.17 * fit.size) / zoom} fontSize={(0.9 * fit.size) / zoom} fontWeight={600}>{info.areaM2.toFixed(1)} m²</tspan>
            </text>
          )
        })}
      </g>
    )
  }

  /** The outline of each drawn room, in its colour, over the walls so it is not hidden along them */
  function renderDrawnOutlines() {
    if (!roomData || !shadeRooms || roomData.sheetId !== viewKey(project)) return null
    const shapes = roomShapesOf(project)
    return (
      <g style={{ pointerEvents: 'none' }}>
        {roomData.rooms.map((r, i) => {
          if (!r.drawnId) return null
          const pts = r.polygon.map(q => q.x + ',' + q.y).join(' ')
          const picked = i === selectedRoomIdx
          return (
            <g key={'ro-' + i} data-testid="room-outline">
              <polygon points={pts} fill="none" stroke={shapeColour(shapes, r.drawnId)} strokeWidth={(picked ? 5 : 3) / zoom} strokeLinejoin="round" />
              {picked && <polygon points={pts} fill="none" stroke="#1565c0" strokeWidth={2 / zoom} strokeDasharray={`${6 / zoom} ${3 / zoom}`} />}
            </g>
          )
        })}
      </g>
    )
  }

  /** with the Select or Rooms tool, a room's name on the plan can be clicked to name it */
  function renderRoomNameHits() {
    if (!roomData || !shadeRooms || roomData.sheetId !== viewKey(project) || (tool !== 'select' && tool !== 'room')) return null
    return (
      <g data-print-hide="1">
        {roomData.rooms.map((r, i) => {
          const fit = roomInfos[i] ? roomWords(r, roomInfos[i]) : null
          if (!fit) return null
          const w = (fit.widthPx + 10) / zoom, top = (1.3 * fit.size + 3) / zoom
          return (
            <rect key={'rn-' + i} data-testid="room-name-hit" x={r.labelAt.x - w / 2} y={r.labelAt.y - top} width={w} height={top + (fit.heightPx - 1.3 * fit.size + 4) / zoom} rx={4 / zoom} fill="rgba(0,0,0,0.001)" style={{ cursor: 'pointer' }}
              transform={fit.turned ? `rotate(-90 ${r.labelAt.x} ${r.labelAt.y})` : undefined}
              onMouseDown={ev => { ev.stopPropagation() }}
              onClick={ev => { ev.stopPropagation(); setNameCard({ x: r.labelAt.x, y: r.labelAt.y, auto: false }); if (tool === 'room') setSelectedRoomPt(r.labelAt) }}>
              <title>Click to name this room</title>
            </rect>
          )
        })}
      </g>
    )
  }

  /** A measurement as text in the unit chosen in the View menu: 10600 mm, 1060 cm or 10.60 m. */
  const fmtDim = (m: number): string => (viewDimUnit === 'mm' ? Math.round(m * 1000) + ' mm' : viewDimUnit === 'cm' ? Math.round(m * 1000) / 10 + ' cm' : m.toFixed(2) + ' m')
  /** which measurement is which, to keep how it was pulled out or slid (the corners to about 10 cm, so a small nudge of a wall keeps it) */
  const dimKey = (kind: 'o' | 'i', a: TakeoffPoint, b: TakeoffPoint): string => {
    const r = (v: number) => Math.round(v / 4) * 4
    return (activeLevelId ?? '') + '|' + kind + '|' + r(a.x) + ',' + r(a.y) + '>' + r(b.x) + ',' + r(b.y)
  }
  /** Drag a measurement: pulled in or out across its side (how far from the wall) and slid along it. Double-click puts it back. */
  function startDimDrag(e: React.MouseEvent, key: string, n: TakeoffPoint, u: TakeoffPoint, o0: number, s0: number, half: number) {
    if (tool !== 'select') return
    e.stopPropagation()
    e.preventDefault()
    const rect = svgRef.current!.getBoundingClientRect()
    const pan = panOffset, z = zoom
    const at = (ev: { clientX: number; clientY: number }) => ({ x: (ev.clientX - rect.left - pan.x) / z, y: (ev.clientY - rect.top - pan.y) / z })
    const p0 = at(e)
    const move = (ev: MouseEvent) => {
      const p = at(ev)
      const dx = p.x - p0.x, dy = p.y - p0.y
      const o = o0 + dx * n.x + dy * n.y
      const s = Math.max(-half, Math.min(half, s0 + dx * u.x + dy * u.y))
      setProject(pr => ({ ...pr, dimAdjust: { ...(pr.dimAdjust ?? {}), [key]: { o, s } } }))
    }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); hasPannedRef.current = true }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }
  function resetDim(key: string) {
    setProject(pr => { if (!pr.dimAdjust?.[key]) return pr; const rest = { ...pr.dimAdjust }; delete rest[key]; return { ...pr, dimAdjust: Object.keys(rest).length ? rest : undefined } })
  }

  /** Measurements written on the plan (View menu): each outside straight side of the building from outer corner to outer corner, each side of each room between the wall faces inside it, and each room's length x width, in mm, cm or m.
   *  Each can be dragged in Select mode (pulled in or out, slid along its side) and a double-click puts it back. Nothing is priced. */
  function renderDimensions() {
    const mpp = project.calibration.mpp
    if (!(mpp > 0) || !(viewDimOut || viewDimIn || viewRoomSize)) return null
    const parts: React.ReactNode[] = []
    const halo = { stroke: '#fff', strokeWidth: 3 / zoom, paintOrder: 'stroke' as const }
    const live = tool === 'select'
    // a measurement: a thin line alongside a side, set off along the unit normal (nx, ny) (16 or 11 screen pixels to start, or where it was pulled to), with its length written on it
    const dim = (kind: 'o' | 'i', id: string, a: TakeoffPoint, b: TakeoffPoint, nx: number, ny: number, defOff: number, colour: string) => {
      const l0 = Math.hypot(b.x - a.x, b.y - a.y)
      const len = l0 * mpp
      if (len < 0.25) return
      const key = dimKey(kind, a, b)
      const adj = project.dimAdjust?.[key]
      const off = adj?.o ?? defOff, shift = adj?.s ?? 0
      const ux = (b.x - a.x) / l0, uy = (b.y - a.y) / l0
      const A = { x: a.x + nx * off, y: a.y + ny * off }, B = { x: b.x + nx * off, y: b.y + ny * off }
      let ang = (Math.atan2(B.y - A.y, B.x - A.x) * 180) / Math.PI
      if (ang > 90 || ang < -90) ang += 180   // the text always reads left to right
      const tx = nx * 4 / zoom, ty = ny * 4 / zoom
      const mx = (A.x + B.x) / 2 + ux * shift, my = (A.y + B.y) / 2 + uy * shift
      const pe = live ? 'stroke' as const : 'none' as const
      parts.push(
        <g key={'dm-' + kind + '-' + id} style={{ cursor: live ? 'move' : undefined, pointerEvents: live ? undefined : 'none' }}
          onMouseDown={ev => startDimDrag(ev, key, { x: nx, y: ny }, { x: ux, y: uy }, off, shift, l0 / 2)}
          onDoubleClick={ev => { if (live) { ev.stopPropagation(); resetDim(key) } }}
          onClick={ev => { if (live) ev.stopPropagation() }}>
          <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke="transparent" strokeWidth={14 / zoom} style={{ pointerEvents: pe }} />
          <line x1={a.x} y1={a.y} x2={A.x} y2={A.y} stroke={colour} strokeWidth={0.6 / zoom} strokeDasharray={`${3 / zoom} ${3 / zoom}`} opacity={Math.abs(off) > 20 / zoom ? 0.7 : 0} />
          <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={colour} strokeWidth={1 / zoom} />
          <line x1={A.x - tx} y1={A.y - ty} x2={A.x + tx} y2={A.y + ty} stroke={colour} strokeWidth={1 / zoom} />
          <line x1={B.x - tx} y1={B.y - ty} x2={B.x + tx} y2={B.y + ty} stroke={colour} strokeWidth={1 / zoom} />
          <text transform={`translate(${mx},${my}) rotate(${ang})`} y={-3 / zoom} textAnchor="middle" fontSize={11 / zoom} fontFamily="monospace" fontWeight={700} fill={colour} {...halo} style={{ pointerEvents: live ? 'auto' : 'none' }}>{fmtDim(len)}</text>
        </g>,
      )
    }
    if (viewDimOut) {
      // measured on the OUTSIDE face, from outer corner to outer corner: the walls are joined up as they are painted (so a wall that stops short of, or runs past, its neighbour is still measured to the corner), and a straight
      // stretch built from several walls is one measurement
      const pieces: { id: string; points: TakeoffPoint[]; closed: boolean; flip: boolean; group: string; reachPx?: number }[] = []
      const kinds = new Map<string, NonNullable<ReturnType<typeof wallSpecFor>>>()
      for (const el of wallsOnSheet()) {
        if (el.phase !== 'External Walls') continue
        const w = wallSpecFor(el)
        if (!w) continue
        const group = `2-ext|${w.ref}|${JSON.stringify(w.spec.layers)}`
        pieces.push({ id: el.id, points: el.type === 'rect' ? cornersOf(el) : el.points, closed: el.type !== 'line', flip: paintFlip(el, w), group, reachPx: (1.5 * totalMm(w.spec.layers)) / (mpp * 1000) })
        kinds.set(group, w)
      }
      const runs = chainWalls(pieces, 3)
      const cuts = cornerCuts(runs, kinds, mpp)
      runs.forEach((ch, ci) => {
        const w = kinds.get(ch.group)
        const band = w ? wallBand(ch.points, w.spec, mpp, { ref: w.ref, closed: ch.closed, flip: ch.flip }) : null
        if (!w || !band) return
        let pts = ch.points
        if (!ch.closed) { pts = pts.slice(); const c = cuts[ci]; if (c?.start) pts[0] = c.start.P; if (c?.end) pts[pts.length - 1] = c.end.P }
        mergeCollinearSides(pts, ch.closed).forEach(([a, b], k) => {
          const l = Math.hypot(b.x - a.x, b.y - a.y)
          if (!(l > 0)) return
          const rx = -(b.y - a.y) / l, ry = (b.x - a.x) / l   // the right-hand normal; the inside of the building is on this side when band.inside is 1
          dim('o', ci + '-' + k, a, b, -rx * band.inside, -ry * band.inside, 16 / zoom, '#1565c0')
        })
      })
    }
    if (roomData && roomData.sheetId === viewKey(project)) {
      roomData.rooms.forEach((r, i) => {
        const poly = r.polygon, n = poly.length
        if (viewDimIn) {
          const sgn = signedArea(poly) > 0 ? 1 : -1   // drawn clockwise on screen: the inside is on the right of travel
          for (let k = 0; k < n; k++) {
            const a = poly[k], b = poly[(k + 1) % n]
            const l = Math.hypot(b.x - a.x, b.y - a.y)
            if (!(l > 0)) continue
            dim('i', i + '-' + k, a, b, (-(b.y - a.y) / l) * sgn, ((b.x - a.x) / l) * sgn, 11 / zoom, '#15803d')
          }
        }
        const words = viewRoomSize && roomInfos[i] ? roomWords(r, roomInfos[i]) : null
        if (words) {
          parts.push(
            <text key={'rs-' + i} x={r.labelAt.x} y={r.labelAt.y + (2.2 * words.size) / zoom} textAnchor="middle" fontSize={(0.85 * words.size) / zoom} fontFamily="monospace" fontWeight={700} fill="#14532d" stroke="#fff" strokeWidth={words.size / 4 / zoom} paintOrder="stroke" style={{ pointerEvents: 'none' }}
              transform={words.turned ? `rotate(-90 ${r.labelAt.x} ${r.labelAt.y})` : undefined}>
              {roomSizeText(r)}
            </text>,
          )
        }
      })
    }
    return <g>{parts}</g>
  }

  function renderRoomsPanel() {
    return (
      <RoomsPanel
        rooms={roomInfos}
        labels={roomLabelIdx.map(i => (i >= 0 ? roomLabels[i] : undefined))}
        selectedIdx={selectedRoomIdx}
        onSelect={i => setSelectedRoomPt(i >= 0 && roomData ? roomData.rooms[i].labelAt : null)}
        onUpdate={roomLabelPatch}
        onKind={roomKindPatch}
        onRemoveName={roomRemoveName}
        onDraw={startRoomDraw}
        isDrawn={i => !!roomData?.rooms[i]?.drawnId}
        colourOf={i => { const r = roomData?.rooms[i]; return r?.drawnId ? shapeColour(roomShapesOf(project), r.drawnId) : roomInfos[i]?.kind && ROOM_KIND_BY_ID[roomInfos[i].kind!]?.wet ? '#0ea5e9' : '#22c55e' }}
        onColour={(i, colour) => { const id = roomData?.rooms[i]?.drawnId; if (id) setProject(p => setRoomShapes(p, roomShapesOf(p).map(s => (s.id === id ? { ...s, colour } : s)))) }}
        onDeleteDrawn={deleteDrawnRoom}
        onWallView={i => openWallView({ roomIdx: i, symbolId: null, openingId: null, elementId: null })}
        on3d={i => openRoom3d({ roomIdx: i, symbolId: null })}
        coveredDrawn={roomData?.coveredDrawn.length ?? 0}
        onDeleteCovered={deleteCoveredDrawn}
        drawnSize={(() => {
          const mpp = project.calibration.mpp
          const id = roomData?.rooms[selectedRoomIdx]?.drawnId
          const sh = id ? roomShapesOf(project).find(s => s.id === id) : undefined
          if (!sh || !(mpp > 0) || !(sh.rect ?? isAxisRect(sh.points))) return null
          const xs = sh.points.map(q => q.x), ys = sh.points.map(q => q.y)
          return { widthM: +((Math.max(...xs) - Math.min(...xs)) * mpp).toFixed(3), depthM: +((Math.max(...ys) - Math.min(...ys)) * mpp).toFixed(3) }
        })()}
        onResizeDrawn={resizeDrawnRoom}
        edges={roomEdgesOf(project).map(e => ({ id: e.id, lengthM: e.points.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - e.points[i].x, q.y - e.points[i].y), 0) * project.calibration.mpp }))}
        selectedEdgeId={selectedEdgeId}
        onSelectEdge={setSelectedEdgeId}
        onDeleteEdge={deleteRoomEdge}
        hasWalls={!!roomData?.hasWalls}
        wallsButNoRooms={!!roomData?.hasWalls && roomInfos.length === 0}
        cellMm={roomData?.cellMm ?? 10}
      />
    )
  }

  function newWdItem(): TakeoffItem {
    const sub = boSubPhases.find(sp => sp.canonical_id === 'wd-schedule')
    return { id: WD_ITEM_ID, name: 'Windows and doors', phase: 'Windows & Doors', qty: 1, unit: 'item', wdSummary: true, placedOpenings: [], ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }) }
  }
  /** the Windows or the Doors calculator's own item: made the first time its card is opened or saved */
  function newWdScopeItem(scope: 'windows' | 'doors'): TakeoffItem {
    const sub = boSubPhases.find(sp => sp.canonical_id === (scope === 'windows' ? 'wd-windows' : 'wd-doors'))
    return { id: scope === 'windows' ? WD_WINDOWS_ID : WD_DOORS_ID, name: scope === 'windows' ? 'Windows' : 'Doors', phase: 'Windows & Doors', qty: 1, unit: 'item', wdScopeSummary: scope, ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }) }
  }
  /** The items with a Windows and a Doors item added for any estimated openings on the plan that have none yet (none are added when the older combined calculator has priced them) */
  function withWdScopes(items: TakeoffItem[], placed: PlacedOpening[]): TakeoffItem[] {
    if (items.find(i => i.wdSummary)?.assemblyResult) return items
    const need = (['windows', 'doors'] as const).filter(scope => !items.some(i => i.wdScopeSummary === scope) && placed.some(o => o.kind !== STRUCTURAL_KIND && !o.notEstimated && kindInScope((((o.kind as string) === 'win-side-panel' ? 'door-side-panel' : o.kind) as OpeningKind), scope)))
    return need.length ? [...items, ...need.map(newWdScopeItem)] : items
  }
  /** does the wall an opening is drawn on have a calculator that already prices a lintel over each opening? (then the doors and windows calculator must not price one too) */
  function wallPricesLintel(wallId: string): boolean {
    const wi = project.items.find(i => i.elementId === wallId)
    const e = wi ? resolveBuiltAssembly(wi) : undefined
    const c = e ? Object.keys(BUILT_ASSEMBLY_CANON_IDS).find(k => BUILT_ASSEMBLY_CANON_IDS[k] === e) : undefined
    return !!c && WALL_LINTEL_CALCS.has(c)
  }
  /** the doors and windows on the plan as their calculators are fed them */
  function wdPlanList(): PlanOpening[] {
    return livePlacedWd.filter(o => !o.notEstimated).map(o => ({ id: o.id, ref: o.ref, location: o.location, kind: o.kind, widthMm: o.widthMm, heightMm: o.heightMm, swing: o.swing, wallPricesLintel: wallPricesLintel(o.wallId), ...windowFeed(o) }))
  }
  /** what was on the plan, to say later that it has changed since it was priced */
  function wdPlanKey(plan: PlanOpening[]): string { return plan.map(planOpeningSig).join(';') + '#' + plan.map(o => o.id).join(',') }
  function changeWdScopeItem(scope: 'windows' | 'doors', fn: (it: TakeoffItem) => TakeoffItem) {
    setProject(p => {
      const items = p.items.some(it => it.wdScopeSummary === scope) ? p.items : [...p.items, newWdScopeItem(scope)]
      return { ...p, items: items.map(it => it.wdScopeSummary === scope ? fn(it) : it) }
    })
  }
  function changeWdItem(fn: (it: TakeoffItem) => TakeoffItem) {
    setProject(p => {
      const items = p.items.some(it => it.wdSummary) ? p.items : [...p.items, newWdItem()]
      return { ...p, items: items.map(it => it.wdSummary ? fn(it) : it) }
    })
  }
  function newStructItem(): TakeoffItem {
    const sub = boSubPhases.find(sp => sp.canonical_id === 'sf-openings-calc')
    return { id: STRUCT_ITEM_ID, name: 'Structural openings', phase: 'Structural Frame', qty: 1, unit: 'item', structSummary: true, ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }) }
  }
  /** the Structural Openings calculator's own item: made the first time a structural opening is placed or its card is opened or saved */
  function changeStructItem(fn: (it: TakeoffItem) => TakeoffItem) {
    setProject(p => {
      const items = p.items.some(it => it.structSummary) ? p.items : [...p.items, newStructItem()]
      return { ...p, items: items.map(it => it.structSummary ? fn(it) : it) }
    })
  }
  /** the structural openings on the plan as the calculator is fed them: each with the thickness of the wall it is in (read from how that wall is built, 215mm when it is not drawn at a real thickness) and the steel chosen for it */
  function structPlanList(): PlanStructural[] {
    const mpp = project.calibration.mpp
    return livePlacedStruct.filter(o => !o.notEstimated).map(o => {
      const el = project.elements.find(e => e.id === o.wallId)
      const g = el ? wallGeometry(el) : null
      const thick = el && g && mpp > 0 && wallSpecFor(el) ? Math.max(50, Math.round((g.band.hi - g.band.lo) * mpp * 1000 / 5) * 5) : 215
      return { id: o.id, ref: o.ref, location: o.location, widthMm: o.widthMm, heightMm: o.heightMm, thicknessMm: thick, struct: o.struct }
    })
  }
  function changePlaced(fn: (list: PlacedOpening[]) => PlacedOpening[]) {
    setProject(p => {
      const base = p.items.some(it => it.wdSummary) ? p.items : [...p.items, newWdItem()]
      let placed: PlacedOpening[] = []
      const items = base.map(it => {
        if (!it.wdSummary) return it
        placed = fn(it.placedOpenings ?? [])
        return { ...it, placedOpenings: placed }
      })
      // an opening whose wall is gone takes nothing off, and the walls it is on take it off their area
      const onWalls = placed.filter(o => p.elements.some(e => e.id === o.wallId))
      return { ...p, items: withWdScopes(withDrawnOpenings(items, onWalls), onWalls) }
    })
  }
  function pickOpeningKind(k: OpeningKind) {
    const info = WD_KIND_BY_ID[k]
    setOpeningKind(k)
    setOpeningNext(n => ({ ...n, widthMm: info.stdW, heightMm: info.stdH }))
  }

  /** a drawn wall's line (a rectangle or polygon wall is a closed outline) and its two faces: where an opening is cut and drawn */
  function wallGeometry(el: DrawnElement): { path: TakeoffPoint[]; closed: boolean; band: WallBand } | null {
    if (el.phase !== 'External Walls' && el.phase !== 'Internal Walls & Partitions') return null
    const mpp = project.calibration.mpp
    if (!(mpp > 0)) return null
    const closed = el.type !== 'line'
    const path = el.type === 'rect' ? cornersOf(el) : el.points
    if (path.length < 2) return null
    const ws = wallSpecFor(el)
    let band: WallBand | null = ws ? wallBand(path, ws.spec, mpp, wallPaintOpts(el, ws)) : null
    if (!band) {
      const half = project.items.find(it => it.elementId === el.id)?.wallBandPx ?? 9   // a wall not drawn at real thickness is a band centred on the line
      band = { lo: -half, hi: half, inside: closed && signedArea(path) < 0 ? -1 : 1 }
    }
    return { path, closed, band }
  }

  /** the wall (on the showing sheet) nearest a point, if the point is on it or close beside it */
  function nearestWall(pt: TakeoffPoint) {
    let best: { el: DrawnElement; g: NonNullable<ReturnType<typeof wallGeometry>>; dist: number; score: number; off: number } | null = null
    for (const el of elementsOnActiveSheet(project)) {
      if (hiddenPhases.has(el.phase)) continue
      const g = wallGeometry(el)
      if (!g) continue
      const loc = locateOnPath(g.path, g.closed, pt)
      if (!loc) continue
      const across = (pt.x - loc.x) * -loc.ty + (pt.y - loc.y) * loc.tx   // which side of the line, and how far, the point is
      const score = across < g.band.lo ? g.band.lo - across : across > g.band.hi ? across - g.band.hi : 0
      if (!best || score < best.score || (score === best.score && loc.off < best.off)) best = { el, g, dist: loc.dist, score, off: loc.off }
    }
    return best && best.score <= 24 / zoom ? best : null
  }

  /** a door side panel snaps flush against an outside door it comes near on the same wall (and an outside door against a side panel): the panel's edge meets the door's edge, either side. Returns the centre to use. */
  function snapBesideDoor(g: { path: TakeoffPoint[]; closed: boolean }, wallId: string, kind: PlacedKind, widthMm: number, distPx: number, exclude: string[] = []): number {
    const r = snapBesideNeighbour(g.path, g.closed, allPlaced.filter(q => q.wallId === wallId && !exclude.includes(q.id)).map(q => ({ distPx: q.distPx, widthMm: q.widthMm, kind: q.kind })), kind, widthMm, distPx, project.calibration.mpp, (coarse ? 40 : 26) / zoom)
    return r ?? distPx
  }

  function placeOpening(pt: TakeoffPoint) {
    const mpp = project.calibration.mpp
    if (!(mpp > 0)) { showToast('Set the scale of the plan first, so the openings are the right size'); return }
    const hit = nearestWall(pt)
    if (!hit) { showToast('Click on a wall to put the opening in it (draw the walls first in External Walls or Internal Walls & Partitions)'); return }
    const half = openingNext.widthMm / (mpp * 1000) / 2
    const id = uid()
    const ref = nextOpeningRef(allPlaced, openingKind)
    const distPx = snapBesideDoor(hit.g, hit.el.id, openingKind, openingNext.widthMm, clampDist(hit.g.path, hit.g.closed, hit.dist, half))
    // a window or door takes the style, material, colour and bars picked in the style picker (a style that is not this kind's, or none picked yet, is the kind's usual one in its plain colour)
    const win = isStyledKind(openingKind) ? cleanOpeningChoice(openingKind, openingNext) : null
    changePlaced(list => [...list, { id, wallId: hit.el.id, distPx, kind: openingKind, widthMm: openingNext.widthMm, heightMm: openingNext.heightMm, swing: openingNext.swing, ref, ...(win ? { style: win.style, material: win.material, colour: win.colour, bars: win.bars } : {}), ...(activeSheetId ? { sheetId: activeSheetId } : {}) }])
    setSelectedOpeningId(id)
  }

  /** puts a structural opening in the wall clicked: the wall is cut and drawn with its steel beam and posts, and its area reduced like a window or door; the steel and connections are chosen in the panel and the Structural Openings calculator */
  function placeStructuralOpening(pt: TakeoffPoint) {
    const mpp = project.calibration.mpp
    if (!(mpp > 0)) { showToast('Set the scale of the plan first, so the openings are the right size'); return }
    const hit = nearestWall(pt)
    if (!hit) { showToast('Click on a wall to put the structural opening in it (draw the walls first in External Walls or Internal Walls & Partitions)'); return }
    const half = structNext.widthMm / (mpp * 1000) / 2
    const id = uid()
    const ref = nextOpeningRef(allPlaced, STRUCTURAL_KIND)
    const distPx = clampDist(hit.g.path, hit.g.closed, hit.dist, half)
    changePlaced(list => [...list, { id, wallId: hit.el.id, distPx, kind: STRUCTURAL_KIND, widthMm: structNext.widthMm, heightMm: structNext.heightMm, swing: 'in-left', ref, ...(activeSheetId ? { sheetId: activeSheetId } : {}) }])
    changeStructItem(x => x)
    setSelectedOpeningId(id)
  }

  function deleteOpening(id: string) {
    changePlaced(list => list.filter(o => o.id !== id))
    setSelectedOpeningId(null)
  }

  /** moves an opening to a distance (mm to its centre) along its own wall */
  function moveOpeningAlong(id: string, mm: number) {
    const o = allPlaced.find(q => q.id === id)
    const el = o && project.elements.find(e => e.id === o.wallId)
    const g = el && wallGeometry(el)
    if (!o || !g) return
    const mpp = project.calibration.mpp
    // an outside door takes the side panels standing against it along with it
    changePlaced(list => moveWithPanels(list, id, o.wallId, g.path, g.closed, mm / (mpp * 1000), mpp))
  }

  /** puts an opening in the middle of its side of the wall (the straight length it is on) */
  function centreOpening(id: string) {
    const o = allPlaced.find(q => q.id === id)
    const el = o && project.elements.find(e => e.id === o.wallId)
    const g = el && wallGeometry(el)
    if (!o || !g) return
    changePlaced(list => moveWithPanels(list, id, o.wallId, g.path, g.closed, segmentMiddle(g.path, g.closed, o.distPx), project.calibration.mpp))
    showToast('Centred on its side of the wall')
  }
  /** turns an opening over to face the other side of the wall: a door swings the other way (the hinge stays at the same end), a bay projects the other way, a bi-fold folds the other way */
  function flipOpening(id: string) {
    changePlaced(list => list.map(q => (q.id !== id ? q : hasSwing(q.kind) ? { ...q, swing: flippedSwing(q.swing) } : { ...q, flipped: !q.flipped })))
  }

  /** drag one end of the picked opening along its wall to make it wider or narrower: the other end stays put, the width follows the pointer (rounded to 10mm, snapping to a standard door width) and the panel's Width box follows it */
  function startOpeningResize(e: React.MouseEvent, o: PlacedOpening, edge: 'start' | 'end') {
    e.stopPropagation(); e.preventDefault()
    setSelectedOpeningId(o.id)
    setPanelMode('properties')
    setEditingItem((o.kind === STRUCTURAL_KIND ? structItem : wdItem) ?? null)
    const rect = svgRef.current!.getBoundingClientRect()
    const pan = panOffset, z = zoom
    const mpp = project.calibration.mpp
    const wall = project.elements.find(el => el.id === o.wallId)
    const g = wall ? wallGeometry(wall) : null
    if (!g || !(mpp > 0)) return
    const snapTo = o.kind === STRUCTURAL_KIND ? [] : standardSizesFor(o.kind).map(s => s.widthMm)
    const move = (ev: MouseEvent) => {
      const pt = { x: (ev.clientX - rect.left - pan.x) / z, y: (ev.clientY - rect.top - pan.y) / z }
      changePlaced(list => list.map(q => {
        if (q.id !== o.id) return q
        const r = resizeOpeningEdge(g.path, g.closed, q, mpp, edge, pt, { snapTo })
        return r ? { ...q, distPx: r.distPx, widthMm: r.widthMm } : q
      }))
    }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  function startOpeningDrag(e: React.MouseEvent, o: PlacedOpening) {
    if (tool !== 'select') return
    e.stopPropagation()
    setSelectedOpeningId(o.id)
    setSelectedId(null); setEditingElement(null)
    setPanelMode('properties')
    setEditingItem((o.kind === STRUCTURAL_KIND ? structItem : wdItem) ?? null)
    const rect = svgRef.current!.getBoundingClientRect()
    const pan = panOffset, z = zoom
    const mpp = project.calibration.mpp
    const move = (ev: MouseEvent) => {
      const pt = { x: (ev.clientX - rect.left - pan.x) / z, y: (ev.clientY - rect.top - pan.y) / z }
      const hit = nearestWall(pt)
      if (!hit) return
      // a door carries the side panels standing against it: they are not snapped to (they move with it), and they keep their place beside it
      const carried = panelsAttachedTo(allPlaced, o.id, mpp).map(p => p.id)
      const plain = clampDist(hit.g.path, hit.g.closed, hit.dist, o.widthMm / (mpp * 1000) / 2)
      const distPx = carried.length > 0 ? plain : snapBesideDoor(hit.g, hit.el.id, o.kind, o.widthMm, plain, [o.id])   // a door that already has its panel does not snap to another
      changePlaced(list => moveWithPanels(list, o.id, hit.el.id, hit.g.path, hit.g.closed, distPx, mpp))
    }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  /** the openings drawn on the walls: the wall is cut (a white gap), the jambs, a window's glass, a door's leaf and swing arc, bi-fold panels; with the ghost of the next one under the pointer while placing */
  /** A structural opening drawn on a wall (the Structural Openings calculator's line): painted over the walls as an OPENING, like a door or window: a gap through the wall at its thickness with its jambs, the steel beam dashed across it, a square for each steel post, and a label with its width and beam. The wall thickness, beams and posts come from the calculator once it is saved; before that it is a 215mm wall with one beam. */
  function renderStructuralOpenings() {
    const mpp = project.calibration.mpp
    if (!(mpp > 0) || hiddenPhases.has('Structural Frame')) return null
    const sw = (n: number) => n / zoom
    const STEEL = '#1d4ed8'
    const nodes: React.ReactNode[] = []
    for (const el of elementsOnActiveSheet(project)) {
      if (el.phase !== 'Structural Frame' || el.type !== 'line' || el.points.length < 2) continue
      const it = project.items.find(i => i.elementId === el.id)
      const canon = it && !it.notEstimated ? boSubPhases.find(b => b.id === it.taskSubphaseId)?.canonical_id : undefined
      if (!it || (canon !== 'sf-openings-calc' && canon !== 'sf-steel-calc')) continue
      if (canon === 'sf-steel-calc') {
        // a steel beam on the plan: a dashed blue line with a short bearing mark at each end and a label with its section and length (the first member of the calculator, which follows the line)
        const m0 = ((((it.assemblyCalcState?.values ?? {}) as Record<string, Record<string, unknown>>).AssemblySteelworkDemo?.members ?? []) as Record<string, unknown>[])[0]
        const lenM = polylineLength(el.points, mpp)
        const sel = selectedId === el.id
        const a = el.points[0], b = el.points[el.points.length - 1]
        const dx = b.x - a.x, dy = b.y - a.y, dl = Math.hypot(dx, dy) || 1
        const nx = -dy / dl, ny = dx / dl, tick = sw(7)
        const centre = el.points.map(p => `${p.x},${p.y}`).join(' ')
        const mid = centroid(el.points)
        const ref = typeof m0?.ref === 'string' && m0.ref ? m0.ref : 'Beam'
        const sec = typeof m0?.section === 'string' ? m0.section : ''
        const text = `${ref} · ${lenM.toFixed(2)}m${sec ? ' · ' + sec : ''}`
        nodes.push(
          <g key={'sb-' + el.id} data-testid="steel-beam">
            <polyline points={centre} fill="none" stroke="#ffffff" strokeWidth={sw(6)} strokeLinecap="butt" />
            <polyline points={centre} fill="none" stroke={sel ? SEL_COLOUR : STEEL} strokeWidth={sw(3.2)} strokeDasharray={`${sw(9)} ${sw(4)}`} strokeLinecap="butt" />
            {[a, b].map((p, i) => <line key={i} x1={p.x - nx * tick} y1={p.y - ny * tick} x2={p.x + nx * tick} y2={p.y + ny * tick} stroke={sel ? SEL_COLOUR : STEEL} strokeWidth={sw(2.4)} />)}
            <text className="to-lbl" x={mid.x} y={mid.y - sw(10)} textAnchor="middle" fontSize={sw(10)} fontWeight={700} fill={STEEL} stroke="#fff" strokeWidth={sw(3)} paintOrder="stroke" fontFamily="monospace">{text}</text>
          </g>,
        )
        continue
      }
      const values = (it.assemblyCalcState?.values ?? {}) as Record<string, Record<string, unknown>>
      const first = ((values.AssemblyStructuralOpeningsDemo?.openings ?? []) as Record<string, unknown>[])[0]
      const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
      const thickMm = num(first?.thicknessMm, 215)
      const beams = Math.round(num(first?.beams, 1)), posts = Math.round(num(first?.posts, 0))
      const lenM = polylineLength(el.points, mpp)
      // at least about 11 screen pixels wide, so a thin wall on a small-scale plan still reads as an opening
      const wd = wallDrawing(el.points, { layers: [{ kind: 'solid', mm: Math.max(thickMm, (11 / zoom) * mpp * 1000) }], label: '' }, mpp, { ref: 'centre', closed: false })
      if (!wd) continue
      const sel = selectedId === el.id
      const centre = el.points.map(p => `${p.x},${p.y}`).join(' ')
      const a = el.points[0], b = el.points[el.points.length - 1]
      const at = (f: number) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f })
      const midRole = first?.postRole === 'mid'
      const fracs: number[] = posts <= 0 ? [] : midRole ? Array.from({ length: posts }, (_, i) => (i + 1) / (posts + 1)) : posts === 1 ? [0] : Array.from({ length: posts }, (_, i) => i / (posts - 1))
      const postPx = Math.max(152 / (mpp * 1000), 7 / zoom)
      const bays = midRole && posts > 0 ? posts + 1 : 1
      const section = beams > 0 ? (typeof first?.section === 'string' && first.section !== 'auto' ? first.section : structuralBeamFor(lenM / bays, ((first?.loadAbove as 'light' | 'floor' | 'heavy') ?? 'floor')).section.label) : ''
      const ref = typeof first?.ref === 'string' && first.ref ? first.ref : 'Opening'
      const mid = centroid(el.points)
      const text = `${ref} · ${lenM.toFixed(2)}m${section ? ' · ' + section : ''}${posts > 0 ? ` · ${posts} post${posts === 1 ? '' : 's'}` : ''}`
      nodes.push(
        <g key={'so-' + el.id} data-testid="struct-opening">
          {wd.strips.map((st, i) => <path key={i} d={st.d} fillRule="evenodd" fill="#ffffff" stroke={sel ? SEL_COLOUR : '#111827'} strokeWidth={sw(1.6)} strokeLinejoin="miter" />)}
          {beams > 0 && <polyline points={centre} fill="none" stroke={STEEL} strokeWidth={sw(beams > 1 ? 4 : 2.6)} strokeDasharray={`${sw(8)} ${sw(4)}`} strokeLinecap="butt" />}
          {fracs.map((f, i) => { const p = at(f); return <rect key={i} x={p.x - postPx / 2} y={p.y - postPx / 2} width={postPx} height={postPx} fill={STEEL} stroke="#ffffff" strokeWidth={sw(1)} /> })}
          {sel && wd.strips.map((st, i) => <path key={'s' + i} d={st.d} fillRule="evenodd" fill="none" stroke={SEL_COLOUR} strokeWidth={sw(2.5)} strokeDasharray={`${sw(6)} ${sw(3)}`} />)}
          <text className="to-lbl" x={mid.x} y={mid.y - sw(10)} textAnchor="middle" fontSize={sw(10)} fontWeight={700} fill={STEEL} stroke="#fff" strokeWidth={sw(3)} paintOrder="stroke" fontFamily="monospace">{text}</text>
        </g>,
      )
    }
    return nodes.length > 0 ? <g style={{ pointerEvents: 'none' }}>{nodes}</g> : null
  }

  function renderOpenings() {
    const mpp = project.calibration.mpp
    if (!(mpp > 0)) return null
    const wdHidden = hiddenPhases.has('Windows & Doors'), structHidden = hiddenPhases.has('Structural Frame')
    if (wdHidden && structHidden) return null
    const els = elementsOnActiveSheet(project)
    const colourOf = (k: PlacedKind) => (k === STRUCTURAL_KIND ? STEEL_BLUE : k.startsWith('win-') ? OPENING_COLOUR.win : k.startsWith('door-int-') ? OPENING_COLOUR.int : OPENING_COLOUR.ext)
    const sw = (n: number) => n / zoom
    const draw = (shape: NonNullable<ReturnType<typeof openingShape>>, colour: string, key: string, text: string | null, picked: boolean) => (
      <g key={key}>
        {shape.prims.map((pr, i) => {
          if (pr.type === 'poly') return <polygon key={i} points={pr.pts.map(q => q.x + ',' + q.y).join(' ')} fill="#ffffff" stroke="none" />
          if (pr.type === 'post') { const s = Math.max(pr.size, 7 / zoom); return <rect key={i} x={pr.centre.x - s / 2} y={pr.centre.y - s / 2} width={s} height={s} fill={colour} stroke="#ffffff" strokeWidth={sw(1)} /> }
          if (pr.type === 'arc') return <path key={i} d={`M${pr.from.x} ${pr.from.y}A${pr.r} ${pr.r} 0 0 ${pr.sweep} ${pr.to.x} ${pr.to.y}`} fill="none" stroke={colour} strokeWidth={sw(1)} strokeDasharray={`${sw(4)} ${sw(3)}`} />
          const st = pr.style
          return <line key={i} x1={pr.a.x} y1={pr.a.y} x2={pr.b.x} y2={pr.b.y} stroke={st === 'jamb' ? '#222' : st === 'glass' ? colour : colour} strokeWidth={sw(st === 'jamb' ? 1.6 : st === 'leaf' ? 2.2 : st === 'frame' ? 1.4 : 1.1)} strokeDasharray={st === 'dash' ? `${sw(5)} ${sw(3)}` : undefined} strokeLinecap="round" />
        })}
        {picked && <polygon points={shape.gap.map(q => q.x + ',' + q.y).join(' ')} fill="none" stroke="#1565c0" strokeWidth={sw(2.5)} strokeDasharray={`${sw(6)} ${sw(3)}`} />}
        {text !== null && <text x={shape.labelAt.x} y={shape.labelAt.y} textAnchor="middle" dominantBaseline="central" fontSize={sw(10)} fontWeight={700} fill={colour} stroke="#fff" strokeWidth={sw(3)} paintOrder="stroke" style={{ pointerEvents: 'none' }}>{text}</text>}
      </g>
    )
    const placed = allPlaced.map(o => {
      if (o.kind === STRUCTURAL_KIND ? structHidden : wdHidden) return null
      const el = els.find(e => e.id === o.wallId)
      const g = el && wallGeometry(el)
      const steel = o.kind === STRUCTURAL_KIND ? structSteelFor(o) : undefined
      const shape = g ? openingShape(g.path, g.closed, steel ? { ...o, beams: steel.beams, posts: steel.posts, postRole: steel.postRole } : { ...o, mullions: o.style ? mullionsFor(o.kind, o.style) : undefined, panels: o.style ? panelsFor(o.kind, o.style) : undefined }, mpp, g.band, sw(10)) : null
      if (!shape) return null
      return (
        <g key={'op-' + o.id} data-sel={'op:' + o.id} opacity={o.notEstimated ? 0.55 : 1} onMouseDown={ev => startOpeningDrag(ev, o)} onClick={ev => { if (tool === 'select') ev.stopPropagation() }}
          style={{ cursor: tool === 'select' ? 'move' : 'inherit', pointerEvents: tool === 'select' ? undefined : 'none', filter: o.notEstimated ? 'grayscale(1)' : undefined }}>
          {draw(shape, colourOf(o.kind), 'd', o.kind === STRUCTURAL_KIND ? `${o.ref} · ${(o.widthMm / 1000).toFixed(2)}m${steel?.section ? ' · ' + steel.section : ''}` : o.id === selectedOpeningId ? `${o.ref} · ${o.widthMm}mm` : o.ref, o.id === selectedOpeningId)}
          <polygon points={shape.gap.map(q => q.x + ',' + q.y).join(' ')} fill="rgba(0,0,0,0.001)" stroke="none" />
        </g>
      )
    })
    // the picked opening has a round handle at each end: drag one along the wall to make the opening wider or narrower (the other end stays put)
    const picked = tool === 'select' ? allPlaced.find(o => o.id === selectedOpeningId && !o.notEstimated) : undefined
    let handles: React.ReactNode = null
    if (picked && !(picked.kind === STRUCTURAL_KIND ? structHidden : wdHidden)) {
      const el = els.find(e => e.id === picked.wallId)
      const g = el && wallGeometry(el)
      const shape = g ? openingShape(g.path, g.closed, picked, mpp, g.band, sw(10)) : null
      if (shape) {
        const colour = colourOf(picked.kind)
        const rad = sw(coarse ? 11 : 6)
        handles = (
          <g key="resize-handles">
            {(['start', 'end'] as const).map((edge, i) => (
              <circle key={edge} data-opening-handle={edge} cx={shape.ends[i].x} cy={shape.ends[i].y} r={rad} fill="#ffffff" stroke={colour} strokeWidth={sw(2)}
                style={{ cursor: 'ew-resize' }} onMouseDown={ev => startOpeningResize(ev, picked, edge)} onClick={ev => ev.stopPropagation()}>
                <title>Drag to make this {picked.kind === STRUCTURAL_KIND ? 'opening' : picked.kind.startsWith('win-') ? 'window' : 'door'} wider or narrower</title>
              </circle>
            ))}
          </g>
        )
      }
    }
    let ghost: React.ReactNode = null
    if (tool === 'opening' && rawMouse) {
      const hit = nearestWall(rawMouse)
      if (hit) {
        const structural = activePhase === 'Structural Frame'
        const wMm = structural ? structNext.widthMm : openingNext.widthMm
        const half = wMm / (mpp * 1000) / 2
        const kind: PlacedKind = structural ? STRUCTURAL_KIND : openingKind
        const shape = openingShape(hit.g.path, hit.g.closed, { distPx: snapBesideDoor(hit.g, hit.el.id, kind, wMm, clampDist(hit.g.path, hit.g.closed, hit.dist, half)), kind, widthMm: wMm, swing: openingNext.swing, ...(!structural && isStyledKind(openingKind) ? (() => { const st = cleanOpeningChoice(openingKind, openingNext).style; return { mullions: mullionsFor(openingKind, st), panels: panelsFor(openingKind, st) } })() : {}) }, mpp, hit.g.band, sw(10))
        if (shape) ghost = <g key="ghost" opacity={0.6} style={{ pointerEvents: 'none' }}>{draw(shape, colourOf(kind), 'g', nextOpeningRef(allPlaced, kind), false)}</g>
      }
    }
    return <g>{placed}{ghost}{handles}</g>
  }

  /** what the style picker chose for a window or door, as the calculators take it: the material, whether the frame or door is coloured and which colour, and the style in words (nothing for one placed before the picker existed) */
  function windowFeed(o: PlacedOpening): { material?: PlacedOpening['material']; coloured?: boolean; colourName?: string; styleText?: string; noGlass?: boolean } {
    if (!isStyledKind(o.kind) || !o.style) return {}
    const c = cleanOpeningChoice(o.kind, o)
    const coloured = isColoured(o.kind, c.colour)
    // an internal door's finish is only worded (its price is by size): the finish is in the style text, so no colour name is sent
    return { material: c.material, coloured, colourName: coloured && !o.kind.startsWith('door-int-') ? swatchOf(o.kind, c.colour).name : undefined, styleText: openingStyleWords(o.kind, c), noGlass: openingHasGlass(o.kind, c.style) ? undefined : true }
  }

  function renderOpeningsPanel() {
    const mpp = project.calibration.mpp
    const it = wdItem
    const built = BUILT_ASSEMBLY_CANON_IDS['wd-schedule']
    const plan = wdPlanList()
    const planKey = wdPlanKey(plan)
    const stale = !!it?.assemblyResult && it.wdPricedKey !== undefined && it.wdPricedKey !== planKey
    // the Windows card and the Doors card: each is fed only the openings that belong to it (a window or bi-fold or sliding door system to Windows, any other door to Doors) and has its own saved price
    const scopeCards: OpeningsCard[] = (['windows', 'doors'] as const).map(scope => {
      const sid = scope === 'windows' ? WD_WINDOWS_ID : WD_DOORS_ID
      const canon = scope === 'windows' ? 'wd-windows' : 'wd-doors'
      const sit = project.items.find(i => i.wdScopeSummary === scope)
      const sPlan = plan.filter(o => kindInScope(o.kind, scope))
      const sKey = wdPlanKey(sPlan)
      const drawingOnly = livePlacedWd.filter(o => o.notEstimated && kindInScope(o.kind, scope)).length
      return {
        key: sid, scope, name: scope === 'windows' ? 'Windows' : 'Doors',
        measureText: `${sPlan.length}${drawingOnly > 0 ? ` (and ${drawingOnly} drawing only)` : ''}`,
        saved: sit?.assemblyResult,
        stale: !!sit?.assemblyResult && sit.wdPricedKey !== undefined && sit.wdPricedKey !== sKey,
        open: assemblyWindowItemId === sid,
        onOpen: () => { changeWdScopeItem(scope, x => x); setAssemblyWindowItemId(sid) },
        onClose: () => setAssemblyWindowItemId(null),
        calculator: BUILT_ASSEMBLY_CANON_IDS[canon]?.render({
          labourTrades,
          calcState: sit?.assemblyCalcState,
          planOpenings: sPlan,
          onSave: result => {
            const { calcState, state: _state, size: _size, ...res } = result
            const sub = boSubPhases.find(sp => sp.canonical_id === canon)
            changeWdScopeItem(scope, x => ({ ...x, assemblyResult: res, assemblyCalcState: calcState, wdPricedKey: sKey, name: result.name, ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }) }))
            setAssemblyWindowItemId(null)
          },
        }),
      }
    })
    // the older calculator with both in one is only shown when a quote already priced from it (so nothing already priced changes, and the two new ones are not counted twice)
    const legacyCard: OpeningsCard[] = it?.assemblyResult ? [{
      key: WD_ITEM_ID, name: 'Windows and doors (older, both together)',
      measureText: `${livePlacedWd.filter(o => !o.notEstimated).length}${livePlacedWd.some(o => o.notEstimated) ? ` (and ${livePlacedWd.filter(o => o.notEstimated).length} drawing only)` : ''}`,
      saved: it?.assemblyResult, stale,
      open: assemblyWindowItemId === WD_ITEM_ID,
      onOpen: () => { changeWdItem(x => x); setAssemblyWindowItemId(WD_ITEM_ID) },
      onClose: () => setAssemblyWindowItemId(null),
      calculator: built?.render({
        labourTrades,
        calcState: it?.assemblyCalcState,
        planOpenings: plan,
        onSave: result => {
          const { calcState, state: _state, size: _size, ...res } = result
          const sub = boSubPhases.find(sp => sp.canonical_id === 'wd-schedule')
          changeWdItem(x => ({ ...x, assemblyResult: res, assemblyCalcState: calcState, wdPricedKey: planKey, name: result.name, ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }) }))
          setAssemblyWindowItemId(null)
        },
      }),
    }] : []
    const sel = livePlacedWd.find(o => o.id === selectedOpeningId)
    const selEl = sel ? project.elements.find(e => e.id === sel.wallId) : undefined
    const selGeo = selEl ? wallGeometry(selEl) : null
    return (
      <OpeningsPanel
        openings={livePlacedWd}
        placing={tool === 'opening'}
        onPlacing={on => { setTool(on ? 'opening' : 'select'); if (!on) { setDrawPoints([]); setIsDrawing(false); setRawMouse(null) } }}
        kind={openingKind} onKind={pickOpeningKind}
        widthMm={openingNext.widthMm} heightMm={openingNext.heightMm} swing={openingNext.swing} next={openingNext}
        onNext={patch => setOpeningNext(n => ({ ...n, ...patch }))}
        selectedId={selectedOpeningId} onSelect={setSelectedOpeningId}
        onUpdate={(id, patch) => changePlaced(list => list.map(q => q.id === id ? { ...q, ...patch } : q))}
        onDelete={deleteOpening}
        selectedAlong={sel && selGeo && mpp > 0 ? { mm: sel.distPx * mpp * 1000, wallMm: pathLength(selGeo.path, selGeo.closed) * mpp * 1000 } : undefined}
        onMoveAlong={moveOpeningAlong}
        onCentre={centreOpening}
        onFlip={flipOpening}
        cards={[...scopeCards, ...legacyCard]}
      />
    )
  }

  function renderStructPanel() {
    const mpp = project.calibration.mpp
    const it = structItem
    const built = BUILT_ASSEMBLY_CANON_IDS['sf-openings-calc']
    const plan = structPlanList()
    const planKey = plan.map(planStructuralSig).join(';') + '#' + plan.map(o => o.id).join(',')
    const stale = !!it?.assemblyResult && it.wdPricedKey !== undefined && it.wdPricedKey !== planKey
    const sel = livePlacedStruct.find(o => o.id === selectedOpeningId)
    const selEl = sel ? project.elements.find(e => e.id === sel.wallId) : undefined
    const selGeo = selEl ? wallGeometry(selEl) : null
    const drawingOnly = livePlacedStruct.filter(o => o.notEstimated).length
    return (
      <StructOpeningsPanel
        openings={livePlacedStruct}
        placing={tool === 'opening'}
        onPlacing={on => { setTool(on ? 'opening' : 'select'); if (!on) { setDrawPoints([]); setIsDrawing(false); setRawMouse(null) } }}
        widthMm={structNext.widthMm} heightMm={structNext.heightMm}
        onNext={patch => setStructNext(n => ({ ...n, ...patch }))}
        selectedId={selectedOpeningId} onSelect={setSelectedOpeningId}
        onUpdate={(id, patch) => changePlaced(list => list.map(q => q.id === id ? { ...q, ...patch } : q))}
        onDelete={deleteOpening}
        selectedAlong={sel && selGeo && mpp > 0 ? { mm: sel.distPx * mpp * 1000, wallMm: pathLength(selGeo.path, selGeo.closed) * mpp * 1000 } : undefined}
        onMoveAlong={moveOpeningAlong}
        onCentre={centreOpening}
        steelOf={id => { const o = livePlacedStruct.find(q => q.id === id); return o ? structSteelFor(o) : undefined }}
        onSteel={(id, patch) => changePlaced(list => list.map(q => { if (q.id !== id) return q; const e = structSteelFor(q); return { ...q, struct: { ...q.struct, section: e.choice, beams: e.beams, posts: e.posts, postRole: e.postRole, loadAbove: e.load, connections: e.conns, plate: e.plate, ...patch } } }))}
        card={{
          measureText: `${plan.length}${drawingOnly > 0 ? ` (and ${drawingOnly} drawing only)` : ''}`,
          saved: it?.assemblyResult, stale,
          open: assemblyWindowItemId === STRUCT_ITEM_ID,
          onOpen: () => { changeStructItem(x => x); setAssemblyWindowItemId(STRUCT_ITEM_ID) },
          onClose: () => setAssemblyWindowItemId(null),
          calculator: built?.render({
            labourTrades,
            calcState: it?.assemblyCalcState,
            structPlan: plan,
            onSave: result => {
              const { calcState, state: _state, size: _size, ...res } = result
              const sub = boSubPhases.find(sp => sp.canonical_id === 'sf-openings-calc')
              changeStructItem(x => ({ ...x, assemblyResult: res, assemblyCalcState: calcState, wdPricedKey: planKey, name: result.name, ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }) }))
              setAssemblyWindowItemId(null)
            },
          }),
        }}
      />
    )
  }

  function renderElectricsPanel() {
    const planRooms = planRoomsFromPoints(electricPoints)
    const planBoards = planBoardsFromPoints(electricPoints)
    const planKeyNow = electricsPlanKey(electricPoints)
    const it = electricsItem
    const built = BUILT_ASSEMBLY_CANON_IDS['elec-install']
    const roomNames = Array.from(new Set([
      ...electricRoomShapes().map(r => r.name).filter(Boolean),
      ...electricPoints.map(q => q.roomName).filter(Boolean),
    ]))
    const stale = !!it?.assemblyResult && it.electricsPricedKey !== undefined && it.electricsPricedKey !== planKeyNow
    return (
      <ElectricalPointsPanel
        points={electricPoints}
        placing={tool === 'electric'}
        onPlacing={on => { setTool(on ? 'electric' : 'select'); if (!on) { setDrawPoints([]); setIsDrawing(false) } }}
        typeId={electricTypeId} onTypeId={setElectricTypeId}
        roomName={electricRoom} onRoomName={setElectricRoom}
        roomSuggestions={roomNames}
        selectedPointId={selectedElectricPointId} onSelectPoint={setSelectedElectricPointId}
        onUpdatePoint={(id, patch) => changeElectricPoints(pts => pts.map(q => q.id === id ? { ...q, ...patch } : q))}
        onDeletePoint={id => { changeElectricPoints(pts => pts.filter(q => q.id !== id)); setSelectedElectricPointId(null); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null) }}
        justPlaced={electricPoints.filter(q => electricBatch.includes(q.id))}
        onMoveToRoom={(ids, room) => changeElectricPoints(pts => movePointsToRoom(pts, ids, room))}
        onPlacedDone={room => {
          if (room.trim()) changeElectricPoints(pts => movePointsToRoom(pts, electricBatch, room))
          setElectricBatch([])
          setSelectedElectricPointId(null)
          setEditingItem(electricsItem ?? null); setPanelMode('properties')   // the panel stays, with the calculator under it
        }}
        saved={it?.assemblyResult}
        stale={stale}
        calculatorOpen={assemblyWindowItemId === ELECTRICS_ITEM_ID}
        onOpenCalculator={() => { changeElectricItem(x => x); setAssemblyWindowItemId(ELECTRICS_ITEM_ID) }}
        onCloseCalculator={() => setAssemblyWindowItemId(null)}
        calculator={built?.render({
          labourTrades,
          electrics: { planRooms, planBoards, initialState: it?.electricsState as ElectricsSavedState | undefined },
          planRooms: roomData ? roomInfos : undefined,
          onSave: result => {
            const { state, size: _size, ...res } = result
            const sub = boSubPhases.find(sp => sp.canonical_id === 'elec-install')
            changeElectricItem(x => ({
              ...x, assemblyResult: res, electricsState: state, electricsPricedKey: planKeyNow, name: result.name,
              ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }),
            }))
            setAssemblyWindowItemId(null)
          },
        })}
      />
    )
  }

  function renderPlumbingPanel() {
    const it = plumbItem
    const built = BUILT_ASSEMBLY_CANON_IDS['plumb-install']
    const roomNames = Array.from(new Set([
      ...electricRoomShapes().map(r => r.name).filter(Boolean),
      ...plumbPoints.map(q => q.roomName).filter(Boolean),
    ]))
    const placedKey = plumbKeyNow
    const stale = !!it?.assemblyResult && it.plumbPricedKey !== undefined && it.plumbPricedKey !== placedKey
    return (
      <PlumbingPointsPanel
        points={plumbPoints}
        placing={tool === 'plumb'}
        onPlacing={on => { setTool(on ? 'plumb' : 'select'); if (!on) { setDrawPoints([]); setIsDrawing(false) } }}
        typeId={plumbTypeId} onTypeId={setPlumbTypeId}
        radType={plumbRadType} onRadType={setPlumbRadType}
        radHeight={plumbRadHeight} onRadHeight={setPlumbRadHeight}
        age={plumbAge} onAge={a => changePlumbItem(x => ({ ...x, plumbAge: a }))}
        roomName={plumbRoom} onRoomName={setPlumbRoom}
        roomSuggestions={roomNames}
        selectedPointId={selectedPlumbPointId} onSelectPoint={setSelectedPlumbPointId}
        onUpdatePoint={(id, patch) => changePlumbPoints(pts => pts.map(q => q.id === id ? { ...q, ...patch } : q))}
        onDeletePoint={id => { changePlumbPoints(pts => pts.filter(q => q.id !== id)); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null) }}
        roomOf={q => q.roomName}
        sizes={plumbSizes}
        heatOf={q => {
          if (!onActiveSheet(q, project) || !onActiveLevel(q, project)) return null
          const i = plumbRoomIdxOf(q)
          const h = i >= 0 ? plumbHeatOf(i) : null
          return h ? { watts: h.watts, notes: h.notes, designC: h.designC, externalWallLengthM: h.externalWallLengthM, windowAreaM2: h.windowAreaM2, floorLoss: h.floorLoss, roofLoss: h.roofLoss } : null
        }}
        pipeDrawing={pipeDraw}
        onPipeDrawing={on => { setPipeDraw(on); setTool(on ? 'line' : 'select'); setDrawPoints([]); setIsDrawing(false); setTyped('') }}
        pipes={plumbPipesShowing}
        pipeLengthM={plumbPipeLengthM}
        selectedPipeId={selectedPlumbPipeId} onSelectPipe={id => (id ? selectPlumbPipe(id) : setSelectedPlumbPipeId(null))}
        onDeletePipe={id => { changePlumbItem(x => ({ ...x, plumbPipes: (x.plumbPipes ?? []).filter(q => q.id !== id) })); if (selectedPlumbPipeId === id) setSelectedPlumbPipeId(null) }}
        pipeSummary={plumbPipeSummary}
        boiler={{
          count: plumbHeatCount, totalKw: plumbHeatW / 1000, suggestedKw: boilerSuggestedKw, hasSource: plumbPoints.some(q => q.typeId === HEAT_SOURCE),
          saved: boilerItem?.assemblyResult, stale: !!boilerItem?.assemblyResult && boilerItem.boilerPricedKey !== undefined && boilerItem.boilerPricedKey !== boilerKeyNow,
          open: assemblyWindowItemId === BOILER_ITEM_ID,
          onOpen: () => { changeBoilerItem(x => x); setAssemblyWindowItemId(BOILER_ITEM_ID) },
          onClose: () => setAssemblyWindowItemId(null),
          calculator: BUILT_ASSEMBLY_CANON_IDS['plumb-heating-plant']?.render({
            labourTrades,
            calcState: boilerItem?.assemblyCalcState ?? { id: 'plumb-heating-plant', values: { AssemblyHeatingDemo: { boilerKw: boilerSuggestedKw, radiators: plumbHeatCount } } },
            onSave: result => {
              const { calcState, state: _state, size: _size, ...res } = result
              const sub = boSubPhases.find(sp => sp.canonical_id === 'plumb-heating-plant')
              changeBoilerItem(x => ({ ...x, assemblyResult: res, assemblyCalcState: calcState, boilerPricedKey: boilerKeyNow, name: result.name, ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }) }))
              setAssemblyWindowItemId(null)
            },
          }),
        }}
        saved={it?.assemblyResult}
        stale={stale}
        calculatorOpen={assemblyWindowItemId === PLUMB_ITEM_ID}
        onOpenCalculator={() => { changePlumbItem(x => x); setAssemblyWindowItemId(PLUMB_ITEM_ID) }}
        onCloseCalculator={() => setAssemblyWindowItemId(null)}
        calculator={built?.render({
          labourTrades,
          calcState: it?.assemblyCalcState,
          planRooms: roomData ? roomInfos : undefined,
          plumbPlaced,
          plumbPipes: plumbPipeSummary,
          onSave: result => {
            const { calcState, state: _state, size: _size, ...res } = result
            const sub = boSubPhases.find(sp => sp.canonical_id === 'plumb-install')
            changePlumbItem(x => ({
              ...x, assemblyResult: res, assemblyCalcState: calcState, plumbPricedKey: placedKey, name: result.name,
              ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }),
            }))
            setAssemblyWindowItemId(null)
          },
        })}
      />
    )
  }

  function renderDrainPanel() {
    const it = drainItem
    const built = BUILT_ASSEMBLY_CANON_IDS['drain-chambers-gullies']
    const stale = !!it?.assemblyResult && it.drainPricedKey !== undefined && it.drainPricedKey !== drainKeyNow
    return (
      <DrainPointsPanel
        points={drainPoints}
        placing={tool === 'drain'}
        onPlacing={on => { setTool(on ? 'drain' : 'select'); if (!on) { setDrawPoints([]); setIsDrawing(false) } }}
        kind={drainKind} onKind={setDrainKind}
        where={drainWhere} onWhere={setDrainWhere}
        selectedPointId={selectedDrainPointId} onSelectPoint={setSelectedDrainPointId}
        onUpdatePoint={(id, patch) => changeDrainPoints(pts => pts.map(q => q.id === id ? { ...q, ...patch } : q))}
        onDeletePoint={id => { changeDrainPoints(pts => pts.filter(q => q.id !== id)); setSelectedDrainPointId(null) }}
        saved={it?.assemblyResult}
        stale={stale}
        calculatorOpen={assemblyWindowItemId === DRAIN_ITEM_ID}
        onOpenCalculator={() => { changeDrainItem(x => x); setAssemblyWindowItemId(DRAIN_ITEM_ID) }}
        onCloseCalculator={() => setAssemblyWindowItemId(null)}
        calculator={built?.render({
          labourTrades,
          calcState: it?.assemblyCalcState,
          drainPlaced,
          onSave: result => {
            const { calcState, state: _state, size: _size, ...res } = result
            const sub = boSubPhases.find(sp => sp.canonical_id === 'drain-chambers-gullies')
            changeDrainItem(x => ({
              ...x, assemblyResult: res, assemblyCalcState: calcState, drainPricedKey: drainKeyNow, name: result.name,
              ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }),
            }))
            setAssemblyWindowItemId(null)
          },
        })}
      />
    )
  }

  function renderKitchenPanel() {
    const it = kitchenItem
    const built = BUILT_ASSEMBLY_CANON_IDS['join-kitchen-fit']
    const stale = !!it?.assemblyResult && it.kitchenPricedKey !== undefined && it.kitchenPricedKey !== kitchenKeyNow
    const stop = () => { setDrawPoints([]); setIsDrawing(false); setTyped('') }
    return (
      <KitchenPanel
        key={project.id}
        kitchens={kitchenList}
        currentId={kitchenCurrentId}
        onCurrent={setKitchenCurrentId}
        onAddKitchen={() => { const id = uid(); changeKitchenItem(x => ({ ...x, kitchenList: [...(x.kitchenList ?? []), { id, name: `Kitchen ${(x.kitchenList ?? []).length + 1}` }] })); setKitchenCurrentId(id) }}
        onRename={(id, name) => changeKitchenItem(x => ({ ...x, kitchenList: (x.kitchenList ?? []).map(k => (k.id === id ? { ...k, name } : k)) }))}
        runs={kitchenRuns}
        points={kitchenPoints}
        lengthOf={r => pathLengthPx(r.points) * mppOfSheet(r.sheetId)}
        plan={kitchenPlan}
        drawing={tool === 'line' ? kitchenDraw : false}
        onDraw={type => { stop(); if (type) { setActivePhase('Joinery & Fixtures'); setPipeDraw(false); setRoomDraw(false); setKitchenDraw(type); setTool('line') } else { setKitchenDraw(false); setTool('select') } }}
        placing={tool === 'kitchen'}
        onPlacing={on => { stop(); setKitchenDraw(false); if (on) setActivePhase('Joinery & Fixtures'); setTool(on ? 'kitchen' : 'select') }}
        kind={kitchenKind} onKind={setKitchenKind}
        selectedId={selectedKitchenId} onSelect={id => { if (id) selectKitchenThing(id); else setSelectedKitchenId(null); setSelectedSymbolId(null) }}
        onFlip={id => changeKitchenItem(x => ({ ...x, kitchenRuns: (x.kitchenRuns ?? []).map(r => (r.id === id ? { ...r, flip: !r.flip } : r)) }))}
        onDelete={deleteKitchenThing}
        saved={it?.assemblyResult}
        stale={stale}
        calculatorOpen={assemblyWindowItemId === KITCHEN_ITEM_ID}
        onOpenCalculator={() => { changeKitchenItem(x => x); setAssemblyWindowItemId(KITCHEN_ITEM_ID) }}
        onCloseCalculator={() => setAssemblyWindowItemId(null)}
        calculator={built?.render({
          labourTrades,
          calcState: it?.assemblyCalcState,
          kitchenPlan,
          onSave: result => {
            const { calcState, state: _state, size: _size, ...res } = result
            const sub = boSubPhases.find(sp => sp.canonical_id === 'join-kitchen-fit')
            changeKitchenItem(x => ({
              ...x, assemblyResult: res, assemblyCalcState: calcState, kitchenPricedKey: kitchenKeyNow, name: result.name,
              ...(sub && { taskSubphaseId: sub.id, subPhase: sub.name }),
            }))
            setAssemblyWindowItemId(null)
          },
        })}
      />
    )
  }

  // Opens the calculator window for an item — only if it has a calculator.
  function openAssemblyFor(it: TakeoffItem | null | undefined) {
    if (it && resolveBuiltAssembly(it)) setAssemblyWindowItemId(it.id)
  }

  // Double-clicking a wall on the drawing (select tool — the other tools use a double-click to
  // finish a shape) opens its calculator.
  function openAssemblyFromElement(el: DrawnElement) {
    if (tool !== 'select') return
    openAssemblyFor(project.items.find(it => it.elementId === el.id))
  }

  // ── Select element ─────────────────────────────────────────────────────────
  function selectElement(el: DrawnElement) {
    if (tool !== 'select') return
    setMulti([])
    setJoinPair(null)
    setSelectedOpeningId(null)
    setSelectedId(el.id)
    setEditingElement(el)
    const item = project.items.find(it => it.elementId === el.id) ?? null
    setEditingItem(item)
    setPanelMode('properties')
  }

  // ── Save edits ─────────────────────────────────────────────────────────────
  function saveElementEdit(el: DrawnElement) {
    setProject(p => ({
      ...p,
      elements: p.elements.map(e => e.id === el.id ? el : e),
    }))
    setEditingElement(el)
  }

  function saveItemEdit(item: TakeoffItem) {
    // If editing phase defaults, update the local state instead of project
    if (item.id.startsWith('__phase-defaults-')) {
      setPhaseDefaults(item)
      return
    }
    setProject(p => ({
      ...p,
      items: p.items.map(it => it.id === item.id ? item : it),
    }))
    setEditingItem(item)
  }

  // ── Manual add item ────────────────────────────────────────────────────────
  function addManualItem() {
    // Start with phase defaults, if available
    const item: TakeoffItem = {
      ...(phaseDefaults ? { ...phaseDefaults } : {}),
      id: uid(),
      name: phaseDefaults?.name && phaseDefaults.name.includes('Default') ? 'New Item' : (phaseDefaults?.name ?? 'New Item'),
      phase: activePhase,
      qty: phaseDefaults?.qty ?? 1,
      unit: phaseDefaults?.unit ?? 'nr',
    }
    setProject(p => ({ ...p, items: [...p.items, item] }))
    setEditingItem(item)
    setEditingElement(null)
    setPhaseDefaults(null)
    setPanelMode('properties')
  }

  // ── Plans are sheets ────────────────────────────────────────────────────────
  // Every plan loaded (and every PDF page chosen) becomes a sheet with its own picture, scale and drawings. The pictures are kept on this device (lib/takeoff-sheet-images.ts), not in the project.

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function renderPdfPageToDataUrl(pdf: any, pageNum: number): Promise<{ url: string; paper?: string; mmPerPx: number }> {
    const page = await pdf.getPage(pageNum)
    // the page's size on paper (in 1/72 inch points), so the scale presets know what a pixel of the picture is
    const natural = page.getViewport({ scale: 1.0 })
    const paper = paperFromMm(Math.max(natural.width, natural.height) * 25.4 / 72, Math.min(natural.width, natural.height) * 25.4 / 72)?.name
    const viewport = page.getViewport({ scale: 2.0 })
    const canvas = document.createElement('canvas')
    canvas.width = viewport.width
    canvas.height = viewport.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    await page.render({ canvasContext: ctx, viewport }).promise
    return { url: canvas.toDataURL('image/jpeg', 0.9), paper, mmPerPx: PDF_RENDER_MM_PER_PX }
  }

  /** Adds loaded plans as new sheets, or, when the showing sheet's picture is missing from this device, puts the first one back into that sheet (keeping its drawings and scale) */
  async function addPlansAsSheets(plans: { name: string; url: string; paper?: string; mmPerPx?: number; /** the scale (1:denom) to start the sheet at: a blank sheet is made at one */ denom?: number }[]) {
    if (plans.length === 0) return
    const hadSheets = (project.sheets?.length ?? 0) > 0
    let savedOnDevice = true
    let rest = plans
    if (sheetImageMissing && activeSheetId) {
      savedOnDevice = (await putSheetImage(project.id, activeSheetId, plans[0].url)) && savedOnDevice
      savePictureToAccount(project.id, activeSheetId, plans[0].url)
      setProject(p => {
        const q = setSheetPaper(p, activeSheetId, plans[0].paper, plans[0].mmPerPx)   // a different picture may have a different paper size
        return plans[0].denom && plans[0].mmPerPx ? setActiveSheetCalibration(q, { mpp: mppForScale(plans[0].mmPerPx, plans[0].denom), label: scaleLabel(plans[0].denom) }) : q
      })
      rest = plans.slice(1)
      setImageNonce(n => n + 1)
    }
    const created: TakeoffSheet[] = []
    for (const pl of rest) {
      const startScale = pl.denom && pl.mmPerPx ? { mpp: mppForScale(pl.mmPerPx, pl.denom), label: scaleLabel(pl.denom) } : undefined
      const sheet: TakeoffSheet = { ...(startScale ? makeSheet(uid(), pl.name, startScale, true) : makeSheet(uid(), pl.name)), ...(pl.mmPerPx ? { paperMmPerPx: pl.mmPerPx, ...(pl.paper ? { paper: pl.paper } : {}) } : {}) }
      savedOnDevice = (await putSheetImage(project.id, sheet.id, pl.url)) && savedOnDevice
      savePictureToAccount(project.id, sheet.id, pl.url)
      created.push(sheet)
    }
    if (created.length > 0) {
      setProject(p => switchActiveSheet(addSheets(p, created), created[0].id))
      // the new sheet starts clean: nothing selected from the sheet we were on
      setSelectedId(null); setEditingElement(null); setEditingItem(null); setSelectedElectricPointId(null); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null); setDrawPoints([]); setIsDrawing(false); setAssemblyWindowItemId(null)
    }
    if (!savedOnDevice) showToast('This browser cannot keep plans between visits (a private window?). They will be lost when you close the page.')
    else if (created.length > 1) showToast(created.length + ' sheets added. Set the scale of each before you draw on it.')
    else if (created.length === 1 && hadSheets) showToast('Sheet added. Set its scale before you draw on it.')
  }

  /** A blank white sheet of a paper size at a scale, to draw on with no plan behind it: it is made like a PDF page (so the scale presets, the paper chip, saving and the copy in the account all work as for any plan). */
  async function createBlankSheet(f: { paper: string; denom: number; name: string }) {
    const paper = PAPER_SIZES.find(x => x.name === f.paper)
    if (!paper) return
    const w = Math.round(paper.longMm / PDF_RENDER_MM_PER_PX), h = Math.round(paper.shortMm / PDF_RENDER_MM_PER_PX)
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) { alert('This browser could not make a blank sheet.'); return }
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6)
    const n = (project.sheets?.length ?? 0) + 1
    setPlanChooserOpen(false); setBlankForm(null)
    await addPlansAsSheets([{ name: f.name.trim() || (n > 1 ? 'Blank sheet ' + n : 'Blank sheet'), url: canvas.toDataURL('image/jpeg', 0.7), paper: paper.name, mmPerPx: PDF_RENDER_MM_PER_PX, denom: f.denom }])
    showToast(`Blank ${paper.name} sheet at ${scaleLabel(f.denom)}: ${(paper.longMm * f.denom / 1000).toFixed(1)} × ${(paper.shortMm * f.denom / 1000).toFixed(1)} m. Draw the walls with the Line tool.`)
  }

  async function handleImageLoad(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    input.value = ''   // so the same file can be chosen again
    if (!file) return
    await loadPlanFile(file)
  }

  /** Loads a plan (a picture or a PDF) as a new sheet: a file chosen from this computer, or one fetched from a customer's files. */
  async function loadPlanFile(file: File) {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    setPdfLoading(true)
    try {
      if (isPdf) {
        // Dynamic import avoids SSR issues and keeps the bundle lean
        const pdfjsLib = await import('pdfjs-dist')
        // Use CDN worker — avoids Next.js bundling complexity
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`
        // pdfjsResources: without it a black-and-white scan (most scanners) is read as a blank white page
        const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), ...pdfjsResources(pdfjsLib.version) }).promise
        let pages = [1]
        if (pdf.numPages > 1) {
          const answer = window.prompt('This PDF has ' + pdf.numPages + ' pages. Which pages should become sheets? Each page becomes its own sheet with its own scale.\n\nType all, or pages like 1-3, 5', 'all')
          if (answer === null) return
          const parsed = parsePageList(answer, pdf.numPages)
          if (!parsed) { alert('Could not read that list of pages. Type all, or numbers like 1-3, 5.'); return }
          pages = parsed
        }
        const plans: { name: string; url: string; paper?: string; mmPerPx?: number }[] = []
        for (const n of pages) { const r = await renderPdfPageToDataUrl(pdf, n); plans.push({ name: sheetNameFromFile(file.name, n, pdf.numPages), url: r.url, paper: r.paper, mmPerPx: r.mmPerPx }) }
        await addPlansAsSheets(plans)
      } else {
        const url = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result as string)
          reader.onerror = () => reject(reader.error)
          reader.readAsDataURL(file)
        })
        await addPlansAsSheets([{ name: sheetNameFromFile(file.name), url }])
      }
    } catch (err) {
      console.error('Plan load error:', err)
      alert('Could not load that plan. Make sure it is a valid image or PDF file.')
    } finally {
      setPdfLoading(false)
    }
  }

  /** Shows another sheet: its plan, its scale and only its drawings. keepSelection is for jumping to the sheet of an item you just picked. */
  function switchSheet(id: string, keepSelection = false) {
    if (id === activeSheetId) return
    const target = project.sheets?.find(s => s.id === id)
    setProject(p => switchActiveSheet(p, id))
    if (!keepSelection) { setSelectedId(null); setEditingElement(null); setEditingItem(null) }
    setSelectedElectricPointId(null); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null)
    setDrawPoints([])
    setIsDrawing(false)
    setMeasureDone(null)
    setCalibDrawing(false)
    setCalibPts([])
    setAssemblyWindowItemId(null)
    if (target && !target.scaleSet) showToast('Set the scale for ' + target.name + ' before you draw on it.')
  }

  /** The outside walls of the level BELOW the showing one (when there is one), the ones an upper floor lines up with. */
  function lowerOuterWalls(): DrawnElement[] {
    const g = ghostLevel(project)
    if (!g || g.side !== 'below') return []
    return elementsOnGhostLevel(project).filter(el => el.phase === 'External Walls' && !hiddenPhases.has(el.phase))
  }

  /** Lines this level's outside walls up with the outside walls of the level below: each point goes to the nearest corner of the walls underneath (or onto the nearest wall), within about 0.8 m; inside walls are left alone. */
  function alignWallsToLevelBelow() {
    const mpp = project.calibration.mpp
    if (!(mpp > 0)) return
    const lower = lowerOuterWalls()
    if (lower.length === 0) { showToast(levelBelow(project) ? 'The level below has no outside walls to line up with' : 'There is no level below this one'); return }
    const lowerWalls = lower.map(el => ({ points: el.type === 'rect' ? cornersOf(el) : el.points, closed: el.type !== 'line' }))
    const tol = 0.8 / mpp
    const moved = new Map<string, TakeoffPoint[]>()
    let corners = 0, onWall = 0, none = 0, walls = 0
    for (const el of wallsOnSheet()) {
      if (el.phase !== 'External Walls') continue
      walls++
      const r = alignPointsToLower(el.points, lowerWalls, tol)
      corners += r.corners; onWall += r.onWall; none += r.none
      if (r.changed) moved.set(el.id, r.points)
    }
    if (walls === 0) { showToast('This level has no outside walls to line up'); return }
    if (moved.size === 0) { showToast(none === 0 ? 'The outside walls already line up with the level below' : 'Nothing was close enough to line up (within about 0.8 m of a wall below)'); return }
    setProject(p => {
      const elements = p.elements.map(e => (moved.has(e.id) ? { ...e, points: moved.get(e.id)! } : e))
      return { ...p, elements, items: recalcItemsForMpp(p.items, elements, p.calibration.mpp, new Set(moved.keys())) }
    })
    showToast('Lined up ' + moved.size + ' of ' + walls + ' outside wall(s) with the level below' + (none > 0 ? ' (' + none + ' point(s) had nothing near and stayed)' : '') + '. Ctrl+Z undoes it.')
  }

  /** Clears what belonged to the view being left (the selection, a half-drawn shape, an open calculator) when another level shows. */
  function clearViewState(keepSelection = false) {
    if (!keepSelection) { setSelectedId(null); setEditingElement(null); setEditingItem(null) }
    setSelectedElectricPointId(null); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null)
    setSelectedOpeningId(null)
    setMulti([])
    setSelectedEdgeId(null)
    setSelectedRoomPt(null)
    setDrawPoints([])
    setIsDrawing(false)
    setMeasureDone(null)
    setAssemblyWindowItemId(null)
  }

  /** Shows another level: only its drawings are shown and worked on (the level below shows faintly as a guide). keepSelection is for jumping to the level of an item you just picked. */
  function switchLevel(id: string, keepSelection = false) {
    if (id === activeLevelId) return
    setProject(p => switchActiveLevel(p, id))
    clearViewState(keepSelection)
  }

  /** Adds a level with a name (a usual one goes in its place among the others, any other name on top) and shows it. */
  function addLevelNamed(name: string) {
    const nm = name.trim()
    if (!nm) return
    const first = !(project.levels?.length)
    const id = uid()
    setProject(p => addLevel(p, id, nm, undefined, levelInsertIndex(p.levels ?? [], nm)))
    clearViewState()
    setLevelMenuOpen(false)
    showToast(first && project.elements.length > 0
      ? 'Levels on. Everything already drawn is on "' + nm + '". To put a drawing on another level, pick it and change its Level in Properties.'
      : '"' + nm + '" added. Draw on it: the level below shows faintly as a guide.')
  }

  function addCustomLevel() {
    const next = window.prompt('Name the new level (for example Garage roof, Basement, Annexe)', '')
    if (next !== null && next.trim()) addLevelNamed(next)
    else setLevelMenuOpen(false)
  }

  function openCopyLevel() {
    const levels = project.levels ?? []
    const phases = Array.from(new Set(elementsOnActiveSheet(project).map(e => e.phase)))
    if (phases.length === 0) { showToast('Nothing is drawn on this level to copy yet'); return }
    setCopyPhases(new Set(phases.filter(ph => ph !== 'Foundations')))
    setCopyTo(levels[levels.findIndex(l => l.id === activeLevelId) + 1]?.id ?? '__new')
    setCopyOpen(true)
    setLevelMenuOpen(false)
  }

  /** Copies the showing level (its walls and the other chosen kinds of drawing, with their prices, doors and windows) onto another level, exactly on top, ready to take walls out or move them to suit. Shows that level. */
  function copyLevelNow() {
    const from = activeLevelId
    if (!from || !copyTo) return
    let q = project
    let to = copyTo
    if (to === '__new') {
      const name = window.prompt('Name the new level to copy onto', 'First floor')
      if (name === null || !name.trim()) return
      to = uid()
      q = addLevel(q, to, name.trim(), undefined, levelInsertIndex(q.levels ?? [], name))
    }
    const r = copyLevelContents(q, from, to, uid, copyPhases)
    if (r.copiedElements === 0) { showToast('Nothing to copy: tick at least one kind of drawing'); return }
    q = r.project
    // the doors and windows placed on the copied walls come too (each with its own reference), in the one list they all live in
    const onCopied = allPlaced.filter(o => r.idMap.has(o.wallId))
    if (onCopied.length > 0 && q.items.some(it => it.wdSummary)) {
      let all = [...allPlaced]
      for (const o of onCopied) all = [...all, { ...o, id: uid(), wallId: r.idMap.get(o.wallId)!, ref: nextOpeningRef(all, o.kind) }]
      const items = q.items.map(it => (it.wdSummary ? { ...it, placedOpenings: all } : it))
      const elements = q.elements
      q = { ...q, items: withDrawnOpenings(items, all.filter(o => elements.some(e => e.id === o.wallId))) }
    }
    const done = switchActiveLevel(q, to)
    setProject(() => done)
    clearViewState()
    setCopyOpen(false)
    showToast('Copied ' + r.copiedElements + ' drawing(s) onto "' + levelName(done, to) + '"' + (onCopied.length ? ' with ' + onCopied.length + ' door/window(s)' : '') + '. Delete or move what is different upstairs.')
  }

  function renameLevelPrompt(id: string) {
    const next = window.prompt('Name this level', levelName(project, id))
    if (next !== null && next.trim()) setProject(p => renameLevel(p, id, next))
  }

  function deleteLevelConfirm(id: string) {
    const dry = removeLevel(project, id)
    if (!window.confirm('Remove "' + levelName(project, id) + '"?\n\nThis also removes the ' + dry.removedElements + ' drawing(s) and ' + dry.removedItems + ' priced item(s) drawn on it, with its room names. A recovery copy is kept.')) return
    createRecoverySnapshot('clear')
    setProject(p => removeLevel(p, id).project)
    clearViewState()
    showToast('Level removed. Recovery copy saved.')
  }

  /** The Level field of a selected drawing's item: moves the drawing to another level and shows that level. */
  function renderLevelField(item: TakeoffItem) {
    const levels = project.levels ?? []
    const el = item.elementId ? project.elements.find(e => e.id === item.elementId) : undefined
    if (levels.length === 0 || !el) return null
    return (
      <div style={{ marginBottom: 10 }}>
        <label style={labelStyle}>Level</label>
        <select style={inputStyle} value={levelOf(el, project) ?? ''}
          onChange={e => { const to = e.target.value; setProject(p => switchActiveLevel(moveElementToLevel(p, el.id, to), to)); showToast('Moved to ' + levelName(project, to)) }}>
          {levels.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </div>
    )
  }

  function renameSheetPrompt(id: string) {
    const next = window.prompt('Name this sheet', sheetName(project, id))
    if (next !== null && next.trim()) setProject(p => renameSheet(p, id, next))
  }

  function deleteSheetConfirm(id: string) {
    const dry = removeSheet(project, id)
    if (!window.confirm('Remove "' + sheetName(project, id) + '"?\n\nThis also removes the ' + dry.removedElements + ' drawing(s) and ' + dry.removedItems + ' priced item(s) drawn on it. A recovery copy is kept.')) return
    createRecoverySnapshot('clear')
    setProject(p => removeSheet(p, id).project)
    setSelectedId(null)
    setEditingElement(null)
    setEditingItem(null)
    setDrawPoints([])
    setIsDrawing(false)
    setSelectedElectricPointId(null); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null)
    showToast('Sheet removed. Recovery copy saved.')
  }

  /** What a pixel of the showing sheet's picture is on paper: what was recorded for the sheet, or worked out when the picture is the size of a PDF page of an A size. Null when it must be asked. */
  function paperInfoForActiveSheet(): { mmPerPx: number; paper: string } | null {
    const sh = project.sheets?.find(s => s.id === activeSheetId)
    if (sh?.paperMmPerPx) return { mmPerPx: sh.paperMmPerPx, paper: sh.paper ?? '' }
    if (canvasImgSize) return inferPdfPaper(canvasImgSize.w, canvasImgSize.h)
    return null
  }

  /** No plan loaded yet: the paper and the scale are chosen by making a blank sheet (the 'A blank sheet' form of the Add Plan window), opened ready filled, so the paper button and the scale list never dead-end. */
  function openBlankSheetSetup(denom?: number) {
    const d = denom ?? denomFromLabel(project.calibration.label ?? '') ?? 50
    setBlankForm({ paper: 'A1', denom: d, name: '' })
    setPlanChooserOpen(true)
    showToast('No plan loaded: choose the paper and scale for a blank sheet, or load a plan.')
  }

  /** A scale preset (1:150 ...): the real size of a pixel follows from the paper size, so a plan printed at that scale measures right. */
  function applyScaleDenom(denom: number, info = paperInfoForActiveSheet()) {
    if (!canvasImgSize) { openBlankSheetSetup(denom); return }
    if (!info) { setPendingDenom(denom); setShowPaperModal(true); return }
    const label = scaleLabel(denom)
    const n = rescaleActiveSheet(mppForScale(info.mmPerPx, denom), label)
    showToast(`Scale set to ${label}${info.paper ? ' on ' + info.paper : ''} — ${n} item${n !== 1 ? 's' : ''} recalculated ✓`)
  }

  /** The user says what paper this plan is: remembered on the sheet, then any waiting scale is applied. */
  function choosePaper(paperName: string) {
    if (!canvasImgSize || !activeSheetId) return
    const mmPerPx = mmPerPxForPaper(paperName, canvasImgSize.w, canvasImgSize.h)
    if (!mmPerPx) return
    setProject(p => setSheetPaper(p, activeSheetId, paperName, mmPerPx))
    setShowPaperModal(false)
    if (pendingDenom) applyScaleDenom(pendingDenom, { mmPerPx, paper: paperName })
    setPendingDenom(null)
  }

  /** Sets the showing sheet's scale and remeasures ONLY the drawings on that sheet (the other sheets have their own scales). Returns how many priced items were remeasured. */
  function rescaleActiveSheet(mpp: number, label: string): number {
    const ids = activeSheetElementIds(project)
    const n = project.items.filter(it => it.elementId && ids.has(it.elementId)).length
    setProject(p => {
      const q = setActiveSheetCalibration(p, { mpp, label })
      return { ...q, items: recalcItemsForMpp(q.items, q.elements, mpp, activeSheetElementIds(q)) }
    })
    return n
  }

  // ── Import JSON ────────────────────────────────────────────────────────────
  function handleImportJson(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = ev => {
      try {
        const data = JSON.parse(ev.target?.result as string)
        if (data.version !== 1) { alert('Unrecognised take-off file version.'); return }
        setProject({
          id: isUuid(data.id) ? data.id : newProjectId(),
          name: data.name ?? 'Imported Take-off',
          address: data.address ?? '',
          jobType: data.jobType ?? '',
          calibration: data.calibration ?? { mpp: DEFAULT_MPP, label: '1:100' },
          sheets: data.sheets,
          activeSheetId: data.activeSheetId,
          levels: data.levels,
          activeLevelId: data.activeLevelId,
          elements: data.elements ?? [],
          items: data.items ?? [],
          createdAt: data.createdAt ?? new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })
        setPlanImage(null)
        alert('Take-off imported successfully.')
      } catch {
        alert('Could not parse take-off file.')
      }
    }
    reader.readAsText(file)
  }

  // ── Reset system ────────────────────────────────────────────────────────────

  /** 1. Reset View — viewport only, nothing else touched */
  function resetView() {
    setZoom(1)
    setPanOffset({ x: 0, y: 0 })
    showToast('View reset.')
  }

  /** 2. Create recovery snapshot — call BEFORE any destructive reset */
  function createRecoverySnapshot(reason: 'clear' | 'reset'): RecoverySnapshot {
    const now    = new Date()
    const label  = `Recovery Snapshot — ${project.name} — ${now.toLocaleDateString('en-GB')} ${now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
    const { planImageUrl: _, ...projectData } = project
    const snap: RecoverySnapshot = {
      id:          uid(),
      label,
      timestamp:   now.toISOString(),
      projectName: project.name,
      project:     { ...projectData },
      planImageUrl: project.sheets?.length ? undefined : (planImage ?? undefined),
    }
    saveRecoverySnapshot(snap)
    setRecoverySnap(snap)
    return snap
  }

  /** 3. Restore last recovery snapshot */
  function restoreRecoverySnapshot() {
    const snap = recoverySnap
    if (!snap) return
    setProject({
      ...snap.project,
      updatedAt: new Date().toISOString(),
    })
    if (snap.planImageUrl) {
      setPlanImage(snap.planImageUrl)
      const img = new Image()
      img.onload = () => setCanvasImgSize({ w: img.naturalWidth, h: img.naturalHeight })
      img.src    = snap.planImageUrl
    }
    setSelectedId(null)
    setEditingElement(null)
    setEditingItem(null)
    setDrawPoints([])
    setIsDrawing(false)
    setPanelMode('schedule')
    showToast(`Restored: ${snap.label}`)
  }

  /** 4. Clear Drawings — removes elements + linked items, keeps project meta */
  function clearDrawings() {
    if (resetInProgress) return
    setResetInProgress(true)
    createRecoverySnapshot('clear')
    // Keep items that are NOT linked to any element (manually-added, pricing-only rows)
    const unlinkedItems = project.items.filter(it => !it.elementId && !it.boilerSummary).map(it => it.electricsSummary ? { ...it, electricPoints: [] } : it.plumbSummary ? { ...it, plumbPoints: [], plumbPipes: [] } : it.drainSummary ? { ...it, drainPoints: [] } : it.kitchenSummary ? { ...it, kitchenRuns: [], kitchenPoints: [] } : it.symbolSummary ? { ...it, planSymbols: [] } : it.wdSummary ? { ...it, placedOpenings: [] } : it)
    setProject(p => ({
      ...p,
      elements: [],
      items:    unlinkedItems,
    }))
    setSelectedId(null)
    setEditingElement(null)
    setEditingItem(null)
    setDrawPoints([])
    setIsDrawing(false)
    setShowClearModal(false)
    setTimeout(() => setResetInProgress(false), 600)
    showToast('Drawings cleared. Recovery snapshot saved.')
  }

  /** 5. Reset Takeoff — full wipe, returns to blank project with same name/address */
  function resetTakeoff() {
    if (resetInProgress) return
    setResetInProgress(true)
    createRecoverySnapshot('reset')
    const blank = blankProject()
    // Preserve project identity and settings, wipe all drawing/measurement data
    setProject({
      ...blank,
      id:          project.id,     // keep same ID so LS key stays stable
      name:        project.name,
      address:     project.address,
      jobType:     project.jobType,
      calibration: project.calibration,
      createdAt:   project.createdAt,
    })
    setPlanImage(null)
    setCanvasImgSize(null)
    setSelectedId(null)
    setEditingElement(null)
    setEditingItem(null)
    setDrawPoints([])
    setIsDrawing(false)
    setTool('select')
    setPanelMode('schedule')
    setZoom(1)
    setPanOffset({ x: 0, y: 0 })
    setShowResetModal(false)
    setTimeout(() => setResetInProgress(false), 600)
    showToast('Takeoff reset. Recovery snapshot saved.')
  }

  // ── Draw mode helpers ───────────────────────────────────────────────────────

  /** Switch active phase AND auto-reset the draw tool to the phase default */
  function selectPhase(ph: TakeoffPhase) {
    setActivePhase(ph)
    const defaultTool = PHASE_DEFAULT_TOOL[ph] ?? 'select'
    setTool(defaultTool)
    setDrawPoints([])
    setIsDrawing(false)
    // Show phase defaults in properties panel
    setEditingItem(null)
    setEditingElement(null)
    setSelectedId(null)
    setPhaseDefaults({
      id: `__phase-defaults-${ph}`,
      phase: ph,
      name: `${ph} – Default Properties`,
      qty: 1,
      unit: 'item',
      wallHeight: 3,  // sensible default for walls
      wallBandPx: 9,  // default wall width in pixels
    })
    // Reset task selection for this phase
    setSelectedTaskSubphaseId(null)
    setSelectedTaskId(null)
    setPanelMode('properties')
  }

  // A wall that already has doors or windows drawn on it but is still measured in metres (made before a wall was an area from the start) is given its area, and the openings come off it
  useEffect(() => {
    if (!project.items.some(wallNeedsArea)) return
    setProject(p => ({ ...p, items: p.items.map(i => (wallNeedsArea(i) ? netOfOpenings(asAreaWall(i)) : i)) }))
  }, [project.items])

  // Tiling & Finishes starts on its by-room calculator. Its older task sub-phases (Wall Tiling, Floor Tiling, Surface Preparation) come first in the list, so an untouched list used to draw an area as a flat 'Wall Tiling' task
  // priced from the old task lines and never opened the calculator. The pick is only a starting point: any other sub-phase can be chosen in the Properties panel before drawing, and it starts again after each drawing.
  // Structural Frame starts on the Steel Beams, Columns & Posts calculator the same way (its first sub-phase is the old flat Structural Steelwork task list, so a line drawn there was priced from flat task lines, not the calculator): a line drawn is the first beam.
  // Structural Openings is chosen from the same list, or with the Place Structural Opening tool.
  useEffect(() => {
    const startOn = activePhase === 'Tiling & Finishes' ? 'tile-floor-rooms' : activePhase === 'Structural Frame' ? 'sf-steel-calc' : null
    if (!startOn || selectedTaskSubphaseId || boSubPhases.length === 0) return
    const calcSub = getAllSubphasesForPhase(activePhase).find(s => boSubPhases.find(b => b.id === s.id)?.canonical_id === startOn)
    if (calcSub) setSelectedTaskSubphaseId(calcSub.id)
  }, [activePhase, selectedTaskSubphaseId, boSubPhases])

  // Auto-scroll schedule panel to active phase when phase is selected
  useEffect(() => {
    if (scheduleContainerRef.current && panelMode === 'schedule') {
      const phaseElement = scheduleContainerRef.current.querySelector(`[data-phase="${activePhase}"]`)
      if (phaseElement) {
        phaseElement.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }
  }, [activePhase, panelMode])

  /** Return cursor to selection mode without changing the active phase */
  function resetDrawMode() {
    setTool('select')
    setDrawPoints([])
    setIsDrawing(false)
    showToast('Draw mode reset to Selection.')
  }

  // ── New project ────────────────────────────────────────────────────────────
  // ── My Take-offs: the take-offs saved to your account, to open again later ──────────────────────────────────
  // The screen always works on one take-off (kept on this computer and, a couple of seconds after each change, in your account). These put the one on screen safely away and bring another back.

  /** Puts what is on screen into your account now (the automatic save waits a couple of seconds after the last change). */
  async function saveCurrentToCloud(): Promise<boolean> {
    lastSaveError.current = ''
    if (!userId) { lastSaveError.current = 'You are not signed in.'; return false }
    if (isEmptyTakeoff(project)) return true   // nothing started: nothing to keep
    const { error } = await saveTakeoffToSupabase(createClient(), { ...project, updatedAt: new Date().toISOString() }, userId)
    lastSaveError.current = error ?? ''
    return !error
  }

  function resetScreenForOtherTakeoff() {
    setPlanImage(null)
    setCanvasImgSize(null)
    setSheetImageMissing(false)
    setDrawPoints([])
    setIsDrawing(false)
    setSelectedId(null)
    setEditingElement(null)
    setEditingItem(null)
    setPhaseDefaults(null)
    setSelectedElectricPointId(null); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null)
    setAssemblyWindowItemId(null)
    setMeasureDone(null)
    setCalibDrawing(false)
    setCalibPts([])
    setScheduleSheetFilter('all')
    setPanelMode('schedule')
    setZoom(1)
    setPanOffset({ x: 0, y: 0 })
    sheetImageLoadedOnce.current = false
  }

  async function openTakeoffList() {
    setShowTakeoffList(true)
    setTakeoffList(null)
    setTakeoffListError('')
    if (!userId) { setTakeoffListError('Sign in to see your saved take-offs.'); return }
    const saved = await saveCurrentToCloud()
    if (!saved) setTakeoffListError('Could not save this take-off to your account just now, so it may be missing from the list. It is still on this computer.' + (lastSaveError.current ? ' Reason: ' + lastSaveError.current : ''))
    try { setTakeoffList(await listTakeoffSummaries(createClient(), userId)) }
    catch { setTakeoffList([]); setTakeoffListError('Could not load your saved take-offs. Check your connection and try again.') }
  }

  async function openSavedTakeoff(id: string) {
    if (!userId || takeoffBusy) return
    if (id === project.id) { setShowTakeoffList(false); return }
    setTakeoffBusy(true)
    try {
      await saveCurrentToCloud()   // what is on screen is put away first
      const remote = await loadTakeoffFromSupabase(createClient(), id, userId)
      if (!remote) { alert('Could not open that take-off. Check your connection and try again.'); return }
      resetScreenForOtherTakeoff()
      setProject({ ...remote, updatedAt: new Date().toISOString() })
      setShowTakeoffList(false)
      showToast('Opened "' + (remote.name || 'take-off') + '".')
    } finally {
      setTakeoffBusy(false)
    }
  }

  function startBlankTakeoff(name: string) {
    resetScreenForOtherTakeoff()
    setProject({ ...blankProject(), name: name.trim() })
    setShowTakeoffList(false)
    setNewTakeoffName('')
  }

  async function startNewTakeoffFromList() {
    if (takeoffBusy) return
    setTakeoffBusy(true)
    try {
      await saveCurrentToCloud()
      startBlankTakeoff(newTakeoffName)
    } finally {
      setTakeoffBusy(false)
    }
  }

  async function deleteSavedTakeoff(t: TakeoffSummary) {
    if (!userId || takeoffBusy) return
    if (!window.confirm('Delete "' + t.name + '"?\n\nIts drawings, priced items, sheets and plan pictures are removed from your account and from this computer. This cannot be undone.')) return
    setTakeoffBusy(true)
    try {
      await deleteTakeoffProject(createClient(), t.id, userId)
      deleteProjectImages(t.id)
      await deleteProjectPictures(createClient(), userId, t.id)
      setTakeoffList(list => (list ? list.filter(x => x.id !== t.id) : list))
      if (t.id === project.id) startBlankTakeoff('')   // the one on screen was deleted: start a blank one
      showToast('Deleted "' + t.name + '".')
    } finally {
      setTakeoffBusy(false)
    }
  }

  /** Closes the take-off on screen: it is saved to My Take-offs under its name, and the screen is left as a fresh, empty take-off ready for the next job. */
  async function handleClose() {
    if (isEmptyTakeoff(project)) { showToast('This take-off is empty: nothing to close. Use My Take-offs to open a job.'); return }
    const kept = await saveCurrentToCloud()
    if (!kept && !confirm('This take-off could NOT be saved to your account just now, so closing it would lose it.' + (lastSaveError.current ? '\n\nReason: ' + lastSaveError.current : '') + '\n\nClose it anyway?')) return
    const name = project.name.trim() || 'Untitled take-off'
    startBlankTakeoff('')
    showToast(kept ? '"' + name + '" is saved in My Take-offs. Here is a fresh take-off.' : 'Closed without saving.')
  }

  // ── Calibration ────────────────────────────────────────────────────────────
  function applyCalibration() {
    // the real length is typed in millimetres
    const realMm = parseFloat(calibReal)
    const realM = realMm / 1000
    if (isNaN(realMm) || realMm <= 0 || calibPts.length < 2) {
      alert('Draw a line over a known dimension first, then enter its real length.')
      return
    }
    const dx = calibPts[1].x - calibPts[0].x
    const dy = calibPts[1].y - calibPts[0].y
    const pixLen = Math.sqrt(dx * dx + dy * dy)
    const mpp = realM / pixLen
    const lbl = calibLabel || `${realMm}mm ref`
    const n = rescaleActiveSheet(mpp, lbl)
    showToast(`Calibration applied (${lbl}) — ${n} item${n !== 1 ? 's' : ''} recalculated ✓`)
    setShowCalib(false)
    setCalibDrawing(false)
    setCalibPts([])
  }

  // ── Phase summary for schedule panel ──────────────────────────────────────
  /** True when the schedule should list the item: no levels, or all levels asked for, or no drawing (job-wide), or drawn on the showing level */
  function onScheduledLevel(it: TakeoffItem): boolean {
    if (!activeLevelId || scheduleAllLevels) return true
    const lid = itemLevelId(it, project)
    return !it.elementId || !lid || lid === activeLevelId
  }
  const phaseGroups = livePhaseNames.map(ph => ({
    phase: ph,
    items: project.items.filter(it => it.phase === ph && (scheduleSheetFilter === 'all' || itemSheetId(it, project) === scheduleSheetFilter) && onScheduledLevel(it) && !wdItemEmpty(it)),
  })).filter(g => g.items.length > 0)

  // ── Export for quote import ────────────────────────────────────────────────
  function exportForQuote() {
    const { planImageUrl: _, ...rest } = project
    const data = { version: 1, ...rest, items: project.items.filter(it => !it.notEstimated && (!wdItemEmpty(it) || it.symbolSummary || (it.wdSummary && (it.placedOpenings?.length ?? 0) > 0))) }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `takeoff-${project.name.replace(/\s+/g, '-')}.json`
    a.click()
    alert('Take-off exported. Use "📐 Import Take-off" in the New Quote page to import it.')
  }

  // ── Print the drawing (PDF) ───────────────────────────────────────────────
  /** waits until the screen shows the zoom and pan asked for (the picture is taken from what is drawn) */
  async function waitForView(z: number, x: number, y: number) {
    for (let i = 0; i < 60; i++) {
      const v = svgRef.current ? readView(svgRef.current) : null
      if (v && Math.abs(v.z - z) < 1e-9 * Math.max(1, z) && Math.abs(v.x - x) < 0.01 && Math.abs(v.y - y) < 0.01) { await new Promise(r => setTimeout(r, 80)); return }
      await new Promise(r => setTimeout(r, 50))
    }
  }

  /** The PDF of the drawing: the view is moved so the part to print fills the canvas, copied to a picture, and put on the page with the key, the title block and the description of the works; then the screen is put back. No prices. */
  async function buildPrintPdf(o: PrintOptions): Promise<PrintBuilt> {
    const svg = svgRef.current
    if (!svg) throw new Error('The drawing is not showing.')
    const saved = { zoom, pan: panOffset, grid: showGrid, tool, sel: selectedId }
    const imgSize = canvasImgSize
    const iw = imgSize?.w ?? svgSize.w, ih = imgSize?.h ?? svgSize.h
    try {
      clearViewState(); setTool('select'); setShowGrid(true)   // (the grid is on so the wall hatching patterns exist; the grid itself is not printed)
      let region: PrintRegion
      if (o.part === 'view') {
        region = { x: -panOffset.x / zoom, y: -panOffset.y / zoom, w: svgSize.w / zoom, h: svgSize.h / zoom }
        await waitForView(zoom, panOffset.x, panOffset.y)
      } else {
        const z0 = Math.min(svgSize.w / iw, svgSize.h / ih) * 0.95
        const p0 = { x: (svgSize.w - iw * z0) / 2, y: (svgSize.h - ih * z0) / 2 }
        setZoom(z0); setPanOffset(p0)
        await waitForView(z0, p0.x, p0.y)
        if (o.part === 'sheet') region = { x: 0, y: 0, w: iw, h: ih }
        else {
          const box = drawingsBox(svg, imgSize)
          if (!box) throw new Error('There is nothing drawn on this sheet to print.')
          const pad = Math.max(40, Math.max(box.w, box.h) * 0.04)
          region = { x: box.x - pad, y: box.y - pad, w: box.w + 2 * pad, h: box.h + 2 * pad }
          const z1 = Math.min(svgSize.w / region.w, svgSize.h / region.h) * 0.96
          const p1 = { x: (svgSize.w - region.w * z1) / 2 - region.x * z1, y: (svgSize.h - region.h * z1) / 2 - region.y * z1 }
          setZoom(z1); setPanOffset(p1)
          await waitForView(z1, p1.x, p1.y)
        }
      }
      const pic = await rasterise({ svg, planImage, imgSize, region, fade: viewFade, longSide: rasterLongSide(o.paper), withPlan: o.withPlan })

      // what the colours are: the phases drawn on this sheet and level that are showing
      const shown = elementsOnActiveSheet(project).filter(el => !hiddenPhases.has(el.phase))
      const key = TAKEOFF_PHASES.filter(ph => shown.some(e => e.phase === ph)).map(ph => ({ label: ph as string, color: PHASE_COLORS[ph] }))
      const shownIds = new Set(shown.map(e => e.id))
      if (project.items.some(it => it.notEstimated && it.elementId && shownIds.has(it.elementId))) key.push({ label: 'Drawing only (not part of the works)', color: '#9ca3af' })

      // the description of the works, in words, from the take-off (no prices)
      let description = ''
      if (o.description) {
        const lid = activeLevelId
        const items = project.items.filter(it => {
          if (it.notEstimated || wdItemEmpty(it)) return false
          if (o.descriptionOf === 'all') return true
          const sid = itemSheetId(it, project)
          if (sid && sid !== activeSheetId) return false
          const il = itemLevelId(it, project)
          return !lid || !it.elementId || !il || il === lid
        })
        const address = project.siteAddress || project.address || project.client?.address || ''
        description = stripPrices(buildTakeoffScope({ items, jobType: project.jobType, address, makeupName: id => allWallMakeups.find(m => m.id === id)?.name }))   // a printout carries no prices, whatever a calculator's words say
      }

      const sheet = activeSheetId ? sheetName(project, activeSheetId) : ''
      const level = activeLevelId ? levelName(project, activeLevelId) : ''
      const scaleSet = project.sheets?.find(s => s.id === activeSheetId)?.scaleSet !== false
      const title = project.projectName || project.name || project.takeoffRef || ''
      const layout = { paper: o.paper, region: { w: region.w, h: region.h }, mpp: scaleSet ? project.calibration.mpp : 0, scale: o.scale, titleBlock: o.titleBlock, keyRow: o.keyRow }
      const L = printLayout(layout)
      const bytes = await buildTakeoffPdf({
        layout, jpeg: pic.jpeg, company: appSettings?.name || '', title,
        client: project.client?.name, address: project.siteAddress || project.address || project.client?.address || '',
        sheet, level, dateText: printDate(new Date()), key, description,
      })
      return { bytes, fileName: printFileName(title, sheet, level), note: L.note, scaleText: L.scaleText }
    } finally {
      setZoom(saved.zoom); setPanOffset(saved.pan); setShowGrid(saved.grid); setTool(saved.tool); setSelectedId(saved.sel)
    }
  }

  /** Where each added joist of a roof stands, mm along the roof's length from its start (the side the joists are spaced along), nearest the start first */
  function extraJoistAtMm(it: TakeoffItem, el: DrawnElement | undefined): number[] {
    if (!el || it.phase !== 'Roof') return []
    const poly = el.type === 'rect' ? cornersOf(el) : el.points
    if (poly.length < 3) return []
    const b = boxOf(poly), mpp = project.calibration.mpp
    const lenX = lengthAlongX(b.w, b.h, it.joistDir)
    return (it.extraJoists ?? []).filter(j => pointInPolygon(j, poly)).map(j => Math.max(0, Math.round((lenX ? j.x - b.minX : j.y - b.minY) * mpp * 1000))).sort((a, c) => a - c)
  }
  /** What a calculator's panel is given from the drawing, worked out for any item (not only the one selected), for pricing it out of sight when the take-off is sent to a quote */
  function headlessOptsFor(it: TakeoffItem): Partial<AssemblyRenderOpts> {
    const el = it.elementId ? project.elements.find(e => e.id === it.elementId) : undefined
    const isWall = it.phase === 'External Walls' || it.phase === 'Internal Walls & Partitions'
    const box = it.phase === 'Roof' || (it.phase === 'Foundations' && el && el.type !== 'line') ? drawnBoxMm(it) : undefined
    const ap = it.phase === 'Floors & Screeds' && el && el.type !== 'line' ? drawnAreaPerimeter(it) : undefined
    return {
      externalLengthMm: box ? box.lengthMm : ((it.length ?? 0) > 0 ? Math.round((it.length ?? 0) * 1000) : undefined),
      externalWidthMm: box?.widthMm,
      fallDir: it.phase === 'Roof' ? it.fallDir : undefined,
      extraJoists: it.phase === 'Roof' && el ? extraJoistAtMm(it, el).length : undefined,
      extraJoistAt: it.phase === 'Roof' && el ? extraJoistAtMm(it, el) : undefined,
      externalAreaM2: ap?.areaM2,
      externalPerimeterM: ap?.perimeterM,
      variant: it.floorMakeupId === 'cold_flat_roof' && !it.taskSubphaseId ? 'cold' : undefined,
      wallOpenings: isWall && it.elementId ? planWallOpenings(livePlaced, it.elementId, project.calibration.mpp) : undefined,
      structPlan: it.structSummary ? structPlanList() : undefined,
      kitchenPlan: it.kitchenSummary ? kitchenPlan : undefined,
      planOpenings: it.wdScopeSummary ? wdPlanList().filter(o => kindInScope(o.kind, it.wdScopeSummary!)) : undefined,
      noSampleOpenings: it.elementId ? true : undefined,
      initialHeightMm: isWall && (it.wallHeight ?? 0) > 0 ? Math.round((it.wallHeight ?? 0) * 1000) : undefined,
      basics: it.phase === 'Foundations' && el?.type === 'line' ? { widthMm: it.foundationWidth ?? 600, depthMm: it.foundationDepth ?? 1000 } : undefined,
    }
  }

  // ── Send directly to New Quote (no file download) ─────────────────────────
  /** `intoLinked`: send back INTO the saved quote this take-off was opened from (its sub-phases are added to that quote); otherwise a new quote is made */
  async function sendToQuote(intoLinked = false, intoQuoteId?: string) {
    const into = intoQuoteId ?? project.quoteId
    // A wall with a calculator that hasn't been priced would go to the quote as a plain build-up
    // (e.g. the default cavity wall layers) rather than what it's labelled as — say so first.
    // the electrics and plumbing items hold what was placed on the plan: with nothing placed and nothing priced there is nothing to send
    const sendItems = project.items.filter(it => !it.notEstimated && !wdItemEmpty(it) && !((it.plumbSummary && !it.assemblyResult && !it.plumbPoints?.length && !it.plumbPipes?.length && symbolPlumb.length === 0) || (it.electricsSummary && !it.assemblyResult && !it.electricPoints?.length) || (it.boilerSummary && !it.assemblyResult) || (it.drainSummary && !it.assemblyResult && !it.drainPoints?.length)))
    const canonOf = (it: TakeoffItem): string | undefined => { const e = resolveBuiltAssembly(it); return e ? Object.keys(BUILT_ASSEMBLY_CANON_IDS).find(k => BUILT_ASSEMBLY_CANON_IDS[k] === e) : undefined }
    // an item drawn as a calculator that was never Saved & Priced: one priced from the drawing alone is priced here by the calculator itself; the others (rooms and items typed in the calculator) go as a line with no price
    // priced from the plan alone: the drawn-size calculators, and the Windows and Doors ones from the openings placed on it
    const pricedFromPlan = (it: TakeoffItem) => AUTO_PRICE_CALCS.has(canonOf(it) ?? '') || !!it.wdScopeSummary || !!it.kitchenSummary
    const unpriced = sendItems.filter(it => resolveBuiltAssembly(it) && !it.assemblyResult && !pricedFromPlan(it))
    if (unpriced.length > 0 && !window.confirm(
      `${unpriced.length} item${unpriced.length !== 1 ? 's have' : ' has'} a calculator with nothing priced in it yet:\n\n` +
      unpriced.map(it => `• ${it.name}${it.subPhase ? ` (${it.subPhase})` : ''}`).join('\n') +
      `\n\nOpen each one and press Save & Price to send its calculator price. Items you send unpriced reach the quote as a line for that calculator with no price, to be priced there. Send anyway?`
    )) return
    // the plumbing was priced, but the fittings or pipes on the plan have changed since, or the pipework has something the estimator should look at
    const pl = sendItems.find(it => it.plumbSummary)
    const plumbNotes: string[] = []
    if (pl?.assemblyResult && pl.plumbPricedKey !== undefined && pl.plumbPricedKey !== plumbKeyNow) plumbNotes.push('The fittings or pipes on the plan have changed since the plumbing was priced, so the quote would carry the old price. Open the plumbing calculator and Save & Price it again.')
    for (const w of plumbPipeSummary?.warnings ?? []) plumbNotes.push('Heating pipes: ' + w)
    const bo = sendItems.find(it => it.boilerSummary)
    if (bo?.assemblyResult && bo.boilerPricedKey !== undefined && bo.boilerPricedKey !== boilerKeyNow) plumbNotes.push('The radiators on the plan have changed since the boiler was priced: open the heating system and check the boiler size and the number of radiators.')
    // the chambers and gullies were priced, but the ones on the plan have changed since
    const dr = sendItems.find(it => it.drainSummary)
    if (dr?.assemblyResult && dr.drainPricedKey !== undefined && dr.drainPricedKey !== drainKeyNow && !window.confirm('The chambers, manholes and gullies on the plan have changed since they were priced, so the quote would carry the old price. Open the Chambers, Gullies & Connections calculator and Save & Price it again.\n\nSend anyway?')) return
    if (plumbNotes.length > 0 && !window.confirm('Check the plumbing before it goes to the quote:\n\n' + plumbNotes.map(n => '- ' + n).join('\n') + '\n\nSend anyway?')) return
    // the kitchen was priced, but the drawing of it has changed since
    const kt = sendItems.find(it => it.kitchenSummary)
    if (kt?.assemblyResult && kt.kitchenPricedKey !== undefined && kt.kitchenPricedKey !== kitchenKeyNow && !window.confirm('The kitchen on the plan has changed since it was priced, so the quote would carry the old price and wording. Open the Kitchen Installation calculator and Save & Price it again.\n\nSend anyway?')) return
    // the doors or windows were priced, but the ones on the plan have changed since
    const wdStale = sendItems.filter(it => (it.wdScopeSummary || it.wdSummary) && it.assemblyResult && it.wdPricedKey !== undefined && it.wdPricedKey !== wdPlanKey(wdPlanList().filter(o => !it.wdScopeSummary || kindInScope(o.kind, it.wdScopeSummary))))
    if (wdStale.length > 0 && !window.confirm(`The ${wdStale.map(it => it.wdScopeSummary ?? 'windows and doors').join(' and ')} on the plan have changed since they were priced, so the quote would carry the old price and wording. Open the calculator and Save & Price it again.\n\nSend anyway?`)) return
    const { planImageUrl: _, ...rest } = project
    // Priced from the drawing alone and never Saved & Priced: the calculator is run here (out of sight, as the AI quote does) on what is drawn, and its own Save & Price pressed, so the quote gets the calculator's price and not the old build-up
    const autoPriced = new Map<string, { assemblyResult: NonNullable<TakeoffItem['assemblyResult']>; assemblyCalcState?: TakeoffItem['assemblyCalcState']; name: string; roomName?: string; wdPricedKey?: string; kitchenPricedKey?: string }>()
    const toPrice = sendItems.filter(it => !it.assemblyResult && pricedFromPlan(it))
    if (toPrice.length > 0) {
      showToast(`Pricing ${toPrice.length} item${toPrice.length !== 1 ? 's' : ''} with ${toPrice.length !== 1 ? 'their calculators' : 'its calculator'}…`)
      for (const it of toPrice) {
        const canonicalId = canonOf(it)!
        const r = await priceCalculatorHeadless({ canonicalId, calcState: it.assemblyCalcState, labourTrades, renderOpts: headlessOptsFor(it) })
        if (!r) continue
        const { calcState, state: _st, size: _sz, ...res } = r
        autoPriced.set(it.id, { assemblyResult: res, assemblyCalcState: calcState, name: r.name, roomName: r.location || it.roomName, ...(it.kitchenSummary ? { kitchenPricedKey: kitchenKeyNow } : {}), ...(it.wdScopeSummary ? { wdPricedKey: wdPlanKey(wdPlanList().filter(o => kindInScope(o.kind, it.wdScopeSummary!))) } : {}) })
      }
      if (autoPriced.size > 0) setProject(p => ({ ...p, items: p.items.map(it => { const a = autoPriced.get(it.id); return a ? { ...it, ...a } : it }) }))
    }
    // A wall (or other item) switched to a calculator AFTER it was drawn still carries the Build-up Type it started with (the default cavity wall); never priced, it would reach the quote as that cavity wall.
    // Mark it, so the quote makes an unpriced line for the calculator it IS (named and linked to it, at the drawn size) instead.
    // EVERY item that has a calculator is also tied to its Back Office sub-phase here (the quote only reopens a calculator through that link, `boSubPhaseId`): an item that got its calculator through its Build-up Type
    // or a summary item made before Back Office had the sub-phase carries no `taskSubphaseId`, and would reach the quote as an ordinary line with no calculator behind it.
    const missingSub: string[] = []
    const outItems = sendItems.map(it00 => {
      const a = autoPriced.get(it00.id)
      const it0: TakeoffItem = a ? { ...it00, ...a } : it00
      const entry = resolveBuiltAssembly(it0)
      const canonicalId = entry ? Object.keys(BUILT_ASSEMBLY_CANON_IDS).find(k => BUILT_ASSEMBLY_CANON_IDS[k] === entry) : undefined
      if (!canonicalId) return it0
      const own = it0.taskSubphaseId ? boSubPhases.find(sp => sp.id === it0.taskSubphaseId && sp.canonical_id === canonicalId) : undefined
      const sub = own ?? boSubPhases.find(sp => sp.canonical_id === canonicalId)
      const it: TakeoffItem = sub ? { ...it0, taskSubphaseId: sub.id, subPhase: it0.subPhase || sub.name } : it0
      if (!sub) missingSub.push(it0.subPhase || it0.name)
      if (it.assemblyResult) return it
      // never priced and not priced from the drawing alone (or the calculator would not price it): a line for that calculator, with no price, never the Build-up Type the item started with
      return { ...it, unpricedCalc: { canonicalId, name: sub?.name ?? it.subPhase ?? it.name } }
    })
    if (missingSub.length > 0 && !window.confirm(
      `Back Office does not have the sub-phase for ${[...new Set(missingSub)].map(n => '"' + n + '"').join(', ')} yet, so on the quote ${missingSub.length === 1 ? 'it' : 'they'} would not open ${missingSub.length === 1 ? 'its' : 'their'} calculator.\n\nOpen Back Office once so it adds the new sub-phases, then send again. Send anyway?`
    )) return
    // two or more levels: each item drawn on a level carries that level's name, so the quote says which floor it is (a one-level take-off is sent exactly as before)
    const multiLevel = (project.levels?.length ?? 0) > 1
    const outWithLevels = multiLevel ? outItems.map(it => { const lid = itemLevelId(it, project); const nm = lid ? levelName(project, lid) : ''; return nm ? { ...it, levelName: nm } : it }) : outItems
    const data = { version: 1, ...rest, items: outWithLevels }
    sessionStorage.setItem('sbc_takeoff_for_quote', JSON.stringify(data))
    if (intoLinked && into) sessionStorage.setItem('sbc_takeoff_into_quote', into)
    else sessionStorage.removeItem('sbc_takeoff_into_quote')
    router.push('/new-quote')
  }

  /** Send to a saved quote picked in the chooser: the take-off is linked to it (so the next send goes straight back to it) and its sub-phases are added to that quote */
  function sendToSavedQuote(q: { id: string; ref: string }) {
    setSendChooser(false); setSendQuoteSearch('')
    setProject(p => ({ ...p, quoteId: q.id, quoteRef: q.ref }))
    setTimeout(() => sendToQuote(true, q.id), 200)   // a moment for the link to be saved with the take-off before the page changes
  }

  // ── Drawing aids: snapping, typed lengths, undo / redo, copy and rotate ─────────────────────────────
  /** Where the cursor really lands: snapped to a corner, end or mid-point of a drawing on this sheet (within 10 screen pixels), and kept horizontal or vertical from the last point when Ortho is on or Shift is held. */
  /** The grid's spacing in plan pixels: the chosen step, or a multiple of it when that would be too close together to see at this zoom (the lines on screen and the snapping always agree) */
  function gridMinorPx(): number {
    const mpp = project.calibration.mpp || DEFAULT_MPP
    const base = Math.max(0.01, gridStep) / mpp
    for (const f of [1, 2, 5, 10, 20, 50, 100]) if (base * f * zoom >= 8) return base * f
    return base * 100
  }

  /** How far (mm, to the right of the way the line was drawn) a foundation line would have to sit to be centred under the nearest wall: the walls are drawn from their outside face, so a foundation drawn along that face is half a wall thickness off. Null if no wall is within 1.5m. */
  function foundationOffsetToWall(el: DrawnElement): { mm: number; wallName: string } | null {
    const mpp = project.calibration.mpp
    if (!(mpp > 0) || el.type !== 'line' || el.points.length < 2) return null
    // the middle of the foundation's longest side, and which way is right of it
    let bi = 0, bl = -1
    for (let i = 0; i + 1 < el.points.length; i++) { const l = Math.hypot(el.points[i + 1].x - el.points[i].x, el.points[i + 1].y - el.points[i].y); if (l > bl) { bl = l; bi = i } }
    const a = el.points[bi], b = el.points[bi + 1]
    if (!(bl > 0)) return null
    const T = { x: (b.x - a.x) / bl, y: (b.y - a.y) / bl }, N = { x: -T.y, y: T.x }
    const M = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    let found: { off: number; q: TakeoffPoint; w: DrawnElement } | null = null
    for (const w of [...wallsOnSheet(), ...ghostWalls()]) {
      const ws = wallSpecFor(w)
      if (!ws) continue
      const closed = w.type !== 'line'
      const wd = wallDrawing(w.type === 'rect' ? cornersOf(w) : w.points, ws.spec, mpp, wallPaintOpts(w, ws))
      const loc = wd ? locateOnPath(wd.centre, closed, M) : null
      if (loc && (!found || loc.off < found.off)) found = { off: loc.off, q: { x: loc.x, y: loc.y }, w }
    }
    if (!found || found.off * mpp > 1.5) return null
    return { mm: Math.round(((found.q.x - M.x) * N.x + (found.q.y - M.y) * N.y) * mpp * 1000), wallName: project.items.find(it => it.elementId === found!.w.id)?.name ?? found.w.label }
  }

  /** The wall side nearest a point (within a few pixels): which wall and which side of it. */
  function nearestWallSide(pt: TakeoffPoint): { el: DrawnElement; idx: number } | null {
    let best: { el: DrawnElement; idx: number; off: number } | null = null
    for (const el of wallsOnSheet()) {
      const pts = el.type === 'rect' ? cornersOf(el) : el.points
      const n = pts.length
      const count = el.type === 'line' ? n - 1 : n
      for (let i = 0; i < count; i++) {
        const a = pts[i], b = pts[(i + 1) % n]
        const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy
        const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / l2))
        const off = Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy))
        if (!best || off < best.off) best = { el, idx: i, off }
      }
    }
    return best && best.off <= 24 / zoom ? { el: best.el, idx: best.idx } : null
  }

  /** Join Corner: click one wall near the corner, then the other. Both are extended or trimmed so they meet exactly where their lines cross; the walls already joined to the ends that move come along. */
  function joinClick(pt: TakeoffPoint) {
    const mpp = project.calibration.mpp
    const hit = nearestWallSide(pt)
    if (!hit) { showToast('Click on a wall near the corner (the walls must be in External Walls or Internal Walls & Partitions)'); return }
    if (hit.el.type !== 'line') { showToast('A rectangle or polygon wall cannot be joined as one: select it and press "Split into separate walls" first'); return }
    if (!joinFirst) { setJoinFirst({ id: hit.el.id, idx: hit.idx }); showToast('Now click the other wall at the corner'); return }
    const A = project.elements.find(e => e.id === joinFirst.id)
    if (!A) { setJoinFirst(null); return }
    if (A.id === hit.el.id) { showToast('Pick a different wall for the other side of the corner'); return }
    joinWalls(A, joinFirst.idx, hit.el, hit.idx)
  }

  /** Join two walls at the corner where their lines cross (the two sides given): shared by the Join Corner tool and the Shift-select Join button */
  function joinWalls(A: DrawnElement, aIdx: number, B: DrawnElement, bIdx: number) {
    const mpp = project.calibration.mpp
    const res = joinCorner(A.points, aIdx, B.points, bIdx, 3 / (mpp || DEFAULT_MPP))
    if (!res.ok) {
      showToast(res.reason === 'parallel' ? 'Those two walls run parallel, so they never meet' : res.reason === 'cross' ? 'Those two walls already cross each other: pick the wall that should stop, and the wall it stops against' : 'Those walls are too far from meeting (the end would move over 3 m): pick the two walls that meet')
      setJoinFirst(null); setJoinPair(null)
      return
    }
    // A T: the wall that stops ends at the NEAR FACE of the wall it stops against (the face on the side it comes from), not on the line that wall was drawn along. That line may be its centre, or its outside face, or
    // whichever edge it was drawn on a construction line, so ending there runs the partition on through half or all of the other wall's thickness (it showed as one wall overshooting the other). The face comes from the
    // held wall's real thickness and where its drawn line sits (as it is painted), so an outside wall's near face for a partition inside is its inside face, as when the partition is drawn there with Snap on.
    let P = res.point
    let aMoved = res.aMoved, bMoved = res.bMoved
    if (res.aHold !== res.bHold) {
      const held = res.aHold ? A : B, mover = res.aHold ? B : A, hSeg = res.aHold ? aIdx : bIdx, mSeg = res.aHold ? bIdx : aIdx
      const moveIdx = res.aHold ? res.bIdx : res.aIdx
      const w = wallSpecFor(held)
      const h0 = held.points[hSeg], h1 = held.points[hSeg + 1]
      const band = w && h0 && h1 ? wallBand([h0, h1], w.spec, mpp, { ref: w.ref, closed: false, flip: wallPaintOpts(held, w).flip }) : null
      if (band) {
        const m0 = mover.points[mSeg], m1 = mover.points[mSeg + 1]
        const farEnd = mover.points[moveIdx === mSeg ? mSeg + 1 : mSeg]
        // the two faces of the held wall along this side, and the one nearer the end of the partition that stays put (the side it comes from)
        const faces = [band.lo, band.hi].map(off => offsetPolyline([h0, h1], off, false))
        const dist = (face: TakeoffPoint[]) => {
          const [f0, f1] = face
          const dx = f1.x - f0.x, dy = f1.y - f0.y, l2 = dx * dx + dy * dy
          const tt = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((farEnd.x - f0.x) * dx + (farEnd.y - f0.y) * dy) / l2))
          return Math.hypot(farEnd.x - (f0.x + tt * dx), farEnd.y - (f0.y + tt * dy))
        }
        const face = faces.filter(fc => fc.length >= 2).sort((a, b) => dist(a) - dist(b))[0]
        if (face) {
          const rx = m1.x - m0.x, ry = m1.y - m0.y, sx = face[1].x - face[0].x, sy = face[1].y - face[0].y
          const det = rx * sy - ry * sx
          if (Math.abs(det) > 1e-9) {
            const tt = ((face[0].x - m0.x) * sy - (face[0].y - m0.y) * sx) / det
            P = { x: m0.x + tt * rx, y: m0.y + tt * ry }
            const end = mover.points[moveIdx]
            if (res.aHold) bMoved = Math.hypot(P.x - end.x, P.y - end.y); else aMoved = Math.hypot(P.x - end.x, P.y - end.y)
          }
        }
      }
    }
    if (aMoved < 0.5 && bMoved < 0.5) { showToast('Those walls already meet'); setJoinFirst(null); setJoinPair(null); return }
    const aOrig = A.points[res.aIdx], bOrig = B.points[res.bIdx]
    const others = wallsOnSheet().filter(w => w.id !== A.id && w.id !== B.id)
    // a T: the wall that runs on through stays where it is; only the wall that stops against it has an end to move
    const aLinks = res.aHold ? [] : buildDragLinks(A, res.aIdx, others, 3), bLinks = res.bHold ? [] : buildDragLinks(B, res.bIdx, others, 3)
    setProject(prev => {
      const elements = prev.elements.map(e => {
        if (e.id === A.id) return res.aHold ? e : { ...e, points: e.points.map((p, i) => (i === res.aIdx ? { x: P.x, y: P.y } : p)) }
        if (e.id === B.id) return res.bHold ? e : { ...e, points: e.points.map((p, i) => (i === res.bIdx ? { x: P.x, y: P.y } : p)) }
        const mine = [...aLinks.filter(l => l.elId === e.id).map(l => ({ l, dx: P.x - aOrig.x, dy: P.y - aOrig.y })), ...bLinks.filter(l => l.elId === e.id).map(l => ({ l, dx: P.x - bOrig.x, dy: P.y - bOrig.y }))]
        if (mine.length === 0) return e
        const pts = e.points.map(p => ({ ...p }))
        for (const { l, dx, dy } of mine) if (pts[l.k]) pts[l.k] = applyLink(l, dx, dy)
        return { ...e, points: pts }
      })
      return { ...prev, elements, items: recalcItemsForMpp(prev.items, elements, prev.calibration.mpp, activeSheetElementIds(prev)) }
    })
    setJoinFirst(null); setJoinPair(null)
    const m = (px: number) => (px * mpp).toFixed(2)
    showToast(res.aHold || res.bHold ? `T joined: the wall that stops moved ${m(res.aHold ? bMoved : aMoved)} m to meet the other, which stays where it is. Ctrl+Z undoes it.` : `Corner joined (one wall moved ${m(aMoved)} m, the other ${m(bMoved)} m). Ctrl+Z undoes it.`)
  }

  /** the first wall picked for a Join Corner, picked out in orange */
  function renderJoinPick() {
    if (joinPair) {
      const A = project.elements.find(e => e.id === joinPair.aId), B = project.elements.find(e => e.id === joinPair.bId)
      if (!A || !B) return null
      const seg = (el: DrawnElement, i: number) => { const a = el.points[i], b = el.points[i + 1]; return a && b ? (
        <g key={el.id}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f97316" strokeWidth={7 / zoom} strokeOpacity={0.55} strokeLinecap="round" />
          <circle cx={a.x} cy={a.y} r={5 / zoom} fill="#fff" stroke="#f97316" strokeWidth={2 / zoom} />
          <circle cx={b.x} cy={b.y} r={5 / zoom} fill="#fff" stroke="#f97316" strokeWidth={2 / zoom} />
        </g>) : null }
      return <g style={{ pointerEvents: 'none' }}>{seg(A, joinPair.aIdx)}{seg(B, joinPair.bIdx)}</g>
    }
    if (tool !== 'join' || !joinFirst) return null
    const el = project.elements.find(e => e.id === joinFirst.id)
    if (!el) return null
    const a = el.points[joinFirst.idx], b = el.points[joinFirst.idx + 1]
    if (!a || !b) return null
    return (
      <g style={{ pointerEvents: 'none' }}>
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f97316" strokeWidth={7 / zoom} strokeOpacity={0.55} strokeLinecap="round" />
        <circle cx={a.x} cy={a.y} r={5 / zoom} fill="#fff" stroke="#f97316" strokeWidth={2 / zoom} />
        <circle cx={b.x} cy={b.y} r={5 / zoom} fill="#fff" stroke="#f97316" strokeWidth={2 / zoom} />
      </g>
    )
  }

  /** the walls (lines, polygons, rectangles) on the showing sheet */
  function wallsOnSheet(): DrawnElement[] {
    return elementsOnActiveSheet(project).filter(el => (el.phase === 'External Walls' || el.phase === 'Internal Walls & Partitions') && !hiddenPhases.has(el.phase))
  }
  /** the walls of the ghost level (the level below, or above the lowest level): not drawn on or snapped to, but a foundation lines up under them */
  function ghostWalls(): DrawnElement[] {
    return elementsOnGhostLevel(project).filter(el => (el.phase === 'External Walls' || el.phase === 'Internal Walls & Partitions') && !hiddenPhases.has(el.phase))
  }
  /** the points of other walls that come along when this wall (or one of its corners) is dragged: joined corners and tees. Hold Alt to move a wall on its own. */
  function linksForDrag(el: DrawnElement, vertexIndex: number | undefined, alt: boolean): DragLink[] {
    if (alt || (el.phase !== 'External Walls' && el.phase !== 'Internal Walls & Partitions')) return []
    // a partition never drags the outside walls with it (it only meets them): an internal wall carries only other internal walls joined to it; an outside wall carries what is joined to it, partitions included
    const others = wallsOnSheet().filter(w => el.phase === 'Internal Walls & Partitions' ? w.phase === 'Internal Walls & Partitions' : true)
    return buildDragLinks(el, vertexIndex, others, 3)
  }

  /**
   * The INSIDE face of the external walls, for an internal wall to snap to: a partition in a room ends on the inside of the outside wall (flush with its inner skin), not on the line the outside wall was drawn along (its outside face).
   * Taken along each run of joined walls, so the corners are the inside corners of the room. segments = the sides of the inside face, corners = its corners (snap points).
   */
  function insideFaces(skipId?: string): { segments: [TakeoffPoint, TakeoffPoint][]; corners: TakeoffPoint[] } {
    const mpp = project.calibration.mpp
    const segments: [TakeoffPoint, TakeoffPoint][] = []
    const corners: TakeoffPoint[] = []
    if (!(mpp > 0)) return { segments, corners }
    const pieces: { id: string; points: TakeoffPoint[]; closed: boolean; flip: boolean; group: string; reachPx?: number }[] = []
    const kinds = new Map<string, NonNullable<ReturnType<typeof wallSpecFor>>>()
    for (const el of wallsOnSheet()) {
      if (el.phase !== 'External Walls' || el.id === skipId) continue
      const w = wallSpecFor(el)
      if (!w) continue
      const group = `2-ext|${w.ref}|${JSON.stringify(w.spec.layers)}`
      pieces.push({ id: el.id, points: el.type === 'rect' ? cornersOf(el) : el.points, closed: el.type !== 'line', flip: paintFlip(el, w), group, reachPx: (1.5 * totalMm(w.spec.layers)) / (mpp * 1000) })
      kinds.set(group, w)
    }
    for (const ch of chainWalls(pieces, 3)) {
      const w = kinds.get(ch.group)
      const band = w ? wallBand(ch.points, w.spec, mpp, { ref: w.ref, closed: ch.closed, flip: ch.flip }) : null
      if (!w || !band) continue
      const line = offsetPolyline(ch.points, band.inside === 1 ? band.hi : band.lo, ch.closed)
      const n = line.length
      for (let i = 0; i < (ch.closed ? n : n - 1); i++) segments.push([line[i], line[(i + 1) % n]])
      corners.push(...line)
    }
    return { segments, corners }
  }

  /**
   * Both faces of the internal walls (partitions), for a floor drawn in a room to snap to: a screed, a block and beam floor or an underfloor heating zone stops at the face of a partition, not on the line it was drawn along (its middle).
   * Taken along each run of joined partitions, like insideFaces.
   */
  function partitionFaces(): { segments: [TakeoffPoint, TakeoffPoint][]; corners: TakeoffPoint[] } {
    const mpp = project.calibration.mpp
    const segments: [TakeoffPoint, TakeoffPoint][] = []
    const corners: TakeoffPoint[] = []
    if (!(mpp > 0)) return { segments, corners }
    const pieces: { id: string; points: TakeoffPoint[]; closed: boolean; flip: boolean; group: string; reachPx?: number }[] = []
    const kinds = new Map<string, NonNullable<ReturnType<typeof wallSpecFor>>>()
    for (const el of wallsOnSheet()) {
      if (el.phase !== 'Internal Walls & Partitions') continue
      const w = wallSpecFor(el)
      if (!w) continue
      const group = `1-int|${w.ref}|${JSON.stringify(w.spec.layers)}`
      pieces.push({ id: el.id, points: el.type === 'rect' ? cornersOf(el) : el.points, closed: el.type !== 'line', flip: paintFlip(el, w), group, reachPx: (1.5 * totalMm(w.spec.layers)) / (mpp * 1000) })
      kinds.set(group, w)
    }
    for (const ch of chainWalls(pieces, 3)) {
      const w = kinds.get(ch.group)
      const band = w ? wallBand(ch.points, w.spec, mpp, { ref: w.ref, closed: ch.closed, flip: ch.flip }) : null
      if (!w || !band) continue
      for (const off of [band.lo, band.hi]) {
        const line = offsetPolyline(ch.points, off, ch.closed)
        const n = line.length
        for (let i = 0; i < (ch.closed ? n : n - 1); i++) segments.push([line[i], line[(i + 1) % n]])
        corners.push(...line)
      }
    }
    return { segments, corners }
  }

  /** the floors that stop at the inside of the outside walls and at the faces of the partitions: a screed, block and beam floor or underfloor heating zone (a line, polygon, rectangle or floor area) */
  function floorFaceSnap(t: DrawingTool, phase: string, elId?: string): boolean {
    if (kitchenDraw && t === 'line') return true
    if (pipeDraw || roomDraw) return false
    if (t === 'floor') return true
    if (phase === 'Floors & Screeds' || phase === 'Tiling & Finishes') return t === 'line' || t === 'polygon' || t === 'rect'
    if (phase === 'Plumbing & Heating') {
      // underfloor heating zones are areas; a line here is a pipe, unless it is being drawn (or is) an outline for the Underfloor Heating calculator
      const subId = elId ? project.items.find(it => it.elementId === elId)?.taskSubphaseId : selectedTaskSubphaseId
      return t === 'polygon' || t === 'rect' || (t === 'line' && !!subId && boSubPhases.find(b => b.id === subId)?.canonical_id === 'plumb-ufh')
    }
    return false
  }

  /** while a heating pipe is drawn the cursor snaps to radiators, the boiler and other pipes first, then to the usual things */
  function drawingPoint(raw: TakeoffPoint): SnapResult {
    const base = drawingPointBase(raw)
    // a drain run starts, bends and ends exactly on a chamber, manhole, gully or connection that is placed within the snap radius (ahead of the usual snaps)
    if (snapOn && tool === 'line' && !pipeDraw && activePhase === 'Drainage & Services') {
      const d = drainSnapPoint(base.pt) ?? drainSnapPoint(raw)
      if (d) return { pt: d, kind: 'end', target: d }
    }
    if (!(pipeDraw && tool === 'line' && snapOn)) return base
    const s = pipeSnapPoint(base.pt) ?? pipeSnapPoint(raw)
    return s ? { pt: s, kind: 'end', target: s } : base
  }

  function drawingPointBase(raw: TakeoffPoint): SnapResult {
    const drawingTool = tool === 'line' || tool === 'polygon' || tool === 'rect' || tool === 'floor' || tool === 'measure' || tool === 'click' || tool === 'guide' || calibDrawing
    const ortho = orthoOn || shiftHeld
    if (!drawingTool || (!snapOn && !ortho && !gridSnap)) return { pt: raw, kind: 'none' }
    const polyMode = tool === 'line' || tool === 'polygon' || tool === 'measure' || (tool === 'guide' && guideMode === 'angle') || (tool === 'floor' && floorDrawMode === 'polygon')
    const last = calibDrawing
      ? (calibPts.length === 1 ? calibPts[0] : undefined)
      : (isDrawing && polyMode && drawPoints.length > 0 ? drawPoints[drawPoints.length - 1] : undefined)
    // drawing an internal wall: it snaps to the INSIDE face of the outside walls (and to the corners of the room), not to the line the outside walls were drawn along
    const floorSnap = snapOn && (floorFaceSnap(tool, activePhase) || (!!roomDraw && (tool === 'line' || tool === 'rect' || tool === 'polygon')))   // a drawn room and a room edge sit between the walls, like a floor
    const inside = snapOn && ((activePhase === 'Internal Walls & Partitions' && (tool === 'line' || tool === 'polygon')) || floorSnap) ? insideFaces() : null
    // a floor also snaps to both faces of the partitions (not the line they were drawn along)
    const parts = floorSnap ? partitionFaces() : null
    const anchors = snapOn
      ? [...anchorsFor(elementsOnActiveSheet(project).filter(el => !hiddenPhases.has(el.phase) && !(inside && el.phase === 'External Walls') && !(parts && el.phase === 'Internal Walls & Partitions')), drawPoints.slice(0, -1)), ...(inside ? inside.corners.map(c => ({ ...c, kind: 'end' as const })) : []), ...(parts ? parts.corners.map(c => ({ ...c, kind: 'end' as const })) : [])]
      : []
    const segs = snapOn ? [...segmentsFor(wallsOnSheet().filter(w => !(inside && w.phase === 'External Walls') && !(parts && w.phase === 'Internal Walls & Partitions'))), ...(inside ? inside.segments : []), ...(parts ? parts.segments : [])] : undefined
    // an outside wall drawn on an upper level also snaps to the corners and lines of the outside walls of the level below, so a first floor goes exactly over the ground floor
    const below = snapOn && activePhase === 'External Walls' && (tool === 'line' || tool === 'polygon' || tool === 'rect') ? lowerOuterWalls() : []
    // construction guides: the lines themselves (anywhere along them) and where they cross (a guide being dragged is not snapped to)
    const gp = snapOn ? guideSnapParts(guideDragRef.current?.id) : null
    return snapPoint(raw, { anchors: [...(below.length ? [...anchors, ...anchorsFor(below)] : anchors), ...(gp ? gp.anchors : [])], last, radius: snapPx / zoom, snap: snapOn, ortho, grid: gridSnap ? { stepPx: gridMinorPx() } : undefined, segments: gp || below.length ? [...(below.length ? [...(segs ?? []), ...segmentsFor(below)] : (segs ?? [])), ...(gp ? gp.segments : [])] : segs })
  }

  /** a point snapped to the faces and corners of the walls: for a drawn room's corner being dragged */
  function roomSnapPoint(raw: TakeoffPoint): TakeoffPoint {
    if (!snapOn) return raw
    const a = insideFaces(), b = partitionFaces()
    return snapPoint(raw, { anchors: [...a.corners, ...b.corners].map(c => ({ ...c, kind: 'end' as const })), radius: snapPx / zoom, snap: true, ortho: false, segments: [...a.segments, ...b.segments] }).pt
  }

  /** Typing a length is on while a line, polygon, rectangle or floor is being drawn (not the measure tool or calibration). */
  function typedAllowed() {
    return isDrawing && drawPoints.length > 0 && !calibDrawing && (tool === 'line' || tool === 'polygon' || tool === 'rect' || tool === 'floor')
  }

  /** Enter after typing: a length places the next point that far from the last one, the way the cursor points; "4.5x3" completes a rectangle. */
  function commitTyped() {
    const parsed = parseTyped(typed)
    if (!parsed) { showToast('Type a length in metres, like 3.45 (or 4.5x3 for a rectangle)'); return }
    if (project.sheets?.find(s => s.id === activeSheetId)?.scaleSet === false) { showToast('Set the scale for this sheet first: a typed length needs it'); return }
    const mpp = project.calibration.mpp
    const isRect = tool === 'rect' || (tool === 'floor' && floorDrawMode === 'rect')
    if (isRect) {
      if (parsed.b === undefined) { showToast('Type the width and height, like 4.5x3'); return }
      finishElement('rect', [drawPoints[0], rectCornerAt(drawPoints[0], mousePos, parsed.a, parsed.b, mpp)], tool === 'floor')
      setTyped('')
      return
    }
    if (parsed.b !== undefined) { showToast('Type just one length here, like 3.45'); return }
    const last = drawPoints[drawPoints.length - 1]
    const np = pointAtDistance(last, mousePos, parsed.a, mpp)
    if (!np) { showToast('Move the cursor the way the line should run, then type its length'); return }
    setDrawPoints(prev => [...prev, np])
    setTyped('')
  }

  /** Enter on its own finishes a line, polygon or floor (the same as a double-click). */
  function finishFromKeys() {
    if (tool === 'rect' || (tool === 'floor' && floorDrawMode === 'rect')) return
    const pts = [...drawPoints]
    if (tool === 'floor') {
      if (pts.length < 3) { showToast('A floor needs at least three corners'); return }
      finishElement('polygon', pts, true)
    } else {
      if (pts.length < 2) { showToast('Click the next point first'); return }
      finishElement(tool as 'line' | 'polygon', pts)
    }
    setTyped('')
  }

  /** Undo: while drawing it takes back the last point; otherwise it goes back one step in the drawings and items. */
  function undoDrawing() {
    if (isDrawing && drawPoints.length > 0 && tool !== 'measure') {
      setDrawPoints(p => p.slice(0, -1))
      if (drawPoints.length <= 1) setIsDrawing(false)
      setTyped('')
      return
    }
    const h = historyRef.current
    const snap = h ? undoStep(h, { elements: project.elements, items: project.items }) : null
    if (!snap) { showToast('Nothing to undo'); return }
    restoreDrawings(snap)
  }
  function redoDrawing() {
    const h = historyRef.current
    const snap = h ? redoStep(h, { elements: project.elements, items: project.items }) : null
    if (!snap) { showToast('Nothing to redo'); return }
    restoreDrawings(snap)
  }
  function restoreDrawings(snap: { elements: DrawnElement[]; items: TakeoffItem[] }) {
    setProject(p => ({ ...p, elements: snap.elements, items: snap.items }))
    setMulti([]); setJoinPair(null)
    setSelectedId(null); setEditingElement(null); setEditingItem(null); setSelectedElectricPointId(null); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null)
    setHistoryTick(t => t + 1)
  }

  /** Copy the selected drawing and its priced item: the copy is a little down and to the right, selected, ready to drag into place. */
  function duplicateSelected() {
    const el = selectedId ? project.elements.find(e => e.id === selectedId) : undefined
    if (!el) { showToast('Select a drawing first, then copy it'); return }
    const item = project.items.find(it => it.elementId === el.id && !it.electricsSummary && !it.plumbSummary && !it.drainSummary && !it.kitchenSummary)
    const off = 30 / zoom
    const copy: DrawnElement = { ...el, id: uid(), points: el.points.map(p => ({ ...p, x: p.x + off, y: p.y + off })), tagDx: undefined, tagDy: undefined }
    const copyItem: TakeoffItem | null = item ? { ...item, id: uid(), elementId: copy.id } : null
    setProject(p => ({ ...p, elements: [...p.elements, copy], items: copyItem ? [...p.items, copyItem] : p.items }))
    setSelectedId(copy.id)
    showToast('Copied. The copy is selected: drag it into place.')
  }

  /** Moves what is picked by a small exact step with the arrow keys: a picked drawing (the walls joined to it come along, as when it is dragged), an electrical point, or a door or window along its wall. mm is the step. */
  function nudgeSelected(key: string, mm: number): boolean {
    const mpp = project.calibration.mpp
    if (!(mpp > 0)) return false
    const d = mm / (mpp * 1000)
    const ux = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0, uy = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0
    if (multiThings.length) { nudgeSelection(ux * d, uy * d); return true }
    if (selectedSymbol) {
      patchSymbol(selectedSymbol.id, { x: selectedSymbol.x + ux * d, y: selectedSymbol.y + uy * d })
      return true
    }
    if (selectedKitchenId && (kitchenRunsShowing.some(q => q.id === selectedKitchenId) || kitchenPointsShowing.some(q => q.id === selectedKitchenId))) {
      moveKitchenThing(selectedKitchenId, ux * d, uy * d)
      return true
    }
    if (selectedElectricPointId && electricPoints.some(q => q.id === selectedElectricPointId)) {
      const id = selectedElectricPointId
      changeElectricPoints(pts => pts.map(q => (q.id === id ? { ...q, x: q.x + ux * d, y: q.y + uy * d } : q)))
      return true
    }
    if (selectedDrainPointId && drainPoints.some(q => q.id === selectedDrainPointId)) {
      const id = selectedDrainPointId
      const q = drainPoints.find(r => r.id === id)
      if (q) moveDrainPoint(id, q.x + ux * d, q.y + uy * d)
      return true
    }
    if (selectedPlumbPipeId && plumbPipes.some(q => q.id === selectedPlumbPipeId)) {
      const id = selectedPlumbPipeId
      changePlumbItem(it => ({ ...it, plumbPipes: (it.plumbPipes ?? []).map(q => (q.id === id ? { ...q, points: q.points.map(p => ({ x: p.x + ux * d, y: p.y + uy * d })) } : q)) }))
      return true
    }
    if (selectedPlumbPointId && plumbPoints.some(q => q.id === selectedPlumbPointId)) {
      const id = selectedPlumbPointId
      changePlumbPoints(pts => pts.map(q => (q.id === id ? { ...q, x: q.x + ux * d, y: q.y + uy * d } : q)))
      return true
    }
    if (selectedOpeningId) {
      const o = allPlaced.find(q => q.id === selectedOpeningId)
      const wall = o && project.elements.find(e => e.id === o.wallId)
      const g = wall && wallGeometry(wall)
      const here = o && g ? pointAtDist(g.path, g.closed, o.distPx) : null
      if (!o || !g || !here) return false
      const along = ux * here.tx + uy * here.ty   // which way along the wall this arrow points
      if (Math.abs(along) < 0.3) return false
      moveOpeningAlong(o.id, o.distPx * mpp * 1000 + (along > 0 ? mm : -mm))
      return true
    }
    const el = selectedId ? project.elements.find(e => e.id === selectedId) : undefined
    if (!el || !onActiveSheet(el, project) || !onActiveLevel(el, project) || hiddenPhases.has(el.phase)) return false
    const links = linksForDrag(el, undefined, false)
    setProject(prev => {
      const elements = prev.elements.map(e => {
        if (e.id === el.id) return { ...e, points: e.points.map(p => ({ x: p.x + ux * d, y: p.y + uy * d })) }
        const mine = links.filter(l => l.elId === e.id)
        if (mine.length === 0) return e
        const pts = e.points.map(p => ({ ...p }))
        for (const l of mine) if (pts[l.k]) pts[l.k] = applyLink(l, ux * d, uy * d)
        return { ...e, points: pts }
      })
      return { ...prev, elements, items: recalcItemsForMpp(prev.items, elements, prev.calibration.mpp, new Set([el.id, ...links.map(l => l.elId)])) }
    })
    return true
  }

  /** Turns the picked outside wall over: the wall builds to the other side of the line (so the brick face and the rendered face swap sides). */
  function flipSelectedWall() {
    const el = selectedId ? project.elements.find(e => e.id === selectedId) : undefined
    const item = el ? project.items.find(it => it.elementId === el.id) : undefined
    if (!el || !item) { showToast('Pick a wall first, then flip it'); return }
    if (el.phase !== 'External Walls' || el.type !== 'line') { showToast(el.phase === 'Internal Walls & Partitions' ? 'A partition is drawn centred on its line, so there is nothing to flip' : 'Only an outside wall drawn as a line can be flipped'); return }
    setProject(p => ({ ...p, items: p.items.map(it => (it.elementId === el.id ? { ...it, wallFlip: !it.wallFlip } : it)) }))
    showToast('Wall flipped to the other side of its line')
  }

  /** Turn the selected drawing about its middle (clockwise is positive). With no angle it asks. */
  function rotateSelected(deg: number | null) {
    const el = selectedId ? project.elements.find(e => e.id === selectedId) : undefined
    if (!el) { showToast('Select a drawing first, then rotate it'); return }
    let d = deg
    if (d === null) {
      const a = window.prompt('Turn the selected drawing by how many degrees? Clockwise is positive, anticlockwise negative.', '90')
      if (a === null) return
      d = parseFloat(a)
      if (!Number.isFinite(d) || d === 0) return
    }
    const turned = rotateShape(el, d)
    setProject(p => {
      const elements = p.elements.map(e => (e.id === el.id ? { ...e, type: turned.type, points: turned.points } : e))
      return { ...p, elements, items: recalcItemsForMpp(p.items, elements, p.calibration.mpp, new Set([el.id])) }
    })
  }

  // Undo history: the drawings and items, one step per burst of changes. It starts again for another take-off or when the sheets change (a deleted sheet's drawings must not come back without it).
  const historyKey = project.id + '|' + (project.sheets ?? []).map(s => s.id).join(',') + '|' + (project.levels ?? []).map(l => l.id).join(',')
  useEffect(() => {
    const cur = { elements: project.elements, items: project.items }
    if (!historyRef.current) { historyRef.current = newHistory(cur, historyKey); return }
    if (observeHistory(historyRef.current, cur, historyKey, Date.now(), (a, b) => a.elements === b.elements && a.items === b.items)) setHistoryTick(t => t + 1)
  }, [project.elements, project.items, historyKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // picking a drawing or a placed opening lets go of a picked electrical point (so Delete takes away only what is picked)
  useEffect(() => { if (selectedId || selectedOpeningId) { setSelectedElectricPointId(null); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null) } }, [selectedId, selectedOpeningId])

  // ── Selecting several things (lib/takeoff-select.ts): Shift-click, a Shift-dragged box, the Select menu or Ctrl+A ───────────────
  /** everything on the showing sheet and level that can be picked (hidden phases and hidden symbols are left out) */
  function selectables(): Selectable[] {
    const out: Selectable[] = []
    const shown = (ph: string) => !hiddenPhases.has(ph as TakeoffPhase)
    const mpp = project.calibration.mpp
    const here = (x: { sheetId?: string; levelId?: string }) => onActiveSheet(x, project) && onActiveLevel(x, project)
    const els = elementsOnActiveSheet(project).filter(el => shown(el.phase))
    for (const el of els) {
      const it = project.items.find(i => i.elementId === el.id)
      out.push({ key: 'el:' + el.id, kind: 'el', id: el.id, points: el.type === 'rect' ? cornersOf(el) : el.points, closed: el.type !== 'line', phase: el.phase, type: ['el', el.phase, it?.taskSubphaseId ?? it?.floorMakeupId ?? it?.demoSubphaseId ?? ''].join('|') })
    }
    for (const o of livePlaced) {
      const wall = els.find(e => e.id === o.wallId)
      const phase = o.kind === STRUCTURAL_KIND ? 'Structural Frame' : 'Windows & Doors'
      const g = wall && shown(phase) ? wallGeometry(wall) : null
      const at = g ? pointAtDist(g.path, g.closed, o.distPx) : null
      if (!at || !(mpp > 0)) continue
      const half = o.widthMm / 2000 / mpp
      out.push({ key: 'op:' + o.id, kind: 'op', id: o.id, points: [{ x: at.x - at.tx * half, y: at.y - at.ty * half }, { x: at.x + at.tx * half, y: at.y + at.ty * half }], phase, type: 'op|' + o.kind })
    }
    if (viewSymbols && mpp > 0) for (const s of symbolsShowing) {
      const w = s.widthMm / 2000 / mpp, d = s.depthMm / 2000 / mpp, r = (s.rot * Math.PI) / 180, c = Math.cos(r), n = Math.sin(r)
      out.push({ key: 'sym:' + s.id, kind: 'sym', id: s.id, points: [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, y]) => ({ x: s.x + x * c - y * n, y: s.y + x * n + y * c })), closed: true, phase: 'Joinery & Fixtures', type: 'sym|' + s.typeId })
    }
    const point = (kind: Selectable['kind'], q: { id: string; x: number; y: number }, phase: string, type: string) => out.push({ key: kind + ':' + q.id, kind, id: q.id, points: [{ x: q.x, y: q.y }], phase, type: kind + '|' + type })
    if (shown('Electrics')) for (const q of electricPoints.filter(here)) point('elec', q, 'Electrics', q.typeId)
    if (shown('Plumbing & Heating')) {
      for (const q of plumbPoints.filter(here)) point('plumb', q, 'Plumbing & Heating', q.typeId)
      for (const q of plumbPipesShowing) out.push({ key: 'pipe:' + q.id, kind: 'pipe', id: q.id, points: q.points, phase: 'Plumbing & Heating', type: 'pipe' })
    }
    if (shown('Drainage & Services')) for (const q of drainShowing) point('drain', q, 'Drainage & Services', q.kind)
    if (shown('Joinery & Fixtures')) {
      for (const q of kitchenRunsShowing) out.push({ key: 'krun:' + q.id, kind: 'krun', id: q.id, points: q.points, phase: 'Joinery & Fixtures', type: 'krun|' + q.type })
      for (const q of kitchenPointsShowing) point('kpt', q, 'Joinery & Fixtures', q.kind)
    }
    return out
  }
  const multiThings: Selectable[] = multi.length ? selectables().filter(t => multi.includes(t.key)) : []

  /** the one thing picked the ordinary way, as a key */
  function singleKey(): string[] {
    const k = selectedId ? 'el:' + selectedId : selectedOpeningId ? 'op:' + selectedOpeningId : selectedSymbolId ? 'sym:' + selectedSymbolId : selectedElectricPointId ? 'elec:' + selectedElectricPointId
      : selectedPlumbPointId ? 'plumb:' + selectedPlumbPointId : selectedPlumbPipeId ? 'pipe:' + selectedPlumbPipeId : selectedDrainPointId ? 'drain:' + selectedDrainPointId
      : selectedKitchenId ? (kitchenRuns.some(r => r.id === selectedKitchenId) ? 'krun:' : 'kpt:') + selectedKitchenId : null
    return k ? [k] : []
  }

  /** the two sides, one on each wall, that come nearest each other: the end of one to the body of the other (a T) or end to end (a corner) */
  function joinSides(A: DrawnElement, B: DrawnElement): { aId: string; aIdx: number; bId: string; bIdx: number } | null {
    if (A.type !== 'line' || B.type !== 'line') { showToast('A rectangle or polygon wall cannot be joined as one: select it and press "Split into separate walls" first'); return null }
    const segDist = (p: TakeoffPoint, a0: TakeoffPoint, a1: TakeoffPoint) => {
      const dx = a1.x - a0.x, dy = a1.y - a0.y, l2 = dx * dx + dy * dy
      const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a0.x) * dx + (p.y - a0.y) * dy) / l2))
      return Math.hypot(p.x - (a0.x + t * dx), p.y - (a0.y + t * dy))
    }
    let best: { aIdx: number; bIdx: number; d: number } | null = null
    for (let i = 0; i < A.points.length - 1; i++) for (let j = 0; j < B.points.length - 1; j++) {
      const d = Math.min(segDist(B.points[j], A.points[i], A.points[i + 1]), segDist(B.points[j + 1], A.points[i], A.points[i + 1]), segDist(A.points[i], B.points[j], B.points[j + 1]), segDist(A.points[i + 1], B.points[j], B.points[j + 1]))
      if (!best || d < best.d) best = { aIdx: i, bIdx: j, d }
    }
    return best ? { aId: A.id, aIdx: best.aIdx, bId: B.id, bIdx: best.bIdx } : null
  }

  /** Selects these things (and nothing picked the ordinary way). Two walls on their own are also offered Join. */
  function setSelection(keys: string[]) {
    const next = Array.from(new Set(keys))
    setSelectedId(null); setEditingElement(null); setEditingItem(null); setSelectedOpeningId(null); setSelectedElectricPointId(null); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null)
    setMulti(next)
    if (tool !== 'select') setTool('select')
    const pair = next.length === 2 ? next.map(k => project.elements.find(e => 'el:' + e.id === k)) : []
    setJoinPair(pair[0] && pair[1] && isWallPhaseName(pair[0].phase) && isWallPhaseName(pair[1].phase) ? joinSides(pair[0], pair[1]) : null)
  }

  /** where a mouse event is on the plan, using the view as it was when a gesture began */
  function planPointer() {
    const rect = svgRef.current!.getBoundingClientRect(), pan = panOffset, z = zoom
    return (ev: { clientX: number; clientY: number }) => ({ x: (ev.clientX - rect.left - pan.x) / z, y: (ev.clientY - rect.top - pan.y) / z })
  }
  const gestureDone = () => { hasPannedRef.current = false; setTimeout(() => { selSwallow.current = false }, 0) }

  const withLinks = (p: TakeoffProject, links: DragLink[], dx: number, dy: number): TakeoffProject => (links.length === 0 ? p : { ...p, elements: p.elements.map(e => {
    const mine = links.filter(l => l.elId === e.id)
    if (mine.length === 0) return e
    const pts = e.points.map(q => ({ ...q }))
    for (const l of mine) if (pts[l.k]) pts[l.k] = applyLink(l, dx, dy)
    return { ...e, points: pts }
  }) })
  /** the walls joined to the selected ones (but not selected themselves) stretch with them, as when one wall is dragged */
  function selectionLinks(alt: boolean): { links: DragLink[]; moved: string[] } {
    const ids = new Set(multiThings.filter(t => t.kind === 'el').map(t => t.id))
    const links = project.elements.filter(e => ids.has(e.id)).flatMap(e => linksForDrag(e, undefined, alt)).filter(l => !ids.has(l.elId))
    return { links, moved: [...ids, ...links.map(l => l.elId)] }
  }
  const remeasure = (p: TakeoffProject, ids: string[]): TakeoffProject => (ids.length ? { ...p, items: recalcItemsForMpp(p.items, p.elements, p.calibration.mpp, new Set(ids)) } : p)

  function nudgeSelection(dx: number, dy: number) {
    const keys = new Set(multiThings.map(t => t.key)), { links, moved } = selectionLinks(false)
    setProject(p => remeasure(withLinks(moveSelection(p, keys, dx, dy), links, dx, dy), moved))
  }

  function startGroupDrag(e: React.MouseEvent) {
    const keys = new Set(multiThings.map(t => t.key)), { links, moved } = selectionLinks(e.altKey)
    const at = planPointer(), start = at(e), z = zoom
    let last = { x: 0, y: 0 }, going = false
    const move = (ev: MouseEvent) => {
      const now = at(ev), dx = now.x - start.x, dy = now.y - start.y
      if (!going && Math.hypot(dx, dy) * z < 3) return   // a click is not a move
      going = true
      const sx = dx - last.x, sy = dy - last.y
      last = { x: dx, y: dy }
      setProject(p => withLinks(moveSelection(p, keys, sx, sy), links, dx, dy))
    }
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); if (going) setProject(p => remeasure(p, moved)); gestureDone() }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  function startSelectBox(e: React.MouseEvent, had: string[]) {
    const at = planPointer(), a = at(e), z = zoom, list = selectables()
    let b = a
    const move = (ev: MouseEvent) => { b = at(ev); setSelBox({ a, b }) }
    const up = () => {
      window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up)
      setSelBox(null)
      if (Math.hypot(b.x - a.x, b.y - a.y) * z >= 4) {
        const got = inBox(list, a, b)
        setSelection([...had, ...got])
        if (got.length === 0) showToast('Nothing was wholly inside the box')
      }
      gestureDone()
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  /** Seen before anything else on the plan: Shift picks several, and pressing on something already selected drags them all. */
  function selectMouseDown(e: React.MouseEvent) {
    if (tool !== 'select' || e.button !== 0 || spaceHeld || calibDrawing) return
    const hit = (e.target as Element).closest('[data-sel]')?.getAttribute('data-sel') ?? null
    if (!hit && (e.target as Element).tagName === 'circle') return   // a corner handle: it is dragged as before, Shift or not
    if (e.shiftKey || shiftHeld) {
      e.stopPropagation(); e.preventDefault(); selSwallow.current = true
      const had = multi.length ? multi : singleKey()
      if (hit) { setSelection(had.includes(hit) ? had.filter(k => k !== hit) : [...had, hit]); gestureOnUp() } else startSelectBox(e, had)
      return
    }
    if (hit && multi.includes(hit)) { e.stopPropagation(); e.preventDefault(); selSwallow.current = true; startGroupDrag(e); return }
    if (multi.length) { setMulti([]); setJoinPair(null) }
  }
  function gestureOnUp() {
    const up = () => { window.removeEventListener('mouseup', up); gestureDone() }
    window.addEventListener('mouseup', up)
  }
  /** Shift and double-click a wall: that wall and every wall joined to it */
  function selectDoubleClick(e: React.MouseEvent) {
    if (tool !== 'select' || !(e.shiftKey || shiftHeld)) return
    const hit = (e.target as Element).closest('[data-sel]')?.getAttribute('data-sel') ?? ''
    if (!hit.startsWith('el:')) return
    e.stopPropagation()
    selectJoined(hit.slice(3))
  }
  function selectJoined(wallId: string) {
    const mpp = project.calibration.mpp
    const walls = wallsOnSheet().map(el => ({ id: el.id, points: el.type === 'rect' ? cornersOf(el) : el.points, closed: el.type !== 'line', phase: el.phase }))
    const ids = connectedWalls(walls, wallId, mpp > 0 ? Math.max(3, 0.15 / mpp) : 3)
    if (ids.length === 0) { showToast('Pick a wall first'); return }
    setSelection(ids.map(i => 'el:' + i))
  }
  function selectBy(match: (t: Selectable) => boolean, none: string) {
    const keys = selectables().filter(match).map(t => t.key)
    if (keys.length === 0) { showToast(none); return }
    setSelection(keys)
  }

  /** the doors and windows are taken off their walls' areas again, and the items that list and price them exist */
  const afterOpenings = (q: TakeoffProject): TakeoffProject => {
    const placed = (q.items.find(i => i.wdSummary)?.placedOpenings ?? []).filter(o => q.elements.some(e => e.id === o.wallId))
    return { ...q, items: withWdScopes(withDrawnOpenings(q.items, placed), placed) }
  }
  function deleteMulti() {
    if (multiThings.length === 0) return
    const words = describeSelection(multiThings)
    if (!window.confirm(`Delete ${words} from the plan?\n\nUndo (Ctrl+Z) brings them back.`)) return
    const keys = new Set(multiThings.map(t => t.key))
    setProject(p => afterOpenings(deleteSelection(p, keys)))
    setMulti([]); setJoinPair(null)
    showToast(`Deleted ${words}`)
  }
  function copyMulti() {
    if (multiThings.length === 0) return
    const off = 30 / zoom
    const r = copySelection(project, new Set(multiThings.map(t => t.key)), off, off, uid, nextOpeningRef)
    if (r.keys.length === 0) { showToast('A door or window is copied with its wall: select the wall too'); return }
    setProject(afterOpenings(r.project))
    setMulti(r.keys); setJoinPair(null)
    showToast('Copied. The copies are selected: drag them into place.')
  }
  function estimateMulti(estimated: boolean) {
    const keys = new Set(multiThings.map(t => t.key))
    const r = setEstimatedSelection(project, keys, estimated, t => !!LAYOUT_SYMBOL_BY_ID[t]?.price)
    if (r.changed === 0) { showToast(estimated ? 'Nothing to change: those are estimated already, or cannot be priced' : 'Nothing to change: those are drawings only already'); return }
    let items = afterOpenings(r.project).items
    const to = new Set((items.find(i => i.symbolSummary)?.planSymbols ?? []).filter(q => q.priced).map(q => LAYOUT_SYMBOL_BY_ID[q.typeId]?.price?.to))
    if (to.has('plumbing') && !items.some(it => it.plumbSummary)) items = [...items, newPlumbItem()]
    if (to.has('kitchen') && !items.some(it => it.kitchenSummary)) items = [...items, newKitchenSummaryItem()]
    setProject({ ...r.project, items })
    showToast(`${r.changed} ${estimated ? 'now estimated' : 'now a drawing only'}`)
  }

  /** the blue highlight round everything selected, and the box being dragged */
  function renderSelection() {
    if (multiThings.length === 0 && !selBox) return null
    return (
      <g data-print-hide="1" style={{ pointerEvents: 'none' }}>
        {multiThings.map(t => {
          const pts = t.points.map(q => q.x + ',' + q.y).join(' ')
          const look = { fill: 'none', stroke: '#1565c0', strokeWidth: 6 / zoom, opacity: 0.55, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
          return t.points.length < 2 ? <circle key={t.key} data-testid="selected" cx={t.points[0].x} cy={t.points[0].y} r={13 / zoom} {...look} strokeWidth={3 / zoom} />
            : t.closed ? <polygon key={t.key} data-testid="selected" points={pts} {...look} /> : <polyline key={t.key} data-testid="selected" points={pts} {...look} />
        })}
        {selBox && <rect x={Math.min(selBox.a.x, selBox.b.x)} y={Math.min(selBox.a.y, selBox.b.y)} width={Math.abs(selBox.b.x - selBox.a.x)} height={Math.abs(selBox.b.y - selBox.a.y)} fill="rgba(21,101,192,0.12)" stroke="#1565c0" strokeWidth={1.5 / zoom} strokeDasharray={`${6 / zoom} ${3 / zoom}`} />}
      </g>
    )
  }

  // ── Keyboard shortcuts ─────────────────────────────────────────────────────
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      // While a calculator window is open the drawing shortcuts are off: Delete/Backspace would
      // otherwise remove the selected wall from behind it, and Space would start panning. Escape
      // closes the window (which only hides it — nothing typed is lost).
      if (wallView) {
        if (e.key === 'Escape') setWallView(null)
        return
      }
      if (room3d) {
        if (e.key === 'Escape') setRoom3d(null)
        return
      }
      if (assemblyWindowItemId) {
        if (e.key === 'Escape') setAssemblyWindowItemId(null)
        return
      }
      if (e.key === ' ' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault()
        setSpaceHeld(true)
      }
      const inField = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement
      if (e.key === 'Shift') setShiftHeld(true)
      if (!inField && (e.ctrlKey || e.metaKey)) {
        const k = e.key.toLowerCase()
        if (k === 'z' && !e.shiftKey) { e.preventDefault(); undoDrawing(); return }
        if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redoDrawing(); return }
        if (k === 'a') { e.preventDefault(); selectBy(() => true, 'There is nothing on this plan to select'); return }
        if (k === 'd') { e.preventDefault(); if (multiThings.length) copyMulti(); else if (selectedSymbol) copySymbol(selectedSymbol.id); else duplicateSelected(); return }
      }
      // Guides tool, offset: type the distance in millimetres, Enter places the guide on the side of the cursor, Backspace takes back a digit and then the line picked
      if (!inField && !e.ctrlKey && !e.metaKey && !e.altKey && tool === 'guide' && guideMode === 'offset' && guideBase) {
        if (/^[0-9.]$/.test(e.key)) { e.preventDefault(); setGuideTyped(t => t + e.key); return }
        if (e.key === 'Backspace') { e.preventDefault(); if (guideTyped) setGuideTyped(t => t.slice(0, -1)); else setGuideBase(null); return }
        if (e.key === 'Enter') { e.preventDefault(); commitGuideOffset(); return }
      }
      // while drawing: type a length (or width x height for a rectangle), Enter places it, Backspace takes back a typed digit and then the last point, Enter on its own finishes
      if (!inField && !e.ctrlKey && !e.metaKey && !e.altKey && typedAllowed()) {
        if (/^[0-9.,x*]$/i.test(e.key)) { e.preventDefault(); setTyped(t => t + e.key.toLowerCase()); return }
        if (e.key === 'Backspace') { e.preventDefault(); if (typed) setTyped(t => t.slice(0, -1)); else undoDrawing(); return }
        if (e.key === 'Enter') { e.preventDefault(); if (typed) commitTyped(); else finishFromKeys(); return }
      }
      if (!inField && !e.ctrlKey && !e.metaKey && selectedSymbol && (e.key === 'r' || e.key === 'R')) { turnSymbol(selectedSymbol.id, e.shiftKey ? -90 : 90); return }
      if (!inField && !e.ctrlKey && !e.metaKey && !isDrawing && selectedId && (e.key === 'r' || e.key === 'R')) { rotateSelected(90); return }
      if (!inField && !e.ctrlKey && !e.metaKey && !isDrawing && selectedId && (e.key === 'f' || e.key === 'F')) { flipSelectedWall(); return }
      // the arrow keys move what is picked: 10 mm a press, Shift 100 mm, Ctrl 1 mm
      if (!inField && !isDrawing && !e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        if (nudgeSelected(e.key, e.ctrlKey || e.metaKey ? 1 : e.shiftKey ? 100 : 10)) e.preventDefault()
        return
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !inField && !isDrawing) {
        if (multiThings.length) {
          e.preventDefault()
          deleteMulti()
        } else if (selectedSymbol) {
          e.preventDefault()
          deleteSymbol(selectedSymbol.id)
          showToast('Symbol deleted')
        } else if (selectedKitchenId && (kitchenRunsShowing.some(q => q.id === selectedKitchenId) || kitchenPointsShowing.some(q => q.id === selectedKitchenId))) {
          e.preventDefault()
          deleteKitchenThing(selectedKitchenId)
          showToast('Kitchen drawing deleted')
        } else if (selectedElectricPointId && electricPoints.some(q => q.id === selectedElectricPointId)) {
          // a picked electrical point (it is not a drawing, so it has its own selection)
          e.preventDefault()
          const gone = selectedElectricPointId
          changeElectricPoints(pts => pts.filter(q => q.id !== gone))
          setSelectedElectricPointId(null); setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null)
          showToast('Electrical point deleted')
        } else if (selectedDrainPointId && drainPoints.some(q => q.id === selectedDrainPointId)) {
          e.preventDefault()
          const gone = selectedDrainPointId
          changeDrainPoints(pts => pts.filter(q => q.id !== gone))
          setSelectedDrainPointId(null)
          showToast('Drainage item deleted')
        } else if (selectedPlumbPipeId && plumbPipes.some(q => q.id === selectedPlumbPipeId)) {
          e.preventDefault()
          const gone = selectedPlumbPipeId
          changePlumbItem(x => ({ ...x, plumbPipes: (x.plumbPipes ?? []).filter(q => q.id !== gone) }))
          setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null)
          showToast('Pipe run deleted')
        } else if (selectedPlumbPointId && plumbPoints.some(q => q.id === selectedPlumbPointId)) {
          e.preventDefault()
          const gone = selectedPlumbPointId
          changePlumbPoints(pts => pts.filter(q => q.id !== gone))
          setSelectedPlumbPointId(null); setSelectedDrainPointId(null); setSelectedPlumbPipeId(null); setSelectedKitchenId(null); setSelectedSymbolId(null)
          showToast('Plumbing fitting deleted')
        } else if (selectedOpeningId) deleteOpening(selectedOpeningId)
        else if (tool === 'guide' && selectedGuideId) { e.preventDefault(); deleteGuide(selectedGuideId) }
        else if (tool === 'room' && selectedEdgeId) deleteRoomEdge(selectedEdgeId)
        else if (tool === 'room' && selectedRoomIdx >= 0 && roomData?.rooms[selectedRoomIdx]?.drawnId) deleteDrawnRoom(selectedRoomIdx)
        else deleteSelected()
      }
      if (e.key === 'Escape') {
        // a menu that is open just closes (it handles its own Esc); otherwise Esc cancels what is being drawn AND puts the cursor back on Select, so a finished line never starts the next one
        const menuOpen = !!openMenu || !!tbMenu || levelMenuOpen || copyOpen
        // with the Guides tool Esc first lets go of the line picked, the half-placed guide or the distance typed, and only then goes back to Select
        if (!menuOpen && !inField && tool === 'guide' && (guideBase || guideTyped || isDrawing || selectedGuideId)) { setGuideBase(null); setGuideTyped(''); setSelectedGuideId(null); setDrawPoints([]); setIsDrawing(false); return }
        setSelectedOpeningId(null)
        setSelectedSymbolId(null)
        setSymbolHover(null)
        setMulti([]); setJoinPair(null)
        setDrawPoints([])
        setIsDrawing(false)
        setMeasureDone(null)
        setTyped('')
        if (calibDrawing) { setCalibDrawing(false); setCalibPts([]) }
        if (!menuOpen && !inField && tool !== 'select') { setTool('select'); showToast('Back to Select') }
      }
    }
    function onKeyUp(e: KeyboardEvent) {
      if (e.key === ' ') { setSpaceHeld(false); setIsPanning(false) }
      if (e.key === 'Shift') setShiftHeld(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp) }
  })

  // ── Render: SVG elements ───────────────────────────────────────────────────
  // Returns screen-space handle positions for an element.
  // Rect: 4 corners (derived from 2 stored points). Line/polygon: each stored point.
  function getElVertexHandles(el: DrawnElement): TakeoffPoint[] {
    if (el.type === 'rect' && el.points.length >= 2) {
      const [p0, p1] = el.points
      return [
        { x: p0.x, y: p0.y }, // 0 TL
        { x: p1.x, y: p0.y }, // 1 TR
        { x: p1.x, y: p1.y }, // 2 BR
        { x: p0.x, y: p1.y }, // 3 BL
      ]
    }
    return el.points
  }

  // What a drawn wall is made of, so it can be drawn at its real thickness: from its saved calculator (the cavity wall's leaves and cavity, a solid block's width), else the layers of its Build-Up Type (your Back Office wall type),
  // else the standard for its kind of wall. External walls: the line you draw is the OUTSIDE face and the wall builds to the inside. Internal walls: the line is the middle. Nothing known: null (the plain band as before).
  function wallSpecForItem(item: TakeoffItem) {
    const external = item.phase === 'External Walls'
    const internal = item.phase === 'Internal Walls & Partitions'
    if ((!external && !internal) || !(project.calibration.mpp > 0)) return null
    const snap = item.assemblyCalcState
    const vals = (snap?.values ?? {}) as Record<string, Record<string, unknown>>
    let spec = null as ReturnType<typeof defaultWallSpec>
    if (snap?.id === 'ew-cav-full' || snap?.id === 'ew-cav-partial') { const v = vals.AssemblyCavityWallDemo; if (v) spec = cavityWallSpec(v, snap.id === 'ew-cav-full') }
    else if (snap?.id === 'ew-blockwork-215') { const v = vals.AssemblySolidBlockWallDemo; if (v) spec = solidBlockSpec(v) }
    else if (snap?.id === 'ew-solid-brick-victorian') { const v = vals.AssemblySolidBrickWallDemo; if (v) spec = solidBrickSpec(v) }
    else if (snap?.id === 'ew-single-skin-brick-piers') { const v = vals.AssemblySingleSkinBrickWallDemo; if (v) spec = singleSkinBrickSpec(v) }
    else if (snap?.id === 'ew-timber-frame-brick') { const v = vals.AssemblyTimberFrameBrickWallDemo; if (v) spec = timberFrameBrickSpec(v) }
    // a stud partition: plasterboard on one side or both and the insulation between the studs, as set in its calculator
    else if (snap?.id === 'iw-stud-partition' || snap?.id === 'iw-metal-stud') { const v = vals.AssemblyWallDemo; if (v) spec = studWallSpec(v, snap.id === 'iw-metal-stud' ? 'metal' : 'timber') }
    // a masonry block partition: bare block when its finish is set to No finish, else boarded both faces
    else if (snap?.id === 'iw-block-masonry') { const v = vals.AssemblyMasonryWallDemo; if (v) spec = masonryPartitionSpec(v) }
    // a partition with no Sub-Phase picked is the first one in the list, as its Properties and calculator show it (it used to be drawn as a plain line until one was picked)
    const intSubs = internal ? getAllSubphasesForPhase('Internal Walls & Partitions') : []
    const intSel = internal ? (intSubs.find(s => s.id === item.taskSubphaseId) ?? intSubs[0]) : undefined
    const boSub = internal ? (intSel ? boSubPhases.find(sp => sp.id === intSel.id) : undefined) : (item.taskSubphaseId ? boSubPhases.find(sp => sp.id === item.taskSubphaseId) : undefined)
    const makeupId = item.floorMakeupId ?? (external && !item.taskSubphaseId ? allWallMakeups[0]?.id : undefined)   // an external wall with no type picked shows the first type, as the Properties panel does
    const canonical = boSub?.canonical_id ?? (makeupId ? WALL_MAKEUP_TO_SUBPHASE_CANONICAL[makeupId] : undefined)
    // an outside wall switched from a Build-up Type to a calculator after it was drawn still carries the old Build-up Type: the calculator's own make-up is what it is now
    if (!spec && external && calculatorOverridesMakeup(boSub?.canonical_id ?? undefined, makeupId, WALL_MAKEUP_TO_SUBPHASE_CANONICAL)) spec = defaultWallSpec(boSub?.canonical_id ?? undefined)
    if (!spec && external && makeupId) { const mk = allWallMakeups.find(m => m.id === makeupId); if (mk) spec = specFromMakeupLayers(mk.layers) }
    if (!spec) spec = defaultWallSpec(canonical)
    // a partition with no calculator behind its sub-phase is drawn from its Construction type (metal stud 70mm to start, as its Properties show)
    if (!spec && internal) spec = constructionWallSpec(item.wallConstructionType)
    // which part of the wall the line you drew is (an outside wall: its outside face unless said otherwise; a partition: its middle; 'Left'/'Right' of the way it was drawn for a partition)
    const al = item.lineAlign
    const ref: WallRef = external ? (al === 'centre' ? 'centre' : al === 'inside' ? 'inner' : 'outer') : (al === 'outside' ? 'outer' : al === 'inside' ? 'inner' : 'centre')
    return spec ? { spec, ref, flip: !!item.wallFlip } : null
  }
  function wallSpecFor(el: DrawnElement) {
    if (el.phase !== 'External Walls' && el.phase !== 'Internal Walls & Partitions') return null
    const item = project.items.find(it => it.elementId === el.id)
    return item ? wallSpecForItem(item) : null
  }

  // The walls drawn at real thickness, all together: walls of the same kind whose ends meet are one run with a mitred corner (four walls round a house are one ring); internal walls are painted first and external walls over
  // them, and within a kind the longer wall over the shorter, so a partition stops at the face of the wall it butts into. Nothing here takes the mouse: clicking is in renderElement.
  function renderWallVisuals(els: DrawnElement[]) {
    const mpp = project.calibration.mpp
    const pieces: { id: string; points: TakeoffPoint[]; closed: boolean; flip: boolean; group: string; reachPx?: number }[] = []
    const kinds = new Map<string, NonNullable<ReturnType<typeof wallSpecFor>>>()
    for (const el of els) {
      const w = wallSpecFor(el)
      if (!w) continue
      const group = `${el.phase === 'External Walls' ? '2-ext' : '1-int'}|${w.ref}|${JSON.stringify(w.spec.layers)}`
      pieces.push({ id: el.id, points: el.type === 'rect' ? cornersOf(el) : el.points, closed: el.type !== 'line', flip: paintFlip(el, w), group, reachPx: (1.5 * totalMm(w.spec.layers)) / (mpp * 1000) })
      kinds.set(group, w)
    }
    if (pieces.length === 0) return null
    const dimIds = new Set(project.items.filter(it => it.notEstimated && it.elementId).map(it => it.elementId as string))
    const runs = chainWalls(pieces, 3)
    const cuts = cornerCuts(runs, kinds, mpp)
    return (
      <g style={{ pointerEvents: 'none' }}>
        {runs.map((ch, ci) => {
          const w = kinds.get(ch.group)
          const wd = w ? wallDrawing(ch.points, w.spec, mpp, { ref: w.ref, closed: ch.closed, flip: ch.flip, cuts: cuts[ci] }) : null
          if (!wd) return null
          return (
            <g key={'wv-' + ch.ids.join('-')} opacity={ch.ids.every(id => dimIds.has(id)) ? 0.8 : 1}>
              {wd.strips.map((st, i) => {
                const style = LAYER_STYLE[st.kind]
                const showHatch = style.hatch !== 'none' && (st.mm / (mpp * 1000)) * zoom >= 3   // only when the layer is wide enough on screen to show it
                // a wall that is not estimated is one flat shaded grey (every layer), with no hatching
                const grey = ch.ids.every(id => dimIds.has(id))
                return (
                  <g key={i}>
                    <path d={st.d} fillRule="evenodd" fill={grey ? NOT_ESTIMATED_FILL : style.fill} />
                    {showHatch && !grey && <path d={st.d} fillRule="evenodd" fill={`url(#wl-${style.hatch})`} />}
                    <path d={st.d} fillRule="evenodd" fill="none" stroke={grey ? NOT_ESTIMATED_LINE : style.line} strokeWidth={0.8 / zoom} strokeLinejoin="miter" />
                  </g>
                )
              })}
            </g>
          )
        })}
        {/* a side of a wall that is not estimated is shaded grey on its own, even when it is painted as one run with sides that are estimated */}
        {els.filter(e => dimIds.has(e.id)).map(e => {
          const w = wallSpecFor(e)
          if (!w) return null
          const run = runs.find(r => r.ids.includes(e.id))
          if (run && run.ids.every(id => dimIds.has(id))) return null   // (a run that is all not estimated is already grey)
          const wd1 = wallDrawing(e.type === 'rect' ? cornersOf(e) : e.points, w.spec, mpp, wallPaintOpts(e, w))
          return wd1 ? <path key={'ne-' + e.id} d={wd1.bodyD} fillRule="evenodd" fill={NOT_ESTIMATED_FILL} stroke={NOT_ESTIMATED_LINE} strokeWidth={0.8 / zoom} strokeLinejoin="miter" /> : null
        })}
        {/* the selected wall's outline, over the paint */}
        {(() => {
          const picked = els.find(e => e.id === selectedId)
          const w = picked ? wallSpecFor(picked) : null
          const wd = picked && w ? wallDrawing(picked.type === 'rect' ? cornersOf(picked) : picked.points, w.spec, mpp, wallPaintOpts(picked, w)) : null
          return wd ? <path d={wd.bodyD} fillRule="evenodd" fill="none" stroke="#1565c0" strokeWidth={2.5 / zoom} strokeDasharray={`${6 / zoom} ${3 / zoom}`} /> : null
        })()}
      </g>
    )
  }

  /**
   * What a floor looks like on the plan instead of a flat infill: underfloor heating shows its pipe in rows, a block and beam floor its beams with the infill blocks between them, a concrete slab its hatching (lib/floor-look.ts).
   * Returns the picture to paint inside the floor's outline, and the look it has (null: the plain infill stays).
   */
  function floorLookOf2(el: DrawnElement): FloorLook | null {
    if (el.type === 'line' || el.phase === 'External Walls' || el.phase === 'Internal Walls & Partitions') return null
    const item = project.items.find(it => it.elementId === el.id)
    if (!item) return null
    const sub = item.taskSubphaseId ? boSubPhases.find(sp => sp.id === item.taskSubphaseId) : undefined
    return floorLookOf(sub?.canonical_id ?? undefined, item.floorMakeupId)
  }
  /** A roof's STRUCTURE as the roof calculator draws it (the members at their centres, the ridge, hips and jacks, the trimmers and rooflights, a gable or existing-wall end), for a roof drawn with a structure calculator or a flat roof Build-Up Type; null for the covering, gutters and the rest */
  function roofLookOf2(el: DrawnElement): RoofLook | null {
    if (el.phase !== 'Roof' || el.type === 'line') return null
    const item = project.items.find(it => it.elementId === el.id)
    const mpp = project.calibration.mpp
    if (!item || item.notEstimated || !(mpp > 0)) return null
    const b = boxOf(el.type === 'rect' ? cornersOf(el) : el.points)
    if (!(b.w > 0 && b.h > 0)) return null
    const sub = item.taskSubphaseId ? boSubPhases.find(sp => sp.id === item.taskSubphaseId) : undefined
    const lenX = lengthAlongX(b.w, b.h, item.joistDir)
    return roofLookFromState(sub?.canonical_id ?? undefined, item.floorMakeupId, item.assemblyCalcState?.values as Record<string, Record<string, unknown>> | undefined, { lengthMm: (lenX ? b.w : b.h) * mpp * 1000, spanMm: (lenX ? b.h : b.w) * mpp * 1000 }, !!item.joistDir, item.fallDir)
  }
  /** The roof look painted inside the roof's outline: the longer side is the roof's length (as the calculators size it), members run across the shorter, lines keep the same width at any zoom */
  function roofLookLayer(el: DrawnElement, poly: TakeoffPoint[], look: RoofLook): React.ReactNode {
    const b = boxOf(poly)
    const rItem = project.items.find(it => it.elementId === el.id)
    const horizontal = lengthAlongX(b.w, b.h, rItem?.joistDir)
    const extras = look.kind === 'flat' ? (rItem?.extraJoists ?? []).filter(j => pointInPolygon(j, poly)) : []
    const L = look.lengthMm, S = look.spanMm
    const P = (x: number, y: number) => (horizontal ? { x: b.minX + (x / L) * b.w, y: b.minY + (y / S) * b.h } : { x: b.minX + (y / S) * b.w, y: b.minY + (x / L) * b.h })
    const box = (r: { x: number; y: number; w: number; h: number }) => { const a = P(r.x, r.y), c = P(r.x + r.w, r.y + r.h); return { x: Math.min(a.x, c.x), y: Math.min(a.y, c.y), w: Math.abs(c.x - a.x), h: Math.abs(c.y - a.y) } }
    const clipId = 'rf-clip-' + el.id
    const stroke: Record<string, { c: string; w: number }> = { member: { c: '#78716c', w: 1.1 }, ridge: { c: '#0f766e', w: 2.6 }, hip: { c: '#b45309', w: 2.2 }, firring: { c: '#a16207', w: 1.5 } }
    const bar = 4 / zoom
    return (
      <g style={{ pointerEvents: 'none' }}>
        <defs><clipPath id={clipId}><polygon points={poly.map(p => `${p.x},${p.y}`).join(' ')} /></clipPath></defs>
        <g clipPath={`url(#${clipId})`}>
          {look.lines.map((l, i) => { const a = P(l.x1, l.y1), c = P(l.x2, l.y2); const st = stroke[l.role]; return <line key={i} x1={a.x} y1={a.y} x2={c.x} y2={c.y} stroke={st.c} strokeWidth={st.w} strokeDasharray={l.role === 'firring' ? '7 4' : undefined} vectorEffect="non-scaling-stroke" strokeLinecap="round" /> })}
          {extras.map(j => horizontal
            ? <line key={'x' + j.id} x1={j.x} y1={b.minY} x2={j.x} y2={b.maxY} stroke="#c2410c" strokeWidth={2.6} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
            : <line key={'x' + j.id} x1={b.minX} y1={j.y} x2={b.maxX} y2={j.y} stroke="#c2410c" strokeWidth={2.6} vectorEffect="non-scaling-stroke" strokeLinecap="round" />)}
          {look.trimmers.map((t, i) => { const r = box(t); return <rect key={'t' + i} x={r.x} y={r.y} width={Math.max(r.w, 1 / zoom)} height={Math.max(r.h, 1 / zoom)} fill="#b45309" stroke="#fff" strokeWidth={0.4} vectorEffect="non-scaling-stroke" /> })}
          {look.openings.map((o, i) => {
            const r = box(o)
            const dome = o.kind === 'dome'
            const fill = o.kind === 'lantern' ? '#ccfbf1' : o.kind === 'roof-window' ? '#dbeafe' : o.kind === 'dome' ? '#fef3c7' : '#e5e7eb'
            const line = o.kind === 'lantern' ? '#0f766e' : o.kind === 'roof-window' ? '#1d4ed8' : o.kind === 'dome' ? '#b45309' : '#4b5563'
            return (
              <g key={'o' + i}>
                {dome ? <ellipse cx={r.x + r.w / 2} cy={r.y + r.h / 2} rx={r.w / 2} ry={r.h / 2} fill={fill} stroke={line} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
                  : <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={fill} stroke={line} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />}
                {o.kind === 'lantern' && <path d={`M${r.x} ${r.y}L${r.x + r.w} ${r.y + r.h}M${r.x + r.w} ${r.y}L${r.x} ${r.y + r.h}`} stroke={line} strokeWidth={0.8} fill="none" vectorEffect="non-scaling-stroke" />}
                {o.kind === 'hatch' && <path d={`M${r.x} ${r.y}L${r.x + r.w} ${r.y + r.h}`} stroke={line} strokeWidth={0.8} fill="none" vectorEffect="non-scaling-stroke" />}
              </g>
            )
          })}
          {look.fall && (() => {
            // the arrow down the fall (high to low), across the middle of the roof: along the joists or across them
            const across = look.fall.across
            const a = across ? P(L * 0.3, S / 2) : P(L / 2, S * 0.3), c = across ? P(L * 0.7, S / 2) : P(L / 2, S * 0.7)
            const dx = c.x - a.x, dy = c.y - a.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len
            const hs = 9 / zoom
            const tip = { x: c.x, y: c.y }, p1 = { x: tip.x - ux * hs + uy * hs * 0.5, y: tip.y - uy * hs - ux * hs * 0.5 }, p2 = { x: tip.x - ux * hs - uy * hs * 0.5, y: tip.y - uy * hs + ux * hs * 0.5 }
            return (
              <g>
                <line x1={a.x} y1={a.y} x2={c.x} y2={c.y} stroke="#1d4ed8" strokeWidth={2.2} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
                <polygon points={`${tip.x},${tip.y} ${p1.x},${p1.y} ${p2.x},${p2.y}`} fill="#1d4ed8" />
                <text x={(a.x + c.x) / 2 + 6 / zoom} y={(a.y + c.y) / 2 - 6 / zoom} fontSize={11 / zoom} fontWeight={700} fill="#1d4ed8" stroke="#ffffff" strokeWidth={3 / zoom} paintOrder="stroke">fall 1 in {look.fall.ratio}</text>
              </g>
            )
          })()}
          {look.ends.map((e, i) => {
            const start = e.at === 'start'
            const x = horizontal ? (start ? b.minX : b.maxX - bar) : b.minX, y = horizontal ? b.minY : (start ? b.minY : b.maxY - bar)
            return <rect key={'e' + i} x={x} y={y} width={horizontal ? bar : b.w} height={horizontal ? b.h : bar} fill={e.kind === 'gable' ? '#44403c' : '#a8a29e'} stroke={e.kind === 'gable' ? 'none' : '#57534e'} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
          })}
        </g>
      </g>
    )
  }
  /** What the surface of a roof drawn with the Roof Coverings calculator looks like on the plan: the material chosen (GRP, EPDM, TPO, concrete or clay tiles, natural or fibre cement slate), not the members under it; null for any other drawing */
  function roofCoveringLookOf2(el: DrawnElement): CoveringLook | null {
    if (el.phase !== 'Roof' || el.type === 'line') return null
    const item = project.items.find(it => it.elementId === el.id)
    const mpp = project.calibration.mpp
    if (!item || item.notEstimated || !(mpp > 0)) return null
    const b = boxOf(el.type === 'rect' ? cornersOf(el) : el.points)
    if (!(b.w > 0 && b.h > 0)) return null
    const sub = item.taskSubphaseId ? boSubPhases.find(sp => sp.id === item.taskSubphaseId) : undefined
    return roofCoveringLookFromState(sub?.canonical_id ?? undefined, item.assemblyCalcState?.values as Record<string, Record<string, unknown>> | undefined, { lengthMm: Math.max(b.w, b.h) * mpp * 1000, spanMm: Math.min(b.w, b.h) * mpp * 1000 })
  }
  /** The covering painted inside the roof's outline: its colour, and the pattern of the material (a glass mat, welded seams, rows of tiles or slates at their gauge, to the plan's scale, never finer than a few screen pixels), with the ridge and hips of a pitched roof and its name */
  function coveringLookLayer(el: DrawnElement, poly: TakeoffPoint[], look: CoveringLook): React.ReactNode {
    const mpp = project.calibration.mpp
    if (!(mpp > 0) || poly.length < 3) return null
    const b = boxOf(poly)
    const horizontal = b.w >= b.h
    const L = look.lengthMm, S = look.spanMm
    const P = (x: number, y: number) => (horizontal ? { x: b.minX + (x / L) * b.w, y: b.minY + (y / S) * b.h } : { x: b.minX + (y / S) * b.w, y: b.minY + (x / L) * b.h })
    const px = (mm: number) => mm / (mpp * 1000)
    const st = look.style
    const clipId = 'cv-clip-' + el.id, patId = 'cv-pat-' + el.id
    const rot = horizontal ? undefined : 'rotate(90)'
    let pattern: React.ReactNode = null
    let patterned = false
    if (st.pattern === 'mat') {
      const c = 5 / zoom
      pattern = <pattern id={patId} patternUnits="userSpaceOnUse" width={c} height={c}><path d={`M0 ${c}L${c} 0M0 0L${c} ${c}`} stroke={st.line} strokeOpacity={0.35} strokeWidth={0.6} vectorEffect="non-scaling-stroke" /></pattern>
      patterned = true
    } else if (st.pattern === 'seams' && px(1000) * zoom >= 14) {
      const w = px(1000)
      pattern = <pattern id={patId} patternUnits="userSpaceOnUse" width={w} height={w} patternTransform={rot}><path d={`M0 0L0 ${w}`} stroke={st.line} strokeOpacity={0.6} strokeWidth={0.9} strokeDasharray="4 2" vectorEffect="non-scaling-stroke" /></pattern>
      patterned = true
    } else if (st.pattern === 'courses' && px(look.gaugeMm || st.gaugeMm || 300) * zoom >= 3.5) {
      const g = px(look.gaugeMm || st.gaugeMm || 300), w = px(st.unitWidthMm ?? 300)
      // rows run along the eaves (the roof's length); each row's joints sit half a unit along from the row above
      pattern = (
        <pattern id={patId} patternUnits="userSpaceOnUse" width={w} height={2 * g} patternTransform={rot}>
          <path d={`M0 0L${w} 0M0 ${g}L${w} ${g}M0 0L0 ${g}M${w / 2} ${g}L${w / 2} ${2 * g}`} stroke={st.line} strokeOpacity={0.75} strokeWidth={0.7} fill="none" vectorEffect="non-scaling-stroke" />
        </pattern>
      )
      patterned = true
    }
    const roles: Record<string, { c: string; w: number }> = { ridge: { c: '#0f766e', w: 2.6 }, hip: { c: '#b45309', w: 2.2 } }
    return (
      <g style={{ pointerEvents: 'none' }}>
        <defs>
          <clipPath id={clipId}><polygon points={poly.map(p => `${p.x},${p.y}`).join(' ')} /></clipPath>
          {pattern}
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <rect x={b.minX} y={b.minY} width={b.w} height={b.h} fill={st.fill} fillOpacity={0.8} />
          {patterned && <rect x={b.minX} y={b.minY} width={b.w} height={b.h} fill={`url(#${patId})`} />}
          {look.lines.map((l, i) => { const a = P(l.x1, l.y1), c = P(l.x2, l.y2); const r = roles[l.role]; return <line key={i} x1={a.x} y1={a.y} x2={c.x} y2={c.y} stroke={r.c} strokeWidth={r.w} vectorEffect="non-scaling-stroke" strokeLinecap="round" /> })}
        </g>
        <text x={b.minX + 4 / zoom} y={b.minY + 12 / zoom} fontSize={10 / zoom} fontWeight={700} fontFamily="monospace" fill="#111827" stroke="#fff" strokeWidth={2.5 / zoom} paintOrder="stroke">{look.label}</text>
      </g>
    )
  }
  function floorLookLayer(el: DrawnElement, poly: TakeoffPoint[], look: FloorLook): React.ReactNode {
    const mpp = project.calibration.mpp
    if (!(mpp > 0) || poly.length < 3) return null
    const vals = (project.items.find(it => it.elementId === el.id)?.assemblyCalcState?.values ?? {}) as Record<string, Record<string, unknown>>
    const clipId = 'fl-clip-' + el.id
    const clip = <clipPath id={clipId}><polygon points={poly.map(p => `${p.x},${p.y}`).join(' ')} /></clipPath>
    const px = (mm: number) => mm / (mpp * 1000)
    if (look === 'ufh' || look === 'ufh-electric') {
      const electric = look === 'ufh-electric'
      const zones = vals.AssemblyUfhDemo?.zones
      const spacing = !electric && Array.isArray(zones) && typeof (zones[0] as { spacingMm?: number } | undefined)?.spacingMm === 'number' ? (zones[0] as { spacingMm: number }).spacingMm : electric ? 100 : 150
      const zone0 = !electric && Array.isArray(zones) ? (zones[0] as { distanceM?: number } | undefined) : undefined
      const distance = typeof zone0?.distanceM === 'number' ? zone0.distanceM : 5
      let areaM2 = 0
      for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; areaM2 += p.x * q.y - q.x * p.y }
      areaM2 = Math.abs(areaM2) / 2 * mpp * mpp
      // warm water: several loops, each kept to about 100m of pipe (as the calculator says); electric mats are one run
      const loops = electric ? 1 : ufhLoopCount(areaM2, spacing, distance)
      const { paths } = ufhLoopPaths(poly, px(spacing), px(150), loops, 4 / zoom)
      if (paths.length === 0) return null
      const palette = ['#dc2626', '#ea580c', '#d97706', '#b91c1c', '#be123c', '#c2410c']
      const loopM = electric ? 0 : (areaM2 * (1000 / spacing) * PIPE_WASTE) / loops + 2 * distance
      const b = boxOf(poly)
      const colour = electric ? '#f59e0b' : '#dc2626'
      return (
        <g style={{ pointerEvents: 'none' }}>
          <defs>{clip}</defs>
          <g clipPath={`url(#${clipId})`}>
            {paths.map((d, i) => (
              <g key={i}>
                <path d={d} fill="none" stroke="#fff" strokeOpacity={0.7} strokeWidth={Math.max(px(16), 2.6 / zoom)} strokeLinejoin="round" strokeLinecap="round" />
                <path d={d} fill="none" stroke={electric ? colour : palette[i % palette.length]} strokeWidth={Math.max(px(16) * 0.7, 1.5 / zoom)} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={electric ? `${4 / zoom} ${2 / zoom}` : undefined} />
              </g>
            ))}
          </g>
          {!electric && <text x={b.minX + 4 / zoom} y={b.minY + 12 / zoom} fontSize={10 / zoom} fontWeight={700} fontFamily="monospace" fill="#7f1d1d" stroke="#fff" strokeWidth={2.5 / zoom} paintOrder="stroke">{paths.length} loop{paths.length === 1 ? '' : 's'} · about {Math.round(loopM)}m each (up to {MAX_LOOP_M}m)</text>}
        </g>
      )
    }
    if (look === 'block-beam') {
      const centres = typeof vals.AssemblyBlockBeamFloorDemo?.centresMm === 'number' ? (vals.AssemblyBlockBeamFloorDemo.centresMm as number) : 520
      const bb = blockBeamLook(poly, mpp, { centresMm: centres, minPx: 3 / zoom, dir: project.items.find(it => it.elementId === el.id)?.beamDir })
      return (
        <g style={{ pointerEvents: 'none' }}>
          <defs>{clip}</defs>
          <g clipPath={`url(#${clipId})`}>
            {bb.joints && <path d={bb.joints} fill="none" stroke="#94a3b8" strokeWidth={0.8 / zoom} />}
            {bb.beams.map((b, i) => <line key={i} x1={b[0].x} y1={b[0].y} x2={b[1].x} y2={b[1].y} stroke="#334155" strokeWidth={Math.max(bb.beamPx, 2.2 / zoom)} />)}
          </g>
        </g>
      )
    }
    // a concrete slab: the usual hatch of dots and small triangles
    const pid = 'fl-slab-' + el.id
    const u = 1 / zoom
    return (
      <g style={{ pointerEvents: 'none' }}>
        <defs>
          <pattern id={pid} width={18 * u} height={18 * u} patternUnits="userSpaceOnUse">
            <circle cx={3 * u} cy={4 * u} r={0.9 * u} fill="#64748b" />
            <circle cx={12 * u} cy={11 * u} r={0.9 * u} fill="#64748b" />
            <circle cx={15 * u} cy={3 * u} r={0.7 * u} fill="#94a3b8" />
            <path d={`M${7 * u},${15 * u} l${2.2 * u},${-3.8 * u} l${2.2 * u},${3.8 * u} z`} fill="none" stroke="#64748b" strokeWidth={0.7 * u} />
            <path d={`M${2 * u},${11 * u} l${1.6 * u},${-2.8 * u} l${1.6 * u},${2.8 * u} z`} fill="none" stroke="#94a3b8" strokeWidth={0.6 * u} />
          </pattern>
        </defs>
        <polygon points={poly.map(p => `${p.x},${p.y}`).join(' ')} fill={`url(#${pid})`} />
      </g>
    )
  }

  /** a drawing that is not estimated is shown lighter */
  function renderElement(el: DrawnElement) {
    const off = project.items.some(it => it.notEstimated && it.elementId === el.id)
    const node = renderElementBase(off ? { ...el, color: NOT_ESTIMATED_LINE } : el)
    return node && off ? <g key={el.id} opacity={0.75} style={{ filter: 'grayscale(1)' }}>{node}</g> : node
  }
  function renderElementBase(el: DrawnElement) {
    const sel = selectedId === el.id
    const isWall = el.phase === 'External Walls'
    const stroke = sel ? SEL_COLOUR : el.color
    // with the halo on, a line never gets thinner than a few screen pixels, however far the plan is zoomed out
    const sw = Math.max(sel ? 3 : 2, viewHalo ? (sel ? 4.5 : 3.5) / zoom : 0)
    const faceSw = Math.max(sel ? 2.5 : 2, viewHalo ? 3 / zoom : 0)
    const fill = el.color + '33'

    // Drag initiator — attached to every element <g>
    const elCursor = tool === 'select' ? (isDraggingEl && sel ? 'grabbing' : 'grab') : 'default'
    // When not in select mode, pass all pointer events through to the SVG
    // canvas so drawing tools work cleanly over existing elements.
    const elPointerEvents = tool === 'select' ? undefined : 'none'
    function onElMouseDown(e: React.MouseEvent<SVGGElement>) {
      if (tool !== 'select') return
      e.stopPropagation()   // prevent canvas pan from starting
      selectElement(el)
      const pt = svgCoords(e)
      dragRef.current = { id: el.id, startSvgX: pt.x, startSvgY: pt.y, origPoints: [...el.points], links: linksForDrag(el, undefined, e.altKey) }
      setIsDraggingEl(true)
    }

    // ── A wall with a known make-up is painted at its real thickness by renderWallVisuals (joined to the walls it meets); this carries the clicking and the selection outline ──
    const ws = wallSpecFor(el)
    if (ws) {
      const mpp = project.calibration.mpp
      const closed = el.type !== 'line'
      const wd = wallDrawing(el.type === 'rect' ? cornersOf(el) : el.points, ws.spec, mpp, wallPaintOpts(el, ws))
      if (wd) {
        const hit = wd.centre.map(p => `${p.x},${p.y}`).join(' ')
        const hitW = Math.max(14 / zoom, wd.totalPx)
        return (
          <g key={el.id} data-sel={'el:' + el.id} onClick={() => selectElement(el)} onDoubleClick={() => openAssemblyFromElement(el)} onMouseDown={onElMouseDown} style={{ cursor: elCursor, pointerEvents: elPointerEvents }}>
            {closed
              ? <polygon points={hit} fill="none" stroke="transparent" strokeWidth={hitW} />
              : <polyline points={hit} fill="none" stroke="transparent" strokeWidth={hitW} />}
          </g>
        )
      }
    }

    // ── A FOUNDATION line is drawn as wide as the foundation is (its width in mm, to the plan's scale), in the colour of the drawing ──
    if (el.phase === 'Foundations' && el.type === 'line' && project.calibration.mpp > 0) {
      const mpp = project.calibration.mpp
      const linked = project.items.find(it => it.elementId === el.id)
      const widthMm = linked?.foundationWidth ?? 600
      // the foundation can sit to one side of the line you drew (to be centred under a wall drawn from its outside face)
      // ...and by which part of the foundation the line is (its outside edge: it is laid inwards from the line; its inside edge: laid outwards)
      const alignMm = (linked?.lineAlign === 'outside' ? 1 : linked?.lineAlign === 'inside' ? -1 : 0) * foundationInsideSign(el) * (widthMm / 2)
      const offsetPx = ((linked?.foundationOffsetMm ?? 0) + alignMm) / (mpp * 1000)
      const fpts = offsetPx ? offsetPolyline(el.points, offsetPx) : el.points
      const wd = wallDrawing(fpts, { layers: [{ kind: 'solid', mm: widthMm }], label: '' }, mpp, { ref: 'centre', closed: false })
      if (wd) {
        const mid = centroid(fpts)
        const hit = fpts.map(p => `${p.x},${p.y}`).join(' ')
        const colour = sel ? SEL_COLOUR : el.color
        return (
          <g key={el.id} data-sel={'el:' + el.id} onClick={() => selectElement(el)} onDoubleClick={() => openAssemblyFromElement(el)} onMouseDown={onElMouseDown} style={{ cursor: elCursor, pointerEvents: elPointerEvents }}>
            <polyline points={hit} fill="none" stroke="transparent" strokeWidth={Math.max(14 / zoom, wd.totalPx)} />
            {wd.strips.map((st, i) => <path key={i} d={st.d} fillRule="evenodd" fill={el.color} fillOpacity={0.28} stroke={colour} strokeWidth={Math.max(1.2, 1.6 / zoom)} strokeLinejoin="miter" />)}
            <polyline points={hit} fill="none" stroke={colour} strokeWidth={Math.max(1, 1.2 / zoom)} strokeDasharray={`${6 / zoom} ${4 / zoom}`} />
            <text className="to-lbl" x={mid.x} y={mid.y - 6 / zoom} textAnchor="middle" fontSize={11 / zoom} fill={colour} fontFamily="monospace" fontWeight={700}>{labelOf(el)} · {widthMm}mm wide</text>
          </g>
        )
      }
    }

    // ── External Walls LINE: two parallel lines = cavity wall cross-section ──
    if (isWall && el.type === 'line') {
      const linkedItem = project.items.find(it => it.elementId === el.id)
      const halfW = linkedItem?.wallBandPx ?? 9
      const outer = offsetPoly(el.points, halfW)
      const inner = offsetPoly(el.points, -halfW)
      const outerPts  = outer.map(p => `${p.x},${p.y}`).join(' ')
      const innerPts  = inner.map(p => `${p.x},${p.y}`).join(' ')
      const centrePts = el.points.map(p => `${p.x},${p.y}`).join(' ')
      const bodyPts   = [...outer, ...[...inner].reverse()].map(p => `${p.x},${p.y}`).join(' ')
      const mid = centroid(el.points)
      const faceC  = sel ? SEL_COLOUR : WALL_LINE_COLOR
      const fillC  = sel ? WALL_LINE_COLOR + '44' : WALL_FILL_COLOR + '28'
      const caviC  = sel ? SEL_COLOUR : WALL_CAVI_COLOR
      return (
        <g key={el.id} data-sel={'el:' + el.id} onClick={() => selectElement(el)} onDoubleClick={() => openAssemblyFromElement(el)} onMouseDown={onElMouseDown} style={{ cursor: elCursor, pointerEvents: elPointerEvents }}>
          <polygon points={bodyPts} fill={fillC} stroke="none" />
          <polyline points={outerPts} fill="none" stroke={faceC} strokeWidth={faceSw} strokeLinecap="square" strokeLinejoin="miter" />
          <polyline points={innerPts} fill="none" stroke={faceC} strokeWidth={faceSw} strokeLinecap="square" strokeLinejoin="miter" />
          <polyline points={centrePts} fill="none" stroke={caviC} strokeWidth={0.8} strokeDasharray="5 4" strokeOpacity={sel ? 0.7 : 0.4} />
          {sel && <polygon points={bodyPts} fill="none" stroke={SEL_COLOUR} strokeWidth={1.5} strokeOpacity={0.9} strokeDasharray="5 3" />}
          <text className="to-lbl" x={mid.x} y={mid.y - (halfW + 5)} textAnchor="middle" fontSize={11} fill={sel ? SEL_COLOUR : WALL_LINE_COLOR} fontFamily="monospace" fontWeight={700}>
            {labelOf(el)}
          </text>
          <text className="to-lbl" x={mid.x} y={mid.y + (halfW + 13)} textAnchor="middle" fontSize={10} fill={sel ? '#334155' : '#999'} fontFamily="monospace">
            {fmtM(polylineLength(el.points, project.calibration.mpp))}
          </text>
        </g>
      )
    }

    // ── External Walls RECT: thick coloured border ──
    if (isWall && el.type === 'rect') {
      const { x, y, width: w, height: h } = rectAttrs(el.points)
      const linkedItem = project.items.find(it => it.elementId === el.id)
      const wallSw = (linkedItem?.wallBandPx ?? 9) * 2
      const mid = centroid(el.points)
      const wallStroke = sel ? SEL_COLOUR : WALL_LINE_COLOR
      return (
        <g key={el.id} data-sel={'el:' + el.id} onClick={() => selectElement(el)} onDoubleClick={() => openAssemblyFromElement(el)} onMouseDown={onElMouseDown} style={{ cursor: elCursor, pointerEvents: elPointerEvents }}>
          <rect x={x} y={y} width={w} height={h} fill={WALL_FILL_COLOR + '20'} stroke={wallStroke} strokeWidth={wallSw} />
          {sel && <rect x={x} y={y} width={w} height={h} fill="none" stroke={SEL_COLOUR} strokeWidth={1.5} strokeOpacity={0.9} strokeDasharray="5 3" />}
          <text className="to-lbl" x={mid.x} y={mid.y - 6} textAnchor="middle" fontSize={11} fill={sel ? SEL_COLOUR : WALL_LINE_COLOR} fontFamily="monospace" fontWeight={700}>
            {labelOf(el)}
          </text>
          <text className="to-lbl" x={mid.x} y={mid.y + 8} textAnchor="middle" fontSize={10} fill={sel ? '#334155' : '#999'} fontFamily="monospace">
            {fmt2(rectArea(el.points, project.calibration.mpp))} m²
          </text>
        </g>
      )
    }

    // ── External Walls POLYGON: thick coloured border ──
    if (isWall && el.type === 'polygon') {
      const pts = el.points.map(p => `${p.x},${p.y}`).join(' ')
      const mid = centroid(el.points)
      const linkedItem = project.items.find(it => it.elementId === el.id)
      const wallSw = (linkedItem?.wallBandPx ?? 9) * 2
      const wallStroke = sel ? SEL_COLOUR : WALL_LINE_COLOR
      return (
        <g key={el.id} data-sel={'el:' + el.id} onClick={() => selectElement(el)} onDoubleClick={() => openAssemblyFromElement(el)} onMouseDown={onElMouseDown} style={{ cursor: elCursor, pointerEvents: elPointerEvents }}>
          <polygon points={pts} fill={WALL_FILL_COLOR + '20'} stroke={wallStroke} strokeWidth={wallSw} strokeLinejoin="miter" />
          {sel && <polygon points={pts} fill="none" stroke={SEL_COLOUR} strokeWidth={1.5} strokeOpacity={0.9} strokeDasharray="5 3" />}
          <text className="to-lbl" x={mid.x} y={mid.y - 6} textAnchor="middle" fontSize={11} fill={sel ? SEL_COLOUR : WALL_LINE_COLOR} fontFamily="monospace" fontWeight={700}>
            {labelOf(el)}
          </text>
          <text className="to-lbl" x={mid.x} y={mid.y + 8} textAnchor="middle" fontSize={10} fill={sel ? '#334155' : '#999'} fontFamily="monospace">
            {fmt2(polygonArea(el.points, project.calibration.mpp))} m²
          </text>
        </g>
      )
    }

    // ── Standard rendering for all other phases ──
    if (el.type === 'line') {
      const pts = el.points.map(p => `${p.x},${p.y}`).join(' ')
      const mid = centroid(el.points)
      return (
        <g key={el.id} data-sel={'el:' + el.id} onClick={() => selectElement(el)} onDoubleClick={() => openAssemblyFromElement(el)} onMouseDown={onElMouseDown} style={{ cursor: elCursor, pointerEvents: elPointerEvents }}>
          <polyline points={pts} fill="none" stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
          {sel && <polyline points={pts} fill="none" stroke={SEL_COLOUR} strokeWidth={1.5} strokeOpacity={0.9} strokeDasharray="4 3" />}
          <text className="to-lbl" x={mid.x} y={mid.y - 6} textAnchor="middle" fontSize={11} fill={sel ? SEL_COLOUR : el.color} fontFamily="monospace" fontWeight={600}>
            {labelOf(el)}
          </text>
          <text className="to-lbl" x={mid.x} y={mid.y + 8} textAnchor="middle" fontSize={10} fill={sel ? '#334155' : '#999'} fontFamily="monospace">
            {fmtM(polylineLength(el.points, project.calibration.mpp))}
          </text>
        </g>
      )
    }

    if (el.type === 'rect') {
      const { x, y, width: w, height: h } = rectAttrs(el.points)
      const look = floorLookOf2(el)
      const rlook = roofLookOf2(el)
      const clook = roofCoveringLookOf2(el)
      return (
        <g key={el.id} data-sel={'el:' + el.id} onClick={() => selectElement(el)} onDoubleClick={() => openAssemblyFromElement(el)} onMouseDown={onElMouseDown} style={{ cursor: elCursor, pointerEvents: elPointerEvents }}>
          <rect x={x} y={y} width={w} height={h} fill={look || rlook || clook ? el.color + '14' : fill} stroke={stroke} strokeWidth={sw} />
          {look && floorLookLayer(el, cornersOf(el), look)}
          {rlook && roofLookLayer(el, cornersOf(el), rlook)}
          {clook && coveringLookLayer(el, cornersOf(el), clook)}
          <text className="to-lbl" x={x + w / 2} y={y + h / 2 - 6} textAnchor="middle" fontSize={11} fill={sel ? SEL_COLOUR : el.color} fontFamily="monospace" fontWeight={600}>
            {labelOf(el)}
          </text>
          <text className="to-lbl" x={x + w / 2} y={y + h / 2 + 8} textAnchor="middle" fontSize={10} fill={sel ? '#334155' : '#999'} fontFamily="monospace">
            {fmt2(rectArea(el.points, project.calibration.mpp))} m²
          </text>
        </g>
      )
    }

    if (el.type === 'polygon') {
      const pts = el.points.map(p => `${p.x},${p.y}`).join(' ')
      const mid = centroid(el.points)
      const look = floorLookOf2(el)
      const rlook = roofLookOf2(el)
      const clook = roofCoveringLookOf2(el)
      return (
        <g key={el.id} data-sel={'el:' + el.id} onClick={() => selectElement(el)} onDoubleClick={() => openAssemblyFromElement(el)} onMouseDown={onElMouseDown} style={{ cursor: elCursor, pointerEvents: elPointerEvents }}>
          <polygon points={pts} fill={look || rlook || clook ? el.color + '14' : fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
          {look && floorLookLayer(el, el.points, look)}
          {rlook && roofLookLayer(el, el.points, rlook)}
          {clook && coveringLookLayer(el, el.points, clook)}
          <text className="to-lbl" x={mid.x} y={mid.y - 6} textAnchor="middle" fontSize={11} fill={sel ? SEL_COLOUR : el.color} fontFamily="monospace" fontWeight={600}>
            {labelOf(el)}
          </text>
          <text className="to-lbl" x={mid.x} y={mid.y + 8} textAnchor="middle" fontSize={10} fill={sel ? '#334155' : '#999'} fontFamily="monospace">
            {fmt2(polygonArea(el.points, project.calibration.mpp))} m²
          </text>
        </g>
      )
    }
    return null
  }

  // ── A white halo under a drawing, so its colour stands out on a busy plan ──────────────────────────────
  function renderHalo(el: DrawnElement) {
    const sel = selectedId === el.id
    const isWall = el.phase === 'External Walls'
    const extra = 5 / zoom
    const common = { fill: 'none', stroke: '#ffffff', strokeOpacity: 0.92, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
    const linked = project.items.find(it => it.elementId === el.id)
    const pts = el.points.map(p => `${p.x},${p.y}`).join(' ')
    const wsHalo = wallSpecFor(el)
    if (wsHalo) {
      const wdh = wallDrawing(el.type === 'rect' ? cornersOf(el) : el.points, wsHalo.spec, project.calibration.mpp, wallPaintOpts(el, wsHalo))
      if (wdh) return <path key={'halo-' + el.id} d={wdh.bodyD} fillRule="evenodd" fill="#ffffff" fillOpacity={0.9} stroke="#ffffff" strokeOpacity={0.92} strokeWidth={Math.max(extra, 6 / zoom)} strokeLinejoin="round" />
    }
    if (isWall && el.type === 'line') {
      const half = linked?.wallBandPx ?? 9
      const face = Math.max(sel ? 2.5 : 2, 3 / zoom)
      const outer = offsetPoly(el.points, half).map(p => `${p.x},${p.y}`).join(' ')
      const inner = offsetPoly(el.points, -half).map(p => `${p.x},${p.y}`).join(' ')
      return (
        <g key={'halo-' + el.id}>
          <polyline points={outer} {...common} strokeWidth={face + extra} />
          <polyline points={inner} {...common} strokeWidth={face + extra} />
        </g>
      )
    }
    const base = isWall ? (linked?.wallBandPx ?? 9) * 2 : Math.max(sel ? 3 : 2, (sel ? 4.5 : 3.5) / zoom)
    if (el.type === 'line') return <polyline key={'halo-' + el.id} points={pts} {...common} strokeWidth={base + extra} />
    if (el.type === 'rect') { const r = rectAttrs(el.points); return <rect key={'halo-' + el.id} x={r.x} y={r.y} width={r.width} height={r.height} {...common} strokeWidth={base + extra} /> }
    return <polygon key={'halo-' + el.id} points={pts} {...common} strokeWidth={base + extra} />
  }

  // ── Hovering a name tag: a small pop-up with what it is, its size, its type, its room and level and its price ──
  function tipEnter(id: string, e: React.MouseEvent) {
    tagTipPos.current = { x: e.clientX, y: e.clientY }
    if (tagTipTimer.current) window.clearTimeout(tagTipTimer.current)
    tagTipTimer.current = window.setTimeout(() => { if (!tagDragRef.current) setTagTip({ id, x: tagTipPos.current.x, y: tagTipPos.current.y }) }, 300)
  }
  function tipLeave() {
    if (tagTipTimer.current) { window.clearTimeout(tagTipTimer.current); tagTipTimer.current = null }
    setTagTip(null)
  }
  /** What the pop-up says about a tag (a drawing's, or a placed door or window's, id 'op:...'): a title, labelled rows and an optional note */
  function tagInfo(id: string): { title: string; color: string; rows: [string, string][]; note?: string } | null {
    const mpp = project.calibration.mpp
    const money = (n: number) => '£' + n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    const sum = (it?: TakeoffItem) => (it?.assemblyResult ? it.assemblyResult.lines.reduce((s, l) => s + l.cost, 0) : null)
    const levelOf = (lid?: string) => {
      const lv = project.levels ?? []
      return lv.length > 1 ? (lv.find(l => l.id === lid) ?? lv[0])?.name : undefined
    }
    const rows: [string, string][] = []
    if (id.startsWith('op:')) {
      const o = allPlaced.find(q => 'op:' + q.id === id)
      if (!o) return null
      const k = o.kind === STRUCTURAL_KIND ? undefined : WD_KIND_BY_ID[o.kind]
      const wallEl = project.elements.find(e => e.id === o.wallId)
      rows.push(['Size', `${o.widthMm} × ${o.heightMm} mm`])
      if (hasSwing(o.kind)) rows.push(['Opens', WD_SWING_LABEL[o.swing] ?? o.swing])
      if (o.location?.trim()) rows.push(['Room', o.location.trim()])
      if (wallEl) rows.push(['In wall', labelOf(wallEl)])
      const lv = levelOf(wallEl?.levelId); if (lv) rows.push(['Level', lv])
      let note: string | undefined
      if (o.notEstimated) note = 'Drawing only: not priced and not sent to the quote.'
      else if (o.kind === STRUCTURAL_KIND) {
        const st = structSteelFor(o)
        if (st?.section) rows.push(['Steel', `${st.beams} × ${st.section}${st.posts > 0 ? `, ${st.posts} post${st.posts === 1 ? '' : 's'}` : ''}`])
        const t = sum(structItem)
        rows.push(['Priced in', `The Structural Openings calculator${t !== null ? ' (card total ' + money(t) + ')' : ': not priced yet'}`])
      } else {
        const scope = kindInScope(o.kind, 'windows') ? 'windows' : 'doors'
        const card = project.items.find(i => i.wdScopeSummary === scope)
        const t = sum(card)
        rows.push(['Priced in', `The ${scope === 'windows' ? 'Windows' : 'Doors'} calculator${t !== null ? ' (card total ' + money(t) + ')' : ': not priced yet'}`])
      }
      return { title: `${o.ref} · ${o.kind === STRUCTURAL_KIND ? 'Structural opening' : (k?.label ?? 'Opening')}`, color: o.notEstimated ? NOT_ESTIMATED_FILL : o.kind === STRUCTURAL_KIND ? STEEL_BLUE : o.kind.startsWith('win-') ? OPENING_COLOUR.win : o.kind.startsWith('door-int-') ? OPENING_COLOUR.int : OPENING_COLOUR.ext, rows, note }
    }
    const el = project.elements.find(e => e.id === id)
    if (!el) return null
    const it = project.items.find(i => i.elementId === id)
    const ws = wallSpecFor(el)
    rows.push(['Phase', it?.subPhase ? `${it.phase} › ${it.subPhase}` : (it?.phase ?? el.phase)])
    if (ws) rows.push(['Made of', ws.spec.label])
    const meas = el.type === 'line' ? `${fmtM(polylineLength(el.points, mpp))} long${it?.wallHeight && el.phase !== 'Foundations' ? ` × ${it.wallHeight} m high` : ''}`
      : `${fmt2(el.type === 'rect' ? rectArea(el.points, mpp) : polygonArea(el.points, mpp))} m²`
    rows.push(['Size', meas])
    if (it && it.unit === 'm²' && it.qty && el.type === 'line') rows.push(['Wall area', `${fmt2(it.area)} m² gross, ${fmt2(it.qty)} m² net of openings`])
    const nOpen = (it?.drawnOpenings?.length ?? 0) + (it?.openings?.length ?? 0)
    if (nOpen > 0) rows.push(['Openings', `${nOpen} in this wall`])
    const room = it?.roomName || it?.assemblyResult?.location
    if (room) rows.push(['Room', room])
    const lv = levelOf(el.levelId); if (lv) rows.push(['Level', lv])
    let note: string | undefined
    if (it?.notEstimated) note = 'Drawing only: not priced and not sent to the quote.'
    else if (it) {
      const t = sum(it)
      if (t !== null) { rows.push(['Priced', `${money(t)} (from its calculator)`]); if (it.assemblyResult?.description) note = it.assemblyResult.description.length > 220 ? it.assemblyResult.description.slice(0, 217) + '…' : it.assemblyResult.description }
      else if (resolveBuiltAssembly(it)) rows.push(['Priced', 'Not yet: open its calculator and Save & Price'])
      if (it.spec?.trim() && !note) note = it.spec.trim().length > 160 ? it.spec.trim().slice(0, 157) + '…' : it.spec.trim()
    }
    return { title: labelOf(el) || it?.name || 'Drawing', color: it?.notEstimated ? NOT_ESTIMATED_FILL : el.phase === 'External Walls' ? WALL_LINE_COLOR : el.color, rows, note }
  }
  function renderTagTip() {
    if (!tagTip) return null
    const info = tagInfo(tagTip.id)
    if (!info || typeof document === 'undefined') return null
    const W = 290
    const left = Math.max(8, Math.min(tagTip.x + 14, window.innerWidth - W - 8))
    const below = window.innerHeight - tagTip.y > 220
    return createPortal(
      <div style={{ position: 'fixed', left, ...(below ? { top: tagTip.y + 16 } : { bottom: window.innerHeight - tagTip.y + 12 }), width: W, zIndex: 99998, pointerEvents: 'none', background: '#1f2937', color: '#f3f4f6', borderRadius: 8, boxShadow: '0 6px 22px rgba(0,0,0,0.4)', border: `1px solid ${info.color}`, borderLeft: `5px solid ${info.color}`, padding: '8px 11px', fontSize: 12, lineHeight: 1.45 }}>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>{info.title}</div>
        {info.rows.map(([k, v]) => (
          <div key={k} style={{ display: 'flex', gap: 8 }}>
            <span style={{ color: '#9ca3af', minWidth: 62, flexShrink: 0 }}>{k}</span>
            <span style={{ fontWeight: k === 'Priced' || k === 'Priced in' ? 700 : 400 }}>{v}</span>
          </div>
        ))}
        {info.note && <div style={{ marginTop: 5, paddingTop: 5, borderTop: '1px solid #374151', color: '#d1d5db', fontSize: 11.5 }}>{info.note}</div>}
        <div style={{ marginTop: 5, fontSize: 10, color: '#6b7280' }}>Click to pick it, drag to move the tag</div>
      </div>,
      document.body,
    )
  }

  // ── A name tag on each drawing: the name and its measurement, the same size on screen at any zoom, movable ──
  function renderTags(els: DrawnElement[]) {
    const mpp = project.calibration.mpp
    const inputs = els.map(el => {
      const linked = project.items.find(it => it.elementId === el.id)
      const measure = el.type === 'line' ? fmtM(polylineLength(el.points, mpp))
        : el.type === 'rect' ? fmt2(rectArea(el.points, mpp)) + ' m²'
        : fmt2(polygonArea(el.points, mpp)) + ' m²'
      const anchor = el.type === 'line' ? polylineMidpoint(el.points) : centroid(el.points)
      const wsTag = wallSpecFor(el)
      return { id: el.id, text: tagText(labelOf(el) || linked?.name || '', (wsTag ? measure + ' · ' + wsTag.spec.label : measure) + (linked?.notEstimated ? ' · drawing only' : '')), ax: anchor.x, ay: anchor.y, dx: el.tagDx, dy: el.tagDy }
    })
    // each placed door and window gets a tag too (its reference, kind and size), laid out with the others so they do not sit on each other
    const wallEls = elementsOnActiveSheet(project)
    const openingInputs: TagInput[] = !(mpp > 0) ? [] : allPlaced.filter(o => !hiddenPhases.has(o.kind === STRUCTURAL_KIND ? 'Structural Frame' : 'Windows & Doors')).flatMap(o => {
      const wallEl = wallEls.find(e => e.id === o.wallId)
      const g = wallEl && wallGeometry(wallEl)
      const at = g && pointAtDist(g.path, g.closed, clampDist(g.path, g.closed, o.distPx, o.widthMm / (mpp * 1000) / 2))
      if (!at) return []
      const size = `${(o.widthMm / 1000).toFixed(1)} × ${(o.heightMm / 1000).toFixed(1)}m`
      return [{ id: 'op:' + o.id, text: tagText(`${o.ref} · ${o.kind === STRUCTURAL_KIND ? 'Structural opening' : (WD_KIND_BY_ID[o.kind]?.label ?? 'Opening')}`, size + (o.notEstimated ? ' · drawing only' : ''), 30), ax: at.x, ay: at.y, dx: o.tagDx, dy: o.tagDy }]
    })
    const boxes = layoutTags([...inputs, ...openingInputs], zoom)
    const tagNodes = boxes.map(t => {
      if (t.id.startsWith('op:')) {
        // a door's or window's tag: its kind's colour, click to pick the opening, drag to move the tag out of the way
        const o = allPlaced.find(q => 'op:' + q.id === t.id)!
        const sel = selectedOpeningId === o.id
        const fillC = o.notEstimated ? NOT_ESTIMATED_FILL : o.kind === STRUCTURAL_KIND ? STEEL_BLUE : o.kind.startsWith('win-') ? OPENING_COLOUR.win : o.kind.startsWith('door-int-') ? OPENING_COLOUR.int : OPENING_COLOUR.ext
        const interactive = tool === 'select'
        const fromYo = t.y + t.h / 2 < t.ay ? t.y + t.h : t.y
        const pickOpening = () => { setSelectedOpeningId(o.id); setSelectedId(null); setEditingElement(null); setPanelMode('properties'); setEditingItem((o.kind === STRUCTURAL_KIND ? structItem : wdItem) ?? null) }
        return (
          <g key={'tag-' + t.id} style={{ pointerEvents: interactive ? undefined : 'none', cursor: interactive ? (tagDragRef.current?.id === t.id ? 'grabbing' : 'grab') : 'default' }}
            onMouseEnter={e => tipEnter(t.id, e)} onMouseMove={e => { tagTipPos.current = { x: e.clientX, y: e.clientY } }} onMouseLeave={tipLeave}
            onClick={e => { e.stopPropagation(); if (interactive) pickOpening() }}
            onMouseDown={e => {
              if (!interactive) return
              e.stopPropagation()
              tipLeave()
              pickOpening()
              const p = svgCoords(e)
              tagDragRef.current = { id: t.id, sx: p.x, sy: p.y, dx0: o.tagDx ?? 0, dy0: o.tagDy ?? 0 }
            }}>
            <line x1={t.x + t.w / 2} y1={fromYo} x2={t.ax} y2={t.ay} stroke={fillC} strokeWidth={1.5 / zoom} style={{ pointerEvents: 'none' }} />
            <circle cx={t.ax} cy={t.ay} r={2.5 / zoom} fill={fillC} stroke="#ffffff" strokeWidth={1 / zoom} style={{ pointerEvents: 'none' }} />
            <rect x={t.x} y={t.y} width={t.w} height={t.h} rx={4 / zoom} fill={fillC} stroke={sel ? '#ffffff' : '#00000055'} strokeWidth={(sel ? 2 : 1) / zoom} />
            <text x={t.x + t.w / 2} y={t.y + t.h / 2} textAnchor="middle" dominantBaseline="central" fontSize={12 / zoom} fontWeight={600} fill={textColorFor(fillC)} fontFamily="monospace" style={{ pointerEvents: 'none' }}>{t.text}</text>
          </g>
        )
      }
      const el = els.find(e => e.id === t.id)!
      const sel = selectedId === el.id
      const off = project.items.some(it => it.notEstimated && it.elementId === el.id)
      const fillC = off ? NOT_ESTIMATED_FILL : el.phase === 'External Walls' ? WALL_LINE_COLOR : el.color
      const textC = textColorFor(fillC)
      const fs = 12 / zoom
      const interactive = tool === 'select'
      // the leader runs from the tag's nearest edge to the thing it names
      const fromY = t.y + t.h / 2 < t.ay ? t.y + t.h : t.y
      return (
        <g key={'tag-' + el.id} style={{ pointerEvents: interactive ? undefined : 'none', cursor: interactive ? (tagDragRef.current?.id === el.id ? 'grabbing' : 'grab') : 'default' }}
          onMouseEnter={e => tipEnter(el.id, e)} onMouseMove={e => { tagTipPos.current = { x: e.clientX, y: e.clientY } }} onMouseLeave={tipLeave}
          onClick={e => { e.stopPropagation(); selectElement(el) }}
          onMouseDown={e => {
            if (!interactive) return
            e.stopPropagation()
            tipLeave()
            selectElement(el)
            const p = svgCoords(e)
            tagDragRef.current = { id: el.id, sx: p.x, sy: p.y, dx0: el.tagDx ?? 0, dy0: el.tagDy ?? 0 }
          }}>
          <line x1={t.x + t.w / 2} y1={fromY} x2={t.ax} y2={t.ay} stroke={fillC} strokeWidth={1.5 / zoom} style={{ pointerEvents: 'none' }} />
          <circle cx={t.ax} cy={t.ay} r={2.5 / zoom} fill={fillC} stroke="#ffffff" strokeWidth={1 / zoom} style={{ pointerEvents: 'none' }} />
          <rect x={t.x} y={t.y} width={t.w} height={t.h} rx={4 / zoom} fill={fillC} stroke={sel ? '#ffffff' : '#00000055'} strokeWidth={(sel ? 2 : 1) / zoom} />
          <text x={t.x + t.w / 2} y={t.y + t.h / 2} textAnchor="middle" dominantBaseline="central" fontSize={fs} fontWeight={600} fill={textC} fontFamily="monospace" style={{ pointerEvents: 'none' }}>{t.text}</text>
        </g>
      )
    })
    return <>{tagNodes}{renderTagTip()}</>
  }

  // ── Render: in-progress drawing ghost ─────────────────────────────────────
  function renderGhost() {
    if (tool === 'measure') return null   // the measure tool draws its own line (renderMeasure)
    if (!isDrawing || drawPoints.length === 0) return null
    const isFloor = tool === 'floor'
    const color = isFloor ? PHASE_COLORS['Floors & Screeds'] : PHASE_COLORS[activePhase]
    const allPts = [...drawPoints, mousePos]
    const effectiveType = isFloor ? floorDrawMode : tool

    if (effectiveType === 'rect') {
      if (drawPoints.length < 1) return null
      const { x, y, width: w, height: h } = rectAttrs([drawPoints[0], mousePos])
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} fill={color + '33'} stroke={color} strokeWidth={2} strokeDasharray="5 3" />
          {isFloor && w > 20 && h > 20 && (() => {
            const mpp = project.calibration.mpp
            const areaM2 = Math.abs(w) * mpp * Math.abs(h) * mpp
            return (
              <text x={x + w / 2} y={y + h / 2} textAnchor="middle" dominantBaseline="middle"
                fontSize={Math.max(10, Math.min(18, w / 8))} fill={color + 'cc'}
                fontFamily="monospace" fontWeight={700} style={{ pointerEvents: 'none' }}>
                {fmt2(areaM2)} m²
              </text>
            )
          })()}
        </g>
      )
    }

    const pts = allPts.map(p => `${p.x},${p.y}`).join(' ')
    const mpp = project.calibration.mpp
    const total = polylineLength(allPts, mpp)
    return (
      <g style={{ pointerEvents: 'none' }}>
        <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeDasharray="5 3" strokeLinecap="round" />
        {/* Per-segment length labels */}
        {allPts.slice(1).map((p, i) => {
          const a = allPts[i]
          const dx = p.x - a.x
          const dy = p.y - a.y
          const segLen = Math.sqrt(dx * dx + dy * dy)
          if (segLen < 18) return null   // skip tiny segments to avoid clutter
          const mx = (a.x + p.x) / 2
          const my = (a.y + p.y) / 2
          // offset the label perpendicular to the segment so it sits beside the line
          const nx = segLen ? -dy / segLen : 0
          const ny = segLen ?  dx / segLen : 0
          return (
            <text key={i} x={mx + nx * 12} y={my + ny * 12} textAnchor="middle" dominantBaseline="middle"
              fontSize={11} fill={color} fontFamily="monospace" fontWeight={700}>
              {fmtM(+(segLen * mpp).toFixed(3))}
            </text>
          )
        })}
        {/* Running total near the cursor */}
        {total > 0 && (
          <text x={mousePos.x + 14} y={mousePos.y - 10} textAnchor="start"
            fontSize={12} fill={color} fontFamily="monospace" fontWeight={700}>
            Σ {fmtM(total)}
          </text>
        )}
      </g>
    )
  }

  // ── Render: where the cursor has snapped to: a square at a corner or end, a triangle at a mid-point ─────────
  function renderSnapMarker() {
    if (!snapInfo?.target) return null
    const r = 6 / zoom, t = snapInfo.target
    if (snapInfo.kind === 'edge') {
      return (
        <g style={{ pointerEvents: 'none' }}>
          <circle cx={t.x} cy={t.y} r={r * 0.8} fill="none" stroke="#f97316" strokeWidth={2 / zoom} />
          <circle cx={t.x} cy={t.y} r={1.6 / zoom} fill="#f97316" />
        </g>
      )
    }
    if (snapInfo.kind === 'grid') {
      return (
        <g style={{ pointerEvents: 'none' }}>
          <line x1={t.x - r} y1={t.y} x2={t.x + r} y2={t.y} stroke="#0ea5e9" strokeWidth={2 / zoom} />
          <line x1={t.x} y1={t.y - r} x2={t.x} y2={t.y + r} stroke="#0ea5e9" strokeWidth={2 / zoom} />
        </g>
      )
    }
    return (
      <g style={{ pointerEvents: 'none' }}>
        {snapInfo.kind === 'end'
          ? <rect x={t.x - r} y={t.y - r} width={2 * r} height={2 * r} fill="none" stroke="#7fdc3c" strokeWidth={2 / zoom} />
          : <polygon points={`${t.x},${t.y - r * 1.2} ${t.x - r * 1.1},${t.y + r * 0.8} ${t.x + r * 1.1},${t.y + r * 0.8}`} fill="none" stroke="#f1c40f" strokeWidth={2 / zoom} />}
      </g>
    )
  }

  // ── Render: the measure tool's line (nothing here is saved or priced) ───────────────────────────────────
  function renderMeasure() {
    const live = tool === 'measure' && isDrawing && drawPoints.length > 0
    const pts = live ? [...drawPoints, mousePos] : (measureDone?.points ?? [])
    if (pts.length < 1) return null
    const mpp = project.calibration.mpp
    const c = '#00d4ff'
    const total = polylineLength(pts, mpp)
    return (
      <g style={{ pointerEvents: 'none' }}>
        <polyline points={pts.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke={c} strokeWidth={2.5 / zoom} strokeDasharray={live ? `${6 / zoom} ${4 / zoom}` : undefined} strokeLinecap="round" strokeLinejoin="round" />
        {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={4 / zoom} fill={c} stroke="#000" strokeWidth={1 / zoom} />)}
        {/* each segment's length, beside the line */}
        {pts.slice(1).map((p, i) => {
          const a = pts[i]
          const dx = p.x - a.x, dy = p.y - a.y
          const segLen = Math.sqrt(dx * dx + dy * dy)
          if (segLen * zoom < 28) return null   // too short on screen to label without clutter
          const nx = -dy / segLen, ny = dx / segLen
          return (
            <text key={i} x={(a.x + p.x) / 2 + nx * 13 / zoom} y={(a.y + p.y) / 2 + ny * 13 / zoom} textAnchor="middle" dominantBaseline="middle"
              fontSize={12 / zoom} fill={c} stroke="#000" strokeWidth={3 / zoom} paintOrder="stroke" fontFamily="monospace" fontWeight={700}>
              {fmtM(+(segLen * mpp).toFixed(3))}
            </text>
          )
        })}
        {/* the running total at the end of the line */}
        {pts.length > 2 && total > 0 && (
          <text x={pts[pts.length - 1].x + 14 / zoom} y={pts[pts.length - 1].y - 12 / zoom} textAnchor="start"
            fontSize={13 / zoom} fill="#fff" stroke="#000" strokeWidth={3.5 / zoom} paintOrder="stroke" fontFamily="monospace" fontWeight={800}>
            Σ {fmtM(total)}
          </text>
        )}
      </g>
    )
  }

  // ── Render: calibration ghost ──────────────────────────────────────────────
  function renderCalibGhost() {
    if (!calibDrawing) return null
    const pts = calibPts.length === 0
      ? [mousePos, mousePos]
      : calibPts.length === 1 ? [calibPts[0], mousePos] : calibPts

    const ptsStr = pts.map(p => `${p.x},${p.y}`).join(' ')
    return (
      <g style={{ pointerEvents: 'none' }}>
        <polyline points={ptsStr} fill="none" stroke="#f1c40f" strokeWidth={2} strokeDasharray="4 3" />
        {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={4} fill="#f1c40f" />)}
      </g>
    )
  }

  // ── Internal Wall Measurement Engine ─────────────────────────────────────────
  // Line-based: user draws a wall run → enters height, construction type, finish → openings deducted.
  // calcMaterialLines() produces an editable per-m² breakdown; user confirms before quote export.
  function renderWallMeasurementEngine(item: TakeoffItem) {
    const accent2  = '#5d8aa8'
    const bgCard   = darkMode ? `rgba(44,62,80,0.12)` : `rgba(44,62,80,0.06)`
    const bdCard   = `rgba(44,62,80,0.25)`

    const linkEl         = item.elementId ? project.elements.find(e => e.id === item.elementId) : null
    const isLineBased    = linkEl?.type === 'line'
    const wallLength     = item.length ?? 0
    const wallHeight     = item.wallHeight ?? 2.4
    const finishSidesVal = (item.finishSides ?? 2) as 1 | 2
    const ctype          = (item.wallConstructionType ?? 'stud_metal_70') as WallConstructionType
    const ftype          = (item.wallFinishType ?? 'board_skim') as WallFinishType
    const openings       = item.openings ?? []
    const mats           = item.calculatedMaterials ?? []
    const confirmed      = item.materialsConfirmed ?? false

    const grossArea    = +(wallLength * wallHeight).toFixed(3)
    const openingsArea = +openingsAreaOf(item).toFixed(3)
    const netArea      = +(Math.max(0, grossArea - openingsArea)).toFixed(3)
    const finishArea   = +(netArea * finishSidesVal).toFixed(3)
    const totals       = sumByCategory(mats)

    function recalcAndSave(patch: Partial<TakeoffItem>) {
      const merged   = { ...item, ...patch }
      const h        = merged.wallHeight    ?? wallHeight
      const sides    = (merged.finishSides  ?? finishSidesVal) as 1 | 2
      const ops      = [...(merged.openings ?? openings), ...(item.drawnOpenings ?? [])]
      const ct       = (merged.wallConstructionType ?? ctype) as WallConstructionType
      const ft       = (merged.wallFinishType ?? ftype) as WallFinishType
      const newGross = +(wallLength * h).toFixed(3)
      const newOpA   = +ops.reduce((s, o) => s + o.width * o.height, 0).toFixed(3)
      const newNet   = +(Math.max(0, newGross - newOpA)).toFixed(3)
      const newMats  = calcMaterialLines(ct, ft, sides, newNet, merged.calculatedMaterials)
      saveItemEdit({ ...merged, area: newGross, qty: newNet, unit: 'm²', calculatedMaterials: newMats, materialsConfirmed: false })
    }

    function addOpening(type: WallOpeningType) {
      const def = WALL_OPENING_DEFAULTS[type]
      const op: WallOpening = { id: Math.random().toString(36).slice(2, 8), type, label: WALL_OPENING_LABELS[type], width: def.width, height: def.height }
      recalcAndSave({ openings: [...openings, op] })
    }
    function updateOpening(id: string, changes: Partial<WallOpening>) {
      recalcAndSave({ openings: openings.map(o => o.id === id ? { ...o, ...changes } : o) })
    }
    function removeOpening(id: string) {
      recalcAndSave({ openings: openings.filter(o => o.id !== id) })
    }
    function updateMaterial(matId: string, patch: { qty?: number; unitRate?: number }) {
      const updated = mats.map(m => m.id === matId ? recalcMaterial(m, patch) : m)
      saveItemEdit({ ...item, calculatedMaterials: updated })
    }
    function toggleMaterial(matId: string, enabled: boolean) {
      const updated = mats.map(m => m.id === matId ? { ...m, enabled } : m)
      saveItemEdit({ ...item, calculatedMaterials: updated })
    }

    return (
      <div style={{ padding: 14, fontSize: 13, overflowY: 'auto', height: '100%' }}>

        {/* ── Metrics card ── */}
        <div style={{ background: bgCard, borderRadius: 8, padding: '12px 14px', marginBottom: 12, border: `1px solid ${bdCard}` }}>
          <div style={{ fontSize: 10, color: accent2, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
            🏗 Internal Wall
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: isLineBased ? '1fr 1fr 1fr' : '1fr 1fr', gap: 8, marginBottom: 8 }}>
            {isLineBased && (
              <div>
                <div style={{ fontSize: 18, fontWeight: 700, color: accent2, fontFamily: 'monospace', lineHeight: 1 }}>{fmt2(wallLength)}</div>
                <div style={{ fontSize: 10, color: '#6a8a6a', marginTop: 2 }}>m wall run</div>
              </div>
            )}
            <div>
              <div style={{ fontSize: 18, fontWeight: 700, color: darkMode ? '#c8d8a8' : '#2b3a2b', fontFamily: 'monospace', lineHeight: 1 }}>{fmt2(grossArea)}</div>
              <div style={{ fontSize: 10, color: '#6a8a6a', marginTop: 2 }}>m² gross{openingsArea > 0 ? ` (−${fmt2(openingsArea)})` : ''}</div>
            </div>
            <div>
              <div style={{ fontSize: 18, fontWeight: 700, color: accent2, fontFamily: 'monospace', lineHeight: 1 }}>{fmt2(netArea)}</div>
              <div style={{ fontSize: 10, color: '#6a8a6a', marginTop: 2 }}>m² net</div>
            </div>
          </div>
          <div style={{ background: darkMode ? '#1a1a20' : '#eef0f8', borderRadius: 6, padding: '8px 10px', border: `1px solid ${darkMode ? '#3a3a5a' : '#c5cae9'}` }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <span style={{ fontSize: 20, fontWeight: 700, color: '#7986cb', fontFamily: 'monospace' }}>{fmt2(finishArea)}</span>
              <span style={{ fontSize: 11, color: darkMode ? '#7986cb' : '#3949ab' }}>m² finish area</span>
              <span style={{ fontSize: 10, color: '#6a8a6a', marginLeft: 'auto' }}>{netArea} × {finishSidesVal} side{finishSidesVal > 1 ? 's' : ''}</span>
            </div>
          </div>
        </div>

        {/* ── Label ── */}
        <div style={{ marginBottom: 10 }}>
          <label style={labelStyle}>Drawing Label</label>
          <input style={inputStyle} value={editingElement?.label ?? item.name}
            onChange={e => { if (editingElement) saveElementEdit({ ...editingElement, label: e.target.value }); saveItemEdit({ ...item, name: e.target.value }) }} />
        </div>

        {/* ── Wall height ── */}
        {isLineBased && (
          <div style={{ marginBottom: 10 }}>
            <label style={labelStyle}>Wall / Storey Height (m)</label>
            <NumInput type="number" step={0.05} min={0.1} max={10}
              style={{ ...inputStyle, color: accent2 }}
              value={wallHeight}
              onChange={e => recalcAndSave({ wallHeight: Math.max(0.1, +e.target.value || 2.4) })} />
          </div>
        )}

        {/* ── Construction type ── */}
        <div style={{ marginBottom: 10 }}>
          <label style={labelStyle}>Construction Type</label>
          <select style={{ ...inputStyle, color: accent2 }} value={ctype}
            onChange={e => recalcAndSave({ wallConstructionType: e.target.value as WallConstructionType })}>
            {(Object.entries(WALL_CONSTRUCTION_LABELS) as [WallConstructionType, string][]).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>

        {/* ── Finish type ── */}
        <div style={{ marginBottom: 10 }}>
          <label style={labelStyle}>Finish Type</label>
          <select style={{ ...inputStyle, color: accent2 }} value={ftype}
            onChange={e => recalcAndSave({ wallFinishType: e.target.value as WallFinishType })}>
            {(Object.entries(WALL_FINISH_LABELS) as [WallFinishType, string][]).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>

        {/* ── Finish sides ── */}
        <div style={{ marginBottom: 12 }}>
          <label style={labelStyle}>Finish Sides</label>
          <div style={{ display: 'flex', gap: 6 }}>
            {([1, 2] as const).map(n => (
              <div key={n} onClick={() => recalcAndSave({ finishSides: n })}
                style={{
                  flex: 1, textAlign: 'center', padding: '7px 4px', borderRadius: 5, cursor: 'pointer', fontSize: 12,
                  background: finishSidesVal === n ? (darkMode ? '#2a2a3a' : '#e8eaf6') : 'var(--to-alt)',
                  border: `1px solid ${finishSidesVal === n ? '#7986cb' : 'var(--to-border)'}`,
                  color: finishSidesVal === n ? '#7986cb' : 'var(--to-sub)', fontWeight: finishSidesVal === n ? 700 : 400,
                }}>
                {n === 1 ? '1 Side' : '2 Sides'}
              </div>
            ))}
          </div>
          <div style={{ fontSize: 10, color: '#6a8a6a', marginTop: 3 }}>
            {finishSidesVal === 1 ? 'One face finished (e.g. against existing structure)' : 'Both faces finished (e.g. new stud partition — board & skim both sides)'}
          </div>
        </div>

        {/* ── Openings ── */}
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 10, color: '#6a8a6a', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Openings &amp; Deductions</span>
            {openingsArea > 0 && <span style={{ color: '#e67e22' }}>−{fmt2(openingsArea)} m²</span>}
          </div>
          {openings.map(op => (
            <div key={op.id} style={{ background: darkMode ? '#1a1a0d' : '#fffde7', border: `1px solid ${darkMode ? '#3a3a1a' : '#fff176'}`, borderRadius: 5, padding: '6px 8px', marginBottom: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <select value={op.type}
                  onChange={e => updateOpening(op.id, { type: e.target.value as WallOpeningType, label: WALL_OPENING_LABELS[e.target.value as WallOpeningType] })}
                  style={{ ...inputStyle, flex: 1, fontSize: 11, padding: '3px 5px' }}>
                  {(Object.keys(WALL_OPENING_LABELS) as WallOpeningType[]).map(k => (
                    <option key={k} value={k}>{WALL_OPENING_LABELS[k]}</option>
                  ))}
                </select>
                <button onClick={() => removeOpening(op.id)}
                  style={{ background: 'transparent', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: 14 }}>✕</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <div>
                  <label style={{ ...labelStyle, fontSize: 9 }}>Width (m)</label>
                  <NumInput type="number" step={0.05} min={0.1} style={{ ...inputStyle, fontSize: 11 }}
                    value={op.width} onChange={e => updateOpening(op.id, { width: Math.max(0.1, +e.target.value || 0.9) })} />
                </div>
                <div>
                  <label style={{ ...labelStyle, fontSize: 9 }}>Height (m)</label>
                  <NumInput type="number" step={0.05} min={0.1} style={{ ...inputStyle, fontSize: 11 }}
                    value={op.height} onChange={e => updateOpening(op.id, { height: Math.max(0.1, +e.target.value || 2.1) })} />
                </div>
              </div>
              <div style={{ fontSize: 10, color: '#8a7a3a', marginTop: 3 }}>{fmt2(op.width * op.height)} m² deducted</div>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
            {(['door', 'window', 'bifold', 'french_door', 'other'] as WallOpeningType[]).map(t => (
              <button key={t} onClick={() => addOpening(t)}
                style={{ ...btnStyle, fontSize: 10, padding: '4px 7px', background: 'transparent', borderColor: '#5a4a1a', color: '#c8a830' }}>
                + {WALL_OPENING_LABELS[t]}
              </button>
            ))}
          </div>
        </div>

        {/* ── Materials Breakdown ── */}
        {mats.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 10, color: '#6a8a6a', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6, display: 'flex', justifyContent: 'space-between' }}>
              <span>Materials Breakdown</span>
              <span style={{ color: '#4a6a4a' }}>{mats.filter(m => m.enabled).length}/{mats.length} active</span>
            </div>
            {/* Column headers */}
            <div style={{ display: 'grid', gridTemplateColumns: '14px 1fr 58px 52px 58px 8px', gap: 3, padding: '2px 4px', fontSize: 9, color: '#4a6a4a', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 }}>
              <span /><span>Item</span><span style={{ textAlign: 'right' }}>Qty</span><span style={{ textAlign: 'right' }}>£/unit</span><span style={{ textAlign: 'right' }}>Total</span><span />
            </div>
            {mats.map(m => (
              <div key={m.id} style={{
                display: 'grid', gridTemplateColumns: '14px 1fr 58px 52px 58px 8px',
                gap: 3, alignItems: 'center', padding: '4px 4px', marginBottom: 2, borderRadius: 4,
                background: m.enabled ? (darkMode ? '#0d1a0d' : '#f5f9f5') : (darkMode ? '#090f09' : '#f0f0f0'),
                border: `1px solid ${m.enabled ? (darkMode ? '#1e2e1e' : '#c8ddc8') : (darkMode ? '#111' : '#ddd')}`,
                opacity: m.enabled ? 1 : 0.5,
              }}>
                <input type="checkbox" checked={m.enabled}
                  onChange={e => toggleMaterial(m.id, e.target.checked)}
                  style={{ margin: 0, cursor: 'pointer' }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 10, color: m.enabled ? (darkMode ? '#c8d8a8' : '#2b3a2b') : '#6a8a6a', lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {m.name}{m.isOverridden && <span style={{ fontSize: 8, color: '#e67e22', marginLeft: 4 }}>✏</span>}
                  </div>
                  <div style={{ fontSize: 9, color: '#6a8a6a' }}>{m.unit}{m.wastePercent > 0 ? ` +${m.wastePercent}%` : ''}</div>
                </div>
                <NumInput type="number" step="any" min={0}
                  style={{ width: '100%', background: darkMode ? '#162216' : '#f0f4f0', border: `1px solid ${darkMode ? '#2a3a2a' : '#c8d8c8'}`, borderRadius: 3, color: m.isOverridden ? '#e67e22' : (darkMode ? '#c8d8a8' : '#2b3a2b'), fontSize: 10, padding: '2px 3px', textAlign: 'right', outline: 'none', boxSizing: 'border-box' }}
                  value={m.qty}
                  onChange={e => updateMaterial(m.id, { qty: Math.max(0, +e.target.value || 0) })}
                />
                <NumInput type="number" step="any" min={0}
                  style={{ width: '100%', background: darkMode ? '#162216' : '#f0f4f0', border: `1px solid ${darkMode ? '#2a3a2a' : '#c8d8c8'}`, borderRadius: 3, color: m.isOverridden ? '#e67e22' : (darkMode ? '#c8d8a8' : '#2b3a2b'), fontSize: 10, padding: '2px 3px', textAlign: 'right', outline: 'none', boxSizing: 'border-box' }}
                  value={m.unitRate}
                  onChange={e => updateMaterial(m.id, { unitRate: Math.max(0, +e.target.value || 0) })}
                />
                <div style={{ fontSize: 10, fontFamily: 'monospace', color: m.enabled ? (darkMode ? '#c8d8a8' : '#2b3a2b') : '#4a6a4a', textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {m.enabled ? `£${m.totalCost.toFixed(2)}` : '—'}
                </div>
                <div style={{ width: 7, height: 7, borderRadius: '50%', background: CAT_COLOR[m.category] ?? '#95a5a6', flexShrink: 0, alignSelf: 'center' }} title={m.category} />
              </div>
            ))}

            {/* Category totals */}
            <div style={{ marginTop: 8, borderTop: `1px solid ${darkMode ? '#2a3a2a' : '#dde'}`, paddingTop: 8 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                {(['labour', 'materials', 'plant', 'subcontractors', 'other'] as const)
                  .filter(cat => totals[cat] > 0)
                  .map(cat => (
                    <div key={cat} style={{ textAlign: 'center', padding: '5px 8px', background: darkMode ? '#0d1520' : '#f0f4ff', borderRadius: 4, border: `1px solid ${darkMode ? '#1a2a40' : '#c0d0ee'}`, flex: '1 1 auto', minWidth: 64 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: CAT_COLOR[cat], fontFamily: 'monospace' }}>£{totals[cat].toFixed(2)}</div>
                      <div style={{ fontSize: 9, color: '#6a8a6a', marginTop: 1, textTransform: 'capitalize' }}>{cat}</div>
                    </div>
                  ))
                }
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: darkMode ? '#0d1a20' : '#e0e8f0', borderRadius: 5, border: `1px solid ${darkMode ? '#1a3040' : '#b0c8e0'}` }}>
                <span style={{ fontSize: 11, color: '#6a8a6a' }}>Total cost (excl. markup &amp; VAT)</span>
                <span style={{ fontSize: 16, fontWeight: 700, color: accent2, fontFamily: 'monospace' }}>£{totals.total.toFixed(2)}</span>
              </div>
            </div>
          </div>
        )}

        {/* ── Confirm & Send to Quote ── */}
        {!confirmed ? (
          <div style={{ marginBottom: 12 }}>
            <button
              onClick={() => saveItemEdit({ ...item, materialsConfirmed: true })}
              disabled={mats.length === 0}
              style={{
                width: '100%', padding: '10px', borderRadius: 6, cursor: mats.length > 0 ? 'pointer' : 'not-allowed',
                background: darkMode ? '#1a3a1a' : '#dcfce7',
                border: `1px solid ${darkMode ? '#3d7a3d' : '#86efac'}`,
                color: darkMode ? '#86efac' : '#166534',
                fontSize: 13, fontWeight: 700, opacity: mats.length > 0 ? 1 : 0.5,
              }}
            >
              ✅ Confirm &amp; Send to Quote
            </button>
            <div style={{ fontSize: 10, color: '#6a8a6a', marginTop: 4, textAlign: 'center' }}>
              Review quantities &amp; rates above, then confirm to enable export.
            </div>
          </div>
        ) : (
          <div style={{
            marginBottom: 12, padding: '8px 12px', borderRadius: 6,
            background: darkMode ? '#1a3a1a' : '#dcfce7',
            border: `1px solid ${darkMode ? '#3d7a3d' : '#86efac'}`,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <span style={{ fontSize: 12, color: darkMode ? '#86efac' : '#166534', fontWeight: 700 }}>✅ Confirmed — will export to quote</span>
            <button
              onClick={() => saveItemEdit({ ...item, materialsConfirmed: false })}
              style={{ background: 'none', border: 'none', color: '#6a8a6a', cursor: 'pointer', fontSize: 11 }}>Edit</button>
          </div>
        )}

        {/* ── Client Description ── */}
        <div style={{ marginBottom: 10 }}>
          <label style={labelStyle}>Client Description (quote text)</label>
          <textarea style={{ ...inputStyle, height: 60, resize: 'none', fontSize: 11, lineHeight: 1.5 }}
            value={item.spec ?? ''}
            onChange={e => saveItemEdit({ ...item, spec: e.target.value })} />
        </div>

        <div style={{ marginBottom: 10 }}>
          <label style={labelStyle}>Drawing Ref</label>
          <input style={inputStyle} value={item.drawingRef ?? ''} onChange={e => saveItemEdit({ ...item, drawingRef: e.target.value })} />
        </div>
        {renderLevelField(item)}
        {renderLineAlignField(item)}
        {renderEstimateField(item)}

        <div style={{ marginBottom: 12 }}>
          <label style={labelStyle}>Building Regs Notes</label>
          <textarea style={{ ...inputStyle, height: 44, resize: 'none' }}
            value={item.buildingRegsNotes ?? ''}
            onChange={e => saveItemEdit({ ...item, buildingRegsNotes: e.target.value })} />
        </div>

        {/* ── Delete ── */}
        <button
          style={{ ...btnStyle, background: '#c0392b', borderColor: '#c0392b', marginTop: 4 }}
          onClick={() => {
            if (item.elementId) {
              setProject(p => ({ ...p, elements: p.elements.filter(el2 => el2.id !== item.elementId), items: p.items.filter(it => it.id !== item.id) }))
              setSelectedId(null)
            } else {
              setProject(p => ({ ...p, items: p.items.filter(it => it.id !== item.id) }))
            }
            setEditingItem(null); setEditingElement(null); setPanelMode('schedule')
          }}
        >
          🗑 Delete Wall Item
        </button>
      </div>
    )
  }

  // ── Unified Properties Panel ────────────────────────────────────────────────
  /** Which side of a foundation line is the INSIDE of the building: toward the middle of the foundation lines on the sheet (+1 = the right of the way the line was drawn, as offsetPolyline counts). With one line alone it is the right. */
  function foundationInsideSign(el: DrawnElement): 1 | -1 {
    const all = elementsOnActiveSheet(project).filter(e => e.phase === 'Foundations' && e.type === 'line').flatMap(e => e.points)
    if (all.length < 3 || el.points.length < 2) return 1
    const c = { x: all.reduce((t, p) => t + p.x, 0) / all.length, y: all.reduce((t, p) => t + p.y, 0) / all.length }
    let a = el.points[0], b = el.points[1], best = 0
    for (let i = 0; i + 1 < el.points.length; i++) { const d = Math.hypot(el.points[i + 1].x - el.points[i].x, el.points[i + 1].y - el.points[i].y); if (d > best) { best = d; a = el.points[i]; b = el.points[i + 1] } }
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1
    const dot = (c.x - (a.x + b.x) / 2) * (-dy / len) + (c.y - (a.y + b.y) / 2) * (dx / len)
    return dot >= 0 ? 1 : -1
  }
  /** the Outside / Centre / Inside buttons for a wall or foundation of this phase (compact = the small row on a schedule line) */
  function renderLineAlignButtons(phase: string, cur: LineAlign, onPick: (v: LineAlign) => void, compact: boolean, lead: string, note?: string) {
    const opts = lineAlignOptions(phase)
    return (
      <div onClick={e => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginTop: compact ? 4 : 0, marginBottom: compact ? 0 : 10 }}>
        <span style={{ fontSize: compact ? 10 : 11.5, color: 'var(--to-muted)', marginRight: 2 }}>{lead}</span>
        {opts.map(([v, label, tip]) => (
          <button key={v} title={tip} onClick={() => onPick(v)} style={{ fontSize: compact ? 10 : 11.5, padding: compact ? '1px 7px' : '3px 10px', borderRadius: 10, border: '1px solid var(--to-border)', cursor: 'pointer', fontFamily: 'inherit', background: cur === v ? 'var(--to-accent, #7fdc3c)' : 'var(--to-alt)', color: cur === v ? '#10210a' : 'var(--to-text)', fontWeight: cur === v ? 700 : 400 }}>{label}</button>
        ))}
        {note && <span style={{ flexBasis: '100%', fontSize: 10.5, color: 'var(--to-muted)' }}>{note}</span>}
      </div>
    )
  }
  /** what a pick is called in a message: 'the outside face of the wall', 'the middle of the foundation' */
  function lineAlignWords(phase: string, v: LineAlign): string {
    const what = phase === 'Foundations' ? 'foundation' : 'wall'
    if (v === 'centre') return 'the middle of the ' + what
    return 'the ' + lineAlignOptions(phase).find(o => o[0] === v)![1].toLowerCase() + (phase === 'Foundations' ? ' edge' : ' face') + ' of the ' + what
  }
  /** Which part of the wall or foundation the line you drew is: its outside face, its middle or its inside face. On each schedule row (compact) and in Properties. */
  function renderLineAlignField(item: TakeoffItem, compact = false) {
    if (!item.elementId || !isAlignPhase(item.phase)) return null
    const def = defaultLineAlign(item.phase)
    const set = (v: LineAlign) => {
      const next = v === def ? undefined : v
      setProject(p => ({ ...p, items: p.items.map(it => (it.id === item.id ? { ...it, lineAlign: next } : it)) }))
      if (editingItem?.id === item.id) setEditingItem({ ...item, lineAlign: next })
      showToast('The line you drew is now ' + lineAlignWords(item.phase, v))
    }
    return renderLineAlignButtons(item.phase, item.lineAlign ?? def, set, compact, compact ? 'Line is' : 'The line you drew is the', compact ? undefined : 'Where it sits on the plan: use it when you snapped the line to a construction line. Lengths still come from the drawn line.')
  }
  /** the same choice before drawing, in the panel with the phase's defaults: it goes onto the next walls or foundations drawn (and stays chosen until changed) */
  function renderDrawAlignField(phase: string) {
    if (!isAlignPhase(phase)) return null
    const def = defaultLineAlign(phase)
    return (
      <div style={{ marginBottom: 12 }}>
        <label style={labelStyle}>Where the line you draw sits</label>
        {renderLineAlignButtons(phase, drawAlign[phase] ?? def, v => { setDrawAlign(a => ({ ...a, [phase]: v })); showToast('The next ' + (phase === 'Foundations' ? 'foundations' : 'walls') + ' you draw: the line is ' + lineAlignWords(phase, v)) }, false, 'The line is the', 'For the next ones you draw: choose it before drawing, when you are going to snap to a construction line. You can still change each one in the schedule afterwards.')}
      </div>
    )
  }

  // ── The wall view: a wall seen straight on (lib/wall-elevation.ts) ──────────────────────────────────────
  const openWallView = (hint: { symbolId?: string | null; openingId?: string | null; elementId?: string | null; roomIdx?: number } = {}) => {
    setOpenMenu(null)
    setWallView({ symbolId: selectedSymbolId, openingId: selectedOpeningId, elementId: selectedId, roomIdx: selectedRoomIdx, ...hint })
  }

  /** the doors, windows and structural openings on the showing sheet and level, where they are on their walls */
  function wallViewOpenings(): FaceOpeningIn[] {
    const els = elementsOnActiveSheet(project)
    const out: FaceOpeningIn[] = []
    for (const o of allPlaced) {
      const el = els.find(e => e.id === o.wallId)
      const g = el && wallGeometry(el)
      const at = g ? pointAtDist(g.path, g.closed, o.distPx) : null
      if (g && at) out.push({ id: o.id, ref: o.ref, kind: o.kind, widthMm: o.widthMm, heightMm: o.heightMm, sillMm: o.sillMm, centre: { x: at.x, y: at.y }, tangent: { x: at.tx, y: at.ty }, band: g.band })
    }
    return out
  }

  /** every wall there is to look at: each side of each room (from inside it), then the sides of walls that are in no room, then the outside of the house */
  function wallViewEntries(): WallViewEntry[] {
    const mpp = project.calibration.mpp
    if (!(mpp > 0)) return []
    const walls = elementsOnActiveSheet(project).filter(el => el.phase === 'External Walls' || el.phase === 'Internal Walls & Partitions')
    const segs = (el: DrawnElement): [TakeoffPoint, TakeoffPoint][] => {
      const pts = el.type === 'rect' ? cornersOf(el) : el.points
      const n = el.type === 'line' ? pts.length - 1 : pts.length
      return Array.from({ length: Math.max(0, n) }, (_, k) => [pts[k], pts[(k + 1) % pts.length]] as [TakeoffPoint, TakeoffPoint])
    }
    /** the height of the walls drawn along a face, m */
    const heightAlong = (f: WallViewEntry['face']) => {
      let best = 0
      for (const el of walls) {
        if (!segs(el).some(([p, q]) => faceAlong(f, p, q, mpp, 0.5) > 0)) continue
        best = Math.max(best, project.items.find(it => it.elementId === el.id)?.wallHeight ?? 0)
      }
      return best
    }
    const mm = (m: number) => Math.round((m > 0 ? m : 2.4) * 1000)
    const rooms: WallViewEntry[] = []
    if (roomData && roomData.sheetId === viewKey(project)) {
      const lines = [...insideFaces().segments, ...partitionFaces().segments]
      roomData.rooms.forEach((room, i) => {
        const info = roomInfos[i]
        if (!info) return
        const faces = roomFaces(room.polygon, lines, mpp)
        const names = wallNames(faces)
        const set = roomLabelIdx[i] >= 0 ? roomLabels[roomLabelIdx[i]]?.heightM : undefined
        faces.forEach((face, k) => rooms.push({ key: `r:${i}:${k}`, group: info.name, name: names[k], face, heightMm: mm(set || heightAlong(face)), outline: room.polygon }))
      })
    }
    // the sides of walls that no room shows
    const loose: WallViewEntry[] = []
    for (const el of walls) {
      const g = wallGeometry(el)
      if (!g) continue
      segs(el).forEach(([p, q], k) => {
        const l = Math.hypot(q.x - p.x, q.y - p.y)
        if (l * mpp < MIN_FACE_M) return
        const N = { x: -(q.y - p.y) / l, y: (q.x - p.x) / l }
        for (const which of ['lo', 'hi'] as const) {
          // the outside of an outside wall is listed with the outside of the house
          if (el.phase === 'External Walls' && which === (g.band.inside === 1 ? 'lo' : 'hi')) continue
          const off = g.band[which], s = which === 'hi' ? 1 : -1
          const a = { x: p.x + N.x * off, y: p.y + N.y * off }, b = { x: q.x + N.x * off, y: q.y + N.y * off }
          const face = makeFace(a, b, { x: N.x * s, y: N.y * s })
          if (rooms.some(r => r.face.n.x * face.n.x + r.face.n.y * face.n.y > 0.9 && faceAlong(r.face, a, b, mpp, 0.12) > 0)) continue
          loose.push({ key: `w:${el.id}:${k}:${which}`, group: 'Walls not in a room', name: `${labelOf(el)}${el.phase === 'External Walls' ? ' (inside face)' : which === 'lo' ? ' (side A)' : ' (side B)'}`, face, heightMm: mm(project.items.find(it => it.elementId === el.id)?.wallHeight ?? 0) })
        }
      })
    }
    // the outside of the house, each straight side from corner to corner
    const outside: WallViewEntry[] = []
    const pieces: { id: string; points: TakeoffPoint[]; closed: boolean; flip: boolean; group: string; reachPx?: number }[] = []
    const kinds = new Map<string, NonNullable<ReturnType<typeof wallSpecFor>>>()
    for (const el of walls) {
      if (el.phase !== 'External Walls') continue
      const w = wallSpecFor(el)
      if (!w) continue
      const group = `2-ext|${w.ref}|${JSON.stringify(w.spec.layers)}`
      pieces.push({ id: el.id, points: el.type === 'rect' ? cornersOf(el) : el.points, closed: el.type !== 'line', flip: paintFlip(el, w), group, reachPx: (1.5 * totalMm(w.spec.layers)) / (mpp * 1000) })
      kinds.set(group, w)
    }
    const found: WallViewEntry['face'][] = []
    const finishes: string[] = []
    for (const ch of chainWalls(pieces, 3)) {
      const w = kinds.get(ch.group)
      const band = w ? wallBand(ch.points, w.spec, mpp, { ref: w.ref, closed: ch.closed, flip: ch.flip }) : null
      if (!band) continue
      const outer = band.inside === 1 ? band.lo : band.hi, inner = band.inside === 1 ? band.hi : band.lo
      const s = Math.sign(outer - inner) || 1
      for (const [a, b] of mergeCollinearSides(offsetPolyline(ch.points, outer, ch.closed), ch.closed)) {
        const l = Math.hypot(b.x - a.x, b.y - a.y)
        if (l * mpp < MIN_FACE_M) continue
        found.push(makeFace(a, b, { x: (-(b.y - a.y) / l) * s, y: ((b.x - a.x) / l) * s }))
        finishes.push(w!.spec.layers[0]?.kind ?? 'render')   // the first layer is the outside face
      }
    }
    // named for where each is on the plan: looking in from outside, the top wall is the one whose face points up the plan
    const words = found.map(f => sideWord({ ...f, n: { x: -f.n.x, y: -f.n.y } }))
    found.forEach((face, k) => {
      const same = words.filter(q => q === words[k]).length
      outside.push({ key: `o:${k}`, group: 'Outside of the house', name: words[k] + ' wall' + (same > 1 ? ' ' + words.slice(0, k + 1).filter(q => q === words[k]).length : ''), face, heightMm: mm(heightAlong(face)), outside: finishes[k] })
    })
    return [...rooms, ...loose, ...outside]
  }

  /** the wall to start on: the one the picked symbol, opening, wall or room is on, else the one with most on it */
  function wallViewStart(entries: WallViewEntry[], openings: FaceOpeningIn[]): string | null {
    if (!wallView || entries.length === 0) return null
    const mpp = project.calibration.mpp
    const on = entries.map(e => ({ e, items: itemsOnFace(e.face, symbolsShowing, mpp, e.heightMm), holes: openingsOnFace(e.face, openings, mpp, e.heightMm) }))
    const score = (q: (typeof on)[number]) => q.items.length * 10 + q.holes.length + (q.e.key.startsWith('r:') ? 0.5 : 0) + faceLengthPx(q.e.face) * mpp * 0.001
    const best = (list: typeof on) => list.sort((a, b) => score(b) - score(a))[0]?.e.key
    const el = wallView.elementId ? project.elements.find(e => e.id === wallView.elementId) : undefined
    const pts = el ? (el.type === 'rect' ? cornersOf(el) : el.points) : []
    return (wallView.symbolId ? best(on.filter(q => q.items.some(i => i.id === wallView.symbolId && i.view === 'front'))) : undefined)
      ?? (wallView.openingId ? best(on.filter(q => q.holes.some(h => h.id === wallView.openingId))) : undefined)
      ?? (el ? best(on.filter(q => pts.slice(1).some((p, k) => faceAlong(q.e.face, pts[k], p, mpp, 0.5) > 0))) : undefined)
      ?? (wallView.roomIdx !== undefined && wallView.roomIdx >= 0 ? best(on.filter(q => q.e.key.startsWith(`r:${wallView.roomIdx}:`))) : undefined)
      ?? best([...on]) ?? null
  }

  // ── The 3D view of a room (lib/room-scene.ts) ──────────────────────────────────────────────────────────
  const openRoom3d = (hint: { symbolId?: string | null; roomIdx?: number } = {}) => {
    setOpenMenu(null); setWallView(null)
    setRoom3d({ symbolId: selectedSymbolId, roomIdx: selectedRoomIdx, ...hint })
  }

  /** every room on the showing plan, ready to be built in 3D */
  function room3dEntries(): Room3dEntry[] {
    const mpp = project.calibration.mpp
    if (!(mpp > 0) || !roomData || roomData.sheetId !== viewKey(project)) return []
    const fit = [...insideFaces().segments, ...partitionFaces().segments]
    // where there really are walls: both faces of every wall drawn
    const real: [TakeoffPoint, TakeoffPoint][] = []
    const walls = elementsOnActiveSheet(project).filter(el => el.phase === 'External Walls' || el.phase === 'Internal Walls & Partitions')
    for (const el of walls) {
      const g = wallGeometry(el)
      if (!g) continue
      const n = g.closed ? g.path.length : g.path.length - 1
      for (let k = 0; k < n; k++) {
        const p = g.path[k], q = g.path[(k + 1) % g.path.length], l = Math.hypot(q.x - p.x, q.y - p.y)
        if (l < 1e-6) continue
        for (const off of [g.band.lo, g.band.hi]) {
          const N = { x: (-(q.y - p.y) / l) * off, y: ((q.x - p.x) / l) * off }
          real.push([{ x: p.x + N.x, y: p.y + N.y }, { x: q.x + N.x, y: q.y + N.y }])
        }
      }
    }
    const heights = new Map<number, number>()
    for (const e of wallViewEntries()) if (e.key.startsWith('r:')) { const i = +e.key.split(':')[1]; heights.set(i, Math.max(heights.get(i) ?? 0, e.heightMm)) }
    const out: Room3dEntry[] = []
    roomData.rooms.forEach((room, i) => {
      const info = roomInfos[i]
      if (!info) return
      const faces = roomFaces(room.polygon, fit.length ? fit : real, mpp, 0.08)
      out.push({ key: `r:${i}`, name: info.name, polygon: room.polygon, faces, wallLines: [...fit, ...real], heightMm: heights.get(i) ?? 2400 })
    })
    return out
  }

  function renderRoom3d() {
    if (!room3d) return null
    const mpp = project.calibration.mpp
    const loading = mpp > 0 && (!roomData || roomData.sheetId !== viewKey(project))
    const rooms = loading ? [] : room3dEntries()
    // start in the room picked, else the room the picked symbol stands in, else the room with the most in it
    const sym = room3d.symbolId ? symbolsShowing.find(q => q.id === room3d.symbolId) : undefined
    const at = (q: { x: number; y: number }) => (roomData ? roomIndexAt(roomData.rooms, q) : -1)
    const counts = rooms.map((_, i) => symbolsShowing.filter(q => at(q) === i).length)
    const start = sym && at(sym) >= 0 ? at(sym) : room3d.roomIdx !== undefined && room3d.roomIdx >= 0 ? room3d.roomIdx : counts.indexOf(Math.max(0, ...counts))
    return <Room3dModal rooms={rooms} startKey={`r:${Math.max(0, start)}`} loading={loading} symbols={symbolsShowing} openings={wallViewOpenings()} mpp={mpp} onClose={() => setRoom3d(null)} />
  }

  function renderWallView() {
    if (!wallView) return null
    const mpp = project.calibration.mpp
    const loading = mpp > 0 && (!roomData || roomData.sheetId !== viewKey(project))
    const entries = loading ? [] : wallViewEntries()
    const openings = wallViewOpenings()
    return (
      <WallViewModal
        entries={entries} startKey={wallViewStart(entries, openings)} loading={loading}
        symbols={symbolsShowing} openings={openings} mpp={mpp}
        onSill={(id, sillMm) => changePlaced(list => list.map(o => (o.id === id ? { ...o, sillMm } : o)))}
        onClose={() => setWallView(null)}
        on3d={key => openRoom3d({ symbolId: null, roomIdx: key.startsWith('r:') ? +key.split(':')[1] : -1 })}
      />
    )
  }

  /** the tick that makes an item a drawing only (or an estimate again) */
  function renderEstimateField(item: TakeoffItem) {
    if (!item.elementId) return null
    const isWall = item.phase === 'External Walls' || item.phase === 'Internal Walls & Partitions'
    return (
      <div style={{ marginBottom: 10 }}>
        {isWall && <button type="button" onClick={() => openWallView({ elementId: item.elementId })} title="This wall seen straight on, with its doors, windows and the symbols against it" style={{ display: 'block', width: '100%', marginBottom: 8, padding: '7px 10px', fontSize: 12, borderRadius: 6, cursor: 'pointer', border: '1px solid var(--to-border)', background: 'transparent', color: 'var(--to-text)', fontFamily: 'inherit' }}>▥ Wall view</button>}
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 7, fontSize: 12, color: 'var(--to-text)', cursor: 'pointer' }}>
          <input type="checkbox" style={{ marginTop: 2 }} checked={!!item.notEstimated} onChange={e => saveItemEdit({ ...item, notEstimated: e.target.checked || undefined })} />
          <span>Not estimated: a drawing only<span style={{ display: 'block', fontSize: 10.5, color: 'var(--to-muted)' }}>It stays on the plan (rooms and snapping still use it) but has no calculator, is not priced and is not sent to the quote.</span></span>
        </label>
      </div>
    )
  }

  function renderUnifiedProperties(rawItem: TakeoffItem) {
    if (rawItem.notEstimated) {
      const el = rawItem.elementId ? project.elements.find(e => e.id === rawItem.elementId) : undefined
      const isWall = rawItem.phase === 'External Walls' || rawItem.phase === 'Internal Walls & Partitions'
      const types = rawItem.phase === 'External Walls' ? allWallMakeups : []
      return (
        <div style={{ padding: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--to-textb)', marginBottom: 2 }}>{rawItem.phase}: a drawing only</div>
          <div style={{ fontSize: 11, color: 'var(--to-muted)', marginBottom: 10, lineHeight: 1.45 }}>Not estimated: no calculator, no price, nothing goes to the quote. It is shown lighter on the plan.</div>
          <div style={{ marginBottom: 10 }}>
            <label style={labelStyle}>Name</label>
            <input style={inputStyle} value={rawItem.name} onChange={e => saveItemEdit({ ...rawItem, name: e.target.value })} />
          </div>
          {isWall && types.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <label style={labelStyle}>What the wall is (for how it is drawn)</label>
              <select style={inputStyle} value={rawItem.floorMakeupId ?? ''} onChange={e => saveItemEdit({ ...rawItem, floorMakeupId: e.target.value || undefined })}>
                <option value="">The usual cavity wall</option>
                {types.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
          )}
          {el && <div style={{ fontSize: 11, color: 'var(--to-muted)', marginBottom: 10 }}>{rawItem.unit === 'm²' ? fmt2(rawItem.qty) + ' m²' : (rawItem.length ?? rawItem.qty).toFixed(2) + ' m'} drawn</div>}
          {renderLevelField(rawItem)}
          {renderEstimateField(rawItem)}
        </div>
      )
    }

    // ── 1. Resolve linked element ──────────────────────────────────────────
    const linkedEl = rawItem.elementId
      ? project.elements.find(e => e.id === rawItem.elementId) ?? null
      : null
    let item = rawItem

    // ── 2. Auto-init (same logic as old renderProperties waterfall) ────────

    // Demo
    if ((item.phase === 'Demolition' || (item.phase as string) === 'Site Setup & Demolition') && !item.demoSubphaseId) {
      // a new line starts on the first sub-phase that has tasks and no calculator for its work; when every one has, on the first calculator
      const _defSub  = liveDemoSubs.find(sb => !sb.calculatorId && sb.tasks.length > 0 && !demoReplaced(sb.id))
      const _defTask = _defSub?.tasks[0]
      if (_defSub && _defTask) {
      const _q = item.qty > 0 ? item.qty : _defTask.defaultQty
      item = {
        ...item,
        name: _defTask.name, spec: _defTask.clientDescription,
        demoSubphaseId: _defSub.id, demoTaskId: _defTask.id,
        demoMarkupPct: _defSub.markupPct, subPhase: _defSub.name,
        unit: _defTask.unit, qty: _q,
        demoLabour:        +(_defTask.labourCost        * _q).toFixed(2),
        demoMaterials:     +(_defTask.materialCost      * _q).toFixed(2),
        demoPlant:         +(_defTask.plantCost         * _q).toFixed(2),
        demoWaste:         +(_defTask.wasteCost         * _q).toFixed(2),
        demoSubcontractor: +(_defTask.subcontractorCost * _q).toFixed(2),
        demoOther:         +(_defTask.otherCost         * _q).toFixed(2),
      }
      saveItemEdit(item)
      } else {
        // no Demolition sub-phase has tasks (Back Office keeps only calculator entries): start on the first calculator entry rather than an unpriced blank line
        const _calcSub = liveDemoSubs.find(sb => sb.calculatorId)
        if (_calcSub) {
          const _boSub = boSubPhases.find(b => b.canonical_id === 'demo-' + _calcSub.id)
          item = {
            ...item, name: _calcSub.name, spec: '', demoSubphaseId: _calcSub.id, demoTaskId: undefined, demoMarkupPct: _calcSub.markupPct, subPhase: _calcSub.name,
            taskSubphaseId: _boSub?.id, assemblyResult: undefined, assemblyCalcState: undefined,
            demoLabour: 0, demoMaterials: 0, demoPlant: 0, demoWaste: 0, demoSubcontractor: 0, demoOther: 0,
          }
          saveItemEdit(item)
        }
      }
    }

    // External Walls
    if (item.phase === 'External Walls') {
      const _allWT = allWallMakeups
      if (!item.floorMakeupId) {
        item = { ...item, floorMakeupId: _allWT[0].id, spec: _allWT[0].clientDescription }
        saveItemEdit(item)
      }
      if (linkedEl?.type === 'line' && item.wallHeight == null) {
        const _gross = +((item.length ?? 0) * 2.7).toFixed(3)
        item = { ...item, wallHeight: 2.7, area: _gross, qty: +Math.max(0, _gross - openingsAreaOf(item)).toFixed(3), unit: 'm²' }
        saveItemEdit(item)
      }
    }

    // Plastering: a line is priced by Finish Type and wall height, unless the room calculator (Internal Plastering & Boarding by room) was picked for it
    const _plasterCalc = item.phase === 'Plastering & Boarding' && !!resolveBuiltAssembly(item)
    if (item.phase === 'Plastering & Boarding' && !_plasterCalc) {
      if (!item.floorMakeupId) {
        item = { ...item, floorMakeupId: PLASTER_MAKEUPS[0].id, spec: PLASTER_MAKEUPS[0].clientDescription }
        saveItemEdit(item)
      }
      if (linkedEl?.type === 'line' && item.wallHeight == null) {
        const _sides = item.plasterFinishSides ?? 1
        const _gross = +((item.length ?? 0) * 2.4).toFixed(3)
        item = { ...item, wallHeight: 2.4, plasterFinishSides: _sides, area: _gross, qty: +(_gross * _sides).toFixed(3), unit: 'm²' }
        saveItemEdit(item)
      }
    }

    // Internal Walls
    if (item.phase === 'Internal Walls & Partitions' && linkedEl?.type === 'line' && !item.wallConstructionType) {
      const _defH: number = 2.4
      const _defSides: 1 | 2 = 2
      const _gross = +((item.length ?? 0) * _defH).toFixed(3)
      const _net = +Math.max(0, _gross - openingsAreaOf(item)).toFixed(3)   // doors and windows already drawn on it come off
      item = {
        ...item,
        wallConstructionType: 'stud_metal_70' as WallConstructionType,
        wallFinishType:       'board_skim'     as WallFinishType,
        finishSides: _defSides, wallHeight: _defH,
        area: _gross, qty: _net, unit: 'm²',
        calculatedMaterials: calcMaterialLines('stud_metal_70', 'board_skim', _defSides, _net),
        materialsConfirmed: false,
      }
      saveItemEdit(item)
    }

    // Foundation line — auto-init dimensions on first open
    if (item.phase === 'Foundations' && linkedEl?.type === 'line' && item.foundationWidth == null) {
      const _len = item.length ?? 0
      const _wM  = 0.6    // 600mm default
      const _dM  = 1.0    // 1000mm default
      item = {
        ...item,
        foundationWidth: 600, foundationDepth: 1000, foundationType: item.foundationType ?? 'trench_fill',
        unit:   'lm',
        qty:    +_len.toFixed(3),
        area:   +(_len * _wM).toFixed(3),
        volume: +(_len * _wM * _dM).toFixed(3),
      }
      saveItemEdit(item)
    }

    // Buildup (Floors, Foundations, rect/polygon External Walls, Plastering rect)
    const _phaseMakeups = PHASE_MAKEUPS[item.phase]
    const _isBuildupItem = (!!item.floorMakeupId || (!!_phaseMakeups && !!linkedEl && linkedEl.type !== 'line')) && !_plasterCalc
    if (_isBuildupItem && !item.floorMakeupId) {
      const _idx = item.phase === 'Floors & Screeds' ? 1 : 0
      const _dm  = (_phaseMakeups ?? FLOOR_MAKEUPS)[_idx]
      item = { ...item, floorMakeupId: _dm.id, spec: _dm.clientDescription }
      saveItemEdit(item)
    }

    // Generic phase tasks — Internal Walls has its own dedicated sub-phase picker below
    // (recipe engine or assembly calculator, depending on what's picked), so it's excluded
    // here rather than also being auto-stamped with flat-task cost fields nothing displays.
    const _subs = item.phase === 'Internal Walls & Partitions' ? [] : getAllSubphasesForPhase(item.phase)
    const _phaseHasTasks = _subs.length > 0
    if (_phaseHasTasks && !item.taskSubphaseId && !_isBuildupItem) {
      const _ds = _subs[0]; const _dt = _ds?.tasks[0]
      const _dsCanon = _ds ? boSubPhases.find(b => b.id === _ds.id)?.canonical_id : undefined
      if (_ds && MARKER_CALC_PHASES.has(item.phase) && _dsCanon && BUILT_ASSEMBLY_CANON_IDS[_dsCanon]) {
        // The first sub-phase is priced by its calculator: carry it onto the item, with no flat task
        item = { ...item, taskSubphaseId: _ds.id, subPhase: _ds.name }
        saveItemEdit(item)
      } else if (_ds && _dt) {
        const _q = item.qty > 0 ? item.qty : _dt.defaultQty
        item = {
          ...item, name: _dt.name, spec: _dt.notes ?? '',
          taskSubphaseId: _ds.id, taskId: _dt.id, taskMarkupPct: _ds.markupPct,
          subPhase: _ds.name, unit: _dt.unit, qty: _q,
          taskLabour:        +(_dt.labour        * _q).toFixed(2),
          taskMaterials:     +(_dt.materials     * _q).toFixed(2),
          taskPlant:         +(_dt.plant         * _q).toFixed(2),
          taskSubcontractor: +(_dt.subcontractor * _q).toFixed(2),
          taskOther:         +(_dt.other         * _q).toFixed(2),
        }
        saveItemEdit(item)
      }
    }

    // ── 3. Phase flags ─────────────────────────────────────────────────────
    const isLineBased      = linkedEl?.type === 'line'
    const isDemoPhase      = item.phase === 'Demolition' || (item.phase as string) === 'Site Setup & Demolition'
    // a demolition item priced by a calculator (Wall Removal / Knock-Through) is not a task item
    const isDemoCalc       = isDemoPhase && !!demoCalcSub(item)
    const isDemo           = isDemoPhase && !isDemoCalc
    // Wall Removal and Render Hack-Off are sized by the drawn line (its length is the first wall's length); the other demolition calculators take typed sizes, so the line is just a marker
    const _demoMarker      = isDemoCalc && !['demo-wall-removal-calc', 'demo-render-hackoff-calc'].includes(demoCalcSub(item)?.calculatorId ?? '')
    const isExtWall        = item.phase === 'External Walls'
    const isIntWall        = item.phase === 'Internal Walls & Partitions' && isLineBased
    const isPlaster        = item.phase === 'Plastering & Boarding' && !_plasterCalc
    const isBuildup        = _isBuildupItem
    const isFoundationLine = item.phase === 'Foundations' && isLineBased
    const isTurf           = isBuildup && item.phase === 'External Works & Landscaping'
    // Decoration is a task phase, except when the sub-phase picked has a calculator (Internal decoration): then the calculator prices it
    const isDecoCalc       = MARKER_CALC_PHASES.has(item.phase) && !!resolveBuiltAssembly(item)
    // the external render and wall insulation calculators take their first wall's length from the drawn line, so the card shows the length, not a marker
    const _lengthFedCalc    = isDecoCalc && ((item.phase === 'Plastering & Boarding' && ['plaster-render', 'plaster-render-hackoff', 'plaster-insul-wall'].includes(boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id ?? '')) || (item.phase === 'Drainage & Services' && boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id === 'drain-runs') || (item.phase === 'Plumbing & Heating' && boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id === 'plumb-pipework') || (item.phase === 'Structural Frame' && ['sf-openings-calc', 'sf-steel-calc'].includes(boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id ?? '')))
    // the tiling calculators are sized from what is drawn: an area gives the first room its size, a line gives wall tiling its first wall's length
    const _tileCalc        = isDecoCalc && item.phase === 'Tiling & Finishes'
    // Tiling Preparation: the drawing says what it is for (the floor, the walls, or both) before it is priced
    const _prepCalc        = _tileCalc && boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id === 'tile-prep-rooms'
    // warm-water underfloor heating is sized from the area drawn: it becomes the first zone, named for the room it sits in
    // (also the skirting and trim calculator: a drawn area is its first room, named for the room it sits in, just as for underfloor heating)
    const _ufhCalc         = isDecoCalc && ((item.phase === 'Plumbing & Heating' && boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id === 'plumb-ufh') || (item.phase === 'Joinery & Fixtures' && ['join-skirting-rooms', 'join-flooring-rooms'].includes(boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id ?? '')))
    const _stairCalc       = isDecoCalc && item.phase === 'Joinery & Fixtures' && boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id === 'join-stairs-calc'
    const _kitchenCalc     = isDecoCalc && item.phase === 'Joinery & Fixtures' && boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id === 'join-kitchen-fit'
    const _furnCalc        = isDecoCalc && item.phase === 'Joinery & Fixtures' && boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id === 'join-furniture-calc'
    const _steelCalc       = isDecoCalc && item.phase === 'Structural Frame' && boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id === 'sf-steel-calc'
    const _structOpenCalc  = isDecoCalc && item.phase === 'Structural Frame' && boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id === 'sf-openings-calc'
    const _siteCalc        = isDecoCalc && item.phase === 'Site Setup'
    const _secondFixCalc   = isDecoCalc && item.phase === 'Joinery & Fixtures' && boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id === 'join-secondfix-calc'
    // chambers, manholes, gullies and connections are typed in the calculator, item by item (a drawing is only a marker until they can be placed on the plan)
    const _drainItemsCalc  = isDecoCalc && item.phase === 'Drainage & Services' && boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id === 'drain-chambers-gullies'
    const isTaskPhase      = _phaseHasTasks && !isBuildup && !isExtWall && !isPlaster && !isIntWall && !isDemo && !isDemoCalc && !isFoundationLine && !isDecoCalc
    const showWallLine     = isLineBased && (isExtWall || isIntWall || isPlaster)
    const hasOpenings      = (isExtWall || isIntWall || isPlaster) && isLineBased

    // Internal Walls: the selected sub-phase (live from Back Office, same as every other phase).
    const intWallSubs   = isIntWall ? getAllSubphasesForPhase('Internal Walls & Partitions') : []
    const intWallSelSub = intWallSubs.find(s => s.id === item.taskSubphaseId) ?? intWallSubs[0]

    // Does the selected sub-phase (internal) or Build-up Type (external) have a built assembly
    // calculator? See resolveBuiltAssembly. When it does, it has final say on measurements/
    // materials/pricing, so all the old recipe-engine/build-up UI below is suppressed.
    const isRoof = item.phase === 'Roof'
    // A raft is a shape in Foundations, sized from the box it sits in (like a roof)
    const isFoundationShape = item.phase === 'Foundations' && !isLineBased && !!linkedEl
    // A floor is a shape too, sized from its area and perimeter
    const isFloorShape = item.phase === 'Floors & Screeds' && !isLineBased && !!linkedEl
    const builtAssembly = (isIntWall || isExtWall || isRoof || isFoundationLine || isFoundationShape || isFloorShape || isDecoCalc || isDemoCalc) ? resolveBuiltAssembly(item) : undefined
    const hideForBuiltAssembly = (isIntWall || isExtWall || isRoof || isFoundationLine || isFoundationShape || isFloorShape || isDecoCalc || isDemoCalc) && !!builtAssembly

    // The calculator is too big for this ~300px panel, so the panel shows a summary card and the
    // calculator itself opens full size in a window (see AssemblyWindow.tsx). A wall is sized by its
    // length; a roof by the box its drawn shape sits in.
    const isBoxShape = isRoof || isFoundationShape
    const roofBox = isBoxShape ? drawnBoxMm(item) : undefined
    // A LINE drawn for walls (Wall Tiling, or the walls of Tiling Preparation) is its own OPEN length. drawnAreaPerimeter closes any drawing of three or more points into a shape (right for a floor drawn with the Line tool), which for a
    // wall line adds the side that closes it: a U of 4.01m of line came out as 2.0m² and 6.07m of wall. So such a line hands the calculator no area, only its length.
    const _tileCanon = _tileCalc ? boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id : undefined
    const _wallLineOnly = _tileCalc && linkedEl?.type === 'line' && (_tileCanon === 'tile-wall-rooms' || (_tileCanon === 'tile-prep-rooms' && (item.prepScope ?? 'walls') === 'walls'))
    const floorDims = (isFloorShape || _tileCalc || _ufhCalc) && !_wallLineOnly ? drawnAreaPerimeter(item) : undefined
    // a block and beam floor with a beam direction chosen: the beams span the side they run along (the drawn box's height when they run up and down, its width when left to right)
    const _isBlockBeam = isFloorShape && (boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id === 'fs-block-beam' || item.floorMakeupId === 'block_beam')
    const _bbEl = _isBlockBeam && item.beamDir && item.elementId ? project.elements.find(e => e.id === item.elementId) : undefined
    const beamSpanMm = _bbEl ? (() => { const bx = boxOf(_bbEl.type === 'rect' ? cornersOf(_bbEl) : _bbEl.points); return Math.round((item.beamDir === 'vertical' ? bx.h : bx.w) * project.calibration.mpp * 1000) })() : undefined
    const _ufhEl = (_ufhCalc || _tileCalc) && item.elementId ? project.elements.find(e => e.id === item.elementId) : undefined
    const ufhRoomName = (() => {
      if (!_ufhEl || !roomData) return undefined
      const ri = roomIndexAt(roomData.rooms, centroid(_ufhEl.type === 'rect' ? cornersOf(_ufhEl) : _ufhEl.points))
      return ri >= 0 ? (roomLabels[roomLabelIdx[ri]]?.name?.trim() || undefined) : undefined
    })()
    const renderAssemblyPanel = (savePatch: Partial<TakeoffItem>) => builtAssembly && (
      // keyed by the wall and the kind of calculator: picking another wall (or another build-up type) must start a NEW calculator from THAT wall's own saved values, never carry on with the last wall's
      <AssemblyItemPanel
        key={item.id + '|' + (item.floorMakeupId ?? '') + '|' + (item.taskSubphaseId ?? '') + '|' + (item.demoSubphaseId ?? '') + '|' + (item.prepScope ?? '')}
        name={item.name}
        lengthM={item.length ?? 0}
        measureLabel={isBoxShape ? 'Size' : isFloorShape || ((_tileCalc || _ufhCalc) && floorDims) ? 'Area' : _tileCalc && (item.length ?? 0) > 0 ? 'Length' : (isDecoCalc && !_lengthFedCalc) || _demoMarker ? 'Marker' : undefined}
        measureText={isBoxShape ? (roofBox ? `${(roofBox.lengthMm / 1000).toFixed(2)} × ${(roofBox.widthMm / 1000).toFixed(2)} m` : 'Not drawn') : isFloorShape || ((_tileCalc || _ufhCalc) && floorDims) ? (floorDims ? `${floorDims.areaM2.toFixed(1)} m²` : 'Not drawn') : _tileCalc && (item.length ?? 0) > 0 ? `${(item.length ?? 0).toFixed(2)} m` : _demoMarker ? 'sizes are typed in the calculator' : isDecoCalc && !_lengthFedCalc ? (_drainItemsCalc ? 'chambers and gullies are set in the calculator' : _stairCalc ? 'staircases are set in the calculator' : _kitchenCalc ? 'kitchens are set in the calculator' : _furnCalc ? 'fitted furniture is set in the calculator' : _structOpenCalc ? 'openings are set in the calculator' : _secondFixCalc ? 'items are set in the calculator' : _siteCalc ? 'sizes and weeks are set in the calculator' : item.phase === 'Windows & Doors' ? 'openings are set in the calculator' : 'rooms are set in the calculator') : undefined}
        saved={item.assemblyResult}
        open={assemblyWindowItemId === item.id}
        onOpen={() => setAssemblyWindowItemId(item.id)}
        onClose={() => setAssemblyWindowItemId(null)}
      >
        <SharedWallAreasProvider rooms={sharedWallRoomsFrom(project.items.map(i => i.assemblyCalcState))} prepFloors={sharedPrepFloorsFrom(project.items.map(i => i.assemblyCalcState))}>
        {builtAssembly.render({
          externalLengthMm: isBoxShape ? roofBox?.lengthMm : ((item.length ?? 0) > 0 ? Math.round((item.length ?? 0) * 1000) : undefined),
          externalWidthMm: isBoxShape ? roofBox?.widthMm : undefined,
          fallDir: isRoof ? item.fallDir : undefined,
          extraJoists: isRoof && linkedEl ? extraJoistAtMm(item, linkedEl).length : undefined,
          extraJoistAt: isRoof && linkedEl ? extraJoistAtMm(item, linkedEl) : undefined,
          externalAreaM2: floorDims?.areaM2,
          externalPerimeterM: floorDims?.perimeterM,
          externalName: ufhRoomName,
          externalSpanMm: beamSpanMm,
          variant: item.floorMakeupId === 'cold_flat_roof' && !item.taskSubphaseId ? 'cold' : undefined,
          labourTrades,
          calcState: item.assemblyCalcState,
          wallOpenings: (isExtWall || isIntWall) && item.elementId ? planWallOpenings(livePlaced, item.elementId, project.calibration.mpp) : undefined,
          // a wall drawn here starts with no window or door: the calculator shows what is drawn on it (cavity walls are fed them), not its own sample
          noSampleOpenings: item.elementId ? true : undefined,
          // a wall starts the calculator at the height it was drawn at (the calculator's own 2.4m used to be taken whatever the wall was, so the wall, 3m in its Properties, was priced 2.4m high)
          initialHeightMm: (isExtWall || isIntWall) && (item.wallHeight ?? 0) > 0 ? Math.round((item.wallHeight ?? 0) * 1000) : undefined,
          basics: isFoundationLine ? { widthMm: item.foundationWidth ?? 600, depthMm: item.foundationDepth ?? 1000 } : undefined,
          planRooms: roomData ? roomInfos : undefined,
          prepScope: _prepCalc ? (item.prepScope ?? (linkedEl?.type === 'line' ? 'walls' : 'floor')) : undefined,
          onSave: result => {
            const { calcState, state: _state, size, ...res } = result
            saveItemEdit({
              ...item, ...savePatch, assemblyResult: res, assemblyCalcState: calcState, name: result.name, roomName: result.location || item.roomName,
              // a foundation line is drawn as wide as the calculator says (and its depth follows too)
              ...(isFoundationLine && size?.widthMm ? { foundationWidth: Math.round(size.widthMm) } : {}),
            })
            setAssemblyWindowItemId(null)
            // A size typed over inside the calculator carries back to the drawing: the drawn line, roof box or floor is scaled to match, and its quantity, label and area follow (the drawing is what Take-off measures from)
            const drawn = item.elementId ? project.elements.find(e => e.id === item.elementId) : undefined
            const kind = isBoxShape ? 'box' : isFloorShape ? 'area' : isLineBased ? 'line' : null
            const plan = drawn && kind && size ? planResize(kind, drawn.points, project.calibration.mpp, size, kind === 'box' && item.joistDir ? lengthAlongX(0, 0, item.joistDir) : undefined) : null
            if (drawn && plan) {
              setProject(p => {
                const elements = p.elements.map(e => (e.id === drawn.id ? { ...e, points: applyResize(e.points, plan) } : e))
                return { ...p, elements, items: recalcItemsForMpp(p.items, elements, p.calibration.mpp, new Set([drawn.id])) }
              })
              showToast(`Drawing changed to match the calculator: ${plan.was} → ${plan.now}`)
            }
          },
        })}
        </SharedWallAreasProvider>
      </AssemblyItemPanel>
    )

    // ── 4. Computed wall measurements ──────────────────────────────────────
    const wallLength     = item.length ?? 0
    const wallHeight     = item.wallHeight ?? (isExtWall ? 2.7 : 2.4)
    const openings       = item.openings ?? []
    const grossArea      = showWallLine ? +(wallLength * wallHeight).toFixed(3) : (item.area ?? 0)
    const openingsArea   = +openingsAreaOf(item).toFixed(3)
    const netArea        = +(Math.max(0, grossArea - openingsArea)).toFixed(3)
    const finishSidesVal = (item.finishSides ?? 2) as 1 | 2
    const plasterSides   = (item.plasterFinishSides ?? 1) as 1 | 2
    const finishArea     = +(netArea * finishSidesVal).toFixed(3)
    const wallPerimeter  = isLineBased ? wallLength
      : (linkedEl?.type === 'rect'    ? rectPerimeter(linkedEl.points, project.calibration.mpp)
        : linkedEl?.type === 'polygon' ? polyPerimeter(linkedEl.points, project.calibration.mpp)
        : 0)

    // ── 4b. Foundation line computed values ────────────────────────────────
    const foundLength  = item.length ?? 0
    const foundWidthMM = item.foundationWidth  ?? 600
    const foundDepthMM = item.foundationDepth  ?? 1000
    const foundWidthM  = foundWidthMM / 1000
    const foundDepthM  = foundDepthMM / 1000
    const foundArea    = +(foundLength * foundWidthM).toFixed(3)       // m² footprint
    const foundVolume  = +(foundLength * foundWidthM * foundDepthM).toFixed(3) // m³ excavation/concrete

    function recalcFoundationAndSave(patch: Partial<TakeoffItem>) {
      let m   = { ...item, ...patch }
      // the saved strip / trench fill calculator follows the width and depth set here, and its price (made at the old size) is cleared so it cannot be quoted at the wrong size
      const wChanged = patch.foundationWidth !== undefined && patch.foundationWidth !== item.foundationWidth
      const dChanged = patch.foundationDepth !== undefined && patch.foundationDepth !== item.foundationDepth
      if ((wChanged || dChanged) && m.assemblyCalcState?.values?.AssemblyStripFoundationDemo) {
        let snap: CalcStateSnapshot | undefined = m.assemblyCalcState
        if (wChanged) snap = withCalcNumber(snap, 'AssemblyStripFoundationDemo', 'widthMm', patch.foundationWidth!)
        if (dChanged) snap = withCalcNumber(snap, 'AssemblyStripFoundationDemo', 'depthMm', patch.foundationDepth!)
        m = { ...m, assemblyCalcState: snap, assemblyResult: undefined }
        showToast('Size changed: open the foundation calculator and Save & Price it again')
      }
      const len = foundLength
      const wM  = (m.foundationWidth  ?? 600)  / 1000
      const dM  = (m.foundationDepth  ?? 1000) / 1000
      saveItemEdit({ ...m,
        unit:   'lm',
        qty:    +len.toFixed(3),
        area:   +(len * wM).toFixed(3),
        volume: +(len * wM * dM).toFixed(3),
      })
    }

    const FOUNDATION_TYPE_OPTIONS = [
      { value: 'trench_fill', label: 'Trench Fill',      makeupId: 'trench_fill' },
      { value: 'strip',       label: 'Strip Footing',    makeupId: 'strip_found' },
      { value: 'pad_edge',    label: 'Pad / Edge Beam',  makeupId: 'pad_found'   },
      { value: 'raft_edge',   label: 'Raft Edge Beam',   makeupId: 'raft_found'  },
      { value: 'piled',       label: 'Piled Foundation (piles and beam)', makeupId: 'piled_found' },
      { value: 'underpin',    label: 'Underpinning (existing wall)',       makeupId: null },
      { value: 'other',       label: 'Other',            makeupId: null          },
    ]
    // Resolve the FOUNDATION_MAKEUPS entry for the current foundationType
    const foundMakeupId = FOUNDATION_TYPE_OPTIONS.find(o => o.value === (item.foundationType ?? 'trench_fill'))?.makeupId ?? null
    const foundMakeup   = foundMakeupId ? FOUNDATION_MAKEUPS.find(m => m.id === foundMakeupId) : null

    // ── 5. Wall helpers ────────────────────────────────────────────────────
    function recalcWallAndSave(patch: Partial<TakeoffItem>) {
      const merged = { ...item, ...patch }
      const h    = merged.wallHeight    ?? wallHeight
      const ops  = [...(merged.openings ?? openings), ...(item.drawnOpenings ?? [])]
      const newGross = +(wallLength * h).toFixed(3)
      const newOpA   = +ops.reduce((s, o) => s + o.width * o.height, 0).toFixed(3)
      const newNet   = +(Math.max(0, newGross - newOpA)).toFixed(3)
      if (isIntWall) {
        const sides = (merged.finishSides ?? finishSidesVal) as 1 | 2
        const ct = (merged.wallConstructionType ?? item.wallConstructionType ?? 'stud_metal_70') as WallConstructionType
        const ft = (merged.wallFinishType       ?? item.wallFinishType       ?? 'board_skim')    as WallFinishType
        const newMats = calcMaterialLines(ct, ft, sides, newNet, merged.calculatedMaterials)
        saveItemEdit({ ...merged, area: newGross, qty: newNet, unit: 'm²', calculatedMaterials: newMats, materialsConfirmed: false })
      } else if (isPlaster) {
        const sides = (merged.plasterFinishSides ?? plasterSides) as 1 | 2
        saveItemEdit({ ...merged, area: newGross, qty: +(newNet * sides).toFixed(3), unit: 'm²' })
      } else {
        saveItemEdit({ ...merged, area: newGross, qty: newNet, unit: 'm²' })
      }
    }

    function addOpening(type: WallOpeningType) {
      const def = WALL_OPENING_DEFAULTS[type]
      recalcWallAndSave({ openings: [...openings, { id: uid(), type, label: WALL_OPENING_LABELS[type], width: def.width, height: def.height }] })
    }
    function updateOpening(id: string, changes: Partial<WallOpening>) {
      recalcWallAndSave({ openings: openings.map(o => o.id === id ? { ...o, ...changes } : o) })
    }
    function removeOpening(id: string) {
      recalcWallAndSave({ openings: openings.filter(o => o.id !== id) })
    }

    // ── 6. Material engine helpers (Int Wall) ──────────────────────────────
    const mats      = item.calculatedMaterials ?? []
    const matTotals = sumByCategory(mats)
    function updateMaterial(matId: string, patch: { qty?: number; unitRate?: number }) {
      saveItemEdit({ ...item, calculatedMaterials: mats.map(m => m.id === matId ? recalcMaterial(m, patch) : m) })
    }
    function toggleMaterial(matId: string, enabled: boolean) {
      saveItemEdit({ ...item, calculatedMaterials: mats.map(m => m.id === matId ? { ...m, enabled } : m) })
    }

    // ── 7. Demo data & helpers ─────────────────────────────────────────────
    const allDemoSubs  = (isDemo || isDemoCalc) ? liveDemoSubs : []
    // what the Construction Type list offers: not an old list a calculator now prices, except the one this item already is
    const demoChoices  = allDemoSubs.filter(s => !demoReplaced(s.id) || s.id === item.demoSubphaseId)
    const demoSub      = allDemoSubs.find(s => s.id === item.demoSubphaseId) ?? allDemoSubs[0]
    const demoTask     = demoSub?.tasks.find(t => t.id === item.demoTaskId) ?? demoSub?.tasks[0]
    const demoMarkup   = item.demoMarkupPct ?? demoSub?.markupPct ?? 20
    const demoLabour   = item.demoLabour        ?? 0
    const demoMats     = item.demoMaterials     ?? 0
    const demoPlant    = item.demoPlant         ?? 0
    const demoWaste    = item.demoWaste         ?? 0
    const demoSubC     = item.demoSubcontractor ?? 0
    const demoOtherV   = item.demoOther         ?? 0
    const demoBase     = demoLabour + demoMats + demoPlant + demoWaste + demoSubC + demoOtherV
    const demoSelling  = isDemo ? calcDemoSellingPrice(demoLabour, demoMats, demoPlant, demoWaste, demoSubC, demoOtherV, demoMarkup) : 0

    function applyDemoTask(newSub: DemoSubphase, newTask: DemoTask) {
      const q = item.qty > 0 ? item.qty : newTask.defaultQty
      saveItemEdit({
        ...item, name: newTask.name, spec: newTask.clientDescription,
        // (coming from a calculator entry: drop its price and its link to the calculator)
        assemblyResult: undefined, assemblyCalcState: undefined, taskSubphaseId: undefined,
        demoSubphaseId: newSub.id, demoTaskId: newTask.id, demoMarkupPct: newSub.markupPct,
        subPhase: newSub.name, unit: newTask.unit, qty: q,
        demoLabour:        +(newTask.labourCost        * q).toFixed(2),
        demoMaterials:     +(newTask.materialCost      * q).toFixed(2),
        demoPlant:         +(newTask.plantCost         * q).toFixed(2),
        demoWaste:         +(newTask.wasteCost         * q).toFixed(2),
        demoSubcontractor: +(newTask.subcontractorCost * q).toFixed(2),
        demoOther:         +(newTask.otherCost         * q).toFixed(2),
      })
    }

    // Picking a calculator entry in the Construction Type list: the item is priced by that calculator (linked to its Back Office sub-phase, so the quote can reopen it)
    function applyDemoCalc(ns: DemoSubphase) {
      const boSub = boSubPhases.find(b => b.canonical_id === 'demo-' + ns.id)
      saveItemEdit({
        ...item, name: ns.name, spec: '', demoSubphaseId: ns.id, demoTaskId: undefined, demoMarkupPct: ns.markupPct, subPhase: ns.name,
        taskSubphaseId: boSub?.id, assemblyResult: undefined, assemblyCalcState: undefined,
        demoLabour: 0, demoMaterials: 0, demoPlant: 0, demoWaste: 0, demoSubcontractor: 0, demoOther: 0,
      })
    }

    // ── 8. Task phase data & helpers ───────────────────────────────────────
    const taskSubs    = isTaskPhase ? getAllSubphasesForPhase(item.phase) : []
    const taskSelSub  = taskSubs.find(s => s.id === item.taskSubphaseId) ?? taskSubs[0]
    const taskList    = taskSelSub ? getTasksForSubphase(taskSelSub.id) : []
    const taskSelTask = taskList.find(t => t.id === item.taskId) ?? taskList[0]
    const taskMarkup  = item.taskMarkupPct ?? taskSelSub?.markupPct ?? 20
    const taskLabour  = item.taskLabour      ?? 0
    const taskMats    = item.taskMaterials   ?? 0
    const taskPlant   = item.taskPlant       ?? 0
    const taskSubC    = item.taskSubcontractor ?? 0
    const taskOtherV  = item.taskOther       ?? 0
    const taskCost    = taskLabour + taskMats + taskPlant + taskSubC + taskOtherV
    const taskSelling = isTaskPhase ? calcPhaseTaskSellingPrice(taskLabour, taskMats, taskPlant, taskSubC, taskOtherV, taskMarkup) : 0

    function applyPhaseTask(subId: string, taskId: string) {
      const sp = getAllSubphasesForPhase(item.phase).find(s => s.id === subId)
      const tk = sp?.tasks.find(t => t.id === taskId)
      if (!sp || !tk) return
      const q = item.qty > 0 ? item.qty : tk.defaultQty
      saveItemEdit({
        ...item, name: tk.name, spec: tk.notes ?? '', assemblyResult: undefined, assemblyCalcState: undefined,
        taskSubphaseId: subId, taskId, taskMarkupPct: sp.markupPct,
        subPhase: sp.name, unit: tk.unit, qty: q,
        taskLabour:        +(tk.labour        * q).toFixed(2),
        taskMaterials:     +(tk.materials     * q).toFixed(2),
        taskPlant:         +(tk.plant         * q).toFixed(2),
        taskSubcontractor: +(tk.subcontractor * q).toFixed(2),
        taskOther:         +(tk.other         * q).toFixed(2),
      })
    }

    // ── 9. Buildup data ────────────────────────────────────────────────────
    const bMakeups   = _phaseMakeups ?? FLOOR_MAKEUPS
    const bMakeup    = isBuildup ? bMakeups.find(m => m.id === item.floorMakeupId) : undefined
    // A wall priced by its calculator keeps its height there, not on the item: the area is the drawn length times that height
    const _calcHeightM = (() => { for (const ns of Object.values(item.assemblyCalcState?.values ?? {})) { const h = (ns as Record<string, unknown>)?.heightMm; if (typeof h === 'number' && h > 0) return h / 1000 } return 0 })()
    const buildArea  = (item.area ?? 0) > 0 ? (item.area ?? 0) : (isLineBased && _calcHeightM > 0 ? +((item.length ?? 0) * _calcHeightM).toFixed(3) : 0)
    const buildPerim = item.perimeter ??
      (linkedEl?.type === 'rect'    ? rectPerimeter(linkedEl.points, project.calibration.mpp)
        : linkedEl?.type === 'polygon' ? polyPerimeter(linkedEl.points, project.calibration.mpp)
        : 0)
    const layerToggles    = item.floorLayerToggles    ?? {}
    const layerThicknesses = item.floorLayerThicknesses ?? {}

    // ── 10. Accent colour ──────────────────────────────────────────────────
    const phaseAccents: Partial<Record<string, string>> = {
      'Site Setup':                  '#f59e0b',
      'Demolition':                  '#e74c3c',
      'Site Setup & Demolition':     '#e74c3c',  // legacy compat
      'External Walls':               '#16a085',
      'Internal Walls & Partitions':  '#5d8aa8',
      'Plastering & Boarding':        '#95a5a6',
      'Floors & Screeds':             '#f39c12',
      'Foundations':                  '#8e44ad',
      'Structural Frame':             '#2980b9',
      'Roof':                         '#d35400',
      'Windows & Doors':              '#27ae60',
      'Electrics':                    '#f1c40f',
      'Plumbing & Heating':           '#1abc9c',
      'Joinery & Fixtures':           '#6d4c41',
      'Tiling & Finishes':            '#ad1457',
      'Decoration':                   '#4a148c',
      'External Works & Landscaping': '#558b2f',
      'Preliminaries':                '#0277bd',
    }
    const accent = phaseAccents[item.phase] ?? '#7ab533'

    // ── 11. Delete helper ──────────────────────────────────────────────────
    function deleteItem() {
      if (item.elementId) {
        setProject(p => ({
          ...p,
          elements: p.elements.filter(el => el.id !== item.elementId),
          items:    p.items.filter(it => it.id !== item.id),
        }))
        setSelectedId(null)
      } else {
        setProject(p => ({ ...p, items: p.items.filter(it => it.id !== item.id) }))
      }
      setEditingItem(null)
      setEditingElement(null)
      setPanelMode('schedule')
    }

    // ── 12. Layer schedule helper (used by Ext Wall, Plaster, Floors, Found) ──
    function renderLayerSchedule(
      mk: FloorMakeup,
      area: number,
      perim: number,
      tgls: Record<string, boolean>,
      thks: Record<string, number>,
      itm: TakeoffItem,
      ac: string,
    ) {
      return (
        <div style={{ marginBottom: 4 }}>
          <div style={{ fontSize: 10, color: 'var(--to-muted)', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 5, display: 'flex', justifyContent: 'space-between' }}>
            <span>Layers ({mk.layers.length})</span>
            {mk.labourHrsPerM2 > 0 && <span>~{fmt2(area * mk.labourHrsPerM2)} hrs labour</span>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '16px 1fr 64px 8px', gap: 3, padding: '2px 4px', marginBottom: 1, fontSize: 9, color: 'var(--to-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            <span /><span>Layer</span><span style={{ textAlign: 'right' }}>Qty</span><span />
          </div>
          {mk.layers.map(layer => {
            const enabled = tgls[layer.id] ?? layer.defaultEnabled
            const thk     = thks[layer.id] ?? layer.thickness
            const { qty: lq, unit: lu } = calcLayerQty(layer, area, perim, thk || undefined)
            return (
              <div key={layer.id} style={{
                display: 'grid', gridTemplateColumns: '16px 1fr 64px 8px',
                gap: 3, alignItems: 'center', padding: '4px 4px', marginBottom: 2, borderRadius: 4,
                background: enabled ? (darkMode ? '#0a180a' : '#f8faf8') : (darkMode ? '#060c06' : '#f5f5f5'),
                border: `1px solid ${enabled ? (darkMode ? '#1a2e1a' : '#cce8cc') : (darkMode ? '#111' : '#eee')}`,
                opacity: enabled ? 1 : 0.5,
              }}>
                <input type="checkbox" checked={enabled}
                  onChange={ev => saveItemEdit({ ...itm, floorLayerToggles: { ...tgls, [layer.id]: ev.target.checked } })}
                  style={{ margin: 0, cursor: 'pointer', accentColor: ac }}
                />
                <div>
                  <div style={{ fontSize: 11, color: enabled ? 'var(--to-text)' : 'var(--to-muted)', lineHeight: 1.2 }}>{layer.name}</div>
                  {layer.thickness > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 2, marginTop: 1 }}>
                      <NumInput type="number" value={thk} min={0}
                        onChange={ev => saveItemEdit({ ...itm, floorLayerThicknesses: { ...thks, [layer.id]: +ev.target.value } })}
                        style={{ width: 36, background: darkMode ? '#162216' : '#f0f8f0', border: '1px solid var(--to-input-bd)', borderRadius: 3, color: 'var(--to-sub)', fontSize: 10, padding: '1px 3px', textAlign: 'right', outline: 'none' }}
                      />
                      <span style={{ fontSize: 9, color: 'var(--to-muted)' }}>mm</span>
                    </div>
                  )}
                </div>
                <div style={{ fontSize: 11, fontFamily: 'monospace', color: enabled ? 'var(--to-textb)' : 'var(--to-muted)', textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {enabled ? `${lq} ${lu}` : '—'}
                </div>
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: CAT_COLOR[layer.category] ?? '#95a5a6', flexShrink: 0 }} title={layer.category} />
              </div>
            )
          })}
          <div style={{ display: 'flex', gap: 8, marginTop: 5, flexWrap: 'wrap' }}>
            {(['labour', 'materials', 'plant', 'other'] as const).map(cat => (
              <span key={cat} style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 10, color: 'var(--to-muted)' }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: CAT_COLOR[cat], display: 'inline-block' }} />
                {cat}
              </span>
            ))}
          </div>
        </div>
      )
    }

    // ── 12b. Compact layer list (sidebar) — click row to open full editor ─────
    function renderLayerList(
      mk: FloorMakeup,
      area: number,
      perim: number,
      tgls: Record<string, boolean>,
      thks: Record<string, number>,
      itm: TakeoffItem,
      ac: string,
    ) {
      const layerCosts = itm.layerCosts ?? {}
      const catColor: Record<string, string> = { labour: '#e74c3c', materials: '#3498db', plant: '#f39c12', other: '#95a5a6' }
      return (
        <div>
          {mk.layers.map(layer => {
            const enabled  = tgls[layer.id] ?? layer.defaultEnabled
            const thk      = thks[layer.id] ?? layer.thickness
            const { qty: lq, unit: lu } = calcLayerQty(layer, area, perim, thk || undefined)
            const rec      = layerCosts[layer.id]
            const costTotal = rec
              ? [...rec.labourItems, ...rec.materialItems, ...rec.plantItems, ...rec.subItems, ...rec.otherItems]
                  .reduce((s, x) => s + x.total, 0)
              : 0
            const color = catColor[layer.category] ?? '#95a5a6'
            return (
              <div key={layer.id} style={{ display: 'grid', gridTemplateColumns: '20px 1fr', gap: 8, marginBottom: 5, alignItems: 'center' }}>

                {/* Tick — outside the box, to the left */}
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={ev => saveItemEdit({ ...itm, floorLayerToggles: { ...tgls, [layer.id]: ev.target.checked } })}
                  style={{ margin: 0, cursor: 'pointer', width: 16, height: 16, accentColor: ac }}
                  title={enabled ? 'Disable layer' : 'Enable layer'}
                />

                {/* Named box — clicking opens the editor */}
                <div
                  onClick={() => setLayerModal({ layer, makeup: mk, item: itm, area, perim, accent: ac })}
                  style={{
                    cursor: 'pointer', borderRadius: 6, padding: '7px 10px', minWidth: 0,
                    background: enabled ? (darkMode ? '#0a180a' : '#f8faf8') : (darkMode ? '#060c06' : '#f3f3f3'),
                    border: `1px solid ${enabled ? color + '55' : (darkMode ? '#1a1a1a' : '#ddd')}`,
                    opacity: enabled ? 1 : 0.5,
                  }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} />
                    <span style={{ flex: 1, fontSize: 12, fontWeight: 600, color: enabled ? 'var(--to-text)' : 'var(--to-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                      {layer.name}{thk > 0 ? ` (${thk}mm)` : ''}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--to-muted)', flexShrink: 0 }}>›</span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 3, paddingLeft: 14 }}>
                    <span style={{ fontSize: 10, color: 'var(--to-muted)', fontFamily: 'monospace' }}>{lq} {lu}</span>
                    {costTotal > 0 && <span style={{ fontSize: 10, color: ac, fontFamily: 'monospace', fontWeight: 600 }}>£{Math.round(costTotal)}</span>}
                    <span style={{ fontSize: 10, color: 'var(--to-muted)', textTransform: 'capitalize', marginLeft: 'auto' }}>{layer.category}</span>
                  </div>
                </div>

              </div>
            )
          })}
        </div>
      )
    }

    // ── Shared section header style ────────────────────────────────────────
    const secHdr: React.CSSProperties = {
      display: 'flex', alignItems: 'center', gap: 6,
      fontSize: 10, letterSpacing: 1, fontWeight: 700,
      color: 'var(--to-muted)', textTransform: 'uppercase',
      padding: '9px 14px 5px',
      borderTop: '1px solid var(--to-border)',
    }
    const secBody: React.CSSProperties = { padding: '2px 14px 10px' }

    // ── 13. JSX ────────────────────────────────────────────────────────────
    return (
      <div style={{ fontSize: 13, overflowY: 'auto', height: '100%' }}>

        {/* ── Not estimated: a drawing only (also on each schedule row) ── */}
        {item.elementId && <div style={{ padding: '10px 14px 0' }}>{renderLineAlignField(item)}{renderEstimateField(item)}</div>}

        {/* ── Top metrics card (foundation line) ── */}
        {isFoundationLine && (
          <div style={{ padding: '10px 14px 0' }}>
            <div style={{ background: darkMode ? 'rgba(0,0,0,0.25)' : 'rgba(0,0,0,0.04)', borderRadius: 8, padding: '12px 14px', border: `1px solid ${accent}44` }}>
              <div style={{ fontSize: 10, color: accent, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
                ⛏ Foundation
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: accent, fontFamily: 'monospace', lineHeight: 1 }}>{fmt2(foundLength)}</div>
                  <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 2 }}>m run</div>
                </div>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--to-textb)', fontFamily: 'monospace', lineHeight: 1 }}>{fmt2(foundArea)}</div>
                  <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 2 }}>m² footprint</div>
                </div>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: accent, fontFamily: 'monospace', lineHeight: 1 }}>{fmt2(foundVolume)}</div>
                  <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 2 }}>m³ volume</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Walls that meet this one end to end can be made one wall (shown for every wall, with or without a calculator) ── */}
        {showWallLine && !item.notEstimated && (
          <div style={{ padding: '10px 14px 0' }}>
          {(() => {
            // walls that meet this one end to end can be made ONE wall (one item, one calculator for the whole length)
            const _me = project.elements.find(e => e.id === item.elementId)
            if (!_me) return null
            const _meet = wallsMeeting(_me)
            if (_meet.length === 0) return null
            const _mm = project.calibration.mpp || DEFAULT_MPP
            return (
              <div style={{ marginBottom: 10, padding: '8px 10px', borderRadius: 6, border: '1px dashed var(--to-border)' }}>
                <div style={{ fontSize: 11, color: 'var(--to-text)', lineHeight: 1.5, marginBottom: 6 }}>{_meet.length === 1 ? 'Another wall meets this one at its end.' : `${_meet.length} walls meet this one at its ends.`} Make them <strong>one wall</strong> to price the whole length with one calculator (this wall's type and height are kept; the other wall's doors and windows move across).</div>
                {_meet.map(m => (
                  <button key={m.el.id} style={{ ...btnStyle, fontSize: 11, padding: '4px 8px', marginRight: 6, marginBottom: 4 }} onClick={() => mergeWalls(_me.id, m.el.id)}>⛓ Make one wall with {labelOf(m.el)} ({(polyLen(m.el.points) * _mm).toFixed(2)} m)</button>
                ))}
              </div>
            )
          })()}
          </div>
        )}

        {/* ── Top metrics card (wall phases) ── */}
        {showWallLine && !hideForBuiltAssembly && (
          <div style={{ padding: '10px 14px 0' }}>
            <div style={{ background: darkMode ? `rgba(0,0,0,0.25)` : `rgba(0,0,0,0.04)`, borderRadius: 8, padding: '12px 14px', border: `1px solid ${accent}44` }}>
              <div style={{ fontSize: 10, color: accent, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
                {isExtWall ? '🧱 External Wall' : isIntWall ? '🏗 Internal Wall' : '🪣 Plastering'}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: isIntWall ? '1fr 1fr 1fr 1fr' : '1fr 1fr 1fr', gap: 8 }}>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: accent, fontFamily: 'monospace', lineHeight: 1 }}>{fmt2(wallLength)}</div>
                  <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 2 }}>m run</div>
                </div>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--to-textb)', fontFamily: 'monospace', lineHeight: 1 }}>{fmt2(grossArea)}</div>
                  <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 2 }}>m² gross{openingsArea > 0 ? ` (−${fmt2(openingsArea)})` : ''}</div>
                </div>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: accent, fontFamily: 'monospace', lineHeight: 1 }}>{fmt2(netArea)}</div>
                  <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 2 }}>m² net</div>
                </div>
                {isIntWall && (
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 700, color: '#7986cb', fontFamily: 'monospace', lineHeight: 1 }}>{fmt2(finishArea)}</div>
                    <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 2 }}>m² finish ({finishSidesVal} side{finishSidesVal > 1 ? 's' : ''})</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── Top metrics card (buildup phases) ── */}
        {isBuildup && (
          <div style={{ padding: '10px 14px 0' }}>
            <div style={{ background: darkMode ? `rgba(0,0,0,0.25)` : `rgba(0,0,0,0.04)`, borderRadius: 8, padding: '12px 14px', border: `1px solid ${accent}44` }}>
              <div style={{ fontSize: 10, color: accent, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 }}>
                {item.phase}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: accent, fontFamily: 'monospace', lineHeight: 1 }}>{fmt2(buildArea)}</div>
                  <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 2 }}>m² area</div>
                </div>
                <div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--to-textb)', fontFamily: 'monospace', lineHeight: 1 }}>{fmt2(isLineBased ? (item.length ?? 0) : buildPerim)}</div>
                  <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 2 }}>{isLineBased ? 'm run' : 'lm perimeter'}</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Top metrics card (demo / task phases) ── */}
        {(isDemo || isTaskPhase) && (
          <div style={{ padding: '10px 14px 0' }}>
            <div style={{ background: darkMode ? `rgba(0,0,0,0.25)` : `rgba(0,0,0,0.04)`, borderRadius: 8, padding: '10px 14px', border: `1px solid ${accent}44` }}>
              <div style={{ fontSize: 10, color: accent, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6 }}>
                {item.phase}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--to-text)', fontFamily: 'monospace' }}>
                    {item.qty} {item.unit}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--to-muted)' }}>quantity</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 20, fontWeight: 800, color: accent, fontFamily: 'monospace' }}>
                    £{(isDemo ? demoSelling : taskSelling).toLocaleString('en-GB', { minimumFractionDigits: 2 })}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--to-muted)' }}>selling price</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ════════════════ GENERAL ════════════════ */}
        <div style={secHdr}><span>📋</span><span>General</span></div>
        <div style={secBody}>

          <div style={{ marginBottom: 10 }}>
            <label style={labelStyle}>Phase</label>
            <select style={inputStyle} value={item.phase}
              onChange={e => saveItemEdit({ ...item, phase: e.target.value as TakeoffPhase })}>
              {livePhaseNames.map(ph => <option key={ph} value={ph}>{ph}</option>)}
            </select>
          </div>

          {/* ── Type selector (phase-specific) — sits directly under Phase ── */}

          {/* External Walls: Build-up Type — picks between the layer build-up system (below)
              and, for whichever wall types have one, the real assembly calculator instead.
              This picker is keyed by floorMakeupId (a separate id space from bo_sub_phases —
              see WALL_MAKEUP_TO_SUBPHASE_CANONICAL), unlike Internal Walls' Sub-Phase picker. */}
          {isExtWall && (() => {
            const _allWT   = allWallMakeups
            const _wMakeup = _allWT.find(m => m.id === item.floorMakeupId)
            const _builtIn = new Set(WALL_MAKEUPS.map(m => m.id))

            // External-wall sub-phases that have a calculator but no Build-up Type of their own
            // (dwarf wall, sleeper wall, garden room timber wall, ...). The ones that do pair with
            // a Build-up Type (the cavity walls, ...) are already in the list above.
            const _pairedCanonicals = new Set(Object.values(WALL_MAKEUP_TO_SUBPHASE_CANONICAL))
            const _calcSubs = getAllSubphasesForPhase('External Walls').filter(sp => {
              const c = boSubPhases.find(b => b.id === sp.id)?.canonical_id
              return !!c && !!BUILT_ASSEMBLY_CANON_IDS[c] && !_pairedCanonicals.has(c)
            })
            const _calcSubSelected = _calcSubs.find(s => s.id === item.taskSubphaseId)

            // Changing the wall type starts the calculator afresh: a result saved from one calculator
            // must not carry over to another's price.
            function selectExtWallMakeup(makeupId: string) {
              const nm = _allWT.find(m => m.id === makeupId)
              saveItemEdit({
                ...item, floorMakeupId: makeupId, spec: nm?.clientDescription ?? item.spec,
                floorLayerToggles: {}, floorLayerThicknesses: {},
                // Back to a Build-up Type: drop any calculator that was picked by sub-phase.
                taskSubphaseId: undefined, subPhase: undefined,
                assemblyResult: undefined,
              })
            }
            function selectExtWallCalculator(subId: string) {
              const sub = _calcSubs.find(s => s.id === subId)
              saveItemEdit({
                ...item, taskSubphaseId: subId, subPhase: sub?.name,
                floorLayerToggles: {}, floorLayerThicknesses: {},
                assemblyResult: undefined,
              })
            }

            return (
              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Build-up Type</label>
                <select style={{ ...inputStyle, color: accent }}
                  value={_calcSubSelected ? `sub:${_calcSubSelected.id}` : (item.floorMakeupId ?? '')}
                  onChange={e => e.target.value.startsWith('sub:')
                    ? selectExtWallCalculator(e.target.value.slice(4))
                    : selectExtWallMakeup(e.target.value)}>
                  <optgroup label="── Built-in Wall Types">
                    {WALL_MAKEUPS.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </optgroup>
                  {customWallTypes.length > 0 && (
                    <optgroup label="── Custom Wall Types">
                      {customWallTypes.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </optgroup>
                  )}
                  {_calcSubs.length > 0 && (
                    <optgroup label="── Calculators">
                      {_calcSubs.map(sp => <option key={sp.id} value={`sub:${sp.id}`}>{sp.name}</option>)}
                    </optgroup>
                  )}
                </select>
                {!builtAssembly && _wMakeup && (
                  <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 3, fontStyle: 'italic' }}>
                    {_builtIn.has(item.floorMakeupId ?? '') ? 'Built-in' : '★ Custom'} · {_wMakeup.layers.length} layer{_wMakeup.layers.length !== 1 ? 's' : ''}
                    {_wMakeup.labourHrsPerM2 > 0 && ` · ~${fmt2(netArea * _wMakeup.labourHrsPerM2)} hrs labour`}
                  </div>
                )}
                {builtAssembly && (
                  <div style={{ marginTop: 10 }}>
                    {renderAssemblyPanel({})}
                  </div>
                )}
              </div>
            )
          })()}

          {/* Internal Walls: Sub-Phase — picks between the recipe-based Wall Measurement
              Engine (below) and, for whichever wall types have one, the real assembly
              calculator instead. Live from Back Office, same as every other phase's
              sub-phase list, so a newly-built assembly shows up here automatically. */}
          {isIntWall && (() => {
            const selectedSub = intWallSelSub

            function selectIntWallSub(subId: string) {
              const sub = intWallSubs.find(s => s.id === subId)
              const bo = sub ? boSubPhases.find(sp => sp.id === sub.id) : undefined
              const built = bo?.canonical_id ? BUILT_ASSEMBLY_CANON_IDS[bo.canonical_id] : undefined
              // Clear whichever system's fields don't apply to the newly-picked sub-phase,
              // so switching back and forth never leaves stale mixed state behind.
              saveItemEdit({
                ...item, taskSubphaseId: subId, subPhase: sub?.name,
                ...(built
                  ? { wallConstructionType: undefined, wallFinishType: undefined, calculatedMaterials: undefined, materialsConfirmed: undefined }
                  : { assemblyResult: undefined }),
              })
            }

            return (
              <>
                {intWallSubs.length > 0 && (
                  <div style={{ marginBottom: 10 }}>
                    <label style={labelStyle}>Sub-Phase</label>
                    <select style={{ ...inputStyle, color: accent }}
                      value={selectedSub?.id ?? ''}
                      onChange={e => selectIntWallSub(e.target.value)}>
                      {intWallSubs.map(sp => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
                    </select>
                  </div>
                )}

                {builtAssembly ? (
                  <div style={{ marginBottom: 10 }}>
                    {renderAssemblyPanel({ taskSubphaseId: selectedSub?.id, subPhase: selectedSub?.name })}
                  </div>
                ) : (
                  <>
                    <div style={{ marginBottom: 10 }}>
                      <label style={labelStyle}>Construction Type</label>
                      <select style={{ ...inputStyle, color: accent }}
                        value={item.wallConstructionType ?? 'stud_metal_70'}
                        onChange={e => recalcWallAndSave({ wallConstructionType: e.target.value as WallConstructionType })}>
                        {(Object.entries(WALL_CONSTRUCTION_LABELS) as [WallConstructionType, string][]).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                    </div>
                    <div style={{ marginBottom: 10 }}>
                      <label style={labelStyle}>Finish Type</label>
                      <select style={{ ...inputStyle, color: accent }}
                        value={item.wallFinishType ?? 'board_skim'}
                        onChange={e => recalcWallAndSave({ wallFinishType: e.target.value as WallFinishType })}>
                        {(Object.entries(WALL_FINISH_LABELS) as [WallFinishType, string][]).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </>
            )
          })()}

          {/* Plastering: Finish Type */}
          {isPlaster && (() => {
            // the sub-phases of this phase that have a calculator (Internal Plastering & Boarding by room): picking one makes this line a marker and the calculator prices it
            const _calcSubs = getAllSubphasesForPhase('Plastering & Boarding').filter(sp => { const c = boSubPhases.find(b => b.id === sp.id)?.canonical_id; return !!(c && BUILT_ASSEMBLY_CANON_IDS[c]) })
            if (_calcSubs.length === 0) return null
            return (
              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Priced by</label>
                <select style={{ ...inputStyle, color: accent }} value=""
                  onChange={e => {
                    const sp = _calcSubs.find(x => x.id === e.target.value)
                    if (sp) saveItemEdit({ ...item, taskSubphaseId: sp.id, subPhase: sp.name, taskId: undefined, floorMakeupId: undefined, assemblyResult: undefined, assemblyCalcState: undefined })
                  }}>
                  <option value="">Finish Type, by wall length and height (below)</option>
                  {_calcSubs.map(sp => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
                </select>
              </div>
            )
          })()}

          {isPlaster && (() => {
            const _pMakeup = PLASTER_MAKEUPS.find(m => m.id === item.floorMakeupId)
            return (
              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Finish Type</label>
                <select style={{ ...inputStyle, color: accent }} value={item.floorMakeupId ?? ''}
                  onChange={e => {
                    const nm = PLASTER_MAKEUPS.find(m => m.id === e.target.value)
                    saveItemEdit({ ...item, floorMakeupId: e.target.value, spec: nm?.clientDescription ?? item.spec, floorLayerToggles: {}, floorLayerThicknesses: {} })
                  }}>
                  {PLASTER_MAKEUPS.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
                {_pMakeup && (
                  <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 3, fontStyle: 'italic' }}>
                    {_pMakeup.layers.length} layer{_pMakeup.layers.length !== 1 ? 's' : ''}
                  </div>
                )}
              </div>
            )
          })()}

          {/* Foundations (line): Foundation Type */}
          {isFoundationLine && (
            <div style={{ marginBottom: 10 }}>
              <label style={labelStyle}>Foundation Type</label>
              <select style={{ ...inputStyle, color: accent }}
                value={item.foundationType ?? 'trench_fill'}
                onChange={e => recalcFoundationAndSave({ foundationType: e.target.value, assemblyResult: undefined })}>
                {FOUNDATION_TYPE_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
              {builtAssembly && (() => {
                // the calculator's own sub-phase, so the quote links to it
                const calcSub = boSubPhases.find(sp => sp.canonical_id === WALL_MAKEUP_TO_SUBPHASE_CANONICAL[FOUNDATION_MAKEUP_BY_TYPE[item.foundationType ?? 'trench_fill'] ?? ''])
                return <div style={{ marginTop: 10 }}>{renderAssemblyPanel({ taskSubphaseId: calcSub?.id, subPhase: calcSub?.name })}</div>
              })()}
            </div>
          )}

          {/* Buildup (Floors, Turfing, etc.): Build-Up Type */}
          {isBuildup && !isExtWall && !isPlaster && !isFoundationLine && (() => {
            const _bm = _phaseMakeups ?? FLOOR_MAKEUPS
            const _bMakeup = _bm.find(m => m.id === item.floorMakeupId)

            // Roofs: calculator sub-phases that have no Build-Up Type of their own get a "Calculators"
            // group here, exactly as for external walls (the flat roof pairs with the two build-up
            // types, so it isn't listed separately). Nothing to list until a second roof calculator exists.
            const _pairedCanonicals = new Set(Object.values(WALL_MAKEUP_TO_SUBPHASE_CANONICAL))
            const _calcSubs = isRoof ? getAllSubphasesForPhase('Roof').filter(sp => {
              const c = boSubPhases.find(b => b.id === sp.id)?.canonical_id
              // (the Roof Structure calculator is paired with the two flat roof Build-Up Types but is listed too: a roof drawn with Roof Structure picked as the Sub-Phase must show Roof Structure, not the Build-Up Type it was given by default)
              return !!c && !!BUILT_ASSEMBLY_CANON_IDS[c] && (!_pairedCanonicals.has(c) || c === 'roof-structure')
            }) : []
            const _calcSubSelected = _calcSubs.find(s => s.id === item.taskSubphaseId)

            return (
              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Build-Up Type</label>
                <select style={{ ...inputStyle, color: accent }}
                  value={_calcSubSelected ? `sub:${_calcSubSelected.id}` : (item.floorMakeupId ?? '')}
                  onChange={e => {
                    const v = e.target.value
                    if (v.startsWith('sub:')) {
                      const sub = _calcSubs.find(s => s.id === v.slice(4))
                      saveItemEdit({
                        ...item, taskSubphaseId: v.slice(4), subPhase: sub?.name,
                        floorLayerToggles: {}, floorLayerThicknesses: {}, assemblyResult: undefined,
                      })
                      return
                    }
                    const nm = _bm.find(m => m.id === v)
                    saveItemEdit({
                      ...item, floorMakeupId: v, spec: nm?.clientDescription ?? item.spec, floorLayerToggles: {}, floorLayerThicknesses: {},
                      // Back to a Build-Up Type: drop any calculator picked by sub-phase, and a saved
                      // result from the calculator that was there (roofs only — as for external walls).
                      ...((isRoof || isFoundationShape || isFloorShape) && { taskSubphaseId: undefined, subPhase: undefined, assemblyResult: undefined }),
                    })
                  }}>
                  {_bm.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                  {_calcSubs.length > 0 && (
                    <optgroup label="── Calculators">
                      {_calcSubs.map(sp => <option key={sp.id} value={`sub:${sp.id}`}>{sp.name}</option>)}
                    </optgroup>
                  )}
                </select>
                {isFloorShape && (item.floorMakeupId === 'block_beam' || boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id === 'fs-block-beam') && (
                  <div style={{ marginTop: 10 }}>
                    <label style={labelStyle}>Beam direction</label>
                    <select style={inputStyle} value={item.beamDir ?? ''} onChange={e => saveItemEdit({ ...item, beamDir: e.target.value === 'vertical' || e.target.value === 'horizontal' ? e.target.value : undefined, assemblyResult: undefined })}>
                      <option value="">Across the shorter side (automatic)</option>
                      <option value="vertical">Running up and down the plan</option>
                      <option value="horizontal">Running left to right</option>
                    </select>
                    <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 3 }}>The beams on the plan turn, and the calculator's beam span follows the side they run along. Open the calculator and Save &amp; Price again after turning them.</div>
                  </div>
                )}
                {isRoof && (() => { const cn = boSubPhases.find(b => b.id === item.taskSubphaseId)?.canonical_id; return cn === 'roof-structure' || cn === 'roof-flat' || (!cn && (item.floorMakeupId === 'cold_flat_roof' || item.floorMakeupId === 'warm_flat_roof')) })() && (() => {
                  const roofEl = item.elementId ? project.elements.find(e => e.id === item.elementId) : undefined
                  const roofPoly = roofEl ? (roofEl.type === 'rect' ? cornersOf(roofEl) : roofEl.points) : []
                  const roofType = (item.assemblyCalcState?.values as Record<string, Record<string, unknown>> | undefined)?.AssemblyRoofStructureDemo?.type
                  const isFlatRoof = !roofType || roofType === 'flat'
                  const extras = (item.extraJoists ?? []).filter(j => roofPoly.length > 2 && pointInPolygon(j, roofPoly))
                  const adding = addJoistFor === item.id
                  return (
                    <div style={{ marginTop: 10 }}>
                      <label style={labelStyle}>Joist direction</label>
                      <select style={inputStyle} value={item.joistDir ?? ''} onChange={e => saveItemEdit({ ...item, joistDir: e.target.value === 'vertical' || e.target.value === 'horizontal' ? e.target.value : undefined, assemblyResult: undefined })}>
                        <option value="">Across the shorter side (automatic)</option>
                        <option value="vertical">Running up and down the plan</option>
                        <option value="horizontal">Running left to right</option>
                      </select>
                      <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 3 }}>The joists on the plan turn, and the calculator's span follows the side they run along. Open the calculator and Save &amp; Price again after turning them.</div>
                      {isFlatRoof && (
                        <div style={{ marginTop: 8 }}>
                          <label style={labelStyle}>The fall runs</label>
                          <select style={inputStyle} value={item.fallDir ?? ''} onChange={e => saveItemEdit({ ...item, fallDir: e.target.value === 'across' || e.target.value === 'along' ? e.target.value : undefined, assemblyResult: undefined })}>
                            <option value="">As set in the calculator (along the joists to start)</option>
                            <option value="along">Along the joists (firrings on top of the joists)</option>
                            <option value="across">Across the joists (firrings run the other way)</option>
                          </select>
                          <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 3 }}>The firrings and a blue arrow down the fall are drawn on the roof (the fall itself, 1 in 20 to 1 in 100, is set in the calculator's Fall). Save &amp; Price again after changing it.</div>
                        </div>
                      )}
                      {isFlatRoof && (
                        <div style={{ marginTop: 8 }}>
                          <label style={labelStyle}>Added joists{extras.length > 0 ? ` (${extras.length})` : ''}</label>
                          <button style={{ ...btnStyle, width: '100%', justifyContent: 'center', ...(adding ? { background: '#c2410c', borderColor: '#c2410c', color: '#fff' } : {}) }} onClick={() => { setAddJoistFor(adding ? null : item.id); if (!adding) { setTool('select'); showToast('Click on the roof where each joist goes. Esc or Done to finish.') } }}>
                            {adding ? '✓ Done adding joists' : '＋ Add a joist (click on the roof)'}
                          </button>
                          {extras.map((j, k) => (
                            <div key={j.id} style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, fontSize: 11 }}>
                              <span style={{ flex: 1 }}>Added joist {k + 1}</span>
                              <button style={{ ...btnStyle, padding: '1px 8px', fontSize: 11 }} title="Remove this joist" onClick={() => saveItemEdit({ ...item, extraJoists: (item.extraJoists ?? []).filter(x => x.id !== j.id), assemblyResult: undefined })}>×</button>
                            </div>
                          ))}
                          <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 3 }}>Each added joist runs the full span in the joist direction, is counted and priced as a joist in the calculator, and shows orange on the plan. Save &amp; Price again after adding or removing.</div>
                        </div>
                      )}
                    </div>
                  )
                })()}
                {(isRoof || isFoundationShape || isFloorShape) && builtAssembly && (
                  <div style={{ marginTop: 10 }}>
                    {renderAssemblyPanel((isFoundationShape || isFloorShape) ? (() => {
                      const canon = (boSubPhases.find(sp => sp.id === item.taskSubphaseId)?.canonical_id) ?? WALL_MAKEUP_TO_SUBPHASE_CANONICAL[item.floorMakeupId ?? '']
                      const sub = boSubPhases.find(sp => sp.canonical_id === canon)
                      return { taskSubphaseId: sub?.id, subPhase: sub?.name }
                    })() : {})}
                  </div>
                )}
                {!builtAssembly && _bMakeup && (
                  <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 3, fontStyle: 'italic' }}>
                    {_bMakeup.layers.length} layer{_bMakeup.layers.length !== 1 ? 's' : ''}
                    {_bMakeup.labourHrsPerM2 > 0 && ` · ~${fmt2(buildArea * _bMakeup.labourHrsPerM2)} hrs labour`}
                  </div>
                )}
              </div>
            )
          })()}

          {/* Demo: Construction Type + Task */}
          {isDemo && demoSub && demoTask && (
            <>
              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Construction Type</label>
                <select style={{ ...inputStyle, color: accent }} value={demoSub.id}
                  onChange={e => {
                    const ns = allDemoSubs.find(s => s.id === e.target.value) ?? allDemoSubs[0]
                    if (ns.calculatorId) applyDemoCalc(ns)
                    else applyDemoTask(ns, ns.tasks[0])
                  }}>
                  {demoChoices.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Task</label>
                <select style={{ ...inputStyle, color: accent }} value={demoTask.id}
                  onChange={e => {
                    const t = demoSub.tasks.find(t => t.id === e.target.value) ?? demoSub.tasks[0]
                    applyDemoTask(demoSub, t)
                  }}>
                  {demoSub.tasks.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
            </>
          )}

          {/* Demolition priced by its calculator (Wall Removal / Knock-Through): the Construction Type picker and the calculator card. The length of the drawn line is the length of wall taken out. */}
          {isDemoCalc && builtAssembly && (
            <>
              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Construction Type</label>
                <select style={{ ...inputStyle, color: accent }} value={item.demoSubphaseId ?? ''}
                  onChange={e => {
                    const ns = allDemoSubs.find(s => s.id === e.target.value) ?? allDemoSubs[0]
                    if (ns.calculatorId) applyDemoCalc(ns)
                    else applyDemoTask(ns, ns.tasks[0])
                  }}>
                  {demoChoices.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div style={{ fontSize: 11, color: 'var(--to-muted)', marginBottom: 8 }}>
                {_demoMarker
                  ? 'Priced with its own calculator. The line drawn here is only a marker on the plan: the rooms, waste, buildings and sizes are typed in the calculator.'
                  : 'Priced with its own calculator. The length of the line drawn here is the length of wall taken out: set its height, thickness and what it is made of in the calculator.'}
              </div>
              {renderAssemblyPanel({})}
            </>
          )}

          {/* Decoration priced by its calculator (Internal decoration): the Sub-Phase picker and the calculator card. The drawn area is only a marker. */}
          {isDecoCalc && builtAssembly && (() => {
            // a plaster line shows only the calculator sub-phases here (its other sub-phases are tasks, and a plaster line is not a task line), with a way back to Finish Type
            const _plasterLine = item.phase === 'Plastering & Boarding'
            const decoSubs = getAllSubphasesForPhase(item.phase).filter(sp => { if (!_plasterLine) return true; const c = boSubPhases.find(b => b.id === sp.id)?.canonical_id; return !!(c && BUILT_ASSEMBLY_CANON_IDS[c]) })
            return (
              <>
                <div style={{ marginBottom: 10 }}>
                  <label style={labelStyle}>{_plasterLine ? 'Priced by' : 'Sub-Phase'}</label>
                  <select style={{ ...inputStyle, color: accent }} value={item.taskSubphaseId ?? ''}
                    onChange={e => {
                      if (_plasterLine && e.target.value === '') { saveItemEdit({ ...item, taskSubphaseId: undefined, subPhase: undefined, assemblyResult: undefined, assemblyCalcState: undefined }); return }
                      const sp = decoSubs.find(x => x.id === e.target.value)
                      if (!sp) return
                      const canon = boSubPhases.find(b => b.id === sp.id)?.canonical_id
                      if (canon && BUILT_ASSEMBLY_CANON_IDS[canon]) {
                        saveItemEdit({ ...item, taskSubphaseId: sp.id, subPhase: sp.name, taskId: undefined, assemblyResult: undefined, assemblyCalcState: undefined })
                      } else if (sp.tasks[0]) applyPhaseTask(sp.id, sp.tasks[0].id)
                    }}>
                    {_plasterLine && <option value="">Finish Type, by wall length and height</option>}
                    {decoSubs.map(sp => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
                  </select>
                </div>
                <div style={{ fontSize: 11, color: 'var(--to-muted)', marginBottom: 8 }}>
                  {_steelCalc
                    ? "Priced member by member with its own calculator. The line you draw is the first beam: it is drawn as a steel beam on the plan and its length is the first member's length. Add the section, the other beams, columns and posts, and how each is held, in the calculator."
                    : _drainItemsCalc
                    ? 'Priced item by item with its own calculator. What is drawn here is only a marker on the plan: add each inspection chamber, manhole, gully and connection in the calculator. The drain pipe between them is a line drawn as Underground Drainage (by run).'
                    : _tileCalc
                    ? 'Priced room by room with its own calculator. The area drawn here sizes the first room (a line drawn gives the first wall area its length for wall tiling): add the other rooms and the finishes in the calculator.'
                    : _structOpenCalc
                    ? "Priced opening by opening with its own calculator. The line you draw along the wall IS the opening: it is drawn as an opening (a gap in the wall with the steel across it) and its length is the first opening's width. Add the wall, the beams or posts and the props, and any other openings, in the calculator."
                    : _siteCalc
                    ? 'Priced with its own calculator. What is drawn here is only a marker on the plan: the scaffolds, or the fencing, welfare and temporary services, and the weeks are typed in the calculator.'
                    : _secondFixCalc
                    ? 'Priced item by item with its own calculator. The area drawn here is only a marker on the plan: add the boxing, shelves and other items in the calculator.'
                    : _furnCalc
                    ? 'Priced run by run with its own calculator. The area drawn here is only a marker on the plan: add each wardrobe or run of fitted furniture in the calculator.'
                    : _kitchenCalc
                    ? 'Priced kitchen by kitchen with its own calculator. The area drawn here is only a marker on the plan: add each kitchen in the calculator.'
                    : _stairCalc
                    ? 'Priced staircase by staircase with its own calculator. The area drawn here is only a marker on the plan: add each staircase in the calculator.'
                    : _ufhCalc
                    ? 'Priced room by room with its own calculator. The area drawn here is the first room (or zone) in the calculator: add the others and the finishes there.'
                    : _lengthFedCalc
                    ? "Priced wall by wall with its own calculator. The length of the line drawn here is the first wall's length: add the height, openings and the finish in the calculator."
                    : `Priced room by room with its own calculator. The ${_plasterLine ? 'line' : 'area'} drawn here is only a marker on the plan: add the rooms in the calculator.`}
                </div>
                {_prepCalc && (() => {
                  const isLine = linkedEl?.type === 'line'
                  const cur: PrepDrawnFor = item.prepScope ?? (isLine ? 'walls' : 'floor')
                  const setScope = (v: PrepDrawnFor) => {
                    if (v === cur) return
                    if ((item.assemblyResult || item.assemblyCalcState) && !window.confirm('Changing what this drawing is for starts the calculator again: the rooms and prices already set in it for this item are cleared. Carry on?')) return
                    saveItemEdit({ ...item, prepScope: v, assemblyResult: undefined, assemblyCalcState: undefined })
                  }
                  return (
                    <div style={{ marginBottom: 10 }}>
                      <label style={labelStyle}>This drawing is</label>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {(['floor', 'walls', 'both'] as const).map(v => (
                      <button key={v} type="button" disabled={(isLine && v !== 'walls')} onClick={() => setScope(v)}
                        title={v === 'floor' ? 'The area drawn is the floor of the room' : v === 'walls' ? 'A line is the length of one wall; an area gives the walls around it' : 'A whole room: its floor and its walls (the usual wall areas for what the room is called)'}
                        style={{ fontSize: 11.5, padding: '3px 10px', borderRadius: 10, border: '1px solid var(--to-border)', cursor: 'pointer', fontFamily: 'inherit', opacity: (isLine && v !== 'walls') ? 0.45 : 1, background: cur === v ? 'var(--to-accent, #7fdc3c)' : 'var(--to-alt)', color: cur === v ? '#10210a' : 'var(--to-text)', fontWeight: cur === v ? 700 : 400 }}>{PREP_DRAWN_FOR_LABEL[v]}</button>
                    ))}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--to-muted)', marginTop: 4 }}>{isLine ? 'A line is the length of a wall to prepare.' : 'Choose before it is priced. Changing it starts the calculator again.'}</div>
                    </div>
                  )
                })()}
                {renderAssemblyPanel({})}
              </>
            )
          })()}

          {/* Task phases: Sub-phase + Task */}
          {isTaskPhase && taskSelSub && (
            <>
              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Sub-Phase</label>
                <select style={{ ...inputStyle, color: accent }}
                  value={item.taskSubphaseId ?? (taskSubs[0]?.id ?? '')}
                  onChange={e => {
                    const sp = getAllSubphasesForPhase(item.phase).find(s => s.id === e.target.value)
                    const canon = sp ? boSubPhases.find(b => b.id === sp.id)?.canonical_id : undefined
                    if (sp && MARKER_CALC_PHASES.has(item.phase) && canon && BUILT_ASSEMBLY_CANON_IDS[canon]) {
                      // to a sub-phase with a calculator: drop the flat task, the calculator prices it
                      saveItemEdit({ ...item, taskSubphaseId: sp.id, subPhase: sp.name, taskId: undefined, taskLabour: undefined, taskMaterials: undefined, taskPlant: undefined, taskSubcontractor: undefined, taskOther: undefined, assemblyResult: undefined, assemblyCalcState: undefined })
                    } else if (sp?.tasks[0]) applyPhaseTask(sp.id, sp.tasks[0].id)
                  }}>
                  {taskSubs.map(sp => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
                </select>
              </div>
              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Task</label>
                <select style={{ ...inputStyle, color: accent }}
                  value={item.taskId ?? (taskList[0]?.id ?? '')}
                  onChange={e => applyPhaseTask(item.taskSubphaseId ?? taskSubs[0]?.id ?? '', e.target.value)}>
                  {taskList.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
            </>
          )}

          {/* a calculator has its own Room / location in its header (it becomes this item's room when saved): the box here is for items with no calculator */}
          {!builtAssembly && (
            <div style={{ marginBottom: 10 }}>
              <label style={labelStyle}>Room Name</label>
              <input style={inputStyle} placeholder="e.g. Kitchen" value={item.roomName ?? ''}
                onChange={e => saveItemEdit({ ...item, roomName: e.target.value })} />
            </div>
          )}

          {linkedEl && (
            <div style={{ marginBottom: 10 }}>
              <label style={labelStyle}>Drawing Label {!linkedEl.labelCustom && <span style={{ fontWeight: 400, color: 'var(--to-muted)' }}>(named from what it is: type to change it)</span>}</label>
              <input style={inputStyle} value={labelOf(linkedEl)}
                onChange={e => saveElementEdit({ ...linkedEl, label: e.target.value, labelCustom: true })} />
              {linkedEl.labelCustom && (
                <button type="button" onClick={() => saveElementEdit({ ...linkedEl, label: `${linkedEl.phase} ${Date.now().toString(36).slice(-4)}`, labelCustom: undefined })}
                  style={{ fontSize: 10.5, color: 'var(--to-accent, #2563eb)', background: 'none', border: 'none', cursor: 'pointer', padding: '3px 0 0' }}>↻ Name it from what it is again</button>
              )}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
            <div>
              <label style={labelStyle}>Item Name</label>
              <input style={inputStyle} value={item.name}
                onChange={e => saveItemEdit({ ...item, name: e.target.value })} />
            </div>
            <div>
              <label style={labelStyle}>Drawing Ref</label>
              <input style={inputStyle} value={item.drawingRef ?? ''}
                onChange={e => saveItemEdit({ ...item, drawingRef: e.target.value })} />
            </div>
          </div>
          {renderLevelField(item)}

          <div>
            <label style={labelStyle}>Notes</label>
            <textarea style={{ ...inputStyle, height: 46, resize: 'none' }}
              value={item.notes ?? ''}
              onChange={e => saveItemEdit({ ...item, notes: e.target.value })}
            />
          </div>
        </div>

        {/* ════════════════ MEASUREMENT ════════════════ */}
        {!hideForBuiltAssembly && (
        <>
        <div style={secHdr}><span>📐</span><span>Measurement</span></div>
        <div style={secBody}>

          {/* Wall line: height + band + sides */}
          {showWallLine && (
            <>
              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Wall / Storey Height (m)</label>
                <NumInput type="number" step={0.05} min={0.1} max={12}
                  style={{ ...inputStyle, color: accent }}
                  value={wallHeight}
                  onChange={e => recalcWallAndSave({ wallHeight: Math.max(0.1, +e.target.value || wallHeight) })}
                />
              </div>

              {(() => {
                const _wsI = wallSpecForItem(item)
                const _wsEl = project.elements.find(e => e.id === item.elementId)
                if (!_wsI) return null
                return (
                  <div style={{ marginBottom: 10 }}>
                    <label style={labelStyle}>Drawn on the plan as</label>
                    <div style={{ fontSize: 12, color: 'var(--to-text)', lineHeight: 1.5 }}>
                      <strong>{_wsI.spec.label}</strong>, to scale<br />
                      <span style={{ color: 'var(--to-muted)', fontSize: 11 }}>{_wsI.spec.layers.map(l => `${l.kind} ${l.mm}`).join(' + ')} mm. {_wsI.ref === 'outer' ? 'The line you drew is the outside face; the wall builds to the inside.' : 'The line you drew is the middle of the wall.'} Taken from {item.assemblyCalcState ? 'the saved calculator' : 'the wall type'}.</span>
                    </div>
                    {isExtWall && _wsEl?.type === 'line' && (
                      <button style={{ ...btnStyle, marginTop: 6, fontSize: 11, padding: '4px 8px' }} onClick={() => saveItemEdit({ ...item, wallFlip: !item.wallFlip })} title="Build the wall to the other side of the line you drew">⇄ Flip to the other side</button>
                    )}
                  </div>
                )
              })()}

              {(() => {
                const _el = project.elements.find(e => e.id === item.elementId)
                if (!_el || (item.phase !== 'External Walls' && item.phase !== 'Internal Walls & Partitions')) return null
                const _n = sidesOf(_el).length
                if (_n < 2) return null
                return (
                  <div style={{ marginBottom: 10, padding: '8px 10px', borderRadius: 6, border: '1px dashed var(--to-border)' }}>
                    <div style={{ fontSize: 11, color: 'var(--to-text)', lineHeight: 1.5, marginBottom: 6 }}>This wall was drawn as <strong>one run of {_n} sides</strong>, so it is edited and deleted all together. Split it to click, edit, price and delete each side on its own (the drawing looks the same).</div>
                    <button style={{ ...btnStyle, fontSize: 11, padding: '4px 8px' }} onClick={() => splitWallSides(_el.id)}>✂ Split into {_n} separate walls</button>
                  </div>
                )
              })()}

              {isExtWall && !wallSpecForItem(item) && (
                <div style={{ marginBottom: 10 }}>
                  <label style={labelStyle}>Canvas Line Width (wall thickness on plan)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input type="range" min={4} max={30} step={1}
                      style={{ flex: 1, accentColor: accent }}
                      value={item.wallBandPx ?? 9}
                      onChange={e => saveItemEdit({ ...item, wallBandPx: Number(e.target.value) })}
                    />
                    <span style={{ fontSize: 13, color: accent, fontWeight: 700, minWidth: 36, textAlign: 'right' }}>
                      {(item.wallBandPx ?? 9) * 2}px
                    </span>
                  </div>
                </div>
              )}

              {isIntWall && (
                <div style={{ marginBottom: 10 }}>
                  <label style={labelStyle}>Finish Sides</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {([1, 2] as const).map(s => (
                      <button key={s}
                        style={{ ...btnStyle, flex: 1, justifyContent: 'center',
                          background: finishSidesVal === s ? '#5d8aa8' : 'var(--to-hover)',
                          color: finishSidesVal === s ? '#fff' : 'var(--to-text)',
                          borderColor: finishSidesVal === s ? '#5d8aa8' : 'var(--to-btn-bd)',
                        }}
                        onClick={() => recalcWallAndSave({ finishSides: s })}>
                        {s === 1 ? '1 face' : '2 faces'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {isPlaster && (
                <div style={{ marginBottom: 10 }}>
                  <label style={labelStyle}>Finish Sides</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {([1, 2] as const).map(s => (
                      <button key={s}
                        style={{ ...btnStyle, flex: 1, justifyContent: 'center',
                          background: plasterSides === s ? accent : 'var(--to-hover)',
                          color: plasterSides === s ? '#fff' : 'var(--to-text)',
                          borderColor: plasterSides === s ? accent : 'var(--to-btn-bd)',
                        }}
                        onClick={() => recalcWallAndSave({ plasterFinishSides: s, finishSides: s as 1 | 2 })}>
                        {s === 1 ? '1 face' : '2 faces'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Gross/net area read-only — hidden for Ext Wall (top card already shows them) */}
              {!isExtWall && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <label style={labelStyle}>Gross Area (m²)</label>
                    <div style={{ ...inputStyle, color: 'var(--to-muted)', fontFamily: 'monospace' }}>{fmt2(grossArea)}</div>
                  </div>
                  <div>
                    <label style={labelStyle}>Net Area (m²)</label>
                    <div style={{ ...inputStyle, color: accent, fontWeight: 700, fontFamily: 'monospace' }}>{fmt2(netArea)}</div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Foundation line: length (canvas) + editable width/depth */}
          {isFoundationLine && (
            <>
              {/* Length — from canvas, read-only */}
              <div style={{ background: darkMode ? '#0d1a0d' : '#f0f4f0', borderRadius: 6, padding: '8px 10px', marginBottom: 10, fontSize: 12, border: '1px solid var(--to-border)' }}>
                <div style={{ fontSize: 10, color: 'var(--to-muted)', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 4 }}>From Canvas</div>
                <div style={dimRow}><span>Length</span><span style={{ fontWeight: 700, color: accent }}>{fmtM(foundLength)}</span></div>
              </div>
              {/* Width + Depth — editable, drive the calculations */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                <div>
                  <label style={labelStyle}>Width (mm)</label>
                  <NumInput type="number" step={50} min={100} max={5000}
                    style={{ ...inputStyle, color: accent, fontWeight: 600 }}
                    value={foundWidthMM}
                    onChange={e => recalcFoundationAndSave({ foundationWidth: Math.max(50, +e.target.value || 600) })}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Depth (mm)</label>
                  <NumInput type="number" step={50} min={100} max={5000}
                    style={{ ...inputStyle, color: accent, fontWeight: 600 }}
                    value={foundDepthMM}
                    onChange={e => recalcFoundationAndSave({ foundationDepth: Math.max(50, +e.target.value || 1000) })}
                  />
                </div>
              </div>
              {/* Calculated results */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label style={labelStyle}>Footprint area</label>
                  <div style={{ ...inputStyle, fontFamily: 'monospace', color: 'var(--to-textb)', fontWeight: 700 }}>{fmt2(foundArea)} m²</div>
                </div>
                <div>
                  <label style={labelStyle}>Excavation volume</label>
                  <div style={{ ...inputStyle, fontFamily: 'monospace', color: accent, fontWeight: 700 }}>{fmt2(foundVolume)} m³</div>
                </div>
              </div>
            </>
          )}

          {/* Non-wall: canvas measurements + qty/unit */}
          {!showWallLine && !isBuildup && !isFoundationLine && (
            <>
              {(item.length != null || item.area != null || item.volume != null) && (
                <div style={{ background: darkMode ? '#0d1a0d' : '#f0f4f0', borderRadius: 6, padding: '8px 10px', marginBottom: 10, fontSize: 12, border: '1px solid var(--to-border)' }}>
                  <div style={{ fontSize: 10, color: 'var(--to-muted)', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 4 }}>From Canvas</div>
                  {item.length != null && <div style={dimRow}><span>Length</span><span>{fmtM(item.length)}</span></div>}
                  {item.width  != null && <div style={dimRow}><span>Width</span><span>{fmtM(item.width)}</span></div>}
                  {item.height != null && <div style={dimRow}><span>Height</span><span>{fmtM(item.height)}</span></div>}
                  {item.area   != null && <div style={dimRow}><span>Area</span><span>{fmt2(item.area)} m²</span></div>}
                  {item.volume != null && <div style={dimRow}><span>Volume</span><span>{fmt2(item.volume)} m³</span></div>}
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8 }}>
                <div>
                  <label style={labelStyle}>Qty</label>
                  <NumInput type="number" step="any" min={0} style={inputStyle} value={item.qty}
                    onChange={e => {
                      const q = +e.target.value
                      if (isTaskPhase && taskSelTask) {
                        saveItemEdit({ ...item, qty: q,
                          taskLabour:        +(taskSelTask.labour        * q).toFixed(2),
                          taskMaterials:     +(taskSelTask.materials     * q).toFixed(2),
                          taskPlant:         +(taskSelTask.plant         * q).toFixed(2),
                          taskSubcontractor: +(taskSelTask.subcontractor * q).toFixed(2),
                          taskOther:         +(taskSelTask.other         * q).toFixed(2),
                        })
                      } else if (isDemo && demoTask) {
                        saveItemEdit({ ...item, qty: q,
                          demoLabour:        +(demoTask.labourCost        * q).toFixed(2),
                          demoMaterials:     +(demoTask.materialCost      * q).toFixed(2),
                          demoPlant:         +(demoTask.plantCost         * q).toFixed(2),
                          demoWaste:         +(demoTask.wasteCost         * q).toFixed(2),
                          demoSubcontractor: +(demoTask.subcontractorCost * q).toFixed(2),
                          demoOther:         +(demoTask.otherCost         * q).toFixed(2),
                        })
                      } else {
                        saveItemEdit({ ...item, qty: q })
                      }
                    }}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Unit</label>
                  <select style={inputStyle} value={item.unit}
                    onChange={e => saveItemEdit({ ...item, unit: e.target.value })}>
                    {['m', 'm²', 'm³', 'nr', 'item', 'bag', 'tonne', 'kg', 'litre', 'hr', 'day'].map(u => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          {/* Buildup: area is read-only from canvas (hidden for Ext Wall — top card covers it) */}
          {isBuildup && !isExtWall && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={labelStyle}>Area (m²)</label>
                <div style={{ ...inputStyle, color: accent, fontFamily: 'monospace', fontWeight: 700 }}>{fmt2(buildArea)}</div>
              </div>
              <div>
                <label style={labelStyle}>Perimeter (lm)</label>
                <div style={{ ...inputStyle, color: 'var(--to-textb)', fontFamily: 'monospace' }}>{fmt2(buildPerim)}</div>
              </div>
            </div>
          )}
        </div>
        </>
        )}

        {/* ════════════════ CONSTRUCTION ════════════════ */}
        {!hideForBuiltAssembly && (
        <>
        <div style={secHdr}><span>🔧</span><span>Construction</span></div>
        <div style={secBody}>

          {/* Demo: warnings only (selectors moved to General) */}
          {isDemo && demoSub && demoTask && (
            <>
              {[...(demoSub.warnings ?? []), ...(demoTask.warnings ?? [])].map((w, i) => (
                <div key={i} style={{ fontSize: 11, padding: '6px 10px', borderRadius: 5, marginBottom: 8, background: darkMode ? '#1a1200' : '#fffbeb', border: '1px solid #f59e0b', color: darkMode ? '#fcd34d' : '#92400e' }}>
                  ⚠️ {w}
                </div>
              ))}
            </>
          )}

          {/* Ext Wall: compact layer list — click any row to open Construction Layer Editor */}
          {isExtWall && (() => {
            const _wMakeup = allWallMakeups.find(m => m.id === item.floorMakeupId)
            return _wMakeup ? (
              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Construction Layers</label>
                {renderLayerList(_wMakeup, netArea, wallPerimeter, layerToggles, layerThicknesses, item, accent)}
              </div>
            ) : null
          })()}

          {/* Int Wall: selectors moved to General — nothing extra needed here */}

          {/* Plaster: layer list only (Finish Type moved to General) */}
          {isPlaster && (() => {
            const _pMakeup = PLASTER_MAKEUPS.find(m => m.id === item.floorMakeupId)
            return _pMakeup ? (
              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Construction Layers</label>
                {renderLayerList(_pMakeup, isLineBased ? netArea : buildArea, wallPerimeter, layerToggles, layerThicknesses, item, accent)}
              </div>
            ) : null
          })()}

          {/* Foundation line: layer list only (Foundation Type moved to General) */}
          {isFoundationLine && (
            <>
              <div style={{ fontSize: 10, color: 'var(--to-muted)', marginBottom: 10 }}>
                {fmt2(foundLength)} m × {foundWidthMM}mm × {foundDepthMM}mm deep
              </div>
              {foundMakeup ? (
                <div style={{ marginBottom: 4 }}>
                  <label style={labelStyle}>Construction Layers</label>
                  {renderLayerList(foundMakeup, foundArea, foundLength, layerToggles, layerThicknesses, item, accent)}
                </div>
              ) : (
                <div style={{ fontSize: 11, color: 'var(--to-muted)', fontStyle: 'italic' }}>
                  No layer schedule for "Other" — add costs manually in the Outputs section.
                </div>
              )}
            </>
          )}

          {/* Buildup (Floors, Turfing, etc.): layer list only (Build-Up Type moved to General) */}
          {isBuildup && !isExtWall && !isPlaster && !isFoundationLine && bMakeup && (
            <div style={{ marginBottom: 10 }}>
              <label style={labelStyle}>Construction Layers</label>
              {renderLayerList(bMakeup, buildArea, buildPerim, layerToggles, layerThicknesses, item, accent)}
            </div>
          )}

          {/* Task phases: warning only (selectors moved to General) */}
          {isTaskPhase && taskSelSub?.ukWarning && (
            <div style={{ fontSize: 11, padding: '7px 10px', borderRadius: 5, marginBottom: 10, background: darkMode ? '#2a1a00' : '#fffbe6', border: '1px solid #f59e0b', color: darkMode ? '#fcd34d' : '#92400e', lineHeight: 1.5 }}>
              ⚠️ {taskSelSub.ukWarning}
            </div>
          )}

          {/* Client Description (all phases) */}
          <div style={{ marginBottom: 8 }}>
            <label style={labelStyle}>Client Description</label>
            <textarea style={{ ...inputStyle, height: 60, resize: 'none', fontSize: 11, lineHeight: 1.5 }}
              value={item.spec ?? ''}
              onChange={e => saveItemEdit({ ...item, spec: e.target.value })}
            />
          </div>

          <div>
            <label style={labelStyle}>Building Regs Notes</label>
            <textarea style={{ ...inputStyle, height: 38, resize: 'none' }}
              value={item.buildingRegsNotes ?? ''}
              onChange={e => saveItemEdit({ ...item, buildingRegsNotes: e.target.value })}
            />
          </div>
        </div>
        </>
        )}

        {/* ════════════════ OPENINGS ════════════════ */}
        {hasOpenings && !hideForBuiltAssembly && (
          <>
            <div style={secHdr}><span>🚪</span><span>Openings</span></div>
            <div style={secBody}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
                {(Object.keys(WALL_OPENING_LABELS) as WallOpeningType[]).map(type => (
                  <button key={type} style={{ ...btnStyle, fontSize: 11, padding: '4px 8px' }}
                    onClick={() => addOpening(type)}>
                    + {WALL_OPENING_LABELS[type]}
                  </button>
                ))}
              </div>
              {(item.drawnOpenings ?? []).length > 0 && (
                <div style={{ marginBottom: 8, padding: '5px 7px', borderRadius: 4, border: '1px dashed var(--to-border)', fontSize: 11, color: 'var(--to-text)' }}>
                  <div style={{ fontSize: 9, color: 'var(--to-muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 3 }}>Drawn on this wall (taken off automatically)</div>
                  {(item.drawnOpenings ?? []).map(op => <div key={op.id} style={{ display: 'flex', justifyContent: 'space-between' }}><span>{op.label} · {WALL_OPENING_LABELS[op.type]}</span><span style={{ fontFamily: 'monospace' }}>{op.width.toFixed(2)} × {op.height.toFixed(2)} m</span></div>)}
                  <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 3 }}>Move or delete them with the Place Window / Door tool in the Windows & Doors phase.</div>
                </div>
              )}
              {openings.length === 0 ? (
                <div style={{ fontSize: 11, color: 'var(--to-muted)', fontStyle: 'italic' }}>{(item.drawnOpenings ?? []).length > 0 ? 'No openings typed here' : 'No openings — net area = gross area'}</div>
              ) : (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 52px 12px 52px 28px', gap: 3, padding: '2px 0', marginBottom: 3, fontSize: 9, color: 'var(--to-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    <span>Label</span><span style={{ textAlign: 'center' }}>W (m)</span><span /><span style={{ textAlign: 'center' }}>H (m)</span><span />
                  </div>
                  {openings.map(op => (
                    <div key={op.id} style={{
                      display: 'grid', gridTemplateColumns: '1fr 52px 12px 52px 28px',
                      gap: 3, alignItems: 'center', marginBottom: 4,
                      padding: '5px 6px', borderRadius: 4,
                      background: darkMode ? '#0d1a0d' : '#f8fafc',
                      border: '1px solid var(--to-border)',
                    }}>
                      <div style={{ fontSize: 11, color: 'var(--to-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{op.label}</div>
                      <NumInput type="number" step={0.05} min={0.1}
                        style={{ ...inputStyle, textAlign: 'center', padding: '3px 4px', fontSize: 11 }}
                        value={op.width}
                        onChange={e => updateOpening(op.id, { width: Math.max(0.1, +e.target.value || op.width) })}
                      />
                      <span style={{ fontSize: 10, color: 'var(--to-muted)', textAlign: 'center' }}>×</span>
                      <NumInput type="number" step={0.05} min={0.1}
                        style={{ ...inputStyle, textAlign: 'center', padding: '3px 4px', fontSize: 11 }}
                        value={op.height}
                        onChange={e => updateOpening(op.id, { height: Math.max(0.1, +e.target.value || op.height) })}
                      />
                      <button style={{ ...btnStyle, padding: '3px 6px', fontSize: 12, color: '#e74c3c', borderColor: '#e74c3c', justifyContent: 'center' }}
                        onClick={() => removeOpening(op.id)}>×</button>
                    </div>
                  ))}
                  <div style={{ fontSize: 11, color: 'var(--to-muted)', textAlign: 'right', marginTop: 4 }}>
                    Deductions: <strong style={{ color: '#e74c3c' }}>{fmt2(openingsArea)} m²</strong>{(item.drawnOpenings ?? []).length > 0 ? ' (including the drawn ones)' : ''}
                  </div>
                </>
              )}
            </div>
          </>
        )}

        {/* ════════════════ OUTPUTS ════════════════ */}
        {!hideForBuiltAssembly && (
        <>
        <div style={secHdr}><span>📊</span><span>Outputs</span></div>
        <div style={secBody}>

          {/* Int Wall: materials table + totals + confirm */}
          {isIntWall && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 10 }}>
                {([
                  { label: 'Labour',    val: matTotals.labour,    color: CAT_COLOR.labour    },
                  { label: 'Materials', val: matTotals.materials, color: CAT_COLOR.materials },
                  { label: 'Plant',     val: matTotals.plant,     color: CAT_COLOR.plant     },
                ] as { label: string; val: number; color: string }[]).map(({ label, val, color }) => (
                  <div key={label} style={{ textAlign: 'center', background: darkMode ? '#0d1a0d' : '#f8fafc', borderRadius: 6, padding: '6px 4px', border: `1px solid ${color}44` }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color, fontFamily: 'monospace' }}>£{val.toFixed(0)}</div>
                    <div style={{ fontSize: 9, color: 'var(--to-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</div>
                  </div>
                ))}
              </div>

              <div style={{ marginBottom: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '8px 1fr 52px 6px 46px 54px', gap: 3, padding: '2px 0', marginBottom: 2, fontSize: 9, color: 'var(--to-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  <span /><span>Material</span><span style={{ textAlign: 'right' }}>Qty</span><span /><span style={{ textAlign: 'right' }}>Rate</span><span style={{ textAlign: 'right' }}>Total</span>
                </div>
                {mats.map(mat => (
                  <div key={mat.id} style={{
                    display: 'grid', gridTemplateColumns: '8px 1fr 52px 6px 46px 54px',
                    gap: 3, alignItems: 'center', padding: '4px 4px', marginBottom: 2, borderRadius: 3,
                    background: mat.enabled ? (darkMode ? '#0a1a0a' : '#f8fafc') : (darkMode ? '#060c06' : '#f5f5f5'),
                    border: `1px solid ${mat.enabled ? (CAT_COLOR[mat.category] ?? '#95a5a6') + '33' : 'var(--to-border)'}`,
                    opacity: mat.enabled ? 1 : 0.5,
                  }}>
                    <div style={{ width: 6, height: 6, borderRadius: '50%', background: CAT_COLOR[mat.category] ?? '#95a5a6', cursor: 'pointer' }}
                      onClick={() => toggleMaterial(mat.id, !mat.enabled)} />
                    <div style={{ fontSize: 10, color: mat.isOverridden ? '#f39c12' : 'var(--to-text)', lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={mat.name}>{mat.name}</div>
                    <NumInput type="number" step="any" min={0}
                      style={{ ...inputStyle, fontSize: 10, padding: '2px 4px', textAlign: 'right' }}
                      value={+mat.qty.toFixed(3)}
                      onChange={e => updateMaterial(mat.id, { qty: +e.target.value })}
                    />
                    <span style={{ fontSize: 9, color: 'var(--to-muted)', textAlign: 'center' }}>{mat.unit}</span>
                    <NumInput type="number" step="any" min={0}
                      style={{ ...inputStyle, fontSize: 10, padding: '2px 4px', textAlign: 'right' }}
                      value={+mat.unitRate.toFixed(2)}
                      onChange={e => updateMaterial(mat.id, { unitRate: +e.target.value })}
                    />
                    <div style={{ fontSize: 10, color: 'var(--to-textb)', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600 }}>£{mat.totalCost.toFixed(0)}</div>
                  </div>
                ))}
              </div>

              <button
                style={{
                  ...btnStyle, width: '100%', justifyContent: 'center',
                  background: item.materialsConfirmed ? (darkMode ? '#1a4a1a' : '#e8f5e8') : (darkMode ? '#2b3a2b' : 'rgba(122,181,51,0.1)'),
                  borderColor: item.materialsConfirmed ? '#4a8a4a' : 'var(--to-active-bd)',
                  color: item.materialsConfirmed ? '#6aca6a' : 'var(--to-text)',
                }}
                onClick={() => saveItemEdit({ ...item, materialsConfirmed: !item.materialsConfirmed })}>
                {item.materialsConfirmed ? '✅ Confirmed — Ready for Quote' : '✓ Confirm & Send to Quote'}
              </button>
            </>
          )}

          {/* Demo: cost breakdown */}
          {isDemo && demoSub && demoTask && (
            <>
              {([
                { label: '📦 Materials',     key: 'demoMaterials'     as const, val: demoMats    },
                { label: '🚜 Plant',         key: 'demoPlant'         as const, val: demoPlant   },
                { label: '🗑 Waste / Skips', key: 'demoWaste'         as const, val: demoWaste   },
                { label: '👷 Subcontractor', key: 'demoSubcontractor' as const, val: demoSubC    },
                { label: '📋 Other',         key: 'demoOther'         as const, val: demoOtherV  },
              ] as { label: string; key: keyof TakeoffItem; val: number }[]).map(({ label, key, val }) => (
                <div key={key as string} style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <span style={{ fontSize: 11, color: 'var(--to-sub)' }}>{label}</span>
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', fontSize: 11, color: 'var(--to-muted)' }}>£</span>
                    <NumInput type="number" min={0} step={1} style={{ ...inputStyle, paddingLeft: 18 }}
                      value={val}
                      onChange={e => saveItemEdit({ ...item, [key]: Math.max(0, +e.target.value || 0) })}
                    />
                  </div>
                </div>
              ))}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8, marginBottom: 4 }}>
                <div>
                  <label style={labelStyle}>Markup %</label>
                  <NumInput type="number" min={0} max={200} step={1} style={inputStyle}
                    value={demoMarkup}
                    onChange={e => saveItemEdit({ ...item, demoMarkupPct: Math.max(0, +e.target.value || 0) })}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Selling Price</label>
                  <div style={{ ...inputStyle, color: accent, fontWeight: 700, fontFamily: 'monospace' }}>
                    £{demoSelling.toLocaleString('en-GB', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>
              <div style={{ fontSize: 10, color: 'var(--to-muted)' }}>
                Base: £{demoBase.toFixed(2)} + {demoMarkup}% markup = £{demoSelling.toFixed(2)}
              </div>
            </>
          )}

          {/* Task phases: cost breakdown */}
          {isTaskPhase && (
            <>
              {([
                { key: 'taskMaterials'     as const, label: '📦 Materials',      color: CAT_COLOR.materials      },
                { key: 'taskPlant'         as const, label: '🚜 Plant',          color: CAT_COLOR.plant          },
                { key: 'taskSubcontractor' as const, label: '👷 Subcontractor',  color: CAT_COLOR.subcontractors },
                { key: 'taskOther'         as const, label: '📋 Other',          color: CAT_COLOR.other          },
              ] as { key: keyof TakeoffItem; label: string; color: string }[]).map(({ key, label, color }) => (
                <div key={key as string} style={{ display: 'grid', gridTemplateColumns: '110px 1fr', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <span style={{ fontSize: 12, color, fontWeight: 600 }}>{label}</span>
                  <NumInput type="number" step="any" min={0} style={inputStyle}
                    value={(item[key] as number | undefined) ?? 0}
                    onChange={e => saveItemEdit({ ...item, [key]: +e.target.value })}
                  />
                </div>
              ))}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8, borderTop: '1px solid var(--to-border)', paddingTop: 8 }}>
                <div>
                  <label style={labelStyle}>Markup %</label>
                  <NumInput type="number" min={0} max={200} style={inputStyle}
                    value={taskMarkup}
                    onChange={e => saveItemEdit({ ...item, taskMarkupPct: +e.target.value })}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Selling Price</label>
                  <div style={{ ...inputStyle, color: accent, fontWeight: 700, fontFamily: 'monospace' }}>
                    £{taskSelling.toLocaleString('en-GB', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>
              <div style={{ fontSize: 10, color: 'var(--to-muted)', marginTop: 4 }}>
                Cost: £{taskCost.toFixed(2)} + {taskMarkup}% = £{taskSelling.toFixed(2)}
              </div>
            </>
          )}

          {/* Foundation line outputs */}
          {isFoundationLine && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, marginBottom: 6 }}>
              {([
                { label: 'Length (lm)',   val: foundLength,  unit: 'm',  color: accent             },
                { label: 'Footprint',     val: foundArea,    unit: 'm²', color: 'var(--to-textb)'  },
                { label: 'Excavation vol',val: foundVolume,  unit: 'm³', color: accent             },
              ] as { label: string; val: number; unit: string; color: string }[]).map(({ label, val, unit, color }) => (
                <div key={label} style={{ textAlign: 'center', background: darkMode ? '#0d1a0d' : '#f8fafc', borderRadius: 6, padding: '7px 4px', border: `1px solid ${accent}33` }}>
                  <div style={{ fontSize: 16, fontWeight: 700, color, fontFamily: 'monospace', lineHeight: 1 }}>{fmt2(val)}</div>
                  <div style={{ fontSize: 9, color: 'var(--to-muted)', marginTop: 2 }}>{unit}</div>
                  <div style={{ fontSize: 9, color: 'var(--to-dim)', letterSpacing: 0.3 }}>{label}</div>
                </div>
              ))}
            </div>
          )}

          {/* Manual cost breakdown — for foundation lines, buildup phases and all
              other phases that don't have an automated task/demo cost breakdown.
              Stored in taskMaterials/taskPlant/taskSubcontractor/taskOther so
              they export to the quote the same way task-phase items do. */}
          {!isIntWall && !isDemo && !isTaskPhase && (
            <>
              {(isBuildup || isExtWall || isPlaster) && (
                <div style={{ fontSize: 10, color: 'var(--to-muted)', fontStyle: 'italic', marginBottom: 8 }}>
                  Layer quantities shown in Construction above. Add costs below:
                </div>
              )}
              {([
                { key: 'taskMaterials'     as const, label: '📦 Materials',     color: CAT_COLOR.materials      },
                { key: 'taskPlant'         as const, label: '🚜 Plant',         color: CAT_COLOR.plant          },
                { key: 'taskSubcontractor' as const, label: '👷 Subcontractor', color: CAT_COLOR.subcontractors },
                { key: 'taskOther'         as const, label: '📋 Other',         color: CAT_COLOR.other          },
              ] as { key: keyof TakeoffItem; label: string; color: string }[]).map(({ key, label, color }) => (
                <div key={key as string} style={{ display: 'grid', gridTemplateColumns: '120px 1fr', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <span style={{ fontSize: 12, color, fontWeight: 600 }}>{label}</span>
                  <NumInput type="number" step="any" min={0} style={inputStyle}
                    value={(item[key] as number | undefined) ?? 0}
                    onChange={e => saveItemEdit({ ...item, [key]: +e.target.value })}
                  />
                </div>
              ))}
            </>
          )}
        </div>
        </>
        )}

        {/* ════════════════ FOUNDATION POSITION ════════════════ */}
        {(() => {
          const _el = project.elements.find(e => e.id === item.elementId)
          if (!_el || _el.type !== 'line' || item.phase !== 'Foundations') return null
          return (
            <>
              <div style={secHdr}><span>↔</span><span>Position under the wall</span></div>
              <div style={secBody}>
                <div style={{ fontSize: 11, color: 'var(--to-muted)', lineHeight: 1.5, marginBottom: 8 }}>The foundation is drawn centred on the line you drew. A wall is drawn from its outside face, so the two are not centred on each other. Sit the foundation under the middle of the wall, or type how far to move it.</div>
                <button style={{ ...btnStyle, fontSize: 11, padding: '5px 9px', marginBottom: 8 }} onClick={() => {
                  const r = foundationOffsetToWall(_el)
                  if (!r) { showToast('No wall drawn within 1.5 m of this foundation: draw the wall first, or type the distance'); return }
                  saveItemEdit({ ...item, foundationOffsetMm: r.mm })
                  showToast(r.mm === 0 ? 'Already centred under the wall' : `Centred under the wall: moved ${Math.abs(r.mm)} mm to the ${r.mm > 0 ? 'right' : 'left'} of the line`)
                }}>⊕ Centre under the nearest wall</button>
                <label style={labelStyle}>Moved sideways (mm, + is to the right of the way you drew the line)</label>
                <NumInput type="number" step={10} style={inputStyle} value={item.foundationOffsetMm ?? 0}
                  onChange={e => saveItemEdit({ ...item, foundationOffsetMm: +e.target.value || 0 })} />
                {(item.foundationOffsetMm ?? 0) !== 0 && <button style={{ ...btnStyle, fontSize: 11, padding: '4px 8px', marginTop: 6 }} onClick={() => saveItemEdit({ ...item, foundationOffsetMm: 0 })}>Back to the line</button>}
              </div>
            </>
          )
        })()}

        {/* ════════════════ COLOUR ON THE PLAN ════════════════ */}
        {(() => {
          const _el = project.elements.find(e => e.id === item.elementId)
          // a wall drawn at its real thickness is painted in the usual colours of its materials, so it has no colour to choose
          if (!_el || wallSpecFor(_el)) return null
          return (
            <>
              <div style={secHdr}><span>🎨</span><span>Colour on the plan</span></div>
              <div style={secBody}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
                  {PLAN_COLOURS.map(c => (
                    <button key={c} title={c} onClick={() => saveElementEdit({ ..._el, color: c })}
                      style={{ width: 22, height: 22, borderRadius: 5, background: c, cursor: 'pointer', border: _el.color.toLowerCase() === c ? '3px solid var(--to-textb)' : '1px solid var(--to-border)', padding: 0 }} />
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input type="color" value={/^#[0-9a-f]{6}$/i.test(_el.color) ? _el.color : '#2980b9'} onChange={e => saveElementEdit({ ..._el, color: e.target.value })} style={{ width: 34, height: 26, padding: 0, border: '1px solid var(--to-border)', background: 'none', cursor: 'pointer' }} title="Pick any colour" />
                  <button style={{ ...btnStyle, fontSize: 11, padding: '4px 8px' }} onClick={() => saveElementEdit({ ..._el, color: PHASE_COLORS[_el.phase] })}>Use the {_el.phase} colour</button>
                </div>
              </div>
            </>
          )
        })()}

        {/* ════════════════ FOOTER ════════════════ */}
        <div style={{ padding: '8px 14px 18px', borderTop: '1px solid var(--to-border)', marginTop: 2 }}>
          <button
            style={{ ...btnStyle, background: '#c0392b', borderColor: '#c0392b', width: '100%', justifyContent: 'center', color: '#fff' }}
            onClick={deleteItem}>
            🗑 Delete Item
          </button>
        </div>
      </div>
    )
  }

  // ── Properties panel ───────────────────────────────────────────────────────
  function renderProperties() {
    const item = editingItem ?? phaseDefaults
    if (tool === 'symbol' || selectedSymbol) return renderSymbolsPanel()
    // (it stays after placing is stopped while the points just placed still have to be put in a room)
    if ((activePhase === 'Electrics' && (tool === 'electric' || (!editingItem && electricPoints.some(q => electricBatch.includes(q.id))))) || item?.electricsSummary) return renderElectricsPanel()
    if ((activePhase === 'Plumbing & Heating' && (tool === 'plumb' || pipeDraw)) || item?.plumbSummary || item?.boilerSummary) return renderPlumbingPanel()
    if ((activePhase === 'Drainage & Services' && tool === 'drain') || item?.drainSummary) return renderDrainPanel()
    if ((activePhase === 'Joinery & Fixtures' && (tool === 'kitchen' || (tool === 'line' && !!kitchenDraw))) || item?.kitchenSummary) return renderKitchenPanel()
    if ((activePhase === 'Structural Frame' && tool === 'opening') || item?.structSummary) return renderStructPanel()
    if ((activePhase === 'Windows & Doors' && tool === 'opening') || item?.wdSummary || item?.wdScopeSummary) return renderOpeningsPanel()
    if (tool === 'room') return renderRoomsPanel()
    if (!item) {
      return (
        <div style={{ padding: '16px', color: 'var(--to-muted)', fontSize: 13, textAlign: 'center', paddingTop: 40 }}>
          <div style={{ fontSize: 28, marginBottom: 12 }}>☝️</div>
          Click a phase on the left or an element on the canvas to view properties.
          <br /><br />
          Or click <strong>+ Add Item</strong> to manually add a take-off line.
        </div>
      )
    }

    // If showing phase defaults, show task picker first
    if (item.id.startsWith('__phase-defaults-')) {
      const taskSubs = getAllSubphasesForPhase(activePhase)
      const selectedSub = taskSubs.find(s => s.id === selectedTaskSubphaseId) ?? taskSubs[0]
      const taskList = selectedSub?.tasks ?? []
      const selectedTask = taskList.find(t => t.id === selectedTaskId)
      // A sub-phase with a built calculator has no flat tasks to pick — it's priced by its calculator
      // once the wall is drawn (see the drawing step, which carries this choice onto the wall).
      const selectedSubCanonical = selectedSub ? boSubPhases.find(b => b.id === selectedSub.id)?.canonical_id : undefined
      const selectedSubBuilt = !!(selectedSubCanonical && BUILT_ASSEMBLY_CANON_IDS[selectedSubCanonical])

      return (
        <div style={{ padding: '16px' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--to-text)', marginBottom: 12 }}>
            {activePhase}
          </div>

          {renderDrawAlignField(activePhase)}

          {taskSubs.length > 0 && (
            <>
              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Sub-Phase</label>
                <select
                  style={inputStyle}
                  value={selectedTaskSubphaseId ?? (taskSubs[0]?.id ?? '')}
                  onChange={e => {
                    setSelectedTaskSubphaseId(e.target.value)
                    const sp = getAllSubphasesForPhase(activePhase).find(s => s.id === e.target.value)
                    if (sp?.tasks[0]) setSelectedTaskId(sp.tasks[0].id)
                    else setSelectedTaskId(null)
                    // A calculator sub-phase is drawn as a line, whatever the last task's tool was.
                    const canon = boSubPhases.find(b => b.id === e.target.value)?.canonical_id
                    if (canon && BUILT_ASSEMBLY_CANON_IDS[canon]) setTool(FOUNDATION_SHAPE_CALCS.has(canon) || AREA_DRAWN_CALCS.has(canon) ? 'rect' : (PHASE_DEFAULT_TOOL[activePhase] ?? 'line'))
                    // Structural Openings are placed on a wall like a window or door (click a wall), not drawn as a line
                    if (canon === 'sf-openings-calc') chooseTool('opening')
                  }}>
                  {taskSubs.map(sp => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
                </select>
              </div>

              {selectedSubBuilt && (
                <div style={{
                  background: 'var(--to-alt)', padding: 10, borderRadius: 6, fontSize: 12,
                  color: 'var(--to-text)', marginBottom: 12,
                }}>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>🧮 {selectedSub?.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--to-muted)' }}>
                    Priced with its own calculator — there are no tasks to pick. {(activePhase === 'Decoration' || activePhase === 'Tiling & Finishes' || activePhase === 'Windows & Doors') ? 'Draw an area on the plan (it is only a marker), then open the calculator to price it.' : activePhase === 'Plumbing & Heating' ? 'Draw an area on the plan, then open the calculator to price it. A line drawn without choosing from this list is a pipe run (Pipework Runs).' : activePhase === 'Drainage & Services' ? 'Draw a line on the plan (it is only a marker), then open the calculator to price it.' : 'Draw the wall, then open the calculator to price it.'}
                  </div>
                </div>
              )}

              {selectedSubCanonical === 'tile-prep-rooms' && (
                <div style={{ marginBottom: 12 }}>
                  <label style={labelStyle}>This drawing is</label>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {(['floor', 'walls', 'both'] as const).map(v => (
                      <button key={v} type="button" disabled={false} onClick={() => { setDrawPrepScope(v); setTool(v === 'walls' ? 'line' : 'rect') }}
                        title={v === 'floor' ? 'The area drawn is the floor of the room' : v === 'walls' ? 'A line is the length of one wall; an area gives the walls around it' : 'A whole room: its floor and its walls (the usual wall areas for what the room is called)'}
                        style={{ fontSize: 11.5, padding: '3px 10px', borderRadius: 10, border: '1px solid var(--to-border)', cursor: 'pointer', fontFamily: 'inherit', opacity: false ? 0.45 : 1, background: drawPrepScope === v ? 'var(--to-accent, #7fdc3c)' : 'var(--to-alt)', color: drawPrepScope === v ? '#10210a' : 'var(--to-text)', fontWeight: drawPrepScope === v ? 700 : 400 }}>{PREP_DRAWN_FOR_LABEL[v]}</button>
                    ))}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--to-muted)', marginTop: 4 }}>
                    {drawPrepScope === 'floor' ? 'Draw the area of the floor to prepare.' : drawPrepScope === 'walls' ? 'Draw a line along a wall (its length), or an area to prepare the walls around it.' : 'Draw the room: its floor, and its walls as the usual areas for what the room is called.'} You can change it on the item before it is priced.
                  </div>
                </div>
              )}

              {!selectedSubBuilt && (<>
              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Task</label>
                <select
                  style={inputStyle}
                  value={selectedTaskId ?? (taskList[0]?.id ?? '')}
                  onChange={e => {
                    const taskIdValue = e.target.value
                    setSelectedTaskId(taskIdValue)
                    // Look up task from fresh phase data to ensure we have correct unit
                    const allSubs = getAllSubphasesForPhase(activePhase)
                    const subphaseId = selectedTaskSubphaseId ?? allSubs[0]?.id
                    const sub = allSubs.find(s => s.id === subphaseId)
                    const tk = sub?.tasks.find(t => t.id === taskIdValue)
                    if (tk) {
                      // Switch tool based on task unit
                      const toolForUnit = tk.unit === 'nr' || tk.unit === 'day' || tk.unit === 'wk' || tk.unit === 'sum' || tk.unit === '%' ? 'click' : PHASE_DEFAULT_TOOL[activePhase] ?? 'select'
                      setTool(toolForUnit)
                    }
                  }}>
                  {taskList.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({PHASE_TASK_UNIT_LABELS[t.unit]})
                    </option>
                  ))}
                </select>
              </div>

              {selectedTask && (
                <div style={{
                  background: 'var(--to-alt)',
                  padding: 10,
                  borderRadius: 6,
                  fontSize: 12,
                  color: 'var(--to-text)',
                  marginBottom: 12
                }}>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>{selectedTask.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--to-muted)' }}>
                    {selectedTask.unit === 'nr' ? '💠 Click to place item' :
                     selectedTask.unit === 'lm' ? '📏 Draw line (linear metres)' :
                     selectedTask.unit === 'm²' ? '📐 Draw shape (square metres)' :
                     selectedTask.unit === 'm³' ? '📦 Draw shape (cubic metres)' :
                     selectedTask.unit === 'day' ? '⏱️ Lump sum per day' :
                     selectedTask.unit === 'wk' ? '📅 Lump sum per week' :
                     selectedTask.unit === 'sum' ? '💷 Lump sum' :
                     selectedTask.unit === '%' ? '% Percentage of value' : 'Draw on canvas'}
                  </div>
                </div>
              )}
              </>)}
            </>
          )}

          <div style={{ marginTop: 16, padding: '12px', background: 'var(--to-alt)', borderRadius: 6, fontSize: 12, color: 'var(--to-muted)' }}>
            {selectedSubBuilt
              ? '👈 Ready to draw the wall on the canvas'
              : selectedTask?.unit === 'nr'
                ? '👈 Ready to click on canvas to place a marker'
                : '👈 Ready to draw on canvas'}
          </div>
        </div>
      )
    }

    return renderUnifiedProperties(item)
  }

  // ── Recovery snapshot banner (reusable) ──────────────────────────────────────
  function renderRecoveryBanner() {
    if (!recoverySnap) return null
    const snapTime = new Date(recoverySnap.timestamp)
    const timeLabel = `${snapTime.toLocaleDateString('en-GB')} ${snapTime.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
    return (
      <div style={{
        background: darkMode ? '#1a2a1a' : '#f0fdf4',
        border: `1px solid ${darkMode ? '#2d5a2d' : '#86efac'}`,
        borderRadius: 6, margin: '8px 10px 0', padding: '8px 10px',
        display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
      }}>
        <span style={{ fontSize: 16 }}>💾</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: darkMode ? '#86efac' : '#166534' }}>
            Recovery snapshot available
          </div>
          <div style={{ fontSize: 10, color: 'var(--to-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {recoverySnap.projectName} · {timeLabel}
          </div>
        </div>
        <button
          onClick={restoreRecoverySnapshot}
          style={{
            padding: '4px 10px', fontSize: 11, fontWeight: 700, borderRadius: 4, cursor: 'pointer',
            background: darkMode ? '#2d5a2d' : '#dcfce7', border: `1px solid ${darkMode ? '#3d7a3d' : '#86efac'}`,
            color: darkMode ? '#86efac' : '#166534', whiteSpace: 'nowrap',
          }}
        >
          ↩ Restore
        </button>
        <button
          onClick={() => { localStorage.removeItem(LS_RECOVERY); setRecoverySnap(null) }}
          style={{ padding: '4px 6px', fontSize: 11, borderRadius: 4, cursor: 'pointer', background: 'none', border: 'none', color: 'var(--to-muted)' }}
          title="Dismiss snapshot"
        >
          ×
        </button>
      </div>
    )
  }

  // ── Render: schedule panel ─────────────────────────────────────────────────
  function renderSchedule() {
    if (project.items.length === 0) {
      return (
        <div style={{ padding: '24px 16px', color: 'var(--to-muted)', fontSize: 13, textAlign: 'center' }}>
          {renderRecoveryBanner()}
          <div style={{ fontSize: 28, marginTop: 20, marginBottom: 12 }}>📋</div>
          No items yet.
          <br /><br />
          Draw on the canvas or click <strong>+ Add Item</strong> to start your take-off schedule.
        </div>
      )
    }

    return (
      <div ref={scheduleContainerRef} style={{ overflowY: 'auto', height: '100%' }}>
        {renderRecoveryBanner()}
        {/* Item count summary */}
        <div style={{ padding: '10px 14px', background: 'var(--to-alt)', borderBottom: '1px solid var(--to-border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: 'var(--to-sub)', textTransform: 'uppercase', letterSpacing: 1 }}>
            Quantities
          </span>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--to-text)' }}>
            {activeLevelId && !scheduleAllLevels
              ? `${project.items.filter(it => onScheduledLevel(it) && !wdItemEmpty(it)).length} of ${project.items.filter(it => !wdItemEmpty(it)).length} items`
              : `${project.items.filter(it => !wdItemEmpty(it)).length} item${project.items.filter(it => !wdItemEmpty(it)).length !== 1 ? 's' : ''}`}
          </span>
        </div>

        {/* With levels: the showing level's items, or every level's */}
        {activeLevelId && (
          <div style={{ padding: '6px 14px', borderBottom: '1px solid var(--to-border)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11, color: 'var(--to-muted)' }}>Show</span>
            <select style={{ ...inputStyle, height: 26, flex: 1 }} value={scheduleAllLevels ? 'all' : 'this'} onChange={e => setScheduleAllLevels(e.target.value === 'all')}>
              <option value="this">{levelName(project, activeLevelId)} only</option>
              <option value="all">All levels</option>
            </select>
          </div>
        )}

        {/* With several plans: show the items from one sheet, or all of them */}
        {(project.sheets?.length ?? 0) > 1 && (
          <div style={{ padding: '6px 14px', borderBottom: '1px solid var(--to-border)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11, color: 'var(--to-muted)' }}>Show</span>
            <select style={{ ...inputStyle, height: 26, flex: 1 }} value={scheduleSheetFilter} onChange={e => setScheduleSheetFilter(e.target.value)}>
              <option value="all">All sheets</option>
              {project.sheets!.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        )}

        {/* Phase groups */}
        {phaseGroups.map(g => (
          <div key={g.phase} data-phase={g.phase}>
            <div style={{ padding: '8px 14px', background: 'var(--to-panel)', borderBottom: '1px solid var(--to-border)',
              display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 10, height: 10, borderRadius: 2, background: PHASE_COLORS[g.phase], flexShrink: 0 }} />
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--to-text)' }}>{g.phase}</span>
              <span style={{ fontSize: 11, color: 'var(--to-muted)', background: 'var(--to-bg)', borderRadius: 10,
                padding: '1px 7px', marginLeft: 2 }}>{g.items.length}</span>
            </div>
            {g.items.map(item => (
              <div
                key={item.id}
                onClick={() => {
                  // an item drawn on another sheet: show that sheet first (keeping this item selected)
                  const itemSheet = itemSheetId(item, project)
                  if (itemSheet && itemSheet !== activeSheetId) switchSheet(itemSheet, true)
                  // ... and on another level: show that level too
                  const itemLevel = itemLevelId(item, project)
                  if (itemLevel && itemLevel !== activeLevelId) switchLevel(itemLevel, true)
                  setEditingItem(item)
                  const el = item.elementId ? project.elements.find(e => e.id === item.elementId) ?? null : null
                  setEditingElement(el)
                  if (el) setSelectedId(el.id)
                  setPanelMode('properties')
                  // A wall with a calculator opens it straight away — the panel is only its summary.
                  openAssemblyFor(item)
                }}
                style={{
                  position: 'relative', padding: '7px 14px', borderBottom: '1px solid var(--to-blt)', borderLeft: item.notEstimated ? '4px solid #94a3b8' : '4px solid transparent',
                  cursor: 'pointer', background: item.notEstimated ? 'rgba(148,163,184,0.22)' : editingItem?.id === item.id ? 'var(--to-hover)' : 'transparent',
                }}
              >
                {item.elementId && !item.plumbSummary && !item.electricsSummary && !item.wdSummary && !item.wdScopeSummary && !item.boilerSummary && (
                  <label title="Not estimated: it stays on the plan as a drawing (shaded grey) but has no calculator, is not priced and is not sent to the quote" onClick={e => e.stopPropagation()}
                    style={{ position: 'absolute', right: 10, top: 7, display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap', fontSize: 10, color: item.notEstimated ? '#475569' : 'var(--to-muted)', cursor: 'pointer', fontWeight: item.notEstimated ? 700 : 400 }}>
                    <input type="checkbox" checked={!!item.notEstimated} onChange={e => { setProject(p => ({ ...p, items: p.items.map(it => it.id === item.id ? { ...it, notEstimated: e.target.checked || undefined } : it) })); if (editingItem?.id === item.id) setEditingItem({ ...item, notEstimated: e.target.checked || undefined }); showToast(e.target.checked ? 'Not estimated: now a drawing only' : 'Estimated again') }} />
                    not estimated
                  </label>
                )}
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--to-textb)', whiteSpace: 'nowrap', paddingRight: item.elementId ? 92 : 0,
                  overflow: 'hidden', textOverflow: 'ellipsis' }}>{scheduleName(item)}{item.notEstimated && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 600, color: 'var(--to-muted)', border: '1px solid var(--to-border)', borderRadius: 8, padding: '0 6px' }}>drawing only</span>}</div>
                {renderLineAlignField(item, true)}
                <div style={{ fontSize: 11, color: 'var(--to-muted)', marginTop: 2 }}>
                  <span style={{ color: 'var(--to-text)', fontFamily: 'monospace' }}>
                    {item.qty} {item.unit}
                  </span>
                  {item.floorMakeupId
                    ? <span style={{ color: '#f39c12' }}> · {item.taskSubphaseId && item.subPhase ? item.subPhase : ((PHASE_MAKEUPS[item.phase] ?? FLOOR_MAKEUPS).find(m => m.id === item.floorMakeupId)?.name ?? FLOOR_MAKEUPS.find(m => m.id === item.floorMakeupId)?.name ?? 'Floor')}</span>
                    : item.spec ? ` · ${item.spec}` : ''}
                  {item.perimeter != null && (
                    <span style={{ color: '#6a8a6a' }}>, {fmt2(item.perimeter)}m perim</span>
                  )}
                  {item.drawingRef ? <span style={{ color: '#4a7a4a' }}> [{item.drawingRef}]</span> : ''}
                  {/* An item whose drawing is gone (deleted by an older version, or removed some other way) says so, and can be removed here */}
                  {item.elementId && !project.elements.some(e => e.id === item.elementId) && (
                    <span style={{ marginLeft: 6 }}>
                      <span style={{ color: '#f39c12' }}>⚠ its drawing is gone</span>
                      <button title="Remove this item from the schedule"
                        onClick={e => { e.stopPropagation(); setProject(p => ({ ...p, items: p.items.filter(it => it.id !== item.id) })); if (editingItem?.id === item.id) { setEditingItem(null); setEditingElement(null) } showToast('Item removed.') }}
                        style={{ marginLeft: 6, padding: '0 6px', fontSize: 10, border: '1px solid #c0392b', borderRadius: 4, background: 'transparent', color: '#e57373', cursor: 'pointer' }}>Remove</button>
                    </span>
                  )}
                  {/* A drawing on a hidden layer is still in the schedule: say why it is not on the plan */}
                  {item.elementId && project.elements.some(e => e.id === item.elementId) && hiddenPhases.has(item.phase as TakeoffPhase) && (
                    <span style={{ marginLeft: 6, color: '#6a7a8a' }}>👁 layer hidden</span>
                  )}
                  {(project.sheets?.length ?? 0) > 1 && (() => { const sid = itemSheetId(item, project); const nm = sid ? sheetName(project, sid) : ''; return nm && nm !== item.drawingRef ? <span style={{ color: '#6a7a8a' }}> · {nm}</span> : null })()}
                  {(project.levels?.length ?? 0) > 0 && (() => { const lid = itemLevelId(item, project); const nm = lid ? levelName(project, lid) : ''; return nm ? <span style={{ color: '#7a8aa8' }}> · {nm}</span> : null })()}
                </div>
              </div>
            ))}
          </div>
        ))}

        {/* Send / Export to quote */}
        <div style={{ padding: '14px', borderTop: '1px solid var(--to-border)', marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {project.quoteId ? (
            <>
              <button
                style={{ ...btnStyle, width: '100%', justifyContent: 'center', background: '#2563eb', color: '#fff', borderColor: '#1d4ed8', fontWeight: 600 }}
                title="Adds this take-off's sub-phases to the saved quote it was opened from. What is in the quote stays; you are asked what to do where it already has the same sub-phase."
                onClick={() => sendToQuote(true)}>
                📋 Send to {project.quoteRef || 'the linked quote'}
              </button>
              <button
                style={{ ...btnStyle, width: '100%', justifyContent: 'center', background: darkMode ? '#1e293b' : '#f1f5f9', fontSize: 11 }}
                onClick={() => sendToQuote(false)}>
                Send to a new quote instead
              </button>
            </>
          ) : (
            <button
              style={{ ...btnStyle, width: '100%', justifyContent: 'center', background: '#2563eb', color: '#fff', borderColor: '#1d4ed8', fontWeight: 600 }}
              onClick={() => setSendChooser(true)}>
              📋 Send to Quote…
            </button>
          )}
          <button
            style={{ ...btnStyle, width: '100%', justifyContent: 'center', background: darkMode ? '#1e293b' : '#f1f5f9', fontSize: 11 }}
            onClick={exportForQuote}>
            📤 Export JSON
          </button>
        </div>
      </div>
    )
  }

  // ── Shared styles (theme-aware) ────────────────────────────────────────────
  const inputStyle: React.CSSProperties = {
    width: '100%', background: 'var(--to-input)', border: '1px solid var(--to-input-bd)', borderRadius: 5,
    color: 'var(--to-textb)', padding: '5px 8px', fontSize: 12, boxSizing: 'border-box',
    outline: 'none',
  }
  const labelStyle: React.CSSProperties = {
    display: 'block', fontSize: 10, color: 'var(--to-muted)', letterSpacing: 1,
    textTransform: 'uppercase', marginBottom: 4,
  }
  const btnStyle: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px',
    background: 'var(--to-hover)', border: '1px solid var(--to-btn-bd)', borderRadius: 5,
    color: 'var(--to-text)', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit',
  }
  // The tool bar's groups, and an on/off button that reads clearly: lit green with white text when on, the normal button when off
  const tbGroup: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 4, padding: '3px 6px', border: '1px solid var(--to-border)', borderRadius: 8, background: 'var(--to-alt)' }
  const tbGroupLabel: React.CSSProperties = { fontSize: 9, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--to-muted)', marginRight: 3, userSelect: 'none' }
  const toggleBtn = (on: boolean): React.CSSProperties => ({ ...btnStyle, padding: '6px 9px', ...(on ? { background: '#2f6f2f', borderColor: '#7ab533', color: '#ffffff', fontWeight: 600 } : {}) })
  const dimRow: React.CSSProperties = {
    display: 'flex', justifyContent: 'space-between', color: 'var(--to-link)', fontSize: 12, marginBottom: 3,
  }

  // ── Toolbar pieces ─────────────────────────────────────────────────────────
  const shortPhase = (ph: string) => ph.replace('External Works & Landscaping', 'Ext. Works').replace('Internal Walls & Partitions', 'Internal Walls').replace('Site Setup & Demolition', 'Demolition').replace('Plastering & Boarding', 'Plastering').replace('Plumbing & Heating', 'Plumbing').replace('Drainage & Services', 'Drainage').replace('Joinery & Fixtures', 'Joinery').replace('Tiling & Finishes', 'Tiling').replace('Floors & Screeds', 'Floors').replace('Preliminaries', 'Prelims')
  /** an icon button; the name shows on hover (the to-ib class and data-tip in the style tag of the toolbar) */
  const ibStyle = (on = false, dim = false, danger = false): React.CSSProperties => ({
    width: 30, height: 30, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, lineHeight: 1, borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0,
    background: on ? 'var(--to-active)' : 'transparent', border: `1px solid ${on ? 'var(--to-active-bd)' : 'transparent'}`, color: danger ? '#e57373' : 'var(--to-text)', opacity: dim ? 0.45 : 1,
  })
  const menuBox: React.CSSProperties = { position: 'absolute', left: 0, top: '100%', marginTop: 4, zIndex: 50, background: 'var(--to-panel)', border: '1px solid var(--to-border)', borderRadius: 8, boxShadow: '0 6px 20px rgba(0,0,0,0.35)', padding: 4 }
  const menuItem: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', background: 'none', border: 'none', color: 'var(--to-text)', fontSize: 12, padding: '6px 10px', cursor: 'pointer', borderRadius: 5, fontFamily: 'inherit' }
  /** The drawing tools. pinned = sits in the row; the rest go under the ⋯ menu, so new tools can be added without crowding the row. show = the tools that apply to the phase. */
  const toolDefs: { t: DrawingTool; icon: string; label: string; pinned: boolean; show: boolean }[] = [
    { t: 'select',   icon: '↖',  label: 'Select',                  pinned: true,  show: true },
    { t: 'line',     icon: '╱',  label: 'Line',                    pinned: true,  show: true },
    { t: 'rect',     icon: '▭',  label: 'Rectangle',               pinned: true,  show: true },
    { t: 'polygon',  icon: '⬠',  label: 'Polygon',                 pinned: true,  show: true },
    { t: 'measure',  icon: '📏', label: 'Measure',                 pinned: true,  show: true },
    { t: 'room',     icon: '🏠', label: 'Rooms',                   pinned: true,  show: true },
    { t: 'guide',    icon: '┼',  label: 'Guides (lines to snap to)', pinned: true,  show: true },
    { t: 'join',     icon: '⌐',  label: 'Join Corner (or select a wall, Shift-click another and press Join)', pinned: true, show: true },
    { t: 'opening',  icon: '🪟', label: 'Place Window / Door',     pinned: true,  show: activePhase === 'Windows & Doors' },
    { t: 'opening',  icon: '⊞',  label: 'Place Structural Opening (steel beam over an opening in a wall)', pinned: true,  show: activePhase === 'Structural Frame' },
    { t: 'electric', icon: '⚡', label: 'Place Electrical Point',  pinned: true,  show: activePhase === 'Electrics' },
    { t: 'plumb',    icon: '🚿', label: 'Place Plumbing Fitting',  pinned: true,  show: activePhase === 'Plumbing & Heating' },
    { t: 'drain',    icon: '🕳', label: 'Place Chamber / Manhole / Gully', pinned: true, show: activePhase === 'Drainage & Services' },
    { t: 'kitchen',  icon: '🍳', label: 'Kitchen runs and appliances', pinned: true, show: activePhase === 'Joinery & Fixtures' },
    { t: 'symbol',   icon: '🛋', label: 'Symbols: kitchen, bathroom and furniture', pinned: true, show: true },
    { t: 'click',    icon: '💠', label: 'Click to Place Item',     pinned: false, show: true },
  ]
  // 'Close a room' sits with the wall tools: two clicks across an opening make the room, then it is back to Select
  const wallPhase = activePhase === 'External Walls' || activePhase === 'Internal Walls & Partitions'
  const closingRoom = roomDraw === 'edge' && tool === 'line'
  const CLOSE_ROOM_TIP = 'Close a room: a line across an opening or an open side (not a wall)'
  function startCloseRoom() {
    if (closingRoom) { setDrawPoints([]); setIsDrawing(false); setTyped(''); setRoomDraw(false); setTool('select'); return }
    closeRoomRef.current = true
    startRoomDraw('edge')
  }
  /** shows the Schedule / Properties panel: the side column on a computer, the pull-out panel on a tablet */
  function openSidePanel() { if (coarse) setTabPanel(true); else setPanelOpen(true) }
  function chooseTool(t: DrawingTool) {
    if (tool === 'measure' || t === 'measure' || tool === 'guide' || t === 'guide') { setDrawPoints([]); setIsDrawing(false) }
    closeRoomRef.current = false
    if (t !== 'select') { setMulti([]); setJoinPair(null) }
    // picking a tool leaves the kitchen run being drawn behind
    if (kitchenDraw) { setKitchenDraw(false); setDrawPoints([]); setIsDrawing(false) }
    // picking a tool leaves 'Close a room' behind (its line would otherwise stay a room edge)
    if (closingRoom) { setRoomDraw(false); setDrawPoints([]); setIsDrawing(false) }
    if (tool === 'room' && (t === 'rect' || t === 'polygon')) startRoomDraw(t); else if (tool === 'room' && t === 'line') startRoomDraw('edge'); else setTool(t)
    if (t === 'select') { setDrawPoints([]); setIsDrawing(false) }
    if (t === 'electric' || t === 'plumb' || t === 'drain' || t === 'kitchen') { setPanelMode('properties'); openSidePanel() }
    if (t === 'symbol') { selectSymbol(null); setPanelMode('properties'); openSidePanel(); setDrawPoints([]); setIsDrawing(false) }
    if (t === 'opening' || t === 'room') { setPanelMode('properties'); openSidePanel(); setEditingItem(null); setEditingElement(null); setSelectedId(null) }
    if (t === 'join') { setJoinFirst(null); showToast('Join Corner: click one wall near the corner, then the other') }
  }

  /** the levels and the sheets of the Levels and sheets toolbar; `up` = its menus open upwards (docked to the bottom) */
  function renderLevelsAndSheets(up: boolean) {
    const upPos: React.CSSProperties = up ? { bottom: '100%', marginBottom: 4 } : { top: '100%', marginTop: 4 }
    return (
      <>
          {/* Levels: Foundations, Ground floor, First floor, Loft... each drawing belongs to one and only the showing level is drawn on */}
          {(() => {
            const levels = project.levels ?? []
            const have = new Set(levels.map(l => l.name.trim().toLowerCase()))
            const menu = (
              <div style={{ position: 'absolute', left: 0, ...upPos, minWidth: 180, background: 'var(--to-panel)', border: '1px solid var(--to-border)', borderRadius: 8, boxShadow: '0 4px 16px rgba(0,0,0,0.35)', padding: 4, zIndex: 8 }}>
                {LEVEL_PRESETS.filter(x => !have.has(x.name.toLowerCase())).map(x => (
                  <button key={x.name} onClick={() => addLevelNamed(x.name)} style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', color: 'var(--to-text)', fontSize: 12, padding: '6px 10px', cursor: 'pointer', borderRadius: 5 }}>{x.name}</button>
                ))}
                <button onClick={addCustomLevel} style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', borderTop: '1px solid var(--to-border)', color: 'var(--to-text)', fontSize: 12, padding: '6px 10px', cursor: 'pointer' }}>Other name…</button>
              </div>
            )
            const active = levels.find(l => l.id === activeLevelId)
            return (
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0, maxWidth: '100%' }}>
                {levels.length > 0 && <span style={{ fontSize: 11, color: 'var(--to-muted)', flexShrink: 0 }}>Levels</span>}
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, overflowX: 'auto', minWidth: 0 }}>
                  {[...levels].reverse().map(l => {
                    const on = l.id === activeLevelId
                    return (
                      <div key={l.id} style={{ display: 'flex', alignItems: 'center', flexShrink: 0, borderRadius: 6, border: '1px solid ' + (on ? '#2563eb' : 'var(--to-border)'), background: on ? 'rgba(37,99,235,0.18)' : 'transparent' }}>
                        <button onClick={() => switchLevel(l.id)} onDoubleClick={() => renameLevelPrompt(l.id)} title={l.name + ' · double-click to rename'}
                          style={{ background: 'none', border: 'none', color: 'var(--to-text)', fontSize: 12, fontWeight: on ? 700 : 500, padding: '4px 8px', cursor: 'pointer', whiteSpace: 'nowrap', maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.name}</button>
                        {levels.length > 1 && <button onClick={() => deleteLevelConfirm(l.id)} title="Remove this level and everything drawn on it" style={{ background: 'none', border: 'none', color: 'var(--to-muted)', fontSize: 13, padding: '2px 6px', cursor: 'pointer' }}>×</button>}
                      </div>
                    )
                  })}
                </div>
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <button onClick={() => setLevelMenuOpen(o => !o)} title={levels.length ? 'Add a level (Foundations, First floor, Loft...)' : 'Split the building into levels: Foundations, Ground floor, First floor, Loft...'}
                    style={{ ...btnStyle, padding: '4px 10px', fontSize: 11 }}>{levels.length ? '+ Level' : '＋ Levels'}</button>
                  {levelMenuOpen && menu}
                </div>
                {levels.length > 0 && (
                  <div style={{ position: 'relative', flexShrink: 0 }}>
                    <button onClick={() => (copyOpen ? setCopyOpen(false) : openCopyLevel())} title="Copy what is drawn on this level onto another (ground floor onto first floor), then take out the walls and foundations that are different"
                      style={{ ...btnStyle, padding: '4px 10px', fontSize: 11 }}>⧉ Copy level</button>
                    {copyOpen && (() => {
                      const phases = Array.from(new Set(elementsOnActiveSheet(project).map(e => e.phase)))
                      return (
                        <div style={{ position: 'absolute', left: 0, ...upPos, width: 270, background: 'var(--to-panel)', border: '1px solid var(--to-border)', borderRadius: 8, boxShadow: '0 4px 16px rgba(0,0,0,0.35)', padding: 10, zIndex: 8, color: 'var(--to-text)', fontSize: 12 }}>
                          <div style={{ fontWeight: 700, marginBottom: 6 }}>Copy "{active?.name}" onto</div>
                          <select value={copyTo} onChange={e => setCopyTo(e.target.value)} style={{ width: '100%', fontSize: 12, padding: '4px', marginBottom: 8 }}>
                            {levels.filter(l => l.id !== activeLevelId).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                            <option value="__new">＋ A new level…</option>
                          </select>
                          <div style={{ color: 'var(--to-muted)', fontSize: 11, marginBottom: 4 }}>Copy these (they land exactly on top; what is already there stays):</div>
                          <div style={{ maxHeight: 150, overflowY: 'auto', marginBottom: 8 }}>
                            {phases.map(ph => (
                              <label key={ph} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '2px 0', cursor: 'pointer' }}>
                                <input type="checkbox" style={{ width: 'auto' }} checked={copyPhases.has(ph)}
                                  onChange={e => setCopyPhases(s => { const n = new Set(s); if (e.target.checked) n.add(ph); else n.delete(ph); return n })} />
                                {ph}
                              </label>
                            ))}
                          </div>
                          <div style={{ color: 'var(--to-muted)', fontSize: 11, marginBottom: 8 }}>Doors and windows on the copied walls come too. Room names and electrical points do not.</div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button onClick={copyLevelNow} style={{ ...btnStyle, flex: 1, justifyContent: 'center', background: '#2563eb', borderColor: '#1d4ed8', color: '#fff', fontWeight: 700 }}>Copy</button>
                            <button onClick={() => setCopyOpen(false)} style={{ ...btnStyle, justifyContent: 'center' }}>Cancel</button>
                          </div>
                        </div>
                      )
                    })()}
                  </div>
                )}
                {levels.length > 0 && levelBelow(project) && (
                  <button onClick={alignWallsToLevelBelow} title="Line this level's OUTSIDE walls up with the outside walls of the level below (each corner goes to the corner underneath). Inside walls are left alone. Ctrl+Z undoes it."
                    style={{ ...btnStyle, padding: '4px 10px', fontSize: 11, flexShrink: 0 }}>⇊ Align walls</button>
                )}
                {levels.length > 0 && (
                  <>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--to-text)', cursor: 'pointer', flexShrink: 0 }} title="Show the neighbouring level faintly, to draw over: the level below, or for the lowest level the one above (the walls the foundations sit under)">
                      <input type="checkbox" checked={viewGhost} onChange={e => setViewGhost(e.target.checked)} style={{ width: 'auto' }} /> {ghostLevel(project)?.side === 'above' ? 'Level above' : 'Level below'}
                    </label>
                    {active && (
                      <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--to-text)', flexShrink: 0 }} title="The wall height (m) a new wall drawn on this level starts with. Leave blank for the usual height for the kind of wall.">
                        Walls
                        <input type="number" min={0} step={0.1} placeholder="usual" value={active.heightMm ? +(active.heightMm / 1000).toFixed(3) : ''}
                          onChange={e => { const v = parseFloat(e.target.value); setProject(p => setLevelHeight(p, active.id, v > 0 ? Math.round(v * 1000) : undefined)) }}
                          style={{ width: 54, fontSize: 11, padding: '2px 4px' }} />
                        m
                      </label>
                    )}
                  </>
                )}
              </div>
            )
          })()}

          {/* Sheets: each plan has its own picture, its own scale and its own drawings */}
          {(project.sheets?.length ?? 0) > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0, maxWidth: '100%', overflowX: 'auto', marginLeft: 10, paddingLeft: 10, borderLeft: '1px solid var(--to-border)' }}>
              <span style={{ fontSize: 11, color: 'var(--to-muted)', flexShrink: 0 }}>Sheets</span>
              {project.sheets!.map(s => {
                const on = s.id === activeSheetId
                return (
                  <div key={s.id} style={{ display: 'flex', alignItems: 'center', flexShrink: 0, borderRadius: 6, border: '1px solid ' + (on ? '#7ab533' : 'var(--to-border)'), background: on ? 'rgba(122,181,51,0.18)' : 'transparent' }}>
                    <button
                      onClick={() => switchSheet(s.id)}
                      onDoubleClick={() => renameSheetPrompt(s.id)}
                      title={s.name + ' · scale ' + (s.calibration.label ?? 'custom') + (s.scaleSet ? '' : ' (not set yet)') + ' · double-click to rename'}
                      style={{ background: 'none', border: 'none', color: 'var(--to-text)', fontSize: 12, fontWeight: on ? 700 : 500, padding: '4px 8px', cursor: 'pointer', whiteSpace: 'nowrap', maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {s.name}{!s.scaleSet && <span style={{ color: '#f39c12' }}> ⚠</span>}
                    </button>
                    {pictureSync[s.id] === 'saving' && <span title="Saving this plan to your account…" style={{ fontSize: 10, color: 'var(--to-muted)' }}>☁…</span>}
                    {pictureSync[s.id] === 'saved' && <span title="This plan is saved in your account, so it opens on any computer" style={{ fontSize: 10, color: '#7ab533' }}>☁✓</span>}
                    {(pictureSync[s.id] === 'failed' || pictureSync[s.id] === 'too-big') && (
                      <button onClick={() => retryPictureToAccount(s.id)} title={pictureSync[s.id] === 'too-big' ? 'This plan is too big to save to your account: it is on this computer only' : 'This plan is NOT saved in your account yet (kept on this computer). Press to try again'}
                        style={{ background: 'none', border: 'none', color: '#f39c12', fontSize: 11, padding: '0 2px', cursor: 'pointer' }}>☁⚠</button>
                    )}
                    {on && <span style={{ fontSize: 10, color: 'var(--to-muted)' }}>{s.calibration.label ?? 'custom'}</span>}
                    <button onClick={() => deleteSheetConfirm(s.id)} title="Remove this sheet and everything drawn on it"
                      style={{ background: 'none', border: 'none', color: 'var(--to-muted)', fontSize: 13, padding: '2px 6px', cursor: 'pointer' }}>×</button>
                  </div>
                )
              })}
              <button onClick={() => setPlanChooserOpen(true)} disabled={pdfLoading} title="Add another plan as a new sheet"
                style={{ ...btnStyle, padding: '4px 10px', fontSize: 11, flexShrink: 0 }}>+ Plan</button>
            </div>
          )}
      </>
    )
  }

  // ── Toolbars: each is a named strip that can be docked to any edge, renamed, shown with text, reordered or hidden (lib/takeoff-toolbars.ts) ──────────
  const toolbarOf = (id: TbId): TbPref => toolbars.find(t => t.id === id) ?? DEFAULT_TOOLBARS.find(t => t.id === id)!
  /** where a drop-down menu opens, from the edge its toolbar is docked to */
  const menuAt = (dock: TbDock): React.CSSProperties =>
    dock === 'bottom' ? { ...menuBox, top: 'auto', bottom: '100%', marginTop: 0, marginBottom: 4 }
    : dock === 'left' ? { ...menuBox, top: 0, marginTop: 0, left: '100%', marginLeft: 4 }
    : dock === 'right' ? { ...menuBox, top: 0, marginTop: 0, left: 'auto', right: '100%', marginRight: 4 }
    : menuBox
  /** the hover name appears on the side that has room */
  const ibCls = (dock: TbDock) => 'to-ib' + (dock === 'left' ? ' tip-sr' : dock === 'right' ? ' tip-sl' : dock === 'bottom' ? ' tip-up' : '')
  const TB_DIV = (vertical: boolean, k: string) => <div key={k} style={vertical ? { height: 1, width: 22, background: 'var(--to-border)', margin: '3px 0' } : { width: 1, height: 22, background: 'var(--to-border)', margin: '0 3px' }} />
  /** an icon button with the toolbar's own look: icon only, or icon and text when the toolbar shows text */
  const ibx = (tb: TbPref, text: string, on = false, dim = false, danger = false): React.CSSProperties =>
    (tb.labels && !isSideDock(tb.dock) && text) ? { ...ibStyle(on, dim, danger), width: 'auto', padding: '0 8px', gap: 5 } : ibStyle(on, dim, danger)
  const lab = (tb: TbPref, text: string) => (tb.labels && !isSideDock(tb.dock) ? <span style={{ fontSize: 11, whiteSpace: 'nowrap' }}>{text}</span> : null)
  const GRID_STEPS = [0.1, 0.25, 0.5, 1]
  const gridStepText = (v: number) => (v < 1 ? Math.round(v * 1000) + 'mm' : v + 'm')

  function renderToolbarBody(tb: TbPref) {
    const dock = tb.dock
    const vertical = isSideDock(dock)
    const cls = ibCls(dock)
    switch (tb.id) {
      case 'job':
        return (
          <>
            {project.quoteId && (
              <span title={'Linked to ' + (project.quoteRef || 'a saved quote') + ': Send to Quote adds this take-off to it. Press the x to unlink.'}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: '#0369a1', background: '#e0f2fe', border: '1px solid #7dd3fc', borderRadius: 10, padding: '2px 4px 2px 8px', whiteSpace: 'nowrap' }}>
                Quote {project.quoteRef || ''}
                <button type="button" aria-label="Unlink the quote" onClick={() => setProject(p => ({ ...p, quoteId: undefined, quoteRef: undefined }))}
                  style={{ background: 'none', border: 'none', color: '#0369a1', cursor: 'pointer', fontSize: 12, lineHeight: 1, padding: '0 3px' }}>×</button>
              </span>
            )}
            {editingName ? (
              <input
                autoFocus
                style={{ ...inputStyle, width: 180, height: 28, fontSize: 13, fontWeight: 700 }}
                value={project.name}
                onChange={e => setProject(p => ({ ...p, name: e.target.value }))}
                onBlur={() => setEditingName(false)}
                onKeyDown={e => e.key === 'Enter' && setEditingName(false)}
              />
            ) : (
              <div
                onClick={() => setEditingName(true)}
                style={{ fontWeight: 700, fontSize: 14, color: 'var(--to-text)', cursor: 'text', minWidth: 100, padding: '3px 6px', borderRadius: 4, border: '1px solid transparent' }}
                title="Click to edit project name"
              >
                📐 {project.name || <span style={{ color: 'var(--to-muted)', fontWeight: 500 }}>Name this take-off…</span>}
              </div>
            )}
            <button style={btnStyle} onClick={openTakeoffList} title="Your saved take-offs: open one to carry on, or start a new one">📁 My Take-offs</button>
            <button style={{ ...btnStyle, background: '#c0392b33', borderColor: '#c0392b', color: '#e57373', whiteSpace: 'nowrap' }}
              onClick={handleClose} title="Save this take-off under its name in My Take-offs and clear the screen for a fresh one">✕ Close</button>
            {TB_DIV(false, 'd1')}
            <input
              style={{ ...inputStyle, width: 170, height: 28, fontSize: 12 }}
              placeholder="Address / project ref"
              value={project.address}
              onChange={e => setProject(p => ({ ...p, address: e.target.value }))}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 2px' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--to-text)', whiteSpace: 'nowrap', maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis' }}
                title={[project.client?.name, project.siteAddress ?? project.client?.address, project.projectName].filter(Boolean).join(' · ')}>
                {project.client?.name ?? 'No client assigned'}
              </span>
              <button style={{ ...btnStyle, fontSize: 11, padding: '4px 8px', whiteSpace: 'nowrap' }} onClick={() => setShowClientModal(true)} title="Edit client and project details">Edit Client</button>
            </div>
            <div style={{ flex: 1 }} />
            <input type="file" accept="image/*,application/pdf,.pdf" ref={fileInputRef} style={{ display: 'none' }} onChange={handleImageLoad} />
            <button style={btnStyle} onClick={() => setPlanChooserOpen(true)} disabled={pdfLoading} title="Add a plan from this computer or from a customer's files">
              {pdfLoading ? '⏳ Loading…' : (project.sheets?.length ? '🖼 Add Plan' : '🖼 Load Plan')}
            </button>
            <select
              style={{ ...inputStyle, width: 112, height: 28 }}
              value={canvasImgSize ? (project.calibration.label ?? '') : ''}
              onChange={e => {
                if (e.target.value === 'custom') { if (!canvasImgSize) { openBlankSheetSetup(); return } setShowCalib(true); return }
                { const d = denomFromLabel(e.target.value); if (d) applyScaleDenom(d) }
              }}
              title="Scale the plan was printed at. The paper size is used to work out real distances: check it with the paper button next to this, or use Calibrate with a known length."
            >
              {!canvasImgSize && <option value="" disabled>Scale…</option>}
              {SCALE_DENOMS.map(d => <option key={d} value={scaleLabel(d)}>{scaleLabel(d)}</option>)}
              {project.calibration.label && !SCALE_DENOMS.some(d => scaleLabel(d) === project.calibration.label) && (
                <option value={project.calibration.label}>{project.calibration.label}</option>
              )}
              <option value="custom">Custom…</option>
            </select>
            <button style={{ ...btnStyle, padding: '4px 8px', fontSize: 11 }}
              onClick={() => { if (!canvasImgSize) { openBlankSheetSetup(); return } setPendingDenom(null); setShowPaperModal(true) }}
              title={canvasImgSize ? 'The paper size this plan is printed on. The scale presets need it to measure correctly.' : 'No plan loaded: choose a paper size and scale for a blank sheet'}>
              📄 {paperInfoForActiveSheet()?.paper || 'Paper?'}
            </button>
            <button style={{ ...btnStyle, padding: '4px 8px', fontSize: 11 }} onClick={() => setShowCalib(true)} title="Calibrate the scale from a length you know on the drawing">Calibrate</button>
            {TB_DIV(false, 'd2')}
            <input type="file" accept=".json" ref={importJsonRef} style={{ display: 'none' }} onChange={handleImportJson} />
            <div data-menu style={{ position: 'relative' }}>
              <button style={btnStyle} onClick={() => setOpenMenu(m => (m === 'file' ? null : 'file'))} title="Open a backup, or download this take-off">File ▾</button>
              {openMenu === 'file' && (
                <div style={{ ...menuAt(dock), left: 'auto', right: 0, width: 250 }}>
                  <button style={menuItem} onClick={() => { setOpenMenu(null); importJsonRef.current?.click() }}>📂 Open a backup file (JSON)</button>
                  <button style={menuItem} onClick={() => { setOpenMenu(null); exportJSON(project) }}>💾 Download a backup (JSON)</button>
                  <button style={menuItem} onClick={() => { setOpenMenu(null); exportCSV(project) }}>📊 Download the schedule (CSV)</button>
                  <button style={menuItem} onClick={() => { setOpenMenu(null); setPrintOpen(true) }} title="A plan printout with a key and a description of the works (no prices): download it, keep it with the take-off or attach it to a quote">🖨 Print the drawing (PDF)…</button>
                </div>
              )}
            </div>
            <button className={cls} data-tip={darkMode ? 'Switch to the light theme' : 'Switch to the dark theme'} aria-label="Switch theme" onClick={toggleTheme}
              style={{ ...ibStyle(false), color: 'var(--to-accent)' }}>{darkMode ? '☀' : '◑'}</button>
          </>
        )

      case 'phase':
        return (
          <div data-menu style={{ position: 'relative' }}>
            {vertical ? (
              <button className={cls} data-tip={'Phase: ' + activePhase} aria-label="Choose the phase" onClick={() => setOpenMenu(m => (m === 'phase' ? null : 'phase'))} style={ibStyle(openMenu === 'phase')}>
                <span style={{ width: 14, height: 14, borderRadius: 3, background: PHASE_COLORS[activePhase] }} />
              </button>
            ) : (
              <button style={{ ...btnStyle, height: 30, minWidth: tb.labels ? 150 : 0, gap: 7, justifyContent: 'space-between' }} onClick={() => setOpenMenu(m => (m === 'phase' ? null : 'phase'))} title={'The phase you are drawing in: ' + activePhase + '. Pick another from the list'}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: PHASE_COLORS[activePhase], flexShrink: 0 }} />
                  {tb.labels && <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 150 }}>{shortPhase(activePhase)}</span>}
                </span>
                <span style={{ fontSize: 10 }}>▾</span>
              </button>
            )}
            {openMenu === 'phase' && (
              <div style={{ ...menuAt(dock), width: 250, maxHeight: 'min(80vh, 560px)', overflowY: 'auto' }}>
                {livePhaseNames.map(ph => (
                  <button key={ph} style={{ ...menuItem, background: activePhase === ph ? 'var(--to-hover)' : 'none', fontWeight: activePhase === ph ? 700 : 400 }}
                    onClick={() => { selectPhase(ph); setOpenMenu(null) }}>
                    <span style={{ width: 10, height: 10, borderRadius: 2, background: PHASE_COLORS[ph], flexShrink: 0 }} />
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ph}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )

      case 'tools':
        return (
          <>
            {toolDefs.filter(d => d.show && d.pinned).map(d => (
              <button key={d.t} className={cls} data-tip={d.label} aria-label={d.label} aria-pressed={tool === d.t && !closingRoom} onClick={() => chooseTool(d.t)} style={ibx(tb, d.label, tool === d.t && !closingRoom)}>{d.icon}{lab(tb, d.label)}</button>
            ))}
            {wallPhase && <button data-testid="close-room" className={cls} data-tip={CLOSE_ROOM_TIP} aria-label="Close a room" aria-pressed={closingRoom} onClick={startCloseRoom} style={ibx(tb, 'Close a room', closingRoom)}>┆{lab(tb, 'Close a room')}</button>}
            {toolDefs.some(d => d.show && !d.pinned) && (
              <div data-menu style={{ position: 'relative' }}>
                <button className={cls} data-tip="More tools" aria-label="More tools" onClick={() => setOpenMenu(m => (m === 'more' ? null : 'more'))} style={ibStyle(openMenu === 'more' || toolDefs.some(d => d.show && !d.pinned && tool === d.t))}>⋯</button>
                {openMenu === 'more' && (
                  <div style={{ ...menuAt(dock), width: 220 }}>
                    {toolDefs.filter(d => d.show && !d.pinned).map(d => (
                      <button key={d.t} style={{ ...menuItem, background: tool === d.t ? 'var(--to-hover)' : 'none' }} onClick={() => { setOpenMenu(null); chooseTool(d.t) }}>
                        <span style={{ width: 18, textAlign: 'center' }}>{d.icon}</span>{d.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {TB_DIV(vertical, 'd1')}
            <button className={cls} data-tip="Add item: a take-off line you type in by hand" aria-label="Add item" onClick={addManualItem} style={ibx(tb, 'Add item')}>＋{lab(tb, 'Add item')}</button>
            <button className={cls} data-tip="Reset mode: back to Select (keeps the phase)" aria-label="Reset mode" onClick={resetDrawMode} style={ibx(tb, 'Reset mode', false, tool === 'select' && !isDrawing)}>↩{lab(tb, 'Reset mode')}</button>
            {isDrawing && (
              <button className={cls} data-tip="Cancel the drawing you are making" aria-label="Cancel drawing" onClick={() => { setDrawPoints([]); setIsDrawing(false) }} style={ibx(tb, 'Cancel', false, false, true)}>✕{lab(tb, 'Cancel')}</button>
            )}
            {(activePhase === 'External Walls' || activePhase === 'Internal Walls & Partitions') && (
              <button className={cls} data-tip={splitWalls ? 'Each side of a wall is its own wall: on' : 'Each side of a wall is its own wall: off'} aria-label="Each side of a wall is its own wall" aria-pressed={splitWalls} onClick={() => setSplitWalls(v => !v)} style={ibx(tb, 'Own wall per side', splitWalls)}>▥{lab(tb, 'Own wall per side')}</button>
            )}
          </>
        )

      case 'aids':
        return (
          <>
            <button className={cls} data-tip="Wall view: see a wall straight on, with its doors, windows and symbols" aria-label="Wall view" onClick={() => openWallView()} style={ibx(tb, 'Wall view', !!wallView)}>▥{lab(tb, 'Wall view')}</button>
            <button className={cls} data-tip="3D view: stand in a room and look round it, then save the picture" aria-label="3D view" onClick={() => openRoom3d()} style={ibx(tb, '3D view', !!room3d)}>◳{lab(tb, '3D view')}</button>
            <div data-menu style={{ position: 'relative' }}>
              <button className={cls} data-tip="Select several: everything, all walls, joined walls (Shift-click or Shift-drag a box on the plan)" aria-label="Select several" onClick={() => setOpenMenu(m => (m === 'select' ? null : 'select'))} style={ibStyle(openMenu === 'select' || multi.length > 0)}>⬚</button>
              {openMenu === 'select' && (() => {
                const go = (fn: () => void) => () => { setOpenMenu(null); fn() }
                const opt: React.CSSProperties = { display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', color: 'var(--to-text)', fontSize: 12, padding: '7px 10px', cursor: 'pointer', borderRadius: 5 }
                const picked = multi[0] ?? singleKey()[0]
                return (
                  <div style={{ ...menuAt(dock), width: 260, padding: 5 }}>
                    <button type="button" style={opt} onClick={go(() => selectBy(() => true, 'There is nothing on this plan to select'))}>Everything on this plan (Ctrl+A)</button>
                    <button type="button" style={opt} onClick={go(() => selectBy(t => t.kind === 'el' && isWallPhaseName(t.phase), 'There are no walls here'))}>All walls</button>
                    <button type="button" style={opt} onClick={go(() => selectBy(t => t.phase === activePhase, 'There is nothing from ' + activePhase + ' here'))}>Everything in {activePhase}</button>
                    <button type="button" style={{ ...opt, opacity: picked ? 1 : 0.45 }} disabled={!picked} onClick={go(() => { const type = selectables().find(t => t.key === picked)?.type; selectBy(t => t.type === type, 'Pick something first') })}>All of the same type as the picked one</button>
                    <button type="button" style={{ ...opt, opacity: picked?.startsWith('el:') ? 1 : 0.45 }} disabled={!picked?.startsWith('el:')} onClick={go(() => selectJoined(picked!.slice(3)))}>Walls joined to the picked wall (Shift+double-click)</button>
                    <div style={{ borderTop: '1px solid var(--to-border)', margin: '4px 0' }} />
                    <button type="button" style={{ ...opt, opacity: multi.length ? 1 : 0.45 }} disabled={!multi.length} onClick={go(() => { setMulti([]); setJoinPair(null) })}>Clear the selection (Esc)</button>
                    <div style={{ fontSize: 10.5, color: 'var(--to-muted)', padding: '4px 10px', lineHeight: 1.4 }}>On the plan: Shift-click adds or removes one; Shift-drag draws a box round several.</div>
                  </div>
                )
              })()}
            </div>
            <button className={cls} data-tip="Undo (Ctrl+Z). While you are drawing it takes back the last point" aria-label="Undo" onClick={undoDrawing}
              style={ibx(tb, 'Undo', false, !((historyRef.current?.undo.length ?? 0) > 0 || (isDrawing && drawPoints.length > 0)))}>↶{lab(tb, 'Undo')}</button>
            <button className={cls} data-tip="Redo (Ctrl+Y)" aria-label="Redo" onClick={redoDrawing} style={ibx(tb, 'Redo', false, !((historyRef.current?.redo.length ?? 0) > 0))}>↷{lab(tb, 'Redo')}</button>
            {TB_DIV(vertical, 'd1')}
            <button className={cls} data-tip={snapOn ? 'Snap is on: to corners, ends and mid-points' : 'Snap is off'} aria-label="Snap" aria-pressed={snapOn} onClick={() => setSnapOn(v => !v)} style={ibx(tb, 'Snap', snapOn)}>🧲{lab(tb, 'Snap')}</button>
            <button className={cls} data-tip={orthoOn ? 'Ortho is on: straight lines (hold Shift for one line)' : 'Ortho: keep lines horizontal or vertical (hold Shift for one line)'} aria-label="Ortho" aria-pressed={orthoOn} onClick={() => setOrthoOn(v => !v)} style={ibx(tb, 'Ortho', orthoOn)}>⊾{lab(tb, 'Ortho')}</button>
            <button className={cls} data-tip={showGrid ? 'Grid is on' : 'Show the grid'} aria-label="Grid" aria-pressed={showGrid} onClick={() => setShowGrid(v => !v)} style={ibx(tb, 'Grid', showGrid)}>⊞{lab(tb, 'Grid')}</button>
            <button className={cls} data-tip={gridSnap ? 'Snap to grid is on' : 'Snap each point to the nearest grid crossing'} aria-label="Snap to grid" aria-pressed={gridSnap} onClick={() => { setGridSnap(v => !v); if (!gridSnap) setShowGrid(true) }} style={ibx(tb, 'Snap to grid', gridSnap)}>▦{lab(tb, 'Snap to grid')}</button>
            {vertical ? (
              <button className={cls} data-tip={'Grid size: ' + gridStepText(gridStep) + ' (click for the next)'} aria-label="Grid size" onClick={() => setGridStep(GRID_STEPS[(Math.max(0, GRID_STEPS.indexOf(gridStep)) + 1) % GRID_STEPS.length])} style={{ ...ibStyle(false), fontSize: 9 }}>{gridStepText(gridStep)}</button>
            ) : (
              <select value={gridStep} onChange={e => setGridStep(+e.target.value)} title="How far apart the grid lines are" style={{ background: 'var(--to-alt)', color: 'var(--to-text)', border: '1px solid var(--to-border)', borderRadius: 5, fontSize: 11, padding: '4px 4px', fontFamily: 'inherit', height: 28, width: 82, flexShrink: 0 }}>
                <option value={0.1}>100 mm</option><option value={0.25}>250 mm</option><option value={0.5}>500 mm</option><option value={1}>1 m</option>
              </select>
            )}
            {TB_DIV(vertical, 'd2')}
            <button className={cls} data-tip="Copy the selected drawing and its item (Ctrl+D)" aria-label="Copy" onClick={duplicateSelected} style={ibx(tb, 'Copy', false, !selectedId)}>⧉{lab(tb, 'Copy')}</button>
            <button className={cls} data-tip="Rotate the selected drawing (R turns it a quarter turn)" aria-label="Rotate" onClick={() => rotateSelected(null)} style={ibx(tb, 'Rotate', false, !selectedId)}>⟳{lab(tb, 'Rotate')}</button>
            <button className={cls} data-tip="Flip the selected outside wall to the other side of its line (F)" aria-label="Flip wall" onClick={flipSelectedWall} style={ibx(tb, 'Flip wall', false, !selectedId)}>⇄{lab(tb, 'Flip wall')}</button>
          </>
        )

      case 'zoom':
        return (
          <>
            <button className={cls} data-tip="Zoom out" aria-label="Zoom out" style={ibStyle(false)} onClick={() => {
              const rect = svgRef.current!.getBoundingClientRect()
              const cx = rect.width / 2, cy = rect.height / 2
              const nz = Math.max(zoom / 1.25, 0.05)
              setPanOffset({ x: cx - (cx - panOffset.x) * (nz / zoom), y: cy - (cy - panOffset.y) * (nz / zoom) })
              setZoom(nz)
            }}>−</button>
            <span style={{ fontSize: vertical ? 9 : 11, color: 'var(--to-text)', minWidth: vertical ? 0 : 38, textAlign: 'center', fontFamily: 'monospace' }}>{Math.round(zoom * 100)}%</span>
            <button className={cls} data-tip="Zoom in (scroll wheel)" aria-label="Zoom in" style={ibStyle(false)} onClick={() => {
              const rect = svgRef.current!.getBoundingClientRect()
              const cx = rect.width / 2, cy = rect.height / 2
              const nz = Math.min(zoom * 1.25, 20)
              setPanOffset({ x: cx - (cx - panOffset.x) * (nz / zoom), y: cy - (cy - panOffset.y) * (nz / zoom) })
              setZoom(nz)
            }}>+</button>
            <button className={cls} data-tip="Fit the plan to the screen" aria-label="Fit to screen" onClick={() => fitToScreen()} style={ibStyle(false)}>⊡</button>
            <button className={cls} data-tip="Reset zoom and pan only: drawings are kept" aria-label="Reset view" onClick={resetView} style={{ ...ibStyle(false), color: '#7ab533' }}>⟲</button>
          </>
        )

      case 'view':
        return (
          <>
            <div data-menu style={{ position: 'relative' }}>
              {vertical
                ? <button className={cls} data-tip="View: halo, names, rooms, fade" aria-label="View" onClick={() => setOpenMenu(m => (m === 'view' ? null : 'view'))} style={ibStyle(openMenu === 'view')}>👁</button>
                : <button style={{ ...btnStyle, padding: '4px 10px', fontSize: 11 }} onClick={() => setOpenMenu(m => (m === 'view' ? null : 'view'))} title="How your drawings show on the plan (kept on this computer)">{tb.labels ? 'View ▾' : '👁 ▾'}</button>}
              {openMenu === 'view' && (
                <div style={{ ...menuAt(dock), width: 250, padding: 10, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12, color: 'var(--to-text)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }} title="A white outline under each drawing so its colour stands out on a busy plan">
                    <input type="checkbox" checked={viewHalo} onChange={e => setViewHalo(e.target.checked)} style={{ width: 'auto' }} /> Halo
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }} title="A name tag on each drawing. Drag a tag in Select mode to move it out of the way">
                    <input type="checkbox" checked={viewTags} onChange={e => setViewTags(e.target.checked)} style={{ width: 'auto' }} /> Names
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }} title="Shade the rooms the walls make, with their name and floor area">
                    <input type="checkbox" checked={viewRooms} onChange={e => setViewRooms(e.target.checked)} style={{ width: 'auto' }} /> Rooms
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }} title="The kitchen, bathroom and furniture symbols placed on the plan">
                    <input type="checkbox" checked={viewSymbols} onChange={e => setViewSymbols(e.target.checked)} style={{ width: 'auto' }} /> Symbols
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }} title="When the walls close a new room, a small card asks what it is called">
                    <input type="checkbox" checked={askNames} onChange={e => setAskNames(e.target.checked)} style={{ width: 'auto' }} /> Ask me to name new rooms
                  </label>
                  <div style={{ borderTop: '1px solid var(--to-border)', paddingTop: 8, fontSize: 11, color: 'var(--to-muted)' }}>Measurements on the plan</div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }} title="The unit the measurements are written in">
                    Show in
                    <select value={viewDimUnit} onChange={e => setViewDimUnit(e.target.value as 'mm' | 'cm' | 'm')} style={{ flex: 1, height: 26, fontSize: 12 }}>
                      <option value="mm">Millimetres (mm)</option><option value="cm">Centimetres (cm)</option><option value="m">Metres (m)</option>
                    </select>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }} title="The length of the outside face of each outside wall, written just outside the building">
                    <input type="checkbox" checked={viewDimOut} onChange={e => setViewDimOut(e.target.checked)} style={{ width: 'auto' }} /> Outside wall lengths
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }} title="The length of each side of each room, between the wall faces, written inside the room">
                    <input type="checkbox" checked={viewDimIn} onChange={e => setViewDimIn(e.target.checked)} style={{ width: 'auto' }} /> Inside lengths (room sides)
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }} title="The length and width of each room, between the wall faces, under its name and area">
                    <input type="checkbox" checked={viewRoomSize} onChange={e => setViewRoomSize(e.target.checked)} style={{ width: 'auto' }} /> Room sizes (length × width)
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }} title="Wash out the plan picture so your drawings stand out">
                    Fade plan
                    <input type="range" min={0} max={75} step={5} value={viewFade} onChange={e => setViewFade(+e.target.value)} style={{ flex: 1 }} />
                    <span style={{ minWidth: 30, fontFamily: 'monospace' }}>{viewFade}%</span>
                  </label>
                </div>
              )}
            </div>
            <div data-menu style={{ position: 'relative' }}>
              {vertical
                ? <button className={cls} data-tip="Clear drawings, or reset the take-off" aria-label="Clear" onClick={() => setOpenMenu(m => (m === 'clear' ? null : 'clear'))} style={{ ...ibStyle(openMenu === 'clear'), color: '#e57373' }}>🗑</button>
                : <button style={{ ...btnStyle, padding: '4px 10px', fontSize: 11, color: '#e57373', borderColor: 'rgba(192,57,43,0.5)' }} onClick={() => setOpenMenu(m => (m === 'clear' ? null : 'clear'))} title="Clear drawings, or reset the whole take-off">{tb.labels ? 'Clear ▾' : '🗑 ▾'}</button>}
              {openMenu === 'clear' && (
                <div style={{ ...menuAt(dock), width: 260 }}>
                  <button style={{ ...menuItem, color: '#f39c12', opacity: resetInProgress ? 0.5 : 1 }} disabled={resetInProgress}
                    onClick={() => { setOpenMenu(null); setShowClearModal(true) }}>🗑 Drawings: remove them, keep phases, tasks and pricing</button>
                  <button style={{ ...menuItem, color: '#e74c3c', opacity: resetInProgress ? 0.5 : 1 }} disabled={resetInProgress}
                    onClick={() => { setOpenMenu(null); setShowResetModal(true) }}>↺ Reset: wipe everything, back to a blank take-off</button>
                </div>
              )}
            </div>
          </>
        )

      case 'levels':
        return renderLevelsAndSheets(dock !== 'top')
    }
  }

  /** a toolbar: its name (click or right-click for the options) and its controls, laid out along the edge it is docked to */
  function renderToolbarFrame(tb: TbPref) {
    const vertical = isSideDock(tb.dock)
    const wide = tb.id === 'job' || tb.id === 'levels'
    return (
      <div key={tb.id} data-tb={tb.id}
        onContextMenu={e => { if (e.target === e.currentTarget || (e.target as Element).closest('.to-tbname')) { e.preventDefault(); e.stopPropagation(); setTbMenu({ id: tb.id, x: e.clientX, y: e.clientY }) } }}
        style={{ display: 'flex', flexDirection: vertical ? 'column' : 'row', alignItems: 'center', flexWrap: vertical ? 'nowrap' : 'wrap', gap: 3, padding: vertical ? '4px 3px' : '2px 6px', background: 'var(--to-alt)', border: '1px solid var(--to-border)', borderRadius: 8, minWidth: 0, flex: wide ? '1 1 100%' : undefined }}>
        <div className="to-tbname" onClick={e => setTbMenu({ id: tb.id, x: e.clientX, y: e.clientY })} title={tb.name + ' toolbar: click or right-click for options (rename, move to another edge, hide)'}
          style={{ fontSize: 10, color: 'var(--to-muted)', cursor: 'context-menu', userSelect: 'none', whiteSpace: 'nowrap', padding: vertical ? '2px 0 4px' : '0 7px 0 0', borderRight: vertical ? 'none' : '1px solid var(--to-border)', borderBottom: vertical ? '1px solid var(--to-border)' : 'none', marginRight: vertical ? 0 : 2 }}>
          {vertical ? '⋮⋮' : '⋮⋮ ' + tb.name}
        </div>
        {renderToolbarBody(tb)}
      </div>
    )
  }

  /** every visible toolbar docked to an edge */
  const tbZone = (dock: TbDock) => toolbarsOn(toolbars, dock).filter(t => !(t.id === 'levels' && dock === 'bottom')).map(renderToolbarFrame)
  const openTbMenuHere = (e: React.MouseEvent) => { if (e.target === e.currentTarget) { e.preventDefault(); setTbMenu({ id: null, x: e.clientX, y: e.clientY }) } }

  /** the right-click menu of a toolbar (or, on empty toolbar space, just the list of toolbars to show) */
  function renderTbMenu() {
    if (!tbMenu) return null
    const tb = tbMenu.id ? toolbars.find(t => t.id === tbMenu.id) : undefined
    const item: React.CSSProperties = { ...menuItem, fontSize: 12 }
    const sep = <div style={{ height: 1, background: 'var(--to-border)', margin: '4px 0' }} />
    const left = Math.max(4, Math.min(tbMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 236))
    const top = Math.max(4, Math.min(tbMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 440))
    return (
      <div data-tbmenu style={{ position: 'fixed', left, top, width: 230, zIndex: 80, background: 'var(--to-panel)', border: '1px solid var(--to-border)', borderRadius: 10, boxShadow: '0 8px 28px rgba(0,0,0,0.4)', padding: 5, color: 'var(--to-text)' }}>
        {tb && (
          <>
            <div style={{ fontSize: 11, color: 'var(--to-muted)', padding: '4px 10px' }}>{tb.name}</div>
            <button style={item} onClick={() => { const n = window.prompt('Name this toolbar', tb.name); setTbMenu(null); if (n !== null && n.trim()) setToolbars(l => renameToolbar(l, tb.id, n)) }}>✎ Rename…</button>
            {sep}
            {allowedDocks(tb.id).map(d => (
              <button key={d} style={{ ...item, background: tb.dock === d ? 'var(--to-hover)' : 'none', fontWeight: tb.dock === d ? 700 : 400 }} onClick={() => { setToolbars(l => setToolbarDock(l, tb.id, d)); setTbMenu(null) }}>
                {tb.dock === d ? '✓ ' : ' '}Dock to {DOCK_LABEL[d]}
              </button>
            ))}
            {allowedDocks(tb.id).length < 4 && <div style={{ fontSize: 10, color: 'var(--to-muted)', padding: '2px 10px 4px' }}>This one has text boxes, so it goes along the top or bottom only.</div>}
            {sep}
            <button style={item} onClick={() => { setToolbars(l => setToolbarLabels(l, tb.id, !tb.labels)); setTbMenu(null) }}>{tb.labels ? 'Aa Show icons only' : 'Aa Show text beside icons'}</button>
            <button style={item} onClick={() => { setToolbars(l => moveToolbar(l, tb.id, -1)); setTbMenu(null) }}>↑ Move earlier</button>
            <button style={item} onClick={() => { setToolbars(l => moveToolbar(l, tb.id, 1)); setTbMenu(null) }}>↓ Move later</button>
            <button style={item} onClick={() => { setToolbars(l => setToolbarVisible(l, tb.id, false)); setTbMenu(null) }}>🙈 Hide this toolbar</button>
            {sep}
          </>
        )}
        <div style={{ fontSize: 11, color: 'var(--to-muted)', padding: '4px 10px' }}>Show these toolbars</div>
        {toolbars.map(t => (
          <label key={t.id} style={{ ...item, cursor: 'pointer' }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={t.vis} onChange={e => setToolbars(l => setToolbarVisible(l, t.id, e.target.checked))} />
            <span style={{ flex: 1 }}>{t.name}</span>
            <span style={{ color: 'var(--to-muted)', fontSize: 10 }}>{t.dock}</span>
          </label>
        ))}
        {sep}
        <button style={item} onClick={() => { setToolbars(defaultToolbars()); setTbMenu(null) }}>⟲ Reset all toolbars</button>
      </div>
    )
  }

  // The wall faces a placed symbol sits flat against (worked out only while symbols are in use)
  const symbolFaces = useMemo(() => {
    if (planSymbols.length === 0 && tool !== 'symbol') return [] as [TakeoffPoint, TakeoffPoint][]
    try { return [...insideFaces().segments, ...partitionFaces().segments] as [TakeoffPoint, TakeoffPoint][] } catch { return [] as [TakeoffPoint, TakeoffPoint][] }
  }, [planSymbols.length > 0, tool === 'symbol', project.elements, project.items, project.calibration.mpp, project.activeSheetId, project.activeLevelId, hiddenPhases, boSubPhases, allWallMakeups]) // eslint-disable-line react-hooks/exhaustive-deps

  // The wall faces and lines the plumbing and electrical symbols turn their backs to (worked out only while there are points on the plan)
  const symbolWallSides = useMemo(() => {
    if (plumbPoints.length + electricPoints.length + kitchenRuns.length === 0 && tool !== 'kitchen') return [] as [TakeoffPoint, TakeoffPoint][]
    try { return [...insideFaces().segments, ...partitionFaces().segments, ...segmentsFor(wallsOnSheet())] as [TakeoffPoint, TakeoffPoint][] } catch { return [] as [TakeoffPoint, TakeoffPoint][] }
  }, [plumbPoints.length, electricPoints.length, kitchenRuns.length, tool === 'kitchen', project.elements, project.items, project.calibration.mpp, project.activeSheetId, project.activeLevelId, hiddenPhases, boSubPhases, allWallMakeups]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div style={{
      ...TV as React.CSSProperties,
      margin: coarse ? 0 : '-26px -32px',
      height: coarse ? 'auto' : 'calc(100dvh - 56px)',
      ...(coarse ? { position: 'fixed' as const, left: 0, right: 0, bottom: 0, top: topOffset, zIndex: 40 } : {}),
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--to-bg)',
      color: 'var(--to-text)',
      fontFamily: 'system-ui, sans-serif',
      overflow: 'hidden',
    }}>

      {/* ── Toolbars: named strips, each docked to an edge (the top ones are here; the others sit beside and below the drawing) ───────── */}
      <style>{`
        .to-ib { position: relative; }
        @media (pointer: coarse) {
          [data-tb] button, [data-tb] select { min-height: 42px; min-width: 42px; }
          .to-touchbar button { min-height: 46px; min-width: 46px; padding: 0 14px; font-size: 14px; font-weight: 600; border-radius: 9px; border: 1px solid var(--to-border); background: var(--to-btn, var(--to-alt)); color: var(--to-text); cursor: pointer; }
        }
        .to-ib:hover { border-color: var(--to-btn-bd) !important; }
        .to-ib[data-tip]:hover::after { content: attr(data-tip); position: absolute; top: calc(100% + 6px); left: 50%; transform: translateX(-50%); white-space: nowrap; background: #1b1f23; color: #fff; font-size: 11px; font-weight: 500; padding: 3px 8px; border-radius: 5px; z-index: 60; pointer-events: none; font-family: system-ui, sans-serif; }
        .to-ib.tip-sr[data-tip]:hover::after { top: 50%; left: calc(100% + 6px); transform: translateY(-50%); }
        .to-ib.tip-sl[data-tip]:hover::after { top: 50%; left: auto; right: calc(100% + 6px); transform: translateY(-50%); }
        .to-ib.tip-up[data-tip]:hover::after { top: auto; bottom: calc(100% + 6px); }
        .to-tbname:hover { color: var(--to-text) !important; }
      `}</style>
      {coarse ? (
        <div data-tabletbar style={{ background: 'var(--to-panel)', borderBottom: '1px solid var(--to-border)', flexShrink: 0, padding: '6px 10px', display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', minHeight: 56 }}>
          <button type="button" aria-label="Back to Home" onClick={() => router.push('/dashboard')} style={{ ...btnStyle, minWidth: 48, minHeight: 44, fontSize: 18 }}>←</button>
          <div style={{ fontWeight: 700, fontSize: 15, maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{project.projectName || project.name || 'Untitled take-off'}</div>
          {renderToolbarFrame({ ...toolbarOf('phase'), dock: 'top' })}
          {activeLevelId && <button type="button" onClick={() => setTabMenu(true)} style={{ ...btnStyle, minHeight: 44, fontSize: 13 }} title="Change the level or the sheet">{levelName(project, activeLevelId)} ▾</button>}
          {canvasImgSize
            ? <span style={{ fontSize: 12, color: 'var(--to-muted)' }}>{project.calibration.label ?? ''}</span>
            : <button type="button" onClick={() => openBlankSheetSetup()} style={{ ...btnStyle, minHeight: 44, fontSize: 13 }} title="No plan loaded: choose a paper size and scale for a blank sheet">📄 Paper &amp; scale</button>}
          <div style={{ flex: 1 }} />
          <button type="button" onClick={() => setTabMenu(true)} style={{ ...btnStyle, minHeight: 44, fontSize: 14 }}>☰ Menu</button>
          <button type="button" onClick={() => { setPanelMode('schedule'); setTabPanel(v => !(v && panelMode === 'schedule')) }} style={{ ...btnStyle, minHeight: 44, fontSize: 14, ...(tabPanel && panelMode === 'schedule' ? { background: 'var(--to-hover)' } : {}) }}>📋 Schedule</button>
          <button type="button" onClick={() => { setPanelMode('properties'); setTabPanel(v => !(v && panelMode === 'properties')) }} style={{ ...btnStyle, minHeight: 44, fontSize: 14, ...(tabPanel && panelMode === 'properties' ? { background: 'var(--to-hover)' } : {}) }}>✏️ Properties</button>
          <button type="button" onClick={() => { if (project.quoteId) sendToQuote(true); else setSendChooser(true) }} style={{ ...btnStyle, minHeight: 44, fontSize: 14, background: '#2563eb', color: '#fff', borderColor: '#1d4ed8', fontWeight: 600 }}>{project.quoteRef ? 'Send to ' + project.quoteRef : 'Send to quote'}</button>
        </div>
      ) : (
      <div onContextMenu={openTbMenuHere}
        style={{ background: 'var(--to-panel)', borderBottom: '1px solid var(--to-border)', flexShrink: 0, padding: '4px 8px', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', minHeight: 30 }}>
        {tbZone('top')}
        {toolbarsOn(toolbars, 'top').length === 0 && <span style={{ fontSize: 11, color: 'var(--to-muted)' }}>No toolbars along the top: right-click here to show them</span>}
      </div>
      )}

      {/* ── Main 3-column layout ─────────────────────────────────────────── */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>

        {/* Toolbars docked to the left (a tablet has a rail of big tool buttons instead) */}
        {coarse ? (
          <div data-tabletrail style={{ width: 72, flexShrink: 0, background: 'var(--to-panel)', borderRight: '1px solid var(--to-border)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '8px 0', overflowY: 'auto' }}>
            {toolDefs.filter(d => d.show && d.pinned).map(d => (
              <button key={d.t} type="button" aria-label={d.label} onClick={() => chooseTool(d.t)}
                style={{ width: 60, minHeight: 58, borderRadius: 12, border: tool === d.t ? '2px solid var(--to-active-bd)' : '1px solid var(--to-border)', background: tool === d.t ? 'var(--to-hover)' : 'transparent', color: 'var(--to-text)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, cursor: 'pointer', padding: 0 }}>
                <span style={{ fontSize: 22, lineHeight: 1 }}>{d.icon}</span>
                <span style={{ fontSize: 10, lineHeight: 1.1 }}>{d.label.split(' ')[0].replace('Place', 'Place')}</span>
              </button>
            ))}
            {wallPhase && (
              <button type="button" aria-label="Close a room" onClick={startCloseRoom}
                style={{ width: 60, minHeight: 58, borderRadius: 12, border: closingRoom ? '2px solid var(--to-active-bd)' : '1px solid var(--to-border)', background: closingRoom ? 'var(--to-hover)' : 'transparent', color: 'var(--to-text)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, cursor: 'pointer', padding: 0 }}>
                <span style={{ fontSize: 22, lineHeight: 1 }}>┆</span><span style={{ fontSize: 10 }}>Close room</span>
              </button>
            )}
            <div style={{ flex: 1 }} />
            <button type="button" aria-pressed={snapOn} onClick={() => setSnapOn(v => !v)} style={{ width: 60, minHeight: 50, borderRadius: 12, border: '1px solid var(--to-border)', background: snapOn ? 'var(--to-hover)' : 'transparent', color: 'var(--to-text)', cursor: 'pointer', fontSize: 11 }}>🧲<br />Snap</button>
            <button type="button" aria-pressed={orthoOn} onClick={() => setOrthoOn(v => !v)} style={{ width: 60, minHeight: 50, borderRadius: 12, border: '1px solid var(--to-border)', background: orthoOn ? 'var(--to-hover)' : 'transparent', color: 'var(--to-text)', cursor: 'pointer', fontSize: 11 }}>⊾<br />Straight</button>
          </div>
        ) : (<>
        {toolbarsOn(toolbars, 'left').length > 0 && (
          <div onContextMenu={openTbMenuHere} style={{ display: 'flex', flexDirection: 'column', flexWrap: 'wrap', alignContent: 'flex-start', gap: 6, padding: 6, background: 'var(--to-panel)', borderRight: '1px solid var(--to-border)', flexShrink: 0, maxHeight: '100%' }}>{tbZone('left')}</div>
        )}
        </>)}

        {/* Centre: SVG canvas */}
        <div
          ref={containerRef}
          style={{ flex: 1, overflow: 'hidden', position: 'relative', background: 'var(--to-bg)' }}
        >
          {/* A tablet: the keys the page uses, as buttons (the same handler runs: Enter, Backspace, Escape, Delete, R, Ctrl+Z), and a box to type a length */}
          {coarse && (
            <div className="to-touchbar" style={{ position: 'absolute', bottom: 10, left: '50%', transform: 'translateX(-50%)', zIndex: 8, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center', maxWidth: '94%', background: 'var(--to-panel)', border: '1px solid var(--to-border)', borderRadius: 12, padding: 6, boxShadow: '0 2px 10px rgba(0,0,0,0.3)' }}>
              {typedAllowed() && (
                <>
                  <input inputMode="decimal" value={typed} onChange={e => setTyped(e.target.value.toLowerCase().replace(/[^0-9.,x*]/g, ''))} placeholder={tool === 'rect' || (tool === 'floor' && floorDrawMode === 'rect') ? 'type 4.5x3' : 'type a length (m)'}
                    style={{ width: 150, fontSize: 16, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--to-border)', background: 'var(--to-bg)', color: 'var(--to-text)' }} />
                  <button type="button" onClick={() => { if (typed) sendKey('Enter') }} disabled={!typed} style={{ opacity: typed ? 1 : 0.5 }}>Place</button>
                </>
              )}
              {isDrawing && drawPoints.length > 0 && (
                <>
                  <button type="button" onClick={() => sendKey('Enter')} style={{ background: '#16a34a', color: '#fff', borderColor: '#16a34a' }}>✓ Done</button>
                  <button type="button" onClick={() => sendKey('Backspace')}>↶ Back a point</button>
                  <button type="button" onClick={() => sendKey('Escape')}>✕ Cancel</button>
                </>
              )}
              {!isDrawing && multiThings.length > 0 && (
                <>
                  <button type="button" onClick={() => sendKey('Delete')} style={{ background: '#dc2626', color: '#fff', borderColor: '#dc2626' }}>🗑 Delete</button>
                  <button type="button" onClick={() => sendKey('d', { ctrlKey: true })}>⧉ Copy</button>
                </>
              )}
              {!isDrawing && selectedSymbol && (
                <>
                  <button type="button" onClick={() => sendKey('Delete')} style={{ background: '#dc2626', color: '#fff', borderColor: '#dc2626' }}>🗑 Delete</button>
                  <button type="button" onClick={() => sendKey('r')}>⟳ Turn</button>
                  <button type="button" onClick={() => sendKey('d', { ctrlKey: true })}>⧉ Copy</button>
                  <button type="button" onClick={() => { setPanelMode('properties'); setTabPanel(true) }}>✏️ Details</button>
                </>
              )}
              {!isDrawing && (selectedId || selectedOpeningId || selectedElectricPointId || selectedPlumbPointId || selectedPlumbPipeId) && (
                <>
                  <button type="button" onClick={() => sendKey('Delete')} style={{ background: '#dc2626', color: '#fff', borderColor: '#dc2626' }}>🗑 Delete</button>
                  {selectedId && <button type="button" onClick={() => sendKey('r')}>⟳ Turn</button>}
                  {selectedId && <button type="button" onClick={() => sendKey('d', { ctrlKey: true })}>⧉ Copy</button>}
                </>
              )}
              {!isDrawing && (selectedId || selectedOpeningId || selectedElectricPointId || selectedPlumbPointId || selectedPlumbPipeId) && <button type="button" onClick={() => { setPanelMode('properties'); setTabPanel(true) }}>✏️ Details</button>}
              <button type="button" onClick={() => fitToScreen()}>⤢ Fit</button>
              <button type="button" onClick={() => sendKey('z', { ctrlKey: true })}>↶ Undo</button>
              <button type="button" onClick={() => sendKey('y', { ctrlKey: true })}>↷ Redo</button>
              <button type="button" onClick={() => setShiftHeld(v => !v)} title="Like holding Shift: a straight line while drawing, or pick a second wall to join" style={shiftHeld ? { background: '#f97316', color: '#fff', borderColor: '#f97316' } : undefined}>⇧ Shift{shiftHeld ? ' on' : ''}</button>
            </div>
          )}
          {/* Several things selected: what can be done with them */}
          {multiThings.length > 0 && tool === 'select' && (
            <div data-testid="selection-bar" style={{ position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', zIndex: 7, maxWidth: '94%', background: 'var(--to-panel)', border: '1px solid #1565c0', color: 'var(--to-text)', borderRadius: 8, padding: '7px 10px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center', boxShadow: '0 2px 10px rgba(0,0,0,0.3)' }}>
              <span title={describeSelection(multiThings)}><b>{multiThings.length} selected</b> <span style={{ color: 'var(--to-muted)' }}>({describeSelection(multiThings)})</span></span>
              <span style={{ color: 'var(--to-muted)', fontSize: 11 }}>Drag one to move them all</span>
              <button type="button" onClick={copyMulti} style={{ ...btnStyle, fontSize: 12, padding: '4px 10px' }} title="Copy (Ctrl+D)">⧉ Copy</button>
              <button type="button" onClick={() => estimateMulti(false)} style={{ ...btnStyle, fontSize: 12, padding: '4px 10px' }} title="Not priced and not sent to the quote">Drawing only</button>
              <button type="button" onClick={() => estimateMulti(true)} style={{ ...btnStyle, fontSize: 12, padding: '4px 10px' }} title="Priced again (symbols: included in the price)">Estimated</button>
              <button type="button" onClick={deleteMulti} style={{ ...btnStyle, fontSize: 12, padding: '4px 10px', background: '#c0392b', borderColor: '#c0392b', color: '#fff' }}>🗑 Delete</button>
              <button type="button" onClick={() => { setMulti([]); setJoinPair(null) }} style={{ ...btnStyle, fontSize: 12, padding: '4px 9px' }} title="Clear the selection (Esc)" aria-label="Clear the selection">✕</button>
            </div>
          )}
          {/* Two walls picked with Shift-click: join them at the corner */}
          {joinPair && tool === 'select' && (
            <div style={{ position: 'absolute', bottom: 74, left: '50%', transform: 'translateX(-50%)', zIndex: 7, background: 'var(--to-panel)', border: '1px solid #f97316', color: 'var(--to-text)', borderRadius: 8, padding: '7px 12px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 10, boxShadow: '0 2px 10px rgba(0,0,0,0.3)' }}>
              <span>Two walls picked (shown in orange): meet them at the corner, or make them one wall?</span>
              <button type="button" onClick={() => { const A = project.elements.find(e => e.id === joinPair.aId), B = project.elements.find(e => e.id === joinPair.bId); setMulti([]); if (A && B) joinWalls(A, joinPair.aIdx, B, joinPair.bIdx); else setJoinPair(null) }} style={{ background: '#f97316', color: '#fff', border: 'none', borderRadius: 5, fontWeight: 700, fontSize: 12, padding: '4px 14px', cursor: 'pointer' }}>Join</button>
              <button type="button" onClick={() => { setMulti([]); mergeWalls(joinPair.aId, joinPair.bId) }} title="Make the two walls one wall, priced by one calculator (they must already meet at an end: press Join first if they do not)" style={{ background: '#0ea5e9', color: '#fff', border: 'none', borderRadius: 5, fontWeight: 700, fontSize: 12, padding: '4px 14px', cursor: 'pointer' }}>⛓ Make one wall</button>
              <button type="button" onClick={() => setJoinPair(null)} style={{ background: 'transparent', color: 'var(--to-sub)', border: '1px solid var(--to-border)', borderRadius: 5, fontSize: 12, padding: '4px 10px', cursor: 'pointer' }}>Cancel</button>
            </div>
          )}
          {/* Drawing aids: what to type while drawing, and what has been typed */}
          {typedAllowed() && !coarse && (
            <div style={{ position: 'absolute', bottom: 74, left: '50%', transform: 'translateX(-50%)', zIndex: 6, background: 'var(--to-panel)', border: '1px solid var(--to-border)', color: 'var(--to-text)', borderRadius: 8, padding: '6px 12px', fontSize: 12, display: 'flex', gap: 10, alignItems: 'center', pointerEvents: 'none' }}>
              <strong style={{ fontFamily: 'monospace', minWidth: 60, color: typed ? '#7fdc3c' : 'var(--to-sub)' }}>{typed ? typed + ' m' : (tool === 'rect' || (tool === 'floor' && floorDrawMode === 'rect')) ? 'type 4.5x3' : 'type a length'}</strong>
              <span style={{ color: 'var(--to-sub)' }}>
                {tool === 'rect' || (tool === 'floor' && floorDrawMode === 'rect')
                  ? 'width x height in metres, then Enter · Backspace takes back the first corner'
                  : 'metres, then Enter places the point · Enter alone finishes · Backspace takes back a point'}
                {(orthoOn || shiftHeld) ? ' · straight (ortho)' : ''}
              </span>
            </div>
          )}

          {/* Guides tool: how it is working, what to do next, and the show / snap choices */}
          {tool === 'guide' && (() => {
            const modes: [typeof guideMode, string, string][] = [['move', '✥ Move', 'Pick a guide and drag it sideways'], ['h', '─ Horizontal', 'A level guide'], ['v', '│ Vertical', 'An upright guide'], ['angle', '╱ Angled', 'A guide through two points'], ['offset', '⇉ Offset', 'A guide a set distance off a wall, a drawing side or another guide']]
            const hint = guideMode === 'move' ? 'Click a guide to pick it, drag it sideways to move it, Delete removes it'
              : guideMode === 'h' || guideMode === 'v' ? 'Click where the guide goes: it snaps to corners and ends, and you can keep clicking to add more'
              : guideMode === 'angle' ? (isDrawing ? 'Click the second point: the guide runs on through both (hold Shift for straight)' : 'Click two points: the guide runs on through both')
              : !guideBase ? 'Click a wall, the side of a drawing or a guide to measure from'
              : guideTyped ? 'Offset ' + guideTyped + ' mm: press Enter to place it on the side the cursor is on'
              : 'Type the distance in mm and press Enter, or click where the guide goes · Esc picks a different line'
            const pill = (on: boolean): React.CSSProperties => ({ background: on ? 'var(--to-accent, #7fdc3c)' : 'var(--to-alt)', color: on ? '#10210a' : 'var(--to-text)', border: '1px solid var(--to-border)', borderRadius: 6, fontSize: 12, padding: '4px 9px', cursor: 'pointer', fontFamily: 'inherit', fontWeight: on ? 700 : 400 })
            return (
              <div style={{ position: 'absolute', bottom: 74, left: '50%', transform: 'translateX(-50%)', zIndex: 6, background: 'var(--to-panel)', border: '1px solid var(--to-border)', color: 'var(--to-text)', borderRadius: 8, padding: '8px 12px', fontSize: 12, display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center', maxWidth: '94%' }}>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
                  {modes.map(([m, label, tip]) => (
                    <button key={m} title={tip} style={pill(guideMode === m)} onClick={() => { setGuideMode(m); setGuideBase(null); setGuideTyped(''); setDrawPoints([]); setIsDrawing(false) }}>{label}</button>
                  ))}
                </div>
                <div style={{ color: guideTyped ? '#7fdc3c' : 'var(--to-sub)', textAlign: 'center' }}>{hint}</div>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', whiteSpace: 'nowrap' }}><input type="checkbox" checked={viewGuides} onChange={e => { setViewGuides(e.target.checked); e.currentTarget.blur() }} />Show guides</label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', whiteSpace: 'nowrap' }} title="Points drawn near a guide snap onto it, and to where guides cross"><input type="checkbox" checked={guideSnapOn} onChange={e => { setGuideSnapOn(e.target.checked); e.currentTarget.blur() }} />Snap to guides{!snapOn ? ' (Snap is off)' : ''}</label>
                  <button style={{ ...pill(false), opacity: selectedGuideId ? 1 : 0.45 }} disabled={!selectedGuideId} onClick={() => selectedGuideId && deleteGuide(selectedGuideId)}>Delete guide</button>
                  <button style={{ ...pill(false), opacity: guides.length ? 1 : 0.45 }} disabled={guides.length === 0} onClick={() => { if (window.confirm('Remove all ' + guides.length + ' guides from this plan?')) { setProject(p => setGuides(p, [])); setSelectedGuideId(null) } }}>Clear all ({guides.length})</button>
                </div>
              </div>
            )
          })()}

          {/* Measure tool: what is being measured, with a reminder that nothing is saved or priced */}
          {(tool === 'measure' || measureDone) && (() => {
            const live = tool === 'measure' && isDrawing && drawPoints.length > 0
            const pts = live ? [...drawPoints, mousePos] : (measureDone?.points ?? [])
            const mpp = project.calibration.mpp
            const total = polylineLength(pts, mpp)
            const last = pts.length >= 2 ? polylineLength(pts.slice(-2), mpp) : 0
            const closed = pts.length >= 3 ? { area: polygonArea(pts, mpp), perimeter: total + polylineLength([pts[pts.length - 1], pts[0]], mpp) } : null
            const activeSheet = project.sheets?.find(s => s.id === activeSheetId)
            return (
              <div style={{ position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)', zIndex: 6, background: 'var(--to-panel)', border: '1px solid #00d4ff', color: 'var(--to-text)', borderRadius: 8, padding: '7px 12px', fontSize: 12, boxShadow: '0 2px 12px rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', justifyContent: 'center', maxWidth: '70%' }}>
                <strong style={{ color: '#00d4ff' }}>📏 Measure</strong>
                {pts.length < 2 ? (
                  <span style={{ color: 'var(--to-sub)' }}>Click the start, click along the route, double-click to finish. Esc clears it. Nothing is saved or priced.</span>
                ) : (
                  <>
                    <span>Total <strong style={{ fontFamily: 'monospace' }}>{fmtM(total)}</strong></span>
                    {pts.length > 2 && <span style={{ color: 'var(--to-sub)' }}>last <span style={{ fontFamily: 'monospace' }}>{fmtM(last)}</span></span>}
                    {closed && <span style={{ color: 'var(--to-sub)' }}>if closed: <span style={{ fontFamily: 'monospace' }}>{fmt2(closed.area)} m²</span>, perimeter <span style={{ fontFamily: 'monospace' }}>{fmtM(closed.perimeter)}</span></span>}
                    {!live && <button onClick={() => setMeasureDone(null)} style={{ ...btnStyle, padding: '2px 8px', fontSize: 11 }}>Clear</button>}
                  </>
                )}
                <span style={{ color: 'var(--to-muted)', fontSize: 11 }}>scale {project.calibration.label || '1:100'}</span>
                {activeSheet && !activeSheet.scaleSet && <span style={{ color: '#f39c12', fontSize: 11 }}>⚠ this sheet's scale is not set yet: set it first or the length will be wrong</span>}
              </div>
            )
          })()}

          {/* which level is showing, large, in the corner of the drawing (pencil = rename it) */}
          {activeLevelId && (
            <div style={{ position: 'absolute', top: 8, left: 200, zIndex: 5, display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', background: 'var(--to-panel)', border: '1px solid #2563eb', borderRadius: 8, boxShadow: '0 2px 10px rgba(0,0,0,0.25)' }}>
              <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--to-text)' }}>{levelName(project, activeLevelId)}</span>
              <button onClick={() => renameLevelPrompt(activeLevelId)} title="Rename this level" style={{ background: 'none', border: 'none', color: 'var(--to-muted)', fontSize: 13, cursor: 'pointer', padding: '0 2px' }}>✎</button>
            </div>
          )}

          {/* The Levels and sheets toolbar when it is docked to the bottom: along the bottom of the drawing, above the status line */}
          {!coarse && toolbarOf('levels').vis && toolbarOf('levels').dock === 'bottom' && (
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 22, zIndex: 5, background: 'var(--to-panel)' }}>{renderToolbarFrame(toolbarOf('levels'))}</div>
          )}
          {/* Hide or show the side panel (schedule and properties) to give the drawing the full width */}
          {!coarse && <button className="to-ib tip-r" data-tip={panelOpen ? 'Hide the side panel' : 'Show the schedule and properties'} aria-label={panelOpen ? 'Hide the side panel' : 'Show the side panel'}
            onClick={() => setPanelOpen(v => !v)}
            style={{ position: 'absolute', top: 8, right: 8, zIndex: 6, width: 32, height: 32, padding: 0, background: 'var(--to-panel)', border: '1px solid var(--to-border)', borderRadius: 8, color: 'var(--to-text)', cursor: 'pointer', fontSize: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.25)' }}>
            {panelOpen ? '⇥' : '⇤'}
          </button>}
          {sheetImageLoading && (
            <div style={{ position: 'absolute', top: 50, left: '50%', transform: 'translateX(-50%)', zIndex: 5, background: 'var(--to-panel)', border: '1px solid var(--to-border)', color: 'var(--to-text)', borderRadius: 8, padding: '8px 14px', fontSize: 12 }}>
              ⏳ Getting this plan from your account…
            </div>
          )}
          {sheetImageMissing && !sheetImageLoading && activeSheetId && (
            <div style={{ position: 'absolute', top: 50, left: '50%', transform: 'translateX(-50%)', zIndex: 5, background: '#fff7e6', border: '1px solid #f0c080', color: '#7a4a00', borderRadius: 8, padding: '8px 14px', fontSize: 12, maxWidth: 420, textAlign: 'center' }}>
              The picture for <strong>{sheetName(project, activeSheetId)}</strong> is not on this computer or in your account. Press <strong>Add Plan</strong> to load it again: it fills this sheet and keeps its drawings and scale.
            </div>
          )}
          {nameCard && roomData && roomData.sheetId === viewKey(project) && (() => {
            const i = roomIndexAt(roomData.rooms, nameCard)
            if (i < 0) return null
            const lab = roomLabelIdx[i] >= 0 ? roomLabels[roomLabelIdx[i]] : undefined
            return (
              <RoomNameCard key={Math.round(nameCard.x) + ',' + Math.round(nameCard.y)} left={panOffset.x + roomData.rooms[i].labelAt.x * zoom} top={panOffset.y + roomData.rooms[i].labelAt.y * zoom} areaW={svgSize.w} areaH={svgSize.h}
                shownName={roomInfos[i].name} typedName={lab?.name ?? ''} kind={lab?.kind} areaM2={roomData.rooms[i].areaM2} autoFocus={!nameCard.auto}
                onName={name => roomLabelPatch(i, { name })} onKind={kind => { roomKindPatch(i, kind); setNameCard(null) }} onClose={() => setNameCard(null)}
                onStopAsking={nameCard.auto ? () => { setAskNames(false); setNameCard(null); showToast('Take-off will not ask for room names. Click a room\'s name to name it, or switch it back on in the View menu.') } : undefined} />
            )
          })()}
          <svg
            ref={svgRef}
            className={viewTags ? 'to-tags-on' : undefined}
            width={svgSize.w}
            height={svgSize.h}
            style={{
              display: 'block',
              position: 'absolute', top: 0, left: 0,
              cursor: isPanning ? 'grabbing' : spaceHeld ? 'grab' : tool === 'select' ? 'default' : tool === 'click' ? 'pointer' : 'crosshair',
              userSelect: 'none',
              touchAction: 'none',
            }}
            onPointerDown={touchDown}
            onPointerMove={touchMove}
            onPointerUp={touchUp}
            onPointerCancel={touchUp}
            onClick={handleSvgClick}
            onDoubleClick={handleSvgDblClick}
            onMouseMove={handleMouseMove}
            onMouseDownCapture={e => { if (nameCard) setNameCard(null); handleGuideMouseDown(e); handleAddJoistDown(e); selectMouseDown(e) }}
            onClickCapture={e => { if (selSwallow.current) e.stopPropagation() }}
            onDoubleClickCapture={selectDoubleClick}
            onMouseDown={handleMouseDown}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onWheel={handleWheel}
          >
            <style>{'.to-tags-on .to-lbl { display: none }'}</style>
            {/* Everything inside this group is zoomed/panned together */}
            <g transform={`translate(${panOffset.x}, ${panOffset.y}) scale(${zoom})`}>

              {/* Plan image */}
              {planImage && canvasImgSize && (
                <>
                  {viewFade > 0 && <rect x={0} y={0} width={canvasImgSize.w} height={canvasImgSize.h} fill="#ffffff" />}
                  <image
                    href={planImage}
                    x={0} y={0}
                    width={canvasImgSize.w}
                    height={canvasImgSize.h}
                    opacity={1 - viewFade / 100}
                    preserveAspectRatio="none"
                  />
                </>
              )}

              {/* Grid */}
              {showGrid && (() => {
                const minor = gridMinorPx()
                const major = minor * 5
                const gridW = canvasImgSize?.w ?? svgSize.w / zoom
                const gridH = canvasImgSize?.h ?? svgSize.h / zoom
                return (
                  <g>
                    <defs>
                      {/* hatching for the layers of a wall drawn at its real thickness (kept the same density on screen at any zoom) */}
                      <pattern id="wl-diag" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform={`scale(${1 / zoom})`}><path d="M-1 6 L6 -1" stroke="#8c3a1f" strokeWidth="0.9" /></pattern>
                      <pattern id="wl-dots" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform={`scale(${1 / zoom})`}><circle cx="1.5" cy="1.5" r="0.7" fill="#555a63" /><circle cx="4" cy="4" r="0.7" fill="#555a63" /></pattern>
                      <pattern id="wl-zig" width="8" height="6" patternUnits="userSpaceOnUse" patternTransform={`scale(${1 / zoom})`}><path d="M0 3 L2 0 L4 6 L6 0 L8 3" fill="none" stroke="#a38b00" strokeWidth="0.8" /></pattern>
                      <pattern id="wl-wood" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform={`scale(${1 / zoom})`}><path d="M0 0 L6 6 M6 0 L0 6" stroke="#7a5420" strokeWidth="0.7" /></pattern>
                      <pattern id="wl-cross" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform={`scale(${1 / zoom})`}><path d="M0 0 L5 5 M5 0 L0 5" stroke="#42525f" strokeWidth="0.8" /></pattern>
                      <pattern id="grid-minor" width={minor} height={minor} patternUnits="userSpaceOnUse">
                        <path d={`M ${minor} 0 L 0 0 0 ${minor}`} fill="none" stroke="#1e2e1e" strokeWidth={0.5} />
                      </pattern>
                      <pattern id="grid-major" width={major} height={major} patternUnits="userSpaceOnUse">
                        <rect width={major} height={major} fill="url(#grid-minor)" />
                        <path d={`M ${major} 0 L 0 0 0 ${major}`} fill="none" stroke="#2a3a2a" strokeWidth={1} />
                      </pattern>
                    </defs>
                    <rect x={0} y={0} width={gridW} height={gridH} fill="url(#grid-major)" />
                  </g>
                )
              })()}

              {renderRooms()}

              {/* Drawn elements — skip phases toggled hidden */}
              {/* the level underneath, faint and grey, as a guide to draw over (it cannot be clicked, snapped to or worked on) */}
              {viewGhost && (() => {
                const below = elementsOnGhostLevel(project).filter(el => !hiddenPhases.has(el.phase))
                return below.length > 0 ? <g data-print-hide="1" style={{ pointerEvents: 'none', filter: 'grayscale(1)' }} opacity={0.28}>{below.map(renderElement)}{renderWallVisuals(below)}</g> : null
              })()}
              {viewHalo && <g style={{ pointerEvents: 'none' }}>{elementsOnActiveSheet(project).filter(el => !hiddenPhases.has(el.phase)).map(renderHalo)}</g>}
              {elementsOnActiveSheet(project).filter(el => !hiddenPhases.has(el.phase)).map(renderElement)}
              {renderWallVisuals(elementsOnActiveSheet(project).filter(el => !hiddenPhases.has(el.phase)))}
              {renderOpenings()}
              {renderStructuralOpenings()}
              {renderDrawnOutlines()}
              {renderDimensions()}
              <g data-print-hide="1">{renderRoomEditors()}{renderJoinPick()}</g>
              {renderRoomNameHits()}
              {renderSymbols()}
              {renderRoomWords()}
              {renderSelection()}
              {viewTags && renderTags(elementsOnActiveSheet(project).filter(el => !hiddenPhases.has(el.phase)))}

              {/* Electrical points — a coloured dot with its letters; a star marks a special fitting. Drag one in Select mode to move it. */}
              {!hiddenPhases.has('Electrics') && electricPoints.filter(pt => onActiveSheet(pt, project) && onActiveLevel(pt, project)).map(pt => {
                const r = 10 / zoom
                const chosen = pt.id === selectedElectricPointId
                // a drafting symbol for the point (a socket, a switch, a downlight...), turned so its back is to the nearest wall; a kind with none keeps its dot
                const sym = electricSymbol(pt.typeId)
                if (sym) {
                  const mpp = project.calibration.mpp
                  const unit = Math.max(0.01 / mpp, 16 / (zoom * Math.max(sym.w, sym.h)))   // 10mm a unit, never under about 16 screen pixels across
                  const turn = facingAngle(pt, symbolWallSides, 0.8 / mpp)
                  const accent = pointColour(pt.typeId)
                  const name = pointName(pt.typeId) + (pt.roomName ? ' · ' + pt.roomName : '') + (pt.fitting ? ' · ' + pt.fitting.name : '')
                  return (
                    <g key={pt.id} transform={`translate(${pt.x}, ${pt.y})`}
                      data-sel={'elec:' + pt.id} onMouseDown={ev => startElectricPointDrag(ev, pt)}
                      onClick={ev => { if (tool === 'select') ev.stopPropagation() }}
                      style={{ cursor: tool === 'select' ? 'move' : 'inherit' }}>
                      <title>{name}</title>
                      <g transform={`rotate(${turn.toFixed(1)}) scale(${unit})`}>
                        <rect x={-sym.w / 2 - 2} y={-sym.h / 2 - 2} width={sym.w + 4} height={sym.h + 4} fill="transparent" stroke="none" />
                        {chosen && <rect x={-sym.w / 2 - 2.5} y={-sym.h / 2 - 2.5} width={sym.w + 5} height={sym.h + 5} rx={3} fill="none" stroke={SEL_COLOUR} strokeWidth={1.2} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
                        {sym.shapes.map((sh, i) => symShape(sh, i, chosen ? SEL_COLOUR : undefined, accent))}
                      </g>
                      {pt.fitting && <text x={(sym.w * unit) / 2 + 2 / zoom} y={-(sym.h * unit) / 2} fontSize={11 / zoom} fill="#facc15" stroke="#111" strokeWidth={0.6 / zoom} style={{ pointerEvents: 'none' }}>★</text>}
                    </g>
                  )
                }
                return (
                  <g key={pt.id} transform={`translate(${pt.x}, ${pt.y})`}
                    data-sel={'elec:' + pt.id} onMouseDown={ev => startElectricPointDrag(ev, pt)}
                    onClick={ev => { if (tool === 'select') ev.stopPropagation() }}
                    style={{ cursor: tool === 'select' ? 'move' : 'inherit' }}>
                    <circle r={r} fill={pointColour(pt.typeId)} stroke={chosen ? '#fff' : '#111'} strokeWidth={(chosen ? 2.5 : 1) / zoom} opacity={0.95} />
                    <text textAnchor="middle" dominantBaseline="central" fontSize={8.5 / zoom} fontWeight={800} fill="#fff" style={{ pointerEvents: 'none' }}>{POINT_SHORT[pt.typeId] ?? '?'}</text>
                    {pt.fitting && <text x={r * 0.9} y={-r * 0.9} fontSize={11 / zoom} fill="#facc15" stroke="#111" strokeWidth={0.6 / zoom} style={{ pointerEvents: 'none' }}>★</text>}
                  </g>
                )
              })}

              {/* Heating pipes — each stretch coloured by its size with the size on it, a ring at each elbow and a square at each tee; click a run in Select mode to pick it, drag its white corners to reshape it */}
              {!hiddenPhases.has('Plumbing & Heating') && plumbPipesShowing.length > 0 && (() => {
                const colourOf = (mm: number) => (mm >= 35 ? '#7c3aed' : mm >= 28 ? '#2563eb' : mm >= 22 ? '#ea580c' : '#dc2626')
                const net = plumbNetShowing
                return (
                  <g>
                    {plumbPipesShowing.map(q => {
                      const d = 'M' + q.points.map(p => p.x + ' ' + p.y).join(' L')
                      const chosen = q.id === selectedPlumbPipeId
                      return (
                        <g key={q.id}>
                          {chosen && <path d={d} fill="none" stroke={SEL_COLOUR} strokeWidth={8 / zoom} strokeLinejoin="round" strokeLinecap="round" opacity={0.35} style={{ pointerEvents: 'none' }} />}
                          <path d={d} fill="none" stroke="rgba(0,0,0,0)" strokeWidth={14 / zoom} strokeLinejoin="round" style={{ cursor: tool === 'select' ? 'pointer' : 'inherit', pointerEvents: tool === 'select' ? 'stroke' : 'none' }}
                            data-sel={'pipe:' + q.id} onMouseDown={ev => { if (tool !== 'select') return; ev.stopPropagation(); selectPlumbPipe(q.id) }}
                            onClick={ev => { if (tool === 'select') ev.stopPropagation() }} />
                        </g>
                      )
                    })}
                    {net ? net.edges.map((e, i) => (
                      <g key={'pe' + i} style={{ pointerEvents: 'none' }}>
                        <line x1={e.a.x} y1={e.a.y} x2={e.b.x} y2={e.b.y} stroke={colourOf(e.sizeMm)} strokeWidth={2.5 / zoom} strokeLinecap="round" />
                        {e.lengthM >= 0.6 && <text x={(e.a.x + e.b.x) / 2} y={(e.a.y + e.b.y) / 2 - 5 / zoom} textAnchor="middle" fontSize={9 / zoom} fontWeight={700} fill={colourOf(e.sizeMm)} stroke="#fff" strokeWidth={2.5 / zoom} paintOrder="stroke">{e.sizeMm}</text>}
                      </g>
                    )) : null}
                    {net ? net.fittings.map((f, i) => (f.kind === 'elbow' || f.kind === 'bend45'
                      ? <circle key={'pf' + i} cx={f.x} cy={f.y} r={4 / zoom} fill="#fff" stroke="#111" strokeWidth={1.5 / zoom} style={{ pointerEvents: 'none' }} />
                      : <rect key={'pf' + i} x={f.x - 4 / zoom} y={f.y - 4 / zoom} width={8 / zoom} height={8 / zoom} fill="#111" stroke="#fff" strokeWidth={1 / zoom} style={{ pointerEvents: 'none' }} />)) : null}
                    {tool === 'select' && plumbPipesShowing.filter(q => q.id === selectedPlumbPipeId).map(q => q.points.map((p, vi) => (
                      <circle key={q.id + vi} cx={p.x} cy={p.y} r={5 / zoom} fill="#fff" stroke={SEL_COLOUR} strokeWidth={1.5 / zoom} style={{ cursor: 'move' }} onMouseDown={ev => startPipeVertexDrag(ev, q.id, vi)} />
                    )))}
                  </g>
                )
              })()}

              {/* Plumbing fittings — a coloured dot with its letters; a radiator is a small panel showing its width. Drag one in Select mode to move it. */}
              {!hiddenPhases.has('Plumbing & Heating') && plumbShowing.map(pt => {
                const g = FITTING_BY_ID[pt.typeId]?.group
                const rad = pt.typeId === 'radiator'
                const size = rad ? plumbSizes.get(pt.id) : undefined
                const r = 10 / zoom
                const chosen = pt.id === selectedPlumbPointId
                const source = pt.typeId === HEAT_SOURCE
                const fill = source ? HEAT_SOURCE_COLOUR : size?.short ? '#d97706' : g ? PLUMB_GROUP_COLOUR[g] : '#888'
                // a picture of the fitting itself, at the size of the real one (never under about 16 screen pixels across), its back turned to the nearest wall; a kind with no symbol keeps its dot
                const sym = plumbSymbol(pt.typeId, size?.widthMm)
                if (sym) {
                  const mpp = project.calibration.mpp
                  const unit = Math.max(0.01 / mpp, 16 / (zoom * Math.max(sym.w, sym.h)))   // 10mm a unit
                  const turn = facingAngle(pt, symbolWallSides, 0.8 / mpp)
                  const name = (source ? 'Boiler / heat source' : FITTING_BY_ID[pt.typeId]?.name ?? pt.typeId) + (pt.roomName ? ' · ' + pt.roomName : '')
                  const pick = chosen ? SEL_COLOUR : size?.short ? '#d97706' : undefined
                  return (
                    <g key={pt.id} transform={`translate(${pt.x}, ${pt.y})`}
                      data-sel={'plumb:' + pt.id} onMouseDown={ev => startPlumbPointDrag(ev, pt)}
                      onClick={ev => { if (tool === 'select') ev.stopPropagation() }}
                      style={{ cursor: tool === 'select' ? 'move' : 'inherit' }}>
                      <title>{name}</title>
                      <g transform={`rotate(${turn.toFixed(1)}) scale(${unit})`}>
                        <rect x={-sym.w / 2 - 2} y={-sym.h / 2 - 2} width={sym.w + 4} height={sym.h + 4} fill="transparent" stroke="none" />
                        {chosen && <rect x={-sym.w / 2 - 2.5} y={-sym.h / 2 - 2.5} width={sym.w + 5} height={sym.h + 5} rx={3} fill="none" stroke={SEL_COLOUR} strokeWidth={1.2} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
                        {sym.shapes.map((sh, i) => symShape(sh, i, pick))}
                      </g>
                      {size && <text y={(Math.max(sym.w, sym.h) * unit) / 2 + 12 / zoom} textAnchor="middle" fontSize={9 / zoom} fontWeight={700} fill="#111" stroke="#fff" strokeWidth={2.5 / zoom} paintOrder="stroke" style={{ pointerEvents: 'none' }}>{size.widthMm}</text>}
                    </g>
                  )
                }
                return (
                  <g key={pt.id} transform={`translate(${pt.x}, ${pt.y})`}
                    data-sel={'plumb:' + pt.id} onMouseDown={ev => startPlumbPointDrag(ev, pt)}
                    onClick={ev => { if (tool === 'select') ev.stopPropagation() }}
                    style={{ cursor: tool === 'select' ? 'move' : 'inherit' }}>
                    {rad || source
                      ? <rect x={-r * 1.5} y={-r * 0.8} width={r * 3} height={r * 1.6} rx={r * 0.35} fill={fill} stroke={chosen ? '#fff' : '#111'} strokeWidth={(chosen ? 2.5 : 1) / zoom} opacity={0.95} />
                      : <circle r={r} fill={fill} stroke={chosen ? '#fff' : '#111'} strokeWidth={(chosen ? 2.5 : 1) / zoom} opacity={0.95} />}
                    <text textAnchor="middle" dominantBaseline="central" fontSize={8.5 / zoom} fontWeight={800} fill="#fff" style={{ pointerEvents: 'none' }}>{PLUMB_SHORT[pt.typeId] ?? '?'}</text>
                    {size && <text y={r * 2} textAnchor="middle" fontSize={9 / zoom} fontWeight={700} fill="#111" stroke="#fff" strokeWidth={2.5 / zoom} paintOrder="stroke" style={{ pointerEvents: 'none' }}>{size.widthMm}</text>}
                  </g>
                )
              })}

              {/* Kitchens — a base run as a 600mm band with its unit joints, a wall run as a dashed 350mm band, and the appliances at their size. Drag one in Select mode; the selected run shows its corners. */}
              {!hiddenPhases.has('Joinery & Fixtures') && (kitchenRunsShowing.length > 0 || kitchenPointsShowing.length > 0) && (() => {
                const mpp = project.calibration.mpp
                if (!(mpp > 0)) return null
                const live: React.CSSProperties = { cursor: tool === 'select' ? 'move' : 'inherit', pointerEvents: tool === 'select' ? undefined : 'none' }
                const eat = (ev: React.MouseEvent) => { if (tool === 'select') ev.stopPropagation() }
                const several = kitchenList.length > 1
                return (
                  <g>
                    {[...kitchenRunsShowing].sort((a, b) => (a.type === b.type ? 0 : a.type === 'base' ? -1 : 1)).map(q => {
                      const sh = runShape(q, mpp, symbolWallSides)
                      if (!sh) return null
                      const chosen = q.id === selectedKitchenId
                      const isBase = q.type === 'base'
                      const colour = isBase ? '#92400e' : '#6d28d9'
                      const d = 'M' + sh.band.map(pt => pt.x + ' ' + pt.y).join(' L') + 'Z'
                      let li = 0, ll = -1
                      sh.centre.forEach((pt, i) => { if (i === 0) return; const l = Math.hypot(pt.x - sh.centre[i - 1].x, pt.y - sh.centre[i - 1].y); if (l > ll) { ll = l; li = i - 1 } })
                      const a = sh.centre[li], b = sh.centre[li + 1]
                      let turn = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
                      if (turn > 90) turn -= 180
                      if (turn < -90) turn += 180
                      // the words sit in the room just past the base units' depth, clear of the appliances; the wall run's a line further out
                      const out = 0.6 / mpp - sh.depth / 2 + (isBase ? 9 : 21) / zoom
                      const dl = Math.hypot(b.x - a.x, b.y - a.y) || 1
                      const nx = (-(b.y - a.y) / dl) * sh.side, ny = ((b.x - a.x) / dl) * sh.side
                      const words = `${several ? (kitchenList.find(k => k.id === q.kitchenId)?.name || 'Kitchen') + ' · ' : ''}${RUN_LABEL[q.type]} ${(pathLengthPx(q.points) * mpp).toFixed(2)}m`
                      return (
                        <g key={q.id} data-kitchen-run={q.type}>
                          <path d={d} fill={colour} fillOpacity={isBase ? 0.2 : 0.07} stroke={chosen ? SEL_COLOUR : colour} strokeWidth={(chosen ? 2.5 : 1.5) / zoom} strokeDasharray={isBase ? undefined : `${6 / zoom} ${4 / zoom}`} strokeLinejoin="round"
                            style={live} data-sel={'krun:' + q.id} onMouseDown={ev => startKitchenDrag(ev, q.id)} onClick={eat}>
                            <title>{words}</title>
                          </path>
                          {isBase && sh.joints.map(([p0, p1], i) => <line key={i} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke={colour} strokeWidth={1 / zoom} opacity={0.7} style={{ pointerEvents: 'none' }} />)}
                          <text transform={`translate(${(a.x + b.x) / 2 + nx * out} ${(a.y + b.y) / 2 + ny * out}) rotate(${turn.toFixed(1)})`} dominantBaseline="central" textAnchor="middle" fontSize={9.5 / zoom} fontWeight={800} fill={colour} stroke="#fff" strokeWidth={2.5 / zoom} paintOrder="stroke" style={{ pointerEvents: 'none' }}>{words}</text>
                        </g>
                      )
                    })}
                    {/* tall units underneath, a hood over the top (see-through, so the hob under it shows and can be picked) */}
                    {[...kitchenPointsShowing].sort((a, b) => (a.kind === 'tall' ? 0 : a.kind === 'hood' ? 2 : 1) - (b.kind === 'tall' ? 0 : b.kind === 'hood' ? 2 : 1)).map(q => {
                      const k = KITCHEN_ITEM_BY_ID[q.kind]
                      if (!k) return null
                      const chosen = q.id === selectedKitchenId
                      // at its real size on the plan, never under about 18 screen pixels across
                      const grow = Math.max(1, 18 / zoom / (k.widthMm / 1000 / mpp))
                      // an appliance inside a tall unit is drawn smaller, so the tall unit shows round it
                      const inside = q.kind !== 'tall' && kitchenPointsShowing.some(t => t.kind === 'tall' && Math.hypot(t.x - q.x, t.y - q.y) * mpp <= IN_TALL_M) ? 0.72 : 1
                      const w = (k.widthMm / 1000 / mpp) * grow * inside, h = (k.depthMm / 1000 / mpp) * grow * inside
                      const overOther = q.kind === 'hood' && kitchenPointsShowing.some(o => o.kind !== 'hood' && Math.hypot(o.x - q.x, o.y - q.y) * mpp <= 0.4)
                      const turn = itemAngle(q, kitchenRunsShowing, mpp)
                      return (
                        <g key={q.id} data-sel={'kpt:' + q.id} data-kitchen-item={q.kind} transform={`translate(${q.x}, ${q.y}) rotate(${turn.toFixed(1)})`} onMouseDown={ev => startKitchenDrag(ev, q.id)} onClick={eat} style={live}>
                          <title>{k.label}</title>
                          <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={q.kind === 'hood' ? (overOther ? 'none' : 'rgba(255,255,255,0.7)') : '#fff'} stroke="#334155" strokeWidth={(q.kind === 'hood' ? 2 : 1.4) / zoom} strokeDasharray={q.kind === 'hood' ? `${4 / zoom} ${3 / zoom}` : undefined} />
                          {q.kind === 'hob' && [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => <circle key={i + ',' + j} cx={i * w * 0.24} cy={j * h * 0.24} r={Math.min(w, h) * 0.13} fill="none" stroke="#334155" strokeWidth={1 / zoom} />)}
                          {q.kind === 'sink' && <rect x={-w * 0.36} y={-h * 0.34} width={w * 0.72} height={h * 0.68} rx={Math.min(w, h) * 0.16} fill="#dbeafe" stroke="#334155" strokeWidth={1 / zoom} />}
                          {chosen && <rect x={-w / 2 - 3 / zoom} y={-h / 2 - 3 / zoom} width={w + 6 / zoom} height={h + 6 / zoom} fill="none" stroke={SEL_COLOUR} strokeWidth={1.5 / zoom} strokeDasharray={`${4 / zoom} ${3 / zoom}`} />}
                          {q.kind !== 'hob' && !overOther && <text textAnchor="middle" dominantBaseline="central" fontSize={Math.min(10 / zoom, (w * 0.9) / (k.short.length * 0.68))} fontWeight={800} fill="#0f172a" style={{ pointerEvents: 'none' }}>{k.short}</text>}
                        </g>
                      )
                    })}
                    {tool === 'select' && kitchenRunsShowing.filter(q => q.id === selectedKitchenId).map(q => q.points.map((pt, vi) => (
                      <circle key={q.id + vi} cx={pt.x} cy={pt.y} r={(coarse ? 11 : 5) / zoom} fill="#fff" stroke={SEL_COLOUR} strokeWidth={1.5 / zoom} style={{ cursor: 'crosshair' }} onMouseDown={ev => startKitchenVertexDrag(ev, q.id, vi)} onClick={ev => ev.stopPropagation()} />
                    )))}
                  </g>
                )
              })()}

              {/* Drainage chambers, manholes, gullies and connections — each drawn as its symbol at the size of the real thing (never under about 16 screen pixels across), with its reference. Drag one in Select mode to move it. */}
              {!hiddenPhases.has('Drainage & Services') && drainShowing.map(pt => {
                const k = DRAIN_ITEMS[pt.kind]
                if (!k) return null
                const chosen = pt.id === selectedDrainPointId
                const colour = DRAIN_GROUP_COLOUR[k.group]
                const sym = drainSymbol(pt.kind)
                const mpp = project.calibration.mpp
                const name = pt.ref + ' · ' + k.word[0] + (pt.where ? ' · ' + pt.where : '')
                const unit = sym ? Math.max(0.01 / mpp, 16 / (zoom * Math.max(sym.w, sym.h))) : 1
                const half = sym ? (Math.max(sym.w, sym.h) * unit) / 2 : 10 / zoom
                return (
                  <g key={pt.id} transform={`translate(${pt.x}, ${pt.y})`}
                    data-sel={'drain:' + pt.id} onMouseDown={ev => startDrainPointDrag(ev, pt)}
                    onClick={ev => { if (tool === 'select') ev.stopPropagation() }}
                    style={{ cursor: tool === 'select' ? 'move' : 'inherit' }}>
                    <title>{name}</title>
                    {sym ? (
                      <g transform={`scale(${unit})`}>
                        <rect x={-sym.w / 2 - 2} y={-sym.h / 2 - 2} width={sym.w + 4} height={sym.h + 4} fill="transparent" stroke="none" />
                        {chosen && <rect x={-sym.w / 2 - 2.5} y={-sym.h / 2 - 2.5} width={sym.w + 5} height={sym.h + 5} rx={3} fill="none" stroke={SEL_COLOUR} strokeWidth={1.2} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
                        {sym.shapes.map((sh, i) => symShape(sh, i, chosen ? SEL_COLOUR : undefined, colour))}
                      </g>
                    ) : <circle r={10 / zoom} fill={colour} stroke={chosen ? '#fff' : '#111'} strokeWidth={(chosen ? 2.5 : 1) / zoom} opacity={0.95} />}
                    <text y={half + 11 / zoom} textAnchor="middle" fontSize={9.5 / zoom} fontWeight={800} fill={colour} stroke="#fff" strokeWidth={2.5 / zoom} paintOrder="stroke" style={{ pointerEvents: 'none' }}>{pt.ref}</text>
                  </g>
                )
              })}

              {/* Vertex handles — rendered above all elements when an element is selected.
                  Shown in ALL tool modes so the user can immediately adjust a just-drawn
                  element without having to switch to select mode first.
                  Both onMouseDown AND onClick stop propagation so clicks never leak to
                  handleSvgClick (which would add a draw point in line/polygon mode). */}
              {selectedId && (() => {
                const el = project.elements.find(e => e.id === selectedId)
                if (!el || !onActiveSheet(el, project) || !onActiveLevel(el, project)) return null
                if (hiddenPhases.has(el.phase)) return null   // hide handles when phase is toggled off
                const handles = getElVertexHandles(el)
                const hr  = (coarse ? 11 : 5) / zoom    // handle radius — stays constant screen size (a fingertip is wider than a mouse pointer)
                const hsw = 1.5 / zoom  // stroke width
                return handles.map((h, i) => (
                  <circle
                    key={`vh-${el.id}-${i}`}
                    cx={h.x}
                    cy={h.y}
                    r={hr}
                    fill="#fff"
                    stroke={el.color}
                    strokeWidth={hsw}
                    style={{ cursor: tool === 'select' ? 'crosshair' : 'default', pointerEvents: tool === 'select' ? undefined : 'none' }}
                    onMouseDown={ev => {
                      if (tool !== 'select') return   // don't intercept during drawing
                      ev.stopPropagation()
                      const svgRect = svgRef.current!.getBoundingClientRect()
                      const ptX = (ev.clientX - svgRect.left - panOffset.x) / zoom
                      const ptY = (ev.clientY - svgRect.top  - panOffset.y) / zoom
                      dragRef.current = {
                        id: el.id,
                        startSvgX: ptX,
                        startSvgY: ptY,
                        origPoints: [...el.points],
                        vertexIndex: i,
                        links: linksForDrag(el, i, ev.altKey),
                      }
                      setIsDraggingEl(true)
                    }}
                    onClick={ev => { if (tool === 'select') ev.stopPropagation() }}
                  />
                ))
              })()}

              {/* Construction guides, the shape being drawn, the calibration and measure tools and the snap marker: on-screen helpers, never printed (data-print-hide) */}
              <g data-print-hide="1">
                {renderGuides()}
                {renderGuideGhost()}
                {renderGhost()}
                {renderCalibGhost()}
                {renderMeasure()}
                {renderSnapMarker()}
              </g>

            </g>

            {/* Fixed UI — outside transform group so it stays at screen position */}

            {/* Scale indicator */}
            {(() => {
              const mpp = (project.calibration.mpp || DEFAULT_MPP) / zoom
              const pxPer5m = 5 / mpp
              const barW = Math.min(Math.max(pxPer5m, 30), 150)
              const realM = barW * mpp
              const x = svgSize.w - barW - 20
              const y = svgSize.h - 30
              return (
                <g>
                  <line x1={x} y1={y} x2={x + barW} y2={y} stroke="#4a6a4a" strokeWidth={2} />
                  <line x1={x} y1={y - 4} x2={x} y2={y + 4} stroke="#4a6a4a" strokeWidth={1.5} />
                  <line x1={x + barW} y1={y - 4} x2={x + barW} y2={y + 4} stroke="#4a6a4a" strokeWidth={1.5} />
                  <text x={x + barW / 2} y={y - 7} textAnchor="middle" fontSize={10}
                    fill="#6a8a6a" fontFamily="monospace">{fmtM(realM)}</text>
                </g>
              )
            })()}
          </svg>

          {/* ── Layers panel — top of canvas, only shown when there are drawn elements ── */}
          {(() => {
            const drawnPhases = livePhaseNames.filter(ph => elementsOnActiveSheet(project).some(el => el.phase === ph))
            if (drawnPhases.length === 0) return null
            const hiddenCount = drawnPhases.filter(ph => hiddenPhases.has(ph)).length
            return (
              <LayersPanel
                drawnPhases={drawnPhases}
                hiddenPhases={hiddenPhases}
                phaseColors={PHASE_COLORS}
                onToggle={togglePhaseVisibility}
                onShowAll={() => setHiddenPhases(new Set())}
                onHideAll={() => setHiddenPhases(new Set(drawnPhases))}
                darkMode={darkMode}
                hiddenCount={hiddenCount}
              />
            )
          })()}

          {/* Calibration overlay hint */}
          {calibDrawing && !showCalib && (
            <div style={{
              position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)',
              background: 'var(--to-panel)', border: '2px solid var(--to-active-bd)', borderRadius: 8,
              padding: '10px 20px', color: 'var(--to-text)', fontSize: 13, fontWeight: 600,
              display: 'flex', alignItems: 'center', gap: 12, zIndex: 10,
              boxShadow: '0 4px 20px rgba(0,0,0,0.25)',
            }}>
              <span style={{ fontSize: 18 }}>📏</span>
              <span>
                {calibPts.length === 0
                  ? 'Click the START of a known dimension on the plan'
                  : 'Click the END of the known dimension'}
              </span>
              <span style={{ fontSize: 12, color: 'var(--to-muted)', marginLeft: 4 }}>
                ({calibPts.length}/2 points)
              </span>
              <button
                onClick={() => { setCalibDrawing(false); setCalibPts([]) }}
                style={{ background: 'none', border: '1px solid var(--to-btn-bd)', borderRadius: 4,
                  color: 'var(--to-muted)', fontSize: 11, cursor: 'pointer', padding: '2px 8px', marginLeft: 4 }}
              >
                Cancel
              </button>
            </div>
          )}

          {/* Status bar */}
          <div style={{
            position: 'absolute', bottom: 0, left: 0, right: 0, height: 22,
            background: 'var(--to-panel)', borderTop: '1px solid var(--to-border)',
            display: 'flex', alignItems: 'center', padding: '0 10px', gap: 16,
            fontSize: 11, color: 'var(--to-muted)',
          }}>
            <span>Tool: <strong style={{ color: tool === 'floor' ? '#f39c12' : 'var(--to-text)' }}>{
              calibDrawing ? '📏 CALIBRATING' :
              (kitchenDraw && tool === 'line') ? `Drawing the kitchen ${RUN_LABEL[kitchenDraw].toUpperCase()}: click along the wall, once at each corner, double-click to finish` :
              tool === 'symbol' ? (symbolPlacing ? `Place a ${LAYOUT_SYMBOL_BY_ID[symbolTypeId]?.label.toLowerCase()} (click the plan)` : 'Symbols: pick one in the panel') :
              tool === 'kitchen' ? `Place a ${KITCHEN_ITEM_BY_ID[kitchenKind].label.toLowerCase()} (click the plan)` :
              (pipeDraw && tool === 'line') ? 'Drawing a HEATING PIPE: start on the boiler or a radiator, click each bend, double-click to finish (the ends snap to radiators and pipes)' :
              (roomDraw === 'edge' && tool === 'line') ? 'Closing a room: click one side of the opening, then the other (it is not a wall)' :
              (roomDraw && tool === 'rect') ? 'Drawing a ROOM: click two corners (or type the size)' :
              (roomDraw && tool === 'polygon') ? 'Drawing a ROOM: click each corner, double-click to finish' :
              tool === 'select' ? 'Select' :
              tool === 'line' ? 'Line / Polyline (dbl-click to finish)' :
              tool === 'rect' ? 'Rectangle (click start, click finish)' :
              tool === 'measure' ? 'Measure (click along the route, dbl-click to finish: nothing is saved)' :
              tool === 'guide' ? 'Guides: lines your drawing snaps to (nothing here is priced)' :
              tool === 'click' ? 'Click to place an item' :
              tool === 'electric' ? 'Place electrical points' :
              tool === 'plumb' ? 'Place plumbing fittings and radiators' :
              tool === 'drain' ? 'Place drainage chambers, manholes and gullies' :
              tool === 'opening' ? (activePhase === 'Structural Frame' ? 'Place a structural opening (click a wall)' : 'Place windows and doors (click a wall)') :
              tool === 'room' ? 'Rooms (click a room to name it)' :
              tool === 'join' ? (joinFirst ? 'Join Corner: now click the other wall' : 'Join Corner: click one wall near the corner') :
              tool === 'floor' ? `⬛ Floor — ${FLOOR_MAKEUPS.find(m => m.id === activeFloorMakeup)?.name} (${floorDrawMode === 'rect' ? 'click two corners' : 'click points, dbl-click to close'})` :
              'Polygon (dbl-click to close)'
            }</strong></span>
            <span>Phase: <strong style={{ color: PHASE_COLORS[activePhase] }}>{activePhase}</strong></span>
            <span>Scale: <strong style={{ color: 'var(--to-text)' }}>{project.calibration.label || '—'}</strong></span>
            <span>Zoom: <strong style={{ color: 'var(--to-text)' }}>{Math.round(zoom * 100)}%</strong></span>
            <span style={{ color: 'var(--to-dim)' }}>Scroll to zoom · Space+drag or middle-mouse to pan</span>
            <span>x: {Math.round(mousePos.x)}, y: {Math.round(mousePos.y)}</span>
            {selectedId && <span style={{ color: '#f1c40f' }}>Selected — press Delete to remove · arrow keys move it 10 mm (Shift 100, Ctrl 1)</span>}
            {isDrawing && drawPoints.length > 0 && (
              <span style={{ color: 'var(--to-text)' }}>
                {drawPoints.length} point{drawPoints.length !== 1 ? 's' : ''}
                {tool !== 'rect' ? ' — dbl-click to finish' : ' — click to finish'}
              </span>
            )}
          </div>
        </div>

        {/* Toolbars docked to the right */}
        {!coarse && toolbarsOn(toolbars, 'right').length > 0 && (
          <div onContextMenu={openTbMenuHere} style={{ display: 'flex', flexDirection: 'column', flexWrap: 'wrap', alignContent: 'flex-start', gap: 6, padding: 6, background: 'var(--to-panel)', borderLeft: '1px solid var(--to-border)', flexShrink: 0, maxHeight: '100%' }}>{tbZone('right')}</div>
        )}

        {/* Right panel */}
        <div style={{
          width: coarse ? 'min(420px, 62vw)' : 300, background: 'var(--to-panel)', borderLeft: '1px solid var(--to-border)',
          display: (coarse ? tabPanel : panelOpen) ? 'flex' : 'none', flexDirection: 'column', flexShrink: 0,
          ...(coarse ? { position: 'absolute' as const, right: 0, top: 0, bottom: 0, zIndex: 12, boxShadow: '-6px 0 20px rgba(0,0,0,0.35)' } : {}),
        }}>
          {coarse && (
            <div style={{ display: 'flex', alignItems: 'center', padding: '6px 8px', borderBottom: '1px solid var(--to-border)', flexShrink: 0 }}>
              <div style={{ flex: 1, fontWeight: 700, fontSize: 14 }}>{panelMode === 'schedule' ? 'Schedule' : 'Properties'}</div>
              <button type="button" aria-label="Close" onClick={() => setTabPanel(false)} style={{ ...btnStyle, minWidth: 48, minHeight: 44, fontSize: 18 }}>✕</button>
            </div>
          )}
          {/* Panel tabs */}
          <div style={{ display: 'flex', borderBottom: '1px solid var(--to-border)', flexShrink: 0 }}>
            {(['schedule', 'properties'] as PanelMode[]).map(m => (
              <button
                key={m}
                onClick={() => setPanelMode(m)}
                style={{
                  flex: 1, padding: '9px 0', background: panelMode === m ? 'var(--to-hover)' : 'transparent',
                  border: 'none', borderBottom: panelMode === m ? '2px solid var(--to-active-bd)' : '2px solid transparent',
                  color: panelMode === m ? 'var(--to-text)' : 'var(--to-muted)', fontSize: 12, cursor: 'pointer',
                  fontFamily: 'inherit', fontWeight: panelMode === m ? 700 : 400,
                }}
              >
                {m === 'schedule' ? `📋 Schedule (${project.items.filter(it => !wdItemEmpty(it)).length})` : '✏️ Properties'}
              </button>
            ))}
          </div>

          <div style={{ flex: 1, overflowY: 'auto' }}>
            {panelMode === 'schedule' ? renderSchedule() : renderProperties()}
          </div>
        </div>
      </div>

      {/* ── Calibration dialog ─────────────────────────────────────────────── */}
      {showCalib && (
        <div style={{
          position: 'fixed', inset: 0, background: 'var(--to-scrim)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
        }}>
          <div style={{
            background: 'var(--to-panel)', border: '1px solid var(--to-border)', borderRadius: 10,
            padding: 28, width: 420, maxWidth: '90vw',
            boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
          }}>
            <h3 style={{ margin: '0 0 16px', color: 'var(--to-text)' }}>📏 Scale Calibration</h3>

            <div style={{ marginBottom: 16 }}>
              <label style={labelStyle}>Quick Presets</label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {SCALE_DENOMS.map(d => (
                  <button key={d} style={{ ...btnStyle, fontSize: 11 }}
                    onClick={() => {
                      setShowCalib(false)
                      applyScaleDenom(d)
                    }}>
                    {scaleLabel(d)}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--to-border)', paddingTop: 16, marginBottom: 16 }}>
              <p style={{ fontSize: 13, color: 'var(--to-link)', marginBottom: 12 }}>
                Or draw a line over a known dimension on the plan, then enter its real-world length:
              </p>

              <button
                style={{ ...btnStyle, background: '#2b5a2b', borderColor: '#4a8a4a', marginBottom: 12 }}
                onClick={() => {
                  hasPannedRef.current = false   // clear any stale pan flag before calibrating
                  setIsPanning(false)
                  setCalibDrawing(true)
                  setCalibPts([])
                  setShowCalib(false)   // close dialog so canvas is accessible
                }}
              >
                ✏️ Draw calibration line on plan
              </button>

              {calibPts.length === 2 && (
                <div style={{ fontSize: 13, color: '#4a8a4a', marginBottom: 8, fontWeight: 600 }}>
                  ✓ Line drawn — {Math.round(Math.sqrt(
                    Math.pow(calibPts[1].x - calibPts[0].x, 2) +
                    Math.pow(calibPts[1].y - calibPts[0].y, 2)
                  ))} canvas pixels. Now enter the real-world length below.
                </div>
              )}
              {calibPts.length === 0 && (
                <div style={{ fontSize: 12, color: 'var(--to-muted)', marginBottom: 8 }}>
                  No line drawn yet — click the button above, then click 2 points on the plan.
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
                <div>
                  <label style={labelStyle}>Real length (millimetres)</label>
                  <NumInput type="number" style={inputStyle} placeholder="e.g. 5000"
                    value={calibReal} onChange={e => setCalibReal(e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Label (optional)</label>
                  <input style={inputStyle} placeholder="e.g. 1:100"
                    value={calibLabel} onChange={e => setCalibLabel(e.target.value)} />
                </div>
              </div>

              <button style={{ ...btnStyle, background: '#2b5a2b', borderColor: '#4a8a4a' }}
                onClick={applyCalibration} disabled={calibPts.length < 2 || !calibReal}>
                Apply
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button style={btnStyle} onClick={() => { setShowCalib(false); setCalibDrawing(false); setCalibPts([]) }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Clear Drawings confirmation modal ───────────────────────────────── */}
      {showClearModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'var(--to-scrim)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100,
        }}>
          <div style={{
            background: 'var(--to-panel)', border: '1px solid var(--to-border)',
            borderRadius: 12, padding: 28, width: 420, maxWidth: '92vw',
            boxShadow: '0 24px 64px rgba(0,0,0,0.45)',
          }}>
            <div style={{ fontSize: 28, marginBottom: 12, textAlign: 'center' }}>🗑️</div>
            <h3 style={{ margin: '0 0 10px', color: 'var(--to-text)', textAlign: 'center', fontSize: 17 }}>
              Clear all traced drawings?
            </h3>
            <p style={{ margin: '0 0 20px', color: 'var(--to-muted)', fontSize: 13, lineHeight: 1.6, textAlign: 'center' }}>
              This will remove all drawings and measurements, but your quote, scope of works, phases, tasks and pricing will remain.
            </p>
            <div style={{
              background: darkMode ? '#1a2a1a' : '#f0fdf4',
              border: `1px solid ${darkMode ? '#2d5a2d' : '#86efac'}`,
              borderRadius: 6, padding: '8px 12px', marginBottom: 20, fontSize: 12, color: darkMode ? '#86efac' : '#166534',
            }}>
              💾 A recovery snapshot will be saved before clearing.
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={() => setShowClearModal(false)}
                style={{
                  flex: 1, padding: '10px', border: '1px solid var(--to-border)', borderRadius: 7,
                  background: 'var(--to-alt)', color: 'var(--to-text)', fontSize: 13, cursor: 'pointer', fontWeight: 600,
                }}
              >
                Cancel
              </button>
              <button
                onClick={clearDrawings}
                disabled={resetInProgress}
                style={{
                  flex: 1, padding: '10px', border: 'none', borderRadius: 7,
                  background: '#d97706', color: '#fff', fontSize: 13, cursor: 'pointer', fontWeight: 700,
                  opacity: resetInProgress ? 0.5 : 1,
                }}
              >
                Clear Drawings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Paper size: the scale presets work out real distances from it ──────────────────────────────── */}
      {showPaperModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'var(--to-scrim)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100 }}
          onClick={() => { setShowPaperModal(false); setPendingDenom(null) }}>
          <div onClick={e => e.stopPropagation()} style={{ background: 'var(--to-panel)', border: '1px solid var(--to-border)', borderRadius: 12, padding: 22, width: 420, maxWidth: '94vw', boxShadow: '0 24px 64px rgba(0,0,0,0.55)' }}>
            <h3 style={{ margin: '0 0 6px', color: 'var(--to-text)', fontSize: 17 }}>📄 What paper is this plan?</h3>
            <p style={{ margin: '0 0 14px', color: 'var(--to-muted)', fontSize: 12, lineHeight: 1.5 }}>
              A plan printed at {pendingDenom ? scaleLabel(pendingDenom) : 'a scale such as 1:100'} is only the right size on the right paper: 1mm on an A1 sheet is not the same distance as 1mm on an A3. Pick the sheet size it was drawn for, and the picture is taken as the whole sheet.
              Scanned or cropped plans may not match: check a known length with the Measure tool, or use Calibrate.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {PAPER_SIZES.map(ps => (
                <button key={ps.name} onClick={() => choosePaper(ps.name)} style={{ ...btnStyle, fontWeight: 700, padding: '8px 16px', background: paperInfoForActiveSheet()?.paper === ps.name ? 'rgba(122,181,51,0.25)' : undefined }}>
                  {ps.name}<span style={{ fontWeight: 400, fontSize: 10, marginLeft: 6, color: 'var(--to-muted)' }}>{ps.longMm}×{ps.shortMm}</span>
                </button>
              ))}
            </div>
            <div style={{ marginTop: 14, textAlign: 'right' }}>
              <button onClick={() => { setShowPaperModal(false); setPendingDenom(null) }} style={btnStyle}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Toolbars docked to the bottom (the Levels and sheets toolbar sits over the bottom of the drawing instead) */}
      {!coarse && tbZone('bottom').length > 0 && (
        <div onContextMenu={openTbMenuHere} style={{ background: 'var(--to-panel)', borderTop: '1px solid var(--to-border)', flexShrink: 0, padding: '4px 8px', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          {tbZone('bottom')}
        </div>
      )}
      {renderTbMenu()}
      {coarse && tabMenu && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'var(--to-scrim)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '56px 12px 12px' }} onClick={e => { if (e.target === e.currentTarget) setTabMenu(false) }}>
          <div style={{ background: 'var(--to-panel)', border: '1px solid var(--to-border)', borderRadius: 14, padding: 12, width: 'min(960px, 100%)', maxHeight: '86vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
              <div style={{ flex: 1, fontWeight: 700, fontSize: 15 }}>Menu: plan, scale, levels, view, files and more</div>
              <button type="button" aria-label="Close" onClick={() => setTabMenu(false)} style={{ ...btnStyle, minWidth: 48, minHeight: 44, fontSize: 18 }}>✕</button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-start' }}>
              {toolbars.filter(t => t.vis && t.id !== 'phase').map(t => renderToolbarFrame({ ...t, dock: 'top' }))}
            </div>
          </div>
        </div>
      )}

      {/* ── My Take-offs: open a saved take-off, or start a new one ─────────────────────────────────────── */}
      {showTakeoffList && (
        <div style={{ position: 'fixed', inset: 0, background: 'var(--to-scrim)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100 }}
          onClick={() => { if (!takeoffBusy) setShowTakeoffList(false) }}>
          <div onClick={e => e.stopPropagation()} style={{ background: 'var(--to-panel)', border: '1px solid var(--to-border)', borderRadius: 12, padding: 22, width: 640, maxWidth: '94vw', maxHeight: '86vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 64px rgba(0,0,0,0.55)' }}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}>
              <h3 style={{ margin: 0, color: 'var(--to-text)', fontSize: 17, flex: 1 }}>📁 My Take-offs</h3>
              <button onClick={() => setShowTakeoffList(false)} disabled={takeoffBusy} style={{ ...btnStyle, padding: '4px 10px' }}>Close</button>
            </div>
            <p style={{ margin: '0 0 12px', color: 'var(--to-muted)', fontSize: 12, lineHeight: 1.5 }}>
              Each take-off is saved to your account as you work, plan pictures included. Open one on any computer to carry on where you left off.
            </p>

            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input value={newTakeoffName} onChange={e => setNewTakeoffName(e.target.value)} placeholder="Name for a new take-off, e.g. 14 Elm Road rear extension"
                onKeyDown={e => { if (e.key === 'Enter') startNewTakeoffFromList() }} style={{ ...inputStyle, flex: 1, height: 32 }} />
              <button onClick={startNewTakeoffFromList} disabled={takeoffBusy} style={{ ...btnStyle, background: '#2563eb', color: '#fff', borderColor: '#1d4ed8', fontWeight: 600 }}>+ New take-off</button>
            </div>

            {takeoffListError && <div style={{ fontSize: 12, color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 6, padding: '6px 10px', marginBottom: 10 }}>{takeoffListError}</div>}

            <div style={{ overflowY: 'auto', flex: 1, minHeight: 80 }}>
              {takeoffList === null && !takeoffListError && <div style={{ color: 'var(--to-muted)', fontSize: 13, padding: 16, textAlign: 'center' }}>⏳ Loading your take-offs…</div>}
              {takeoffList && takeoffList.length === 0 && <div style={{ color: 'var(--to-muted)', fontSize: 13, padding: 16, textAlign: 'center' }}>Nothing saved yet. Your take-offs appear here as you work.</div>}
              {takeoffList?.map(t => {
                const current = t.id === project.id
                return (
                  <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', marginBottom: 6, borderRadius: 8, border: '1px solid ' + (current ? '#7ab533' : 'var(--to-border)'), background: current ? 'rgba(122,181,51,0.10)' : 'var(--to-alt)' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--to-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {t.name}{current && <span style={{ marginLeft: 8, fontSize: 10, fontWeight: 700, color: '#7ab533', textTransform: 'uppercase' }}>open now</span>}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--to-muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {[t.clientName, t.address, t.jobType].filter(Boolean).join(' · ') || 'No customer or address yet'}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--to-muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        Changed {new Date(t.updatedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        {t.sheetNames.length > 0 && <> · {t.sheetNames.length} sheet{t.sheetNames.length === 1 ? '' : 's'}: {t.sheetNames.join(', ')}</>}
                      </div>
                    </div>
                    <button onClick={() => openSavedTakeoff(t.id)} disabled={takeoffBusy} style={{ ...btnStyle, background: current ? 'transparent' : '#2563eb', color: current ? 'var(--to-text)' : '#fff', borderColor: current ? 'var(--to-border)' : '#1d4ed8', fontWeight: 600 }}>{current ? 'Keep working' : 'Open'}</button>
                    <button onClick={() => deleteSavedTakeoff(t)} disabled={takeoffBusy} title="Delete this take-off" style={{ ...btnStyle, color: '#e74c3c', borderColor: '#5a1a1a', padding: '6px 9px' }}>🗑</button>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── Reset Takeoff confirmation modal ─────────────────────────────────── */}
      {showResetModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'var(--to-scrim)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100,
        }}>
          <div style={{
            background: 'var(--to-panel)', border: '1px solid #5a1a1a',
            borderRadius: 12, padding: 28, width: 460, maxWidth: '92vw',
            boxShadow: '0 24px 64px rgba(0,0,0,0.55)',
          }}>
            <div style={{ fontSize: 28, marginBottom: 12, textAlign: 'center' }}>⚠️</div>
            <h3 style={{ margin: '0 0 10px', color: '#e74c3c', textAlign: 'center', fontSize: 17 }}>
              Reset entire takeoff?
            </h3>
            <p style={{ margin: '0 0 16px', color: 'var(--to-muted)', fontSize: 13, lineHeight: 1.6, textAlign: 'center' }}>
              This will remove all drawings, measurements, quantities, quote links, scope items, AI-generated data and schedules connected to this takeoff.
            </p>
            <p style={{ margin: '0 0 20px', color: 'var(--to-muted)', fontSize: 13, lineHeight: 1.6, textAlign: 'center' }}>
              A recovery snapshot will be created before the reset.
            </p>
            <div style={{
              background: darkMode ? '#1a2a1a' : '#f0fdf4',
              border: `1px solid ${darkMode ? '#2d5a2d' : '#86efac'}`,
              borderRadius: 6, padding: '8px 12px', marginBottom: 20, fontSize: 12, color: darkMode ? '#86efac' : '#166534',
            }}>
              💾 Recovery snapshot saved automatically. Project name, address and calibration are preserved.
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={() => setShowResetModal(false)}
                style={{
                  flex: 1, padding: '10px', border: '1px solid var(--to-border)', borderRadius: 7,
                  background: 'var(--to-alt)', color: 'var(--to-text)', fontSize: 13, cursor: 'pointer', fontWeight: 600,
                }}
              >
                Cancel
              </button>
              <button
                onClick={resetTakeoff}
                disabled={resetInProgress}
                style={{
                  flex: 1, padding: '10px', border: 'none', borderRadius: 7,
                  background: '#c0392b', color: '#fff', fontSize: 13, cursor: 'pointer', fontWeight: 700,
                  opacity: resetInProgress ? 0.5 : 1,
                }}
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Construction Layer Editor modal ───────────────────────────────── */}
      {layerModal && (() => {
        const { layer, makeup, item: lmItem, area, perim, accent } = layerModal
        const { qty: cq, unit: cu } = calcLayerQty(
          layer, area, perim,
          (lmItem.floorLayerThicknesses ?? {})[layer.id] || undefined,
        )
        return (
          <ConstructionLayerModal
            layer={layer}
            makeup={makeup}
            item={lmItem}
            calcQty={cq}
            calcUnit={cu}
            darkMode={darkMode}
            accentColor={accent}
            labourTrades={labourTrades}
            onSaveToTakeoff={(costs, toggleEnabled, thicknessMm) => {
              const updItem: typeof lmItem = {
                ...lmItem,
                layerCosts: { ...(lmItem.layerCosts ?? {}), [layer.id]: costs },
                ...(toggleEnabled  !== undefined && { floorLayerToggles:     { ...(lmItem.floorLayerToggles     ?? {}), [layer.id]: toggleEnabled  } }),
                ...(thicknessMm    !== undefined && { floorLayerThicknesses:  { ...(lmItem.floorLayerThicknesses  ?? {}), [layer.id]: thicknessMm    } }),
              }
              saveItemEdit(updItem)
              // keep modal open, update its reference item
              setLayerModal(m => m ? { ...m, item: updItem } : m)
            }}
            onSaveToBO={async (costs) => {
              if (!userId) throw new Error('Not signed in')
              await saveLayerCostToBackOffice(userId, lmItem, layer, makeup, costs)
            }}
            onClose={() => setLayerModal(null)}
          />
        )
      })()}

      {/* ── Adding a plan: from this computer or from a customer's files ───── */}
      {printOpen && (
        <TakeoffPrintDialog
          options={printOpts} onOptions={changePrintOpts}
          hasScale={project.sheets?.find(s => s.id === activeSheetId)?.scaleSet !== false}
          hasLevels={(project.levels?.length ?? 0) > 0} hasPlan={!!canvasImgSize}
          userId={userId} projectId={project.id}
          quotes={savedQuotes.filter(q => q.status !== 'deleted' && q.status !== 'archived' && q.quoteSource !== 'quick').sort((a, b) => (a.id === project.quoteId ? -1 : b.id === project.quoteId ? 1 : String(b.lastEdited).localeCompare(String(a.lastEdited)))).map(q => ({ id: q.id, label: [q.ref, q.title || q.customer?.name].filter(Boolean).join(' · ') }))}
          linkedQuoteId={project.quoteId}
          buildPdf={buildPrintPdf} onClose={() => setPrintOpen(false)}
        />
      )}
      {sendChooser && (() => {
        // only quotes that can take a take-off: not deleted, filed or accepted (locked), and not a Quick Quote (one lump sum)
        const term = sendQuoteSearch.trim().toLowerCase()
        const list = savedQuotes
          .filter(q => q.status !== 'deleted' && q.status !== 'accepted' && q.status !== 'archived' && q.quoteSource !== 'quick')
          .filter(q => !term || [q.ref, q.title, q.customer?.name, q.customer?.address].join(' ').toLowerCase().includes(term))
          .sort((a, b) => String(b.lastEdited).localeCompare(String(a.lastEdited)))
        return (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={e => { if (e.target === e.currentTarget) setSendChooser(false) }}>
            <div style={{ background: 'var(--to-panel, #fff)', color: 'var(--to-text, #1e293b)', border: '1px solid var(--to-border, #e2e8f0)', borderRadius: 10, width: 'min(460px, 94vw)', padding: 18, boxShadow: '0 12px 48px rgba(0,0,0,0.4)' }}>
              <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 14, flex: 1 }}>Send this take-off to…</div>
                <button onClick={() => setSendChooser(false)} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: 'inherit', lineHeight: 1 }} aria-label="Close">×</button>
              </div>
              <button onClick={() => { setSendChooser(false); sendToQuote(false) }} style={{ ...btnStyle, display: 'block', width: '100%', textAlign: 'left', padding: '12px 14px', marginBottom: 12, fontSize: 13, background: '#2563eb', color: '#fff', borderColor: '#1d4ed8' }}>
                📄 A new quote<div style={{ fontSize: 11, opacity: 0.85, fontWeight: 400, marginTop: 2 }}>Starts a fresh quote from this take-off</div>
              </button>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>or add it to a saved quote</div>
              <div style={{ fontSize: 11, opacity: 0.75, marginBottom: 8 }}>What is already in the quote stays. Where the quote has the same sub-phase you are asked to keep both or replace, and a copy of the quote is saved first.</div>
              <input value={sendQuoteSearch} onChange={e => setSendQuoteSearch(e.target.value)} placeholder="Search by reference, customer or job name" style={{ width: '100%', boxSizing: 'border-box', fontSize: 12, padding: '6px 8px', marginBottom: 8, background: 'var(--to-bg, #fff)', color: 'inherit', border: '1px solid var(--to-border, #e2e8f0)', borderRadius: 5, fontFamily: 'inherit' }} />
              <div style={{ maxHeight: 260, overflowY: 'auto', border: '1px solid var(--to-border, #e2e8f0)', borderRadius: 6 }}>
                {list.length === 0 && <div style={{ padding: 12, fontSize: 12, opacity: 0.7 }}>{savedQuotes.length === 0 ? 'No saved quotes yet.' : 'No saved quote matches. Accepted quotes, filed quotes and Quick Quotes cannot take a take-off.'}</div>}
                {list.slice(0, 40).map(q => (
                  <button key={q.id} onClick={() => sendToSavedQuote(q)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', background: 'transparent', color: 'inherit', border: 'none', borderBottom: '1px solid var(--to-border, #e2e8f0)', cursor: 'pointer', fontFamily: 'inherit' }}>
                    <div style={{ fontSize: 12, fontWeight: 700 }}>{q.ref}{q.customer?.name ? ' · ' + q.customer.name : ''}</div>
                    <div style={{ fontSize: 11, opacity: 0.75 }}>{[q.title, q.status].filter(Boolean).join(' · ')}{q.lastEdited ? ' · edited ' + String(q.lastEdited).slice(0, 10) : ''}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )
      })()}

      {planChooserOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={e => { if (e.target === e.currentTarget) { setPlanChooserOpen(false); setBlankForm(null) } }}>
          <div style={{ background: 'var(--to-panel, #fff)', color: 'var(--to-text, #1e293b)', border: '1px solid var(--to-border, #e2e8f0)', borderRadius: 10, width: 'min(420px, 92vw)', padding: 18, boxShadow: '0 12px 48px rgba(0,0,0,0.4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ fontWeight: 700, fontSize: 14, flex: 1 }}>{project.sheets?.length ? 'Add a plan' : 'Load a plan'}</div>
              <button onClick={() => setPlanChooserOpen(false)} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: 'inherit', lineHeight: 1 }} aria-label="Close">×</button>
            </div>
            <button onClick={() => { setPlanChooserOpen(false); fileInputRef.current?.click() }} style={{ ...btnStyle, display: 'block', width: '100%', textAlign: 'left', padding: '12px 14px', marginBottom: 8, fontSize: 13 }}>
              💻 From this computer<div style={{ fontSize: 11, opacity: 0.7, fontWeight: 400, marginTop: 2 }}>A picture or PDF from your own folders</div>
            </button>
            <button onClick={() => { setPlanChooserOpen(false); setFilePickerOpen(true) }} style={{ ...btnStyle, display: 'block', width: '100%', textAlign: 'left', padding: '12px 14px', fontSize: 13 }}>
              📁 From a customer's files<div style={{ fontSize: 11, opacity: 0.7, fontWeight: 400, marginTop: 2 }}>Files on their contact card, quotes and jobs</div>
            </button>
            <button onClick={() => setBlankForm(f => f ?? { paper: 'A1', denom: 50, name: '' })} style={{ ...btnStyle, display: 'block', width: '100%', textAlign: 'left', padding: '12px 14px', marginTop: 8, fontSize: 13, ...(blankForm ? { borderColor: 'var(--to-active-bd)' } : {}) }}>
              ⬜ A blank sheet<div style={{ fontSize: 11, opacity: 0.7, fontWeight: 400, marginTop: 2 }}>Draw a plan from scratch at a scale you choose, with no picture behind it</div>
            </button>
            {blankForm && (() => {
              const paper = PAPER_SIZES.find(x => x.name === blankForm.paper)
              const fieldStyle: React.CSSProperties = { width: '100%', boxSizing: 'border-box', fontSize: 12, padding: '5px 7px', background: 'var(--to-bg, #fff)', color: 'inherit', border: '1px solid var(--to-border, #e2e8f0)', borderRadius: 5, fontFamily: 'inherit' }
              return (
                <div style={{ marginTop: 10, padding: 12, border: '1px solid var(--to-border, #e2e8f0)', borderRadius: 8 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <label style={{ fontSize: 11 }}>Paper<select value={blankForm.paper} onChange={e => setBlankForm({ ...blankForm, paper: e.target.value })} style={fieldStyle}>{PAPER_SIZES.map(x => <option key={x.name} value={x.name}>{x.name}</option>)}</select></label>
                    <label style={{ fontSize: 11 }}>Scale<select value={blankForm.denom} onChange={e => setBlankForm({ ...blankForm, denom: +e.target.value })} style={fieldStyle}>{SCALE_DENOMS.map(d => <option key={d} value={d}>{scaleLabel(d)}</option>)}</select></label>
                  </div>
                  <label style={{ fontSize: 11, display: 'block', marginTop: 8 }}>Name (optional)<input value={blankForm.name} onChange={e => setBlankForm({ ...blankForm, name: e.target.value })} placeholder="e.g. Ground floor" style={fieldStyle} /></label>
                  {paper && <div style={{ fontSize: 11, opacity: 0.75, marginTop: 8 }}>A {paper.name} sheet at {scaleLabel(blankForm.denom)} covers {(paper.longMm * blankForm.denom / 1000).toFixed(1)} × {(paper.shortMm * blankForm.denom / 1000).toFixed(1)} m of building. The scale is set for you, so what you draw measures right straight away.</div>}
                  <button onClick={() => createBlankSheet(blankForm)} style={{ ...btnStyle, width: '100%', justifyContent: 'center', marginTop: 10, background: '#16a34a', borderColor: '#16a34a', color: '#fff', fontWeight: 700 }}>Make the blank sheet</button>
                </div>
              )
            })()}
          </div>
        </div>
      )}
      {renderWallView()}
      {renderRoom3d()}

      <ClientFilePicker open={filePickerOpen} onClose={() => setFilePickerOpen(false)} takeoffClient={{ id: project.clientId || project.client?.id, name: project.client?.name, email: project.client?.email, phone: project.client?.phone }}
        onPick={file => { setFilePickerOpen(false); loadPlanFile(file) }} />

      {/* ── Client / Project modal ─────────────────────────────────────────── */}
      <ClientProjectModal
        open={showClientModal}
        onClose={() => setShowClientModal(false)}
        project={project}
        onSave={updated => { setProject(prev => ({ ...prev, ...updated })) }}
        userId={userId ?? ''}
      />

      {/* ── Toast notification ─────────────────────────────────────────────── */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: 36, left: '50%', transform: 'translateX(-50%)',
          background: darkMode ? '#1e3a1e' : '#2d6a2d',
          color: '#c8f0a8', border: '1px solid #4a8a4a',
          borderRadius: 8, padding: '10px 20px', fontSize: 13, fontWeight: 600,
          boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
          zIndex: 2000, whiteSpace: 'nowrap',
          animation: 'fadeIn 0.15s ease',
          pointerEvents: 'none',
        }}>
          {toast}
        </div>
      )}
    </div>
  )
}
