// The words for the two Site Setup calculators (Scaffolding, and Site Setup by job): a short quote line and the full "What's included" text, from the priced lines themselves, so they promise only what is priced.
// A line unticked in the breakdown leaves the words and is listed as not included; where we still do the work (`fitted`), only its supply is left out. Pure, no imports.

export interface SaidLine { id: string; says: string; fitted?: boolean; /** said only when left out (the closing sentence covers it when it is priced) */ quiet?: boolean }
export interface SaidInput {
  /** "Scaffolding" or "Site setup" */
  what: string
  lines: SaidLine[]
  /** things we do that have no cost line of their own */
  extras: string[]
  /** things that are labour only: claimed only when labour is priced */
  labourExtras?: string[]
  /** unticked lines */
  off: ReadonlySet<string>
  /** true when there is labour priced */
  labourPriced: boolean
  /** closing sentence of the full text */
  tail: string
  /** on the end of the short line, such as "hired for up to 9 weeks" */
  period?: string
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const unique = (a: string[]) => a.filter((x, i) => a.indexOf(x) === i)

export function saidWords(i: SaidInput): { short: string; full: string } {
  const on = i.lines.filter(l => !i.off.has(l.id))
  const fitOnly = i.lines.filter(l => i.off.has(l.id) && l.fitted && i.labourPriced)
  const gone = unique(i.lines.filter(l => i.off.has(l.id) && !fitOnly.includes(l)).map(l => l.says))
  const included = unique([...on.filter(l => !l.quiet).map(l => l.says), ...fitOnly.map(l => `fitting of ${l.says} (supply not included)`), ...i.extras, ...(i.labourPriced ? i.labourExtras ?? [] : [])]).filter(x => !gone.includes(x))
  const not = gone.length ? `Not included: ${list(gone)}.` : ''
  if (included.length === 0) return { short: not ? `${i.what}: see what is not included.` : `${i.what}.`, full: not || `${i.what}.` }
  // the short line leaves out the deliveries: they go without saying
  const main = included.filter(x => !x.startsWith('delivery and collection'))
  const short = `${i.what}: ${list(main.length > 4 ? [...main.slice(0, 4), 'more (see what is included)'] : main)}${i.period ? `, ${i.period}` : ''}.`
  const full = [`${i.what} for the works, including:`, ...included.map(x => `- ${x}`), i.tail, not].filter(Boolean).join('\n')
  return { short, full }
}
