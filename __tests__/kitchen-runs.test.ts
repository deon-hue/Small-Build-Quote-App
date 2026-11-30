// npx tsx __tests__/kitchen-runs.test.ts
import { planKitchens, mergePlanKitchens, bendCount, cornersByRun, runSide, runShape, snapItemToRun, itemAngle, kitchenPricedKey, type KitchenRun, type KitchenPoint, type KitchenItemKind, type Pt } from '../lib/kitchen-runs'
import { calculateKitchens, newKitchen, DEFAULT_KITCHEN_SITUATIONS } from '../lib/kitchen-fit-units'
import { addSheets, removeSheet, addLevel, removeLevel, copyLevelContents, makeSheet } from '../lib/takeoff-sheets'
import type { TakeoffProject } from '../lib/takeoff-types'

let passed = 0
let failed = 0
function check(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed++; return }
  failed++
  console.log(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`)
}

// a plan where 100 pixels are a metre
const MPP = 0.01
const mpp = () => MPP
const p = (x: number, y: number): Pt => ({ x: x * 100, y: y * 100 })
const run = (id: string, type: 'base' | 'wall', pts: Pt[], extra: Partial<KitchenRun> = {}): KitchenRun => ({ id, kitchenId: 'k1', type, points: pts, ...extra })
const item = (id: string, kind: KitchenItemKind, x: number, y: number, extra: Partial<KitchenPoint> = {}): KitchenPoint => ({ id, kitchenId: 'k1', kind, ...p(x, y), ...extra })
const kit = [{ id: 'k1', name: 'Kitchen' }]
const one = (runs: KitchenRun[], pts: KitchenPoint[] = []) => planKitchens(kit, runs, pts, mpp)[0]

// ── a straight run ─────────────────────────────────────────────────────────
const straight = one([run('r1', 'base', [p(0, 0), p(3, 0)])])
check('3m base run: five units', straight.units, { base: 5, wall: 0, tall: 0, cornerBase: 0, cornerWall: 0 })
check('3m base run: worktop, joints, plinth, cornice', [straight.worktopLm, straight.worktopJoints, straight.plinthLm, straight.corniceLm], [3, 0, 3, 0])
check('2.95m still takes five', one([run('r1', 'base', [p(0, 0), p(2.95, 0)])]).units.base, 5)
check('3.4m takes five and a filler, not six', one([run('r1', 'base', [p(0, 0), p(3.4, 0)])]).units.base, 5)
check('a very short run takes none', one([run('r1', 'base', [p(0, 0), p(0.4, 0)])]).units.base, 0)

// ── an L, drawn as one line and as two ─────────────────────────────────────
const L = [p(0, 0), p(3, 0), p(3, 2.4)]
check('one bend', bendCount(L, MPP), 1)
check('a slight kink is not a corner', bendCount([p(0, 0), p(2, 0), p(4, 0.3)], MPP), 0)
check('a repeated point does not make a corner', bendCount([p(0, 0), p(3, 0), p(3, 0.001), p(3, 2.4)], MPP), 1)
const el = one([run('r1', 'base', L)])
check('L: one corner unit, six others', [el.units.cornerBase, el.units.base], [1, 6])
check('L: worktop is the length, one joint, plinth less the corner', [el.worktopLm, el.worktopJoints, el.plinthLm], [5.4, 1, 4.8])
const twoLines = [run('a', 'base', [p(0, 0), p(3, 0)]), run('b', 'base', [p(3, 0), p(3, 2.4)])]
check('two lines meeting make one corner', cornersByRun(twoLines, MPP).reduce((s, n) => s + n, 0), 1)
check('two lines meeting: same corner count as one line', [one(twoLines).units.cornerBase, one(twoLines).worktopLm], [1, 5.4])
check('two lines in a straight row make no corner', cornersByRun([run('a', 'base', [p(0, 0), p(3, 0)]), run('b', 'base', [p(3, 0), p(5, 0)])], MPP), [0, 0])
check('a base and a wall line meeting make no corner', cornersByRun([run('a', 'base', [p(0, 0), p(3, 0)]), run('b', 'wall', [p(3, 0), p(3, 2)])], MPP), [0, 0])
check('lines on different levels make no corner', cornersByRun([run('a', 'base', [p(0, 0), p(3, 0)], { levelId: 'g' }), run('b', 'base', [p(3, 0), p(3, 2)], { levelId: 'f' })], MPP), [0, 0])
const U = one([run('r1', 'base', [p(0, 0), p(0, 3), p(3.6, 3), p(3.6, 0)])])
check('U: two corners', [U.units.cornerBase, U.worktopJoints], [2, 2])
check('U: units from 9.6m less two corners', U.units.base, 11)

// ── wall run ───────────────────────────────────────────────────────────────
const wr = one([run('w', 'wall', [p(0, 0), p(3, 0)])])
check('3m wall run: five wall units and 3m cornice', [wr.units.wall, wr.corniceLm, wr.units.base, wr.worktopLm, wr.plinthLm], [5, 3, 0, 0, null])
const wl = one([run('w', 'wall', L)])
check('L wall run: one corner wall unit', [wl.units.cornerWall, wl.units.wall], [1, 7])
check('a hood takes a wall unit', one([run('w', 'wall', [p(0, 0), p(3, 0)])], [item('h', 'hood', 1.5, 0.15)]).units.wall, 4)

// ── items ──────────────────────────────────────────────────────────────────
const base = run('r1', 'base', [p(0, 0), p(4.8, 0)])
const withAll = one([base], [item('t', 'tall', 4.5, 0.3), item('s', 'sink', 0.9, 0.3), item('h', 'hob', 2.7, 0.3), item('o', 'oven', 2.7, 0.3), item('d', 'dishwasher', 1.5, 0.3)])
check('a tall unit and a dishwasher each take a space', withAll.units.base, 6)
check('a tall unit is counted', withAll.units.tall, 1)
check('no worktop over the tall unit', withAll.worktopLm, 4.2)
check('a sink and a hob are two cut-outs, sink set', [withAll.cutouts, withAll.sinkFit], [2, true])
check('appliances counted', withAll.appliances, { fridge: 0, dishwasher: 1, washer: 0, oven: 1, hob: 1, hood: 0, other: 0 })
const inTall = one([base], [item('t', 'tall', 4.5, 0.3), item('f', 'fridge', 4.5, 0.3), item('o', 'oven', 4.35, 0.3)])
check('an appliance inside a tall unit takes no space of its own', [inTall.units.base, inTall.appliances.fridge, inTall.appliances.oven], [7, 1, 1])
check('a fridge on its own takes a space', one([base], [item('f', 'fridge', 4.5, 0.3)]).units.base, 7)
check('a tall unit past the end of a wall run takes nothing from it', one([run('w', 'wall', [p(0, 0), p(2.4, 0)])], [item('t', 'tall', 2.95, 0.3)]).units.wall, 4)
check('a tall unit at the end of a wall run takes one', one([run('w', 'wall', [p(0, 0), p(3, 0)])], [item('t', 'tall', 2.8, 0.3)]).units.wall, 4)
check('an island item far from any run takes nothing', one([base], [item('d', 'dishwasher', 2, 3)]).units.base, 8)
check('an item on another sheet takes nothing', one([run('r1', 'base', [p(0, 0), p(4.8, 0)], { sheetId: 'a' })], [item('d', 'dishwasher', 1.5, 0.3, { sheetId: 'b' })]).units.base, 8)
const itemsOnly = one([], [item('s', 'sink', 1, 1), item('t', 'tall', 3, 1)])
check('items with no run are still counted', [itemsOnly.units.tall, itemsOnly.cutouts, itemsOnly.units.base, itemsOnly.worktopLm, itemsOnly.plinthLm], [1, 1, 0, 0, null])

// ── kitchens and scales ────────────────────────────────────────────────────
check('a kitchen with nothing on the plan is left out', planKitchens(kit, [], [], mpp), [])
const two = planKitchens([{ id: 'k1', name: 'Kitchen' }, { id: 'k2', name: '  ' }], [run('a', 'base', [p(0, 0), p(3, 0)]), run('b', 'base', [p(0, 5), p(1.2, 5)], { kitchenId: 'k2' })], [], mpp)
check('two kitchens kept apart', two.map(k => [k.id, k.name, k.units.base]), [['k1', 'Kitchen', 5], ['k2', 'Kitchen', 2]])
check('each sheet has its own scale', planKitchens(kit, [run('a', 'base', [p(0, 0), p(3, 0)], { sheetId: 's2' })], [], id => (id === 's2' ? 0.02 : MPP))[0].worktopLm, 6)

// ── into the calculator ────────────────────────────────────────────────────
const plan = planKitchens(kit, [base], [item('s', 'sink', 0.9, 0.3)], mpp)
const first = mergePlanKitchens([], plan)
check('a plan kitchen is added', [first.length, first[0].planId, first[0].units.base, first[0].worktopLm, first[0].cutouts, first[0].unitSupply, first[0].worktopClientSupplies], [1, 'k1', 8, 4.8, 1, 'client', true])
check('merging again changes nothing', JSON.stringify(mergePlanKitchens(first, plan)) === JSON.stringify(first), true)
const typed = first.map(k => ({ ...k, units: { ...k.units, base: 9 }, unitSupply: 'we' as const, worktopLm: 5.5, endPanels: 2 }))
const longer = planKitchens(kit, [run('r1', 'base', [p(0, 0), p(6, 0)])], [item('s', 'sink', 0.9, 0.3), item('h', 'hob', 3, 0.3)], mpp)
const after = mergePlanKitchens(typed, longer)[0]
check('typed-over values are kept', [after.units.base, after.worktopLm, after.unitSupply, after.endPanels], [9, 5.5, 'we', 2])
check('values left alone follow the plan', [after.cutouts, after.appliances.hob, after.plinthLm], [2, 1, 6])
check('a kitchen gone from the plan goes', mergePlanKitchens(first, []), [])
const mine = newKitchen('own', 'Utility', 'utility')
check('a kitchen typed in the calculator is never touched', mergePlanKitchens([mine, ...first], []), [mine])
check('never two for one plan kitchen', mergePlanKitchens([...first, { ...first[0], id: 'x' }], plan).length, 1)
const priced = calculateKitchens({ kitchens: first, jobSituationId: 'empty', situations: DEFAULT_KITCHEN_SITUATIONS, rates: {} })
check('the calculator prices a plan kitchen', [priced.totalUnits, priced.totalWorktopLm, priced.lines.length > 0, priced.totalHours > 0], [8, 4.8, true, true])
check('price key follows counts', [kitchenPricedKey(plan) === kitchenPricedKey(planKitchens(kit, [run('r1', 'base', [p(1, 1), p(5.8, 1)])], [item('s', 'sink', 2, 1.3)], mpp)), kitchenPricedKey(plan) === kitchenPricedKey(longer)], [true, false])

// ── drawing ────────────────────────────────────────────────────────────────
const depth = 60
check('an L has its units on the inside of the bend', runSide(L, depth, []), 1)
check('the same L drawn the other way round', runSide([...L].reverse(), depth, []), -1)
const wallAbove: [Pt, Pt][] = [[p(0, -0.05), p(5, -0.05)]]
check('a straight run stands away from the wall, drawn left to right', runSide([p(0, 0), p(3, 0)], depth, wallAbove), 1)
check('and drawn right to left', runSide([p(3, 0), p(0, 0)], depth, wallAbove), -1)
const sh = runShape(run('r', 'base', [p(0, 0), p(3, 0)]), MPP, wallAbove)!
check('the band is 600 deep on that side', sh.front.map(q => [Math.round(q.x), Math.round(q.y)]), [[0, 60], [300, 60]])
check('600 joints along it', sh.joints.map(j => Math.round(j[0].x)), [60, 120, 180, 240])
check('flipped goes the other side', runShape(run('r', 'base', [p(0, 0), p(3, 0)], { flip: true }), MPP, wallAbove)!.front[0].y < 0, true)
const snapped = snapItemToRun(p(1.5, 0.45), 'sink', [run('r', 'base', [p(0, 0), p(3, 0)])], MPP, wallAbove)!
check('an item clicked near a run sits in the middle of it', [Math.round(snapped.x), Math.round(snapped.y)], [150, 30])
check('a click away from any run stays put', snapItemToRun(p(1.5, 2), 'sink', [run('r', 'base', [p(0, 0), p(3, 0)])], MPP, wallAbove), null)
const hoodAt = snapItemToRun(p(1.5, 0.3), 'hood', [run('b', 'base', [p(0, 0), p(3, 0)]), run('w', 'wall', [p(0, 0), p(3, 0)])], MPP, wallAbove)!
check('a hood goes to the wall run', Math.round(hoodAt.y * 10) / 10, 17.5)
check('an item turns to lie along its run', [itemAngle(p(2.8, 1), [run('r', 'base', L)], MPP), itemAngle(p(1, 0.3), [run('r', 'base', L)], MPP)], [90, 0])

// ── sheets and levels ──────────────────────────────────────────────────────
const project = { id: 'p', name: '', address: '', jobType: 'Other', calibration: { label: '1:100', mpp: MPP }, elements: [], createdAt: '', updatedAt: '', items: [{ id: 'kitchen-summary', name: 'Kitchen installation', phase: 'Joinery & Fixtures', qty: 1, unit: 'item', kitchenSummary: true, kitchenList: kit, kitchenRuns: [run('r', 'base', L)], kitchenPoints: [item('s', 'sink', 1, 0.3)] }] } as unknown as TakeoffProject
const k0 = (q: TakeoffProject) => q.items.find(i => i.kitchenSummary)!
const sheeted = addSheets(project, [makeSheet('s1', 'Plan 1', project.calibration, true), makeSheet('s2', 'Plan 2', project.calibration, true)])
check('the first plan takes what was drawn', [k0(sheeted).kitchenRuns![0].sheetId, k0(sheeted).kitchenPoints![0].sheetId], ['s1', 's1'])
check('removing another sheet leaves it', k0(removeSheet(sheeted, 's2').project).kitchenRuns!.length, 1)
check('removing its sheet removes it', [k0(removeSheet(sheeted, 's1').project).kitchenRuns!.length, k0(removeSheet(sheeted, 's1').project).kitchenPoints!.length], [0, 0])
const levelled = addLevel(addLevel(project, 'g', 'Ground floor'), 'f', 'First floor')
check('the first level takes what was drawn', k0(levelled).kitchenRuns![0].levelId, 'g')
check('removing its level removes it', [k0(removeLevel(levelled, 'g').project).kitchenRuns!.length, k0(removeLevel(levelled, 'g').project).kitchenPoints!.length], [0, 0])
check('Copy level does not copy the kitchen', copyLevelContents(levelled, 'g', 'f', () => 'n').project.items.filter(i => i.kitchenSummary).length, 1)

console.log(`${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
