/**
 * The strip-out item for an old balustrade or handrail (where the stairs stay): the item, the engine's hours and waste, the AI hand-over and the words.
 *
 * Run with:   npx tsx __tests__/strip-out-balustrade.test.ts
 */
import { calculateStripOut, itemWords, STRIP_ITEMS, STRIP_BY_ID, type StripRoom } from '../lib/strip-out-units'
import { stripOutFromScope, demolitionPromptGuide } from '../lib/demolition-ai'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const item = STRIP_BY_ID.balustrade
t('the item is in Doors and woodwork, counted in metres', !!item && item.group === 'joinery' && item.unit === 'lm' && item.name === 'Old balustrade or handrail taken out')
t('ids are still unique', new Set(STRIP_ITEMS.map(i => i.id)).size === STRIP_ITEMS.length)

const room = (items: Record<string, number>): StripRoom => ({ id: 'h', name: 'Hall', kind: 'hall', areaM2: 8, heightM: 2.4, items, dust: false, disconnectPlumber: false, disconnectElectrician: false })
const r = calculateStripOut({ rooms: [room({ balustrade: 4 })], asbestosSurveys: 0 })
t('4m takes 2 hours and makes 0.24 m³ of waste', r.roomSummaries[0].hours === 2 && r.roomSummaries[0].wasteM3 === 0.24 && r.wasteM3 === 0.24, r.roomSummaries)
t('the waste fills a skip', r.skips === 1 && r.lines.some(l => l.id === 'skips'))
t('the note says use it where the stairs stay, once', r.warnings.filter(w => w.startsWith('Old balustrade or handrail taken out:')).length === 1 && r.warnings.some(w => w.includes('do not count both')), r.warnings)
t('with the staircase as well it is still priced for each', calculateStripOut({ rooms: [room({ balustrade: 4, stairs: 1 })], asbestosSurveys: 0 }).roomSummaries[0].hours === 6)
t('a negative length is refused', (() => { try { calculateStripOut({ rooms: [room({ balustrade: -1 })], asbestosSurveys: 0 }); return false } catch { return true } })())
t('the usual items for a hall do not include it', !('balustrade' in (stripOutFromScope({ rooms: [{ name: 'Hall' }] })?.rooms[0].items ?? {})))

t('the words after "take out" do not say taken out twice', itemWords('Old balustrade or handrail taken out') === 'old balustrade or handrail' && itemWords('Window taken out (with its board)') === 'window' && itemWords('Staircase taken out (with its balustrade)') === 'staircase' && itemWords('Radiator (drained down and taken off)') === 'radiator' && itemWords('Skirting boards') === 'skirting boards')
t('no item reads "taken" in the sentence', STRIP_ITEMS.every(i => !itemWords(i.name).includes('taken')))

const ai = stripOutFromScope({ rooms: [{ name: 'Landing', items: { balustrade: 3.46 } }] })
t('AI: a stated length is kept to a tenth', ai?.rooms[0].items.balustrade === 3.5, ai?.rooms[0].items)
t('AI: told the item and its unit', demolitionPromptGuide().includes('balustrade = old balustrade or handrail taken out (lm)'))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
