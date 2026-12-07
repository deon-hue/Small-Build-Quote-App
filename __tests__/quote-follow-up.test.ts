/**
 * Following up a quote: the starting words, the marker on Saved Quotes and the email.
 * Run with:   npx tsx __tests__/quote-follow-up.test.ts
 */
import { followUpsFromRows, followUpsFor, followUpLabel, greetingName, followUpMessage, followUpSubject } from '../lib/quote-follow-up'
import { buildFollowUpEmail } from '../lib/quote-follow-up-email'
let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const now = new Date(2026, 11, 20)
const rows = [
  { quote_id: 'a', sent_at: '2026-12-01T10:00:00Z', to_email: 'j@x.com', message: 'one', with_quote: true },
  { quote_id: 'a', sent_at: '2026-12-07T10:00:00Z', to_email: 'j@x.com', message: 'two', with_quote: false },
  { quote_id: 'b', sent_at: '2025-11-02T10:00:00Z', to_email: 'k@x.com', message: 'old' },
  { quote_id: '', sent_at: '2026-12-07T10:00:00Z' }, { quote_id: 'c', sent_at: 'nonsense' }, null,
]
const all = followUpsFromRows(rows)
t('unreadable rows are left out', all.length === 3)
t('newest first', all[0].message === 'two' && all[2].message === 'old')
t('not a list reads as none', followUpsFromRows(null).length === 0)
t('one quote only', followUpsFor(all, ['a']).length === 2)
t('several versions together', followUpsFor(all, ['a', 'b']).length === 3)
t('no follow-up, no words', followUpLabel([], now) === '')
t('more than one', followUpLabel(followUpsFor(all, ['a']), now) === 'Followed up 2 times, last 7 Dec', followUpLabel(followUpsFor(all, ['a']), now))
t('an older year says so', followUpLabel(followUpsFor(all, ['b']), now) === 'Followed up 2 Nov 2025', followUpLabel(followUpsFor(all, ['b']), now))

t('first name', greetingName('Joe Bloggs') === 'Joe')
t('a title keeps the surname', greetingName('Mrs Smith') === 'Mrs Smith')
t('no name', greetingName('  ') === 'there')

const m = followUpMessage({ customerName: 'Joe Bloggs', address: '5 Oak Road, Chalfont\nSL2 3SU', sentOn: new Date(2026, 10, 3) })
t('greets them', m.startsWith('Hi Joe,\n\n'))
t('says when and where', m.includes('sent you on 3 November for the works at 5 Oak Road.'), m)
t('asks about next steps', m.includes('next steps'))
t('nothing known about when or where', followUpMessage({ customerName: 'Joe' }).includes('the quotation we sent you.'))

t('subject', followUpSubject({ companyName: 'Small Build', quoteRef: 'QT-1', address: '5 Oak Road\nSL2' }) === 'Small Build: Following up on your quotation (QT-1) for 5 Oak Road')
t('plain subject', followUpSubject({}) === 'Your Builder: Following up on your quotation')

const html = buildFollowUpEmail({ company: 'Small Build', quoteRef: 'QT-1', jobType: 'Rear Extension', jobAddress: '5 Oak Road', total: '£100.00', message: 'Hi Joe,\n\nHow are you getting on?\nLet us know.', attached: true, portalUrl: 'https://x/portal' })
t('each paragraph', html.includes('Hi Joe,</p>') && html.includes('How are you getting on?<br>Let us know.</p>'))
t('shows the quote and price', html.includes('QT-1') && html.includes('£100.00'))
t('says it is attached', html.includes('attached again'))
t('has the portal button', html.includes('https://x/portal'))
const plain = buildFollowUpEmail({ company: 'S', jobType: 'J', message: 'Hello', attached: false })
t('no attachment, no notice', !plain.includes('attached again'))
t('no link, no button', !plain.includes('View your quote online'))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
