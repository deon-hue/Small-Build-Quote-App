// The wall view of Take-off: which walls there are to look at and what is on each. Run with: npx tsx __tests__/wall-elevation.test.ts
import { makeFace, rightOf, roomFaces, wallNames, faceAlong, faceLengthPx, openingsOnFace, itemsOnFace, worktopRuns, dimensionStops, sillOf, type Face, type FaceOpeningIn } from '../lib/wall-elevation'
import { elevationArt } from '../lib/wall-elevation-art'
import { LAYOUT_SYMBOLS, type PlanSymbol } from '../lib/layout-symbols'

let passed = 0, failed = 0
const check = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++
  else { failed++; console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want)) }
}
const mpp = 0.01   // 1 plan pixel = 10mm
const r = (n: number) => Math.round(n)
const lenMm = (f: Face) => r(faceLengthPx(f) * mpp * 1000)

// ── left and right as you stand in front of a wall ──
check('facing up the plan, right is east', rightOf({ x: 0, y: 1 }), { x: 1, y: -0 })
check('facing west (the left wall), right is north', rightOf({ x: 1, y: 0 }), { x: 0, y: -1 })
const top = makeFace({ x: 400, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 })
check('the top wall runs left to right', [top.a, top.b], [{ x: 0, y: 0 }, { x: 400, y: 0 }])
const bottom = makeFace({ x: 0, y: 300 }, { x: 400, y: 300 }, { x: 0, y: -1 })
check('the bottom wall runs the other way', [bottom.a, bottom.b], [{ x: 400, y: 300 }, { x: 0, y: 300 }])

// ── the walls of a room ──
// a 4.00 x 3.00m room whose outline was found on a grid, a centimetre or two off the real faces
const outline = [{ x: 1, y: 1 }, { x: 399, y: 1 }, { x: 399, y: 299 }, { x: 1, y: 299 }]
const lines: [{ x: number; y: number }, { x: number; y: number }][] = [
  [{ x: 0, y: 0 }, { x: 400, y: 0 }], [{ x: 400, y: 0 }, { x: 400, y: 300 }], [{ x: 400, y: 300 }, { x: 0, y: 300 }], [{ x: 0, y: 300 }, { x: 0, y: 0 }],
]
const faces = roomFaces(outline, lines, mpp)
check('four walls, at the wall faces\' own lengths', faces.map(lenMm), [4000, 3000, 4000, 3000])
check('each looked at from inside', faces.map(f => [r(f.n.x), r(f.n.y)]), [[0, 1], [-1, 0], [0, -1], [1, 0]].map(([x, y]) => [x + 0, y + 0]))
check('named by where they are', wallNames(faces), ['Top wall', 'Right wall', 'Bottom wall', 'Left wall'])
check('the same room drawn the other way round', roomFaces([...outline].reverse(), lines, mpp).map(lenMm).sort(), [3000, 3000, 4000, 4000])
check('no lines near: the outline as it is', roomFaces(outline, [], mpp).map(lenMm), [3980, 2980, 3980, 2980])
// an L shaped room has two walls on some sides
const ell = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 150 }, { x: 250, y: 150 }, { x: 250, y: 300 }, { x: 0, y: 300 }]
check('an L: six walls, numbered where a side has two', wallNames(roomFaces(ell, [], mpp)), ['Top wall', 'Right wall 1', 'Bottom wall 1', 'Right wall 2', 'Bottom wall 2', 'Left wall'])
// a little jog left by the grid does not make walls of its own
const jog = [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 2 }, { x: 400, y: 2 }, { x: 400, y: 300 }, { x: 0, y: 300 }]
check('a tiny step is not a wall', roomFaces(jog, [], mpp).length, 4)
check('a face lies along a wall beside it', faceAlong(faces[0], { x: 100, y: -20 }, { x: 300, y: -20 }, mpp, 0.3) > 0, true)
check('not along a wall further off', faceAlong(faces[0], { x: 100, y: -60 }, { x: 300, y: -60 }, mpp, 0.3), 0)
check('not along one across it', faceAlong(faces[0], { x: 100, y: 0 }, { x: 100, y: 200 }, mpp, 0.3), 0)

// ── doors and windows ──
// a 300mm wall above the room: its line is the outside face at y = -30 and it builds down to the inside face at y = 0
const win: FaceOpeningIn = { id: 'o1', ref: 'W1', kind: 'win-casement', widthMm: 1200, heightMm: 1050, centre: { x: 150, y: -30 }, tangent: { x: 1, y: 0 }, band: { lo: 0, hi: 30 } }
const door: FaceOpeningIn = { id: 'o2', ref: 'D1', kind: 'door-int-single', widthMm: 826, heightMm: 2040, centre: { x: 320, y: -30 }, tangent: { x: 1, y: 0 }, band: { lo: 0, hi: 30 } }
const holes = openingsOnFace(faces[0], [door, win], mpp, 2400)
check('both are on the top wall, left to right', holes.map(h => [h.ref, h.fromMm, h.toMm, h.bottomMm, h.topMm]), [['W1', 900, 2100, 900, 1950], ['D1', 2787, 3613, 0, 2040]])
check('not on the other walls', [1, 2, 3].map(i => openingsOnFace(faces[i], [win, door], mpp, 2400).length), [0, 0, 0])
check('a wall drawn the other way round is the same', openingsOnFace(faces[0], [{ ...win, tangent: { x: -1, y: 0 }, band: { lo: -30, hi: 0 } }], mpp, 2400).map(h => [h.fromMm, h.toMm]), [[900, 2100]])
// seen from outside, the window is mirrored: it is 900 from the other end
const out = makeFace({ x: 0, y: -30 }, { x: 400, y: -30 }, { x: 0, y: -1 })
check('from outside it is on the other hand', openingsOnFace(out, [win], mpp, 2400).map(h => [h.fromMm, h.toMm]), [[1900, 3100]])
check('a partition with another room the other side: not seen from the far face', openingsOnFace({ ...faces[0], n: { x: 0, y: -1 } }, [win], mpp, 2400).length, 0)
check('a typed sill', openingsOnFace(faces[0], [{ ...win, sillMm: 1100 }], mpp, 2400)[0].bottomMm, 1100)
check('a tall window is lowered to fit', sillOf('win-casement', 1800, 2400), 600)
check('a door has no sill', sillOf('door-front', 2100, 2400, 500), 0)
check('too tall for the wall is cut off and said', openingsOnFace(faces[0], [{ ...door, heightMm: 2600 }], mpp, 2400).map(h => [h.topMm, h.clipped]), [[2400, true]])

// ── the symbols ──
const S = (id: string, typeId: string, x: number, y: number, widthMm: number, depthMm: number, rot = 0): PlanSymbol => ({ id, typeId, x, y, widthMm, depthMm, rot })
const symbols = [
  S('base', 'k-base', 130, 30, 600, 600),        // against the top wall, 1000 to 1600
  S('sink', 'k-sink', 190, 30, 600, 600),        // beside it, 1600 to 2200
  S('dw', 'a-dishwasher', 250, 30, 600, 600),    // 2200 to 2800
  S('wall', 'k-wall', 130, 17.5, 600, 350),
  S('side', 'k-base', 30, 30, 600, 600, 270),    // against the LEFT wall, in the corner: its side is on the top one
  S('away', 'f-sofa3', 200, 200, 2100, 900),     // out in the room
  S('behind', 'k-base', 130, -90, 600, 600),     // in the room beyond the wall
]
const items = itemsOnFace(faces[0], symbols, mpp, 2400)
check('what stands against the top wall', items.map(i => i.id + ':' + i.view), ['side:side', 'base:front', 'sink:front', 'dw:front', 'wall:front'])
check('where they are', items.map(i => [i.fromMm, i.toMm, i.bottomMm, i.topMm]), [[0, 600, 0, 900], [1000, 1600, 0, 900], [1600, 2200, 0, 900], [2200, 2800, 0, 850], [1000, 1600, 1450, 2170]])
check('the side one has its back to the left', items[0].backAt, 'left')
check('on the left wall that same unit is seen from the front', itemsOnFace(faces[3], symbols, mpp, 2400).filter(i => i.id === 'side').map(i => [i.view, i.fromMm, i.toMm]), [['front', 2400, 3000]])
check('one that stops short of the corner is not seen on the top wall', itemsOnFace(faces[0], [S('s2', 'k-base', 30, 90, 600, 600, 270)], mpp, 2400).length, 0)
check('nothing on the bottom wall', itemsOnFace(faces[2], symbols, mpp, 2400).length, 0)
check('a low ceiling cuts a tall thing', itemsOnFace(faces[0], [S('t', 'k-tall', 130, 30, 600, 600)], mpp, 2000)[0].topMm, 2000)

// ── the worktop and the measurements ──
check('one worktop over the row, not over the lone corner side', worktopRuns(items), [{ fromMm: 0, toMm: 600 }, { fromMm: 1000, toMm: 2800 }])
check('appliances alone have no worktop', worktopRuns(items.filter(i => i.typeId === 'a-dishwasher')), [])
check('the measurements along the floor', dimensionStops(4000, items, [], 'floor'), [0, 600, 1000, 1600, 2200, 2800, 4000])
check('and along the wall units', dimensionStops(4000, items, [], 'high'), [0, 1000, 1600, 4000])
check('doors are measured along the floor', dimensionStops(4000, [], holes, 'floor'), [0, 2787, 3613, 4000])
check('and windows in their own row', dimensionStops(4000, items, holes, 'windows'), [0, 900, 2100, 4000])

// ── every symbol has a picture, front and side, with sensible numbers ──
let bad = ''
for (const t of LAYOUT_SYMBOLS) {
  for (const view of ['front', 'side'] as const) {
    const size = t.sizes[t.start ?? 0]
    const art = elevationArt(t.id, view === 'front' ? size.w : size.d, t.heightMm, { view, bottomMm: t.fromFloorMm ?? 0, aboveMm: 2400 - (t.fromFloorMm ?? 0) - t.heightMm })
    if (!art.length || /NaN|undefined|Infinity/.test(JSON.stringify(art))) bad += t.id + ' ' + view + '; '
  }
}
check('every symbol draws', bad, '')

console.log(`${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
