/**
 * contract-scope-page.ts — puts the quote's full Scope of Works onto the FMB contract.
 *
 * The template's "Works provided" box is a single line about 270pt wide (it holds roughly 60 characters), so a real
 * scope of works — several lines or paragraphs — cannot be typed into it and ends up cut off or missing. When the
 * scope doesn't fit on that one line, the box says "see the Scope of Works schedule" and the whole scope is printed
 * on a numbered "Schedule 1 — Scope of Works" page added after the contract, which the contract then refers to.
 * A short one-line scope still goes straight into the box, as before.
 *
 * The quote's phase descriptions (lib/contract-phases.ts) can follow as a schedule of their own: "Schedule 2 - Description of Works", or Schedule 1 when
 * there is no scope text at all. They carry no prices.
 */

import { PDFDocument, PDFFont, StandardFonts, rgb } from 'pdf-lib'
import { toPdfSafeText } from './pdf-text'

/** Printable width (points) of the template's "Works provided" box, minus a little padding, at 9pt */
const BOX_WIDTH_PT = 262
const BOX_FONT_PT = 9

export const SCOPE_BOX_POINTER = 'See Schedule 1 - Scope of Works (at the end of this contract)'
export const BOTH_BOX_POINTER = 'See Schedules 1 and 2 (at the end of this contract)'
export const WORKS_BOX_POINTER = 'See Schedule 1 - Description of Works (end of contract)'

/** Does this scope fit on the contract's single "Works provided" line? */
export function scopeFitsBox(scope: string, font: PDFFont): boolean {
  const text = toPdfSafeText(scope).trim()
  if (!text) return true
  if (text.includes('\n')) return false
  return font.widthOfTextAtSize(text, BOX_FONT_PT) <= BOX_WIDTH_PT
}

/** Word-wraps one paragraph to a width. A word longer than the line is broken by character so nothing is ever lost. */
export function wrapParagraph(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = []
  let line = ''
  const push = () => { lines.push(line); line = '' }
  for (const word of text.split(' ')) {
    if (word === '') { continue }
    const attempt = line ? line + ' ' + word : word
    if (font.widthOfTextAtSize(attempt, size) <= maxWidth) { line = attempt; continue }
    if (line) push()
    if (font.widthOfTextAtSize(word, size) <= maxWidth) { line = word; continue }
    let chunk = ''
    for (const ch of word) {
      if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth) { lines.push(chunk); chunk = ch } else chunk += ch
    }
    line = chunk
  }
  if (line || lines.length === 0) push()
  return lines
}

/** Adds the schedule page(s) to the end of the document: the scope of works (with any agreed changes) and/or the phase descriptions. Returns how many pages were added. */
export async function appendScopeSchedule(
  pdf: PDFDocument,
  scope: string,
  header: { clientName?: string; site?: string; builderName?: string },
  changes = '',                  // dated notes on changes agreed after the quote was accepted; printed under the scope
  descriptions = '',             // the works phase by phase (a whole line **like this** is a heading)
): Promise<number> {
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const first = pdf.getPage(0)
  const { width: W, height: H } = first.getSize()
  const MARGIN = 56, BODY = 10.5, LEAD = 15
  const textWidth = W - MARGIN * 2
  const before = pdf.getPageCount()

  const paragraphs = toPdfSafeText(scope).split('\n').map(p => p.trim())
  const changeParagraphs = toPdfSafeText(changes).split('\n').map(p => p.trim())
  const hasChanges = changeParagraphs.some(p => p !== '')
  const hasScope = paragraphs.some(p => p !== '') || hasChanges
  const works = toPdfSafeText(descriptions).split('\n').map(p => p.trim())
  const hasWorks = works.some(p => p !== '')
  if (!hasScope && !hasWorks) return 0
  let page = pdf.addPage([W, H])
  let y = H - MARGIN
  /** the schedule being written, for the heading on its further pages */
  let current = ''

  const title = (t: string, size: number) => { page.drawText(t, { x: MARGIN, y, size, font: bold, color: rgb(0.1, 0.12, 0.13) }); y -= size + 8 }
  const nextPage = () => { page = pdf.addPage([W, H]); y = H - MARGIN; title(`${current} (continued)`, 12); y -= 6 }
  const meta = [
    header.builderName ? `Builder: ${header.builderName}` : '',
    header.clientName ? `Client: ${header.clientName}` : '',
    header.site ? `Site: ${header.site.split('\n').join(', ')}` : '',
  ].filter(Boolean).map(toPdfSafeText)
  const startSchedule = (name: string) => {
    current = name
    title(name, 17)
    for (const m of meta) for (const l of wrapParagraph(m, font, 9.5, textWidth)) { page.drawText(l, { x: MARGIN, y, size: 9.5, font, color: rgb(0.35, 0.38, 0.4) }); y -= 13 }
    page.drawLine({ start: { x: MARGIN, y: y + 2 }, end: { x: W - MARGIN, y: y + 2 }, thickness: 0.6, color: rgb(0.7, 0.72, 0.74) })
    y -= 16
  }
  const note = (t: string) => {
    for (const l of wrapParagraph(t, font, 9, textWidth)) {
      if (y < MARGIN) nextPage()
      page.drawText(l, { x: MARGIN, y, size: 9, font, color: rgb(0.35, 0.38, 0.4) }); y -= 12
    }
    y -= 6
  }

  const writeParagraphs = (list: string[]) => {
    for (const para of list) {
      if (para === '') { y -= LEAD * 0.5; continue }
      const heading = para.length > 4 && para.startsWith('**') && para.endsWith('**')
      const face = heading ? bold : font
      if (heading && y < MARGIN + LEAD * 2) nextPage()   // a heading is never left alone at the foot of a page
      for (const l of wrapParagraph(heading ? para.slice(2, -2) : para, face, BODY, textWidth)) {
        if (y < MARGIN) nextPage()            // next page; carries the schedule's name so each page stands alone when printed
        page.drawText(l, { x: MARGIN, y, size: BODY, font: face, color: rgb(0.1, 0.12, 0.13) })
        y -= LEAD
      }
      y -= heading ? 1 : 4
    }
  }

  if (hasScope) {
    startSchedule('Schedule 1 - Scope of Works')
    writeParagraphs(paragraphs)

    if (hasChanges) {
      y -= 14
      if (y < MARGIN + 60) nextPage()
      title('Changes agreed to the scope', 13)
      page.drawText('Agreed after the original scope of works above was accepted. Where they differ, these changes apply.', { x: MARGIN, y, size: 9, font, color: rgb(0.35, 0.38, 0.4) })
      y -= 18
      writeParagraphs(changeParagraphs)
    }
    if (hasWorks) { y -= 10; note('The works are described phase by phase in Schedule 2.') }
  }

  if (hasWorks) {
    if (hasScope) { page = pdf.addPage([W, H]); y = H - MARGIN }
    startSchedule(`Schedule ${hasScope ? 2 : 1} - Description of Works`)
    note(`The works included in the price, phase by phase.${hasChanges ? ' Where the changes agreed to the scope in Schedule 1 differ, those changes apply.' : ''}`)
    writeParagraphs(works)
  }
  return pdf.getPageCount() - before
}
