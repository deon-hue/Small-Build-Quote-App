/**
 * A Job Type drop-down always lists what the record says, and the company's template names.
 * Run with:   npx tsx __tests__/job-type-options.test.ts
 */
import { jobTypeOptions, JOB_TYPES } from '../lib/utils'
let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const own = jobTypeOptions('Small Refurbishment', ['Rear Extension', 'Small Refurbishment', 'Garage'])
t('the template name is listed once', own.filter(x => x === 'Small Refurbishment').length === 1 && own.includes('Garage'))
t('standard names are not doubled', own.filter(x => x === 'Rear Extension').length === 1)
t('Other stays last', own[own.length - 1] === 'Other', own)
t('a value from nowhere is still listed', jobTypeOptions('Porch').includes('Porch'))
t('a blank adds nothing, and the standard list is unchanged', jobTypeOptions('').join() === [...JOB_TYPES].join())
console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
