// The works described phase by phase, for the contract: the same headings the client sees on the quote (main phase, room, sub-phase) with each sub-phase's own description, and NO prices or cost
// lines. It is printed as a schedule at the back of the contract (lib/contract-scope-page.ts), so the detail is not typed twice. Anything the estimator typed in a description appears as written.
// Headings are marked **like this** (the scope format), which the schedule prints in bold. Pure, so it can be tested.

import { clientPhaseRows } from './client-phase-groups'
import type { QuotePhase } from './types'

/** The contract's own records (names starting "_" are never PDF form fields): the schedule's wording, the quote wording it was last copied from, and the builder's choice to leave it off. */
export const PHASE_SCHEDULE = '_phaseSchedule'
export const PHASE_SCHEDULE_SNAPSHOT = '_quotePhaseScheduleSnapshot'
export const PHASE_SCHEDULE_OFF = '_phaseScheduleOff'

const clean = (s: string | undefined) => (s || '').replace(/\r\n?/g, '\n').replace(/\*\*/g, '').split('\n').map(l => l.trim()).filter(Boolean)
const flat = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim()

/** The text of the schedule, or '' when no sub-phase has a description to print. */
export function phaseSchedule(phases: QuotePhase[]): string {
  const blocks: string[] = []
  let described = false
  for (const row of clientPhaseRows(phases)) {
    const p = row.phase
    const lines: string[] = []
    if (row.mainHeading) lines.push(`**${row.mainHeading.number}. ${row.mainHeading.name}**`)
    if (row.roomHeading) lines.push(`**${row.roomHeading}**`)
    const name = (p.phase || '').trim()
    lines.push(`**${row.number} ${name}**`)
    const short = clean(p.taskName).filter(l => flat(l) !== flat(name))
    const detail = clean(p.scopeDetail)
    // the short line is left out when the full description already says it
    const all = flat(detail.join(' '))
    const body = [...short.filter(l => !all.includes(flat(l))), ...detail]
    if (body.length) described = true
    blocks.push([...lines, ...body].join('\n'))
  }
  return described ? blocks.join('\n\n') : ''
}
