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
  /** radiators and controls only: the thermostat's and the filter's own fitting lines */
  controlsFit?: boolean
  filterFit?: boolean
}

/** One radiator job as the words need it. The "Off" flags are its cost lines unticked in the breakdown. */
export interface RadiatorWords {
  kind: 'radiator' | 'towel-rail'
  job: 'new' | 'swap' | 'move' | 'remove'
  qty: number
  room: string
  supply: 'us' | 'client'
  valves: boolean
  alterPipes: boolean
  fitOff?: boolean
  supplyOff?: boolean
  valvesOff?: boolean
  alterOff?: boolean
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
  /** 'none': radiators and controls only, no boiler is fitted */
  source?: 'combi' | 'none'
  /** radiator work (new, replaced, moved, taken off) */
  radiators?: RadiatorWords[]
}

/** "a", "a and b", "a, b and c" */
const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const unsupplied = (parts: (string | false)[]) => { const p = parts.filter(Boolean) as string[]; return p.length ? ` (supply of the ${list(p)} not included)` : '' }
/** is anything priced that fits the parts (flue, filter, controls...)? Then a part whose own line is unticked is still fitted */
const fits = (i: HeatingDescriptionInput) => !i.off?.fit || !!i.labourPriced
/** the old boiler is taken away only when that is chosen and priced */
const removes = (i: HeatingDescriptionInput) => i.removeOld && !i.off?.remove

// ── radiator work ──
type RadState = 'ours' | 'client' | 'nosupply' | 'supplyonly' | 'work'
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const noun = (kind: RadiatorWords['kind'], n: number) => `${kind === 'towel-rail' ? 'heated towel rail' : 'radiator'}${n === 1 ? '' : 's'}`
const buys = (w: RadiatorWords) => w.job === 'new' || w.job === 'swap'
const works = (i: HeatingDescriptionInput) => (i.radiators ?? []).filter(w => w.qty > 0)
/** what may be claimed for a radiator job: fitted while its fitting line (or our own labour) is priced, else only a supply that is priced, else nothing */
function radState(w: RadiatorWords, labour: boolean): RadState | null {
  const fitted = !w.fitOff || labour
  if (!buys(w)) return fitted ? 'work' : null
  if (fitted) return w.supply === 'client' ? 'client' : w.supplyOff ? 'nosupply' : 'ours'
  return w.supply === 'us' && !w.supplyOff ? 'supplyonly' : null
}
function radPhrase(w: RadiatorWords, n: number, state: RadState): string {
  const kind = noun(w.kind, n)
  if (w.job === 'move') return `move ${n} ${kind}`
  if (w.job === 'remove') return `take out ${n} ${kind}`
  if (w.job === 'new') {
    const what = `${n} new ${kind}`
    if (state === 'supplyonly') return `supply ${what} (fitting not included)`
    if (state === 'nosupply') return `fit ${what} (supply not included)`
    return state === 'client' ? `fit ${what} supplied by the client` : `supply and fit ${what}`
  }
  if (state === 'supplyonly') return `supply ${n} replacement ${kind} (fitting not included)`
  if (state === 'nosupply') return `fit ${n} replacement ${kind} (supply not included)`
  return state === 'client' ? `replace ${n} existing ${kind} with ${n === 1 ? 'one' : 'ones'} supplied by the client` : `replace ${n} existing ${kind}`
}
/** "supply and fit 2 new radiators", "move 1 radiator": the same kind of job added up */
function radShort(i: HeatingDescriptionInput): string[] {
  const groups: { w: RadiatorWords; n: number; state: RadState; key: string }[] = []
  for (const job of ['new', 'swap', 'move', 'remove']) {
    for (const w of works(i).filter(x => x.job === job)) {
      const state = radState(w, !!i.labourPriced)
      if (!state) continue
      const key = `${job}|${w.kind}|${state}`
      const g = groups.find(x => x.key === key)
      if (g) g.n += w.qty; else groups.push({ w, n: w.qty, state, key })
    }
  }
  return groups.map(g => radPhrase(g.w, g.n, g.state))
}
/** a sentence for each radiator job, with its room */
function radLines(i: HeatingDescriptionInput): string[] {
  const out: string[] = []
  for (const w of works(i)) {
    const state = radState(w, !!i.labourPriced)
    const fitted = !!state && state !== 'supplyonly'
    const many = w.qty > 1
    const room = w.room.trim()
    const start = (s: string) => (room ? `${room}: ${s}` : cap(s))
    const valves = (w.job === 'swap' || w.job === 'move') && w.valves
    const alter = w.job === 'swap' && w.alterPipes && !w.alterOff
    if (state) {
      const tail: string[] = []
      // a client's replacement reads "on the same pipes with ones supplied by the client"
      const samePipes = fitted && w.job === 'swap' && !w.alterPipes
      const what = radPhrase(w, w.qty, state)
      const phrase = samePipes && state === 'client' ? what.replace(' with ', ' on the same pipes with ') : what
      if (fitted) {
        if (w.job === 'new' && !w.fitOff) tail.push('with new pipework and valves')
        if (samePipes && state !== 'client') tail.push('on the same pipes')
        if (w.job === 'move') tail.push('to a new position, altering the pipework to suit')
        if (w.job === 'remove') tail.push('capping off the pipes')
      }
      if (valves && !w.valvesOff) tail.push('with new valves')
      if (valves && w.valvesOff && fitted) tail.push('fitting new valves (supply of the valves not included)')
      if (alter && fitted) tail.push('altering the pipes to suit')
      if (!w.fitOff && (w.job === 'swap' || w.job === 'remove')) tail.push(`taking the old ${many ? 'ones' : 'one'} away`)
      // where it goes runs straight on ("move 1 radiator to a new position"); anything else follows a comma ("take out 1 radiator, capping off the pipes")
      const joined = tail.map((x, n) => (n === 0 && /^(on |to |with new pipework)/.test(x) ? ` ${x}` : `, ${x}`)).join('')
      out.push(`${start(phrase)}${joined}.`)
    }
    // lines still priced with no fitting and no supply to hang them on
    if (!state && valves && !w.valvesOff) out.push(`${start('supply new radiator valves')}.`)
    if (!fitted && alter) out.push(`${start(`alter the pipes to suit the new ${noun(w.kind, w.qty)}`)}.`)
  }
  if (works(i).some(w => radState(w, !!i.labourPriced) === 'client')) out.push('The radiators supplied by the client are to be on site before the work starts.')
  return out
}
/** what unticked radiator lines leave out */
function radMissing(i: HeatingDescriptionInput): string[] {
  const out: string[] = []
  const add = (s: string) => { if (!out.includes(s)) out.push(s) }
  for (const w of works(i)) {
    const fitted = !w.fitOff || !!i.labourPriced
    const things = w.kind === 'towel-rail' ? 'towel rails' : 'radiators'
    if (buys(w) && w.supply === 'us' && w.supplyOff) add(fitted ? `the supply of the new ${things} (we fit them)` : `the new ${things}`)
    if (!fitted) add(w.job === 'new' ? `fitting the new ${things}` : w.job === 'swap' ? `taking off the old ${things} and fitting the new ones` : w.job === 'move' ? `moving ${things}` : `taking off ${things}`)
    if ((w.job === 'swap' || w.job === 'move') && w.valves && w.valvesOff) add(fitted ? 'the supply of the new valves (we fit them)' : 'new radiator valves')
    if (w.job === 'swap' && w.alterPipes && w.alterOff) add('altering the pipes to suit a different size')
  }
  return out
}

// ── radiators and controls only (no boiler) ──
/** the thermostat or the filter: "supply and fit a smart thermostat", or only what its priced lines allow */
function extra(i: HeatingDescriptionInput, thing: string, supplyOff?: boolean, fitOff?: boolean): string {
  const fitted = !fitOff || !!i.labourPriced
  if (fitted) return supplyOff ? `fit ${thing} (supply not included)` : `supply and fit ${thing}`
  return supplyOff ? '' : `supply ${thing} (fitting not included)`
}
function onlyParts(i: HeatingDescriptionInput, short = false): string[] {
  const off = i.off ?? {}
  return [
    i.controls === 'none' ? '' : extra(i, i.controls === 'smart' ? 'a smart thermostat' : 'a programmable room thermostat', off.controls, off.controlsFit),
    i.magneticFilter ? extra(i, 'a magnetic system filter', off.filter, off.filterFit) : '',
    i.flush && !off.cleaning ? `clean the heating system${short ? '' : ' and add inhibitor'}${off.cleaner ? ' (supply of the chemical cleaner and inhibitor not included)' : ''}` : '',
  ].filter(Boolean)
}
function onlyShort(i: HeatingDescriptionInput): string {
  const parts = [...radShort(i), ...onlyParts(i, true)]
  return parts.length > 0 ? `${cap(list(parts))}.` : 'Heating system work.'
}
function onlyFull(i: HeatingDescriptionInput): string {
  const off = i.off ?? {}
  const lines = [...radLines(i), ...onlyParts(i).map(s => `${cap(s)}.`)]
  const missing = radMissing(i)
  const extraMissing = (chosen: boolean, thing: string, supplyOff?: boolean, fitOff?: boolean) => {
    if (!chosen) return
    const fitted = !fitOff || !!i.labourPriced
    if (supplyOff) missing.push(fitted ? `the supply of ${thing} (we fit it)` : thing)
    else if (!fitted) missing.push(`fitting ${thing}`)
  }
  extraMissing(i.controls !== 'none', i.controls === 'smart' ? 'the smart thermostat' : 'the room thermostat', off.controls, off.controlsFit)
  extraMissing(i.magneticFilter, 'the magnetic system filter', off.filter, off.filterFit)
  if (off.cleaner) missing.push('the supply of the chemical cleaner and inhibitor (we still clean the system)')
  if (off.cleaning) missing.push('cleaning the heating system and adding inhibitor')
  lines.push(`Not included: ${missing.map(s => `${s}, `).join('')}any boiler work, any other radiators and towel rails, electrical connections, a new hot water cylinder or heat pump, or making good plaster and decoration.`)
  return lines.join('\n')
}

export function describeHeatingShort(i: HeatingDescriptionInput): string {
  if (i.source === 'none') return onlyShort(i)
  const rads = radShort(i)
  return rads.length > 0 ? `${boilerShort(i)} Also ${list(rads)}.` : boilerShort(i)
}

function boilerShort(i: HeatingDescriptionInput): string {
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
  if (i.source === 'none') return onlyFull(i)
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
  lines.push(...radLines(i))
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
  const radsLeft = radMissing(i).map(s => `${s}, `).join('')
  const others = works(i).length > 0 ? 'any other radiators and towel rails' : 'the radiators and towel rails'
  lines.push(`Not included: ${missing}${radsLeft}the electrical connection to the boiler, ${others}, a new hot water cylinder or heat pump, or making good plaster and decoration.`)
  return lines.join('\n')
}
