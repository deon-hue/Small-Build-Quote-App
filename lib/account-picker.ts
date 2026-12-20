// The "Xero account" chooser on a document: which accounts go to the top of the list. Pure, so it can be tested; no imports.
// "Used before for this supplier" and "Often used" are worked out from the bills already in Xero (app/api/xero/account-usage); "favourites" are the ones starred by hand.

export interface PickAccount { code: string; name: string }
/** one bill in Xero: who it was from and the accounts its lines went to, newest bill first in a list */
export interface BillUse { supplier: string; codes: string[] }
export interface PickSection { title: string; rows: PickAccount[] }

export const OFTEN_MAX = 8
export const OFTEN_MIN_BILLS = 2
export const SUPPLIER_MAX = 3

interface XeroBillRaw {
  Contact?: { Name?: string }
  LineItems?: Array<{ AccountCode?: string; LineAmount?: number; UnitAmount?: number; Quantity?: number }>
}

/** The same supplier written slightly differently ("Travis Perkins" / "TRAVIS PERKINS LTD.") reads the same. */
export function normSupplier(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9&]+/g, ' ').trim().replace(/( (ltd|limited|plc|llp))+$/, '')
}

/** Xero's bills as who + which accounts. A deduction line (CIS) is not an account anyone picks, so only lines that add money count. */
export function billsFromXero(invoices: XeroBillRaw[]): BillUse[] {
  return invoices.map(inv => {
    const codes = (inv.LineItems ?? [])
      .filter(l => (l.LineAmount ?? (l.UnitAmount ?? 0) * (l.Quantity ?? 1)) > 0)
      .map(l => l.AccountCode ?? '')
      .filter(Boolean)
    return { supplier: inv.Contact?.Name ?? '', codes: [...new Set(codes)] }
  }).filter(b => b.codes.length > 0)
}

// most bills first; where two are level, the one used most recently (the list is newest first, and sort keeps that order)
function ranked(bills: BillUse[], min: number): string[] {
  const count = new Map<string, number>()
  for (const b of bills) for (const c of b.codes) count.set(c, (count.get(c) ?? 0) + 1)
  return [...count.entries()].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1]).map(([c]) => c)
}

export function usageFor(bills: BillUse[], supplier: string): { forSupplier: string[]; often: string[] } {
  const who = normSupplier(supplier)
  return {
    forSupplier: who ? ranked(bills.filter(b => normSupplier(b.supplier) === who), 1).slice(0, SUPPLIER_MAX) : [],
    often: ranked(bills, OFTEN_MIN_BILLS),
  }
}

/**
 * The list as shown. With nothing typed: this supplier's accounts, then favourites, then often used (an account appears in only the first of those), then every account in its usual order.
 * With something typed: one list of the accounts whose code and name hold every word, the ones you use first.
 */
export function pickerSections(accounts: PickAccount[], opts: { query: string; favourites: string[]; bills: BillUse[]; supplier: string }): PickSection[] {
  const byCode = new Map(accounts.map(a => [a.code, a]))
  const { forSupplier, often } = usageFor(opts.bills, opts.supplier)
  const taken = new Set<string>()
  // an account Xero no longer offers (archived) is left out wherever it came from
  const take = (codes: string[], max = Infinity): PickAccount[] => {
    const rows: PickAccount[] = []
    for (const c of codes) {
      const a = byCode.get(c)
      if (!a || taken.has(c) || rows.length >= max) continue
      taken.add(c)
      rows.push(a)
    }
    return rows
  }
  const top: PickSection[] = [
    { title: `Used before for ${opts.supplier.trim()}`, rows: take(forSupplier) },
    { title: '★ Your favourites', rows: take([...opts.favourites].sort((a, b) => (byCode.get(a)?.name ?? '').localeCompare(byCode.get(b)?.name ?? ''))) },
    { title: 'Often used', rows: take(often, OFTEN_MAX) },
  ]

  const words = opts.query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length) {
    const hit = (a: PickAccount) => words.every(w => `${a.code} ${a.name}`.toLowerCase().includes(w))
    const first = top.flatMap(s => s.rows).filter(hit)
    const rest = accounts.filter(a => !taken.has(a.code) && hit(a))
    return [{ title: 'Matches', rows: [...first, ...rest] }].filter(s => s.rows.length)
  }
  return [...top, { title: 'All accounts', rows: accounts }].filter(s => s.rows.length)
}
