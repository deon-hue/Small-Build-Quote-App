// Staircases and their balustrades, priced one staircase at a time (Joinery & Fixtures → Staircase & Balustrade (by staircase)). Each staircase has its shape (straight, quarter or half turn with a landing or with
// winders, or a spiral), the floor-to-floor height (which gives the number of risers and the rise), the going, the width, closed or open risers, and how it is supplied: a MADE staircase (a factory-made kit, we fit it),
// BUILT ON SITE (strings, treads and risers priced from the geometry and cut by the carpenter), or supplied by the CLIENT (we fit only). The balustrade is priced from the length of the stair: timber or chrome spindles,
// glass (with metal posts and clamps, frameless in a base channel, in timber rails, or one all-in price) or stainless rods, newel posts, handrails in timber or metal on the open sides or on the wall, and any guarding
// along a landing. The glass or spindles, the rails, posts and fittings, and the wall handrail are each supplied by us or by the client. Where the stairs are there already (`existing`), no staircase is priced:
// only the balustrade, handrails and boarding, from a measured length up the stair if one is typed, with as many new newel posts as are wanted. The rise, going and pitch are checked against Part K. The stairwell opening and its trimming are priced
// with the floor (the suspended timber floor calculator), taking out an old staircase is Demolition → Strip-Out by Room, and painting is Decoration.
//
// Every rate here is a SAMPLE price or a ROUGH estimate of hours, editable in the calculator, to be checked against real jobs. Self-contained (no imports), so it can be hand-tested with plain Node.

export type StairKind = 'straight' | 'quarter-landing' | 'quarter-winders' | 'half-landing' | 'half-winders' | 'spiral'
export type StairBuild = 'kit' | 'site'
export type StairMaterial = 'softwood' | 'mdf' | 'oak'
export type BalStyle = 'spindles' | 'glass' | 'rods' | 'glass-posts' | 'glass-channel' | 'glass-rail' | 'chrome-spindles'
export type RailFinish = 'timber' | 'oak' | 'chrome' | 'stainless' | 'black' | 'none'
export type Supply = 'us' | 'client'
/** the three things of a balustrade that can each be supplied by us or the client: the glass or spindles; the rails, posts and fittings; the wall handrail */
export type BalPart = 'infill' | 'rails' | 'wall'

export interface StairKindInfo {
  id: StairKind; label: string
  /** winders in the turn, and whether there is a landing platform */
  winders: number; landing: boolean
  /** newel posts for the balustrade (bottom, turn or landing, top) */
  newels: number
  /** extra on a made staircase for the turn, £ */
  kitExtra: number
}
export const STAIR_KINDS: StairKindInfo[] = [
  { id: 'straight', label: 'Straight flight', winders: 0, landing: false, newels: 2, kitExtra: 0 },
  { id: 'quarter-landing', label: 'Quarter turn with a landing', winders: 0, landing: true, newels: 3, kitExtra: 280 },
  { id: 'quarter-winders', label: 'Quarter turn with winders (3)', winders: 3, landing: false, newels: 3, kitExtra: 220 },
  { id: 'half-landing', label: 'Half turn with a landing (dog-leg)', winders: 0, landing: true, newels: 4, kitExtra: 520 },
  { id: 'half-winders', label: 'Half turn with winders (6)', winders: 6, landing: false, newels: 4, kitExtra: 420 },
  { id: 'spiral', label: 'Spiral staircase (kit, with its own handrail)', winders: 0, landing: false, newels: 0, kitExtra: 0 },
]
export const STAIR_KIND_BY_ID: Record<string, StairKindInfo> = Object.fromEntries(STAIR_KINDS.map(k => [k.id, k]))

export const BUILD_LABEL: Record<StairBuild, string> = { kit: 'A made staircase (factory-made, we fit it)', site: 'Built on site (strings, treads and risers cut by the carpenter)' }
export const MATERIAL_LABEL: Record<StairMaterial, string> = { softwood: 'Softwood (pine)', mdf: 'Primed MDF (for painting)', oak: 'Solid oak' }
export const MATERIAL_WORD: Record<StairMaterial, string> = { softwood: 'softwood', mdf: 'primed MDF', oak: 'solid oak' }
export const BAL_LABEL: Record<BalStyle, string> = {
  spindles: 'Timber spindles and handrail', glass: 'Glass panels with a handrail', rods: 'Stainless steel rods with a handrail', 'glass-posts': 'Glass panels with metal posts, clamps and a handrail',
  'glass-channel': 'Frameless glass in a base channel', 'glass-rail': 'Glass panels in a timber handrail and base rail', 'chrome-spindles': 'Chrome spindles with a handrail',
}
export const BAL_WORD: Record<BalStyle, string> = { spindles: 'timber spindle', glass: 'glass panel', rods: 'stainless steel rod', 'glass-posts': 'post and glass', 'glass-channel': 'frameless glass', 'glass-rail': 'framed glass', 'chrome-spindles': 'chrome spindle' }
/** the order the styles are offered in, and the screen's name for each (the older all-in glass and rods say they are one price) */
export const BAL_CHOICES: { id: BalStyle; label: string }[] = [
  { id: 'spindles', label: BAL_LABEL.spindles }, { id: 'chrome-spindles', label: BAL_LABEL['chrome-spindles'] }, { id: 'glass-posts', label: BAL_LABEL['glass-posts'] }, { id: 'glass-channel', label: BAL_LABEL['glass-channel'] },
  { id: 'glass-rail', label: BAL_LABEL['glass-rail'] }, { id: 'glass', label: 'Glass panels, complete (one price per metre)' }, { id: 'rods', label: 'Stainless steel rods (one price per metre)' },
]
export const RAIL_FINISH_LABEL: Record<RailFinish, string> = { timber: 'Timber to match the stair', oak: 'Solid oak', chrome: 'Polished chrome', stainless: 'Brushed stainless steel', black: 'Black metal', none: 'No handrail on the glass' }
/** the finishes a style's handrail can have, the usual one first ([] = the style has no choice) */
export const RAIL_FINISHES: Record<BalStyle, RailFinish[]> = {
  spindles: [], glass: [], rods: [], 'glass-posts': ['chrome', 'stainless', 'black'], 'glass-channel': ['chrome', 'stainless', 'black', 'oak', 'none'], 'glass-rail': ['timber', 'oak'], 'chrome-spindles': ['timber', 'oak', 'chrome', 'stainless'],
}
export const WALL_RAIL_FINISHES: RailFinish[] = ['timber', 'oak', 'chrome', 'stainless', 'black']
/** what each style's two things are called, for "the client supplies the ..." (null = the style has no rails of its own to supply) */
export const BAL_SUPPLY_NAMES: Record<BalStyle, { infill: string; rails: string | null }> = {
  spindles: { infill: 'spindles', rails: 'handrail, base rail and newel posts' }, glass: { infill: 'glass balustrade', rails: null }, rods: { infill: 'rods', rails: 'newel posts' },
  'glass-posts': { infill: 'glass panels', rails: 'posts, clamps and handrail' }, 'glass-channel': { infill: 'glass panels', rails: 'base channel and handrail' },
  'glass-rail': { infill: 'glass panels', rails: 'handrail, base rail and newel posts' }, 'chrome-spindles': { infill: 'chrome spindles', rails: 'handrail, base rail and newel posts' },
}

/** Sample rates, £ (a made staircase: per riser for a straight closed-riser flight in softwood; the rest are per unit as named) */
export const RATES = {
  kitPerRiserSoftwood: 52, kitPerRiserMdf: 64, kitPerRiserOak: 150,
  spiralFixed: 800, spiralPerRiser: 45,
  stringPerLm: 9.5, stringPerLmOak: 38,
  treadSoftwood: 12, treadMdf: 9.5, treadOak: 42,
  riserSoftwood: 5, riserMdf: 4.5, riserOak: 16,
  landingFrame: 160,
  sundriesPerRiser: 3, kitSundries: 25,
  newelSoftwood: 26, newelMdf: 30, newelOak: 85,
  handrailSoftwood: 9, handrailMdf: 8.5, handrailOak: 28,
  baserailSoftwood: 7, baserailMdf: 6.5, baserailOak: 22,
  spindleSoftwood: 2.1, spindleMdf: 2.4, spindleOak: 6.5,
  glassPerLm: 290, rodsPerLm: 95,
  glassPanelPerLm: 120, framelessGlassPerLm: 210, channelPerLm: 130, glassSealPerLm: 7,
  postChrome: 65, postStainless: 58, postBlack: 55, clampMetal: 6.5,
  railChrome: 32, railStainless: 28, railBlack: 26, railFittings: 24, bracketMetal: 9, chromeSpindle: 6.5,
  wallBracket: 4.5,
  soffitBoardPerM2: 8,
} as const
export type StairRateKey = keyof typeof RATES

/** Target rise when the number of risers is worked out from the height, and the Part K limits */
export const TARGET_RISE_MM = 200
export const MAX_RISE_MM = 220
export const MIN_GOING_MM = 220
export const MAX_PITCH_DEG = 42
/** Spindles per metre of balustrade (41mm spindles, gaps under 100mm) */
export const SPINDLES_PER_M = 7.2
/** metal posts no further apart than this, and the glass clamps for each metre of panel */
export const POST_SPACING_M = 1.2
export const CLAMPS_PER_M = 4

export const HOURS = {
  kitBase: 5, kitPerRiser: 0.7, kitWinder: 0.5, kitLanding: 4, spiralBase: 6, spiralPerRiser: 0.9,
  siteBase: 8, sitePerRiser: 2.2, siteWinder: 1.2, siteLanding: 6,
  newel: 1.2, handrailPerLm: 0.35, baserailPerLm: 0.2, spindle: 0.08, glassPerLm: 1.2, rodsPerLm: 0.9, wallHandrailPerLm: 0.4, soffitPerM2: 0.5,
  glassPost: 0.8, glassPanelPerLm: 0.8, framelessPerLm: 2.2, metalRailPerLm: 0.5,
} as const
/** a second pair of hands for glass panels: this share of the hours spent on the glass */
export const GLASS_HELPER_SHARE = 0.5
/** The labourer who helps carry and lift a staircase into place: this share of the staircase fitting hours */
export const LABOURER_SHARE = 0.25

export interface StairSituation { id: string; label: string; upliftPct: number }
export const DEFAULT_STAIR_SITUATIONS: StairSituation[] = [
  { id: 'empty', label: 'Empty house (clear to work in)', upliftPct: 0 },
  { id: 'occupied', label: 'Occupied house (floors and furniture to protect)', upliftPct: 15 },
  { id: 'hard', label: 'Awkward (tight stairwell, no easy way in)', upliftPct: 20 },
]

export interface Staircase {
  id: string
  /** S1, S2 ... */
  ref: string
  /** where it is: "main stairs", "loft" */
  location: string
  kind: StairKind
  build: StairBuild
  material: StairMaterial
  /** floor to floor, from the top of one floor finish to the top of the next, mm */
  heightMm: number
  /** blank = worked out from the height at a rise of about 200mm */
  risersOverride: number | null
  goingMm: number
  widthMm: number
  openRisers: boolean
  /** the client supplies the staircase itself (we fit only) */
  clientSupplies: boolean
  /** the balustrade: the sides that are open (0, 1 or 2), its style, handrails on the wall side, guarding along a landing (m) */
  balSides: 0 | 1 | 2
  balStyle: BalStyle
  wallHandrail: boolean
  landingBalLm: number
  balClientSupplies: boolean
  /** the stairs are there already: only the balustrade, handrails and boarding are priced */
  existing?: boolean
  /** existing stairs: the measured length up the slope, m (blank = worked out from the height and going) */
  rakeOverrideM?: number | null
  /** existing stairs: the number of NEW newel posts (blank = the usual for the shape; 0 = the old ones are kept) */
  newelsOverride?: number | null
  /** the handrail's finish on the styles that have a choice, and the wall handrail's (blank = the style's usual; timber on the wall) */
  railFinish?: RailFinish
  wallRailFinish?: RailFinish
  /** the number of metal posts for a post and glass balustrade (blank = worked out) */
  postsOverride?: number | null
  /** who supplies each part of the balustrade (blank = as balClientSupplies says) */
  infillSupply?: Supply
  railSupply?: Supply
  wallRailSupply?: Supply
  /** the underside boarded in (fire-resisting board on battens), m² */
  soffitM2: number
  situationId?: string | null
}

export function newStaircase(id: string, ref: string, location = ''): Staircase {
  return {
    id, ref, location, kind: 'straight', build: 'kit', material: 'softwood', heightMm: 2600, risersOverride: null, goingMm: 250, widthMm: 900, openRisers: false,
    clientSupplies: false, balSides: 1, balStyle: 'spindles', wallHandrail: false, landingBalLm: 0, balClientSupplies: false, soffitM2: 0, situationId: null,
  }
}

export interface StairGeometry {
  risers: number
  riseMm: number
  /** treads in the flight: one fewer than the risers, because the top floor is the last tread */
  treads: number
  runMm: number
  pitchDeg: number
  /** 2 x rise + going, which should be 550 to 700 */
  comfort: number
  /** the length of the stair along its slope, m (the balustrade and the strings follow it) */
  rakeM: number
}
export function stairGeometry(s: Pick<Staircase, 'heightMm' | 'risersOverride' | 'goingMm'>): StairGeometry {
  const risers = s.risersOverride && s.risersOverride >= 2 ? Math.round(s.risersOverride) : Math.max(2, Math.round(s.heightMm / TARGET_RISE_MM))
  const riseMm = s.heightMm / risers
  const treads = risers - 1
  const runMm = treads * s.goingMm
  const pitchDeg = (Math.atan2(riseMm, s.goingMm) * 180) / Math.PI
  const rakeM = Math.sqrt(runMm * runMm + s.heightMm * s.heightMm) / 1000
  return { risers, riseMm, treads, runMm, pitchDeg, comfort: 2 * riseMm + s.goingMm, rakeM }
}

export function balSupply(s: Pick<Staircase, 'balClientSupplies' | 'infillSupply' | 'railSupply' | 'wallRailSupply'>): Record<BalPart, Supply> {
  const base: Supply = s.balClientSupplies ? 'client' : 'us'
  return { infill: s.infillSupply ?? base, rails: s.railSupply ?? base, wall: s.wallRailSupply ?? base }
}
export function railFinishFor(s: Pick<Staircase, 'balStyle' | 'railFinish'>): RailFinish | null {
  const allowed = RAIL_FINISHES[s.balStyle]
  return allowed.length === 0 ? null : s.railFinish && allowed.includes(s.railFinish) ? s.railFinish : allowed[0]
}
export const wallFinishFor = (s: Pick<Staircase, 'wallRailFinish'>): RailFinish => (s.wallRailFinish && WALL_RAIL_FINISHES.includes(s.wallRailFinish) ? s.wallRailFinish : 'timber')
/** the metal posts for a post and glass balustrade: along each run, no further than the spacing apart, with one at each end */
export function postsFor(runsM: number[]): number {
  return runsM.reduce((n, m) => n + (m > 0 ? Math.ceil(m / POST_SPACING_M - 1e-9) + 1 : 0), 0)
}
/** the words that say the old newel posts stay */
export const NEWELS_KEPT = 'the existing newel posts kept'
/** the styles whose balustrade stands on newel posts */
export const USES_NEWELS: BalStyle[] = ['spindles', 'rods', 'glass-rail', 'chrome-spindles']
/** the length up the stair the balustrade and wall handrail follow: a measured one on existing stairs, else from the geometry */
export const stairRake = (s: Pick<Staircase, 'existing' | 'rakeOverrideM'>, g: StairGeometry): number => (s.existing && s.rakeOverrideM != null ? s.rakeOverrideM : g.rakeM)
export const newelsFor = (s: Pick<Staircase, 'existing' | 'newelsOverride'>, k: StairKindInfo): number => (s.existing && s.newelsOverride != null ? Math.round(s.newelsOverride) : k.newels)
/** does the client supply anything that is fitted on this staircase: the stair itself, or a part of a balustrade or handrail it actually has */
export function anyClientSupply(s: Staircase): boolean {
  if (s.clientSupplies && !s.existing) return true
  if (s.kind === 'spiral' && !s.existing) return false
  const by = balSupply(s)
  const bal = s.balSides > 0 || s.landingBalLm > 0
  // rods stand on newel posts alone: with the old posts kept there are no rails of theirs to supply
  const k = STAIR_KIND_BY_ID[s.kind]
  const rails = !!BAL_SUPPLY_NAMES[s.balStyle]?.rails && !(s.balStyle === 'rods' && !!k && newelsFor(s, k) === 0)
  return (bal && (by.infill === 'client' || (rails && by.rails === 'client'))) || (s.wallHandrail && by.wall === 'client')
}

export interface StairLine { id: string; name: string; category: 'materials' | 'plant' | 'subcontractors'; unit: string; unitCost: number; qty: number; roomId?: string }
export interface StairLabourTask { key: string; roomId: string; trade: 'carpenter' | 'labourer'; task: string; hours: number; basis: string }
/** a balustrade that is priced piece by piece, so its words can leave out what is unticked: each piece names the cost lines it stands for (the glass or spindles are the first) */
export interface StairBalWords { phrase: string; head: string; where: string; note: string; pieces: { keys: string[]; words: string }[] }
export interface StairSummary { stairId: string; ref: string; name: string; risers: number; riseMm: number; widthMm: number; parts: string[]; bal?: StairBalWords }
export interface StairResult {
  lines: StairLine[]
  labour: StairLabourTask[]
  stairs: StairSummary[]
  totalRisers: number
  totalBalLm: number
  totalHours: number
  warnings: string[]
}
export interface StairInput {
  stairs: Staircase[]
  jobSituationId: string
  situations: StairSituation[]
  /** sample rates typed over, by key */
  rates: Partial<Record<StairRateKey, number>>
}

const money = (n: number) => +n.toFixed(2)
const hoursOf = (h: number) => (h <= 0 ? 0 : Math.max(0.5, Math.round(h * 2) / 2))
const n1 = (x: number) => (Math.round(x * 10) / 10).toString()
const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const pick = <T,>(m: StairMaterial, soft: T, mdf: T, oak: T): T => (m === 'oak' ? oak : m === 'mdf' ? mdf : soft)

export function calculateStairs(input: StairInput): StairResult {
  const job = input.situations.find(s => s.id === input.jobSituationId) ?? input.situations[0]
  const rate = (k: StairRateKey): number => {
    const v = input.rates[k] ?? RATES[k]
    if (!(v >= 0)) throw new Error('A rate cannot be negative.')
    return v
  }
  const lines: StairLine[] = []
  const labour: StairLabourTask[] = []
  const stairs: StairSummary[] = []
  const warnings: string[] = []
  let totalRisers = 0, totalBalLm = 0, totalHours = 0

  for (const s of input.stairs) {
    const k = STAIR_KIND_BY_ID[s.kind]
    const name = s.ref.trim() || 'Staircase'
    if (!k) throw new Error(`${name} has no shape.`)
    if (!(s.heightMm >= 500) || !(s.heightMm <= 6000)) throw new Error(`${name}: the floor-to-floor height must be between 500mm and 6000mm.`)
    if (!(s.goingMm > 0) || !(s.widthMm > 0)) throw new Error(`${name}: the going and the width must be above zero.`)
    if (s.risersOverride !== null && !(s.risersOverride >= 2)) throw new Error(`${name}: a staircase needs at least 2 risers.`)
    if (!(s.landingBalLm >= 0) || !(s.soffitM2 >= 0)) throw new Error(`${name}: a length or area cannot be negative.`)
    if (s.postsOverride != null && !(s.postsOverride >= 0)) throw new Error(`${name}: the number of posts cannot be negative.`)
    if (s.existing && s.rakeOverrideM != null && !(s.rakeOverrideM > 0 && s.rakeOverrideM <= 20)) throw new Error(`${name}: the length up the stair must be above 0 and no more than 20m.`)
    if (s.existing && s.newelsOverride != null && !(s.newelsOverride >= 0)) throw new Error(`${name}: the number of newel posts cannot be negative.`)
    const label = `${name}${s.location.trim() ? ` (${s.location.trim()})` : ''}`
    const g = stairGeometry(s)
    const sit = input.situations.find(x => x.id === s.situationId) ?? job
    const uplift = 1 + (sit?.upliftPct ?? 0) / 100
    const existing = !!s.existing
    const spiral = s.kind === 'spiral' && !existing
    const rake = stairRake(s, g)
    const newelCount = newelsFor(s, k)
    const widthF = Math.max(1, s.widthMm / 900)
    const parts: string[] = []
    const add = (key: string, what: string, unit: string, unitCost: number, q: number) => {
      if (q > 0 && unitCost >= 0) lines.push({ id: `${key}|${s.id}`, name: `${label} — ${what}`, category: 'materials', unit, unitCost: money(unitCost), qty: +q.toFixed(3), roomId: s.id })
    }
    const stairHrs: { what: string; h: number }[] = []
    const balHrs: { what: string; h: number }[] = []
    const addS = (what: string, h: number) => { if (h > 0) stairHrs.push({ what, h }) }
    const addB = (what: string, h: number) => { if (h > 0) balHrs.push({ what, h }) }

    // ── the staircase ───────────────────────────────────────────────────────────
    const shape = `${k.label.toLowerCase()}, ${g.risers} risers (rise ${Math.round(g.riseMm)}mm, going ${s.goingMm}mm), ${s.widthMm}mm wide`
    if (existing) {
      // the stairs are there already: nothing of them is priced
    } else if (spiral) {
      if (!s.clientSupplies) add('kit', 'spiral staircase kit', 'item', rate('spiralFixed') + rate('spiralPerRiser') * g.risers * pick(s.material, 1, 1, 1.5), 1)
      addS('spiral staircase', HOURS.spiralBase + HOURS.spiralPerRiser * g.risers)
      parts.push(`${s.clientSupplies ? 'a spiral staircase supplied by the client, ' : 'a spiral staircase, '}${g.risers} risers, ${s.widthMm}mm diameter, with its own handrail, fitted by us`)
    } else if (s.clientSupplies || s.build === 'kit') {
      if (!s.clientSupplies) {
        const perRiser = pick(s.material, rate('kitPerRiserSoftwood'), rate('kitPerRiserMdf'), rate('kitPerRiserOak')) * (s.openRisers ? 0.88 : 1)
        add('kit', `made staircase, ${MATERIAL_WORD[s.material]}, ${k.label.toLowerCase()}`, 'item', (perRiser * g.risers + k.kitExtra) * (1 + Math.max(0, s.widthMm - 900) / 1000 * 0.5), 1)
        add('sundries', 'screws, adhesive and fixings', 'item', rate('kitSundries'), 1)
      }
      addS(`fit the ${g.risers}-riser staircase`, HOURS.kitBase + HOURS.kitPerRiser * g.risers + HOURS.kitWinder * k.winders + (k.landing ? HOURS.kitLanding : 0))
      parts.push(`${s.clientSupplies ? 'a ' : 'a made '}${MATERIAL_WORD[s.material]} ${shape}, ${s.openRisers ? 'open' : 'closed'} risers${s.clientSupplies ? ', supplied by the client and fitted by us' : ', supplied and fitted'}`)
    } else {
      // built on site: strings, treads, risers, a landing platform
      const stringLm = 2 * g.rakeM * 1.1
      add('string', `strings (${MATERIAL_WORD[s.material] === 'solid oak' ? 'oak' : 'softwood'}, cut to the stair)`, 'lm', s.material === 'oak' ? rate('stringPerLmOak') : rate('stringPerLm'), stringLm)
      const treadRate = pick(s.material, rate('treadSoftwood'), rate('treadMdf'), rate('treadOak')) * widthF
      const flat = g.treads - k.winders
      add('tread', `${MATERIAL_WORD[s.material]} treads`, 'nr', treadRate, flat)
      if (k.winders > 0) add('winder', `${MATERIAL_WORD[s.material]} winder treads`, 'nr', treadRate * 1.6, k.winders)
      if (!s.openRisers) add('riser', `${MATERIAL_WORD[s.material]} risers`, 'nr', pick(s.material, rate('riserSoftwood'), rate('riserMdf'), rate('riserOak')) * widthF, g.risers)
      if (k.landing) add('landing', 'landing frame and decking', 'nr', rate('landingFrame'), 1)
      add('sundries', 'glue blocks, wedges, screws and adhesive', 'riser', rate('sundriesPerRiser'), g.risers)
      addS(`cut and build the ${g.risers}-riser staircase`, HOURS.siteBase + HOURS.sitePerRiser * g.risers + HOURS.siteWinder * k.winders + (k.landing ? HOURS.siteLanding : 0))
      parts.push(`a ${MATERIAL_WORD[s.material]} ${shape}, built on site with ${s.openRisers ? 'open' : 'closed'} risers`)
    }

    // ── the balustrade ──────────────────────────────────────────────────────────
    const handrailLm = s.balSides * rake + s.landingBalLm
    const by = balSupply(s)
    const finish = railFinishFor(s)
    let bal: StairBalWords | undefined
    const metal = (f: RailFinish) => f === 'chrome' || f === 'stainless' || f === 'black'
    const metalRail = (f: RailFinish) => rate(f === 'chrome' ? 'railChrome' : f === 'stainless' ? 'railStainless' : 'railBlack')
    const woodOf = (f: RailFinish): StairMaterial => (f === 'oak' ? 'oak' : s.material)
    const finishWord = (f: RailFinish) => (f === 'timber' ? MATERIAL_WORD[s.material] : f === 'oak' ? 'solid oak' : RAIL_FINISH_LABEL[f].toLowerCase())
    if (spiral) {
      if (s.balSides > 0 || s.wallHandrail || s.landingBalLm > 0) warnings.push(`${label}: a spiral staircase kit has its own handrail, so no balustrade is priced for it. Guarding along the landing is not in the kit.`)
    } else {
      if (handrailLm > 0) {
        totalBalLm += handrailLm
        const sidesWord = s.balSides === 2 ? 'both sides' : s.balSides === 1 ? 'one side' : ''
        const balWhere = [sidesWord && `along ${sidesWord} of the stair`, s.landingBalLm > 0 && `${n1(s.landingBalLm)}m along the landing`].filter(Boolean).join(' and ')
        const infillOurs = by.infill === 'us', railsOurs = by.rails === 'us'
        const usual = BAL_SUPPLY_NAMES[s.balStyle]
        // with the old newel posts kept, they are not named among what is supplied
        const names = newelCount > 0 ? usual : { infill: usual.infill, rails: s.balStyle === 'rods' ? null : usual.rails === 'handrail, base rail and newel posts' ? 'handrail and base rail' : usual.rails }
        // a timber piece (handrail, base rail, newel posts) in the stair's material, or oak where that finish is chosen
        const handrail = (m: StairMaterial) => { if (railsOurs) add('handrail', `handrail (${MATERIAL_WORD[m]})`, 'lm', pick(m, rate('handrailSoftwood'), rate('handrailMdf'), rate('handrailOak')), handrailLm * 1.1) }
        const baserail = (m: StairMaterial) => { if (railsOurs) add('baserail', `base rail (${MATERIAL_WORD[m]})`, 'lm', pick(m, rate('baserailSoftwood'), rate('baserailMdf'), rate('baserailOak')), handrailLm * 1.1) }
        const newels = (m: StairMaterial) => {
          if (railsOurs) add('newel', `newel posts (${MATERIAL_WORD[m]})`, 'nr', pick(m, rate('newelSoftwood'), rate('newelMdf'), rate('newelOak')), newelCount)
          addB(`${newelCount} newel posts`, newelCount * HOURS.newel)
        }
        if (s.balStyle === 'spindles' || s.balStyle === 'glass' || s.balStyle === 'rods') {
          if (s.balStyle === 'spindles') {
            handrail(s.material)
            baserail(s.material)
            if (infillOurs) add('spindle', `${MATERIAL_WORD[s.material]} spindles`, 'nr', pick(s.material, rate('spindleSoftwood'), rate('spindleMdf'), rate('spindleOak')), Math.ceil(handrailLm * SPINDLES_PER_M))
            addB(`${n1(handrailLm)}m of handrail and base rail`, handrailLm * (HOURS.handrailPerLm + HOURS.baserailPerLm))
            addB(`${Math.ceil(handrailLm * SPINDLES_PER_M)} spindles`, Math.ceil(handrailLm * SPINDLES_PER_M) * HOURS.spindle)
          } else {
            if (infillOurs) add(s.balStyle, `${BAL_LABEL[s.balStyle].toLowerCase()}`, 'lm', s.balStyle === 'glass' ? rate('glassPerLm') : rate('rodsPerLm'), handrailLm)
            addB(`${n1(handrailLm)}m of ${s.balStyle === 'glass' ? 'glass balustrade' : 'rod balustrade'}`, handrailLm * (s.balStyle === 'glass' ? HOURS.glassPerLm : HOURS.rodsPerLm))
          }
          if (s.balStyle !== 'glass') newels(s.material)
          // who supplies it, as the words say it: all of it, or the one part the client buys
          const theirInfill = !infillOurs, theirRails = !!names.rails && !railsOurs
          const note = theirInfill && (theirRails || !names.rails) ? ' (supplied by the client)' : theirInfill ? ` (the client supplies the ${names.infill})` : theirRails ? ` (the client supplies the ${names.rails})` : ''
          parts.push(`${BAL_WORD[s.balStyle]} balustrade ${balWhere}${note}`)
        } else {
          // priced piece by piece: the glass or spindles, then the rails, posts and fittings in the chosen finish
          const f = finish as RailFinish
          const runs = [...Array.from({ length: s.balSides }, () => rake), s.landingBalLm].filter(m => m > 0)
          const pieces: { keys: string[]; words: string; theirs: boolean; name: string }[] = []
          const infill = (keys: string[], words: string) => pieces.push({ keys, words, theirs: !infillOurs, name: names.infill })
          const rails = (keys: string[], words: string, name: string) => pieces.push({ keys, words, theirs: !railsOurs, name })
          /** the handrail along the balustrade, in a metal or in timber */
          const topRail = () => {
            if (f === 'none') return
            if (metal(f)) {
              if (railsOurs) { add('mrail', `handrail (${finishWord(f)})`, 'lm', metalRail(f), handrailLm * 1.1); add('mfit', `handrail end caps, joiners and fixings (${finishWord(f)})`, 'run', rate('railFittings'), runs.length) }
              addB(`${n1(handrailLm)}m of ${finishWord(f)} handrail`, handrailLm * HOURS.metalRailPerLm)
              rails(['mrail', 'mfit'], `a ${finishWord(f)} handrail`, 'handrail')
            } else {
              handrail(woodOf(f))
              addB(`${n1(handrailLm)}m of handrail`, handrailLm * HOURS.handrailPerLm)
              rails(['handrail'], `a ${MATERIAL_WORD[woodOf(f)]} handrail`, 'handrail')
            }
          }
          const bottomRail = (m: StairMaterial) => { baserail(m); addB(`${n1(handrailLm)}m of base rail`, handrailLm * HOURS.baserailPerLm); rails(['baserail'], 'a base rail', 'base rail') }
          const posts = (m: StairMaterial) => { newels(m); if (newelCount > 0) rails(['newel'], 'newel posts', 'newel posts') }
          const glassHours = s.balStyle === 'chrome-spindles' ? 0 : handrailLm * (s.balStyle === 'glass-channel' ? HOURS.framelessPerLm : HOURS.glassPanelPerLm)

          if (s.balStyle === 'glass-posts') {
            const nPosts = s.postsOverride ?? postsFor(runs)
            if (infillOurs) add('gpanel', 'toughened glass panels', 'lm', rate('glassPanelPerLm'), handrailLm)
            if (railsOurs) {
              add('gpost', `balustrade posts (${finishWord(f)})`, 'nr', rate(f === 'chrome' ? 'postChrome' : f === 'stainless' ? 'postStainless' : 'postBlack'), nPosts)
              add('clamp', `glass clamps (${finishWord(f)})`, 'nr', rate('clampMetal'), Math.ceil(handrailLm * CLAMPS_PER_M))
            }
            addB(`${nPosts} posts`, nPosts * HOURS.glassPost)
            addB(`${n1(handrailLm)}m of glass panels and clamps`, glassHours)
            infill(['gpanel'], 'toughened glass panels')
            rails(['gpost', 'clamp'], `${finishWord(f)} posts and glass clamps`, 'posts and clamps')
            topRail()
          } else if (s.balStyle === 'glass-channel') {
            if (infillOurs) add('fglass', 'frameless laminated glass panels', 'lm', rate('framelessGlassPerLm'), handrailLm)
            if (railsOurs) add('channel', 'glass base channel, gaskets and fixings', 'lm', rate('channelPerLm'), handrailLm)
            addB(`${n1(handrailLm)}m of base channel and frameless glass`, glassHours)
            infill(['fglass'], 'frameless laminated glass panels')
            rails(['channel'], 'a base channel', 'base channel')
            topRail()
          } else if (s.balStyle === 'glass-rail') {
            if (infillOurs) add('gpanel', 'toughened glass panels', 'lm', rate('glassPanelPerLm'), handrailLm)
            infill(['gpanel'], 'toughened glass panels')
            topRail()
            bottomRail(woodOf(f))
            if (railsOurs) add('gseal', 'glass clips and seals', 'lm', rate('glassSealPerLm'), handrailLm)
            addB(`${n1(handrailLm)}m of glass panels`, glassHours)
            posts(woodOf(f))
          } else {
            const nSpindles = Math.ceil(handrailLm * SPINDLES_PER_M)
            if (infillOurs) add('cspindle', 'chrome spindles', 'nr', rate('chromeSpindle'), nSpindles)
            addB(`${nSpindles} chrome spindles`, nSpindles * HOURS.spindle)
            infill(['cspindle'], 'chrome spindles')
            topRail()
            bottomRail(woodOf(f))
            posts(woodOf(f))
          }

          const theirs = pieces.filter(p => p.theirs)
          const note = theirs.length === 0 ? '' : theirs.length === pieces.length ? ' (supplied by the client)' : ` (the client supplies the ${list([...new Set(theirs.map(p => p.name))])})`
          const head = BAL_WORD[s.balStyle]
          const phrase = `${head} balustrade ${balWhere}, with ${list(pieces.map(p => p.words))}${note}`
          parts.push(phrase)
          bal = { phrase, head, where: balWhere, note, pieces: pieces.map(p => ({ keys: p.keys, words: p.words })) }
          if (glassHours > 0) {
            const help = hoursOf(glassHours * uplift * GLASS_HELPER_SHARE)
            if (help > 0) labour.push({ key: `balhelp|${s.id}`, roomId: s.id, trade: 'labourer', task: `${label} — lift and hold the glass panels`, hours: help, basis: `${Math.round(GLASS_HELPER_SHARE * 100)}% of the glass hours: the panels take two people` })
            totalHours += help
            warnings.push(`${label}: balustrade glass must be toughened or laminated safety glass, at least 900mm high in a home, and is usually made to a measure taken after the stair is in: allow the lead time. Building Control check it.`)
          }
          if (s.balStyle === 'glass-channel') warnings.push(`${label}: frameless glass relies on its channel and fixings: the structure under it must take the load (the maker or an engineer confirms).`)
          if ((by.infill === 'us') !== (by.rails === 'us')) warnings.push(`${label}: the glass or spindles and the rest come from different suppliers: check they are one system and fit each other before ordering.`)
        }
        if (existing && newelCount === 0 && USES_NEWELS.includes(s.balStyle)) parts.push(NEWELS_KEPT)
      }
      if (s.wallHandrail) {
        const lm = rake
        totalBalLm += lm
        const f = wallFinishFor(s)
        if (by.wall === 'us') {
          if (metal(f)) {
            add('wallrail', `wall handrail (${finishWord(f)})`, 'lm', metalRail(f), lm * 1.1)
            add('bracket', `handrail brackets (${finishWord(f)})`, 'nr', rate('bracketMetal'), Math.ceil(lm / 0.9) + 1)
          } else {
            const m = woodOf(f)
            add('wallrail', `wall handrail (${MATERIAL_WORD[m]})`, 'lm', pick(m, rate('handrailSoftwood'), rate('handrailMdf'), rate('handrailOak')), lm * 1.1)
            add('bracket', 'handrail brackets', 'nr', rate('wallBracket'), Math.ceil(lm / 0.9) + 1)
          }
        }
        addB(`${n1(lm)}m of wall handrail`, lm * (metal(f) ? HOURS.metalRailPerLm : HOURS.wallHandrailPerLm))
        parts.push(`a handrail on the wall side${f === 'timber' ? '' : ` in ${finishWord(f)}`}${by.wall === 'client' ? ' (supplied by the client)' : ''}`)
      }
    }

    // ── the underside ───────────────────────────────────────────────────────────
    if (s.soffitM2 > 0) {
      add('soffit', 'fire-resisting board and battens to the underside', 'm²', rate('soffitBoardPerM2'), s.soffitM2 * 1.1)
      addB(`boarding the underside, ${n1(s.soffitM2)}m²`, s.soffitM2 * HOURS.soffitPerM2)
      parts.push(`the underside boarded with fire-resisting board (${n1(s.soffitM2)}m², ready for plastering)`)
    }

    // ── warnings: Part K ─────────────────────────────────────────────────────────
    if (existing) {
      // the stairs are not ours to design: only what the new guarding and handrails need
      if (s.balStyle === 'glass-channel' && finish === 'none' && s.balSides > 0 && !s.wallHandrail) warnings.push(`${label}: the frameless glass has no handrail on it: a staircase needs a handrail on at least one side, so add one to the glass or on the wall.`)
      if (handrailLm === 0 && !s.wallHandrail && s.soffitM2 === 0) warnings.push(`${label}: nothing is priced for these stairs: choose the open sides, a length along the landing or a handrail on the wall.`)
    } else if (!spiral) {
      if (g.riseMm > MAX_RISE_MM) warnings.push(`${label}: the rise is ${Math.round(g.riseMm)}mm: Part K allows 220mm at most, so it needs more risers.`)
      if (s.goingMm < MIN_GOING_MM) warnings.push(`${label}: the going is ${s.goingMm}mm: Part K needs at least 220mm.`)
      if (g.pitchDeg > MAX_PITCH_DEG) warnings.push(`${label}: the pitch is ${n1(g.pitchDeg)} degrees: Part K allows 42 degrees at most.`)
      if (g.comfort < 550 || g.comfort > 700) warnings.push(`${label}: twice the rise plus the going is ${Math.round(g.comfort)}mm: it should be between 550 and 700mm to be comfortable to climb.`)
      const bare = s.balStyle === 'glass-channel' && finish === 'none'
      const handrails = (bare ? 0 : s.balSides) + (s.wallHandrail ? 1 : 0)
      if (bare && s.balSides > 0 && handrails === 0) warnings.push(`${label}: the frameless glass has no handrail on it: a staircase needs a handrail on at least one side, so add one to the glass or on the wall.`)
      else if (handrails === 0 && s.landingBalLm === 0) warnings.push(`${label}: there is no handrail or balustrade. A staircase needs a handrail on at least one side (both sides when it is 1000mm or wider), and guarding where the drop is over 600mm.`)
      else if (s.widthMm >= 1000 && handrails < 2) warnings.push(`${label}: a staircase 1000mm or wider needs a handrail on both sides.`)
      if (s.openRisers) warnings.push(`${label}: with open risers a 100mm sphere must not be able to pass through (Part K), and they are not allowed where children under 5 may use the stair.`)
      if (k.winders > 0) warnings.push(`${label}: winders need a going of at least 50mm at the narrow end: the designer or the Building Control officer confirms the turn.`)
    } else {
      warnings.push(`${label}: a spiral staircase is only allowed as a secondary stair (to a loft, say): Building Control approve it.`)
    }

    // ── the carpenter, and the labourer who helps with the staircase ────────────
    const stairTotal = stairHrs.reduce((a, x) => a + x.h, 0) * uplift
    const balTotal = balHrs.reduce((a, x) => a + x.h, 0) * uplift
    const upNote = uplift !== 1 ? ` (+${sit.upliftPct}% ${sit.label.split(' (')[0].toLowerCase()})` : ''
    const sh = hoursOf(stairTotal), bh = hoursOf(balTotal)
    if (sh > 0) {
      labour.push({ key: `stair|${s.id}`, roomId: s.id, trade: 'carpenter', task: `${label} — ${s.clientSupplies || s.build === 'kit' || spiral ? 'fit the staircase' : 'build the staircase'}`, hours: sh, basis: stairHrs.map(x => `${x.what} ${n1(x.h)}h`).join(' + ') + upNote })
      labour.push({ key: `helper|${s.id}`, roomId: s.id, trade: 'labourer', task: `${label} — carry and lift the staircase into place`, hours: hoursOf(stairTotal * LABOURER_SHARE), basis: `${Math.round(LABOURER_SHARE * 100)}% of the staircase hours: a staircase takes two people` })
    }
    if (bh > 0) labour.push({ key: `bal|${s.id}`, roomId: s.id, trade: 'carpenter', task: `${label} — balustrade and handrail`, hours: bh, basis: balHrs.map(x => `${x.what} ${n1(x.h)}h`).join(' + ') + upNote })
    totalHours += sh + bh
    if (!existing) totalRisers += g.risers
    stairs.push({ stairId: s.id, ref: name, name: existing ? 'Existing stairs' : k.label, risers: g.risers, riseMm: Math.round(g.riseMm), widthMm: s.widthMm, parts, ...(bal ? { bal } : {}) })
  }

  if (input.stairs.some(anyClientSupply)) warnings.push('Where the client supplies the staircase or balustrade, we fit only: check the size, the rise and the delivery before work starts.')
  if (input.stairs.some(s => s.existing)) warnings.push('Existing stairs: measure on site and check the strings, floor and posts will take the new balustrade (glass especially). Taking out the old balustrade is not in this price: add it under Demolition, Strip-Out by Room.')
  if (input.stairs.some(s => !s.existing)) warnings.push('The stairwell opening and its trimming are priced with the floor, and the top and bottom of the stair need 2.0m headroom (Part K).')
  return { lines, labour, stairs, totalRisers, totalBalLm: money(totalBalLm), totalHours: money(totalHours), warnings: input.stairs.length === 0 ? [] : warnings }
}
