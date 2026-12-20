// The account chooser on a document: what goes to the top. Run: npx tsx __tests__/account-picker.test.ts
import { billsFromXero, normSupplier, pickerSections, usageFor } from '../lib/account-picker'

let failed = 0
function eq(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) !== JSON.stringify(want)) { failed++; console.log(`FAIL ${name}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`) }
}

eq('supplier names', [normSupplier('TRAVIS PERKINS LTD.'), normSupplier('Travis  Perkins'), normSupplier('A & B Limited'), normSupplier('Ltd')], ['travis perkins', 'travis perkins', 'a & b', 'ltd'])

const bills = billsFromXero([
  { Contact: { Name: 'Travis Perkins Ltd' }, LineItems: [{ AccountCode: '310', LineAmount: 100 }, { AccountCode: '310', LineAmount: 5 }, { AccountCode: '825', LineAmount: -20 }] },
  { Contact: { Name: 'Shell' }, LineItems: [{ AccountCode: '449', UnitAmount: 60, Quantity: 1 }] },
  { Contact: { Name: 'TRAVIS PERKINS' }, LineItems: [{ AccountCode: '310', LineAmount: 40 }, { AccountCode: '429', LineAmount: 8 }] },
  { Contact: { Name: 'Shell' }, LineItems: [{ AccountCode: '449', LineAmount: 55 }] },
  { Contact: { Name: 'Shell' }, LineItems: [{ AccountCode: '449', LineAmount: 50 }] },
  { Contact: { Name: 'Nothing coded' }, LineItems: [{ LineAmount: 9 }] },
  {},
])
eq('deductions, repeats and uncoded bills left out', bills.map(b => b.codes), [['310'], ['449'], ['310', '429'], ['449'], ['449']])
eq('often: most bills first, once-only left out', usageFor(bills, '').often, ['449', '310'])
eq('this supplier', usageFor(bills, 'travis perkins limited').forSupplier, ['310', '429'])
eq('unknown supplier', usageFor(bills, 'Someone else').forSupplier, [])

const accounts = [
  { code: '200', name: 'Sales' }, { code: '429', name: 'General Expenses' }, { code: '310', name: 'Materials' },
  { code: '449', name: 'Motor Vehicle Expenses' }, { code: '473', name: 'Repairs' },
]
const titles = (s: { title: string; rows: { code: string }[] }[]) => s.map(x => [x.title, x.rows.map(a => a.code)])

eq('sections: supplier, favourites, often, then all; no repeats in the top ones',
  titles(pickerSections(accounts, { query: '', favourites: ['473', '310', '999'], bills, supplier: 'Travis Perkins' })),
  [['Used before for Travis Perkins', ['310', '429']], ['★ Your favourites', ['473']], ['Often used', ['449']], ['All accounts', ['200', '429', '310', '449', '473']]])
eq('nothing known: just all accounts', titles(pickerSections(accounts, { query: '', favourites: [], bills: [], supplier: '' })), [['All accounts', ['200', '429', '310', '449', '473']]])
eq('search: every word, yours first', titles(pickerSections(accounts, { query: 'expenses', favourites: [], bills, supplier: '' })), [['Matches', ['449', '429']]])
eq('search by number', titles(pickerSections(accounts, { query: '47', favourites: [], bills, supplier: '' })), [['Matches', ['473']]])
eq('search two words in any order', titles(pickerSections(accounts, { query: 'expenses motor', favourites: [], bills, supplier: '' })), [['Matches', ['449']]])
eq('search nothing', pickerSections(accounts, { query: 'zzz', favourites: [], bills, supplier: '' }), [])

const many = Array.from({ length: 12 }, (_, i) => ({ code: String(500 + i), name: `A${String(i).padStart(2, '0')}` }))
const manyBills = [0, 1].map(() => ({ supplier: 'x', codes: many.map(a => a.code) }))
eq('often used is capped', pickerSections(many, { query: '', favourites: [], bills: manyBills, supplier: '' })[0].rows.length, 8)

if (failed) { console.log(`${failed} failed`); process.exit(1) }
console.log('account picker: all passed')
