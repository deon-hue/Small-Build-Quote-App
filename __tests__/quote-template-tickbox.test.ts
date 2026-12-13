/**
 * A main phase's tick box in Job Templates: clicking a ticked or part-ticked one takes the phase out (it used to fill the rest in).
 * Run with:   npx tsx __tests__/quote-template-tickbox.test.ts
 */
import { toggleGroup } from '../lib/quote-templates'
let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const group = ['a', 'b', 'c']
t('part ticked: taken out, others kept', toggleGroup(['x', 'a'], group).join() === 'x', toggleGroup(['x', 'a'], group))
t('all ticked: taken out', toggleGroup(['a', 'b', 'c', 'x'], group).join() === 'x')
t('none ticked: all put in', toggleGroup(['x'], group).join() === 'x,a,b,c')
t('an empty group changes nothing', toggleGroup(['x'], []).join() === 'x')
console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
