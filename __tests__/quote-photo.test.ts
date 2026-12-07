// The property photo is left out when the app opens (lib/quote-photo.ts). These checks are the guard against the two ways that could go wrong:
// a save wiping a photo that was never fetched, and a column added to quotes but forgotten from the start-up list. Run: npx tsx __tests__/quote-photo.test.ts
import fs from 'fs'
import { QUOTE_LIST_COLUMNS, photoFromRow, photoToWrite } from '../lib/quote-photo'
import { unpublishedSignature, serialiseUnpublishedDraft, parseUnpublishedDraft, draftValues, shouldOfferUnpublishedDraft, MAX_DRAFT_PHOTO_CHARS, type QuoteEditValues } from '../lib/unpublished-quote'

let failed = 0, passed = 0
const check = (name: string, ok: boolean) => { if (ok) passed++; else { failed++; console.log('FAIL ' + name) } }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

// what a save writes
for (const next of [undefined, '']) check(`never fetched, saved with ${JSON.stringify(next)}: nothing written`, same(photoToWrite(next, undefined), {}))
check('fetched, saved without the photo: nothing written', same(photoToWrite(undefined, 'data:A'), {}))
check('unchanged: nothing written', same(photoToWrite('data:A', 'data:A'), {}))
check('unchanged and none: nothing written', same(photoToWrite('', ''), {}))
check('a new photo is written', same(photoToWrite('data:B', 'data:A'), { photo: 'data:B' }))
check('a first photo is written', same(photoToWrite('data:B', ''), { photo: 'data:B' }))
check('a photo chosen before the old one arrived is written', same(photoToWrite('data:B', undefined), { photo: 'data:B' }))
check('Remove Photo is written', same(photoToWrite('', 'data:A'), { photo: '' }))

// reading a row
check('read without the column: not fetched', photoFromRow({ id: 'q' }) === undefined)
check('read with an empty column: none', photoFromRow({ photo: null }) === '')
check('read with a photo', photoFromRow({ photo: 'data:A' }) === 'data:A')

// the start-up list
const columns = QUOTE_LIST_COLUMNS.split(',')
check('the photo is not in the start-up list', !columns.includes('photo'))
const app = fs.readFileSync('contexts/AppContext.tsx', 'utf8').replace(/\r\n/g, '\n')
const reader = app.slice(app.indexOf('const quoteFromRow ='), app.indexOf('export function AppProvider'))
const read = new Set([...[...reader.matchAll(/\br\.([a-z_]+)/g)].map(m => m[1]), ...[...reader.matchAll(/'([a-z_]+)' in r\b/g)].map(m => m[1])])
check('the row reader was found', read.size > 15)
for (const c of read) check(`column "${c}" read from a quote is in the start-up list`, columns.includes(c))
check('quotes are never loaded with every column except as the fallback', (app.match(/from\('quotes'\)\.select\('\*'\)/g) ?? []).length === 1 && app.includes("select(QUOTE_LIST_COLUMNS)"))
const update = app.slice(app.indexOf('const updateQuote = useCallback'), app.indexOf('const loadQuotePhoto = useCallback'))
check('updateQuote writes the photo only through photoToWrite', update.includes('photoToWrite(q.photo') && update.includes('...photo,') && !/photo: q\.photo/.test(update))
const editor = fs.readFileSync('app/(app)/new-quote/page.tsx', 'utf8')
check('the editor never turns a missing photo into an empty one on a save', !/photo: q\.photo \|\| ''/.test(editor) && !editor.includes('setPhoto(q.photo'))

// unpublished changes to a sent quote
const base: QuoteEditValues = { phases: [], custName: 'A', custAddr: '', custEmail: '', custPhone: '', jobType: 'Other', jobTitle: '', markup: 15, vatOn: true, scope: 's' }
check('fetching the photo is not a change', unpublishedSignature(base) === unpublishedSignature({ ...base, photo: undefined }))
check('a new photo is a change', unpublishedSignature(base) !== unpublishedSignature({ ...base, photo: 'data:B' }))
check('removing the photo is a change', unpublishedSignature(base) !== unpublishedSignature({ ...base, photo: '' }))
const kept = parseUnpublishedDraft(serialiseUnpublishedDraft({ ...base, scope: 'new', photo: 'data:B' }))!
check('the safety copy keeps a new photo', draftValues(base, kept).photo === 'data:B')
const untouched = parseUnpublishedDraft(serialiseUnpublishedDraft({ ...base, scope: 'new' }))!
check('a copy with the photo untouched leaves it untouched', draftValues(base, untouched).photo === undefined && draftValues(base, untouched).scope === 'new')
const big = parseUnpublishedDraft(serialiseUnpublishedDraft({ ...base, photo: 'x'.repeat(MAX_DRAFT_PHOTO_CHARS + 1) }))!
check('a photo too big for storage is left out, not emptied', draftValues(base, big).photo === undefined)
const old = parseUnpublishedDraft(JSON.stringify({ at: '2026-12-01T10:00:00.000Z', data: { ...base, photo: '' } }))!
check('a copy from before this change can never remove the photo', draftValues(base, old).photo === undefined)
check('and is not offered for the photo alone', !shouldOfferUnpublishedDraft(base, old))

console.log(failed ? `${failed} FAILED, ${passed} passed` : `all ${passed} passed`)
if (failed) process.exit(1)
