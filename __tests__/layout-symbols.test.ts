// The Take-off symbol library. Run with: npx tsx __tests__/layout-symbols.test.ts
import { LAYOUT_SYMBOLS, LAYOUT_SYMBOL_BY_ID, SYMBOL_CATEGORIES, layoutShapes, startSize, sizeLabel, clampSize, snapSymbol, besideOf, symbolPlumbPoints, addSymbolKitchens, type PlanSymbol } from '../lib/layout-symbols'
import { FITTING_TYPES } from '../lib/plumbing-units'
import { UNIT_KINDS, APPLIANCES } from '../lib/kitchen-fit-units'
import { planKitchens } from '../lib/kitchen-runs'

let passed = 0, failed = 0
const check = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++
  else { failed++; console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want)) }
}

// ── the library ──
check('every id once', new Set(LAYOUT_SYMBOLS.map(s => s.id)).size, LAYOUT_SYMBOLS.length)
check('every category has symbols', SYMBOL_CATEGORIES.every(c => LAYOUT_SYMBOLS.some(s => s.category === c.id)), true)
check('every start size exists', LAYOUT_SYMBOLS.filter(s => !startSize(s)).map(s => s.id), [])
const bad: string[] = []
for (const t of LAYOUT_SYMBOLS) for (const s of t.sizes) {
  const d = layoutShapes(t.id, s.w, s.d)
  if (!(d.w >= s.w / 10 && d.h >= s.d / 10) || d.shapes.length === 0 || /NaN|null|Infinity/.test(JSON.stringify(d))) bad.push(t.id + ' ' + s.w + 'x' + s.d)
}
check('every size of every symbol draws', bad, [])
check('tiny and huge sizes draw', LAYOUT_SYMBOLS.filter(t => [[100, 100], [6000, 6000], [6000, 100]].some(([w, d]) => /NaN|Infinity/.test(JSON.stringify(layoutShapes(t.id, w, d))))).map(t => t.id), [])
check('priced bathroom items are fittings the plumbing calculator knows', LAYOUT_SYMBOLS.filter(t => t.price?.to === 'plumbing' && !FITTING_TYPES.some(f => f.id === (t.price as { fitting: string }).fitting)).map(t => t.id), [])
check('priced kitchen items are units and appliances the calculator knows', LAYOUT_SYMBOLS.filter(t => t.price?.to === 'kitchen' && ((t.price.unit && !UNIT_KINDS.some(u => u.id === (t.price as { unit?: string }).unit)) || (t.price.appliance && !APPLIANCES.some(a => a.id === (t.price as { appliance?: string }).appliance)))).map(t => t.id), [])
check('furniture is never priced', LAYOUT_SYMBOLS.filter(t => ['living', 'bedroom', 'office'].includes(t.category) && t.price).map(t => t.id), [])
check('standard sizes', [LAYOUT_SYMBOL_BY_ID['b-shower'].sizes.some(s => s.w === 1200 && s.d === 800), startSize(LAYOUT_SYMBOL_BY_ID['b-bath']), sizeLabel(startSize(LAYOUT_SYMBOL_BY_ID['f-bed']))], [true, { w: 1700, d: 700 }, 'Double · 1350 × 1900'])
check('sizes are kept sensible', [clampSize(5), clampSize(99999), clampSize(612.4)], [100, 6000, 612])

// ── snapping (100 plan pixels to the metre; a room from 100,100 to 500,400) ──
const faces: [{ x: number; y: number }, { x: number; y: number }][] = [
  [{ x: 100, y: 100 }, { x: 500, y: 100 }], [{ x: 500, y: 100 }, { x: 500, y: 400 }], [{ x: 500, y: 400 }, { x: 100, y: 400 }], [{ x: 100, y: 400 }, { x: 100, y: 100 }],
]
const unit = { widthPx: 60, depthPx: 60 }
const at = (x: number, y: number, rot = 0) => snapSymbol({ x, y }, unit, rot, faces, [], 20)
check('near the top wall: back against it', at(300, 140), { x: 300, y: 130, rot: 0 })
check('near the right wall: turned to it', at(465, 250), { x: 470, y: 250, rot: 90 })
check('near the bottom wall', at(300, 365), { x: 300, y: 370, rot: 180 })
check('near the left wall', at(140, 250), { x: 130, y: 250, rot: 270 })
check('dragged into the wall it stays inside', at(300, 104).y, 130)
check('into a corner: against both walls', at(140, 140), { x: 130, y: 130, rot: 0 })
check('in the middle of the room: left alone, as it was turned', at(300, 250, 45), { x: 300, y: 250, rot: 45 })
check('beside a neighbour it butts up to it', snapSymbol({ x: 372, y: 133 }, unit, 0, faces, [{ x: 300, y: 130, rot: 0, widthPx: 60, depthPx: 60 }], 20), { x: 360, y: 130, rot: 0 })
check('on the other side too', snapSymbol({ x: 232, y: 128 }, unit, 0, faces, [{ x: 300, y: 130, rot: 0, widthPx: 60, depthPx: 60 }], 20).x, 240)
check('a wall unit does not butt to a base unit', snapSymbol({ x: 372, y: 120 }, { widthPx: 60, depthPx: 35 }, 0, faces, [{ x: 300, y: 130, rot: 0, widthPx: 60, depthPx: 60 }], 20, true).x, 372)
check('a shallow unit sits flat on the wall', snapSymbol({ x: 300, y: 118 }, { widthPx: 60, depthPx: 35 }, 0, faces, [], 20), { x: 300, y: 117.5, rot: 0 })
check('with no walls it still butts to a neighbour and lines up', snapSymbol({ x: 365, y: 255 }, unit, 0, [], [{ x: 300, y: 250, rot: 0, widthPx: 60, depthPx: 60 }], 20), { x: 360, y: 250, rot: 0 })
check('a copy goes beside it', besideOf({ x: 300, y: 130, rot: 0 }, 60), { x: 360, y: 130 })
const turned = besideOf({ x: 470, y: 250, rot: 90 }, 60)
check('beside a turned one', [Math.round(turned.x), Math.round(turned.y)], [470, 310])

// ── pricing ──
const sym = (id: string, typeId: string, over: Partial<PlanSymbol> = {}): PlanSymbol => ({ id, typeId, x: 0, y: 0, widthMm: startSize(LAYOUT_SYMBOL_BY_ID[typeId]).w, depthMm: startSize(LAYOUT_SYMBOL_BY_ID[typeId]).d, rot: 0, priced: true, ...over })
check('drawing only counts nothing', [symbolPlumbPoints([sym('a', 'b-bath', { priced: false })]), addSymbolKitchens([], [sym('b', 'k-base', { priced: false })])], [[], []])
check('furniture counts nothing even if ticked', [symbolPlumbPoints([sym('a', 'f-bed')]), addSymbolKitchens([], [sym('a', 'f-bed')])], [[], []])
check('bathroom items become fittings in their room', symbolPlumbPoints([sym('a', 'b-bath', { room: 'En-suite', sheetId: 's1' }), sym('b', 'b-vanity')]), [{ id: 'sym-a', typeId: 'bath', roomName: 'En-suite', x: 0, y: 0, sheetId: 's1' }, { id: 'sym-b', typeId: 'basin', roomName: 'Bathroom', x: 0, y: 0 }])
const kit = addSymbolKitchens([], [sym('1', 'k-base', { room: 'Kitchen' }), sym('2', 'k-sink', { room: 'Kitchen' }), sym('3', 'k-hob', { room: 'Kitchen' }), sym('4', 'k-corner', { room: 'Kitchen' }), sym('5', 'k-wall', { room: 'Kitchen' }), sym('6', 'k-oven', { room: 'Kitchen' }), sym('7', 'a-dishwasher', { room: 'Kitchen' }), sym('8', 'a-washer', { room: 'Utility' })])
check('a kitchen from symbols', kit[0], { id: 'sym:kitchen', name: 'Kitchen', units: { base: 3, wall: 1, tall: 1, cornerBase: 1, cornerWall: 0 }, worktopLm: 3.2, worktopJoints: 1, cutouts: 2, plinthLm: null, corniceLm: 0.6, appliances: { fridge: 0, dishwasher: 1, washer: 0, oven: 1, hob: 1, hood: 0, other: 0 }, sinkFit: true })
check('another room is another kitchen', [kit.length, kit[1].name, kit[1].appliances.washer], [2, 'Utility', 1])
const drawn = planKitchens([{ id: 'k1', name: 'Kitchen' }], [{ id: 'r', kitchenId: 'k1', type: 'base', points: [{ x: 0, y: 0 }, { x: 240, y: 0 }] }], [], () => 0.01)
const before = JSON.stringify(drawn)
const both = addSymbolKitchens(drawn, [sym('1', 'k-base', { room: 'kitchen' })])
check('symbols join the drawn kitchen of that room', [both.length, both[0].id, both[0].units.base, both[0].worktopLm], [1, 'k1', drawn[0].units.base + 1, Math.round((drawn[0].worktopLm + 0.6) * 10) / 10])
check('the drawn kitchen is not changed in place', JSON.stringify(drawn), before)

console.log(`${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
