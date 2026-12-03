/**
 * The one-off tidy proposes only what is certain, and never takes a job out of someone's portal on its own.
 *
 * Run with:   npx tsx __tests__/contact-backfill.test.ts
 */
import { linkRows, leadContactRows, hiddenFrom } from '../lib/contact-backfill'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const c = (id: string, name: string, email = '', clientType = 'client') => ({ id, name, email, phone: '', clientType })
const contacts = [c('c1', 'John Smith', 'john@example.com'), c('c2', 'Jane Smith', 'jane@example.com'), c('c3', 'Pat Lee'), c('s1', 'Timber Co', 'sales@timber.example', 'supplier')]
const q = (id: string, name: string, email = '', status = 'sent', clientId: string | null = null) => ({ id, ref: id, status, clientId, customer: { name, email } })
const quotes = [q('q1', 'John Smith', 'john@example.com'), q('q2', 'Mr and Mrs Smith'), q('q3', 'John Smith', '', 'deleted'), q('q4', 'Pat Lee', '', 'sent', 'c3'), q('q5', 'The Lee family', 'jane@example.com')]
const jobs = [
  { id: 'j1', client: 'John Smith', quoteId: 'q1' },
  { id: 'j2', client: 'Pat Lee', quoteId: 'q5' },       // the quote went to jane@, the name says Pat Lee
  { id: 'j3', client: 'Smith', quoteId: '' },
  { id: 'j4', client: 'Pat Lee', clientId: 'c3' },
]
const rows = linkRows(quotes, jobs, contacts)
const get = (id: string) => rows.find(r => r.id === id)!
t('only unlinked, undeleted records are listed', rows.map(r => r.id).join() === 'q1,q2,q5,j1,j2,j3', rows.map(r => r.id))
t('certain ones are ticked', get('q1').certain && get('q1').suggested === 'c1' && get('j1').certain && get('j1').suggested === 'c1' && get('q5').suggested === 'c2')
t('uncertain ones are not, but offer likely contacts', !get('q2').certain && !get('q2').suggested && get('q2').likely.includes('c1') && get('q2').likely.includes('c2') && !get('j3').certain && get('j3').likely.length === 2)
t('a job someone else can see now is never ticked, and says why', get('j2').suggested === 'c3' && !get('j2').certain && /jane@example\.com would no longer/.test(hiddenFrom(get('j2'), contacts[2])), get('j2'))
t('the warning follows whichever contact is picked', hiddenFrom(get('j1'), contacts[0]) === '' && /john@example\.com/.test(hiddenFrom(get('j1'), contacts[1])) && /john@/.test(hiddenFrom(get('j1'), contacts[2])) && hiddenFrom(get('j1'), undefined) === '')
const byName = linkRows([], [{ id: 'j9', client: 'Jane Smith' }], contacts)[0]
t('someone who sees a job by name alone is counted too', byName.seenBy.join() === 'jane@example.com' && /jane@/.test(hiddenFrom(byName, contacts[0])) && byName.certain)
t('a supplier is never offered', rows.every(r => !r.likely.includes('s1') && r.suggested !== 's1'))

const l = (id: string, client_name: string, client_email: string, status = 'pending', extra: object = {}) => ({ id, client_name, client_email, client_phone: '', status, ...extra })
const leads = [l('a', 'New Person', 'new@x.example', 'contacted'), l('b', 'Maybe Spam', 'spam@x.example'), l('c', 'Chased', 'ch@x.example', 'pending', { chase_on: '2026-12-01' }), l('d', 'Lost One', 'lo@x.example', 'lost'), l('e', 'John Smith', 'john@example.com', 'visit'), l('f', 'John Smith', 'another@x.example', 'visit'), l('g', 'No Details', '', 'visit')]
const lr = leadContactRows(leads, contacts)
t('older leads not yet contacts, not lost, with a way to reach them', lr.map(r => r.id).join() === 'a,b,c,f', lr.map(r => r.id))
t('worked ones are ticked to start, untouched ones not', lr.filter(r => r.worked && !r.blocked).map(r => r.id).join() === 'a,c')
t('a namesake is shown but cannot be added', !!lr.find(r => r.id === 'f')!.blocked)

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
