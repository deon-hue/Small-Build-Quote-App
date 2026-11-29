/**
 * The calculator SCREENS themselves: opened on a saved state with cost lines unticked, the quote line and the full text boxes must not promise them.
 * (Each screen is drawn on the server from its saved state, and the two text boxes are read back.)
 *
 * Run with:   npx tsx __tests__/switched-off-finishes-screens.test.ts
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
import { newDecoRoom } from '../lib/decoration-units'
import { newPlasterRoom } from '../lib/plaster-units'
import { newRenderWall } from '../lib/render-units'
import { newInsulationWall } from '../lib/wall-insulation-units'
import { newTileFloorRoom } from '../lib/tile-floor-units'
import { newTileWallRoom } from '../lib/tile-wall-units'
import { newTilePrepRoom, newPrepZone } from '../lib/tile-prep-units'
import { newTileUfhRoom } from '../lib/tile-ufh-units'
import { TILING_ROOM_KIND_BY_ID, zonesFromKind } from '../lib/tiling-common'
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
// drawing on the server warns about an SVG <title> in one screen's drawing: nothing to do with the words
const logError = console.error
console.error = (...a: unknown[]) => { if (!String(a[0]).includes('title element')) logError(...a) }

const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
/** The screen drawn from a saved state: the quote line, the full text, and the cost line ids it priced */
function screen(Component: React.ComponentType<any>, ns: string, values: Record<string, unknown>, off: string[] = [], props: Record<string, unknown> = {}) {
  const state = JSON.parse(JSON.stringify({ ...values, disabledLayerIds: { __set: off } }))
  const html = renderToStaticMarkup(React.createElement(CalcScope, { assemblyId: 'x', initial: { id: 'x', values: { [ns]: state } }, children: () => React.createElement(Component, props) }))
  const boxes = [...html.matchAll(/<textarea[^>]*>([\s\S]*?)<\/textarea>/g)].map(m => decode(m[1]))
  return { short: boxes[0] ?? '', full: boxes[1] ?? '' }
}

interface Case { name: string; C: React.ComponentType<any>; ns: string; values: Record<string, unknown>; off: string[]; /** not to be promised anywhere above "Not included" */ gone: RegExp; /** listed as not included */ listed?: string }

const kind = TILING_ROOM_KIND_BY_ID.shower
const prep = { ...newTilePrepRoom('r1', 'Shower', 'shower', kind, zonesFromKind('shower').map(newPrepZone)) }
prep.floor = { ...prep.floor, tanked: true }
const wd = { ...newOpening('o1', 'W1', 'win-casement'), cill: 'both' as const, work: defaultWork('win-casement', 1200, 'cut-existing') }
const so = newFullOpening('so1', 'SO1')

const cases: Case[] = [
  { name: 'decoration', C: Decoration, ns: 'AssemblyDecorationDemo', values: { rooms: [newDecoRoom('r1', 'Lounge', 'living')] }, off: ['protect|r1'], gone: /protect/i },
  { name: 'plaster', C: Plaster, ns: 'AssemblyPlasterRoomsDemo', values: { rooms: [newPlasterRoom('r1', 'Kitchen', 'kitchen')] }, off: ['board|r1'], gone: /plasterboard|and board/i, listed: 'the plasterboard' },
  { name: 'render', C: Render, ns: 'AssemblyRenderDemo', values: { walls: [newRenderWall('w1', 'Rear')], scaffold: true }, off: ['scaffold|w1'], gone: /scaffold is included/i, listed: 'scaffold' },
  { name: 'insulation', C: Insulation, ns: 'AssemblyWallInsulationDemo', values: { walls: [{ ...newInsulationWall('w1', 'Front'), vcl: true }] }, off: ['vcl|w1'], gone: /vapour control/i, listed: 'the vapour control layer' },
  { name: 'floor tiling', C: TileFloor, ns: 'AssemblyTileFloorDemo', values: { rooms: [newTileFloorRoom('r1', 'Hall', 'other', { lengthM: 3, widthM: 2, doors: 1, fixedM2: 0 }, { tileId: 'medium', layoutId: 'straight' })] }, off: ['grout|r1'], gone: /grout(?!.*before)/i, listed: 'grout' },
  { name: 'wall tiling', C: TileWall, ns: 'AssemblyTileWallDemo', values: { rooms: [newTileWallRoom('r1', 'Bathroom', 'bathroom', 2.4, zonesFromKind('bathroom'), { tileId: 'medium', layoutId: 'straight' })] }, off: ['silicone|r1'], gone: /sealed with silicone/i, listed: 'silicone' },
  { name: 'tiling preparation', C: TilePrep, ns: 'AssemblyTilePrepDemo', values: { rooms: [prep] }, off: ['tank|r1'], gone: /waterproofing (to|needs)/i, listed: 'waterproofing' },
  { name: 'electric heating', C: TileUfh, ns: 'AssemblyTileUfhDemo', values: { rooms: [newTileUfhRoom('r1', 'Kitchen', 'kitchen', { lengthM: 4, widthM: 3, fixedM2: 0 }, { kit: 'mat150', insulation: '10mm' })] }, off: ['electrician|r1'], gone: /qualified electrician|certificate/i, listed: 'the electrical connection, test and certificate' },
  { name: 'trim', C: Trim, ns: 'AssemblyTrimDemo', values: { rooms: [{ ...newTrimRoom('r1', 'Lounge', 'living', TRIM_ROOM_KIND_BY_ID.living), doorArchSets: 1 }] }, off: ['arch|r1'], gone: /architrave/i, listed: 'architraves' },
  { name: 'stairs', C: Stairs, ns: 'AssemblyStairsDemo', values: { stairs: [newStaircase('s1', 'S1')] }, off: ['kit|s1'], gone: /staircase(?!.*along)/i, listed: 'the staircase' },
  { name: 'kitchen', C: Kitchen, ns: 'AssemblyKitchenFitDemo', values: { kitchens: [{ ...newKitchen('k1', 'Kitchen'), worktopClientSupplies: false }] }, off: ['worktop|k1'], gone: /worktop(?!s? (cut|joint))/i, listed: 'the worktop' },
  { name: 'furniture', C: Furniture, ns: 'AssemblyFurnitureDemo', values: { runs: [newFurnRun('f1', 'F1')] }, off: ['doors|f1'], gone: /doors/i, listed: 'the doors' },
  { name: 'second fix', C: SecondFix, ns: 'AssemblySecondFixDemo', values: { items: [newSecondFixItem('i1', 'SF1', 'box-steel')] }, off: ['board|i1'], gone: /fire-resisting|cased/i, listed: 'the fire-resisting casing to the steel' },
  { name: 'structural openings', C: Openings, ns: 'AssemblyStructuralOpeningsDemo', values: { openings: [so] }, off: ['engineer|so1', 'props|so1'], gone: /engineer|props|temporary support/i, listed: "the structural engineer's calculations" },
  { name: 'steelwork', C: Steelwork, ns: 'AssemblySteelworkDemo', values: { members: [newMember('m1', 'B1')] }, off: ['padstone|m1'], gone: /padstones/i, listed: 'padstones' },
  { name: 'windows', C: WindowsDoors, ns: 'AssemblyWindowsDoorsDemo', values: { openings: [wd] }, off: ['board|o1', 'engineer|o1'], gone: /window board/i, listed: 'the window board' },
]

for (const c of cases) {
  const before = screen(c.C, c.ns, c.values)
  t(`${c.name}: the screen words something`, before.short.length > 10 && before.full.length > 30, before)
  t(`${c.name}: it claims it while ticked`, c.gone.test(`${before.short}\n${before.full}`), before)
  t(`${c.name}: an id that is not a line changes nothing`, JSON.stringify(screen(c.C, c.ns, c.values, ['not-a-line|zz'])) === JSON.stringify(before))
  const after = screen(c.C, c.ns, c.values, c.off)
  const claimed = `${after.short}\n${after.full.replace(/Not included[^\n]*/g, '')}`
  t(`${c.name}: unticked is not promised`, !c.gone.test(claimed), after)
  if (c.listed) t(`${c.name}: listed as not included`, (after.full.match(/Not included[^\n]*/g) ?? []).join(' ').includes(c.listed), after.full)
  // words typed by hand are kept, ticked or not
  const typed = screen(c.C, c.ns, { ...c.values, descriptionOverride: 'My own line', detailOverride: 'My own text' }, c.off)
  t(`${c.name}: hand-typed words are kept`, typed.short === 'My own line' && typed.full === 'My own text', typed)
}

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
