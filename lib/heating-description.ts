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
  /** our own labour is priced in the calculator: parts are then still fitted if the boiler fitting line is unticked */
  labourPriced?: boolean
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

/** "a", "a and b", "a, b and c" */
const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const unsupplied = (parts: (string | false)[]) => { const p = parts.filter(Boolean) as string[]; return p.length ? ` (supply of the ${list(p)} not included)` : '' }
/** is anything priced that fits the parts (flue, filter, controls...)? Then a part whose own line is unticked is still fitted */
const fits = (i: HeatingDescriptionInput) => !i.off?.fit || !!i.labourPriced
/** the old boiler is taken away only when that is chosen and priced */
const removes = (i: HeatingDescriptionInput) => i.removeOld && !i.off?.remove

export function describeHeatingShort(i: HeatingDescriptionInput): string {
  const off = i.off ?? {}
  const parts: string[] = []
  if (i.controls === 'smart' && (!off.controls || fits(i))) parts.push(`with a smart thermostat${unsupplied([!!off.controls && 'thermostat'])}`)
  if (i.flush && !off.cleaning) parts.push('system cleaned')
  if (i.commission && !off.commission) parts.push('commissioned')
  const tail = parts.length === 0 ? '' : parts.length === 1 ? `, ${parts[0]}` : `, ${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
  const boiler = `${i.boilerLabel}${i.boilerIsProduct ? '' : ' gas boiler'}`
  const client = i.clientSupplied ? ' (supplied by the client)' : ''
  const where = i.fit === 'relocate' ? ' in a new position' : ''
  if (off.fit) return !off.boiler && !i.clientSupplied ? `Supply a ${boiler} (fitting not included)${tail}.` : `Heating system work${tail}.`
  if (off.boiler) return `Fit a ${boiler}${where} (supply of the boiler not included)${tail}.`
  // "replace" says the old one is taken away, so it is only said when that is priced
  return `${i.fit === 'replace' && removes(i) ? 'Replace the boiler with a' : 'Install a'} ${boiler}${client}${where}${tail}.`
}

export function describeHeating(i: HeatingDescriptionInput): string {
  const off = i.off ?? {}
  const fitted = fits(i)
  const verb = fitted ? 'Fit' : 'Supply'
  const lines: string[] = []
  const boiler = `${i.boilerLabel}${i.boilerIsProduct ? '' : ' gas boiler'}`
  const position = i.fit === 'relocate' ? ' in its new position' : removes(i) ? ' in place of the old one' : ' where the old one is'
  /** a part is said while its supply is priced, or while there is fitting priced for it */
  const has = (chosen: boolean, noSupply?: boolean) => chosen && (!noSupply || fitted)
  const core = i.coreDrill && !off.core, plume = has(i.plumeKit, off.plume), pump = has(i.condensatePump, off.condensatePump)
  if (removes(i)) lines.push('Drain down the system and remove the old boiler, taking it away from site.')
  if (!off.fit && !off.boiler) lines.push(`${i.clientSupplied ? 'Fit the client-supplied' : 'Supply and fit a'} ${boiler}${position}, connected to the gas, water and heating pipework.`)
  else if (!off.fit) lines.push(`Fit a ${boiler}${position}, connected to the gas, water and heating pipework (supply of the boiler not included).`)
  else if (!off.boiler && !i.clientSupplied) lines.push(`Supply a ${boiler} (fitting and connecting it are not included).`)
  if (i.fit === 'relocate' || i.gasPipeLm > 0 || i.heatingPipeLm > 0) {
    const gas = has(i.gasPipeLm > 0, off.gasPipe), heating = has(i.heatingPipeLm > 0, off.heatingPipe)
    const parts = [gas ? `${i.gasPipeLm}m of gas pipework` : '', heating ? `${i.heatingPipeLm}m of flow and return pipework` : ''].filter(Boolean)
    if (parts.length > 0) lines.push(`Run ${parts.join(' and ')} to the boiler${unsupplied([gas && !!off.gasPipe && 'gas pipe', heating && !!off.heatingPipe && 'flow and return pipe'])}.`)
  }
  // a plume kit still priced after the flue was changed to the existing one (its tick box is then hidden) is said on its own
  const strayPlume = i.flue === 'existing' && i.plumeKit && !off.plume
  if (i.flue !== 'existing' && off.flue && !fitted) {
    // the flue kit is unticked and nothing fits it: only what is still priced round it is said
    if (i.flue === 'horizontal' && core) lines.push('Core drill the external wall for the flue and make good.')
    if (plume) lines.push('Supply a plume management kit.')
  } else if (i.flue !== 'existing') {
    const note = unsupplied([!!off.flue && 'flue kit', plume && !!off.plume && 'plume management kit'])
    if (!fitted) {
      lines.push(`Supply a ${i.flue} flue${plume ? ' with a plume management kit' : ''} (fitting it is not included).`)
      if (i.flue === 'horizontal' && core) lines.push('Core drill the external wall for the flue and make good.')
    } else if (i.flue === 'horizontal') lines.push(`Fit a horizontal flue through the external wall${core ? ', core drilling the wall and making good' : ''}${plume ? ', with a plume management kit' : ''}${note}.`)
    else lines.push(`Fit a vertical flue through the roof${plume ? ', with a plume management kit' : ''}${note}.`)
  } else if (!off.fit) lines.push('Connect the boiler to the existing flue.')
  // core drilling still priced with a flue that has no tick box for it
  if (i.flue !== 'horizontal' && core) lines.push('Core drill the external wall and make good.')
  if (strayPlume) lines.push(`${verb} a plume management kit.`)
  // a condensate pipe is only claimed when there is a length of it to price
  const pipe = has(i.condensateLm > 0, off.condensate)
  if (pipe) lines.push(`Run the condensate pipe (${i.condensateLm}m) to a suitable drain${pump ? ', with a condensate pump' : ''}${unsupplied([!!off.condensate && 'condensate pipe', pump && !!off.condensatePump && 'condensate pump'])}.`)
  else if (pump) lines.push(`${verb} a condensate pump${unsupplied([!!off.condensatePump && 'pump'])}.`)
  if (has(i.magneticFilter, off.filter)) lines.push(`${verb} a magnetic system filter${unsupplied([!!off.filter && 'filter'])}.`)
  if (i.flush && !off.cleaning) lines.push(off.cleaner ? 'Clean the heating system (supply of the chemical cleaner and inhibitor not included).' : 'Clean the heating system with a chemical cleaner and add inhibitor.')
  if (i.controls === 'programmer' && has(true, off.controls)) lines.push(`${verb} a programmable room thermostat${unsupplied([!!off.controls && 'thermostat'])}.`)
  if (i.controls === 'smart' && has(true, off.controls)) lines.push(`${fitted ? 'Fit a smart thermostat and connect it' : 'Supply a smart thermostat'}${unsupplied([!!off.controls && 'thermostat'])}.`)
  if (i.commission && !off.commission) lines.push('Commission the boiler, issue the benchmark certificate and notify Building Control. The work is carried out by a Gas Safe registered engineer.')
  /** what an unticked part is called in "Not included": its supply only, where we still fit it */
  const part = (thing: string, plain: string) => (fitted ? `the supply of ${thing} (we fit it)` : plain)
  const missing = ([
    [off.boiler, off.fit ? 'the boiler itself' : 'the supply of the boiler (we fit it)'],
    [off.fit, 'fitting and connecting the boiler'],
    [off.remove || !i.removeOld, 'taking out and disposing of the old boiler'],
    [off.flue, part('the flue kit', 'the flue kit')],
    [off.core, 'core drilling the wall and making good'],
    // (a kit left priced against the existing flue and then unticked is simply not wanted)
    [off.plume, i.flue === 'existing' ? 'a plume management kit' : part('the plume management kit', 'a plume management kit')],
    [off.gasPipe, part('the gas pipe', 'moving or adding gas pipework')],
    [off.heatingPipe, part('the flow and return pipe', 'moving or adding flow and return pipework')],
    [off.condensate, part('the condensate pipe', 'the condensate pipe run')],
    [!(i.condensateLm > 0), 'a new condensate pipe run'],
    [off.condensatePump, part('a condensate pump', 'a condensate pump')],
    [off.filter, part('the magnetic system filter', 'a magnetic system filter')],
    [off.cleaner, 'the supply of the chemical cleaner and inhibitor (we still clean the system)'],
    [off.cleaning, 'cleaning the heating system and adding inhibitor'],
    [off.controls, part(i.controls === 'smart' ? 'the smart thermostat' : 'the room thermostat', i.controls === 'smart' ? 'a smart thermostat' : 'a new room thermostat')],
    [off.commission, 'commissioning, the benchmark certificate and the Building Regulations notification'],
  ] as [boolean | undefined, string][]).filter(([on]) => on).map(([, words]) => `${words}, `).join('')
  lines.push(`Not included: ${missing}the electrical connection to the boiler, the radiators and towel rails (priced with the plumbing), a new hot water cylinder or heat pump, or making good plaster and decoration.`)
  return lines.join('\n')
}
