// The words for the internal decoration calculator: a short line for the quote and a fuller room-by-room "what's included". Written from the rooms as they
// are set, so they follow the calculator until edited by hand. Takes only the plain summary the engine returns (type import: no runtime import of the engine).
// A cost line unticked in the breakdown is not in the price, so nothing here promises it (`cut`). With the painter's labour still priced, an unticked material is
// only its SUPPLY: the work is still said, and the supply is listed as not included (`cut.supply`).

import type { DecoRoomSummary } from './decoration-units'

/** the calculator's cost lines (ids: 'key|roomId') and the ones unticked in its breakdown */
export interface DecorationCut {
  ids: readonly string[]; off: ReadonlySet<string>
  /** the unticked material lines whose work is still priced: we still do it, only the supply is left out */
  supply?: ReadonlySet<string>
}

export interface DecorationDescribed {
  /** `protect`: false = no protection is priced for this room (its setting is off). `otherWood`: this room has "other woodwork" metres to paint (the engine gives them no phrase of their own) */
  rooms: (DecoRoomSummary & { protect?: boolean; otherWood?: boolean })[]
  /** which kinds of work appear anywhere, so the short line can name them */
  walls: boolean; ceilings: boolean; woodwork: boolean; doors: boolean; frames: boolean; stripping: boolean
  /** some "other woodwork" metres are painted somewhere */
  otherWood?: boolean
  /** absent = nothing is unticked */
  cut?: DecorationCut
}

const list = (a: string[]) => (a.length <= 1 ? (a[0] ?? '') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** what a material line's supply is called when it alone is left out, and what we still do with it */
const SUPPLY: [key: string, thing: string, we: string][] = [
  ['protect', 'dust sheets, masking tape and caulk', 'we put them down'], ['strip', 'wallpaper stripper', 'we strip the paper'], ['filler', 'filler', 'we apply it'],
  ['prep-sundries', 'sandpaper and prep sundries', 'we use them'], ['mist', 'the mist coat paint', 'we apply it'], ['sealer', 'the primer and sealer', 'we apply it'],
  ['wall-paint', 'the wall paint', 'we apply it'], ['ceiling-paint', 'the ceiling paint', 'we apply it'], ['wood-primer', 'the wood primer', 'we apply it'],
  ['wood-undercoat', 'the undercoat', 'we apply it'], ['wood-satin', 'the satin topcoat', 'we apply it'], ['wood-gloss', 'the gloss topcoat', 'we apply it'],
]
const PAINT_KEYS = ['mist', 'sealer', 'wall-paint', 'ceiling-paint', 'wood-primer', 'wood-undercoat', 'wood-satin', 'wood-gloss']

/** The words of one part of a room's work with what is unticked taken out ([] = nothing of it is priced) */
function keepPart(c: { ids: readonly string[]; off: ReadonlySet<string> }, roomId: string, p: string): string[] {
  const has = (key: string) => c.ids.includes(`${key}|${roomId}`)
  const gone = (key: string) => has(key) && c.off.has(`${key}|${roomId}`)
  const unless = (key: string) => (gone(key) ? [] : [p])
  if (p === 'strip the wallpaper') return unless('strip')
  if (p === 'fill and sand') {
    const filler = gone('filler'), sanding = gone('prep-sundries')
    return filler && sanding ? [] : filler ? ['sand down'] : sanding ? ['fill'] : [p]
  }
  if (p === 'a mist coat on the new plaster') return unless('mist')
  if (p === 'a sealer coat') return unless('sealer')
  if (p.endsWith('emulsion to the walls')) return unless('wall-paint')
  if (p.endsWith('emulsion to the ceiling')) return unless('ceiling-paint')
  // the woodwork's own topcoat is gloss when there is a gloss line, else the satin it shares with the doors and frames
  if (/^paint the (skirting boards|architraves|picture rails|other woodwork)$/.test(p)) return unless(has('wood-gloss') ? 'wood-gloss' : 'wood-satin')
  if (/^paint \d+ (door|window frame)s?$/.test(p)) return unless('wood-satin')
  return [p]
}

const OTHER_WOOD = 'paint the other woodwork'
/** a room's work with its other woodwork said, after the rest of the woodwork and before the doors and frames */
function withOtherWood(r: DecorationDescribed['rooms'][number]): DecorationDescribed['rooms'][number] {
  if (!r.otherWood) return r
  const at = r.parts.findIndex(p => /^paint \d+ (door|window frame)s?$/.test(p))
  const parts = [...r.parts]
  parts.splice(at < 0 ? parts.length : at, 0, OTHER_WOOD)
  return { ...r, parts }
}

interface Priced extends DecorationDescribed {
  /** every kind of painting that was asked for is unticked */
  nothingPainted: boolean
  /** the words for the protection at the start of the full description (null = none is claimed) */
  protect: string | null
  /** the kinds of woodwork that are named on the short line */
  woodNames: string[]
  /** "the supply of the wall paint (we apply it)" for each material we still use but do not supply */
  supplyOnly: string[]
  /** the paints among them, for the short line */
  paintSupply: string[]
}

function priced(d: DecorationDescribed): Priced {
  const c = d.cut
  const supplied = new Set(c ? c.ids.filter(id => c.off.has(id) && c.supply?.has(id)) : [])
  // what is not in the price at all (an unticked material we still use is not "gone")
  const cut = c ? { ids: c.ids, off: new Set([...c.off].filter(id => !supplied.has(id))) } : null
  const anyGone = !!cut && cut.ids.some(id => cut.off.has(id))
  const asked = d.rooms.map(withOtherWood)
  const rooms = cut && anyGone ? asked.map(r => ({ ...r, parts: r.parts.flatMap(p => keepPart(cut, r.roomId, p)) })) : asked
  const had = (test: (p: string) => boolean) => asked.some(r => r.parts.some(test))
  const has = (test: (p: string) => boolean) => rooms.some(r => r.parts.some(test))
  // a kind of work is still named unless it was priced before and nothing of it is now
  const still = (flag: boolean, test: (p: string) => boolean) => flag && !(had(test) && !has(test))
  const walls = still(d.walls, p => p.endsWith('emulsion to the walls'))
  const ceilings = still(d.ceilings, p => p.endsWith('emulsion to the ceiling'))
  const stripping = still(d.stripping, p => p === 'strip the wallpaper')
  // woodwork, doors and frames are named only when a room really has them to paint (not for 0 doors, 0 frames or rails alone)
  const woodPart = (p: string) => /^paint the (skirting boards|architraves|picture rails)$/.test(p)
  const named = (what: string) => has(p => p === `paint the ${what}`)
  let woodNames: string[] = []
  if (d.woodwork) {
    woodNames = named('skirting boards') && named('architraves')
      ? ['skirting boards and architraves']
      : ['skirting boards', 'architraves', 'picture rails'].filter(named)
    const topcoats = cut ? cut.ids.filter(id => /^wood-(satin|gloss)\|/.test(id)) : []
    const other = (p: string) => p === OTHER_WOOD
    if (has(other)) woodNames = woodNames.length ? [...woodNames.flatMap(w => w.split(' and ')), 'other woodwork'] : ['woodwork']
    // (said for the job as a whole, where no room says it has any)
    else if (woodNames.length === 0 && d.otherWood && !had(woodPart) && !had(other) && !(topcoats.length > 0 && topcoats.every(id => cut!.off.has(id)))) woodNames = ['woodwork']
  }
  const woodwork = woodNames.length > 0
  const doors = d.doors && has(p => /^paint \d+ doors?$/.test(p))
  const frames = d.frames && has(p => /^paint \d+ window frames?$/.test(p))
  const isPaint = (p: string) => /emulsion to the |^paint |a mist coat|a sealer coat/.test(p)
  const nothingPainted = had(isPaint) && !has(isPaint)

  // protection is claimed only for the rooms that have it priced
  const gone = (id: string) => !!cut && cut.ids.includes(id) && cut.off.has(id)
  const isProtected = (r: DecorationDescribed['rooms'][number]) => r.protect !== false && !gone(`protect|${r.roomId}`)
  let protect: string | null = 'protect floors and fittings'
  if (d.rooms.some(r => !isProtected(r))) {
    const on = d.rooms.filter(r => isProtected(r) && (r.protect === true || !c || c.ids.includes(`protect|${r.roomId}`)))
    protect = on.length ? `protect floors and fittings in ${list(on.map(r => r.name))}` : null
  }

  const supplyOnly: string[] = [], paintSupply: string[] = []
  for (const [key, thing, we] of SUPPLY) {
    const have = d.rooms.filter(r => c?.ids.includes(`${key}|${r.roomId}`))
    const off = have.filter(r => supplied.has(`${key}|${r.roomId}`))
    if (off.length === 0) continue
    supplyOnly.push(`the supply of ${thing}${off.length === have.length ? '' : ` in ${list(off.map(r => r.name))}`} (${we})`)
    if (PAINT_KEYS.includes(key)) paintSupply.push(thing)
  }
  return { ...d, rooms, walls, ceilings, woodwork, doors, frames, stripping, nothingPainted, protect, woodNames, supplyOnly, paintSupply }
}

export function describeDecorationShort(input: DecorationDescribed): string {
  const d = priced(input)
  const n = d.rooms.length
  if (n === 0) return 'Internal decoration — no rooms yet.'
  const works: string[] = []
  if (d.walls) works.push('walls')
  if (d.ceilings) works.push('ceilings')
  works.push(...d.woodNames)
  if (d.doors) works.push('doors')
  if (d.frames) works.push('window frames')
  const names = n <= 4 ? ` (${list(d.rooms.map(r => r.name))})` : ''
  const job = d.nothingPainted ? 'preparing the surfaces' : `preparing and painting the ${works.length ? list(works) : 'surfaces'}`
  const supply = d.paintSupply.length ? ` (supply of ${d.paintSupply.length > 3 ? 'the paint' : list(d.paintSupply)} not included)` : ''
  return `Internal decoration to ${n} room${n === 1 ? '' : 's'}${names}: ${d.stripping ? 'stripping, ' : ''}${job}${supply}.`
}

export function describeDecoration(input: DecorationDescribed): string {
  const d = priced(input)
  if (d.rooms.length === 0) return 'No rooms are included yet.'
  const doing = d.nothingPainted ? 'prepare the surfaces' : 'prepare the surfaces and paint'
  const lines = [`${cap([d.protect, doing].filter(Boolean).join(', '))}, room by room:`]
  for (const r of d.rooms) {
    lines.push(`${r.name}: ${r.parts.length ? cap(list(r.parts)) : 'nothing included'}.`)
  }
  if (!d.nothingPainted) lines.push('Paint colours and finishes to be agreed with the client before work starts.')
  if (d.supplyOnly.length) lines.push(`Not included: ${d.supplyOnly.join(', ')}.`)
  return lines.join('\n')
}
