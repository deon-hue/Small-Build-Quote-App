// Turns the plumbing calculator's rooms into the words the quote description wants (see lib/plumbing-description.ts): each room's fittings as "2 wash basins", special fittings as
// "1 freestanding bath (client-supplied)", and the whole-house items that are included. Used by the screen.

import { FITTING_TYPES, SPECIAL_BY_ID, WHOLE_HOUSE_ITEMS, type PlumbingRoom, type PlumbingResult } from './plumbing-units'
import type { PlumbingDescriptionInput } from './plumbing-description'

const WHOLE_WORDS: Record<string, string> = {
  'stop-tap': 'new stop tap and isolation valves',
  'mains-supply': 'new water main to the house',
  manifold: 'plumbing manifold with isolation valves',
  'booster-pump': 'pressure booster pump',
}

/** said wherever the item is claimed, as the price covers no more than this */
const WHOLE_QUALIFIER: Record<string, string> = { 'mains-supply': ' (excluding groundworks)' }

/** the fittings that need a waste pipe */
const DRAINS = new Set(['bath', 'shower-tray', 'basin', 'wc', 'bidet', 'floor-drain', 'kitchen-sink', 'utility-sink', 'washing-machine', 'dishwasher', 'softener'])

/** lower-case a name for the middle of a sentence, but keep an acronym such as WC as it is */
const lower = (s: string) => (/^[A-Z]{2,4}( |$)/.test(s) ? s : s.toLowerCase())
const phrase = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** `pipes` is given when heating pipework drawn on the plan is priced: its material and radiators, and the pipe and fittings are read from the priced lines.
 * `off` is the calculator's unticked cost lines: what they price is not claimed, and is listed as not included. `rates` are the line prices typed over in the breakdown (a supply line at £0 is not priced). */
export function plumbingDescriptionInput(rooms: PlumbingRoom[], wholeHouse: Record<string, number>, r: PlumbingResult, pipes?: { material: 'copper' | 'plastic'; radiators: number; loadW: number }, off: ReadonlySet<string> = new Set(), rates: Record<string, number> = {}): PlumbingDescriptionInput {
  const priced = new Map(r.lines.map(l => [l.id, l.qty]))
  const isOff = (id: string) => priced.has(id) && off.has(id)
  const money = new Map(r.lines.map(l => [l.id, rates[l.id] ?? l.unitCost]))
  /** the line is there, ticked and has a price */
  const inPrice = (id: string) => !off.has(id) && (money.get(id) ?? 0) > 0
  const qtyOf = (ids: string[]) => ids.reduce((s, id) => s + (priced.get(id) ?? 0), 0)
  const notIncluded: string[] = []
  let fittingsOff = 0, specialsOff = 0
  /** the kinds of fitting that are fitted somewhere in the price */
  const fittedTypes = new Set<string>()

  // the pipework drawn on the plan: a size is said while its pipe or its laying is still priced
  const allPipeLines = r.lines.filter(l => l.id.startsWith('pipe|'))
  const sizeOf = (id: string) => +id.split('|')[1]
  const supplied = (size: number) => !isOff(`pipe|${size}`)
  const laid = (size: number) => priced.has(`pipelab|${size}`) && !isOff(`pipelab|${size}`)
  const pipeLines = allPipeLines.filter(l => supplied(sizeOf(l.id)) || laid(sizeOf(l.id)))
  const pipeOff: { supply?: boolean; install?: boolean; fittingsOff?: boolean; fittingsFitOnly?: boolean; connectOff?: boolean } = {}
  const pipeNot: string[] = []
  if (pipes && allPipeLines.length > 0) {
    if (pipeLines.length === 0) pipeNot.push('the heating pipework')
    else {
      for (const size of allPipeLines.map(l => sizeOf(l.id))) {
        if (!supplied(size) && !laid(size)) pipeNot.push(`the ${size}mm heating pipe`)
        else if (!supplied(size)) pipeNot.push(`the supply of the ${size}mm heating pipe (we lay it)`)
        else if (!laid(size)) pipeNot.push(`laying the ${size}mm heating pipe`)
      }
      if (!pipeLines.some(l => supplied(sizeOf(l.id)))) pipeOff.supply = false
      if (!pipeLines.some(l => laid(sizeOf(l.id)))) pipeOff.install = false
      const bends = r.lines.filter(l => l.id.startsWith('pipefit|'))
      const bendsOff = bends.filter(l => isOff(l.id)).length
      if (bendsOff > 0) {
        // with the joints still priced the elbows and tees are fitted, only their supply is left out
        const fits = priced.has('pipejoints') && !isOff('pipejoints')
        if (bendsOff === bends.length) { if (fits) pipeOff.fittingsFitOnly = true; else pipeOff.fittingsOff = true }
        const which = `${bendsOff === bends.length ? 'the' : 'some of the'} elbows and tees for the heating pipe`
        pipeNot.push(fits ? `the supply of ${which} (we fit them)` : which)
      }
      if (isOff('pipejoints')) pipeNot.push('making the joints in the heating pipe')
      if (isOff('pipesundries')) pipeNot.push(pipeOff.install === false ? 'pipe clips, flux or solder, sleeves and sundries' : 'the supply of pipe clips, flux or solder, sleeves and sundries (we fit them)')
      const connections = r.lines.filter(l => l.id.startsWith('fitpiped|'))
      if (connections.length > 0 && connections.every(l => isOff(l.id))) pipeOff.connectOff = true
    }
  }
  const pipework = pipes && pipeLines.length > 0 ? {
    material: pipes.material,
    sizesMm: pipeLines.map(l => +l.id.split('|')[1]).sort((a, b) => a - b),
    bySize: pipeLines.map(l => ({ sizeMm: sizeOf(l.id), pipeM: l.qty, ...(supplied(sizeOf(l.id)) ? {} : { supplyOff: true }), ...(laid(sizeOf(l.id)) || !priced.has(`pipelab|${sizeOf(l.id)}`) ? {} : { layOff: true }) })).sort((a, b) => a.sizeMm - b.sizeMm),
    pipeM: pipeLines.reduce((s, l) => s + l.qty, 0),
    fittings: r.lines.filter(l => l.id.startsWith('pipefit|') && !isOff(l.id)).reduce((s, l) => s + l.qty, 0),
    radiators: pipes.radiators,
    kW: pipes.loadW / 1000,
    ...pipeOff,
  } : undefined
  const worded = rooms.map(rm => {
    const byDays = rm.mode === 'days'
    const name = rm.name.trim() || 'Room'
    let unticked = false
    let days = byDays ? rm.days : null
    if (days !== null && isOff(`days|${rm.id}`)) { notIncluded.push(`the plumber's ${days} ${days === 1 ? 'day' : 'days'} in ${name}`); days = null; unticked = true }
    // products by name, those the same added up: " (2 × Roca WC)"
    const tally = (names: string[]) => Array.from(new Set(names)).map(x => { const c = names.filter(y => y === x).length; return c > 1 ? `${c} × ${x}` : x }).join(', ')
    const named = (names: string[]) => (names.length > 0 ? ` (${tally(names)})` : '')
    // first, how the units of each fitting are supplied: a chosen product or an allowance (in the price), ours but not in the price, the client's, or nothing to supply
    const kinds = (byDays ? [] : FITTING_TYPES).filter(f => (rm.fittings[f.id] ?? 0) > 0).map(f => {
      const n = rm.fittings[f.id]
      const placed = (rm.placedItems ?? []).filter(x => x.typeId === f.id).slice(0, n)
      const noFit = Math.min(n, qtyOf([`fit|${rm.id}|${f.id}`, `fitpiped|${rm.id}|${f.id}`].filter(isOff)))
      // (a connection or a floor drain has nothing to supply; a water softener has, though no sum is allowed for one)
      const supplies = f.pcSum > 0 || f.id === 'softener'
      const names: string[] = [], missingNames: string[] = []
      let allow = 0, missing = 0, client = 0, plain = 0, supplyOff = false
      const theirs = (count: number) => { if (supplies) client += count; else plain += count }
      for (const it of placed) {
        if ((it.supply ?? rm.supply) !== 'us') { theirs(1); continue }
        const id = `pci|${rm.id}|${it.id}`
        if (inPrice(id)) { if (it.name) names.push(it.name); else allow++ }
        else if (supplies || priced.has(id)) { missing++; if (it.name) missingNames.push(it.name); if (isOff(id)) supplyOff = true }
        else plain++
      }
      const rest = n - placed.length
      if (rest > 0 && rm.supply !== 'us') theirs(rest)
      else if (rest > 0) {
        const ids = [`pc|${rm.id}|${f.id}`, ...(f.id === 'radiator' && placed.length === 0 ? (rm.radiators ?? []).map(x => `pcr|${rm.id}|${x.id}`) : [])]
        const got = Math.min(rest, qtyOf(ids.filter(inPrice)))
        allow += got
        if (supplies) { missing += rest - got; if (rest > got && ids.some(isOff)) supplyOff = true } else plain += rest - got
      }
      return { f, n, noFit, names, missingNames, allow, missing, client, plain, supplyOff }
    })
    // where we supply anything in the room, each way of supplying is said on its own; otherwise the fittings are simply listed
    const ours = kinds.some(k => k.names.length + k.allow + k.missing > 0)
    const items: string[] = [], allowance: string[] = [], plainList: string[] = [], clientList: string[] = [], fitOnly: string[] = [], supplyOnly: string[] = []
    let clientFitted = 0
    for (const k of kinds) {
      const { f, n, noFit, missing } = k
      const words = (count: number) => phrase(count, lower(f.name.replace(/ \(.*\)$/, '')), f.plural)
      const missingWords = k.missingNames.length === missing && missing > 0 ? tally(k.missingNames) : words(missing)
      if (noFit > 0 || k.supplyOff) unticked = true
      fittingsOff += noFit
      if (noFit >= n) {
        const stillSupplied = Math.min(n, k.names.length + k.allow)
        if (stillSupplied > 0) supplyOnly.push(words(stillSupplied) + named(k.names))
        if (missing > 0 && stillSupplied === 0) notIncluded.push(`the supply and fitting of ${words(n)} in ${name}`)
        else { notIncluded.push(`fitting ${words(n)} in ${name}`); if (missing > 0) notIncluded.push(`the supply of ${missingWords} in ${name}`) }
        continue
      }
      fittedTypes.add(f.id)
      // (where only some of them are not fitted, those are taken first from the ones we do not supply)
      let drop = noFit
      const take = (count: number) => { const d = Math.min(drop, count); drop -= d; return count - d }
      const plain = take(k.plain), client = take(k.client), unsupplied = take(missing), allow = take(k.allow), product = take(k.names.length)
      if (noFit > 0) notIncluded.push(`fitting ${words(noFit)} in ${name}`)
      if (missing > 0) notIncluded.push(`the supply of ${missingWords} in ${name}${unsupplied > 0 ? ` (we fit ${missing === 1 ? 'it' : 'them'})` : ''}`)
      if (product > 0) items.push(words(product) + named(k.names.slice(0, product)))
      if (allow > 0) allowance.push(words(allow))
      if (plain > 0) (ours ? plainList : items).push(words(plain))
      if (client > 0) (ours ? clientList : items).push(words(client))
      if (unsupplied > 0) fitOnly.push(words(unsupplied))
      clientFitted += client
    }
    const specials: string[] = []
    for (const s of rm.specials.filter(s => s.count > 0)) {
      const st = SPECIAL_BY_ID[s.typeId]
      const label = s.name.trim() || lower((s.count === 1 ? st?.name.replace(/ \(.*\)$/, '') : st?.plural) || 'special fitting')
      const words = s.name.trim() ? `${s.count} × ${label}` : phrase(s.count, label, label)
      const tagged = (...tags: string[]) => { const t = tags.filter(Boolean).join('; '); return t ? `${words} (${t})` : words }
      // a wet room is priced only as this much of one
      const only = s.typeId === 'wet-room' ? 'former, drain and tanking connections only' : ''
      const fitOff = isOff(`spec|${rm.id}|${s.id}`)
      const mine = s.supply !== 'client'
      const supplyId = `specmat|${rm.id}|${s.id}`
      const supplied = mine && inPrice(supplyId)
      const supplyMissing = mine && !supplied
      if (fitOff) {
        specialsOff += s.count; unticked = true
        if (supplyMissing) notIncluded.push(`the supply and fitting of ${words} in ${name}`)
        else { notIncluded.push(`fitting ${words} in ${name}`); if (mine) supplyOnly.push(tagged(only, 'a provisional sum')) }
      } else {
        if (supplyMissing) { notIncluded.push(`the supply of ${words} in ${name} (we fit ${s.count === 1 ? 'it' : 'them'})`); if (isOff(supplyId)) unticked = true }
        specials.push(tagged(only, !mine ? 'client-supplied' : supplied ? 'supplied by us, a provisional sum' : ''))
      }
    }
    // (a room left to the client, with nothing of ours in it, is theirs to supply even where it only lists connections)
    const clientSupplies = clientFitted > 0 || (!ours && rm.supply !== 'us' && items.length > 0)
    return {
      name, items, specials, days, weSupply: ours, clientSupplies,
      ...(allowance.length > 0 ? { allowance } : {}), ...(plainList.length > 0 ? { plain: plainList } : {}), ...(clientList.length > 0 ? { client: clientList } : {}),
      ...(fitOnly.length > 0 ? { fitOnly } : {}), ...(supplyOnly.length > 0 ? { supplyOnly } : {}), ...(unticked ? { unticked } : {}),
    }
  })
  const house = WHOLE_HOUSE_ITEMS.filter(w => w.id !== 'pressure-test' && (wholeHouse[w.id] ?? 0) > 0)
  const houseWords = (w: { id: string; name: string }) => (wholeHouse[w.id] > 1 ? `${wholeHouse[w.id]} × ` : '') + (WHOLE_WORDS[w.id] ?? w.name.toLowerCase())
  notIncluded.push(...pipeNot, ...house.filter(w => isOff(`wh|${w.id}`)).map(houseWords))
  const testOff = isOff('wh|pressure-test')
  const tested = (wholeHouse['pressure-test'] ?? 0) > 0 && !testOff
  // no pressure test priced (unticked, or none entered): say so, when there is anything priced to test
  if (!tested && r.lines.length > 0) notIncluded.push('the pressure test and commissioning')
  const gas = fittedTypes.has('gas-hob')
  const noRoomWork = worded.every(x => !((x.days ?? 0) > 0) && x.items.length === 0 && !x.allowance && !x.plain && !x.client && !x.fitOnly && x.specials.length === 0)
  return {
    rooms: worded,
    wholeHouse: house.filter(w => !isOff(`wh|${w.id}`)).map(w => houseWords(w) + (WHOLE_QUALIFIER[w.id] ?? '')),
    tested,
    totalFittings: r.totalFittings - fittingsOff,
    specialCount: r.specialCount - specialsOff,
    ...(pipework ? { pipework } : {}),
    ...(notIncluded.length > 0 ? { notIncluded } : {}),
    ...(testOff ? { testOff } : {}),
    ...(noRoomWork ? { noRoomWork } : fittedTypes.size === 0 ? { noFittings: true } : Array.from(fittedTypes).some(id => DRAINS.has(id)) ? {} : { noWaste: true }),
    ...(gas ? { gas, ...(fittedTypes.size === 1 && r.specialCount - specialsOff === 0 && worded.every(x => !((x.days ?? 0) > 0)) ? { gasOnly: true } : {}) } : {}),
  }
}

