// A scope of works that says something is NOT included and also describes that same work (Deon, 2026-12-03).
// Pure and tested (__tests__/scope-contradictions.test.ts). It only WARNS: nothing is changed or removed.
//
// Exclusions are found in the places a scope writes them: a line starting "Not included:" / "Exclusions:" / "Excluded:" / "Excluding:",
// bullets straight under such a line, and everything under an "Exclusions" / "Not included" heading up to the next heading.
// Every other line is the works. An excluded item is matched to a line of the works by its key words (all of them for a short item).

import { parseScope } from './scope-format'

export interface ScopeContradiction {
  /** the excluded item, as written in the exclusions */
  item: string
  /** the line of the works that describes it (shortened) */
  line: string
}

const LABEL = /^(?:not included|not included in (?:this|the) (?:price|quote|scope)|exclusions?|excluded|excludes|excluding|not covered|not part of (?:this|the) (?:price|quote|scope|contract))(?:\s+include)?\s*(?:[:\-–—]\s*(.*))?$/i

// words that say a line is itself an exclusion (so it is not "the works")
const NEGATING = /\b(?:not included|excluded|excluding|exclusion|exclusions|by others|by the client|by client|client to arrange|client to provide|client to supply|nothing for)\b/i

const STOP = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'to', 'for', 'in', 'on', 'at', 'with', 'by', 'any', 'all', 'some', 'our', 'this', 'that', 'is', 'are', 'be', 'as',
  'work', 'works', 'cost', 'costs', 'charge', 'charges', 'fee', 'fees', 'new', 'existing', 'supply', 'fit', 'fitting', 'fitted', 'install', 'installation', 'including',
  'other', 'further', 'additional', 'extra', 'necessary', 'required', 'needed', 'etc', 'item', 'items', 'job', 'house', 'property', 'area',
])

function stem(w: string): string {
  let s = w.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (s.length > 5 && s.endsWith('ing')) s = s.slice(0, -3)
  else if (s.length > 4 && s.endsWith('es')) s = s.slice(0, -2)
  else if (s.length > 5 && s.endsWith('ed')) s = s.slice(0, -2)
  else if (s.length > 3 && s.endsWith('s')) s = s.slice(0, -1)
  if (s.length > 4 && s.endsWith('e')) s = s.slice(0, -1)   // rewire / rewiring, tile / tiling
  return s
}

/** The words that identify an item: no brackets, no filler, simple stems. Empty when nothing useful is left. */
export function keyWords(item: string): string[] {
  const t = item.replace(/\([^)]*\)/g, ' ').split(/[^A-Za-z0-9]+/).map(stem).filter(w => w.length >= 3 && !STOP.has(w))
  return Array.from(new Set(t))
}

function splitItems(s: string): string[] {
  return s.replace(/\([^)]*\)/g, ' ').split(/[;,]|\band\b|\bor\b|\//i).map(x => x.trim().replace(/[.\s]+$/, '')).filter(Boolean)
}

/** The excluded items and the set of line numbers that belong to the exclusions. */
export function findExclusions(text: string): { items: string[]; excludedLines: Set<number> } {
  const blocks = parseScope(text)
  const items: string[] = []
  const excludedLines = new Set<number>()
  let section = false     // under an Exclusions heading: every line is an exclusion until the next heading
  let after = false       // straight after an inline "Not included: ..." line: bullets under it continue the list
  blocks.forEach((b, i) => {
    if (b.kind === 'blank') { after = false; return }
    const plain = b.segs.map(s => s.text).join('').trim()
    const isHeading = b.kind === 'line' && b.segs.length > 0 && b.segs.every(s => s.bold)
    const m = b.kind === 'line' ? LABEL.exec(plain.replace(/^[*_\s]+|[*_\s]+$/g, '')) : null
    if (m) {
      excludedLines.add(i)
      const rest = (m[1] ?? '').trim()
      if (rest) { items.push(...splitItems(rest)); section = false; after = true }
      else { section = true; after = false }
      return
    }
    if (isHeading) { section = false; after = false; return }
    if (section || (after && b.kind === 'bullet')) { excludedLines.add(i); items.push(...splitItems(plain)) }
  })
  return { items, excludedLines }
}

/** Items the scope excludes that a line of its works also describes. At most `max` are returned, one per item. */
export function scopeContradictions(text: string, max = 5): ScopeContradiction[] {
  if (!(text || '').trim()) return []
  const { items, excludedLines } = findExclusions(text)
  if (!items.length) return []
  const blocks = parseScope(text)
  const works: { plain: string; words: Set<string>; heading: boolean }[] = []
  blocks.forEach((b, i) => {
    if (b.kind === 'blank' || excludedLines.has(i)) return
    const plain = b.segs.map(s => s.text).join('').trim()
    if (!plain || NEGATING.test(plain)) return
    works.push({ plain, words: new Set(plain.split(/[^A-Za-z0-9]+/).map(stem)), heading: b.kind === 'line' && b.segs.every(x => x.bold) })
  })
  const out: ScopeContradiction[] = []
  const seen = new Set<string>()
  for (const item of items) {
    const kw = keyWords(item)
    if (!kw.length) continue
    const key = kw.slice().sort().join(' ')
    if (seen.has(key)) continue
    const need = kw.length <= 3 ? kw.length : Math.ceil(kw.length * 0.75)
    const matches = (w: { words: Set<string> }) => kw.filter(k => w.words.has(k)).length >= need
    const hit = works.find(w => !w.heading && matches(w)) ?? works.find(matches)   // a sentence of the works shows better than a bare heading
    if (!hit) continue
    seen.add(key)
    out.push({ item: item.replace(/^[\s\-–—•]+/, ''), line: hit.plain.length > 140 ? hit.plain.slice(0, 137) + '…' : hit.plain })
    if (out.length >= max) break
  }
  return out
}
