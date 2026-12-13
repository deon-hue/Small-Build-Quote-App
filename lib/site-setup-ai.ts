// What the AI quote can hand to the two Site Setup calculators: Scaffolding (by scaffold) and Site Setup (by job). Only what the scope says: a scaffold along a wall with no stated length, or a deck with no area, is
// left out (never invented); a site item not mentioned stays off; anything else not stated takes the calculator's own starting value and is reported, so the estimator checks it. Whatever the AI sends back is
// untrusted, so every value is checked and anything that does not check out is treated as "not stated". Pure (apart from the engines' own tables), so it can be tested.

import { isObj, between, whole, str, plural } from './ai-spec'
import { newScaffold, SCAFFOLD_KIND_BY_ID, type ScaffoldItem, type ScaffoldKind } from './scaffold-units'
import { NO_SITE_CHOICES, type SiteChoices } from './site-setup-units'

export const SITE_AI_IDS = ['site-scaffold-calc', 'site-setup-calc'] as const
export const SITE_AI_SET: ReadonlySet<string> = new Set<string>(SITE_AI_IDS)

export interface AiSite {
  /** the calculator's own saved values by the name its screen keeps its state under */
  values: Record<string, Record<string, unknown>>
  /** plain words for what was priced, for the review note */
  what: string
  /** what the scope did not say and the calculator's standard was used: for the review note */
  assumed: string[]
}

function scaffold(spec: Record<string, unknown>): AiSite | null {
  const assumed: string[] = []
  const out: ScaffoldItem[] = []
  for (const raw of (Array.isArray(spec.scaffolds) ? spec.scaffolds : []).filter(isObj).slice(0, 20)) {
    const kind = typeof raw.kind === 'string' && raw.kind in SCAFFOLD_KIND_BY_ID ? (raw.kind as ScaffoldKind) : null
    if (!kind) continue
    const size = SCAFFOLD_KIND_BY_ID[kind].size
    const length = between(raw.lengthM, 0, 500), area = between(raw.areaM2, 0, 2000), height = between(raw.heightM, 0, 40)
    const quoted = between(raw.quotedPrice, 0, 200000)
    // never invent a size: without the scaffolder's price it cannot be priced
    if (quoted === null && (size === 'face' || size === 'run') && length === null) continue
    if (quoted === null && size === 'area' && area === null) continue
    const it = newScaffold(`ai-sc-${out.length + 1}`, `SC${out.length + 1}`, kind)
    it.where = str(raw.where, 60)
    if (length !== null) it.lengthM = length
    if (area !== null) it.areaM2 = area
    if (height !== null) it.heightM = height
    else if (size === 'face' && quoted === null) assumed.push(`the height of ${it.ref} (taken as ${it.heightM}m)`)
    it.count = whole(raw.count, 1, 20) ?? 1
    if (quoted !== null) {
      it.quoted = quoted
      it.quotedWeekly = between(raw.quotedWeekly, 0, 20000) ?? 0
      it.ladder = false
    } else if (typeof raw.ladder === 'boolean') it.ladder = raw.ladder && kind !== 'tower'
    it.stair = raw.stair === true
    it.loadingBay = raw.loadingBay === true
    it.netting = raw.netting === true
    it.brickGuards = raw.brickGuards === true
    out.push(it)
  }
  if (out.length === 0) return null
  const w = between(spec.weeks, 0, 260)
  if (w === null) assumed.push('how long the scaffold is up (taken as 6 weeks)')
  const weeks = w ?? 6
  const includedWeeks = between(spec.includedWeeks, 0, 52) ?? 6
  return {
    values: { AssemblyScaffoldDemo: { items: out, weeks, includedWeeks, alterations: whole(spec.alterations, 0, 50) ?? 0, licence: spec.licence === true } },
    what: plural(out.reduce((s, i) => s + i.count, 0), 'scaffold', 'scaffolds'), assumed,
  }
}

/** choices that are on or off */
const TICKS: (keyof SiteChoices)[] = ['alarm', 'toilet', 'cabin', 'container', 'clientFacilities', 'power', 'lighting', 'water']
const WEEKLY: (keyof SiteChoices)[] = ['herasM', 'alarm', 'toilet', 'cabin', 'container', 'powerBoard', 'trackMats', 'permits']

function siteSetup(spec: Record<string, unknown>): AiSite | null {
  const choices: SiteChoices = { ...NO_SITE_CHOICES }
  let on = 0
  for (const key of Object.keys(NO_SITE_CHOICES) as (keyof SiteChoices)[]) {
    const v = spec[key]
    const n = TICKS.includes(key) ? (v === true || v === 1 ? 1 : null) : between(v, 0, key === 'connectionFees' ? 100000 : 5000)
    if (n === null) continue
    choices[key] = n
    on++
  }
  if (on === 0) return null   // nothing about the site was stated: leave it for the estimator
  const assumed: string[] = []
  const w = between(spec.weeks, 0, 260)
  if (w === null && WEEKLY.some(k => choices[k] > 0)) assumed.push('how long the job runs (taken as 8 weeks)')
  return { values: { AssemblySiteSetupDemo: { weeks: w ?? 8, choices } }, what: plural(on, 'site setup item', 'site setup items'), assumed }
}

export function siteFromScope(canonicalId: string, spec: unknown): AiSite | null {
  if (!isObj(spec)) return null
  return canonicalId === 'site-scaffold-calc' ? scaffold(spec) : canonicalId === 'site-setup-calc' ? siteSetup(spec) : null
}

export function sitePromptGuide(): string {
  return `For the "Scaffolding (by scaffold)" line, add "calc": {"weeks": <weeks the scaffold is up>, "includedWeeks": <weeks the price includes, only if stated>, "alterations": <n>, "licence": true|false (pavement or road), "scaffolds": [{"kind": "wall"|"chimney"|"tower"|"deck"|"edge"|"temp-roof", "where": "rear elevation", "lengthM": <m: required for wall and edge>, "heightM": <m>, "areaM2": <m2: required for deck and temp-roof>, "count": <n>, "ladder": true|false, "stair": true|false, "loadingBay": true|false, "netting": true|false, "brickGuards": true|false, "quotedPrice": <£, only if the scope gives the scaffolder's price>, "quotedWeekly": <£ a week after, only if stated>}]}. Give a size only when the scope states it.
  For the "Site Setup (by job)" line (hoarding, security, welfare, temporary services, protection, access), add "calc" with "weeks": <job length in weeks, if stated> and ONLY the keys the scope mentions: {"herasM": <m of mesh fencing>, "hoardingM": <m of timber hoarding>, "herasGates": <n>, "hoardingGates": <n>, "signs": <n>, "alarm": true, "toilet": true, "cabin": true, "container": true, "clientFacilities": true (using the client's toilet and water), "power": true, "powerBoard": <n hired>, "lighting": true, "water": true, "connectionFees": <£, only if stated>, "floorM2": <m2 of floor protection>, "dustScreens": <n>, "tempDoors": <n>, "sheetingM2": <m2>, "trackMats": <n>, "accessRoadM2": <m2>, "suspensionDays": <days of parking bay suspension>, "permits": <n parking permits>, "clearanceDays": <labourer days clearing the site before work>}. Skips are not on this line (Waste & Skips).`
}
