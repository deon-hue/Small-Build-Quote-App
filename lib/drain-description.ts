// The words for underground drainage on the quote: a short line (printed on the quote) and a full run-by-run description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

export interface DrainDescriptionRun {
  name: string
  /** e.g. "110mm foul water" */
  what: string
  lengthM: number
  depthMm: number
  /** how it is dug, in words: "by machine" or "by hand" */
  dug: string
  /** what it crosses, in words, e.g. "block paving" */
  crosses: string
  /** cost lines of this run unticked in the breakdown */
  pipeOff?: boolean
  gravelOff?: boolean
  reinstateOff?: boolean
}

export interface DrainDescriptionInput {
  runs: DrainDescriptionRun[]
  totalLm: number
  /** the chambers, as words, e.g. "2 inspection chambers" */
  chambers: string[]
  connectExisting: number
  connectSewer: number
  cctv: boolean
  importBackfill: boolean
  /** whole-job cost lines unticked in the breakdown (what they price is left out of the lists above) */
  off?: {
    digger?: boolean
    spoil?: boolean
    backfill?: boolean
    /** chambers whose line is unticked, as words */
    chambers?: string[]
    connectExisting?: number
    connectSewer?: number
    cctv?: boolean
    /** the hire of trench support for the deeper runs */
    support?: boolean
  }
  /** is the labour that does the work still priced? Unticked materials are then "supply not included, we fit them". Not given = priced */
  fits?: { lay?: boolean; surface?: boolean; chambers?: boolean }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
/** a run deeper than this has trench support hired for it (the engine's SUPPORT_DEPTH_M, 1.2m) */
const SUPPORT_OVER_MM = 1200

export function describeDrainShort(i: DrainDescriptionInput): string {
  if (i.runs.length === 0) return 'Underground drainage.'
  const lay = i.fits?.lay !== false
  const bits = [`${i.totalLm}m of drain in ${plural(i.runs.length, 'run', 'runs')}${i.runs.every(r => r.pipeOff) ? lay ? ' (pipe supply not included)' : ' (pipe not included)' : ''}`]
  if (i.chambers.length > 0) bits.push(i.chambers.join(', '))
  if (i.off?.chambers?.length) bits.push(`${i.off.chambers.join(', ')} (${i.fits?.chambers !== false ? 'supply not included' : 'not included'})`)
  return `Underground drainage: ${bits.join(', ')}${i.cctv ? ', with a CCTV survey' : ''}.`
}

export function describeDrain(i: DrainDescriptionInput): string {
  const lines: string[] = []
  const off = i.off ?? {}
  const machineRuns = i.runs.filter(r => r.dug === 'by machine')
  // the verbs follow what is priced: no digging when the machine is unticked and nothing is hand-dug, no supply when every pipe line is unticked
  const excavate = !(off.digger && machineRuns.length === i.runs.length)
  const supply = i.runs.length === 0 || i.runs.some(r => !r.pipeOff)
  const lay = i.fits?.lay !== false, surface = i.fits?.surface !== false, build = i.fits?.chambers !== false
  /** no run has its pipe supplied or any labour to lay one */
  const noPipe = !supply && !lay
  const bed = i.runs.length === 0 || lay || i.runs.some(r => !r.gravelOff)
  const verbs = excavate ? (supply ? 'Excavate, supply and lay' : 'Excavate and lay') : supply ? 'Supply and lay' : 'Lay'
  lines.push(noPipe
    ? `${excavate ? 'Excavate for' : 'Allow for'} the underground drainage below to the lengths and depths stated (the drain pipe and laying it are not included).`
    : `${verbs} the underground drainage below to the lengths and depths stated, ${bed ? 'on a granular bed and surround, ' : ''}to the falls the designer sets, backfilled and compacted.`)
  for (const r of i.runs) {
    const dug = off.digger && r.dug === 'by machine' ? '' : `, dug ${r.dug}`
    // what is still done but not supplied, said once at the end of the run
    const not = [r.pipeOff && lay ? 'pipe' : '', r.gravelOff && lay ? 'bed gravel' : '', r.reinstateOff && surface ? 'surface materials' : ''].filter(Boolean)
    const note = r.pipeOff && !lay ? ' (pipe not included)' : not.length === 0 ? '' : not.length === 1 && r.pipeOff ? ' (pipe supply not included)' : ` (supply of the ${not.length > 1 ? `${not.slice(0, -1).join(', ')} and ${not[not.length - 1]}` : not[0]} not included)`
    lines.push(`${r.name}: ${r.lengthM}m of ${r.what} drain, about ${(r.depthMm / 1000).toFixed(1)}m deep${dug}${r.reinstateOff && !surface ? '' : `, surface reinstated in ${r.crosses}`}${note}.`)
  }
  const deep = i.runs.filter(r => r.depthMm > SUPPORT_OVER_MM)
  if (deep.length > 0 && !off.support) lines.push(`Trench support (box or sheets) is hired for the ${deep.length === 1 ? 'run' : 'runs'} deeper than 1.2m: ${list(deep.map(r => r.name))}.`)
  if (i.chambers.length > 0) lines.push(`Build in ${i.chambers.join(', ')}.`)
  if (off.chambers?.length && build) lines.push(`Build in ${off.chambers.join(', ')} (supply not included).`)
  if (i.connectExisting > 0) lines.push(`Make ${plural(i.connectExisting, 'connection', 'connections')} to the existing drain.`)
  if (i.connectSewer > 0) lines.push(`${plural(i.connectSewer, 'connection', 'connections')} to the public sewer (a provisional sum: the water company's approval and charges are separate).`)
  if (i.importBackfill) {
    const filled = !off.backfill || lay
    const note = off.backfill && lay ? ' (supply of the material not included)' : ''
    if (!off.spoil && filled) lines.push(`All the excavated soil is taken away and the trench is backfilled with imported granular material${note}.`)
    else if (filled) lines.push(`The trench is backfilled with imported granular material${note}.`)
    else if (!off.spoil) lines.push('All the excavated soil is taken away.')
  } else lines.push(off.spoil ? 'The excavated soil is used to backfill the trench.' : 'Surplus soil is taken away; the rest is used to backfill the trench.')
  if (i.cctv) lines.push('A CCTV survey of the new drain is carried out and the report supplied.')
  // the chambers, gullies and connections are their own calculator: say so unless this (older) line still carries them
  const separate = i.chambers.length === 0 && i.connectExisting === 0 && i.connectSewer === 0 && !off.chambers?.length && !off.connectExisting && !off.connectSewer
  const missing: string[] = []
  if (off.digger && machineRuns.length > 0) missing.push('machine excavation of the trenches (the mini excavator and operator)')
  for (const r of i.runs) {
    if (r.pipeOff) missing.push(lay ? `the supply of the drain pipe for ${r.name} (we lay it)` : `the drain pipe for ${r.name}`)
    if (r.gravelOff) missing.push(lay ? `the supply of the gravel for the bed and surround to ${r.name} (we place it)` : `the granular bed and surround to ${r.name}`)
    if (r.reinstateOff) missing.push(surface ? `the supply of materials to reinstate the surface over ${r.name} (we reinstate it)` : `reinstating the surface over ${r.name}`)
  }
  if (off.chambers?.length) missing.push(build ? `the supply of ${off.chambers.join(', ')} (we build them in)` : off.chambers.join(', '))
  if (off.connectExisting) missing.push(`${plural(off.connectExisting, 'connection', 'connections')} to the existing drain`)
  if (off.connectSewer) missing.push(`${plural(off.connectSewer, 'connection', 'connections')} to the public sewer`)
  if (off.spoil) missing.push(i.importBackfill ? 'taking the excavated soil away' : 'taking surplus soil away')
  if (off.backfill) missing.push(lay ? 'the supply of imported granular backfill (we place it)' : 'imported granular backfill')
  if (off.cctv) missing.push('a CCTV survey')
  if (off.support && deep.length > 0) missing.push('trench support for the deeper runs')
  // (each thing is named once: where gullies are already named with the chambers, only the soakaways follow)
  lines.push(`Not included: ${missing.map(m => `${m}, `).join('')}${separate ? 'inspection chambers, manholes, gullies and connections, ' : ''}drainage inside the building or above ground, ${separate ? 'soakaways' : 'soakaways and rainwater gullies'}, the water company\'s fees and approvals, or diverting any services found in the trench.`)
  return lines.join('\n')
}
