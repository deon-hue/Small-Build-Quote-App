/**
 * A quote's "valid until" date runs from the day it is sent, and can be changed quote by quote.
 * Run with:   npx tsx __tests__/quote-expiry.test.ts
 */
import { quoteDates, longDate, daysToStore, validUntilOnSending, isQuoteExpired, notSentYet, toDateBox, fromDateBox, chosenDate } from '../lib/quote-dates'
let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const now = new Date(2026, 11, 10, 15, 30)   // 10 December 2026, mid-afternoon
const old = { savedDate: '01/12/2026', expiryDays: null }
const day = (d: Date) => toDateBox(d)

t('draft and pending have not been sent', notSentYet('draft') && notSentYet('pending') && !notSentYet('sent') && !notSentYet('accepted') && !notSentYet(undefined))
t('not sent yet reads 30 days from today, not from when it was made', day(quoteDates({ ...old, status: 'pending' }, now).validUntil) === '2027-01-09')
t('not sent yet ignores an old number of days', day(quoteDates({ ...old, expiryDays: 5, status: 'draft' }, now).validUntil) === '2027-01-09')
t('a quote written long ago is not expired before it is sent', !isQuoteExpired({ savedDate: '01/01/2026', status: 'pending' }, now) && !quoteDates({ savedDate: '01/01/2026', status: 'draft' }, now).expired)

// sending it
const until = validUntilOnSending({ ...old, status: 'pending' }, now)
t('sent today: 30 days from today', day(until) === '2027-01-09', day(until))
const stored = daysToStore(old, until, now)
t('stored as days from the day it was made', stored === 39, stored)
const sent = { ...old, status: 'sent', expiryDays: stored }
t('reads back as the same date, weeks later too', day(quoteDates(sent, now).validUntil) === '2027-01-09' && day(quoteDates(sent, new Date(2027, 0, 5)).validUntil) === '2027-01-09')
t('issued stays the day it was made', longDate(quoteDates(sent, now).issued) === '1 December 2026')

// sending again
t('sent again: 30 days from the new day', day(validUntilOnSending(sent, new Date(2026, 11, 20))) === '2027-01-19')
t('sending again never shortens an extension', day(validUntilOnSending({ ...sent, expiryDays: 120 }, now)) === '2027-03-31')
t('a run out quote starts again', day(validUntilOnSending({ savedDate: '01/06/2026', status: 'sent' }, now)) === '2027-01-09')

// expiry
t('good on its last day', !isQuoteExpired(sent, new Date(2027, 0, 9, 23)))
t('expired the day after', isQuoteExpired(sent, new Date(2027, 0, 10, 1)))
t('an accepted quote is never shown as expired', !isQuoteExpired({ savedDate: '01/01/2026', status: 'accepted' }, now))
t('a declined one still can be', isQuoteExpired({ savedDate: '01/01/2026', status: 'declined' }, now))

// clock changes (UK: 29 March and 25 October 2026)
for (const [saved, to] of [['28/03/2026', new Date(2026, 3, 27)], ['20/10/2026', new Date(2026, 10, 19)], ['31/12/2026', new Date(2027, 0, 30)]] as const) {
  const n = daysToStore({ savedDate: saved }, to, now)
  t('whole days across ' + saved, n === 30 && day(quoteDates({ savedDate: saved, expiryDays: n, status: 'sent' }, now).validUntil) === day(to), n)
}

// the date box
t('date box there and back', day(fromDateBox('2027-02-28')!) === '2027-02-28')
t('nonsense and impossible dates refused', fromDateBox('') === null && fromDateBox('2027-02-30') === null && fromDateBox('12/01/2027') === null)
t('must be after today', chosenDate('2026-12-10', now) === null && chosenDate('2026-12-01', now) === null && chosenDate('2026-12-11', now) !== null)
t('not a half typed year or a far off one', chosenDate('0002-01-01', now) === null && chosenDate('2099-01-01', now) === null)

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
