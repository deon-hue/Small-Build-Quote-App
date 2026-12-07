/**
 * Every email has the look of the quote, with the company's details filled in where it is sent.
 * Run with:   npx tsx __tests__/email-company.test.ts
 */
import { emailShell } from '../lib/email-layout'
import { brandEmail, companyDetails } from '../lib/email-company'
import { buildSentEmail } from '../lib/sent-items-email'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const count = (h: string, s: string) => h.split(s).length - 1

const plain = emailShell({ company: 'Small Build', kicker: 'Quotation', title: 'Your Quotation', ref: 'QT-1', body: '<p>Hello</p>' })
t('the look: name, title, reference, date, sign off', ['Small Build', 'Your Quotation', 'Quotation', 'QT-1', 'Date', 'Kind regards · Small Build', '<p>Hello</p>'].every(x => plain.includes(x)))
t('its initial until the logo is filled in', plain.includes('>S</div>') && !plain.includes('<img'))

const d = { name: 'Small Build', logoUrl: 'https://a.com/api/public/company-logo/x', address: '1 High St', email: 'hello@sb.test', phone: '01234 567890', website: 'www.sb.test', legal: ['VAT No. 1'] }
const full = brandEmail(plain, d)
t('logo in place of the initial', full.includes('src="https://a.com/api/public/company-logo/x"') && !full.includes('>S</div>'))
t('details under the name', full.includes('📍 1 High St') && full.includes('📧 hello@sb.test') && full.includes('📞 01234 567890') && full.includes('href="https://www.sb.test/"'))
t('and at the foot', full.includes('1 High St · VAT No. 1'))
t('filling twice does not double them', count(brandEmail(full, d), '📍 1 High St') === 1 && count(brandEmail(full, d), 'VAT No. 1') === 1)
t('nothing to fill with leaves it alone', brandEmail(plain, null) === plain)

const nasty = brandEmail(plain, { address: '<script>x</script> $1 $& here', website: 'javascript:alert(1)' })
t('typed text is made safe, dollar signs kept', nasty.includes('&lt;script&gt;x&lt;/script&gt; $1 $&amp; here') && !nasty.includes('<script>') && !nasty.includes('javascript:'))

const sent = buildSentEmail({ companyName: 'Small Build', firstName: 'Jo', subject: 'Hi', body: 'Words', fileNames: [], address: '1 High St', toName: 'Jo Bloggs', jobType: 'Rear Extension' })
t('the lead email is the same look, once', count(sent.html, '📍 1 High St') === 1 && sent.html.includes('Rear Extension') && sent.html.includes('Jo Bloggs'))

function db(noExtra: boolean, logo = 'data:image/png;base64,AAAA') {
  const from = () => {
    let cols = ''
    const q = { select: (c: string) => { cols = c; return q }, eq: () => q,
      maybeSingle: async () => cols.startsWith('website') ? (noExtra ? { data: null, error: { message: 'no column' } } : { data: { website: 'sb.test', vat_number: '9' }, error: null })
        : { data: { company_name: 'Small Build', phone: '1', email: 'a@b.test', logo, tagline: '', address: 'Here' }, error: null } }
    return q
  }
  return { from } as never
}
async function main() {
  const a = await companyDetails(db(false), 'u1', 'https://app.test/')
  t('read from the settings', a?.logoUrl === 'https://app.test/api/public/company-logo/u1' && a.website === 'sb.test' && a.legal?.[0] === 'VAT No. 9')
  const b = await companyDetails(db(true, ''), 'u1', 'https://app.test')
  t('without the extra columns or a logo it still works', b?.address === 'Here' && !b.logoUrl && b.website === '')
  t('a database that fails stops nothing', (await companyDetails({ from: () => { throw new Error('x') } } as never, 'u', '')) === null)
  console.log(`${ok} passed, ${bad} failed`)
  if (bad) process.exit(1)
}
void main()
