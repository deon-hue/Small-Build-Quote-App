// The words for internal plastering and boarding on the quote: a short line (printed on the quote) and a full room-by-room description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine: the screen passes in each room already worded (its `parts`).
// A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is listed under "Not included" (`cut`).

export interface PlasterDescriptionRoom {
  /** the room's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  name: string
  /** plain phrases from the engine: "plasterboard dot-and-dabbed and skimmed to 34.2m² of walls", "a skim coat to 14m² of ceiling", "4.8m of beads" */
  parts: string[]
}

/** the calculator's cost lines (ids: 'key|roomId', or a job line's plain id) and the ones unticked in its breakdown */
export interface PlasterCut { ids: readonly string[]; off: ReadonlySet<string> }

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
  const base = { rooms: i.rooms.filter(r => r.parts.length > 0), notIncluded: [] as string[], boardOff: false, plasterOff: false, notReady: false, protectOff: false, towerOff: false }
  if (!c || !c.ids.some(id => c.off.has(id))) return base
  const keyOf = (id: string) => id.split('|')[0]
  const linesOf = (...keys: string[]) => c.ids.filter(id => keys.includes(keyOf(id)))
  const allOff = (...keys: string[]) => { const ids = linesOf(...keys); return ids.length > 0 && ids.every(id => c.off.has(id)) }
  const rooms = i.rooms.map(r => ({ ...r, parts: r.parts.flatMap(p => keepPart(p, key => !!r.id && c.ids.includes(`${key}|${r.id}`) && c.off.has(`${key}|${r.id}`))) })).filter(r => r.parts.length > 0)
  const notIncluded: string[] = []
  for (const [key, words] of NOT_INCLUDED) {
    const have = i.rooms.filter(r => r.id && c.ids.includes(`${key}|${r.id}`))
    const gone = have.filter(r => c.off.has(`${key}|${r.id}`))
    if (gone.length) notIncluded.push(gone.length === have.length ? words : `${words} (${gone.map(r => r.name).join(', ')})`)
  }
  const towerOff = allOff('tower')
  if (towerOff) notIncluded.push('access tower hire')
  return {
    rooms, notIncluded, towerOff,
    boardOff: allOff('board'), plasterOff: allOff('skim', 'bonding'), protectOff: allOff('protect'),
    notReady: linesOf('board', 'skim', 'bonding', 'joint').some(id => c.off.has(id)),
  }
}

const verbOf = (p: { boardOff: boolean; plasterOff: boolean }) => (p.boardOff && p.plasterOff ? 'Work to' : p.boardOff ? 'Plaster' : p.plasterOff ? 'Board' : 'Plaster and board')

export function describePlasterShort(i: PlasterDescriptionInput): string {
  const p = priced(i)
  const names = p.rooms.map(r => r.name)
  if (names.length === 0) return p.notIncluded.length ? 'Internal work: see what is not included.' : 'Internal plastering and boarding.'
  return `${verbOf(p)}: ${list(names)}.`
}

export function describePlaster(i: PlasterDescriptionInput): string {
  const p = priced(i)
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}painting or decorating, skirting boards and architraves, making good after other trades, vaulted ceilings, or structural work.`
  if (p.rooms.length === 0) return p.notIncluded.length ? notIncluded : 'Internal plastering and boarding.'
  const lines: string[] = [`${verbOf(p)} the rooms below${p.notReady ? '' : ', to a finish ready for decoration'}.`]
  for (const r of p.rooms) lines.push(`${r.name}: ${list(r.parts)}.`)
  if (!p.protectOff) {
    if (i.occupied) lines.push('The rooms are occupied: furniture is moved and protected, and floors and fittings are covered.')
    else lines.push('Floors and fittings are protected with dust sheets while we work.')
  }
  if (i.towerWeeks > 0 && !p.towerOff) lines.push(`An access tower is hired for ${i.towerWeeks} week${i.towerWeeks === 1 ? '' : 's'} for the high work.`)
  if (!p.plasterOff) lines.push('New plaster needs time to dry before it is painted: allow for this in the programme.')
  lines.push(notIncluded)
  return lines.join('\n')
}
