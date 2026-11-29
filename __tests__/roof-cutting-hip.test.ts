/**
 * Tests for the hipped roof cutting list (lib/roof-cutting-hip.ts)
 *
 * Run with:   npx tsx __tests__/roof-cutting-hip.test.ts
 */
import { hipCuttingList, type HipCutInput } from '../lib/roof-cutting-hip'
import { gableCuttingList } from '../lib/roof-cutting-list'
import { DEFAULT_FORM, cleanForm, formMissing, isHipType, toHipInput } from '../lib/roof-cut-form'
import { ROOF_TYPES, cuttingListHtml, hipMeasureSvg, hipOtherEnd, hipMeasureLayout, hipPlanSvg, memberSvg, PIC_BOX_W, rafterMeasureLayout, rafterPictureTitle, rafterSvg, roofTypeSvg } from '../lib/roof-cutting-list-html'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol

// Hand-worked: 8.0m long, 5.0m span (2500 to the ridge centre), 35°, 47 x 150 rafters, 47 x 200 hips, 38mm ridge, 100mm plate, 300 overhang, 400 centres, hipped both ends.
// to the ridge face r = 2481; tan 35 = 0.700208, cos = 0.819152; rise = 2481 x 0.700208 = 1737.2; rafter tops 122.1 above the plate; ridge 1859.3 above the plate
// ridge = 8000 - 5000 + 38 = 3038 (the usual rule). Commons at 2481, 2881 ... 5281 and 5519: 9 pairs.
// hip on plan = 2481 x 1.41421 = 3508.7; hip pitch = atan(1737.2 / 3508.7) = 26.34°, cos = 0.896168
// hip to the birdsmouth 3508.7 / 0.896168 = 3915.2; tail on plan 300 x 1.41421 = 424.3; hip length (3508.7 + 424.3) / 0.896168 = 4388.6
// hip side cut = atan(1 / 0.896168) = 48.1°; drop = 23.5 x 0.707107 x 0.700208 = 11.6
// first side jack 400 back from the first common: 2081 from the corner; less half the hip on the skew 23.5 x 1.41421 = 33.2 -> 2047.8 on plan
// its side cut = atan(1 / 0.819152) = 50.7°; long point adds 23.5 x 1.220775 = 28.7; to the birdsmouth 2047.8 / 0.819152 + 28.7 = 2528.6; length (2047.8 + 300) / 0.819152 + 28.7 = 2894.8
// each jack is 400 / 0.819152 = 488.3 shorter than the one before
const base: HipCutInput = { lengthMm: 8000, runMm: 2500, pitchDeg: 35, hipB: true, rafter: { widthMm: 47, depthMm: 150 }, hip: { widthMm: 47, depthMm: 200 }, centresMm: 400, overhangMm: 300, ridgeThicknessMm: 38, plateWidthMm: 100 }
const a = hipCuttingList(base)
const by = (k: string) => a.members.filter(m => m.mark.startsWith(k) && /^\D+\d+$/.test(m.mark) && m.mark.replace(/\d+$/, '') === k)
const R = by('R')[0], CR = by('CR'), H = by('H'), SJ = by('SJ'), EJ = by('EJ')
t('ridge 3038 long (length less span plus ridge thickness)', a.ridgeLengthMm === 3038, a.ridgeLengthMm)
t('ridge 1859 above the plate, sides 35°', near(a.ridgeHeightMm, 1859) && a.pitch1Deg === 35, a)
t('9 pairs of commons from 2481 to 5519', a.commonsAt.length === 9 && a.commonsAt[0] === 2481 && a.commonsAt[8] === 5519 && R.qty === 18, a.commonsAt)
t('commons are the gable rafter: 3395, birdsmouth 3029, seat 87', R.lengthMm === 3395 && R.toBirdsmouthMm === 3029 && R.seatMm === 87, R)
t('the same rafter as the gable list gives', gableCuttingList({ lengthMm: 3038, run1AMm: 2500, pitchDeg: 35, rafter: base.rafter, centresMm: 400, overhangMm: 300, ridgeThicknessMm: 38, plateWidthMm: 100 }).members[0].lengthMm === R.lengthMm)
t('one crown rafter group, 2 of them (one each end), the same length as a common', CR.length === 1 && CR[0].qty === 2 && CR[0].lengthMm === 3395, CR)
t('one hip group, 4 hips', H.length === 1 && H[0].qty === 4, H)
t('hip pitch 26.3°', H[0].pitchDeg === 26.3, H[0].pitchDeg)
t('hip length 4389, birdsmouth at 3915', near(H[0].lengthMm, 4389) && near(H[0].toBirdsmouthMm!, 3915), H[0])
t('hip side cut 48.1°', H[0].sideCutDeg === 48.1, H[0].sideCutDeg)
t('hip dropped 12mm, on plan 3509', a.ends[0].dropMm === 12 && a.ends[0].hipPlanMm === 3509, a.ends[0])
t('the hip words say the drop, the double side cut and the shortening', H[0].cuts.join(' ').includes('12mm lower') && H[0].cuts.join(' ').includes('double side cut') && H[0].cuts.join(' ').includes('shorten'), H[0].cuts)
t('5 side jacks a corner, at 2081, 1681, 1281, 881, 481 from the corner', a.ends[0].sideJackAt.join() === '2081,1681,1281,881,481', a.ends[0].sideJackAt)
t('5 side jack lengths, 4 of each (two sides, two ends)', SJ.length === 5 && SJ.every(m => m.qty === 4), SJ.map(m => [m.lengthMm, m.qty]))
t('first side jack 2895 long, birdsmouth at 2529, side cut 50.7°', near(SJ[0].lengthMm, 2895) && near(SJ[0].toBirdsmouthMm!, 2529) && SJ[0].sideCutDeg === 50.7, SJ[0])
t('each jack 488 shorter than the last', SJ.slice(1).every((m, i) => near(SJ[i].lengthMm - m.lengthMm, 488.3, 1.1)), SJ.map(m => m.lengthMm))
t('end jacks: 5 a side of the crown, from 2100 from the corner', a.ends[0].endJackAt.join() === '2100,1700,1300,900,500' && EJ.length === 5 && EJ.every(m => m.qty === 4), a.ends[0].endJackAt)
// end jack at 2100 from the corner: on plan 2100 - 33.2 = 2066.8; length (2066.8 + 300) / 0.819152 + 28.7 = 2918.0
t('first end jack 2918 long', near(EJ[0].lengthMm, 2918), EJ[0].lengthMm)
t('no warnings for a plain hip', a.warnings.length === 0, a.warnings)
t('everything is 47 x 150 or 47 x 200 and ordered in whole lengths', a.order.length === 2 && a.order.every(o => o.tooLong.length === 0 && o.bars.every(b => b.cuts.reduce((s, n) => s + n, 0) <= b.lengthMm)), a.order.map(o => [o.section, o.bars.length]))
t('the hips come from 4.8m lengths', a.order.find(o => o.section === '47 × 200')!.bars.every(b => b.lengthMm === 4800) && a.order.find(o => o.section === '47 × 200')!.bars.length === 4, a.order.find(o => o.section === '47 × 200'))
t('facts for the sheet: the ridge and the hip pitch', a.extra!.some(e => e.value.includes('3038')) && a.extra!.some(e => e.value.includes('26.3°')), a.extra)

// The other way: the ridge height measured
const b = hipCuttingList({ ...base, pitchDeg: undefined, ridgeHeightMm: 1859.3 })
t('by height: 35° comes back and the same hip', b.pitch1Deg === 35 && near(b.members.find(m => m.mark === 'H1')!.lengthMm, 4389), b.pitch1Deg)

// One hipped end, the other a gable or a wall: the commons and ridge run to end B
const c = hipCuttingList({ ...base, hipB: false })
t('one hip end: ridge 8000 - 2481 = 5519, 2 hips, 1 crown, commons to the far end', c.ridgeLengthMm === 5519 && c.members.find(m => m.mark === 'H1')!.qty === 2 && c.members.find(m => m.mark === 'CR1')!.qty === 1 && c.commonsAt[c.commonsAt.length - 1] === 8000 && c.ends.length === 1, c.ridgeLengthMm)
t('one hip end: side jacks 2 of each', c.members.filter(m => m.mark.startsWith('SJ')).every(m => m.qty === 2))

// A measured ridge end that is NOT the same as the sides: the hipped end is steeper
// end of ridge 2000 from the end plate: tan = 1737.2 / 2000 = 0.86861 -> 40.98°; seat = (150 / cos - 122.08) / tan = (198.69 - 122.08) / 0.86861 = 88.2; overhang 300 x 0.700208 / 0.86861 = 241.8
const d = hipCuttingList({ ...base, endRunAMm: 2000 })
const dA = d.ends[0]
t('steeper end: 41.0°, seat 88, overhang 242', dA.pitchDeg === 41 && dA.seatMm === 88 && dA.overhangMm === 242, dA)
t('it is said, with the seat and overhang', d.warnings.some(w => w.includes('End A is hipped at 41°') && w.includes('242mm')), d.warnings)
t('end B is still the plain hip, so two hip groups and two crowns', d.members.filter(m => m.mark.startsWith('H')).length === 2 && d.members.filter(m => m.mark.startsWith('CR')).length === 2 && d.ends[1].pitchDeg === 35)
// the steeper end's hip: on plan hypot(2000, 2481) = 3186.8; pitch atan(1737.2 / 3186.8) = 28.6°; two different side cuts
{ const h1 = d.members.find(m => m.mark === 'H1')!
  t('its hip: 28.6°, two different side cuts in the words', h1.pitchDeg === 28.6 && h1.cuts[0].includes('on the hipped-end side') && !h1.cuts[0].includes('the same'), h1)
  // both faces must reach the ridge: the crown's rise over its run
  const cr = d.members.find(m => m.mark === 'CR1')!, p = (cr.pitchDeg! * Math.PI) / 180
  t('the crown still reaches the ridge height', near(150 / Math.cos(p) - cr.seatMm! * Math.tan(p) + 2000 * Math.tan(p), 1859.3, 5), cr)
  t('ridge shorter by the difference: 8000 - 2000 - 2481', d.ridgeLengthMm === 3519, d.ridgeLengthMm) }
t('an end far too steep for a plain birdsmouth is flagged', hipCuttingList({ ...base, endRunAMm: 900 }).warnings.some(w => w.includes('set this end out on the job')))

// ridge, joists, stock
const f = hipCuttingList({ ...base, ridge: { widthMm: 38, depthMm: 225 }, ceilingJoist: { widthMm: 47, depthMm: 100 } })
t('ridge board 3038 and 9 ceiling joists of 5000', f.members.find(m => m.mark === 'RB')!.lengthMm === 3038 && f.members.find(m => m.mark === 'CJ1')!.qty === 9 && f.members.find(m => m.mark === 'CJ1')!.lengthMm === 5000)
t('short stock: the hips are flagged as too long', hipCuttingList({ ...base, stockMm: [2400, 3600] }).warnings.some(w => w.includes('47 × 200') && w.includes('longer than the longest')))
t('no overhang: hip ends at its birdsmouth', (() => { const m = hipCuttingList({ ...base, overhangMm: 0 }).members.find(x => x.mark === 'H1')!; return m.lengthMm === m.toBirdsmouthMm })())

// errors
const throws = (i: Partial<HipCutInput>) => { try { hipCuttingList({ ...base, ...i }); return false } catch { return true } }
t('too short for a ridge (a pyramid) is refused with a plain message', (() => { try { hipCuttingList({ ...base, lengthMm: 4900 }); return false } catch (e) { return String(e).includes('pyramid') } })())
t('no height or pitch refused', throws({ pitchDeg: undefined }))
t('no hip size refused', throws({ hip: { widthMm: 0, depthMm: 200 } }))
t('a height nothing reaches refused', throws({ pitchDeg: undefined, ridgeHeightMm: 40 }))

// the form
{ const f = { ...DEFAULT_FORM, picked: true, roofType: 'hip', setBy: 'pitch' as const, lengthMm: 8000, spanA: 5000 }
  const i = toHipInput(f)
  t('form: by pitch the span is halved, both ends hipped, hip size from the form', i.runMm === 2500 && i.hipB === true && i.pitchDeg === 35 && i.hip.depthMm === 200 && i.endRunAMm === undefined, i)
  t('form gives the hand-worked list', hipCuttingList(i).ridgeLengthMm === 3038)
  t('hip against a wall or a gable: end B is not hipped, and its E is ignored', toHipInput({ ...f, roofType: 'hip-wall', endRunB: 1800 }).hipB === false && toHipInput({ ...f, roofType: 'hip-gable', endRunB: 1800 }).endRunBMm === undefined)
  t('by height: A and the height go through, with E', (() => { const x = toHipInput({ ...f, setBy: 'height', run1A: 2500, ridgeHeightMm: 1859, endRunA: 2000 }); return x.runMm === 2500 && x.ridgeHeightMm === 1859 && x.pitchDeg === undefined && x.endRunAMm === 2000 })())
  t('a hip with no hip size says so', formMissing({ ...f, hipD: 0 }).some(m => m.includes('hip rafter')))
  t('a stored hip form keeps its kind; a stored lean-to still reads as one', cleanForm({ roofType: 'hip-wall', sides: 2, endRunA: 2000 }).roofType === 'hip-wall' && cleanForm({ roofType: 'hip-wall', endRunA: 2000 }).endRunA === 2000 && cleanForm({ sides: 1 }).roofType === 'lean-to' && isHipType('hip-gable') && !isHipType('gable')) }
// the pictures and the print-out
{ t('the three hipped kinds can now be chosen; only the flat roof is still to come', ROOF_TYPES.filter(x => !x.built).map(x => x.id).join() === 'flat' && ROOF_TYPES.every(x => roofTypeSvg(x.id).includes('<svg')))
  t('what to measure: A and E lettered, a wall or a gable drawn at end B', hipMeasureSvg('hip').split('>E<').length === 3 && hipMeasureSvg('wall').includes('>wall<') && hipMeasureSvg('wall').split('>E<').length === 2 && hipMeasureSvg('gable').includes('>gable<') && hipMeasureSvg('hip').includes('>A<'))
  t('other end from the kind', hipOtherEnd('hip') === 'hip' && hipOtherEnd('hip-wall') === 'wall' && hipOtherEnd('hip-gable') === 'gable')
  const plan = hipPlanSvg(base, a, 'hip')
  t('plan: 18 commons, 8 hip lines, 2 crowns, 20 side jacks, 20 end jacks, the ridge length and no NaN', (plan.match(/stroke="#374151"/g) ?? []).length === 18 && (plan.match(/stroke="#c2410c"/g) ?? []).length === 8 && (plan.match(/stroke="#7c3aed"/g) ?? []).length === 2 && (plan.match(/stroke="#2563eb"/g) ?? []).length === 20 && (plan.match(/stroke="#0891b2"/g) ?? []).length === 20 && plan.includes('Ridge 3038') && !plan.includes('NaN'), plan.length)
  t('plan: the jacks carry their marks', ['>SJ1<', '>SJ5<', '>EJ1<', '>EJ5<', '>CR1<', '>H1<'].every(x => plan.includes(x)))
  t('plan with a wall at end B has one hipped end drawn', (hipPlanSvg({ ...base, hipB: false }, c, 'wall').match(/stroke="#c2410c"/g) ?? []).length === 4)
  t('the rafter picture is of the commons, and says the other lengths are in the list', rafterPictureTitle(a)!.title === 'The rafter (R1)', rafterPictureTitle(a))
  const html = cuttingListHtml({ title: 'Hip' }, base, a, plan)
  t('print-out: hips, side cuts, the ridge length, the plan given, no pound sign', html.includes('Hip rafter') && html.includes('Side cut') && html.includes('48.1°') && html.includes('3038mm long') && html.includes('Ridge 3038') && !html.includes('£'), html.length) }

// the cutting list in pictures: one for every line of the list
{ const a = hipCuttingList(base)
  const pic = (mark: string) => memberSvg(a.members.find(m => m.mark === mark)!)
  t('picture of a common: its length, birdsmouth, seat and plumb cut, no side view', pic('R1').includes('Length 3395') && pic('R1').includes('Birdsmouth at 3029') && pic('R1').includes('seat 87, notch 50 deep') && pic('R1').includes('plumb cut 35°') && !pic('R1').includes('side cut'))
  t('picture of a hip: its length, pitch and double side cut', pic('H1').includes('Length 4389') && pic('H1').includes('plumb cut 26.3°') && pic('H1').includes('double side cut 48.1°') && pic('H1').includes('over the plate corner'))
  t('picture of a jack: its side cut to the long point', pic('SJ1').includes('Length 2895') && pic('SJ1').includes('>side cut 50.7°<') && pic('SJ1').includes('long point'))
  const g = gableCuttingList({ lengthMm: 4000, run1AMm: 2500, pitchDeg: 35, rafter: { widthMm: 47, depthMm: 150 }, centresMm: 400, overhangMm: 0, ridgeThicknessMm: 38, plateWidthMm: 100, ridge: { widthMm: 38, depthMm: 200 }, ceilingJoist: { widthMm: 47, depthMm: 100 } })
  const all = g.members.map(memberSvg)
  t('no overhang, a ridge board and a joist all draw, with no NaN', all.length === g.members.length && all.every(x => x.startsWith('<svg') && !x.includes('NaN')) && all.some(x => x.includes('square cut both ends')) && all.some(x => x.includes('top corners cut to the pitch')) && !all[0].includes('Birdsmouth at'))
  const html = cuttingListHtml({ title: 'Hip' }, base, a, hipPlanSvg(base, a, 'hip'))
  t('print-out has a picture for every line and still no pound sign', (html.match(/class="pic"/g) ?? []).length === a.members.length && html.includes('Cutting list in pictures') && !html.includes('£') && !html.includes('NaN')) }

// typing boxes on the measuring pictures: each picture says where its boxes go, and every box sits inside the picture
{ const inside = (at: { x: number; y: number } | null, w: number, h: number) => !at || (at.x >= 0 && at.x + PIC_BOX_W <= w && at.y - 18 >= 0 && at.y + 18 <= h)
  const clear = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.abs(p.x - q.x) >= PIC_BOX_W || Math.abs(p.y - q.y) >= 36
  let fine = true
  for (const pitch of [12, 22.5, 35, 45, 60]) for (const byHeight of [true, false]) {
    const r = rafterMeasureLayout({ pitchDeg: pitch, byHeight })
    const boxes = [r.at.A, r.at.C, byHeight ? r.at.B : r.at.pitch]
    if (!boxes.every(b => inside(b, r.w, r.h)) || !clear(boxes[0], boxes[1]) || !clear(boxes[0], boxes[2]) || !clear(boxes[1], boxes[2]) || r.svg.includes('NaN') || !r.svg.includes(`width="${r.w}"`)) fine = false
  }
  t('rafter picture: the A, B or pitch, and C boxes are inside the picture and clear of each other at every pitch', fine)
  t('with boxes the bare letters are not drawn twice, and the overhang is always shown', !rafterMeasureLayout({ pitchDeg: 35, byHeight: true }).svg.includes('>A<') && rafterMeasureLayout({ pitchDeg: 35, byHeight: true }).svg.includes('C: overhang'))
  t('the plain picture is unchanged: letters on it, scaled to fit', rafterSvg({ mode: 'measure', pitchDeg: 35, overhang: true, byHeight: true }).includes('>A<') && rafterSvg({ mode: 'measure', pitchDeg: 35, overhang: true, byHeight: true }).includes('width="100%"'))
  let hipFine = true
  for (const o of ['hip', 'wall', 'gable'] as const) { const hm = hipMeasureLayout(o); const bs = [hm.at.length, hm.at.A, hm.at.EA, ...(hm.at.EB ? [hm.at.EB] : [])]
    if (!bs.every(b => inside(b, hm.w, hm.h)) || bs.some((b, i) => bs.some((c, j) => j > i && !clear(b, c))) || (o === 'hip') !== !!hm.at.EB) hipFine = false }
  t('hip picture: length, A and E boxes inside and clear, a second E only when both ends are hipped', hipFine) }

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
