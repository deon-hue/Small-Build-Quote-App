// What is still to bill on a job: a part-billed phase comes back with the rest
import { remainingToBill, type PhaseToBill } from '../lib/invoice-remaining'

let failed = 0
function check(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) !== JSON.stringify(want)) { failed++; console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`) }
}
const ph = (desc: string, sell: number, discount = 0, names = [desc]): PhaseToBill => ({ desc, sell, discount, names })
const job = [ph('Foundations', 5000), ph('Walls', 8000), ph('Roof', 3000)]

check('nothing billed: every phase in full, no percentage', remainingToBill(job, []).lines, [
  { desc: 'Foundations', unitPrice: 5000, total: 5000 }, { desc: 'Walls', unitPrice: 8000, total: 8000 }, { desc: 'Roof', unitPrice: 3000, total: 3000 },
])
check('40% billed comes back as 60%; a full one does not come back', remainingToBill(job, [{ desc: 'Foundations', total: 2000 }, { desc: 'Walls', total: 8000 }]).lines, [
  { desc: 'Foundations', unitPrice: 5000, total: 3000, percentage: 60 }, { desc: 'Roof', unitPrice: 3000, total: 3000 },
])
check('two earlier part bills add up', remainingToBill([job[0]], [{ desc: 'Foundations', total: 2000 }, { desc: 'Foundations', total: 1750 }]).lines, [{ desc: 'Foundations', unitPrice: 5000, total: 1250, percentage: 25 }])
check('all billed in parts: gone', remainingToBill([job[0]], [{ desc: 'Foundations', total: 2000 }, { desc: 'Foundations', total: 3000 }]).lines, [])
check('a penny of rounding is not billed', remainingToBill([job[0]], [{ desc: 'Foundations', total: 4999.98 }]).lines, [])
check('an awkward third leaves exactly the rest', remainingToBill([ph('A', 1000)], [{ desc: 'A', total: 333.33 }]).lines, [{ desc: 'A', unitPrice: 1000, total: 666.67, percentage: 66.67 }])
check('the price went up since: the difference is offered', remainingToBill([ph('A', 1200)], [{ desc: 'A', total: 1000 }]).lines, [{ desc: 'A', unitPrice: 1200, total: 200, percentage: 16.67 }])
check('the price went down below what was billed: nothing', remainingToBill([ph('A', 800)], [{ desc: 'A', total: 1000 }]).lines, [])
check('two phases of one name: one bill pays the first only', remainingToBill([ph('Tiling', 1000), ph('Tiling', 1000)], [{ desc: 'Tiling', total: 1000 }]).lines, [{ desc: 'Tiling', unitPrice: 1000, total: 1000 }])
check('two phases of one name, one and a half billed', remainingToBill([ph('Tiling', 1000), ph('Tiling', 1000)], [{ desc: 'Tiling', total: 1500 }]).lines, [{ desc: 'Tiling', unitPrice: 1000, total: 500, percentage: 50 }])
check('an older wording of the name still counts', remainingToBill([ph('Strip-Out', 900, 0, ['Strip-Out (calculator)', 'Strip-Out'])], [{ desc: 'Strip-Out (calculator)', total: 450 }]).lines, [{ desc: 'Strip-Out', unitPrice: 900, total: 450, percentage: 50 }])
check('a line billed for something else is ignored', remainingToBill([job[2]], [{ desc: 'Deposit', total: 3000 }]).lines.length, 1)

// ── the payment plan's customer discount ──
const disc = [ph('A', 1000, 100), ph('B', 1000, 50)]
check('nothing billed: the whole discount', remainingToBill(disc, []).discount, 150)
check('already given in full with the first part bill: not again', remainingToBill(disc, [{ desc: 'A', total: 400 }, { desc: 'Customer discount', total: -150 }]).discount, 0)
check('none given yet: only on the part still to bill', remainingToBill(disc, [{ desc: 'A', total: 400 }]).discount, 110)
check('given on B with its bill: A still gets its own', remainingToBill(disc, [{ desc: 'B', total: 1000 }, { desc: 'Customer discount', total: -50 }]).discount, 100)

console.log(failed ? `${failed} FAILED` : 'all passed')
if (failed) process.exit(1)
