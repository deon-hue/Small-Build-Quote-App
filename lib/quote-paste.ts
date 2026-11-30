// Pictures (and PDFs) pasted onto a quote's Attachments with Ctrl+V or the Paste button (components/QuoteAttachments.tsx): what is taken, what each is called and how it is tagged.
// Pure rules only, tested in __tests__/quote-paste.test.ts.

import { nameForPasted } from './lead-files'
import type { AttachmentCategory } from './types'

export type PasteCategory = Exclude<AttachmentCategory, 'contract'>

/** what the quote's own file store accepts (supabase/phase9.sql) */
const OK_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/tiff', 'image/bmp', 'application/pdf'])

/** what a browser calls a picture that has no name of its own */
const NO_NAME = /^(image|pasted)\.(png|jpe?g|gif|webp|bmp|tiff?)$/i

export interface PastedFile { name: string; type: string }
export interface PasteTake { index: number; name: string; category: PasteCategory }

/** Which of the pasted files go on the quote. A picture is tagged Photo and, if it has no name of its own, is named for the date and time (never the same name as one already there);
 *  a PDF keeps its name and takes the tag chosen in the box. Anything else is named in `refused`. */
export function planPaste(files: PastedFile[], existingNames: string[], chosen: PasteCategory, now = new Date()): { take: PasteTake[]; refused: string[] } {
  const used = new Set(existingNames)
  const take: PasteTake[] = []
  const refused: string[] = []
  files.forEach((f, index) => {
    const type = (f.type || '').toLowerCase()
    if (!OK_TYPES.has(type)) { refused.push(f.name || 'That file'); return }
    let name = f.name || ''
    if (!name || NO_NAME.test(name)) {
      let n = 1
      do { name = nameForPasted('', type, n++, now) } while (used.has(name))
    }
    used.add(name)
    take.push({ index, name, category: type.startsWith('image/') ? 'photo' : chosen })
  })
  return { take, refused }
}
