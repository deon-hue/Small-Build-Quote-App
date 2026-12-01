// A heating plant priced itemised: the heat source (so far a gas combi boiler, or none for radiator work on its own), its flue, the installer's fitting and commissioning, controls, a magnetic filter, flushing
// the system, the pipework that moves with a boiler (gas, flow and return, condensate), taking the old boiler away, and RADIATOR WORK (new, replaced on the same pipes, moved or taken off; radiators and heated
// towel rails). Each part is its own priced line, all editable. A new radiator in a room being plumbed can instead be counted in the Plumbing Installation calculator: never both. Counts and prices only: the boiler size and the heat loss are the heating engineer's to confirm, and the work must be done and commissioned by a Gas Safe registered
// engineer. Self-contained (no cross-file runtime imports), so it can be hand-tested with plain Node; the screen costs the lines it returns through the shared costLayer with each layer's fixedQty set from the
// quantity. All rates are samples to be checked against real prices.

export type HeatSource = 'combi' | 'none'
export const HEAT_SOURCE_LABEL: Record<HeatSource, string> = { combi: 'Gas combi boiler', none: 'No new boiler (radiators and controls only)' }

export type RadKind = 'radiator' | 'towel-rail'
export type RadJob = 'new' | 'swap' | 'move' | 'remove'
export const RAD_KIND_LABEL: Record<RadKind, string> = { radiator: 'Radiator', 'towel-rail': 'Heated towel rail' }
export const RAD_JOB_LABEL: Record<RadJob, string> = { new: 'New one, with new pipework', swap: 'Replace an old one (same pipes)', move: 'Move one to a new position', remove: 'Take one off, not replaced' }
/** the plumber's all-in charge for each, £ (a sample): a new one includes its pipework and valves; a swap takes the old one away; every job includes refilling and bleeding */
export const RAD_FIT_RATE: Record<RadKind, Record<RadJob, number>> = {
  radiator: { new: 85, swap: 60, move: 110, remove: 45 },
  'towel-rail': { new: 90, swap: 65, move: 115, remove: 45 },
}
/** our price for the radiator itself, £ (a sample, the same as the Plumbing Installation calculator's) */
export const RAD_PRICE: Record<RadKind, number> = { radiator: 95, 'towel-rail': 120 }
export const RAD_VALVES = 25   // a new thermostatic valve and lockshield, with a swap or a move
export const RAD_ALTER = 40    // altering the pipes for a replacement of a different size
export const CONTROLS_FIT = 75 // fitting a thermostat when there is no boiler being fitted
export const FILTER_FIT = 60   // fitting a magnetic filter when there is no boiler being fitted

export interface RadiatorWork {
  id: string
  kind: RadKind
  job: RadJob
  qty: number
  room: string
  /** who buys the new one (a new one or a swap) */
  supply: 'us' | 'client'
  /** new valves (a swap or a move; a new one's fitting price has them) */
  valves: boolean
  /** a swap to a different size: the pipes are altered to suit */
  alterPipes: boolean
  /** our price for one, in place of the sample */
  price?: number | null
}
export const newRadiatorWork = (id: string, job: RadJob = 'swap', kind: RadKind = 'radiator'): RadiatorWork => ({ id, kind, job, qty: 1, room: '', supply: 'us', valves: job === 'swap', alterPipes: false })

/** Combi boiler sizes: the unit's price (sample, supplied) by output. */
export const BOILER_SIZES: { kw: number; label: string; price: number; suits: string }[] = [
  { kw: 24, label: '24kW combi', price: 850, suits: 'one bathroom, up to about 8 radiators' },
  { kw: 28, label: '28kW combi', price: 950, suits: 'one or two bathrooms, up to about 12 radiators' },
  { kw: 30, label: '30kW combi', price: 1050, suits: 'two bathrooms, up to about 15 radiators' },
  { kw: 35, label: '35kW combi', price: 1200, suits: 'larger homes with one shower running at a time' },
]

export type FitMode = 'replace' | 'relocate'
export const FIT_LABEL: Record<FitMode, string> = {
  replace: 'Replace the existing boiler where it is',
  relocate: 'New position (pipework, flue and gas run to be moved)',
}
/** the installer's fitting charge, £ (a Gas Safe engineer, all in: connecting, testing, filling), by job */
export const FIT_RATE: Record<FitMode, number> = { replace: 650, relocate: 950 }

export type FlueKind = 'horizontal' | 'vertical' | 'existing'
export const FLUE_LABEL: Record<FlueKind, string> = {
  horizontal: 'Horizontal flue through an external wall',
  vertical: 'Vertical flue through the roof',
  existing: 'Existing flue reused',
}
export const FLUE_KIT: Record<FlueKind, number> = { horizontal: 85, vertical: 210, existing: 0 }
export const PLUME_KIT = 120
export const CORE_DRILL = 95

export type ControlsKind = 'none' | 'programmer' | 'smart'
export const CONTROLS_LABEL: Record<ControlsKind, string> = { none: 'None (existing controls reused)', programmer: 'Programmable room thermostat', smart: 'Smart thermostat' }
export const CONTROLS_PRICE: Record<ControlsKind, number> = { none: 0, programmer: 70, smart: 190 }

export const FILTER_PRICE = 85            // magnetic system filter
export const FLUSH_ITEM = 120             // chemical clean and inhibitor, per system
export const FLUSH_PER_RADIATOR = 10
export const REMOVE_OLD = 120             // taking the old boiler away and disposing of it
export const COMMISSION_FEE = 85          // commissioning, benchmark certificate and Building Regulations notification
export const CONDENSATE_PUMP = 110
export const PIPE_PER_LM = { gas: 14, heating: 9, condensate: 6 }

export interface HeatingInput {
  source: HeatSource
  boilerKw: number
  fit: FitMode
  flue: FlueKind
  /** a new hole through the wall: core drilling and making good */
  coreDrill: boolean
  plumeKit: boolean
  controls: ControlsKind
  magneticFilter: boolean
  flush: boolean
  /** radiators on the system, for the flush (set from the plumbing rooms by hand) */
  radiators: number
  removeOld: boolean
  commission: boolean
  condensatePump: boolean
  /** pipework moved or added with the boiler, lm */
  gasPipeLm: number
  heatingPipeLm: number
  condensateLm: number
  /** who buys the boiler: 'us' (the default) prices it, 'client' leaves it out and prices only the fitting */
  boilerSupply?: 'us' | 'client'
  /** the boiler chosen from the product list: its name and our cost replace the sample price for the size */
  boilerProduct?: { name: string; cost: number }
  /** radiators and heated towel rails to add, replace, move or take off */
  radiatorWork?: RadiatorWork[]
}

export interface HeatingLine { id: string; name: string; category: 'subcontractors' | 'materials'; unit: string; unitCost: number; qty: number }

export interface HeatingResult { lines: HeatingLine[]; warnings: string[]; boilerLabel: string }

const money = (n: number) => +n.toFixed(2)

export function calculateHeating(i: HeatingInput, rates: Record<string, number> = {}): HeatingResult {
  const boilerWork = i.source !== 'none'
  const size = BOILER_SIZES.find(b => b.kw === i.boilerKw)
  if (boilerWork && !size) throw new Error('Choose the boiler size.')
  const work = i.radiatorWork ?? []
  for (const w of work) {
    if (!(w.qty >= 0)) throw new Error('The number of radiators cannot be negative.')
    if (w.price != null && !(w.price >= 0)) throw new Error('The price of a radiator cannot be negative.')
  }
  for (const [k, v] of Object.entries({ radiators: i.radiators, gasPipeLm: i.gasPipeLm, heatingPipeLm: i.heatingPipeLm, condensateLm: i.condensateLm })) {
    if (!(v >= 0)) throw new Error(`The ${k === 'radiators' ? 'number of radiators' : 'pipework length'} cannot be negative.`)
  }
  const rate = (id: string, base: number) => rates[id] ?? base
  const L: HeatingLine[] = []
  const add = (id: string, name: string, category: HeatingLine['category'], unit: string, base: number, qty: number) => { if (qty > 0) L.push({ id, name, category, unit, unitCost: money(rate(id, base)), qty }) }
  const warnings: string[] = boilerWork ? ['The work must be done, tested and commissioned by a Gas Safe registered engineer. The boiler size comes from a heat loss calculation: the engineer confirms it.'] : []

  /** the radiators: the fitting, the radiator if we buy it, new valves and altering the pipes, a line each */
  const radiators = () => {
    for (const w of work) {
      const what = RAD_KIND_LABEL[w.kind].toLowerCase()
      const where = w.room.trim() ? `, ${w.room.trim()}` : ''
      const does: Record<RadJob, string> = {
        new: `Fit a new ${what} with its pipework and valves`,
        swap: `Replace a ${what} on the existing pipes: old one off and taken away, new one hung, refilled and bled`,
        move: `Move a ${what}: pipework altered, rehung, refilled and bled`,
        remove: `Take off a ${what}, cap the pipes and take it away`,
      }
      add(`radfit|${w.id}`, `${does[w.job]}${where}`, 'subcontractors', 'nr', RAD_FIT_RATE[w.kind][w.job], w.qty)
      if ((w.job === 'new' || w.job === 'swap') && w.supply === 'us') add(`rad|${w.id}`, `${RAD_KIND_LABEL[w.kind]} (supplied)${where}`, 'materials', 'nr', w.price ?? RAD_PRICE[w.kind], w.qty)
      if ((w.job === 'swap' || w.job === 'move') && w.valves) add(`radval|${w.id}`, `New thermostatic valve and lockshield${where}`, 'materials', 'set', RAD_VALVES, w.qty)
      if (w.job === 'swap' && w.alterPipes) add(`radalt|${w.id}`, `Alter the pipes to suit a different size ${what}${where}`, 'subcontractors', 'nr', RAD_ALTER, w.qty)
    }
    const done = work.filter(w => w.qty > 0)
    if (done.length === 0) return
    warnings.push('Count each radiator once: do not also price these in a Plumbing Installation (by room) line, on the Take-off plumbing plan or in Strip-Out by Room.')
    if (done.some(w => w.job === 'new')) warnings.push("A new radiator adds to the boiler's load: check the boiler and the pipe sizes, and size each radiator for its room.")
    if (done.some(w => w.job === 'swap' && !w.alterPipes)) warnings.push('A replacement of a different width or type usually needs the pipes altering: tick it where it does.')
    if (done.some(w => w.job === 'move')) warnings.push('The moving price allows for a short run of new pipe (about 2m): price a longer move with a Pipework Runs line as well.')
    if (done.some(w => (w.job === 'new' || w.job === 'swap') && w.supply === 'client')) warnings.push('Radiators the client supplies are to be on site before the plumber comes: check the sizes and the connections.')
  }
  const cleaning = () => {
    if (!i.flush) return
    add('flush', 'Chemical clean of the system and inhibitor', 'materials', 'item', FLUSH_ITEM, 1)
    add('flush-rad', 'Chemical clean: for each radiator', 'subcontractors', 'nr', FLUSH_PER_RADIATOR, i.radiators)
  }

  // radiators and controls on their own: no boiler, flue, boiler pipework or commissioning, and the thermostat and filter get their own fitting lines
  if (!boilerWork) {
    radiators()
    if (i.controls !== 'none') {
      add('controls', `${CONTROLS_LABEL[i.controls]} (supplied)`, 'materials', 'nr', CONTROLS_PRICE[i.controls], 1)
      add('controls-fit', 'Fit the thermostat and connect it', 'subcontractors', 'item', CONTROLS_FIT, 1)
    }
    if (i.magneticFilter) {
      add('filter', 'Magnetic system filter', 'materials', 'nr', FILTER_PRICE, 1)
      add('filter-fit', 'Fit the magnetic filter', 'subcontractors', 'item', FILTER_FIT, 1)
    }
    cleaning()
    if (L.length === 0) warnings.push('Nothing is priced yet: add the radiator work under Radiators and towel rails.')
    warnings.push('No boiler work, electrical connection, new cylinder or heat pump is in this price.')
    return { lines: L, warnings, boilerLabel: '' }
  }
  if (!size) throw new Error('Choose the boiler size.')

  if ((i.boilerSupply ?? 'us') === 'us') {
    if (i.boilerProduct && i.boilerProduct.cost > 0) add('boiler', `${i.boilerProduct.name} (supplied)`, 'materials', 'nr', i.boilerProduct.cost, 1)
    else add('boiler', `${size.label} gas boiler (supplied)`, 'materials', 'nr', size.price, 1)
  }
  add('fit', `Fit the boiler: ${i.fit === 'replace' ? 'replace the existing boiler' : 'new position'} (Gas Safe engineer, connect, test, fill)`, 'subcontractors', 'item', FIT_RATE[i.fit], 1)
  if (i.flue !== 'existing') add('flue', `${FLUE_LABEL[i.flue]}: flue kit`, 'materials', 'nr', FLUE_KIT[i.flue], 1)
  // (each is priced only with the kind of flue whose tick box is shown: a tick left behind by another choice charged for work not wanted)
  if (i.coreDrill && i.flue === 'horizontal') add('core', 'Core drill the wall and make good', 'subcontractors', 'item', CORE_DRILL, 1)
  if (i.plumeKit && i.flue !== 'existing') add('plume', 'Plume management kit', 'materials', 'nr', PLUME_KIT, 1)
  if (i.controls !== 'none') add('controls', `${CONTROLS_LABEL[i.controls]} (supplied)`, 'materials', 'nr', CONTROLS_PRICE[i.controls], 1)
  if (i.magneticFilter) add('filter', 'Magnetic system filter', 'materials', 'nr', FILTER_PRICE, 1)
  cleaning()
  if (i.condensatePump) add('cond-pump', 'Condensate pump', 'materials', 'nr', CONDENSATE_PUMP, 1)
  add('gas-pipe', 'Gas pipework moved or added', 'materials', 'lm', PIPE_PER_LM.gas, i.gasPipeLm)
  add('heating-pipe', 'Flow and return pipework moved or added', 'materials', 'lm', PIPE_PER_LM.heating, i.heatingPipeLm)
  add('condensate', 'Condensate pipe run', 'materials', 'lm', PIPE_PER_LM.condensate, i.condensateLm)
  if (i.removeOld) add('remove', 'Remove and dispose of the old boiler', 'subcontractors', 'item', REMOVE_OLD, 1)
  if (i.commission) add('commission', 'Commissioning, benchmark certificate and Building Regulations notification', 'subcontractors', 'item', COMMISSION_FEE, 1)
  else warnings.push('No commissioning and benchmark certificate is included: a new boiler needs one, and Building Control must be notified by a Gas Safe engineer.')
  if (i.fit === 'relocate' && i.gasPipeLm === 0) warnings.push('A boiler in a new position usually needs gas pipework: add the length under Pipework.')
  if (i.fit === 'relocate' && i.flue === 'existing') warnings.push('A boiler in a new position needs its own flue: choose horizontal or vertical.')
  if (i.flue === 'horizontal' && !i.coreDrill && i.fit === 'relocate') warnings.push('A new horizontal flue needs a hole through the wall: tick core drilling.')
  radiators()
  warnings.push(work.some(w => w.qty > 0)
    ? 'The electrical connection (a fused spur), any radiators and towel rails not listed here and any new cylinder or heat pump are not in this price.'
    : 'The electrical connection (a fused spur), radiators and towel rails (add them under Radiators and towel rails) and any new cylinder or heat pump are not in this price.')
  return { lines: L, warnings, boilerLabel: i.boilerProduct?.name.trim() || size.label }
}

export function heatingSubtotal(lines: HeatingLine[]): number {
  return money(lines.reduce((s, l) => s + l.qty * l.unitCost, 0))
}
