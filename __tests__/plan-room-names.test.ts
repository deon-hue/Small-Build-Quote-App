/**
 * Moving a point to another room on the plan must not leave a trail of empty rooms in the calculator, and rooms the estimator made or touched stay.
 *
 * Run with:   npx tsx __tests__/plan-room-names.test.ts
 */
import { readFileSync } from 'node:fs'
import { mergePlanRooms, type PlanRoom, type ElectricsRoom } from '../lib/electrics-units'
import { isLeftoverPlanRoom, type PlumbingRoom } from '../lib/plumbing-units'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

let seq = 0
const make = (name: string, typeId: string): ElectricsRoom => ({ id: 'r' + ++seq, name, typeId, points: {}, situationId: null, mode: 'points', days: 1, dayRate: 260, fittings: [] })
const plan = (...rooms: [string, number][]): PlanRoom[] => rooms.map(([name, n]) => ({ name, counts: { downlight: n }, fittings: [] }))
const names = (r: ElectricsRoom[]) => r.map(x => x.name).join()

// what happened: 15 downlighters in the living room, then one point's room retyped letter by letter
let rooms = mergePlanRooms([], plan(['Living Room', 15]), make)
for (const step of ['Living Roo', 'Living Ro', 'No room', 'R', 'Rea', 'Rear Extension']) rooms = mergePlanRooms(rooms, plan(['Living Room', 14], [step, 1]), make)
t('only the two real rooms are left', names(rooms) === 'Living Room,Rear Extension', names(rooms))
t('with the right counts', rooms[0].points.downlight === 14 && rooms[1].points.downlight === 1)

// rooms already saved with the trail are cleared the next time the calculator sees the plan
const left = (name: string): ElectricsRoom => ({ ...make(name, 'living'), planName: name, planKeys: ['downlight'], typed: [], points: { downlight: 0 } })
const saved = [rooms[0], left('Living Roo'), left('Living Ro'), rooms[1]]
t('saved empty rooms are cleared', names(mergePlanRooms(saved, plan(['Living Room', 14], ['Rear Extension', 1]), make)) === 'Living Room,Rear Extension')

const keeps = (what: string, r: ElectricsRoom) => t('kept: ' + what, mergePlanRooms([r], [], make).length === 1)
keeps('a room added by hand', { ...make('Study', 'study'), points: {} })
keeps('a room with other points in it', { ...left('Hall'), points: { downlight: 0, 'dbl-socket': 2 } })
keeps('a room with a number typed in it', { ...left('Hall'), typed: ['downlight'] })
keeps('a room renamed in the calculator', { ...left('Hall'), name: 'Entrance' })
keeps('a room priced by the day', { ...left('Hall'), mode: 'days' })
keeps('a room with its own situation', { ...left('Hall'), situationId: 'occupied' })
keeps('a room added from the plan bar', { ...left('Hall'), planRoomId: 'p1' })
keeps('a room with a fitting added by hand', { ...left('Hall'), fittings: [{ id: 'f', typeId: 'pendant-cluster', name: '', count: 1, supply: 'client', fittingCost: 0 }] })

const bath: PlumbingRoom = { id: 'p', name: 'Bat', typeId: 'other', fittings: {}, situationId: null, mode: 'fittings', days: 1, dayRate: 260, supply: 'client', specials: [], planName: 'bat', placedCounts: {} }
t('plumbing: an empty room the plan made goes', isLeftoverPlanRoom(bath, ['bathroom']))
t('plumbing: and the unnamed one', isLeftoverPlanRoom({ ...bath, name: 'Fittings not in a named room', planName: 'no room' }, []))
t('plumbing: one the plan still has stays', !isLeftoverPlanRoom(bath, ['bat']))
t('plumbing: one with fittings stays', !isLeftoverPlanRoom({ ...bath, fittings: { wc: 1 } }, []))
t('plumbing: one added by hand stays', !isLeftoverPlanRoom({ ...bath, planName: undefined }, []))
t('plumbing: one renamed stays', !isLeftoverPlanRoom({ ...bath, name: 'Family bathroom' }, []))

for (const f of ['ElectricalPointsPanel', 'PlumbingPointsPanel']) {
  const src = readFileSync(`app/(app)/takeoff/components/${f}.tsx`, 'utf8')
  t(f + ': a point\'s room is saved when typing is finished, not on each letter', src.includes('<CommitInput key={selected.id}') && !/roomName: e\.target\.value/.test(src))
}

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
