/**
 * The wording of the finishes, joinery, structural and windows and doors calculators:
 *  1. an unticked MATERIAL with labour priced is only its supply (we still fit it, "the supply of X (we fit it)"); with no labour, or for plant, skips, subcontract work and fees, it stays not included;
 *  2. nothing the client supplies is worded as ours, and nothing is claimed that is not there or not priced.
 * The calculator screens are drawn on the server from a saved state, with and without Back Office trades, and the two text boxes read back.
 *
 * Run with:   npx tsx __tests__/batch2-finishes.test.ts
 */
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CalcScope } from '../components/calc-state'
import Decoration from '../components/AssemblyDecorationDemo'
import Plaster from '../components/AssemblyPlasterRoomsDemo'
import Render from '../components/AssemblyRenderDemo'
import Insulation from '../components/AssemblyWallInsulationDemo'
import TileFloor from '../components/AssemblyTileFloorDemo'
import TileWall from '../components/AssemblyTileWallDemo'
import TilePrep from '../components/AssemblyTilePrepDemo'
import TileUfh from '../components/AssemblyTileUfhDemo'
import Trim from '../components/AssemblyTrimDemo'
import Stairs from '../components/AssemblyStairsDemo'
import Kitchen from '../components/AssemblyKitchenFitDemo'
import Furniture from '../components/AssemblyFurnitureDemo'
import SecondFix from '../components/AssemblySecondFixDemo'
import Openings from '../components/AssemblyStructuralOpeningsDemo'
import Steelwork from '../components/AssemblySteelworkDemo'
import WindowsDoors from '../components/AssemblyWindowsDoorsDemo'
import { calculateDecoration, newDecoRoom, DEFAULT_DECO_SITUATIONS } from '../lib/decoration-units'
import { calculatePlaster, newPlasterRoom, DEFAULT_PLASTER_SITUATIONS } from '../lib/plaster-units'
import { calculateRender, newRenderWall, DEFAULT_RENDER_SITUATIONS } from '../lib/render-units'
import { calculateInsulation, newInsulationWall, DEFAULT_INSULATION_SITUATIONS } from '../lib/wall-insulation-units'
import { calculateTileFloor, newTileFloorRoom } from '../lib/tile-floor-units'
import { calculateTileWall, newTileWallRoom } from '../lib/tile-wall-units'
import { calculateTilePrep, newTilePrepRoom } from '../lib/tile-prep-units'
import { calculateTileUfh, newTileUfhRoom } from '../lib/tile-ufh-units'
import { DEFAULT_TILING_SITUATIONS, TILING_ROOM_KIND_BY_ID } from '../lib/tiling-common'
import { calculateTrim, newTrimRoom, TRIM_ROOM_KIND_BY_ID, DEFAULT_TRIM_SITUATIONS } from '../lib/skirting-units'
import { calculateStairs, newStaircase, DEFAULT_STAIR_SITUATIONS } from '../lib/stairs-units'
import { calculateKitchens, newKitchen, emptyUnits, emptyAppliances, DEFAULT_KITCHEN_SITUATIONS } from '../lib/kitchen-fit-units'
import { calculateFurniture, newFurnRun, DEFAULT_FURN_SITUATIONS } from '../lib/fitted-furniture-units'
import { calculateSecondFix, newSecondFixItem, DEFAULT_SECOND_FIX_SITUATIONS } from '../lib/boxing-shelving-units'
import { priceOpenings, newFullOpening, changeOpening } from '../lib/structural-openings-steel'
import { DEFAULT_STRUCTURAL_SITUATIONS } from '../lib/structural-openings-units'
import { calculateSteelwork, newMember } from '../lib/structural-steel-units'
import { calculateWindowsDoors, newOpening, defaultWork, DEFAULT_WD_SITUATIONS } from '../lib/wd-units'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const logError = console.error
console.error = (...a: unknown[]) => { if (!String(a[0]).includes('title element')) logError(...a) }

const trades = ['Painter', 'Plasterer', 'Tiler', 'Carpenter', 'Labourer', 'Bricklayer', 'Window and door fitter'].map((name, i) => ({ id: 't' + i, user_id: 'u', name, day_rate: 200, half_day_rate_override: null, markup_pct: 0, active: true, display_order: i }))
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

interface Words { short: string; full: string; all: string; page: string }
function screen(C: React.ComponentType<any>, ns: string, values: Record<string, unknown>, off: string[] = [], labour = true): Words {
  const state = JSON.parse(JSON.stringify({ ...values, disabledLayerIds: { __set: off } }))
  const html = renderToStaticMarkup(React.createElement(CalcScope, { assemblyId: 'x', initial: { id: 'x', values: { [ns]: state } }, children: () => React.createElement(C, labour ? { labourTrades: trades } : {}) }))
  const boxes = [...html.matchAll(/<textarea[^>]*>([\s\S]*?)<\/textarea>/g)].map(m => decode(m[1]))
  const short = boxes[0] ?? '', full = boxes[1] ?? ''
  return { short, full, all: `${short}\n${full}`, page: decode(html) }
}
const left = (w: Words) => (w.full.match(/Not included[^\n]*/g) ?? []).join(' ')
const promised = (w: Words) => `${w.short}\n${w.full.replace(/Not included[^\n]*/g, '')}`
const head = (w: Words) => w.full.split('\n')[0]
const has = (n: string, text: string, part: string) => t(`${n}: says "${part}"`, text.includes(part), text)
const hasNot = (n: string, text: string, part: string | RegExp) => t(`${n}: does not say ${part}`, typeof part === 'string' ? !text.includes(part) : !part.test(text), text)

interface Calc { name: string; C: React.ComponentType<any>; ns: string; values: Record<string, unknown>; lines: { id: string; category: string }[] }
/**
 * Rule 1 for one calculator: every material unticked one at a time and all together, with labour priced and without. `excluded` are the material lines that stay "not included" (skips, offcuts and the like).
 */
function ruleOne(c: Calc, excluded: RegExp = /^(skip|rubble|waste|dust|pad-spoil|galv|offcut)(?=[-|])/) {
  const materials = c.lines.filter(l => l.category === 'materials').map(l => l.id)
  const others = c.lines.filter(l => l.category !== 'materials').map(l => l.id)
  t(`${c.name}: there are material lines to untick`, materials.length > 0, c.lines)
  const plain = screen(c.C, c.ns, c.values)
  const noTrade = screen(c.C, c.ns, c.values, [], false)
  t(`${c.name}: labour makes no difference while everything is ticked`, plain.all === noTrade.all, [plain.all, noTrade.all])
  hasNot(`${c.name}: nothing unticked`, plain.all, /the supply of |supply not included|supply of .* not included/i)
  for (const id of [...materials, ...others]) {
    const w = screen(c.C, c.ns, c.values, [id])
    t(`${c.name} ${id}: words stay whole`, w.short.length > 5 && w.full.length > 5 && !/undefined|NaN|\[object|, ,|\.\.|: \.|, \./.test(w.all), w.all)
  }
  const all = screen(c.C, c.ns, c.values, materials)
  has(`${c.name}: all materials off, labour priced`, left(all), 'the supply of ')
  hasNot(`${c.name}: all materials off, labour priced, never supply and fit`, head(all), /Supply and (fit|lay|fix|hang|apply)/)
  hasNot(`${c.name}: all materials off, labour priced, short line`, all.short, /Supply and/)
  const unpriced = screen(c.C, c.ns, c.values, materials, false)
  hasNot(`${c.name}: all materials off, no labour: plain not included`, unpriced.all, /the supply of /)
  if (others.length) hasNot(`${c.name}: plant, subcontract work and fees stay not included`, screen(c.C, c.ns, c.values, others).all, /the supply of /)
  for (const id of materials.filter(i => excluded.test(i))) hasNot(`${c.name} ${id}: stays not included`, screen(c.C, c.ns, c.values, [id]).all, /the supply of /)
  const typed = screen(c.C, c.ns, { ...c.values, descriptionOverride: 'My own line', detailOverride: 'My own text' }, materials)
  t(`${c.name}: hand-typed words are kept`, typed.short === 'My own line' && typed.full === 'My own text', typed.all)
  return { plain, all, materials }
}
const pick = (ids: string[], key: string) => ids.filter(i => i.split('|')[0] === key)

// ── decoration ──
{
  const room = newDecoRoom('r1', 'Lounge', 'living')
  const values = { rooms: [room] }
  const r = calculateDecoration({ rooms: [room], jobSituationId: 'empty', situations: DEFAULT_DECO_SITUATIONS, rates: {}, towerWeeks: 0 })
  const x = ruleOne({ name: 'decoration', C: Decoration, ns: 'AssemblyDecorationDemo', values, lines: r.lines })
  const w = screen(Decoration, 'AssemblyDecorationDemo', values, pick(x.materials, 'wall-paint'))
  t('decoration: the wall paint off, short', w.short === 'Internal decoration to 1 room (Lounge): preparing and painting the walls and ceilings (supply of the wall paint not included).', w.short)
  has('decoration: still painted', w.full, '2 coats of matt emulsion to the walls')
  has('decoration: the line saying it', w.full, 'Not included: the supply of the wall paint (we apply it).')
  const dust = screen(Decoration, 'AssemblyDecorationDemo', values, pick(x.materials, 'protect'))
  has('decoration: dust sheets off, still protected', head(dust), 'Protect floors and fittings')
  has('decoration: dust sheets supply', dust.full, 'the supply of dust sheets, masking tape and caulk (we put them down)')
  const zero = { ...room, doors: 0, windows: 0, doorWork: { ...room.doorWork, paint: true }, frames: { ...room.frames, paint: true }, woodwork: { ...room.woodwork, paint: true } }
  const z = screen(Decoration, 'AssemblyDecorationDemo', { rooms: [zero] })
  t('decoration: no doors or frames claimed with none', z.short === 'Internal decoration to 1 room (Lounge): preparing and painting the walls, ceilings and skirting boards.', z.short)
  const rails = { ...room, woodwork: { ...room.woodwork, paint: true, skirtingLm: 0, architraveLm: 0, railsLm: 4 } }
  const ra = screen(Decoration, 'AssemblyDecorationDemo', { rooms: [rails] })
  t('decoration: rails only', ra.short === 'Internal decoration to 1 room (Lounge): preparing and painting the walls, ceilings and picture rails.', ra.short)
  const other = { ...room, woodwork: { ...room.woodwork, paint: true, skirtingLm: 0, architraveLm: 0, otherLm: 4 } }
  has('decoration: other woodwork alone', screen(Decoration, 'AssemblyDecorationDemo', { rooms: [other] }).short, 'walls, ceilings and woodwork.')
  const both = { ...room, woodwork: { ...room.woodwork, paint: true, railsLm: 3 } }
  has('decoration: skirting and architraves as before', screen(Decoration, 'AssemblyDecorationDemo', { rooms: [both] }).short, 'walls, ceilings and skirting boards and architraves.')
  const open = screen(Decoration, 'AssemblyDecorationDemo', { rooms: [{ ...room, protect: false }] })
  t('decoration: protection off', head(open) === 'Prepare the surfaces and paint, room by room:', open.full)
  const half = screen(Decoration, 'AssemblyDecorationDemo', { rooms: [room, { ...newDecoRoom('r2', 'Study', 'study'), protect: false }] })
  t('decoration: protection in one room', head(half) === 'Protect floors and fittings in Lounge, prepare the surfaces and paint, room by room:', half.full)
}

// ── plastering ──
{
  const room = { ...newPlasterRoom('r1', 'Kitchen', 'kitchen'), covingLm: 5, hatches: 1 }
  const values = { rooms: [room], towerWeeks: 1 }
  const r = calculatePlaster({ rooms: [room], jobSituationId: 'empty', situations: DEFAULT_PLASTER_SITUATIONS, rates: {}, towerWeeks: 1 })
  const x = ruleOne({ name: 'plaster', C: Plaster, ns: 'AssemblyPlasterRoomsDemo', values, lines: r.lines })
  const w = screen(Plaster, 'AssemblyPlasterRoomsDemo', values, pick(x.materials, 'board'))
  t('plaster: board off, short', w.short === 'Plaster and board: Kitchen (supply of the plasterboard not included).', w.short)
  has('plaster: board still fixed', w.full, 'plasterboard dot-and-dabbed to the walls and skimmed')
  has('plaster: board supply', left(w), 'the supply of the plasterboard (we fix it)')
  const make = (wall: string, ceiling: string) => screen(Plaster, 'AssemblyPlasterRoomsDemo', { rooms: [{ ...newPlasterRoom('r1', 'Kitchen', 'kitchen'), walls: { system: wall, base: 'existing' }, ceiling: { system: ceiling, base: 'existing' } }] })
  const skim = make('skim', 'skim')
  t('plaster: skim only is not "board"', skim.short === 'Plaster: Kitchen.' && head(skim) === 'Plaster the rooms below, to a finish ready for decoration.' && skim.full.includes('New plaster needs time to dry'), skim.all)
  const tape = make('tape-joint', 'tape-joint')
  t('plaster: tape and joint only is not "plaster"', tape.short === 'Board: Kitchen.' && !/New plaster/.test(tape.full), tape.all)
  const open = screen(Plaster, 'AssemblyPlasterRoomsDemo', { rooms: [{ ...room, protect: false }] })
  hasNot('plaster: protection off', open.full, /protected|covered/i)
  const occ = screen(Plaster, 'AssemblyPlasterRoomsDemo', { rooms: [{ ...room, protect: false }], jobSituationId: 'occupied' })
  hasNot('plaster: protection off, occupied', occ.full, /protected|covered/i)
  const half = screen(Plaster, 'AssemblyPlasterRoomsDemo', { rooms: [room, { ...newPlasterRoom('r2', 'Study', 'study'), protect: false }] })
  has('plaster: protection in one room', half.full, 'Floors and fittings in Kitchen are protected with dust sheets while we work.')
}

// ── render ──
{
  const wall = { ...newRenderWall('w1', 'Rear'), system: 'thin-coat' as const, movementJointsLm: 3 }
  const values = { walls: [wall], scaffold: true }
  const r = calculateRender({ walls: [wall], jobSituationId: 'ground', situations: DEFAULT_RENDER_SITUATIONS, rates: {}, scaffold: true })
  const x = ruleOne({ name: 'render', C: Render, ns: 'AssemblyRenderDemo', values, lines: r.lines })
  const w = screen(Render, 'AssemblyRenderDemo', values, pick(x.materials, 'silicone'))
  has('render: finish off, short', w.short, '(supply of the silicone finish coat not included).')
  has('render: finish still applied', w.full, 'thin-coat silicone render on a mesh-reinforced base coat')
  has('render: finish supply', left(w), 'the supply of the silicone finish coat (we apply it)')
  const none = screen(Render, 'AssemblyRenderDemo', { walls: [{ ...newRenderWall('w1', 'Rear'), beadsLm: 0 }] })
  t('render: no beads claimed with none', head(none) === 'Render the outside walls below.', none.full)
}

// ── wall insulation ──
{
  const wall = { ...newInsulationWall('w1', 'Front'), system: 'stud-wool' as const, thicknessMm: 75, vcl: true, lathM2: 2, backingLm: 2 }
  const values = { walls: [wall] }
  const r = calculateInsulation({ walls: [wall], jobSituationId: 'empty', situations: DEFAULT_INSULATION_SITUATIONS, rates: {} })
  const x = ruleOne({ name: 'insulation', C: Insulation, ns: 'AssemblyWallInsulationDemo', values, lines: r.lines })
  const w = screen(Insulation, 'AssemblyWallInsulationDemo', values, pick(x.materials, 'vcl'))
  has('insulation: vapour layer supply', left(w), 'the supply of the vapour control layer (we fix it)')
  has('insulation: vapour layer still kept continuous', w.full, 'the vapour control layer is kept continuous')
  const novcl = screen(Insulation, 'AssemblyWallInsulationDemo', { walls: [newInsulationWall('w1', 'Front')] })
  hasNot('insulation: vapour layer not chosen', novcl.all, /vapour/i)
  has('insulation: damp check stays', novcl.full, 'the walls are checked for damp before we start.')
  const lath = screen(Insulation, 'AssemblyWallInsulationDemo', { walls: [{ ...newInsulationWall('w1', 'Front'), areaOverrideM2: 0, lathM2: 4 }] })
  t('insulation: metal lath only', lath.short === 'Work to the walls: Front.' && head(lath) === 'Work to the walls below.', lath.all)
  hasNot('insulation: metal lath only claims no insulation', promised(lath), /insulat|vapour|line the walls/i)
}

// ── floor tiling ──
{
  const room = { ...newTileFloorRoom('r1', 'Hall', 'other', { lengthM: 4, widthM: 3, doors: 1, fixedM2: 0 }, { tileId: 'medium', layoutId: 'straight' }), clientSupplies: false, sealed: true, movementJointLm: 2 }
  const values = { rooms: [room] }
  const r = calculateTileFloor({ rooms: [room], jobSituationId: 'empty', situations: DEFAULT_TILING_SITUATIONS, rates: {} })
  const x = ruleOne({ name: 'floor tiling', C: TileFloor, ns: 'AssemblyTileFloorDemo', values, lines: r.lines })
  const w = screen(TileFloor, 'AssemblyTileFloorDemo', values, pick(x.materials, 'tile'))
  t('floor tiling: tiles off, short', w.short === 'Tile the floor: Hall (supply of the tiles not included).', w.short)
  has('floor tiling: tiles supply', left(w), 'the supply of the tiles (we lay them)')
  hasNot('floor tiling: no allowance', w.full, /allowance/)
  hasNot('floor tiling: protection off', screen(TileFloor, 'AssemblyTileFloorDemo', { rooms: [{ ...room, protect: false }] }).full, /are protected|are covered/)
}

// ── wall tiling ──
{
  const kitchen = newTileWallRoom('r2', 'Kitchen', 'kitchen', 2.4, [{ id: 'z1', label: 'Worktop splashback', lengthM: 3.5, heightM: 0.6, deductM2: 0 }], { tileId: 'medium', layoutId: 'straight' })
  const bath = newTileWallRoom('r1', 'Bathroom', 'bathroom', 2.4, [{ id: 'z2', label: 'Bath surround', lengthM: 3.1, heightM: 1.8, deductM2: 0 }], { tileId: 'medium', layoutId: 'straight' })
  const room = { ...bath, clientSupplies: false, niches: 1, sealed: true }
  const r = calculateTileWall({ rooms: [room], jobSituationId: 'empty', situations: DEFAULT_TILING_SITUATIONS, rates: {} })
  const x = ruleOne({ name: 'wall tiling', C: TileWall, ns: 'AssemblyTileWallDemo', values: { rooms: [room] }, lines: r.lines })
  has('wall tiling: niche supply', left(screen(TileWall, 'AssemblyTileWallDemo', { rooms: [room] }, pick(x.materials, 'niche'))), 'the supply of niche trim and shelves (we fit them)')
  has('wall tiling: a bath as before', head(screen(TileWall, 'AssemblyTileWallDemo', { rooms: [bath] })), 'sealed with silicone at the bath, tray and corners.')
  const splash = screen(TileWall, 'AssemblyTileWallDemo', { rooms: [kitchen] })
  has('wall tiling: splashback', head(splash), 'sealed with silicone at the edges and corners.')
  hasNot('wall tiling: splashback has no bath', splash.full.replace(/Not included[^\n]*/, '').replace(/The walls are[^\n]*/, ''), /bath|tray/)
  has('wall tiling: splashback silicone off', left(screen(TileWall, 'AssemblyTileWallDemo', { rooms: [kitchen] }, ['silicone|r2'], false)), 'silicone to the edges and corners')
  has('wall tiling: bath and splashback', head(screen(TileWall, 'AssemblyTileWallDemo', { rooms: [bath, kitchen] })), 'at the bath or tray, the splashback edges and the corners.')
  hasNot('wall tiling: protection off', screen(TileWall, 'AssemblyTileWallDemo', { rooms: [{ ...bath, protect: false }] }).full, /are protected|are covered/)
}

// ── tiling preparation ──
{
  const k = TILING_ROOM_KIND_BY_ID.shower
  const base = newTilePrepRoom('r1', 'Shower', 'shower', k, [{ id: 'z9', label: 'Shower walls', lengthM: 3, heightM: 2.4, deductM2: 0, base: 'masonry', boardId: 'foam-10', tanked: true }])
  const room = { ...base, floor: { ...base.floor, levelMm: 5, cover: 'backer' as const, tanked: true }, cuffs: 1, ceiling: { kind: 'mr-board' as const, areaOverrideM2: null, boardId: 'foam-10' as const } }
  const r = calculateTilePrep({ rooms: [room], jobSituationId: 'empty', situations: DEFAULT_TILING_SITUATIONS, rates: {} })
  const x = ruleOne({ name: 'tiling preparation', C: TilePrep, ns: 'AssemblyTilePrepDemo', values: { rooms: [room] }, lines: r.lines })
  const w = screen(TilePrep, 'AssemblyTilePrepDemo', { rooms: [room] }, pick(x.materials, 'tank'))
  has('prep: membrane supply', left(w), 'the supply of the waterproofing membrane (we apply it)')
  has('prep: still waterproofed and cured', w.full, 'Waterproofing needs time to cure')
  const primer = screen(TilePrep, 'AssemblyTilePrepDemo', { rooms: [{ ...base, zones: [] }] })
  hasNot('prep: primer only has nothing to cure or dry', primer.full, /cure|compound|Waterproofing needs/)
  const level = screen(TilePrep, 'AssemblyTilePrepDemo', { rooms: [{ ...base, zones: [], floor: { ...base.floor, levelMm: 5 } }] })
  has('prep: levelling only', level.full, 'The compound needs time to dry before it is walked on: allow for this in the programme.')
  hasNot('prep: levelling only has no waterproofing', level.full, /Waterproofing needs/)
  has('prep: both as before', screen(TilePrep, 'AssemblyTilePrepDemo', { rooms: [room] }).full, 'Waterproofing needs time to cure before it is tiled, and the compound to dry before it is walked on: allow for this in the programme.')
  hasNot('prep: protection off', screen(TilePrep, 'AssemblyTilePrepDemo', { rooms: [{ ...room, protect: false }] }).full, /are protected|are covered/)
}

// ── electric underfloor heating ──
{
  const mat = { ...newTileUfhRoom('r1', 'Kitchen', 'kitchen', { lengthM: 4, widthM: 3, fixedM2: 1 }, { kit: 'mat150', insulation: '10mm' }), coverMm: 5 }
  const values = { rooms: [mat] }
  const r = calculateTileUfh({ rooms: [mat], jobSituationId: 'empty', situations: DEFAULT_TILING_SITUATIONS, rates: {}, electricianIncluded: true })
  const x = ruleOne({ name: 'electric heating', C: TileUfh, ns: 'AssemblyTileUfhDemo', values, lines: r.lines }, /^protect\|/)
  const w = screen(TileUfh, 'AssemblyTileUfhDemo', values, pick(x.materials, 'kit'))
  t('heating: kit off, short', w.short === 'Electric underfloor heating: Kitchen (supply of the heating mat or cable not included).', w.short)
  t('heating: kit off, "Lay"', head(w).startsWith('Lay electric underfloor heating'), w.full)
  has('heating: kit supply', left(w), 'the supply of the heating mat or cable (we lay it)')
  const plain = screen(TileUfh, 'AssemblyTileUfhDemo', values)
  has('heating: preparation priced is not excluded', left(plain), 'any other floor preparation under the heating')
  hasNot('heating: preparation priced is not excluded', left(plain), 'the floor preparation')
  has('heating: the circuit', plain.full, 'to a dedicated circuit protected by a 30mA RCD that is already in place for it')
  has('heating: new circuit excluded', left(plain), 'any new circuit, supply cable or consumer unit work')
  has('heating: calculator warning', plain.page, 'connects each thermostat to a dedicated circuit that is already there')
  const bare = screen(TileUfh, 'AssemblyTileUfhDemo', { rooms: [{ ...mat, insulation: 'none', primer: false, coverMm: 0 }], electricianIncluded: false })
  has('heating: nothing prepared as before', left(bare), 'the floor preparation under the heating, or any new supply cable or consumer unit work.')
  hasNot('heating: no warning without the electrician', bare.page, 'that is already there')
  const cable = screen(TileUfh, 'AssemblyTileUfhDemo', { rooms: [{ ...mat, kit: 'cable' }] })
  has('heating: cable tested', cable.full, 'The cable is tested before and after it is covered.')
  hasNot('heating: cable is not a mat', cable.all, /\bmat\b/)
}

// ── skirtings and trim ──
{
  const room = { ...newTrimRoom('r1', 'Lounge', 'living', TRIM_ROOM_KIND_BY_ID.living), externalCorners: 2, plinthBlocks: 2, doorArchSets: 1 }
  const r = calculateTrim({ rooms: [room], jobSituationId: 'empty', situations: DEFAULT_TRIM_SITUATIONS, wastePct: 10, rates: {} })
  const x = ruleOne({ name: 'trim', C: Trim, ns: 'AssemblyTrimDemo', values: { rooms: [room] }, lines: r.lines })
  const w = screen(Trim, 'AssemblyTrimDemo', { rooms: [room] }, pick(x.materials, 'skirt'))
  t('trim: skirting off, short', w.short === 'Fit skirtings, architraves and trim: Lounge (supply of skirting not included).', w.short)
  has('trim: skirting supply', left(w), 'the supply of the skirting (we fit it)')
  const client = screen(Trim, 'AssemblyTrimDemo', { rooms: [{ ...room, clientSupplies: true, skirtingId: 'oak-125', architraveId: 'oak' }] })
  t('trim: client timber, short', client.short === 'Fit skirtings, architraves and trim supplied by the client: Lounge.', client.short)
  hasNot('trim: client timber is not our supply', client.all, /Supply and fit/)
  has('trim: client raw oak', client.full, 'Raw timber is left ready for priming and finishing.')
  hasNot('trim: client raw oak is not primed', client.full, 'Primed trim')
  const mixed = screen(Trim, 'AssemblyTrimDemo', { rooms: [room, { ...room, id: 'r2', name: 'Study', clientSupplies: true }] })
  has('trim: mixed supply', mixed.short, '(the client supplies the timber for Study).')
  const plainRoom = screen(Trim, 'AssemblyTrimDemo', { rooms: [newTrimRoom('r1', 'Lounge', 'living', TRIM_ROOM_KIND_BY_ID.living)] })
  t('trim: skirting alone, no mitres or architraves', plainRoom.short === 'Supply and fit skirtings: Lounge.' && head(plainRoom) === 'Supply and fit the skirting in the rooms below, scribed to the floor and walls and fixed with adhesive and pins.', plainRoom.all)
  const dado = screen(Trim, 'AssemblyTrimDemo', { rooms: [{ ...newTrimRoom('r1', 'Lounge', 'living', TRIM_ROOM_KIND_BY_ID.living), skirting: false, railsLm: { dado: 5, picture: 0, scotia: 0 } }] })
  t('trim: dado only', dado.short === 'Supply and fit trim: Lounge.' && head(dado) === 'Supply and fit the trim in the rooms below, fixed with adhesive and pins.', dado.all)
  hasNot('trim: dado only', promised(dado), /skirting|architrave|Primed|mitred/i)
}

// ── staircases ──
{
  const stair = { ...newStaircase('s1', 'S1'), wallHandrail: true, soffitM2: 3 }
  const r = calculateStairs({ stairs: [stair], jobSituationId: 'empty', situations: DEFAULT_STAIR_SITUATIONS, rates: {} })
  const x = ruleOne({ name: 'stairs', C: Stairs, ns: 'AssemblyStairsDemo', values: { stairs: [stair] }, lines: r.lines })
  const w = screen(Stairs, 'AssemblyStairsDemo', { stairs: [stair] }, pick(x.materials, 'kit'))
  t('stairs: kit off, short', w.short === 'Staircase and balustrade: S1 (supply of the staircase not included).', w.short)
  has('stairs: kit off, fitted', w.full, 'fitted (supply not included)')
  hasNot('stairs: kit off, not supplied and fitted', w.full, 'supplied and fitted')
  has('stairs: kit supply', left(w), 'the supply of the staircase (we fit it)')
  const make = (patch: object) => screen(Stairs, 'AssemblyStairsDemo', { stairs: [{ ...newStaircase('s1', 'S1'), ...patch }] })
  const client = make({ clientSupplies: true, balClientSupplies: true })
  t('stairs: all by the client', head(client) === 'Fit the staircase and balustrade below, supplied by the client, set to the floor-to-floor height on site and fixed to the structure.', client.full)
  hasNot('stairs: all by the client, never our supply', client.all, /Supply and fit/)
  has('stairs: client balustrade only', head(make({ balClientSupplies: true })), '(fit only what the client supplies)')
  const none = make({ balSides: 0 })
  t('stairs: no balustrade, short', none.short === 'Staircase: S1.', none.short)
  hasNot('stairs: no balustrade or handrail claimed', promised(none), /balustrade and|handrail|and balustrade/i)
  has('stairs: Part K without handrails', none.full, 'The rise, going, pitch and headroom are set out to Part K')
  t('stairs: wall handrail only', make({ balSides: 0, wallHandrail: true }).short === 'Staircase and handrail: S1.')
  t('stairs: spiral', make({ kind: 'spiral' }).short === 'Staircase: S1.' && make({ kind: 'spiral' }).full.includes('pitch, headroom and handrails'))
}

// ── kitchens ──
{
  const full = { ...newKitchen('k1', 'Kitchen'), unitSupply: 'we' as const, worktopClientSupplies: false, worktopJoints: 1, upstandLm: 3, corniceLm: 3, endPanels: 2, weSupplyHandles: true, appliances: { ...emptyAppliances(), oven: 1 } }
  const r = calculateKitchens({ kitchens: [full], jobSituationId: 'empty', situations: DEFAULT_KITCHEN_SITUATIONS, rates: {} })
  const x = ruleOne({ name: 'kitchen', C: Kitchen, ns: 'AssemblyKitchenFitDemo', values: { kitchens: [full] }, lines: r.lines })
  has('kitchen: everything, as before', screen(Kitchen, 'AssemblyKitchenFitDemo', { kitchens: [full] }).full, 'Fit the kitchen below: the units set out, levelled and fixed to the walls and floor, the worktops, plinth and finishing trims, and the appliances fitted into their housings.')
  const w = screen(Kitchen, 'AssemblyKitchenFitDemo', { kitchens: [full] }, [...pick(x.materials, 'unit-wall'), ...pick(x.materials, 'worktop'), ...pick(x.materials, 'handles')])
  has('kitchen: units fitted, supply off', w.full, 'fitted (supply of the wall units not included)')
  has('kitchen: worktop fitted, supply off', w.full, '1 joint and 2 cut-outs (supply not included)')
  hasNot('kitchen: handles not supplied by us', w.full, '(supplied by us)')
  has('kitchen: unit supply', left(w), 'the supply of the wall units (we fit them)')
  has('kitchen: short', w.short, '17 units')
  const skip = screen(Kitchen, 'AssemblyKitchenFitDemo', { kitchens: [full] }, pick(x.materials, 'skip'))
  has('kitchen: skip stays not included', left(skip), 'disposal of the packaging and offcuts')
  const plain = screen(Kitchen, 'AssemblyKitchenFitDemo', { kitchens: [newKitchen('k1', 'Kitchen')] })
  t('kitchen: no trims or appliances claimed with none', head(plain) === 'Fit the kitchen below: the units set out, levelled and fixed to the walls and floor, and the worktops and plinth.', plain.full)
  const worktop = screen(Kitchen, 'AssemblyKitchenFitDemo', { kitchens: [{ ...newKitchen('k1', 'Kitchen'), units: emptyUnits() }] })
  t('kitchen: a worktop alone', head(worktop) === 'Fit the kitchen below: the worktops.', worktop.full)
  const stone = screen(Kitchen, 'AssemblyKitchenFitDemo', { kitchens: [{ ...newKitchen('k1', 'Kitchen'), worktopMaterial: 'stone' }] })
  hasNot('kitchen: stone by others has no specialist of ours', stone.full, /specialist|the worktops/)
  has('kitchen: stone by others', left(stone), 'the stone worktop by others')
  has('kitchen: stone by others, short', stone.short, '7m of worktop by others')
  has('kitchen: stone ours as before', screen(Kitchen, 'AssemblyKitchenFitDemo', { kitchens: [{ ...newKitchen('k1', 'Kitchen'), worktopMaterial: 'stone', worktopClientSupplies: false }] }).full, 'is made and fitted by a specialist a week or two later.')
  const apps = { ...newKitchen('k2', 'Annexe', 'empty'), appliances: { ...emptyAppliances(), oven: 1 }, sinkFit: true, endPanels: 1 }
  const only = screen(Kitchen, 'AssemblyKitchenFitDemo', { kitchens: [apps] })
  hasNot('kitchen: appliances alone are not claimed', promised(only), /appliances|sink|Fit the kitchen/)
  has('kitchen: appliances alone, not included', left(only), 'fitting the appliances, setting the sink')
  has('kitchen: a panel alone is supply only', only.full, '1 end panel (supply only: fitting not included)')
  has('kitchen: calculator warning', only.page, 'no fitting time is priced for a kitchen with no units and no worktop')
  const two = screen(Kitchen, 'AssemblyKitchenFitDemo', { kitchens: [newKitchen('k1', 'Kitchen'), apps] })
  has('kitchen: named when there are two', left(two), 'fitting the appliances (Annexe)')
  const hand = screen(Kitchen, 'AssemblyKitchenFitDemo', { kitchens: [apps], labourOverride: [{ id: 'l1', tradeId: 't3', task: 'Fit the oven', hours: 2 }] }, ['not-a-line|x'])
  has('kitchen: hours typed by hand price the fitting', hand.full, 'appliances fitted into their housings')
}

// ── fitted furniture ──
{
  const a = { ...newFurnRun('f1', 'F1'), board: 'mdf' as const, drawers: 3 }, b = { ...newFurnRun('f2', 'F2', 'wardrobe-sliding'), build: 'kit' as const }
  const r = calculateFurniture({ runs: [a, b], jobSituationId: 'empty', situations: DEFAULT_FURN_SITUATIONS, rates: {} })
  const x = ruleOne({ name: 'furniture', C: Furniture, ns: 'AssemblyFurnitureDemo', values: { runs: [a, b] }, lines: r.lines })
  const w = screen(Furniture, 'AssemblyFurnitureDemo', { runs: [a, b] }, [...pick(x.materials, 'doors'), ...pick(x.materials, 'kit')])
  t('furniture: supply off, "Fit"', head(w).startsWith('Fit the fitted furniture below'), w.full)
  has('furniture: doors supply', left(w), 'the supply of the doors (we fit them)')
  has('furniture: kit fitted', w.full, 'a bought kit system (supply not included) fitted by us')
  hasNot('furniture: unsupplied doors are not supplied ready', w.full, 'ready for painting')
  const ready = 'the doors and the finish are supplied ready for painting unless stated.'
  has('furniture: MDF as before', screen(Furniture, 'AssemblyFurnitureDemo', { runs: [a] }).full, ready)
  hasNot('furniture: melamine is not for painting', screen(Furniture, 'AssemblyFurnitureDemo', { runs: [newFurnRun('f1', 'F1')] }).full, 'ready for painting')
  hasNot('furniture: mirrored doors are not for painting', screen(Furniture, 'AssemblyFurnitureDemo', { runs: [{ ...a, doorStyle: 'mirror' }] }).full, 'ready for painting')
  has('furniture: only the paintable run', screen(Furniture, 'AssemblyFurnitureDemo', { runs: [a, newFurnRun('f2', 'F2')] }).full, 'the doors and the finish of F1 are supplied ready for painting')
  const client = screen(Furniture, 'AssemblyFurnitureDemo', { runs: [{ ...a, build: 'client' }] })
  has('furniture: delivered by the client', head(client), 'Fit the fitted furniture below, delivered by the client or the supplier,')
  hasNot('furniture: delivered is not our supply', client.all, /Supply and fit/)
}

// ── boxing, shelving and second fix ──
{
  const items = (['box-pipe', 'box-steel', 'shelf', 'bath-panel', 'radiator-cover', 'loft-hatch', 'ironmongery', 'day'] as const).map((kind, n) => ({ ...newSecondFixItem('i' + n, 'SF' + (n + 1), kind), ladder: true, materialsAllowance: 30 }))
  const r = calculateSecondFix({ items, jobSituationId: 'empty', situations: DEFAULT_SECOND_FIX_SITUATIONS, rates: {} })
  const x = ruleOne({ name: 'second fix', C: SecondFix, ns: 'AssemblySecondFixDemo', values: { items }, lines: r.lines })
  const w = screen(SecondFix, 'AssemblySecondFixDemo', { items }, [...pick(x.materials, 'cover'), ...pick(x.materials, 'allowance')])
  has('second fix: cover fitted', w.full, '1 radiator cover fitted (supply not included)')
  hasNot('second fix: allowance not claimed', w.full, 'with a materials allowance')
  has('second fix: supply words', left(w), 'the supply of materials for the hourly work (we fit them)')
  const cover = screen(SecondFix, 'AssemblySecondFixDemo', { items: [{ ...newSecondFixItem('i1', 'SF1', 'radiator-cover'), clientSupplies: true }] })
  has('second fix: client cover', cover.full, 'SF1: 1 radiator cover fitted (the materials supplied by the client).')
  hasNot('second fix: client cover is not ours', cover.all, /supplied and fitted|Supply and fit/)
  const day = screen(SecondFix, 'AssemblySecondFixDemo', { items: [{ ...newSecondFixItem('i1', 'SF1', 'day'), clientSupplies: true, materialsAllowance: 30 }] })
  hasNot('second fix: client hourly item has no allowance', day.all, /materials allowance|Supply and fit/)
  const hours = screen(SecondFix, 'AssemblySecondFixDemo', { items: [newSecondFixItem('i1', 'SF1', 'day')] })
  t('second fix: hours with nothing to supply', head(hours) === 'Carry out the carpentry below, scribed to the walls and fixed to the structure.', hours.full)
  has('second fix: our items as before', head(screen(SecondFix, 'AssemblySecondFixDemo', { items })), 'Supply and fit the carpentry below, scribed to the walls and fixed to the structure.')
}

// ── structural openings ──
{
  const steel = newFullOpening('so1', 'SO1')
  const lintel = { ...changeOpening(newFullOpening('so2', 'SO2'), { wall: 'cavity', thicknessMm: 300, widthMm: 1200 }), over: 'concrete' as const, cavityWork: true }
  const list = [steel, lintel]
  const values = { openings: list, dustProtection: true }
  const r = priceOpenings({ openings: list, jobSituationId: 'clear', situations: DEFAULT_STRUCTURAL_SITUATIONS, buildingControl: true, dustProtection: true, rates: {} })
  const x = ruleOne({ name: 'structural openings', C: Openings, ns: 'AssemblyStructuralOpeningsDemo', values, lines: r.lines })
  const beam = x.materials.filter(i => /^st-steel-.*~/.test(i))
  const w = screen(Openings, 'AssemblyStructuralOpeningsDemo', values, [...beam, 'lintel|so2'])
  has('openings: beam still said', w.full, 'steel beam')
  has('openings: beam supply', left(w), 'the supply of the steel beam (we fit it)')
  has('openings: lintel supply', left(w), 'the supply of the lintel (we fit it)')
  has('openings: short', w.short, '(supply of the steel beam and the lintel not included).')
  const flat = (patch: object, more: object = {}) => screen(Openings, 'AssemblyStructuralOpeningsDemo', { openings: [{ ...steel, ...patch }], ...more })
  const noEng = flat({ engineer: false })
  hasNot('openings: no engineer, no design claimed', noEng.full, "to the structural engineer's design")
  has('openings: no engineer listed', left(noEng), "the structural engineer's calculations")
  has('openings: Building Control still said', noEng.full, 'The Building Control notice and inspections are included.')
  has('openings: engineer as before', flat({}).full, "The steel is to the structural engineer's design and calculations, with the Building Control notice and inspections;")
  const mixed = screen(Openings, 'AssemblyStructuralOpeningsDemo', { openings: [steel, { ...steel, id: 'so2', ref: 'SO2', engineer: false }] })
  has('openings: engineer for one', mixed.full, "design and calculations are included for SO1,")
  has('openings: engineer missing for one', left(mixed), "the structural engineer's calculations (SO2)")
  hasNot('openings: not load-bearing has no temporary support', flat({ loadBearing: false, engineer: false }).full, 'temporary support')
  has('openings: load-bearing as before', flat({}).full, 'Form the structural openings below, with temporary support while the wall is cut and the steelwork to carry the load above.')
  const nothing = flat({ over: 'none' })
  t('openings: nothing over', nothing.short === 'Structural opening in walls: SO1.' && head(nothing) === 'Form the structural openings below, with temporary support while the wall is cut.', nothing.all)
}

// ── steel beams, columns and posts ──
{
  const beam = { ...newMember('m1', 'B1'), finish: 'cased' as const }
  const column = { ...newMember('m2', 'P1', 'column'), finish: 'galvanised' as const }
  const members = [beam, column]
  const input = { members, jobSituationId: 'clear', situations: DEFAULT_STRUCTURAL_SITUATIONS, engineer: true, buildingControl: true, hiabVisits: 1, rates: {} }
  const r = calculateSteelwork(input)
  const x = ruleOne({ name: 'steelwork', C: Steelwork, ns: 'AssemblySteelworkDemo', values: { members, hiabVisits: 1 }, lines: r.lines })
  const w = screen(Steelwork, 'AssemblySteelworkDemo', { members }, pick(x.materials, 'steel'))
  t('steel: supply off, "Fix"', head(w) === 'Fix the structural members below.', w.full)
  has('steel: still said', w.full, 'UB 25 steel beam')
  has('steel: supply', left(w), 'the supply of the steel beam (we fix it)')
  const one = (m: object, more: object = {}) => screen(Steelwork, 'AssemblySteelworkDemo', { members: [m], ...more })
  hasNot('steel: no padstones', one({ ...newMember('m1', 'B1'), padstones: 0 }).full, 'padstones,')
  hasNot('steel: no padstones', promised(one({ ...newMember('m1', 'B1'), padstones: 0 })), 'padstones')
  has('steel: padstones as before', one(newMember('m1', 'B1')).full, 'long, bearing on padstones, shop primed')
  const plate = (position: 'top' | 'bottom') => ({ position, thicknessMm: 10, widthMm: null, lengthMm: null })
  const cap = one({ ...newMember('m2', 'P1', 'column'), plate: plate('top') })
  hasNot('steel: a cap plate only has no base plates', cap.full.replace(/Not included[^\n]*/, ''), 'base plates')
  has('steel: still on its pad', cap.full, '2.70m high, on concrete pads,')
  has('steel: cap plate warning', cap.page, 'only a cap plate is priced')
  has('steel: foot plate as before', one({ ...newMember('m2', 'P1', 'column'), plate: plate('bottom') }).full, 'on base plates on concrete pads')
  const capOff = screen(Steelwork, 'AssemblySteelworkDemo', { members: [{ ...newMember('m2', 'P1', 'column'), plate: plate('top') }] }, ['plate|m2', 'plate-weld|m2'], false)
  hasNot('steel: cap plate unticked, still no base plates', promised(capOff), 'base plates')
  const noEng = one(newMember('m1', 'B1'), { engineer: false })
  has('steel: Building Control without the engineer', noEng.full, 'The Building Control notice and inspections are included.')
  hasNot('steel: no engineer claimed', noEng.full, 'structural engineer')
  hasNot('steel: neither', one(newMember('m1', 'B1'), { engineer: false, buildingControl: false }).full, /Building Control|engineer/)
}

// ── windows and doors ──
{
  const win = { ...newOpening('o1', 'W1', 'win-casement'), cill: 'both' as const, work: { ...defaultWork('win-casement', 1200, 'cut-existing'), lintel: 'concrete' as const } }
  const door = newOpening('o2', 'ID1', 'door-int-single')
  const list = [win, door]
  const r = calculateWindowsDoors({ openings: list, jobSituationId: 'ground', situations: DEFAULT_WD_SITUATIONS, rates: {} })
  const x = ruleOne({ name: 'windows and doors', C: WindowsDoors, ns: 'AssemblyWindowsDoorsDemo', values: { openings: list }, lines: r.lines })
  const plain = screen(WindowsDoors, 'AssemblyWindowsDoorsDemo', { openings: [newOpening('o1', 'W1', 'win-casement')] })
  const w = screen(WindowsDoors, 'AssemblyWindowsDoorsDemo', { openings: [newOpening('o1', 'W1', 'win-casement')] }, ['unit|o1'])
  t('windows: unit off, short', w.short === 'Fit 1 casement window (supply not included).', w.short)
  t('windows: unit off, head', head(w) === 'Fit the window on the schedule below (supply not included), set and sealed in its opening.', w.full)
  has('windows: the schedule says it', w.full, 'white (supply not included)')
  has('windows: unit supply', left(w), 'the supply of the casement window W1 (we fit it)')
  t('windows: as before while ticked', plain.short === 'Supply and fit 1 casement window.', plain.short)
  const both = screen(WindowsDoors, 'AssemblyWindowsDoorsDemo', { openings: list }, ['unit|o2'])
  t('windows: one supplied, one not', both.short.startsWith('Supply and fit 1 casement window, and fit 1 internal door (supply not included).'), both.short)
  has('windows: internal door', both.full, 'Hang the internal door on the schedule below (supply not included)')
  has('windows: internal door line', both.full, '(door supply not included)')
  const pc = screen(WindowsDoors, 'AssemblyWindowsDoorsDemo', { openings: [{ ...newOpening('o1', 'W1', 'win-casement'), supply: 'pc' }] }, ['unit|o1'])
  hasNot('windows: an unticked provisional sum', pc.full, /provisional sum\)|Where a unit is a provisional sum/)
  const lining = screen(WindowsDoors, 'AssemblyWindowsDoorsDemo', { openings: [door] }, ['lining|o2'])
  t('windows: lining supply off, the door still ours', lining.short === 'Supply and fit 1 internal door.' && head(lining) === 'Supply and hang the internal door on the schedule below, and fit the lining, architrave and ironmongery listed.', lining.all)
  has('windows: lining supply', left(lining), 'the supply of the door lining (we fit it)')
  const work = screen(WindowsDoors, 'AssemblyWindowsDoorsDemo', { openings: list }, ['lintel|o1', 'rubble|o1', 'props|o1', 'engineer|o1'])
  has('windows: lintel supply', left(work), 'the supply of the lintel (we fit it)')
  has('windows: props stay not included', left(work), 'needles and props')
  hasNot('windows: rubble, props and engineer are not supplies', left(work), /supply of (taking|needles|the structural)/)
  const unpriced = screen(WindowsDoors, 'AssemblyWindowsDoorsDemo', { openings: [newOpening('o1', 'W1', 'win-casement')] }, ['unit|o1'], false)
  has('windows: with no labour, not included as before', unpriced.short, 'the units are not included in this price')
}

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
