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
  /** the floor fixing is unticked: its name, e.g. "pipe clip rail or staple tape" */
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
  const tested = i.commission && !i.off?.commission ? ', tested and commissioned' : ''
  if (zones.length === 0) return `Underfloor heating parts only, with no heating pipe${tested}.`
  const area = zones.length === i.zones.length ? i.totalAreaM2 : zones.reduce((s, z) => s + z.areaM2, 0)
  const manifolds = i.manifolds - (i.off?.manifolds ?? 0)
  const withWhat = [manifolds > 0 || !i.off?.manifolds ? plural(manifolds, 'manifold', 'manifolds') : '', i.zones.every(z => z.thermostatOff) ? '' : 'thermostat control'].filter(Boolean).join(' and ')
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
  const connected = i.manifolds === 0 || supplyManifold || fitManifold ? ', connected back to the manifold' : ''
  if (zones.length === 0 && i.zones.length > 0) lines.push('Underfloor heating for the zones below, without the heating pipe or laying it.')
  else lines.push(`${supply && lay ? 'Supply and install' : supply ? 'Supply' : lay ? 'Install' : 'Supply and install'} warm water underfloor heating to each zone below: 16mm pipe ${lay || i.zones.length === 0 ? 'laid in' : 'for'} loops at the stated centres${lay || i.zones.length === 0 ? connected : ''}.`)
  for (const z of i.zones) {
    const stat = z.thermostatOff ? '' : ', with its own room thermostat'
    const size = `${z.areaM2.toFixed(1)}m²`
    if (z.pipeOff && z.layOff) { if (stat) lines.push(`${z.name}: ${size}${stat} (the heating pipe is not included).`); continue }
    const verb = z.layOff ? 'pipe supplied for laying' : 'pipe laid'
    const note = z.pipeOff ? ' (pipe supply not included)' : z.layOff ? ' (laying not included)' : ''
    lines.push(`${z.name}: ${size}, ${verb} ${z.laid} at ${z.spacingMm}mm centres (${plural(z.loops, 'loop', 'loops')})${stat}${note}.`)
  }
  if (i.manifolds > 0) {
    const actuators = !(i.zones.length > 0 && i.zones.every(z => z.actuatorsOff))
    const wiring = off.wiring ? '' : 'a wiring centre for the thermostats'
    const mixing = i.mixingGroup && !off.mixing ? 'a mixing group (blending valve and pump) so the floor runs at a lower temperature than the boiler' : ''
    if (supplyManifold) {
      const what = `${plural(manifolds, 'manifold', 'manifolds')} with flow meters${actuators ? ', valves and actuators' : ' and valves'}${wiring ? `, and ${wiring}` : ''}${mixing ? `, with ${mixing}` : ''}`
      lines.push(fitManifold ? `Fit ${what}, and connect it to the heating flow and return.` : `Supply ${what} (fitting and connecting it are not included).`)
    } else {
      const parts = [actuators ? 'the actuators' : '', wiring, mixing].filter(Boolean)
      const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] ?? ''
      if (fitManifold) lines.push(`Fit the manifold${list ? `, with ${list}` : ''}, and connect it to the heating flow and return (the manifold itself is not included).`)
      else if (list) lines.push(`Supply ${list}.`)
    }
  }
  if (i.commission && !off.commission) lines.push('Pressure test the pipework before it is covered, balance the loops and bring the floor up to temperature gradually.')
  const missing: string[] = []
  for (const z of i.zones) {
    if (z.pipeOff && z.layOff) missing.push(`the heating pipe and laying it in ${z.name}`)
    else if (z.pipeOff) missing.push(`the supply of the pipe in ${z.name}`)
    else if (z.layOff) missing.push(`laying the pipe in ${z.name}`)
    if (z.fixingOff) missing.push(`the ${z.fixingOff} in ${z.name}`)
    if (z.actuatorsOff) missing.push(`the manifold actuators for ${z.name}`)
    if (z.thermostatOff) missing.push(`a room thermostat in ${z.name}`)
  }
  if (off.manifolds) missing.push(off.manifolds === 1 ? 'the manifold' : `${off.manifolds} manifolds`)
  if (off.wiring) missing.push('the wiring centre')
  if (off.mixing) missing.push('a mixing group (blending valve and pump)')
  if (off.manifoldFit) missing.push('fitting and connecting the manifold')
  if (off.commission) missing.push('pressure testing, balancing and commissioning')
  lines.push(`Not included: ${missing.map(m => `${m}, `).join('')}the floor insulation and screed over the pipes (priced separately), the heat source, the floor covering, or the electrical supply to the wiring centre and pump.`)
  return lines.join('\n')
}
