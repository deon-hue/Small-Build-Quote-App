// What is still to bill on a job. A new invoice loaded from a job offers each phase of its quote less what earlier invoices have already billed for it: a phase billed at 40% comes back with the other 60%, one billed
// in full does not come back. Matched by the line's description, as the invoice holds no link to the phase. All money here is ex VAT, as invoice lines are. Pure, no imports: __tests__/invoice-remaining.test.ts.

export interface PhaseToBill {
  /** what the new line is called */
  desc: string
  /** every wording an earlier invoice may have used for this phase */
  names: string[]
  /** the phase's selling price as the quote is now */
  sell: number
  /** the customer discount the payment plan gives on this phase */
  discount: number
}
export interface RemainingLine { desc: string; unitPrice: number; total: number; /** set only when part of the phase was billed before: the part now offered */ percentage?: number }
export interface EarlierLine { desc: string; total: number }

export const DISCOUNT_LINE = 'Customer discount'
const money = (n: number) => Math.round(n * 100) / 100
/** less than this left is rounding, not something to bill */
const PENNIES = 0.05

export function remainingToBill(phases: PhaseToBill[], earlier: EarlierLine[]): { lines: RemainingLine[]; discount: number } {
  // what has been billed under each description, used up as phases claim it (two phases of one name share it in order)
  const billed = new Map<string, number>()
  for (const l of earlier) if (l.desc !== DISCOUNT_LINE) billed.set(l.desc, (billed.get(l.desc) ?? 0) + (l.total || 0))

  const lines: RemainingLine[] = []
  let discountDue = 0
  for (const p of phases) {
    const sell = money(p.sell)
    let had = 0
    for (const name of new Set(p.names)) {
      const take = Math.min(billed.get(name) ?? 0, sell - had)
      if (take > 0) { billed.set(name, (billed.get(name) ?? 0) - take); had += take }
    }
    const left = money(sell - had)
    if (had > 0 && left < PENNIES) continue
    lines.push(had > 0
      ? { desc: p.desc, unitPrice: sell, total: left, percentage: money((left / sell) * 100) }
      : { desc: p.desc, unitPrice: sell, total: sell })
    discountDue += sell > 0 ? p.discount * (left / sell) : 0
  }
  // never give a discount twice: only what earlier invoices have not already taken off
  const given = -earlier.filter(l => l.desc === DISCOUNT_LINE).reduce((s, l) => s + (l.total || 0), 0)
  const whole = phases.reduce((s, p) => s + p.discount, 0)
  return { lines, discount: money(Math.max(0, Math.min(discountDue, whole - given))) }
}
