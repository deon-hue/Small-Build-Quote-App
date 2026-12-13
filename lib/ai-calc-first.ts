// "Quotes always use the new calculators unless a phase has none" (Deon, 2026-11-18, and again 2026-12-01 for manual quotes and Take-off). Back Office still holds the OLD task-based sub-phases
// (flat tasks with fixed rates) beside the newer calculator sub-phases for the same work. So an old sub-phase whose work a calculator covers (when the company's Back Office HAS that calculator):
//   - is not offered anywhere a new line is started (the quote's Add sub-phase and library lists, Job Templates, Take-off's lists, the AI quote's library);
//   - is swapped for the calculator when a job type or a template would load it, or when the AI names it anyway.
// Nothing is deleted: a quote or take-off already priced with an old sub-phase keeps it. A sub-phase with no calculator (Flashings, Above Ground Drainage, Boiler & Heating System,
// Specialist Finishes, Timber Frame & Studwork, Masonry & Blockwork ...) is left exactly as it is.
// Pure, no imports: tested in __tests__/ai-calc-first.test.ts.

/** old task-based sub-phase (by canonical id) -> the calculator sub-phase(s) that now price that work, in order of preference */
export const OLD_TO_CALC: Record<string, string[]> = {
  // Plastering & Boarding (Ceiling Plastering & Boarding stays: the vaulted ceiling tasks live there)
  'plaster-internal': ['plaster-rooms'],
  'plaster-drylining': ['plaster-rooms'],
  'plaster-external-render': ['plaster-render'],
  'plaster-insulation': ['plaster-insul-wall'],
  'plaster-floor-levelling': ['fs-floor-overlay', 'fs-screeded-floor'],
  // Site setup: scaffold has its own calculator; hoarding, welfare and access are one (skips are priced by Waste & Skips)
  'site_scaffold': ['site-scaffold-calc'],
  'site_hoarding': ['site-setup-calc'],
  'site_welfare': ['site-setup-calc'],
  'site_access': ['site-setup-calc'],
  // Structural frame
  'sf-steelwork': ['sf-steel-calc'],
  'sf-openings': ['sf-openings-calc'],
  // Windows and doors
  'wd-upvc-windows': ['wd-windows'],
  'wd-aluminium-windows': ['wd-windows'],
  'wd-ext-doors': ['wd-doors'],
  'wd-internal-doors': ['wd-doors'],
  // Drainage
  'drain-underground': ['drain-runs', 'drain-chambers-gullies'],
  'drain-rainwater': ['drain-soakaway'],
  // Electrics: the old room-by-room task sub-phases (the calculator prices the whole installation, rooms and consumer unit included)
  'elec-general': ['elec-install'],
  'elec-bed-1': ['elec-install'], 'elec-bed-2': ['elec-install'], 'elec-bed-3': ['elec-install'], 'elec-bed-4': ['elec-install'], 'elec-bed-5': ['elec-install'], 'elec-bed-6': ['elec-install'],
  'elec-ens-1': ['elec-install'], 'elec-ens-2': ['elec-install'], 'elec-ens-3': ['elec-install'], 'elec-ens-4': ['elec-install'], 'elec-ens-5': ['elec-install'], 'elec-ens-6': ['elec-install'],
  'elec-fam-bath': ['elec-install'], 'elec-bath-2': ['elec-install'], 'elec-cloakroom': ['elec-install'], 'elec-kitchen': ['elec-install'], 'elec-utility': ['elec-install'],
  'elec-living-rm': ['elec-install'], 'elec-dining-rm': ['elec-install'], 'elec-study': ['elec-install'], 'elec-playroom': ['elec-install'], 'elec-entrance': ['elec-install'],
  'elec-gf-hall': ['elec-install'], 'elec-ff-land': ['elec-install'], 'elec-sf-land': ['elec-install'], 'elec-garage': ['elec-install'], 'elec-boot-room': ['elec-install'],
  'elec-loft-room': ['elec-install'], 'elec-garden-rm': ['elec-install'],
  // Plumbing: the old room-by-room task sub-phases (Boiler & Heating System stays: system boilers, cylinders and heat pumps are not in a calculator yet)
  'plumb-kitchen': ['plumb-install'], 'plumb-utility': ['plumb-install'], 'plumb-fam-bath': ['plumb-install'], 'plumb-bath-2': ['plumb-install'],
  'plumb-ensuite-1': ['plumb-install'], 'plumb-ensuite-2': ['plumb-install'], 'plumb-cloakroom': ['plumb-install'],
  // Joinery
  'join-staircase': ['join-stairs-calc'],
  'join-fitted-furniture': ['join-furniture-calc'],
  'join-kitchen': ['join-kitchen-fit'],
  'join-skirting-arch': ['join-skirting-rooms'],
  // Flooring (Decoration's older task list of floor coverings: laminate, engineered wood, carpet, LVT, underlay, thresholds)
  'deco-floor-finishes': ['join-flooring-rooms'],
  // Tiling
  'tile-wall': ['tile-wall-rooms'],
  'tile-floor': ['tile-floor-rooms'],
  'tile-surface-prep': ['tile-prep-rooms'],
  // Floors
  'fs-ufh-screed': ['fs-screeded-floor'],
  // External walls (and the older External Wall Construction copies of them)
  'ew-solid-brick': ['ew-solid-brick-victorian'],
  'ew-timber-frame': ['ew-timber-frame-brick', 'ew-garden-room-timber'],
  'ewc-cav-partial': ['ew-cav-partial'], 'ewc-cav-full': ['ew-cav-full'], 'ewc-solid-brick': ['ew-solid-brick-victorian'],
  'ewc-timber-frame': ['ew-timber-frame-brick', 'ew-garden-room-timber'], 'ewc-blockwork-100': ['ew-blockwork-100'],
  // Demolition (Back Office ids are 'demo-' + the entry id)
  'demo-structural': ['demo-wall-removal-calc'],
  'demo-non-structural': ['demo-wall-removal-calc'],
  'demo-ceiling-strip': ['demo-strip-out-calc'],
  'demo-wall-finishes': ['demo-strip-out-calc'],
  'demo-floor-strip': ['demo-strip-out-calc'],
  'demo-kitchen-bathroom': ['demo-strip-out-calc'],
  'demo-external-demo': ['demo-outbuildings-calc', 'demo-external-works-calc'],
  'demo-waste': ['demo-waste-skips-calc'],
}

/** The ids of the company's sub-phases that a calculator the company has now prices: not offered for anything new. Worked out by built-in id, so a renamed sub-phase and two of the same name are told apart. */
export function replacedSubPhaseIds(subPhases: { id: string; canonical_id?: string | null; active?: boolean | null }[]): Set<string> {
  const have = new Set<string>()
  for (const s of subPhases) if (s.canonical_id && s.active !== false) have.add(s.canonical_id)
  const out = new Set<string>()
  for (const s of subPhases) if (s.canonical_id && OLD_TO_CALC[s.canonical_id]?.some(c => have.has(c))) out.add(s.id)
  return out
}

/** The same for rows shaped like the quote's Phases & Tasks lists */
export function withoutReplacedRows<T extends { subPhaseId: string; canonicalId?: string | null }>(rows: T[]): T[] {
  const gone = replacedSubPhaseIds(rows.map(r => ({ id: r.subPhaseId, canonical_id: r.canonicalId })))
  return rows.filter(r => !gone.has(r.subPhaseId))
}

/** Old sub-phases whose work is split between two calculators: a job type or template that had one gets both */
const SPLIT_WORK = new Set(['drain-underground', 'demo-external-demo'])

/** The rows a job type or a template asks for, with each old one swapped for its calculator (once, however many old rooms asked for it), in Phases & Tasks order. `all` is every sub-phase the company has. */
export function swapForCalculators<T extends { subPhaseId: string; canonicalId?: string | null }>(wanted: T[], all: T[]): T[] {
  const byCanon = new Map<string, T>()
  for (const r of all) if (r.canonicalId && !byCanon.has(r.canonicalId)) byCanon.set(r.canonicalId, r)
  const out = new Map<string, T>()
  for (const r of wanted) {
    const targets = r.canonicalId ? OLD_TO_CALC[r.canonicalId] ?? [] : []
    const found = targets.map(c => byCanon.get(c)).filter((x): x is T => !!x)
    const use = found.length === 0 ? [r] : SPLIT_WORK.has(r.canonicalId as string) ? found : [found[0]]
    for (const u of use) out.set(u.subPhaseId, u)
  }
  const order = new Map(all.map((r, i) => [r.subPhaseId, i] as const))
  return Array.from(out.values()).sort((a, b) => (order.get(a.subPhaseId) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.subPhaseId) ?? Number.MAX_SAFE_INTEGER))
}

export interface SubPhaseLite { name: string; canonical_id?: string | null; /** the main phase's name, to tell apart two sub-phases of one name ('Kitchen' is under Electrics and under Plumbing) */ parent?: string }
const withParent = (parent: string, name: string) => `${parent}\u0000${name}`

/** Which old sub-phases (by NAME, which is how the library and the AI's answer are keyed) to hide, and which calculator sub-phase (by name) replaces each.
 *  A name is hidden only when EVERY sub-phase of that name is an old one with a calculator the company has ('Kitchen' exists under both Electrics and Plumbing). */
export function oldPhasesToHide(subPhases: SubPhaseLite[]): Map<string, string> {
  const byCanon = new Map<string, SubPhaseLite>()
  for (const s of subPhases) if (s.canonical_id && !byCanon.has(s.canonical_id)) byCanon.set(s.canonical_id, s)
  const replacement = new Map<string, string>()   // old name -> calculator name
  const blocked = new Set<string>()
  for (const s of subPhases) {
    const targets = s.canonical_id ? OLD_TO_CALC[s.canonical_id] : undefined
    const calc = targets?.map(id => byCanon.get(id)).find(Boolean)
    if (calc) { if (!replacement.has(s.name)) replacement.set(s.name, calc.name) }
    else blocked.add(s.name)
  }
  for (const n of blocked) replacement.delete(n)
  // the same name under two main phases goes to each phase's own calculator
  for (const s of subPhases) {
    if (!s.parent || !replacement.has(s.name)) continue
    const calc = (s.canonical_id ? OLD_TO_CALC[s.canonical_id] : undefined)?.map(id => byCanon.get(id)).find(Boolean)
    if (calc) replacement.set(withParent(s.parent, s.name), calc.name)
  }
  return replacement
}

export interface AiPhaseLite { parentPhase?: string; phase: string; selectedTasks?: string[]; extraTasks?: unknown[]; [k: string]: unknown }

/** The AI's answer with any old sub-phase it named anyway swapped for its calculator line (no tasks, the calculator's own main phase); a calculator line it already gave is not repeated.
 *  Returns the phases and the swaps made (for a note). */
export function redirectOldPhases<T extends AiPhaseLite>(phases: T[], replacement: Map<string, string>, parentOf: Record<string, string>): { phases: T[]; swapped: { from: string; to: string }[] } {
  const swapped: { from: string; to: string }[] = []
  const have = new Set(phases.filter(p => !replacement.has(p.phase)).map(p => p.phase))
  const out: T[] = []
  for (const p of phases) {
    const to = (p.parentPhase ? replacement.get(withParent(p.parentPhase, p.phase)) : undefined) ?? replacement.get(p.phase)
    if (!to) { out.push(p); continue }
    swapped.push({ from: p.phase, to })
    if (have.has(to)) continue
    have.add(to)
    out.push({ ...p, phase: to, parentPhase: parentOf[to] ?? p.parentPhase, selectedTasks: [], extraTasks: [] })
  }
  return { phases: out, swapped }
}
