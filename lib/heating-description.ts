// The words for a heating plant on the quote: a short line (printed on the quote) and a full part-by-part description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

/** Cost lines unticked in the breakdown: true = what that line prices is not in the price, so it is not claimed. */
export interface HeatingOff {
  boiler?: boolean
  fit?: boolean
  remove?: boolean
  flue?: boolean
  core?: boolean
  plume?: boolean
  gasPipe?: boolean
  heatingPipe?: boolean
  condensate?: boolean
  condensatePump?: boolean
  filter?: boolean
  /** the cleaner and inhibitor line only: the cleaning of the radiators is still priced */
  cleaner?: boolean
  /** every cleaning line */
  cleaning?: boolean
  controls?: boolean
  commission?: boolean
}

export interface HeatingDescriptionInput {
  off?: HeatingOff
  /** e.g. "28kW combi" */
  boilerLabel: string
  fit: 'replace' | 'relocate'
  flue: 'horizontal' | 'vertical' | 'existing'
  coreDrill: boolean
  plumeKit: boolean
  controls: 'none' | 'programmer' | 'smart'
  magneticFilter: boolean
  flush: boolean
  removeOld: boolean
  commission: boolean
  condensatePump: boolean
  gasPipeLm: number
  heatingPipeLm: number
  condensateLm: number
  /** the boiler label is a product name from the product list (it already says what it is), not a size */
  boilerIsProduct?: boolean
  /** the client buys the boiler: we fit it */
  clientSupplied?: boolean
}

export function describeHeatingShort(i: HeatingDescriptionInput): string {
  const off = i.off ?? {}
  const parts: string[] = []
  if (i.controls === 'smart' && !off.controls) parts.push('with a smart thermostat')
  if (i.flush && !off.cleaning) parts.push('system cleaned')
  if (i.commission && !off.commission) parts.push('commissioned')
  const tail = parts.length === 0 ? '' : parts.length === 1 ? `, ${parts[0]}` : `, ${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
  const boiler = `${i.boilerLabel}${i.boilerIsProduct ? '' : ' gas boiler'}`
  const client = i.clientSupplied ? ' (supplied by the client)' : ''
  const where = i.fit === 'relocate' ? ' in a new position' : ''
  if (off.fit) return !off.boiler && !i.clientSupplied ? `Supply a ${boiler} (fitting not included)${tail}.` : `Heating system work${tail}.`
  if (off.boiler) return `Fit a ${boiler}${where} (the boiler itself not included)${tail}.`
  // "replace" says the old one is taken away, so it is not said when that is unticked
  return `${i.fit === 'replace' && !off.remove ? 'Replace the boiler with a' : 'Install a'} ${boiler}${client}${where}${tail}.`
}

export function describeHeating(i: HeatingDescriptionInput): string {
  const off = i.off ?? {}
  const lines: string[] = []
  const boiler = `${i.boilerLabel}${i.boilerIsProduct ? '' : ' gas boiler'}`
  const position = i.fit === 'relocate' ? ' in its new position' : off.remove ? ' where the old one is' : ' in place of the old one'
  const core = i.coreDrill && !off.core, plume = i.plumeKit && !off.plume, pump = i.condensatePump && !off.condensatePump
  if (i.removeOld && !off.remove) lines.push('Drain down the system and remove the old boiler, taking it away from site.')
  if (!off.fit && !off.boiler) lines.push(`${i.clientSupplied ? 'Fit the client-supplied' : 'Supply and fit a'} ${boiler}${position}, connected to the gas, water and heating pipework.`)
  else if (!off.fit) lines.push(`Fit a ${boiler}${position}, connected to the gas, water and heating pipework (the boiler itself is not included).`)
  else if (!off.boiler && !i.clientSupplied) lines.push(`Supply a ${boiler} (fitting and connecting it are not included).`)
  if (i.fit === 'relocate' || i.gasPipeLm > 0 || i.heatingPipeLm > 0) {
    const parts: string[] = []
    if (i.gasPipeLm > 0 && !off.gasPipe) parts.push(`${i.gasPipeLm}m of gas pipework`)
    if (i.heatingPipeLm > 0 && !off.heatingPipe) parts.push(`${i.heatingPipeLm}m of flow and return pipework`)
    if (parts.length > 0) lines.push(`Run ${parts.join(' and ')} to the boiler.`)
  }
  if (i.flue !== 'existing' && off.flue) {
    // the flue kit is unticked: only what is still priced round it is said
    if (i.flue === 'horizontal' && core) lines.push('Core drill the external wall for the flue and make good.')
    if (plume) lines.push('Fit a plume management kit.')
  } else {
    if (i.flue === 'horizontal') lines.push(`Fit a horizontal flue through the external wall${core ? ', core drilling the wall and making good' : ''}${plume ? ', with a plume management kit' : ''}.`)
    if (i.flue === 'vertical') lines.push(`Fit a vertical flue through the roof${plume ? ', with a plume management kit' : ''}.`)
    if (i.flue === 'existing' && !off.fit) lines.push('Connect the boiler to the existing flue.')
  }
  if (!off.condensate) lines.push(`Run the condensate pipe${i.condensateLm > 0 ? ` (${i.condensateLm}m)` : ''} to a suitable drain${pump ? ', with a condensate pump' : ''}.`)
  else if (pump) lines.push('Fit a condensate pump.')
  if (i.magneticFilter && !off.filter) lines.push('Fit a magnetic system filter.')
  if (i.flush && !off.cleaning) lines.push(off.cleaner ? 'Clean the heating system.' : 'Clean the heating system with a chemical cleaner and add inhibitor.')
  if (i.controls === 'programmer' && !off.controls) lines.push('Fit a programmable room thermostat.')
  if (i.controls === 'smart' && !off.controls) lines.push('Fit a smart thermostat and connect it.')
  if (i.commission && !off.commission) lines.push('Commission the boiler, issue the benchmark certificate and notify Building Control. The work is carried out by a Gas Safe registered engineer.')
  const missing = ([
    [off.boiler, 'the boiler itself'],
    [off.fit, 'fitting and connecting the boiler'],
    [off.remove, 'taking out and disposing of the old boiler'],
    [off.flue, 'the flue kit'],
    [off.core, 'core drilling the wall and making good'],
    [off.plume, 'a plume management kit'],
    [off.gasPipe, 'moving or adding gas pipework'],
    [off.heatingPipe, 'moving or adding flow and return pipework'],
    [off.condensate, 'the condensate pipe run'],
    [off.condensatePump, 'a condensate pump'],
    [off.filter, 'a magnetic system filter'],
    [off.cleaner, 'the chemical cleaner and inhibitor'],
    [off.cleaning, 'cleaning the heating system and adding inhibitor'],
    [off.controls, i.controls === 'smart' ? 'a smart thermostat' : 'a new room thermostat'],
    [off.commission, 'commissioning, the benchmark certificate and the Building Regulations notification'],
  ] as [boolean | undefined, string][]).filter(([on]) => on).map(([, words]) => `${words}, `).join('')
  lines.push(`Not included: ${missing}the electrical connection to the boiler, the radiators and towel rails (priced with the plumbing), a new hot water cylinder or heat pump, or making good plaster and decoration.`)
  return lines.join('\n')
}
