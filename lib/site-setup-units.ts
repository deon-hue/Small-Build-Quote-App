// Site setup for one job (Site Setup → Site Setup (by job)): hoarding and security, welfare, temporary services, protection, access and the first clear-up. Everything starts off; the weeks of the job drive the weekly hire.
// Skips are NOT here (Waste & Skips), nor scaffold (Scaffolding by scaffold). Every rate is a SAMPLE, editable in the calculator, to be checked against real hire and supplier prices.
// Self-contained (no imports), so it can be hand-tested with plain Node.

export type SiteSection = 'hoarding' | 'welfare' | 'services' | 'protection' | 'access' | 'clearance'
export const SITE_SECTIONS: { id: SiteSection; label: string }[] = [
  { id: 'hoarding', label: 'Hoarding and security' },
  { id: 'welfare', label: 'Welfare' },
  { id: 'services', label: 'Temporary services' },
  { id: 'protection', label: 'Protection' },
  { id: 'access', label: 'Access and parking' },
  { id: 'clearance', label: 'First site clearance' },
]

/** What can be asked for. A number is how many (metres, m², items, days); a yes/no is 1 or 0. */
export interface SiteChoices {
  herasM: number; hoardingM: number; herasGates: number; hoardingGates: number; signs: number; alarm: number
  toilet: number; cabin: number; container: number; clientFacilities: number
  power: number; powerBoard: number; lighting: number; water: number; connectionFees: number
  floorM2: number; dustScreens: number; tempDoors: number; sheetingM2: number
  trackMats: number; accessRoadM2: number; suspensionDays: number; permits: number
  clearanceDays: number
}
export const NO_SITE_CHOICES: SiteChoices = {
  herasM: 0, hoardingM: 0, herasGates: 0, hoardingGates: 0, signs: 0, alarm: 0,
  toilet: 0, cabin: 0, container: 0, clientFacilities: 0,
  power: 0, powerBoard: 0, lighting: 0, water: 0, connectionFees: 0,
  floorM2: 0, dustScreens: 0, tempDoors: 0, sheetingM2: 0,
  trackMats: 0, accessRoadM2: 0, suspensionDays: 0, permits: 0,
  clearanceDays: 0,
}

/** Sample rates, £ */
export const RATES = {
  herasWeek: 0.8, herasDelivery: 80, hoarding: 35, herasGate: 45, hoardingGate: 180, sign: 60, alarmWeek: 35,
  toiletWeek: 35, toiletDelivery: 40, cabinWeek: 90, cabinDelivery: 150, containerWeek: 35, containerDelivery: 180,
  power: 120, powerElectrician: 150, boardWeek: 20, lighting: 80, water: 60,
  floor: 4, dustScreen: 45, tempDoor: 90, sheeting: 2.5,
  matWeek: 6, accessRoad: 25, suspensionDay: 60, permitWeek: 25,
} as const
export type SiteRateKey = keyof typeof RATES

export interface SiteLine { id: string; name: string; category: 'materials' | 'plant' | 'subcontractors' | 'other'; unit: string; unitCost: number; qty: number; says: string; /** we also put it up or lay it (its labour is priced), so unticking the material leaves "fit" */ fitted?: boolean }
export interface SiteTask { key: string; trade: 'labourer' | 'carpenter' | 'plumber'; task: string; hours: number; basis: string }
export interface SiteInput { weeks: number; choices: SiteChoices; rates: Partial<Record<SiteRateKey, number>> }
export interface SiteResult { lines: SiteLine[]; labour: SiteTask[]; warnings: string[]; /** words for what is included with no cost line of its own */ extras: string[]; /** the same, for work that is labour only */ labourExtras: string[] }

const money = (n: number) => +n.toFixed(2)
const n1 = (x: number) => (Math.round(x * 10) / 10).toString()
const half = (h: number) => Math.max(0.5, Math.round(h * 2) / 2)

export function calculateSiteSetup(input: SiteInput): SiteResult {
  const c = { ...NO_SITE_CHOICES, ...input.choices }
  for (const v of Object.values(c)) if (!(v >= 0)) throw new Error('A quantity cannot be negative.')
  if (!(input.weeks >= 0)) throw new Error('The weeks cannot be negative.')
  const weeks = Math.ceil(input.weeks)
  const rate = (k: SiteRateKey): number => {
    const v = input.rates[k] ?? RATES[k]
    if (!(v >= 0)) throw new Error('A rate cannot be negative.')
    return v
  }
  const lines: SiteLine[] = []
  const labour: SiteTask[] = []
  const warnings: string[] = []
  const extras: string[] = []
  const labourExtras: string[] = []
  const add = (key: string, section: SiteSection, name: string, category: SiteLine['category'], unit: string, unitCost: number, qty: number, says: string, fitted = false) => {
    if (qty > 0 && unitCost >= 0) lines.push({ id: `${key}|${section}`, name, category, unit, unitCost: money(unitCost), qty: +qty.toFixed(3), says, ...(fitted ? { fitted } : {}) })
  }
  const work = (key: string, section: SiteSection, trade: SiteTask['trade'], task: string, qty: number, unit: string, each: number) => {
    if (qty > 0) labour.push({ key: `${key}|${section}`, trade, task, hours: half(qty * each), basis: `${n1(qty)} ${unit} × ${each}h` })
  }
  const weekly = weeks > 0
  if (!weekly && (c.herasM || c.alarm || c.toilet || c.cabin || c.container || c.powerBoard || c.trackMats || c.permits)) warnings.push('Set how many weeks the job runs: nothing hired by the week is priced yet.')

  // ── hoarding and security ──
  if (c.herasM > 0 && weekly) {
    add('heras', 'hoarding', `Mesh fencing hire, ${n1(c.herasM)}m for ${weeks} weeks`, 'plant', 'm/wk', rate('herasWeek'), c.herasM * weeks, `${n1(c.herasM)}m of mesh site fencing`, true)
    add('herasdel', 'hoarding', 'Fencing delivery and collection', 'plant', 'item', rate('herasDelivery'), 1, 'delivery and collection of the fencing')
  }
  work('heras', 'hoarding', 'labourer', 'Put up and take down the mesh fencing', weekly ? c.herasM : 0, 'm', 0.2)
  add('hoarding', 'hoarding', 'Timber hoarding materials', 'materials', 'm', rate('hoarding'), c.hoardingM, `${n1(c.hoardingM)}m of timber hoarding`, true)
  work('hoarding', 'hoarding', 'carpenter', 'Build and take down the timber hoarding', c.hoardingM, 'm', 0.8)
  add('herasgate', 'hoarding', 'Gates in the mesh fencing', 'plant', 'nr', rate('herasGate'), Math.round(c.herasGates), 'fence gates')
  add('hoardgate', 'hoarding', 'Gates in the hoarding', 'materials', 'nr', rate('hoardingGate'), Math.round(c.hoardingGates), 'lockable hoarding gates', true)
  work('hoardgate', 'hoarding', 'carpenter', 'Hang the hoarding gates', Math.round(c.hoardingGates), 'gates', 3)
  add('signs', 'hoarding', 'Site safety and company signs', 'materials', 'nr', rate('sign'), Math.round(c.signs), 'site safety signs')
  if (c.alarm > 0 && weekly) add('alarm', 'hoarding', `Alarm or camera hire for ${weeks} weeks`, 'plant', 'wk', rate('alarmWeek'), weeks, 'a site alarm or camera')

  // ── welfare ──
  const hired = (key: string, what: string, on: number, week: SiteRateKey, delivery: SiteRateKey, says: string) => {
    if (!(on > 0) || !weekly) return
    add(key, 'welfare', `${what} hire for ${weeks} weeks`, 'plant', 'wk', rate(week), weeks * Math.round(on), says)
    add(`${key}del`, 'welfare', `${what} delivery and collection`, 'plant', 'item', rate(delivery), Math.round(on), `delivery and collection of the ${what.toLowerCase()}`)
  }
  hired('toilet', 'Site toilet (serviced)', c.toilet, 'toiletWeek', 'toiletDelivery', 'a serviced site toilet')
  hired('cabin', 'Welfare cabin', c.cabin, 'cabinWeek', 'cabinDelivery', 'a welfare cabin')
  hired('container', 'Storage container', c.container, 'containerWeek', 'containerDelivery', 'a lockable storage container')
  if (c.clientFacilities > 0) extras.push('use of your toilet and water during the works (by arrangement)')
  if (c.clientFacilities > 0 && (c.toilet > 0 || c.cabin > 0)) warnings.push('Both the client\'s facilities and hired welfare are chosen: check that is what you mean.')

  // ── temporary services ──
  if (c.power > 0) {
    add('power', 'services', 'Temporary power: cabling, sockets and protection', 'materials', 'item', rate('power'), 1, 'a temporary power supply for the site')
    add('powerel', 'services', 'Electrician to set up and test the temporary supply', 'subcontractors', 'item', rate('powerElectrician'), 1, 'an electrician to set up and test the temporary supply')
  }
  if (c.powerBoard > 0 && weekly) add('board', 'services', `110V transformer and distribution board hire for ${weeks} weeks`, 'plant', 'wk', rate('boardWeek'), weeks * Math.round(c.powerBoard), '110V power on site')
  add('lighting', 'services', 'Temporary lighting', 'materials', 'item', rate('lighting'), c.lighting > 0 ? 1 : 0, 'temporary lighting')
  add('water', 'services', 'Temporary water standpipe and fittings', 'materials', 'item', rate('water'), c.water > 0 ? 1 : 0, 'a temporary water point', true)
  work('water', 'services', 'plumber', 'Fit the temporary water point', c.water > 0 ? 1 : 0, 'point', 2)
  add('fees', 'services', 'Utility connection fees (provisional sum)', 'other', 'item', c.connectionFees, c.connectionFees > 0 ? 1 : 0, 'utility connection fees (a provisional sum)')

  // ── protection ──
  add('floor', 'protection', 'Floor and surface protection', 'materials', 'm²', rate('floor'), c.floorM2, `protection to ${n1(c.floorM2)}m² of floors and surfaces`, true)
  work('floor', 'protection', 'labourer', 'Lay and lift the floor protection', c.floorM2, 'm²', 0.1)
  add('dust', 'protection', 'Dust screens', 'materials', 'nr', rate('dustScreen'), Math.round(c.dustScreens), 'dust screens', true)
  work('dust', 'protection', 'labourer', 'Put up the dust screens', Math.round(c.dustScreens), 'screens', 1)
  add('door', 'protection', 'Temporary doors', 'materials', 'nr', rate('tempDoor'), Math.round(c.tempDoors), 'temporary doors', true)
  work('door', 'protection', 'carpenter', 'Make and hang the temporary doors', Math.round(c.tempDoors), 'doors', 2.5)
  add('sheet', 'protection', 'Weather sheeting', 'materials', 'm²', rate('sheeting'), c.sheetingM2, 'weatherproof sheeting', true)
  work('sheet', 'protection', 'labourer', 'Sheet up against the weather', c.sheetingM2, 'm²', 0.1)

  // ── access and parking ──
  if (c.trackMats > 0 && weekly) add('mats', 'access', `Track mat hire, ${Math.round(c.trackMats)} mats for ${weeks} weeks`, 'plant', 'mat/wk', rate('matWeek'), Math.round(c.trackMats) * weeks, 'ground protection mats')
  work('mats', 'access', 'labourer', 'Lay and lift the track mats', weekly ? Math.round(c.trackMats) : 0, 'mats', 0.15)
  add('road', 'access', 'Temporary access road materials', 'materials', 'm²', rate('accessRoad'), c.accessRoadM2, `a temporary access surface of ${n1(c.accessRoadM2)}m²`, true)
  work('road', 'access', 'labourer', 'Lay the temporary access surface', c.accessRoadM2, 'm²', 0.3)
  add('suspend', 'access', 'Parking bay suspension', 'other', 'day', rate('suspensionDay'), c.suspensionDays, 'parking bay suspension')
  if (c.permits > 0 && weekly) add('permit', 'access', `Parking permits, ${Math.round(c.permits)} for ${weeks} weeks`, 'other', 'wk', rate('permitWeek'), Math.round(c.permits) * weeks, 'parking permits')

  // ── first clearance ──
  work('clear', 'clearance', 'labourer', 'Clear the site before work starts', c.clearanceDays, 'days', 8)
  if (c.clearanceDays > 0) labourExtras.push('clearing the site before work starts')

  if (lines.length + labour.length > 0) warnings.push('Skips are not in here (use Waste & Skips), and scaffold has its own calculator.')
  return { lines, labour, warnings, extras, labourExtras }
}
