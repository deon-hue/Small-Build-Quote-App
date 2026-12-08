/**
 * Putting the electrical points just placed into a room together, changing the room of everything in a room, and a taken-off room coming back when points are put in it.
 *
 * Run with:   npx tsx __tests__/points-just-placed.test.tsx
 */
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { movePointsToRoom, stillTakenOff, roomTotals, planRoomsFromPoints, type ElectricPoint } from '../lib/electric-points'
import Panel from '../app/(app)/takeoff/components/ElectricalPointsPanel'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const pt = (id: string, roomName: string): ElectricPoint => ({ id, typeId: 'downlight', roomName, x: 0, y: 0 })
const rooms = (p: ElectricPoint[]) => planRoomsFromPoints(p).map(r => `${r.name}:${r.counts.downlight}`).join()

const placed = [pt('a', 'Living Room'), pt('b', ''), pt('c', ''), pt('d', '')]
t('the ones just placed all move together', rooms(movePointsToRoom(placed, ['b', 'c', 'd'], 'Kitchen')) === 'Living Room:1,Kitchen:3')
t('a room already used keeps its spelling', movePointsToRoom(placed, ['b'], 'living room')[1].roomName === 'Living Room')
t('renaming a whole room takes the new spelling', movePointsToRoom([pt('a', 'kitchen'), pt('b', 'kitchen')], ['a', 'b'], ' Kitchen ').every(p => p.roomName === 'Kitchen'))
t('a blank room changes nothing', movePointsToRoom(placed, ['b'], '  ') === placed)

const now = roomTotals(planRoomsFromPoints([pt('a', 'Rear Extension'), pt('b', 'Kitchen')]))
t('on opening, a taken-off room with points stays off', stillTakenOff(['rear extension'], now, null).join() === 'rear extension')
t('one with no points left is forgotten', stillTakenOff(['no room'], now, null).length === 0)
t('points put in it bring it back', stillTakenOff(['rear extension'], { 'rear extension': 11 }, { 'rear extension': 1 }).length === 0)
t('a change elsewhere leaves it off', stillTakenOff(['rear extension'], { 'rear extension': 1, kitchen: 5 }, { 'rear extension': 1 }).length === 1)

const props = {
  points: placed, placing: true, onPlacing: () => {}, typeId: 'downlight', onTypeId: () => {}, roomName: '', onRoomName: () => {}, roomSuggestions: ['Living Room'],
  selectedPointId: null, onSelectPoint: () => {}, onUpdatePoint: () => {}, onDeletePoint: () => {}, onMoveToRoom: () => {}, onPlacedDone: () => {},
  calculatorOpen: false, onOpenCalculator: () => {}, onCloseCalculator: () => {}, calculator: null,
}
const html = renderToStaticMarkup(React.createElement(Panel, { ...props, justPlaced: placed.slice(1) }))
t('the panel says how many were just placed and asks for the room', html.includes('3 points just placed') && html.includes('Which room are they in?') && html.includes('leave them with no room'))
t('each room can have its room changed', html.includes('Change room'))
t('nothing just placed, nothing asked', !renderToStaticMarkup(React.createElement(Panel, { ...props, justPlaced: [] })).includes('just placed'))
const same = renderToStaticMarkup(React.createElement(Panel, { ...props, justPlaced: [placed[0]] }))
t('already all in one room: that room is filled in', same.includes('Done: it is in Living Room'))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
