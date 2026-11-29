// The words for the Boxing-in, Shelving & Second Fix calculator on the quote: a short line (printed on the quote) and the full item-by-item description (the "What's included" text). Pure, so they follow the items until
// edited by hand. No imports needed from the engine: the screen passes in each item already worded (its `parts`). A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is
// listed under "Not included" (`cut`).

export interface SecondFixDescriptionItem {
  /** the item's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  ref: string
  location: string
  /** plain phrases from the engine: "3m of boxing in moisture-resistant MDF on a timber frame, 450mm girth with 1 access panel" */
  parts: string[]
  name: string
}
/** the calculator's cost lines (ids: 'key|itemId') and the ones unticked in its breakdown */
export interface SecondFixCut { ids: readonly string[]; off: ReadonlySet<string> }
export interface SecondFixDescriptionInput {
  items: SecondFixDescriptionItem[]
  anyClientSupplied: boolean
  occupied: boolean
  /** absent = nothing is unticked */
  cut?: SecondFixCut
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const withParts = (i: SecondFixDescriptionInput) => i.items.filter(x => x.parts.length > 0)
const nameOf = (x: SecondFixDescriptionItem) => `${x.ref.trim() || x.name}${x.location.trim() ? ` (${x.location.trim()})` : ''}`

type Gone = (key: string) => boolean
/** One item's phrase with what is unticked taken out ([] = nothing of it is priced) */
function keepPart(p: string, has: Gone, gone: Gone): string[] {
  if (p.includes('of boxing in ')) {
    if (gone('board') && gone('battens')) return []
    let out = p
    if (gone('board')) out = out.replace(/of boxing in .*? on a timber frame/, 'of boxing on a timber frame')
    if (gone('battens')) out = out.replace(' on a timber frame', '')
    if (gone('access')) out = out.replace(/ with \d+ access panels?/, '')
    return [out]
  }
  if (p.includes('of steel beam cased')) return gone('board') ? [] : [gone('battens') ? p.replace(' on a timber frame', '') : p]
  if (/^\d+ (shelf|shelves) /.test(p)) {
    if (gone('shelf')) return []
    let out = p
    if (gone('bracket')) out = out.replace(/, (on brackets|floating on concealed brackets)/, '')
    if (gone('battens')) out = out.replace(', on battens in an alcove', '')
    return [out]
  }
  if (/^\d+ bath panels? framed/.test(p)) return gone('panel') ? [] : [gone('access') ? p.replace(' with an access panel', '') : p]
  if (/^\d+ radiator covers? /.test(p)) return gone('cover') ? [] : [p]
  if (/^\d+ loft hatch(es)? /.test(p)) {
    const n = parseInt(p, 10)
    if (gone('hatch')) return has('ladder') && !gone('ladder') ? [`${n} loft ladder${n === 1 ? '' : 's'}`] : []
    return [gone('ladder') ? p.replace(' with a ladder', '') : p]
  }
  if (/^\d+ items? of ironmongery/.test(p)) return gone('iron') ? [] : [p]
  return [gone('allowance') ? p.replace(' with a materials allowance', '') : p]
}

/** the plain words for an unticked line of an item (the same key means different things on different items) */
function leftOutWords(key: string, part: string): string {
  const boxing = part.includes('of boxing in '), steel = part.includes('of steel beam cased')
  switch (key) {
    case 'battens': return boxing || steel ? 'the timber frame' : 'the support battens'
    case 'board': return steel ? 'the fire-resisting casing to the steel' : 'the boxing board'
    case 'access': return 'access panels'
    case 'shelf': return 'the shelf boards'
    case 'bracket': return 'the shelf brackets'
    case 'panel': return 'the bath panel'
    case 'cover': return 'the radiator cover'
    case 'hatch': return 'the loft hatch'
    case 'ladder': return 'the loft ladder'
    case 'iron': return 'the ironmongery'
    case 'allowance': return 'a materials allowance'
    default: return ''
  }
}
const KEYS = ['battens', 'board', 'access', 'shelf', 'bracket', 'panel', 'cover', 'hatch', 'ladder', 'iron', 'allowance']

function priced(i: SecondFixDescriptionInput) {
  const base = { items: withParts(i), supplyOff: false, notIncluded: [] as string[] }
  const c = i.cut
  if (!c || !c.ids.some(id => c.off.has(id))) return base
  const has = (x: SecondFixDescriptionItem, key: string) => !!x.id && c.ids.includes(`${key}|${x.id}`)
  const gone = (x: SecondFixDescriptionItem, key: string) => has(x, key) && c.off.has(`${key}|${x.id}`)
  const items = i.items.map(x => ({ ...x, parts: x.parts.flatMap(p => keepPart(p, key => has(x, key), key => gone(x, key))) })).filter(x => x.parts.length > 0)
  const said = new Map<string, { had: number; off: string[] }>()
  for (const key of KEYS) for (const x of i.items) {
    if (!has(x, key)) continue
    const words = leftOutWords(key, x.parts[0] ?? '')
    const entry = said.get(words) ?? { had: 0, off: [] }
    entry.had++
    if (gone(x, key)) entry.off.push(nameOf(x))
    said.set(words, entry)
  }
  const notIncluded = [...said].filter(([, e]) => e.off.length > 0).map(([words, e]) => (e.off.length === e.had ? words : `${words} (${e.off.join(', ')})`))
  return {
    items, notIncluded,
    // an item still listed with some of its materials unticked: "supply and fit" would promise them
    supplyOff: i.items.some(x => items.some(y => y.id === x.id) && KEYS.some(key => gone(x, key))),
  }
}

export function describeSecondFixShort(i: SecondFixDescriptionInput): string {
  const p = priced(i)
  if (p.items.length === 0) return p.notIncluded.length ? 'Joinery work: see what is not included.' : 'Boxing-in, shelving and second-fix carpentry.'
  return `Boxing-in, shelving and second-fix carpentry: ${list(p.items.map(nameOf))}.`
}

export function describeSecondFix(i: SecondFixDescriptionInput): string {
  const p = priced(i)
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}the plumbing or wiring behind any boxing, painting or decorating, or making good the plaster or the floor.`
  if (p.items.length === 0) return p.notIncluded.length ? notIncluded : 'Boxing-in, shelving and second-fix carpentry.'
  const lines: string[] = [p.supplyOff
    ? 'The carpentry below is scribed to the walls and fixed to the structure.'
    : 'Supply and fit the carpentry below, scribed to the walls and fixed to the structure.']
  for (const x of p.items) lines.push(`${nameOf(x)}: ${x.parts.join('; ')}.`)
  if (i.anyClientSupplied) lines.push('Where the client supplies the materials, we fit them only: the sizes and the quantity are to be checked before work starts.')
  if (i.occupied) lines.push('The house is lived in: floors and furniture are protected and the work is cleared up each day.')
  lines.push(notIncluded)
  return lines.join('\n')
}
