/**
 * A *one-starred* heading in a scope of works is never shown to anyone with its stars (Deon, 2026-12-07).
 * Run with:   npx tsx __tests__/scope-stars.test.ts
 */
import { parseScope, parseInline, scopeToHtml, scopeToEditorHtml, stripScopeMarks, scopeHeadings } from '../lib/scope-format'
let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const plain = (s: string) => parseInline(s).map(p => p.text).join('')

const scope = '**Strip-Out by Room**\n\n*Ground Floor*\n- Entrance hall: strip out carpet\n*First Floor:*\n- *Bedroom 1*: strip out skirting'
const html = scopeToHtml(scope)
t('no star reaches the printed page', !html.includes('*'), html)
t('the sub-heading is underlined', html.includes('<u>Ground Floor</u>') && html.includes('<u>First Floor:</u>'), html)
t('no star in the editor', !scopeToEditorHtml(scope).includes('*'))
t('no star in the contract text', !stripScopeMarks(scope).includes('*') && stripScopeMarks(scope).includes('Ground Floor'))
t('a starred phrase in a bullet loses the stars', stripScopeMarks(scope).includes('- Bedroom 1: strip out skirting'))
t('section headings are unchanged', scopeHeadings(scope).join() === 'Strip-Out by Room', scopeHeadings(scope))
t('colon after the stars', plain('*Loft*:') === 'Loft:')
t('three stars read as bold', parseInline('***Ground Floor***').length === 1 && parseInline('***Ground Floor***')[0].bold === true && plain('***Ground Floor***') === 'Ground Floor')
t('in brackets mid-sentence', plain('New roof (*assumed from the plans*).') === 'New roof (assumed from the plans).')

// what must be left alone
for (const s of ['4*2 timber', '100 * 200 lintel and 50 * 100 bearers', 'Price* subject to survey', '4*2 joists at 400*600', 'See note *', '** unpaired'])
  t(`left as typed: ${s}`, plain(s) === s, plain(s))
t('bold is still bold', parseInline('**Kitchen**')[0].bold === true && plain('**Kitchen**') === 'Kitchen')
t('a "* " line is still a bullet', parseScope('* one item')[0].kind === 'bullet')

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
