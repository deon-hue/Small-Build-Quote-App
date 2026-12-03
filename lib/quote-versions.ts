// Which quotes are versions of one another, which is the latest, and which have been replaced. Used by the client portal, the builder's preview of it, and when a new
// version is made. Versions are linked by parent_quote_id AND by their ref (QT-1234, QT-1234-v2): versions made before December 2026 from another version point at
// that version instead of the first one, so the ref is what still holds those together. Pure.

export interface VersionedQuote { id: string; ref?: string | null; parentQuoteId?: string | null; versionNumber?: number | null; status?: string | null; savedDate?: string | null }
export interface VersionInfo { version: number; inSeries: boolean; current: boolean; superseded: boolean }

const SUFFIX = /(-v\d+)+$/i
export const baseRef = (ref: string | null | undefined) => (ref || '').replace(SUFFIX, '')

/** dd/mm/yyyy (how a quote's date is saved) as a number that sorts */
const dateKey = (d: string | null | undefined) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((d || '').trim())
  return m ? Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]) : 0
}
const rank = (q: VersionedQuote) => (q.versionNumber || 1) * 1e8 + dateKey(q.savedDate)

/**
 * For the quotes a client can SEE: each one's version, and whether a later one has replaced it. A version that has not been sent is not among them, so it replaces
 * nothing. An approved quote stays approved (it is what was agreed) even when a later version has been sent.
 */
export function versionInfo(quotes: VersionedQuote[]): Map<string, VersionInfo> {
  const up = new Map<string, string>()
  const find = (k: string): string => { const p = up.get(k); if (!p || p === k) return k; const r = find(p); up.set(k, r); return r }
  const join = (a: string, b: string) => { const x = find(a), y = find(b); if (x !== y) up.set(x, y) }

  const versionedRefs = new Set(quotes.filter(q => SUFFIX.test(q.ref || '')).map(q => baseRef(q.ref)))
  for (const q of quotes) {
    if (q.parentQuoteId) join(q.id, q.parentQuoteId)
    // two unrelated quotes can share a plain ref (they are random), so a ref only links where one of them is plainly a version
    if (versionedRefs.has(baseRef(q.ref))) join(q.id, 'ref:' + baseRef(q.ref))
  }

  const groups = new Map<string, VersionedQuote[]>()
  for (const q of quotes) groups.set(find(q.id), [...(groups.get(find(q.id)) ?? []), q])

  const out = new Map<string, VersionInfo>()
  for (const group of groups.values()) {
    const latest = Math.max(...group.map(rank))
    for (const q of group) {
      const inSeries = group.length > 1
      const newest = rank(q) === latest
      out.set(q.id, {
        version: q.versionNumber || 1, inSeries, current: inSeries && newest,
        superseded: !newest && !['accepted', 'approved'].includes(q.status || ''),
      })
    }
  }
  return out
}

/** The ref and number for the next version: one more than the highest anywhere in the series, always off the first quote's ref (never QT-1234-v2-v3) */
export function nextVersion(sourceRef: string, series: { version_number?: number | null; ref?: string | null }[]) {
  const base = baseRef(sourceRef)
  const used = series.flatMap(s => [s.version_number || 1, Number(/-v(\d+)$/i.exec(s.ref || '')?.[1] ?? 0)])
  const number = Math.max(1, ...used) + 1
  return { number, ref: `${base}-v${number}` }
}
