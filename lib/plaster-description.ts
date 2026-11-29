// The words for internal plastering and boarding on the quote: a short line (printed on the quote) and a full room-by-room description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine: the screen passes in each room already worded (its `parts`).
// A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is listed under "Not included" (`cut`). With the plasterer's labour still priced, an unticked material is only
// its SUPPLY: the work is still said, and the supply is listed as not included (`cut.supply`).

export interface PlasterDescriptionRoom {
  /** the room's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  name: string
  /** plain phrases from the engine: "plasterboard dot-and-dabbed and skimmed to 34.2m² of walls", "a skim coat to 14m² of ceiling", "4.8m of beads" */
  parts: string[]
  /** false = no protection is priced for this room (its setting is off) */
  protect?: boolean
}

/** the calculator's cost lines (ids: 'key|roomId', or a job line's plain id) and the ones unticked in its breakdown */
export interface PlasterCut {
  ids: readonly string[]; off: ReadonlySet<string>
  /** the unticked material lines whose work is still priced: we still do it, only the supply is left out */
  supply?: ReadonlySet<string>
}

export interface PlasterDescriptionInput {
  rooms: PlasterDescriptionRoom[]
  /** the job runs in occupied rooms: furniture to move and protect */
  occupied: boolean
  /** weeks of access tower hire */
  towerWeeks: number
  /** absent = nothing is unticked */
  cut?: PlasterCut
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

const NOT_INCLUDED: [string, string][] = [
  ['protect', 'dust sheets and protection'], ['board', 'the plasterboard'], ['adhesive', 'the board adhesive'], ['bonding', 'the bonding coat plaster'], ['skim', 'the finish (skim) plaster'],
  ['pva', 'the bonding agent'], ['tape', 'jointing tape'], ['joint', 'jointing compound'], ['bead', 'beads'], ['coving', 'coving'], ['hatch', 'access hatches'],
]
/** what we still do with a material that someone else supplies */
const WE: Record<string, string> = {
  protect: 'we put them down', board: 'we fix it', adhesive: 'we use it', bonding: 'we apply it', skim: 'we apply it', pva: 'we apply it', tape: 'we fix it', joint: 'we apply it',
  bead: 'we fix them', coving: 'we fix it', hatch: 'we fit them',
}
/** the materials worth naming on the short line */
const MAIN = ['board', 'bonding', 'skim', 'joint', 'coving', 'hatch', 'bead']

/** The words of one part of a room's work with what is unticked taken out ([] = nothing of it is priced) */
function keepPart(p: string, gone: (key: string) => boolean): string[] {
  const board = gone('board'), skim = gone('skim')
  const area = p.slice(p.lastIndexOf(', ') + 2)
  if (/m of beads$/.test(p)) return gone('bead') ? [] : [p]
  if (/m of coving$/.test(p)) return gone('coving') ? [] : [p]
  if (/access hatch(es)?$/.test(p)) return gone('hatch') ? [] : [p]
  if (p.startsWith('a skim coat over the existing')) return skim ? [] : [p]
  if (p.startsWith('two-coat plaster')) {
    const bonding = gone('bonding')
    if (bonding && skim) return []
    if (bonding) return [`a finish coat of plaster to the masonry walls, ${area}`]
    if (skim) return [`a bonding coat to the masonry walls, ${area}`]
    return [p]
  }
  const of = / of (walls|ceiling)$/.exec(p)
  if (p.includes(' taped and jointed')) {
    const word = gone('tape') ? (gone('joint') ? '' : 'jointed') : gone('joint') ? 'taped' : 'taped and jointed'
    if (board) {
      const noun = word === 'taped and jointed' ? 'taping and jointing' : word === 'taped' ? 'taping' : word === 'jointed' ? 'jointing' : ''
      return noun ? [`${noun} to ${area}`] : []
    }
    return [p.replace(' taped and jointed', word ? ` ${word}` : '')]
  }
  if (/plasterboard .* and skimmed/.test(p)) {
    // walls dabbed to masonry read "..., 12m²"; the others read "..., 12m² of walls" or "... of ceiling"
    if (board) return skim ? [] : [of ? `a skim coat to ${area}` : `a skim coat to the walls, ${area}`]
    let out = p
    if (gone('adhesive')) out = out.replace('plasterboard dot-and-dabbed to the walls', 'plasterboard to the walls')
    if (skim) out = out.replace(' and skimmed', '')
    return [out]
  }
  return [p]
}

function priced(i: PlasterDescriptionInput) {
  const c = i.cut
  const supplied = new Set(c ? c.ids.filter(id => c.off.has(id) && c.supply?.has(id)) : [])
  // what is not in the price at all (an unticked material we still use is not "gone")
  const gone = new Set(c ? [...c.off].filter(id => !supplied.has(id)) : [])
  const anyGone = !!c && c.ids.some(id => gone.has(id))
  const keyOf = (id: string) => id.split('|')[0]
  const linesOf = (...keys: string[]) => (c ? c.ids.filter(id => keys.includes(keyOf(id))) : [])
  const allOff = (...keys: string[]) => { const ids = linesOf(...keys); return ids.length > 0 && ids.every(id => gone.has(id)) }
  const goneFor = (r: PlasterDescriptionRoom, key: string) => !!c && !!r.id && c.ids.includes(`${key}|${r.id}`) && gone.has(`${key}|${r.id}`)
  const rooms = (anyGone ? i.rooms.map(r => ({ ...r, parts: r.parts.flatMap(p => keepPart(p, key => goneFor(r, key))) })) : i.rooms).filter(r => r.parts.length > 0)

  const notIncluded: string[] = [], supplyOnly: string[] = [], mainSupply: string[] = []
  for (const [key, words] of NOT_INCLUDED) {
    const have = i.rooms.filter(r => r.id && c?.ids.includes(`${key}|${r.id}`))
    const off = have.filter(r => gone.has(`${key}|${r.id}`))
    if (off.length) notIncluded.push(off.length === have.length ? words : `${words} (${off.map(r => r.name).join(', ')})`)
    const theirs = have.filter(r => supplied.has(`${key}|${r.id}`))
    if (theirs.length) {
      supplyOnly.push(`the supply of ${words}${theirs.length === have.length ? '' : ` in ${list(theirs.map(r => r.name))}`} (${WE[key]})`)
      if (MAIN.includes(key)) mainSupply.push(words)
    }
  }
  const towerOff = allOff('tower')
  if (towerOff) notIncluded.push('access tower hire')
  // what the work really is, from what is left in the rooms' words
  const has = (test: RegExp) => rooms.some(r => r.parts.some(p => test.test(p)))
  const isProtected = (r: PlasterDescriptionRoom) => r.protect !== false && !goneFor(r, 'protect')
  return {
    rooms, notIncluded: [...supplyOnly, ...notIncluded], towerOff, mainSupply,
    boards: has(/plasterboard/), plasters: has(/skim|two-coat plaster|bonding coat|finish coat of plaster/),
    protectedRooms: rooms.filter(isProtected),
    notReady: linesOf('board', 'skim', 'bonding', 'joint').some(id => gone.has(id)),
  }
}

const verbOf = (p: { boards: boolean; plasters: boolean }) => (p.boards && p.plasters ? 'Plaster and board' : p.plasters ? 'Plaster' : p.boards ? 'Board' : 'Work to')

export function describePlasterShort(i: PlasterDescriptionInput): string {
  const p = priced(i)
  const names = p.rooms.map(r => r.name)
  if (names.length === 0) return p.notIncluded.length ? 'Internal work: see what is not included.' : 'Internal plastering and boarding.'
  const supply = p.mainSupply.length ? ` (supply of ${p.mainSupply.length > 3 ? 'some materials' : list(p.mainSupply)} not included)` : ''
  return `${verbOf(p)}: ${list(names)}${supply}.`
}

export function describePlaster(i: PlasterDescriptionInput): string {
  const p = priced(i)
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}painting or decorating, skirting boards and architraves, making good after other trades, vaulted ceilings, or structural work.`
  if (p.rooms.length === 0) return p.notIncluded.length ? notIncluded : 'Internal plastering and boarding.'
  const lines: string[] = [`${verbOf(p)} the rooms below${p.notReady ? '' : ', to a finish ready for decoration'}.`]
  for (const r of p.rooms) lines.push(`${r.name}: ${list(r.parts)}.`)
  const covered = p.protectedRooms
  if (covered.length > 0) {
    const where = covered.length === p.rooms.length ? '' : ` in ${list(covered.map(r => r.name))}`
    if (i.occupied) lines.push(`The rooms are occupied: furniture is moved and protected, and floors and fittings${where} are covered.`)
    else lines.push(`Floors and fittings${where} are protected with dust sheets while we work.`)
  }
  if (i.towerWeeks > 0 && !p.towerOff) lines.push(`An access tower is hired for ${i.towerWeeks} week${i.towerWeeks === 1 ? '' : 's'} for the high work.`)
  if (p.plasters) lines.push('New plaster needs time to dry before it is painted: allow for this in the programme.')
  lines.push(notIncluded)
  return lines.join('\n')
}
