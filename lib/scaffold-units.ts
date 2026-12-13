// Scaffolding, one scaffold at a time (Site Setup → Scaffolding (by scaffold)): a scaffold along a wall, round a chimney, a mobile tower, an internal crash deck, roof edge protection or a temporary roof. Each is priced from
// its size at a sample rate, or from the price the scaffolder quoted, with the weeks of hire past what the price includes, the access and protection extras, alterations and the council licence.
// Every rate here is a SAMPLE, editable in the calculator, to be checked against the scaffolder's own prices. Self-contained (no imports), so it can be hand-tested with plain Node.

export type ScaffoldKind = 'wall' | 'chimney' | 'tower' | 'deck' | 'edge' | 'temp-roof'

export const SCAFFOLD_KINDS: { id: ScaffoldKind; label: string; says: string; size: 'face' | 'each' | 'area' | 'run' }[] = [
  { id: 'wall', label: 'Scaffold along a wall', says: 'independent scaffold', size: 'face' },
  { id: 'chimney', label: 'Chimney scaffold', says: 'chimney scaffold', size: 'each' },
  { id: 'tower', label: 'Mobile tower', says: 'mobile access tower', size: 'each' },
  { id: 'deck', label: 'Internal crash deck or birdcage', says: 'internal crash deck', size: 'area' },
  { id: 'edge', label: 'Roof edge protection', says: 'roof edge protection', size: 'run' },
  { id: 'temp-roof', label: 'Temporary roof', says: 'temporary roof', size: 'area' },
]
export const SCAFFOLD_KIND_BY_ID = Object.fromEntries(SCAFFOLD_KINDS.map(k => [k.id, k])) as Record<ScaffoldKind, (typeof SCAFFOLD_KINDS)[number]>

/** Sample rates, £ */
export const RATES = {
  wallPerM2: 18, wallWeekPerM2: 1.2,
  chimney: 650, chimneyWeek: 40,
  towerWeek: 90,
  deckPerM2: 14, deckWeekPerM2: 1,
  edgePerM: 16, edgeWeekPerM: 1,
  tempRoofPerM2: 45, tempRoofWeekPerM2: 3,
  ladder: 60, stair: 450, loadingBay: 250, nettingPerM2: 4, brickGuardPerM: 3,
  alteration: 150, licence: 150,
} as const
export type ScaffoldRateKey = keyof typeof RATES

/** How high one lift of scaffold is */
export const LIFT_M = 2
export const liftsFor = (heightM: number) => Math.max(1, Math.ceil(heightM / LIFT_M))
/** Over this, a scaffold wants its own design */
export const DESIGN_HEIGHT_M = 8

export interface ScaffoldItem {
  id: string
  ref: string
  where: string
  kind: ScaffoldKind
  /** wall and edge protection: the length; wall: the height to work at; deck and temporary roof: the area */
  lengthM: number
  heightM: number
  areaM2: number
  count: number
  ladder: boolean
  stair: boolean
  loadingBay: boolean
  netting: boolean
  brickGuards: boolean
  /** the scaffolder's own price for this one (erect, strike and the included weeks); null = worked out from the rates */
  quoted: number | null
  /** with a quoted price: what each week past the included ones costs */
  quotedWeekly: number
}

export function newScaffold(id: string, ref: string, kind: ScaffoldKind = 'wall'): ScaffoldItem {
  return {
    id, ref, where: '', kind, lengthM: kind === 'edge' ? 10 : 8, heightM: 5, areaM2: 20, count: 1,
    ladder: kind === 'wall', stair: false, loadingBay: false, netting: false, brickGuards: false, quoted: null, quotedWeekly: 0,
  }
}

export interface ScaffoldLine { id: string; name: string; category: 'materials' | 'plant' | 'subcontractors' | 'other'; unit: string; unitCost: number; qty: number; /** the customer's words for this line */ says: string; /** said only when left out */ quiet?: boolean }
export interface ScaffoldTask { key: string; trade: 'labourer'; task: string; hours: number; basis: string }
export interface ScaffoldInput {
  items: ScaffoldItem[]
  /** how many weeks the scaffold is up, and how many the price includes */
  weeks: number
  includedWeeks: number
  alterations: number
  licence: boolean
  rates: Partial<Record<ScaffoldRateKey, number>>
}
export interface ScaffoldResult { lines: ScaffoldLine[]; labour: ScaffoldTask[]; warnings: string[]; extraWeeks: number; faceM2: number }

const money = (n: number) => +n.toFixed(2)
const n1 = (x: number) => (Math.round(x * 10) / 10).toString()

export function calculateScaffold(input: ScaffoldInput): ScaffoldResult {
  const rate = (k: ScaffoldRateKey): number => {
    const v = input.rates[k] ?? RATES[k]
    if (!(v >= 0)) throw new Error('A rate cannot be negative.')
    return v
  }
  if (!(input.weeks >= 0) || !(input.includedWeeks >= 0) || !(input.alterations >= 0)) throw new Error('The weeks and alterations cannot be negative.')
  const extraWeeks = Math.max(0, Math.ceil(input.weeks - input.includedWeeks))
  const lines: ScaffoldLine[] = []
  const labour: ScaffoldTask[] = []
  const warnings: string[] = []
  let faceM2 = 0, anyHigh = false, anyTempRoof = false
  /** how many scaffolds share each wording, so two alike read "2 × ..." rather than once */
  const howMany = new Map<string, number>()

  for (const it of input.items) {
    const k = SCAFFOLD_KIND_BY_ID[it.kind]
    if (!k) throw new Error(`${it.ref || 'A scaffold'} has no type.`)
    const label = `${it.ref.trim() || k.label}${it.where.trim() ? ` (${it.where.trim()})` : ''}`
    for (const [v, w] of [[it.lengthM, 'length'], [it.heightM, 'height'], [it.areaM2, 'area'], [it.count, 'number'], [it.quotedWeekly, 'weekly price'], [it.quoted ?? 0, 'quoted price']] as [number, string][]) {
      if (!(v >= 0)) throw new Error(`${label}: the ${w} cannot be negative.`)
    }
    const count = Math.round(it.count)
    if (!(count >= 1)) throw new Error(`${label}: the number must be 1 or more.`)
    if ((k.size === 'face' || k.size === 'run') && !(it.lengthM > 0)) throw new Error(`${label}: give its length.`)
    if (k.size === 'face' && !(it.heightM > 0)) throw new Error(`${label}: give its height.`)
    if (k.size === 'area' && !(it.areaM2 > 0)) throw new Error(`${label}: give its area.`)
    const face = k.size === 'face' ? it.lengthM * it.heightM : 0
    faceM2 += face * count
    if (it.heightM > DESIGN_HEIGHT_M && k.size === 'face') anyHigh = true
    if (it.kind === 'temp-roof') anyTempRoof = true
    const where = it.where.trim() ? ` to the ${it.where.trim().toLowerCase().replace(/^the /, '')}` : ''
    const size = k.size === 'face' ? ` ${n1(it.lengthM)}m long × ${n1(it.heightM)}m high` : k.size === 'run' ? ` ${n1(it.lengthM)}m long` : k.size === 'area' ? ` of ${n1(it.areaM2)}m²` : ''
    const says = `${k.says}${size}${where}`
    howMany.set(says, (howMany.get(says) ?? 0) + count)
    const add = (key: string, what: string, category: ScaffoldLine['category'], unit: string, unitCost: number, qty: number, words: string, quiet = false) => {
      if (qty > 0 && unitCost >= 0) lines.push({ id: `${key}|${it.id}`, name: `${label} — ${what}`, category, unit, unitCost: money(unitCost), qty: +qty.toFixed(3), says: words, ...(quiet ? { quiet } : {}) })
    }

    if (it.quoted === 0) warnings.push(`${label}: type your scaffolder's price, nothing is priced for it yet.`)
    if (it.quoted != null) {
      add('quoted', `${k.says}, scaffolder's price (erect, strike and ${input.includedWeeks} weeks)`, 'subcontractors', 'item', it.quoted, it.quoted > 0 ? count : 0, says)
      add('extra', `extra hire past ${input.includedWeeks} weeks`, 'subcontractors', 'wk', it.quotedWeekly, it.quotedWeekly > 0 ? extraWeeks * count : 0, `scaffold hire beyond ${input.includedWeeks} weeks`, true)
    } else if (it.kind === 'tower') {
      add('tower', 'mobile tower hire', 'plant', 'wk', rate('towerWeek'), Math.ceil(input.weeks) * count, says)
      labour.push({ key: `tower|${it.id}`, trade: 'labourer', task: `${label} — put up, move and take down the tower`, hours: 3 * count, basis: `${count} tower${count === 1 ? '' : 's'} × 3h` })
    } else {
      const [main, week, unit, q]: [ScaffoldRateKey, ScaffoldRateKey, string, number] =
        it.kind === 'wall' ? ['wallPerM2', 'wallWeekPerM2', 'm²', face] :
        it.kind === 'chimney' ? ['chimney', 'chimneyWeek', 'nr', 1] :
        it.kind === 'deck' ? ['deckPerM2', 'deckWeekPerM2', 'm²', it.areaM2] :
        it.kind === 'edge' ? ['edgePerM', 'edgeWeekPerM', 'm', it.lengthM] : ['tempRoofPerM2', 'tempRoofWeekPerM2', 'm²', it.areaM2]
      add('erect', `${k.says}: erect and strike, ${input.includedWeeks} weeks included`, 'subcontractors', unit, rate(main), q * count, says)
      add('extra', `extra hire: ${extraWeeks} week${extraWeeks === 1 ? '' : 's'}`, 'subcontractors', unit, rate(week) * extraWeeks, extraWeeks > 0 ? q * count : 0, `scaffold hire beyond ${input.includedWeeks} weeks`, true)
    }
    if (it.ladder && it.kind !== 'tower') add('ladder', 'ladder access', 'subcontractors', 'nr', rate('ladder'), count, 'ladder access')
    if (it.stair) add('stair', 'stair access tower', 'subcontractors', 'nr', rate('stair'), count, 'a stair access tower')
    if (it.loadingBay) add('bay', 'loading bay', 'subcontractors', 'nr', rate('loadingBay'), count, 'a loading bay')
    if (it.netting && face > 0) add('netting', 'debris netting or sheeting', 'subcontractors', 'm²', rate('nettingPerM2'), face * count, 'debris netting')
    if (it.brickGuards && k.size === 'face') add('guards', `brick guards, ${liftsFor(it.heightM)} lift${liftsFor(it.heightM) === 1 ? '' : 's'}`, 'subcontractors', 'm', rate('brickGuardPerM'), it.lengthM * liftsFor(it.heightM) * count, 'brick guards')
  }

  if (input.items.length > 0) {
    if (input.alterations > 0) lines.push({ id: 'alter|job', name: 'Alterations to the scaffold during the job', category: 'subcontractors', unit: 'nr', unitCost: money(rate('alteration')), qty: Math.round(input.alterations), says: 'alterations to the scaffold as the work moves on' })
    if (input.licence) lines.push({ id: 'licence|job', name: 'Council pavement or road licence', category: 'other', unit: 'item', unitCost: money(rate('licence')), qty: 1, says: 'the council licence for scaffold on the pavement or road' })
    if (extraWeeks > 0 && input.items.some(i => i.quoted != null && !(i.quotedWeekly > 0))) warnings.push(`The job runs ${extraWeeks} week${extraWeeks === 1 ? '' : 's'} past what the scaffolder's price includes: put their weekly charge in, or check it is covered.`)
    if (anyHigh) warnings.push(`A scaffold over ${DESIGN_HEIGHT_M}m high may need its own design: check with the scaffolder.`)
    if (anyTempRoof) warnings.push('A temporary roof is designed for the site and the wind: get the scaffolder\'s price before quoting it.')
    if (!input.licence) warnings.push('If any of it stands on the pavement or road, tick the council licence.')
    warnings.push('If a render calculator on this quote has its own scaffold ticked, untick it so scaffold is not priced twice.')
  }
  for (const l of lines) { const n = howMany.get(l.says) ?? 0; if (n > 1 && !l.quiet) l.says = `${n} × ${l.says}` }
  if (input.items.some(i => i.kind === 'tower' && i.quoted == null) && !(input.weeks > 0)) warnings.push('Set how many weeks the tower is hired for: no hire is priced yet.')
  return { lines, labour, warnings, extraWeeks, faceM2: money(faceM2) }
}
