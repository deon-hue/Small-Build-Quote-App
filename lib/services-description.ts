// The words for services connections on the quote: a short line (printed on the quote) and a full service-by-service description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

export interface ServicesDescriptionItem {
  name: string
  /** "water", "gas", "electricity", "telecoms and broadband" */
  utility: string
  work: 'new' | 'divert' | 'cap-off'
  lengthM: number
  /** how it is dug, in words: "by machine" or "by hand" */
  dug: string
  /** what it crosses, in words, e.g. "block paving" */
  crosses: string
  box: boolean
  /** what is laid, e.g. "25mm MDPE blue water pipe" */
  laid: string
  /** cost lines of this service unticked in the breakdown */
  off?: { charge?: boolean; laid?: boolean; sand?: boolean; tape?: boolean; reinstate?: boolean; box?: boolean }
}

export interface ServicesDescriptionInput {
  items: ServicesDescriptionItem[]
  totalLm: number
  /** the digger line is unticked in the breakdown */
  diggerOff?: boolean
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function describeServicesShort(i: ServicesDescriptionInput): string {
  if (i.items.length === 0) return 'Services connections.'
  // a cap-off is the utility's charge and nothing else: unticked, it is not part of the job
  const priced = i.items.filter(x => !(x.work === 'cap-off' && x.off?.charge))
  if (priced.length === 0) return 'Services connections: nothing is included in this price.'
  const kinds = Array.from(new Set(priced.map(x => x.utility)))
  const notDug = i.diggerOff ? i.items.filter(x => x.work !== 'cap-off' && x.dug === 'by machine').reduce((s, x) => s + x.lengthM, 0) : 0
  const trench = notDug > 0 ? Math.round((i.totalLm - notDug) * 10) / 10 : i.totalLm
  return `Services connections: ${kinds.join(', ')}${trench > 0 ? `, ${trench}m of trench` : ''}.`
}

export function describeServices(i: ServicesDescriptionInput): string {
  const lines: string[] = []
  const noCharge = i.items.filter(s => s.off?.charge).length
  const charges = noCharge === 0 ? ', and its charge is included as a provisional sum' : noCharge === i.items.length ? '; its charges are not included in this price' : ', and its charge is included as a provisional sum except where listed below as not included'
  lines.push(`Services work, as set out below. The utility company (or its approved contractor) carries out the work on its own network and its own side of the meter${charges}.`)
  const missing: string[] = []
  if (i.diggerOff && i.items.some(s => s.work !== 'cap-off' && s.dug === 'by machine')) missing.push('machine digging of the trenches (the mini excavator and operator)')
  for (const s of i.items) {
    const off = s.off ?? {}
    if (s.work === 'cap-off') {
      if (off.charge) missing.push(`capping off the existing ${s.utility} supply (${s.name})`)
      else lines.push(`${s.name} (${s.utility}): cap off the existing supply.`)
      continue
    }
    const what = s.work === 'new' ? 'new connection' : 'diversion of the existing supply'
    const work = off.charge ? `groundwork for a ${s.work === 'new' ? 'new connection' : 'diversion of the existing supply'}` : what
    const dug = i.diggerOff && s.dug === 'by machine' ? '' : ` dug ${s.dug}`
    const laid = `${s.laid}${off.laid ? ' (supply not included)' : ''} laid${off.sand ? '' : ' on a sand bed'}${off.tape ? '' : ' with warning tape'}`
    const surface = off.reinstate ? '' : `, and the surface reinstated in ${s.crosses}`
    const box = !s.box ? '' : off.box ? '; the meter box or chamber set (the box itself not included)' : '; the meter box or chamber supplied and set'
    lines.push(`${s.name} (${s.utility}): ${work}, ${s.lengthM}m of trench${dug}, ${laid}, backfilled${surface}${box}.`)
    if (off.charge) missing.push(`the ${s.utility} company's charge for ${s.name}`)
    if (off.laid) missing.push(`the supply of the ${s.laid} for ${s.name}`)
    if (off.sand) missing.push(`the sand bed for ${s.name}`)
    if (off.tape) missing.push(`warning tape for ${s.name}`)
    if (off.reinstate) missing.push(`reinstating the surface for ${s.name}`)
    if (off.box) missing.push(`the meter box or chamber itself for ${s.name}`)
  }
  lines.push(`Not included: ${missing.map(m => `${m}, `).join('')}the utility companies' own charges${noCharge === i.items.length && noCharge > 0 ? '' : ' beyond the provisional sums'}, their waiting times, the electrical and gas work on the building side of the meter, or making good inside the building.`)
  return lines.join('\n')
}
