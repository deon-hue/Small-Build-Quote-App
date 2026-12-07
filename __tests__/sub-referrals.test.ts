/**
 * A subcontractor who brings a lead in: the link that ties it to them, what is saved, and what they are shown.
 * Run with:   npx tsx __tests__/sub-referrals.test.ts
 */
import { cleanRef, bonusOf, bonusWords, referralWords, broughtList, bonusTotals } from '../lib/referrals'
import { shareLink } from '../lib/sub-share'
import { checkEnquiry, type EnquiryInput } from '../lib/enquiry'
import { saveEnquiry, type EnquiryCompany } from '../lib/enquiry-submit'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const ID = '11111111-2222-3333-4444-555555555555'

t('the link carries who', shareLink('https://a.com', 'sbc', 'Sam Sparks', ID) === `https://a.com/enquiry/sbc?src=via-sam-sparks&ref=${ID}`)
t('only an id is taken', cleanRef(ID) === ID && cleanRef('abc') === '' && cleanRef(`${ID}' or 1=1`) === '' && cleanRef(undefined) === '')
const now = Date.now()
const sent = checkEnquiry({ name: 'Jo Bloggs', phone: '07700 900123', description: 'A new roof please', ref: ID, startedAt: now - 60000 }, now, 'https://x.supabase.co')
t('the form sends it through', sent.ok && sent.value.ref === ID)
const junk = checkEnquiry({ name: 'Jo', phone: '07700 900123', description: 'A new roof please', ref: 'me', startedAt: now - 60000 }, now, 'https://x.supabase.co')
t('junk is dropped, the enquiry still counts', junk.ok && junk.value.ref === '')

t('bonus', bonusOf('100') === 100 && bonusOf('12.505') === 12.51 && bonusOf('') === null && bonusOf(-5) === null && bonusOf('lots') === null)
t('to pay', bonusWords(100, null) === '£100 bonus to pay', bonusWords(100, null))
t('paid', bonusWords(100, '2026-12-07') === '£100 bonus paid 7 Dec', bonusWords(100, '2026-12-07'))
t('nothing typed', bonusWords(null, null) === '' && referralWords('Sam', null, null) === 'Brought in by Sam')

const list = broughtList([
  { client_name: 'Jo Bloggs', created_at: '2026-12-01T10:00:00Z', status: 'won', referral_bonus: '100', referral_paid_on: null },
  { client_name: 'Pat Smith', created_at: '2026-12-05T10:00:00Z', status: 'pending', referral_bonus: 50, referral_paid_on: '2026-12-06' },
])
t('newest first, first name only', list[0].name === 'Pat' && list[1].name === 'Jo')
t('plain stages', list[0].stage === 'Just sent in' && list[1].stage === 'Won')
t('nothing else about them', Object.keys(list[0]).sort().join() === 'bonus,name,paidOn,stage,when')
t('totals', bonusTotals(list).toCome === 100 && bonusTotals(list).paid === 50)

// saving: only a subcontractor of THIS company, and a database without the new column still takes the lead
const company = { ownerId: 'boss' } as EnquiryCompany
const input: EnquiryInput = { name: 'Jo', email: '', phone: '07700 900123', address: '', postcode: '', jobType: '', description: 'A new roof', timing: '', files: [], src: 'via-somebody-else', ref: ID }
function db(opts: { sub?: boolean; noColumn?: boolean }) {
  const saved: Record<string, unknown>[] = []
  const asked: [string, unknown][] = []
  const from = (table: string) => {
    let row: Record<string, unknown> | null = null
    const q: Record<string, unknown> = {
      select: () => q, gte: () => q, limit: async () => ({ data: [], error: null }),
      eq: (c: string, v: unknown) => { if (table === 'clients') asked.push([c, v]); return q },
      maybeSingle: async () => ({ data: opts.sub ? { id: ID, name: 'Sam Sparks' } : null, error: null }),
      insert: (r: Record<string, unknown>) => { row = { ...r }; return q },
      single: async () => {
        if (opts.noColumn && 'referred_by' in row!) return { data: null, error: { code: 'PGRST204', message: "Could not find the 'referred_by' column" } }
        saved.push(row!); return { data: { id: 'lead1' }, error: null }
      },
      then: (res: (v: unknown) => unknown) => res({ count: 0, error: null }),
    }
    return q
  }
  return { sb: { from } as never, saved, asked }
}
async function main() {
  const a = db({ sub: true })
  await saveEnquiry(a.sb, company, input)
  t('tied to them, named from their contact', a.saved[0]?.referred_by === ID && a.saved[0]?.source === 'Via Sam Sparks', a.saved[0])
  t('checked against this company and subcontractors only', a.asked.some(([c, v]) => c === 'user_id' && v === 'boss') && a.asked.some(([c, v]) => c === 'client_type' && v === 'subcontractor'))
  const b = db({ sub: false })
  await saveEnquiry(b.sb, company, input)
  t('somebody else\u2019s id ties nothing', !('referred_by' in b.saved[0]))
  const c = db({ sub: true, noColumn: true })
  const r = await saveEnquiry(c.sb, company, input)
  t('without the SQL the lead is saved and still says who', r.created && !('referred_by' in c.saved[0]) && c.saved[0].source === 'Via Sam Sparks', c.saved[0])
  console.log(`${ok} passed, ${bad} failed`)
  if (bad) process.exit(1)
}
void main()
