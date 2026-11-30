// Electrics: appliance and heating connections, the consumer unit and fees, the retired underfloor heating point, and the gas hob connection in Plumbing.
// Run with: npx tsx __tests__/electrics-items.test.ts
import {
  calculateElectrics, POINT_TYPES, POINT_BY_ID, ROOM_TYPES, ROOM_TYPE_BY_ID, WHOLE_HOUSE_ITEMS, WHOLE_HOUSE_BY_ID, DEFAULT_SITUATIONS, GROUP_LABEL, electricsSubtotal,
  mergePlanHouse, type ElectricsRoom,
} from '../lib/electrics-units'
import { electricsDescriptionInput } from '../lib/electrics-wording'
import { describeElectrics, describeElectricsShort } from '../lib/electrics-description'
import { electricsFromScope, electricsPromptGuide } from '../lib/electrics-ai'
import { POINT_SHORT, BOARD_POINTS, planRoomsFromPoints, planBoardsFromPoints, electricsPlanKey, type ElectricPoint } from '../lib/electric-points'
import { electricSymbol } from '../lib/electric-symbols'
import { calculatePlumbing, FITTING_BY_ID, DEFAULT_SITUATIONS as PLUMB_SITUATIONS, type PlumbingRoom } from '../lib/plumbing-units'
import { plumbingDescriptionInput } from '../lib/plumbing-wording'
import { describePlumbing } from '../lib/plumbing-description'
import { PLUMB_SHORT, productCategoryFor } from '../lib/plumb-points'
import { plumbSymbol } from '../lib/plumb-symbols'

let passed = 0, failed = 0
const check = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++
  else { failed++; console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want)) }
}

const room = (name: string, points: Record<string, number>, over: Partial<ElectricsRoom> = {}): ElectricsRoom => ({ id: name.toLowerCase(), name, typeId: 'kitchen', points, situationId: null, mode: 'points', days: 1, dayRate: 260, fittings: [], ...over })
const calc = (rooms: ElectricsRoom[], wholeHouse: Record<string, number> = { certificate: 1 }) =>
  calculateElectrics({ rooms, wholeHouse, jobSituationId: 'new-build', situations: DEFAULT_SITUATIONS, pointRates: {}, fittingRates: {}, wholeHouseRates: {} })

// ── the new items and their sample prices ──
const prices = ['oven-single', 'oven-double', 'hob-electric', 'range-cooker', 'hob-gas', 'appliance', 'grid-switch', 'appliance-other', 'boiler-wiring', 'immersion', 'shower-elec', 'ufh-controls', 'doorbell', 'sensor-switch']
check('point prices', prices.map(id => POINT_BY_ID[id]?.rate), [75, 90, 90, 110, 65, 90, 120, 65, 180, 110, 120, 120, 60, 65])
check('fee prices', ['eicr', 'spd', 'second-cu', 'meter-tails', 'hob-circuit', 'bc-fee', 'make-safe'].map(id => WHOLE_HOUSE_BY_ID[id]?.rate), [200, 120, 350, 150, 150, 300, 260])
check('only the certificate is in the starting price', WHOLE_HOUSE_ITEMS.filter(w => w.defaultQty > 0).map(w => w.id), ['certificate'])
check('every group has a name', POINT_TYPES.every(p => !!GROUP_LABEL[p.group]), true)
check('no two points share an id', new Set(POINT_TYPES.map(p => p.id)).size, POINT_TYPES.length)
check('every point has marker letters, all different', [POINT_TYPES.every(p => !!POINT_SHORT[p.id]), new Set(POINT_TYPES.map(p => POINT_SHORT[p.id])).size], [true, POINT_TYPES.length])
check('every point has a plan symbol', POINT_TYPES.filter(p => !electricSymbol(p.id)).map(p => p.id), [])
check('every usual room uses points that exist and are offered', ROOM_TYPES.flatMap(r => Object.keys(r.points)).filter(id => !POINT_BY_ID[id] || POINT_BY_ID[id].retired), [])

// ── a new kitchen ──
const kitchen = ROOM_TYPE_BY_ID.kitchen.points
check('a new kitchen has an oven, a hob and appliance connections', [kitchen['oven-single'], kitchen['hob-electric'], kitchen.appliance, kitchen['fused-spur']], [1, 1, 3, 1])
const k = calc([room('Kitchen', { ...kitchen })])
// 520 sockets + 65 spur + 85 cooker switch + 75 oven + 90 hob + 270 appliances + 560 downlights + 50 + 50 + 90 + 45 + 45 = 1945, plus the 250 certificate
check('the usual kitchen total', electricsSubtotal(k.lines), 2195)
check('it reminds about the cooker circuit', k.warnings.some(w => w.includes('own circuit')), true)
check('the reminder goes with a circuit', calc([room('Kitchen', { ...kitchen })], { certificate: 1, 'hob-circuit': 1 }).warnings.some(w => w.includes('own circuit')), false)
check('shower, board, gas hob and underfloor reminders', calc([room('Bath', { 'shower-elec': 1, 'hob-gas': 1, ufh: 4 })], { certificate: 1, 'consumer-unit': 1 }).warnings.map(w => w.slice(0, 12)), ['An electric ', 'A new consum', 'Only the gas', 'Electric und'].map(w => w.slice(0, 12)))
check('surge protection stops the board reminder', calc([], { certificate: 1, 'consumer-unit': 1, spd: 1 }).warnings.some(w => w.includes('surge')), false)

// ── the words ──
const rooms = [room('Kitchen', { 'oven-double': 1, 'hob-electric': 1, appliance: 3, 'appliance-other': 2, 'boiler-wiring': 1 })]
const wh = { certificate: 1, eicr: 1, 'consumer-unit': 1, spd: 1, 'bc-fee': 1, 'make-safe': 2 }
const r = calc(rooms, wh)
const d = electricsDescriptionInput(rooms, wh, r)
const full = describeElectrics(d)
check('the room line names them', full.split('\n')[1], 'Kitchen: 1 double oven connection, 1 electric / induction hob connection, 3 appliance connections (switch above, socket below), 2 other appliance connections, 1 boiler and heating controls connection.')
check('the fees are named for the customer', full.split('\n')[2], 'Whole house: report on the existing wiring (EICR), consumer unit (new or upgraded, with RCBOs), surge protection device, the Building Control application fee, 2 days making safe or temporary power.')
check('the hint never reaches the quote', full.includes('microwave') || full.includes('dishwasher'), false)
check('an unticked fee is not claimed', describeElectrics(electricsDescriptionInput(rooms, wh, r, new Set(['wh|eicr', 'wh|make-safe']))).includes('Not included: report on the existing wiring (EICR), 2 days making safe or temporary power, '), true)
check('one day of making safe', describeElectricsShort(electricsDescriptionInput([], { certificate: 0, 'make-safe': 1 }, calc([], { certificate: 0, 'make-safe': 1 }))), 'Electrical installation: 1 day making safe or temporary power.')

// ── underfloor heating is no longer offered, but what has it keeps it ──
check('underfloor heating is retired', POINT_BY_ID.ufh.retired, true)
check('a saved room still prices it', calc([room('Kitchen', { ufh: 10 })]).lines.find(l => l.id === 'pt|kitchen|ufh')?.unitCost, 55)

// ── the AI quote ──
const guide = electricsPromptGuide()
check('the AI is told the new ids', ['oven-single', 'hob-gas', 'boiler-wiring', 'eicr', 'make-safe'].every(id => guide.includes(id)), true)
check('the AI is not offered underfloor heating', guide.includes('ufh = '), false)
const ai = electricsFromScope({ rooms: [{ name: 'Kitchen', points: { 'hob-gas': 1, ufh: 12 } }, { name: 'Bathroom', points: { ufh: 4 } }], wholeHouse: { eicr: 1, 'make-safe': 2 } })
check('the AI underfloor heating is dropped, and never swapped for a usual room', ai?.rooms.map(x => [x.name, x.points]), [['Kitchen', { 'hob-gas': 1 }]])
check('the AI fees are read', [ai?.wholeHouse.eicr, ai?.wholeHouse['make-safe'], ai?.wholeHouse.certificate], [1, 2, 1])

// ── the gas connection in Plumbing ──
check('gas hob connection', [FITTING_BY_ID['gas-hob'].rate, FITTING_BY_ID['gas-hob'].pcSum, PLUMB_SHORT['gas-hob'], !!plumbSymbol('gas-hob'), productCategoryFor('gas-hob')], [90, 0, 'GH', true, 'Kitchen Sinks & Appliances'])
const proom = (fittings: Record<string, number>, over: Partial<PlumbingRoom> = {}): PlumbingRoom => ({ id: 'k', name: 'Kitchen', typeId: 'kitchen', fittings, situationId: null, mode: 'fittings', days: 1, dayRate: 260, supply: 'client', specials: [], ...over })
const pcalc = (rm: PlumbingRoom) => calculatePlumbing({ rooms: [rm], wholeHouse: { 'pressure-test': 1 }, jobSituationId: 'new-build', situations: PLUMB_SITUATIONS, fittingRates: {}, specialRates: {}, wholeHouseRates: {}, pcRates: {} })
const gasOnly = proom({ 'gas-hob': 1 })
const g = pcalc(gasOnly)
check('priced at £90 with no supply line', g.lines.map(l => [l.id, l.unitCost]), [['fit|k|gas-hob', 90], ['wh|pressure-test', 150]])
check('it reminds about the gas pipe', g.warnings.some(w => w.includes('final connection only')), true)
const gw = describePlumbing(plumbingDescriptionInput([gasOnly], { 'pressure-test': 1 }, g))
check('a gas-only job is not worded as water pipework', [gw.startsWith('Gas work to each room below'), gw.includes('hot, cold'), gw.includes('Gas Safe registered engineer'), gw.includes('a new gas supply pipe from the meter, the hob or cooker itself, ')], [true, false, true, true])
const mixed = proom({ 'kitchen-sink': 1, 'gas-hob': 1 })
const mw = describePlumbing(plumbingDescriptionInput([mixed], { 'pressure-test': 1 }, pcalc(mixed)))
check('with a sink it is plumbing, with the gas said too', [mw.includes('hot, cold and waste pipework'), mw.includes('Gas Safe')], [true, true])
const none = proom({ 'kitchen-sink': 1 })
const nw = describePlumbing(plumbingDescriptionInput([none], { 'pressure-test': 1 }, pcalc(none)))
check('no gas, nothing about gas pipe', nw.includes('Gas Safe') || nw.includes('gas supply pipe'), false)
const offw = describePlumbing(plumbingDescriptionInput([mixed], { 'pressure-test': 1 }, pcalc(mixed), undefined, new Set(['fit|k|gas-hob'])))
check('unticked gas connection is not claimed', [offw.includes('Gas Safe'), offw.includes('fitting 1 gas hob / cooker connection in Kitchen')], [false, true])

// ── consumer units clicked on the plan ──
const pt = (id: string, typeId: string, roomName = 'Hall'): ElectricPoint => ({ id, typeId, roomName, x: 0, y: 0 })
check('each consumer unit is a real fee item, with letters and a symbol', BOARD_POINTS.map(b => [!!WHOLE_HOUSE_BY_ID[b.id], !!POINT_BY_ID[b.id], !!POINT_SHORT[b.id], !!electricSymbol(b.id)]), [[true, false, true, true], [true, false, true, true]])
check('their letters clash with no point', BOARD_POINTS.filter(b => POINT_TYPES.some(p => POINT_SHORT[p.id] === POINT_SHORT[b.id])).length, 0)
const placed = [pt('a', 'consumer-unit', 'Cupboard'), pt('b', 'dbl-socket'), pt('c', 'second-cu', 'Garage')]
check('they are not room points, and make no empty room', planRoomsFromPoints(placed).map(x => [x.name, x.counts]), [['Hall', { 'dbl-socket': 1 }]])
check('they are counted', planBoardsFromPoints(placed), { 'consumer-unit': 1, 'second-cu': 1 })
check('a price saved without any still matches', electricsPlanKey([placed[1]]), JSON.stringify(planRoomsFromPoints([placed[1]])))
check('adding one puts the price out of date', electricsPlanKey(placed) !== electricsPlanKey([placed[1]]), true)
const m1 = mergePlanHouse({ certificate: 1 }, { 'consumer-unit': 1 }, [], [])
check('the count follows the plan', [m1.wholeHouse, m1.followed], [{ certificate: 1, 'consumer-unit': 1 }, ['consumer-unit']])
check('taken off the plan it goes back to nothing', mergePlanHouse(m1.wholeHouse, {}, m1.followed, []).wholeHouse['consumer-unit'], 0)
check('a typed count is kept', mergePlanHouse({ 'consumer-unit': 2 }, { 'consumer-unit': 1 }, ['consumer-unit'], ['consumer-unit']).wholeHouse['consumer-unit'], 2)
check('one typed by hand and never on the plan is left alone', mergePlanHouse({ 'consumer-unit': 1, 'second-cu': 1 }, {}, [], []).wholeHouse, { 'consumer-unit': 1, 'second-cu': 1 })
check('the unit is priced', calc([], m1.wholeHouse).lines.map(l => [l.id, l.unitCost]), [['wh|certificate', 250], ['wh|consumer-unit', 550]])

console.log(`${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
