// Putting a WhatsApp export onto a job, and reading the job's chat back. Everything is files in the job's own storage folder (no database table):
//   chat-<time>.json   the messages        export-<time>.txt   the chat exactly as exported        media/<size>_<name>   photos, videos, voice notes, documents
// The storage here cannot overwrite a file, so a new chat file is written and only THEN are the ones it was built from removed: a failure part way loses nothing.

import { readZip } from './zip-read'
import { parseChat, mergeMessages, cleanMessages, extOf, MIME, type ChatMessage } from './whatsapp-chat'

/** The job's chat folder. Every path is relative to it; `list` gives the names in it ('') or in 'media', ALL of them, and throws if it cannot be sure. */
export interface ChatStore {
  list(sub: '' | 'media'): Promise<string[]>
  put(path: string, data: Blob): Promise<void>
  get(path: string): Promise<Blob>
  remove(paths: string[]): Promise<void>
  /** short-lived links for showing pictures */
  urls(paths: string[]): Promise<Record<string, string>>
}

export interface ChatImport { at: string; added: number }
export interface JobChat { messages: ChatMessage[]; imports: ChatImport[]; /** the chat files this was read from */ files: string[] }

/** the storage bucket's limit for one file */
export const MAX_FILE = 50 * 1024 * 1024

const CHAT_FILE = /^chat-\d+\.json$/

export async function loadChat(store: ChatStore): Promise<JobChat> {
  const files = (await store.list('')).filter(n => CHAT_FILE.test(n)).sort()
  let messages: ChatMessage[] = []
  const imports: ChatImport[] = []
  // more than one only if a save was interrupted, or two people added at once: all of them count. A file that cannot be read stops everything, so nothing is replaced by less.
  for (const file of files) {
    const doc = JSON.parse(await (await store.get(file)).text()) as { messages?: unknown; imports?: ChatImport[] }
    if (!Array.isArray(doc.messages)) throw new Error('The saved chat on this job could not be read.')
    const part = cleanMessages(doc.messages)
    messages = messages.length ? mergeMessages(messages, part).messages : part
    for (const i of doc.imports ?? []) if (i && typeof i.at === 'string' && !imports.some(x => x.at === i.at)) imports.push({ at: i.at, added: Number(i.added) || 0 })
  }
  imports.sort((a, b) => a.at.localeCompare(b.at))
  return { messages, imports, files }
}

interface Entry { name: string; size: number; blob(): Promise<Blob> }
const base = (name: string) => name.split(/[\\/]/).pop() ?? name
const safe = (name: string) => name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80)
// the bucket takes these types; anything else (video, voice notes) goes in as a plain file and is given its type again when opened
const UPLOAD_AS = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'application/pdf'])
const typed = (data: Blob, name: string) => {
  const mime = MIME[extOf(name)] ?? ''
  return new Blob([data], { type: UPLOAD_AS.has(mime) ? mime : 'application/octet-stream' })
}

export interface ImportPreview {
  /** what was picked, for the person to check it is the right group */
  from: string
  total: number
  added: number
  people: string[]
  first: string
  last: string
  /** the job already has a chat and NOTHING in this export is in it: most likely another job's group */
  unrelated: boolean
}
export interface ImportResult { cancelled?: boolean; added: number; saved: number; missing: number; tooBig: number; failed: number }

export async function importExport(
  store: ChatStore,
  picked: File[],
  confirm: (p: ImportPreview) => boolean,
  progress: (text: string) => void = () => {},
): Promise<ImportResult> {
  progress('Reading the export…')
  const entries: Entry[] = []
  let from = picked[0]?.name ?? ''
  for (const f of picked) {
    if (/\.zip$/i.test(f.name)) { entries.push(...await readZip(f)); from = f.name }
    else entries.push({ name: f.name, size: f.size, blob: async () => f })
  }

  // the chat itself is a .txt: the one WhatsApp names, else whichever .txt reads as a chat with the most messages (a .txt can also be an attachment)
  const texts = entries.filter(e => /\.txt$/i.test(e.name))
  const named = texts.filter(e => /^(_chat|whatsapp chat.*)\.txt$/i.test(base(e.name)))
  let chat: { entry: Entry; raw: string; messages: ChatMessage[] } | null = null
  for (const entry of named.length ? named : texts) {
    const raw = await (await entry.blob()).text()
    const messages = parseChat(raw)
    if (messages.length && (!chat || messages.length > chat.messages.length)) chat = { entry, raw, messages }
  }
  if (!chat) throw new Error('No WhatsApp chat was found in what you picked. On your phone, open the group, choose Export chat, and pick the file it makes.')
  if (/^whatsapp chat/i.test(base(chat.entry.name))) from = base(chat.entry.name)

  const inExport = new Map(entries.filter(e => e !== chat.entry).map(e => [base(e.name).toLowerCase(), e]))
  const wanted = new Map<string, Entry>()
  const missingFiles = new Set<string>()
  const bigFiles = new Set<string>()
  for (const m of chat.messages) {
    if (!m.media) continue
    const e = inExport.get((m.media.file ?? m.media.name).toLowerCase())
    delete m.media.file
    if (!e) { missingFiles.add(m.media.name); continue }
    m.media.size = e.size
    if (e.size > MAX_FILE) { bigFiles.add(m.media.name); continue }
    m.media.path = `media/${e.size}_${safe(m.media.name)}`
    wanted.set(m.media.path, e)
  }

  progress('Checking what the job already has…')
  const had = await loadChat(store)
  const merged = mergeMessages(had.messages, chat.messages)
  const people = [...new Set(chat.messages.filter(m => !m.system).map(m => m.who))]
  const ok = confirm({
    from,
    total: chat.messages.length,
    added: merged.added.length,
    people,
    first: chat.messages[0].at,
    last: chat.messages[chat.messages.length - 1].at,
    unrelated: had.messages.length > 0 && merged.matched === 0,
  })
  if (!ok) return { cancelled: true, added: 0, saved: 0, missing: 0, tooBig: 0, failed: 0 }

  const there = new Set((await store.list('media')).map(n => `media/${n}`))
  const todo = [...new Set(merged.messages.flatMap(m => (m.media?.path && !there.has(m.media.path) && wanted.has(m.media.path) ? [m.media.path] : [])))]
  let saved = 0
  const failed = new Set<string>()
  for (let i = 0; i < todo.length; i++) {
    progress(`Saving photo or file ${i + 1} of ${todo.length}…`)
    try {
      const e = wanted.get(todo[i])!
      await store.put(todo[i], typed(await e.blob(), todo[i]))
      saved++
    } catch { failed.add(todo[i]) }
  }
  // a file that did not go up is left out of the record, so adding the same export again tries it again
  for (const m of merged.messages) if (m.media?.path && failed.has(m.media.path)) delete m.media.path

  progress('Saving the messages…')
  const now = Date.now()
  await store.put(`export-${now}.txt`, new Blob([chat.raw], { type: 'application/octet-stream' }))
  const doc = { version: 1, messages: merged.messages, imports: [...had.imports, { at: new Date(now).toISOString(), added: merged.added.length }] }
  await store.put(`chat-${now}.json`, new Blob([JSON.stringify(doc)], { type: 'application/octet-stream' }))
  if (had.files.length) await store.remove(had.files).catch(() => { /* left over chat files are read and folded in next time */ })

  return { added: merged.added.length, saved, missing: missingFiles.size, tooBig: bigFiles.size, failed: failed.size }
}

/** Takes the whole chat off a job (the wrong group added, say). The chat files go first, so a failure never leaves messages pointing at removed photos. */
export async function removeChat(store: ChatStore): Promise<void> {
  const top = await store.list('')
  const media = (await store.list('media')).map(n => `media/${n}`)
  const chats = top.filter(n => CHAT_FILE.test(n))
  if (chats.length) await store.remove(chats)
  const rest = [...top.filter(n => !CHAT_FILE.test(n) && /^export-\d+\.txt$/.test(n)), ...media]
  for (let i = 0; i < rest.length; i += 100) await store.remove(rest.slice(i, i + 100))
}
