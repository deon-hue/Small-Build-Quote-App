/**
 * The job drop-down on a quote from a template: templates with something in them first, empty ones apart.
 * Run with:   npx tsx __tests__/quote-template-list.test.ts
 */
import { splitTemplates, pickTemplateRows } from '../lib/quote-templates'
let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const list = [{ name: 'Bathroom', subPhaseIds: [] }, { name: 'Garage', subPhaseIds: ['b'] }, { name: 'Loft', subPhaseIds: [] }, { name: 'Rear', subPhaseIds: ['a', 'c'] }]
const s = splitTemplates(list)
t('filled ones first, in the order given', s.filled.map(x => x.name).join() === 'Garage,Rear')
t('empty ones apart', s.empty.map(x => x.name).join() === 'Bathroom,Loft')
const all = [{ subPhaseId: 'a' }, { subPhaseId: 'b' }, { subPhaseId: 'c' }]
t('an empty template loads nothing at all', pickTemplateRows(all, []).rows.length === 0)
t('a template loads exactly what is ticked, in Phases & Tasks order', pickTemplateRows(all, ['c', 'a']).rows.map(r => r.subPhaseId).join() === 'a,c')

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
