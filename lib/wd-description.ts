// The words for the Windows and Doors calculators on the quote: a short line (printed on the quote) and the full schedule description (the "What's included" text). Pure, so they follow the calculator until edited by hand.
// THE WORDS COME FROM WHAT IS IN THE SCHEDULE, never from which calculator is open: internal doors only reads as internal doors, windows only as windows, and what the client supplies is never called "supply and fit".
// Only type imports from the engine: the screen passes in each opening already worded (its `parts`) and one `unit` per opening saying what it is and what goes with it.
// A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is listed under "Not included": pricedWd gives the openings with those things taken out (the screen asks the engine
// only for their words). With the labour still priced, an unticked material (a door or window unit included) is only its SUPPLY: we still fit it, and the supply is listed as not included.
import type { OpeningKind, WdOpening, OpeningWork } from './wd-units'

export interface WdDescriptionOpening {
  ref: string
  location: string
  /** plain phrases from the engine: "2 x 1200 x 1200 uPVC casement window, double glazed, white", "window board inside" */
  parts: string[]
}
export interface WdDescriptionUnit {
  kind: OpeningKind
  qty: number
  /** the client supplies the unit: we fit it only */
  client: boolean
  /** internal doors: what is ticked. `ironmongery` is ticked whoever supplies the furniture. */
  lining?: boolean
  architrave?: boolean
  ironmongery?: boolean
  clientFurniture?: boolean
  existingFrame?: boolean
  /** the opening in the wall is made here: formed in a new wall, or cut in an existing one */
  work?: 'new-wall' | 'cut-existing'
  /** the unit's own cost line is unticked: the unit is not in the price */
  unitOff?: boolean
  /** we still fit the unit, but its supply is not in the price */
  supplyOff?: boolean
  /** its foam, sealant and fixings are unticked */
  unsealed?: boolean
}
/** something unticked, in plain words; `trim` says it is a part of an internal door that the words may already list as not included */
export interface WdLeftOut { words: string; trim?: 'lining' | 'architrave' | 'ironmongery' }
export interface WdDescriptionInput {
  openings: WdDescriptionOpening[]
  units: WdDescriptionUnit[]
  anyProvisional: boolean
  /** which calculator it is: only names an empty schedule */
  scope?: 'all' | 'windows' | 'doors'
  /** the unticked cost lines in plain words */
  notIncluded?: WdLeftOut[]
  /** the engineer's calculations are unticked wherever they were priced */
  engineerOff?: boolean
  /** things we still fit whose supply is not in the price, in plain words */
  supply?: string[]
}

const NAMES: Record<OpeningKind, [string, string]> = {
  'win-casement': ['casement window', 'casement windows'], 'win-tilt-turn': ['tilt-and-turn window', 'tilt-and-turn windows'], 'win-fixed': ['fixed window', 'fixed windows'],
  'win-sash': ['sash window', 'sash windows'], 'win-bay': ['bay window', 'bay windows'],
  'door-front': ['front door', 'front doors'], 'door-back': ['back door', 'back doors'], 'door-composite': ['composite door', 'composite doors'], 'door-security': ['security door', 'security doors'],
  'door-french': ['pair of French doors', 'pairs of French doors'], 'door-bifold': ['set of bi-fold doors', 'sets of bi-fold doors'], 'door-sliding': ['set of sliding patio doors', 'sets of sliding patio doors'],
  'door-garage': ['garage door', 'garage doors'], 'door-side-panel': ['door side panel', 'door side panels'],
  'door-int-single': ['internal door', 'internal doors'], 'door-int-fire': ['internal fire door', 'internal fire doors'], 'door-int-double': ['pair of internal double doors', 'pairs of internal double doors'],
  'door-int-pocket': ['pocket door', 'pocket doors'],
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const scopeName = (i: WdDescriptionInput) => (i.scope === 'windows' ? 'Windows' : i.scope === 'doors' ? 'Doors' : 'Windows and doors')
const total = (u: WdDescriptionUnit[]) => u.reduce((s, x) => s + (x.qty || 0), 0)

const isWindow = (u: WdDescriptionUnit) => u.kind.startsWith('win-')
const isInternal = (u: WdDescriptionUnit) => u.kind.startsWith('door-int-')
const isGarage = (u: WdDescriptionUnit) => u.kind === 'door-garage'
const isSidePanel = (u: WdDescriptionUnit) => u.kind === 'door-side-panel'
const isExternal = (u: WdDescriptionUnit) => !isWindow(u) && !isInternal(u) && !isGarage(u) && !isSidePanel(u)

/** "3 internal doors", "1 front door", "2 external doors": one kind in a group is named; a mix is the group's word */
function countOf(units: WdDescriptionUnit[], one: string, many: string): string {
  const n = total(units)
  if (n === 0) return ''
  const kinds = [...new Set(units.map(u => u.kind))]
  const names = kinds.length === 1 ? NAMES[kinds[0]] ?? [one, many] : [one, many]
  return `${n} ${n === 1 ? names[0] : names[1]}`
}

/** What a set of openings is, with numbers: windows, external doors, garage doors, side panels, internal doors */
function counts(units: WdDescriptionUnit[]): string[] {
  const internal = units.filter(isInternal)
  const fire = total(internal.filter(u => u.kind === 'door-int-fire'))
  const mixedInternal = new Set(internal.map(u => u.kind)).size > 1
  const internalWords = countOf(internal, 'internal door', 'internal doors')
  return [
    countOf(units.filter(isWindow), 'window', 'windows'),
    countOf(units.filter(isExternal), 'external door', 'external doors'),
    countOf(units.filter(isGarage), 'garage door', 'garage doors'),
    countOf(units.filter(isSidePanel), 'door side panel', 'door side panels'),
    internalWords && mixedInternal && fire > 0 ? `${internalWords} (including ${fire} fire door${fire === 1 ? '' : 's'})` : internalWords,
  ].filter(Boolean)
}

/** The openings made in the walls, as a sentence: "Includes cutting 1 new opening in an existing wall." */
function workSentence(units: WdDescriptionUnit[]): string {
  const cut = total(units.filter(u => u.work === 'cut-existing')), formed = total(units.filter(u => u.work === 'new-wall'))
  const bits = [
    cut > 0 && `cutting ${cut} new opening${cut === 1 ? '' : 's'} in ${cut === 1 ? 'an existing wall' : 'existing walls'}`,
    formed > 0 && `forming ${formed} opening${formed === 1 ? '' : 's'} in new walls`,
  ].filter(Boolean) as string[]
  return bits.length ? `Includes ${list(bits)}.` : ''
}

/** "the supply of the casement window W1 (we fit it)" for a thing we fit but do not supply */
function supplyOnlyWords(thing: string): string {
  const bare = thing.replace(/ \([^()]*\)$/, '')
  if (bare === 'making good the jambs') return 'the supply of the materials to make good the jambs (we make good)'
  const we = bare.startsWith('foam') ? 'we use them' : bare.startsWith('the concrete pads') ? 'we cast them' : /^(padstones|weep vents|cavity closers|door handles|architraves|new studs|end plates|connections|base plates)/.test(bare) ? 'we fit them' : 'we fit it'
  return `the supply of ${thing} (${we})`
}
/** the engine's words for a lintel left to the wall's own calculator: that may not be priced anywhere, so the quote lists the lintel as not included */
const BY_WALL = "the lintel included in the wall's price"
/** an opening's phrase without that claim (the lintel is the first thing named after "with") */
const withoutWallLintel = (p: string) => p.replace(new RegExp(`${BY_WALL}(, | and )`), '').replace(new RegExp(`,? with ${BY_WALL}`), '')
/** a window or door that is not ours to supply and not the client's either: fitted, with its supply left out */
const unsupplied = (u: WdDescriptionUnit) => !u.client && !!u.supplyOff

export function describeWdShort(i: WdDescriptionInput): string {
  const units = i.units.filter(u => u.qty > 0)
  if (units.length === 0) return `${scopeName(i)}.`
  const sold = units.filter(u => !u.unitOff)
  const ours = counts(sold.filter(u => !u.client && !u.supplyOff)), theirs = counts(sold.filter(u => u.client)), fitOnly = counts(sold.filter(unsupplied))
  let first: string
  if (sold.length === 0) first = `${scopeName(i)}: the units are not included in this price.`
  else if (fitOnly.length) {
    const said = [ours.length ? `Supply and fit ${list(ours)}` : '', theirs.length ? `fit ${list(theirs)} supplied by the client` : '', `fit ${list(fitOnly)} (supply not included)`].filter(Boolean).join(', and ')
    first = `${said.charAt(0).toUpperCase()}${said.slice(1)}.`
  } else {
    first = ours.length && theirs.length ? `Supply and fit ${list(ours)}, and fit ${list(theirs)} supplied by the client.`
      : theirs.length ? `Fit ${list(theirs)} supplied by the client.`
        : `Supply and fit ${list(ours)}.`
  }
  const work = workSentence(units)
  return work ? `${first} ${work}` : first
}

export function describeWd(i: WdDescriptionInput): string {
  const units = i.units.filter(u => u.qty > 0)
  const supplyOnly = i.supply ?? []
  const wallLintels = i.openings.filter(o => o.parts.some(p => p.includes(BY_WALL))).map(o => o.ref.trim() || 'Opening')
  const lintelsOut: WdLeftOut[] = wallLintels.length ? [{ words: `the ${wallLintels.length === 1 ? 'lintel' : 'lintels'} over ${list(wallLintels)}` }] : []
  const left: WdLeftOut[] = [...supplyOnly.map(x => ({ words: supplyOnlyWords(x) })), ...(i.notIncluded ?? []), ...lintelsOut]
  // a trim we fit but do not supply is not "supplied and fitted"
  const trimSupply = supplyOnly.some(x => /door lining|architraves|door handles/.test(x))
  /** " (supply not included)" for the units fitted without their supply ('' = every unit in the line is supplied by us or the client) */
  const supplyNote = (these: WdDescriptionUnit[]) => (!these.some(unsupplied) ? '' : these.every(u => u.client || u.supplyOff) ? ' (supply not included)' : ' (supply not included where the schedule says so)')
  if (i.openings.length === 0 || units.length === 0) return left.length ? `${scopeName(i)}.\nNot included: ${left.map(x => x.words).join(', ')}.` : `${scopeName(i)}.`
  // supplying and fitting is only claimed for the units that are in the price; the trims and the openings in the walls are counted on them all
  const sold = units.filter(u => !u.unitOff)
  const outer = sold.filter(u => !isInternal(u)), internal = sold.filter(isInternal)
  const allInternal = units.filter(isInternal)
  const lines: string[] = []

  if (outer.length) {
    const word = (f: (u: WdDescriptionUnit) => boolean, one: string, many: string) => { const n = total(outer.filter(f)); return n === 0 ? '' : n === 1 ? one : many }
    const nouns = [word(isWindow, 'window', 'windows'), word(isExternal, 'external door', 'external doors'), word(isGarage, 'garage door', 'garage doors'), word(isSidePanel, 'door side panel', 'door side panels')].filter(Boolean)
    const allClient = outer.every(u => u.client)
    // a garage door on its own is not "sealed in its opening"
    // (nor is sealing claimed with the foam and sealant of any of them unticked)
    const sealed = outer.every(isGarage) || outer.some(u => u.unsealed) ? '' : `, set and sealed in ${total(outer) === 1 ? 'its opening' : 'their openings'}`
    lines.push(`${allClient || supplyNote(outer) ? 'Fit' : 'Supply and fit'} the ${list(nouns)} on the schedule below${allClient ? ', supplied by the client' : ''}${supplyNote(outer)}${sealed}.`)
  }
  const linings = allInternal.some(u => u.lining && !u.existingFrame && u.kind !== 'door-int-pocket')
  const architraves = allInternal.some(u => u.architrave)
  const furniture = allInternal.some(u => u.ironmongery && !u.clientFurniture)
  if (!internal.length && allInternal.length) {
    const trims = [linings && 'linings', architraves && 'architraves', furniture && 'ironmongery'].filter(Boolean) as string[]
    if (trims.length) lines.push(`${trimSupply ? 'Fit' : 'Supply and fit'} the ${list(trims)} listed.`)
  }
  if (internal.length) {
    const one = total(internal) === 1
    const allClient = internal.every(u => u.client)
    const trims = [linings && (one ? 'lining' : 'linings'), architraves && (one ? 'architrave' : 'architraves'), furniture && 'ironmongery'].filter(Boolean) as string[]
    // (a trim whose supply is left out is "fitted", never "with" the door we supply)
    const withTrims = trims.length === 0 ? '' : `${trimSupply && (allClient || !supplyNote(internal)) ? ', and fit the ' : allClient ? ', and supply and fit the ' : ', with the '}${list(trims)} listed`
    lines.push(`${allClient || supplyNote(internal) ? 'Hang' : 'Supply and hang'} the internal ${one ? 'door' : 'doors'} on the schedule below${allClient ? ', supplied by the client' : ''}${supplyNote(internal)}${withTrims}.`)
  }

  for (const o of i.openings) {
    const parts = o.parts.map(withoutWallLintel)
    lines.push(`${o.ref.trim() || 'Opening'}${o.location.trim() ? ` (${o.location.trim()})` : ''}: ${parts[0] ?? ''}${parts.length > 1 ? `, with ${list(parts.slice(1))}` : ''}.`)
  }

  if (i.anyProvisional) lines.push('Where a unit is a provisional sum, the price is an allowance: the final price follows the unit chosen.')
  if (outer.some(u => u.client)) lines.push('Where the client supplies the unit, we fit it only: the size and delivery are to be confirmed before the opening is closed up.')
  else if (internal.some(u => u.client)) lines.push('Where the client supplies a door, we fit it only: the sizes are to be checked, and the door on site, before it is fitted.')
  if (allInternal.some(u => u.ironmongery && u.clientFurniture)) lines.push('Where the client supplies the door furniture (handles, hinges and latch), we fit it only: it is to be on site before the doors are fitted.')

  // replacement windows and glazed or external doors need certifying; an opening newly made goes through Building Control with its own work, and a garage door needs neither
  const replaced = outer.filter(u => !u.work && !isGarage(u))
  if (replaced.length) {
    const what = [replaced.some(isWindow) && 'windows', replaced.some(u => !isWindow(u)) && 'external doors'].filter(Boolean) as string[]
    lines.push(`Replacement ${list(what)} need FENSA or Building Control approval: the certificate is issued after fitting.`)
  }

  const worked = units.filter(u => !!u.work)
  const design = 'plastering the reveals, painting and decorating, making good plaster, or any structural design beyond the lintels and beams listed'
  const unticked = left.map(x => `${x.words}, `).join('')
  if (worked.length === units.length) lines.push(`Not included: ${unticked}${design}${i.engineerOff ? '' : " (the structural engineer's calculations only where stated)"}.`)
  else if (worked.length) lines.push(`Where an opening is formed or cut in the wall it is described above, with what goes over it; for the other openings the lintels, cavity closers and reveals are not included unless listed elsewhere on this quote. Not included: ${unticked}${design}.`)
  else {
    const auto: WdLeftOut[] = []
    if (units.some(u => !isInternal(u))) auto.push({ words: 'lintels, cavity closers and work to the reveals' })
    // an internal door's trim that none of them has
    const takesLining = allInternal.filter(u => !u.existingFrame && u.kind !== 'door-int-pocket')
    if (takesLining.length && !linings) auto.push({ words: 'new door linings', trim: 'lining' })
    if (allInternal.length && !architraves) auto.push({ words: 'architraves', trim: 'architrave' })
    if (allInternal.length && !allInternal.some(u => u.ironmongery)) auto.push({ words: 'door handles, hinges and latches', trim: 'ironmongery' })
    // an unticked trim that the line names anyway is not said twice
    const out = [...left.filter(x => !x.trim || !auto.some(a => a.trim === x.trim)), ...auto].map(x => x.words)
    lines.push(`Not included unless listed elsewhere on this quote: ${[...out, 'painting and decorating', 'making good plaster'].join(', ')}, or any structural work.`)
  }
  return lines.join('\n')
}

// ── What is unticked in the breakdown ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const WALL_WORDS: Record<OpeningWork['wall'], string> = { cavity: 'cavity wall', solid: 'solid brick wall', block: 'solid block wall', stud: 'stud partition' }
const LINE_WORDS: Record<string, WdLeftOut> = {
  board: { words: 'the window board' }, cill: { words: 'the external cill' }, lining: { words: 'the door lining', trim: 'lining' }, architrave: { words: 'architraves', trim: 'architrave' },
  ironmongery: { words: 'door handles, hinges and latches', trim: 'ironmongery' }, waste: { words: 'taking out the old one' }, lintel: { words: 'the lintel' }, beam: { words: 'the steel beam' },
  padstones: { words: 'padstones' }, header: { words: 'the timber header' }, tray: { words: 'the cavity tray' }, weeps: { words: 'weep vents' }, closers: { words: 'cavity closers' },
  studs: { words: 'new studs and noggins to the opening' }, rubble: { words: 'taking the rubble away' }, props: { words: 'needles and props' }, makegood: { words: 'making good the jambs' },
  engineer: { words: "the structural engineer's calculations" }, sundries: { words: 'foam, sealant, packers and fixings' },
}

export interface WdTools {
  /** the engine's phrases for one opening (the `parts` of lib/wd-units.ts calculateWindowsDoors for that opening alone) */
  parts: (o: WdOpening) => string[]
  /** the steel over an opening with what is unticked (`off`) taken out (lib/structural-openings-description.ts pricedWallSteel) */
  steel: (spec: unknown, openingId: string, off: ReadonlySet<string>) => { steel: unknown; claims: [string, boolean][] }
}
export interface PricedWd {
  /** the openings with what is unticked taken out */
  views: WdOpening[]
  /** the phrases of the openings that have something unticked, by id (the others keep the engine's) */
  parts: Record<string, string[]>
  /** the ids of the openings whose unit is not in the price */
  unitOff: Set<string>
  /** the ids of the openings whose foam, sealant and fixings are not in the price */
  unsealed: Set<string>
  notIncluded: WdLeftOut[]
  engineerOff: boolean
  /** the things we still fit whose supply is unticked, in plain words */
  supply?: string[]
  /** the ids of the openings whose unit we fit but do not supply */
  unsupplied?: Set<string>
}

/** `supply`: the unticked material lines whose work is still priced, so they stay in the words and only their supply is left out */
export function pricedWd(openings: WdOpening[], ids: readonly string[], off: ReadonlySet<string>, tools: WdTools, supply?: ReadonlySet<string>): PricedWd {
  const supplied = new Set([...(supply ?? [])].filter(id => off.has(id) && ids.includes(id)))
  if (supplied.size > 0) {
    const p = pricedWd(openings, ids, new Set([...off].filter(id => !supplied.has(id))), tools)
    const only = pricedWd(openings, ids, supplied, tools)
    const unsupplied = new Set(p.views.filter(v => supplied.has(`unit|${v.id}`)).map(v => v.id))
    const parts = { ...p.parts }
    for (const v of p.views) {
      if (!unsupplied.has(v.id)) continue
      // the unit's own phrase comes first
      const [unit = '', ...rest] = parts[v.id] ?? tools.parts(v)
      const note = v.kind.startsWith('door-int-') ? ' (door supply not included)' : ' (supply not included)'
      parts[v.id] = [`${unit.replace(' (provisional sum)', '')}${note}`, ...rest]
    }
    return { ...p, parts, supply: only.notIncluded.map(x => x.words), unsupplied }
  }
  const parts: Record<string, string[]> = {}
  const unitOff = new Set<string>()
  const unsealed = new Set<string>()
  // each thing a line pays for, the openings it is unticked on, and whether it is still priced on another
  const claims = new Map<string, { off: string[]; kept: boolean; trim?: WdLeftOut['trim'] }>()
  const claim = (words: string, isOff: boolean, ref: string, trim?: WdLeftOut['trim']) => {
    const e = claims.get(words) ?? { off: [], kept: false, trim }
    if (!isOff) e.kept = true
    else if (!e.off.includes(ref)) e.off.push(ref)
    claims.set(words, e)
  }
  const views = openings.map(o => {
    const mine = ids.filter(id => id.endsWith(`|${o.id}`))
    const unticked = mine.filter(id => off.has(id)).map(id => id.split('|')[0])
    const gone = (key: string) => unticked.includes(key)
    const ref = o.ref.trim() || 'Opening'
    for (const id of mine) {
      const key = id.split('|')[0]
      // the unit itself is named with its reference
      if (key === 'unit') claim(`the ${NAMES[o.kind]?.[0] ?? 'unit'} ${ref}`, off.has(id), ref)
      else if (LINE_WORDS[key]) claim(LINE_WORDS[key].words, off.has(id), ref, LINE_WORDS[key].trim)
    }
    const v: WdOpening = { ...o }
    if (gone('lining')) v.lining = false
    if (gone('architrave')) v.architrave = false
    if (gone('ironmongery')) v.ironmongery = false
    if (gone('board')) v.cill = v.cill === 'both' ? 'external' : v.cill === 'internal' ? 'none' : v.cill
    if (gone('cill')) v.cill = v.cill === 'both' ? 'internal' : v.cill === 'external' ? 'none' : v.cill
    if (gone('waste')) v.removeOld = false
    let noProps = false
    if (o.work) {
      const w: OpeningWork = { ...o.work }
      if (w.lintel === 'steel-beam' && w.steel) {
        const steel = tools.steel(w.steel, o.id, off)
        for (const [words, isOff] of steel.claims) claim(words, isOff, ref)
        w.steel = steel.steel
      }
      if (gone('lintel') || gone('beam') || gone('header')) w.lintel = 'none'
      if (gone('closers')) w.closers = false
      if (gone('engineer')) w.engineer = false
      noProps = gone('props') && w.loadBearing
      if (noProps) w.loadBearing = false
      v.work = w
    }
    if (unticked.length === 0) return o
    if (gone('sundries')) unsealed.add(o.id)
    let said = tools.parts(v).map(p => {
      let out = p
      if (gone('padstones')) out = out.replace(' on padstones', '')
      if (gone('studs')) out = out.replace('the stud opening cut and trimmed', 'the stud opening cut')
      if (gone('makegood')) out = out.replace(' and the jambs made good', '').replace(', with the opening cut out', '')
      // with no beam left, the steel's words start "steel: ...": that heading goes with the beam
      out = out.replace('with steel: ', 'with ')
      // the wall still carries load, whether or not the props are priced
      if (noProps && v.work && v.work.wall !== 'stud') out = out.replace(`cut in the existing ${WALL_WORDS[v.work.wall]}`, m => `${m} (load-bearing)`)
      return out
    })
    if (gone('unit')) {
      unitOff.add(o.id)
      const internal = o.kind.startsWith('door-int-')
      // the unit's own phrase comes first: it goes, and an internal door's priced trims are named in its place
      const trims = (internal ? [v.lining && !v.existingFrame && v.kind !== 'door-int-pocket' && 'door lining', v.architrave && 'architrave', v.ironmongery && v.ironmongerySupply !== 'client' && 'door ironmongery'].filter(Boolean) : []) as string[]
      const rest = [...trims, ...said.slice(1).filter(p => p !== 'the door trimmed to fit the frame')]
      said = rest.length ? [list(rest)] : []
    }
    parts[o.id] = said
    return v
  })
  // a thing unticked on only some of the openings that have it names them
  const notIncluded = [...claims].filter(([, e]) => e.off.length > 0).map(([words, e]): WdLeftOut => ({
    words: e.kept && !e.off.some(ref => words.endsWith(` ${ref}`)) ? `${words} (${e.off.join(', ')})` : words, ...(e.trim ? { trim: e.trim } : {}),
  }))
  const engineers = ids.filter(id => id.startsWith('engineer|'))
  return { views, parts, unitOff, unsealed, notIncluded, engineerOff: engineers.length > 0 && engineers.every(id => off.has(id)) }
}
