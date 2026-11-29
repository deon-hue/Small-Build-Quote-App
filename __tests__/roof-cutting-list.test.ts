/**
 * Tests for the roof cutting list from measured sizes (lib/roof-cutting-list.ts)
 *
 * Run with:   npx tsx __tests__/roof-cutting-list.test.ts
 */
import { gableCuttingList, pitchForHeight, type GableCutInput } from '../lib/roof-cutting-list'
import { DEFAULT_FORM, cleanForm, formMissing, toEngineInput, stockFrom, formFromCalcState } from '../lib/roof-cut-form'
import { framingPlanSvg, cuttingListHtml, orderLine, rafterPictureTitle, rafterSvg, roofTypeSvg, ROOF_TYPES } from '../lib/roof-cutting-list-html'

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

// The form
t('an empty form says what is missing (height way)', formMissing(DEFAULT_FORM).length === 2, formMissing(DEFAULT_FORM))
t('pitch way: only the span is missing', formMissing({ ...DEFAULT_FORM, setBy: 'pitch' }).length === 1)
{ const f = { ...DEFAULT_FORM, setBy: 'pitch' as const, spanA: 5000, lengthMm: 3600 }
  const i = toEngineInput(f)
  t('pitch way: the span is halved for a two-sided roof, ridge midway', i.run1AMm === 2500 && i.run2AMm === undefined && i.pitchDeg === 35 && i.ridgeHeightMm === undefined, i)
  t('the form gives the same list as the engine by hand', gableCuttingList(i).members[0].lengthMm === 3395)
  t('a lean-to by pitch: the distance is not halved, no side 2', (() => { const x = toEngineInput({ ...f, sides: 1 }); return x.run1AMm === 5000 && x.run2AMm === 0 })())
  t('ridge already in: no ridge on the list; not in: it is', toEngineInput(f).ridge === null && toEngineInput({ ...f, ridgeIn: false }).ridge!.depthMm === 200) }
{ const i = toEngineInput({ ...DEFAULT_FORM, run1A: 2500, run2A: 2000, run2B: 2040, ridgeHeightMm: 1860 })
  t('height way: the runs and the height go through, the pitch does not', i.run1AMm === 2500 && i.run1BMm === undefined && i.run2AMm === 2000 && i.run2BMm === 2040 && i.ridgeHeightMm === 1860 && i.pitchDeg === undefined, i) }
t('stock lengths typed in metres or mm', JSON.stringify(stockFrom('2.4, 3.6 and 4800')) === '[2400,3600,4800]' && stockFrom('rubbish').length === 7)
{ const c = cleanForm({ sides: 1, setBy: 'pitch', lengthMm: -5, rafterD: 'x', pitchDeg: 400, ridgeIn: false, stock: 7, run1A: 2500 })
  t('a stored form is made safe', c.sides === 1 && c.setBy === 'pitch' && c.lengthMm === DEFAULT_FORM.lengthMm && c.rafterD === 150 && c.pitchDeg === 35 && c.ridgeIn === false && c.stock === DEFAULT_FORM.stock && c.run1A === 2500, c)
  t('nothing stored is the default form, read as already chosen', JSON.stringify(cleanForm(null)) === JSON.stringify({ ...DEFAULT_FORM, picked: true }))
  t('a new roof asks for its kind first; a list saved before does not', DEFAULT_FORM.picked === false && cleanForm({ sides: 1 }).picked === true && cleanForm({ sides: 1 }).roofType === 'lean-to' && cleanForm({ picked: false }).picked === false) }
{ const g = formFromCalcState({ AssemblyGableRoofDemo: { lengthMm: 8000, spanMm: 6000, pitchDeg: 40, rafterDepthMm: 175, rafterCentresMm: 600, eavesOverhangMm: 250 } })!
  t('from the quote calculator: timber sizes come across, measured sizes stay empty', g.sides === 2 && g.rafterD === 175 && g.centresMm === 600 && g.overhangMm === 250 && g.pitchDeg === 40 && g.run1A === 0 && g.ridgeHeightMm === 0 && g.spanA === 0, g)
  t('a lean-to calculator gives one side; no roof calculator gives nothing', formFromCalcState({ AssemblyMonoPitchRoofDemo: {} })!.sides === 1 && formFromCalcState({ Other: {} }) === null && formFromCalcState(undefined) === null) }

// The plan and the print-out
{ const svg = framingPlanSvg({ ...base, ceilingJoist: { widthMm: 47, depthMm: 100 } }, gableCuttingList({ ...base, ceilingJoist: { widthMm: 47, depthMm: 100 } }))
  t('plan: 20 rafters, 10 joists, two plates and the ridge', (svg.match(/stroke="#374151"/g) ?? []).length === 20 && (svg.match(/stroke="#9ca3af"/g) ?? []).length === 10 && (svg.match(/stroke="#92400e"/g) ?? []).length === 2 && svg.includes('Ridge'), svg.length)
  t('plan: a lean-to has one plate', (framingPlanSvg({ ...base, run2AMm: 0 }, e).match(/stroke="#92400e"/g) ?? []).length === 1)
  t('the order line groups the lengths', orderLine(a.order[0]) === '20 × 3.6m', orderLine(a.order[0]))
  const html = cuttingListHtml({ title: 'Roof <b>x</b>', job: 'Smith & Sons', address: '1 High St' }, base, a)
  t('print-out: escaped, has the list, the order and no pound sign', html.includes('Roof &lt;b&gt;x&lt;/b&gt;') && html.includes('Smith &amp; Sons') && html.includes('3395') && html.includes('20 × 3.6m') && !html.includes('£'), html.length) }

// The pictures
{ const m = rafterSvg({ mode: 'measure', pitchDeg: 35, overhang: true, byHeight: true })
  t('measure picture: A, B and C are lettered, with the plate and the ridge', ['>A<', '>B<', '>C<', 'plate', 'ridge', 'top of ridge'].every(x => m.includes(x)), m.length)
  t('no overhang: no C', !rafterSvg({ mode: 'measure', pitchDeg: 35, overhang: false, byHeight: true }).includes('>C<'))
  t('by pitch: B is worked out and the pitch is marked', (() => { const x = rafterSvg({ mode: 'measure', pitchDeg: 35, overhang: true, byHeight: false }); return x.includes('worked out') && x.includes('>pitch<') })())
  const r = rafterSvg({ mode: 'result', pitchDeg: 35, overhang: true, lengthMm: 3395, toBirdsmouthMm: 3029, seatMm: 87, notchMm: 50, ridgeHeightMm: 1859, mark: 'R1' })
  t('result picture carries the real figures', ['Length 3395', 'Birdsmouth at 3029', 'seat 87', 'notch 50', 'plumb cuts 35°', 'top of ridge 1859', '>R1<'].every(x => r.includes(x)), r.length)
  t('the picture is headed with the marks it is, and says when there are other lengths', rafterPictureTitle(a)!.title === 'The rafter (R1 and R2)' && rafterPictureTitle(c)!.title === 'The rafter (R1): 1 other length is in the list below', [rafterPictureTitle(a), rafterPictureTitle(c)])
  t('a silly pitch still draws (no NaN)', [2, 35, 89].every(p => !rafterSvg({ mode: 'result', pitchDeg: p, overhang: true }).includes('NaN')))
  t('the print-out has the rafter picture', cuttingListHtml({ title: 'x' }, base, a).includes('Birdsmouth at 3029'))
  t('gable and lean-to can be chosen, the hips say not built yet, every kind has a picture', ROOF_TYPES.filter(x => x.built).map(x => x.id).join() === 'gable,lean-to' && ROOF_TYPES.some(x => x.id === 'hip-wall' && !x.built) && ROOF_TYPES.every(x => roofTypeSvg(x.id).includes('<svg'))) }

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
