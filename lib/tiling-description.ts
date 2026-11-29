// The words for the four Tiling & Finishes calculators on the quote: a short line (printed on the quote) and a full room-by-room description (the "What's included" text) for each of floor tiling, wall tiling,
// tiling preparation and electric underfloor heating. Pure, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engines: the screen passes in each room already worded
// (its `parts`). A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is listed under "Not included" (`cut`). With the labour still priced, an unticked material is only
// its SUPPLY: the work is still said, and the supply is listed as not included (`cut.supply`).

export interface TilingDescriptionRoom {
  /** the room's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  name: string
  /** plain phrases from the engine: "porcelain tiles laid straight to 8.4m² of floor", "3.9m of edge trim" */
  parts: string[]
  /** the wall areas of a preparation room, to name one whose board is unticked */
  zones?: { id: string; label: string }[]
  /** false = no protection is priced for this room (its setting is off) */
  protect?: boolean
  /** a floor primer is priced for this room (underfloor heating) */
  primer?: boolean
}
/** the calculator's cost lines (ids: 'key|roomId') and the ones unticked in its breakdown */
export interface TilingCut {
  ids: readonly string[]; off: ReadonlySet<string>
  /** the unticked material lines whose work is still priced: we still do it, only the supply is left out */
  supply?: ReadonlySet<string>
}
/** whether any silicone is priced (when the cost lines are known: typed as no metres it has none, and none is claimed) */
function hasSilicone(i: TilingDescriptionInput): boolean { return !i.cut || i.cut.ids.some(id => id.split('|')[0] === 'silicone') }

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

type Gone = (key: string) => boolean
/** a material someone else supplies: its cost line's key, what it is called, what we still do with it, and whether it is worth naming on the short line */
type Supply = [key: string, thing: string, we: string, main?: boolean]

/**
 * The rooms with what is unticked taken out of their words, and the questions the descriptions ask about the unticked lines. `items` are the things to list under "Not included" (a line's key and its plain words);
 * a thing unticked in only some of the rooms that have it names those rooms. `keep` is told what is not in the price at all (`gone`) and what is unticked either way (`unticked`).
 */
function priced(i: TilingDescriptionInput, keep: (r: TilingDescriptionRoom, gone: Gone, unticked: Gone) => string[], items: [string, string][], supplies: Supply[]) {
  const c = i.cut && i.cut.ids.some(id => i.cut!.off.has(id)) ? i.cut : null
  const supplied = new Set(c ? c.ids.filter(id => c.off.has(id) && c.supply?.has(id)) : [])
  // what is not in the price at all (an unticked material we still use is not "gone")
  const out = new Set(c ? [...c.off].filter(id => !supplied.has(id)) : [])
  const linesOf = (key: string) => (c ? c.ids.filter(id => id.split('|')[0] === key) : [])
  /** there are lines of this kind and every one is unticked (nothing of it is in the price) */
  const allOff = (key: string) => { const ids = linesOf(key); return ids.length > 0 && ids.every(id => out.has(id)) }
  const anyOff = (key: string) => linesOf(key).some(id => out.has(id))
  /** every line of this kind is unticked, whether or not we still do the work */
  const allUnticked = (key: string) => { const ids = linesOf(key); return ids.length > 0 && ids.every(id => c!.off.has(id)) }
  const has = (r: TilingDescriptionRoom, key: string) => !!c && !!r.id && c.ids.includes(`${key}|${r.id}`)
  const gone = (r: TilingDescriptionRoom, key: string) => has(r, key) && out.has(`${key}|${r.id}`)
  const unticked = (r: TilingDescriptionRoom, key: string) => has(r, key) && c!.off.has(`${key}|${r.id}`)
  const rooms = c ? i.rooms.map(r => ({ ...r, parts: keep(r, key => gone(r, key), key => unticked(r, key)) })).filter(r => r.parts.length > 0) : withParts(i)
  const notIncluded: string[] = []
  for (const [key, words] of items) {
    const had = i.rooms.filter(r => has(r, key))
    const off = had.filter(r => gone(r, key))
    if (off.length === 0) continue
    const said = off.length === had.length ? words : `${words} (${off.map(r => r.name).join(', ')})`
    if (!notIncluded.includes(said)) notIncluded.push(said)
  }
  const supplyOnly: string[] = [], mainSupply: string[] = []
  for (const [key, thing, we, main] of supplies) {
    const had = i.rooms.filter(r => has(r, key))
    const theirs = had.filter(r => supplied.has(`${key}|${r.id}`))
    if (theirs.length === 0) continue
    const said = `the supply of ${thing}${theirs.length === had.length ? '' : ` in ${list(theirs.map(r => r.name))}`} (${we})`
    if (!supplyOnly.includes(said)) supplyOnly.push(said)
    if (main && !mainSupply.includes(thing)) mainSupply.push(thing)
  }
  const all = [...supplyOnly, ...notIncluded]
  /** the rooms that really have protection priced */
  const protectedRooms = rooms.filter(r => r.protect !== false && !gone(r, 'protect'))
  /** for the short line */
  const shortSupply = mainSupply.length ? ` (supply of ${mainSupply.length > 3 ? 'some materials' : list(mainSupply)} not included)` : ''
  return { c, rooms, allOff, anyOff, allUnticked, gone, notIn: all.map(x => `${x}, `).join(''), notIncluded: all, anySupply: supplied.size > 0, shortSupply, protectedRooms }
}

/** the sentence about protecting the rooms: only for the ones that have it priced (null = none has) */
function protection(i: TilingDescriptionInput, p: { rooms: TilingDescriptionRoom[]; protectedRooms: TilingDescriptionRoom[] }): string | null {
  if (p.protectedRooms.length === 0) return null
  const where = p.protectedRooms.length === p.rooms.length ? '' : ` in ${list(p.protectedRooms.map(r => r.name))}`
  return i.occupied
    ? `The rooms are occupied: floors and fittings${where} are covered and cleaned as we go.`
    : `Floors and fittings${where} are protected while we work.`
}

// ── Floor tiling ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const floorKeep = (r: TilingDescriptionRoom, gone: Gone, unticked: Gone) => r.parts.flatMap((p, ix) => {
  if (ix === 0) return [unticked('tile') ? p.replace(/ \(tile allowance £[\d.]+ per m²\)$/, '') : p]
  if (ix === 1) return gone('grout') ? [] : [p]
  if (p.endsWith('of trims and thresholds') || p.endsWith('of movement joints')) return gone('trim') ? [] : [p]
  if (p === 'the tiles sealed') return gone('sealer') ? [] : [p]
  return [p]
})
const FLOOR_ITEMS: [string, string][] = [
  ['tile', 'supplying the tiles'], ['adhesive', 'tile adhesive'], ['grout', 'grout'], ['trim', 'edge trims, thresholds and movement-joint profile'], ['silicone', 'silicone to the edges'],
  ['sealer', 'sealing the tiles'], ['protect', 'protecting the floors and fittings'],
]
const FLOOR_SUPPLY: Supply[] = [
  ['tile', 'the tiles', 'we lay them', true], ['adhesive', 'tile adhesive', 'we use it', true], ['grout', 'grout', 'we apply it', true], ['trim', 'edge trims, thresholds and movement-joint profile', 'we fit them'],
  ['silicone', 'silicone', 'we apply it'], ['sealer', 'the tile sealer', 'we apply it'], ['protect', 'floor protection', 'we put it down'],
]

export function describeTileFloorShort(i: TilingDescriptionInput): string {
  const p = priced(i, floorKeep, FLOOR_ITEMS, FLOOR_SUPPLY)
  const names = p.rooms.map(r => r.name)
  return names.length === 0 ? 'Floor tiling.' : `Tile the floor: ${list(names)}${p.shortSupply}.`
}
export function describeTileFloor(i: TilingDescriptionInput): string {
  const p = priced(i, floorKeep, FLOOR_ITEMS, FLOOR_SUPPLY)
  if (p.rooms.length === 0) return 'Floor tiling.'
  const how = [!p.anyOff('grout') && 'grouted', hasSilicone(i) && !p.anyOff('silicone') && 'sealed to the edges'].filter(Boolean) as string[]
  const lines: string[] = [`Tile the floors of the rooms below${how.length ? `, ${list(how)}` : ''}.`]
  for (const r of p.rooms) lines.push(`${r.name}: ${list(r.parts)}.`)
  const covered = protection(i, p)
  if (covered) lines.push(covered)
  if (i.clientTiles) lines.push('The tiles are supplied by the client.')
  else if (!p.allUnticked('tile')) lines.push('Tiles are priced at the allowance per m² shown above; a different tile changes the price.')
  lines.push(`The floor is to be sound, dry and flat before tiling. Allow time before the floor is walked on${p.allOff('grout') ? '' : ' and before grouting'}.`)
  lines.push(`Not included: ${p.notIn}preparing the floor, waterproofing, underfloor heating, skirting other than tiled skirting, or making good after other trades.`)
  return lines.join('\n')
}

// ── Wall tiling ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const wallKeep = (r: TilingDescriptionRoom, gone: Gone, unticked: Gone) => r.parts.flatMap((p, ix) => {
  if (ix === 0) return [unticked('tile') ? p.replace(/, tile allowance £[\d.]+ per m²$/, '') : p]
  if (ix === 1) return gone('grout') ? [] : [p]
  if (p.endsWith('of edge and corner trim')) return gone('trim') ? [] : [p]
  if (/tiled niches?$/.test(p)) return gone('niche') ? [] : [p]
  if (p === 'the tiles sealed') return gone('sealer') ? [] : [p]
  return [p]
})
/** a room whose only tiled areas are splashbacks (read from the areas named in the engine's phrase): it has no bath or tray to seal */
function splashbackOnly(r: TilingDescriptionRoom): boolean {
  const m = /m² of wall \((.*?)\)(, tile allowance £[\d.]+ per m²)?$/.exec(r.parts[0] ?? '')
  const areas = m ? m[1].split(', ') : []
  return areas.length > 0 && areas.every(a => a.includes('splashback'))
}
const wallItems = (i: TilingDescriptionInput): [string, string][] => [
  ['tile', 'supplying the tiles'], ['adhesive', 'tile adhesive'], ['grout', 'grout'], ['trim', 'edge and corner trim'], ['niche', 'tiled niches'],
  ['silicone', withParts(i).length > 0 && withParts(i).every(splashbackOnly) ? 'silicone to the edges and corners' : 'silicone to the bath or tray and the corners'],
  ['sealer', 'sealing the tiles'], ['protect', 'protecting the floor and fittings'],
]
const WALL_SUPPLY: Supply[] = [
  ['tile', 'the tiles', 'we fix them', true], ['adhesive', 'tile adhesive', 'we use it', true], ['grout', 'grout', 'we apply it', true], ['trim', 'edge and corner trim', 'we fit it'],
  ['niche', 'niche trim and shelves', 'we fit them'], ['silicone', 'silicone', 'we apply it'], ['sealer', 'the tile sealer', 'we apply it'], ['protect', 'dust sheets and masking tape', 'we put them up'],
]

export function describeTileWallShort(i: TilingDescriptionInput): string {
  const p = priced(i, wallKeep, wallItems(i), WALL_SUPPLY)
  const names = p.rooms.map(r => r.name)
  return names.length === 0 ? 'Wall tiling.' : `Tile the walls: ${list(names)}${p.shortSupply}.`
}
export function describeTileWall(i: TilingDescriptionInput): string {
  const p = priced(i, wallKeep, wallItems(i), WALL_SUPPLY)
  if (p.rooms.length === 0) return 'Wall tiling.'
  const splash = p.rooms.filter(splashbackOnly).length
  const sealedAt = splash === 0 ? 'at the bath, tray and corners' : splash === p.rooms.length ? 'at the edges and corners' : 'at the bath or tray, the splashback edges and the corners'
  // "trimmed" only where there is edge or corner trim to price (a room tiled to the ceiling with no corners has none)
  const trim = !p.anyOff('trim') && p.rooms.some(r => r.parts.some(x => x.endsWith('of edge and corner trim')))
  const how = [!p.anyOff('grout') && 'grouted', trim && 'trimmed', hasSilicone(i) && !p.anyOff('silicone') && `sealed with silicone ${sealedAt}`].filter(Boolean) as string[]
  const lines: string[] = [`Tile the walls of the rooms below${how.length ? `, ${list(how)}` : ''}.`]
  for (const r of p.rooms) lines.push(`${r.name}: ${list(r.parts)}.`)
  const covered = protection(i, p)
  if (covered) lines.push(covered)
  if (i.clientTiles) lines.push('The tiles are supplied by the client.')
  else if (!p.allUnticked('tile')) lines.push('Tiles are priced at the allowance per m² shown above; a different tile changes the price.')
  lines.push('The walls are to be sound, flat and dry.')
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
const wallAreasOf = (i: TilingDescriptionInput) => i.rooms.flatMap(r => (r.zones ?? []).map(z => ({ id: z.id, where: `in ${r.name} (${z.label.trim().toLowerCase() || 'the wall'})` })))
function prepItems(i: TilingDescriptionInput): [string, string][] {
  const walls = wallAreasOf(i).flatMap((z): [string, string][] => [[`wb-${z.id}-board`, `backer board ${z.where}`], [`wb-${z.id}-adh`, `adhesive to bond the board ${z.where}`]])
  return [
    ['primer', 'priming the floor'], ['level', 'self-levelling compound'], ['edge', 'the perimeter edge strip'], ['floor-board', 'backer board to the floor'], ['floor-boardadh', 'adhesive under the floor board'],
    ['decoupling', 'the decoupling membrane'], ['decoupling-adh', 'adhesive for the membrane'], ...walls,
    ['tank', 'waterproofing'], ['tank-adh', 'adhesive for the waterproofing membrane'], ['tank-tape', 'waterproof tape to the corners and junctions'], ['tank-collar', 'collars and seals round pipes and mixers'],
    ['tank-cuff', 'floor waste and drain cuffs'], ['ceil-board', 'the ceiling board'], ['ceil-tape', 'taping and jointing the ceiling'], ['ceil-fill', 'taping and jointing the ceiling'], ['protect', 'protecting the floors and fittings'],
  ]
}
function prepSupply(i: TilingDescriptionInput): Supply[] {
  const walls = wallAreasOf(i).flatMap((z): Supply[] => [[`wb-${z.id}-board`, `backer board ${z.where}`, 'we fix it', true], [`wb-${z.id}-adh`, `adhesive to bond the board ${z.where}`, 'we use it']])
  return [
    ['primer', 'the floor primer', 'we apply it'], ['level', 'self-levelling compound', 'we lay it', true], ['edge', 'the perimeter edge strip', 'we fit it'], ['floor-board', 'backer board to the floor', 'we fix it', true],
    ['floor-boardadh', 'adhesive under the floor board', 'we use it'], ['decoupling', 'the decoupling membrane', 'we lay it', true], ['decoupling-adh', 'adhesive for the membrane', 'we use it'], ...walls,
    ['tank', 'the waterproofing membrane', 'we apply it', true], ['tank-adh', 'adhesive for the waterproofing membrane', 'we use it'], ['tank-tape', 'waterproof tape to the corners and junctions', 'we fix it'],
    ['tank-collar', 'collars and seals round pipes and mixers', 'we fit them'], ['tank-cuff', 'floor waste and drain cuffs', 'we fit them'], ['ceil-board', 'the ceiling board', 'we fix it', true],
    ['ceil-tape', 'ceiling jointing tape', 'we fix it'], ['ceil-fill', 'ceiling jointing compound', 'we apply it'], ['protect', 'dust sheets and masking tape', 'we put them down'],
  ]
}

export function describeTilePrepShort(i: TilingDescriptionInput): string {
  const p = priced(i, prepKeep(i.cut), prepItems(i), prepSupply(i))
  const names = p.rooms.map(r => r.name)
  if (names.length === 0) return p.notIncluded.length ? 'Tiling preparation work: see what is not included.' : 'Preparation for tiling.'
  return `Prepare for tiling: ${list(names)}${p.shortSupply}.`
}
export function describeTilePrep(i: TilingDescriptionInput): string {
  const p = priced(i, prepKeep(i.cut), prepItems(i), prepSupply(i))
  const notIncluded = `Not included: ${p.notIn}the tiling itself, skirting and decoration, underfloor heating, or any structural repair to the floor or walls.`
  if (p.rooms.length === 0) return p.notIncluded.length ? notIncluded : 'Preparation for tiling.'
  const lines: string[] = ['Prepare the rooms below for tiling.']
  for (const r of p.rooms) lines.push(`${r.name}: ${list(r.parts)}.`)
  const covered = protection(i, p)
  if (covered) lines.push(covered)
  // only what is really in the job has to cure or dry
  const has = (text: string) => p.rooms.some(r => r.parts.some(x => x.includes(text)))
  const tanked = has('waterproofing to '), levelled = has('of self-levelling compound to ')
  if (tanked && levelled) lines.push('Waterproofing needs time to cure before it is tiled, and the compound to dry before it is walked on: allow for this in the programme.')
  else if (tanked) lines.push('Waterproofing needs time to cure before it is tiled: allow for this in the programme.')
  else if (levelled) lines.push('The compound needs time to dry before it is walked on: allow for this in the programme.')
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
/** a room heated by loose cable rather than a mat (the engine's first phrase names the kit) */
const isCable = (r: TilingDescriptionRoom) => (r.parts[0] ?? '').includes('loose heating cable')
/** "mat", "cable" or "mat or cable" for the rooms given */
const matWord = (rooms: TilingDescriptionRoom[], isCableRoom: (r: TilingDescriptionRoom) => boolean) => (rooms.length > 0 && rooms.every(isCableRoom) ? 'cable' : rooms.some(isCableRoom) ? 'mat or cable' : 'mat')

function ufhPriced(i: TilingDescriptionInput) {
  const cableNames = new Set(i.rooms.filter(isCable).map(r => r.id ?? r.name))
  const cabled = (r: TilingDescriptionRoom) => cableNames.has(r.id ?? r.name)
  const covered = i.rooms.filter(r => !!r.id && !!i.cut?.ids.includes(`cover|${r.id}`) && i.cut.off.has(`cover|${r.id}`))
  const items: [string, string][] = [
    ['kit', 'the heating mat or cable'], ['thermostat', 'the thermostat and floor sensor'], ['sensor', 'the conduit, back box and sensor tube'], ['insulation', 'the insulation board'],
    ['insulation-adh', 'adhesive for the insulation board'], ['cover', `levelling compound over the ${matWord(covered, cabled)}`], ['electrician', 'the electrical connection, test and certificate'], ['protect', 'protecting the floors and fittings'],
  ]
  const supplies: Supply[] = [
    ['kit', 'the heating mat or cable', 'we lay it', true], ['thermostat', 'the thermostat and floor sensor', 'we fit them', true], ['sensor', 'the conduit, back box and sensor tube', 'we fit them'],
    ['insulation', 'the insulation board', 'we fix it', true], ['insulation-adh', 'adhesive for the insulation board', 'we use it'], ['primer', 'the floor primer', 'we apply it'], ['cover', 'levelling compound', 'we pour it'],
  ]
  const p = priced(i, ufhKeep, items, supplies)
  // loose cable is not a mat
  const rooms = p.rooms.map(r => (cabled(r) ? { ...r, parts: r.parts.map(x => x.replace(/(insulation board under|of levelling compound over) the mat$/, '$1 the cable')) } : r))
  return { ...p, rooms, cabled }
}

export function describeTileUfhShort(i: TilingDescriptionInput): string {
  const p = ufhPriced(i)
  const names = p.rooms.map(r => r.name)
  if (names.length === 0) return p.notIncluded.length ? 'Heating work: see what is not included.' : 'Electric underfloor heating.'
  const heated = p.rooms.filter(r => !p.gone(r, 'kit')).map(r => r.name)
  return heated.length === 0 ? `Work for electric underfloor heating, the heating mat or cable not included: ${list(names)}.` : `Electric underfloor heating: ${list(heated)}${p.shortSupply}.`
}
export function describeTileUfh(i: TilingDescriptionInput): string {
  const p = ufhPriced(i)
  // the electrician's price connects to a circuit that is there: a new one is not in it
  const connects = !i.electricianByOthers && p.rooms.some(r => !p.gone(r, 'electrician'))
  // floor preparation: the primer, insulation board and levelling coat priced here are not to be called excluded
  const prepared = p.rooms.some(r => r.parts.some(x => /insulation board under|of levelling compound over/.test(x))) || i.rooms.some(r => r.primer === true && !p.gone(r, 'primer'))
  const preparation = prepared || i.rooms.some(r => r.primer === undefined) ? 'any other floor preparation under the heating' : 'the floor preparation under the heating'
  const notIncluded = `Not included: ${p.notIn}the tiles and their adhesive, ${preparation}, or any new ${connects ? 'circuit, ' : ''}supply cable or consumer unit work.`
  if (p.rooms.length === 0) return p.notIncluded.length ? notIncluded : 'Electric underfloor heating.'
  const noKit = p.allOff('kit')
  const lines: string[] = [`${noKit ? 'Work for' : p.anySupply ? 'Lay' : 'Supply and lay'} electric underfloor heating under the tiles in the rooms below${p.anyOff('thermostat') ? '' : ', each room on its own thermostat with a floor sensor'}.`]
  for (const r of p.rooms) lines.push(`${r.name}: ${list(r.parts)}.`)
  const covered = protection(i, p)
  if (covered) lines.push(covered)
  const circuit = 'to a dedicated circuit protected by a 30mA RCD that is already in place for it'
  if (i.electricianByOthers) lines.push('The electrical connection to the supply is by others (the client\'s electrician).')
  else if (!p.anyOff('electrician')) lines.push(`A qualified electrician connects ${p.anyOff('thermostat') ? 'the heating' : 'each thermostat'} ${circuit}, tests it and issues the certificate.`)
  else {
    const connected = i.rooms.filter(r => !!r.id && p.c!.ids.includes(`electrician|${r.id}`) && !p.gone(r, 'electrician')).map(r => r.name)
    const what = p.anyOff('thermostat') ? 'the heating' : connected.length === 1 ? 'the thermostat' : 'the thermostats'
    if (connected.length) lines.push(`A qualified electrician connects ${what} in ${list(connected)} ${circuit}, tests ${what === 'the thermostats' ? 'them' : 'it'} and issues the certificate.`)
  }
  if (!noKit) lines.push(`The ${matWord(p.rooms.filter(r => !p.gone(r, 'kit')), p.cabled)} is tested before and after it is covered. It is not switched on until the adhesive and any levelling compound have fully cured, as the maker instructs.`)
  lines.push(notIncluded)
  return lines.join('\n')
}
