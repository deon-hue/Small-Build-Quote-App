// The Qty box at the top of a calculator: "how many of this". The screen showed price x Qty but only the price for one reached the quote. A saved calculator now hands over every line (materials, labour, the profit
// line) multiplied, and its words say how many. Applied in ONE place (CalcScope), so it covers every calculator, the quote, Take-off and the AI quote alike. What is typed in the calculator stays "for one", so
// saving again never multiplies twice. Pure, no imports: tested in __tests__/assembly-qty.test.ts.

export interface QtyLine { rawQty: number; purchaseQty: number; cost: number }
export interface QtyResult { qty?: unknown; description?: unknown; detail?: unknown; lines?: unknown }

/** How many, from whatever the calculator hands over: anything that is not a number above 1 is one. */
export const qtyOf = (q: unknown): number => (typeof q === 'number' && Number.isFinite(q) && q > 1 ? q : 1)

const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp

export function scaleLines<L extends QtyLine>(lines: L[], qty: number): L[] {
  return qty === 1 ? lines : lines.map(l => ({ ...l, rawQty: round(l.rawQty * qty, 3), purchaseQty: round(l.purchaseQty * qty, 3), cost: round(l.cost * qty, 2) }))
}

const sentence = (s: string) => { const t = s.trim(); return !t ? '' : /[.!?]$/.test(t) ? t : `${t}.` }

/** The quote line with how many on the end: "Supply and fit 3 internal doors. Quantity: 2 no." */
export const qtyDescription = (description: string, qty: number): string => (qty === 1 ? description : `${sentence(description)} Quantity: ${qty} no.`.trim())

/** The full "What's included" text with how many at the top */
export const qtyDetail = (detail: string, qty: number): string => (qty === 1 || !detail.trim() ? detail : `Quantity: ${qty} no. The price is for ${qty} of everything described below.\n${detail}`)

/** A calculator's saved result with Qty applied to its lines and its words. */
export function applyQty<R extends QtyResult>(result: R): R {
  const qty = qtyOf(result.qty)
  if (qty === 1) return result
  return {
    ...result,
    ...(Array.isArray(result.lines) ? { lines: scaleLines(result.lines as QtyLine[], qty) } : {}),
    ...(typeof result.description === 'string' ? { description: qtyDescription(result.description, qty) } : {}),
    ...(typeof result.detail === 'string' ? { detail: qtyDetail(result.detail, qty) } : {}),
  }
}
