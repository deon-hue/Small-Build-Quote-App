// The staircases of the Take-off symbol library, on the plan and in the wall view. Run with: npx tsx __tests__/stair-symbols.test.ts
import { stairGeometry, stairShapes, stairOpts, isStair, STAIR_RAILS } from '../lib/stair-symbols'
import { LAYOUT_SYMBOLS, LAYOUT_SYMBOL_BY_ID, layoutShapes, startSize, type PlanSymbol } from '../lib/layout-symbols'
import { itemsOnFace, makeFace, faceProjector } from '../lib/wall-elevation'
import { stairArt } from '../lib/wall-elevation-art'

let passed = 0, failed = 0
const check = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++
  else { failed++; console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want)) }
}
const r = Math.round
const STAIRS = LAYOUT_SYMBOLS.filter(t => t.category === 'stairs')
check('six kinds of stair', STAIRS.map(t => t.id), ['st-straight', 'st-quarter', 'st-quarter-winder', 'st-half', 'st-half-winder', 'st-spiral'])
check('all marked as stairs, none priced', [STAIRS.every(t => isStair(t.id)), STAIRS.some(t => t.price)], [true, false])
check('nothing else is a stair', LAYOUT_SYMBOLS.filter(t => isStair(t.id)).length, 6)

// ── a straight stair, 2.6m long, 13 steps up 2.6m ──
const g = stairGeometry('st-straight', 2600, 860)
check('twelve treads for thirteen steps', g.steps.length, 12)
check('rising 200 each, the last a step below the floor above', [r(g.steps[0].z), r(g.steps[11].z), r(g.riserMm), r(g.goingMm)], [200, 2400, 200, 217])
check('from the left end to the right', [g.walk[0], g.walk[g.walk.length - 1]], [{ x: -1300, y: 0 }, { x: 1300, y: 0 }])
check('the handrail on the open side, rising', g.rails.map(run => run.map(p => [r(p.x), r(p.y), r(p.z)])), [[[-1300, 430, 200], [1300, 430, 2600]]])
check('no handrail when none is chosen', stairGeometry('st-straight', 2600, 860, { rail: 'none' }).rails, [])
const down = stairGeometry('st-straight', 2600, 860, { down: true })
check('up the other way: high on the left, the arrow turned', [r(down.steps[0].z), r(down.steps[11].z), down.walk[0].x], [2400, 200, 1300])
check('more steps, less rise', r(stairGeometry('st-straight', 2600, 860, { risers: 15, riseMm: 2700 }).riserMm), 180)

// ── turns ──
for (const t of STAIRS) {
  const s = startSize(t), geo = stairGeometry(t.id, s.w, s.d)
  check(t.id + ': a step for every tread', geo.steps.length, 12)
  check(t.id + ': heights climb one rise at a time', geo.steps.map(q => r(q.z)), Array.from({ length: 12 }, (_, i) => (i + 1) * 200))
  const out = geo.steps.flatMap(q => q.poly).filter(p => Math.abs(p.x) > s.w / 2 + 1 || Math.abs(p.y) > s.d / 2 + 1)
  check(t.id + ': every step inside its box', out.length, 0)
}
check('winders: three in a quarter turn, six in a half', [stairGeometry('st-quarter-winder', 2000, 1800).steps.filter(q => q.corner === 'winder').length, stairGeometry('st-half-winder', 1800, 1900).steps.filter(q => q.corner === 'winder').length], [3, 6])
check('one landing', [stairGeometry('st-quarter', 2200, 1900).steps.filter(q => q.corner === 'landing').length, stairGeometry('st-half', 2400, 2000).steps.filter(q => q.corner === 'landing').length], [1, 1])
const area = (p: { x: number; y: number }[]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y }, 0) / 2)
check('the quarter winders fill the corner square', r(stairGeometry('st-quarter-winder', 2000, 1800, { flightMm: 900 }).steps.filter(q => q.corner).reduce((s, q) => s + area(q.poly), 0)), 900 * 900)
check('the half winders fill the end of the box', r(stairGeometry('st-half-winder', 1800, 1900, { flightMm: 900 }).steps.filter(q => q.corner).reduce((s, q) => s + area(q.poly), 0)), 900 * 1900)

check('no stair starts out steeper than the usual limits', STAIRS.filter(t => { if (t.id === 'st-spiral') return false; const q = stairGeometry(t.id, startSize(t).w, startSize(t).d); return q.riserMm > 220 || q.goingMm < 220 }).map(t => t.id), [])

// ── made safe ──
check('silly values are held', stairOpts({ risers: 99, riseMm: -5, flightMm: 50, rail: 'wire' as never }), { flightMm: 400, risers: 24, riseMm: 400, rail: 'spindles', open: false, down: false })
let bad = ''
for (const t of STAIRS) for (const [w, d] of [[100, 100], [6000, 6000], [600, 6000], [6000, 600]]) for (const rail of STAIR_RAILS) for (const risers of [3, 24]) {
  const set = { rail: rail.id, risers }
  const text = JSON.stringify([stairShapes(t.id, w, d, set), stairArt(t.id, w, d, set, (x, y) => ({ u: x, out: y }), 2400)])
  if (/NaN|Infinity|null/.test(text)) bad += `${t.id} ${w}x${d} ${rail.id} ${risers}; `
}
check('every stair draws at any size', bad, '')
check('the library draws a stair with its own settings', layoutShapes('st-straight', 2600, 860, { risers: 5 }).shapes.length < layoutShapes('st-straight', 2600, 860).shapes.length, true)

// ── on a wall (1 plan pixel = 10mm); the top wall of a room, inside face along y = 0 ──
const mpp = 0.01
const face = makeFace({ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 0, y: 1 })
const sym = (over: Partial<PlanSymbol>): PlanSymbol => ({ id: 's', typeId: 'st-straight', x: 180, y: 43, widthMm: 2600, depthMm: 860, rot: 0, ...over })
const along = itemsOnFace(face, [sym({})], mpp, 2400)
check('along the wall: it shows, cut at the ceiling', along.map(i => [i.stair, i.view, i.fromMm, i.toMm, i.topMm]), [[true, 'front', 500, 3100, 2400]])
check('out in the room: not on the wall', itemsOnFace(face, [sym({ y: 200 })], mpp, 2400).length, 0)
check('beyond the wall: not on it', itemsOnFace(face, [sym({ y: -60 })], mpp, 2400).length, 0)
check('end on to the wall it shows too', itemsOnFace(face, [sym({ rot: 90, x: 180, y: 130 })], mpp, 2400).map(i => [i.fromMm, i.toMm]), [[1370, 2230]])
const at = faceProjector(face, sym({}), mpp)
check('the foot of the stair on the wall', [r(at(-1300, -430).u), r(at(-1300, -430).out)], [500, 0])
check('mirrored, the foot is at the other end', r(faceProjector(face, sym({ mirrored: true }), mpp)(-1300, 0).u), 3100)
const art = stairArt('st-straight', 2600, 860, { rail: 'none' }, at, 2400)
const rects = art.filter(a => a.k === 'rect') as { x: number; y: number; w: number; h: number }[]
check('solid to the floor: each step stands on it', rects.filter((_, i) => i % 2 === 0).every(a => r(a.y + a.h) === 2400), true)
check('seen along the wall: a rising row', rects.filter((_, i) => i % 2 === 0).map(a => [r(a.x), r(2400 - a.y)]).slice(0, 3), [[500, 200], [717, 400], [933, 600]])
const openArt = stairArt('st-straight', 2600, 860, { rail: 'none', open: true }, at, 2400).filter(a => a.k === 'rect') as { y: number; h: number }[]
check('open treads are thin', openArt.every(a => a.h <= 55), true)
check('spindles add to the picture, glass too', ['spindles', 'glass', 'rods'].every(rail => stairArt('st-straight', 2600, 860, { rail: rail as never }, at, 2400).length > art.length), true)
// every spindle reaches down onto a tread
for (const down of [false, true]) {
  const parts = stairArt('st-straight', 2600, 860, { rail: 'spindles', down }, at, 2400).filter(a => a.k === 'rect') as { x: number; y: number; w: number; h: number }[]
  const steps = stairGeometry('st-straight', 2600, 860, { down }).steps
  const floating = parts.filter(a => a.w === 32).filter(a => { const x = a.x + 16 - 500 - 1300; const s = steps.find(q => x > q.poly[0].x + 1 && x < q.poly[1].x - 1); return s && Math.abs(2400 - (a.y + a.h) - s.z) > 1 })
  check('spindles stand on their treads' + (down ? ', up the other way' : ''), floating.length, 0)
}
check('the spiral is open with a post', stairArt('st-spiral', 1600, 1600, { rail: 'none' }, at, 2400).length > 12, true)
check('the symbol has a usual height for the library', LAYOUT_SYMBOL_BY_ID['st-spiral'].heightMm, 2600)

console.log(`${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
