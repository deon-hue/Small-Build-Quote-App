// Site Setup: the Scaffolding and Site Setup engines and their words, worked by hand
import { calculateScaffold, newScaffold, liftsFor } from '../lib/scaffold-units'
import { calculateSiteSetup, NO_SITE_CHOICES } from '../lib/site-setup-units'
import { saidWords } from '../lib/site-words'
import { siteFromScope } from '../lib/site-setup-ai'

let failed = 0
function check(name: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) !== JSON.stringify(want)) { failed++; console.log(`FAIL ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`) }
  else console.log(`ok ${name}`)
}
const line = (r: { lines: { id: string; unitCost: number; qty: number }[] }, key: string) => { const l = r.lines.find(x => x.id.startsWith(key + '|')); return l ? [l.qty, l.unitCost, +(l.qty * l.unitCost).toFixed(2)] : null }
const total = (r: { lines: { unitCost: number; qty: number }[] }) => +r.lines.reduce((s, l) => s + l.qty * l.unitCost, 0).toFixed(2)
const base = { weeks: 6, includedWeeks: 6, alterations: 0, licence: false, rates: {} }

// ── scaffold ──
const wall = { ...newScaffold('a', 'SC1'), where: 'rear wall' }
check('usual wall scaffold', [wall.lengthM, wall.heightM, wall.ladder], [8, 5, true])
let r = calculateScaffold({ ...base, items: [wall] })
check('wall 8 x 5 erect: 40m2 at £18', line(r, 'erect'), [40, 18, 720])
check('ladder', line(r, 'ladder'), [1, 60, 60])
check('no extra hire inside the weeks', line(r, 'extra'), null)
check('wall total', total(r), 780)
r = calculateScaffold({ ...base, weeks: 10, items: [wall] })
check('4 extra weeks: 40m2 at 4 x £1.20', line(r, 'extra'), [40, 4.8, 192])
check('part week counts as a week', calculateScaffold({ ...base, weeks: 6.5, items: [wall] }).extraWeeks, 1)
r = calculateScaffold({ ...base, items: [{ ...wall, netting: true, brickGuards: true, stair: true, loadingBay: true }] })
check('lifts for 5m', liftsFor(5), 3)
check('netting 40m2 at £4', line(r, 'netting'), [40, 4, 160])
check('brick guards 8m x 3 lifts at £3', line(r, 'guards'), [24, 3, 72])
check('stair and bay', [line(r, 'stair'), line(r, 'bay')], [[1, 450, 450], [1, 250, 250]])
r = calculateScaffold({ ...base, items: [wall], alterations: 2, licence: true })
check('alterations and licence', [line(r, 'alter'), line(r, 'licence')], [[2, 150, 300], [1, 150, 150]])
r = calculateScaffold({ ...base, weeks: 9, items: [{ ...wall, ladder: false, quoted: 1850, quotedWeekly: 75 }] })
check("scaffolder's price", line(r, 'quoted'), [1, 1850, 1850])
check("their weekly charge for 3 weeks", line(r, 'extra'), [3, 75, 225])
check('no rate lines with a quoted price', [line(r, 'erect'), total(r)], [null, 2075])
r = calculateScaffold({ ...base, weeks: 9, items: [{ ...wall, ladder: false, quoted: 1850 }] })
check('warns when their weekly charge is missing', r.warnings.some(w => /weekly charge/.test(w)), true)
r = calculateScaffold({ ...base, items: [{ ...newScaffold('t', 'SC2', 'tower'), count: 2 }] })
check('two towers for 6 weeks at £90', line(r, 'tower'), [12, 90, 1080])
check('tower labour', r.labour.map(l => l.hours), [6])
r = calculateScaffold({ ...base, items: [newScaffold('c', 'SC3', 'chimney'), { ...newScaffold('d', 'SC4', 'deck'), areaM2: 25 }, { ...newScaffold('e', 'SC5', 'edge'), lengthM: 12 }] })
check('chimney, deck, edge', r.lines.map(l => [l.id.split('|')[1], +(l.qty * l.unitCost).toFixed(2)]), [['c', 650], ['d', 350], ['e', 192]])
r = calculateScaffold({ ...base, items: [wall, { ...wall, id: 'b', ref: 'SC2' }] })
check('two alike are counted in the words', r.lines.find(l => l.id === 'erect|a')!.says, '2 × independent scaffold 8m long × 5m high to the rear wall')
check('nothing on no items', calculateScaffold({ ...base, items: [], licence: true, alterations: 3 }).lines, [])
let err = ''
try { calculateScaffold({ ...base, items: [{ ...wall, lengthM: 0 }] }) } catch (e) { err = (e as Error).message }
check('a wall scaffold needs a length', err, 'SC1 (rear wall): give its length.')

// ── site setup ──
const choices = { ...NO_SITE_CHOICES }
check('everything starts off', calculateSiteSetup({ weeks: 8, choices, rates: {} }), { lines: [], labour: [], warnings: [], extras: [], labourExtras: [] })
let s = calculateSiteSetup({ weeks: 8, choices: { ...choices, herasM: 20, toilet: 1 }, rates: {} })
check('fencing 20m x 8 weeks at £0.80', line(s, 'heras'), [160, 0.8, 128])
check('fencing delivery', line(s, 'herasdel'), [1, 80, 80])
check('toilet 8 weeks at £35, delivery £40', [line(s, 'toilet'), line(s, 'toiletdel')], [[8, 35, 280], [1, 40, 40]])
check('fencing labour 20m x 0.2h', s.labour.map(l => [l.trade, l.hours]), [['labourer', 4]])
s = calculateSiteSetup({ weeks: 0, choices: { ...choices, herasM: 20, hoardingM: 5 }, rates: {} })
check('no weeks: hire not priced, hoarding still is', s.lines.map(l => l.id), ['hoarding|hoarding'])
check('no weeks: warned', s.warnings.some(w => /how many weeks/.test(w)), true)
s = calculateSiteSetup({ weeks: 4, choices: { ...choices, hoardingM: 10, hoardingGates: 1, power: 1, water: 1, floorM2: 40, connectionFees: 250, clearanceDays: 1 }, rates: {} })
check('hoarding 10m at £35', line(s, 'hoarding'), [10, 35, 350])
check('power: materials and electrician', [line(s, 'power'), line(s, 'powerel')], [[1, 120, 120], [1, 150, 150]])
check('connection fees typed', line(s, 'fees'), [1, 250, 250])
check('labour: hoarding, gate, water, floor, clearance', s.labour.map(l => l.hours), [8, 3, 2, 4, 8])
check('clearance has no cost line, only labour', [line(s, 'clear'), s.labourExtras], [null, ['clearing the site before work starts']])

// ── words ──
const words = (off: string[], labourPriced = true) => saidWords({ what: 'Site setup', lines: s.lines, extras: s.extras, labourExtras: s.labourExtras, off: new Set(off), labourPriced, tail: 'Tail.' })
check('everything claimed', /a temporary water point/.test(words([]).full) && /clearing the site/.test(words([]).full), true)
let w = words(['floor|protection'])
check('unticked material we still lay: we fit it', /fitting of protection to 40m² of floors and surfaces \(supply not included\)/.test(w.full), true)
w = words(['powerel|services'])
check('unticked electrician is not included', /Not included: an electrician/.test(w.full) && !/- an electrician/.test(w.full), true)
check('no labour priced: no clearance claimed', /clearing the site/.test(words([], false).full), false)
check('deliveries left off the short line', /delivery/.test(saidWords({ what: 'Site setup', lines: calculateSiteSetup({ weeks: 2, choices: { ...choices, toilet: 1 }, rates: {} }).lines, extras: [], off: new Set(), labourPriced: false, tail: '' }).short), false)
check('nothing priced', saidWords({ what: 'Scaffolding', lines: [], extras: [], off: new Set(), labourPriced: false, tail: 'Tail.' }).short, 'Scaffolding.')

// ── what the AI quote hears ──
const values = (id: string, spec: unknown, key: string) => (siteFromScope(id, spec)?.values[key] ?? null) as any
let v = values('site-scaffold-calc', { weeks: 9, scaffolds: [{ kind: 'wall', lengthM: 8, heightM: 5, where: 'rear' }] }, 'AssemblyScaffoldDemo')
check('AI scaffold', [v.weeks, v.items[0].lengthM, v.items[0].heightM, v.items[0].kind], [9, 8, 5, 'wall'])
check('AI never invents a length', siteFromScope('site-scaffold-calc', { scaffolds: [{ kind: 'wall', heightM: 5 }] }), null)
check('AI says what it assumed', siteFromScope('site-scaffold-calc', { scaffolds: [{ kind: 'wall', lengthM: 8 }] })!.assumed.length, 2)
v = values('site-scaffold-calc', { scaffolds: [{ kind: 'wall', quotedPrice: 1850 }] }, 'AssemblyScaffoldDemo')
check("AI: a scaffolder's price needs no size and no extra ladder", [v.items[0].quoted, v.items[0].ladder], [1850, false])
v = values('site-setup-calc', { herasM: 20, toilet: true, cabin: 'yes', floorM2: -5 }, 'AssemblySiteSetupDemo')
check('AI site setup: only what was stated and valid', [v.weeks, v.choices.herasM, v.choices.toilet, v.choices.cabin, v.choices.floorM2], [8, 20, 1, 0, 0])
check('AI site setup: nothing stated', siteFromScope('site-setup-calc', { weeks: 6 }), null)

console.log(failed ? `${failed} FAILED` : 'all passed')
if (failed) process.exit(1)
