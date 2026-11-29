// The words for the Fitted Furniture & Wardrobes calculator on the quote: a short line (printed on the quote) and the full run-by-run description (the "What's included" text). Pure, so they follow the runs until edited by
// hand. No imports needed from the engine: the screen passes in each run already worded (its `parts`). A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is listed under
// "Not included" (`cut`).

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
export interface FurnCut { ids: readonly string[]; off: ReadonlySet<string> }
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
  const base = { runs: withParts(i), supplyOff: false, doorsOff: false, notIncluded: [] as string[] }
  const c = i.cut
  if (!c || !c.ids.some(id => c.off.has(id))) return base
  const has = (r: FurnDescriptionRun, key: string) => !!r.id && c.ids.includes(`${key}|${r.id}`)
  const gone = (r: FurnDescriptionRun, key: string) => has(r, key) && c.off.has(`${key}|${r.id}`)
  const runs = i.runs.map(r => ({ ...r, parts: keepParts(r.parts, key => gone(r, key)) })).filter(r => r.parts.length > 0)
  const notIncluded: string[] = []
  for (const [key, words] of ITEMS) {
    const had = i.runs.filter(r => has(r, key))
    const off = had.filter(r => gone(r, key))
    if (off.length) notIncluded.push(off.length === had.length ? words : `${words} (${off.map(nameOf).join(', ')})`)
  }
  const doorLines = c.ids.filter(id => id.startsWith('doors|'))
  return {
    runs, notIncluded,
    // a run still listed with its carcass or its doors unticked: "supply and fit" would promise them
    supplyOff: i.runs.some(r => runs.some(x => x.id === r.id) && (gone(r, 'board') || gone(r, 'doors'))),
    doorsOff: doorLines.length > 0 && doorLines.every(id => c.off.has(id)),
  }
}

export function describeFurnShort(i: FurnDescriptionInput): string {
  const p = priced(i)
  if (p.runs.length === 0) return p.notIncluded.length ? 'Joinery work: see what is not included.' : 'Fitted furniture and wardrobes.'
  return `Fitted furniture: ${list(p.runs.map(r => `${nameOf(r)}`))}.`
}

export function describeFurn(i: FurnDescriptionInput): string {
  const p = priced(i)
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}painting or spraying, lights or sockets inside, taking out any old furniture, or making good the walls and floor.`
  if (p.runs.length === 0) return p.notIncluded.length ? notIncluded : 'Fitted furniture and wardrobes.'
  const lines: string[] = [p.supplyOff
    ? 'The fitted furniture below is scribed to the walls, floor and ceiling and fixed to the structure.'
    : 'Supply and fit the fitted furniture below, scribed to the walls, floor and ceiling and fixed to the structure.']
  for (const r of p.runs) lines.push(`${nameOf(r)}: ${r.parts.join('; ')}.`)
  if (i.anyClientSupplied) lines.push('Where the client or the supplier delivers the furniture, we fit it as delivered: every part and the size of the space are to be checked before work starts.')
  if (i.anySite) lines.push(p.doorsOff
    ? 'Furniture built on site is made from the sizes of the space as measured.'
    : 'Furniture built on site is made from the sizes of the space as measured: the doors and the finish are supplied ready for painting unless stated.')
  if (i.occupied) lines.push('The house is lived in: floors and furniture are protected and the work is cleared up each day.')
  lines.push(notIncluded)
  return lines.join('\n')
}
