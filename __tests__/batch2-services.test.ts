/**
 * The faults found in the quote words of the services, drainage and demolition calculators (the second batch, 29 November 2026), and the rule for a material that is unticked while its fitting is still priced:
 * we still fit it and only its supply is left out. Each screen is rendered with a saved state, as a quote reopens it. Prices, line ids and engine numbers are not changed by any of this.
 *
 * Run with:   npx tsx __tests__/batch2-services.test.ts
 */
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CalcScope } from '../components/calc-state'
import AssemblyElectricsDemo, { priceElectricsFromScope } from '../components/AssemblyElectricsDemo'
import AssemblyPlumbingDemo from '../components/AssemblyPlumbingDemo'
import AssemblyHeatingDemo from '../components/AssemblyHeatingDemo'
import AssemblyUfhDemo from '../components/AssemblyUfhDemo'
import AssemblyPipeworkDemo from '../components/AssemblyPipeworkDemo'
import AssemblyDrainageDemo from '../components/AssemblyDrainageDemo'
import AssemblyDrainItemsDemo from '../components/AssemblyDrainItemsDemo'
import AssemblySoakawayDemo from '../components/AssemblySoakawayDemo'
import AssemblyServicesDemo from '../components/AssemblyServicesDemo'
import AssemblyWallRemovalDemo from '../components/AssemblyWallRemovalDemo'
import AssemblyStripOutDemo from '../components/AssemblyStripOutDemo'
import AssemblyWasteDemo from '../components/AssemblyWasteDemo'
import AssemblyRenderHackoffDemo from '../components/AssemblyRenderHackoffDemo'
import { pricePlumbingCalcFromScope } from '../components/ai-plumbing-pricing'
import { priceDrainageCalcFromScope } from '../components/ai-drainage-pricing'
import { newHackWall } from '../lib/render-hackoff-units'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const TRADES = ['Labourer', 'Carpenter', 'Plasterer', 'Bricklayer'].map((name, i) => ({ id: 't' + i, user_id: 'u', name, day_rate: 200, half_day_rate_override: null, markup_pct: 0, active: true, display_order: i }))
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const quiet = console.error
interface Words { short: string; full: string; claimed: string; not: string; html: string }
function words(html: string): Words {
  const a = [...html.matchAll(/<textarea[^>]*>([\s\S]*?)<\/textarea>/g)].map(m => decode(m[1]))
  const full = a[1] ?? ''
  return { short: a[0] ?? '', full, claimed: full.split('\n').filter(l => !l.startsWith('Not included')).join('\n'), not: full.split('\n').find(l => l.startsWith('Not included')) ?? '', html: decode(html) }
}
/** a screen kept with useCalcState, with these lines unticked; `labour` opens it with trades, so the suggested labour is priced */
function show(C: unknown, ns: string, state: Record<string, unknown>, off: string[] = [], labour = false): Words {
  const element = React.createElement(CalcScope as any, { assemblyId: 'x', initial: { id: 'x', values: { [ns]: { ...state, disabledLayerIds: { __set: off } } } }, children: () => React.createElement(C as any, labour ? { labourTrades: TRADES } : {}) })
  console.error = () => {}
  try { return words(renderToStaticMarkup(element)) } finally { console.error = quiet }
}

// ── Electrics ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const eRoom = (points: Record<string, number>, fittings: unknown[] = [], extra: Record<string, unknown> = {}) => ({ id: 'k', name: 'Dining room', typeId: 'other', points, situationId: null, mode: 'points', days: 1, dayRate: 260, fittings, ...extra })
const chandelier = (extra: Record<string, unknown> = {}) => ({ id: 'f', typeId: 'chandelier', name: '', count: 1, supply: 'us', fittingCost: 600, ...extra })
const house = (o: Record<string, number> = {}) => ({ certificate: 1, 'consumer-unit': 0, earthing: 0, circuit: 0, 'shower-circuit': 0, 'cooker-circuit': 0, outbuilding: 0, ...o })
/** renders without React's own notes about the drawing's tooltips, which are not what is tested */
const draw = (el: React.ReactElement) => { console.error = () => {}; try { return renderToStaticMarkup(el) } finally { console.error = quiet } }
const elec = (initialState: Record<string, unknown>) => words(draw(React.createElement(AssemblyElectricsDemo as any, { initialState: { rooms: [], wholeHouse: house(), ...initialState } })))
{
  const w = elec({ rooms: [eRoom({ 'dbl-socket': 2 }, [chandelier()])] })
  t('electrics: a chandelier we supply is said to be', w.full.includes('Install 1 chandelier (supplied by us, a provisional sum).'), w.full)
  t('electrics: and its supply is not then excluded', w.not.includes('their supply other than those stated above as supplied by us') && !w.not.includes('unless stated'), w.not)
  for (const [name, s] of [
    ['unticked', { rooms: [eRoom({ 'dbl-socket': 2 }, [chandelier()])], disabledLayerIds: ['fitmat|k|f'] }],
    ['no price', { rooms: [eRoom({ 'dbl-socket': 2 }, [chandelier({ fittingCost: 0 })])] }],
    ['typed to £0 in the breakdown', { rooms: [eRoom({ 'dbl-socket': 2 }, [chandelier()])], rateOverrides: { 'fitmat|k|f': 0 } }],
  ] as const) {
    const x = elec(s)
    t(`electrics, supply ${name}: still installed, not said to be supplied`, x.full.includes('Install 1 chandelier.') && !x.claimed.includes('supplied by us'), x.full)
    t(`electrics, supply ${name}: the supply is excluded and the fitting is ours`, x.not.includes('the supply of 1 chandelier in Dining room (we fit it)'), x.not)
  }
  const supplyOnly = elec({ rooms: [eRoom({ 'dbl-socket': 2 }, [chandelier()])], disabledLayerIds: ['fit|k|f'] })
  t('electrics: supply without fitting', supplyOnly.full.includes('Supply only, not fitted: 1 chandelier (a provisional sum).') && supplyOnly.not.includes('fitting 1 chandelier'), supplyOnly.full)

  const noCert = elec({ rooms: [eRoom({ 'dbl-socket': 2 })], wholeHouse: house({ certificate: 0 }) })
  t('electrics: no certificate entered, nothing is tested', noCert.claimed.includes('accessory, connected.') && !/tested|certificate/.test(noCert.claimed + noCert.short), noCert.full)
  t('electrics: no certificate entered, said in not included', noCert.not.includes('testing, the electrical certificate and Part P notification'), noCert.not)
  const only = elec({ wholeHouse: house({ 'consumer-unit': 1 }) })
  t('electrics: only whole-house items, no "each room below"', only.full.startsWith('Electrical work as listed below') && !only.full.includes('each room below'), only.full)

  // words typed over are saved with the calculator and come back
  const saved = { rooms: [eRoom({ 'dbl-socket': 2 })], descriptionOverride: 'My own line', detailOverride: 'My own words' }
  const again = elec(saved)
  t('electrics: typed-over words come back when reopened', again.short === 'My own line' && again.full === 'My own words', again)
  const pressSave = (initialState: Record<string, unknown>) => {
    let got: any = null
    const find = (el: any): any => {
      if (Array.isArray(el)) { for (const c of el) { const f = find(c); if (f) return f } return null }
      if (!el || typeof el !== 'object') return null
      if (el.type === 'button' && JSON.stringify(el.props.children ?? '').includes('Price')) return el
      return find(el.props?.children)
    }
    const Probe = () => { const tree = (AssemblyElectricsDemo as any)({ initialState: { wholeHouse: house(), ...initialState }, onSave: (r: unknown) => { got = r } }); find(tree)?.props.onClick(); return tree }
    draw(React.createElement(Probe))
    return got
  }
  const result = pressSave(saved)
  t('electrics: Save & Price sends the typed words', result?.description === 'My own line' && result?.detail === 'My own words', result)
  t('electrics: and keeps them in the saved state', result?.state.descriptionOverride === 'My own line' && result?.state.detailOverride === 'My own words', result?.state)
  const twice = pressSave(JSON.parse(JSON.stringify(result.state)))
  t('electrics: saving again after reopening does not overwrite them', twice.description === 'My own line' && twice.detail === 'My own words', twice)
  const old = pressSave({ rooms: [eRoom({ 'dbl-socket': 2 })] })
  t('electrics: a calculator saved before opens and follows the rooms', old.description.startsWith('Electrical installation: 1 room') && old.state.descriptionOverride === null && old.state.detailOverride === null, old)

  const ai = priceElectricsFromScope({ spec: { rooms: [{ name: 'Dining room', points: { 'dbl-socket': 2 }, fittings: [{ type: 'chandelier', supply: 'us' }] }] }, labourTrades: TRADES })
  t('electrics, AI quote: a fitting we supply is priced at a sample, marked, and the note says so', !!ai && ai.lines.some(l => l.name.includes('supplied by us — sample price, check it') && l.cost === 250) && !ai.detail!.includes('the supply of 1 chandelier') && /SAMPLE prices/.test(ai.summary), [ai?.detail, ai?.lines.map(l => [l.name, l.cost])])
}

// ── Plumbing ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const pRoom = (fittings: Record<string, number>, extra: Record<string, unknown> = {}) => ({ id: 'b', name: 'Bathroom', typeId: 'other', fittings, situationId: null, mode: 'fittings', days: 1, dayRate: 280, supply: 'us', specials: [], ...extra })
const plumb = (rooms: unknown[], wholeHouse: Record<string, number> = { 'pressure-test': 1 }, off: string[] = [], extra: Record<string, unknown> = {}) => show(AssemblyPlumbingDemo, 'AssemblyPlumbingDemo', { rooms, wholeHouse, ...extra }, off)
{
  const mixed = plumb([pRoom({ bath: 1, wc: 1 }, { placedItems: [{ id: 'a', typeId: 'bath', supply: 'client' }] })])
  t('plumbing: a bath the client supplies is not "supplied and fitted"', mixed.full.includes('Bathroom: 1 WC (supplied as an allowance and fitted); 1 bath (client-supplied).'), mixed.full)
  t('plumbing: and the client supply is listed', mixed.not.includes('where the client supplies them'), mixed.not)
  const soft = plumb([pRoom({ 'kitchen-sink': 1, softener: 1, dishwasher: 1 }, { name: 'Kitchen' })])
  t('plumbing: a water softener that is not priced is fitted only', soft.full.includes('1 kitchen sink and taps (supplied as an allowance and fitted); 1 dishwasher connection; 1 water softener (fitted only).') && soft.not.includes('the supply of 1 water softener in Kitchen (we fit it)'), soft.full)
  const clientRoom = plumb([pRoom({ basin: 1, wc: 1 }, { supply: 'client', placedItems: [{ id: 'a', typeId: 'wc', supply: 'us' }] })])
  t('plumbing: one item we supply in a client room is said', clientRoom.full.includes('1 WC (supplied as an allowance and fitted); 1 wash basin (client-supplied).'), clientRoom.full)
  const product = plumb([pRoom({ wc: 2 }, { placedItems: [{ id: 'a', typeId: 'wc', name: 'Roca WC', cost: 150 }, { id: 'c', typeId: 'wc', name: 'Roca WC', cost: 150 }] })])
  t('plumbing: chosen products read as before', product.full.includes('Bathroom: 2 WCs (2 × Roca WC) (supplied and fitted).') && !product.claimed.includes('allowance'), product.full)
  const clientOnly = plumb([pRoom({ basin: 1, wc: 1 }, { supply: 'client' })])
  t('plumbing: a client room reads as before', clientOnly.full.includes('\nBathroom: 1 wash basin, 1 WC.\n'), clientOnly.full)

  const specials = plumb([pRoom({ wc: 1 }, { supply: 'client', specials: [{ id: 's', typeId: 'freestanding-bath', name: '', count: 1, supply: 'us', itemCost: 900 }, { id: 'w', typeId: 'wet-room', name: '', count: 1, supply: 'client', itemCost: 0 }] })])
  t('plumbing: a special we supply is said to be', specials.full.includes('1 freestanding bath (supplied by us, a provisional sum)'), specials.full)
  t('plumbing: a wet room keeps its qualifier', specials.full.includes('1 wet room (former, drain and tanking connections only; client-supplied)'), specials.full)
  const free = plumb([pRoom({}, { specials: [{ id: 's', typeId: 'boiling-tap', name: '', count: 1, supply: 'us', itemCost: 0 }] })])
  t('plumbing: a special we supply with no price is not claimed', free.full.includes('Install 1 boiling water tap.') && free.not.includes('the supply of 1 boiling water tap in Bathroom (we fit it)'), free.full)
  t('plumbing: only a special, no waste pipework claimed', free.full.startsWith('Plumbing work to each room below, as listed.'), free.full)

  const pipes = { lengthBySize: { '15': 12 }, totalLengthM: 12, fittings: [{ kind: 'elbow', sizeMm: 15, count: 2 }], connectedRadiatorIds: ['r1'], unconnectedRadiatorIds: [], totalLoadW: 1500, runCount: 1, warnings: [] }
  const rad = [pRoom({ radiator: 1 }, { radiators: [{ id: 'r1', label: 'K2', watts: 1500 }] })]
  const untested = plumb(rad, { 'pressure-test': 0 }, [], { pipeSummary: pipes })
  t('plumbing: no pressure test entered, nothing is tested', untested.claimed.includes('connected and left working') && !/tested|commissioned/.test(untested.claimed + untested.short), untested.full)
  t('plumbing: and it is listed', untested.not.includes('the pressure test and commissioning'), untested.not)
  t('plumbing: radiators only, no waste pipework', !untested.full.includes('waste pipework') && untested.full.includes('below: pipework to each fitting'), untested.full)
  const none = plumb([], { 'pressure-test': 0, 'mains-supply': 1 })
  t('plumbing: no rooms, no "each room below" and no waste pipework', none.full.startsWith('Plumbing work as listed below.') && !/each room|waste pipework/.test(none.full), none.full)
  t('plumbing: the water main keeps "excluding groundworks"', none.short.includes('new water main to the house (excluding groundworks)') && none.full.includes('Whole house: new water main to the house (excluding groundworks).'), none.full)
  const days = plumb([pRoom({ bath: 1 }, { mode: 'days', days: 2 })])
  t('plumbing: a day-rate room claims no pipework', days.full.startsWith('Plumbing work to each room below, as listed.'), days.full)

  // a material unticked while the fitting is priced
  const noPc = plumb([pRoom({ wc: 2 })], { 'pressure-test': 1 }, ['pc|b|wc'])
  t('plumbing: supply unticked, still fitted', noPc.full.includes('2 WCs (fitted only)') && noPc.not.includes('the supply of 2 WCs in Bathroom (we fit them)'), noPc.full)
  const zero = show(AssemblyPlumbingDemo, 'AssemblyPlumbingDemo', { rooms: [pRoom({ wc: 1 })], wholeHouse: { 'pressure-test': 1 }, rateOverrides: { 'pc|b|wc': 0 } })
  t('plumbing: supply typed to £0 is not supplied', zero.full.includes('1 WC (fitted only)') && !zero.claimed.includes('supplied'), zero.full)
  const sundries = plumb(rad, { 'pressure-test': 1 }, ['pipesundries', 'pipe|15'], { pipeSummary: pipes })
  t('plumbing: clips and pipe unticked, still laid and clipped', /Heating pipework: install .*clipped and tested/.test(sundries.full), sundries.full)
  t('plumbing: only their supply is excluded', sundries.not.includes('the supply of the 15mm heating pipe (we lay it)') && sundries.not.includes('the supply of pipe clips, flux or solder, sleeves and sundries (we fit them)'), sundries.not)
  const noLay = plumb(rad, { 'pressure-test': 1 }, ['pipesundries', 'pipelab|15'], { pipeSummary: pipes })
  t('plumbing: with the laying unticked the clips are just not included', !noLay.claimed.includes('clipped') && !noLay.not.includes('(we fit them)') && noLay.not.includes('pipe clips'), noLay.full)

  const ai = pricePlumbingCalcFromScope({ canonicalId: 'plumb-install', spec: { rooms: [{ name: 'Bathroom', supply: 'us', fittings: { wc: 1 }, specials: [{ type: 'boiling-tap', supply: 'us' }] }] }, labourTrades: TRADES })
  t('plumbing, AI quote: allowances, and a special we supply at a marked sample price', !!ai && ai.detail!.includes('1 WC (supplied as an allowance and fitted)') && ai.detail!.includes('Install 1 boiling water tap (supplied by us, a provisional sum)') && ai.lines.some(l => l.name.includes('supplied by us — sample price, check it') && l.cost === 700) && /SAMPLE prices/.test(ai.note), [ai?.detail, ai?.lines.map(l => [l.name, l.cost])])
}

// ── Heating plant ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const heat = (state: Record<string, unknown>, off: string[] = [], labour = false) => show(AssemblyHeatingDemo, 'AssemblyHeatingDemo', state, off, labour)
{
  const zero = heat({ condensateLm: 0 })
  t('heating: 0m of condensate pipe is not claimed', !zero.claimed.includes('condensate') && zero.not.includes('a new condensate pipe run'), zero.full)
  const pump = heat({ condensateLm: 0, condensatePump: true })
  t('heating: the pump alone is still said', pump.claimed.includes('Fit a condensate pump.') && !pump.claimed.includes('Run the condensate'), pump.full)
  const keep = heat({ removeOld: false })
  t('heating: old boiler removal off, no "replace" or "in place of"', keep.short.startsWith('Install a 28kW') && !/Replace|in place of|remove the old/.test(keep.short + keep.claimed), keep.full)
  t('heating: and removal is listed', keep.claimed.includes('where the old one is') && keep.not.includes('taking out and disposing of the old boiler'), keep.full)
  const hidden = heat({ flue: 'existing', coreDrill: true, plumeKit: true })
  // 2026-11-30: a tick left behind by another flue choice is no longer priced, so it is neither said nor warned about
  t('heating: a core drill and plume kit left ticked against the existing flue are not claimed', !/Core drill|plume/.test(hidden.claimed), hidden.full)
  t('heating: and no warning is needed', !hidden.html.includes('still priced'))
  const hiddenOff = heat({ flue: 'existing', coreDrill: true, plumeKit: true }, ['core', 'plume'])
  t('heating: nor claimed when their old unticked ids are there', !/Core drill|plume/.test(hiddenOff.claimed) && !hiddenOff.not.includes('we fit'), hiddenOff.full)
  const vertical = heat({ flue: 'vertical', coreDrill: true })
  t('heating: core drilling with a vertical flue is not claimed', !/[Cc]ore drill/.test(vertical.claimed), vertical.full)

  const parts = heat({ controls: 'programmer', condensatePump: true, condensateLm: 3 }, ['filter', 'controls', 'cond-pump', 'flush'])
  t('heating: parts unticked with the fitting priced are still fitted', /Fit a magnetic system filter \(supply of the filter not included\)/.test(parts.full) && /Fit a programmable room thermostat \(supply of the thermostat not included\)/.test(parts.full) && /with a condensate pump \(supply of the condensate pump not included\)/.test(parts.full) && parts.full.includes('Clean the heating system (supply of the chemical cleaner and inhibitor not included).'), parts.full)
  t('heating: and listed as supply only', ['the supply of the magnetic system filter (we fit it)', 'the supply of the room thermostat (we fit it)', 'the supply of a condensate pump (we fit it)', 'the supply of the chemical cleaner and inhibitor (we still clean the system)'].every(x => parts.not.includes(x)), parts.not)
  const nofit = heat({ controls: 'smart' }, ['fit', 'filter'])
  t('heating: with the fitting unticked, a ticked part is supply only', nofit.claimed.includes('Supply a smart thermostat.') && !/Fit a smart|Fit a magnetic/.test(nofit.claimed) && nofit.not.includes('a magnetic system filter') && !nofit.not.includes('(we fit it)'), nofit.full)
}

// ── Underfloor heating and pipework ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const zones = [{ id: 'z', name: 'Kitchen', areaM2: 30, floor: 'screed', spacingMm: 150, distanceM: 5 }]
{
  const none = show(AssemblyUfhDemo, 'AssemblyUfhDemo', { zones, manifoldsOverride: 0 })
  t('ufh: no "0 manifolds", nothing connected, tested or commissioned', !/0 manifold|connected|tested|commission/i.test(none.short + none.claimed), none.short + none.full)
  t('ufh: manifold and testing listed', none.not.includes('a manifold and fitting it') && none.not.includes('pressure testing, balancing and commissioning'), none.not)
  t('ufh: and the calculator warns', none.html.includes('The manifolds are set to 0'))
  const pipe = show(AssemblyUfhDemo, 'AssemblyUfhDemo', { zones }, ['pipe|z', 'fix|z|screed', 'actuators|z'])
  t('ufh: materials unticked with the fitting priced', pipe.full.includes('(supply of the pipe and the pipe clip rail or staple tape not included)') && pipe.full.includes('(supply of the actuators not included)'), pipe.full)
  t('ufh: listed as supply only', ['the supply of the pipe in Kitchen (we lay it)', 'the supply of the pipe clip rail or staple tape in Kitchen (we fit it)', 'the supply of the manifold actuators for Kitchen (we fit them)'].every(x => pipe.not.includes(x)), pipe.not)

  const run = [{ id: 'a', name: 'Run', type: 'cold', size: 15, material: 'copper', lengthM: 5, route: 'surface', lagged: false }]
  const labourLines = [{ id: 'mine', tradeId: 't0', task: 'box in', hours: 2 }]
  const boxed = show(AssemblyPipeworkDemo, 'AssemblyPipeworkDemo', { runs: run, boxingLm: 4, labourLines }, ['boxing'], true)
  t('pipework: boxing unticked with our labour priced', boxed.claimed.includes('Box in 4m of the pipework (supply of the boxing materials not included).') && boxed.not.includes('the supply of the boxing materials (we box the pipework in)'), boxed.full)
  const unboxed = show(AssemblyPipeworkDemo, 'AssemblyPipeworkDemo', { runs: run, boxingLm: 4 }, ['boxing'])
  t('pipework: with no labour it is just not included', !unboxed.claimed.includes('Box in') && unboxed.not.includes('boxing in the pipework'), unboxed.full)
}

// ── Drainage ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const drainRun = [{ id: 'r', name: 'Foul run', use: 'foul', size: 110, lengthM: 10, depthMm: 900, dig: 'machine', surface: 'paving' }]
const chamber = (id: string, kind: string, ref: string) => ({ id, kind, ref, where: '', depthMm: 900, cover: 'light', qty: 1, dig: 'machine' })
{
  const d = show(AssemblyDrainageDemo, 'AssemblyDrainageDemo', { runs: drainRun, importBackfill: true }, ['pipe|r', 'gravel|r', 'reinstate|r', 'backfill'], true)
  t('drain runs: materials unticked with the labour priced', d.full.includes('(supply of the pipe, bed gravel and surface materials not included)') && d.claimed.includes('backfilled with imported granular material (supply of the material not included)'), d.full)
  t('drain runs: listed as supply only', ['(we lay it)', 'the supply of the gravel for the bed and surround to Foul run (we place it)', 'the supply of materials to reinstate the surface over Foul run (we reinstate it)', 'the supply of imported granular backfill (we place it)'].every(x => d.not.includes(x)), d.not)

  const sewer = show(AssemblyDrainItemsDemo, 'AssemblyDrainItemsDemo', { items: [chamber('a', 'connect-sewer', 'CS1')] })
  t('chambers: a sewer connection only claims no digging, bed, backfill, covers or soil', !/Excavate|bed|backfill|cover|soil|build/i.test(sewer.claimed), sewer.full)
  t('chambers: it is still described', sewer.claimed.startsWith('The drainage connections below.') && sewer.claimed.includes('CS1: a connection to the public sewer'), sewer.full)
  const eye = show(AssemblyDrainItemsDemo, 'AssemblyDrainItemsDemo', { items: [chamber('a', 'rodding-eye', 'RE1'), chamber('b', 'connect-sewer', 'CS1')] })
  t('chambers: a rodding eye claims no digging, bed, backfill, covers or soil', !/Excavate|bed|backfill|cover|soil/i.test(eye.claimed) && eye.claimed.startsWith('Supply and build in'), eye.full)
  const unit = show(AssemblyDrainItemsDemo, 'AssemblyDrainItemsDemo', { items: [chamber('a', 'manhole', 'MH1')] }, ['unit|a', 'rings|a', 'conc|a'], true)
  t('chambers: units unticked with the labour priced', unit.claimed.startsWith('Excavate for and build in') && ['the supply of the manhole MH1 (we fit it)', 'the supply of the concrete rings for MH1 (we set them)', 'the supply of the bed and surround materials for MH1 (we place them)'].every(x => unit.not.includes(x)), unit.full)

  const soak = { roofAreaM2: 60, count: 1, kind: 'rings' }
  const rings = show(AssemblySoakawayDemo, 'AssemblySoakawayDemo', soak)
  t('soakaway: concrete rings claim no geotextile', !/geotextile/.test(rings.short + rings.full) && rings.claimed.includes(', with a stone surround, with a silt chamber'), rings.full)
  const noStone = show(AssemblySoakawayDemo, 'AssemblySoakawayDemo', { ...soak, channelLightLm: 4, downpipeConnections: 1 }, ['stone', 'rings', 'silt', 'channel-light', 'downpipe-connections'], true)
  t('soakaway: materials unticked with the labour priced', noStone.claimed.includes('(supply of the concrete rings, surround stone and silt chambers not included)') && noStone.claimed.includes('Lay 4m of light-duty channel drain') && noStone.claimed.includes('Connect 1 downpipe'), noStone.full)
  t('soakaway: listed as supply only', ['the supply of the concrete rings (we fit them)', 'the supply of the stone surround to the rings (we place it)', 'the supply of the light-duty channel drain (we lay it)'].every(x => noStone.not.includes(x)), noStone.not)
  const unlaid = show(AssemblySoakawayDemo, 'AssemblySoakawayDemo', { ...soak, channelLightLm: 4 }, ['channel-light'])
  t('soakaway: nothing priced to lay it, no "Lay"', !unlaid.claimed.includes('Lay 4m') && unlaid.not.includes('the light-duty channel drain'), unlaid.full)

  const svc = (utility: string, work: string, extra: Record<string, unknown> = {}) => ({ id: 's', name: 'Supply', utility, work, lengthM: work === 'cap-off' ? 0 : 10, dig: 'machine', surface: 'paving', box: true, chargeOverride: null, ...extra })
  const noTrench = show(AssemblyServicesDemo, 'AssemblyServicesDemo', { items: [svc('water', 'new', { lengthM: 0 })] })
  t('services: 0m of trench claims no trench, pipe, reinstatement or meter box', !/of trench|MDPE|reinstated|meter box|backfilled/.test(noTrench.short + noTrench.claimed) && noTrench.claimed.includes('new connection by the utility company; no trench or groundwork is included.'), noTrench.full)
  t('services: they are listed', noTrench.not.includes('the trench, pipe or duct, meter box and reinstatement for Supply'), noTrench.not)
  for (const [name, w] of [
    ['£0', show(AssemblyServicesDemo, 'AssemblyServicesDemo', { items: [svc('gas', 'new', { chargeOverride: 0 })] })],
    ['typed to £0 in the breakdown', show(AssemblyServicesDemo, 'AssemblyServicesDemo', { items: [svc('gas', 'new')], rateOverrides: { 'charge|s': 0 } })],
  ] as const) {
    t(`services: a charge of ${name} is not said to be included`, !/charge is included|provisional sum[^s]/.test(w.claimed) && w.claimed.includes('its charges are not included') && w.claimed.includes('groundwork for a new connection') && w.not.includes("the gas company's charge for Supply"), w.full)
    t(`services: ${name}, the calculator warns`, w.html.includes('no utility charge is priced'))
  }
  const telecoms = show(AssemblyServicesDemo, 'AssemblyServicesDemo', { items: [svc('telecoms', 'cap-off')] })
  t('services: a telecoms cap-off with no lines claims nothing', telecoms.short === 'Services connections: nothing is included in this price.' && !/cap off the existing supply\.|charge is included/.test(telecoms.claimed) && telecoms.not.includes('capping off the existing telecoms and broadband supply'), telecoms.full)
  const ai = priceDrainageCalcFromScope({ canonicalId: 'drain-services', spec: { items: [{ utility: 'telecoms', work: 'cap-off' }] }, labourTrades: TRADES })
  t('services, AI quote: the same', !!ai && !ai.detail!.includes('charge is included'), ai?.detail)
  const laid = show(AssemblyServicesDemo, 'AssemblyServicesDemo', { items: [svc('water', 'new')] }, ['laid|s', 'sand|s', 'box|s', 'reinstate|s'], true)
  t('services: materials unticked with the labour priced', ['(we lay it)', 'the supply of the sand for the bed for Supply (we place it)', 'the supply of the meter box or chamber for Supply (we set it)', '(we reinstate it)'].every(x => laid.not.includes(x)) && laid.claimed.includes('the surface reinstated in block paving or slabs (supply of the materials not included)'), laid.full)
}

// ── Demolition ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const wall = { kind: 'brick', lengthM: 3, heightM: 2.4, thicknessMm: 215, structural: true }
{
  const off = show(AssemblyWallRemovalDemo, 'AssemblyWallRemovalDemo', { ...wall, makeGoodPlaster: false, makeGoodFloor: false })
  t('wall removal: making good switched off is not claimed', !/made good|Make good|Patch the floor/.test(off.short + off.claimed) && !off.not.includes('beyond the patch'), off.short + off.full)
  t('wall removal: and is listed', off.not.includes('making good the plaster') && off.not.includes('patching the floor') && off.not.includes('new floor finishes,'), off.not)
  const noWeeks = show(AssemblyWallRemovalDemo, 'AssemblyWallRemovalDemo', { ...wall, propWeeks: 0 })
  t('wall removal: no props claimed for 0 weeks', !/acrow|needles/.test(noWeeks.claimed) && noWeeks.not.includes('temporary needles and props'), noWeeks.full)
  t('wall removal: and the calculator warns', noWeeks.html.includes('The props are set to 0 weeks'))
  const supplied = show(AssemblyWallRemovalDemo, 'AssemblyWallRemovalDemo', wall, ['plaster', 'floor', 'padstones', 'encase', 'dust'], true)
  t('wall removal: materials unticked with the labour priced are still fitted', supplied.short.includes('made good') && supplied.claimed.includes('ready for decoration (supply of the plaster not included)') && supplied.claimed.includes('(supply of the padstones and boxing materials not included)'), supplied.full)
  t('wall removal: listed as supply only', ['(we set them)', '(we box it in)', '(we put them up)', '(we make good)', '(we patch it)'].every(x => supplied.not.includes(x)), supplied.not)

  const waste = { items: [{ id: '1', name: '', kind: 'general', volumeM3: 8 }], loadLabour: true }
  const loaded = show(AssemblyWasteDemo, 'AssemblyWasteDemo', waste, [], true)
  t('waste: priced loading is claimed, not excluded', loaded.claimed.includes('We load the waste and sweep up.') && !loaded.not.includes('loading the skips'), loaded.full)
  const unpriced = show(AssemblyWasteDemo, 'AssemblyWasteDemo', waste)
  t('waste: loading asked for but not priced (no trade) stays excluded', !unpriced.claimed.includes('We load') && unpriced.not.includes('loading the skips'), unpriced.full)
  const notAsked = show(AssemblyWasteDemo, 'AssemblyWasteDemo', { ...waste, loadLabour: false }, [], true)
  t('waste: no loading, as before', !notAsked.claimed.includes('We load') && notAsked.not.includes('loading the skips (priced with the work that makes the waste) unless stated'), notAsked.full)

  const strip = { rooms: [{ id: 'k', name: 'Kitchen', kind: 'other', areaM2: 12, heightM: 2.4, items: { door: 1 }, dust: true, disconnectPlumber: false, disconnectElectrician: false }] }
  const dust = show(AssemblyStripOutDemo, 'AssemblyStripOutDemo', strip, ['dust|k'], true)
  t('strip-out: dust protection has no labour of its own, so it stays not included', !dust.claimed.includes('protected') && dust.not.includes('dust protection in Kitchen'), dust.full)

  const hack = { walls: [{ ...newHackWall('a', 'Front', 8), repointPct: 10 }] }
  const done = show(AssemblyRenderHackoffDemo, 'AssemblyRenderHackoffDemo', hack, ['protect|a', 'wash|a', 'repoint|a'], true)
  t('hack-off: materials unticked with the labour priced', done.claimed.includes('brushed down and washed (supply of the fungicide wash not included)') && done.claimed.includes('masked up') && done.claimed.includes('(supply of the sheeting and masking not included)'), done.full)
  t('hack-off: listed as supply only', ['(we put it up)', '(we apply it)', '(we do the repointing)'].every(x => done.not.includes(x)), done.not)
  const nobody = show(AssemblyRenderHackoffDemo, 'AssemblyRenderHackoffDemo', hack, ['protect|a', 'wash|a', 'repoint|a'])
  t('hack-off: with no labour nothing is claimed', !/masked up|washed|repointed/.test(nobody.claimed) && nobody.not.includes('repointing') && !nobody.not.includes('(we '), nobody.full)
}

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
