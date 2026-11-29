// The words for the Structural Openings calculator on the quote: a short line (printed on the quote) and the full opening-by-opening description (the "What's included" text). Pure, so they follow the openings until
// edited by hand. No imports needed from the engine: the screen passes in each opening already worded (its `parts`).
// A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is listed under "Not included": pricedStructural gives the openings with those things taken out (the screen asks the
// engine only for their words), and pricedWallSteel does the same for the steel set up with the steel calculators' options (Windows and Doors uses it too). With the labour still priced, an unticked material is
// only its SUPPLY: we still fit it, and the supply is listed as not included.

import type { StructuralOpening } from './structural-openings-units'
import type { WallMember, WallSteel } from './wall-steel'

export interface StructuralDescriptionOpening {
  ref: string
  location: string
  /** plain phrases from the engine: "a new opening 2.40 x 2.10m cut in the existing solid brick wall (load-bearing), with a 203 × 133 UB 25 steel beam, two padstones, ..." */
  parts: string[]
  name: string
  /** it carries load */
  loadBearing?: boolean
  /** the engineer's calculations for this opening: in the price, unticked, or not asked for at all (not said = in the price) */
  engineer?: 'priced' | 'unticked' | 'none'
}
export interface StructuralDescriptionInput {
  openings: StructuralDescriptionOpening[]
  anyCut: boolean
  anyLoadBearing: boolean
  anySteelContractor: boolean
  /** any opening has steel over it (else lintels only); not said = steel */
  anySteel?: boolean
  buildingControl: boolean
  occupied: boolean
  /** the following are said only when cost lines are unticked: no steel or lintel is in the price, no props, no engineer, no dust protection */
  nothingOver?: boolean
  propsOff?: boolean
  engineerOff?: boolean
  dustOff?: boolean
  /** the unticked things in plain words */
  notIncluded?: string[]
  /** a cut in a load-bearing wall, which is what needs temporary support (not said = any cut) */
  anySupport?: boolean
  /** a lintel goes over an opening (with no steel either, nothing is said to carry the load) */
  anyLintel?: boolean
  /** things we still fit whose supply is not in the price, in plain words */
  supply?: string[]
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const withParts = (i: StructuralDescriptionInput) => i.openings.filter(x => x.parts.length > 0)
const nameOf = (x: StructuralDescriptionOpening) => `${x.ref.trim() || x.name}${x.location.trim() ? ` (${x.location.trim()})` : ''}`
/** neither steel nor a lintel is in the price over any opening */
const nothingOver = (i: StructuralDescriptionInput) => !!i.nothingOver || (i.anySteel === false && i.anyLintel === false)

/** "the supply of the steel beam (we fit it)" for a thing we fit but do not supply */
export function supplyOnlyWords(thing: string): string {
  const bare = thing.replace(/ \([^()]*\)$/, '')
  if (bare === 'making good the jambs') return 'the supply of the materials to make good the jambs (we make good)'
  const we = bare.startsWith('the concrete pads') ? 'we cast them' : /^(padstones|base plates|weep vents|cavity closers|end plates|connections|the steel posts)/.test(bare) ? 'we fit them' : 'we fit it'
  return `the supply of ${thing} (${we})`
}
/** " (supply of the steel beam not included)" for the short line ('' = everything is supplied) */
export const supplyShortWords = (things: string[]) => (things.length ? ` (supply of ${things.length > 3 ? 'some materials' : list(things)} not included)` : '')

export function describeStructuralOpeningsShort(i: StructuralDescriptionInput): string {
  const o = withParts(i)
  if (o.length === 0) return 'Structural openings in walls, with the steelwork to carry the load above.'
  const what = nothingOver(i) ? '' : ` with ${i.anySteel === false ? 'lintels' : 'steelwork'}`
  return `Structural ${o.length === 1 ? 'opening' : 'openings'} in walls${what}: ${list(o.map(nameOf))}${supplyShortWords(i.supply ?? [])}.`
}

export function describeStructuralOpenings(i: StructuralDescriptionInput): string {
  const o = withParts(i)
  if (o.length === 0) return 'Structural openings in walls, with the steelwork to carry the load above.'
  const over = i.anySteel === false ? 'lintels' : 'steelwork'
  const withWhat = [(i.anySupport ?? i.anyCut) && !i.propsOff && 'temporary support while the wall is cut', !nothingOver(i) && `the ${over} to carry the load above`].filter(Boolean) as string[]
  const lines: string[] = [`Form the structural openings below${withWhat.length ? `, with ${withWhat.join(' and ')}` : ''}.`]
  for (const x of o) lines.push(`${nameOf(x)}: ${x.parts.join('; ')}.`)
  if (i.anySteelContractor) lines.push('Where a steelwork contractor supplies and fixes the steel, their price covers the supply, delivery and fixing of the steel.')
  // the engineer is only claimed for the load-bearing openings that have the calculations in the price
  const bearing = o.filter(x => x.loadBearing)
  const told = bearing.some(x => x.engineer !== undefined)
  const designed = bearing.filter(x => (x.engineer ?? 'priced') === 'priced')
  const without = bearing.filter(x => x.engineer === 'unticked' || x.engineer === 'none')
  const bc = i.buildingControl ? ', with the Building Control notice and inspections' : ''
  if (i.anyLoadBearing && (i.engineerOff || (told && designed.length === 0))) { if (i.buildingControl) lines.push('The Building Control notice and inspections are included.') }
  else if (i.anyLoadBearing && told && without.length > 0) lines.push(`The structural engineer's design and calculations are included for ${list(designed.map(nameOf))}${bc}; any steel sections priced are indicative until the design is issued.`)
  else if (i.anyLoadBearing && i.anySteel === false) lines.push(`The openings are formed to the structural engineer's advice${bc}.`)
  else if (i.anyLoadBearing) lines.push(`The steel is to the structural engineer's design and calculations${bc}; the sections priced are indicative until the design is issued.`)
  if (i.occupied && !i.dustOff) lines.push('The house is lived in: floors and furniture are protected and the dust is kept down.')
  let left = i.notIncluded ?? []
  // calculations that were never asked for are said to be left out too
  if (bearing.some(x => x.engineer === 'none')) {
    const words = "the structural engineer's calculations"
    left = [...left.filter(x => !x.startsWith(words)), designed.length > 0 ? `${words} (${without.map(x => x.ref.trim() || x.name).join(', ')})` : words]
  }
  lines.push(`Not included: ${[...(i.supply ?? []).map(supplyOnlyWords), ...left].map(x => `${x}, `).join('')}the door or window and its frame, plastering the reveals, decorating, or making good the floor and ceiling.`)
  return lines.join('\n')
}

// ── What is unticked in the breakdown ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** the words for a thing a cost line pays for, and whether that line is unticked */
export type Claim = [words: string, off: boolean]

/** Claims gathered by their words: a thing unticked everywhere is named once, one unticked on only some openings names them */
export function claimsLeftOut(claims: { words: string; off: boolean; ref: string }[]): string[] {
  const by = new Map<string, { off: string[]; kept: boolean }>()
  for (const c of claims) {
    if (!c.words) continue
    const e = by.get(c.words) ?? { off: [], kept: false }
    if (!c.off) e.kept = true
    else if (!e.off.includes(c.ref)) e.off.push(c.ref)
    by.set(c.words, e)
  }
  return [...by].filter(([, e]) => e.off.length > 0).map(([words, e]) => (e.kept ? `${words} (${e.off.join(', ')})` : words))
}

const isPost = (m: WallMember) => m.kind === 'column' || m.kind === 'hollow' || m.kind === 'timber-post'
const MEMBER_WORDS: Record<WallMember['kind'], string> = { beam: 'the steel beam', column: 'the steel column', hollow: 'the steel post', lvl: 'the timber beam', 'timber-post': 'the timber post' }

/**
 * The steel over an opening with what is unticked taken out, for its words. The steel's cost lines are 'st-<key>-<opening>~<member>|<opening>' (and 'st-conn-<kind>-<opening>|<opening>', 'st-hiab-job|<opening>').
 * A member whose own steel (or timber) is unticked goes altogether.
 */
export function pricedWallSteel(steel: WallSteel, openingId: string, ids: readonly string[], off: ReadonlySet<string>): { steel: WallSteel; claims: Claim[] } {
  const claims: Claim[] = []
  /** is there such a line, and is it unticked? Each line there is becomes a claim */
  const line = (id: string, words: string) => {
    if (!ids.includes(id)) return false
    claims.push([words, off.has(id)])
    return off.has(id)
  }
  const members = steel.members.flatMap((m): WallMember[] => {
    const at = (key: string, words: string) => line(`st-${key}-${openingId}~${m.id}|${openingId}`, words)
    const noSteel = [at('steel', MEMBER_WORDS[m.kind]), at('steel-sub', MEMBER_WORDS[m.kind]), at('timber', MEMBER_WORDS[m.kind])].some(Boolean)
    const next: WallMember = { ...m }
    if ([at('plate', 'the welded plate'), at('plate-sub', 'the welded plate'), at('plate-weld', 'the welded plate')].some(Boolean)) next.plate = null
    if (at('padstone', 'padstones')) next.padstones = 0
    if (at('endplates', 'end plates and bolts')) { next.ends = 'masonry'; next.padstones = 0 }
    if (at('pad-concrete', 'the concrete pads under the posts')) next.pad = false
    at('pad-spoil', 'taking away the soil from the pad holes')
    at('plates', 'base plates and holding-down bolts')
    at('fixings', 'the fixings for the timber')
    at('props', 'needles and props to the steel')
    if (at('galv', 'galvanising')) next.finish = 'primed'
    if (at('intumescent', 'the intumescent coating')) next.finish = 'none'
    if (at('case-board', 'fire protection to the steel')) next.finish = 'none'
    next.processes = (m.processes ?? []).filter(p => {
      at(`proc-${p.kind}-mat`, 'the steel and fittings for the fabrication')
      return !at(`proc-${p.kind}`, 'fabrication of the steel (holes, cuts, fittings and the like)')
    })
    return noSteel ? [] : [next]
  })
  const connections = (steel.connections ?? []).filter(c => !line(`st-conn-${c.kind}-${openingId}|${openingId}`, 'connections and fabrications'))
  const noHiab = line(`st-hiab-job|${openingId}`, 'the Hiab or crane')
  return { steel: { ...steel, members, connections, hiab: noHiab ? false : steel.hiab }, claims }
}

const LINE_WORDS: Record<string, string> = {
  beam: 'the steel beam', post: 'the steel posts', plates: 'base plates and holding-down bolts', 'plates-sub': 'base plates and holding-down bolts', 'pad-concrete': 'the concrete pads under the posts',
  'pad-spoil': 'taking away the soil from the pad holes', 'steel-sub': 'the steel', plate: 'the welded plate', 'plate-weld': 'the welded plate', padstone: 'padstones', hiab: 'the Hiab or crane',
  'case-board': 'fire protection to the steel', intumescent: 'the intumescent coating', lintel: 'the lintel', lintelpads: 'padstones under the lintel', tray: 'the cavity tray', weeps: 'weep vents',
  closers: 'cavity closers', rubble: 'taking the rubble away', props: 'needles and props', makegood: 'making good the jambs', engineer: "the structural engineer's calculations",
}
const WALL_WORDS: Record<StructuralOpening['wall'], string> = { cavity: 'cavity wall', solid: 'solid brick wall', block: 'solid block wall' }

export interface StructuralTools {
  /** the opening's steel made safe (lib/wall-steel.ts cleanWallSteel) */
  cleanSteel: (x: unknown) => WallSteel
  /** the section the span table picks (lib/structural-openings-units.ts beamFor) */
  sectionFor: (spanM: number, load: StructuralOpening['loadAbove']) => string
  /** the engine's phrase for one opening (the first of its `parts` from lib/structural-openings-steel.ts priceOpenings) */
  words: (o: StructuralOpening) => string
}

export interface PricedStructural {
  /** the openings with what is unticked taken out */
  views: StructuralOpening[]
  /** the phrases of the openings that have something unticked, by id (the others keep the engine's) */
  parts: Record<string, string[]>
  notIncluded: string[]
  nothingOver: boolean
  propsOff: boolean
  engineerOff: boolean
  dustOff: boolean
  buildingControlOff: boolean
  /** the things we still fit whose supply is unticked, in plain words */
  supply?: string[]
}

/** `supply`: the unticked material lines whose work is still priced, so they stay in the words and only their supply is left out */
export function pricedStructural(openings: StructuralOpening[], ids: readonly string[], off: ReadonlySet<string>, tools: StructuralTools, supply?: ReadonlySet<string>): PricedStructural {
  const supplied = new Set([...(supply ?? [])].filter(id => off.has(id) && ids.includes(id)))
  if (supplied.size > 0) {
    const gone = new Set([...off].filter(id => !supplied.has(id)))
    return { ...pricedStructural(openings, ids, gone, tools), supply: pricedStructural(openings, ids, supplied, tools).notIncluded }
  }
  const parts: Record<string, string[]> = {}
  const claims: { words: string; off: boolean; ref: string }[] = []
  const views = openings.map(o => {
    const mine = ids.filter(id => id.endsWith(`|${o.id}`))
    const unticked = mine.filter(id => off.has(id)).map(id => id.split('|')[0])
    const gone = (key: string) => unticked.includes(key)
    const ref = o.ref.trim() || 'Opening'
    for (const id of mine) {
      const key = id.split('|')[0]
      if (key.startsWith('st-')) continue
      const extra = /^extra(\d+)$/.exec(key)
      const words = extra ? (o.extras?.[Number(extra[1])]?.name.trim() ?? '') : key.startsWith('conn-') ? 'connections and fabrications' : LINE_WORDS[key] ?? ''
      claims.push({ words, off: off.has(id), ref })
    }
    const v: StructuralOpening = { ...o }
    const widthM = o.widthMm / 1000
    if (o.over === undefined) {
      // the older beam and post fields: what the engine would pick or count is fixed first, so taking something out does not change the rest
      if (o.section === 'auto') v.section = tools.sectionFor(widthM / (o.postRole === 'mid' && o.posts > 0 ? o.posts + 1 : 1), o.loadAbove)
      v.padstones = o.padstones ?? Math.max(0, 2 * o.beams - (o.postRole === 'ends' ? o.posts : 0))
      if (gone('beam') || gone('steel-sub')) v.beams = 0
      if (gone('post') || gone('steel-sub')) v.posts = 0
      if (gone('plate') || gone('plate-weld')) v.plate = null
      if (gone('padstone')) v.padstones = 0
      v.connections = (o.connections ?? []).filter(c => !gone(`conn-${c.kind}`))
      if (gone('case-board') || gone('intumescent')) v.finish = 'none'
    } else if (o.over === 'steel') {
      const spec = tools.cleanSteel(o.steelSpec)
      const posts = spec.members.filter(isPost).reduce((t, m) => t + m.qty, 0)
      const spanM = widthM / (o.postRole === 'mid' && posts > 0 ? posts + 1 : 1)
      let taken = o.postRole === 'ends' ? posts : 0
      const members = spec.members.map(m => {
        const section = m.kind === 'beam' && m.section === 'auto' ? tools.sectionFor(spanM, spec.loadAbove) : m.section
        if (m.kind !== 'beam' || m.ends !== 'masonry' || m.padstones !== null) return { ...m, section }
        // as the engine counts them: a post carrying a beam end takes the place of a padstone
        const padstones = Math.max(0, 2 * m.qty - taken)
        taken = 0
        return { ...m, section, padstones }
      })
      const steel = pricedWallSteel({ ...spec, members }, o.id, ids, off)
      for (const [words, isOff] of steel.claims) claims.push({ words, off: isOff, ref })
      v.steelSpec = steel.steel
    } else {
      if (gone('lintel')) v.over = 'none'
      if (gone('lintelpads')) v.lintelPads = 0
    }
    let extras = (o.extras ?? []).filter((_, ix) => !gone(`extra${ix}`))
    if (o.over !== undefined && o.cavityWork && o.wall === 'cavity' && ['tray', 'weeps', 'closers', 'lintel'].some(gone)) {
      const said = [['tray', 'a cavity tray'], ['weeps', 'weep vents'], ['closers', 'cavity closers']].filter(([key]) => mine.includes(`${key}|${o.id}`) && !gone(key)).map(([, words]) => words)
      v.cavityWork = false
      if (said.length) extras = [{ name: list(said), qty: 1, unitCost: 0, category: 'materials' }, ...extras]
    }
    if (o.over !== undefined) v.extras = extras
    if (unticked.length === 0) return o
    // the engine words the steel, the lintel and the rest as for a new wall; the cut's own words are put round them here
    const phrase = tools.words({ ...v, formed: 'new-wall' })
    // (with no beam left, the steel's words start "steel: ..."; that heading is dropped with the beam)
    let bits = (/^an opening .*? formed in the new [^,]*?(?:, with (.*))?$/.exec(phrase)?.[1] ?? '').replace(/^steel: /, '')
    if (gone('pad-concrete')) bits = bits.replace(' on a concrete pad', '').replace(' on concrete pads', '')
    const size = `${(Math.round(o.widthMm / 10) / 100).toFixed(2)} x ${(Math.round(o.heightMm / 10) / 100).toFixed(2)}m`
    if (o.formed === 'cut-existing') {
      const tail = [o.loadBearing && !gone('props') && 'needles and props', !gone('rubble') && 'the rubble taken away', o.makeGood && !gone('makegood') && 'the jambs made good'].filter(Boolean) as string[]
      const body = bits ? `, with ${bits}${tail.length ? `, plus ${list(tail)}` : ''}` : tail.length ? `, with ${list(tail)}` : ''
      parts[o.id] = [`a new opening ${size} cut in the existing ${WALL_WORDS[o.wall]}${o.loadBearing ? ' (load-bearing)' : ''}${body}`]
    } else parts[o.id] = [`an opening ${size} formed in the new ${WALL_WORDS[o.wall]}${bits ? `, with ${bits}` : ''}`]
    return v
  })
  const keyOf = (id: string) => id.split('|')[0]
  const allOff = (test: (key: string) => boolean) => { const found = ids.filter(id => test(keyOf(id))); return found.length > 0 && found.every(id => off.has(id)) }
  const holds = (key: string) => key === 'beam' || key === 'post' || key === 'steel-sub' || /^st-(steel|steel-sub|timber)-/.test(key) || key === 'lintel'
  const dustOff = off.has('dust|job') && ids.includes('dust|job')
  const buildingControlOff = off.has('buildingcontrol|job') && ids.includes('buildingcontrol|job')
  const notIncluded = claimsLeftOut(claims)
  if (buildingControlOff) notIncluded.push('the Building Control notice and inspections')
  if (dustOff) notIncluded.push('dust sheets and a temporary screen')
  return {
    views, parts, notIncluded, dustOff, buildingControlOff,
    nothingOver: allOff(holds),
    propsOff: allOff(key => key === 'props'),
    engineerOff: allOff(key => key === 'engineer'),
  }
}
