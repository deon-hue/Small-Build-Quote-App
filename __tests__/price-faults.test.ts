/**
 * Tests for the price faults fixed on 29 November 2026: each of these charged too little, or charged for work not wanted, in one particular situation.
 * (The kitchen, steel plate, AI special fitting, cavity reveal and raft screen cases are also in the batch2 and wall-steel tests.)
 *
 * Run with:   npx tsx __tests__/price-faults.test.ts
 */
import { calculateHeating, type HeatingInput } from '../lib/heating-units'
import { calculateUfh, type UfhInput } from '../lib/ufh-units'
import { calculateRaftFoundationGeometry } from '../lib/raft-foundation'
import { suggestWallRemovalLabour, suggestFlatRoofLabour, matchTrade } from '../lib/flat-roof-labour'
import { calculateKitchens, newKitchen, emptyAppliances, DEFAULT_KITCHEN_SITUATIONS } from '../lib/kitchen-fit-units'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

// kitchen: appliances and the sink on their own are fitting time
const kit = calculateKitchens({ kitchens: [{ ...newKitchen('k', 'Kitchen', 'empty'), appliances: { ...emptyAppliances(), fridge: 1, dishwasher: 1, washer: 1, oven: 1, hob: 1, hood: 1 }, sinkFit: true }], jobSituationId: 'empty', situations: DEFAULT_KITCHEN_SITUATIONS, rates: {} })
const fit = kit.labour.find(l => l.trade === 'carpenter')
t('kitchen: six appliances and a sink with no units are about 5.75 hours', !!fit && fit.hours >= 5.5 && fit.hours <= 6.5, kit.labour)
t('kitchen: nothing at all is still nothing', calculateKitchens({ kitchens: [newKitchen('k', 'Kitchen', 'empty')], jobSituationId: 'empty', situations: DEFAULT_KITCHEN_SITUATIONS, rates: {} }).labour.length === 0)

// boiler: core drill with a horizontal flue only, plume kit with a new flue only
const heat = (x: Partial<HeatingInput>) => calculateHeating({ source: 'combi', boilerKw: 28, fit: 'replace', flue: 'existing', coreDrill: true, plumeKit: true, controls: 'none', magneticFilter: false, flush: false, radiators: 0, removeOld: false, commission: false, condensatePump: false, gasPipeLm: 0, heatingPipeLm: 0, condensateLm: 0, ...x }).lines.map(l => l.id)
t('boiler: the existing flue has no core drill and no plume kit', !heat({}).includes('core') && !heat({}).includes('plume'), heat({}))
t('boiler: a vertical flue has the plume kit but no core drill', !heat({ flue: 'vertical' }).includes('core') && heat({ flue: 'vertical' }).includes('plume'))
t('boiler: a horizontal flue has both when ticked', heat({ flue: 'horizontal' }).includes('core') && heat({ flue: 'horizontal' }).includes('plume'))

// wall removal: no props, no time to put them up
const props = (weeks: number) => suggestWallRemovalLabour({ wallVolumeM3: 1, hoursPerM3: 8, structural: true, lengthM: 3, propWeeks: weeks, plasterM2: 0, floorM2: 0, boxInLm: 0, dustProtection: false }).find(s => s.key === 'wall-props')
t('wall removal: 0 weeks, no propping time', !props(0), props(0))
t('wall removal: half a week or more keeps it (3m = 4.5 hours)', props(0.5)?.hours === 4.5 && props(1)?.hours === 4.5, props(1))

// flat roof: an insulated roof at no thickness lays only the vapour control layer
const roof = (vclOnly: boolean) => suggestFlatRoofLabour({ buildUp: 'warm', covering: 'grp', joistSystem: 'sawn', insulated: true, vclOnly, netAreaM2: 20, membraneAreaM2: 22, joistCount: 10, ledgerLm: 0, wallPlateLm: 10, strutCount: 0, firringLm: 30, trimmerLm: 0, kerbLm: 0, fasciaLm: 0, drainage: new Proxy({}, { get: () => 0 }), openings: [], parapetLm: 0 } as never).find(s => s.key === 'roof-insulation')
t('warm roof 0mm: less time, and it says only the vapour control layer', !!roof(true) && roof(true)!.hours < roof(false)!.hours && roof(true)!.task === 'Lay the vapour control layer', [roof(true), roof(false)])
t('warm roof with insulation: as before', roof(false)!.task === 'Lay the vapour control layer and the insulation')

// raft: nothing to compact, no plate
const raft = (hardcoreMm: number) => calculateRaftFoundationGeometry({ lengthMm: 6000, widthMm: 4000, slabThicknessMm: 200, hardcoreMm, blindingMm: 50, digDepthMm: 400, overdigMm: 300, edgeBeam: null, underSlabInsulationMm: 0, meshLayers: 2 }).plateDays
t('raft: no hardcore, no plate hire', raft(0) === 0 && raft(150) > 0, [raft(0), raft(150)])

// water underfloor heating: no manifold, no actuators
const ufh = (manifoldsOverride: number | null) => calculateUfh({ zones: [{ id: 'z', name: 'Kitchen', areaM2: 20, floor: 'screed', spacingMm: 150, distanceM: 5 }], mixingGroup: true, manifoldsOverride, commission: true } as UfhInput).lines.map(l => l.id.split('|')[0])
t('ufh: 0 manifolds, no actuators', !ufh(0).includes('actuators') && !ufh(0).includes('manifold') && ufh(0).includes('pipe'), ufh(0))
t('ufh: with manifolds the actuators are priced', ufh(null).includes('actuators') && ufh(2).includes('actuators'))

// a trade named for tiles is found for tiling (a stray character had broken the pattern)
const trades = [{ id: 'a', name: 'Labourer' }, { id: 'b', name: 'Floor and wall tile fixer' }]
t('a "tile fixer" trade is matched for tiling', matchTrade('tiler', trades)?.id === 'b', matchTrade('tiler', trades))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
