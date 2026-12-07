/**
 * The ready-written emails on a lead.
 * Run with:   npx tsx __tests__/lead-emails.test.ts
 */
import { leadEmails, jobWords, lastSentOf } from '../lib/lead-emails'
import { checkSendInput, emailParagraphs } from '../lib/sent-items'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

t('the job is named', jobWords('Rear Extension') === 'your rear extension')
t('or not, when it says nothing', jobWords('') === 'your project' && jobWords('Other') === 'your project' && jobWords('Not sure yet') === 'your project' && jobWords(undefined) === 'your project')

const all = leadEmails('Loft Conversion')
t('the thank you says what was asked for', all[0].body === 'Thank you very much for your enquiry about your loft conversion. We have received it and we will be with you soon.', all[0].body)
t('each has its own subject, so a sent one can be recognised', new Set(all.map(e => e.subject.toLowerCase())).size === all.length)
t('no greeting or sign off: the email adds them', all.every(e => !/^(hi|hello|dear)\b/i.test(e.body) && !/(kind regards|many thanks|yours)/i.test(e.body)))
t('each can be sent as it is', all.every(e => checkSendInput({ leadId: '11111111-2222-3333-4444-555555555555', subject: e.subject, body: e.body, files: [], showInPortal: false }, 'u').ok))
t('greeted once', emailParagraphs({ firstName: 'Jo', body: all[1].body })[0] === 'Hi Jo,')
t('turning a job down is not chasing it', all.filter(e => !e.inTouch).map(e => e.id).join() === 'decline')

const last = lastSentOf(all, [
  { subject: 'Thank you for your enquiry', sentAt: '2026-12-01T09:00:00Z', channel: 'email' },
  { subject: 'thank you for your enquiry ', sentAt: '2026-12-05T09:00:00Z', channel: 'email' },
  { subject: 'Just checking in', sentAt: '2026-12-06T09:00:00Z', channel: 'whatsapp' },
])
t('the latest time it went, by email only', last.thanks === '2026-12-05T09:00:00Z' && !last.checkin && !last.decline, last)
console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
