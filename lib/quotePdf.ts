/**
 * quotePdf.ts — pure Node.js, zero React dependency
 *
 * Generates a professional A4 quote PDF using pdf-lib.
 * Called only by /api/generate-quote-pdf (server route).
 *
 * Returns a Buffer containing the PDF bytes.
 */

import { PDFDocument, PDFFont, rgb, StandardFonts, PDFPage } from 'pdf-lib'
import type { Quote, Settings } from './types'
import { calcPhaseSell, VAT, quoteDiscount } from './utils'
import { VIEW_FLAGS, asQuoteView, clientQuoteSections } from './client-quote-view'
import { quoteDates } from './quote-dates'
import type { QuoteView } from './types'
import { PRODUCT_NAME } from './product-config'
import { toPdfSafeText } from './pdf-text'
import { companyLegalParts } from './company-legal'
import { parseScope } from './scope-format'
import { visiblePlan, monthlyTotals } from './payment-plan'
import { planDiscountLines, planIntro, planLines } from './payment-plan-html'

// ── Colour helpers ────────────────────────────────────────────────────────────

// Same brand as the HTML quote, the website and the emails (lib/email-layout.ts): lime accents on white, slate for the dark bars.
const C = {
  charcoal:   rgb(0.118, 0.161, 0.231),   // #1e293b  slate: table header, totals bar, footer
  moss:       rgb(0.478, 0.71, 0.2),      // #7ab533  lime (header rule, monogram, scope border)
  white:      rgb(1, 1, 1),
  headerBg:   rgb(0.973, 0.98, 0.973),    // #f8faf8  header band
  cream:      rgb(0.973, 0.98, 0.988),    // #f8fafc  info grid / alternate rows / terms
  lightBlue:  rgb(0.91, 0.925, 0.941),    // #e8ecf0  (phase row)
  muted:      rgb(0.392, 0.455, 0.545),   // #64748b
  body:       rgb(0.118, 0.125, 0.133),   // #1e2022
  border:     rgb(0.886, 0.91, 0.941),    // #e2e8f0
  footerText: rgb(0.75, 0.78, 0.82),      // light grey on the slate footer
}

// ── A4 layout constants ───────────────────────────────────────────────────────

const A4_W = 595.28
const A4_H = 841.89
const MARGIN = 40
const CONTENT_W = A4_W - MARGIN * 2

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtGBP(n: number): string {
  return '£' + n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function dateStr(d: Date): string {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** Makes text safe for the PDF's standard fonts. Dashes, curly quotes, bullets, € and £ ARE drawable (Windows-1252) and are kept — an
 *  earlier version turned every en/em dash into a "?" ("Phase 1 ? Groundworks"). Symbols that can't be drawn become a plain-text equivalent
 *  (<=, ->, Yes…) or "?". See lib/pdf-text.ts. */
function safe(s: string | undefined | null): string {
  return toPdfSafeText(
    (s ?? '')
      .replace(/[\x00-\x1F\x7F]/g, ' ')
      .replace(/±/g, '+/-')
      .replace(/×/g, 'x')
      .replace(/÷/g, '/'),
  ).trim()
}

/** Word-wrap a string to max `width` points using the given font at `size` */
async function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number
): Promise<string[]> {
  const words = text.split(' ')
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const test = current ? `${current} ${word}` : word
    const w = font.widthOfTextAtSize(test, size)
    if (w > maxWidth && current) {
      lines.push(current)
      current = word
    } else {
      current = test
    }
  }
  if (current) lines.push(current)
  return lines
}

// ── PDF builder ───────────────────────────────────────────────────────────────

export async function buildQuotePdf(
  quote: Quote,
  settings: Settings,
  opts: {
    quoteView?: QuoteView
    showScope?: boolean
    showPaymentTerms?: boolean
  } = {},
): Promise<Buffer> {
  const quoteView        = asQuoteView(opts.quoteView)
  const showScope        = opts.showScope        ?? true
  const showPaymentTerms = opts.showPaymentTerms ?? true
  // what each view shows is decided in lib/client-quote-view.ts, the same for the portal and the online quote
  const flags = VIEW_FLAGS[quoteView]
  const co = settings
  const qMkp = quote.markup || 0
  const qVat = quote.vatIncluded
  const dates = quoteDates(quote)

  const sub = quote.phases.reduce((s, p) => s + calcPhaseSell(p, qMkp), 0)
  const discount = quoteDiscount(quote).exVat   // the customer discount from the payment plan, before VAT
  const net = sub - discount                    // what VAT is charged on
  const vat = qVat ? net * VAT : 0
  const total = net + vat

  // ── Create document and embed fonts ──────────────────────────────────────
  const pdfDoc = await PDFDocument.create()
  pdfDoc.setTitle(`Quote ${quote.ref || ''} — ${quote.customer.name || ''}`)
  pdfDoc.setAuthor(co.name || PRODUCT_NAME)
  pdfDoc.setCreator(`${PRODUCT_NAME} Quote Builder`)

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const fontBold    = await pdfDoc.embedFont(StandardFonts.HelveticaBold)

  // ── Page management ───────────────────────────────────────────────────────
  let page = pdfDoc.addPage([A4_W, A4_H])
  let y = A4_H  // current Y position (pdf-lib origin is bottom-left)

  function newPage() {
    drawFooter(page)
    page = pdfDoc.addPage([A4_W, A4_H])
    y = A4_H - 20
    return page
  }

  function ensureSpace(needed: number) {
    if (y - needed < 50) newPage()
  }

  // ── Drawing helpers ───────────────────────────────────────────────────────

  function drawRect(
    pg: PDFPage,
    x: number, py: number, w: number, h: number,
    fillColor: ReturnType<typeof rgb>,
    borderColor?: ReturnType<typeof rgb>,
  ) {
    pg.drawRectangle({
      x, y: py, width: w, height: h,
      color: fillColor,
      borderColor,
      borderWidth: borderColor ? 0.5 : 0,
    })
  }

  function drawText(
    pg: PDFPage,
    text: string,
    x: number, py: number,
    size: number,
    font: PDFFont,
    color: ReturnType<typeof rgb> = C.body,
    maxWidth?: number,
  ): number {
    // Clamp to max width by truncating
    let s = safe(text)
    if (maxWidth) {
      while (s.length > 0 && font.widthOfTextAtSize(s, size) > maxWidth) {
        s = s.slice(0, -1)
      }
      if (s !== safe(text)) s += '…'
    }
    pg.drawText(s, { x, y: py, size, font, color })
    return font.widthOfTextAtSize(s, size)
  }

  // ── Header ────────────────────────────────────────────────────────────────
  const HEADER_H = 70
  drawRect(page, 0, A4_H - HEADER_H, A4_W, HEADER_H, C.headerBg)
  drawRect(page, 0, A4_H - HEADER_H, A4_W, 3, C.moss)               // lime rule under the header
  y = A4_H - HEADER_H

  // The company's logo (PNG or JPEG), else a lime square with its initial, then name + tagline
  let MONO = 40
  let logoDrawn = false
  const logo = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(co.logo ?? '')
  if (logo) {
    try {
      const bytes = Buffer.from(logo[2], 'base64')
      const img = logo[1].toLowerCase() === 'png' ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes)
      const scale = Math.min(110 / img.width, 48 / img.height)
      page.drawImage(img, { x: MARGIN, y: y + (HEADER_H - img.height * scale) / 2, width: img.width * scale, height: img.height * scale })
      MONO = img.width * scale
      logoDrawn = true
    } catch { /* a picture that cannot be read: the initial below */ }
  }
  if (!logoDrawn) {
    const initial = (safe(co.name || 'B').charAt(0) || 'B').toUpperCase()
    drawRect(page, MARGIN, y + 15, MONO, MONO, C.moss)
    const initW = fontBold.widthOfTextAtSize(initial, 20)
    drawText(page, initial, MARGIN + (MONO - initW) / 2, y + 15 + 12, 20, fontBold, C.white)
  }
  const NAME_X = MARGIN + MONO + 12
  drawText(page, safe(co.name || 'Your Company'), NAME_X, y + 38, 18, fontBold, C.body, CONTENT_W - MONO - 140)
  drawText(page, safe(co.tagline || 'Building Extensions & Renovations').toUpperCase(), NAME_X, y + 22, 7.5, fontRegular, C.muted, CONTENT_W - MONO - 140)

  // Quote ref (right side)
  const refLabel = 'QUOTATION'
  const refVal   = safe(quote.ref || 'DRAFT')
  const refValW  = fontBold.widthOfTextAtSize(refVal, 16)
  drawText(page, refLabel, A4_W - MARGIN - refValW - 2, y + 22, 7.5, fontRegular, C.muted)
  drawText(page, refVal, A4_W - MARGIN - refValW, y + 36, 16, fontBold, C.body)

  y -= 20  // gap below header

  // ── Info grid ─────────────────────────────────────────────────────────────
  const INFO_H = 86
  drawRect(page, MARGIN, y - INFO_H, CONTENT_W, INFO_H, C.cream)
  const col = CONTENT_W / 3
  const infoData: [string, string][][] = [
    [
      ['QUOTE REFERENCE', safe(quote.ref || '—')],
      ['DATE ISSUED',     dateStr(dates.issued)],
      ['VALID UNTIL',     dateStr(dates.validUntil)],
    ],
    [
      ['PREPARED FOR',  safe(quote.customer.name || '—')],
      ['PROPERTY',      safe(quote.customer.address || '—')],
      ['JOB TYPE',      safe(quote.jobType)],
    ],
    [
      ['COMPANY',  safe(co.name || '—')],
      ...(co.phone ? [['PHONE', safe(co.phone)] as [string, string]] : []),
      ...(co.email ? [['EMAIL', safe(co.email)] as [string, string]] : []),
    ],
  ]
  const infoCols = infoData.map((_, i) => MARGIN + i * col + 10)
  for (let c = 0; c < infoData.length; c++) {
    let iy = y - 12
    for (const [label, value] of infoData[c]) {
      drawText(page, label, infoCols[c], iy, 6.5, fontBold, C.muted, col - 14)
      iy -= 11
      drawText(page, value, infoCols[c], iy, 8.5, fontRegular, C.body, col - 14)
      iy -= 14
    }
  }
  y -= INFO_H + 14

  // ── Running text: wraps, keeps its own lines, and carries on to the next page ──
  /** One line of a shaded block (the shade is drawn line by line, so a block can cross a page) */
  function shadedLine(text: string, font: PDFFont, size: number, lineH: number, bg: ReturnType<typeof rgb>, bar: ReturnType<typeof rgb> | null, color = C.body) {
    ensureSpace(lineH)
    drawRect(page, MARGIN, y - lineH, CONTENT_W, lineH, bg)
    if (bar) drawRect(page, MARGIN, y - lineH, 3, lineH, bar)
    if (text) drawText(page, text, MARGIN + 10, y - lineH + 3.5, size, font, color)
    y -= lineH
  }
  async function paragraphs(text: string, x: number, width: number, size: number, color: ReturnType<typeof rgb>, lineH: number) {
    for (const para of text.split('\n')) {
      if (!para.trim()) { y -= lineH / 2; continue }
      for (const l of await wrapText(safe(para), fontRegular, size, width)) {
        ensureSpace(lineH)
        drawText(page, l, x, y - size, size, fontRegular, color)
        y -= lineH
      }
    }
  }

  // ── Scope of works, in full (it used to print the section headings only, so exclusions never reached the client) ──
  if (showScope && quote.scope?.trim()) {
    const bg = rgb(0.973, 0.98, 0.949)
    ensureSpace(60)
    shadedLine('', fontRegular, 8.5, 6, bg, C.moss)
    shadedLine('SCOPE OF WORKS', fontBold, 6.5, 13, bg, C.moss, rgb(0.353, 0.541, 0.125))
    for (const block of parseScope(quote.scope)) {
      if (block.kind === 'blank') { shadedLine('', fontRegular, 8.5, 6, bg, C.moss); continue }
      const text = safe(block.segs.map(x => x.text).join(''))
      if (!text) continue
      const heading = block.kind === 'line' && block.segs.every(x => x.bold)
      const font = heading ? fontBold : fontRegular
      const bullet = block.kind === 'bullet'
      const lines = await wrapText(text, font, 8.5, CONTENT_W - (bullet ? 38 : 24))
      if (heading) ensureSpace(30)   // a heading never sits alone at the foot of a page
      for (let i = 0; i < lines.length; i++) {
        shadedLine(bullet ? '' : lines[i], font, 8.5, 12, bg, C.moss)
        if (bullet) {
          if (i === 0) drawText(page, '•', MARGIN + 12, y + 3.5, 8.5, fontRegular, C.body)
          drawText(page, lines[i], MARGIN + 22, y + 3.5, 8.5, fontRegular, C.body)
        }
      }
    }
    shadedLine('', fontRegular, 8.5, 7, bg, C.moss)
    y -= 14
  }

  // ── Changes to the scope (agreed after acceptance) — a second box under the original scope ──
  if (showScope && quote.scopeNotes?.trim()) {
    const bg = rgb(1, 0.992, 0.961), bar = rgb(0.878, 0.69, 0.125)
    ensureSpace(50)
    shadedLine('', fontRegular, 8.5, 6, bg, bar)
    shadedLine('CHANGES TO THE SCOPE', fontBold, 6.5, 13, bg, bar, rgb(0.541, 0.416, 0.063))
    for (const para of quote.scopeNotes.trim().split(/\n+/)) {
      for (const l of await wrapText(safe(para), fontRegular, 8.5, CONTENT_W - 24)) shadedLine(l, fontRegular, 8.5, 12, bg, bar)
    }
    shadedLine('', fontRegular, 8.5, 7, bg, bar)
    y -= 14
  }

  // ── The phases — left out entirely for 'total_only' ──
  if (flags.phases) {
    ensureSpace(70)
    drawText(page, `${flags.lines ? 'FULL BREAKDOWN OF WORKS' : 'SUMMARY OF WORKS'} — ${safe(quote.jobType).toUpperCase()}`, MARGIN, y, 7.5, fontBold, C.charcoal)
    y -= 8
    page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + CONTENT_W, y }, thickness: 1.5, color: C.charcoal })
    y -= 6
    if (qVat && (flags.mainPrices || flags.linePrices)) {
      drawText(page, 'Prices shown against the work exclude VAT; VAT is added below.', MARGIN, y - 7, 7, fontRegular, C.muted)
      y -= 14
    }

    const RIGHT = MARGIN + CONTENT_W - 6
    const rightText = (text: string, size: number, font: PDFFont, color: ReturnType<typeof rgb>, baseline: number) =>
      drawText(page, text, RIGHT - font.widthOfTextAtSize(safe(text), size), baseline, size, font, color)
    const QTY_X = MARGIN + CONTENT_W - 170

    for (const section of clientQuoteSections(quote, quoteView)) {
      if (section.heading) {
        ensureSpace(70)
        y -= 6
        drawRect(page, MARGIN, y - 18, CONTENT_W, 18, C.charcoal)
        drawText(page, safe(`${section.heading.number}. ${section.heading.name}`.toUpperCase()), MARGIN + 6, y - 12, 8.5, fontBold, C.white, CONTENT_W - 110)
        if (section.heading.price !== null) rightText(fmtGBP(section.heading.price), 8.5, fontBold, C.white, y - 12)
        y -= 18
      }
      for (const s of section.subs) {
        if (s.room) {
          ensureSpace(60)
          drawText(page, safe(s.room), MARGIN + 6, y - 12, 8, fontBold, C.muted, CONTENT_W - 12)
          y -= 16
        }
        ensureSpace(40)
        y -= 4
        drawText(page, safe(`${s.number}. ${s.name}`), MARGIN + 6, y - 10, 8.5, fontBold, C.charcoal, CONTENT_W - 110)
        if (s.price !== null) rightText(fmtGBP(s.price), 8.5, fontBold, C.charcoal, y - 10)
        y -= 15
        if (s.description) await paragraphs(s.description, MARGIN + 6, CONTENT_W - 12, 8.5, C.body, 11.5)
        if (s.detail) { y -= 3; await paragraphs(s.detail, MARGIN + 6, CONTENT_W - 12, 7.5, C.muted, 10) }

        for (const group of s.groups) {
          ensureSpace(34)
          y -= 5
          drawText(page, group.label.toUpperCase(), MARGIN + 6, y - 8, 6.5, fontBold, rgb(0.353, 0.541, 0.125))
          y -= 11
          for (const line of group.lines) {
            const width = (flags.linePrices ? QTY_X : MARGIN + CONTENT_W - 90) - MARGIN - 20
            const descLines = await wrapText(safe(line.desc || '—'), fontRegular, 8, width)
            const noteLines = line.notes ? await wrapText(safe(line.notes), fontRegular, 7, width) : []
            const rowH = descLines.length * 10 + noteLines.length * 9 + 4
            ensureSpace(rowH + 2)
            let ry = y - 9
            const qty = line.qty !== undefined && line.qty !== null ? `${line.qty} ${line.unit || ''}`.trim() : ''
            if (qty) drawText(page, safe(qty), flags.linePrices ? QTY_X : MARGIN + CONTENT_W - 80, ry, 8, fontRegular, C.muted, 78)
            if (flags.linePrices) rightText(fmtGBP(line.sell), 8, fontRegular, C.body, ry)
            for (const l of descLines) { drawText(page, l, MARGIN + 12, ry, 8, fontRegular, C.body); ry -= 10 }
            for (const l of noteLines) { drawText(page, l, MARGIN + 12, ry, 7, fontRegular, C.muted); ry -= 9 }
            page.drawLine({ start: { x: MARGIN + 6, y: y - rowH }, end: { x: MARGIN + CONTENT_W, y: y - rowH }, thickness: 0.4, color: C.border })
            y -= rowH
          }
        }
        y -= 6
        page.drawLine({ start: { x: MARGIN, y: y + 2 }, end: { x: MARGIN + CONTENT_W, y: y + 2 }, thickness: 0.4, color: C.border })
      }
    }

    y -= 10
  }

  // ── Totals box ────────────────────────────────────────────────────────────
  const TOTALS_W = 220
  const TOTALS_X = MARGIN + CONTENT_W - TOTALS_W
  const TROW_H   = 16

  if (!flags.phases) {
    // 'total_only': grand total only — no subtotal breakdown
    const vatNote = qVat ? ' (inc. VAT)' : ' (ex-VAT)'
    ensureSpace(TROW_H + 20)
    drawRect(page, TOTALS_X, y - TROW_H - 2, TOTALS_W, TROW_H + 2, C.charcoal)
    drawText(page, `GRAND TOTAL${vatNote}`, TOTALS_X + 6, y - 13, 10, fontBold, C.white)
    const totalStr = fmtGBP(total)
    drawText(page, totalStr, TOTALS_X + TOTALS_W - fontBold.widthOfTextAtSize(totalStr, 10) - 6, y - 13, 10, fontBold, C.white)
    y -= TROW_H + 16
  } else {
    // 'full' / 'phases': subtotal rows then total bar
    const totalsRows: [string, string][] = [
      ['Subtotal (ex-VAT)', fmtGBP(sub)],
      ...(discount > 0.004 ? [['Customer discount', '-' + fmtGBP(discount)] as [string, string]] : []),
      ...(qVat ? [['VAT (20%)', fmtGBP(vat)] as [string, string]] : [['* VAT not included', ''] as [string, string]]),
    ]
    ensureSpace(TROW_H * (totalsRows.length + 1) + 20)
    for (const [label, value] of totalsRows) {
      page.drawLine({ start: { x: TOTALS_X, y: y - TROW_H }, end: { x: TOTALS_X + TOTALS_W, y: y - TROW_H }, thickness: 0.4, color: C.border })
      drawText(page, label, TOTALS_X + 6, y - 11, 8.5, fontRegular, C.body)
      if (value) drawText(page, value, TOTALS_X + TOTALS_W - fontBold.widthOfTextAtSize(value, 8.5) - 6, y - 11, 8.5, fontBold, C.body)
      y -= TROW_H
    }
    drawRect(page, TOTALS_X, y - TROW_H - 2, TOTALS_W, TROW_H + 2, C.charcoal)
    drawText(page, 'GRAND TOTAL', TOTALS_X + 6, y - 13, 10, fontBold, C.white)
    const totalStr = fmtGBP(total)
    drawText(page, totalStr, TOTALS_X + TOTALS_W - fontBold.widthOfTextAtSize(totalStr, 10) - 6, y - 13, 10, fontBold, C.white)
    y -= TROW_H + 16
  }

  // ── Payment plan (only when the builder has switched it on for the customer) ──
  const thePlan = visiblePlan(quote.paymentPlan)
  if (thePlan) {
    const lineH = 11
    const introLines = await wrapText(safe(planIntro(thePlan)), fontRegular, 8, CONTENT_W - 16)
    ensureSpace(24 + introLines.length * lineH + 40)
    drawText(page, 'PAYMENT PLAN', MARGIN, y, 7.5, fontBold, C.charcoal)
    y -= 8
    page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + CONTENT_W, y }, thickness: 1.5, color: C.charcoal })
    y -= 12
    for (const l of introLines) { drawText(page, l, MARGIN, y, 8, fontRegular, C.body); y -= lineH }
    y -= 6
    for (const dl of planDiscountLines(thePlan)) {
      ensureSpace(16)
      const f = dl.strong ? fontBold : fontRegular
      drawText(page, safe(dl.label), MARGIN + 2, y, 8.5, f, C.body)
      drawText(page, safe(dl.amount), MARGIN + CONTENT_W - f.widthOfTextAtSize(safe(dl.amount), 8.5) - 2, y, 8.5, f, C.body)
      y -= 12
    }
    if (thePlan.discountTotal > 0) y -= 6
    const AMT_W = 80
    for (const row of planLines(thePlan)) {
      const what = await wrapText(safe(row.what), fontBold, 8.5, CONTENT_W - AMT_W - 12)
      const rowH = what.length * 11 + 13 + 6
      ensureSpace(rowH + 4)
      page.drawLine({ start: { x: MARGIN, y: y + 3 }, end: { x: MARGIN + CONTENT_W, y: y + 3 }, thickness: 0.4, color: C.border })
      let ry = y - 8
      what.forEach(w => { drawText(page, w, MARGIN + 2, ry, 8.5, fontBold, C.body); ry -= 11 })
      drawText(page, safe(row.when), MARGIN + 2, ry + 1, 7.5, fontRegular, C.muted)
      drawText(page, safe(row.amount), MARGIN + CONTENT_W - fontBold.widthOfTextAtSize(safe(row.amount), 9) - 2, y - 8, 9, fontBold, C.body)
      y -= rowH
    }
    const planTotal = thePlan.rows.reduce((a, r) => a + r.amount, 0)
    ensureSpace(30)
    drawRect(page, MARGIN, y - 18, CONTENT_W, 18, C.cream)
    drawText(page, 'Total of the payments', MARGIN + 6, y - 12.5, 8.5, fontBold, C.charcoal)
    const ptStr = fmtGBP(planTotal)
    drawText(page, ptStr, MARGIN + CONTENT_W - fontBold.widthOfTextAtSize(ptStr, 9) - 6, y - 12.5, 9, fontBold, C.charcoal)
    y -= 24
    const months = monthlyTotals(thePlan)
    if (months.length > 1) {
      const text = 'Month by month: ' + months.map(m => m.label + ' ' + fmtGBP(m.amount)).join('   ·   ')
      for (const l of await wrapText(safe(text), fontRegular, 8, CONTENT_W)) { ensureSpace(14); drawText(page, l, MARGIN, y, 8, fontRegular, C.body); y -= 11 }
      y -= 4
    }
    y -= 8
  }

  // ── Terms: measured AFTER wrapping, so a long paragraph can no longer print over what follows ──
  if (showPaymentTerms && (co.terms || co.extra)) {
    const termsLines: string[] = []
    for (const para of [co.terms, co.extra].filter(Boolean).join('\n').split('\n')) {
      termsLines.push(...(para.trim() ? await wrapText(safe(para), fontRegular, 8, CONTENT_W - 20) : ['']))
    }
    ensureSpace(60)
    shadedLine('', fontRegular, 8, 6, C.cream, null)
    shadedLine('PAYMENT TERMS & CONDITIONS', fontBold, 6.5, 12, C.cream, null, C.muted)
    for (const l of termsLines) shadedLine(l, fontRegular, 8, l ? 11 : 6, C.cream, null)
    shadedLine('', fontRegular, 8, 8, C.cream, null)
    y -= 16
  }

  // ── Contact ───────────────────────────────────────────────────────────────
  ensureSpace(44)
  drawText(page, `This quotation is valid until ${dateStr(dates.validUntil)}.`, MARGIN, y, 8.5, fontRegular, C.muted)
  y -= 14
  const contactParts = [safe(co.contact || co.name || '')]
  if (co.phone) contactParts.push(safe(co.phone))
  if (co.email) contactParts.push(safe(co.email))
  drawText(page, 'To accept this quotation, please contact us:', MARGIN, y, 8.5, fontRegular, C.body)
  y -= 12
  drawText(page, contactParts.join('  ·  '), MARGIN, y, 8.5, fontBold, C.charcoal, CONTENT_W)

  // ── Footer on last page ───────────────────────────────────────────────────
  drawFooter(page)

  // ── Page numbers ──────────────────────────────────────────────────────────
  const pageCount = pdfDoc.getPageCount()
  for (let i = 0; i < pageCount; i++) {
    const pg = pdfDoc.getPage(i)
    const pageLabel = `Page ${i + 1} of ${pageCount}`
    const labelW = fontRegular.widthOfTextAtSize(pageLabel, 7.5)
    drawText(pg, pageLabel, A4_W - MARGIN - labelW, 18, 7.5, fontRegular, C.footerText)
  }

  return Buffer.from(await pdfDoc.save())

  // ── Footer helper ──────────────────────────────────────────────────────────
  function drawFooter(pg: PDFPage) {
    drawRect(pg, 0, 0, A4_W, 36, C.charcoal)
    drawText(pg, safe(co.name || 'Your Company'), MARGIN, 13, 7.5, fontRegular, C.footerText)
    const footerRight = safe([co.address, ...companyLegalParts(co)].filter(Boolean).join(' · '))
    const frW = fontRegular.widthOfTextAtSize(footerRight, 7.5)
    drawText(pg, footerRight, A4_W - MARGIN - frW - 80, 13, 7.5, fontRegular, C.footerText)
  }
}
