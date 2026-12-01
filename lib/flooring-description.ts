// The words for the Flooring (by room) calculator on the quote: a short line (printed on the quote) and the full room-by-room description (the "What's included" text). Pure, so they follow the rooms until edited by
// hand. No imports from the engine: the screen passes in each room already worded, as parts that each name the cost line they come from (`key`, '' when the part is only the fitting). A cost line unticked in the
// breakdown is not in the price, so nothing here promises it and it is listed under "Not included" (`cut`). With the fitter's labour still priced, an unticked material is only its SUPPLY: we still fit it, and
// the supply is listed as not included (`cut.supply`). A floor the client supplies is never called ours.

export interface FlooringDescPart { key: string; text: string }
export interface FlooringDescRoom {
  /** the room's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  name: string
  work: 'new' | 'refinish'
  /** the floor in plain words ("laminate flooring", "carpet"); '' for a refinish */
  typeWord: string
  /** the client supplies this room's floor (we fit only) */
  clientSupplies?: boolean
  parts: FlooringDescPart[]
}
/** the calculator's cost lines (ids: 'key|roomId') and the ones unticked in its breakdown */
export interface FlooringCut {
  ids: readonly string[]; off: ReadonlySet<string>
  /** the unticked material lines whose work is still priced: we still fit them, only the supply is left out */
  supply?: ReadonlySet<string>
}
export interface FlooringDescriptionInput {
  rooms: FlooringDescRoom[]
  anyClientSupplied: boolean
  /** wood or engineered boards are laid in some room */
  anyAcclimatise: boolean
  anyUnderfloorHeating: boolean
  occupied: boolean
  /** absent = nothing is unticked */
  cut?: FlooringCut
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const uniq = (a: string[]) => Array.from(new Set(a))

const ITEMS: [key: string, words: string, supplyWords: string, we: string][] = [
  ['floor', 'the flooring', 'the flooring', 'we fit it'], ['underlay', 'the underlay', 'the underlay', 'we fit it'], ['glue', 'the adhesive', 'the adhesive', 'we use it'],
  ['gripper', 'the gripper rods', 'the gripper rods', 'we fit them'], ['damp', 'the damp-proof membrane', 'the damp-proof membrane', 'we lay it'], ['overlay', 'the plywood overlay', 'the plywood', 'we lay it'],
  ['level', 'the levelling compound', 'the levelling compound', 'we lay it'], ['bars', 'the door bars', 'the door bars', 'we fit them'], ['gaps', 'the gap filling', 'the gap filler', 'we use it'],
  ['repairs', 'the board repairs', 'the replacement boards', 'we fit them'], ['finish', 'the floor finish', 'the oil or lacquer', 'we apply it'], ['sundries', 'spacers, tape, pins and fixings', 'spacers, tape, pins and fixings', 'we use them'],
]

function priced(i: FlooringDescriptionInput) {
  const c = i.cut
  const supplied = new Set(c ? c.ids.filter(id => c.off.has(id) && c.supply?.has(id)) : [])
  // what is not in the price at all (an unticked material we still fit is not "gone")
  const out = new Set(c ? [...c.off].filter(id => !supplied.has(id)) : [])
  const gone = (r: FlooringDescRoom, key: string) => !!c && !!r.id && !!key && c.ids.includes(`${key}|${r.id}`) && out.has(`${key}|${r.id}`)
  const rooms = i.rooms.map(r => ({ ...r, parts: r.parts.filter(p => !gone(r, p.key)) })).filter(r => r.parts.length > 0)
  const notIncluded: string[] = [], supplyOnly: string[] = [], shortSupply: string[] = []
  for (const [key, words, supplyWords, we] of ITEMS) {
    const had = i.rooms.filter(r => !!r.id && !!c?.ids.includes(`${key}|${r.id}`))
    const off = had.filter(r => gone(r, key))
    if (off.length) notIncluded.push(off.length === had.length ? words : `${words} (${off.map(r => r.name).join(', ')})`)
    const theirs = had.filter(r => supplied.has(`${key}|${r.id}`))
    if (theirs.length) {
      supplyOnly.push(`the supply of ${supplyWords}${theirs.length === had.length ? '' : ` in ${list(theirs.map(r => r.name))}`} (${we})`)
      if (key === 'floor' || key === 'underlay') shortSupply.push(supplyWords.replace(/^the /, ''))
    }
  }
  // a room is "new flooring" only while its floor is still claimed
  const newRooms = rooms.filter(r => r.work === 'new' && r.parts.some(p => p.key === 'floor'))
  const sandRooms = rooms.filter(r => r.work === 'refinish')
  return { rooms, notIncluded: [...supplyOnly, ...notIncluded], shortSupply, anySupply: supplied.size > 0, newRooms, sandRooms }
}

export function describeFlooringShort(i: FlooringDescriptionInput): string {
  const p = priced(i)
  const sentences: string[] = []
  if (p.newRooms.length) {
    const floors = uniq(p.newRooms.map(r => r.typeWord)).filter(Boolean)
    const names = p.newRooms.map(r => r.name)
    const clients = p.newRooms.filter(r => r.clientSupplies)
    const allClient = clients.length === p.newRooms.length
    const theirs = clients.length && !allClient ? `the client supplies the flooring for ${list(clients.map(r => r.name))}` : ''
    const floorSupplyOnly = p.shortSupply.includes('flooring')
    if (floorSupplyOnly) sentences.push(`Fit ${list(floors)}: ${list(names)} (supply of the flooring not included${theirs ? `; ${theirs}` : ''}).`)
    else if (allClient) sentences.push(`Fit ${list(floors)} supplied by the client: ${list(names)}.`)
    else sentences.push(`Supply and fit ${list(floors)}: ${list(names)}${theirs ? ` (${theirs})` : ''}.`)
  }
  if (p.sandRooms.length) {
    const finished = p.sandRooms.some(r => r.parts.some(x => x.key === 'finish'))
    sentences.push(`Sand ${finished ? 'and finish ' : ''}the existing floorboards: ${list(p.sandRooms.map(r => r.name))}.`)
  }
  if (sentences.length) return sentences.join(' ')
  if (p.rooms.length) return `Flooring: ${list(p.rooms.map(r => r.name))}.`
  return p.notIncluded.length ? 'Flooring: see what is not included.' : 'Flooring.'
}

export function describeFlooring(i: FlooringDescriptionInput): string {
  const p = priced(i)
  const base = [
    p.newRooms.length > 0 && 'the skirting, scotia or beading that covers the expansion gap', p.newRooms.length > 0 && 'trimming doors to clear the new floor', p.newRooms.length > 0 && 'taking up the old floor covering',
    p.newRooms.length > 0 && 'screeding or repairing the base beyond what is listed', p.sandRooms.length > 0 && p.newRooms.length === 0 && 'new flooring', 'painting or decorating', 'moving furniture',
  ].filter(Boolean) as string[]
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}${list(base)}.`
  if (p.rooms.length === 0) return p.notIncluded.length ? notIncluded : 'Flooring.'
  const lines: string[] = []
  if (p.newRooms.length) {
    const clients = p.newRooms.filter(r => r.clientSupplies)
    const allClient = clients.length === p.newRooms.length
    const verb = allClient || p.shortSupply.includes('flooring') ? 'Fit' : 'Supply and fit'
    const fitOnly = !allClient && !p.shortSupply.includes('flooring') && clients.length > 0 ? ' (fit only where the client supplies the flooring)' : ''
    lines.push(`${verb} the flooring${allClient ? ' supplied by the client' : ''} in the rooms below${fitOnly}.`)
  }
  if (p.sandRooms.length) {
    const finished = p.sandRooms.some(r => r.parts.some(x => x.key === 'finish'))
    lines.push(`Sand ${finished ? 'and finish ' : ''}the existing floorboards in ${list(p.sandRooms.map(r => r.name))}.`)
  }
  // a new floor reads as the floor first, then what it comes with; a room with no floor claimed (or a sanded one) is just its parts
  for (const r of p.rooms) {
    const floor = r.work === 'new' ? r.parts.find(x => x.key === 'floor') : undefined
    const rest = r.parts.filter(x => x !== floor).map(x => x.text)
    lines.push(`${r.name}: ${floor ? `${floor.text}${rest.length ? `, with ${list(rest)}` : ''}` : list(r.parts.map(x => x.text))}.`)
  }
  if (i.anyClientSupplied) lines.push('Where the client supplies the flooring, we fit it only: the product, the quantity (with waste) and the delivery date are to be confirmed before work starts.')
  if (i.anyAcclimatise && p.newRooms.length) lines.push('Wood and engineered boards are left in the room, in their packs, to acclimatise for the time the maker gives before they are laid.')
  if (i.anyUnderfloorHeating && p.newRooms.length) lines.push("The floor is laid over underfloor heating: the flooring maker's guidance on the heating and the underlay is followed.")
  if (i.occupied) lines.push('The house is lived in: furniture is protected and the work is cleared up each day.')
  lines.push(notIncluded)
  return lines.join('\n')
}
