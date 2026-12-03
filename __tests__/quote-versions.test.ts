/**
 * An older version of a quote is shown to the client as replaced, and cannot be approved.
 *
 * Run with:   npx tsx __tests__/quote-versions.test.ts
 */
import { readFileSync } from 'fs'
import { versionInfo, nextVersion, baseRef, type VersionedQuote } from '../lib/quote-versions'
import { clientSafeQuoteRow } from '../lib/client-safe-quote'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const q = (id: string, ref: string, versionNumber: number, status = 'sent', parentQuoteId: string | null = null, savedDate = '01/12/2026'): VersionedQuote => ({ id, ref, versionNumber, status, parentQuoteId, savedDate })
const replaced = (list: VersionedQuote[]) => [...versionInfo(list)].filter(([, v]) => v.superseded).map(([id]) => id).sort().join()

t('one quote on its own is neither replaced nor part of a series', JSON.stringify(versionInfo([q('a', 'QT-1', 1)]).get('a')) === JSON.stringify({ version: 1, inSeries: false, current: false, superseded: false }))
t('a sent v2 replaces v1', replaced([q('a', 'QT-1', 1), q('b', 'QT-1-v2', 2, 'sent', 'a')]) === 'a' && versionInfo([q('a', 'QT-1', 1), q('b', 'QT-1-v2', 2, 'sent', 'a')]).get('b')!.current)
t('a version the client has not been sent replaces nothing', replaced([q('a', 'QT-1', 1)]) === '')
t('an old chain (v3 pointing at v2, which was never sent) still replaces v1', replaced([q('a', 'QT-1', 1), q('c', 'QT-1-v2-v3', 3, 'sent', 'b')]) === 'a')
t('an approved quote stays approved when a later one is sent', replaced([q('a', 'QT-1', 1, 'accepted'), q('b', 'QT-1-v2', 2, 'sent', 'a')]) === '')
t('a declined newer version still replaces the older one', replaced([q('a', 'QT-1', 1), q('b', 'QT-1-v2', 2, 'declined', 'a')]) === 'a')
t('two with the same number: the later date wins', replaced([q('b', 'QT-1-v2', 2, 'sent', 'a', '01/12/2026'), q('c', 'QT-1-v2', 2, 'sent', 'a', '02/12/2026')]) === 'b')
t('two unrelated quotes that happen to share a ref are left alone', replaced([q('a', 'QT-1', 1), q('z', 'QT-1', 1, 'sent', null, '05/12/2026')]) === '')
t('different quotes are not mixed', replaced([q('a', 'QT-1', 1), q('b', 'QT-2-v2', 2, 'sent', 'x')]) === '')

t('the next version is one past the highest, off the first ref', JSON.stringify(nextVersion('QT-1', [{ ref: 'QT-1', version_number: 1 }, { ref: 'QT-1-v2', version_number: 2 }])) === '{"number":3,"ref":"QT-1-v3"}')
t('from a version, no QT-1-v2-v3', nextVersion('QT-1-v2', [{ ref: 'QT-1-v2', version_number: 2 }]).ref === 'QT-1-v3' && baseRef('QT-1-v2-v3') === 'QT-1')
t('a first copy is v2', nextVersion('QT-9', [{ ref: 'QT-9', version_number: null }]).ref === 'QT-9-v2')

const safe = clientSafeQuoteRow({ id: 'b', ref: 'QT-1-v2', status: 'sent', version_number: 2, parent_quote_id: 'a', phases: [] })!
const ctx = readFileSync('contexts/PortalContext.tsx', 'utf8')
t('the version and parent reach the portal', safe.version_number === 2 && safe.parent_quote_id === 'a' && ctx.includes('versionNumber: r.version_number') && ctx.includes('parentQuoteId: r.parent_quote_id'))
const page = readFileSync('app/(portal)/portal/(dash)/quotes/page.tsx', 'utf8')
t('a replaced quote cannot be approved', /!versions\.get\(selectedQuote\.id\)\?\.superseded\s*&& canClientApproveQuote/.test(page) && readFileSync('components/PortalQuoteDetailsModal.tsx', 'utf8').includes('&& !outOfDate && !superseded'))
const route = readFileSync('app/api/quotes/create-version/route.ts', 'utf8')
t('a new version keeps the payment plan, notes, view and expiry', ['payment_plan', 'scope_notes', 'client_view', 'expiry_days', 'title'].every(k => route.includes(`'${k}'`)))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
