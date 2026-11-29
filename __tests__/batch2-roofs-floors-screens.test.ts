/**
 * Wording, batch 2, roofs and floors: the calculator SCREENS hand the words what they need (whether labour is priced, whether the rooflight fitting is, which drainage and trims are really chosen).
 * Each screen is drawn on the server from its saved state, with or without Back Office trades, and the two text boxes are read back.
 *
 * Run with:   npx tsx __tests__/batch2-roofs-floors-screens.test.ts
 */
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CalcScope } from '../components/calc-state'
import Flat from '../components/AssemblyFlatRoofDemo'
import Mono from '../components/AssemblyMonoPitchRoofDemo'
import Gable from '../components/AssemblyGableRoofDemo'
import Hip from '../components/AssemblyHipRoofDemo'
import Covering from '../components/AssemblyPitchedRoofCoveringDemo'
import Rooflights from '../components/AssemblyRooflightsDemo'
import Fascia from '../components/AssemblyFasciaSoffitDemo'
import Screed from '../components/AssemblyScreedFloorDemo'
import Overlay from '../components/AssemblyFloorOverlayDemo'
import Slab from '../components/AssemblyConcreteSlabFloorDemo'
import BlockBeam from '../components/AssemblyBlockBeamFloorDemo'
import Timber from '../components/AssemblySuspendedTimberFloorDemo'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const logError = console.error
console.error = (...a: unknown[]) => { if (!String(a[0]).includes('title element')) logError(...a) }

const trades = ['Carpenter', 'Roofer', 'Bricklayer', 'Plasterer / renderer', 'Plumber', 'General Labourer', 'Window Fitter']
  .map((name, n) => ({ id: `t${n}`, user_id: 'u', name, day_rate: 240, half_day_rate_override: null, markup_pct: 0, active: true, display_order: n }))

const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
function screen(Component: React.ComponentType<any>, ns: string, values: Record<string, unknown>, off: string[] = [], props: Record<string, unknown> = {}, labour = true) {
  const state = JSON.parse(JSON.stringify({ ...values, disabledLayerIds: { __set: off } }))
  const html = renderToStaticMarkup(React.createElement(CalcScope, { assemblyId: 'x', initial: { id: 'x', values: { [ns]: state } }, children: () => React.createElement(Component, { labourTrades: labour ? trades : [], ...props }) }))
  const boxes = [...html.matchAll(/<textarea[^>]*>([\s\S]*?)<\/textarea>/g)].map(m => decode(m[1]))
  return { short: boxes[0] ?? '', full: boxes[1] ?? '', page: decode(html) }
}

// Rule 1 on every screen: an unticked material is "supply not included, we fit it" with labour priced, and "not included" without
const cases: { name: string; C: React.ComponentType<any>; ns: string; values?: Record<string, unknown>; props?: Record<string, unknown>; off: string[]; listed: string }[] = [
  { name: 'flat structure', C: Flat, ns: 'AssemblyFlatRoofDemo', props: { part: 'structure' }, off: ['deck'], listed: 'the deck' },
  { name: 'flat covering', C: Flat, ns: 'AssemblyFlatRoofDemo', props: { part: 'covering' }, off: ['insulation'], listed: 'the insulation' },
  { name: 'flat gutters', C: Flat, ns: 'AssemblyFlatRoofDemo', props: { part: 'gutters' }, off: ['drain_gutter_GUTTER-UPVC-HR'], listed: 'the gutter' },
  { name: 'mono', C: Mono, ns: 'AssemblyMonoPitchRoofDemo', off: ['rafters'], listed: 'the rafters' },
  { name: 'gable', C: Gable, ns: 'AssemblyGableRoofDemo', off: ['rafters'], listed: 'the rafters' },
  { name: 'hip', C: Hip, ns: 'AssemblyHipRoofDemo', off: ['jack_rafters'], listed: 'the jack rafters' },
  { name: 'covering', C: Covering, ns: 'AssemblyPitchedRoofCoveringDemo', off: ['battens'], listed: 'the battens' },
  { name: 'fascia', C: Fascia, ns: 'AssemblyFasciaSoffitDemo', off: ['soffit'], listed: 'the soffit board' },
  { name: 'screed', C: Screed, ns: 'AssemblyScreedFloorDemo', values: { insulationMm: 75 }, off: ['insulation'], listed: 'the insulation boards' },
  { name: 'overlay', C: Overlay, ns: 'AssemblyFloorOverlayDemo', off: ['compound'], listed: 'the self-levelling compound' },
  { name: 'slab', C: Slab, ns: 'AssemblyConcreteSlabFloorDemo', off: ['concrete'], listed: 'the concrete' },
  { name: 'block beam', C: BlockBeam, ns: 'AssemblyBlockBeamFloorDemo', off: ['beams'], listed: 'the beams' },
  { name: 'timber', C: Timber, ns: 'AssemblySuspendedTimberFloorDemo', off: ['deck'], listed: 'the decking' },
]
for (const c of cases) {
  const priced = screen(c.C, c.ns, c.values ?? {}, c.off, c.props)
  const also = /Also not included: ([^\n]*)/.exec(priced.full)?.[1] ?? ''
  t(`${c.name}: labour priced, supply left out`, also.includes('the supply of ') && also.includes(c.listed) && also.includes('(we fit it)') && !/Supply and (construct|lay|fix|fit)/.test(priced.full), priced)
  const none = screen(c.C, c.ns, c.values ?? {}, c.off, c.props, false)
  t(`${c.name}: no labour, not included`, none.full.includes('Also not included: ') && none.full.includes(c.listed) && !none.full.includes('we fit'), none)
  const typed = screen(c.C, c.ns, { ...c.values, descriptionOverride: 'My own line', detailOverride: 'My own text' }, c.off, c.props)
  t(`${c.name}: hand-typed words are kept`, typed.short === 'My own line' && typed.full === 'My own text', typed)
}

// ── the faults ──
const F = 'AssemblyFlatRoofDemo'
let w = screen(Flat, F, { drainPicks: { downpipe: 'none' } }, [], { part: 'gutters' })
t('downpipe set to None', w.short === 'Gutter — uPVC half-round gutter, 5.0m.' && !/with 1 downpipe/.test(w.full), w.short)
w = screen(Flat, F, { edges: { high: 'abutment', low: 'free', left: 'free', right: 'free' } }, [], { part: 'gutters' })
t('no gutter edge: nothing priced, nothing claimed', w.short === 'Rainwater goods — none included.' && w.full.startsWith('No rainwater goods are included'), w)
w = screen(Flat, F, { edges: { high: 'abutment', low: 'free', left: 'gutter', right: 'free' } }, [], { part: 'gutters' })
t('the gutter edge is named', w.full.includes('fixed along the left-hand edge,'), w.full)
w = screen(Flat, F, { edges: { high: 'abutment', low: 'gutter', left: 'free', right: 'parapet' }, outlets: [{ id: 'a', kind: 'gully', edge: 'right', positionMm: 800 }, { id: 'b', kind: 'overflow', edge: 'right', positionMm: 2400 }] }, [], { part: 'gutters' })
t('outlets and hoppers named', w.short.includes('1 rainwater outlet through the parapet, 1 overflow outlet and 1 hopper head'), w.short)
w = screen(Flat, F, { drainPicks: { gutter: 'GUTTER-ALU' } }, [], { part: 'gutters' })
t('aluminium gutter on a uPVC system', w.short.startsWith('Gutters and downpipes — aluminium gutter') && w.full.includes('An aluminium gutter'), w.short)
w = screen(Flat, F, { trimPicks: { gutter_edge: 'none', free_low_edge: 'none', raised_edge: 'none' } }, [], { part: 'covering' })
t('every edge trim None', !/edge trim/.test(`${w.short}${w.full}`), w)
w = screen(Flat, F, { buildUp: 'cold', insulationMm: 125 }, [], { part: 'covering' })
t('cold covering', w.full.includes('the ventilation strips at the eaves, and ceiling') && !w.full.includes('ventilated air gap'), w.full)
w = screen(Flat, F, { insulationMm: 0 }, [], { part: 'covering' })
t('warm roof at 0mm', !/warm/.test(`${w.short}${w.full}`) && w.page.includes('The insulation thickness is 0') && w.page.includes('Lay the vapour control layer') && !w.page.includes('Lay the vapour control layer and the insulation'), w)

// fitting the rooflights, only when its labour is priced
const opening = [{ id: 'op1', kind: 'dome', widthMm: 900, depthMm: 900, offsetMm: 600, offsetSpanMm: 800 }]
for (const [name, C, ns, props] of [['flat', Flat, F, { part: 'structure' }], ['mono', Mono, 'AssemblyMonoPitchRoofDemo', {}]] as const) {
  w = screen(C, ns, { openings: opening, includeFitting: true }, [], props)
  t(`${name}: fitting ticked and priced`, w.full.includes('We fit the rooflight; its supply is not included.') && !w.full.includes('fitted separately'), w.full)
  w = screen(C, ns, { openings: opening, includeFitting: true }, [], props, false)
  t(`${name}: fitting ticked but not priced`, w.full.includes('Not included: the rooflights themselves, ') && !w.full.includes('separately'), w.full)
  w = screen(C, ns, { openings: opening }, [], props)
  t(`${name}: fitting not ticked`, w.full.includes('Not included: the rooflights themselves, ') && !w.full.includes('separately'), w.full)
}

w = screen(Hip, 'AssemblyHipRoofDemo', { endA: 'gable', endB: 'gable' })
t('hip with no hipped ends', !/\bhips?\b|hipped|jack/i.test(`${w.short}${w.full}`) && w.page.includes('cut and fix the common rafters') && !w.page.includes('common, hip and jack rafters'), w)
w = screen(Gable, 'AssemblyGableRoofDemo', { endA: 'roof-valley' })
t('gable valley join', w.full.includes('making good the existing tiling are not included in this price') && !w.full.includes('lined in lead'), w.full)
w = screen(Covering, 'AssemblyPitchedRoofCoveringDemo', { membraneType: 'felt', gableEndB: 'roof-abut' })
t('felt is called felt', w.full.includes('roofing felt') && !/breather/i.test(`${w.short}${w.full}`) && !w.page.includes('Lay the breather membrane') && w.page.includes('battens and felt to make good'), w.full)
w = screen(Fascia, 'AssemblyFasciaSoffitDemo', { fasciaMaterial: 'timber' })
t('timber fascia, uPVC soffit', w.short.startsWith('timber fascia and uPVC vented soffit') && !/painted/i.test(`${w.short}${w.full}`) && !w.page.includes('Timber, painted') && w.page.includes('No painting is priced here'), w)

const R = 'AssemblyRooflightsDemo'
const items = [{ id: 'r1', kind: 'roof-window', widthMm: 780, depthMm: 980, qty: 1, veluxPreset: 'mk04', opening: 'manual' }]
w = screen(Rooflights, R, { items })
t('roof window: no lining', !/lining/.test(w.full) && w.full.includes('Supply and fit the rooflights below.'), w.full)
w = screen(Rooflights, R, { items }, [], {}, false)
t('rooflights with no fitting priced', w.full.startsWith('Supply the rooflights below.') && w.full.includes('fitting the rooflights') && w.short.includes('(fitting not included)'), w)
w = screen(Rooflights, R, { items }, ['roof-window:MK04 (78 × 98cm) roof window:320'])
t('roof window unit unticked, fitting priced', w.full.startsWith('Fit the rooflights below.') && w.full.includes('(we fit it)'), w.full)

w = screen(Slab, 'AssemblyInsulatedConcreteFloorDemo', { insulationMm: 0 }, [], { variant: 'insulated' })
t('insulated floor with no insulation', w.short.startsWith('Concrete floor slab,'), w.short)

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
