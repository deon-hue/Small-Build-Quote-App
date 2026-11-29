// The words for the internal decoration calculator: a short line for the quote and a fuller room-by-room "what's included". Written from the rooms as they
// are set, so they follow the calculator until edited by hand. Takes only the plain summary the engine returns (type import: no runtime import of the engine).
// A cost line unticked in the breakdown is not in the price, so nothing here promises it (`cut`).

import type { DecoRoomSummary } from './decoration-units'

/** the calculator's cost lines (ids: 'key|roomId') and the ones unticked in its breakdown */
export interface DecorationCut { ids: readonly string[]; off: ReadonlySet<string> }

export interface DecorationDescribed {
  rooms: DecoRoomSummary[]
  /** which kinds of work appear anywhere, so the short line can name them */
  walls: boolean; ceilings: boolean; woodwork: boolean; doors: boolean; frames: boolean; stripping: boolean
  /** absent = nothing is unticked */
  cut?: DecorationCut
}

const list = (a: string[]) => (a.length <= 1 ? (a[0] ?? '') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The words of one part of a room's work with what is unticked taken out ([] = nothing of it is priced) */
function keepPart(c: DecorationCut, roomId: string, p: string): string[] {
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
  if (/^paint the (skirting boards|architraves|picture rails)$/.test(p)) return unless(has('wood-gloss') ? 'wood-gloss' : 'wood-satin')
  if (/^paint \d+ (door|window frame)s?$/.test(p)) return unless('wood-satin')
  return [p]
}

interface Priced extends DecorationDescribed {
  /** every kind of painting that was asked for is unticked */
  nothingPainted: boolean
  /** the words for the protection at the start of the full description (null = none is claimed) */
  protect: string | null
}

function priced(d: DecorationDescribed): Priced {
  const same: Priced = { ...d, nothingPainted: false, protect: 'protect floors and fittings' }
  const c = d.cut
  if (!c || !c.ids.some(id => c.off.has(id))) return same
  const rooms = d.rooms.map(r => ({ ...r, parts: r.parts.flatMap(p => keepPart(c, r.roomId, p)) }))
  const had = (test: (p: string) => boolean) => d.rooms.some(r => r.parts.some(test))
  const has = (test: (p: string) => boolean) => rooms.some(r => r.parts.some(test))
  // a kind of work is still named unless it was priced before and nothing of it is now
  const still = (flag: boolean, test: (p: string) => boolean) => flag && !(had(test) && !has(test))
  const walls = still(d.walls, p => p.endsWith('emulsion to the walls'))
  const ceilings = still(d.ceilings, p => p.endsWith('emulsion to the ceiling'))
  const woodwork = still(d.woodwork, p => /^paint the (skirting boards|architraves|picture rails)$/.test(p))
  const doors = still(d.doors, p => /^paint \d+ doors?$/.test(p))
  const frames = still(d.frames, p => /^paint \d+ window frames?$/.test(p))
  const stripping = still(d.stripping, p => p === 'strip the wallpaper')
  const isPaint = (p: string) => /emulsion to the |^paint |a mist coat|a sealer coat/.test(p)
  const nothingPainted = had(isPaint) && !has(isPaint)

  const protectIds = c.ids.filter(id => id.startsWith('protect|'))
  let protect: string | null = 'protect floors and fittings'
  if (protectIds.some(id => c.off.has(id))) {
    const on = d.rooms.filter(r => protectIds.includes(`protect|${r.roomId}`) && !c.off.has(`protect|${r.roomId}`))
    protect = on.length ? `protect floors and fittings in ${list(on.map(r => r.name))}` : null
  }
  return { ...d, rooms, walls, ceilings, woodwork, doors, frames, stripping, nothingPainted, protect }
}

export function describeDecorationShort(input: DecorationDescribed): string {
  const d = priced(input)
  const n = d.rooms.length
  if (n === 0) return 'Internal decoration — no rooms yet.'
  const works: string[] = []
  if (d.walls) works.push('walls')
  if (d.ceilings) works.push('ceilings')
  if (d.woodwork) works.push('skirting boards and architraves')
  if (d.doors) works.push('doors')
  if (d.frames) works.push('window frames')
  const names = n <= 4 ? ` (${list(d.rooms.map(r => r.name))})` : ''
  const job = d.nothingPainted ? 'preparing the surfaces' : `preparing and painting the ${works.length ? list(works) : 'surfaces'}`
  return `Internal decoration to ${n} room${n === 1 ? '' : 's'}${names}: ${d.stripping ? 'stripping, ' : ''}${job}.`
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
  return lines.join('\n')
}
