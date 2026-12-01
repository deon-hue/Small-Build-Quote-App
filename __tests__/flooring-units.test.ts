/**
 * Flooring (by room): the engine's numbers worked by hand.
 * Run with:   npx tsx __tests__/flooring-units.test.ts
 */
import { calculateFlooring, newFlooringRoom, FLOORING_ROOM_KIND_BY_ID, DEFAULT_FLOORING_SITUATIONS, methodFor, methodsFor, floorAreaOf, wasteOf, RATES, type FlooringRoom } from '../lib/flooring-units'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const near = (a: number, b: number, eps = 0.011) => Math.abs(a - b) <= eps

const room = (over: Partial<FlooringRoom> = {}, kind = 'living'): FlooringRoom => ({ ...newFlooringRoom('r1', 'Living room', kind, FLOORING_ROOM_KIND_BY_ID[kind]), ...over })
const run = (rooms: FlooringRoom[], sit = 'empty') => calculateFlooring({ rooms, jobSituationId: sit, situations: DEFAULT_FLOORING_SITUATIONS, rates: {} })
const line = (r: ReturnType<typeof run>, id: string) => r.lines.find(l => l.id === id)

// ── a 5 x 4 living room, laminate we supply, floating, straight ─────────────────────────
{
  const r = run([room({ typeId: 'laminate', method: 'floating', supply: 'us' })])
  t('area 20m²', r.totalNewM2 === 20)
  const f = line(r, 'floor|r1')!
  t('laminate bought with 7% waste', near(f.qty, 21.4) && f.unitCost === 16 && f.unit === 'm²', f)
  t('underlay 5% over the area', near(line(r, 'underlay|r1')!.qty, 21))
  t('no glue floating', !line(r, 'glue|r1'))
  t('sundries on the area', near(line(r, 'sundries|r1')!.qty, 20))
  // 20 x 0.30 = 6h fitter, helper 10% = 0.6 -> 0.5 rounded to half hour
  const fitter = r.labour.find(l => l.trade === 'floorer')!
  t('fitter 6h', fitter.hours === 6, fitter)
  const help = r.labour.find(l => l.trade === 'labourer')!
  t('helper 0.5h (10% of 6h to the half hour)', help.hours === 0.5, help)
  t('total hours 6.5', r.totalHours === 6.5)
}

// ── the client supplies the floor: no floor line, still our underlay and the fitting ──
{
  const r = run([room({ typeId: 'engineered', method: 'floating', supply: 'client' })])
  t('no floor line when the client supplies', !line(r, 'floor|r1'))
  t('underlay still ours', !!line(r, 'underlay|r1'))
  t('part says supplied by the client', r.rooms[0].parts.find(p => p.key === 'floor')!.text.includes('supplied by the client'))
  t('client warning', r.warnings.some(w => w.includes('client supplies the flooring')))
  t('acclimatise warning for engineered', r.warnings.some(w => w.includes('acclimatise')))
}

// ── herringbone: more waste, slower ────────────────────────────────────────────────────
{
  const r = run([room({ typeId: 'engineered', method: 'glued', layout: 'herringbone', supply: 'us' })])
  t('engineered 7% + herringbone 12% = 19%', wasteOf({ typeId: 'engineered', layout: 'herringbone', wastePct: null }) === 19)
  t('floor qty 20 x 1.19', near(line(r, 'floor|r1')!.qty, 23.8))
  t('glue on the area', near(line(r, 'glue|r1')!.qty, 20) && line(r, 'glue|r1')!.unitCost === 5.2)
  t('no underlay when glued', !line(r, 'underlay|r1'))
  // 20 x 0.55 x 1.6 = 17.6h
  t('hours 17.6 -> 17.5', r.labour.find(l => l.trade === 'floorer')!.hours === 17.5, r.labour)
}

// ── carpet: gripper rods round the room, underlay, no layout ──────────────────────────────
{
  const r = run([room({ typeId: 'carpet', method: 'gripper', layout: 'herringbone', supply: 'us' })])
  t('carpet waste 10% whatever the layout', wasteOf({ typeId: 'carpet', layout: 'herringbone', wastePct: null }) === 10)
  t('carpet bought 22m²', near(line(r, 'floor|r1')!.qty, 22))
  t('gripper rods 18m (2 x (5+4))', near(line(r, 'gripper|r1')!.qty, 18))
  t('carpet underlay £4.20', line(r, 'underlay|r1')!.unitCost === 4.2)
}

// ── a method the floor cannot have is replaced and said ───────────────────────────────────
{
  t('solid wood has nailed and glued only', methodsFor('solid').join() === 'glued,nailed')
  t('solid: nailed to timber, glued to concrete', methodFor('solid', 'timber') === 'nailed' && methodFor('solid', 'concrete') === 'glued')
  const r = run([room({ typeId: 'solid', method: 'floating', supply: 'us' })])
  t('floating solid becomes glued on concrete and is said', !!line(r, 'glue|r1') && r.warnings.some(w => w.includes('cannot be fitted')))
  const n = run([room({ typeId: 'laminate', method: 'nailed', subfloor: 'timber' })])
  t('laminate cannot be nailed', n.warnings.some(w => w.includes('cannot be fitted')))
}

// ── preparation ─────────────────────────────────────────────────────────────────────────
{
  const r = run([room({ typeId: 'laminate', supply: 'us', levelMm: 3, overlay: false, damp: 'liquid' })])
  const lv = line(r, 'level|r1')!
  // 20m² x 3mm x 1.7kg x 1.05 = 107.1kg
  t('levelling compound 107.1kg', near(lv.qty, 107.1) && lv.unit === 'kg', lv)
  t('primer on the area', near(line(r, 'primer|r1')!.qty, 20))
  t('liquid DPM £7', line(r, 'damp|r1')!.unitCost === 7)
  // hours: floating 6 + level 20 x (0.2 + 0.045)=4.9 + liquid damp 2.0 = 12.9 -> 13
  t('hours include the prep', r.labour.find(l => l.trade === 'floorer')!.hours === 13, r.labour)
  const ply = run([room({ typeId: 'laminate', supply: 'us', subfloor: 'timber', overlay: true })])
  t('ply overlay with 10% waste', near(line(ply, 'overlay|r1')!.qty, 22))
  t('levelling on timber warns', run([room({ subfloor: 'timber', levelMm: 3 })]).warnings.some(w => w.includes('timber floor')))
  t('no DPM on concrete warns', run([room({ typeId: 'laminate' })]).warnings.some(w => w.includes('damp-proof membrane')))
  t('sheet vinyl does not warn about it', !run([room({ typeId: 'vinyl' })]).warnings.some(w => w.includes('no damp-proof membrane is priced')))
  t('nailing on concrete warns', run([room({ typeId: 'engineered', method: 'nailed', subfloor: 'concrete' })]).warnings.some(w => w.includes('nailing needs a timber floor')))
}

// ── underfloor heating ──────────────────────────────────────────────────────────────────
{
  const r = run([room({ typeId: 'laminate', supply: 'us', underfloorHeating: true })])
  t('UFH underlay costs more', near(line(r, 'underlay|r1')!.unitCost, 3.0) && line(r, 'underlay|r1')!.name.includes('low-tog'), line(r, 'underlay|r1'))
  t('UFH warning', r.warnings.some(w => w.includes('underfloor heating')))
  t('solid on UFH warns', run([room({ typeId: 'solid', underfloorHeating: true })]).warnings.some(w => w.includes('solid hardwood over underfloor')))
  t('nailed over UFH warns', run([room({ typeId: 'engineered', method: 'nailed', subfloor: 'timber', underfloorHeating: true })]).warnings.some(w => w.includes('cannot be nailed')))
}

// ── door bars, cuts, area not floored, true area, uplift ───────────────────────────────────
{
  const r = run([room({ supply: 'us', thresholds: 2, pipeCuts: 3, notFlooredM2: 2 })])
  t('area less the fixed units', floorAreaOf(room({ notFlooredM2: 2 })) === 18 && r.totalNewM2 === 18)
  t('2 door bars at £14', line(r, 'bars|r1')!.qty === 2 && line(r, 'bars|r1')!.unitCost === 14)
  // 18 x 0.3 = 5.4 + 0.6 + 0.6 = 6.6 -> 6.5
  t('hours with bars and cuts', r.labour.find(l => l.trade === 'floorer')!.hours === 6.5, r.labour)
  t('true area from the plan', floorAreaOf(room({ areaOverrideM2: 17.3 })) === 17.3)
  const occ = run([room({ supply: 'us' })], 'occupied')
  t('occupied adds 15%: 6h x 1.15 = 6.9 -> 7', occ.labour.find(l => l.trade === 'floorer')!.hours === 7)
  const own = run([room({ supply: 'us', situationId: 'hard' })], 'empty')
  t('a room can have its own situation: 6 x 1.2 = 7.2 -> 7', own.labour.find(l => l.trade === 'floorer')!.hours === 7)
  t('zero area gives nothing', run([room({ lengthM: 0, widthM: 0 })]).lines.length === 0)
}

// ── sanding and refinishing ─────────────────────────────────────────────────────────────────
{
  const r = run([room({ work: 'refinish', gaps: 'some', finish: 'oil', repairs: 4 })])
  t('refinish has no new floor, underlay or glue', !line(r, 'floor|r1') && !line(r, 'underlay|r1') && r.totalNewM2 === 0 && r.totalRefinishM2 === 20)
  t('sanding paper on the area', near(line(r, 'abrasive|r1')!.qty, 20))
  t('gap filler, finish and repairs', near(line(r, 'gaps|r1')!.unitCost, 0.9) && near(line(r, 'finish|r1')!.unitCost, 3.4) && line(r, 'repairs|r1')!.qty === 4)
  // 20m² -> 1 day (25 m² a day)
  t('one sander day', r.sanderDays === 1 && line(r, 'sander|job')!.qty === 1 && line(r, 'sander|job')!.category === 'plant')
  // 20 x 0.4 = 8 + gaps 20 x 0.06 = 1.2 + oil 20 x 0.14 = 2.8 + repairs 4 x 0.4 = 1.6 = 13.6 -> 13.5
  t('refinish hours 13.5', r.labour.find(l => l.trade === 'floorer')!.hours === 13.5, r.labour)
  t('dust and thickness warnings', r.warnings.some(w => w.includes('sanding takes off')) && r.warnings.some(w => w.includes('dust')))
  const two = run([room({ id: 'a', work: 'refinish' }), room({ id: 'b', work: 'refinish', lengthM: 6, widthM: 5 })])
  t('two rooms share the sander: 50m² = 2 days', two.sanderDays === 2 && two.lines.filter(l => l.id === 'sander|job').length === 1, two.sanderDays)
  t('no finish says sanded only', run([room({ work: 'refinish', finish: 'none' })]).rooms[0].parts.some(p => p.text.includes('sanded only')))
  t('no sander with no refinishing', !run([room({})]).lines.some(l => l.id === 'sander|job'))
}

// ── rates typed over, errors ─────────────────────────────────────────────────────────────────
{
  const r = calculateFlooring({ rooms: [room({ supply: 'us' })], jobSituationId: 'empty', situations: DEFAULT_FLOORING_SITUATIONS, rates: { floor: 22 } })
  t('a typed rate wins', line(r, 'floor|r1')!.unitCost === 22)
  t('our own allowance wins over the sample', line(run([room({ supply: 'us', priceM2: 30 })]), 'floor|r1')!.unitCost === 30)
  t('own waste wins', near(line(run([room({ supply: 'us', wastePct: 15 })]), 'floor|r1')!.qty, 23))
  const throws = (fn: () => void) => { try { fn(); return false } catch { return true } }
  t('negative length throws', throws(() => run([room({ lengthM: -1 })])))
  t('negative bars throws', throws(() => run([room({ thresholds: -1 })])))
  t('waste over 60% throws', throws(() => run([room({ wastePct: 70 })])))
  t('an area not floored over the room warns', run([room({ notFlooredM2: 30 })]).warnings.some(w => w.includes('more than the room')))
  t('wide floating floor warns', run([room({ lengthM: 9, widthM: 4 })]).warnings.some(w => w.includes('expansion break')))
  t('rates exist', RATES.sanderPerDay === 90)
}

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
