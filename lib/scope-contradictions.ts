// A scope of works that says something is NOT included and also describes that same work (Deon, 2026-12-03).
// Pure and tested (__tests__/scope-contradictions.test.ts). It only WARNS: nothing is changed or removed.
//
// Exclusions are found in the places a scope writes them: a line starting "Not included:" / "Exclusions:" / "Excluded:" / "Excluding:",
// bullets straight under such a line, and everything under an "Exclusions" / "Not included" heading up to the next heading.
// Every other line is the works. An excluded item is matched to a line of the works by its key words (all of them for a short item).
// Three things are NOT a contradiction (Deon, 2026-12-07): excluding the SUPPLY of something that is only fitted or prepared for; stripping out the old
// one of a thing that is excluded; and getting ready for work that is excluded ("prior to tiling").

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

// "supply of tiles, sanitaryware and appliances": the words "supply of" belong to the whole list, up to something that is work or a service rather than a thing
const SUPPLY_OF = /^(?:the )?(?:supply|purchase)(?: only)? of /i
const NOT_A_THING = /(?:ing|tion|ment)$|^(?:scaffold|skips?|fees?|charges?|permits?|vat|removal|disposal)$/i
// the client buys it: said of a whole exclusion list, or of a line of the works
const CLIENT_SUPPLIES = /\b(?:client|customer)(?:'s|’s)?(?: own)?[- ](?:to )?suppl\w*|\bsuppl\w+ by (?:the )?(?:client|customer|owner|others)/i
// taking the old one away, as against providing a new one
const REMOVAL = /\b(?:strip(?:ping|ped)?[- ]?(?:out|off)|remov(?:e|al|ing|ed)|(?:take|taking|rip|ripping|clear|clearing)[- ](?:out|down|away)|hack(?:ing)? off|demoli\w+|dispos\w+)\b/i
const PROVIDES = /\b(?:supply|supplied|install\w*|provid\w*|refit\w*|replac\w*|new)\b|\b(?:and|then) fit\b|^fit\b/i
// an exclusion of one of these IS about taking things away, so strip-out lines count against it
const ABOUT_REMOVAL = /\b(?:skips?|waste|rubble|clearance)\b/i
const GETTING_READY = /\b(?:prior to|ready for|in preparation for|to receive|before)\b[^.;,]*/gi

interface Excluded { item: string; supplyOnly: boolean }

function stem(w: string): string {
  let s = w.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^(remov|dispos)al$/, '$1')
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

function splitItems(s: string): Excluded[] {
  const out: Excluded[] = []
  for (const group of s.replace(/\bsupply and delivery of\b/gi, 'supply of').split(/;|\.\s/)) {
    const clients = CLIENT_SUPPLIES.test(group)
    let supplyOf = false
    for (const raw of group.replace(/\([^)]*\)/g, ' ').split(/,|\band\b|\bor\b|\//i)) {
      const item = raw.trim().replace(/[.\s]+$/, '').replace(/^[\s\-–—•]+/, '')
      if (!item) continue
      const lead = SUPPLY_OF.test(item)
      if (lead) supplyOf = true
      else if (supplyOf && NOT_A_THING.test(item.split(/\s+/).pop() ?? '')) supplyOf = false
      const supplyOnly = supplyOf || clients || /\bsupply(?: only)?$/i.test(item)
      out.push({ item: supplyOf && !lead ? `supply of ${item}` : item, supplyOnly })
    }
  }
  return out
}

/** The part of a line of the works that says WE supply something: from "supply" on, or the whole sentence for "... supplied". */
function whatWeSupply(line: string): string {
  if (CLIENT_SUPPLIES.test(line)) return ''
  return line.split(/[.;]/).map(c => {
    const m = /\bsuppl(?:y|ies|ied|ying)\b/i.exec(c)
    return !m ? '' : m[0].toLowerCase() === 'supplied' ? c : c.slice(m.index)
  }).join(' ')
}

/** The excluded items and the set of line numbers that belong to the exclusions. */
export function findExclusions(text: string): { items: string[]; excludedLines: Set<number>; excluded: Excluded[] } {
  const blocks = parseScope(text)
  const excluded: Excluded[] = []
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
      if (rest) { excluded.push(...splitItems(rest)); section = false; after = true }
      else { section = true; after = false }
      return
    }
    if (isHeading) { section = false; after = false; return }
    if (section || (after && b.kind === 'bullet')) { excludedLines.add(i); excluded.push(...splitItems(plain)) }
  })
  return { items: excluded.map(x => x.item), excludedLines, excluded }
}

/** Items the scope excludes that a line of its works also describes. At most `max` are returned, one per item. */
export function scopeContradictions(text: string, max = 5): ScopeContradiction[] {
  if (!(text || '').trim()) return []
  const { excluded, excludedLines } = findExclusions(text)
  if (!excluded.length) return []
  const blocks = parseScope(text)
  const wordsOf = (x: string) => new Set(x.split(/[^A-Za-z0-9]+/).map(stem))
  const works: { plain: string; words: Set<string>; supplies: Set<string>; removalOnly: boolean; heading: boolean }[] = []
  blocks.forEach((b, i) => {
    if (b.kind === 'blank' || excludedLines.has(i)) return
    const plain = b.segs.map(s => s.text).join('').trim()
    if (!plain || NEGATING.test(plain)) return
    const doing = plain.replace(GETTING_READY, ' ')
    works.push({ plain, words: wordsOf(doing), supplies: wordsOf(whatWeSupply(doing)), removalOnly: REMOVAL.test(plain) && !PROVIDES.test(plain), heading: b.kind === 'line' && b.segs.every(x => x.bold) })
  })
  const out: ScopeContradiction[] = []
  const seen = new Set<string>()
  for (const { item, supplyOnly } of excluded) {
    const kw = keyWords(item)
    if (!kw.length) continue
    const key = kw.slice().sort().join(' ')
    if (seen.has(key)) continue
    const aboutRemoval = REMOVAL.test(item) || ABOUT_REMOVAL.test(item)
    const need = kw.length <= 3 ? kw.length : Math.ceil(kw.length * 0.75)
    const matches = (w: (typeof works)[number]) => (aboutRemoval || !w.removalOnly) && kw.filter(k => (supplyOnly ? w.supplies : w.words).has(k)).length >= need
    const hit = works.find(w => !w.heading && matches(w)) ?? works.find(matches)   // a sentence of the works shows better than a bare heading
    if (!hit) continue
    seen.add(key)
    out.push({ item, line: hit.plain.length > 140 ? hit.plain.slice(0, 137) + '…' : hit.plain })
    if (out.length >= max) break
  }
  return out
}
