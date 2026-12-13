// npx tsx __tests__/duplicate-docs.test.ts
import { buildThings, findDuplicates, thingsFromXero, compareFacts, sameSupplier, normaliseNumber, billNumber, type DupDoc, type DupBill, type DupCost } from '../lib/duplicate-docs'

let failed = 0
const check = (name: string, ok: boolean) => { if (!ok) { failed++; console.log('FAIL', name) } }

const doc = (id: string, ex: Record<string, unknown> | null, more: Partial<DupDoc> = {}): DupDoc =>
  ({ id, fileName: `${id}.pdf`, fileSize: Number(id.replace(/\D/g, '')) || 1, storagePath: `u/${id}`, mimeType: 'application/pdf', status: 'unallocated', extraction: ex, ...more })
const ex = (supplier: string, docNumber: string, docDate: string, grossAmount: number, more: Record<string, unknown> = {}) => ({ supplier, docNumber, docDate, grossAmount, ...more })
const found = (docs: DupDoc[], bills: DupBill[] = [], costs: DupCost[] = [], id = 'd1') => {
  const things = buildThings(docs, bills, costs)
  return findDuplicates(things.find(t => t.docId === id)!, things)
}
const f = (supplier: string, number: string, date: string, gross: number) => ({ supplier, number, date, gross })

// numbers and supplier names
check('number formats', normaliseNumber('INV-00123') === '123' && normaliseNumber('inv 123') === '123' && normaliseNumber('#123') === '123')
check('letters kept', normaliseNumber('AB-12') === 'ab12')
check('same supplier, longer name', sameSupplier('Travis Perkins', 'Travis Perkins Trading Co Ltd'))
check('same supplier, B&Q', sameSupplier('B&Q', 'B and Q'))
check('different suppliers', !sameSupplier('London Roofing', 'London Scaffolding'))
check('empty supplier is nobody', !sameSupplier('', ''))

// the main one: the copy already SENT TO XERO is archived, and must still be found
const sent = doc('d2', ex('Jewson Ltd', 'INV-4471', '2026-12-01', 240), { status: 'archived', xeroBillId: 'x1' })
let m = found([doc('d1', ex('Jewson', '4471', '2026-12-01', 240)), sent])
check('archived and sent copy found', m.length === 1 && m[0].confidence === 'high' && m[0].thing.where.includes('Already sent to Xero'))

// on a bill (typed in by hand, no document)
const bill: DupBill = { id: 'b1', ref: 'BILL-1234', supplierName: 'Jewson', billDate: '2026-12-01', description: 'Invoice 4471', notes: '', subtotal: 240, totalPayable: 240, status: 'paid' }
m = found([doc('d1', ex('Jewson', '4471', '2026-12-01', 240))], [bill])
check('typed bill found', m.length === 1 && m[0].thing.where[0] === 'On bill BILL-1234 (paid)')
check('number read off bill notes', billNumber({ description: '', notes: 'Receipt / invoice #A77' }) === 'A77')

// a document's own bill and costs are not its duplicate
const own: DupCost[] = [{ id: 'c1', documentId: 'd1', supplier: 'Jewson', docNumber: '4471', docDate: '2026-12-01', grossAmount: 240 }]
check('own bill and cost ignored', found([doc('d1', ex('Jewson', '4471', '2026-12-01', 240))], [{ ...bill, documentId: 'd1' }], own).length === 0)

// cost lines from one receipt are added up (3 lines = one £100 receipt)
const split: DupCost[] = [30, 30, 40].map((g, i) => ({ id: `c${i}`, supplier: 'Screwfix', docNumber: '', docDate: '2026-12-02', grossAmount: g, documentId: 'gone' }))
m = found([doc('d1', ex('Screwfix', '', '2026-12-02', 100))], [], split)
check('cost lines added up', m.length === 1 && m[0].facts.gross === 100 && m[0].confidence === 'high')

// document, its bill and its cost show ONCE
m = found([doc('d1', ex('Jewson', '4471', '2026-12-01', 240)), sent], [{ ...bill, documentId: 'd2' }], [{ ...own[0], documentId: 'd2' }])
check('one row for one other copy', m.length === 1 && m[0].thing.where.length === 3)

// the amount only in the lines
m = found([doc('d1', ex('Jewson', '', '2026-12-01', 240)), doc('d2', { supplier: 'Jewson', docDate: '2026-12-01', lines: [{ grossAmount: 200 }, { grossAmount: 40 }] })])
check('total from lines', m.length === 1)

// same file twice, before it has even been read
m = found([doc('d1', null, { fileName: 'scan.pdf', fileSize: 5555 }), doc('d2', null, { fileName: 'scan.pdf', fileSize: 5555 })])
check('same file twice', m.length === 1 && m[0].reason.includes('same file'))

// what is NOT a duplicate
check('different number, different day', compareFacts(f('Jewson', '1', '2026-12-01', 50), f('Jewson', '2', '2026-12-03', 50)) === null)
check('same number, other supplier and amount', compareFacts(f('Jewson', '1001', '2026-12-01', 50), f('Screwfix', '1001', '2026-11-01', 9)) === null)
check('same amount a month apart', compareFacts(f('Shell', '', '2026-11-01', 60), f('Shell', '', '2026-12-01', 60)) === null)
check('credit note is not its invoice', compareFacts(f('Jewson', '4471', '2026-12-01', -240), f('Jewson', '4471', '2026-12-01', 240)) === null)
check('nothing read', compareFacts(f('', '', '', 0), f('', '', '', 0)) === null)

// worth a look, not sure
check('same day, other number', compareFacts(f('Jewson', '1', '2026-12-01', 50), f('Jewson', '2', '2026-12-01', 50))?.confidence === 'medium')
check('days apart, no number', compareFacts(f('Jewson', '', '2026-12-01', 50), f('Jewson', '88', '2026-12-04', 50))?.confidence === 'medium')
check('supplier misread', compareFacts(f('Jewsom', '4471', '', 240), f('Jewson', '4471', '', 240))?.confidence === 'medium')

// "not a duplicate", said on either one
check('marked here', found([doc('d1', ex('Jewson', '4471', '2026-12-01', 240, { notDuplicate: ['doc:d2'] })), sent]).length === 0)
check('marked on the other', found([doc('d1', ex('Jewson', '4471', '2026-12-01', 240)), doc('d2', ex('Jewson', '4471', '2026-12-01', 240, { notDuplicate: ['doc:d1'] }))]).length === 0)

// Xero: a bill entered there is found; one the app already knows is not listed twice
const things = buildThings([doc('d1', ex('Jewson', '4471', '2026-12-01', 240)), sent], [], [])
const fromXero = thingsFromXero([
  { id: 'x1', supplier: 'Jewson', number: '4471', date: '2026-12-01', gross: 240, status: 'PAID' },
  { id: 'x9', supplier: 'Jewson', number: '4471', date: '2026-12-01', gross: 240, status: 'PAID' },
], things)
check('known Xero bill left out', fromXero.length === 1 && fromXero[0].key === 'xero:x9')
m = findDuplicates(things[0], [...things, ...fromXero])
check('Xero-only bill found', m.some(x => x.thing.where[0] === 'In Xero (paid)'))

console.log(failed ? `${failed} FAILED` : 'duplicate docs: all passed')
process.exit(failed ? 1 : 0)
