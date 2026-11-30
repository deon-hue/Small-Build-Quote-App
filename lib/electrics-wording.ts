// Turns the electrics calculator's rooms into the words-ready input for lib/electrics-description.ts ("8 double sockets", "1 chandelier (client-supplied)").
// Shared by the calculator screen and by the AI quote, so both word a job the same way. Pure.

import { POINT_TYPES, FITTING_BY_ID, WHOLE_HOUSE_ITEMS, type ElectricsRoom, type ElectricsResult } from './electrics-units'
import type { ElectricsDescriptionInput } from './electrics-description'

/** "Double socket" -> "double socket", but "USB socket" and "TV / satellite point" keep their capitals. */
export const lcFirst = (s: string) => (s.length > 1 && /[A-Z]/.test(s[1]) ? s : s.charAt(0).toLowerCase() + s.slice(1))

/** `off` is the calculator's unticked cost lines: what they price is not claimed, and is listed as not included. `rates` are the line prices typed over in the breakdown (a fitting we supply at £0 is not priced). */
export function electricsDescriptionInput(rooms: ElectricsRoom[], wholeHouse: Record<string, number>, r: ElectricsResult, off: ReadonlySet<string> = new Set(), rates: Record<string, number> = {}): ElectricsDescriptionInput {
  const notIncluded: string[] = []
  const priced = new Map(r.lines.map(l => [l.id, rates[l.id] ?? l.unitCost]))
  const isOff = (id: string) => priced.has(id) && off.has(id)
  let pointsOff = 0, fittingsOff = 0, weSupply = false
  const worded = rooms.map(rm => {
    const name = rm.name.trim() || 'Room'
    const supplyOnly: string[] = []
    let unticked = false
    let days = rm.mode === 'days' ? rm.days : null
    if (days !== null && isOff(`days|${rm.id}`)) { notIncluded.push(`the electrician's ${days} ${days === 1 ? 'day' : 'days'} in ${name}`); days = null; unticked = true }
    const items: string[] = []
    for (const p of rm.mode === 'days' ? [] : POINT_TYPES) {
      const n = rm.points[p.id] ?? 0
      if (!(n > 0)) continue
      const word = n === 1 ? lcFirst(p.name) : p.plural
      const words = p.unit === 'm²' ? `${n} ${p.plural}` : /^\d/.test(word) ? `${n} × ${word}` : `${n} ${word}`
      if (isOff(`pt|${rm.id}|${p.id}`)) { notIncluded.push(`${words} in ${name}`); pointsOff += p.unit === 'nr' ? n : 1; unticked = true }
      else items.push(words)
    }
    const fittings: string[] = []
    for (const f of rm.fittings.filter(f => f.count > 0)) {
      const ft = FITTING_BY_ID[f.typeId]
      const label = f.name.trim() || (f.count === 1 ? lcFirst(ft?.name ?? 'special fitting') : (ft?.plural ?? 'special fittings'))
      const words = `${f.count} ${label}`
      const fitOff = isOff(`fit|${rm.id}|${f.id}`)
      const ours = f.supply !== 'client'
      // our supply is in the price only when its line is there, ticked and has a price (a provisional sum); otherwise we only fit it
      const supplyId = `fitmat|${rm.id}|${f.id}`
      const supplied = ours && !isOff(supplyId) && (priced.get(supplyId) ?? 0) > 0
      const supplyMissing = ours && !supplied
      if (fitOff) {
        fittingsOff += f.count; unticked = true
        if (supplyMissing) notIncluded.push(`the supply and fitting of ${words} in ${name}`)
        else { notIncluded.push(`fitting ${words} in ${name}`); if (ours) { supplyOnly.push(`${words} (a provisional sum)`); weSupply = true } }
      } else {
        if (supplyMissing) { notIncluded.push(`the supply of ${words} in ${name} (we fit ${f.count === 1 ? 'it' : 'them'})`); if (isOff(supplyId)) unticked = true }
        if (supplied) weSupply = true
        fittings.push(`${words}${!ours ? ' (client-supplied)' : supplied ? ' (supplied by us, a provisional sum)' : ''}`)
      }
    }
    return { name, days, items, fittings, ...(supplyOnly.length > 0 ? { supplyOnly } : {}), ...(unticked ? { unticked } : {}) }
  })
  const houseWords = (w: { id: string; name: string; unit: string; said?: string }) => {
    const n = wholeHouse[w.id]
    const said = w.said ?? lcFirst(w.name)
    if (w.unit === 'day') return `${n} ${n === 1 ? 'day' : 'days'} ${said.charAt(0).toLowerCase()}${said.slice(1)}`
    return n === 1 ? said : `${n} × ${said}`
  }
  const house = WHOLE_HOUSE_ITEMS.filter(w => w.id !== 'certificate' && (wholeHouse[w.id] ?? 0) > 0)
  for (const w of house) if (isOff(`wh|${w.id}`)) notIncluded.push(houseWords(w))
  const certificateOff = isOff('wh|certificate')
  const certificate = (wholeHouse['certificate'] ?? 0) > 0 && !certificateOff
  // no certificate priced (unticked, or none entered): say so, when there is anything priced to certify
  if (!certificate && r.lines.length > 0) notIncluded.push('testing, the electrical certificate and Part P notification')
  return {
    rooms: worded,
    wholeHouse: house.filter(w => !isOff(`wh|${w.id}`)).map(houseWords),
    certificate,
    totalPoints: r.totalPoints - pointsOff,
    fittingCount: r.fittingCount - fittingsOff,
    ...(notIncluded.length > 0 ? { notIncluded } : {}),
    ...(certificateOff ? { certificateOff } : {}),
    ...(worded.every(x => !((x.days ?? 0) > 0) && x.items.length === 0 && x.fittings.length === 0) ? { noRoomWork: true } : {}),
    ...(weSupply ? { weSupply } : {}),
  }
}
