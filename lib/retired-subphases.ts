// Sub-phases that are no longer offered anywhere (the pick lists and the AI quote), because newer ones price the same work. They are NOT deleted: a quote or take-off already priced with one still opens its
// calculator. 'wd-schedule' is the older combined Windows and Doors schedule, replaced by the Windows (by opening) and Doors (by opening) calculators.
export const RETIRED_SUBPHASE_IDS: ReadonlySet<string> = new Set(['wd-schedule'])
export const isRetiredSubPhase = (canonicalId?: string | null): boolean => !!canonicalId && RETIRED_SUBPHASE_IDS.has(canonicalId)
