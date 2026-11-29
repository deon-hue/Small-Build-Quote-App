/**
 * Tests for the Windows and Doors wording: it says what is in the schedule, whichever calculator is open
 *
 * Run with:   npx tsx __tests__/wd-description.test.ts
 */
import { calculateWindowsDoors, newOpening, currentKind, DEFAULT_WD_SITUATIONS, defaultWork, type WdOpening, type OpeningKind, type WdScope } from '../lib/wd-units'
import { describeWd, describeWdShort, type WdDescriptionInput } from '../lib/wd-description'
import { openingHasGlass } from '../lib/opening-styles'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
let n = 0
const o = (kind: OpeningKind, patch: Partial<WdOpening> = {}): WdOpening => ({ ...newOpening('o' + ++n, 'R' + n, kind, ''), ...patch })
/** the same hand-over the calculator screen makes */
const words = (openings: WdOpening[], scope: WdScope = 'all') => {
  const r = calculateWindowsDoors({ openings, jobSituationId: 'ground', situations: DEFAULT_WD_SITUATIONS, rates: {} })
  const worded = openings.map(x => ({ o: x, parts: r.openings.find(y => y.openingId === x.id)?.parts ?? [] })).filter(x => x.parts.length > 0)
  const input: WdDescriptionInput = {
    openings: worded.map(({ o: x, parts }) => ({ ref: x.ref, location: x.location, parts })),
    units: worded.map(({ o: x }) => ({ kind: currentKind(x.kind) as OpeningKind, qty: x.qty, client: x.supply === 'client', lining: x.lining, architrave: x.architrave, ironmongery: x.ironmongery, clientFurniture: x.ironmongerySupply === 'client', existingFrame: x.existingFrame, work: x.work?.formed })),
    anyProvisional: openings.some(x => x.supply === 'pc'), scope,
  }
  return { short: describeWdShort(input), full: describeWd(input) }
}

// ── internal doors only: the complaint ──
for (const scope of ['all', 'doors'] as const) {
  const w = words([o('door-int-single', { qty: 3 })], scope)
  t(`${scope}: internal only, short`, w.short === 'Supply and fit 3 internal doors.', w.short)
  t(`${scope}: internal only, first line`, w.full.split('\n')[0] === 'Supply and hang the internal doors on the schedule below, with the linings, architraves and ironmongery listed.', w.full)
  t(`${scope}: internal only never says windows`, !/window/i.test(w.short + w.full), w.full)
  t(`${scope}: internal only has nothing about sealing, closers or FENSA`, !/sealed|closer|lintel|FENSA/i.test(w.full), w.full)
  t(`${scope}: internal only, not included`, w.full.includes('Not included unless listed elsewhere on this quote: painting and decorating, making good plaster, or any structural work.'), w.full)
}
t('one internal door reads in the singular', words([o('door-int-single')]).full.startsWith('Supply and hang the internal door on the schedule below, with the lining, architrave and ironmongery listed.'), words([o('door-int-single')]).full)
const bare = words([o('door-int-single', { lining: false, architrave: false, ironmongery: false })])
t('no trims ticked: none claimed', bare.full.startsWith('Supply and hang the internal door on the schedule below.'), bare.full)
t('no trims ticked: listed as not included', bare.full.includes('new door linings, architraves, door handles, hinges and latches, painting'), bare.full)
const frame = words([o('door-int-single', { existingFrame: true, lining: false })])
t('existing frame: no lining claimed and none listed as missing', !frame.full.includes('linings') && !frame.full.includes('with the lining') && frame.full.includes('architrave and ironmongery listed'), frame.full)
const pocket = words([o('door-int-pocket')])
t('pocket door only: no lining claimed or missing', !/lining/.test(pocket.full.split('\n')[0]) && !pocket.full.includes('new door linings') && pocket.short === 'Supply and fit 1 pocket door.', pocket)
t('fire doors are named', words([o('door-int-fire', { qty: 2 })]).short === 'Supply and fit 2 internal fire doors.')
t('a mix of internal doors counts the fire doors', words([o('door-int-single', { qty: 3 }), o('door-int-fire')]).short === 'Supply and fit 4 internal doors (including 1 fire door).')

// ── windows and external doors ──
const win = words([o('win-casement', { qty: 4 })], 'windows')
t('windows only', win.short === 'Supply and fit 4 casement windows.' && win.full.startsWith('Supply and fit the windows on the schedule below, set and sealed in their openings.'), win)
t('windows only: FENSA for windows only', win.full.includes('Replacement windows need FENSA') && !/door/i.test(win.full), win.full)
t('mixed windows', words([o('win-casement', { qty: 2 }), o('win-sash')]).short === 'Supply and fit 3 windows.')
t('external doors only', words([o('door-front'), o('door-back')]).short === 'Supply and fit 2 external doors.')
t('external doors only: FENSA for doors', words([o('door-front')]).full.includes('Replacement external doors need FENSA') && !/window/i.test(words([o('door-front')]).full.replace(/window board/g, '')), words([o('door-front')]).full)
t('a bi-fold is named', words([o('door-bifold')]).short === 'Supply and fit 1 set of bi-fold doors.')
const garage = words([o('door-garage')])
t('garage door: named, no sealing, no FENSA, no double glazing', garage.short === 'Supply and fit 1 garage door.' && !/sealed|FENSA|glazed/i.test(garage.full), garage.full)
t('garage door: triple glazing chosen on purpose is still said', words([o('door-garage', { glazing: 'triple' })]).full.includes('triple glazed'))
t('a solid door from the drawing is not double glazed', !words([o('door-front', { noGlass: true })]).full.includes('glazed,') && words([o('door-front')]).full.includes('double glazed'))
t('which styles have glass', !openingHasGlass('door-front', 'six-panel') && openingHasGlass('door-front', 'half-glazed') && !openingHasGlass('door-int-single', 'flush') && openingHasGlass('door-garage', 'sectional-glazed') && openingHasGlass('win-casement', undefined))
t('a door and side panels', words([o('door-front'), o('door-side-panel', { qty: 2 })]).short === 'Supply and fit 1 front door and 2 door side panels.')

// ── mixes and supply ──
const mix = words([o('win-casement', { qty: 4 }), o('door-int-single', { qty: 2 })])
t('windows and internal doors', mix.short === 'Supply and fit 4 casement windows and 2 internal doors.', mix.short)
t('windows and internal doors: a line for each', mix.full.split('\n')[0].startsWith('Supply and fit the windows on') && mix.full.split('\n')[1].startsWith('Supply and hang the internal doors'), mix.full)
const cli = words([o('door-int-single', { qty: 3, supply: 'client' })])
t('client supplies all: never "supply and fit" the doors', cli.short === 'Fit 3 internal doors supplied by the client.' && cli.full.startsWith('Hang the internal doors on the schedule below, supplied by the client, and supply and fit the linings, architraves and ironmongery listed.') && cli.full.includes('Where the client supplies a door'), cli)
const half = words([o('win-casement', { qty: 2 }), o('door-int-single', { supply: 'client' })])
t('some supplied by the client', half.short === 'Supply and fit 2 casement windows, and fit 1 internal door supplied by the client.', half.short)

// ── openings in the wall ──
const cut = words([o('door-front', { work: defaultWork('door-front', 900, 'cut-existing') })])
t('a cut opening is said on the quote line', cut.short === 'Supply and fit 1 front door. Includes cutting 1 new opening in an existing wall.', cut.short)
t('a cut opening: no FENSA replacement line', !cut.full.includes('FENSA') && cut.full.includes('Not included: plastering the reveals'), cut.full)
t('a new wall opening', words([o('win-casement', { qty: 2, work: defaultWork('win-casement', 1200, 'new-wall') })]).short.endsWith('Includes forming 2 openings in new walls.'))
t('empty schedules keep the calculator name', words([], 'windows').short === 'Windows.' && words([], 'doors').full === 'Doors.')

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
