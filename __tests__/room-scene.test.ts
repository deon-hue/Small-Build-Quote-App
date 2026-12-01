// The Take-off 3D room view: the shapes built for a room and the camera. Run with: npx tsx __tests__/room-scene.test.ts
import { buildRoomScene, wallStretches, wallPieces, viewMatrix, projectPoint, partShows, startViews, walk, distanceTo, underWorktop, DEFAULT_CAMERA, type Camera } from '../lib/room-scene'
import { triangulate, Maker, emptyPart, VERTEX } from '../lib/room-scene-mesh'
import { symbolSolid } from '../lib/room-scene-symbols'
import { roomFaces, openingsOnFace, type FaceOpeningIn } from '../lib/wall-elevation'
import { LAYOUT_SYMBOLS, startSize, type PlanSymbol } from '../lib/layout-symbols'

let passed = 0, failed = 0
const check = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++
  else { failed++; console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want)) }
}
const r = Math.round, r2 = (v: number) => Math.round(v * 100) / 100

// ── cutting shapes into triangles ──
const area = (p: { x: number; y: number }[], t: [number, number, number][]) => t.reduce((s, [i, j, k]) => s + Math.abs((p[j].x - p[i].x) * (p[k].y - p[i].y) - (p[k].x - p[i].x) * (p[j].y - p[i].y)) / 2, 0)
const ell = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2 }, { x: 2, y: 2 }, { x: 2, y: 4 }, { x: 0, y: 4 }]
check('an L shape fills its own area', [triangulate(ell).length, area(ell, triangulate(ell))], [4, 12])
check('the same drawn the other way round', area([...ell].reverse(), triangulate([...ell].reverse())), 12)

// ── every symbol has a model that stays in its box ──
const bad: string[] = []
for (const t of LAYOUT_SYMBOLS) {
  const size = startSize(t)
  const part = emptyPart()
  const s: PlanSymbol = { id: 'a', typeId: t.id, x: 0, y: 0, widthMm: size.w, depthMm: size.d, rot: 0 }
  symbolSolid(new Maker(part, (x, y, z) => [x, z, y]), s, 2400)
  const all = [...part.tri, ...part.glass]
  let ok = all.length > 0 && all.every(Number.isFinite) && part.line.every(Number.isFinite)
  const spill = t.id === 'f-dining' || t.id === 'f-round' ? 450 : t.category === 'stairs' ? 60 : 130
  const top = t.category === 'stairs' ? 2600 + 1010 : 2401
  for (let i = 0; i < all.length; i += VERTEX) if (Math.abs(all[i]) > size.w / 2 + spill || Math.abs(all[i + 2]) > size.d / 2 + spill || all[i + 1] < -1 || all[i + 1] > top) ok = false
  if (!ok) bad.push(t.id)
}
check('every symbol is a solid inside its footprint', bad, [])

// ── a room 4m x 3m (1 plan pixel = 10mm) with a window on the top wall and a door on the right ──
const mpp = 0.01
const poly = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }]
const lines = poly.map((p, i) => [p, poly[(i + 1) % 4]] as [{ x: number; y: number }, { x: number; y: number }])
const faces = roomFaces(poly, lines, mpp, 0.08)
const openings: FaceOpeningIn[] = [
  { id: 'w', ref: 'W1', kind: 'win-casement', widthMm: 1200, heightMm: 1050, centre: { x: 200, y: -15 }, tangent: { x: 1, y: 0 }, band: { lo: -15, hi: 15 } },
  { id: 'd', ref: 'D1', kind: 'door-int-single', widthMm: 826, heightMm: 2040, centre: { x: 415, y: 150 }, tangent: { x: 0, y: 1 }, band: { lo: -15, hi: 15 } },
]
check('four walls, all with a wall behind them', faces.map(f => wallStretches(f, lines, mpp).map(s => s.map(r))), [[[0, 4000]], [[0, 3000]], [[0, 4000]], [[0, 3000]]])
check('an open side has no wall', wallStretches(faces[2], lines.filter((_, i) => i !== 2), mpp), [])
check('a wall along part of a side', wallStretches(faces[0], [[{ x: 0, y: 0 }, { x: 150, y: 0 }]], mpp).map(s => s.map(r)), [[0, 1860]])
const holes = openingsOnFace(faces[0], openings, mpp, 2400)
const pieces = wallPieces([0, 4000], holes, 2400)
check('the wall goes round the window', pieces.map(p => p.map(r)), [[0, 1400, 0, 2400], [1400, 2600, 0, 900], [1400, 2600, 1950, 2400], [2600, 4000, 0, 2400]])
check('nothing of the wall is lost but the hole', r(pieces.reduce((s, [a, b, c, d]) => s + (b - a) * (d - c), 0)), 4000 * 2400 - 1200 * 1050)

const sym = (id: string, typeId: string, x: number, y: number, over: Partial<PlanSymbol> = {}): PlanSymbol => ({ id, typeId, x, y, widthMm: 600, depthMm: 600, rot: 0, ...over })
const input = { polygon: poly, faces, wallLines: lines, heightMm: 2400, openings, mpp, symbols: [sym('base', 'k-base', 80, 30), sym('wall', 'k-wall', 80, 18, { depthMm: 350 }), sym('away', 'k-base', 900, 30)] }
const scene = buildRoomScene(input)
check('ground, floor, ceiling, four walls and the two things in the room', scene.parts.map(p => p.kind), ['always', 'always', 'ceiling', 'wall', 'wall', 'wall', 'wall', 'always', 'always'])
check('what is outside the room is left out', scene.items.map(i => i.id), ['base', 'wall'])
check('every number is sound', scene.parts.every(p => [...p.part.tri, ...p.part.glass, ...p.part.line].every(Number.isFinite) && p.part.tri.length % (VERTEX * 3) === 0), true)
check('centred on the room, in metres', scene.floor.map(p => [p.x, p.z]), [[-2, -1.5], [2, -1.5], [2, 1.5], [-2, 1.5]])
check('walls face into the room', scene.parts.filter(p => p.kind === 'wall').map(p => [r(p.wall!.nx), r(p.wall!.nz)].map(v => v + 0)), [[0, 1], [-1, 0], [0, -1], [1, 0]])
const verts = (a: number[]) => Array.from({ length: a.length / VERTEX }, (_, i) => a.slice(i * VERTEX, i * VERTEX + 3))
const baseTop = Math.max(...verts(scene.parts[7].part.tri).map(v => v[1])), wallLow = Math.min(...verts(scene.parts[8].part.tri).map(v => v[1]))
check('the base unit stands to its worktop and tap-free 900, the wall unit hangs at 1450', [r2(baseTop), r2(wallLow)], [0.9, 1.45])
check('the base unit is against the top wall', r2(Math.min(...verts(scene.parts[7].part.tri).map(v => v[2]))), -1.5)

// the worktop carries on over an appliance in the row, and over the one beside that
const row = [sym('b', 'k-base', 80, 30), sym('dw', 'a-dishwasher', 140, 30), sym('wm', 'a-washer', 200, 30), sym('lone', 'a-washer', 350, 30), sym('turned', 'a-dryer', 20, 30, { rot: 90 })]
check('under the worktop', Array.from(underWorktop(row, mpp)).sort(), ['dw', 'wm'])
check('no base units, no worktop', underWorktop(row.slice(1), mpp).size, 0)

// ── the camera ──
const cam: Camera = { x: -1.5, z: 0, yaw: 0, ...DEFAULT_CAMERA, shift: 0 }
const m = viewMatrix(cam, 1.5)
const P = (x: number, y: number, z: number) => projectPoint(m, [x, y, z])
check('straight ahead at eye height is the middle', [r2(P(1, 1.6, 0).x), r2(P(1, 1.6, 0).y), r2(P(1, 1.6, 0).ahead)], [0, 0, 2.5])
check('looking right on the plan, down the plan is to your right', P(1, 1.6, 1).x > 0, true)
check('higher is higher', [P(1, 2.2, 0).y > 0, P(1, 0, 0).y < 0], [true, true])
check('the edge of the view is half the width of view', r2(P(cam.x + 1, 1.6, Math.tan((cam.fov * Math.PI) / 360)).x), 1)
check('behind you is behind', P(-3, 1.6, 0).ahead < 0, true)
const down = viewMatrix({ ...cam, shift: 0.2 }, 1.5)
check('looking down lifts the picture, so more floor shows', r2(projectPoint(down, [1, 1.6, 0]).y), 0.2)
const south = viewMatrix({ ...cam, x: 0, z: -1, yaw: Math.PI / 2 }, 1.5)
check('looking down the plan, left on the plan is to your right', projectPoint(south, [-1, 1.6, 1]).x > 0, true)
check('a wall shows from its room side only', scene.parts.filter(p => p.kind === 'wall').map(p => partShows(p, { ...cam, x: -4 }, true)), [true, true, true, false])
check('the ceiling can be left off', [partShows(scene.parts[2], cam, false), partShows(scene.parts[2], cam, true)], [false, true])

// ── where you start ──
const views = startViews(scene)
check('some places to stand', views.length >= 2 && views.every(v => [v.x, v.z, v.yaw].every(Number.isFinite)), true)
check('the first looks at what is in the room', scene.items.every(i => projectPoint(viewMatrix({ ...views[0], ...DEFAULT_CAMERA }, 1.5), [i.centre.x, 1, i.centre.z]).ahead > 0), true)
check('far enough back to see', Math.hypot(views[0].x - scene.items[0].centre.x, views[0].z - scene.items[0].centre.z) > 2, true)
// a tall fridge in one corner: you are not stood against it
const crowded = buildRoomScene({ ...input, symbols: [...input.symbols, sym('fridge', 'a-fridge', 40, 260, { depthMm: 650, rot: 270 })] })
const first = startViews(crowded)[0], fridge = crowded.items.find(i => i.id === 'fridge')!
check('not stood against a tall thing', distanceTo(first, fridge.points) >= 0.7, true)
check('the first places to stand are in the room, not out beyond it', startViews(scene).slice(0, 3).every(v => Math.abs(v.x) < 2 && Math.abs(v.z) < 1.5), true)
check('an empty room still has a view', startViews({ floor: scene.floor, items: [] }).length > 0, true)
const walked = walk(cam, scene.floor, 0.5)
check('walking goes the way you face', [r2(walked.x), r2(walked.z)], [-1, 0])
check('you cannot walk off', r2(walk(cam, scene.floor, 100).x), 5.5)

console.log(`${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
