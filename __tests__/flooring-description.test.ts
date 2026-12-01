/**
 * Flooring (by room): the words promise only what is priced, and follow the rooms.
 * Run with:   npx tsx __tests__/flooring-description.test.ts
 */
import { calculateFlooring, newFlooringRoom, FLOORING_ROOM_KIND_BY_ID, DEFAULT_FLOORING_SITUATIONS, floorAreaOf, FLOOR_TYPE_BY_ID, type FlooringRoom } from '../lib/flooring-units'
import { describeFlooring, describeFlooringShort, type FlooringDescriptionInput } from '../lib/flooring-description'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const room = (id: string, name: string, over: Partial<FlooringRoom> = {}, kind = 'living'): FlooringRoom => ({ ...newFlooringRoom(id, name, kind, FLOORING_ROOM_KIND_BY_ID[kind]), ...over })
function input(rooms: FlooringRoom[], extra: { off?: string[]; labour?: boolean; sit?: string } = {}): FlooringDescriptionInput {
  const r = calculateFlooring({ rooms, jobSituationId: extra.sit ?? 'empty', situations: DEFAULT_FLOORING_SITUATIONS, rates: {} })
  const base: FlooringDescriptionInput = {
    rooms: r.rooms.map(x => { const rm = rooms.find(y => y.id === x.roomId)!; return { id: x.roomId, name: x.name, work: x.work, typeWord: x.typeWord, clientSupplies: rm.work === 'new' && rm.supply === 'client', parts: x.parts } }),
    anyClientSupplied: rooms.some(x => x.work === 'new' && x.supply === 'client'),
    anyAcclimatise: rooms.some(x => x.work === 'new' && floorAreaOf(x) > 0 && FLOOR_TYPE_BY_ID[x.typeId].acclimatise),
    anyUnderfloorHeating: rooms.some(x => x.work === 'new' && x.underfloorHeating),
    occupied: extra.sit === 'occupied',
  }
  if (extra.off) {
    const off = new Set(extra.off)
    const supply = new Set(extra.labour ? r.lines.filter(l => l.category === 'materials' && off.has(l.id)).map(l => l.id) : [])
    base.cut = { ids: r.lines.map(l => l.id), off, supply }
  }
  return base
}

// ── supplied by us ───────────────────────────────────────────────────────────────────────────
{
  const i = input([room('a', 'Living room', { supply: 'us', typeId: 'laminate', method: 'floating' }), room('b', 'Hall', { supply: 'us', typeId: 'engineered', method: 'glued' }, 'hall')])
  const s = describeFlooringShort(i), f = describeFlooring(i)
  t('short names both floors and rooms', s === 'Supply and fit laminate flooring and engineered wood flooring: Living room and Hall.', s)
  t('full text says supply and fit, lists rooms', f.startsWith('Supply and fit the flooring in the rooms below.') && f.includes('Living room: 20m² of laminate flooring laid floating, with moisture-barrier foam underlay') && f.includes('Hall: 6m² of engineered wood flooring glued down, with flexible wood-floor adhesive'), f)
  t('adhesive named for the glued room', f.includes('flexible wood-floor adhesive'))
  t('acclimatise sentence for the engineered floor', f.includes('acclimatise'))
  t('not included list', f.includes('Not included:') && f.includes('expansion gap') && f.includes('taking up the old floor covering'))
  t('no client note when ours', !f.includes('Where the client supplies'))
}

// ── supplied by the client ───────────────────────────────────────────────────────────────────
{
  const i = input([room('a', 'Living room', { supply: 'client' })])
  t('short: fit only', describeFlooringShort(i) === 'Fit laminate flooring supplied by the client: Living room.', describeFlooringShort(i))
  const f = describeFlooring(i)
  t('full: fit the flooring supplied by the client', f.startsWith('Fit the flooring supplied by the client in the rooms below.') && f.includes('(supplied by the client)') && f.includes('Where the client supplies the flooring, we fit it only'), f)
  t('never says supply and fit', !describeFlooringShort(i).includes('Supply and fit') && !f.includes('Supply and fit'))
  const mix = input([room('a', 'Living room', { supply: 'us' }), room('b', 'Bedroom', { supply: 'client' }, 'bedroom')])
  t('mixed names who supplies what', describeFlooringShort(mix).includes('the client supplies the flooring for Bedroom') && describeFlooring(mix).includes('(fit only where the client supplies the flooring)'), describeFlooringShort(mix))
}

// ── unticked lines: nothing is promised that is not priced ───────────────────────────────────
{
  const rooms = [room('a', 'Living room', { supply: 'us', typeId: 'laminate', method: 'floating', thresholds: 2, levelMm: 3 })]
  const full = describeFlooring(input(rooms))
  t('with everything on: door bars and levelling claimed', full.includes('2 door bars') && full.includes('self-levelling compound'))
  const noBars = describeFlooring(input(rooms, { off: ['bars|a'] }))
  t('door bars unticked (no labour): not claimed, listed not included', !noBars.includes('2 door bars') && noBars.includes('Not included: the door bars,'), noBars)
  const noLevel = describeFlooring(input(rooms, { off: ['level|a'] }))
  t('levelling unticked: not claimed', !noLevel.includes('self-levelling compound') && noLevel.includes('the levelling compound'), noLevel)
  // floor unticked, labour still priced: we still fit it, only the supply is left out
  const fit = input(rooms, { off: ['floor|a'], labour: true })
  const fs = describeFlooringShort(fit), ff = describeFlooring(fit)
  t('floor supply unticked with labour: Fit, supply not included', fs.startsWith('Fit laminate flooring') && fs.includes('supply of the flooring not included'), fs)
  t('full text: fit and not supply and fit', ff.startsWith('Fit the flooring in the rooms below') && ff.includes('the supply of the flooring (we fit it)'), ff)
  // floor unticked with no labour: the room is no longer claimed as flooring
  const gone = describeFlooringShort(input(rooms, { off: ['floor|a'] }))
  t('floor unticked, nothing else claims it', !gone.includes('Supply and fit laminate'), gone)
}

// ── refinish ─────────────────────────────────────────────────────────────────────────────────
{
  const i = input([room('a', 'Hall', { work: 'refinish', finish: 'oil', gaps: 'some', repairs: 3 }, 'hall')])
  const s = describeFlooringShort(i), f = describeFlooring(i)
  t('short: sand and finish', s === 'Sand and finish the existing floorboards: Hall.', s)
  t('full: sanded, gaps, repairs, oil', f.includes('Sand and finish the existing floorboards in Hall.') && f.includes('sanded to a bare, level surface') && f.includes('3 boards repaired or replaced') && f.includes('two coats of hardwax oil'), f)
  t('not included: new flooring', f.includes('new flooring') && !f.includes('expansion gap'))
  const noFinish = describeFlooringShort(input([room('a', 'Hall', { work: 'refinish', finish: 'oil' }, 'hall')], { off: ['finish|a'] }))
  t('finish unticked: sand only', noFinish === 'Sand the existing floorboards: Hall.', noFinish)
  const mixed = describeFlooringShort(input([room('a', 'Living room', { supply: 'us' }), room('b', 'Hall', { work: 'refinish' }, 'hall')]))
  t('new and refinish in one line', mixed === 'Supply and fit laminate flooring: Living room. Sand and finish the existing floorboards: Hall.', mixed)
  t('new flooring is not listed as not included when it is included', !describeFlooring(input([room('a', 'Living room', { supply: 'us' }), room('b', 'Hall', { work: 'refinish' }, 'hall')])).includes('new flooring'))
}

// ── notes ────────────────────────────────────────────────────────────────────────────────────
{
  const f = describeFlooring(input([room('a', 'Study', { supply: 'us', underfloorHeating: true, typeId: 'engineered' }, 'study')], { sit: 'occupied' }))
  t('underfloor heating and occupied notes', f.includes('laid over underfloor heating') && f.includes('lived in'), f)
  t('never says priced elsewhere', !/priced (separately|under|elsewhere)/i.test(f))
  t('empty rooms read plainly', describeFlooringShort({ rooms: [], anyClientSupplied: false, anyAcclimatise: false, anyUnderfloorHeating: false, occupied: false }) === 'Flooring.')
}

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
