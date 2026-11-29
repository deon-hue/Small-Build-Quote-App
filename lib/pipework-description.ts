// The words for pipework on the quote: a short line (printed on the quote) and a full run-by-run description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

export interface PipeworkDescriptionRun {
  name: string
  /** e.g. "22mm copper hot water" */
  what: string
  lengthM: number
  /** how it is routed, in words, e.g. "chased into the wall" */
  routed: string
  lagged: boolean
  /** the run's own line is unticked in the breakdown */
  runOff?: boolean
  /** the lagging line is unticked */
  lagOff?: boolean
}

export interface PipeworkDescriptionInput {
  runs: PipeworkDescriptionRun[]
  totalLm: number
  valves: number
  boxingLm: number
  pressureTest: boolean
  hasGas: boolean
  /** whole-job cost lines unticked in the breakdown */
  off?: { valves?: boolean; boxing?: boolean; test?: boolean }
  /** our own labour is priced: boxing whose materials line is unticked is still done */
  labourPriced?: boolean
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** boxing whose materials line is unticked is still done while our labour is priced */
const boxedFitOnly = (i: PipeworkDescriptionInput) => !!i.off?.boxing && !!i.labourPriced
const boxed = (i: PipeworkDescriptionInput) => i.boxingLm > 0 && (!i.off?.boxing || boxedFitOnly(i))

export function describePipeworkShort(i: PipeworkDescriptionInput): string {
  if (i.runs.length === 0 && !boxed(i)) return 'Pipework.'
  const runs = i.runs.filter(r => !r.runOff)
  const parts: string[] = []
  if (runs.length > 0) parts.push(`${runs.length === i.runs.length ? i.totalLm : +runs.reduce((s, r) => s + r.lengthM, 0).toFixed(2)}m in ${plural(runs.length, 'run', 'runs')}`)
  else if (i.runs.some(r => r.lagged && !r.lagOff)) parts.push('pipe lagging')
  if (i.valves > 0 && !i.off?.valves) parts.push(plural(i.valves, 'isolation valve', 'isolation valves'))
  if (boxed(i)) parts.push(`${i.boxingLm}m of pipework boxed in${boxedFitOnly(i) ? ' (supply of the boxing materials not included)' : ''}`)
  if (i.pressureTest && !i.off?.test) parts.push('pressure tested')
  return parts.length > 0 ? `Pipework: ${parts.join(', ')}.` : 'Pipework: nothing is included in this price.'
}

export function describePipework(i: PipeworkDescriptionInput): string {
  const off = i.off ?? {}
  const lines: string[] = []
  lines.push(i.runs.length > 0 && i.runs.every(r => r.runOff) ? 'Pipework items as listed below.' : 'Supply and install the pipework below, complete with fittings and clips, to the lengths stated.')
  const missing: string[] = []
  for (const r of i.runs) {
    const lagged = r.lagged && !r.lagOff
    if (!r.runOff) lines.push(`${r.name}: ${r.lengthM}m of ${r.what}, ${r.routed}${lagged ? ', lagged' : ''}.`)
    else if (lagged) lines.push(`${r.name}: lagging to ${r.lengthM}m of ${r.what} (the pipe run itself is not included).`)
    if (r.runOff) missing.push(`the ${r.lengthM}m of ${r.what} pipe (${r.name})`)
    if (r.lagged && r.lagOff) missing.push(`lagging to ${r.name}`)
  }
  if (i.valves > 0 && !off.valves) lines.push(`Fit ${plural(i.valves, 'isolation valve', 'isolation valves')}.`)
  const boxFitOnly = boxedFitOnly(i)
  if (boxed(i)) lines.push(`Box in ${i.boxingLm}m of the pipework${boxFitOnly ? ' (supply of the boxing materials not included)' : ''}.`)
  if (i.pressureTest && !off.test) lines.push('Pressure test the pipework before it is covered.')
  if (i.hasGas) lines.push(`Gas pipework is installed${off.test ? '' : ', tested'} and signed off by a Gas Safe registered engineer.`)
  if (off.valves) missing.push('isolation valves')
  if (off.boxing) missing.push(boxFitOnly ? 'the supply of the boxing materials (we box the pipework in)' : 'boxing in the pipework')
  if (off.test) missing.push('a pressure test of the pipework')
  lines.push(`Not included: ${missing.map(m => `${m}, `).join('')}the fittings these runs serve, the boiler or cylinder, making good plaster and decoration after chasing, or drainage outside the building.`)
  return lines.join('\n')
}
