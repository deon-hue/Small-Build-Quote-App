/**
 * A lead becomes a contact once it is acted on, never doubled, never over a namesake; the badge follows their leads, quotes and jobs.
 *
 * Run with:   npx tsx __tests__/contacts-from-leads.test.ts
 */
import { readFileSync } from 'fs'
import { contactForLead, namesakeOf, shouldMakeContact, contactFromLead, contactStage, leadContactReadyForXero } from '../lib/contacts-from-leads'
import { buildUsageIndex, usageOf } from '../lib/contact-usage'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const john = { id: 'c1', name: 'John Smith', first: 'John', last: 'Smith', email: 'john@example.com', phone: '07700 900123', clientType: 'client' }
const supplier = { id: 's1', name: 'Timber Co', email: 'sales@timber.example', phone: '', clientType: 'supplier' }
const lead = (client_name: string, client_email = '', client_phone = '', status = 'pending') => ({ client_name, client_email, client_phone, status, project_address: '1 High St' })

t('same email, phone or name is the same contact', [lead('J', 'JOHN@example.com'), lead('J', '', '+447700900123'), lead('john smith')].every(l => contactForLead(l, [john])?.id === 'c1'))
t('a namesake with another email is somebody else', contactForLead(lead('John Smith', 'two@example.com'), [john]) === null && namesakeOf(lead('John Smith', 'two@example.com'), [john])?.id === 'c1')
t('a new person gets a contact', shouldMakeContact(lead('Mary Jones', 'mary@example.com', '', 'contacted'), [john]) && shouldMakeContact(lead('Mary Jones', '', '07700 900555'), [john]))
t('not for one already there, a namesake, a lost lead, no way to reach them, or no name',
  [lead('John Smith', 'john@example.com'), lead('John Smith', 'two@example.com'), lead('Spam Bot', 'x@spam.example', '', 'lost'), lead('Mary Jones'), lead('', 'a@example.com')].every(l => !shouldMakeContact(l, [john])))
t('not a second contact for a supplier\'s email', !shouldMakeContact(lead('Pat', 'sales@timber.example'), [supplier]))
const made = contactFromLead(lead('  Mary  Ann Jones ', ' Mary@Example.com ', ' 07700 900555 '))
t('the contact carries their details and says it came from a lead', made.name === 'Mary Ann Jones' && made.first === 'Mary Ann' && made.last === 'Jones' && made.email === 'mary@example.com' && made.addedFrom === 'lead' && made.clientType === 'client')

const q = (status: string) => ({ id: 'q-' + status, status, customer: { name: 'John Smith', email: 'john@example.com' } })
const st = (quotes: ReturnType<typeof q>[], jobs: { client: string }[] = [], leads: ReturnType<typeof lead>[] = []) => contactStage(john, quotes, jobs, leads)
t('an open lead is a Lead, also with a quote not sent yet', st([], [], [lead('John Smith')]) === 'lead' && st([q('pending')]) === 'lead')
t('a sent quote is Quoted, even once the lead is lost', st([q('sent')], [], [lead('John Smith')]) === 'quoted' && st([q('declined')], [], [lead('John Smith', '', '', 'lost')]) === 'quoted')
t('an accepted quote, a job or a won lead is a Client', st([q('accepted')]) === 'client' && st([], [{ client: 'John Smith' }]) === 'client' && st([], [], [lead('John Smith', '', '', 'won')]) === 'client')
t('only lost leads is Lost; one open one brings them back', st([], [], [lead('John Smith', '', '', 'lost')]) === 'lost' && st([], [], [lead('John Smith', '', '', 'lost'), lead('John Smith')]) === 'lead')
t('nothing at all has no badge, and a deleted quote counts for nothing', st([]) === '' && st([q('deleted')]) === '')

t('a lead contact waits to go to Xero until they accept or are invoiced',
  !leadContactReadyForXero(john, [], []) && !leadContactReadyForXero(john, [{ client_name: 'Someone', client_email: 'x@example.com' }], [q('sent')])
  && leadContactReadyForXero(john, [{ client_email: 'JOHN@example.com' }], []) && leadContactReadyForXero(john, [], [q('accepted')]))

const empty = { quotes: [], jobs: [], invoices: [], bills: [], subContractContactIds: [], subTimeLogContactIds: [], subEntryContactIds: [], assignmentContactIds: [], costSuppliers: [] }
const ix = buildUsageIndex({ ...empty, leads: [{ name: 'Johnny', email: '', phone: '+44 7700 900123' }] })
t('Tidy up counts a lead as using the contact', usageOf(ix, john).map(u => u.label).join() === 'lead' && usageOf(ix, { id: 'z', name: 'Nobody' }).length === 0)

const page = readFileSync('app/(app)/quote-requests/page.tsx', 'utf8')
t('the Leads page adds the contact on each action', (page.match(/actedOn\(/g) ?? []).length >= 8, (page.match(/actedOn\(/g) ?? []).length)
t('Xero sync holds lead contacts back', readFileSync('lib/xero-contacts.ts', 'utf8').includes('!leadContactReadyForXero('))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
