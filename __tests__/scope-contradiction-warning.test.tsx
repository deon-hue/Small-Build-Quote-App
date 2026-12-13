/** The warning box shows for a contradicting scope and not otherwise. Run with: npx tsx __tests__/scope-contradiction-warning.test.tsx */
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Warning from '../components/ScopeContradictionWarning'
let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const html = renderToStaticMarkup(React.createElement(Warning, { scope: 'Erect scaffolding to the rear.\n\nNot included: scaffold' }))
t('shows the warning', html.includes('may clash') && html.includes('Show me') && html.includes('>scaffolding</mark>') && html.includes('to the rear.'), html)
t('nothing when fine', renderToStaticMarkup(React.createElement(Warning, { scope: 'Build a wall.\n\nNot included: scaffold' })) === '')
t('nothing when empty', renderToStaticMarkup(React.createElement(Warning, { scope: '' })) === '')
t('escaped', !renderToStaticMarkup(React.createElement(Warning, { scope: 'Fit <b>scaffold</b> now.\n\nNot included: scaffold' })).includes('<b>'))
console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
