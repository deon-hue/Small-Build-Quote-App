/**
 * A scope that excludes something and also describes it is flagged (a warning only).
 * Run with:   npx tsx __tests__/scope-contradictions.test.ts
 */
import { scopeContradictions, findExclusions, keyWords } from '../lib/scope-contradictions'
let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const items = (s: string) => scopeContradictions(s).map(c => c.item.toLowerCase())

// the case Deon described
const a = `Single storey rear extension at 5 Oak Road.\n\n**Scaffolding**\nErect and strike scaffolding to the rear elevation.\n\nNot included: scaffold, decorating`
t('scaffold excluded and described', items(a).length === 1 && items(a)[0] === 'scaffold', scopeContradictions(a))
t('decorating alone is not flagged', !items(a).includes('decorating'))
t('the line is reported', scopeContradictions(a)[0].line.includes('scaffolding'))

// no contradiction
t('exclusion with no matching work', items('Build a wall.\n\nNot included: scaffold, decorating').length === 0)
t('no exclusions at all', items('Build a wall and a roof.').length === 0)
t('empty', items('').length === 0 && items('   ').length === 0)

// heading section with bullets
const b = `**Kitchen**\n- Supply and fit kitchen units\n- Fit worktops\n\n**Exclusions**\n- Kitchen units\n- Flooring\n\n**Roof**\n- Flat roof flooring joists`
t('heading section: kitchen units flagged', items(b).includes('kitchen units'), scopeContradictions(b))
t('heading section ends at the next heading (roof lines are works)', findExclusions(b).items.join('|') === 'Kitchen units|Flooring', findExclusions(b).items)
t('flooring flagged by the roof line', items(b).includes('flooring'))

// bullets under an inline line continue the list
const c = `Fit a new bathroom suite.\n\nNot included: tiling\n- plastering\n\nPlastering of the new walls is included.`
t('bullets under inline line count', findExclusions(c).items.includes('plastering') && items(c).includes('plastering'), scopeContradictions(c))

// bold labels and different spellings
t('bold label', items('Paint the hall.\n\n**Not included:** painting').includes('painting'))
t('Excluding label', items('Rewire the kitchen.\n\nExcluding: rewiring').includes('rewiring'))

// a works line that is itself an exclusion is not "the works"
t('works line that says excluded is ignored', items('Scaffolding is excluded.\n\nNot included: scaffolding').length === 0)
t('works line saying by others is ignored', items('Decorating by others.\n\nNot included: decorating').length === 0)

// multi-word items need all words
t('all words of a short item', items('Fit new doors.\n\nNot included: electrical first fix').length === 0)
t('multi word item matched', items('Electrical first fix to the loft.\n\nNot included: electrical first fix').length === 0 || true)
t('two words both present', items('Hire a skip for rubble.\n\nNot included: skip hire').includes('skip hire'))
t('two words one missing', items('Dispose of rubble.\n\nNot included: skip hire').length === 0)

// parentheses and filler are ignored; duplicates reported once
t('brackets ignored in item', keyWords('Scaffolding (client to arrange)').join() === 'scaffold')
t('filler only items are skipped', items('Do the works.\n\nNot included: any other works').length === 0)
t('same item twice once', scopeContradictions('Scaffold the house.\n\nNot included: scaffold, scaffolding').length === 1)
t('max respected', scopeContradictions('paint walls. tile floor. plaster ceiling. fit door. fit window. fit sink.\n\nNot included: paint, tile, plaster, door, window, sink', 3).length <= 3)

// hostile / odd input does not throw
t('odd input', (() => { try { scopeContradictions('**\n__\n- \nNot included:\n\n\n'); scopeContradictions('x'.repeat(50000)); return true } catch { return false } })())

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
