/**
 * Taking a room off the Electrical installation calculator: a room that follows the plan must not come straight back when the plan changes, and it can be put back.
 *
 * Run with:   npx tsx __tests__/electrics-remove-room.test.ts
 */
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { mergePlanRooms, type PlanRoom } from '../lib/electrics-units'
import Electrics from '../components/AssemblyElectricsDemo'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const make = (name: string, typeId: string) => ({ id: 'r-' + name, name, typeId, points: {}, situationId: null, mode: 'points' as const, days: 1, dayRate: 260, fittings: [] })
const plan: PlanRoom[] = [{ name: 'Hall', counts: { 'dbl-socket': 2 }, fittings: [] }, { name: 'Garage', counts: { 'dbl-socket': 1 }, fittings: [] }]

const first = mergePlanRooms([], plan, make as never)
t('the plan makes a room for each', first.map(r => r.name).join() === 'Hall,Garage')
const kept = first.filter(r => r.name !== 'Garage')
t('a room taken off comes back when the plan changes', mergePlanRooms(kept, plan, make as never).map(r => r.name).join() === 'Hall,Garage')
t('a room taken off and remembered stays off', mergePlanRooms(kept, plan, make as never, ['garage']).map(r => r.name).join() === 'Hall')
t('the names are matched without caring about case or spaces', mergePlanRooms(kept, plan, make as never, [' GARAGE ']).length === 1)
t('a room still on the calculator keeps following the plan even if its name is on the list', mergePlanRooms(first, plan, make as never, ['garage']).find(r => r.name === 'Garage')?.points['dbl-socket'] === 1)
t('a plan with a new room still makes it', mergePlanRooms(kept, [...plan, { name: 'Shed', counts: { 'dbl-socket': 1 }, fittings: [] }], make as never, ['garage']).map(r => r.name).join() === 'Hall,Shed')

const quiet = console.error
console.error = () => {}
let html = ''
try { html = renderToStaticMarkup(React.createElement(Electrics as never, { initialState: { rooms: [], wholeHouse: { certificate: 1 }, droppedRooms: ['garage'] }, planRooms: plan })) } finally { console.error = quiet }
t('a saved list of taken-off rooms is shown with a way to put them back', html.includes('Taken off the calculator') && html.includes('put back') && html.includes('garage'), html.slice(0, 200))
let none = ''
console.error = () => {}
try { none = renderToStaticMarkup(React.createElement(Electrics as never, { initialState: { rooms: [], wholeHouse: { certificate: 1 } } })) } finally { console.error = quiet }
t('nothing is said when no room was taken off', !none.includes('Taken off the calculator'))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
