// A subcontractor is paid for the time worked. Run with: npx tsx __tests__/sub-pay.test.ts
import { paidHours, payForHours, payForEntry, contractPay, portalMoney, portalHours, weekEarnings, hourlyFigure, timesWords, type PortalEntry } from '../lib/sub-pay'
import { buildDayBodies, sentRate, type DayInput } from '../lib/sub-day-type'

let passed = 0, failed = 0
const check = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++
  else { failed++; console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want)) }
}
const throws = (name: string, fn: () => unknown, words: string) => {
  try { fn(); failed++; console.log('FAIL', name, '(no error)') }
  catch (e) { check(name, (e as Error).message.includes(words), true) }
}

const day200 = { dayRate: 200, hourlyRate: null, halfDayRate: null }

// ── hours: finish less start less break, rounded up to the half hour ──
check('8:40 to 3:30, 30 min break is 6h20, paid 6.5', paidHours('08:40', '15:30', 30), 6.5)
check('the same with no break is 6h50, paid 7', paidHours('08:40', '15:30', 0), 7)
check('exactly 6 hours is 6', paidHours('08:00', '14:30', 30), 6)
check('one minute over rounds up', paidHours('08:00', '14:31', 30), 6.5)
check('database times with seconds', paidHours('08:40:00', '15:30:00', 30), 6.5)
check('a few minutes is half an hour', paidHours('08:00', '08:05', 0), 0.5)
check('finish before start', paidHours('15:00', '08:00', 0), null)
check('break longer than the time', paidHours('08:00', '08:20', 30), null)
check('no times', paidHours('', '15:00', 0), null)

// ── money ──
check('£200 a day is £25 an hour', hourlyFigure(day200), 25)
check('6 hours of a £200 day', payForHours(6, day200), { hours: 6, rateType: 'hourly', rateAmount: 25, amount: 150 })
check('6.5 hours', payForHours(6.5, day200)!.amount, 162.5)
check('a full day is the day rate', payForHours(8, day200), { hours: 8, rateType: 'day', rateAmount: 200, amount: 200 })
check('longer than a day is paid', payForHours(9, day200)!.amount, 225)
check('an odd day rate: a full day is still exact', payForHours(8, { dayRate: 175 })!.amount, 175)
check('an odd day rate: hours times the shown figure', payForHours(6, { dayRate: 175 }), { hours: 6, rateType: 'hourly', rateAmount: 21.88, amount: 131.28 })
check('hourly rate', payForHours(6.5, { hourlyRate: 22 }), { hours: 6.5, rateType: 'hourly', rateAmount: 22, amount: 143 })
check('hourly rate, 8 hours stays hourly', payForHours(8, { hourlyRate: 22 })!.rateType, 'hourly')
check('day rate comes before hourly when both are saved', payForHours(6, { dayRate: 200, hourlyRate: 30 })!.amount, 150)
check('only a half-day rate counts as half a day', payForHours(4, { halfDayRate: 110 })!.amount, 110)
check('no rate, no money', payForHours(6, {}), null)

// ── a timesheet as sent ──
const sheet = { start_time: '08:40:00', finish_time: '15:30:00', break_mins: 30, units: 6.5, rate_type: 'daily', rate_amount: 200 }
check('paid for the time, not the day', payForEntry(sheet, day200)!.amount, 162.5)
check('an older timesheet that said a full day is paid from its times too', payForEntry({ ...sheet, units: 8 }, day200)!.amount, 162.5)
check('typing more hours does not beat the times', payForEntry({ ...sheet, units: 12 }, day200)!.hours, 6.5)
check('the saved rate wins over the one sent', payForEntry({ ...sheet, rate_amount: 900 }, day200)!.amount, 162.5)
check('no saved rate: the one sent', payForEntry(sheet, {})!.amount, 162.5)
check('no times: the hours typed', payForEntry({ units: 6, rate_type: 'daily', rate_amount: 200 }, day200)!.amount, 150)
check('older half day with no times stays a half day', payForEntry({ units: 1, rate_type: 'half_day', rate_amount: 110 }, { dayRate: 200, halfDayRate: 110 }), { hours: 4, rateType: 'half_day', rateAmount: 110, amount: 110 })
check('older half day with times is paid from them', payForEntry({ units: 1, rate_type: 'half_day', rate_amount: 100, start_time: '08:00', finish_time: '11:00', break_mins: 0 }, day200)!.amount, 75)

// ── older rate contracts ──
check('hourly contract', contractPay(sheet, { rate_type: 'hourly', rate_amount: 20 }), { hours: 6.5, units: 6.5, amount: 130 })
check('daily contract is days, not hours times the day rate', contractPay(sheet, { rate_type: 'daily', rate_amount: 200 }), { hours: 6.5, units: 0.81, amount: 162 })
check('fixed price has no time money', contractPay(sheet, { rate_type: null, rate_amount: null }), null)

// ── the portal ──
const pend: PortalEntry = { ...sheet, source: 'portal', status: 'submitted' }
const approved: PortalEntry = { source: 'admin', status: 'approved', amount: 150, units: 6, rate_type: 'hourly' }
const paid: PortalEntry = { source: 'admin', status: 'paid', amount: 200, units: 1, rate_type: 'day' }
const rejected: PortalEntry = { ...pend, status: 'rejected' }
check('waiting money', portalMoney(pend, day200), { amount: 162.5, waiting: true })
check('approved money', portalMoney(approved, day200), { amount: 150, waiting: false })
check('rejected shows none', portalMoney(rejected, day200), null)
check('a day logged by the office counts as 8 hours', portalHours(paid), 8)
check('the week', weekEarnings([pend, approved, paid, rejected], day200), { total: 512.5, waiting: 162.5, hours: 20.5, hasMoney: true })

// ── the form ──
const form: DayInput = { dayType: 'one', date: '2026-12-01', rates: day200, jobId: 'a', description: 'Blockwork', startTime: '08:40', finishTime: '15:30', breakMins: 30, secondJobId: '', secondDescription: '' }
check('one job is sent with its paid hours', buildDayBodies(form).map(b => [b.units, b.rateType, b.rateAmount, b.breakMins]), [[6.5, 'daily', 200, 30]])
throws('times are needed', () => buildDayBodies({ ...form, finishTime: '' }), 'start and finish times')
throws('finish after start', () => buildDayBodies({ ...form, finishTime: '07:00' }), 'after the start')
const split: DayInput = { ...form, dayType: 'split', finishTime: '12:00', breakMins: 0, secondJobId: 'b', secondStartTime: '12:30', secondFinishTime: '15:30' }
check('a split day is two, each by its own times', buildDayBodies(split).map(b => [b.jobId, b.units]), [['a', 3.5], ['b', 3]])
throws('overlap', () => buildDayBodies({ ...split, secondStartTime: '11:00' }), 'overlap')
throws('second times needed', () => buildDayBodies({ ...split, secondStartTime: '' }), 'second job')
check('hourly person', sentRate({ hourlyRate: 22 }), { rateType: 'hourly', rateAmount: 22 })

// ── the times shown to the builder ──
check('start, finish and lunch', timesWords('07:30:00', '16:00:00', 30), '07:30 to 16:00, 30 min lunch')
check('no lunch taken', timesWords('08:00', '12:00', 0), '08:00 to 12:00, no lunch break')
check('lunch not known', timesWords('08:00', '12:00', null), '08:00 to 12:00')
check('no times, no words', timesWords(null, null, 30), '')

console.log(`${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
