import { calculateChimneyRemoval, newChimney, type ChimneyItem } from '../lib/chimney-removal-units'
import { describeChimneyRemoval, describeChimneyRemovalShort } from '../lib/chimney-removal-description'
import { suggestChimneyLabour } from '../lib/flat-roof-labour'
import { chimneyFromScope } from '../lib/demolition-ai'

let failed = 0
const t = (name: string, ok: boolean, got?: unknown) => { if (!ok) { failed++; console.log('FAIL', name, got === undefined ? '' : JSON.stringify(got)) } else console.log('ok  ', name) }
const one = (patch: Partial<ChimneyItem> = {}) => ({ ...newChimney('a', 'CB1'), ...patch })
const calc = (items: ChimneyItem[], extra: Partial<Parameters<typeof calculateChimneyRemoval>[0]> = {}) => calculateChimneyRemoval({ items, engineer: true, buildingControl: true, dust: true, situation: 'empty', ...extra })
const line = (r: ReturnType<typeof calc>, id: string) => r.lines.find(l => l.id === id)

// ground floor breast, 1.5 wide x 0.4 deep x 2.4 high, held on a steel beam
const g = calc([one()])
t('masonry 1.5 x 0.4 x 2.4 x 0.6 = 0.86, rubble x 1.6 = 1.38', g.rubbleM3 === 1.38 && g.skips === 1, [g.rubbleM3, g.skips])
t('beam 1.8m at 16kg/m = 28.8kg at 2.4', line(g, 'beam|a')?.qty === 28.8 && line(g, 'beam|a')?.unitCost === 2.4, line(g, 'beam|a'))
t('two padstones and props for 1.5 lm-weeks', line(g, 'pads|a')?.qty === 2 && line(g, 'props|a')?.qty === 1.5)
t('a vent to the flue left', line(g, 'vent|a')?.qty === 1)
t('plaster and brickwork 3.6 m2', line(g, 'plaster|a')?.qty === 3.6 && line(g, 'brickwork|a')?.qty === 3.6)
t('engineer, building control, dust and skips once', ['engineer', 'building-control', 'dust', 'skips'].every(id => line(g, id)))
t('no roof, scaffold or gas unless asked', !line(g, 'roof|a') && !line(g, 'scaffold|a') && !line(g, 'gas|a'))

const b = calc([one({ above: 'brackets' })])
t('brackets instead of a beam, with a warning', !!line(b, 'brackets|a') && !line(b, 'beam|a') && b.warnings.some(w => w.includes('gallows brackets')))

const s = calc([one({ first: true, loft: true, above: 'stack' })])
t('stack down: roof made good, nothing held', !!line(s, 'roof|a') && !line(s, 'beam|a') && !line(s, 'props|a') && !line(s, 'vent|a'))
t('stack down: warned to sort the scaffold', s.warnings.some(w => w.includes('scaffold')))
t('full height 2 x 2.4 + 1.5', s.summaries[0].heightM === 6.3, s.summaries[0].heightM)
t('scaffold priced only when ticked', !!line(calc([one({ above: 'stack', scaffold: true })]), 'scaffold|a'))

const stackOnly = calc([one({ ground: false, above: 'stack' })])
t('stack only: no breast lines', !line(stackOnly, 'plaster|a') && !line(stackOnly, 'floor|a') && !!line(stackOnly, 'roof|a'))
let threw = false
try { calc([one({ ground: false, above: 'beam' })]) } catch { threw = true }
t('no floor and no stack is an error', threw)

const two = calc([one({ count: 2 })])
t('two the same double the beams and padstones', line(two, 'pads|a')?.qty === 4 && two.work.beams === 2)

const hours = (r: ReturnType<typeof calc>, key: string) => suggestChimneyLabour(r.work).find(x => x.key === key)?.hours ?? 0
t('labour has a labourer, a bricklayer and a plasterer', hours(g, 'chim-demo') > 0 && hours(g, 'chim-support') === 6 && hours(g, 'chim-plaster') > 0)
t('a roofer only when the stack comes down', hours(g, 'chim-roof') === 0 && hours(s, 'chim-roof') === 8)
t('an awkward house takes longer', hours(calc([one()], { situation: 'awkward' }), 'chim-support') > 6)
t('nothing added, nothing priced', calc([]).lines.length === 0)

// the words
const d = (items: ChimneyItem[], off: string[] = [], labourPriced = true) => {
  const i = { items, engineer: true, buildingControl: true, dust: true, skips: 1, off: new Set(off), labourPriced }
  return { short: describeChimneyRemovalShort(i), full: describeChimneyRemoval(i) }
}
const w = d([one({ where: 'Living room' })])
t('short line', w.short === 'Remove the chimney breast on the ground floor, support the chimney above on a steel beam, make good and clear the rubble.', w.short)
t('full names the room, the beam and the engineer', w.full.includes('Living room: take out the chimney breast on the ground floor') && w.full.includes('supply and fit a steel beam on padstones') && w.full.includes('engineer'), w.full)
const fit = d([one()], ['beam|a'])
t('beam unticked with labour: we fit it', fit.full.includes('fit a steel beam') && !fit.full.includes('supply and fit a steel beam') && fit.full.includes('the supply of the steel beam (we fit it)'), fit.full)
const none = d([one()], ['beam|a'], false)
t('beam unticked with no labour: not claimed', !none.full.includes('a steel beam on') && !none.short.includes('steel beam') && none.full.includes('the steel beam and fitting it'), none.full)
const noFees = d([one()], ['engineer', 'building-control', 'skips'])
t('fees and skips unticked are not included', !noFees.full.includes('are included') && noFees.full.includes("the structural engineer's design") && noFees.full.includes('skip hire') && !noFees.short.includes('rubble'), noFees.full)
const noPlaster = d([one({ plaster: false })])
t('plaster off is listed as not included', noPlaster.full.includes('making good the plaster') && !noPlaster.full.includes('brickwork, plaster'), noPlaster.full)
t('never says priced elsewhere', !/priced (separately|under|elsewhere)/i.test(w.full + d([one({ above: 'stack' })]).full))
t('stack only reads as the stack', d([one({ ground: false, above: 'stack' })]).short.startsWith('Take down the chimney stack'), d([one({ ground: false, above: 'stack' })]).short)
t('nothing added, no words', d([]).short === '' && d([]).full === '')

// what the AI heard
t('nothing for no chimneys', chimneyFromScope({}) === null && chimneyFromScope({ chimneys: [] }) === null && chimneyFromScope('x') === null)
const bare = chimneyFromScope({ chimneys: [{}] })!
t('unstated: ground floor on a beam, and said', bare.items[0].ground && bare.items[0].above === 'beam' && bare.assumed.length === 2, bare.assumed)
const full = chimneyFromScope({ chimneys: [{ where: 'Lounge', floors: ['ground', 'first', 'loft'], above: 'stack', scaffold: true, widthM: 1.8, depthMm: -5 }] })!
t('stated floors and stack taken as given, rubbish ignored', full.items[0].first && full.items[0].loft && full.items[0].above === 'stack' && full.items[0].scaffold && full.items[0].widthM === 1.8 && full.items[0].depthMm === 400 && full.assumed.length === 0, full)
const only = chimneyFromScope({ chimneys: [{ floors: [], above: 'stack' }] })!
t('an empty floor list with the stack means the stack only', !only.items[0].ground && only.items[0].above === 'stack')

if (failed) { console.log(`${failed} failed`); process.exit(1) }
console.log('all passed')
