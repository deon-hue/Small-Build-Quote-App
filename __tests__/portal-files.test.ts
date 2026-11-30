// npx tsx __tests__/portal-files.test.ts
import { readFileSync } from 'fs'
import { startsShown, isShownToClient, groupPortalFiles, countFiles, type PortalFile } from '../lib/portal-files'

let passed = 0
let failed = 0
function check(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed++; return }
  failed++
  console.log(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`)
}

// where a file starts
check('a photo starts hidden', startsShown('photo', 'image/jpeg'), false)
check('a plan starts shown, even as a picture', startsShown('plan', 'image/png'), true)
check('a PDF document starts shown', startsShown('document', 'application/pdf'), true)
check('a Word document starts shown', startsShown('document', 'application/msword'), true)
check('a picture left tagged Document starts hidden', startsShown('document', 'image/png'), false)
check('no tag, a picture', startsShown(null, 'image/jpeg'), false)
check('no tag, a PDF', startsShown(undefined, 'application/pdf'), true)
check('a contract is never shown here', startsShown('contract', 'application/pdf'), false)

// the tick wins
check('ticked photo', isShownToClient({ category: 'photo', showToClient: true }), true)
check('unticked plan', isShownToClient({ category: 'plan', showToClient: false }), false)
check('not chosen: a photo', isShownToClient({ category: 'photo', showToClient: null }), false)
check('not chosen: a plan', isShownToClient({ category: 'plan', showToClient: null }), true)
check('column not there yet: by kind', isShownToClient({ category: 'document', mimeType: 'application/pdf' }), true)
check('a contract cannot be ticked', isShownToClient({ category: 'contract', showToClient: true }), false)

// grouping
const f = (id: string, fileName: string, fileSize = 100): PortalFile => ({ id, fileName, fileSize, mimeType: 'image/png', category: 'photo', label: '', url: 'u' })
const groups = groupPortalFiles(
  [{ id: 'j1', title: 'Rear Extension', subtitle: '1 Road', files: [f('a', 'Front.png'), f('b', 'plan.pdf', 5)] }, { id: 'j2', title: 'Loft', files: [] }],
  [{ id: 'q1', title: 'Rear Extension', subtitle: 'Quote QT-1', files: [f('c', 'front.png'), f('d', 'front.png', 999), f('e', 'extra.png')] }, { id: 'q2', title: 'Other', files: [f('g', 'plan.pdf', 5)] }],
)
check('jobs first, empty ones left out, a quote with only copies left out', groups.map(g => g.key), ['job:j1', 'quote:q1'])
check('a file already under the job is not listed again; a different size is another file', groups[1].files.map(x => x.id), ['d', 'e'])
check('the subtitle', [groups[0].subtitle, groups[1].subtitle], ['1 Road', 'Quote QT-1'])
check('the count', countFiles(groups), 4)
check('nothing to show', groupPortalFiles([], []), [])

// the database functions must say the same as the app
const sql = readFileSync('supabase/portal-file-visibility.sql', 'utf8')
const rule = (a: string) => `COALESCE(${a}.show_to_client, ${a}.category = 'plan' OR (${a}.category IS DISTINCT FROM 'photo' AND COALESCE(${a}.mime_type, '') NOT LIKE 'image/%'))`
check('job files are filtered in the database', sql.includes(rule('a')), true)
check('quote files are filtered in the database', sql.includes(rule('d')), true)
check('contracts are left out in the database', sql.includes("a.category IS DISTINCT FROM 'contract'"), true)
check('both functions mark what they hand over', (sql.match(/'shown',\s+true/g) ?? []).length, 2)

console.log(`${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
