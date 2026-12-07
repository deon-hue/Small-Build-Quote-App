// A queried timesheet: the office asks, the subcontractor answers and can correct the times, and the SAME timesheet goes back for approval. Pure rules, tested.

import { paidHours, timesWords } from './sub-pay'

export interface QueryMessage {
  from: 'office' | 'sub'
  text: string
  at: string
  /** what the subcontractor changed when they sent it back, in words */
  change?: string
}

export const MESSAGE_MAX = 1000

export function cleanThread(raw: unknown): QueryMessage[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap(m => {
    const x = (m ?? {}) as Record<string, unknown>
    if ((x.from !== 'office' && x.from !== 'sub') || typeof x.text !== 'string') return []
    return [{ from: x.from, text: x.text, at: String(x.at ?? ''), ...(typeof x.change === 'string' && x.change ? { change: x.change } : {}) } as QueryMessage]
  })
}

export interface QueriedTimes { start_time: string | null; finish_time: string | null; break_mins: number | null }

export interface ReplyInput { message?: unknown; startTime?: unknown; finishTime?: unknown; breakMins?: unknown }

export interface ReplyResult {
  message: QueryMessage
  /** what changes on the timesheet; nothing when the times were left as they were */
  times: { start_time: string; finish_time: string; break_mins: number; units: number } | null
}

const hhmm = (t: unknown) => (typeof t === 'string' && /^([01]?\d|2[0-3]):[0-5]\d/.test(t) ? t.slice(0, 5).padStart(5, '0') : '')

/** What the subcontractor sent back. Throws a plain-English message when there is nothing to send or the times do not work. */
export function checkReply(input: ReplyInput, was: QueriedTimes, now: Date = new Date()): ReplyResult {
  const text = typeof input.message === 'string' ? input.message.trim().slice(0, MESSAGE_MAX) : ''
  const start = hhmm(input.startTime), finish = hhmm(input.finishTime)
  const brk = Math.max(0, Math.round(Number(input.breakMins) || 0))
  const before = { start: hhmm(was.start_time), finish: hhmm(was.finish_time), brk: Number(was.break_mins) || 0 }
  let times: ReplyResult['times'] = null
  let change = ''
  if ((start || finish) && (start !== before.start || finish !== before.finish || brk !== before.brk)) {
    if (!start || !finish) throw new Error('Put in both the start and the finish time.')
    const hours = paidHours(start, finish, brk)
    if (hours === null) throw new Error('Check the times: the finish has to be after the start, and longer than the break.')
    times = { start_time: start, finish_time: finish, break_mins: brk, units: hours }
    const old = timesWords(before.start, before.finish, before.brk)
    change = `Times changed${old ? ` from ${old}` : ''} to ${timesWords(start, finish, brk)}`
  }
  if (!text && !times) throw new Error('Type a reply, or change the times.')
  return { message: { from: 'sub', text, at: now.toISOString(), ...(change ? { change } : {}) }, times }
}

export function officeMessage(raw: unknown, now: Date = new Date()): QueryMessage {
  const text = typeof raw === 'string' ? raw.trim().slice(0, MESSAGE_MAX) : ''
  if (!text) throw new Error('Type your message to them first.')
  return { from: 'office', text, at: now.toISOString() }
}

/** Where a timesheet's conversation stands, for the office's list */
export function queryState(status: string, thread: QueryMessage[]): 'waiting' | 'replied' | '' {
  if (status === 'queried') return 'waiting'
  return status === 'submitted' && thread.some(m => m.from === 'sub') ? 'replied' : ''
}
