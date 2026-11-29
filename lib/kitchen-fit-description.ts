// The words for the Kitchen Installation calculator on the quote: a short line (printed on the quote) and the full kitchen-by-kitchen description (the "What's included" text). Pure, so they follow the kitchens until
// edited by hand. No imports needed from the engine: the screen passes in each kitchen already worded (its `parts`). A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is
// listed under "Not included" (`cut`).

export interface KitchenDescriptionKitchen {
  /** the kitchen's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  name: string
  /** plain phrases from the engine: "8 base units, 5 wall units, supplied by the client and fitted by us", "7m of laminate worktop, cut and fitted with 1 joint and 2 cut-outs" */
  parts: string[]
  units: number
  worktopLm: number
}
/** the calculator's cost lines (ids: 'key|kitchenId') and the ones unticked in its breakdown */
export interface KitchenCut { ids: readonly string[]; off: ReadonlySet<string> }
export interface KitchenDescriptionInput {
  kitchens: KitchenDescriptionKitchen[]
  anyClientUnits: boolean
  anyStone: boolean
  occupied: boolean
  /** absent = nothing is unticked */
  cut?: KitchenCut
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const withParts = (i: KitchenDescriptionInput) => i.kitchens.filter(k => k.parts.length > 0)

const UNIT_KEY: Record<string, string> = { 'base unit': 'unit-base', 'wall unit': 'unit-wall', 'tall unit': 'unit-tall', 'corner base unit': 'unit-cornerBase', 'corner wall unit': 'unit-cornerWall' }
const ITEMS: [string, string][] = [
  ['unit-base', 'the base units'], ['unit-wall', 'the wall units'], ['unit-tall', 'the tall units'], ['unit-cornerBase', 'the corner base units'], ['unit-cornerWall', 'the corner wall units'], ['unitspc', 'the kitchen units'],
  ['worktop', 'the worktop'], ['cutouts', 'the worktop cut-outs'], ['jointkit', 'worktop jointing kits'], ['upstand', 'the upstand'], ['plinth', 'the plinth'], ['cornice', 'cornice and pelmet'], ['endpanel', 'end panels'],
  ['handles', 'handles'], ['skip', 'disposal of the packaging and offcuts'],
]

type Kind = 'units' | 'worktop' | 'upstand' | 'plinth' | 'cornice' | 'endpanel' | 'handles' | 'other'
function kindOf(p: string): Kind {
  if (/^\d+ (corner )?(base|wall|tall) units?\b/.test(p)) return 'units'
  if (/m of (laminate|solid timber|quartz or granite) worktop/.test(p)) return 'worktop'
  if (p.endsWith('of upstand')) return 'upstand'
  if (p.endsWith('of plinth')) return 'plinth'
  if (p.endsWith('of cornice and pelmet')) return 'cornice'
  if (/^\d+ end panels?$/.test(p)) return 'endpanel'
  if (/^\d+ handles fitted/.test(p)) return 'handles'
  return 'other'
}

type Gone = (key: string) => boolean
/** One phrase of a kitchen with what is unticked taken out ([] = nothing of it is priced) */
function keepPart(p: string, has: Gone, gone: Gone): string[] {
  const kind = kindOf(p)
  if (kind === 'other') return [p]
  if (kind === 'units') {
    if (has('unitspc')) return gone('unitspc') ? [] : [p]
    const tail = ', supplied and fitted'
    if (!p.endsWith(tail)) return [p]          // the client's own units: nothing of them is a cost line
    const kinds = p.slice(0, -tail.length).split(', ').filter(x => !gone(UNIT_KEY[x.replace(/^\d+ /, '').replace(/s$/, '')] ?? ''))
    return kinds.length ? [`${kinds.join(', ')}${tail}`] : []
  }
  if (gone(kind)) return []
  if (kind === 'worktop' && gone('jointkit')) return [p.replace(/ with \d+ joints? and /, ' with ').replace(/ with \d+ joints?/, '')]
  return [p]
}

function priced(i: KitchenDescriptionInput) {
  const base = { kitchens: withParts(i), unitsGone: false, worktopGone: false, plinthGone: false, trimsGone: false, stoneGone: false, notIncluded: [] as string[] }
  const c = i.cut
  if (!c || !c.ids.some(id => c.off.has(id))) return base
  const has = (k: KitchenDescriptionKitchen, key: string) => !!k.id && c.ids.includes(`${key}|${k.id}`)
  const gone = (k: KitchenDescriptionKitchen, key: string) => has(k, key) && c.off.has(`${key}|${k.id}`)
  const kitchens = i.kitchens.map(k => {
    const parts = k.parts.flatMap(p => keepPart(p, key => has(k, key), key => gone(k, key)))
    const units = parts.find(p => kindOf(p) === 'units')
    const hadUnits = k.parts.find(p => kindOf(p) === 'units')
    // the count on the quote line: only the units that are still named
    const count = !hadUnits || units === hadUnits ? k.units : units ? units.split(', ').reduce((s, x) => s + (/ units?$/.test(x) ? parseInt(x, 10) : 0), 0) : 0
    const worktopOff = k.parts.some(p => kindOf(p) === 'worktop') && !parts.some(p => kindOf(p) === 'worktop')
    return { ...k, parts, units: count, worktopLm: worktopOff ? 0 : k.worktopLm }
  }).filter(k => k.parts.length > 0)
  /** a kind of thing was in the kitchens and none of it is left */
  const lost = (test: (p: string) => boolean) => i.kitchens.some(k => k.parts.some(test)) && !kitchens.some(k => k.parts.some(test))
  const notIncluded: string[] = []
  for (const [key, words] of ITEMS) {
    const had = i.kitchens.filter(k => has(k, key))
    const off = had.filter(k => gone(k, key))
    if (off.length) notIncluded.push(off.length === had.length ? words : `${words} (${off.map(k => k.name).join(', ')})`)
  }
  return {
    kitchens, notIncluded,
    unitsGone: lost(p => kindOf(p) === 'units'), worktopGone: lost(p => kindOf(p) === 'worktop'), plinthGone: lost(p => kindOf(p) === 'plinth'),
    trimsGone: lost(p => kindOf(p) === 'cornice' || kindOf(p) === 'endpanel'), stoneGone: lost(p => p.includes('quartz or granite worktop')),
  }
}

export function describeKitchenShort(i: KitchenDescriptionInput): string {
  const ks = priced(i).kitchens
  if (ks.length === 0) return 'Kitchen installation.'
  return `Kitchen installation: ${list(ks.map(k => `${k.name}${k.units > 0 || k.worktopLm > 0 ? ` (${[k.units > 0 && `${k.units} unit${k.units === 1 ? "" : "s"}`, k.worktopLm > 0 && `${k.worktopLm}m of worktop`].filter(Boolean).join(", ")})` : ""}`))}.`
}

export function describeKitchen(i: KitchenDescriptionInput): string {
  const p = priced(i)
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}the sink, tap and appliance plumbing, the wiring and gas connections, ducting for an extractor, the splashback tiling, taking out the old kitchen, floor finishes, painting and decorating, or making good.`
  if (p.kitchens.length === 0) return p.notIncluded.length ? notIncluded : 'Kitchen installation.'
  const middle = [!p.worktopGone && 'the worktops', !p.plinthGone && 'plinth', !p.trimsGone && 'finishing trims'].filter(Boolean) as string[]
  if (p.worktopGone && middle.length) middle[0] = `the ${middle[0]}`
  const doing = [!p.unitsGone && 'the units set out, levelled and fixed to the walls and floor', list(middle), 'the appliances fitted into their housings'].filter(Boolean) as string[]
  const sentence = doing.length === 1 ? doing[0] : `${doing.slice(0, -1).join(', ')}, and ${doing[doing.length - 1]}`
  const lines: string[] = [`${p.unitsGone ? 'Kitchen work below' : 'Fit the kitchen below'}: ${sentence}.`]
  for (const k of p.kitchens) lines.push(`${k.name}: ${k.parts.join('; ')}.`)
  if (i.anyClientUnits) lines.push('Where the units are delivered by the client or the supplier, we fit them as delivered: every part is to be checked on delivery, and a missing or damaged part can delay the fitting.')
  if (i.anyStone && !p.stoneGone) lines.push('A stone worktop is templated once the units are fitted and levelled, and is made and fitted by a specialist a week or two later.')
  if (i.occupied) lines.push('The house is lived in: floors and furniture are protected and the work is cleared up each day.')
  lines.push(notIncluded)
  return lines.join('\n')
}
