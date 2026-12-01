// Selecting several things on the Take-off plan. Run with: npx tsx __tests__/takeoff-select.test.ts
import { inBox, connectedWalls, moveSelection, deleteSelection, copySelection, setEstimatedSelection, describeSelection, sameShift, selKey, type Selectable } from '../lib/takeoff-select'
import type { TakeoffProject } from '../lib/takeoff-types'
import { nextOpeningRef } from '../lib/wall-openings'

let passed = 0, failed = 0
const check = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++
  else { failed++; console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want)) }
}

const el = (id: string, a: [number, number], b: [number, number], phase = 'External Walls') => ({ id, type: 'line', phase, label: id, color: '#000', points: [{ x: a[0], y: a[1] }, { x: b[0], y: b[1] }] })
const project = () => ({
  id: 'p', name: 'T', calibration: { mpp: 0.01 },
  elements: [el('top', [0, 0], [500, 0]), el('right', [500, 0], [500, 300]), el('inside', [200, 0], [200, 300], 'Internal Walls & Partitions'), el('floor', [10, 10], [90, 90], 'Floors & Screeds'), el('far', [900, 900], [950, 900])],
  items: [
    { id: 'i-top', elementId: 'top', name: 'top', phase: 'External Walls', qty: 12, unit: 'm²' },
    { id: 'i-right', elementId: 'right', name: 'right', phase: 'External Walls', qty: 7, unit: 'm²', notEstimated: true },
    { id: 'wd', name: 'wd', phase: 'Windows & Doors', qty: 1, unit: 'item', wdSummary: true, placedOpenings: [{ id: 'o1', wallId: 'top', distPx: 100, kind: 'win-casement', widthMm: 1200, heightMm: 1200, swing: 'in-left', ref: 'W1' }] },
    { id: 'sy', name: 'sy', phase: 'Joinery & Fixtures', qty: 1, unit: 'item', symbolSummary: true, planSymbols: [{ id: 's1', typeId: 'b-bath', x: 50, y: 50, widthMm: 1700, depthMm: 700, rot: 0 }, { id: 's2', typeId: 'f-bed', x: 300, y: 200, widthMm: 1350, depthMm: 1900, rot: 0 }] },
    { id: 'kit', name: 'k', phase: 'Joinery & Fixtures', qty: 1, unit: 'item', kitchenSummary: true, kitchenRuns: [{ id: 'r1', kitchenId: 'k', type: 'base', points: [{ x: 20, y: 20 }, { x: 80, y: 20 }] }], kitchenPoints: [] },
  ],
  elementsX: undefined, createdAt: '', updatedAt: '', address: '', jobType: '',
}) as unknown as TakeoffProject

// ── a box ──
const things: Selectable[] = [
  { key: 'el:top', kind: 'el', id: 'top', points: [{ x: 0, y: 0 }, { x: 500, y: 0 }], phase: 'External Walls', type: 'a' },
  { key: 'el:floor', kind: 'el', id: 'floor', points: [{ x: 10, y: 10 }, { x: 90, y: 90 }], phase: 'Floors & Screeds', type: 'b' },
  { key: 'sym:s1', kind: 'sym', id: 's1', points: [{ x: 40, y: 40 }, { x: 60, y: 60 }], phase: 'Joinery & Fixtures', type: 'b-bath' },
]
check('a box takes what is wholly inside', inBox(things, { x: -5, y: -5 }, { x: 100, y: 100 }), ['el:floor', 'sym:s1'])
check('drawn either way round', inBox(things, { x: 600, y: 100 }, { x: -5, y: -5 }), ['el:top', 'el:floor', 'sym:s1'])
check('words', describeSelection(things), '1 wall, 1 drawing, 1 symbol')

// ── joined walls ──
const walls = project().elements.filter(e => e.phase.includes('Walls')).map(e => ({ id: e.id, points: e.points, closed: false, phase: e.phase }))
check('the outside walls joined at the corner, not the far one or the partition', connectedWalls(walls, 'top', 3).sort(), ['right', 'top'])
check('a partition is its own group', connectedWalls(walls, 'inside', 3), ['inside'])
check('a T joins', connectedWalls([...walls, { id: 'tee', points: [{ x: 300, y: 0 }, { x: 300, y: -100 }], closed: false, phase: 'External Walls' }], 'right', 3).sort(), ['right', 'tee', 'top'])
check('unknown wall', connectedWalls(walls, 'nope', 3), [])

// ── moving ──
const keys = new Set([selKey('el', 'top'), selKey('sym', 's1'), selKey('krun', 'r1'), selKey('op', 'o1')])
const before = project()
const m = moveSelection(before, keys, 10, 20)
check('the wall moved', m.elements[0].points, [{ x: 10, y: 20 }, { x: 510, y: 20 }])
check('an unselected one did not', m.elements[1].points, before.elements[1].points)
check('the symbol and kitchen run moved', [m.items[3].planSymbols![0].x, m.items[3].planSymbols![1].x, m.items[4].kitchenRuns![0].points[0]], [60, 300, { x: 30, y: 40 }])
check('a window rides on its wall: its place along it is unchanged', m.items[2].placedOpenings![0].distPx, 100)
check('the original is untouched', before.elements[0].points[0], { x: 0, y: 0 })
check('nothing selected changes nothing', moveSelection(before, new Set(), 5, 5) === before, true)

// ── deleting ──
const d = deleteSelection(project(), keys)
check('the wall and its item go', [d.elements.map(e => e.id), d.items.map(i => i.id)], [['right', 'inside', 'floor', 'far'], ['i-right', 'wd', 'sy', 'kit']])
check('the picked window, symbol and run go', [d.items[1].placedOpenings, d.items[2].planSymbols!.map(s => s.id), d.items[3].kitchenRuns], [[], ['s2'], []])
check('a window on a deleted wall is kept for undo when it was not picked', deleteSelection(project(), new Set([selKey('el', 'top')])).items.find(i => i.wdSummary)!.placedOpenings!.length, 1)

// ── copying ──
let n = 0
const c = copySelection(project(), keys, 30, 30, () => 'n' + ++n, nextOpeningRef)
check('copies of the wall, its window, the symbol and the run', [c.project.elements.length, c.keys.map(k => k.split(':')[0]).sort()], [6, ['el', 'krun', 'op', 'sym']])
check('the new wall has its own item', c.project.items.filter(i => i.elementId === c.project.elements[5].id).map(i => i.qty), [12])
const wd = c.project.items.find(i => i.wdSummary)!
check('the copied window is on the new wall with a new reference', [wd.placedOpenings!.length, wd.placedOpenings![1].wallId === c.project.elements[5].id, wd.placedOpenings![1].ref], [2, true, 'W2'])
check('a symbol copy is offset', c.project.items.find(i => i.symbolSummary)!.planSymbols!.map(s => [s.x, s.y]), [[50, 50], [300, 200], [80, 80]])

// ── estimated or drawing only ──
const all = new Set(['el:top', 'el:right', 'op:o1', 'sym:s1', 'sym:s2'])
const can = (t: string) => t === 'b-bath'
const off = setEstimatedSelection(project(), all, false, can)
check('to drawing only: what was estimated changes', [off.changed, off.project.items[0].notEstimated, off.project.items[2].placedOpenings![0].notEstimated], [2, true, true])
const on = setEstimatedSelection(project(), all, true, can)
check('to estimated: the not-estimated wall and the priceable symbol', [on.changed, on.project.items[1].notEstimated, on.project.items[3].planSymbols!.map(s => !!s.priced)], [2, undefined, [true, false]])
check('furniture is never priced', on.project.items[3].planSymbols![1].priced, undefined)
const still = project()
check('nothing to change is the same project', setEstimatedSelection(still, new Set(['el:top']), true, can).project === still, true)

// ── the whole building moved ──
const w = [{ id: 'a', points: [{ x: 0, y: 0 }, { x: 10, y: 0 }] }, { id: 'b', points: [{ x: 10, y: 0 }, { x: 10, y: 10 }] }]
const moved = w.map(q => ({ ...q, points: q.points.map(p => ({ x: p.x + 4, y: p.y - 2 })) }))
check('all by the same amount', sameShift(w, moved), { x: 4, y: -2 })
check('one moved alone', sameShift(w, [moved[0], w[1]]), null)
check('nothing moved', sameShift(w, w), null)
check('a wall added', sameShift(w, [...moved, moved[0]]), null)

console.log(`${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
