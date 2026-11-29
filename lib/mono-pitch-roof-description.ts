// The customer-facing description of a mono-pitch (lean-to) roof structure (Roof → Roof Structure, "Mono-pitch
// / lean-to roof") — what's supplied and fitted, part by part. Kept as its own pure function so its wording
// can be tested, and so the calculator's own screen stays about the calculator. Type-only import from the
// engine, like every lib/*-description.ts module here — see lib/rooflight-description.ts for why.

import type { MonoPitchWallConnection, MonoPitchOpeningKind } from './mono-pitch-roof'

// Its own copy of the kind phrases — see lib/rooflight-description.ts for why every lib/*-description.ts
// module here only takes type imports from the engine it describes.
const KIND_PHRASE: Record<MonoPitchOpeningKind, string> = {
  lantern:      'a roof lantern',
  'roof-window': 'a roof window',
  dome:         'a dome rooflight',
  hatch:        'an access hatch',
}
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)
const listOf = (items: (string | false | undefined)[]) => {
  const x = items.filter((s): s is string => !!s)
  return x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}

/** Each true means every cost line of that kind is unticked in the breakdown. */
export interface MonoPitchOff {
  rafters?: boolean; wallPlate?: boolean; ledger?: boolean; ledgerBolts?: boolean; hangers?: boolean; straps?: boolean; trimmers?: boolean; kerbTimber?: boolean; kerbCladding?: boolean
  /** neither the bearer nor the ties to an existing roof are priced */
  joinTie?: boolean
  /** anything else unticked (the join's own lines), already in plain words */
  other?: string[]
}

export interface MonoPitchDescriptionInput {
  lengthM: number
  spanM: number
  pitchDeg: number
  rafterCount: number
  rafterSectionLabel: string
  highWallConnection: MonoPitchWallConnection
  slopeAreaM2: number
  /** default 'flat' */
  ceiling?: 'flat' | 'vaulted'
  /** a sentence for the join to an existing roof, written by the screen (lib/roof-extras.ts describeRoofJoin) */
  extraLines?: string[]
  openings: { kind: MonoPitchOpeningKind; widthMm: number; depthMm: number; trimmers: 2 | 3 }[]
  /** What is unticked, so the words do not promise it. Left out, the words are as they always were. */
  off?: MonoPitchOff
  /** True when labour is priced: an unticked material is then still fitted by us, and only its supply is left out. */
  labourPriced?: boolean
  /** True when the labour to fit the rooflights is priced here: we fit them, and only their supply is left out. */
  fittingRooflights?: boolean
}

// What is unticked in the breakdown, in plain words (every line here is a material)
const leftOut = (off: MonoPitchOff) => [
  off.rafters && 'the rafters', off.wallPlate && 'the wall plates', off.ledger && 'the ledger plate', off.ledgerBolts && 'the ledger anchor bolts', off.hangers && 'the joist hangers',
  off.straps && 'the restraint straps', off.trimmers && 'the trimmers and headers round the rooflight openings', off.kerbTimber && 'the kerb timber to the rooflight openings', off.kerbCladding && 'the kerb cladding',
  ...(off.other ?? []),
].filter((s): s is string => !!s)

export function describeMonoPitchRoofShort(i: MonoPitchDescriptionInput): string {
  if (i.rafterCount === 0) return 'Mono-pitch (lean-to) roof structure — not set up yet.'
  // with labour priced every line is still fitted: the line claims them all and notes whose supply is left out
  const un = i.off ?? {}
  const off: MonoPitchOff = i.labourPriced ? {} : un
  const highOn = i.highWallConnection === 'ledger' ? !off.ledger : i.highWallConnection === 'roof' ? !off.joinTie : !off.wallPlate
  const highWall = i.highWallConnection === 'ledger' ? 'ledgered to the existing wall' : i.highWallConnection === 'roof' ? 'tied into the existing roof' : 'bearing on its own wall plate'
  const rafters = off.rafters ? '' : `${i.rafterCount} ${i.rafterSectionLabel} rafters${highOn ? `, ${highWall} at the high ${i.highWallConnection === 'roof' ? 'edge' : 'wall'}` : ''}`
  const openings = i.openings.length ? `${i.openings.length} rooflight ${plural(i.openings.length, 'opening', 'openings')}` : ''
  const body = rafters && openings ? `${rafters} and ${openings}` : rafters || openings
  const supply = i.labourPriced ? listOf([
    un.rafters && 'rafters', i.highWallConnection === 'ledger' && un.ledger && 'ledger plate', i.highWallConnection === 'bearing' && un.wallPlate && 'wall plate',
    i.highWallConnection === 'roof' && un.joinTie && 'ties to the existing roof',
  ]) : ''
  const left = supply ? ` (supply of ${supply} not included)` : off.rafters ? ' (rafters not included)' : ''
  return `Mono-pitch (lean-to) roof structure, ${i.lengthM.toFixed(1)}m × ${i.spanM.toFixed(1)}m at ${i.pitchDeg}°${body ? `: ${body}` : ''}${i.ceiling === 'vaulted' ? ', with a vaulted ceiling' : ''}${left}.`
}

export function describeMonoPitchRoof(i: MonoPitchDescriptionInput): string {
  if (i.rafterCount === 0) return 'Nothing is set up yet, so there is nothing to describe.'
  const supply = i.labourPriced ? leftOut(i.off ?? {}) : []
  const off: MonoPitchOff = i.labourPriced ? {} : i.off ?? {}
  const lines: string[] = []
  lines.push(
    `${off.rafters ? 'Roof shape:' : `Rafters: ${i.rafterCount} × ${i.rafterSectionLabel} rafters at`} ${i.pitchDeg}° pitch, spanning ${i.spanM.toFixed(1)}m ` +
    `plan (${i.slopeAreaM2.toFixed(1)}m² of slope) over a ${i.lengthM.toFixed(1)}m eaves length.`,
  )
  const straps = !off.straps
  if (!off.wallPlate) lines.push(!off.rafters && straps ? 'A wall plate is fixed along the low (eaves) wall, and the rafters are strapped to it.' : `A wall plate is fixed along the low (eaves) wall${straps ? ', with lateral restraint straps' : ''}.`)
  else if (straps) lines.push('Lateral restraint straps are fitted at the low (eaves) wall.')
  if (i.highWallConnection === 'roof') for (const l of i.extraLines ?? []) lines.push(l)
  else if (i.highWallConnection === 'ledger') {
    const high = listOf([
      !off.ledger && `a ledger plate is ${off.ledgerBolts ? 'fixed' : 'bolted'} to the existing wall`,
      !off.hangers && (off.rafters ? 'joist hangers are fitted' : 'the rafters hang from joist hangers'),
    ])
    if (high) lines.push(`At the high wall, ${high}.`)
  } else if (!off.wallPlate) {
    lines.push(off.rafters
      ? `At the high wall, a wall plate is fixed${straps ? ', with lateral restraint straps' : ''}.`
      : `At the high wall, the rafters bear on their own wall plate${straps ? ', strapped to the wall for lateral restraint' : ''}.`)
  } else if (straps) lines.push(`At the high wall, ${off.rafters ? 'lateral restraint straps are fitted' : 'the rafters are strapped to the wall for lateral restraint'}.`)
  if (i.ceiling === 'vaulted') lines.push('Vaulted ceiling: the ceiling follows the rafters, which are visible from below. Not included: the insulation between the rafters and the plasterboard lining of the vaulted ceiling, which are priced separately.')
  if (i.openings.length) {
    const list = i.openings.map(o => `${KIND_PHRASE[o.kind]} (${o.widthMm} × ${o.depthMm}mm${off.trimmers ? '' : `, ${o.trimmers === 3 ? 'tripled' : 'doubled'} trimmers`})`)
    const joined = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0]
    const kerb = !off.kerbTimber && !off.kerbCladding ? 'built up with a clad timber kerb' : !off.kerbTimber ? 'built up with a timber kerb' : !off.kerbCladding ? 'finished with plywood cladding to the kerb' : ''
    const how = [off.trimmers ? '' : 'framed with doubled or tripled rafters and headers', kerb].filter(Boolean).join(', and ')
    const after = i.fittingRooflights
      ? `We fit the ${plural(i.openings.length, 'rooflight', 'rooflights')}; ${plural(i.openings.length, 'its', 'their')} supply is not included.`
      : 'The rooflights themselves are supplied and fitted separately.'
    lines.push(`Rooflight openings: ${plural(i.openings.length, 'an opening is', 'openings are')} formed in the roof for ${joined}.${how ? ` ${plural(i.openings.length, 'It is', 'Each is')} ${how}, ready for the rooflight to be fitted.` : ''} ${after}`)
  }
  const missing = supply.length ? `the supply of ${listOf(supply)} (we fit it)` : listOf(leftOut(off))
  const lights = !i.openings.length ? '' : i.fittingRooflights ? 'the supply of the rooflights, ' : 'the rooflights themselves, '
  lines.push(`Not included: ${lights}the roof covering, gutters and downpipes, and any fascia, soffit and barge boards, which are priced separately.${missing ? ` Also not included: ${missing}.` : ''}`)
  return lines.join('\n')
}
