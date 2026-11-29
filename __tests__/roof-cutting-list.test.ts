/**
 * Tests for the roof cutting list from measured sizes (lib/roof-cutting-list.ts)
 *
 * Run with:   npx tsx __tests__/roof-cutting-list.test.ts
 */
import { gableCuttingList, pitchForHeight, type GableCutInput } from '../lib/roof-cutting-list'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol

// Hand-worked: 5.0m plate to plate, ridge in the middle, 35°, 47 x 150 rafters, 38mm ridge, 100mm plate, 300mm overhang, 3.6m long at 400 centres.
// run to the ridge face 2500 - 19 = 2481; cos 35 = 0.819152, tan = 0.700208, sin = 0.573576
// seat = min(100, 150 / (3 x 0.573576) = 87.17) = 87.17; notch 50; top of rafter above plate = 150/0.819152 - 87.17 x 0.700208 = 183.12 - 61.04 = 122.08
// ridge height = 122.08 + 2481 x 0.700208 = 122.08 + 1737.22 = 1859.3
// to the birdsmouth 2481 / 0.819152 = 3028.7; overall (2481 + 300) / 0.819152 = 3395.0; to order 3395 + 150 x 0.700208 (105.0) + 50 = 3550.03 -> 3551
const base: GableCutInput = { lengthMm: 3600, run1AMm: 2500, pitchDeg: 35, rafter: { widthMm: 47, depthMm: 150 }, centresMm: 400, overhangMm: 300, ridgeThicknessMm: 38, plateWidthMm: 100 }
const a = gableCuttingList(base)
const ra = a.members.filter(m => m.mark.startsWith('R') && m.mark !== 'RB')
t('by pitch: the ridge height is worked out', near(a.ridgeHeightMm, 1859), a.ridgeHeightMm)
t('both sides the same pitch', a.pitch1Deg === 35 && a.pitch2Deg === 35, a)
t('one length each side, 10 rafters a side (0 to 3600 at 400)', ra.length === 2 && ra.every(m => m.qty === 10), ra.map(m => [m.mark, m.qty]))
t('rafter length 3395', ra[0].lengthMm === 3395, ra[0].lengthMm)
t('birdsmouth 3029 from the ridge cut', ra[0].toBirdsmouthMm === 3029, ra[0].toBirdsmouthMm)
t('seat 87, notch 50 (a third of the rafter)', ra[0].seatMm === 87 && ra[0].notchMm === 50, ra[0])
t('to order 3551', near(ra[0].orderMm, 3551), ra[0].orderMm)
t('no warnings', a.warnings.length === 0, a.warnings)
t('20 rafters each from a 3.6m length', a.order.length === 1 && a.order[0].bars.length === 20 && a.order[0].bars.every(b => b.lengthMm === 3600), a.order[0])
t('the cuts are in words', ra[0].cuts.length === 3 && ra[0].cuts[0].includes('35°') && ra[0].cuts[1].includes('55°'), ra[0].cuts)

// The other way round: the ridge is in, its height is measured, the pitch is worked out
const b = gableCuttingList({ ...base, pitchDeg: undefined, ridgeHeightMm: 1859.3 })
t('by height: the pitch comes back as 35°', b.pitch1Deg === 35, b.pitch1Deg)
t('by height: the same rafter', b.members[0].lengthMm === 3395 && b.members[0].toBirdsmouthMm === 3029, b.members[0])
t('the height wins when both are given', gableCuttingList({ ...base, ridgeHeightMm: 2200 }).pitch1Deg > 35)
t('pitchForHeight: nothing reaches a silly height', pitchForHeight(90000, 2481, 150, 100) === null)

// Ridge not in the middle (an extension against the house): side 2 is shorter, so steeper
const c = gableCuttingList({ ...base, pitchDeg: undefined, ridgeHeightMm: 1859.3, run2AMm: 2000 })
t('off-centre ridge: side 2 is steeper and shorter, and it is said', c.pitch2Deg! > 35 && c.members[1].lengthMm < 3395 && c.warnings.some(w => w.includes('different pitches')), c)
// each side must still reach the same ridge: check side 2 from first principles
{ const m = c.members[1], p = (m.pitchDeg! * Math.PI) / 180, run = 2000 - 19
  const h = 150 / Math.cos(p) - Math.min(100, 150 / (3 * Math.sin(p))) * Math.tan(p) + run * Math.tan(p)
  t('side 2 reaches the ridge height (within the 0.1° rounding)', near(h, 1859.3, 6), h)
  t('side 2 length is its run and overhang over the cosine', near(m.lengthMm, (run + 300) / Math.cos(p), 3), m.lengthMm) }

// Plates out of parallel: 40mm wider at end B on side 1
const d = gableCuttingList({ ...base, run1BMm: 2540 })
const d1 = d.members.filter(m => m.name.endsWith('side 1'))
t('out of parallel: several lengths on side 1, getting longer toward end B', d1.length > 1 && d1[d1.length - 1].lengthMm > d1[0].lengthMm, d1.map(m => m.lengthMm))
t('every rafter is still counted (10 a side)', d1.reduce((s, m) => s + m.qty, 0) === 10)
t('positions are listed', d1[0].positionsMm![0] === 0 && d1[d1.length - 1].positionsMm!.includes(3600))
t('side 2 follows side 1 when it is not given (ridge midway)', d.members.filter(m => m.name.endsWith('side 2')).length === d1.length)
t('it warns how far out', d.warnings.some(w => w.includes('40mm out of parallel')), d.warnings)

// A lean-to: one side only
const e = gableCuttingList({ ...base, run2AMm: 0 })
t('lean-to: one side, 10 rafters, no second pitch', e.pitch2Deg === null && e.members.length === 1 && e.members[0].qty === 10, e)

// Ridge and ceiling joists
const f = gableCuttingList({ ...base, lengthMm: 7500, ridge: { widthMm: 38, depthMm: 200 }, ceilingJoist: { widthMm: 47, depthMm: 100 } })
const rb = f.members.find(m => m.mark === 'RB')!, cj = f.members.find(m => m.mark === 'CJ1')!
t('a 7.5m ridge is two lengths of 3.75m (longest sold 6.0m)', rb.qty === 2 && rb.lengthMm === 3750, rb)
t('ceiling joists run plate to plate, 5.0m, one per rafter pair', cj.lengthMm === 5000 && cj.qty === 20, cj)
t('three sections to order', f.order.length === 3 && f.order.every(o => o.tooLong.length === 0), f.order.map(o => o.section))
t('nothing bought is shorter than what is cut from it', f.order.every(o => o.bars.every(x => x.cuts.reduce((s, n) => s + n, 0) <= x.lengthMm)))
t('own stock lengths: a rafter longer than the longest is flagged', gableCuttingList({ ...base, stockMm: [2400, 3000] }).warnings.some(w => w.includes('longer than the longest')))

// A typed seat that is too deep warns; no overhang says so
t('a 100mm seat at 35° is 57mm deep: warned', gableCuttingList({ ...base, seatMm: 100 }).warnings.some(w => w.includes('more than a third')))
t('no overhang: the foot ends at the birdsmouth', (() => { const m = gableCuttingList({ ...base, overhangMm: 0 }).members[0]; return m.lengthMm === m.toBirdsmouthMm && m.cuts[2].includes('No overhang') })())
t('a low pitch warns', gableCuttingList({ ...base, pitchDeg: 12 }).warnings.some(w => w.includes('low')))

// Errors
const throws = (i: Partial<GableCutInput>) => { try { gableCuttingList({ ...base, ...i }); return false } catch { return true } }
t('no height and no pitch is refused', throws({ pitchDeg: undefined }))
t('zero length refused', throws({ lengthMm: 0 }))
t('ridge on top of the plate refused', throws({ run1AMm: 100 }))
t('a height no rafter can reach is refused', throws({ pitchDeg: undefined, ridgeHeightMm: 50 }))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
