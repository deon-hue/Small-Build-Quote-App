/**
 * A client only ever gets their OWN quotes, jobs and files: never another person's because a name is alike.
 *
 * Run with:   npx tsx __tests__/client-match.test.ts
 */
import { readFileSync, readdirSync } from 'fs'
import { isContactName, quotesForClient, jobsForClient } from '../lib/client-match'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const john = { name: 'John Smith', first: 'John', last: 'Smith', email: 'John@Example.com' }
const quotes = [
  { id: 'q1', customer: { name: 'John Smith', email: '' } },
  { id: 'q2', customer: { name: 'Jane Smith', email: 'jane@example.com' } },
  { id: 'q3', customer: { name: 'John Smithson', email: 'other@example.com' } },
  { id: 'q4', customer: { name: 'Mr and Mrs Smith', email: ' john@example.com ' } },
  { id: 'q5', customer: { name: '', email: '' } },
]
t('their quotes: their exact name, or their email', quotesForClient(john, quotes).map(q => q.id).join() === 'q1,q4', quotesForClient(john, quotes).map(q => q.id))
const jobs = [
  { id: 'j1', client: '  john   smith ' },
  { id: 'j2', client: 'Jane Smith', quoteId: 'q2' },
  { id: 'j3', client: 'Smith' },
  { id: 'j4', client: 'Mr and Mrs Smith', quoteId: 'q4' },
  { id: 'j5', client: '' },
  { id: 'j6', client: 'John Smithson', quoteId: '' },
]
t('their jobs: their exact name, or the job came from their quote', jobsForClient(john, jobs, quotes).map(j => j.id).join() === 'j1,j4', jobsForClient(john, jobs, quotes).map(j => j.id))
t('a contact called just Smith does not collect every Smith', quotesForClient({ name: 'Smith' }, quotes).length === 0 && jobsForClient({ name: 'Smith' }, jobs, quotes).map(j => j.id).join() === 'j3')
t('a blank contact matches nothing', quotesForClient({ name: '', email: '' }, quotes).length === 0 && jobsForClient({ name: '', email: '' }, jobs, quotes).length === 0)
t('first and last name together count', isContactName({ name: 'Johnny', first: 'John', last: 'Smith' }, 'John Smith'))

// The database script: apply its own three rewrites to every function in the repository's SQL files and see that nothing is left matching by surname.
// (The patterns mean the same in JavaScript as in Postgres. This does not run the SQL.)
const fixSql = readFileSync('supabase/portal-surname-fix.sql', 'utf8')
const rewrites = [...fixSql.matchAll(/regexp_replace\(\w+, '((?:[^']|'')*)', '((?:[^']|'')*)', 'gi'\)/g)]
  .map(m => [new RegExp(m[1].replace(/''/g, "'"), 'gi'), m[2].replace(/''/g, "'").replace(/\\(\d)/g, '$$$1')] as const)
t('the three rewrites were read from the script', rewrites.length === 3, rewrites.length)
const finds = /i?like\s+'%'\s*\|\|\s*(lower\(\s*)?(\w+\.last_name|v_last)/i
let seen = 0
const stillThere: string[] = []
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === '.temp' ? [] : walk(`${dir}/${e.name}`)) : e.name.endsWith('.sql') && !e.name.startsWith('portal-surname') ? [`${dir}/${e.name}`] : [])
for (const file of walk('supabase')) {
  for (const block of readFileSync(file, 'utf8').matchAll(/create\s+(or\s+replace\s+)?function[\s\S]*?\$(\w*)\$[\s\S]*?\$\2\$/gi)) {
    if (!finds.test(block[0])) continue
    seen++
    const fixed = rewrites.reduce((s, [re, to]) => s.replace(re, to), block[0])
    if (finds.test(fixed)) stillThere.push(`${file}: ${fixed.match(/.*last.*/i)?.[0].trim()}`)
  }
}
t('the script corrects every surname match found in the repository\'s functions', seen > 20 && stillThere.length === 0, { seen, stillThere: stillThere.slice(0, 5) })
t('no surname match sits outside a function (a table rule the script would not reach)', walk('supabase').every(f => {
  const outside = readFileSync(f, 'utf8').replace(/create\s+(or\s+replace\s+)?function[\s\S]*?\$(\w*)\$[\s\S]*?\$\2\$/gi, '')
  return !finds.test(outside)
}))
t('the safe link is not open to a visitor', fixSql.includes('revoke all on function public.job_quote_email_is(uuid, text) from public, anon, authenticated;') && !/grant execute on function public\.job_quote_email_is/.test(fixSql))
const route = readFileSync('app/api/portal/finalize-contract/route.ts', 'utf8')
t('contract signing uses the same rule', route.includes('isContactName') && !route.includes('includes(c.last_name'))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
