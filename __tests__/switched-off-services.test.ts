/**
 * Tests for the quote words of the services, drainage and demolition calculators when cost lines are unticked in the breakdown: what is not priced is not promised, it is listed as not included, and with
 * nothing unticked the words are exactly as they were before (the BEFORE texts below were captured from the screens before this was added). Each screen is rendered with a saved state, as a quote reopens it.
 *
 * Run with:   npx tsx __tests__/switched-off-services.test.ts
 */
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CalcScope } from '../components/calc-state'
import AssemblyElectricsDemo from '../components/AssemblyElectricsDemo'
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
import AssemblyExternalDemoDemo from '../components/AssemblyExternalDemoDemo'
import AssemblyRenderHackoffDemo from '../components/AssemblyRenderHackoffDemo'
import { calculateElectrics, DEFAULT_SITUATIONS as ELEC_SITUATIONS } from '../lib/electrics-units'
import { calculatePlumbing, DEFAULT_SITUATIONS as PLUMB_SITUATIONS } from '../lib/plumbing-units'
import { calculateHeating } from '../lib/heating-units'
import { calculateUfh } from '../lib/ufh-units'
import { calculatePipework, DEFAULT_SITUATIONS as PIPE_SITUATIONS } from '../lib/pipework-units'
import { calculateDrain } from '../lib/drain-units'
import { calculateDrainItems } from '../lib/drain-items-units'
import { calculateSoakaway } from '../lib/soakaway-units'
import { calculateServices } from '../lib/services-units'
import { calculateWallRemoval } from '../lib/wall-removal-units'
import { calculateStripOut } from '../lib/strip-out-units'
import { calculateWaste } from '../lib/waste-units'
import { calculateExternalDemo } from '../lib/external-demo-units'
import { calculateRenderHackoff, DEFAULT_HACK_SITUATIONS } from '../lib/render-hackoff-units'

// ── the saved state each screen is opened with ──
interface Scenario { name: string; screen: unknown; ns: string | null; state: Record<string, unknown>; props?: Record<string, unknown> }

const eRoom = (id: string, name: string, points: Record<string, number>, fittings: unknown[] = [], extra: Record<string, unknown> = {}) => ({ id, name, typeId: 'other', points, situationId: null, mode: 'points', days: 1, dayRate: 260, fittings, ...extra })
const pRoom = (id: string, name: string, fittings: Record<string, number>, extra: Record<string, unknown> = {}) => ({ id, name, typeId: 'other', fittings, situationId: null, mode: 'fittings', days: 1, dayRate: 280, supply: 'client', specials: [], ...extra })

const electricsState = {
  rooms: [
    eRoom('k', 'Kitchen', { 'dbl-socket': 8, downlight: 6, ufh: 12 }, [{ id: 'f1', typeId: 'chandelier', name: '', count: 1, supply: 'us', fittingCost: 300 }, { id: 'f2', typeId: 'pendant-cluster', name: 'Breakfast bar pendants', count: 1, supply: 'client', fittingCost: 0 }]),
    eRoom('h', 'Hall', { smoke: 1 }),
    eRoom('g', 'Garage', {}, [{ id: 'f3', typeId: 'picture-light', name: '', count: 2, supply: 'client', fittingCost: 0 }], { mode: 'days', days: 2 }),
  ],
  wholeHouse: { certificate: 1, 'consumer-unit': 1, earthing: 0, circuit: 3, 'shower-circuit': 0, 'cooker-circuit': 0, outbuilding: 0 },
}

const pipeSummary = { lengthBySize: { '15': 12, '22': 4 }, totalLengthM: 16, fittings: [{ kind: 'elbow', sizeMm: 15, count: 4 }, { kind: 'tee', sizeMm: 22, count: 1 }], connectedRadiatorIds: ['r1', 'r2'], unconnectedRadiatorIds: [], totalLoadW: 3200, runCount: 2, warnings: [] }
const plumbingState = {
  rooms: [
    pRoom('b', 'Bathroom', { bath: 1, basin: 2, wc: 1, radiator: 2, 'floor-drain': 1 }, {
      supply: 'us', radiators: [{ id: 'r1', label: 'K2 600x900', watts: 1500 }, { id: 'r2', label: 'K2 600x1000', watts: 1700 }],
      placedItems: [{ id: 'p1', typeId: 'bath', name: 'Roca Gap bath', cost: 300 }],
      specials: [{ id: 's1', typeId: 'freestanding-bath', name: '', count: 1, supply: 'us', itemCost: 900 }, { id: 's2', typeId: 'boiling-tap', name: '', count: 1, supply: 'client', itemCost: 0 }],
    }),
    pRoom('c', 'Cloakroom', { basin: 1, wc: 1 }, { placedItems: [{ id: 'p2', typeId: 'wc', supply: 'us', name: 'Roca WC', cost: 150 }] }),
    pRoom('u', 'Utility', {}, { mode: 'days', days: 2 }),
  ],
  wholeHouse: { 'pressure-test': 1, 'stop-tap': 1, 'mains-supply': 0, manifold: 2, 'booster-pump': 0 },
  pipeSummary,
}

const heatingState = { fit: 'relocate', flue: 'horizontal', coreDrill: true, plumeKit: true, controls: 'smart', magneticFilter: true, flush: true, radiators: 6, removeOld: true, commission: true, condensatePump: true, gasPipeLm: 4, heatingPipeLm: 6, condensateLm: 3 }

const ufhState = { zones: [
  { id: 'z1', name: 'Kitchen', areaM2: 30, floor: 'screed', spacingMm: 150, distanceM: 5 },
  { id: 'z2', name: 'Lounge', areaM2: 20, floor: 'overlay', spacingMm: 200, distanceM: 8 },
] }

const pipeworkState = { runs: [
  { id: 'a', name: 'Hot to loft', type: 'hot', size: 22, material: 'copper', lengthM: 12, route: 'void', lagged: true },
  { id: 'g', name: '', type: 'gas', size: 22, material: 'copper', lengthM: 6, route: 'surface', lagged: false },
  { id: 'w', name: 'Basin waste', type: 'waste', size: 40, material: 'plastic', lengthM: 3, route: 'chased', lagged: false },
], valves: 3, boxingLm: 4, pressureTest: true }

const drainState = {
  runs: [
    { id: 'r1', name: 'Foul run', use: 'foul', size: 110, lengthM: 12, depthMm: 1400, dig: 'machine', surface: 'paving' },
    { id: 'r2', name: 'Rain run', use: 'surface', size: 160, lengthM: 6, depthMm: 600, dig: 'hand', surface: 'soft' },
  ],
  chambers: { 'ic-shallow': 2, 'ic-deep': 0, manhole: 1, 'rodding-eye': 0 }, connectExisting: 1, connectSewer: 1, cctv: true, importBackfill: true,
}

const item = (id: string, kind: string, ref: string, extra: Record<string, unknown> = {}) => ({ id, kind, ref, where: '', depthMm: 900, cover: 'light', qty: 1, dig: 'machine', ...extra })
const drainItemsState = { items: [
  item('a', 'ic', 'IC1', { where: 'rear garden', cover: 'medium' }),
  item('b', 'manhole', 'MH1', { depthMm: 1800 }),
  item('c', 'gully-trapped', 'TG1', { depthMm: 450, dig: 'hand' }),
  item('d', 'rodding-eye', 'RE1', { depthMm: 450 }),
  item('e', 'connect-existing', 'CE1'),
  item('f', 'connect-sewer', 'CS1'),
] }

const soakCrates = { roofAreaM2: 80, pavedAreaM2: 20, count: 1, kind: 'crates', channelLightLm: 5, channelHeavyLm: 3, gullies: 2, downpipeConnections: 2, waterButts: 1 }
const soakRings = { roofAreaM2: 80, count: 1, kind: 'rings' }
const soakStone = { roofAreaM2: 40, count: 2, kind: 'stone' }

const svc = (id: string, name: string, utility: string, work: string, extra: Record<string, unknown> = {}) => ({ id, name, utility, work, lengthM: work === 'cap-off' ? 0 : 10, dig: 'machine', surface: 'paving', box: true, chargeOverride: null, ...extra })
const servicesState = { items: [
  svc('w', 'New water', 'water', 'new'),
  svc('g', 'Old gas', 'gas', 'cap-off'),
  svc('e', 'Move electric', 'electric', 'divert', { dig: 'hand', surface: 'soft' }),
] }

const wallState = { kind: 'brick', lengthM: 3, heightM: 2.4, thicknessMm: 215, structural: true, propWeeks: 2, engineer: true, buildingControl: true, makeGoodPlaster: true, makeGoodFloor: true, boxInSteel: true, dustProtection: true, services: 2 }
const wallStud = { kind: 'stud', lengthM: 4, heightM: 2.4, thicknessMm: 100, structural: false }

const sRoom = (id: string, name: string, items: Record<string, number>, extra: Record<string, unknown> = {}) => ({ id, name, kind: 'other', areaM2: 12, heightM: 2.4, items, dust: true, disconnectPlumber: false, disconnectElectrician: false, ...extra })
const stripState = { rooms: [
  sRoom('k', 'Kitchen', { 'floor-tiles': 12, 'kitchen-units': 4, door: 1 }, { disconnectPlumber: true, disconnectElectrician: true }),
  sRoom('b', 'Bathroom', { bath: 1, wc: 1 }, { disconnectPlumber: true }),
], asbestosSurveys: 1 }

const wasteState = { items: [
  { id: '1', name: '', kind: 'general', volumeM3: 8 },
  { id: '2', name: '', kind: 'inert', volumeM3: 10 },
  { id: '3', name: '', kind: 'plasterboard', volumeM3: 2 },
], useGrab: true, hazardous: 1, roadSkips: 2, roadWeeks: 3 }

const ext = (id: string, type: string, extra: Record<string, unknown> = {}) => ({ id, name: '', type, outKind: 'garage-brick', hardKind: 'concrete', areaM2: 15, heightM: 2.4, thicknessMm: 100, lengthM: 10, breakBase: false, baseMm: 100, ...extra })
const extState = { items: [
  ext('g', 'outbuilding', { outKind: 'garage-prefab', breakBase: true }),
  ext('h', 'hard', { areaM2: 20 }),
  ext('w', 'wall', { heightM: 1.8, thicknessMm: 215, lengthM: 6 }),
  ext('f', 'fence'),
], machine: true }

const hwall = (id: string, name: string, extra: Record<string, unknown> = {}) => ({ id, name, lengthM: 8, heightM: 2.6, windows: 1, doors: 0, gableM2: 0, areaOverrideM2: null, kind: 'sand-cement', thicknessMm: 18, tool: 'machine', brushDown: true, repointPct: 10, situationId: null, ...extra })
const hackState = { walls: [hwall('a', 'Front wall'), hwall('b', 'Rear wall', { repointPct: 0 })], scaffold: true, asbestosTests: 2 }

const SCENARIOS: Scenario[] = [
  { name: 'electrics', screen: AssemblyElectricsDemo, ns: null, state: electricsState },
  { name: 'plumbing', screen: AssemblyPlumbingDemo, ns: 'AssemblyPlumbingDemo', state: plumbingState },
  { name: 'heating', screen: AssemblyHeatingDemo, ns: 'AssemblyHeatingDemo', state: heatingState },
  { name: 'heating-client', screen: AssemblyHeatingDemo, ns: 'AssemblyHeatingDemo', state: { ...heatingState, boilerSupply: 'client', flue: 'existing', fit: 'replace', controls: 'programmer', gasPipeLm: 0, heatingPipeLm: 0, condensateLm: 0 } },
  { name: 'heating-default', screen: AssemblyHeatingDemo, ns: 'AssemblyHeatingDemo', state: {} },
  { name: 'ufh', screen: AssemblyUfhDemo, ns: 'AssemblyUfhDemo', state: ufhState },
  { name: 'pipework', screen: AssemblyPipeworkDemo, ns: 'AssemblyPipeworkDemo', state: pipeworkState },
  { name: 'drain', screen: AssemblyDrainageDemo, ns: 'AssemblyDrainageDemo', state: drainState },
  { name: 'drain-plain', screen: AssemblyDrainageDemo, ns: 'AssemblyDrainageDemo', state: { runs: drainState.runs } },
  { name: 'drain-items', screen: AssemblyDrainItemsDemo, ns: 'AssemblyDrainItemsDemo', state: drainItemsState },
  { name: 'soak-crates', screen: AssemblySoakawayDemo, ns: 'AssemblySoakawayDemo', state: soakCrates },
  { name: 'soak-rings', screen: AssemblySoakawayDemo, ns: 'AssemblySoakawayDemo', state: soakRings },
  { name: 'soak-stone', screen: AssemblySoakawayDemo, ns: 'AssemblySoakawayDemo', state: soakStone },
  { name: 'services', screen: AssemblyServicesDemo, ns: 'AssemblyServicesDemo', state: servicesState },
  { name: 'wall', screen: AssemblyWallRemovalDemo, ns: 'AssemblyWallRemovalDemo', state: wallState },
  { name: 'wall-stud', screen: AssemblyWallRemovalDemo, ns: 'AssemblyWallRemovalDemo', state: wallStud },
  { name: 'strip', screen: AssemblyStripOutDemo, ns: 'AssemblyStripOutDemo', state: stripState },
  { name: 'waste', screen: AssemblyWasteDemo, ns: 'AssemblyWasteDemo', state: wasteState },
  { name: 'waste-skips', screen: AssemblyWasteDemo, ns: 'AssemblyWasteDemo', state: { ...wasteState, useGrab: false } },
  { name: 'external-all', screen: AssemblyExternalDemoDemo, ns: 'AssemblyExternalDemoDemo', state: extState },
  { name: 'external-grab', screen: AssemblyExternalDemoDemo, ns: 'AssemblyExternalDemoDemo', state: { ...extState, useGrab: true } },
  { name: 'outbuildings', screen: AssemblyExternalDemoDemo, ns: 'AssemblyOutbuildingsDemo', state: { items: [extState.items[0]] }, props: { scope: 'outbuildings' } },
  { name: 'external-works', screen: AssemblyExternalDemoDemo, ns: 'AssemblyExternalWorksDemo', state: { items: extState.items.slice(1) }, props: { scope: 'external' } },
  { name: 'hackoff', screen: AssemblyRenderHackoffDemo, ns: 'AssemblyRenderHackoffDemo', state: hackState },
  { name: 'hackoff-grab', screen: AssemblyRenderHackoffDemo, ns: 'AssemblyRenderHackoffDemo', state: { ...hackState, useGrab: true, scaffold: false } },
]

// ── the cost line ids each scenario produces, from the engines with the screens' own starting values ──
const DIG = ['excavator', 'excavator-fuel', 'excavator-delivery']
function idsOf(s: Scenario): string[] {
  const x: any = s.state
  const ids = (lines: { id: string }[]) => lines.map(l => l.id)
  const dug = (r: { excavatorDays: number; lines: { id: string }[] }) => [...(r.excavatorDays > 0 ? DIG : []), ...ids(r.lines)]
  switch (s.screen) {
    case AssemblyElectricsDemo: return ids(calculateElectrics({ jobSituationId: 'new-build', situations: ELEC_SITUATIONS, pointRates: {}, fittingRates: {}, wholeHouseRates: {}, ...x }).lines)
    case AssemblyPlumbingDemo: return ids(calculatePlumbing({ jobSituationId: 'new-build', situations: PLUMB_SITUATIONS, fittingRates: {}, specialRates: {}, wholeHouseRates: {}, pcRates: {}, rooms: x.rooms, wholeHouse: x.wholeHouse, pipes: { summary: x.pipeSummary, material: 'copper', allowancePct: 10, risePerRadiatorM: 0.5, extraM: 0, extraSizeMm: 22, radiatorPipeworkIn: 40, sundriesPct: 10, rates: {} } }).lines)
    case AssemblyHeatingDemo: return ids(calculateHeating({ source: 'combi', boilerKw: 28, fit: 'replace', flue: 'existing', coreDrill: false, plumeKit: false, controls: 'none', magneticFilter: true, flush: true, radiators: 8, removeOld: true, commission: true, condensatePump: false, gasPipeLm: 0, heatingPipeLm: 0, condensateLm: 0, ...x }).lines)
    case AssemblyUfhDemo: return ids(calculateUfh({ mixingGroup: true, manifoldsOverride: null, commission: true, ...x }).lines)
    case AssemblyPipeworkDemo: return ids(calculatePipework({ jobSituationId: 'new-build', situations: PIPE_SITUATIONS, ...x }).lines)
    case AssemblyDrainageDemo: return dug(calculateDrain({ chambers: {}, connectExisting: 0, connectSewer: 0, cctv: false, importBackfill: false, ...x }))
    case AssemblyDrainItemsDemo: return dug(calculateDrainItems({ diggerWithRuns: false, ...x }))
    case AssemblySoakawayDemo: return dug(calculateSoakaway({ roofAreaM2: 0, pavedAreaM2: 0, storageDepthMm: 20, storageOverrideM3: null, kind: 'crates', count: 0, channelLightLm: 0, channelHeavyLm: 0, gullies: 0, downpipeConnections: 0, waterButts: 0, ...x }))
    case AssemblyServicesDemo: return dug(calculateServices(x))
    case AssemblyWallRemovalDemo: return ids(calculateWallRemoval({ propWeeks: 1, engineer: true, buildingControl: true, makeGoodPlaster: true, makeGoodFloor: true, boxInSteel: true, dustProtection: true, services: 0, ...x }).lines)
    case AssemblyStripOutDemo: return ids(calculateStripOut(x).lines)
    case AssemblyWasteDemo: return ids(calculateWaste(x).lines)
    case AssemblyExternalDemoDemo: return dug(calculateExternalDemo({ machine: true, useGrab: false, ...x }))
    case AssemblyRenderHackoffDemo: return ids(calculateRenderHackoff({ jobSituationId: 'ground', situations: DEFAULT_HACK_SITUATIONS, rates: {}, scaffold: false, useGrab: false, asbestosTests: 0, ...x }).lines)
    default: throw new Error(s.name)
  }
}

// ── the words each screen wrote BEFORE this change, nothing unticked ──
// Batch 2 changed five of them on purpose, because the saved state itself was one of the faults (see __tests__/batch2-services.test.ts): electrics and plumbing (a fitting we supply, allowances, client items),
// heating-client (a core drill and plume kit left priced against the existing flue, a condensate pipe of 0m), heating-default (0m of condensate pipe) and soak-rings (geotextile that is not priced).
const BEFORE: Record<string, { short: string; full: string }> = {
  "electrics": {
    short: "Electrical installation: 3 rooms, 16 points; 4 special fittings installed; consumer unit (new or upgraded, with RCBOs), 3 × new circuit (radial or ring, from the consumer unit), with testing and certificate.",
    full: [
      "Supply and install the electrical work to each room below, to BS 7671 (the IET Wiring Regulations), with every point complete with its cable, back box and accessory, connected and tested.",
      "Kitchen: 8 double sockets, 6 downlighters, 12 m² of electric underfloor heating. Install 1 chandelier (supplied by us, a provisional sum), 1 Breakfast bar pendants (client-supplied).",
      "Hall: 1 smoke detector.",
      "Garage: electrical work by an electrician for 2 days. Install 2 picture lights (client-supplied).",
      "Whole house: consumer unit (new or upgraded, with RCBOs), 3 × new circuit (radial or ring, from the consumer unit).",
      "On completion the installation is tested and the electrical certificate issued, with Part P notification.",
      "Not included: light fittings, appliances and their supply other than those stated above as supplied by us, making good decorations and plaster after chasing, or any work to the supply cable or meter by the network operator."
    ].join('\n'),
  },
  "plumbing": {
    short: "Plumbing installation: 3 rooms, 9 fittings; 2 special fittings installed; heating pipework to 2 radiators (15mm and 22mm copper); new stop tap and isolation valves, 2 × plumbing manifold with isolation valves, pressure tested.",
    full: [
      "Supply and install the plumbing to each room below: hot, cold and waste pipework to each fitting, with the fittings connected, tested and left working.",
      "Bathroom: 1 bath (Roca Gap bath) (supplied and fitted); 2 wash basins, 1 WC, 2 radiators (supplied as an allowance and fitted); 1 floor drain / gully. Install 1 freestanding bath (supplied by us, a provisional sum), 1 boiling water tap (client-supplied).",
      "Cloakroom: 1 WC (Roca WC) (supplied and fitted); 1 wash basin (client-supplied).",
      "Utility: plumbing work by a plumber for 2 days.",
      "Heating pipework: supply and install copper heating pipe, flow and return, sized for the heat each section carries: 28 m of 15mm and 9 m of 22mm, with its elbows and tees, connecting 2 radiators or towel rails (about 3.2 kW in all), clipped and tested.",
      "Whole house: new stop tap and isolation valves, 2 × plumbing manifold with isolation valves.",
      "On completion the pipework is pressure tested and commissioned.",
      "Not included: sanitaryware, taps and radiators where the client supplies them, the boiler, hot water cylinder or heat pump and their gas, flue and electrical connections (priced separately), tiling, making good plaster and decoration after pipe runs, or any drainage outside the building."
    ].join('\n'),
  },
  "heating": {
    short: "Install a 28kW combi gas boiler in a new position, with a smart thermostat, system cleaned and commissioned.",
    full: [
      "Drain down the system and remove the old boiler, taking it away from site.",
      "Supply and fit a 28kW combi gas boiler in its new position, connected to the gas, water and heating pipework.",
      "Run 4m of gas pipework and 6m of flow and return pipework to the boiler.",
      "Fit a horizontal flue through the external wall, core drilling the wall and making good, with a plume management kit.",
      "Run the condensate pipe (3m) to a suitable drain, with a condensate pump.",
      "Fit a magnetic system filter.",
      "Clean the heating system with a chemical cleaner and add inhibitor.",
      "Fit a smart thermostat and connect it.",
      "Commission the boiler, issue the benchmark certificate and notify Building Control. The work is carried out by a Gas Safe registered engineer.",
      "Not included: the electrical connection to the boiler, the radiators and towel rails (priced with the plumbing), a new hot water cylinder or heat pump, or making good plaster and decoration."
    ].join('\n'),
  },
  "heating-client": {
    short: "Replace the boiler with a 28kW combi gas boiler (supplied by the client), system cleaned and commissioned.",
    full: [
      "Drain down the system and remove the old boiler, taking it away from site.",
      "Fit the client-supplied 28kW combi gas boiler in place of the old one, connected to the gas, water and heating pipework.",
      "Connect the boiler to the existing flue.",
      "Core drill the external wall and make good.",
      "Fit a plume management kit.",
      "Fit a condensate pump.",
      "Fit a magnetic system filter.",
      "Clean the heating system with a chemical cleaner and add inhibitor.",
      "Fit a programmable room thermostat.",
      "Commission the boiler, issue the benchmark certificate and notify Building Control. The work is carried out by a Gas Safe registered engineer.",
      "Not included: a new condensate pipe run, the electrical connection to the boiler, the radiators and towel rails (priced with the plumbing), a new hot water cylinder or heat pump, or making good plaster and decoration."
    ].join('\n'),
  },
  "heating-default": {
    short: "Replace the boiler with a 28kW combi gas boiler, system cleaned and commissioned.",
    full: [
      "Drain down the system and remove the old boiler, taking it away from site.",
      "Supply and fit a 28kW combi gas boiler in place of the old one, connected to the gas, water and heating pipework.",
      "Connect the boiler to the existing flue.",
      "Fit a magnetic system filter.",
      "Clean the heating system with a chemical cleaner and add inhibitor.",
      "Commission the boiler, issue the benchmark certificate and notify Building Control. The work is carried out by a Gas Safe registered engineer.",
      "Not included: a new condensate pipe run, the electrical connection to the boiler, the radiators and towel rails (priced with the plumbing), a new hot water cylinder or heat pump, or making good plaster and decoration."
    ].join('\n'),
  },
  "ufh": {
    short: "Warm water underfloor heating, 50m² in 2 zones, with 1 manifold and thermostat control, tested and commissioned.",
    full: [
      "Supply and install warm water underfloor heating to each zone below: 16mm pipe laid in loops at the stated centres, connected back to the manifold.",
      "Kitchen: 30.0m², pipe laid clipped to insulation in the screed at 150mm centres (3 loops), with its own room thermostat.",
      "Lounge: 20.0m², pipe laid in low-profile overlay panels at 200mm centres (2 loops), with its own room thermostat.",
      "Fit 1 manifold with flow meters, valves and actuators, and a wiring centre for the thermostats, with a mixing group (blending valve and pump) so the floor runs at a lower temperature than the boiler, and connect it to the heating flow and return.",
      "Pressure test the pipework before it is covered, balance the loops and bring the floor up to temperature gradually.",
      "Not included: the floor insulation and screed over the pipes (priced separately), the heat source, the floor covering, or the electrical supply to the wiring centre and pump."
    ].join('\n'),
  },
  "pipework": {
    short: "Pipework: 21m in 3 runs, 3 isolation valves, pressure tested.",
    full: [
      "Supply and install the pipework below, complete with fittings and clips, to the lengths stated.",
      "Hot to loft: 12m of 22mm copper hot water, run in the floor or ceiling void, lagged.",
      "Gas: 6m of 22mm copper gas, clipped on the surface.",
      "Basin waste: 3m of 40mm plastic waste, chased into the wall.",
      "Fit 3 isolation valves.",
      "Box in 4m of the pipework.",
      "Pressure test the pipework before it is covered.",
      "Gas pipework is installed, tested and signed off by a Gas Safe registered engineer.",
      "Not included: the fittings these runs serve (priced room by room), the boiler or cylinder, making good plaster and decoration after chasing, or drainage outside the building."
    ].join('\n'),
  },
  "drain": {
    short: "Underground drainage: 18m of drain in 2 runs, 2 shallow inspection chambers, 1 manhole, with a CCTV survey.",
    full: [
      "Excavate, supply and lay the underground drainage below to the lengths and depths stated, on a granular bed and surround, to the falls the designer sets, backfilled and compacted.",
      "Foul run: 12m of 110mm foul water drain, about 1.4m deep, dug by machine, surface reinstated in block paving or slabs.",
      "Rain run: 6m of 160mm surface water drain, about 0.6m deep, dug by hand, surface reinstated in soft ground.",
      "Build in 2 shallow inspection chambers, 1 manhole.",
      "Make 1 connection to the existing drain.",
      "1 connection to the public sewer (a provisional sum: the water company's approval and charges are separate).",
      "All the excavated soil is taken away and the trench is backfilled with imported granular material.",
      "A CCTV survey of the new drain is carried out and the report supplied.",
      "Not included: drainage inside the building or above ground (priced with the plumbing), soakaways and rainwater gullies (priced separately), the water company's fees and approvals, or diverting any services found in the trench."
    ].join('\n'),
  },
  "drain-plain": {
    short: "Underground drainage: 18m of drain in 2 runs.",
    full: [
      "Excavate, supply and lay the underground drainage below to the lengths and depths stated, on a granular bed and surround, to the falls the designer sets, backfilled and compacted.",
      "Foul run: 12m of 110mm foul water drain, about 1.4m deep, dug by machine, surface reinstated in block paving or slabs.",
      "Rain run: 6m of 160mm surface water drain, about 0.6m deep, dug by hand, surface reinstated in soft ground.",
      "Surplus soil is taken away; the rest is used to backfill the trench.",
      "Not included: inspection chambers, manholes, gullies and connections (priced separately), drainage inside the building or above ground (priced with the plumbing), soakaways and rainwater gullies (priced separately), the water company's fees and approvals, or diverting any services found in the trench."
    ].join('\n'),
  },
  "drain-items": {
    short: "Drainage chambers, gullies and connections: 1 inspection chamber, 1 manhole, 1 trapped gully, 1 rodding eye, 1 connection to the existing drain, 1 connection to the public sewer.",
    full: [
      "Excavate for, supply and build in the drainage chambers, manholes, gullies and connections below, each on its own bed, surrounded and backfilled, with covers to suit where they sit.",
      "IC1 (rear garden): an inspection chamber, about 0.9m deep, with a medium-duty (B125) cover, pit dug by machine.",
      "MH1: a manhole, about 1.8m deep, with a light-duty cover, pit dug by machine.",
      "TG1: a trapped gully, about 0.5m deep, pit dug by hand.",
      "RE1: a rodding eye, about 0.5m deep.",
      "CE1: a connection to the existing drain.",
      "CS1: a connection to the public sewer (a provisional sum: the water company's approval and charges are separate).",
      "Surplus soil is taken away; the rest is used to backfill round each one.",
      "Not included: the drain pipework between them (priced with Underground Drainage by run), soakaways and channel drains (priced separately), trench support for the deeper pits, the water company's fees and approvals, or diverting any services found in the ground."
    ].join('\n'),
  },
  "soak-crates": {
    short: "Rainwater drainage: 1 soakaway holding 1.9m³, 8m of channel drain, 2 gullies, 2 downpipe connections, 1 water butt.",
    full: [
      "Excavate and build 1 soakaway from soakaway crates, holding 1.9m³ in all for 80m² of roof and 20m² of paving, wrapped in geotextile, with a silt chamber at each inlet, backfilled and the surplus soil taken away.",
      "Lay 5m of light-duty channel drain on a concrete bed and haunching, with end caps and outlets.",
      "Lay 3m of heavy-duty channel drain on a concrete bed and haunching, with end caps and outlets.",
      "Fit 2 yard or rainwater gullies with gratings.",
      "Connect 2 downpipes to the drain.",
      "Supply and fit 1 water butt with diverter kits.",
      "Not included: the drain pipes between the downpipes and the soakaway (priced as drainage runs), the infiltration test and the designer's calculations, or the roof gutters and downpipes."
    ].join('\n'),
  },
  "soak-rings": {
    short: "Rainwater drainage: 1 soakaway holding 1.6m³.",
    full: [
      "Excavate and build 1 soakaway from perforated concrete rings, holding 1.6m³ in all for 80m² of roof, with a stone surround, with a silt chamber at each inlet, backfilled and the surplus soil taken away.",
      "Not included: the drain pipes between the downpipes and the soakaway (priced as drainage runs), the infiltration test and the designer's calculations, or the roof gutters and downpipes."
    ].join('\n'),
  },
  "soak-stone": {
    short: "Rainwater drainage: 2 soakaways holding 0.8m³.",
    full: [
      "Excavate and build 2 soakaways from a stone-filled pit, holding 0.8m³ in all for 40m² of roof, wrapped in geotextile, with a silt chamber at each inlet, backfilled and the surplus soil taken away.",
      "Not included: the drain pipes between the downpipes and the soakaway (priced as drainage runs), the infiltration test and the designer's calculations, or the roof gutters and downpipes."
    ].join('\n'),
  },
  "services": {
    short: "Services connections: water, gas, electricity, 20m of trench.",
    full: [
      "Services work, as set out below. The utility company (or its approved contractor) carries out the work on its own network and its own side of the meter, and its charge is included as a provisional sum.",
      "New water (water): new connection, 10m of trench dug by machine, 25mm MDPE blue water pipe laid on a sand bed with warning tape, backfilled, and the surface reinstated in block paving or slabs; the meter box or chamber supplied and set.",
      "Old gas (gas): cap off the existing supply.",
      "Move electric (electricity): diversion of the existing supply, 10m of trench dug by hand, 100mm cable duct laid on a sand bed with warning tape, backfilled, and the surface reinstated in soft ground; the meter box or chamber supplied and set.",
      "Not included: the utility companies' own charges beyond the provisional sums, their waiting times, the electrical and gas work on the building side of the meter, or making good inside the building."
    ].join('\n'),
  },
  "wall": {
    short: "Knock through 3.0m of solid brick wall and fit a steel beam, rubble cleared and made good.",
    full: [
      "Protect the floors and doorways with dust sheets and seal off the work area.",
      "Move or cap off 2 services found in the wall (a provisional sum for each).",
      "Support the structure above with needles and acrow props for 2 weeks, to the engineer's design.",
      "Carefully take out 3.0m of the solid brick wall (2.4m high, 215mm thick) and clear the rubble to 1 skip.",
      "Supply and install a steel beam (about 178 × 102 UB 19, to the engineer's final design) on padstones, and box in the steel with fire board and skim.",
      "The structural engineer's design and calculations are included.",
      "Building Control are notified and inspect the work (a provisional sum).",
      "Make good the plaster to the ends of the opening, the ceiling line and the new reveals, ready for decoration.",
      "Patch the floor where the wall stood.",
      "Not included: decoration, new floor finishes beyond the patch, moving radiators or services beyond those listed, or any asbestos found."
    ].join('\n'),
  },
  "wall-stud": {
    short: "Remove 4.0m of stud partition, rubble cleared and made good.",
    full: [
      "Protect the floors and doorways with dust sheets and seal off the work area.",
      "Carefully take out 4.0m of the stud partition (2.4m high, 100mm thick) and clear the rubble to 1 skip.",
      "Make good the plaster to the ends of the opening, the ceiling line and the new reveals, ready for decoration.",
      "Patch the floor where the wall stood.",
      "Not included: decoration, new floor finishes beyond the patch, moving radiators or services beyond those listed, or any asbestos found."
    ].join('\n'),
  },
  "strip": {
    short: "Strip out kitchen, bathroom, with the waste cleared to 1 skip.",
    full: [
      "Strip out the rooms below, taking out what is listed and loading the waste to skips.",
      "Kitchen: take out 12m² of floor tiles, 1 internal door and lining, 4lm of kitchen units. A plumber disconnects and caps off the water and waste and an electrician disconnects and makes safe first. Floors and doorways protected.",
      "Bathroom: take out 1 bath, 1 wc and cistern. A plumber disconnects and caps off the water and waste first. Floors and doorways protected.",
      "1 asbestos survey of the areas to be stripped before the work starts.",
      "The waste is cleared to 1 skip and taken away by a licensed carrier.",
      "Not included: rebuilding or making good after the strip-out (priced under the trades that follow), asbestos removal if any is found, or taking out structural walls (priced as wall removal)."
    ].join('\n'),
  },
  "waste": {
    short: "Waste disposal: 4 skips, 2 grab lorry loads, 1 hazardous item removed by a licensed contractor.",
    full: [
      "Supply 4 skips and 2 grab lorry loads, and take the waste away to a licensed site, kept separate by kind: mixed building waste, 8.0m³; rubble, brick, concrete and tiles, 10.0m³; plasterboard, 2.0m³.",
      "1 item of hazardous waste are removed and disposed of by a licensed contractor (a provisional sum for each).",
      "Highway permits are obtained for the skips on the road.",
      "A licensed waste carrier is used and the waste transfer notes are kept.",
      "Not included: loading the skips (priced with the work that makes the waste) unless stated, or the cost of removing any asbestos found beyond the provisional sums."
    ].join('\n'),
  },
  "waste-skips": {
    short: "Waste disposal: 8 skips, 1 hazardous item removed by a licensed contractor.",
    full: [
      "Supply 8 skips, and take the waste away to a licensed site, kept separate by kind: mixed building waste, 8.0m³; rubble, brick, concrete and tiles, 10.0m³; plasterboard, 2.0m³.",
      "1 item of hazardous waste are removed and disposed of by a licensed contractor (a provisional sum for each).",
      "Highway permits are obtained for the skips on the road.",
      "A licensed waste carrier is used and the waste transfer notes are kept.",
      "Not included: loading the skips (priced with the work that makes the waste) unless stated, or the cost of removing any asbestos found beyond the provisional sums."
    ].join('\n'),
  },
  "external-all": {
    short: "Demolish and clear: a prefab concrete garage, 15m²; 20m² of concrete; 6m of garden wall; 10m of fencing.",
    full: [
      "Demolish and clear the items below, taking the waste away from site.",
      "Take down a prefab concrete garage, 15m² and break out its concrete base. The asbestos cement roof is removed first by a licensed contractor (a provisional sum).",
      "Take down 20m² of concrete.",
      "Take down 6m of garden wall.",
      "Take down 10m of fencing.",
      "Concrete and bases are broken out with a mini excavator and breaker.",
      "The waste is cleared to 8 skips, kept separate, and taken away by a licensed carrier.",
      "Not included: disconnecting electric or water to the buildings unless stated, new walls, fences or surfaces, or any hazardous material beyond the provisional sums."
    ].join('\n'),
  },
  "external-grab": {
    short: "Demolish and clear: a prefab concrete garage, 15m²; 20m² of concrete; 6m of garden wall; 10m of fencing.",
    full: [
      "Demolish and clear the items below, taking the waste away from site.",
      "Take down a prefab concrete garage, 15m² and break out its concrete base. The asbestos cement roof is removed first by a licensed contractor (a provisional sum).",
      "Take down 20m² of concrete.",
      "Take down 6m of garden wall.",
      "Take down 10m of fencing.",
      "Concrete and bases are broken out with a mini excavator and breaker.",
      "The waste is cleared to 1 skip and 3 grab lorry loads, kept separate, and taken away by a licensed carrier.",
      "Not included: disconnecting electric or water to the buildings unless stated, new walls, fences or surfaces, or any hazardous material beyond the provisional sums."
    ].join('\n'),
  },
  "outbuildings": {
    short: "Demolish and clear: a prefab concrete garage, 15m².",
    full: [
      "Demolish and clear the items below, taking the waste away from site.",
      "Take down a prefab concrete garage, 15m² and break out its concrete base. The asbestos cement roof is removed first by a licensed contractor (a provisional sum).",
      "Concrete and bases are broken out with a mini excavator and breaker.",
      "The waste is cleared to 5 skips, kept separate, and taken away by a licensed carrier.",
      "Not included: disconnecting electric or water to the buildings unless stated, new walls, fences or surfaces, or any hazardous material beyond the provisional sums."
    ].join('\n'),
  },
  "external-works": {
    short: "Demolish and clear: 20m² of concrete; 6m of garden wall; 10m of fencing.",
    full: [
      "Demolish and clear the items below, taking the waste away from site.",
      "Take down 20m² of concrete.",
      "Take down 6m of garden wall.",
      "Take down 10m of fencing.",
      "Concrete and bases are broken out with a mini excavator and breaker.",
      "The waste is cleared to 4 skips, kept separate, and taken away by a licensed carrier.",
      "Not included: disconnecting electric or water to the buildings unless stated, new walls, fences or surfaces, or any hazardous material beyond the provisional sums."
    ].join('\n'),
  },
  "hackoff": {
    short: "Hack off the existing render: Front wall and Rear wall, 40.6m².",
    full: [
      "Hack off the existing render from the outside walls below and take the rubble away from site.",
      "Front wall: hack off the sand and cement render, 20.3m², the bare masonry brushed down and washed and 10% of the brickwork repointed.",
      "Rear wall: hack off the sand and cement render, 20.3m² and the bare masonry brushed down and washed.",
      "Windows, doors and the ground are masked up and sheeted to keep the dust and stones off them while we work.",
      "2 samples of the old coating are tested for asbestos before it is hacked off.",
      "The rubble is cleared to 1 skip and taken away by a licensed carrier.",
      "Scaffold is included for the work.",
      "Not included: new render or painting, repairs to the brickwork or damp-proof course behind (unless stated), taking off any insulation boards, or any asbestos removal."
    ].join('\n'),
  },
  "hackoff-grab": {
    short: "Hack off the existing render: Front wall and Rear wall, 40.6m².",
    full: [
      "Hack off the existing render from the outside walls below and take the rubble away from site.",
      "Front wall: hack off the sand and cement render, 20.3m², the bare masonry brushed down and washed and 10% of the brickwork repointed.",
      "Rear wall: hack off the sand and cement render, 20.3m² and the bare masonry brushed down and washed.",
      "Windows, doors and the ground are masked up and sheeted to keep the dust and stones off them while we work.",
      "2 samples of the old coating are tested for asbestos before it is hacked off.",
      "The rubble is cleared to 1 grab lorry load and taken away by a licensed carrier.",
      "Not included: scaffold (priced separately), new render or painting, repairs to the brickwork or damp-proof course behind (unless stated), taking off any insulation boards, or any asbestos removal."
    ].join('\n'),
  },
}

// ── rendering a screen with a saved state, and reading the quote line and the full text ──
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const quiet = console.error
const TRADES = ['Labourer', 'Carpenter', 'Plasterer', 'Bricklayer'].map((name, i) => ({ id: 't' + i, user_id: 'u', name, day_rate: 200, half_day_rate_override: null, markup_pct: 0, active: true, display_order: i }))
function render(s0: Scenario, off: string[] = [], extra: Record<string, unknown> = {}, labour = false): { short: string; full: string } {
  const s: Scenario = labour ? { ...s0, props: { ...s0.props, labourTrades: TRADES } } : s0
  const C = s.screen as any
  const state = { ...s.state, ...extra }
  const element = s.ns === null
    ? React.createElement(C, { initialState: { ...state, disabledLayerIds: off }, ...s.props })
    : React.createElement(CalcScope as any, { assemblyId: 'x', initial: { id: 'x', values: { [s.ns]: { ...state, disabledLayerIds: { __set: off } } } }, children: () => React.createElement(C, { ...s.props }) })
  console.error = () => {}   // React's own notes about the drawings are not what is tested
  let html = ''
  try { html = renderToStaticMarkup(element) } finally { console.error = quiet }
  const areas = [...html.matchAll(/<textarea[^>]*>([\s\S]*?)<\/textarea>/g)].map(m => decode(m[1]))
  return { short: areas[0] ?? '', full: areas[1] ?? '' }
}

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const by = (name: string) => SCENARIOS.find(s => s.name === name)!
const notIncluded = (full: string) => full.split('\n').find(l => l.startsWith('Not included')) ?? ''
/** the text without its "Not included" sentence: what is claimed */
const claimed = (full: string) => full.split('\n').filter(l => !l.startsWith('Not included')).join('\n')

// ── 1. nothing unticked: word for word as before ──
for (const s of SCENARIOS) {
  const r = render(s)
  t(`${s.name}: nothing unticked, quote line as before`, r.short === BEFORE[s.name].short, r.short)
  t(`${s.name}: nothing unticked, full text as before`, r.full === BEFORE[s.name].full, r.full)
  const stale = render(s, ['a-line-that-is-not-there', 'misc-1'])
  t(`${s.name}: an id with no line behind it changes nothing`, stale.short === r.short && stale.full === r.full)
}

// ── 2. every cost line, unticked on its own, is said in "Not included" ──
// lines the words never mention: the digger's fuel and delivery, trench support, the services spoil, and the per-radiator part of a clean that is still priced
const UNMENTIONED: Record<string, RegExp> = {
  drain: /^(excavator-(fuel|delivery)|support)$/, 'drain-plain': /^(excavator-(fuel|delivery)|support)$/, 'drain-items': /^excavator-(fuel|delivery)$/,
  'soak-crates': /^excavator-(fuel|delivery)$/, 'soak-rings': /^excavator-(fuel|delivery)$/, 'soak-stone': /^excavator-(fuel|delivery)$/,
  services: /^(excavator-(fuel|delivery)|spoil)$/, heating: /^flush-rad$/, 'heating-client': /^flush-rad$/, 'heating-default': /^flush-rad$/,
  'external-all': /^excavator-(fuel|delivery)$/, 'external-grab': /^excavator-(fuel|delivery)$/, outbuildings: /^excavator-(fuel|delivery)$/, 'external-works': /^excavator-(fuel|delivery)$/,
}
for (const s of SCENARIOS) {
  const base = render(s)
  for (const id of idsOf(s)) {
    const r = render(s, [id])
    if (UNMENTIONED[s.name]?.test(id)) t(`${s.name}: ${id} is not mentioned, so nothing changes`, r.short === base.short && r.full === base.full)
    else t(`${s.name}: ${id} unticked is listed as not included`, notIncluded(r.full) !== notIncluded(base.full) && notIncluded(r.full).length > 0, r.full)
  }
  const all = render(s, idsOf(s))
  t(`${s.name}: everything unticked still writes something, with no broken punctuation`, all.short.length > 0 && !/,\s*[,.]|:\s*\.|\s{2,}|undefined|NaN|\(\)/.test(all.short + '\n' + all.full), all.short + '\n' + all.full)
}

// ── 3. the claims themselves ──
// labour = the screen is opened with trades, so the suggested labour is priced (an unticked material is then still fitted); without it nothing prices the fitting unless the calculator has its own fitting line
interface Case { s: string; off: string[]; shortNot?: RegExp; short?: RegExp; not?: RegExp; has?: RegExp; excluded?: RegExp; extra?: Record<string, unknown>; labour?: boolean }
const C = (s: string, off: string[], c: Omit<Case, 's' | 'off'>): Case => ({ s, off, ...c })
const CASES: Case[] = [
  // electrics
  C('electrics', ['wh|certificate'], { shortNot: /certificate/, not: /tested|certificate|Part P/, excluded: /testing, the electrical certificate and Part P notification/ }),
  C('electrics', ['pt|k|dbl-socket'], { short: /8 points/, not: /double socket/, excluded: /8 double sockets in Kitchen/ }),
  C('electrics', ['days|g'], { not: /by an electrician for/, has: /Garage: Install 2 picture lights/, excluded: /electrician's 2 days in Garage/ }),
  C('electrics', ['fit|k|f1'], { short: /3 special fittings/, not: /Install 1 chandelier/, has: /Supply only, not fitted: 1 chandelier/, excluded: /fitting 1 chandelier/ }),
  C('electrics', ['wh|consumer-unit'], { shortNot: /consumer unit \(/, excluded: /consumer unit/ }),
  C('electrics', ['pt|h|smoke'], { short: /2 rooms/, not: /Hall/, excluded: /smoke detector in Hall/ }),
  // plumbing
  C('plumbing', ['wh|pressure-test'], { shortNot: /tested/, not: /tested|commissioned/, excluded: /pressure test and commissioning/ }),
  C('plumbing', ['fit|b|wc'], { short: /8 fittings/, not: /1 WC, 1 floor/, has: /Supply only, not fitted: 1 WC/, excluded: /fitting 1 WC in Bathroom/ }),
  C('plumbing', ['pci|b|p1'], { not: /Roca Gap bath/, has: /1 bath \(fitted only\)/, excluded: /supply of Roca Gap bath/ }),
  C('plumbing', ['fit|b|basin', 'pc|b|basin'], { not: /wash basins/, excluded: /the supply and fitting of 2 wash basins in Bathroom/ }),
  C('plumbing', ['days|u'], { short: /2 rooms/, not: /Utility/, excluded: /plumber's 2 days in Utility/ }),
  C('plumbing', ['spec|b|s2'], { short: /1 special fitting /, not: /boiling water tap/, excluded: /boiling water tap/ }),
  C('plumbing', ['pipe|15', 'pipe|22', 'pipelab|15', 'pipelab|22'], { shortNot: /pipework/, not: /Heating pipework/, excluded: /the heating pipework/ }),
  C('plumbing', ['pipe|15', 'pipe|22'], { short: /pipe supply not included/, not: /supply and install copper/, has: /Heating pipework: install copper/ }),
  C('plumbing', ['pipelab|15', 'pipelab|22'], { short: /supply only/, not: /supply and install copper|clipped/, has: /Heating pipework: supply copper/ }),
  C('plumbing', ['pipe|22'], { has: /9 m of 22mm \(pipe supply not included\)/, excluded: /supply of the 22mm/ }),
  C('plumbing', ['pipefit|elbow|15|0', 'pipefit|tee|22|0'], { has: /with its elbows and tees fitted \(their supply not included\)/, excluded: /the supply of the elbows and tees for the heating pipe \(we fit them\)/ }),
  C('plumbing', ['pipefit|elbow|15|0', 'pipefit|tee|22|0', 'pipejoints'], { not: /elbows and tees/, excluded: /elbows and tees.*making the joints/ }),
  C('plumbing', ['wh|stop-tap'], { shortNot: /stop tap/, not: /stop tap/, excluded: /stop tap/ }),
  // heating
  C('heating', ['remove'], { not: /remove the old boiler|in place of the old one/, excluded: /taking out and disposing of the old boiler/ }),
  C('heating-default', ['remove'], { shortNot: /Replace/, short: /^Install a 28kW/, not: /remove/, has: /where the old one is/ }),
  C('heating', ['commission'], { shortNot: /commissioned/, not: /Commission|benchmark/, excluded: /commissioning, the benchmark certificate/ }),
  C('heating', ['boiler'], { short: /^Fit a .*supply of the boiler not included/, not: /Supply and fit/, excluded: /the supply of the boiler \(we fit it\)/ }),
  C('heating', ['fit'], { short: /^Supply a .*fitting not included/, not: /Supply and fit|connected to the gas/ }),
  C('heating', ['flue'], { has: /Fit a horizontal flue .*\(supply of the flue kit not included\)/, excluded: /the supply of the flue kit \(we fit it\)/ }),
  C('heating', ['flue', 'fit'], { not: /horizontal flue/, has: /Core drill the external wall/, excluded: /the flue kit/ }),
  C('heating', ['flush', 'flush-rad'], { shortNot: /cleaned/, not: /Clean the heating system/, excluded: /cleaning the heating system/ }),
  C('heating', ['controls'], { short: /smart thermostat \(supply of the thermostat not included\)/, has: /Fit a smart thermostat and connect it \(supply of the thermostat not included\)/, excluded: /the supply of the smart thermostat \(we fit it\)/ }),
  C('heating', ['controls', 'fit'], { shortNot: /smart/, not: /thermostat/, excluded: /a smart thermostat/ }),
  C('heating', ['condensate', 'cond-pump'], { has: /with a condensate pump \(supply of the condensate pipe and condensate pump not included\)/, excluded: /the supply of the condensate pipe \(we fit it\), the supply of a condensate pump/ }),
  C('heating', ['condensate', 'cond-pump', 'fit'], { not: /condensate/, excluded: /the condensate pipe run, a condensate pump/ }),
  C('heating', ['gas-pipe', 'heating-pipe'], { has: /to the boiler \(supply of the gas pipe and flow and return pipe not included\)/, excluded: /the supply of the gas pipe \(we fit it\)/ }),
  C('heating', ['gas-pipe', 'heating-pipe', 'fit'], { not: /to the boiler\./, excluded: /gas pipework/ }),
  // underfloor heating
  C('ufh', ['commission'], { shortNot: /tested/, not: /Pressure test/, excluded: /pressure testing/ }),
  C('ufh', ['mixing'], { has: /\(supply of the mixing group not included\)/, excluded: /the supply of the mixing group.*\(we fit it\)/ }),
  C('ufh', ['mixing', 'manifold-fit'], { not: /mixing group/, excluded: /mixing group/ }),
  C('ufh', ['wiring'], { has: /\(supply of the wiring centre not included\)/, excluded: /the supply of the wiring centre \(we fit it\)/ }),
  C('ufh', ['wiring', 'manifold-fit'], { not: /wiring centre/, excluded: /the wiring centre/ }),
  C('ufh', ['manifold|0'], { short: /1 manifold \(supply not included\)/, has: /Fit 1 manifold .*\(supply of the manifold not included\)/, excluded: /the supply of the manifold \(we fit it\)/ }),
  C('ufh', ['manifold|0', 'manifold-fit'], { shortNot: /manifold/, not: /Fit 1 manifold/, excluded: /the manifold, .*fitting and connecting the manifold/ }),
  C('ufh', ['manifold-fit'], { not: /Fit 1 manifold|and connect it/, has: /^Supply 1 manifold/m }),
  C('ufh', ['stat|z1', 'stat|z2'], { shortNot: /thermostat/, excluded: /room thermostat in Kitchen/ }),
  C('ufh', ['pipe|z1', 'pipe|z2'], { short: /pipe supply not included/, not: /Supply and install/, has: /^Install warm water/m }),
  C('ufh', ['fit|z1', 'fit|z2'], { short: /laying not included/, not: /pipe laid |Supply and install/ }),
  C('ufh', ['pipe|z1', 'fit|z1'], { short: /20m² in 1 zone/, not: /Kitchen: .*pipe laid/ }),
  C('ufh', ['fix|z2|overlay'], { has: /\(supply of the pre-routed overlay panels with diffusion plates not included\)/, excluded: /the supply of the pre-routed overlay panels.*\(we fit them\)/ }),
  C('ufh', ['fix|z2|overlay', 'fit|z2'], { not: /overlay panels/, excluded: /overlay panels/ }),
  // pipework
  C('pipework', ['ptest'], { shortNot: /tested/, not: /tested|Pressure test/, excluded: /pressure test/ }),
  C('pipework', ['valves', 'boxing'], { shortNot: /valve/, not: /isolation valve|Box in/, excluded: /isolation valves, boxing/ }),
  C('pipework', ['run|g'], { short: /15m in 2 runs/, not: /Gas/, excluded: /gas pipe/ }),
  C('pipework', ['lag|a'], { not: /lagged/, excluded: /lagging to Hot to loft/ }),
  C('pipework', ['run|a', 'lag|a', 'run|g', 'run|w'], { shortNot: /run/, not: /Supply and install/ }),
  // drain runs
  C('drain', ['cctv'], { shortNot: /CCTV/, not: /CCTV/, excluded: /CCTV survey/ }),
  C('drain', ['excavator'], { not: /by machine/, excluded: /machine excavation/ }),
  C('drain', ['excavator'], { extra: { runs: [{ id: 'r1', name: 'Foul run', use: 'foul', size: 110, lengthM: 12, depthMm: 900, dig: 'machine', surface: 'soft' }] }, not: /Excavate/, has: /^Supply and lay/m }),
  C('drain', ['pipe|r1', 'pipe|r2'], { labour: true, short: /pipe supply not included/, not: /supply and lay/, has: /^Excavate and lay/m }),
  C('drain', ['pipe|r1', 'pipe|r2'], { short: /pipe not included/, not: /supply and lay|Excavate and lay/, excluded: /the drain pipe for Foul run/ }),
  C('drain', ['gravel|r1', 'gravel|r2'], { not: /granular bed/, excluded: /granular bed/ }),
  C('drain', ['spoil', 'backfill'], { not: /taken away|imported/, excluded: /taking the excavated soil away, imported granular backfill/ }),
  C('drain', ['connect-sewer', 'connect-existing'], { not: /connection/, excluded: /public sewer/ }),
  C('drain', ['chamber|ic-shallow', 'chamber|manhole'], { labour: true, short: /supply not included/, has: /Build in 2 shallow inspection chambers, 1 manhole \(supply not included\)/, excluded: /^(?!.*priced separately\), drainage inside).*the supply of 2 shallow/ }),
  C('drain', ['chamber|ic-shallow', 'chamber|manhole'], { short: /manhole \(not included\)/, not: /Build in/, excluded: /2 shallow inspection chambers, 1 manhole/ }),
  C('drain-plain', ['spoil'], { not: /taken away/, has: /excavated soil is used to backfill the trench/ }),
  // chambers, gullies and connections
  C('drain-items', ['connect|f'], { shortNot: /sewer/, not: /sewer/, excluded: /connection to the public sewer \(CS1\)/ }),
  C('drain-items', ['cover|a'], { not: /B125/, has: /with a light-duty cover, pit/, excluded: /medium-duty \(B125\) cover for IC1/ }),
  C('drain-items', ['unit|a'], { labour: true, short: /inspection chamber \(supply not included\)/, not: /IC1.*cover/, excluded: /supply of the inspection chamber IC1 \(we fit it\)/ }),
  C('drain-items', ['unit|a'], { short: /inspection chamber \(not included\)/, not: /IC1.*cover/, excluded: /the inspection chamber IC1 and building it in/ }),
  C('drain-items', ['spoil'], { not: /taken away/, excluded: /surplus soil/ }),
  C('drain-items', ['unit|a', 'unit|b', 'unit|c', 'unit|d'], { labour: true, not: /supply and build|with covers/, has: /^Excavate for and build in/ }),
  C('drain-items', ['unit|a', 'unit|b', 'unit|c', 'unit|d'], { not: /build in the|with covers/, has: /^Excavate for the drainage/ }),
  C('drain-items', ['gravel|a', 'conc|b', 'conc|c'], { not: /own bed/, excluded: /bed and surround for IC1/ }),
  // soakaway
  C('soak-crates', ['excavator'], { not: /Excavate/, excluded: /digging the soakaway/ }),
  C('soak-crates', ['wrap', 'silt', 'spoil'], { not: /geotextile|silt chamber|taken away/, excluded: /geotextile wrap, silt chambers/ }),
  C('soak-crates', ['water-butts'], { labour: true, short: /water butt \(supply not included\)/, not: /Supply and fit/, has: /Fit 1 water butt \(supply of the butt/ }),
  C('soak-crates', ['water-butts'], { short: /water butt \(not included\)/, not: /water butt/, excluded: /the water butts/ }),
  C('soak-crates', ['gullies'], { not: /with gratings/, excluded: /gullies and their gratings/ }),
  C('soak-crates', ['haunch-light', 'channel-outlet'], { not: /light-duty channel drain on a concrete|end caps/, excluded: /concrete bed and haunching to the light-duty/ }),
  C('soak-rings', ['stone'], { not: /stone surround/, excluded: /stone surround/ }),
  // services
  C('services', ['charge|w', 'charge|g', 'charge|e'], { shortNot: /gas/, not: /provisional sum|cap off|: new connection|: diversion of/, has: /charges are not included/ }),
  C('services', ['tape|w', 'sand|w', 'reinstate|w', 'tape|e', 'sand|e', 'reinstate|e'], { not: /warning tape|sand bed|reinstated/, excluded: /warning tape/ }),
  C('services', ['box|w', 'box|e'], { not: /supplied and set/, excluded: /meter box/ }),
  // wall removal
  C('wall', ['skip'], { shortNot: /rubble/, not: /skip|rubble/, excluded: /skip hire/ }),
  C('wall', ['plaster', 'floor'], { shortNot: /made good/, not: /Make good|Patch the floor|beyond the patch/, excluded: /patching the floor/ }),
  C('wall', ['plaster'], { short: /made good/, not: /Make good the plaster/ }),
  C('wall', ['props'], { not: /acrow props/, excluded: /needles and props/ }),
  C('wall', ['beam'], { labour: true, short: /supply of the beam not included/, not: /Supply and install/, excluded: /the supply of the steel beam \(we fit it\)/ }),
  C('wall', ['beam'], { short: /steel beam not included/, not: /Install a steel beam/, excluded: /the steel beam and fitting it/ }),
  C('wall', ['engineer', 'building-control'], { not: /calculations are included|Building Control/, excluded: /Building Control/ }),
  C('wall', ['dust', 'services', 'encase', 'padstones'], { not: /dust sheets|cap off|box in|padstones/, excluded: /padstones/ }),
  // strip-out
  C('strip', ['skips'], { shortNot: /skip/, not: /skip/, excluded: /skips and taking the waste away/ }),
  C('strip', ['asbestos'], { not: /asbestos survey/, excluded: /an asbestos survey/ }),
  C('strip', ['dust|k', 'dust|b'], { not: /protected/, excluded: /dust protection in Kitchen/ }),
  C('strip', ['plumber|k', 'plumber|b', 'electrician|k'], { not: /plumber disconnects|electrician disconnects/, excluded: /a plumber to disconnect/ }),
  // waste
  C('waste', ['hazardous'], { shortNot: /hazardous/, not: /hazardous/, excluded: /hazardous waste/ }),
  C('waste', ['permits'], { not: /permits/, excluded: /permits/ }),
  C('waste', ['grab|inert'], { shortNot: /grab/, not: /grab|rubble/, excluded: /rubble/ }),
  C('waste', ['skip|general', 'skip|plasterboard', 'grab|inert', 'hazardous', 'permits'], { short: /nothing is included/, not: /Supply|licensed/ }),
  // outbuildings and external works
  C('external-all', ['asbestos|g'], { not: /asbestos/, excluded: /asbestos cement roof/ }),
  C('external-all', ['skips-general', 'skips-inert'], { short: /^Demolish: /, not: /clear|skip|taking the waste/ }),
  C('external-grab', ['grab-inert'], { not: /grab/, has: /cleared to 1 skip,/ }),
  C('external-all', ['excavator', 'breaker'], { not: /mini excavator|breaker/, excluded: /mini excavator and operator; the breaker/ }),
  C('outbuildings', ['skips-general', 'skips-inert'], { short: /^Demolish: /, not: /skip/ }),
  C('external-works', ['breaker'], { not: /breaker/, excluded: /breaker attachment/ }),
  // render hack-off
  C('hackoff', ['skips'], { not: /skip|take the rubble away/, excluded: /taking the rubble away/ }),
  C('hackoff', ['asbestos'], { not: /asbestos/, excluded: /testing the old coating/ }),
  C('hackoff', ['scaffold|a', 'scaffold|b'], { not: /Scaffold is included/, excluded: /^(?!.*priced separately).*scaffold/ }),
  C('hackoff', ['protect|a', 'protect|b'], { not: /masked up/, excluded: /dust sheeting and masking,/ }),
  C('hackoff', ['wash|a', 'wash|b'], { not: /washed/, excluded: /fungicide wash/ }),
  C('hackoff-grab', ['grab'], { not: /grab lorry|take the rubble away/ }),
]
for (const c of CASES) {
  const r = render(by(c.s), c.off, c.extra, c.labour)
  const label = `${c.s} off ${c.off.join(' ')}${c.labour ? ' (labour priced)' : ''}`
  if (c.short) t(`${label}: quote line says ${c.short}`, c.short.test(r.short), r.short)
  if (c.shortNot) t(`${label}: quote line drops ${c.shortNot}`, !c.shortNot.test(r.short), r.short)
  if (c.not) t(`${label}: no longer claims ${c.not}`, !c.not.test(claimed(r.full)), r.full)
  if (c.has) t(`${label}: says ${c.has}`, c.has.test(r.full), r.full)
  if (c.excluded) t(`${label}: not included lists ${c.excluded}`, c.excluded.test(notIncluded(r.full)), notIncluded(r.full))
}

// ── 4. wording typed over by hand is kept whatever is unticked ──
for (const s of SCENARIOS.filter(x => x.ns !== null)) {
  const mine = { descriptionOverride: 'My own line', detailOverride: 'My own words' }
  const r = render(s, idsOf(s), mine)
  t(`${s.name}: hand-written words are kept`, r.short === 'My own line' && r.full === 'My own words', r)
}

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
