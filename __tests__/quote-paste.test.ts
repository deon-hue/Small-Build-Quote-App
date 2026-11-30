// npx tsx __tests__/quote-paste.test.ts
import { planPaste } from '../lib/quote-paste'

let passed = 0
let failed = 0
function check(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed++; return }
  failed++
  console.log(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`)
}

const now = new Date(2026, 10, 30, 14, 5)
const png = { name: 'image.png', type: 'image/png' }

check('a pasted screenshot is named and tagged Photo', planPaste([png], [], 'document', now), { take: [{ index: 0, name: 'Pasted picture 30-11 14.05.png', category: 'photo' }], refused: [] })
check('a picture with no name', planPaste([{ name: '', type: 'image/jpeg' }], [], 'plan', now).take[0], { index: 0, name: 'Pasted picture 30-11 14.05.jpg', category: 'photo' })
check('the Paste button name', planPaste([{ name: 'pasted.png', type: 'image/png' }], [], 'document', now).take[0].name, 'Pasted picture 30-11 14.05.png')
check('two at once get two names', planPaste([png, png], [], 'document', now).take.map(t => t.name), ['Pasted picture 30-11 14.05.png', 'Pasted picture 30-11 14.05 (2).png'])
check('never the name of one already there', planPaste([png], ['Pasted picture 30-11 14.05.png', 'Pasted picture 30-11 14.05 (2).png'], 'document', now).take[0].name, 'Pasted picture 30-11 14.05 (3).png')
check('a picture with its own name keeps it', planPaste([{ name: 'front elevation.jpg', type: 'image/jpeg' }], [], 'document', now).take[0], { index: 0, name: 'front elevation.jpg', category: 'photo' })
check('a PDF keeps its name and takes the chosen tag', planPaste([{ name: 'drawings.pdf', type: 'application/pdf' }], [], 'plan', now).take[0], { index: 0, name: 'drawings.pdf', category: 'plan' })
check('a Word file is refused, the picture still taken', planPaste([{ name: 'letter.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }, png], [], 'document', now), { take: [{ index: 1, name: 'Pasted picture 30-11 14.05.png', category: 'photo' }], refused: ['letter.docx'] })
check('a file of no kind and no name', planPaste([{ name: '', type: '' }], [], 'document', now), { take: [], refused: ['That file'] })
check('an iPhone HEIC is not accepted by the quote store', planPaste([{ name: 'IMG_1.heic', type: 'image/heic' }], [], 'photo', now).refused, ['IMG_1.heic'])
check('nothing pasted', planPaste([], [], 'document', now), { take: [], refused: [] })

console.log(`${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
