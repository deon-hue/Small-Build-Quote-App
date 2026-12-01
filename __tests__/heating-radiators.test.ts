/**
 * Radiator work in the Heating Plant calculator (new, replaced, moved, taken off; with or without a new boiler): the prices, the quote's words, and the screen as a quote reopens it.
 *
 * Run with:   npx tsx __tests__/heating-radiators.test.ts
 */
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { calculateHeating, heatingSubtotal, newRadiatorWork, type HeatingInput, type RadiatorWork } from '../lib/heating-units'
import { describeHeating, describeHeatingShort, type HeatingDescriptionInput, type RadiatorWords } from '../lib/heating-description'
import { CalcScope } from '../components/calc-state'
import Heating from '../components/AssemblyHeatingDemo'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

// ── prices ──
const base: HeatingInput = { source: 'combi', boilerKw: 28, fit: 'replace', flue: 'existing', coreDrill: false, plumeKit: false, controls: 'none', magneticFilter: true, flush: true, radiators: 8, removeOld: true, commission: true, condensatePump: false, gasPipeLm: 0, heatingPipeLm: 0, condensateLm: 0 }
const run = (x: Partial<HeatingInput>) => calculateHeating({ ...base, ...x })
const none = (x: Partial<HeatingInput>) => run({ source: 'none', magneticFilter: false, flush: false, ...x })
const rad = (id: string, p: Partial<RadiatorWork> = {}): RadiatorWork => ({ ...newRadiatorWork(id, p.job ?? 'new', p.kind ?? 'radiator'), ...p })
const line = (r: ReturnType<typeof run>, id: string) => r.lines.find(l => l.id === id)

const before = run({})
t('a boiler with no radiator work is priced as before', heatingSubtotal(before.lines) === 2090 && before.lines.map(l => l.id).join() === 'boiler,fit,filter,flush,flush-rad,remove,commission', before.lines)
t('an empty list of radiator work changes nothing', heatingSubtotal(run({ radiatorWork: [] }).lines) === 2090)

const all = none({ radiatorWork: [rad('a', { job: 'new', qty: 2 }), rad('b', { job: 'swap', qty: 3, alterPipes: true, room: 'Lounge' }), rad('c', { job: 'move', qty: 1 }), rad('d', { job: 'remove', qty: 1 })] })
t('radiators only: no boiler, flue, removal or commissioning', !all.lines.some(l => ['boiler', 'fit', 'remove', 'commission', 'flue', 'filter', 'flush'].includes(l.id)), all.lines)
t('new: fitting £85 and the radiator £95, each', line(all, 'radfit|a')?.unitCost === 85 && line(all, 'radfit|a')?.qty === 2 && line(all, 'rad|a')?.unitCost === 95 && line(all, 'rad|a')?.qty === 2)
t('new: no separate valves (in the fitting price)', !line(all, 'radval|a') && !line(all, 'radalt|a'))
t('swap: £60, radiator, new valves and altered pipes', line(all, 'radfit|b')?.unitCost === 60 && line(all, 'rad|b')?.qty === 3 && line(all, 'radval|b')?.unitCost === 25 && line(all, 'radalt|b')?.unitCost === 40)
t('the room is named on its lines', line(all, 'rad|b')!.name.endsWith(', Lounge'), line(all, 'rad|b'))
t('move: £110, nothing supplied, no valves unless ticked', line(all, 'radfit|c')?.unitCost === 110 && !line(all, 'rad|c') && !line(all, 'radval|c'))
t('taken off: £45 only', line(all, 'radfit|d')?.unitCost === 45 && !line(all, 'rad|d'))
t('radiators only: the total', heatingSubtotal(all.lines) === 2 * 85 + 2 * 95 + 3 * (60 + 95 + 25 + 40) + 110 + 45, heatingSubtotal(all.lines))
t('radiators only: no Gas Safe boiler warning; count them once', !all.warnings.some(w => w.includes('boiler size')) && all.warnings.some(w => w.startsWith('Count each radiator once')))
t('a move with valves ticked prices them', line(none({ radiatorWork: [rad('c', { job: 'move', valves: true })] }), 'radval|c')?.unitCost === 25)
t('client supplies: fitting only', (() => { const r = none({ radiatorWork: [rad('a', { supply: 'client' })] }); return !!line(r, 'radfit|a') && !line(r, 'rad|a') })())
t('towel rail: £90 and £120', (() => { const r = none({ radiatorWork: [rad('a', { kind: 'towel-rail' })] }); return line(r, 'radfit|a')?.unitCost === 90 && line(r, 'rad|a')?.unitCost === 120 })())
t('a typed price replaces the sample', line(none({ radiatorWork: [rad('a', { price: 180 })] }), 'rad|a')?.unitCost === 180)
t('none of a job is no lines and no warning', (() => { const r = none({ radiatorWork: [rad('a', { qty: 0 })] }); return r.lines.length === 0 && r.warnings.some(w => w.startsWith('Nothing is priced')) })())
t('radiators only: an unused boiler size is not an error', (() => { try { none({ boilerKw: 99 }); return true } catch { return false } })())
t('a negative number is refused', (() => { try { none({ radiatorWork: [rad('a', { qty: -1 })] }); return false } catch { return true } })())
const extras = none({ controls: 'smart', magneticFilter: true, flush: true, radiators: 6 })
t('radiators only: thermostat and filter have fitting lines', line(extras, 'controls-fit')?.unitCost === 75 && line(extras, 'filter-fit')?.unitCost === 60 && line(extras, 'flush-rad')?.qty === 6, extras.lines)
t('with a boiler there are no extra fitting lines', !run({ controls: 'smart' }).lines.some(l => l.id === 'controls-fit' || l.id === 'filter-fit'))
const both = run({ radiatorWork: [rad('a', { qty: 2 })] })
t('boiler and radiators together add up', heatingSubtotal(both.lines) === 2090 + 360, heatingSubtotal(both.lines))

// ── the words ──
const d: HeatingDescriptionInput = { boilerLabel: '28kW combi', fit: 'replace', flue: 'existing', coreDrill: false, plumeKit: false, controls: 'none', magneticFilter: true, flush: true, removeOld: true, commission: true, condensatePump: false, gasPipeLm: 0, heatingPipeLm: 0, condensateLm: 0 }
const w = (p: Partial<RadiatorWords> = {}): RadiatorWords => ({ kind: 'radiator', job: 'new', qty: 1, room: '', supply: 'us', valves: false, alterPipes: false, ...p })
const only = (radiators: RadiatorWords[], x: Partial<HeatingDescriptionInput> = {}) => { const i: HeatingDescriptionInput = { ...d, source: 'none', magneticFilter: false, flush: false, radiators, ...x }; return { short: describeHeatingShort(i), full: describeHeating(i) } }
const notOf = (s: string) => s.split('\n').find(l => l.startsWith('Not included')) ?? ''
const CLAIM = /priced separately|priced under|priced elsewhere|priced in /i
const tidy = (s: string) => !/undefined|NaN|\[object|,\s*[,.]|:\s*\.|\.\.| {2}/.test(s)

t('no radiator work: the short line as before', describeHeatingShort(d) === 'Replace the boiler with a 28kW combi gas boiler, system cleaned and commissioned.', describeHeatingShort(d))
t('no radiator work: radiators not included, as before', notOf(describeHeating(d)).includes('the radiators and towel rails, a new hot water cylinder or heat pump'))
const withRads = { ...d, radiators: [w({ qty: 2 }), w({ job: 'swap', qty: 3, valves: true })] }
t('boiler and radiators: the short line', describeHeatingShort(withRads) === 'Replace the boiler with a 28kW combi gas boiler, system cleaned and commissioned. Also supply and fit 2 new radiators and replace 3 existing radiators.', describeHeatingShort(withRads))
t('boiler and radiators: each said, others not included', describeHeating(withRads).includes('Supply and fit 2 new radiators with new pipework and valves.') && describeHeating(withRads).includes('Replace 3 existing radiators on the same pipes, with new valves, taking the old ones away.') && notOf(describeHeating(withRads)).includes('any other radiators and towel rails'), describeHeating(withRads))

const four = only([w({ qty: 2 }), w({ job: 'swap', qty: 3 }), w({ job: 'move' }), w({ job: 'remove' })])
t('radiators only: the short line', four.short === 'Supply and fit 2 new radiators, replace 3 existing radiators, move 1 radiator and take out 1 radiator.', four.short)
t('radiators only: no boiler is claimed', !/gas boiler|commission|flue|condensate/i.test(four.full.replace(notOf(four.full), '')) && notOf(four.full).includes('any boiler work'), four.full)
t('moved and taken off', four.full.includes('Move 1 radiator to a new position, altering the pipework to suit.') && four.full.includes('Take out 1 radiator, capping off the pipes, taking the old one away.'), four.full)
t('new and swapped', four.full.includes('Supply and fit 2 new radiators with new pipework and valves.') && four.full.includes('Replace 3 existing radiators on the same pipes, taking the old ones away.'), four.full)
const lounge = only([w({ job: 'swap', qty: 2, room: 'Lounge', alterPipes: true, valves: true })])
t('a room, and pipes altered', lounge.full.includes('Lounge: replace 2 existing radiators, with new valves, altering the pipes to suit, taking the old ones away.'), lounge.full)
t('the same job in two rooms is added up on the short line', only([w({ job: 'swap', qty: 1, room: 'Lounge' }), w({ job: 'swap', qty: 2, room: 'Hall' })]).short === 'Replace 3 existing radiators.')
t('towel rails are named', only([w({ kind: 'towel-rail', qty: 2 })]).short === 'Supply and fit 2 new heated towel rails.')

const client = only([w({ job: 'swap', supply: 'client' })])
t('client supplies', client.short === 'Replace 1 existing radiator with one supplied by the client.' && client.full.includes('are to be on site before the work starts'), client)
t('client replacement reads in order', client.full.includes('Replace 1 existing radiator on the same pipes with one supplied by the client, taking the old one away.'), client.full)
const noSupply = only([w({ qty: 2, supplyOff: true })])
t('supply unticked: we fit it', noSupply.short === 'Fit 2 new radiators (supply not included).' && notOf(noSupply.full).includes('the supply of the new radiators (we fit them)'), noSupply)
const noFit = only([w({ qty: 2, fitOff: true })])
t('fitting unticked: supply only, no pipework claimed', noFit.short === 'Supply 2 new radiators (fitting not included).' && !noFit.full.replace(notOf(noFit.full), '').includes('pipework') && notOf(noFit.full).includes('fitting the new radiators'), noFit)
t('fitting unticked but our labour priced: still fitted', only([w({ fitOff: true })], { labourPriced: true }).short === 'Supply and fit 1 new radiator.')
const gone = only([w({ qty: 2, fitOff: true, supplyOff: true })])
t('both unticked: nothing claimed', gone.short === 'Heating system work.' && !gone.full.replace(notOf(gone.full), '').includes('radiator') && notOf(gone.full).includes('the new radiators, fitting the new radiators'), gone)
const noValves = only([w({ job: 'swap', valves: true, valvesOff: true, alterPipes: true, alterOff: true })])
t('valves and pipes unticked', notOf(noValves.full).includes('the supply of the new valves (we fit them), altering the pipes to suit a different size') && !noValves.full.replace(notOf(noValves.full), '').includes('altering'), noValves.full)
const noMove = only([w({ job: 'move', fitOff: true })])
t('a move unticked is not claimed', noMove.short === 'Heating system work.' && notOf(noMove.full).includes('moving radiators'), noMove)

const ex = only([], { controls: 'smart', magneticFilter: true, flush: true })
t('controls and filter on their own', ex.short === 'Supply and fit a smart thermostat, supply and fit a magnetic system filter and clean the heating system.', ex.short)
const exOff = only([], { controls: 'smart', magneticFilter: true, off: { controlsFit: true, filter: true } })
t('controls fit unticked, filter supply unticked', exOff.full.includes('Supply a smart thermostat (fitting not included).') && exOff.full.includes('Fit a magnetic system filter (supply not included).') && notOf(exOff.full).includes('the supply of the magnetic system filter (we fit it)') && notOf(exOff.full).includes('fitting the smart thermostat'), exOff.full)
t('nothing chosen at all', only([]).short === 'Heating system work.')
for (const x of [four, lounge, client, noSupply, noFit, gone, noValves, noMove, ex, exOff, only([])]) t('tidy words, nothing said to be priced elsewhere', tidy(`${x.short}\n${x.full}`) && !CLAIM.test(`${x.short}\n${x.full}`), x)

// ── the screen, as a quote reopens it ──
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
function screen(values: Record<string, unknown>, off: string[] = []) {
  const state = JSON.parse(JSON.stringify({ ...values, disabledLayerIds: { __set: off } }))
  const quiet = console.error
  console.error = () => {}
  let html = ''
  try { html = renderToStaticMarkup(React.createElement(CalcScope as any, { assemblyId: 'x', initial: { id: 'x', values: { AssemblyHeatingDemo: state } }, children: () => React.createElement(Heating as any, {}) })) } finally { console.error = quiet }
  const boxes = [...html.matchAll(/<textarea[^>]*>([\s\S]*?)<\/textarea>/g)].map(m => decode(m[1]))
  return { html: decode(html), short: boxes[0] ?? '', full: boxes[1] ?? '' }
}
const plain = screen({})
t('screen: opens as before, with the new section', plain.short.startsWith('Replace the boiler with a 28kW combi gas boiler') && plain.html.includes('Radiators and towel rails: add, replace, move') && plain.html.includes('Boiler and fitting') && plain.html.includes('No new boiler (radiators and controls only)'), plain.short)
const saved = screen({ source: 'none', radiatorWork: [rad('a', { qty: 2, room: 'Bedroom 1' })] })
t('screen: radiators only hides the boiler sections', !saved.html.includes('Boiler and fitting') && !saved.html.includes('Pipework moved with the boiler') && saved.html.includes('Radiators and towel rails (2)'), saved.short)
t('screen: radiators only words, no filter or clean slipped in', saved.short === 'Supply and fit 2 new radiators.' && !saved.html.includes('Magnetic system filter</td>'), saved)
t('screen: the price is the two radiators plus 20%', saved.html.includes('£432.00'), saved.html.match(/£[\d,]+\.\d\d/g))
const unticked = screen({ source: 'none', radiatorWork: [rad('a')] }, ['rad|a'])
t('screen: an unticked radiator line leaves the words', unticked.short === 'Fit 1 new radiator (supply not included).', unticked.short)

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
