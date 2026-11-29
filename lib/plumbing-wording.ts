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

/** lower-case a name for the middle of a sentence, but keep an acronym such as WC as it is */
const lower = (s: string) => (/^[A-Z]{2,4}( |$)/.test(s) ? s : s.toLowerCase())
const phrase = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** `pipes` is given when heating pipework drawn on the plan is priced: its material and radiators, and the pipe and fittings are read from the priced lines.
 * `off` is the calculator's unticked cost lines: what they price is not claimed, and is listed as not included. */
export function plumbingDescriptionInput(rooms: PlumbingRoom[], wholeHouse: Record<string, number>, r: PlumbingResult, pipes?: { material: 'copper' | 'plastic'; radiators: number; loadW: number }, off: ReadonlySet<string> = new Set()): PlumbingDescriptionInput {
  const priced = new Map(r.lines.map(l => [l.id, l.qty]))
  const isOff = (id: string) => priced.has(id) && off.has(id)
  const qtyOf = (ids: string[]) => ids.reduce((s, id) => s + (priced.get(id) ?? 0), 0)
  const notIncluded: string[] = []
  let fittingsOff = 0, specialsOff = 0, anyRoomOff = false

  // the pipework drawn on the plan: a size is said while its pipe or its laying is still priced
  const allPipeLines = r.lines.filter(l => l.id.startsWith('pipe|'))
  const sizeOf = (id: string) => +id.split('|')[1]
  const supplied = (size: number) => !isOff(`pipe|${size}`)
  const laid = (size: number) => priced.has(`pipelab|${size}`) && !isOff(`pipelab|${size}`)
  const pipeLines = allPipeLines.filter(l => supplied(sizeOf(l.id)) || laid(sizeOf(l.id)))
  const pipeOff: { supply?: boolean; install?: boolean; fittingsOff?: boolean; clipsOff?: boolean; connectOff?: boolean } = {}
  const pipeNot: string[] = []
  if (pipes && allPipeLines.length > 0) {
    if (pipeLines.length === 0) pipeNot.push('the heating pipework')
    else {
      for (const size of allPipeLines.map(l => sizeOf(l.id))) {
        if (!supplied(size) && !laid(size)) pipeNot.push(`the ${size}mm heating pipe`)
        else if (!supplied(size)) pipeNot.push(`the supply of the ${size}mm heating pipe`)
        else if (!laid(size)) pipeNot.push(`laying the ${size}mm heating pipe`)
      }
      if (!pipeLines.some(l => supplied(sizeOf(l.id)))) pipeOff.supply = false
      if (!pipeLines.some(l => laid(sizeOf(l.id)))) pipeOff.install = false
      const bends = r.lines.filter(l => l.id.startsWith('pipefit|'))
      const bendsOff = bends.filter(l => isOff(l.id)).length
      if (bendsOff > 0) {
        if (bendsOff === bends.length) pipeOff.fittingsOff = true
        pipeNot.push(`${bendsOff === bends.length ? 'the' : 'some of the'} elbows and tees for the heating pipe`)
      }
      if (isOff('pipejoints')) pipeNot.push('making the joints in the heating pipe')
      if (isOff('pipesundries')) { pipeOff.clipsOff = true; pipeNot.push('pipe clips, flux or solder, sleeves and sundries') }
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
    // a fitting we supply and have chosen a product for (from the product list) is named: "1 bath (Roca Gap 1700 bath)", "2 radiators (Stelrad K2 600x900, Stelrad K2 600x1000)"
    const named = (typeId: string, count: number) => {
      const counts = new Map<string, number>()
      for (const it of (rm.placedItems ?? []).filter(x => x.typeId === typeId).slice(0, count)) if (it.name && (it.supply ?? rm.supply) === 'us' && !isOff(`pci|${rm.id}|${it.id}`)) counts.set(it.name, (counts.get(it.name) ?? 0) + 1)
      const list = Array.from(counts).map(([n, c]) => (c > 1 ? `${c} × ${n}` : n))
      return list.length > 0 ? ` (${list.join(', ')})` : ''
    }
    const items: string[] = [], fitOnly: string[] = [], supplyOnly: string[] = []
    for (const f of byDays ? [] : FITTING_TYPES) {
      const n = rm.fittings[f.id] ?? 0
      if (!(n > 0)) continue
      const words = (count: number) => phrase(count, lower(f.name.replace(/ \(.*\)$/, '')), f.plural)
      const placed = (rm.placedItems ?? []).filter(x => x.typeId === f.id).slice(0, n)
      const fitIds = [`fit|${rm.id}|${f.id}`, `fitpiped|${rm.id}|${f.id}`]
      const supplyIds = [`pc|${rm.id}|${f.id}`, ...placed.map(x => `pci|${rm.id}|${x.id}`), ...(f.id === 'radiator' ? (rm.radiators ?? []).map(x => `pcr|${rm.id}|${x.id}`) : [])]
      const noFit = Math.min(n, qtyOf(fitIds.filter(isOff)))
      const noSupply = Math.min(n, qtyOf(supplyIds.filter(isOff)))
      if (noFit === 0 && noSupply === 0) { items.push(words(n) + named(f.id, n)); continue }
      unticked = true; fittingsOff += noFit
      // the products whose supply is unticked are named when every one of them has a name
      const offNames = placed.filter(x => x.name && isOff(`pci|${rm.id}|${x.id}`)).map(x => x.name as string)
      const supplyWords = offNames.length === noSupply && noSupply > 0 ? Array.from(new Set(offNames)).map(x => { const c = offNames.filter(y => y === x).length; return c > 1 ? `${c} × ${x}` : x }).join(', ') : words(noSupply)
      if (noFit >= n) {
        const stillSupplied = Math.min(n, qtyOf(supplyIds) - qtyOf(supplyIds.filter(isOff)))
        if (stillSupplied > 0) supplyOnly.push(words(stillSupplied) + named(f.id, n))
        if (noSupply > 0 && stillSupplied === 0) notIncluded.push(`the supply and fitting of ${words(n)} in ${name}`)
        else { notIncluded.push(`fitting ${words(n)} in ${name}`); if (noSupply > 0) notIncluded.push(`the supply of ${supplyWords} in ${name}`) }
      } else {
        if (noFit > 0) notIncluded.push(`fitting ${words(noFit)} in ${name}`)
        if (noSupply > 0) notIncluded.push(`the supply of ${supplyWords} in ${name}`)
        const fittedOnly = rm.supply === 'us' ? Math.min(noSupply, n - noFit) : 0
        if (n - noFit - fittedOnly > 0) items.push(words(n - noFit - fittedOnly) + named(f.id, n))
        if (fittedOnly > 0) fitOnly.push(words(fittedOnly))
      }
    }
    const specials: string[] = []
    for (const s of rm.specials.filter(s => s.count > 0)) {
      const st = SPECIAL_BY_ID[s.typeId]
      const label = s.name.trim() || lower((s.count === 1 ? st?.name.replace(/ \(.*\)$/, '') : st?.plural) || 'special fitting')
      const words = s.name.trim() ? `${s.count} × ${label}` : phrase(s.count, label, label)
      const fitOff = isOff(`spec|${rm.id}|${s.id}`)
      const ours = s.supply !== 'client'
      const supplyOff = ours && isOff(`specmat|${rm.id}|${s.id}`)
      if (fitOff) {
        specialsOff += s.count; unticked = true
        if (ours && supplyOff) notIncluded.push(`the supply and fitting of ${words} in ${name}`)
        else { notIncluded.push(`fitting ${words} in ${name}`); if (ours) supplyOnly.push(words) }
      } else {
        if (supplyOff) { notIncluded.push(`the supply of ${words} in ${name}`); unticked = true }
        specials.push(`${words}${s.supply === 'client' ? ' (client-supplied)' : ''}`)
      }
    }
    if (unticked) anyRoomOff = true
    return { name, items, specials, days, weSupply: rm.supply === 'us', ...(fitOnly.length > 0 ? { fitOnly } : {}), ...(supplyOnly.length > 0 ? { supplyOnly } : {}), ...(unticked ? { unticked } : {}) }
  })
  const house = WHOLE_HOUSE_ITEMS.filter(w => w.id !== 'pressure-test' && (wholeHouse[w.id] ?? 0) > 0)
  const houseWords = (w: { id: string; name: string }) => (wholeHouse[w.id] > 1 ? `${wholeHouse[w.id]} × ` : '') + (WHOLE_WORDS[w.id] ?? w.name.toLowerCase())
  notIncluded.push(...pipeNot, ...house.filter(w => isOff(`wh|${w.id}`)).map(houseWords))
  const testOff = isOff('wh|pressure-test')
  if (testOff) notIncluded.push('the pressure test and commissioning')
  return {
    rooms: worded,
    wholeHouse: house.filter(w => !isOff(`wh|${w.id}`)).map(houseWords),
    tested: (wholeHouse['pressure-test'] ?? 0) > 0 && !testOff,
    totalFittings: r.totalFittings - fittingsOff,
    specialCount: r.specialCount - specialsOff,
    ...(pipework ? { pipework } : {}),
    ...(notIncluded.length > 0 ? { notIncluded } : {}),
    ...(testOff ? { testOff } : {}),
    ...(anyRoomOff && worded.every(x => x.days === null && x.items.length === 0 && !x.fitOnly && x.specials.length === 0) ? { noRoomWork: true } : {}),
  }
}

