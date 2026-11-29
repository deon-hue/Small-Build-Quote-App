// The customer-facing description of a hip roof structure (Roof → Roof Structure, "Pitched roof — hipped")
// — what's supplied and fitted. Kept as its own pure function so its wording can be tested, and so the
// calculator's own screen stays about the calculator. No engine types are needed here (HipEndTreatment is
// just a plain three-value union, restated locally), so — unlike most lib/*-description.ts modules — there's
// nothing to import at all.

export type HipRoofEndTreatment = 'hip' | 'gable' | 'existing-wall' | 'roof-abut' | 'roof-valley' | 'roof-over'

const END_PHRASE: Record<HipRoofEndTreatment, string> = {
  hip: 'hipped',
  gable: 'a gable end',
  'existing-wall': 'built against the existing wall',
  'roof-abut': 'going up onto the existing roof',
  'roof-valley': 'joined into the existing roof',
  'roof-over': 'built over part of the existing roof',
}

export interface HipRoofDescriptionInput {
  lengthM: number
  spanM: number
  pitchDeg: number
  endA: HipRoofEndTreatment
  endB: HipRoofEndTreatment
  isPyramid: boolean
  ridgeLm: number
  rafterSectionLabel: string
  commonRafterCount: number
  hipRafterCount: number
  jackRafterCount: number
  ceilingJoistCount: number
  slopeAreaM2: number
  /** default 'flat' */
  ceiling?: 'flat' | 'vaulted'
  /** one sentence for each end that joins an existing roof, written by the screen (lib/roof-extras.ts describeRoofJoin) */
  extraLines?: string[]
  /** What is unticked, so the words do not promise it. Left out, the words are as they always were. */
  off?: HipRoofOff
  /** True when labour is priced: an unticked material is then still fitted by us, and only its supply is left out. */
  labourPriced?: boolean
}

/** Each true means every cost line of that kind is unticked in the breakdown. */
export interface HipRoofOff {
  commonRafters?: boolean; hipRafters?: boolean; jackRafters?: boolean
  /** the ridge board, or the ridge beam of a vaulted roof */
  ridge?: boolean
  ridgeBearings?: boolean; wallPlate?: boolean; straps?: boolean; ceilingJoists?: boolean
  /** anything else unticked (the joins' own lines), already in plain words */
  other?: string[]
}

const listOf = (items: (string | false | undefined)[]) => {
  const x = items.filter((s): s is string => !!s)
  return x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}
// Every kind of rafter this roof has is unticked
const allRaftersOff = (i: HipRoofDescriptionInput) => {
  const o = i.off ?? {}
  return (i.commonRafterCount === 0 || !!o.commonRafters) && (i.hipRafterCount === 0 || !!o.hipRafters) && (i.jackRafterCount === 0 || !!o.jackRafters)
}

// What is unticked in the breakdown, in plain words (every line here is a material)
const leftOut = (off: HipRoofOff, vaulted: boolean) => [
  off.commonRafters && 'the common rafters', off.hipRafters && 'the hip rafters', off.jackRafters && 'the jack rafters', off.ridge && (vaulted ? 'the ridge beam' : 'the ridge board'),
  off.ridgeBearings && 'the bearings for the ridge beam', off.wallPlate && 'the wall plates', off.straps && 'the restraint straps', !vaulted && off.ceilingJoists && 'the ceiling joists', ...(off.other ?? []),
].filter((s): s is string => !!s)
// A roof with neither end hipped has no hips to speak of
const noHippedEnd = (i: HipRoofDescriptionInput) => !i.isPyramid && i.endA !== 'hip' && i.endB !== 'hip'
const totalRafters = (i: HipRoofDescriptionInput) => i.commonRafterCount + i.hipRafterCount + i.jackRafterCount
const bothHipped = (i: HipRoofDescriptionInput) => i.endA === 'hip' && i.endB === 'hip'

export function describeHipRoofShort(i: HipRoofDescriptionInput): string {
  if (totalRafters(i) === 0) return 'Hip roof structure — not set up yet.'
  // with labour priced every line is still fitted: the line claims them all and notes whose supply is left out
  const un = i.off ?? {}
  const off: HipRoofOff = i.labourPriced ? {} : un
  const kinds = listOf(i.isPyramid
    ? [!off.hipRafters && `${i.hipRafterCount} hip`, !off.jackRafters && `${i.jackRafterCount} jack`]
    : i.hipRafterCount > 0
      ? [!off.commonRafters && `${i.commonRafterCount} common`, !off.hipRafters && `${i.hipRafterCount} hip`, !off.jackRafters && `${i.jackRafterCount} jack`]
      : [!off.commonRafters && `${i.commonRafterCount} common`])
  const ridge = i.isPyramid ? 'meeting at a point (a pyramid hip)' : off.ridge ? '' : `to a ${i.ridgeLm.toFixed(1)}m ridge`
  const rafters = kinds
    ? `${kinds} ${i.rafterSectionLabel} rafters${ridge ? ` ${ridge}` : ''}`
    : i.isPyramid ? 'a pyramid hip' : off.ridge ? '' : `a ${i.ridgeLm.toFixed(1)}m ridge`
  const ends = bothHipped(i) ? '' : i.endA === i.endB ? ` — each end ${END_PHRASE[i.endA]}` : ` — one end ${END_PHRASE[i.endA]}, the other ${END_PHRASE[i.endB]}`
  const noRafters = allRaftersOff(i)
  const left = listOf([
    noRafters && 'rafters', !noRafters && un.commonRafters && 'common rafters', !noRafters && un.hipRafters && 'hip rafters', !noRafters && un.jackRafters && 'jack rafters',
    un.ridge && (i.ceiling === 'vaulted' ? 'ridge beam' : 'ridge board'), i.ceiling !== 'vaulted' && un.ceilingJoists && 'ceiling joists',
  ])
  const title = noHippedEnd(i) ? 'Pitched roof structure' : 'Hip roof structure'
  return `${title}, ${i.lengthM.toFixed(1)}m × ${i.spanM.toFixed(1)}m at ${i.pitchDeg}°${rafters ? `: ${rafters}` : ''}${ends}${i.ceiling === 'vaulted' ? ', with a vaulted ceiling' : ''}${left ? ` (${i.labourPriced ? 'supply of ' : ''}${left} not included)` : ''}.`
}

export function describeHipRoof(i: HipRoofDescriptionInput): string {
  if (totalRafters(i) === 0) return 'Nothing is set up yet, so there is nothing to describe.'
  const vaulted = i.ceiling === 'vaulted'
  const supply = i.labourPriced ? leftOut(i.off ?? {}, vaulted) : []
  const off: HipRoofOff = i.labourPriced ? {} : i.off ?? {}
  // (with labour priced nothing is dropped, so the roof is judged as if every line were there)
  const roof: HipRoofDescriptionInput = { ...i, off }
  const lines: string[] = []
  if (off.commonRafters || off.hipRafters || off.jackRafters || off.ridge) {
    // some of the timbers are unticked: name only what is priced
    const hips = i.hipRafterCount > 0
    const timbers = listOf([
      !off.commonRafters && `${i.commonRafterCount} common ${i.rafterSectionLabel} rafters`,
      hips && !off.hipRafters && `${i.hipRafterCount} hip rafters`,
      i.isPyramid
        ? !off.jackRafters && `${i.jackRafterCount} jack ${i.rafterSectionLabel} rafters`
        : hips && !off.jackRafters && `${i.jackRafterCount} jack rafters filling the hip${i.hipRafterCount > 2 ? 's' : ''}`,
    ])
    const head = timbers ? `Rafters: ${timbers} at` : 'Roof shape: a'
    if (i.isPyramid) lines.push(`${head} ${i.pitchDeg}° pitch, meeting at a single point — a pyramid hip, no ridge board — over ${i.slopeAreaM2.toFixed(1)}m² of slope.`)
    else lines.push(`${head} ${i.pitchDeg}° pitch${off.ridge ? '' : ` to a ${i.ridgeLm.toFixed(1)}m ridge ${vaulted ? 'beam' : 'board'}`} — ${i.slopeAreaM2.toFixed(1)}m² of slope in all.`)
  } else if (i.isPyramid) {
    lines.push(
      `Rafters: ${i.commonRafterCount} common and ${i.jackRafterCount} jack ${i.rafterSectionLabel} rafters at ${i.pitchDeg}° pitch, plus ${i.hipRafterCount} hip rafters, ` +
      `meeting at a single point — a pyramid hip, no ridge board — over ${i.slopeAreaM2.toFixed(1)}m² of slope.`,
    )
  } else if (i.hipRafterCount > 0) {
    lines.push(
      `Rafters: ${i.commonRafterCount} common ${i.rafterSectionLabel} rafters at ${i.pitchDeg}° pitch to a ${i.ridgeLm.toFixed(1)}m ridge board, ` +
      `${i.hipRafterCount} hip rafters, and ${i.jackRafterCount} jack rafters filling the hip${i.hipRafterCount > 2 ? 's' : ''} — ${i.slopeAreaM2.toFixed(1)}m² of slope in all.`,
    )
  } else {
    lines.push(
      `Rafters: ${i.commonRafterCount} common ${i.rafterSectionLabel} rafters at ${i.pitchDeg}° pitch to a ${i.ridgeLm.toFixed(1)}m ridge board — ` +
      `${i.slopeAreaM2.toFixed(1)}m² of slope in all.`,
    )
  }
  const straps = !off.straps
  // the wall plate sentence, saying only what is priced
  const plates = (where: string, aside: string, original: string, strapsOnly: string) => {
    if (off.wallPlate) return straps ? strapsOnly : aside ? `${aside.charAt(0).toUpperCase()}${aside.slice(1)}.` : ''
    if (straps && !allRaftersOff(roof)) return original
    return straps ? `A wall plate is fixed along ${where}, with lateral restraint straps${aside ? ` — ${aside}` : ''}.` : `A wall plate is fixed along ${where}${aside ? ` — ${aside}` : ''}.`
  }
  if (bothHipped(i)) {
    const aside = 'there are no gable ends on this roof'
    lines.push(plates('every wall', aside, 'A wall plate is fixed along every wall — there are no gable ends on this roof — and the rafters are strapped to it.', `Lateral restraint straps are fitted at the eaves — ${aside}.`))
  } else {
    const endNote = (e: HipRoofEndTreatment) => e === 'existing-wall' ? ` — no new wall needed there${straps ? ', just restraint straps back to it' : ''}` : ''
    lines.push(
      i.endA === i.endB
        ? `Each end is ${END_PHRASE[i.endA]}${endNote(i.endA)}.`
        : `One end is ${END_PHRASE[i.endA]}${endNote(i.endA)}, the other is ${END_PHRASE[i.endB]}${endNote(i.endB)}.`,
    )
    const text = plates('every eaves wall and any new gable end', '', 'A wall plate is fixed along every eaves wall and any new gable end, and the rafters are strapped to it.', 'Lateral restraint straps are fitted at the eaves walls.')
    if (text) lines.push(text)
    for (const l of i.extraLines ?? []) lines.push(l)
  }
  if (vaulted) {
    const ridge = !off.ridge ? `The ridge is a beam${off.ridgeBearings ? '' : ', carried on a bearing at each end'}, and the ceiling follows the rafters.`
      : off.ridgeBearings ? 'The ceiling follows the rafters.' : 'Bearings for the ridge beam are included at each end, and the ceiling follows the rafters.'
    lines.push(`Vaulted ceiling: there are no ceiling joists. ${ridge} Not included: the insulation and the plasterboard lining of the vaulted ceiling.`)
  } else if (!off.ceilingJoists) {
    lines.push(`Ceiling joists: ${i.ceilingJoistCount} joists span the full width, tying the wall plates together${noHippedEnd(i) ? '' : ', including under any hipped end'}.`)
  }
  const missing = supply.length ? `the supply of ${listOf(supply)} (we fit it)` : listOf(leftOut(off, vaulted))
  // a gable end wall is never part of the roof's price
  const gables = [i.endA, i.endB].filter(t => t === 'gable').length
  const walls = gables === 2 ? 'the gable end walls, ' : gables === 1 ? 'the gable end wall, ' : ''
  lines.push(`Not included: ${walls}the roof covering, gutters and downpipes, and any fascia, soffit and barge boards.${missing ? ` Also not included: ${missing}.` : ''}`)
  return lines.join('\n')
}
