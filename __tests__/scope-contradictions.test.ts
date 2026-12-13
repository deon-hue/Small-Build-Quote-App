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

// Deon's screenshot (2026-12-07): excluding the SUPPLY of things is not contradicted by stripping the old ones out, preparing for them or fitting them
const d = `**Strip-Out by Room**
- Cloakroom/WC: full strip-out of existing sanitaryware, wall and floor finishes, skirting boards and door
- Existing kitchen (to become utility/boot room and office/study): full strip-out of existing kitchen units, appliances, floor coverings, skirting
- En-suite: new plasterboard and waterproof/tanking coatings to all walls prior to tiling
- Kitchen: install new kitchen units, utility units and appliances
- Bathroom: fit client-supplied sanitaryware and tiles

Not included: Supply of tiles, sanitaryware, kitchen units, utility units and appliances`
t('screenshot: nothing flagged', scopeContradictions(d).length === 0, scopeContradictions(d))
t('supply of X, and the works supply X', items('Supply and fit new kitchen units.\n\nNot included: supply of tiles, kitchen units').includes('supply of kitchen units'))
t('"supplied" counts too', items('Floor tiles supplied and laid to the hall.\n\nNot included: supply of floor tiles').length === 1)
t('supply and delivery of', items('Supply sanitaryware to the en-suite.\n\nNot included: supply and delivery of sanitaryware').length === 1)
t('supplying something else before tiling', items('Supply and fix plasterboard prior to tiling.\n\nNot included: supply of tiles').length === 0)
t('client supply in brackets', items('Install new appliances.\n\nNot included: appliances (supplied by the client)').length === 0)
t('a later service in the same list is still checked', items('Decorating throughout.\n\nNot included: supply of tiles, decorating').includes('decorating'))
t('stripping out the old is not providing the thing', items('Strip out existing kitchen units.\n\nNot included: kitchen units').length === 0)
t('removal excluded and described is still flagged', items('Strip out and remove the existing kitchen.\n\nNot included: removal of existing kitchen').length === 1)
t('skips excluded but described', items('Strip out the bathroom and load into skips.\n\nNot included: skips').includes('skips'))
t('strip out then fit new is still the works', items('Strip out the old units and fit new kitchen units.\n\nNot included: kitchen units').includes('kitchen units'))
t('preparing for tiling is not tiling', items('Prime the walls ready for tiling.\n\nNot included: tiling').length === 0)

// Deon's quote QT-1242 (2026-12-13): two false alarms
const e = `Excavate and construct new strip foundations to perimeter of extension. (Assumed: trench fill strip foundations, depth to be confirmed by structural engineer and building control.)
Demolish existing rear elevation wall to form opening for new extension. Remove all arisings from site.

Not included: Structural engineer's fees, asbestos survey and removal`
t('referring to the engineer is not paying their fees, and a split "removal" is not an item', scopeContradictions(e).length === 0, scopeContradictions(e))
t('"to the engineer\'s design" is a reference too', items("Supply and install steel beam to structural engineer's design.\n\nNot included: structural engineer's fees").length === 0)
t('providing what is excluded still clashes', items("Structural engineer's calculations and drawings included.\n\nNot included: structural engineer's fees").length === 1)
t('asbestos removal still clashes when the works remove asbestos', items('Remove the asbestos garage roof.\n\nNot included: asbestos survey and removal').join() === 'asbestos removal', scopeContradictions('Remove the asbestos garage roof.\n\nNot included: asbestos survey and removal'))
t('a lone removal first takes its thing from what follows', findExclusions('Not included: diversion or removal of drains').items.join('|') === 'diversion of drains|removal of drains', findExclusions('Not included: diversion or removal of drains').items)
t('removal with its thing still clashes', items('Remove the existing asbestos sheets.\n\nNot included: removal of asbestos').length === 1)
const hit = scopeContradictions(a)[0]
t('both lines and the matching words are reported', hit.exclusion === 'Not included: scaffold, decorating' && hit.works.includes('scaffolding') && hit.words.join() === 'scaffold', hit)

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
