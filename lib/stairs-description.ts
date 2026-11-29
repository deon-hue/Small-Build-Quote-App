// The words for the Staircase & Balustrade calculator on the quote: a short line (printed on the quote) and the full staircase-by-staircase description (the "What's included" text). Pure, so they follow the
// staircases until edited by hand. No imports needed from the engine: the screen passes in each staircase already worded (its `parts`). A cost line unticked in the breakdown is not in the price, so nothing here
// promises it and it is listed under "Not included" (`cut`).

export interface StairsDescriptionStair {
  /** the staircase's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  ref: string
  location: string
  /** plain phrases from the engine: "a softwood straight flight, 13 risers ... supplied and fitted", "timber spindle balustrade along one side of the stair" (the staircase itself comes first) */
  parts: string[]
}
/** the calculator's cost lines (ids: 'key|staircaseId') and the ones unticked in its breakdown */
export interface StairsCut { ids: readonly string[]; off: ReadonlySet<string> }
export interface StairsDescriptionInput {
  stairs: StairsDescriptionStair[]
  anyClientSupplied: boolean
  occupied: boolean
  /** absent = nothing is unticked */
  cut?: StairsCut
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const withParts = (i: StairsDescriptionInput) => i.stairs.filter(s => s.parts.length > 0)
const nameOf = (s: StairsDescriptionStair) => `${s.ref.trim() || 'Staircase'}${s.location.trim() ? ` (${s.location.trim()})` : ''}`

const ITEMS: [string, string][] = [
  ['kit', 'the staircase'], ['string', 'the strings'], ['tread', 'the treads'], ['winder', 'the winder treads'], ['riser', 'the risers'], ['landing', 'the landing frame and decking'],
  ['handrail', 'the handrail'], ['baserail', 'the base rail'], ['spindle', 'the spindles'], ['glass', 'the glass balustrade'], ['rods', 'the stainless steel rod balustrade'], ['newel', 'the newel posts'],
  ['wallrail', 'the wall handrail'], ['bracket', 'the handrail brackets'], ['soffit', 'boarding the underside'],
]
const BALUSTRADE = /^(timber spindle|glass panel|stainless steel rod) balustrade /
const isWallRail = (p: string) => p.startsWith('a handrail on the wall side')

type Gone = (key: string) => boolean

/** The staircase itself with what is unticked taken out of its words ([] = it is not priced) */
function staircasePart(p: string, has: Gone, gone: Gone): string[] {
  if (has('kit')) return gone('kit') ? [] : [p]
  if (gone('string') && gone('tread')) return []
  let out = p
  if (gone('riser')) out = out.replace('built on site with closed risers', 'built on site')
  if (gone('landing')) out = out.replace(' with a landing', '')
  if (gone('winder')) out = out.replace(/ with winders \(\d+\)/, '')
  return [out]
}
/** A balustrade, handrail or underside phrase with what is unticked taken out */
function otherPart(p: string, gone: Gone): string[] {
  if (isWallRail(p)) return gone('wallrail') ? [] : [p]
  if (p.startsWith('the underside boarded')) return gone('soffit') ? [] : [p]
  const m = BALUSTRADE.exec(p)
  if (!m) return [p]
  if (m[1] === 'glass panel') return gone('glass') ? [] : [p]
  if (!gone(m[1] === 'timber spindle' ? 'spindle' : 'rods')) return [p]
  // the infill is not priced: name only the pieces of it that are
  const left = (m[1] === 'timber spindle' ? [!gone('handrail') && 'handrail', !gone('baserail') && 'base rail', !gone('newel') && 'newel posts'] : [!gone('newel') && 'newel posts']).filter(Boolean) as string[]
  return left.length ? [p.replace(BALUSTRADE, `${list(left)} `)] : []
}

function priced(i: StairsDescriptionInput) {
  const base = { stairs: withParts(i), stairGone: false, balustradeGone: false, handrailsGone: false, notIncluded: [] as string[] }
  const c = i.cut
  if (!c || !c.ids.some(id => c.off.has(id))) return base
  const has = (s: StairsDescriptionStair, key: string) => !!s.id && c.ids.includes(`${key}|${s.id}`)
  const gone = (s: StairsDescriptionStair, key: string) => has(s, key) && c.off.has(`${key}|${s.id}`)
  const worded = i.stairs.map(s => {
    const main = s.parts.length ? staircasePart(s.parts[0], k => has(s, k), k => gone(s, k)) : []
    const rest = s.parts.slice(1).flatMap(p => otherPart(p, k => gone(s, k)))
    return { stair: { ...s, parts: [...main, ...rest] }, main: main.length > 0, rest, had: s.parts.slice(1) }
  })
  const isRail = (p: string) => BALUSTRADE.test(p) || isWallRail(p)
  // every staircase's first phrase is the staircase itself: gone when none of them is left
  const stairGone = worded.length > 0 && !worded.some(w => w.main)
  const hadRail = worded.some(w => w.had.some(isRail))
  const railLeft = worded.some(w => w.rest.some(isRail))
  const notIncluded: string[] = []
  for (const [key, words] of ITEMS) {
    const had = i.stairs.filter(s => has(s, key))
    const off = had.filter(s => gone(s, key))
    if (off.length) notIncluded.push(off.length === had.length ? words : `${words} (${off.map(nameOf).join(', ')})`)
  }
  return {
    stairs: worded.map(w => w.stair).filter(s => s.parts.length > 0), notIncluded, stairGone,
    balustradeGone: hadRail && !railLeft,
    handrailsGone: hadRail && !worded.some(w => w.rest.some(p => isRail(p) || p.includes('handrail'))),
  }
}

export function describeStairsShort(i: StairsDescriptionInput): string {
  const p = priced(i)
  if (p.stairs.length === 0) return p.notIncluded.length ? 'Stair work: see what is not included.' : 'Staircase and balustrade.'
  const what = !p.stairGone && !p.balustradeGone ? 'Staircase and balustrade' : !p.stairGone ? 'Staircase' : !p.balustradeGone ? 'Balustrade' : 'Stair work'
  return `${what}: ${list(p.stairs.map(nameOf))}.`
}

export function describeStairs(i: StairsDescriptionInput): string {
  const p = priced(i)
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}the stairwell opening and the trimming of the floor, taking out the old staircase, plastering the underside, floor finishes, painting and decorating, or making good.`
  if (p.stairs.length === 0) return p.notIncluded.length ? notIncluded : 'Staircase and balustrade.'
  const head = !p.stairGone
    ? `Supply and fit the ${p.balustradeGone ? 'staircase' : 'staircase and balustrade'} below, set to the floor-to-floor height on site and fixed to the structure.`
    : !p.balustradeGone ? 'Supply and fit the balustrade below, fixed to the structure.' : 'Joinery work to the stairs below.'
  const lines: string[] = [head]
  for (const s of p.stairs) lines.push(`${nameOf(s)}: ${s.parts.join('; ')}.`)
  if (i.anyClientSupplied) lines.push('Where the client supplies the staircase or balustrade, we fit it only: the size, the rise and the delivery are to be confirmed before work starts.')
  if (i.occupied) lines.push('The house is lived in: floors and furniture are protected and the work is cleared up each day.')
  if (!p.stairGone) lines.push(`The ${list(['rise', 'going', 'pitch', 'headroom', ...(p.handrailsGone ? [] : ['handrails'])])} are set out to Part K of the Building Regulations; the Building Control officer inspects the staircase.`)
  lines.push(notIncluded)
  return lines.join('\n')
}
