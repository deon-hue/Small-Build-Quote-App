// The words for the Kitchen Installation calculator on the quote: a short line (printed on the quote) and the full kitchen-by-kitchen description (the "What's included" text). Pure, so they follow the kitchens until
// edited by hand. No imports needed from the engine: the screen passes in each kitchen already worded (its `parts`). A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is
// listed under "Not included" (`cut`). With the fitter's labour still priced, an unticked material is only its SUPPLY: we still fit it, and the supply is listed as not included (`cut.supply`). The opening names only
// what there is, and a stone worktop by others is never said to be made or fitted by us.

export interface KitchenDescriptionKitchen {
  /** the kitchen's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  name: string
  /** plain phrases from the engine: "8 base units, 5 wall units, supplied by the client and fitted by us", "7m of laminate worktop, cut and fitted with 1 joint and 2 cut-outs" */
  parts: string[]
  units: number
  worktopLm: number
  /** no fitting time is priced for this kitchen (it has no units and no worktop): appliances and the sink are not claimed, and anything else is a supply only */
  unpricedFit?: boolean
}
/** the calculator's cost lines (ids: 'key|kitchenId') and the ones unticked in its breakdown */
export interface KitchenCut {
  ids: readonly string[]; off: ReadonlySet<string>
  /** the unticked material lines whose work is still priced: we still fit them, only the supply is left out */
  supply?: ReadonlySet<string>
}
export interface KitchenDescriptionInput {
  kitchens: KitchenDescriptionKitchen[]
  anyClientUnits: boolean
  anyStone: boolean
  occupied: boolean
  /** absent = nothing is unticked */
  cut?: KitchenCut
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

const UNIT_KEY: Record<string, string> = { 'base unit': 'unit-base', 'wall unit': 'unit-wall', 'tall unit': 'unit-tall', 'corner base unit': 'unit-cornerBase', 'corner wall unit': 'unit-cornerWall' }
const ITEMS: [string, string][] = [
  ['unit-base', 'the base units'], ['unit-wall', 'the wall units'], ['unit-tall', 'the tall units'], ['unit-cornerBase', 'the corner base units'], ['unit-cornerWall', 'the corner wall units'], ['unitspc', 'the kitchen units'],
  ['worktop', 'the worktop'], ['cutouts', 'the worktop cut-outs'], ['jointkit', 'worktop jointing kits'], ['upstand', 'the upstand'], ['plinth', 'the plinth'], ['cornice', 'cornice and pelmet'], ['endpanel', 'end panels'],
  ['handles', 'handles'], ['skip', 'disposal of the packaging and offcuts'],
]
/** supply words that are more than one thing */
const PLURAL = new Set(['unit-base', 'unit-wall', 'unit-tall', 'unit-cornerBase', 'unit-cornerWall', 'unitspc', 'jointkit', 'cornice', 'endpanel', 'handles'])

type Kind = 'units' | 'worktop' | 'upstand' | 'plinth' | 'cornice' | 'endpanel' | 'handles' | 'appliances' | 'sink' | 'other'
function kindOf(p: string): Kind {
  if (/^\d+ (corner )?(base|wall|tall) units?\b/.test(p)) return 'units'
  if (/m of (laminate|solid timber|quartz or granite) worktop/.test(p)) return 'worktop'
  if (p.endsWith('of upstand')) return 'upstand'
  if (p.endsWith('of plinth')) return 'plinth'
  if (p.endsWith('of cornice and pelmet')) return 'cornice'
  if (/^\d+ end panels?$/.test(p)) return 'endpanel'
  if (/^\d+ handles fitted/.test(p)) return 'handles'
  if (p.startsWith('appliances fitted into their housings')) return 'appliances'
  if (p.startsWith('the sink set in its cut-out')) return 'sink'
  return 'other'
}
/** a stone worktop that someone else makes and fits */
const byOthers = (p: string) => p.includes('quartz or granite worktop (by others)')
const specialist = (p: string) => p.includes('worktop templated, made and fitted by a specialist')

type Gone = (key: string) => boolean
/** One phrase of a kitchen with what is unticked taken out ([] = nothing of it is priced) */
function keepPart(p: string, has: Gone, gone: Gone): string[] {
  const kind = kindOf(p)
  if (kind === 'other' || kind === 'appliances' || kind === 'sink') return [p]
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
/** One phrase of a kitchen we fit but do not supply (`supplied` says which of its material lines are like that) */
function supplyPart(p: string, supplied: Gone): string {
  const kind = kindOf(p)
  if (kind === 'units') {
    if (supplied('unitspc')) return p.replace(' (the units are a provisional sum)', ' (supply not included)')
    if (!p.endsWith(', supplied and fitted')) return p
    const kinds = p.slice(0, -', supplied and fitted'.length).split(', ')
    const theirs = kinds.filter(x => supplied(UNIT_KEY[x.replace(/^\d+ /, '').replace(/s$/, '')] ?? ''))
    if (theirs.length === 0) return p
    const which = theirs.length === kinds.length ? '' : ` of the ${list(theirs.map(x => `${x.replace(/^\d+ /, '').replace(/s$/, '')}s`))}`
    return `${kinds.join(', ')}, fitted (supply${which} not included)`
  }
  if (kind === 'handles' && supplied('handles')) return p.replace(' (supplied by us)', '')
  if (kind === 'worktop' && supplied('worktop')) return `${p} (supply not included)`
  return p
}

function priced(i: KitchenDescriptionInput) {
  const c = i.cut
  const supplied = new Set(c ? c.ids.filter(id => c.off.has(id) && c.supply?.has(id)) : [])
  // what is not in the price at all (an unticked material we still fit is not "gone")
  const out = new Set(c ? [...c.off].filter(id => !supplied.has(id)) : [])
  const anyGone = !!c && c.ids.some(id => out.has(id))
  const has = (k: KitchenDescriptionKitchen, key: string) => !!c && !!k.id && c.ids.includes(`${key}|${k.id}`)
  const gone = (k: KitchenDescriptionKitchen, key: string) => has(k, key) && out.has(`${key}|${k.id}`)
  const notFitted: { words: string; name: string }[] = []
  const stoneTheirs: string[] = []
  const worded = i.kitchens.map(k => {
    let parts = anyGone ? k.parts.flatMap(p => keepPart(p, key => has(k, key), key => gone(k, key))) : k.parts
    if (k.unpricedFit) {
      // nothing is priced to fit it: appliances and the sink are not claimed, and any materials are a supply only
      if (parts.some(p => kindOf(p) === 'appliances')) notFitted.push({ words: 'fitting the appliances', name: k.name })
      if (parts.some(p => kindOf(p) === 'sink')) notFitted.push({ words: 'setting the sink', name: k.name })
      parts = parts.filter(p => kindOf(p) !== 'appliances' && kindOf(p) !== 'sink').map(p => (['upstand', 'plinth', 'cornice', 'endpanel'].includes(kindOf(p)) ? `${p} (supply only: fitting not included)` : p))
    }
    const units = k.unpricedFit ? undefined : parts.find(p => kindOf(p) === 'units')
    const hadUnits = k.parts.find(p => kindOf(p) === 'units')
    // the count on the quote line: only the units that are still named
    const count = !hadUnits || units === hadUnits ? k.units : units ? units.split(', ').reduce((s, x) => s + (/ units?$/.test(x) ? parseInt(x, 10) : 0), 0) : 0
    const worktopOff = k.parts.some(p => kindOf(p) === 'worktop') && !parts.some(p => kindOf(p) === 'worktop')
    if (parts.some(byOthers)) stoneTheirs.push(k.name)
    const theirs = parts.map(p => supplyPart(p, key => has(k, key) && supplied.has(`${key}|${k.id}`)))
    return { ...k, parts: theirs, units: count, worktopLm: worktopOff ? 0 : k.worktopLm }
  })
  const kitchens = worded.filter(k => k.parts.length > 0)
  /** a kind of thing was in the kitchens and none of it is left */
  const lost = (test: (p: string) => boolean) => i.kitchens.some(k => k.parts.some(test)) && !kitchens.some(k => k.parts.some(test))
  const notIncluded: string[] = [], supplyOnly: string[] = [], shortSupply: string[] = []
  for (const [key, words] of ITEMS) {
    const had = i.kitchens.filter(k => has(k, key))
    const off = had.filter(k => gone(k, key))
    if (off.length) notIncluded.push(off.length === had.length ? words : `${words} (${off.map(k => k.name).join(', ')})`)
    const unsupplied = had.filter(k => supplied.has(`${key}|${k.id}`))
    if (unsupplied.length) {
      supplyOnly.push(`the supply of ${words}${unsupplied.length === had.length ? '' : ` in ${list(unsupplied.map(k => k.name))}`} (we ${PLURAL.has(key) ? 'fit them' : 'fit it'})`)
      shortSupply.push(words)
    }
  }
  const among = (names: string[]) => (i.kitchens.length > 1 ? ` (${names.join(', ')})` : '')
  for (const words of [...new Set(notFitted.map(x => x.words))]) notIncluded.push(`${words}${among(notFitted.filter(x => x.words === words).map(x => x.name))}`)
  if (stoneTheirs.length) notIncluded.push(`the stone worktop by others${among(stoneTheirs)}`)
  /** a kind of thing that is fitted: in a kitchen that has its fitting priced */
  const fitted = (test: (p: string) => boolean) => kitchens.some(k => !k.unpricedFit && k.parts.some(test))
  return {
    kitchens, notIncluded: [...supplyOnly, ...notIncluded], shortSupply,
    unitsGone: lost(p => kindOf(p) === 'units'),
    units: fitted(p => kindOf(p) === 'units'), worktops: fitted(p => kindOf(p) === 'worktop' && !byOthers(p)), plinth: fitted(p => kindOf(p) === 'plinth'),
    trims: fitted(p => kindOf(p) === 'cornice' || kindOf(p) === 'endpanel'), appliances: fitted(p => kindOf(p) === 'appliances'),
    stone: kitchens.some(k => k.parts.some(specialist)),
  }
}

export function describeKitchenShort(i: KitchenDescriptionInput): string {
  const p = priced(i)
  const ks = p.kitchens
  if (ks.length === 0) return 'Kitchen installation.'
  const supply = p.shortSupply.length ? ` (supply of ${p.shortSupply.length > 3 ? 'the units and fittings' : list(p.shortSupply)} not included)` : ''
  return `Kitchen installation: ${list(ks.map(k => `${k.name}${k.units > 0 || k.worktopLm > 0 ? ` (${[k.units > 0 && `${k.units} unit${k.units === 1 ? "" : "s"}`, k.worktopLm > 0 && `${k.worktopLm}m of worktop${k.parts.some(byOthers) ? ' by others' : ''}`].filter(Boolean).join(", ")})` : ""}`))}${supply}.`
}

export function describeKitchen(i: KitchenDescriptionInput): string {
  const p = priced(i)
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}the sink, tap and appliance plumbing, the wiring and gas connections, ducting for an extractor, the splashback tiling, taking out the old kitchen, floor finishes, painting and decorating, or making good.`
  if (p.kitchens.length === 0) return p.notIncluded.length ? notIncluded : 'Kitchen installation.'
  const middle = [p.worktops && 'the worktops', p.plinth && 'plinth', p.trims && 'finishing trims'].filter(Boolean) as string[]
  if (!p.worktops && middle.length) middle[0] = `the ${middle[0]}`
  const doing = [p.units && 'the units set out, levelled and fixed to the walls and floor', list(middle), p.appliances && 'the appliances fitted into their housings'].filter(Boolean) as string[]
  const sentence = doing.length === 1 ? doing[0] : `${doing.slice(0, -1).join(', ')}, and ${doing[doing.length - 1]}`
  const lines: string[] = [doing.length === 0 ? 'Kitchen work below.' : `${p.unitsGone ? 'Kitchen work below' : 'Fit the kitchen below'}: ${sentence}.`]
  for (const k of p.kitchens) lines.push(`${k.name}: ${k.parts.join('; ')}.`)
  if (i.anyClientUnits) lines.push('Where the units are delivered by the client or the supplier, we fit them as delivered: every part is to be checked on delivery, and a missing or damaged part can delay the fitting.')
  if (i.anyStone && p.stone) lines.push('A stone worktop is templated once the units are fitted and levelled, and is made and fitted by a specialist a week or two later.')
  if (i.occupied) lines.push('The house is lived in: floors and furniture are protected and the work is cleared up each day.')
  lines.push(notIncluded)
  return lines.join('\n')
}
