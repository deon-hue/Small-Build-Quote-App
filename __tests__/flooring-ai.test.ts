/**
 * Flooring (by room): what the AI quote can hand the calculator, checked.
 * Run with:   npx tsx __tests__/flooring-ai.test.ts
 */
import { joineryFromScope, joineryPromptGuide, JOINERY_AI_SET } from '../lib/joinery-ai'
import { calculateFlooring, DEFAULT_FLOORING_SITUATIONS, type FlooringRoom } from '../lib/flooring-units'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const rooms = (r: ReturnType<typeof joineryFromScope>) => (r?.values.AssemblyFlooringDemo?.rooms ?? []) as FlooringRoom[]

t('the id is an AI calculator', JOINERY_AI_SET.has('join-flooring-rooms'))
t('the prompt explains it', joineryPromptGuide().includes('"Flooring (by room)"') && joineryPromptGuide().includes('laminate|engineered|solid|lvt|vinyl|carpet'))
t('nothing for nothing', joineryFromScope('join-flooring-rooms', {}) === null && joineryFromScope('join-flooring-rooms', { rooms: [] }) === null && joineryFromScope('join-flooring-rooms', 'x') === null)

{
  const r = joineryFromScope('join-flooring-rooms', { rooms: [
    { name: 'Living room', kind: 'living', lengthM: 5, widthM: 4, floor: 'engineered', method: 'glued', layout: 'herringbone', supply: 'us', subfloor: 'concrete', underfloorHeating: true, doorBars: 2 },
    { name: 'Bedroom 1', kind: 'bedroom', areaM2: 12, floor: 'carpet', supply: 'client' },
    { name: 'Hall', kind: 'hall', lengthM: 4, widthM: 1.5, work: 'refinish', gaps: 'full', finish: 'lacquer', repairs: 6 },
  ], situation: 'occupied' })!
  const rs = rooms(r)
  t('three rooms', rs.length === 3)
  t('living room as stated', rs[0].typeId === 'engineered' && rs[0].method === 'glued' && rs[0].layout === 'herringbone' && rs[0].supply === 'us' && rs[0].underfloorHeating && rs[0].thresholds === 2 && rs[0].lengthM === 5)
  t('bedroom by area keeps the true area, client supply', rs[1].areaOverrideM2 === 12 && rs[1].supply === 'client' && rs[1].typeId === 'carpet' && rs[1].method === 'gripper')
  t('hall is a refinish with its choices', rs[2].work === 'refinish' && rs[2].gaps === 'full' && rs[2].finish === 'lacquer' && rs[2].repairs === 6)
  t('situation read', (r.values.AssemblyFlooringDemo as any).jobSituationId === 'occupied')
  t('the values price in the engine', (() => { const c = calculateFlooring({ rooms: rs, jobSituationId: 'occupied', situations: DEFAULT_FLOORING_SITUATIONS, rates: {} }); return c.lines.length > 0 && c.totalRefinishM2 === 6 })())
  t('review says what it assumed', r.assumed.length === 0 && r.what === 'flooring in 3 rooms', r)
}

{
  // nothing stated but a name: typical size, laminate, ours: all said
  const r = joineryFromScope('join-flooring-rooms', { rooms: [{ name: 'Study', kind: 'study' }] })!
  const rs = rooms(r)
  t('typical size, laminate, ours', rs[0].lengthM === 3 && rs[0].widthM === 2.5 && rs[0].typeId === 'laminate' && rs[0].supply === 'us')
  t('all three are said', r.assumed.length === 3 && r.assumed.some(a => a.includes('size of Study')) && r.assumed.some(a => a.includes('laminate')) && r.assumed.some(a => a.includes('who supplies')), r.assumed)
}

{
  // rubbish is treated as not stated
  const r = joineryFromScope('join-flooring-rooms', { rooms: [{ name: 'X', kind: 'spaceship', floor: 'marble', method: 'welded', layout: 'spiral', lengthM: -3, widthM: 'wide', doorBars: 999, levelMm: 'a lot', supply: 'maybe', damp: 'wet' }, 'junk', null, 7] })!
  const rs = rooms(r)
  t('only the real object is a room', rs.length === 1)
  t('rubbish values read as not stated', rs[0].kindId === 'other' && rs[0].typeId === 'laminate' && rs[0].method === 'floating' && rs[0].layout === 'straight' && rs[0].thresholds === 0 && rs[0].levelMm === 0 && rs[0].damp === 'none' && rs[0].supply === 'us')
  const many = joineryFromScope('join-flooring-rooms', { rooms: Array.from({ length: 60 }, (_, i) => ({ name: 'R' + i, kind: 'bedroom' })) })!
  t('at most 20 rooms', rooms(many).length === 20)
  // a method the floor cannot have falls back to its usual
  const m = rooms(joineryFromScope('join-flooring-rooms', { rooms: [{ name: 'A', floor: 'solid', method: 'floating', subfloor: 'timber' }] }))
  t('floating solid wood becomes nailed on timber', m[0].method === 'nailed')
  // carpet takes no layout
  const c = rooms(joineryFromScope('join-flooring-rooms', { rooms: [{ name: 'A', floor: 'carpet', layout: 'herringbone' }] }))
  t('carpet ignores a layout', c[0].layout === 'straight')
}

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
