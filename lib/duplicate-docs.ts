// Is this supplier document already in? ONE rule for the inbox list, the review window and the Xero lookup.
// A "thing" is one piece of paper as the app knows it: the inbox document, with the bill and job costs made from it folded in,
// or a bill / cost that was typed in with no document. Pure, so it can be tested.

export interface DupFacts {
  supplier: string
  number: string
  date: string   // yyyy-mm-dd, '' when not known
  gross: number  // inc VAT; 0 = not known; negative = credit note
}

export interface DupThing {
  key: string            // 'doc:<id>' | 'bill:<id>' | 'cost:<id>' | 'xero:<id>'
  docId?: string
  /** what each source says about it: the reading of the document, the job costs, the bill */
  facts: DupFacts[]
  /** where it already is, in words */
  where: string[]
  fileName?: string
  fileSize?: number
  storagePath?: string
  mimeType?: string
  jobId?: string
  xeroIds: string[]
  /** keys the user has said are NOT the same thing as this one */
  notDuplicate: string[]
}

export interface DupMatch {
  thing: DupThing
  confidence: 'high' | 'medium'
  reason: string
  facts: DupFacts
}

export interface DupDoc {
  id: string; fileName: string; fileSize: number; storagePath: string; mimeType: string
  status: string; jobId?: string; xeroBillId?: string
  extraction?: Record<string, unknown> | null
}
export interface DupBill {
  id: string; ref: string; supplierName: string; billDate: string; description: string; notes: string
  subtotal: number; totalPayable: number; status: string; jobId?: string; documentId?: string; xeroBillId?: string
}
export interface DupCost {
  id: string; documentId?: string; billId?: string; jobId?: string
  supplier: string; docNumber: string; docDate: string; grossAmount: number
}

const pence = (n: number) => Math.round((n || 0) * 100)

/** "INV-00123", "inv 123" and "123" are the same number. */
export function normaliseNumber(s: string): string {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^(invoice|inv|receipt|number|no)(?=\d)/, '').replace(/^0+(?=.)/, '')
}

const FILLER = new Set(['ltd', 'limited', 'plc', 'llp', 'the', 'co', 'company', 'uk', 'and', 'group', 'trading', 'services'])
const supplierWords = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w && !FILLER.has(w))

/** "Travis Perkins" is "Travis Perkins Trading Co Ltd"; "London Roofing" is not "London Scaffolding". */
export function sameSupplier(a: string, b: string): boolean {
  const x = supplierWords(a), y = supplierWords(b)
  if (!x.length || !y.length) return false
  if (x.join('') === y.join('')) return true
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  return short.every((w, i) => long[i] === w)
}

const DAY = 86400000
function daysApart(a: string, b: string): number | null {
  const x = Date.parse(a), y = Date.parse(b)
  return Number.isFinite(x) && Number.isFinite(y) ? Math.abs(x - y) / DAY : null
}

/** Do two sets of facts describe the same piece of paper? */
export function compareFacts(a: DupFacts, b: DupFacts): { confidence: 'high' | 'medium'; reason: string } | null {
  // an invoice and its credit note are not a double-up
  if (a.gross && b.gross && Math.sign(a.gross) !== Math.sign(b.gross)) return null
  const na = normaliseNumber(a.number), nb = normaliseNumber(b.number)
  const sameNumber = !!na && na === nb
  const differentNumber = !!na && !!nb && na !== nb
  const sameAmount = !!a.gross && !!b.gross && Math.abs(pence(a.gross) - pence(b.gross)) <= 1
  const supplier = sameSupplier(a.supplier, b.supplier)
  const noSupplier = !supplierWords(a.supplier).length || !supplierWords(b.supplier).length

  if (sameNumber) {
    if (supplier) return { confidence: 'high', reason: sameAmount ? 'Same supplier, invoice number and amount' : 'Same supplier and invoice number (the amount is different)' }
    if (sameAmount) return { confidence: 'medium', reason: 'Same invoice number and amount, under a different supplier name' }
    if (noSupplier && na.length >= 4) return { confidence: 'medium', reason: 'Same invoice number' }
  }
  if (!supplier || !sameAmount) return null

  const apart = daysApart(a.date, b.date)
  if (apart === 0) {
    return differentNumber
      ? { confidence: 'medium', reason: 'Same supplier, amount and date, but a different number' }
      : { confidence: 'high', reason: 'Same supplier, amount and date' }
  }
  if (differentNumber) return null
  if (apart === null) return { confidence: 'medium', reason: 'Same supplier and amount (one has no date)' }
  if (apart <= 7) return { confidence: 'medium', reason: `Same supplier and amount, ${Math.round(apart)} day${Math.round(apart) === 1 ? '' : 's'} apart` }
  return null
}

/** What the reading of a document says. */
export function factsFromExtraction(ex: Record<string, unknown> | null | undefined): DupFacts {
  const e = ex ?? {}
  const lines = Array.isArray(e.lines) ? e.lines as Record<string, unknown>[] : []
  return {
    supplier: String(e.supplier ?? '').trim(),
    number: String(e.docNumber ?? '').trim(),
    date: String(e.docDate ?? '').slice(0, 10),
    gross: Number(e.grossAmount) || lines.reduce((s, l) => s + (Number(l.grossAmount) || 0), 0),
  }
}

/** A bill made from a document carries the number in its words. */
export function billNumber(b: Pick<DupBill, 'description' | 'notes'>): string {
  const m = /Receipt \/ invoice #\s*(\S+)/i.exec(b.notes || '') ?? /^Invoice\s+(\S+)$/i.exec((b.description || '').trim())
  return m?.[1] ?? ''
}

const BILL_STATUS: Record<string, string> = { draft: 'draft', approved: 'approved', paid: 'paid' }

export function buildThings(docs: DupDoc[], bills: DupBill[], costs: DupCost[]): DupThing[] {
  const things: DupThing[] = []
  const byDoc = new Map<string, DupThing>()

  for (const d of docs) {
    const t: DupThing = {
      key: `doc:${d.id}`, docId: d.id,
      facts: [factsFromExtraction(d.extraction)],
      where: [d.xeroBillId ? 'Already sent to Xero' : d.status === 'archived' ? 'Filed (archived)' : d.status === 'allocated' ? 'Already allocated' : 'Waiting in the inbox'],
      fileName: d.fileName, fileSize: d.fileSize, storagePath: d.storagePath, mimeType: d.mimeType, jobId: d.jobId,
      xeroIds: d.xeroBillId ? [d.xeroBillId] : [],
      notDuplicate: Array.isArray(d.extraction?.notDuplicate) ? (d.extraction!.notDuplicate as unknown[]).map(String) : [],
    }
    things.push(t)
    byDoc.set(d.id, t)
  }

  for (const b of bills) {
    const facts: DupFacts = { supplier: b.supplierName, number: billNumber(b), date: (b.billDate || '').slice(0, 10), gross: b.subtotal }
    const all = b.totalPayable && pence(b.totalPayable) !== pence(b.subtotal) ? [facts, { ...facts, gross: b.totalPayable }] : [facts]
    const label = `On bill ${b.ref} (${BILL_STATUS[b.status] ?? b.status})`
    const own = b.documentId ? byDoc.get(b.documentId) : undefined
    if (own) {
      own.facts.push(...all); own.where.push(label)
      if (b.xeroBillId) own.xeroIds.push(b.xeroBillId)
    } else {
      things.push({ key: `bill:${b.id}`, facts: all, where: [label], jobId: b.jobId || undefined, xeroIds: b.xeroBillId ? [b.xeroBillId] : [], notDuplicate: [] })
    }
  }

  // job costs: one line each in the database, so add up the lines that came off the same piece of paper
  const groups = new Map<string, { first: DupCost; gross: number }>()
  for (const c of costs) {
    if (c.billId) continue // the bill above already stands for it
    const k = c.documentId ? `d:${c.documentId}` : c.docNumber ? `n:${c.supplier.toLowerCase()}|${c.docNumber}|${c.docDate}` : `c:${c.id}`
    const g = groups.get(k)
    if (g) g.gross += c.grossAmount
    else groups.set(k, { first: c, gross: c.grossAmount })
  }
  for (const { first, gross } of groups.values()) {
    const facts: DupFacts = { supplier: first.supplier, number: first.docNumber, date: (first.docDate || '').slice(0, 10), gross: Math.round(gross * 100) / 100 }
    const own = first.documentId ? byDoc.get(first.documentId) : undefined
    if (own) {
      own.facts.push(facts); own.where.push('In job costs'); own.jobId ??= first.jobId
    } else {
      things.push({ key: `cost:${first.id}`, facts: [facts], where: ['In job costs'], jobId: first.jobId, xeroIds: [], notDuplicate: [] })
    }
  }
  return things
}

/** Everything that looks like the same thing as `target`, the surest first. */
export function findDuplicates(target: DupThing, things: DupThing[]): DupMatch[] {
  const out: DupMatch[] = []
  for (const t of things) {
    if (t.key === target.key) continue
    if (t.key.startsWith('xero:') && t.xeroIds.some(id => target.xeroIds.includes(id))) continue
    if (target.notDuplicate.includes(t.key) || t.notDuplicate.includes(target.key)) continue

    let best: DupMatch | null = null
    if (target.fileSize && t.fileSize === target.fileSize && t.fileName === target.fileName) {
      best = { thing: t, confidence: 'high', reason: 'The same file has been added twice', facts: t.facts[0] }
    } else {
      for (const a of target.facts) {
        for (const b of t.facts) {
          const m = compareFacts(a, b)
          if (m && (!best || (best.confidence === 'medium' && m.confidence === 'high'))) best = { thing: t, ...m, facts: b }
        }
      }
    }
    if (best) out.push(best)
  }
  return out.sort((a, b) => Number(b.confidence === 'high') - Number(a.confidence === 'high'))
}

/** Bills found in Xero itself, leaving out any the app already knows about (those are compared above). */
export function thingsFromXero(
  found: Array<{ id: string; supplier: string; number: string; date: string; gross: number; status: string }>,
  known: DupThing[],
): DupThing[] {
  const ours = new Set(known.flatMap(t => t.xeroIds))
  return found.filter(f => !ours.has(f.id)).map(f => ({
    key: `xero:${f.id}`,
    facts: [{ supplier: f.supplier, number: f.number, date: f.date, gross: f.gross }],
    where: [`In Xero (${f.status === 'PAID' ? 'paid' : f.status === 'AUTHORISED' ? 'awaiting payment' : f.status.toLowerCase()})`],
    xeroIds: [f.id], notDuplicate: [],
  }))
}
