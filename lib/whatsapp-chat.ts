// A WhatsApp "Export chat" read into messages, and a later export added to what a job already holds. Pure, so it can be tested; no imports.
// iPhone writes "[12/03/2026, 14:05:33] Name: words", Android "12/03/2026, 14:05 - Name: words". A line with no date belongs to the message above it.
// Times are kept as written on the phone (no time zone). Dates are read day first, unless the export itself shows it is month first.

export interface ChatMedia {
  /** the file's name in the chat */
  name: string
  /** its name inside the export, while importing (never saved) */
  file?: string
  size?: number
  /** where it is kept, inside the job's chat folder; none when the file was not in the export */
  path?: string
}
export interface ChatMessage {
  /** 'YYYY-MM-DDTHH:MM' */
  at: string
  who: string
  text: string
  /** a notice from WhatsApp itself (someone added, encryption) rather than a person's message */
  system?: boolean
  /** a photo or file the export left out */
  omitted?: boolean
  media?: ChatMedia
}

const IOS = /^\[(\d{1,2})[/.](\d{1,2})[/.](\d{2,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?(?:\s*([ap])\.?\s?m\.?)?\]\s?(.*)$/i
const ANDROID = /^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?(?:\s*([ap])\.?\s?m\.?)?\s+-\s(.*)$/i
const OMITTED = /^(<media omitted>|(image|video|audio|sticker|gif|document|contact card) omitted)$/i
const EDITED = /\s*<this message was edited>$/i

// WhatsApp puts invisible direction marks and narrow spaces in its exports
const clean = (line: string) => line.replace(/[‎‏‪-‮⁦-⁩﻿]/g, '').replace(/[  ]/g, ' ').replace(/\r$/, '')

/** iPhone numbers its attachments by their place in the export ("00000012-PHOTO-…"), so the number changes from one export to the next */
export const mediaName = (file: string) => file.trim().replace(/^\d{8}-(?=\D)/, '')

export function parseChat(raw: string): ChatMessage[] {
  const heads: { a: number; b: number; y: number; h: number; min: number; half: string; body: string }[] = []
  for (const rawLine of raw.split('\n')) {
    const line = clean(rawLine)
    const m = IOS.exec(line) ?? ANDROID.exec(line)
    if (m) heads.push({ a: +m[1], b: +m[2], y: +m[3] < 100 ? 2000 + +m[3] : +m[3], h: +m[4], min: +m[5], half: (m[6] ?? '').toLowerCase(), body: m[7] })
    else if (heads.length) heads[heads.length - 1].body += '\n' + line
  }
  const monthFirst = heads.some(x => x.b > 12) && !heads.some(x => x.a > 12)
  const two = (n: number) => String(n).padStart(2, '0')

  return heads.map(x => {
    const day = monthFirst ? x.b : x.a
    const month = monthFirst ? x.a : x.b
    const hour = x.half ? (x.h % 12) + (x.half === 'p' ? 12 : 0) : x.h
    const at = `${x.y}-${two(month)}-${two(day)}T${two(hour)}:${two(x.min)}`
    const body = x.body.replace(/\n+$/, '')
    const said = /^([^:\n]{1,80}?):(?:[ \t]|(?=\n)|$)([\s\S]*)$/.exec(body)
    // no "Name:" (or a colon that is inside a changed group name) is a notice from WhatsApp itself
    if (!said || /["“]/.test(said[1])) return { at, who: '', text: body.trim(), system: true }
    const who = said[1].trim()
    let text = said[2].trim()
    if (/^messages and calls are end-to-end encrypted/i.test(text)) return { at, who: '', text, system: true }
    if (OMITTED.test(text)) return { at, who, text: '', omitted: true }
    let file = ''
    const ios = /<attached:\s*([^>\n]+)>/i.exec(text)
    const android = /^(.+?\.[a-z0-9]{2,5}) \(file attached\)/i.exec(text)
    if (ios) { file = ios[1].trim(); text = (text.slice(0, ios.index) + text.slice(ios.index + ios[0].length)).trim() }
    else if (android) { file = android[1].trim(); text = text.slice(android[0].length).trim() }
    return file ? { at, who, text, media: { name: mediaName(file), file } } : { at, who, text }
  })
}

const wordsKey = (m: ChatMessage) => `${m.at}|${m.text.replace(EDITED, '')}|${m.media?.name ?? ''}`
const fullKey = (m: ChatMessage) => `${m.who}|${wordsKey(m)}`

export interface Merged {
  messages: ChatMessage[]
  /** messages that were not here before */
  added: ChatMessage[]
  /** how many already here were recognised in the new export */
  matched: number
}

/**
 * The job's messages plus a new export's. A message already here is not added twice (two identical ones in the same minute stay two);
 * one whose sender's name has since changed on the exporting phone is still recognised; and a photo missing from an earlier export is filled in.
 */
export function mergeMessages(have: ChatMessage[], incoming: ChatMessage[]): Merged {
  const messages = have.map(m => ({ ...m }))
  const used = new Set<number>()
  const index = (key: (m: ChatMessage) => string) => {
    const map = new Map<string, number[]>()
    messages.forEach((m, i) => { const k = key(m); const l = map.get(k); if (l) l.push(i); else map.set(k, [i]) })
    return map
  }
  const byFull = index(fullKey)
  const byWords = index(wordsKey)
  const take = (list: number[] | undefined) => {
    const i = list?.find(n => !used.has(n))
    if (i !== undefined) used.add(i)
    return i
  }
  const fill = (i: number, from: ChatMessage) => {
    const m = messages[i]
    if (from.media && (m.omitted || !m.media?.path)) {
      m.media = { ...from.media }
      delete m.omitted
      if (!m.text) m.text = from.text
    }
  }

  let rest = incoming.filter(m => { const i = take(byFull.get(fullKey(m))); if (i !== undefined) fill(i, m); return i === undefined })
  rest = rest.filter(m => { const i = take(byWords.get(wordsKey(m))); if (i !== undefined) fill(i, m); return i === undefined })
  // the same photo, left out of one export and included in the other
  rest = rest.filter(m => {
    if (!m.media && !m.omitted) return true
    const i = messages.findIndex((h, n) => !used.has(n) && h.at === m.at && h.who === m.who && (m.media ? !!h.omitted : !!h.media))
    if (i < 0) return true
    used.add(i)
    fill(i, m)
    return false
  })

  const added = rest.map(m => ({ ...m }))
  const all = [...messages, ...added]
  // by time; a stable sort keeps the order within one minute
  all.sort((a, b) => a.at.localeCompare(b.at))
  return { messages: all, added, matched: used.size }
}

/** A saved chat read back: anything that is not a sound message is left out. */
export function cleanMessages(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((r: unknown) => {
    const m = r as Partial<ChatMessage> | null
    if (!m || typeof m.at !== 'string' || typeof m.who !== 'string' || typeof m.text !== 'string') return []
    const media = m.media && typeof m.media.name === 'string'
      ? { name: m.media.name, ...(typeof m.media.path === 'string' && /^media\/[^/\\]+$/.test(m.media.path) ? { path: m.media.path } : {}), ...(typeof m.media.size === 'number' ? { size: m.media.size } : {}) }
      : undefined
    return [{ at: m.at, who: m.who, text: m.text, ...(m.system ? { system: true } : {}), ...(m.omitted ? { omitted: true } : {}), ...(media ? { media } : {}) }]
  })
}

/** The messages as a spreadsheet. A cell that would run as a formula is made plain text: the words come from other people. */
export function chatCsv(messages: ChatMessage[]): string {
  const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`
  const rows = messages.map(m => [
    `${m.at.slice(8, 10)}/${m.at.slice(5, 7)}/${m.at.slice(0, 4)}`,
    m.at.slice(11, 16),
    m.system ? 'WhatsApp' : m.who,
    m.omitted && !m.text ? '(photo or file not included)' : m.text,
    m.media?.name ?? '',
  ].map(cell).join(','))
  return '﻿' + ['Date,Time,Who,Message,File', ...rows].join('\r\n')
}

export const MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic',
  pdf: 'application/pdf', mp4: 'video/mp4', mov: 'video/quicktime', '3gp': 'video/3gpp', opus: 'audio/ogg', ogg: 'audio/ogg', m4a: 'audio/mp4', mp3: 'audio/mpeg',
}
export const extOf = (name: string) => (/\.([a-z0-9]{1,5})$/i.exec(name)?.[1] ?? '').toLowerCase()
