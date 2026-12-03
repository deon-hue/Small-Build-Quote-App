/**
 * Quotes and jobs are linked to a contact only when it is certain who they are, and a link decides over any name.
 *
 * Run with:   npx tsx __tests__/contact-link.test.ts
 */
import { readFileSync, readdirSync } from 'fs'
import { contactIdFor, linkAfterSave, linkForNewJob } from '../lib/contact-link'
import { quotesForClient, jobsForClient } from '../lib/client-match'
import { buildUsageIndex, usageOf } from '../lib/contact-usage'
import { linkOpenLeadForCustomer } from '../lib/leads-db'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const john = { id: 'c1', name: 'John Smith', first: 'John', last: 'Smith', email: 'john@example.com', clientType: 'client' }
const other = { id: 'c2', name: 'John Smith', first: 'John', last: 'Smith', email: 'other@example.com', clientType: 'client' }
const mary = { id: 'c3', name: 'Mary Jones', first: 'Mary', last: 'Jones', email: '', clientType: 'client' }
const supplier = { id: 's1', name: 'Timber Co', email: 'sales@timber.example', clientType: 'supplier' }
const all = [john, other, mary, supplier]

t('by email', contactIdFor({ name: 'Mr J', email: 'JOHN@example.com' }, all) === 'c1')
t('by the one exact name', contactIdFor({ name: 'mary jones' }, all) === 'c3' && contactIdFor({ name: 'Mary Jones', email: 'mary@new.example' }, all) === 'c3')
t('never when two could be meant, or the email says otherwise, or only part of a name',
  contactIdFor({ name: 'John Smith' }, all) === null && contactIdFor({ name: 'John Smith', email: 'third@example.com' }, [john]) === null && contactIdFor({ name: 'Smith' }, all) === null && contactIdFor({ name: '' }, all) === null)
t('never to a supplier', contactIdFor({ name: 'Timber Co', email: 'sales@timber.example' }, all) === null)
t('unchanged keeps what it had, whatever the contact says now', linkAfterSave({ name: 'J. Smithe', email: '', clientId: 'c1' }, { name: 'j.  smithe', email: '' }, all) === 'c1')
t('an old unlinked record is not linked just by saving it', linkAfterSave({ name: 'Mary Jones', clientId: null }, { name: 'Mary Jones' }, all) === null)
t('changing the customer moves the link, or drops it', linkAfterSave({ name: 'John Smith', email: 'john@example.com', clientId: 'c1' }, { name: 'Mary Jones', email: '' }, all) === 'c3'
  && linkAfterSave({ name: 'Mary Jones', clientId: 'c3' }, { name: 'Somebody New' }, all) === null)
t('a job takes its quote\'s link when the name is the same', linkForNewJob({ client: 'John Smith' }, { clientId: 'c2', customer: { name: 'John Smith', email: '' } }, all) === 'c2'
  && linkForNewJob({ client: 'Mary Jones' }, { clientId: 'c2', customer: { name: 'John Smith' } }, all) === 'c3')

const quotes = [{ id: 'q1', clientId: 'c2', customer: { name: 'John Smith', email: 'john@example.com' } }, { id: 'q2', clientId: 'c1', customer: { name: 'Typo Smyth', email: '' } }]
const jobs = [{ client: 'John Smith', clientId: 'c2' }, { client: 'Spelt Wrong', clientId: 'c1' }]
t('a linked record is that contact\'s and nobody else\'s, whatever it says', quotesForClient(john, quotes).map(q => q.id).join() === 'q2' && jobsForClient(john, jobs, quotes).map(j => j.client).join() === 'Spelt Wrong')
const ix = buildUsageIndex({ quotes: [{ customerName: 'Typo', clientId: 'c1' }], jobs: [{ client: 'Typo', clientId: 'c1' }], invoices: [], bills: [], subContractContactIds: [], subTimeLogContactIds: [], subEntryContactIds: [], assignmentContactIds: [], costSuppliers: [] })
t('Tidy up counts linked records', usageOf(ix, john).map(u => u.label).join() === 'quote,job' && usageOf(ix, other).length === 0)

// the lead of someone whose quote was saved without Start quote
const leadDb = (rows: object[]) => {
  const updates: object[] = []
  const sb = { from: () => {
    let patch: object | null = null, one = false
    const q: Record<string, unknown> = {}
    q.select = () => q; q.is = () => q; q.limit = () => q; q.eq = () => q
    q.update = (p: object) => { patch = p; return q }
    q.maybeSingle = () => { one = true; return q }
    q.then = (res: (v: unknown) => unknown) => { if (patch) updates.push(patch); return Promise.resolve({ data: one ? { status: 'pending', quote_id: null } : rows, error: null }).then(res) }
    return q
  } }
  return { sb: sb as never, updates }
}
const lead = (id: string, status = 'pending') => ({ id, client_name: 'Mary Jones', client_email: '', client_phone: '', status })

const fix = readFileSync('supabase/portal-surname-fix.sql', 'utf8'), link = readFileSync('supabase/contact-link.sql', 'utf8')
const rewrites = (sql: string) => [...sql.matchAll(/regexp_replace\(\w+, '((?:[^']|'')*)', '((?:[^']|'')*)', 'gi'\)/g)]
  .map(m => [new RegExp(m[1].replace(/''/g, "'"), 'gi'), m[2].replace(/''/g, "'").replace(/\\(\d)/g, '$$$1')] as const)

async function main() {
  const one = leadDb([lead('l1')]); await linkOpenLeadForCustomer(one.sb, { name: 'Mary Jones' }, 'q9')
  t('one open lead of theirs is linked to the quote', JSON.stringify(one.updates) === '[{"quote_id":"q9","status":"quoting"}]', one.updates)
  const two = leadDb([lead('l1'), lead('l2')]); await linkOpenLeadForCustomer(two.sb, { name: 'Mary Jones' }, 'q9')
  const lost = leadDb([lead('l1', 'lost')]); await linkOpenLeadForCustomer(lost.sb, { name: 'Mary Jones' }, 'q9')
  t('with two to choose from, or none open, nothing is linked', two.updates.length === 0 && lost.updates.length === 0)

  // The database script, applied in JavaScript after the surname fix to every function in the repository's SQL (this does not run the SQL)
  const both = [...rewrites(fix), ...rewrites(link)]
  t('the six rewrites were read', both.length === 6, both.length)
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === '.temp' ? [] : walk(`${dir}/${e.name}`)) : e.name.endsWith('.sql') && !/^(portal-surname|contact-link)/.test(e.name) ? [`${dir}/${e.name}`] : [])
  let seen = 0
  const wrong: string[] = []
  for (const file of walk('supabase')) for (const block of readFileSync(file, 'utf8').matchAll(/create\s+(or\s+replace\s+)?function[\s\S]*?\$(\w*)\$[\s\S]*?\$\2\$/gi)) {
    const after = both.reduce((s, [re, to]) => s.replace(re, to), block[0])
    if (!after.includes('job_quote_email_is(')) continue
    seen++
    if (/lower\(\s*\w+\.client\s*\)/i.test(after) || /(last_name\s*<>\s*''|v_last\s*<>\s*'')\s+AND\s+public\.job_quote_email_is/i.test(after)) wrong.push(file)
    if (rewrites(link).reduce((s, [re, to]) => s.replace(re, to), after) !== after) wrong.push('runs twice differently: ' + file)
  }
  t('every portal function follows the link, with no surname needed, and running it twice changes nothing', seen > 20 && wrong.length === 0, { seen, wrong: [...new Set(wrong)].slice(0, 6) })
  t('the safe link stays closed to visitors', link.includes('revoke all on function public.job_quote_email_is(uuid, text) from public, anon, authenticated;'))
  console.log(`${ok} passed, ${bad} failed`)
  if (bad) process.exit(1)
}
main()
