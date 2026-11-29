// The words for the four Tiling & Finishes calculators on the quote: a short line (printed on the quote) and a full room-by-room description (the "What's included" text) for each of floor tiling, wall tiling,
// tiling preparation and electric underfloor heating. Pure, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engines: the screen passes in each room already worded
// (its `parts`). A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is listed under "Not included" (`cut`).

export interface TilingDescriptionRoom {
  /** the room's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  name: string
  /** plain phrases from the engine: "porcelain tiles laid straight to 8.4m² of floor", "3.9m of edge trim" */
  parts: string[]
  /** the wall areas of a preparation room, to name one whose board is unticked */
  zones?: { id: string; label: string }[]
}
/** the calculator's cost lines (ids: 'key|roomId') and the ones unticked in its breakdown */
export interface TilingCut { ids: readonly string[]; off: ReadonlySet<string> }
export interface TilingDescriptionInput {
  rooms: TilingDescriptionRoom[]
  /** the job runs in occupied rooms: floors and fittings protected */
  occupied: boolean
  /** the tiles are all supplied by the client (floor and wall tiling only) */
  clientTiles?: boolean
  /** the electrical connection is by others (underfloor heating only) */
  electricianByOthers?: boolean
  /** absent = nothing is unticked */
  cut?: TilingCut
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const withParts = (i: TilingDescriptionInput) => i.rooms.filter(r => r.parts.length > 0)
const protection = (i: TilingDescriptionInput) => i.occupied
  ? 'The rooms are occupied: floors and fittings are covered and cleaned as we go.'
  : 'Floors and fittings are protected while we work.'

type Gone = (key: string) => boolean

/**
 * The rooms with what is unticked taken out of their words, and the questions the descriptions ask about the unticked lines. `items` are the things to list under "Not included" (a line's key and its plain words);
 * a thing unticked in only some of the rooms that have it names those rooms.
 */
function priced(i: TilingDescriptionInput, keep: (r: TilingDescriptionRoom, gone: Gone) => string[], items: [string, string][]) {
  const c = i.cut && i.cut.ids.some(id => i.cut!.off.has(id)) ? i.cut : null
  const linesOf = (key: string) => (c ? c.ids.filter(id => id.split('|')[0] === key) : [])
  /** there are lines of this kind and every one is unticked */
  const allOff = (key: string) => { const ids = linesOf(key); return ids.length > 0 && ids.every(id => c!.off.has(id)) }
  const anyOff = (key: string) => linesOf(key).some(id => c!.off.has(id))
  const has = (r: TilingDescriptionRoom, key: string) => !!c && !!r.id && c.ids.includes(`${key}|${r.id}`)
  const gone = (r: TilingDescriptionRoom, key: string) => has(r, key) && c!.off.has(`${key}|${r.id}`)
  const rooms = c ? i.rooms.map(r => ({ ...r, parts: keep(r, key => gone(r, key)) })).filter(r => r.parts.length > 0) : withParts(i)
  const notIncluded: string[] = []
  for (const [key, words] of items) {
    const had = i.rooms.filter(r => has(r, key))
    const off = had.filter(r => gone(r, key))
    if (off.length === 0) continue
    const said = off.length === had.length ? words : `${words} (${off.map(r => r.name).join(', ')})`
    if (!notIncluded.includes(said)) notIncluded.push(said)
  }
  return { c, rooms, allOff, anyOff, gone, notIn: notIncluded.map(x => `${x}, `).join(''), notIncluded }
}

// ── Floor tiling ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const floorKeep = (r: TilingDescriptionRoom, gone: Gone) => r.parts.flatMap((p, ix) => {
  if (ix === 0) return [gone('tile') ? p.replace(/ \(tile allowance £[\d.]+ per m²\)$/, '') : p]
  if (ix === 1) return gone('grout') ? [] : [p]
  if (p.endsWith('of trims and thresholds') || p.endsWith('of movement joints')) return gone('trim') ? [] : [p]
  if (p === 'the tiles sealed') return gone('sealer') ? [] : [p]
  return [p]
})
const FLOOR_ITEMS: [string, string][] = [
  ['tile', 'supplying the tiles'], ['adhesive', 'tile adhesive'], ['grout', 'grout'], ['trim', 'edge trims, thresholds and movement-joint profile'], ['silicone', 'silicone to the edges'],
  ['sealer', 'sealing the tiles'], ['protect', 'protecting the floors and fittings'],
]

export function describeTileFloorShort(i: TilingDescriptionInput): string {
  const names = priced(i, floorKeep, FLOOR_ITEMS).rooms.map(r => r.name)
  return names.length === 0 ? 'Floor tiling.' : `Tile the floor: ${list(names)}.`
}
export function describeTileFloor(i: TilingDescriptionInput): string {
  const p = priced(i, floorKeep, FLOOR_ITEMS)
  if (p.rooms.length === 0) return 'Floor tiling.'
  const how = [!p.anyOff('grout') && 'grouted', !p.anyOff('silicone') && 'sealed to the edges'].filter(Boolean) as string[]
  const lines: string[] = [`Tile the floors of the rooms below${how.length ? `, ${list(how)}` : ''}.`]
  for (const r of p.rooms) lines.push(`${r.name}: ${list(r.parts)}.`)
  if (!p.allOff('protect')) lines.push(protection(i))
  if (i.clientTiles) lines.push('The tiles are supplied by the client.')
  else if (!p.allOff('tile')) lines.push('Tiles are priced at the allowance per m² shown above; a different tile changes the price.')
  lines.push(`The floor is to be sound, dry and flat before tiling (see Tiling Preparation for levelling, backer board and waterproofing). Allow time before the floor is walked on${p.allOff('grout') ? '' : ' and before grouting'}.`)
  lines.push(`Not included: ${p.notIn}preparing the floor, underfloor heating, skirting other than tiled skirting, or making good after other trades.`)
  return lines.join('\n')
}

// ── Wall tiling ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const wallKeep = (r: TilingDescriptionRoom, gone: Gone) => r.parts.flatMap((p, ix) => {
  if (ix === 0) return [gone('tile') ? p.replace(/, tile allowance £[\d.]+ per m²$/, '') : p]
  if (ix === 1) return gone('grout') ? [] : [p]
  if (p.endsWith('of edge and corner trim')) return gone('trim') ? [] : [p]
  if (/tiled niches?$/.test(p)) return gone('niche') ? [] : [p]
  if (p === 'the tiles sealed') return gone('sealer') ? [] : [p]
  return [p]
})
const WALL_ITEMS: [string, string][] = [
  ['tile', 'supplying the tiles'], ['adhesive', 'tile adhesive'], ['grout', 'grout'], ['trim', 'edge and corner trim'], ['niche', 'tiled niches'], ['silicone', 'silicone to the bath or tray and the corners'],
  ['sealer', 'sealing the tiles'], ['protect', 'protecting the floor and fittings'],
]

export function describeTileWallShort(i: TilingDescriptionInput): string {
  const names = priced(i, wallKeep, WALL_ITEMS).rooms.map(r => r.name)
  return names.length === 0 ? 'Wall tiling.' : `Tile the walls: ${list(names)}.`
}
export function describeTileWall(i: TilingDescriptionInput): string {
  const p = priced(i, wallKeep, WALL_ITEMS)
  if (p.rooms.length === 0) return 'Wall tiling.'
  const how = [!p.anyOff('grout') && 'grouted', !p.anyOff('trim') && 'trimmed', !p.anyOff('silicone') && 'sealed with silicone at the bath, tray and corners'].filter(Boolean) as string[]
  const lines: string[] = [`Tile the walls of the rooms below${how.length ? `, ${list(how)}` : ''}.`]
  for (const r of p.rooms) lines.push(`${r.name}: ${list(r.parts)}.`)
  if (!p.allOff('protect')) lines.push(protection(i))
  if (i.clientTiles) lines.push('The tiles are supplied by the client.')
  else if (!p.allOff('tile')) lines.push('Tiles are priced at the allowance per m² shown above; a different tile changes the price.')
  lines.push('The walls are to be sound, flat and dry (see Tiling Preparation for backer board and waterproofing of the wet areas).')
  lines.push(`Not included: ${p.notIn}preparing the walls, waterproofing, painting, sanitaryware or plumbing, or making good after other trades.`)
  return lines.join('\n')
}

// ── Tiling preparation ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const isWallBoard = (key: string) => key.startsWith('wb-') && key.endsWith('-board')

function prepKeep(cut: TilingCut | undefined) {
  return (r: TilingDescriptionRoom, gone: Gone) => {
    // the wall areas' board phrases come in the same order as their cost lines
    const boards = (cut?.ids ?? []).filter(id => { const [key, room] = id.split('|'); return room === r.id && isWallBoard(key) }).map(id => id.split('|')[0])
    let board = 0
    return r.parts.flatMap(p => {
      const unless = (key: string) => (gone(key) ? [] : [p])
      if (p.startsWith('primer to ')) return unless('primer')
      if (p.includes('of self-levelling compound to ')) return unless('level')
      if (/ fixed to [\d.]+m² of floor$/.test(p)) return unless('floor-board')
      if (p.includes('decoupling membrane bonded to ')) return gone('decoupling') ? [] : [gone('decoupling-adh') ? p.replace(' bonded to ', ' laid over ') : p]
      if (p.includes('waterproofing to ')) return unless('tank')
      if (p.endsWith('of ceiling, ready to tile')) return unless('ceil-board')
      if (p.startsWith('moisture-resistant plasterboard to ')) {
        if (gone('ceil-board')) return []
        return gone('ceil-tape') || gone('ceil-fill') ? [p.replace(', taped and jointed ready to paint', '')] : [p]
      }
      if (p.startsWith('foam-core backer board ') || p.startsWith('cement board ')) {
        const key = boards[board++]
        if (!key) return [p]
        if (gone(key)) return []
        return gone(key.replace(/-board$/, '-adh')) ? [p.replace(' (bonded to the masonry)', '')] : [p]
      }
      return [p]
    })
  }
}
function prepItems(i: TilingDescriptionInput): [string, string][] {
  const walls = i.rooms.flatMap(r => (r.zones ?? []).flatMap((z): [string, string][] => {
    const where = `in ${r.name} (${z.label.trim().toLowerCase() || 'the wall'})`
    return [[`wb-${z.id}-board`, `backer board ${where}`], [`wb-${z.id}-adh`, `adhesive to bond the board ${where}`]]
  }))
  return [
    ['primer', 'priming the floor'], ['level', 'self-levelling compound'], ['edge', 'the perimeter edge strip'], ['floor-board', 'backer board to the floor'], ['floor-boardadh', 'adhesive under the floor board'],
    ['decoupling', 'the decoupling membrane'], ['decoupling-adh', 'adhesive for the membrane'], ...walls,
    ['tank', 'waterproofing'], ['tank-adh', 'adhesive for the waterproofing membrane'], ['tank-tape', 'waterproof tape to the corners and junctions'], ['tank-collar', 'collars and seals round pipes and mixers'],
    ['tank-cuff', 'floor waste and drain cuffs'], ['ceil-board', 'the ceiling board'], ['ceil-tape', 'taping and jointing the ceiling'], ['ceil-fill', 'taping and jointing the ceiling'], ['protect', 'protecting the floors and fittings'],
  ]
}

export function describeTilePrepShort(i: TilingDescriptionInput): string {
  const p = priced(i, prepKeep(i.cut), prepItems(i))
  const names = p.rooms.map(r => r.name)
  if (names.length === 0) return p.notIncluded.length ? 'Tiling preparation work: see what is not included.' : 'Preparation for tiling.'
  return `Prepare for tiling: ${list(names)}.`
}
export function describeTilePrep(i: TilingDescriptionInput): string {
  const p = priced(i, prepKeep(i.cut), prepItems(i))
  const notIncluded = `Not included: ${p.notIn}the tiling itself, skirting and decoration, underfloor heating, or any structural repair to the floor or walls.`
  if (p.rooms.length === 0) return p.notIncluded.length ? notIncluded : 'Preparation for tiling.'
  const lines: string[] = ['Prepare the rooms below for tiling.']
  for (const r of p.rooms) lines.push(`${r.name}: ${list(r.parts)}.`)
  if (!p.allOff('protect')) lines.push(protection(i))
  const waits = [!p.allOff('tank') && 'Waterproofing needs time to cure before it is tiled', !p.allOff('level') && 'the compound to dry before it is walked on'].filter(Boolean) as string[]
  if (waits.length === 2) lines.push(`${waits[0]}, and ${waits[1]}: allow for this in the programme.`)
  else if (!p.allOff('tank')) lines.push(`${waits[0]}: allow for this in the programme.`)
  else if (waits.length === 1) lines.push('The compound needs time to dry before it is walked on: allow for this in the programme.')
  lines.push(notIncluded)
  return lines.join('\n')
}

// ── Electric underfloor heating ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
const ufhKeep = (r: TilingDescriptionRoom, gone: Gone) => r.parts.flatMap((p, ix) => {
  if (ix === 0) return gone('kit') ? [] : [p]
  if (ix === 1) return gone('thermostat') ? [] : [p]
  if (p.endsWith('insulation board under the mat')) return gone('insulation') ? [] : [p]
  if (p.endsWith('of levelling compound over the mat')) return gone('cover') ? [] : [p]
  if (p === 'the electrical connection, test and certificate') return gone('electrician') ? [] : [p]
  return [p]
})
const UFH_ITEMS: [string, string][] = [
  ['kit', 'the heating mat or cable'], ['thermostat', 'the thermostat and floor sensor'], ['sensor', 'the conduit, back box and sensor tube'], ['insulation', 'the insulation board'],
  ['insulation-adh', 'adhesive for the insulation board'], ['cover', 'levelling compound over the mat'], ['electrician', 'the electrical connection, test and certificate'], ['protect', 'protecting the floors and fittings'],
]

export function describeTileUfhShort(i: TilingDescriptionInput): string {
  const p = priced(i, ufhKeep, UFH_ITEMS)
  const names = p.rooms.map(r => r.name)
  if (names.length === 0) return p.notIncluded.length ? 'Heating work: see what is not included.' : 'Electric underfloor heating.'
  const heated = p.rooms.filter(r => !p.gone(r, 'kit')).map(r => r.name)
  return heated.length === 0 ? `Work for electric underfloor heating, the heating mat or cable not included: ${list(names)}.` : `Electric underfloor heating: ${list(heated)}.`
}
export function describeTileUfh(i: TilingDescriptionInput): string {
  const p = priced(i, ufhKeep, UFH_ITEMS)
  const notIncluded = `Not included: ${p.notIn}the tiles and their adhesive, the floor preparation under the heating, or any new supply cable or consumer unit work.`
  if (p.rooms.length === 0) return p.notIncluded.length ? notIncluded : 'Electric underfloor heating.'
  const noKit = p.allOff('kit')
  const lines: string[] = [`${noKit ? 'Work for' : 'Supply and lay'} electric underfloor heating under the tiles in the rooms below${p.anyOff('thermostat') ? '' : ', each room on its own thermostat with a floor sensor'}.`]
  for (const r of p.rooms) lines.push(`${r.name}: ${list(r.parts)}.`)
  if (!p.allOff('protect')) lines.push(protection(i))
  if (i.electricianByOthers) lines.push('The electrical connection to the supply is by others (the client\'s electrician).')
  else if (!p.anyOff('electrician')) lines.push(`A qualified electrician connects ${p.anyOff('thermostat') ? 'the heating' : 'each thermostat'} to a dedicated circuit protected by a 30mA RCD, tests it and issues the certificate.`)
  else {
    const connected = i.rooms.filter(r => !!r.id && p.c!.ids.includes(`electrician|${r.id}`) && !p.gone(r, 'electrician')).map(r => r.name)
    const what = p.anyOff('thermostat') ? 'the heating' : connected.length === 1 ? 'the thermostat' : 'the thermostats'
    if (connected.length) lines.push(`A qualified electrician connects ${what} in ${list(connected)} to a dedicated circuit protected by a 30mA RCD, tests ${what === 'the thermostats' ? 'them' : 'it'} and issues the certificate.`)
  }
  if (!noKit) lines.push('The mat is tested before and after it is covered. It is not switched on until the adhesive and any levelling compound have fully cured, as the maker instructs.')
  lines.push(notIncluded)
  return lines.join('\n')
}
