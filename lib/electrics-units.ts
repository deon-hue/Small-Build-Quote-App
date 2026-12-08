// Electrical installation priced room by room. An electrician normally charges a price per point (a socket, a light, a switch...), all in: cable, back
// box, accessory and fitting off. This works out each room's points, a "situation" uplift (refurbishment, occupied house, hard to reach...), special
// fittings (a chandelier, breakfast bar pendants...) as an extra install charge on top of the point, whole-house items (consumer unit, testing and
// certificate, extra circuits), and an optional "by the day" price for a room where per-point doesn't fit. Counts and prices only: the circuit design,
// cable sizes and the certificate are the electrician's. Self-contained (no cross-file runtime imports), so it can be hand-tested with plain Node;
// the screen costs the lines it returns through the shared costLayer with each layer's fixedQty set from the quantity.

export type PointGroup = 'sockets' | 'switches' | 'lighting' | 'kitchen' | 'heating' | 'appliances' | 'safety' | 'data'

export interface PointType {
  id: string
  name: string
  plural: string
  unit: 'nr' | 'm²'
  /** the all-in price per point or per m², £ — sample rates, editable in the calculator */
  rate: number
  group: PointGroup
  /** what it covers, shown to the estimator only (never in the quote's words) */
  hint?: string
  /** no longer offered for a new room: it is kept so a quote that already has it is unchanged */
  retired?: boolean
}

export const GROUP_LABEL: Record<PointGroup, string> = {
  sockets: 'Sockets', switches: 'Switches', lighting: 'Lighting', kitchen: 'Kitchen appliances', heating: 'Heating & hot water', appliances: 'Fans & other', safety: 'Alarms', data: 'TV & data',
}

export const POINT_TYPES: PointType[] = [
  { id: 'dbl-socket', name: 'Double socket', plural: 'double sockets', unit: 'nr', rate: 65, group: 'sockets' },
  { id: 'sgl-socket', name: 'Single socket', plural: 'single sockets', unit: 'nr', rate: 45, group: 'sockets' },
  { id: 'usb-socket', name: 'USB socket', plural: 'USB sockets', unit: 'nr', rate: 70, group: 'sockets' },
  { id: 'fused-spur', name: 'Fused spur', plural: 'fused spurs', unit: 'nr', rate: 65, group: 'sockets' },
  { id: 'outside-socket', name: 'Outside socket (weatherproof)', plural: 'outside sockets', unit: 'nr', rate: 85, group: 'sockets' },
  { id: '1g-switch', name: '1-gang light switch', plural: '1-gang light switches', unit: 'nr', rate: 50, group: 'switches' },
  { id: '2g-switch', name: '2-gang light switch', plural: '2-gang light switches', unit: 'nr', rate: 50, group: 'switches' },
  { id: '2way-switch', name: '2-way switch', plural: '2-way switches', unit: 'nr', rate: 55, group: 'switches' },
  { id: 'dimmer', name: 'Dimmer switch', plural: 'dimmer switches', unit: 'nr', rate: 60, group: 'switches' },
  { id: 'pull-cord', name: 'Switch / pull cord', plural: 'switches / pull cords', unit: 'nr', rate: 50, group: 'switches' },
  { id: 'sensor-switch', name: 'Sensor switch (PIR)', plural: 'sensor switches (PIR)', unit: 'nr', rate: 65, group: 'switches' },
  { id: 'downlight', name: 'Downlighter', plural: 'downlighters', unit: 'nr', rate: 70, group: 'lighting' },
  { id: 'pendant', name: 'Pendant light', plural: 'pendant lights', unit: 'nr', rate: 55, group: 'lighting' },
  { id: 'wall-light', name: 'Wall light', plural: 'wall lights', unit: 'nr', rate: 55, group: 'lighting' },
  { id: 'under-cab', name: 'Under-cabinet light strip', plural: 'under-cabinet light strips', unit: 'nr', rate: 55, group: 'lighting' },
  { id: 'led-batten', name: 'LED batten / ceiling fitting', plural: 'LED battens / ceiling fittings', unit: 'nr', rate: 65, group: 'lighting' },
  { id: 'outside-light', name: 'Outside / security light', plural: 'outside / security lights', unit: 'nr', rate: 75, group: 'lighting' },
  { id: 'cooker-switch', name: 'Cooker switch (45A)', plural: 'cooker switches (45A)', unit: 'nr', rate: 85, group: 'kitchen' },
  { id: 'oven-single', name: 'Single oven connection', plural: 'single oven connections', unit: 'nr', rate: 75, group: 'kitchen' },
  { id: 'oven-double', name: 'Double oven connection', plural: 'double oven connections', unit: 'nr', rate: 90, group: 'kitchen' },
  { id: 'hob-electric', name: 'Electric / induction hob connection', plural: 'electric / induction hob connections', unit: 'nr', rate: 90, group: 'kitchen' },
  { id: 'range-cooker', name: 'Range cooker connection', plural: 'range cooker connections', unit: 'nr', rate: 110, group: 'kitchen' },
  { id: 'hob-gas', name: 'Gas hob ignition supply', plural: 'gas hob ignition supplies', unit: 'nr', rate: 65, group: 'kitchen', hint: 'the electric spark only, not the gas' },
  { id: 'appliance', name: 'Appliance connection (switch above, socket below)', plural: 'appliance connections (switch above, socket below)', unit: 'nr', rate: 90, group: 'kitchen', hint: 'dishwasher, washing machine, dryer, fridge' },
  { id: 'grid-switch', name: 'Grid switch panel', plural: 'grid switch panels', unit: 'nr', rate: 120, group: 'kitchen', hint: 'one panel of switches for the appliances' },
  { id: 'appliance-other', name: 'Other appliance connection', plural: 'other appliance connections', unit: 'nr', rate: 65, group: 'kitchen', hint: 'microwave, boiling water tap, wine cooler, waste disposal' },
  { id: 'boiler-wiring', name: 'Boiler and heating controls connection', plural: 'boiler and heating controls connections', unit: 'nr', rate: 180, group: 'heating' },
  { id: 'immersion', name: 'Immersion heater connection', plural: 'immersion heater connections', unit: 'nr', rate: 110, group: 'heating' },
  { id: 'shower-elec', name: 'Electric shower connection', plural: 'electric shower connections', unit: 'nr', rate: 120, group: 'heating' },
  { id: 'ufh-controls', name: 'Water underfloor heating controls connection', plural: 'water underfloor heating controls connections', unit: 'nr', rate: 120, group: 'heating' },
  { id: 'extractor', name: 'Extractor fan / hood connection', plural: 'extractor fans / hood connections', unit: 'nr', rate: 90, group: 'appliances' },
  { id: 'towel-rail', name: 'Heated towel rail connection', plural: 'heated towel rail connections', unit: 'nr', rate: 85, group: 'appliances' },
  { id: 'shaver', name: 'Shaver socket', plural: 'shaver sockets', unit: 'nr', rate: 75, group: 'appliances' },
  { id: 'ufh', name: 'Electric underfloor heating mat', plural: 'm² of electric underfloor heating', unit: 'm²', rate: 55, group: 'appliances', retired: true },
  { id: 'ev-charger', name: 'EV charge point (7kW)', plural: 'EV charge points (7kW)', unit: 'nr', rate: 650, group: 'appliances' },
  { id: 'doorbell', name: 'Doorbell', plural: 'doorbells', unit: 'nr', rate: 60, group: 'appliances' },
  { id: 'smoke', name: 'Smoke detector', plural: 'smoke detectors', unit: 'nr', rate: 45, group: 'safety' },
  { id: 'heat', name: 'Heat detector', plural: 'heat detectors', unit: 'nr', rate: 45, group: 'safety' },
  { id: 'co-alarm', name: 'Carbon monoxide alarm', plural: 'carbon monoxide alarms', unit: 'nr', rate: 45, group: 'safety' },
  { id: 'tv-point', name: 'TV / satellite point', plural: 'TV / satellite points', unit: 'nr', rate: 55, group: 'data' },
  { id: 'data-point', name: 'Data / Ethernet point', plural: 'data / Ethernet points', unit: 'nr', rate: 45, group: 'data' },
]

export const POINT_BY_ID: Record<string, PointType> = Object.fromEntries(POINT_TYPES.map(p => [p.id, p]))

/** A typical set of points for each kind of room — a starting point to adjust, not a design. */
export interface RoomType { id: string; label: string; points: Record<string, number> }

export const ROOM_TYPES: RoomType[] = [
  { id: 'kitchen', label: 'Kitchen', points: { 'dbl-socket': 8, 'fused-spur': 1, 'cooker-switch': 1, 'oven-single': 1, 'hob-electric': 1, appliance: 3, downlight: 8, '1g-switch': 1, '2g-switch': 1, extractor: 1, 'data-point': 1, heat: 1 } },
  { id: 'kitchen-diner', label: 'Kitchen / diner / family room', points: { 'dbl-socket': 12, 'fused-spur': 1, 'cooker-switch': 1, 'oven-single': 1, 'hob-electric': 1, appliance: 3, downlight: 12, '2g-switch': 2, extractor: 1, 'tv-point': 1, 'data-point': 2, heat: 1 } },
  { id: 'utility', label: 'Utility room', points: { 'dbl-socket': 3, 'fused-spur': 1, appliance: 2, downlight: 2, extractor: 1, '1g-switch': 1 } },
  { id: 'living', label: 'Living room', points: { 'dbl-socket': 6, 'usb-socket': 1, 'tv-point': 2, 'data-point': 2, downlight: 6, '2g-switch': 1, '2way-switch': 2 } },
  { id: 'dining', label: 'Dining room', points: { 'dbl-socket': 4, pendant: 1, '1g-switch': 1, 'data-point': 1 } },
  { id: 'study', label: 'Study / home office', points: { 'dbl-socket': 6, 'data-point': 2, downlight: 4, '1g-switch': 1 } },
  { id: 'bedroom', label: 'Bedroom', points: { 'dbl-socket': 4, 'usb-socket': 1, pendant: 1, '1g-switch': 1, '2way-switch': 2, 'tv-point': 1, 'data-point': 1 } },
  { id: 'bathroom', label: 'Bathroom', points: { downlight: 4, shaver: 1, extractor: 1, 'towel-rail': 1, 'pull-cord': 1 } },
  { id: 'ensuite', label: 'En-suite', points: { downlight: 3, shaver: 1, extractor: 1, 'towel-rail': 1, 'pull-cord': 1 } },
  { id: 'cloakroom', label: 'Cloakroom / WC', points: { downlight: 2, extractor: 1, 'pull-cord': 1 } },
  { id: 'hall', label: 'Hall / landing / stairs', points: { 'dbl-socket': 1, downlight: 4, '1g-switch': 1, '2way-switch': 2, smoke: 1 } },
  { id: 'garage', label: 'Garage', points: { 'dbl-socket': 3, 'fused-spur': 1, 'led-batten': 2, '1g-switch': 1 } },
  { id: 'garden-room', label: 'Garden room / outbuilding', points: { 'dbl-socket': 6, 'data-point': 1, downlight: 6, '2g-switch': 1 } },
  { id: 'outside', label: 'Outside', points: { 'outside-socket': 1, 'outside-light': 2 } },
  { id: 'other', label: 'Other room (empty)', points: {} },
]

export const ROOM_TYPE_BY_ID: Record<string, RoomType> = Object.fromEntries(ROOM_TYPES.map(r => [r.id, r]))

/** The job's situation: the uplift (%) added to every point price. Percentages are the estimator's to set. */
export interface Situation { id: string; label: string; upliftPct: number }

export const DEFAULT_SITUATIONS: Situation[] = [
  { id: 'new-build', label: 'New build or extension (open walls and floors)', upliftPct: 0 },
  { id: 'refurb', label: 'Refurbishment (existing walls and floors)', upliftPct: 10 },
  { id: 'occupied', label: 'Occupied house (working round the family)', upliftPct: 15 },
  { id: 'hard', label: 'Hard to reach (steel, vaulted ceilings, solid walls)', upliftPct: 25 },
  { id: 'listed', label: 'Listed building', upliftPct: 20 },
]

/** Special fittings: the point is charged as normal, and fitting a chandelier or similar is an extra install charge on top. */
export interface FittingType { id: string; name: string; plural: string; installRate: number; /** a sample price of the fitting itself, put on one the AI quote says we supply (the scope never gives a price) */ sampleSupply: number }

export const FITTING_TYPES: FittingType[] = [
  { id: 'chandelier', sampleSupply: 250, name: 'Chandelier', plural: 'chandeliers', installRate: 120 },
  { id: 'pendant-cluster', sampleSupply: 150, name: 'Pendant cluster / breakfast bar pendants', plural: 'pendant clusters', installRate: 80 },
  { id: 'feature-wall-light', sampleSupply: 60, name: 'Feature wall light', plural: 'feature wall lights', installRate: 35 },
  { id: 'picture-light', sampleSupply: 40, name: 'Picture light', plural: 'picture lights', installRate: 30 },
  { id: 'led-strip', sampleSupply: 50, name: 'LED strip run', plural: 'LED strip runs', installRate: 45 },
  { id: 'feature-fan', sampleSupply: 120, name: 'Feature ceiling fan', plural: 'feature ceiling fans', installRate: 90 },
  { id: 'other-fitting', sampleSupply: 80, name: 'Other special fitting', plural: 'other special fittings', installRate: 60 },
]

export const FITTING_BY_ID: Record<string, FittingType> = Object.fromEntries(FITTING_TYPES.map(f => [f.id, f]))

/** The consumer unit, circuits and fees: charged once (or as many as there are). Only the testing and certificate is in the starting price. */
export interface WholeHouseItem {
  id: string; name: string; unit: string; rate: number; defaultQty: number
  /** the words on the quote, when the name is not what the customer should read */
  said?: string
}

export const WHOLE_HOUSE_ITEMS: WholeHouseItem[] = [
  { id: 'certificate', name: 'Testing, electrical certificate and Part P notification', unit: 'item', rate: 250, defaultQty: 1 },
  { id: 'eicr', name: 'Report on the existing wiring (EICR)', unit: 'item', rate: 200, defaultQty: 0 },
  { id: 'consumer-unit', name: 'Consumer unit (new or upgraded, with RCBOs)', unit: 'nr', rate: 550, defaultQty: 0 },
  { id: 'spd', name: 'Surge protection device', unit: 'nr', rate: 120, defaultQty: 0 },
  { id: 'second-cu', name: 'Second or garage consumer unit', unit: 'nr', rate: 350, defaultQty: 0 },
  { id: 'meter-tails', name: 'New meter tails and main isolator', unit: 'item', rate: 150, defaultQty: 0 },
  { id: 'earthing', name: 'Earthing and bonding upgrade', unit: 'item', rate: 120, defaultQty: 0 },
  { id: 'circuit', name: 'New circuit (radial or ring, from the consumer unit)', unit: 'nr', rate: 120, defaultQty: 0 },
  { id: 'shower-circuit', name: 'Shower circuit', unit: 'nr', rate: 180, defaultQty: 0 },
  { id: 'cooker-circuit', name: 'Cooker circuit', unit: 'nr', rate: 150, defaultQty: 0 },
  { id: 'hob-circuit', name: 'Induction hob circuit', unit: 'nr', rate: 150, defaultQty: 0 },
  { id: 'outbuilding', name: 'Supply to an outbuilding or garden room', unit: 'item', rate: 450, defaultQty: 0 },
  { id: 'bc-fee', name: 'Building Control fee (electrician not registered)', said: 'the Building Control application fee', unit: 'item', rate: 300, defaultQty: 0 },
  { id: 'make-safe', name: 'Making safe or temporary power', unit: 'day', rate: 260, defaultQty: 0 },
]

export const WHOLE_HOUSE_BY_ID: Record<string, WholeHouseItem> = Object.fromEntries(WHOLE_HOUSE_ITEMS.map(w => [w.id, w]))

export interface ElectricsFitting {
  id: string
  typeId: string
  /** what it is, in the estimator's words, e.g. "Breakfast bar pendants" */
  name: string
  count: number
  /** 'client' = the client buys the fitting and we only install it; 'us' = we supply it too */
  supply: 'client' | 'us'
  /** the price of the fitting itself when we supply it (a provisional sum), £ each */
  fittingCost: number
  /** fittingCost is a SAMPLE put in by the AI quote (it is never told a price): shown on the line until a price is typed */
  samplePrice?: boolean
  /** set when this fitting was marked on a Take-off plan point: it follows that point */
  planPointId?: string
}

export interface ElectricsRoom {
  id: string
  name: string
  typeId: string
  /** point type id -> how many (m² for underfloor heating). Only the types listed here are shown for the room. */
  points: Record<string, number>
  /** null = use the job's situation */
  situationId: string | null
  /** 'points' = priced per point; 'days' = one price of electrician days instead */
  mode: 'points' | 'days'
  days: number
  dayRate: number
  fittings: ElectricsFitting[]
  /** the room's name on the Take-off plan, when its counts come from points placed there */
  planName?: string
  /** the point types that have followed the plan in this room */
  planKeys?: string[]
  /** the point types the estimator has typed over, which stop following the plan */
  typed?: string[]
  /** the room on the Take-off plan (the Rooms tool) this one was added from */
  planRoomId?: string
}

/**
 * Consumer units clicked on the Take-off plan feed the counts under "Consumer unit, circuits and fees", the same way room points feed rooms: a count
 * follows the plan until typed over, one taken off the plan goes back to zero, and an item never on the plan is left as it is.
 */
export function mergePlanHouse(wholeHouse: Record<string, number>, plan: Record<string, number>, followed: string[], typed: string[]): { wholeHouse: Record<string, number>; followed: string[] } {
  const next = { ...wholeHouse }
  const keys = Array.from(new Set([...followed, ...Object.keys(plan)]))
  for (const id of keys) if (!typed.includes(id)) next[id] = plan[id] ?? 0
  return { wholeHouse: next, followed: keys }
}

export interface ElectricsInput {
  rooms: ElectricsRoom[]
  wholeHouse: Record<string, number>
  jobSituationId: string
  situations: Situation[]
  /** the all-in rates in use (point type id, fitting type id, whole-house item id -> £) */
  pointRates: Record<string, number>
  fittingRates: Record<string, number>
  wholeHouseRates: Record<string, number>
}

export interface ElectricsLine {
  id: string
  name: string
  category: 'subcontractors' | 'materials'
  unit: string
  unitCost: number
  qty: number
  roomId?: string
}

export interface ElectricsResult {
  lines: ElectricsLine[]
  roomCount: number
  /** all the points priced per point (underfloor heating counted once per mat) */
  totalPoints: number
  fittingCount: number
  /** per room: points by group, for the drawing */
  roomSummaries: { roomId: string; name: string; points: number; byGroup: Record<PointGroup, number>; fittings: number; uplift: number; mode: 'points' | 'days' }[]
  warnings: string[]
}

const money = (n: number) => +n.toFixed(2)

export function calculateElectrics(input: ElectricsInput): ElectricsResult {
  const sit = input.situations.find(s => s.id === input.jobSituationId)
  if (!sit) throw new Error('Choose the job situation.')
  for (const s of input.situations) if (!(s.upliftPct >= -50 && s.upliftPct <= 200)) throw new Error(`The uplift for "${s.label}" must be between -50% and 200%.`)

  const lines: ElectricsLine[] = []
  const roomSummaries: ElectricsResult['roomSummaries'] = []
  const warnings: string[] = []
  let totalPoints = 0, fittingCount = 0

  for (const room of input.rooms) {
    const rs = input.situations.find(s => s.id === (room.situationId ?? input.jobSituationId))
    if (!rs) throw new Error(`Choose a situation for ${room.name || 'the room'}.`)
    const uplift = 1 + rs.upliftPct / 100
    const byGroup: Record<PointGroup, number> = { sockets: 0, switches: 0, lighting: 0, kitchen: 0, heating: 0, appliances: 0, safety: 0, data: 0 }
    let roomPoints = 0, roomFittings = 0
    const rn = room.name.trim() || 'Room'

    if (room.mode === 'days') {
      if (room.days < 0 || room.dayRate < 0) throw new Error(`The days and day rate for ${rn} cannot be negative.`)
      if (room.days > 0) lines.push({ id: `days|${room.id}`, name: `${rn} — electrician by the day`, category: 'subcontractors', unit: 'day', unitCost: money(room.dayRate), qty: room.days, roomId: room.id })
      else warnings.push(`${rn} is priced by the day but no days are entered.`)
    } else {
      for (const pt of POINT_TYPES) {
        const n = room.points[pt.id]
        if (n === undefined) continue
        if (!(n >= 0)) throw new Error(`The number of ${pt.plural} in ${rn} cannot be negative.`)
        if (n === 0) continue
        const base = input.pointRates[pt.id] ?? pt.rate
        if (base < 0) throw new Error(`The rate for ${pt.name} cannot be negative.`)
        lines.push({ id: `pt|${room.id}|${pt.id}`, name: `${rn} — ${pt.name}`, category: 'subcontractors', unit: pt.unit, unitCost: money(base * uplift), qty: n, roomId: room.id })
        byGroup[pt.group] += n
        roomPoints += pt.unit === 'nr' ? n : 1
      }
      if (roomPoints > 80) warnings.push(`${rn} has ${roomPoints} points — check that is right.`)
    }

    for (const f of room.fittings) {
      if (!(f.count >= 0) || !(f.fittingCost >= 0)) throw new Error(`The count and price of "${f.name || 'a special fitting'}" in ${rn} cannot be negative.`)
      if (f.count === 0) continue
      const ft = FITTING_BY_ID[f.typeId]
      const label = f.name.trim() || ft?.name || 'special fitting'
      const rate = input.fittingRates[f.typeId] ?? ft?.installRate ?? 0
      lines.push({ id: `fit|${room.id}|${f.id}`, name: `${rn} — install ${label}${f.supply === 'client' ? ' (client-supplied)' : ''}`, category: 'subcontractors', unit: 'nr', unitCost: money(rate * uplift), qty: f.count, roomId: room.id })
      if (f.supply === 'us') {
        lines.push({ id: `fitmat|${room.id}|${f.id}`, name: `${rn} — ${label} (supplied by us${f.fittingCost > 0 ? (f.samplePrice ? ' — sample price, check it' : '') : ' — price to be added'})`, category: 'materials', unit: 'nr', unitCost: money(f.fittingCost), qty: f.count, roomId: room.id })
        if (!(f.fittingCost > 0)) warnings.push(`The fitting "${label}" in ${rn} is supplied by us but has no price yet.`)
        else if (f.samplePrice) warnings.push(`The fitting "${label}" in ${rn} is priced at a sample £${f.fittingCost} each: type the price of the one the client is having.`)
      }
      roomFittings += f.count
    }

    totalPoints += roomPoints
    fittingCount += roomFittings
    roomSummaries.push({ roomId: room.id, name: rn, points: roomPoints, byGroup, fittings: roomFittings, uplift: rs.upliftPct, mode: room.mode })
  }

  for (const w of WHOLE_HOUSE_ITEMS) {
    const n = input.wholeHouse[w.id] ?? 0
    if (!(n >= 0)) throw new Error(`The number of "${w.name}" cannot be negative.`)
    if (n === 0) continue
    const rate = input.wholeHouseRates[w.id] ?? w.rate
    if (rate < 0) throw new Error(`The rate for "${w.name}" cannot be negative.`)
    lines.push({ id: `wh|${w.id}`, name: w.name, category: 'subcontractors', unit: w.unit, unitCost: money(rate), qty: n })
  }

  if ((input.wholeHouse['certificate'] ?? 0) === 0 && lines.length > 0) {
    warnings.push('No testing and electrical certificate is included. Fixed electrical work needs one (Part P) — add it under Consumer unit, circuits and fees.')
  }

  // reminders for the estimator (these never go on the quote)
  const house = (...ids: string[]) => ids.reduce((s, id) => s + (input.wholeHouse[id] ?? 0), 0)
  const inRooms = (...ids: string[]) => input.rooms.filter(r => r.mode === 'points').reduce((s, r) => s + ids.reduce((t, id) => t + (r.points[id] ?? 0), 0), 0)
  if (inRooms('oven-single', 'oven-double', 'hob-electric', 'range-cooker') > 0 && house('cooker-circuit', 'hob-circuit', 'circuit') === 0) {
    warnings.push('Ovens, electric hobs and range cookers usually need their own circuit: add a cooker or induction hob circuit under Consumer unit, circuits and fees.')
  }
  if (inRooms('shower-elec') > 0 && house('shower-circuit', 'circuit') === 0) warnings.push('An electric shower needs its own circuit: add the shower circuit under Consumer unit, circuits and fees.')
  if (house('consumer-unit', 'second-cu') > 0 && house('spd') === 0) warnings.push('A new consumer unit usually needs surge protection: add it, or check your consumer unit price includes it.')
  if (inRooms('hob-gas') > 0) warnings.push('Only the gas hob\'s ignition supply is priced here. The gas connection is for a Gas Safe engineer: add "Gas hob / cooker connection" in Plumbing Installation.')
  if (inRooms('ufh') > 0) warnings.push('Electric underfloor heating is priced in Tiling & Finishes (Electric Underfloor Heating): if it is priced there too, take it out here.')

  return { lines, roomCount: input.rooms.length, totalPoints, fittingCount, roomSummaries, warnings }
}

/** The £ for the lines (quantity x unit cost, no profit) — used by the hand tests and to show a subtotal. */
export function electricsSubtotal(lines: ElectricsLine[]): number {
  return money(lines.reduce((s, l) => s + l.qty * l.unitCost, 0))
}

// ── Points placed on a Take-off plan feed the calculator's room counts ────────────────────────────────────────────────────────────────────────
// A plan room is a room name and how many of each point type were clicked in it (and any special fittings marked). The calculator keeps its own
// rooms; this merges the plan into them: a count follows the plan until the estimator types over it, a point removed from the plan goes back to
// zero (unless typed), and a room that is on the plan but not in the calculator is added. Pure, so it can be tested.

export interface PlanRoom {
  name: string
  counts: Record<string, number>
  fittings: { pointId: string; typeId: string; name: string }[]
}

/** The calculator's state, kept with the Take-off item so reopening it gives back what was typed (rooms, fittings, situations, rates, profit...). */
export interface ElectricsSavedState {
  rooms: ElectricsRoom[]
  wholeHouse: Record<string, number>
  jobSituationId: string
  situations: Situation[]
  pointRates: Record<string, number>
  fittingRates: Record<string, number>
  wholeHouseRates: Record<string, number>
  profitPct: number
  rateOverrides: Record<string, number>
  disabledLayerIds: string[]
  labourLines: { id: string; tradeId: string; task: string; hours: number }[]
  miscMaterialLines: { id: string; name: string; qty: number; unit: string; unitCost: number }[]
  name: string
  location: string
  qty: number
  /** the whole-house items that have followed the plan, and those typed over (which stop following it) */
  planHouse?: string[]
  houseTyped?: string[]
  /** rooms the estimator took off the calculator that the plan has points for: they are not made again when the plan changes (lower case names) */
  droppedRooms?: string[]
}

/** The kind of room a name looks like ("Bedroom 2" -> bedroom), for a room that comes from the plan. */
export function guessRoomType(name: string): string {
  const n = name.toLowerCase()
  const has = (...w: string[]) => w.some(x => n.includes(x))
  if (has('en-suite', 'ensuite', 'en suite')) return 'ensuite'
  if (has('cloak', 'wc', 'toilet')) return 'cloakroom'
  if (has('bath', 'shower')) return 'bathroom'
  if (has('kitchen') && has('diner', 'family', 'living', 'dining')) return 'kitchen-diner'
  if (has('kitchen')) return 'kitchen'
  if (has('utility', 'laundry')) return 'utility'
  if (has('living', 'lounge', 'sitting', 'reception')) return 'living'
  if (has('dining')) return 'dining'
  if (has('study', 'office')) return 'study'
  if (has('bed')) return 'bedroom'
  if (has('hall', 'landing', 'stair', 'entrance')) return 'hall'
  if (has('garage')) return 'garage'
  if (has('garden room', 'outbuilding', 'annexe', 'annex')) return 'garden-room'
  if (has('outside', 'external', 'garden', 'patio')) return 'outside'
  return 'other'
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export function mergePlanRooms(
  rooms: ElectricsRoom[], plan: PlanRoom[], makeRoom: (name: string, typeId: string) => ElectricsRoom, ignore: string[] = [],
): ElectricsRoom[] {
  const next = rooms.map(r => ({ ...r, points: { ...r.points }, fittings: r.fittings.map(f => ({ ...f })), planKeys: [...(r.planKeys ?? [])], typed: [...(r.typed ?? [])] }))
  for (const pr of plan) {
    const name = pr.name.trim() || 'Room'
    let room = next.find(r => r.planName !== undefined && sameName(r.planName, name))
      ?? next.find(r => r.planName === undefined && sameName(r.name, name))
    if (!room) {
      // a room the estimator took off the calculator stays off while the plan still has points in it
      if (ignore.some(x => sameName(x, name))) continue
      const made = makeRoom(name, guessRoomType(name))
      room = { ...made, points: {}, fittings: [], planKeys: [], typed: [] }
      next.push(room)
    }
    room.planName = name
    for (const [typeId, n] of Object.entries(pr.counts)) {
      if (!room.planKeys!.includes(typeId)) room.planKeys!.push(typeId)
      if (!room.typed!.includes(typeId)) room.points[typeId] = n
    }
    // special fittings marked on the plan: one per marked point
    const wanted = new Set(pr.fittings.map(f => f.pointId))
    room.fittings = room.fittings.filter(f => !f.planPointId || wanted.has(f.planPointId))
    for (const pf of pr.fittings) {
      if (room.fittings.some(f => f.planPointId === pf.pointId)) continue
      room.fittings.push({ id: 'fit-plan-' + pf.pointId, typeId: pf.typeId, name: pf.name, count: 1, supply: 'client', fittingCost: 0, planPointId: pf.pointId })
    }
  }
  // a room on the saved calculator whose plan points have all gone: its plan-driven counts go back to zero
  for (const room of next) {
    if (room.planName === undefined) continue
    const pr = plan.find(p => sameName(p.name, room!.planName!))
    for (const key of room.planKeys ?? []) {
      if ((room.typed ?? []).includes(key)) continue
      if (!pr || pr.counts[key] === undefined) room.points[key] = 0
    }
    if (!pr) room.fittings = room.fittings.filter(f => !f.planPointId)
  }
  // A room the plan made that has nothing left in it (its points were moved to another room, or deleted) goes, instead of staying as an empty room.
  // One you added, renamed, typed a number in or set up yourself stays.
  return next.filter(room => !(
    room.planName !== undefined && room.planRoomId === undefined && (room.planKeys ?? []).length > 0 && sameName(room.name, room.planName)
    && !plan.some(p => sameName(p.name.trim() || 'Room', room.planName!))
    && (room.typed ?? []).length === 0 && room.fittings.length === 0 && room.mode === 'points' && room.situationId === null
    && Object.values(room.points).every(n => !n)
  ))
}
