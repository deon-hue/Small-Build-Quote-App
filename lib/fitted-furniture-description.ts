// The words for the Fitted Furniture & Wardrobes calculator on the quote: a short line (printed on the quote) and the full run-by-run description (the "What's included" text). Pure, so they follow the runs until edited by
// hand. No imports needed from the engine: the screen passes in each run already worded (its `parts`). A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is listed under
// "Not included" (`cut`). With the carpenter's labour still priced, an unticked material is only its SUPPLY: we still fit it, and the supply is listed as not included (`cut.supply`). Furniture the client or the
// supplier delivers is never called our supply, and only furniture that can be painted is said to come ready for painting.

export interface FurnDescriptionRun {
  /** the run's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  ref: string
  location: string
  /** plain phrases from the engine: "fitted wardrobe with hinged doors, 2.40m wide ... built on site in melamine-faced board", "a plinth and a scribed filler to the ceiling" */
  parts: string[]
  name: string
}
/** the calculator's cost lines (ids: 'key|runId') and the ones unticked in its breakdown */
export interface FurnCut {
  ids: readonly string[]; off: ReadonlySet<string>
  /** the unticked material lines whose work is still priced: we still fit them, only the supply is left out */
  supply?: ReadonlySet<string>
}
export interface FurnDescriptionInput {
  runs: FurnDescriptionRun[]
  anyClientSupplied: boolean
  anySite: boolean
  occupied: boolean
  /** absent = nothing is unticked */
  cut?: FurnCut
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const withParts = (i: FurnDescriptionInput) => i.runs.filter(r => r.parts.length > 0)
const nameOf = (r: FurnDescriptionRun) => `${r.ref.trim() || r.name}${r.location.trim() ? ` (${r.location.trim()})` : ''}`

const ITEMS: [string, string][] = [
  ['board', 'the carcass board and shelves'], ['back', 'the back panel'], ['rail', 'the hanging rails'], ['drawer', 'the drawers'], ['doors', 'the doors'], ['plinth', 'the plinth'], ['filler', 'the ceiling filler'],
  ['kit', 'the kit system'], ['handles', 'the handles'],
]
/** supply words that are more than one thing */
const PLURAL = new Set(['board', 'rail', 'drawer', 'doors', 'handles'])
/** the engine's words for how a run is made */
const isSite = (r: FurnDescriptionRun) => (r.parts[0] ?? '').includes(' built on site in ')
const isDelivered = (r: FurnDescriptionRun) => (r.parts[0] ?? '').includes('supplied by the client or the supplier')
/** a run built on site that can be painted: not melamine-faced board (it comes finished) and not mirrored doors */
const paintable = (r: FurnDescriptionRun) => { const p = r.parts[0] ?? ''; return !p.includes('built on site in melamine-faced board') && !/mirrored (hinged|sliding|bi-fold) doors/.test(p) }

/** A run's phrases with what is unticked taken out ([] = nothing of it is priced) */
function keepParts(parts: string[], gone: (key: string) => boolean): string[] {
  const [main = '', ...rest] = parts
  if (main.includes('a bought kit system') && gone('kit')) return []
  let out = main
  if (main.includes(' built on site in ')) {
    if (gone('board')) out = out.replace(/ built on site in (MDF|birch plywood|melamine-faced board)/, ' built on site').replace(/ and \d+ (shelf|shelves) to a bay/, '').replace(', and open shelves', '')
    if (gone('rail')) out = out.replace(', a hanging rail in each', '')
    if (gone('drawer')) out = out.replace(/, \d+ drawers?(?=,|$)/, '')
    if (gone('doors')) out = out.replace(/, and \d+ [a-z-]+ (hinged|sliding|bi-fold) doors$/, '').replace(/^(fitted wardrobe) with (hinged|sliding) doors/, '$1')
  }
  const extras = rest.flatMap(p => {
    const left = [p.includes('a plinth') && !gone('plinth') && 'a plinth', p.includes('a scribed filler to the ceiling') && !gone('filler') && 'a scribed filler to the ceiling'].filter(Boolean) as string[]
    return left.length ? [list(left)] : []
  })
  return [out, ...extras]
}

function priced(i: FurnDescriptionInput) {
  const c = i.cut
  const supplied = new Set(c ? c.ids.filter(id => c.off.has(id) && c.supply?.has(id)) : [])
  // what is not in the price at all (an unticked material we still fit is not "gone")
  const out = new Set(c ? [...c.off].filter(id => !supplied.has(id)) : [])
  const has = (r: FurnDescriptionRun, key: string) => !!c && !!r.id && c.ids.includes(`${key}|${r.id}`)
  const gone = (r: FurnDescriptionRun, key: string) => has(r, key) && out.has(`${key}|${r.id}`)
  const theirs = (r: FurnDescriptionRun, key: string) => has(r, key) && supplied.has(`${key}|${r.id}`)
  const runs = c && c.ids.some(id => out.has(id)) ? i.runs.map(r => ({ ...r, parts: keepParts(r.parts, key => gone(r, key)) })).filter(r => r.parts.length > 0) : withParts(i)
  const notIncluded: string[] = [], supplyOnly: string[] = [], shortSupply: string[] = []
  for (const [key, words] of ITEMS) {
    const had = i.runs.filter(r => has(r, key))
    const off = had.filter(r => gone(r, key))
    if (off.length) notIncluded.push(off.length === had.length ? words : `${words} (${off.map(nameOf).join(', ')})`)
    const unsupplied = had.filter(r => theirs(r, key))
    if (unsupplied.length) {
      supplyOnly.push(`the supply of ${words}${unsupplied.length === had.length ? '' : ` for ${unsupplied.map(nameOf).join(', ')}`} (we ${PLURAL.has(key) ? 'fit them' : 'fit it'})`)
      shortSupply.push(words)
    }
  }
  const doorLines = c ? c.ids.filter(id => id.startsWith('doors|')) : []
  // the runs as the engine worded them, for the ones still listed
  const asMade = runs.map(r => i.runs.find(x => (r.id ? x.id === r.id : x.ref === r.ref)) ?? r)
  const site = asMade.filter(isSite)
  return {
    runs: runs.map(r => (theirs(r, 'kit') ? { ...r, parts: r.parts.map(p => p.replace('a bought kit system and fitted by us', 'a bought kit system (supply not included) fitted by us')) } : r)),
    notIncluded: [...supplyOnly, ...notIncluded], shortSupply, anySupply: supplied.size > 0,
    // a run still listed with its carcass or its doors unticked: "supply and fit" would promise them
    supplyOff: i.runs.some(r => runs.some(x => x.id === r.id) && (gone(r, 'board') || gone(r, 'doors'))),
    doorsOff: doorLines.length > 0 && doorLines.every(id => out.has(id)),
    delivered: asMade.filter(isDelivered).length,
    site,
    /** the built-on-site runs that really come ready for painting (and whose board and doors we supply) */
    ready: site.filter(r => paintable(r) && !theirs(r, 'board') && !theirs(r, 'doors')),
  }
}

export function describeFurnShort(i: FurnDescriptionInput): string {
  const p = priced(i)
  if (p.runs.length === 0) return p.notIncluded.length ? 'Joinery work: see what is not included.' : 'Fitted furniture and wardrobes.'
  const supply = p.shortSupply.length ? ` (supply of ${p.shortSupply.length > 3 ? 'some materials' : list(p.shortSupply)} not included)` : ''
  return `Fitted furniture: ${list(p.runs.map(r => `${nameOf(r)}`))}${supply}.`
}

export function describeFurn(i: FurnDescriptionInput): string {
  const p = priced(i)
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}painting or spraying, lights or sockets inside, taking out any old furniture, or making good the walls and floor.`
  if (p.runs.length === 0) return p.notIncluded.length ? notIncluded : 'Fitted furniture and wardrobes.'
  const fixed = 'scribed to the walls, floor and ceiling and fixed to the structure.'
  const head = p.anySupply ? `Fit the fitted furniture below, ${fixed}`
    : p.supplyOff ? `The fitted furniture below is ${fixed}`
      : p.delivered === p.runs.length ? `Fit the fitted furniture below, delivered by the client or the supplier, ${fixed}`
        : p.delivered > 0 ? `Supply and fit the fitted furniture below (fit only what the client or the supplier delivers), ${fixed}`
          : `Supply and fit the fitted furniture below, ${fixed}`
  const lines: string[] = [head]
  for (const r of p.runs) lines.push(`${nameOf(r)}: ${r.parts.join('; ')}.`)
  if (i.anyClientSupplied) lines.push('Where the client or the supplier delivers the furniture, we fit it as delivered: every part and the size of the space are to be checked before work starts.')
  if (i.anySite) {
    const made = 'Furniture built on site is made from the sizes of the space as measured'
    const all = p.site.length > 0 && p.ready.length === p.site.length
    lines.push(p.doorsOff || p.ready.length === 0 ? `${made}.`
      : all ? `${made}: the doors and the finish are supplied ready for painting unless stated.`
        : `${made}: the doors and the finish of ${list(p.ready.map(nameOf))} are supplied ready for painting unless stated.`)
  }
  if (i.occupied) lines.push('The house is lived in: floors and furniture are protected and the work is cleared up each day.')
  lines.push(notIncluded)
  return lines.join('\n')
}
