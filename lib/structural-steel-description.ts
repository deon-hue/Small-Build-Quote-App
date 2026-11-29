// The words for the Steel Beams, Columns & Posts calculator on the quote: a short line (printed on the quote) and the full member-by-member description (the "What's included" text). Pure, so they follow the members
// until edited by hand. No imports needed from the engine: the screen passes in each member already worded (its `parts`).
// A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is listed under "Not included": pricedSteelwork gives the members with those things taken out (the screen asks the
// engine only for their words).

import type { SteelMember } from './structural-steel-units'

export interface SteelDescriptionMember {
  ref: string
  location: string
  /** plain phrases from the engine: "203 × 133 UB 25 steel beam, 4.20m long, bearing on padstones, shop primed" */
  parts: string[]
  name: string
}
export interface SteelDescriptionInput {
  members: SteelDescriptionMember[]
  anySteelContractor: boolean
  engineer: boolean
  buildingControl: boolean
  hiabVisits: number
  occupied: boolean
  /** the engineer's line is unticked (the Building Control notice is still said when it is priced) */
  engineerOff?: boolean
  /** the unticked things in plain words */
  notIncluded?: string[]
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const withParts = (i: SteelDescriptionInput) => i.members.filter(x => x.parts.length > 0)
const nameOf = (x: SteelDescriptionMember) => `${x.ref.trim() || x.name}${x.location.trim() ? ` (${x.location.trim()})` : ''}`

export function describeSteelworkShort(i: SteelDescriptionInput): string {
  const m = withParts(i)
  if (m.length === 0) return i.notIncluded?.length ? 'Structural steelwork: see what is not included.' : 'Structural steelwork: beams, columns and posts.'
  return `Structural steelwork: ${list(m.map(nameOf))}.`
}

export function describeSteelwork(i: SteelDescriptionInput): string {
  const m = withParts(i)
  const notIncluded = `Not included: ${(i.notIncluded ?? []).map(x => `${x}, `).join('')}the foundations beyond any pads listed, floor or roof timbers carried by the members, making good, plastering or decorating.`
  if (m.length === 0) return i.notIncluded?.length ? notIncluded : 'Structural steelwork: beams, columns and posts.'
  const lines: string[] = ['Supply and fix the structural members below.']
  for (const x of m) lines.push(`${nameOf(x)}: ${x.parts.join('; ')}.`)
  if (i.anySteelContractor) lines.push('Where a steelwork contractor supplies and fixes the steel, their price covers the supply, delivery and fixing of the steel.')
  if (i.hiabVisits > 0) lines.push(`${i.hiabVisits === 1 ? 'A Hiab or lorry crane lifts' : `${i.hiabVisits} Hiab or lorry crane visits lift`} the steel into place.`)
  if (i.engineer) lines.push(`The steel is to the structural engineer's design and calculations${i.buildingControl ? ', with the Building Control notice and inspections' : ''}; the sections priced are indicative until the design is issued.`)
  else if (i.engineerOff && i.buildingControl) lines.push('The Building Control notice and inspections are included.')
  if (i.occupied) lines.push('The house is lived in: floors and furniture are protected and the dust is kept down.')
  lines.push(notIncluded)
  return lines.join('\n')
}

// ── What is unticked in the breakdown ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const MEMBER_WORDS: Record<SteelMember['kind'], string> = { beam: 'the steel beam', column: 'the steel column', hollow: 'the steel post', lvl: 'the timber beam', 'timber-post': 'the timber post' }

/** the plain words for what a member's cost line pays for ('' = a sundry the words never mention) */
function lineWords(key: string, m: SteelMember): string {
  if (key === 'steel' || key === 'steel-sub' || key === 'timber') return MEMBER_WORDS[m.kind]
  if (key === 'plate' || key === 'plate-sub' || key === 'plate-weld') return 'the welded plate'
  if (key === 'plates') return m.plate ? 'holding-down bolts and grout' : 'base plates and holding-down bolts'
  if (/^proc-.*-mat$/.test(key)) return 'the steel and fittings for the fabrication'
  if (key.startsWith('proc-')) return 'fabrication of the steel (holes, cuts, fittings and the like)'
  const words: Record<string, string> = {
    galv: 'galvanising', padstone: 'padstones', endplates: 'end plates and bolts', props: 'needles and props', intumescent: 'the intumescent coating', 'case-board': 'fire protection to the steel',
    fixings: 'the fixings for the timber', 'pad-concrete': 'the concrete pads under the posts', 'pad-spoil': 'taking away the soil from the pad holes',
  }
  return words[key] ?? ''
}

export interface PricedSteelwork {
  /** the members still in the price, with what is unticked taken out */
  views: SteelMember[]
  /** the phrases of the members that have something unticked, by id (the others keep the engine's) */
  parts: Record<string, string[]>
  notIncluded: string[]
  hiabOff: boolean
  engineerOff: boolean
  buildingControlOff: boolean
}

/** `words` asks the engine for one member's phrases (the `parts` of lib/structural-steel-units.ts calculateSteelwork for that member alone) */
export function pricedSteelwork(members: SteelMember[], ids: readonly string[], off: ReadonlySet<string>, words: (m: SteelMember) => string[]): PricedSteelwork {
  const parts: Record<string, string[]> = {}
  const claims = new Map<string, { off: string[]; kept: boolean }>()
  const views = members.flatMap((m): SteelMember[] => {
    const mine = ids.filter(id => id.endsWith(`|${m.id}`))
    const unticked = mine.filter(id => off.has(id)).map(id => id.split('|')[0])
    const ref = m.ref.trim() || 'Member'
    for (const id of mine) {
      const said = lineWords(id.split('|')[0], m)
      if (!said) continue
      const e = claims.get(said) ?? { off: [], kept: false }
      if (off.has(id)) { if (!e.off.includes(ref)) e.off.push(ref) } else e.kept = true
      claims.set(said, e)
    }
    if (unticked.length === 0) return [m]
    const gone = (key: string) => unticked.includes(key)
    if (gone('steel') || gone('steel-sub') || gone('timber')) return []
    const v: SteelMember = { ...m }
    const plateOff = gone('plate') || gone('plate-sub') || gone('plate-weld')
    if (plateOff) v.plate = null
    const seen: Record<string, number> = {}
    v.processes = (m.processes ?? []).filter(p => {
      const n = (seen[p.kind] = (seen[p.kind] ?? -1) + 1)
      return !gone(`proc-${p.kind}${n ? n : ''}`)
    })
    if (gone('galv')) v.finish = 'primed'
    if (gone('intumescent') || gone('case-board')) v.finish = 'none'
    if (gone('pad-concrete')) v.pad = false
    // a base plate is claimed only while the one that pays for it is: the standard set, or a plate welded to the foot
    const noBasePlate = (gone('plates') && !m.plate) || (plateOff && !!m.plate && m.plate.position !== 'top')
    parts[m.id] = words(v).map(p => {
      let out = p
      if (gone('padstone')) out = out.replace(', bearing on padstones', '')
      if (gone('endplates')) out = out.replace(', bolted through end plates', '')
      if (noBasePlate) out = out.includes(' on base plates on concrete pads') ? out.replace(' on base plates', '') : out.replace(', on base plates', '')
      return out
    })
    return [v]
  })
  const jobOff = (id: string) => ids.includes(id) && off.has(id)
  const hiabOff = jobOff('hiab|job'), engineerOff = jobOff('engineer|job'), buildingControlOff = jobOff('buildingcontrol|job')
  const notIncluded = [...claims].filter(([, e]) => e.off.length > 0).map(([said, e]) => (e.kept ? `${said} (${e.off.join(', ')})` : said))
  if (engineerOff) notIncluded.push("the structural engineer's calculations")
  if (buildingControlOff) notIncluded.push('the Building Control notice and inspections')
  if (hiabOff) notIncluded.push('the Hiab or crane')
  return { views, parts, notIncluded, hiabOff, engineerOff, buildingControlOff }
}
