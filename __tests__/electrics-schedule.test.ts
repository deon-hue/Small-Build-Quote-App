// The Electrical Schedule sheet. Run: npx tsx __tests__/electrics-schedule.test.ts
import { buildElectricalSchedule, electricalScheduleHtml, scheduleSourcesFromPhases } from '../lib/electrics-schedule'
import { DEFAULT_SITUATIONS, type ElectricsSavedState } from '../lib/electrics-units'

let failed = 0
function check(name: string, ok: boolean, got?: unknown) {
  if (!ok) { failed++; console.log('FAIL', name, got === undefined ? '' : JSON.stringify(got)) }
}

const state: ElectricsSavedState = {
  rooms: [
    { id: 'room-1', name: 'Kitchen', typeId: 'kitchen', points: { 'dbl-socket': 6, 'fused-spur': 1, downlight: 8, pendant: 0 }, situationId: null, mode: 'points', days: 1, dayRate: 260,
      fittings: [{ id: 'fit-1', typeId: 'pendant-cluster', name: 'Bar <pendants>', count: 2, supply: 'us', fittingCost: 90 }] },
    { id: 'room-2', name: 'Study', typeId: 'study', points: { 'dbl-socket': 2 }, situationId: null, mode: 'days', days: 2, dayRate: 260, fittings: [] },
    { id: 'room-3', name: 'Empty', typeId: 'other', points: {}, situationId: null, mode: 'points', days: 1, dayRate: 260, fittings: [] },
  ],
  wholeHouse: { certificate: 1, 'bc-fee': 1, 'consumer-unit': 1 },
  jobSituationId: 'refurb', situations: DEFAULT_SITUATIONS, pointRates: {}, fittingRates: {}, wholeHouseRates: {},
  profitPct: 20, rateOverrides: { 'pt|room-1|downlight': 100 }, disabledLayerIds: ['pt|room-1|fused-spur', 'fitmat|room-1|fit-1', 'wh|consumer-unit'],
  labourLines: [{ id: 'll-1', tradeId: 't', task: 'Chasing and making good', hours: 4 }],
  miscMaterialLines: [{ id: 'mm-1', name: 'Fire hoods', qty: 8, unit: 'item', unitCost: 3 }],
  name: 'Electrical installation', location: '', qty: 1,
}

const s = buildElectricalSchedule([{ state }], true)
const kitchen = s.rooms.find(r => r.title === 'Kitchen')!
check('rooms with something in them only', s.rooms.length === 2, s.rooms.map(r => r.title))
check('unticked and zero points left out', kitchen.rows.map(r => r.item).join('|') === 'Double socket|Downlighter|Bar <pendants> (client supplies it, we fit it)', kitchen.rows)
// 65 + 10% = 71.50, + 20% = 85.80, + VAT = 102.96
check('price of an extra socket', kitchen.rows[0].priceEach === 102.96, kitchen.rows[0])
// a typed line rate (100) already has the uplift in it: 100 x 1.2 x 1.2
check('typed rate used', kitchen.rows[1].priceEach === 144, kitchen.rows[1])
// 80 + 10% = 88, x 1.44
check('fitting priced to fit only', kitchen.rows[2].priceEach === 126.72 && kitchen.rows[2].included === '2', kitchen.rows[2])
const study = s.rooms.find(r => r.title === 'Study')!
check('room priced by the day', study.rows.length === 1 && study.rows[0].included === '2 days' && study.rows[0].priceEach === 374.4, study.rows)
check('house items: unticked consumer unit left out, fee in customer words', s.house.map(r => r.item).join('|') === 'Testing, electrical certificate and Part P notification|Building Control application fee', s.house)
check('other items', s.other.join('|') === 'Fire hoods (8 item)|Chasing and making good', s.other)
check('no retired point in the price list', !s.extras.some(r => r.item === 'Electric underfloor heating mat'))

const exVat = buildElectricalSchedule([{ state }], false)
check('before VAT', exVat.rooms[0].rows[0].priceEach === 85.8, exVat.rooms[0].rows[0])
const margin = buildElectricalSchedule([{ state, marginPct: 0 }], false)
check('the quote margin wins over the calculator profit', margin.rooms[0].rows[0].priceEach === 71.5, margin.rooms[0].rows[0])

const html = electricalScheduleHtml(s, { company: 'A Builder', client: 'Mrs <X>', quoteRef: 'QT-1' }, { showPrices: true, vat: true, date: '16/12/2026' })
check('cost prices are not on the sheet', !html.includes('£65.00') && !html.includes('£71.50') && !html.includes('£250.00'))
check('typed words escaped', html.includes('Bar &lt;pendants&gt;') && html.includes('Mrs &lt;X&gt;') && !html.includes('<pendants>'))
check('client price shown', html.includes('£102.96') && html.includes('including VAT') && html.includes('Price list for anything else'))
const bare = electricalScheduleHtml(s, {}, { showPrices: false, vat: true, date: '16/12/2026' })
check('no money at all without prices', !bare.includes('£') && !bare.includes('Price list'))

const two = scheduleSourcesFromPhases([
  { phase: 'Electrical Installation', electricsState: state, markupPct: 25 },
  { phase: 'Other' },
  { phase: 'Electrical Installation', roomLabel: 'Loft', electricsState: state },
], 15)
check('sources from a quote', two.length === 2 && two[0].marginPct === 25 && two[1].marginPct === 15 && two[1].label === 'Loft', two)
check('two calculators are labelled', buildElectricalSchedule(two, false).rooms.some(r => r.title === 'Loft: Kitchen'))

if (failed) { console.log(`${failed} failed`); process.exit(1) }
console.log('electrics schedule: all passed')
