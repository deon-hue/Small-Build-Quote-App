/**
 * Tests for the calculators' Qty box (lines and words for that many) and for the unticked-line questions
 *
 * Run with:   npx tsx __tests__/assembly-qty.test.ts
 */
import { applyQty, qtyOf, qtyDescription } from '../lib/assembly-qty'
import { switchedOff, pricedOn } from '../lib/switched-off'
import { assemblyLinesToItems, profitPctOf } from '../lib/assembly-quote-items'
import type { CostedLine } from '../lib/assembly-calc'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const line = (layerId: string, category: CostedLine['category'], q: number, unitCost: number): CostedLine => ({ layerId, name: layerId === 'profit' ? 'Profit (20%)' : layerId, category, source: 'fixed', wastePct: 0, rawQty: q, purchaseQty: q, unit: 'item', unitCost, cost: +(q * unitCost).toFixed(2) })
const lines = [line('board', 'materials', 3, 10.35), line('lab', 'labour', 7.5, 25), line('profit', 'other', 1, 43.71)]
const sum = (l: CostedLine[]) => +l.reduce((s, x) => s + x.cost, 0).toFixed(2)
const base = { name: 'Wall', qty: 3, location: '', description: 'Stud wall, 4m long', detail: 'Fit the studs.', lines }

const r = applyQty(base)
t('every line is multiplied', sum(r.lines) === +(sum(lines) * 3).toFixed(2), [sum(r.lines), sum(lines) * 3])
t('quantities are multiplied, rates are not', r.lines[0].purchaseQty === 9 && r.lines[0].unitCost === 10.35 && r.lines[1].purchaseQty === 22.5)
t('the profit line is multiplied and its % kept', r.lines[2].cost === 131.13 && profitPctOf(r.lines) === 20)
t('the quote items carry the whole price', +assemblyLinesToItems(r.lines).reduce((s, i) => s + i.materials + i.labour, 0).toFixed(2) === +(3 * (31.05 + 187.5)).toFixed(2))
t('the quote line says how many', r.description === 'Stud wall, 4m long. Quantity: 3 no.', r.description)
t('the full text says how many', r.detail.startsWith('Quantity: 3 no. The price is for 3 of everything described below.\nFit the studs.'))
t('the original is not changed (nothing doubles twice)', lines[0].purchaseQty === 3 && base.description === 'Stud wall, 4m long')
const one = { ...base, qty: 1 }
t('one is untouched', applyQty(one) === one)
t('rubbish quantities are one', qtyOf(0) === 1 && qtyOf(-4) === 1 && qtyOf(NaN) === 1 && qtyOf('2') === 1 && qtyOf(undefined) === 1 && qtyOf(2.5) === 2.5)
t('no detail stays none', applyQty({ ...base, detail: undefined }).detail === undefined)
t('a full stop is not doubled', qtyDescription('Supply and fit 3 internal doors.', 2) === 'Supply and fit 3 internal doors. Quantity: 2 no.')

const ids = ['insul', 'board|r1', 'board|r2', 'old-away']
const off = (...x: string[]) => new Set(x)
t('nothing unticked: nothing is off', !switchedOff(ids, off(), 'insul') && pricedOn(ids, off(), 'insul'))
t('unticked: off', switchedOff(ids, off('insul'), 'insul') && !pricedOn(ids, off('insul'), 'insul'))
t('a by-room key needs every room unticked', !switchedOff(ids, off('board|r1'), 'board') && switchedOff(ids, off('board|r1', 'board|r2'), 'board') && pricedOn(ids, off('board|r1'), 'board'))
t('a line that was never priced is not "switched off" and not priced', !switchedOff(ids, off(), 'flue') && !pricedOn(ids, off(), 'flue'))
t('a key does not match a longer name', !pricedOn(ids, off(), 'old') && pricedOn(ids, off(), /^old-/) && pricedOn(ids, off(), id => id === 'insul'))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
