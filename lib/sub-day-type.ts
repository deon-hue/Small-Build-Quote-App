// A subcontractor's day in the portal's "Add my time" form: one job, or a split day (two jobs on the same day, for example the morning at one and the
// afternoon at another). Each job is paid for the time between its start and finish less its break, rounded up to the half hour (lib/sub-pay.ts), so
// the times are what is asked for. This works out what to send for each.

import { paidHours, type PayRates } from './sub-pay'

export type DayType = 'one' | 'split'

export interface DayRates { hourlyRate: number | null; dayRate: number | null; halfDayRate: number | null }

export interface TimesheetBody {
  jobId: string
  date: string
  units: number
  description: string
  startTime: string | null
  finishTime: string | null
  breakMins: number
  rateType: 'daily' | 'hourly' | 'half_day'
  rateAmount: number
}

export interface DayInput {
  dayType: DayType
  date: string
  rates: DayRates
  jobId: string
  description: string
  startTime: string
  finishTime: string
  breakMins: number
  /** a split day: the second job, with its own times and break */
  secondJobId: string
  secondDescription: string
  secondStartTime?: string
  secondFinishTime?: string
  secondBreakMins?: number
}

/** The rate a timesheet is sent with: the day rate, else the hourly rate, else the half-day rate */
export function sentRate(r: PayRates): { rateType: TimesheetBody['rateType']; rateAmount: number } {
  if (r.dayRate) return { rateType: 'daily', rateAmount: r.dayRate }
  if (r.hourlyRate) return { rateType: 'hourly', rateAmount: r.hourlyRate }
  if (r.halfDayRate) return { rateType: 'half_day', rateAmount: r.halfDayRate }
  return { rateType: 'daily', rateAmount: 0 }
}

const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0) }

function oneJob(i: DayInput, jobId: string, description: string, start: string, finish: string, brk: number, which: string): TimesheetBody {
  if (!start || !finish) throw new Error(`Please put in the start and finish times${which}. You are paid for the time you work.`)
  const hours = paidHours(start, finish, brk)
  if (hours === null) throw new Error(mins(finish) <= mins(start) ? `The finish time has to be after the start time${which}.` : `The break is as long as the time worked${which}. Check the times and the break.`)
  return { jobId, date: i.date, units: hours, description, startTime: start, finishTime: finish, breakMins: brk || 0, ...sentRate(i.rates) }
}

/** What to send to the office: one timesheet for one job, two for a split day. Throws a plain-English message when something is missing. */
export function buildDayBodies(i: DayInput): TimesheetBody[] {
  if (!i.date) throw new Error('Please fill in the date.')
  if (!i.jobId) throw new Error('Please select a project or job.')

  if (i.dayType !== 'split') return [oneJob(i, i.jobId, i.description, i.startTime, i.finishTime, i.breakMins, '')]

  if (!i.secondJobId) throw new Error('Please select the second job.')
  if (i.secondJobId === i.jobId) throw new Error('Pick two different jobs for a split day, or choose One job.')
  const first = oneJob(i, i.jobId, i.description, i.startTime, i.finishTime, i.breakMins, ' for the first job')
  const s2 = i.secondStartTime || '', f2 = i.secondFinishTime || ''
  const second = oneJob(i, i.secondJobId, i.secondDescription, s2, f2, i.secondBreakMins || 0, ' for the second job')
  if (mins(i.startTime) < mins(f2) && mins(s2) < mins(i.finishTime)) throw new Error('The two jobs overlap. Check the times: one should finish before the other starts.')
  return [first, second]
}
