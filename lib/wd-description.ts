// The words for the Windows and Doors calculators on the quote: a short line (printed on the quote) and the full schedule description (the "What's included" text). Pure, so they follow the calculator until edited by hand.
// THE WORDS COME FROM WHAT IS IN THE SCHEDULE, never from which calculator is open: internal doors only reads as internal doors, windows only as windows, and what the client supplies is never called "supply and fit".
// Only type imports from the engine: the screen passes in each opening already worded (its `parts`) and one `unit` per opening saying what it is and what goes with it.
import type { OpeningKind } from './wd-units'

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
}
export interface WdDescriptionInput {
  openings: WdDescriptionOpening[]
  units: WdDescriptionUnit[]
  anyProvisional: boolean
  /** which calculator it is: only names an empty schedule */
  scope?: 'all' | 'windows' | 'doors'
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

export function describeWdShort(i: WdDescriptionInput): string {
  const units = i.units.filter(u => u.qty > 0)
  if (units.length === 0) return `${scopeName(i)}.`
  const ours = counts(units.filter(u => !u.client)), theirs = counts(units.filter(u => u.client))
  const first = ours.length && theirs.length ? `Supply and fit ${list(ours)}, and fit ${list(theirs)} supplied by the client.`
    : theirs.length ? `Fit ${list(theirs)} supplied by the client.`
      : `Supply and fit ${list(ours)}.`
  const work = workSentence(units)
  return work ? `${first} ${work}` : first
}

export function describeWd(i: WdDescriptionInput): string {
  const units = i.units.filter(u => u.qty > 0)
  if (i.openings.length === 0 || units.length === 0) return `${scopeName(i)}.`
  const outer = units.filter(u => !isInternal(u)), internal = units.filter(isInternal)
  const lines: string[] = []

  if (outer.length) {
    const word = (f: (u: WdDescriptionUnit) => boolean, one: string, many: string) => { const n = total(outer.filter(f)); return n === 0 ? '' : n === 1 ? one : many }
    const nouns = [word(isWindow, 'window', 'windows'), word(isExternal, 'external door', 'external doors'), word(isGarage, 'garage door', 'garage doors'), word(isSidePanel, 'door side panel', 'door side panels')].filter(Boolean)
    const allClient = outer.every(u => u.client)
    // a garage door on its own is not "sealed in its opening"
    const sealed = outer.every(isGarage) ? '' : `, set and sealed in ${total(outer) === 1 ? 'its opening' : 'their openings'}`
    lines.push(`${allClient ? 'Fit' : 'Supply and fit'} the ${list(nouns)} on the schedule below${allClient ? ', supplied by the client' : ''}${sealed}.`)
  }
  const linings = internal.some(u => u.lining && !u.existingFrame && u.kind !== 'door-int-pocket')
  const architraves = internal.some(u => u.architrave)
  const furniture = internal.some(u => u.ironmongery && !u.clientFurniture)
  if (internal.length) {
    const one = total(internal) === 1
    const allClient = internal.every(u => u.client)
    const trims = [linings && (one ? 'lining' : 'linings'), architraves && (one ? 'architrave' : 'architraves'), furniture && 'ironmongery'].filter(Boolean) as string[]
    const withTrims = trims.length === 0 ? '' : `${allClient ? ', and supply and fit the ' : ', with the '}${list(trims)} listed`
    lines.push(`${allClient ? 'Hang' : 'Supply and hang'} the internal ${one ? 'door' : 'doors'} on the schedule below${allClient ? ', supplied by the client' : ''}${withTrims}.`)
  }

  for (const o of i.openings) lines.push(`${o.ref.trim() || 'Opening'}${o.location.trim() ? ` (${o.location.trim()})` : ''}: ${o.parts[0] ?? ''}${o.parts.length > 1 ? `, with ${list(o.parts.slice(1))}` : ''}.`)

  if (i.anyProvisional) lines.push('Where a unit is a provisional sum, the price is an allowance: the final price follows the unit chosen.')
  if (outer.some(u => u.client)) lines.push('Where the client supplies the unit, we fit it only: the size and delivery are to be confirmed before the opening is closed up.')
  else if (internal.some(u => u.client)) lines.push('Where the client supplies a door, we fit it only: the sizes are to be checked, and the door on site, before it is fitted.')
  if (internal.some(u => u.ironmongery && u.clientFurniture)) lines.push('Where the client supplies the door furniture (handles, hinges and latch), we fit it only: it is to be on site before the doors are fitted.')

  // replacement windows and glazed or external doors need certifying; an opening newly made goes through Building Control with its own work, and a garage door needs neither
  const replaced = outer.filter(u => !u.work && !isGarage(u))
  if (replaced.length) {
    const what = [replaced.some(isWindow) && 'windows', replaced.some(u => !isWindow(u)) && 'external doors'].filter(Boolean) as string[]
    lines.push(`Replacement ${list(what)} need FENSA or Building Control approval: the certificate is issued after fitting.`)
  }

  const worked = units.filter(u => !!u.work)
  const design = 'plastering the reveals, painting and decorating, making good plaster, or any structural design beyond the lintels and beams listed'
  if (worked.length === units.length) lines.push(`Not included: ${design} (the structural engineer's calculations only where stated).`)
  else if (worked.length) lines.push(`Where an opening is formed or cut in the wall it is described above, with what goes over it; for the other openings the lintels, cavity closers and reveals are not included unless listed elsewhere on this quote. Not included: ${design}.`)
  else {
    const out: string[] = []
    if (outer.length) out.push('lintels, cavity closers and work to the reveals')
    // an internal door's trim that none of them has
    const takesLining = internal.filter(u => !u.existingFrame && u.kind !== 'door-int-pocket')
    if (takesLining.length && !linings) out.push('new door linings')
    if (internal.length && !architraves) out.push('architraves')
    if (internal.length && !internal.some(u => u.ironmongery)) out.push('door handles, hinges and latches')
    out.push('painting and decorating', 'making good plaster')
    lines.push(`Not included unless listed elsewhere on this quote: ${out.join(', ')}, or any structural work.`)
  }
  return lines.join('\n')
}
