// A job's WhatsApp chat: reading the phone's export, adding a later one, and saving. Run: npx tsx __tests__/whatsapp-chat.test.ts
import { deflateRawSync } from 'node:zlib'
import { parseChat, mergeMessages, cleanMessages, chatCsv } from '../lib/whatsapp-chat'
import { readZip } from '../lib/zip-read'
import { buildZip } from './whatsapp-zip'
import { importExport, loadChat, removeChat, type ChatStore, type ImportPreview } from '../lib/whatsapp-import'

let failed = 0
function eq(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) !== JSON.stringify(want)) { failed++; console.log(`FAIL ${name}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`) }
}

// the invisible marks and narrow spaces are written as escapes so they can be seen here
const IOS = [
  '[12/03/2026, 08:01:05] 5 Oak Road: ‎Messages and calls are end-to-end encrypted. No one outside of this chat can read them.',
  '[12/03/2026, 14:05:33] Sam Sparks: Board is in.',
  'Second line of the same message',
  '‎[12/03/2026, 14:06:00] Deon: ‎<attached: 00000003-PHOTO-2026-03-12-14-06-00.jpg>',
  '[13/03/2026, 2:07:11 PM] ~ Mrs Jones: ‎image omitted',
  '[13/03/2026, 14:08:00] Deon: Price is: £50',
].join('\r\n')
const ANDROID = [
  '12/03/2026, 08:01 - Messages and calls are end-to-end encrypted. Tap to learn more.',
  '12/03/2026, 08:02 - Deon added Sam',
  '12/03/2026, 08:03 - Deon changed the subject to "Job: 5 Oak Road"',
  '12/03/2026, 14:05 - Sam Sparks: ok',
  '12/03/2026, 14:05 - Sam Sparks: ok',
  '12/03/2026, 2:06 pm - Deon: IMG-20260312-WA0001.jpg (file attached)',
  'the new wall',
  '13/03/2026, 09:00 - Jo: <Media omitted>',
  '13/03/2026, 12:00 am - Jo: midnight',
].join('\n')

const ios = parseChat(IOS)
eq('ios: count', ios.length, 5)
eq('ios: notice', [ios[0].system, ios[0].who], [true, ''])
eq('ios: two lines', ios[1].text, 'Board is in.\nSecond line of the same message')
eq('ios: photo, number taken off its name', ios[2].media, { name: 'PHOTO-2026-03-12-14-06-00.jpg', file: '00000003-PHOTO-2026-03-12-14-06-00.jpg' })
eq('ios: 12 hour and left out', [ios[3].at, ios[3].who, ios[3].omitted], ['2026-03-13T14:07', '~ Mrs Jones', true])
eq('ios: a colon in the words', ios[4].text, 'Price is: £50')

const android = parseChat(ANDROID)
eq('android: notices', android.slice(0, 3).map(m => m.system), [true, true, true])
eq('android: repeats kept', android.filter(m => m.text === 'ok').length, 2)
eq('android: photo with caption', [android[5].at, android[5].text, android[5].media?.name], ['2026-03-12T14:06', 'the new wall', 'IMG-20260312-WA0001.jpg'])
eq('android: left out', android[6].omitted, true)
eq('android: midnight', android[7].at, '2026-03-13T00:00')
eq('month first when the export shows it', parseChat('3/25/26, 9:00 - A: x\n3/4/26, 9:00 - A: y').map(m => m.at.slice(0, 10)), ['2026-03-25', '2026-03-04'])
eq('not a chat', parseChat('Just a shopping list\nmilk'), [])

// a later export
const later = parseChat(ANDROID + '\n14/03/2026, 07:00 - Sam Sparks: ok')
const m1 = mergeMessages(android, later)
eq('merge: only the new one', [m1.added.length, m1.messages.length], [1, android.length + 1])
eq('merge: same export twice adds nothing', mergeMessages(android, parseChat(ANDROID)).added.length, 0)
eq('merge: sender renamed on the phone', mergeMessages(android, parseChat(ANDROID.replace(/Sam Sparks/g, 'Sam (electrician)'))).added.length, 0)
const filled = mergeMessages(android, parseChat(ANDROID.replace('<Media omitted>', 'IMG-20260313-WA0002.jpg (file attached)')))
const nine = filled.messages.find(m => m.at === '2026-03-13T09:00')!
eq('merge: a photo left out before is filled in', [filled.added.length, nine.media?.name, nine.omitted], [0, 'IMG-20260313-WA0002.jpg', undefined])
eq('merge: and not doubled the other way round', mergeMessages(filled.messages, android).added.length, 0)
eq('merge: a different chat shares nothing', mergeMessages(android, parseChat('01/01/2026, 10:00 - X: other job')).matched, 0)

eq('clean: rubbish left out, odd paths dropped', cleanMessages([null, 5, { at: 'a', who: 'b', text: 'c', media: { name: 'x', path: '../../secret' } }]), [{ at: 'a', who: 'b', text: 'c', media: { name: 'x' } }])
eq('csv: a formula is made plain text', chatCsv([{ at: '2026-03-12T14:05', who: 'X', text: '=HYPERLINK("a")' }]).split('\r\n')[1], '"12/03/2026","14:05","X","\'=HYPERLINK(""a"")",""')

class Fake implements ChatStore {
  files = new Map<string, Blob>()
  failPut = ''
  failList = false
  async list(sub: '' | 'media') {
    if (this.failList) throw new Error('no signal')
    return [...this.files.keys()].filter(k => (sub ? k.startsWith('media/') : !k.includes('/'))).map(k => k.replace(/^media\//, ''))
  }
  async put(path: string, data: Blob) {
    if (this.failPut && path.startsWith(this.failPut)) throw new Error('upload failed')
    if (this.files.has(path)) throw new Error('already there')
    this.files.set(path, data)
  }
  async get(path: string) { const f = this.files.get(path); if (!f) throw new Error('gone'); return f }
  async remove(paths: string[]) { for (const p of paths) this.files.delete(p) }
  async urls() { return {} }
  names(start: string) { return [...this.files.keys()].filter(k => k.startsWith(start)) }
}
const tick = () => new Promise(r => setTimeout(r, 5))
const file = (name: string, content: string) => new File([content], name)

async function main() {
  // the zip reader, with a deflated entry as a phone makes it
  const zip = buildZip([{ name: '_chat.txt', data: Buffer.from(IOS), deflate: deflateRawSync(Buffer.from(IOS)) }, { name: '00000003-PHOTO-2026-03-12-14-06-00.jpg', data: Buffer.from('JPEGBYTES') }])
  const entries = await readZip(zip)
  eq('zip: names', entries.map(e => e.name), ['_chat.txt', '00000003-PHOTO-2026-03-12-14-06-00.jpg'])
  eq('zip: deflated text back', await (await entries[0].blob()).text(), IOS)
  eq('zip: stored bytes back', await (await entries[1].blob()).text(), 'JPEGBYTES')
  await readZip(new Blob(['not a zip'])).then(() => eq('zip: rubbish refused', 'read', 'refused'), () => {})

  const store = new Fake()
  let seen: ImportPreview | null = null
  const yes = (p: ImportPreview) => { seen = p; return true }
  const cancelled = await importExport(store, [new File([zip], 'WhatsApp Chat - 5 Oak Road.zip')], () => false)
  eq('import: saying no saves nothing', [cancelled.cancelled, store.files.size], [true, 0])

  const first = await importExport(store, [new File([zip], 'WhatsApp Chat - 5 Oak Road.zip')], yes)
  eq('import: from the zip', [first.added, first.saved, first.missing], [5, 1, 0])
  eq('import: what the person was told', [seen!.from, seen!.total, seen!.unrelated, seen!.people], ['WhatsApp Chat - 5 Oak Road.zip', 5, false, ['Sam Sparks', 'Deon', '~ Mrs Jones']])
  eq('import: files kept', [store.names('chat-').length, store.names('export-').length, store.names('media/')], [1, 1, ['media/9_PHOTO-2026-03-12-14-06-00.jpg']])
  eq('import: the photo keeps its type', store.files.get('media/9_PHOTO-2026-03-12-14-06-00.jpg')!.type, 'image/jpeg')

  await tick()
  const again = await importExport(store, [new File([zip], 'x.zip')], yes)
  eq('import: the same again adds nothing', [again.added, again.saved, store.names('chat-').length, (await loadChat(store)).messages.length], [0, 0, 1, 5])

  // another job's group by mistake is pointed out
  await tick()
  await importExport(store, [file('WhatsApp Chat with 9 Elm.txt', '01/01/2026, 10:00 - X: other job')], p => { seen = p; return false })
  eq('import: wrong group warned', seen!.unrelated, true)

  // Android: loose files, one that fails to upload, one not exported
  const and = new Fake()
  const text = '12/03/2026, 14:06 - Deon: IMG-1.jpg (file attached)\n12/03/2026, 14:07 - Deon: VID-2.mp4 (file attached)\n12/03/2026, 14:08 - Deon: notes.txt (file attached)\n12/03/2026, 14:09 - Deon: GONE.pdf (file attached)'
  const loose = [file('WhatsApp Chat with 5 Oak Road.txt', text), file('IMG-1.jpg', 'aaa'), file('VID-2.mp4', 'bbbb'), file('notes.txt', 'just notes')]
  and.failPut = 'media/4_VID'
  const a1 = await importExport(and, loose, yes)
  eq('android: one failed, one missing', [a1.added, a1.saved, a1.failed, a1.missing], [4, 2, 1, 1])
  eq('android: the failed one is not claimed', (await loadChat(and)).messages[1].media, { name: 'VID-2.mp4', size: 4 })
  and.failPut = ''
  await tick()
  const a2 = await importExport(and, loose, yes)
  eq('android: tried again', [a2.added, a2.saved, (await loadChat(and)).messages[1].media?.path], [0, 1, 'media/4_VID-2.mp4'])

  // a save that fails part way loses nothing
  await tick()
  and.failPut = 'chat-'
  await importExport(and, [file('_chat.txt', text + '\n13/03/2026, 10:00 - Deon: more')], yes).then(() => eq('failed save reported', 'ok', 'error'), () => {})
  and.failPut = ''
  eq('failed save: old chat still whole', (await loadChat(and)).messages.length, 4)
  // if what is there cannot be read, nothing is replaced
  and.failList = true
  await importExport(and, [file('_chat.txt', text)], yes).then(() => eq('no list, no save', 'ok', 'error'), () => {})
  and.failList = false
  eq('no list: untouched', and.names('chat-').length, 1)

  // two chat files left behind are read together and folded into one
  and.files.set('chat-1.json', new Blob([JSON.stringify({ messages: [{ at: '2026-01-01T09:00', who: 'A', text: 'left over' }] })]))
  eq('two files: both count', (await loadChat(and)).messages.length, 5)
  await tick()
  await importExport(and, [file('_chat.txt', text)], yes)
  eq('two files: folded', [and.names('chat-').length, (await loadChat(and)).messages.length], [1, 5])

  await importExport(and, [file('photo.jpg', 'x')], yes).then(() => eq('no chat refused', 'ok', 'error'), e => eq('no chat: says how', /Export chat/.test((e as Error).message), true))

  await removeChat(and)
  eq('remove: everything gone', and.files.size, 0)

  if (failed) { console.log(`${failed} failed`); process.exit(1) }
  console.log('whatsapp chat: all passed')
}
void main()
