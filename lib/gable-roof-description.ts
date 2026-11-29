// The customer-facing description of a gable roof structure (Roof → Roof Structure, "Pitched roof — gable
// ends") — what's supplied and fitted. Kept as its own pure function so its wording can be tested, and so
// the calculator's own screen stays about the calculator. GableEndTreatment is just a plain two-value union,
// restated locally rather than imported — see lib/rooflight-description.ts for why every lib/*-description.ts
// module here only takes type imports from the engine it describes, and even those only when genuinely needed.

export type GableRoofEndTreatment = 'gable' | 'existing-wall' | 'roof-abut' | 'roof-valley' | 'roof-over'

export interface GableRoofDescriptionInput {
  lengthM: number
  spanM: number
  pitchDeg: number
  endA: GableRoofEndTreatment
  endB: GableRoofEndTreatment
  rafterCount: number
  rafterSectionLabel: string
  ridgeLm: number
  ceilingJoistCount: number
  slopeAreaM2: number
  /** default 'flat' */
  ceiling?: 'flat' | 'vaulted'
  /** one sentence for each end that joins an existing roof, written by the screen (lib/roof-extras.ts describeRoofJoin) */
  extraLines?: string[]
  /** What is unticked, so the words do not promise it. Left out, the words are as they always were. */
  off?: GableRoofOff
  /** True when labour is priced: an unticked material is then still fitted by us, and only its supply is left out. */
  labourPriced?: boolean
}

/** Each true means every cost line of that kind is unticked in the breakdown. */
export interface GableRoofOff {
  rafters?: boolean
  /** the ridge board, or the ridge beam of a vaulted roof */
  ridge?: boolean
  ridgeBearings?: boolean; wallPlate?: boolean; straps?: boolean; ceilingJoists?: boolean
  /** none of the timbers and ties joining the new roof to an existing one are priced */
  joinTie?: boolean
  /** anything else unticked (the joins' own lines), already in plain words */
  other?: string[]
}

const listOf = (items: (string | false | undefined)[]) => {
  const x = items.filter((s): s is string => !!s)
  return x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}
// What is unticked in the breakdown, in plain words (every line here is a material)
const leftOut = (off: GableRoofOff, vaulted: boolean) => [
  off.rafters && 'the rafters', off.ridge && (vaulted ? 'the ridge beam' : 'the ridge board'), off.ridgeBearings && 'the bearings for the ridge beam', off.wallPlate && 'the wall plates',
  off.straps && 'the restraint straps', !vaulted && off.ceilingJoists && 'the ceiling joists', ...(off.other ?? []),
].filter((s): s is string => !!s)
const bothGable = (i: GableRoofDescriptionInput) => i.endA === 'gable' && i.endB === 'gable'
const isWall = (t: GableRoofEndTreatment) => t === 'existing-wall'
const isRoofJoin = (t: GableRoofEndTreatment) => t === 'roof-abut' || t === 'roof-valley' || t === 'roof-over'

export function describeGableRoofShort(i: GableRoofDescriptionInput): string {
  if (i.rafterCount === 0) return 'Gable roof structure — not set up yet.'
  // with labour priced every line is still fitted: the line claims them all and notes whose supply is left out
  const un = i.off ?? {}
  const off: GableRoofOff = i.labourPriced ? {} : un
  const joins = isRoofJoin(i.endA) || isRoofJoin(i.endB)
  const ends = bothGable(i) ? '' : joins ? (off.joinTie ? '' : ' — joined into the existing roof') : i.endA === i.endB ? ' — each end against the existing wall' : ' — one end a new gable wall, the other against the existing wall'
  const vaulted = i.ceiling === 'vaulted'
  const rafters = !off.rafters ? `${i.rafterCount} ${i.rafterSectionLabel} rafters${off.ridge ? '' : ` to a ridge${vaulted ? ' beam' : ''}`}` : off.ridge ? '' : `a ridge ${vaulted ? 'beam' : 'board'}`
  const ceiling = vaulted ? 'a vaulted ceiling (no ceiling joists)' : off.ceilingJoists ? '' : `${i.ceilingJoistCount} ceiling joists`
  const body = [rafters, ceiling].filter(Boolean).join(', ')
  const left = listOf([un.rafters && 'rafters', un.ridge && (vaulted ? 'ridge beam' : 'ridge board'), !vaulted && un.ceilingJoists && 'ceiling joists', i.labourPriced && joins && un.joinTie && 'ties to the existing roof'])
  return `Gable roof structure, ${i.lengthM.toFixed(1)}m × ${i.spanM.toFixed(1)}m at ${i.pitchDeg}°${body ? `: ${body}` : ''}${ends}${left ? ` (${i.labourPriced ? 'supply of ' : ''}${left} not included)` : ''}.`
}

export function describeGableRoof(i: GableRoofDescriptionInput): string {
  if (i.rafterCount === 0) return 'Nothing is set up yet, so there is nothing to describe.'
  const vaulted = i.ceiling === 'vaulted'
  const supply = i.labourPriced ? leftOut(i.off ?? {}, vaulted) : []
  const off: GableRoofOff = i.labourPriced ? {} : i.off ?? {}
  const missing = supply.length ? `the supply of ${listOf(supply)} (we fit it)` : listOf(leftOut(off, vaulted))
  const alsoNot = missing ? ` Also not included: ${missing}.` : ''
  const lines: string[] = []
  const rafters = off.rafters ? 'Roof shape:' : `Rafters: ${i.rafterCount} × ${i.rafterSectionLabel} rafters at`
  lines.push(
    `${rafters} ${i.pitchDeg}° pitch, both faces${off.ridge ? '' : `, meeting a ${i.ridgeLm.toFixed(1)}m ridge ${vaulted ? 'beam' : 'board'}`} ` +
    `— ${i.slopeAreaM2.toFixed(1)}m² of slope over a ${i.lengthM.toFixed(1)}m ${off.ridge ? 'length' : 'ridge'} and a ${i.spanM.toFixed(1)}m overall span.`,
  )
  const straps = !off.straps
  if (!off.wallPlate) lines.push(!off.rafters && straps ? 'A wall plate is fixed along each of the two eaves walls, and the rafters are strapped to them.' : `A wall plate is fixed along each of the two eaves walls${straps ? ', with lateral restraint straps' : ''}.`)
  else if (straps) lines.push('Lateral restraint straps are fitted at the two eaves walls.')
  if (bothGable(i)) {
    lines.push(`Not included: the gable end walls, the roof covering, gutters and downpipes, and any fascia, soffit and barge boards, which are priced separately.${alsoNot}`)
  } else {
    const walls = [i.endA, i.endB].filter(isWall).length
    const tying = straps ? ', just restraint straps tying the ridge and end rafters back to it' : ''
    if (walls === 2) lines.push(`Both gable ends are built against the existing wall — no new wall needed at either${tying}.`)
    else if (walls === 1) lines.push(`One gable end is built against the existing wall — no new wall needed there${tying}.`)
    if ([i.endA, i.endB].some(t => t === 'gable')) lines.push('A new gable end wall is priced separately, under External Walls.')
    for (const l of i.extraLines ?? []) lines.push(l)
    lines.push(`Not included: any new gable end wall, the roof covering, gutters and downpipes, and any fascia, soffit and barge boards, which are priced separately.${alsoNot}`)
  }
  if (vaulted) {
    const ridge = !off.ridge ? `The ridge is a beam${off.ridgeBearings ? '' : ', carried on a bearing at each end'}, and the ceiling follows the rafters.`
      : off.ridgeBearings ? 'The ceiling follows the rafters.' : 'Bearings for the ridge beam are included at each end, and the ceiling follows the rafters.'
    lines.push(`Vaulted ceiling: there are no ceiling joists. ${ridge} Not included: the insulation and the plasterboard lining of the vaulted ceiling, which are priced separately.`)
  } else if (!off.ceilingJoists) {
    lines.push(`Ceiling joists: ${i.ceilingJoistCount} joists span the full width between the two wall plates, tying the rafter feet together.`)
  }
  return lines.join('\n')
}
