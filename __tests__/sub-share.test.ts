/**
 * The QR code a subcontractor shows, and the company's website and phone on the page it opens.
 * Run with:   npx tsx __tests__/sub-share.test.ts
 */
import { shareTag, shareLink, websiteLink, phoneLink } from '../lib/sub-share'
import { sourceFromSrc } from '../lib/enquiry'
import { contactCard, returnLink } from '../lib/contact-card'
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

// keeping the details for later
const ID = '11111111-2222-3333-4444-555555555555'
const back = returnLink('https://a.com/', 'sbc', 'via-sam-sparks', ID)
t('coming back later still counts for them', back === `https://a.com/enquiry/sbc?src=via-sam-sparks&ref=${ID}`, back)
t('junk tags are not carried', returnLink('https://a.com', 'sbc', '', 'x"y') === 'https://a.com/enquiry/sbc')
const card = contactCard({ name: 'Smith, Jones; Ltd', phone: '07973 622390', website: 'www.example.co.uk', link: back })
t('a contact card', card.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n') && card.endsWith('END:VCARD\r\n'))
t('with phone, website and the way back', card.includes('TEL;TYPE=WORK,VOICE:07973622390') && card.includes('URL:https://www.example.co.uk/') && card.includes(`item1.URL:${back}`))
t('commas and semicolons are escaped', card.includes('FN:Smith\\, Jones\\; Ltd'))
t('a name cannot add lines', !contactCard({ name: 'A\r\nTEL:123', phone: '', website: '', link: back }).includes('\nTEL'))
const bare = contactCard({ name: 'A', phone: '', website: '', link: back })
t('nothing empty', !bare.includes('TEL') && !/^URL:/m.test(bare) && !bare.includes('\r\n\r\n'))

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
