/**
 * Querying a subcontractor's timesheet: the office asks, they answer and correct the times, the same timesheet goes back.
 * Run with:   npx tsx __tests__/sub-query.test.ts
 */
import { cleanThread, checkReply, officeMessage, queryState } from '../lib/sub-query'
import { officeQuery, subQueries, subReply, subUserIds, waitingCount } from '../lib/sub-query-server'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const says = async (fn: () => unknown, words: string) => { try { await fn(); return false } catch (e) { return (e as Error).message.includes(words) } }

// ── a stand-in database ──
type Row = Record<string, unknown>
function fakeDb(tables: Record<string, Row[]>, users: Record<string, string> = {}) {
  const from = (name: string) => {
    const filters: ((r: Row) => boolean)[] = []
    let patch: Row | null = null
    const run = () => {
      const rows = (tables[name] ?? []).filter(r => filters.every(f => f(r)))
      if (patch) rows.forEach(r => Object.assign(r, patch))
      return { data: rows.map(r => ({ ...r })), error: null }
    }
    const q: Record<string, unknown> = {
      select: () => q, order: () => q, limit: () => q,
      update: (p: Row) => { patch = p; return q },
      eq: (k: string, v: unknown) => { filters.push(r => r[k] === v); return q },
      in: (k: string, v: unknown[]) => { filters.push(r => v.includes(r[k])); return q },
      maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
      then: (res: (x: unknown) => unknown) => Promise.resolve(run()).then(res),
    }
    return q
  }
  return { from, auth: { admin: { getUserById: async (id: string) => ({ data: { user: users[id] ? { email: users[id] } : null } }) } } } as never
}

const now = new Date('2026-12-07T18:00:00Z')
const entry = (over: Row = {}): Row => ({ id: 'e1', user_id: 'boss', contact_id: 'sam', sub_contract_id: null, job_id: 'j1', entry_date: '2026-12-07', status: 'submitted', start_time: '07:30:00', finish_time: '16:00:00', break_mins: 30, units: 8, query_thread: [], admin_notes: null, ...over })

async function main() {
  // ── the rules ──
  t('rubbish is not a thread', cleanThread('x').length === 0 && cleanThread([null, { from: 'me', text: 'a' }, { from: 'sub' }]).length === 0)
  t('an empty office message is refused', await says(() => officeMessage('  '), 'Type your message'))
  const was = { start_time: '07:30:00', finish_time: '16:00:00', break_mins: 30 }
  const words = checkReply({ message: 'That is right', startTime: '07:30', finishTime: '16:00', breakMins: 30 }, was, now)
  t('times left alone change nothing', words.times === null && words.message.text === 'That is right')
  const fixed = checkReply({ message: '', startTime: '08:00', finishTime: '16:00', breakMins: 30 }, was, now)
  t('corrected times, paid hours worked out', fixed.times?.units === 7.5 && fixed.times.start_time === '08:00', fixed.times)
  t('says what changed', fixed.message.change === 'Times changed from 07:30 to 16:00, 30 min lunch to 08:00 to 16:00, 30 min lunch', fixed.message.change)
  t('only the lunch changed', checkReply({ startTime: '07:30', finishTime: '16:00', breakMins: 60 }, was).times?.units === 7.5)
  t('nothing at all is refused', await says(() => checkReply({ startTime: '07:30', finishTime: '16:00', breakMins: 30 }, was), 'Type a reply'))
  t('finish before start is refused', await says(() => checkReply({ startTime: '16:00', finishTime: '08:00' }, was), 'Check the times'))
  t('one time only is refused', await says(() => checkReply({ startTime: '08:00', finishTime: '' }, was), 'both'))
  t('waiting', queryState('queried', []) === 'waiting')
  t('replied', queryState('submitted', [{ from: 'sub', text: 'a', at: '' }]) === 'replied')
  t('an ordinary one', queryState('submitted', []) === '')

  // ── the whole round ──
  const tables = { sub_time_entries: [entry()], jobs: [{ id: 'j1', user_id: 'boss', client: 'Mrs Smith', address: '5 Oak Road' }], sub_contracts: [] as Row[] }
  const db = fakeDb(tables)
  const sam = { ownerId: 'boss', contactId: 'sam' }
  const asked = await officeQuery(db, 'e1', 'Did you really start at 7.30?', now)
  const row = tables.sub_time_entries[0]
  t('marked queried with the message', row.status === 'queried' && row.admin_notes === 'Did you really start at 7.30?' && (row.query_thread as unknown[]).length === 1)
  t('says who to alert', asked.contactId === 'sam' && asked.entryDate === '2026-12-07')

  const seen = await subQueries(db, sam, now)
  t('they see it, with the job', seen.length === 1 && seen[0].job === '5 Oak Road' && seen[0].start === '07:30' && seen[0].breakMins === 30, seen)
  t('nobody else sees it', (await subQueries(db, { ownerId: 'boss', contactId: 'other' }, now)).length === 0)
  t('nobody else can answer it', await says(() => subReply(db, { ownerId: 'boss', contactId: 'other' }, 'e1', { message: 'hi' }), 'could not be found'))

  await subReply(db, sam, 'e1', { message: 'Sorry, 8 o clock', startTime: '08:00', finishTime: '16:00', breakMins: 30 }, now)
  t('the same timesheet goes back with the new times', tables.sub_time_entries.length === 1 && row.status === 'submitted' && row.start_time === '08:00' && row.units === 7.5 && row.admin_notes === null)
  t('both messages kept', (row.query_thread as unknown[]).length === 2)
  t('cannot be sent twice', await says(() => subReply(db, sam, 'e1', { message: 'again' }), 'already'))
  t('they can still see what they sent', (await subQueries(db, sam, now))[0]?.status === 'submitted')

  await officeQuery(db, 'e1', 'And lunch?', now)
  t('can be asked again', row.status === 'queried' && (row.query_thread as unknown[]).length === 3)
  row.status = 'approved'
  t('an approved one cannot be queried', await says(() => officeQuery(db, 'e1', 'x', now), 'already been dealt with'))

  // time on a rate contract belongs to the contract's person
  const c = fakeDb({ sub_time_entries: [entry({ id: 'e2', contact_id: null, sub_contract_id: 'c1', status: 'queried', job_id: null })], sub_contracts: [{ id: 'c1', user_id: 'boss', contact_id: 'sam' }], jobs: [] })
  t('counted for the app icon', (await waitingCount(c, 'boss', 'sam')) === 1 && (await waitingCount(c, 'boss', 'other')) === 0)
  t('contract time shows to its subcontractor', (await subQueries(c, sam, now)).length === 1)
  t('and they can answer it', (await subReply(c, sam, 'e2', { message: 'yes' }, now)).text === 'yes')

  // whose phone
  const p = fakeDb({ clients: [{ id: 'sam', user_id: 'boss', email: 'Sam@x.com' }], profiles: [{ id: 'u1', admin_user_id: 'boss', role: 'subcontractor' }, { id: 'u2', admin_user_id: 'boss', role: 'subcontractor' }] }, { u1: 'sam@x.com', u2: 'bill@x.com' })
  t('only their own sign-in is alerted', JSON.stringify(await subUserIds(p, 'boss', 'sam')) === '["u1"]')
  t('no such contact, nobody', (await subUserIds(p, 'boss', 'nobody')).length === 0)

  console.log(`${ok} passed, ${bad} failed`)
  if (bad) process.exit(1)
}
void main()
