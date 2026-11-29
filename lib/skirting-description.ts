// The words for the Skirtings, Architraves & Trim calculator on the quote: a short line (printed on the quote) and the full room-by-room description (the "What's included" text). Pure, so they follow the rooms until
// edited by hand. No imports needed from the engine: the screen passes in each room already worded (its `parts`). A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is
// listed under "Not included" (`cut`). With the carpenter's labour still priced, an unticked material is only its SUPPLY: we still fit it, and the supply is listed as not included (`cut.supply`). Timber the client
// supplies is never called ours.

export interface TrimDescriptionRoom {
  /** the room's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  name: string
  /** plain phrases from the engine: "14.1m of 120mm primed MDF chamfered skirting", "70mm primed MDF chamfered architrave to 1 door" */
  parts: string[]
  /** the client supplies this room's timber (we fit only) */
  clientSupplies?: boolean
  /** external (mitred) corners in this room's skirting; not said = there are some */
  externalCorners?: number
}
/** the calculator's cost lines (ids: 'key|roomId') and the ones unticked in its breakdown */
export interface TrimCut {
  ids: readonly string[]; off: ReadonlySet<string>
  /** the unticked material lines whose work is still priced: we still fit them, only the supply is left out */
  supply?: ReadonlySet<string>
}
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

const ITEMS: [key: string, words: string, supplyWords: string, we: string][] = [
  ['skirt', 'skirting', 'the skirting', 'we fit it'], ['plinth', 'plinth blocks', 'the plinth blocks', 'we fit them'], ['arch', 'architraves', 'the architraves', 'we fit them'],
  ['rail-dado', 'dado rail', 'the dado rail', 'we fit it'], ['rail-picture', 'picture rail', 'the picture rail', 'we fit it'], ['rail-scotia', 'scotia or quadrant', 'the scotia or quadrant', 'we fit it'],
  ['sundries', 'adhesive, pins, filler and caulk', 'adhesive, pins, filler and caulk', 'we use them'],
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
  const c = i.cut
  const supplied = new Set(c ? c.ids.filter(id => c.off.has(id) && c.supply?.has(id)) : [])
  // what is not in the price at all (an unticked material we still fit is not "gone")
  const out = new Set(c ? [...c.off].filter(id => !supplied.has(id)) : [])
  const gone = (r: TrimDescriptionRoom, key: string) => !!c && !!r.id && c.ids.includes(`${key}|${r.id}`) && out.has(`${key}|${r.id}`)
  const rooms = c && c.ids.some(id => out.has(id)) ? i.rooms.map(r => ({ ...r, parts: r.parts.filter(p => !gone(r, lineOf(p))) })).filter(r => r.parts.length > 0) : withParts(i)
  // a kind of trim is claimed only when a room really has some priced
  const groups = new Set<string>(rooms.flatMap(r => r.parts.map(p => groupOf(lineOf(p)))))
  const notIncluded: string[] = [], supplyOnly: string[] = [], shortSupply: string[] = []
  for (const [key, words, supplyWords, we] of ITEMS) {
    const had = i.rooms.filter(r => !!r.id && !!c?.ids.includes(`${key}|${r.id}`))
    const off = had.filter(r => gone(r, key))
    if (off.length) notIncluded.push(off.length === had.length ? words : `${words} (${off.map(r => r.name).join(', ')})`)
    const theirs = had.filter(r => supplied.has(`${key}|${r.id}`))
    if (theirs.length) {
      supplyOnly.push(`the supply of ${supplyWords}${theirs.length === had.length ? '' : ` in ${list(theirs.map(r => r.name))}`} (${we})`)
      if (key !== 'sundries') shortSupply.push(words)
    }
  }
  return {
    rooms, notIncluded: [...supplyOnly, ...notIncluded], shortSupply, anySupply: supplied.size > 0,
    skirting: groups.has('skirting'), architrave: groups.has('architrave'), other: groups.has('other'),
    externals: rooms.some(r => (r.externalCorners ?? 1) > 0 && r.parts.some(p => lineOf(p) === 'skirt')),
    fixingsOff: !!c && c.ids.some(id => id.startsWith('sundries|') && out.has(id)),
    clients: rooms.filter(r => r.clientSupplies),
  }
}

export function describeTrimShort(i: TrimDescriptionInput): string {
  const p = priced(i)
  const names = p.rooms.map(r => r.name)
  if (names.length === 0) return p.notIncluded.length ? 'Joinery trim: see what is not included.' : 'Skirtings, architraves and trim.'
  const what = list([p.skirting && 'skirtings', p.architrave && 'architraves', p.other && 'trim'].filter(Boolean) as string[])
  const allClient = p.clients.length === p.rooms.length
  const theirs = p.clients.length && !allClient ? `the client supplies the timber for ${list(p.clients.map(r => r.name))}` : ''
  if (p.anySupply) {
    const notes = [p.shortSupply.length ? `supply of ${p.shortSupply.length > 3 ? 'the timber' : list(p.shortSupply)} not included` : '', theirs].filter(Boolean).join('; ')
    return `Fit ${what}${allClient ? ' supplied by the client' : ''}: ${list(names)}${notes ? ` (${notes})` : ''}.`
  }
  if (allClient) return `Fit ${what} supplied by the client: ${list(names)}.`
  return `Supply and fit ${what}: ${list(names)}${theirs ? ` (${theirs})` : ''}.`
}

export function describeTrim(i: TrimDescriptionInput): string {
  const p = priced(i)
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}taking off the old skirting or doors, the door and window units themselves (priced with the windows and doors), painting and decorating, or making good the plaster or the floor.`
  if (p.rooms.length === 0) return p.notIncluded.length ? notIncluded : 'Skirtings, architraves and trim.'
  const what = [p.skirting && 'skirting', p.architrave && 'architrave', p.other && (p.skirting || p.architrave ? 'other trim' : 'trim')].filter(Boolean) as string[]
  const how = [p.skirting && 'scribed to the floor and walls', p.externals && 'mitred at the external corners', !p.fixingsOff && 'fixed with adhesive and pins'].filter(Boolean) as string[]
  const allClient = p.clients.length === p.rooms.length
  const verb = p.anySupply || allClient ? 'Fit' : 'Supply and fit'
  const fitOnly = !p.anySupply && !allClient && p.clients.length > 0 ? ' (fit only where the client supplies the timber)' : ''
  const lines: string[] = [`${verb} the ${list(what)}${allClient ? ' supplied by the client' : ''} in the rooms below${fitOnly}${how.length ? `, ${list(how)}` : ''}.`]
  for (const r of p.rooms) lines.push(`${r.name}: ${list(r.parts)}.`)
  if (i.anyClientSupplied) lines.push('Where the client supplies the timber, we fit it only: the profile and the quantity are to be confirmed before work starts.')
  if (i.occupied) lines.push('The house is lived in: floors and furniture are protected and the work is cleared up each day.')
  if (p.skirting || p.architrave) lines.push(i.anyUnprimed
    ? 'Raw timber is left ready for priming and finishing.'
    : 'Primed trim is fitted ready for painting.')
  lines.push(notIncluded)
  return lines.join('\n')
}
