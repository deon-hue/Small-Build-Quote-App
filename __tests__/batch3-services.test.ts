/**
 * The tidy-up batch of the wording check, for the services, drainage, demolition, finishes, joinery, structural and windows and doors calculators:
 *  1. no quote says something is priced somewhere else (it may not be priced anywhere): it is listed as not included;
 *  2. the small omissions and edges: other woodwork, trench support, pipe boxing, a day room with no days, gullies with "covers", "trimmed" with no trim, an empty waste job, a strip-out with only protection or
 *     disconnections, a base 0mm thick.
 * Each calculator is rendered with a saved state, as a quote reopens it, and the two text boxes read back. Prices, line ids and engine numbers are not changed.
 *
 * Run with:   npx tsx __tests__/batch3-services.test.ts
 */
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CalcScope } from '../components/calc-state'
import Electrics from '../components/AssemblyElectricsDemo'
import Plumbing from '../components/AssemblyPlumbingDemo'
import Heating from '../components/AssemblyHeatingDemo'
import Ufh from '../components/AssemblyUfhDemo'
import Pipework from '../components/AssemblyPipeworkDemo'
import Drainage from '../components/AssemblyDrainageDemo'
import DrainItems from '../components/AssemblyDrainItemsDemo'
import Soakaway from '../components/AssemblySoakawayDemo'
import Services from '../components/AssemblyServicesDemo'
import WallRemoval from '../components/AssemblyWallRemovalDemo'
import StripOut from '../components/AssemblyStripOutDemo'
import Waste from '../components/AssemblyWasteDemo'
import ExternalDemo from '../components/AssemblyExternalDemoDemo'
import Hackoff from '../components/AssemblyRenderHackoffDemo'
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
import { priceDrainageCalcFromScope } from '../components/ai-drainage-pricing'
import { newDecoRoom } from '../lib/decoration-units'
import { newPlasterRoom } from '../lib/plaster-units'
import { newRenderWall } from '../lib/render-units'
import { newInsulationWall } from '../lib/wall-insulation-units'
import { newHackWall } from '../lib/render-hackoff-units'
import { newTileFloorRoom } from '../lib/tile-floor-units'
import { newTileWallRoom } from '../lib/tile-wall-units'
import { newTilePrepRoom } from '../lib/tile-prep-units'
import { newTileUfhRoom } from '../lib/tile-ufh-units'
import { TILING_ROOM_KIND_BY_ID } from '../lib/tiling-common'
import { newTrimRoom, TRIM_ROOM_KIND_BY_ID } from '../lib/skirting-units'
import { newStaircase } from '../lib/stairs-units'
import { newKitchen } from '../lib/kitchen-fit-units'
import { newFurnRun } from '../lib/fitted-furniture-units'
import { newSecondFixItem } from '../lib/boxing-shelving-units'
import { newFullOpening } from '../lib/structural-openings-steel'
import { newMember } from '../lib/structural-steel-units'
import { newOpening, defaultWork } from '../lib/wd-units'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const TRADES = ['Painter', 'Plasterer', 'Tiler', 'Carpenter', 'Labourer', 'Bricklayer', 'Window and door fitter'].map((name, i) => ({ id: 't' + i, user_id: 'u', name, day_rate: 200, half_day_rate_override: null, markup_pct: 0, active: true, display_order: i }))
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const quiet = console.error
interface Words { short: string; full: string; all: string; claimed: string; not: string }
function words(element: React.ReactElement): Words {
  console.error = () => {}   // React's own notes about the drawings are not what is tested
  let html = ''
  try { html = renderToStaticMarkup(element) } finally { console.error = quiet }
  const a = [...html.matchAll(/<textarea[^>]*>([\s\S]*?)<\/textarea>/g)].map(m => decode(m[1]))
  const short = a[0] ?? '', full = a[1] ?? ''
  return { short, full, all: `${short}\n${full}`, claimed: `${short}\n${full.split('\n').filter(l => !l.startsWith('Not included')).join('\n')}`, not: (full.match(/Not included[^\n]*/g) ?? []).join(' ') }
}
/** a screen kept with useCalcState, with these lines unticked; `labour` opens it with trades, so the suggested labour is priced */
function show(C: unknown, ns: string, values: Record<string, unknown>, off: string[] = [], labour = false): Words {
  const state = JSON.parse(JSON.stringify({ ...values, disabledLayerIds: { __set: off } }))
  return words(React.createElement(CalcScope as any, { assemblyId: 'x', initial: { id: 'x', values: { [ns]: state } }, children: () => React.createElement(C as any, labour ? { labourTrades: TRADES } : {}) }))
}
const house = (o: Record<string, number> = {}) => ({ certificate: 1, 'consumer-unit': 0, earthing: 0, circuit: 0, 'shower-circuit': 0, 'cooker-circuit': 0, outbuilding: 0, ...o })
const elec = (state: Record<string, unknown>, off: string[] = []) => words(React.createElement(Electrics as any, { initialState: { rooms: [], wholeHouse: house(), disabledLayerIds: off, ...state } }))

const CLAIM = /priced separately|priced under|priced with|priced room by room|priced as |priced elsewhere|priced by the |see Tiling|wall's price|separately priced/i

// ── 1. nothing is said to be priced somewhere else ────────────────────────────────────────────────────────────────────────────────────────────
const eRoom = (extra: Record<string, unknown> = {}) => ({ id: 'k', name: 'Kitchen', typeId: 'other', points: { 'dbl-socket': 4 }, situationId: null, mode: 'points', days: 1, dayRate: 260, fittings: [], ...extra })
const pRoom = (extra: Record<string, unknown> = {}) => ({ id: 'b', name: 'Bathroom', typeId: 'other', fittings: { bath: 1, radiator: 1 }, situationId: null, mode: 'fittings', days: 1, dayRate: 280, supply: 'client', specials: [], ...extra })
const run = (id: string, name: string, depthMm: number) => ({ id, name, use: 'foul', size: 110, lengthM: 10, depthMm, dig: 'machine', surface: 'soft' })
const item = (id: string, kind: string, ref: string) => ({ id, kind, ref, where: '', depthMm: 600, cover: 'light', qty: 1, dig: 'machine' })
const kind = TILING_ROOM_KIND_BY_ID.bathroom
const tiles = { tileId: 'medium' as const, layoutId: 'straight' as const }
const wallZone = (heightM: number) => ({ id: 'z', label: 'Bath surround', lengthM: 3, heightM, deductM2: 0 })
const byWallWindow = { ...newOpening('o1', 'W1', 'win-casement'), work: { ...defaultWork('win-casement', 1200, 'new-wall', true), closers: true } }
const timberBeam = { ...newMember('m1', 'B1', 'lvl'), finish: 'cased' as const }

const EVERY: [name: string, C: unknown, ns: string, values: Record<string, unknown>][] = [
  ['plumbing', Plumbing, 'AssemblyPlumbingDemo', { rooms: [pRoom()], wholeHouse: { 'pressure-test': 1 } }],
  ['heating', Heating, 'AssemblyHeatingDemo', {}],
  ['underfloor heating', Ufh, 'AssemblyUfhDemo', { zones: [{ id: 'z1', name: 'Kitchen', areaM2: 30, floor: 'screed', spacingMm: 150, distanceM: 5 }] }],
  ['pipework', Pipework, 'AssemblyPipeworkDemo', { runs: [{ id: 'a', name: 'Hot', type: 'hot', size: 22, material: 'copper', lengthM: 12, route: 'void', lagged: true }], valves: 1, boxingLm: 2, pressureTest: true }],
  ['drain runs', Drainage, 'AssemblyDrainageDemo', { runs: [run('r1', 'Foul run', 1500)], cctv: true }],
  ['drain runs, older with chambers', Drainage, 'AssemblyDrainageDemo', { runs: [run('r1', 'Foul run', 900)], chambers: { 'ic-shallow': 1, 'ic-deep': 0, manhole: 0, 'rodding-eye': 0 }, connectSewer: 1 }],
  ['chambers', DrainItems, 'AssemblyDrainItemsDemo', { items: [item('a', 'ic', 'IC1'), item('b', 'connect-sewer', 'CS1')] }],
  ['soakaway', Soakaway, 'AssemblySoakawayDemo', { roofAreaM2: 60, count: 1, kind: 'crates', channelLightLm: 3, gullies: 1, downpipeConnections: 1, waterButts: 1 }],
  ['services', Services, 'AssemblyServicesDemo', { items: [{ id: 'w', name: 'Water', utility: 'water', work: 'new', lengthM: 8, dig: 'machine', surface: 'soft', box: true, chargeOverride: null }] }],
  ['wall removal', WallRemoval, 'AssemblyWallRemovalDemo', { kind: 'brick', lengthM: 3, heightM: 2.4, thicknessMm: 215, structural: true }],
  ['strip-out', StripOut, 'AssemblyStripOutDemo', { rooms: [{ id: 'k', name: 'Kitchen', kind: 'other', areaM2: 12, heightM: 2.4, items: { door: 1 }, dust: true, disconnectPlumber: true, disconnectElectrician: false }] }],
  ['waste', Waste, 'AssemblyWasteDemo', { items: [{ id: '1', name: '', kind: 'general', volumeM3: 8 }], hazardous: 1 }],
  ['waste, loading', Waste, 'AssemblyWasteDemo', { items: [{ id: '1', name: '', kind: 'general', volumeM3: 8 }], loadLabour: true }],
  ['external', ExternalDemo, 'AssemblyExternalDemoDemo', { items: [{ id: 'g', name: '', type: 'outbuilding', outKind: 'shed', hardKind: 'concrete', areaM2: 6, heightM: 2.2, thicknessMm: 100, lengthM: 0, breakBase: true, baseMm: 100 }] }],
  ['hack-off, no scaffold', Hackoff, 'AssemblyRenderHackoffDemo', { walls: [newHackWall('a', 'Front', 8)], scaffold: false }],
  ['hack-off, scaffold', Hackoff, 'AssemblyRenderHackoffDemo', { walls: [newHackWall('a', 'Front', 8)], scaffold: true }],
  ['decoration', Decoration, 'AssemblyDecorationDemo', { rooms: [newDecoRoom('r1', 'Lounge', 'living')] }],
  ['plaster', Plaster, 'AssemblyPlasterRoomsDemo', { rooms: [newPlasterRoom('r1', 'Kitchen', 'kitchen')], towerWeeks: 1 }],
  ['render, no scaffold', Render, 'AssemblyRenderDemo', { walls: [newRenderWall('w1', 'Rear')], scaffold: false }],
  ['render, scaffold', Render, 'AssemblyRenderDemo', { walls: [newRenderWall('w1', 'Rear')], scaffold: true }],
  ['wall insulation', Insulation, 'AssemblyWallInsulationDemo', { walls: [newInsulationWall('w1', 'Front')] }],
  ['floor tiling', TileFloor, 'AssemblyTileFloorDemo', { rooms: [newTileFloorRoom('r1', 'Hall', 'other', { lengthM: 4, widthM: 3, doors: 1, fixedM2: 0 }, tiles)] }],
  ['wall tiling', TileWall, 'AssemblyTileWallDemo', { rooms: [newTileWallRoom('r1', 'Bathroom', 'bathroom', 2.4, [wallZone(1.8)], tiles)] }],
  ['tiling preparation', TilePrep, 'AssemblyTilePrepDemo', { rooms: [newTilePrepRoom('r1', 'Bathroom', 'bathroom', kind, [{ ...wallZone(1.8), base: 'masonry', boardId: 'foam-10', tanked: true }])] }],
  ['electric heating', TileUfh, 'AssemblyTileUfhDemo', { rooms: [{ ...newTileUfhRoom('r1', 'Kitchen', 'kitchen', { lengthM: 4, widthM: 3, fixedM2: 1 }, { kit: 'cable', insulation: 'none' }), membrane: true }] }],
  ['trim', Trim, 'AssemblyTrimDemo', { rooms: [newTrimRoom('r1', 'Lounge', 'living', TRIM_ROOM_KIND_BY_ID.living)] }],
  ['stairs', Stairs, 'AssemblyStairsDemo', { stairs: [{ ...newStaircase('s1', 'S1'), soffitM2: 3 }] }],
  ['kitchen', Kitchen, 'AssemblyKitchenFitDemo', { kitchens: [newKitchen('k1', 'Kitchen')] }],
  ['furniture', Furniture, 'AssemblyFurnitureDemo', { runs: [newFurnRun('f1', 'F1')] }],
  ['second fix', SecondFix, 'AssemblySecondFixDemo', { items: [newSecondFixItem('i1', 'SF1', 'box-pipe')] }],
  ['structural openings', Openings, 'AssemblyStructuralOpeningsDemo', { openings: [newFullOpening('so1', 'SO1')] }],
  ['steelwork', Steelwork, 'AssemblySteelworkDemo', { members: [newMember('m1', 'B1'), newMember('m2', 'P1', 'column')] }],
  ['steelwork, cased timber', Steelwork, 'AssemblySteelworkDemo', { members: [timberBeam] }],
  ['windows, lintel in the wall', WindowsDoors, 'AssemblyWindowsDoorsDemo', { openings: [byWallWindow, newOpening('o2', 'ID1', 'door-int-single')] }],
]
for (const [name, C, ns, values] of EVERY) {
  for (const labour of [false, true]) {
    const w = show(C, ns, values, [], labour)
    t(`${name}${labour ? ' (labour)' : ''}: there are words`, w.short.length > 5 && w.full.length > 5, w.all)
    t(`${name}${labour ? ' (labour)' : ''}: nothing priced somewhere else`, !CLAIM.test(w.all), w.all)
    t(`${name}${labour ? ' (labour)' : ''}: no broken punctuation`, !/undefined|NaN|\[object|,\s*[,.]|:\s*\.|\.\./.test(w.all), w.all)
  }
}
for (const w of [elec({ rooms: [eRoom()] }), elec({ rooms: [eRoom()] }, ['wh|certificate'])]) t('electrics: nothing priced somewhere else', w.full.length > 5 && !CLAIM.test(w.all), w.all)

// the new sentences
{
  const get = (name: string, labour = false) => { const x = EVERY.find(e => e[0] === name)!; return show(x[1], x[2], x[3], [], labour) }
  const says = (name: string, part: string) => t(`${name}: says "${part}"`, get(name).full.includes(part), get(name).full)
  says('plumbing', 'their gas, flue and electrical connections, tiling,')
  says('heating', 'the radiators and towel rails, a new hot water cylinder or heat pump')
  says('underfloor heating', 'the floor insulation and screed over the pipes, the heat source,')
  says('pipework', 'Not included: the fittings these runs serve, the boiler or cylinder,')
  says('drain runs', 'Not included: inspection chambers, manholes, gullies and connections, drainage inside the building or above ground, soakaways, the water company')
  says('drain runs, older with chambers', 'Not included: drainage inside the building or above ground, soakaways and rainwater gullies, the water company')
  says('chambers', 'Not included: the drain pipework between them, soakaways and channel drains, trench support for the deeper pits,')
  says('soakaway', 'the drain pipes between the downpipes and the soakaway, the infiltration test')
  says('strip-out', 'rebuilding or making good after the strip-out, asbestos removal if any is found, or taking out structural walls.')
  says('waste', 'Not included: loading the skips, or the cost of removing any asbestos found beyond the provisional sums.')
  says('hack-off, no scaffold', 'Not included: scaffold, new render or painting,')
  says('render, no scaffold', 'Not included: scaffold, external wall insulation,')
  t('render with the scaffold in: it is not excluded', get('render, scaffold').full.includes('Scaffold is included') && !get('render, scaffold').not.includes('scaffold'), get('render, scaffold').full)
  says('floor tiling', 'The floor is to be sound, dry and flat before tiling. Allow time before the floor is walked on and before grouting.')
  says('floor tiling', 'preparing the floor, waterproofing, underfloor heating,')
  says('wall tiling', 'The walls are to be sound, flat and dry.')
  says('wall tiling', 'preparing the walls, waterproofing, painting,')
  says('trim', 'the door and window units themselves, painting and decorating')

  const cased = get('steelwork, cased timber')
  t('cased timber: the casing is not claimed and is listed', !/fire casing is for steel/.test(cased.all) && cased.not.includes('fire casing to the timber (B1)') && !cased.claimed.includes('casing'), cased.full)
}

// the lintel left to the wall's calculator is listed as not included, never as priced there
{
  const wd = (openings: unknown[], off: string[] = [], labour = false) => show(WindowsDoors, 'AssemblyWindowsDoorsDemo', { openings }, off, labour)
  const formed = wd([byWallWindow])
  t('by wall, new wall: the closers stay', formed.full.includes('with window board inside and the opening formed in the new cavity wall with cavity closers.'), formed.full)
  t('by wall, new wall: the lintel is not included', formed.not.startsWith('Not included: the lintel over W1, '), formed.not)
  const bare = wd([{ ...byWallWindow, work: { ...byWallWindow.work!, closers: false } }])
  t('by wall, no closers', bare.full.includes('the opening formed in the new cavity wall.') && bare.not.includes('the lintel over W1'), bare.full)
  const cut = wd([{ ...byWallWindow, work: { ...byWallWindow.work!, formed: 'cut-existing' as const, loadBearing: true, engineer: true } }])
  t('by wall, cut: the rest reads on', cut.full.includes('a new opening cut in the existing cavity wall (load-bearing), with cavity closers and needles and props.') && cut.not.includes('the lintel over W1'), cut.full)
  const cutBare = wd([{ ...byWallWindow, work: { ...byWallWindow.work!, formed: 'cut-existing' as const, loadBearing: false, closers: false } }])
  t('by wall, cut, nothing else', cutBare.full.includes('cut in the existing cavity wall, with the opening cut out and the jambs made good.') && !cutBare.all.includes("wall's price"), cutBare.full)
  const two = wd([byWallWindow, { ...byWallWindow, id: 'o2', ref: 'W2' }])
  t('by wall, two openings', two.not.includes('the lintels over W1 and W2'), two.not)
  const noUnit = wd([byWallWindow], ['unit|o1'])
  t('by wall with the unit unticked', !noUnit.all.includes("wall's price") && noUnit.not.includes('the lintel over W1') && noUnit.full.includes('formed in the new cavity wall with cavity closers'), noUnit.full)
  const priced = wd([{ ...byWallWindow, work: { ...byWallWindow.work!, lintel: 'steel-cavity' as const } }])
  t('a lintel priced here is not listed as left out', priced.full.includes('a steel cavity lintel') && !priced.not.includes('the lintel over'), priced.full)
}

// ── 2. the small omissions and edges ──────────────────────────────────────────────────────────────────────────────────────────────────────────
// decoration: other woodwork
{
  const base = newDecoRoom('r1', 'Lounge', 'living')
  const room = (patch: object) => ({ ...base, woodwork: { ...base.woodwork, paint: true, ...patch } })
  const deco = (rooms: unknown[], off: string[] = [], labour = false) => show(Decoration, 'AssemblyDecorationDemo', { rooms }, off, labour)
  const both = deco([room({ otherLm: 4 })])
  t('other woodwork: said with the rest', both.full.includes('paint the architraves and paint the other woodwork') && both.short.endsWith('walls, ceilings, skirting boards, architraves and other woodwork.'), both.all)
  const alone = deco([room({ skirtingLm: 0, architraveLm: 0, otherLm: 4 })])
  t('other woodwork alone', alone.full.includes('aint the other woodwork') && alone.short.endsWith('walls, ceilings and woodwork.'), alone.all)
  const none = deco([room({ otherLm: 0 })])
  t('no other woodwork: as before', !none.all.includes('other woodwork') && none.short.endsWith('walls, ceilings and skirting boards and architraves.'), none.all)
  const unpainted = deco([{ ...base, woodwork: { ...base.woodwork, paint: false, otherLm: 4 } }])
  t('other woodwork not painted: not said', !unpainted.all.includes('woodwork'), unpainted.all)
  const gone = deco([room({ otherLm: 4 })], ['wood-satin|r1'])
  t('other woodwork, topcoat unticked with no labour: not claimed', !gone.claimed.includes('other woodwork'), gone.full)
  const supplyOff = deco([room({ otherLm: 4 })], ['wood-satin|r1'], true)
  t('other woodwork, topcoat unticked with labour: still painted', supplyOff.claimed.includes('other woodwork') && supplyOff.not.includes('the supply of the satin topcoat (we apply it)'), supplyOff.full)
  const one = deco([room({ otherLm: 4 }), { ...newDecoRoom('r2', 'Study', 'study') }])
  t('other woodwork: only in the room that has it', (one.full.match(/paint the other woodwork/g) ?? []).length === 1 && !one.full.split('\n').find(l => l.startsWith('Study'))!.includes('other woodwork'), one.full)
}

// drainage: trench support over 1.2m
{
  const drain = (runs: unknown[], off: string[] = [], labour = false) => show(Drainage, 'AssemblyDrainageDemo', { runs }, off, labour)
  const said = 'Trench support (box or sheets) is hired for the run deeper than 1.2m: Deep run.'
  const deep = drain([run('r1', 'Deep run', 1500), run('r2', 'Shallow run', 900)])
  t('trench support: said for the deep run', deep.full.includes(said), deep.full)
  const two = drain([run('r1', 'A', 1500), run('r2', 'B', 1300)])
  t('trench support: two runs', two.full.includes('Trench support (box or sheets) is hired for the runs deeper than 1.2m: A and B.'), two.full)
  const shallow = drain([run('r1', 'Edge', 1200)])
  t('trench support: none at 1.2m', !/[Tt]rench support/.test(shallow.all), shallow.full)
  for (const labour of [false, true]) {
    const off = drain([run('r1', 'Deep run', 1500)], ['support'], labour)
    t(`trench support unticked${labour ? ' (labour)' : ''}: hire is not a supply, so not included`, !off.claimed.includes('Trench support') && off.not.includes('trench support for the deeper runs') && !off.not.includes('supply of trench'), off.full)
  }
  const ai = priceDrainageCalcFromScope({ canonicalId: 'drain-runs', spec: { runs: [{ name: 'Foul', lengthM: 8, depthMm: 1600 }] }, labourTrades: TRADES })
  t('trench support: the AI quote says it when it prices it', !!ai && ai.lines.some(l => /Trench support/.test(l.name)) && ai.detail!.includes('Trench support (box or sheets) is hired') && !CLAIM.test(`${ai.description}\n${ai.detail}`), ai?.detail)
}

// pipework: boxing on the quote line
{
  const pipe = { runs: [{ id: 'a', name: 'Hot', type: 'hot', size: 22, material: 'copper', lengthM: 12, route: 'void', lagged: false }], valves: 0, pressureTest: false }
  const p = (extra: object, off: string[] = [], labourLines: unknown[] = []) => show(Pipework, 'AssemblyPipeworkDemo', { ...pipe, ...extra, labourLines }, off, labourLines.length > 0)
  t('boxing: on the quote line', p({ boxingLm: 3 }).short === 'Pipework: 12m in 1 run, 3m of pipework boxed in.', p({ boxingLm: 3 }).short)
  t('no boxing: as before', p({ boxingLm: 0 }).short === 'Pipework: 12m in 1 run.', p({ boxingLm: 0 }).short)
  const off = p({ boxingLm: 3 }, ['boxing'])
  t('boxing unticked with no labour: not claimed', off.short === 'Pipework: 12m in 1 run.' && off.not.includes('boxing in the pipework'), off.all)
  const fit = p({ boxingLm: 3 }, ['boxing'], [{ id: 'l1', tradeId: 't4', task: 'Box in', hours: 2 }])
  t('boxing unticked with labour: still boxed in', fit.short.includes('3m of pipework boxed in (supply of the boxing materials not included)') && fit.not.includes('the supply of the boxing materials (we box the pipework in)'), fit.all)
}

// a day room with no days entered
{
  const special = { id: 'f', typeId: 'chandelier', name: '', count: 1, supply: 'client', fittingCost: 0 }
  const e = elec({ rooms: [eRoom(), eRoom({ id: 'g', name: 'Garage', mode: 'days', days: 0 })] })
  t('electrics: no "for 0 days", the empty room is not listed', !/0 days|Garage/.test(e.all) && e.short.includes('1 room,'), e.all)
  const ef = elec({ rooms: [eRoom({ id: 'g', name: 'Garage', mode: 'days', days: 0, fittings: [special] })] })
  t('electrics: its special fitting is still said', ef.full.includes('\nGarage: Install 1 chandelier (client-supplied).') && !/0 days|no standard points/.test(ef.all), ef.full)
  const eo = elec({ rooms: [eRoom({ id: 'g', name: 'Garage', mode: 'days', days: 0 })] })
  t('electrics: only an empty day room claims no room work', eo.full.startsWith('Electrical work as listed below') && !eo.all.includes('Garage'), eo.full)
  t('electrics: days as before', elec({ rooms: [eRoom({ mode: 'days', days: 2 })] }).full.includes('Kitchen: electrical work by an electrician for 2 days.'))
  const plumb = (rooms: unknown[]) => show(Plumbing, 'AssemblyPlumbingDemo', { rooms, wholeHouse: { 'pressure-test': 1 } })
  const p = plumb([pRoom(), pRoom({ id: 'u', name: 'Utility', mode: 'days', days: 0 })])
  t('plumbing: no "for 0 days", the empty room is not listed', !/0 days|Utility/.test(p.all) && p.short.includes('1 room,'), p.all)
  const pf = plumb([pRoom({ id: 'u', name: 'Utility', mode: 'days', days: 0, specials: [{ id: 's', typeId: 'boiling-tap', name: '', count: 1, supply: 'client', itemCost: 0 }] })])
  t('plumbing: its special fitting is still said', /\nUtility: Install 1 [^\n]*client-supplied/.test(pf.full) && !/0 days|no standard fittings/.test(pf.all), pf.full)
  const po = plumb([pRoom({ id: 'u', name: 'Utility', mode: 'days', days: 0 })])
  t('plumbing: only an empty day room claims no room work', po.full.startsWith('Plumbing work as listed below') && !po.all.includes('Utility'), po.full)
}

// drainage items: covers only where there are some
{
  const d = (items: unknown[]) => show(DrainItems, 'AssemblyDrainItemsDemo', { items })
  const gully = d([item('a', 'gully-trapped', 'TG1'), item('b', 'gully-yard', 'YG1')])
  t('gullies only: no covers', !gully.full.includes('with covers') && gully.full.includes('each on its own bed, surrounded and backfilled.'), gully.full)
  t('gully and rodding eye: no covers', !d([item('a', 'gully-yard', 'YG1'), item('b', 'rodding-eye', 'RE1')]).full.includes('with covers'))
  t('a chamber with gullies: covers as before', d([item('a', 'ic', 'IC1'), item('b', 'gully-yard', 'YG1')]).full.includes('backfilled, with covers to suit where they sit.'))
}

// wall tiling: trimmed only where there is trim
{
  const wall = (heightM: number, extra: object = {}) => show(TileWall, 'AssemblyTileWallDemo', { rooms: [{ ...newTileWallRoom('r1', 'Bathroom', 'bathroom', 2.4, [wallZone(heightM)], tiles), ...extra }] })
  const full = wall(2.4)
  t('tiled to the ceiling, no corners: not "trimmed"', !/trim/.test(full.claimed) && full.full.startsWith('Tile the walls of the rooms below, grouted and sealed with silicone'), full.full)
  t('short of the ceiling: trimmed as before', wall(1.8).full.startsWith('Tile the walls of the rooms below, grouted, trimmed and sealed with silicone'), wall(1.8).full)
  t('external corners alone are trim', wall(2.4, { externalCornerLm: 2 }).full.startsWith('Tile the walls of the rooms below, grouted, trimmed'))
}

// waste: empty, and hazardous only
{
  const w = (values: object) => show(Waste, 'AssemblyWasteDemo', { items: [], ...values })
  const empty = w({})
  t('empty waste job', !/kept separate|licensed waste carrier/.test(empty.full) && !empty.full.includes(': .') && empty.short === 'Waste disposal.', empty.all)
  const haz = w({ hazardous: 2 })
  t('hazardous only', !haz.full.includes('kept separate') && haz.full.startsWith('2 items of hazardous waste are removed') && haz.full.includes('A licensed waste carrier is used'), haz.full)
}

// strip-out: only protection or disconnections
{
  const room = (extra: object = {}) => ({ id: 'h', name: 'Hall', kind: 'other', areaM2: 8, heightM: 2.4, items: {}, dust: true, disconnectPlumber: false, disconnectElectrician: false, ...extra })
  const strip = (rooms: unknown[], off: string[] = [], extra: object = {}) => show(StripOut, 'AssemblyStripOutDemo', { rooms, ...extra }, off)
  const dust = strip([room()])
  t('dust only: short', dust.short === 'Strip-out preparation only to hall: dust protection.', dust.short)
  t('dust only: full', dust.full.startsWith('Strip-out preparation in the rooms below.\nHall: Floors and doorways protected.\nNot included:') && !/0 skips|skips/.test(dust.claimed), dust.full)
  const cap = strip([room({ dust: false, disconnectPlumber: true, disconnectElectrician: true })])
  t('disconnections only', cap.short === 'Strip-out preparation only to hall: disconnections.' && cap.full.includes('Hall: A plumber disconnects and caps off the water and waste and an electrician disconnects and makes safe.') && !/skip|protected/.test(cap.claimed), cap.all)
  const one = strip([room({ disconnectPlumber: true })], ['dust|h'])
  t('dust unticked in a room with nothing to take out: listed', one.not.includes('dust protection in Hall') && !one.claimed.includes('protected'), one.full)
  const mixed = strip([room({ id: 'k', name: 'Kitchen', items: { door: 1 } }), room()])
  t('beside a room being stripped', mixed.short === 'Strip out kitchen, with the waste cleared to 1 skip, and dust protection only in hall.' && mixed.full.includes('\nHall: Floors and doorways protected.\n') && mixed.full.includes('loading the waste to skips'), mixed.all)
  const mine = strip([room()], [], { descriptionOverride: 'My own line', detailOverride: 'My own words' })
  t('typed words are kept', mine.short === 'My own line' && mine.full === 'My own words', mine.all)
}

// an outbuilding base of no thickness
{
  const shed = (baseMm: number) => ({ items: [{ id: 'g', name: '', type: 'outbuilding', outKind: 'shed', hardKind: 'concrete', areaM2: 6, heightM: 2.2, thicknessMm: 100, lengthM: 0, breakBase: true, baseMm }] })
  const none = show(ExternalDemo, 'AssemblyExternalDemoDemo', shed(0))
  t('base 0mm: not broken out', !none.all.includes('break out its concrete base'), none.full)
  t('base 100mm: as before', show(ExternalDemo, 'AssemblyExternalDemoDemo', shed(100)).full.includes('and break out its concrete base.'))
  // (the AI quote cannot give a base of 0mm: lib/demolition-ai.ts reads 0 as not stated and uses 100mm)
}

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
