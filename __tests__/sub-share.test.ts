/**
 * The QR code a subcontractor shows, and the company's website and phone on the page it opens.
 * Run with:   npx tsx __tests__/sub-share.test.ts
 */
import { shareTag, shareLink, websiteLink, phoneLink } from '../lib/sub-share'
import { sourceFromSrc } from '../lib/enquiry'
import { companyForSlug } from '../lib/enquiry-submit'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

t('tagged with their name', shareTag('Sam Sparks') === 'via-sam-sparks')
t('the link', shareLink('https://app.example.com/', 'small-build', 'Sam Sparks') === 'https://app.example.com/enquiry/small-build?src=via-sam-sparks')
t('the lead says who', sourceFromSrc(shareTag('Sam Sparks')) === 'Via Sam Sparks', sourceFromSrc(shareTag('Sam Sparks')))
t('no name still works', shareTag('') === 'via' && sourceFromSrc('via') === 'Via')
t('other tags read as before', sourceFromSrc('leaflet-march') === 'Leaflet march' && sourceFromSrc('qr') === 'QR code' && sourceFromSrc('viaduct') === 'Viaduct')

t('a plain address gets https', websiteLink('www.smallbuild.co.uk')?.href === 'https://www.smallbuild.co.uk/' && websiteLink('www.smallbuild.co.uk')?.label === 'smallbuild.co.uk')
t('a full one is kept', websiteLink('http://x.com/about')?.label === 'x.com/about')
t('only a web address', websiteLink('javascript:alert(1)') === null && websiteLink('data:text/html,x') === null && websiteLink('mailto:a@b.com') === null)
t('not a name and password trick', websiteLink('https://good.com@evil.com') === null)
t('nothing typed, no link', websiteLink('') === null && websiteLink('no website') === null && websiteLink(undefined) === null && websiteLink('localhost') === null)
t('phone', phoneLink('01234 567 890')?.href === 'tel:01234567890' && phoneLink('+44 7700 900123')?.href === 'tel:+447700900123')
t('no phone, no link', phoneLink('') === null && phoneLink('ask') === null)

// the form still opens on a database that has no website column
function db(detailsError: boolean) {
  const from = (table: string) => {
    let cols = ''
    const q = {
      select: (c: string) => { cols = c; return q }, eq: () => q,
      maybeSingle: async () => table === 'enquiry_slugs' ? { data: { user_id: 'boss' }, error: null }
        : cols.startsWith('website') ? (detailsError ? { data: null, error: { message: 'column settings.website does not exist' } } : { data: { website: 'x.co.uk', phone: '01234 567890' }, error: null })
          : { data: { company_name: 'Small Build' }, error: null },
    }
    return q
  }
  return { from } as never
}
async function main() {
  const withIt = await companyForSlug(db(false), 'small-build')
  t('website and phone come through', withIt.ok && withIt.company.website === 'x.co.uk' && withIt.company.phone === '01234 567890')
  const without = await companyForSlug(db(true), 'small-build')
  t('and the form still works without them', without.ok && without.company.website === '' && without.company.companyName === 'Small Build')
  console.log(`${ok} passed, ${bad} failed`)
  if (bad) process.exit(1)
}
void main()
