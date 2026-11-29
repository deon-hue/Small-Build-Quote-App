// The words for the Skirtings, Architraves & Trim calculator on the quote: a short line (printed on the quote) and the full room-by-room description (the "What's included" text). Pure, so they follow the rooms until
// edited by hand. No imports needed from the engine: the screen passes in each room already worded (its `parts`). A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is
// listed under "Not included" (`cut`).

export interface TrimDescriptionRoom {
  /** the room's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  name: string
  /** plain phrases from the engine: "14.1m of 120mm primed MDF chamfered skirting", "70mm primed MDF chamfered architrave to 1 door" */
  parts: string[]
}
/** the calculator's cost lines (ids: 'key|roomId') and the ones unticked in its breakdown */
export interface TrimCut { ids: readonly string[]; off: ReadonlySet<string> }
export interface TrimDescriptionInput {
  rooms: TrimDescriptionRoom[]
  anyClientSupplied: boolean
  anyUnprimed: boolean
  occupied: boolean
  /** absent = nothing is unticked */
  cut?: TrimCut
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const withParts = (i: TrimDescriptionInput) => i.rooms.filter(r => r.parts.length > 0)

const ITEMS: [string, string][] = [
  ['skirt', 'skirting'], ['plinth', 'plinth blocks'], ['arch', 'architraves'], ['rail-dado', 'dado rail'], ['rail-picture', 'picture rail'], ['rail-scotia', 'scotia or quadrant'],
  ['sundries', 'adhesive, pins, filler and caulk'],
]

/** which cost line a phrase of a room's work comes from */
function lineOf(p: string): string {
  if (p.includes('architrave to ')) return 'arch'
  if (/ plinth blocks?$/.test(p)) return 'plinth'
  const rail = /^[\d.]+m of (dado rail|picture rail|scotia or quadrant)/.exec(p)
  if (rail) return rail[1] === 'dado rail' ? 'rail-dado' : rail[1] === 'picture rail' ? 'rail-picture' : 'rail-scotia'
  return p.includes(' skirting') ? 'skirt' : ''
}
const groupOf = (key: string) => (key === 'skirt' ? 'skirting' : key === 'arch' ? 'architrave' : 'other')

function priced(i: TrimDescriptionInput) {
  const base = { rooms: withParts(i), skirtingGone: false, architraveGone: false, otherGone: false, fixingsOff: false, noTimber: false, notIncluded: [] as string[] }
  const c = i.cut
  if (!c || !c.ids.some(id => c.off.has(id))) return base
  const gone = (r: TrimDescriptionRoom, key: string) => !!r.id && c.ids.includes(`${key}|${r.id}`) && c.off.has(`${key}|${r.id}`)
  const rooms = i.rooms.map(r => ({ ...r, parts: r.parts.filter(p => !gone(r, lineOf(p))) })).filter(r => r.parts.length > 0)
  const groups = (rs: TrimDescriptionRoom[]) => new Set<string>(rs.flatMap(r => r.parts.map(p => groupOf(lineOf(p)))))
  const before = groups(i.rooms), after = groups(rooms)
  const lost = (g: string) => before.has(g) && !after.has(g)
  const notIncluded: string[] = []
  for (const [key, words] of ITEMS) {
    const had = i.rooms.filter(r => !!r.id && c.ids.includes(`${key}|${r.id}`))
    const off = had.filter(r => gone(r, key))
    if (off.length) notIncluded.push(off.length === had.length ? words : `${words} (${off.map(r => r.name).join(', ')})`)
  }
  return {
    rooms, notIncluded, skirtingGone: lost('skirting'), architraveGone: lost('architrave'), otherGone: lost('other'),
    fixingsOff: c.ids.some(id => id.startsWith('sundries|') && c.off.has(id)),
    noTimber: !rooms.some(r => r.parts.some(p => lineOf(p) !== 'plinth')),
  }
}

export function describeTrimShort(i: TrimDescriptionInput): string {
  const p = priced(i)
  const names = p.rooms.map(r => r.name)
  if (names.length === 0) return p.notIncluded.length ? 'Joinery trim: see what is not included.' : 'Skirtings, architraves and trim.'
  const what = [!p.skirtingGone && 'skirtings', !p.architraveGone && 'architraves', !p.otherGone && 'trim'].filter(Boolean) as string[]
  return `Supply and fit ${list(what)}: ${list(names)}.`
}

export function describeTrim(i: TrimDescriptionInput): string {
  const p = priced(i)
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}taking off the old skirting or doors, the door and window units themselves (priced with the windows and doors), painting and decorating, or making good the plaster or the floor.`
  if (p.rooms.length === 0) return p.notIncluded.length ? notIncluded : 'Skirtings, architraves and trim.'
  const what = [!p.skirtingGone && 'skirting', !p.architraveGone && 'architrave', !p.otherGone && (p.skirtingGone && p.architraveGone ? 'trim' : 'other trim')].filter(Boolean) as string[]
  const how = [!p.skirtingGone && 'scribed to the floor and walls', !p.skirtingGone && 'mitred at the external corners', !p.fixingsOff && 'fixed with adhesive and pins'].filter(Boolean) as string[]
  const lines: string[] = [`Supply and fit the ${list(what)} in the rooms below${how.length ? `, ${list(how)}` : ''}.`]
  for (const r of p.rooms) lines.push(`${r.name}: ${list(r.parts)}.`)
  if (i.anyClientSupplied) lines.push('Where the client supplies the timber, we fit it only: the profile and the quantity are to be confirmed before work starts.')
  if (i.occupied) lines.push('The house is lived in: floors and furniture are protected and the work is cleared up each day.')
  if (!p.noTimber) lines.push(i.anyUnprimed
    ? 'Raw timber is left ready for priming and finishing.'
    : 'Primed trim is fitted ready for painting.')
  lines.push(notIncluded)
  return lines.join('\n')
}
