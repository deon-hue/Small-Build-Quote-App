// The words for the Staircase & Balustrade calculator on the quote: a short line (printed on the quote) and the full staircase-by-staircase description (the "What's included" text). Pure, so they follow the
// staircases until edited by hand. No imports needed from the engine: the screen passes in each staircase already worded (its `parts`). A cost line unticked in the breakdown is not in the price, so nothing here
// promises it and it is listed under "Not included" (`cut`). With the labour still priced, an unticked material is only its SUPPLY: we still fit it, and the supply is listed as not included (`cut.supply`). What the
// client supplies is never called ours, and a balustrade or handrail is only claimed when there is one.

export interface StairsDescriptionStair {
  /** the staircase's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  ref: string
  location: string
  /** plain phrases from the engine: "a softwood straight flight, 13 risers ... supplied and fitted", "timber spindle balustrade along one side of the stair" (the staircase itself comes first) */
  parts: string[]
  /** the stairs are there already: there is no staircase phrase, the parts are all of what is added to them */
  existing?: boolean
  /** a balustrade priced piece by piece (the engine's StairBalWords): its phrase in `parts` is written again from the pieces still priced. The glass or spindles are the first piece. */
  bal?: { phrase: string; head: string; where: string; note: string; pieces: { keys: string[]; words: string }[] }
}
/** the calculator's cost lines (ids: 'key|staircaseId') and the ones unticked in its breakdown */
export interface StairsCut {
  ids: readonly string[]; off: ReadonlySet<string>
  /** the unticked material lines whose work is still priced: we still fit them, only the supply is left out */
  supply?: ReadonlySet<string>
}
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
  ['gpanel', 'the toughened glass panels'], ['fglass', 'the frameless glass panels'], ['channel', 'the glass base channel'], ['gpost', 'the balustrade posts'], ['clamp', 'the glass clamps'], ['gseal', 'the glass clips and seals'],
  ['cspindle', 'the chrome spindles'], ['mrail', 'the metal handrail'], ['mfit', 'the handrail fittings'],
  ['wallrail', 'the wall handrail'], ['bracket', 'the handrail brackets'], ['soffit', 'boarding the underside'],
]
const PLURAL = new Set(['string', 'tread', 'winder', 'riser', 'spindle', 'newel', 'bracket', 'gpanel', 'fglass', 'gpost', 'clamp', 'gseal', 'cspindle', 'mfit'])
const BALUSTRADE = /^(timber spindle|glass panel|stainless steel rod|post and glass|frameless glass|framed glass|chrome spindle) balustrade /
const isWallRail = (p: string) => p.startsWith('a handrail on the wall side')
/** the engine's NEWELS_KEPT: nobody supplies what is already there */
const KEPT = 'the existing newel posts kept'
/** the engine marks what the client supplies in the phrase itself: all of it, or (a balustrade of mixed supply) a part of it */
const theirs = (p: string) => p.includes('supplied by the client')
const partTheirs = (p: string) => p.includes('the client supplies the')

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
function otherPart(p: string, gone: Gone, noNewPosts = false): string[] {
  if (isWallRail(p)) return gone('wallrail') ? [] : [p]
  if (p.startsWith('the underside boarded')) return gone('soffit') ? [] : [p]
  const m = BALUSTRADE.exec(p)
  if (!m) return [p]
  if (m[1] === 'glass panel') return gone('glass') ? [] : [p]
  if (!gone(m[1] === 'timber spindle' ? 'spindle' : 'rods')) return [p]
  // the infill is not priced: name only the pieces of it that are
  const left = (m[1] === 'timber spindle' ? [!gone('handrail') && 'handrail', !gone('baserail') && 'base rail', !noNewPosts && !gone('newel') && 'newel posts'] : [!noNewPosts && !gone('newel') && 'newel posts']).filter(Boolean) as string[]
  return left.length ? [p.replace(BALUSTRADE, `${list(left)} `)] : []
}

/** A balustrade priced piece by piece: a piece goes when every cost line it stands for has gone (what the client supplies has no line, so it stays). Without the glass or spindles it is not called a balustrade. */
function pieceWords(bal: NonNullable<StairsDescriptionStair['bal']>, has: Gone, gone: Gone): string[] {
  const left = bal.pieces.filter(p => { const mine = p.keys.filter(has); return !(mine.length > 0 && mine.every(gone)) })
  if (left.length === bal.pieces.length) return [bal.phrase]
  if (left.length === 0) return []
  const words = list(left.map(p => p.words))
  return left[0] === bal.pieces[0] ? [`${bal.head} balustrade ${bal.where}, with ${words}${bal.note}`] : [`${words} ${bal.where}${bal.note}`]
}

function priced(i: StairsDescriptionInput) {
  const c = i.cut
  const supplied = new Set(c ? c.ids.filter(id => c.off.has(id) && c.supply?.has(id)) : [])
  // what is not in the price at all (an unticked material we still fit is not "gone")
  const out = new Set(c ? [...c.off].filter(id => !supplied.has(id)) : [])
  const has = (s: StairsDescriptionStair, key: string) => !!c && !!s.id && c.ids.includes(`${key}|${s.id}`)
  const gone = (s: StairsDescriptionStair, key: string) => has(s, key) && out.has(`${key}|${s.id}`)
  const anyGone = !!c && c.ids.some(id => out.has(id))
  const worded = i.stairs.map(s => {
    let main = !s.parts.length || s.existing ? [] : anyGone ? staircasePart(s.parts[0], k => has(s, k), k => gone(s, k)) : [s.parts[0]]
    // a staircase we fit but do not supply is not called "supplied and fitted"
    if (!!c && !!s.id && supplied.has(`kit|${s.id}`)) main = main.map(p => p.replace(', supplied and fitted', ', fitted (supply not included)').replace(', fitted by us', ', fitted by us (supply not included)'))
    const added = s.parts.slice(s.existing ? 0 : 1)
    let rest = anyGone ? added.flatMap(p => (s.bal && p === s.bal.phrase ? pieceWords(s.bal, k => has(s, k), k => gone(s, k)) : otherPart(p, k => gone(s, k), added.includes(KEPT)))) : added
    // old posts are only said to be kept while a balustrade is still claimed
    if (!rest.some(p => BALUSTRADE.test(p))) rest = rest.filter(p => p !== KEPT)
    return { stair: { ...s, parts: [...main, ...rest] }, main, rest }
  })
  const listed = worded.filter(w => w.stair.parts.length > 0)
  const mains = listed.flatMap(w => w.main), rest = listed.flatMap(w => w.rest)
  const balustrade = rest.some(p => BALUSTRADE.test(p)), wallRail = rest.some(isWallRail)
  const everything = [...mains, ...rest]
  const notIncluded: string[] = [], supplyOnly: string[] = [], shortSupply: string[] = []
  for (const [key, words] of ITEMS) {
    const had = i.stairs.filter(s => has(s, key))
    const off = had.filter(s => gone(s, key))
    if (off.length) notIncluded.push(off.length === had.length ? words : `${words} (${off.map(nameOf).join(', ')})`)
    const unsupplied = had.filter(s => supplied.has(`${key}|${s.id}`))
    if (unsupplied.length) {
      const thing = key === 'soffit' ? 'the board to the underside' : words
      supplyOnly.push(`the supply of ${thing}${unsupplied.length === had.length ? '' : ` for ${unsupplied.map(nameOf).join(', ')}`} (we ${key === 'soffit' ? 'fix it' : PLURAL.has(key) ? 'fit them' : 'fit it'})`)
      shortSupply.push(thing)
    }
  }
  return {
    stairs: listed.map(w => w.stair), notIncluded: [...supplyOnly, ...notIncluded], shortSupply, anySupply: supplied.size > 0,
    stair: mains.length > 0, balustrade, wallRail,
    // handrails: a balustrade, a rail on the wall, or a spiral kit with its own
    handrails: balustrade || wallRail || everything.some(p => p.includes('handrail')),
    // who supplies what is fitted (the underside boarding is ours)
    anyTheirs: everything.some(p => theirs(p) || partTheirs(p)), anyOurs: everything.some(p => !theirs(p) && p !== KEPT),
    // every staircase on the job is one that is there already
    allExisting: i.stairs.length > 0 && i.stairs.every(s => s.existing), anyExisting: i.stairs.some(s => s.existing),
  }
}

export function describeStairsShort(i: StairsDescriptionInput): string {
  const p = priced(i)
  if (p.stairs.length === 0) return p.notIncluded.length ? 'Stair work: see what is not included.' : 'Staircase and balustrade.'
  const added = p.balustrade ? 'Balustrade' : p.wallRail ? 'Handrail' : null
  const what = p.stair
    ? p.balustrade ? 'Staircase and balustrade' : p.wallRail ? 'Staircase and handrail' : 'Staircase'
    : p.allExisting ? `${added ?? 'Work'} to the existing stairs` : added ?? 'Stair work'
  const supply = p.shortSupply.length ? ` (supply of ${p.shortSupply.length > 3 ? 'some materials' : list(p.shortSupply)} not included)` : ''
  return `${what}: ${list(p.stairs.map(nameOf))}${supply}.`
}

export function describeStairs(i: StairsDescriptionInput): string {
  const p = priced(i)
  const rest = p.allExisting
    ? 'taking out any old balustrade or handrail, repairs or alterations to the existing stairs'
    : `the stairwell opening and the trimming of the floor, taking out the old staircase${p.anyExisting ? ' or any old balustrade' : ''}`
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}${rest}, plastering the underside, floor finishes, painting and decorating, or making good.`
  if (p.stairs.length === 0) return p.notIncluded.length ? notIncluded : 'Staircase and balustrade.'
  const what = list([p.stair && 'staircase', p.balustrade ? 'balustrade' : p.wallRail && 'handrail'].filter(Boolean) as string[])
  const allTheirs = p.anyTheirs && !p.anyOurs
  const verb = p.anySupply || allTheirs ? 'Fit' : 'Supply and fit'
  const who = allTheirs ? ', supplied by the client' : !p.anySupply && p.anyTheirs ? ' (fit only what the client supplies)' : ''
  const head = !what ? 'Joinery work to the stairs below.'
    : p.allExisting ? `${verb} the ${what} below to the existing stairs${who}, measured on site and fixed to the stairs and the structure.`
    : `${verb} the ${what} below${who}, ${p.stair ? 'set to the floor-to-floor height on site and fixed to the structure' : 'fixed to the structure'}.`
  const lines: string[] = [head]
  for (const s of p.stairs) lines.push(`${nameOf(s)}${s.existing && !p.allExisting ? ', existing stairs' : ''}: ${s.parts.join('; ')}.`)
  if (i.anyClientSupplied) lines.push(p.allExisting
    ? 'Where the client supplies the balustrade or handrail, we fit it only: the sizes and the delivery are to be confirmed before work starts.'
    : 'Where the client supplies the staircase or balustrade, we fit it only: the size, the rise and the delivery are to be confirmed before work starts.')
  if (i.occupied) lines.push('The house is lived in: floors and furniture are protected and the work is cleared up each day.')
  if (p.stair) lines.push(`The ${list(['rise', 'going', 'pitch', 'headroom', ...(p.handrails ? ['handrails'] : [])])} are set out to Part K of the Building Regulations; the Building Control officer inspects the staircase.`)
  else if (p.allExisting && (p.balustrade || p.wallRail)) lines.push(`The new ${p.balustrade ? 'guarding and handrails are' : 'handrail is'} set out to Part K of the Building Regulations.`)
  lines.push(notIncluded)
  return lines.join('\n')
}
