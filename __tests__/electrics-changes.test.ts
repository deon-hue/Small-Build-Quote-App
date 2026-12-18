// Changes to the electrics made on site by the electrician (+ / - against the electrical schedule), and the draft variation. Run: npx tsx __tests__/electrics-changes.test.ts
import fs from 'node:fs'
import { buildElectricalSchedule } from '../lib/electrics-schedule'
import { DEFAULT_SITUATIONS, type ElectricsSavedState } from '../lib/electrics-units'
import { canSeeElectricsPrices, canUseElectricsSchedule, changeSheet, changeWords, checkChanges, ELECTRICS_MARKER, sellEach, variationDraft } from '../lib/electrics-changes'

let failed = 0
function check(name: string, ok: boolean, got?: unknown) {
  if (!ok) { failed++; console.log('FAIL', name, got === undefined ? '' : JSON.stringify(got)) }
}

const state: ElectricsSavedState = {
  rooms: [
    { id: 'room-1', name: 'Kitchen', typeId: 'kitchen', points: { 'dbl-socket': 6, 'fused-spur': 1, downlight: 8, pendant: 0 }, situationId: null, mode: 'points', days: 1, dayRate: 260,
      fittings: [{ id: 'fit-1', typeId: 'pendant-cluster', name: 'Bar pendants', count: 2, supply: 'us', fittingCost: 90 }] },
    { id: 'room-2', name: 'Study', typeId: 'study', points: { 'dbl-socket': 2 }, situationId: null, mode: 'days', days: 2, dayRate: 260, fittings: [] },
    { id: 'room-3', name: 'Empty', typeId: 'other', points: {}, situationId: null, mode: 'points', days: 1, dayRate: 260, fittings: [] },
  ],
  wholeHouse: { certificate: 1, 'bc-fee': 1, 'consumer-unit': 1 },
  jobSituationId: 'refurb', situations: DEFAULT_SITUATIONS, pointRates: {}, fittingRates: {}, wholeHouseRates: {},
  profitPct: 20, rateOverrides: { 'pt|room-1|downlight': 100 }, disabledLayerIds: ['pt|room-1|fused-spur', 'fitmat|room-1|fit-1', 'wh|consumer-unit'],
  labourLines: [], miscMaterialLines: [], name: 'Electrical installation', location: '', qty: 1,
}

const sheet = changeSheet([{ state }])
const kitchen = sheet.rooms.find(r => r.title === 'Kitchen')!
check('a room priced by the day has no points to change; an empty room can still be added to', sheet.rooms.map(r => r.title).join('|') === 'Kitchen|Empty', sheet.rooms.map(r => r.title))

const socket = kitchen.rows.find(r => r.key === '0|pt|room-1|dbl-socket')!
// 65 with the 10% refurbishment uplift
check('the quote includes 6 double sockets at our cost 71.50, margin 20', socket.included === 6 && socket.costEach === 71.5 && socket.margin === 20, socket)
const down = kitchen.rows.find(r => r.key === '0|pt|room-1|downlight')!
check('a typed rate is the cost, uplift already in it', down.included === 8 && down.costEach === 100, down)
const fit = kitchen.rows.find(r => r.key === '0|fit|room-1|fit-1')!
check('a fitting is priced for the fitting work only (80 + 10%)', fit.included === 2 && fit.costEach === 88 && /Bar pendants/.test(fit.item), fit)
check('an unticked point is not "included" but can be added', !kitchen.rows.some(r => r.key.endsWith('fused-spur')) && kitchen.more.some(r => r.key === '0|pt|room-1|fused-spur' && r.included === 0))
check('a point not in the room can be added', kitchen.more.some(r => r.key === '0|pt|room-1|pendant' && r.costEach === 60.5), kitchen.more.find(r => r.key.endsWith('|pendant')))
check('the retired electric underfloor mat (m²) cannot be added by tapping, the water controls point can', !kitchen.more.some(r => r.key.endsWith('|ufh')) && kitchen.more.some(r => r.key.endsWith('|ufh-controls')))
check('a fitting can be added to a room', kitchen.more.some(r => r.key === '0|fitnew|room-1|chandelier' && r.costEach === 132))
check('house: what the quote includes, and the circuits that could be added', !!sheet.house && sheet.house.rows.map(r => r.key).join('|') === '0|wh|certificate|0|wh|bc-fee' && sheet.house.more.some(r => r.key === '0|wh|circuit' && r.costEach === 120) && !sheet.house.more.some(r => r.key === '0|wh|consumer-unit'), sheet.house)

// the same numbers as the printed sheet, so the portal never disagrees with it
const printed = buildElectricalSchedule([{ state }], false)
const pk = printed.rooms.find(r => r.title === 'Kitchen')!
check('client price matches the printed schedule', pk.rows[0].priceEach === sellEach(socket, false) && pk.rows[1].priceEach === sellEach(down, false) && pk.rows[2].priceEach === sellEach(fit, false), [pk.rows.map(r => r.priceEach), sellEach(socket, false)])
check('and with VAT', sellEach(socket, true) === 102.96, sellEach(socket, true))

// what the portal may send
check('not an array', typeof checkChanges(sheet, 'x') === 'string')
check('nothing changed', typeof checkChanges(sheet, []) === 'string' && typeof checkChanges(sheet, [{ key: socket.key, delta: 0 }]) === 'string')
check('unknown key refused', typeof checkChanges(sheet, [{ key: '0|pt|room-1|nonsense', delta: 1 }]) === 'string')
check("a room that is priced by the day cannot be changed here", typeof checkChanges(sheet, [{ key: '0|pt|room-2|dbl-socket', delta: 1 }]) === 'string')
check('a consumer unit unticked on the quote cannot be added', typeof checkChanges(sheet, [{ key: '0|wh|consumer-unit', delta: 1 }]) === 'string')
check('not whole numbers', typeof checkChanges(sheet, [{ key: socket.key, delta: 1.5 }]) === 'string' && typeof checkChanges(sheet, [{ key: socket.key, delta: '2' }]) === 'string' && typeof checkChanges(sheet, [{ key: socket.key, delta: NaN }]) === 'string')
check('cannot take off more than the quote includes', typeof checkChanges(sheet, [{ key: socket.key, delta: -7 }]) === 'string')
check('can take off all of them', Array.isArray(checkChanges(sheet, [{ key: socket.key, delta: -6 }])))
check('cannot take off something that is not there', typeof checkChanges(sheet, [{ key: '0|pt|room-1|pendant', delta: -1 }]) === 'string')
check('too many of one thing', typeof checkChanges(sheet, [{ key: socket.key, delta: 100 }]) === 'string')
check('junk in the list', typeof checkChanges(sheet, [null]) === 'string' && typeof checkChanges(sheet, [{}]) === 'string')
const dup = checkChanges(sheet, [{ key: socket.key, delta: 3 }, { key: socket.key, delta: -1 }, { key: down.key, delta: 2 }, { key: down.key, delta: -2 }])
check('the same row twice is added up, and a row that nets to nothing is dropped', Array.isArray(dup) && dup.length === 1 && dup[0].delta === 2, dup)

// the draft variation
const ok = checkChanges(sheet, [{ key: socket.key, delta: 2 }, { key: down.key, delta: -1 }])
if (typeof ok === 'string') { failed++; console.log('FAIL setup', ok) } else {
  const v = variationDraft(ok, true, { by: 'Sam <Sparks>', date: '18 Dec 2026', note: 'Client wants two more by the sink' })
  check('markup is the margin, VAT as the quote has it', v.markup === 20 && v.vatIncluded === true, v)
  check('an extra is a line at our cost', v.items[0].qty === 2 && v.items[0].rate === 71.5 && v.items[0].itemType === 'subcontractors' && /^Extra: Double socket — Kitchen$/.test(v.items[0].desc), v.items[0])
  check('a "less" is a negative rate', v.items[1].qty === 1 && v.items[1].rate === -100 && /^Less: Downlighter — Kitchen \(not fitted\)$/.test(v.items[1].desc), v.items[1])
  // (2 x 71.50 - 100) = 43 ; + 20% = 51.60 ; + VAT = 61.92
  check('total worked by hand', v.total === 61.92, v.total)
  check('marked so the app can find it, who and the note', v.notes.startsWith(ELECTRICS_MARKER) && v.notes.includes('Sam <Sparks>') && v.notes.includes('Client wants two more by the sink'), v.notes)
  check('words shown back have no money', changeWords(ok[0]) === '+2 Double socket (Kitchen)' && changeWords(ok[1]) === '−1 Downlighter (Kitchen)', [changeWords(ok[0]), changeWords(ok[1])])
  const noVat = variationDraft(ok, false, { by: 'Sam', date: 'x' })
  check('before VAT', noVat.total === 51.6, noVat.total)
}

// two electrics lines with different margins: each line still sells for what it would have
const two = changeSheet([{ state, marginPct: 20, label: 'Ground' }, { state, marginPct: 40, label: 'Loft' }])
const loftSocket = two.rooms.find(r => r.title === 'Loft: Kitchen')!.rows.find(r => r.key === '1|pt|room-1|dbl-socket')!
const groundSocket = two.rooms.find(r => r.title === 'Ground: Kitchen')!.rows.find(r => r.key === '0|pt|room-1|dbl-socket')!
const mix = checkChanges(two, [{ key: groundSocket.key, delta: 1 }, { key: loftSocket.key, delta: 1 }])
if (typeof mix === 'string') { failed++; console.log('FAIL mix', mix) } else {
  const v = variationDraft(mix, false, { by: 'Sam', date: 'x' })
  const sellOf = (i: number) => v.items[i].qty * v.items[i].rate * (1 + v.markup / 100)
  check('the variation takes the first margin', v.markup === 20, v.markup)
  check('a line from a calculator with another margin keeps its own selling price', Math.abs(sellOf(0) - 85.8) < 0.005 && Math.abs(sellOf(1) - 100.1) < 0.005, [sellOf(0), sellOf(1)])
}

// who may use it
check('off unless ticked', !canUseElectricsSchedule(undefined) && !canUseElectricsSchedule({}) && !canUseElectricsSchedule({ electricsSchedule: 'true' }) && canUseElectricsSchedule({ electricsSchedule: true }))
check('prices need both ticks', !canSeeElectricsPrices({ electricsPrices: true }) && !canSeeElectricsPrices({ electricsSchedule: true }) && canSeeElectricsPrices({ electricsSchedule: true, electricsPrices: true }))

// the route must never hand a cost price to the portal
const route = fs.readFileSync(new URL('../app/api/sub-portal/electrics/route.ts', import.meta.url), 'utf8')
check('the route never mentions a cost price', !/costEach/.test(route))
check('the route only gives a price when the card allows it', /w\.showPrices \? \{ price/.test(route))
const page = fs.readFileSync(new URL('../app/(sub-portal)/sub-portal/(dash)/electrics/page.tsx', import.meta.url), 'utf8')
check('the page cannot show a cost', !/costEach/.test(page) && !/\.margin\b/.test(page))

console.log(failed ? `${failed} FAILED` : 'electrics changes: all passed')
process.exit(failed ? 1 : 0)
