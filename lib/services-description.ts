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
  /** cost lines of this service unticked in the breakdown (charge: also true when no utility charge is priced at all: £0, or no line) */
  off?: { charge?: boolean; laid?: boolean; sand?: boolean; tape?: boolean; reinstate?: boolean; box?: boolean }
}

export interface ServicesDescriptionInput {
  items: ServicesDescriptionItem[]
  totalLm: number
  /** the digger line is unticked in the breakdown */
  diggerOff?: boolean
  /** is the labour still priced (laying in the trench; putting the surface back)? Unticked materials are then "supply not included, we fit them". Not given = priced */
  fits?: { lay?: boolean; surface?: boolean }
}

/** a new or diverted supply with no trench length: nothing in the ground is priced for it */
const noTrench = (x: ServicesDescriptionItem) => x.work !== 'cap-off' && !(x.lengthM > 0)

export function describeServicesShort(i: ServicesDescriptionInput): string {
  if (i.items.length === 0) return 'Services connections.'
  // a cap-off (or a supply with no trench) is the utility's charge and nothing else: without it, it is not part of the job
  const priced = i.items.filter(x => !((x.work === 'cap-off' || noTrench(x)) && x.off?.charge))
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
  const lay = i.fits?.lay !== false, reinstate = i.fits?.surface !== false
  if (i.diggerOff && i.items.some(s => s.work !== 'cap-off' && s.lengthM > 0 && s.dug === 'by machine')) missing.push('machine digging of the trenches (the mini excavator and operator)')
  for (const s of i.items) {
    const off = s.off ?? {}
    if (s.work === 'cap-off') {
      if (off.charge) missing.push(`capping off the existing ${s.utility} supply (${s.name})`)
      else lines.push(`${s.name} (${s.utility}): cap off the existing supply.`)
      continue
    }
    const what = s.work === 'new' ? 'new connection' : 'diversion of the existing supply'
    if (noTrench(s)) {
      if (off.charge) missing.push(`the ${s.utility} company's charge for ${s.name}`)
      else lines.push(`${s.name} (${s.utility}): ${what} by the utility company; no trench or groundwork is included.`)
      missing.push(`the trench, pipe or duct${s.box ? ', meter box' : ''} and reinstatement for ${s.name}`)
      continue
    }
    const work = off.charge ? `groundwork for a ${s.work === 'new' ? 'new connection' : 'diversion of the existing supply'}` : what
    const dug = i.diggerOff && s.dug === 'by machine' ? '' : ` dug ${s.dug}`
    const sand = !off.sand || lay, tape = !off.tape || lay
    const laid = off.laid && !lay ? '' : `${s.laid}${off.laid ? ' (supply not included)' : ''} laid${sand ? ` on a sand bed${off.sand ? ' (supply of the sand not included)' : ''}` : ''}${tape ? ` with warning tape${off.tape ? ' (supply of the tape not included)' : ''}` : ''}, `
    const surface = off.reinstate && !reinstate ? '' : `, and the surface reinstated in ${s.crosses}${off.reinstate ? ' (supply of the materials not included)' : ''}`
    const box = !s.box || (off.box && !lay) ? '' : off.box ? '; the meter box or chamber set (the box itself not included)' : '; the meter box or chamber supplied and set'
    lines.push(`${s.name} (${s.utility}): ${work}, ${s.lengthM}m of trench${dug}, ${laid}backfilled${surface}${box}.`)
    if (off.charge) missing.push(`the ${s.utility} company's charge for ${s.name}`)
    if (off.laid) missing.push(lay ? `the supply of the ${s.laid} for ${s.name} (we lay it)` : `the ${s.laid} for ${s.name}`)
    if (off.sand) missing.push(lay ? `the supply of the sand for the bed for ${s.name} (we place it)` : `the sand bed for ${s.name}`)
    if (off.tape) missing.push(lay ? `the supply of warning tape for ${s.name} (we lay it)` : `warning tape for ${s.name}`)
    if (off.reinstate) missing.push(reinstate ? `the supply of materials to reinstate the surface for ${s.name} (we reinstate it)` : `reinstating the surface for ${s.name}`)
    if (off.box) missing.push(lay ? `the supply of the meter box or chamber for ${s.name} (we set it)` : `the meter box or chamber for ${s.name}`)
  }
  lines.push(`Not included: ${missing.map(m => `${m}, `).join('')}the utility companies' own charges${noCharge === i.items.length && noCharge > 0 ? '' : ' beyond the provisional sums'}, their waiting times, the electrical and gas work on the building side of the meter, or making good inside the building.`)
  return lines.join('\n')
}
