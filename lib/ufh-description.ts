// The words for underfloor heating on the quote: a short line (printed on the quote) and a full zone-by-zone description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

export interface UfhDescriptionZone {
  name: string
  areaM2: number
  /** how the pipe is laid, in words, e.g. "in the screed" */
  laid: string
  spacingMm: number
  loops: number
  /** cost lines of this zone unticked in the breakdown */
  pipeOff?: boolean
  layOff?: boolean
  /** the floor fixing is unticked: its name, e.g. "pipe clip rail or staple tape" (it is still fitted while the laying is priced) */
  fixingOff?: string
  actuatorsOff?: boolean
  thermostatOff?: boolean
}

export interface UfhDescriptionInput {
  zones: UfhDescriptionZone[]
  totalAreaM2: number
  manifolds: number
  mixingGroup: boolean
  commission: boolean
  /** cost lines of the manifolds unticked in the breakdown */
  off?: {
    /** how many manifolds have their line unticked */
    manifolds?: number
    wiring?: boolean
    mixing?: boolean
    manifoldFit?: boolean
    commission?: boolean
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** the zones whose pipe, or laying it, is still in the price */
const heated = (i: UfhDescriptionInput) => i.zones.filter(z => !(z.pipeOff && z.layOff))

export function describeUfhShort(i: UfhDescriptionInput): string {
  if (i.zones.length === 0) return 'Underfloor heating.'
  const zones = heated(i)
  // testing and commissioning is priced for each manifold, so there is none without one
  const tested = i.commission && !i.off?.commission && i.manifolds > 0 ? ', tested and commissioned' : ''
  if (zones.length === 0) return `Underfloor heating parts only, with no heating pipe${tested}.`
  const area = zones.length === i.zones.length ? i.totalAreaM2 : zones.reduce((s, z) => s + z.areaM2, 0)
  const off = i.off?.manifolds ?? 0
  // a manifold we fit is still said when only its supply is unticked
  const fitted = off > 0 && !i.off?.manifoldFit
  const manifolds = fitted ? i.manifolds : i.manifolds - off
  const unsupplied = fitted ? ` (supply ${off === i.manifolds ? '' : `of ${off} `}not included)` : ''
  const withWhat = [manifolds > 0 ? `${plural(manifolds, 'manifold', 'manifolds')}${unsupplied}` : '', i.zones.every(z => z.thermostatOff) ? '' : 'thermostat control'].filter(Boolean).join(' and ')
  const note = zones.every(z => z.pipeOff) ? ' (pipe supply not included)' : zones.every(z => z.layOff) ? ' (supply only, laying not included)' : ''
  return `Warm water underfloor heating, ${area.toFixed(0)}m² in ${plural(zones.length, 'zone', 'zones')}${note}${withWhat ? `, with ${withWhat}` : ''}${tested}.`
}

export function describeUfh(i: UfhDescriptionInput): string {
  const off = i.off ?? {}
  const lines: string[] = []
  const zones = heated(i)
  const supply = zones.some(z => !z.pipeOff), lay = zones.some(z => !z.layOff)
  const manifolds = i.manifolds - (off.manifolds ?? 0)
  const supplyManifold = manifolds > 0, fitManifold = i.manifolds > 0 && !off.manifoldFit
  /** there are zones but no manifold is priced at all */
  const noManifold = i.zones.length > 0 && i.manifolds === 0
  const connected = i.zones.length === 0 || supplyManifold || fitManifold ? ', connected back to the manifold' : ''
  if (zones.length === 0 && i.zones.length > 0) lines.push('Underfloor heating for the zones below, without the heating pipe or laying it.')
  else lines.push(`${supply && lay ? 'Supply and install' : supply ? 'Supply' : lay ? 'Install' : 'Supply and install'} warm water underfloor heating to each zone below: 16mm pipe ${lay || i.zones.length === 0 ? 'laid in' : 'for'} loops at the stated centres${lay || i.zones.length === 0 ? connected : ''}.`)
  for (const z of i.zones) {
    const stat = z.thermostatOff ? '' : ', with its own room thermostat'
    const size = `${z.areaM2.toFixed(1)}m²`
    if (z.pipeOff && z.layOff) { if (stat) lines.push(`${z.name}: ${size}${stat} (the heating pipe is not included).`); continue }
    const verb = z.layOff ? 'pipe supplied for laying' : 'pipe laid'
    const note = z.layOff ? ' (laying not included)' : z.fixingOff ? ` (supply of the ${z.pipeOff ? 'pipe and the ' : ''}${z.fixingOff} not included)` : z.pipeOff ? ' (pipe supply not included)' : ''
    lines.push(`${z.name}: ${size}, ${verb} ${z.laid} at ${z.spacingMm}mm centres (${plural(z.loops, 'loop', 'loops')})${stat}${note}.`)
  }
  if (i.manifolds > 0) {
    const actuators = !(i.zones.length > 0 && i.zones.every(z => z.actuatorsOff))
    // where the manifold is fitted, everything that goes with it is fitted too: an unticked part is only not supplied
    const wiring = off.wiring && !fitManifold ? '' : 'a wiring centre for the thermostats'
    const mixing = i.mixingGroup && (!off.mixing || fitManifold) ? 'a mixing group (blending valve and pump) so the floor runs at a lower temperature than the boiler' : ''
    const what = (n: number) => `${plural(n, 'manifold', 'manifolds')} with flow meters${actuators || fitManifold ? ', valves and actuators' : ' and valves'}${wiring ? `, and ${wiring}` : ''}${mixing ? `, with ${mixing}` : ''}`
    if (fitManifold) {
      const not = [
        off.manifolds ? (off.manifolds < i.manifolds ? `${off.manifolds} of the manifolds` : off.manifolds === 1 ? 'manifold' : 'manifolds') : '',
        actuators ? '' : 'actuators', off.wiring ? 'wiring centre' : '', off.mixing ? 'mixing group' : '',
      ].filter(Boolean)
      const note = not.length === 0 ? '' : ` (supply of the ${not.length > 1 ? `${not.slice(0, -1).join(', ')} and ${not[not.length - 1]}` : not[0]} not included)`
      lines.push(`Fit ${what(i.manifolds)}, and connect it to the heating flow and return${note}.`)
    } else if (supplyManifold) lines.push(`Supply ${what(manifolds)} (fitting and connecting it are not included).`)
    else {
      const parts = [actuators ? 'the actuators' : '', wiring, mixing].filter(Boolean)
      const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] ?? ''
      if (list) lines.push(`Supply ${list}.`)
    }
  }
  if (i.commission && !off.commission && !noManifold) lines.push('Pressure test the pipework before it is covered, balance the loops and bring the floor up to temperature gradually.')
  const missing: string[] = []
  for (const z of i.zones) {
    if (z.pipeOff && z.layOff) missing.push(`the heating pipe and laying it in ${z.name}`)
    else if (z.pipeOff) missing.push(`the supply of the pipe in ${z.name} (we lay it)`)
    else if (z.layOff) missing.push(`laying the pipe in ${z.name}`)
    if (z.fixingOff) missing.push(z.layOff ? `the ${z.fixingOff} in ${z.name}` : `the supply of the ${z.fixingOff} in ${z.name} (we fit ${/panels|plates/.test(z.fixingOff) ? 'them' : 'it'})`)
    if (z.actuatorsOff) missing.push(fitManifold ? `the supply of the manifold actuators for ${z.name} (we fit them)` : `the manifold actuators for ${z.name}`)
    if (z.thermostatOff) missing.push(`a room thermostat in ${z.name}`)
  }
  if (off.manifolds) {
    const which = off.manifolds === 1 ? 'the manifold' : `${off.manifolds} manifolds`
    missing.push(fitManifold ? `the supply of ${which} (we fit ${off.manifolds === 1 ? 'it' : 'them'})` : which)
  }
  if (off.wiring) missing.push(fitManifold ? 'the supply of the wiring centre (we fit it)' : 'the wiring centre')
  if (off.mixing) missing.push(fitManifold ? 'the supply of the mixing group, blending valve and pump (we fit it)' : 'a mixing group (blending valve and pump)')
  if (off.manifoldFit) missing.push('fitting and connecting the manifold')
  if (noManifold) missing.push('a manifold and fitting it')
  if (off.commission || noManifold) missing.push('pressure testing, balancing and commissioning')
  lines.push(`Not included: ${missing.map(m => `${m}, `).join('')}the floor insulation and screed over the pipes (priced separately), the heat source, the floor covering, or the electrical supply to the wiring centre and pump.`)
  return lines.join('\n')
}
