/**
 * Glass, chrome and metal balustrades in the Staircase & Balustrade calculator, and who supplies each part (us or the client): the prices, the quote's words, the screen and the AI quote.
 *
 * Run with:   npx tsx __tests__/stairs-balustrades.test.ts
 */
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { calculateStairs, newStaircase, balSupply, railFinishFor, postsFor, anyClientSupply, BAL_CHOICES, DEFAULT_STAIR_SITUATIONS, type Staircase } from '../lib/stairs-units'
import { describeStairs, describeStairsShort, type StairsDescriptionInput } from '../lib/stairs-description'
import { joineryFromScope, joineryPromptGuide } from '../lib/joinery-ai'
import { CalcScope } from '../components/calc-state'
import Stairs from '../components/AssemblyStairsDemo'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const near = (a: number | undefined, b: number) => a !== undefined && Math.abs(a - b) < 0.1

const stair = (p: Partial<Staircase> = {}): Staircase => ({ ...newStaircase('s1', 'S1'), ...p })
const run = (p: Partial<Staircase> = {}) => calculateStairs({ stairs: [stair(p)], jobSituationId: 'empty', situations: DEFAULT_STAIR_SITUATIONS, rates: {} })
type R = ReturnType<typeof run>
const line = (r: R, key: string) => r.lines.find(l => l.id === `${key}|s1`)
const cost = (r: R, key: string) => { const l = line(r, key); return l ? l.qty * l.unitCost : undefined }
const keys = (r: R) => r.lines.map(l => l.id.split('|')[0]).filter(k => k !== 'kit' && k !== 'sundries').join()
const hours = (r: R, key: string) => r.labour.find(l => l.key === `${key}|s1`)?.hours
const warns = (r: R, part: string) => r.warnings.some(w => w.includes(part))
const part = (r: R) => r.stairs[0].parts[1] ?? ''

// 13 risers of 200mm on a 250mm going: 3.97m along the slope
const RAKE = Math.hypot(12 * 250, 2600) / 1000

// ── posts and clamps ──
const gp = run({ balStyle: 'glass-posts' })
t('post and glass: glass, posts, clamps, handrail and fittings; no timber newels', keys(gp) === 'gpanel,gpost,clamp,mrail,mfit', keys(gp))
t('post and glass: the glass by the metre', near(cost(gp, 'gpanel'), RAKE * 120), cost(gp, 'gpanel'))
t('post and glass: 5 posts at £65 chrome', line(gp, 'gpost')?.qty === 5 && line(gp, 'gpost')?.unitCost === 65, line(gp, 'gpost'))
t('post and glass: 16 clamps', line(gp, 'clamp')?.qty === 16 && line(gp, 'clamp')?.unitCost === 6.5, line(gp, 'clamp'))
t('post and glass: chrome handrail and one set of fittings', near(cost(gp, 'mrail'), RAKE * 1.1 * 32) && line(gp, 'mfit')?.qty === 1 && line(gp, 'mfit')?.unitCost === 24)
t('post and glass: carpenter 9 hours, a second pair of hands 1.5', hours(gp, 'bal') === 9 && hours(gp, 'balhelp') === 1.5, [hours(gp, 'bal'), hours(gp, 'balhelp')])
t('post and glass: safety glass warning', warns(gp, 'toughened or laminated'))
t('post and glass: brushed stainless and black are their own rates', line(run({ balStyle: 'glass-posts', railFinish: 'stainless' }), 'gpost')?.unitCost === 58 && line(run({ balStyle: 'glass-posts', railFinish: 'black' }), 'mrail')?.unitCost === 26)
t('post and glass: a timber finish it cannot have falls back to chrome', railFinishFor(stair({ balStyle: 'glass-posts', railFinish: 'timber' })) === 'chrome')
const wide = run({ balStyle: 'glass-posts', balSides: 2, landingBalLm: 2 })
t('post and glass: both sides and a landing are three runs', line(wide, 'gpost')?.qty === postsFor([RAKE, RAKE, 2]) && postsFor([RAKE, RAKE, 2]) === 13 && line(wide, 'mfit')?.qty === 3, line(wide, 'gpost'))
t('post and glass: the number of posts can be typed', line(run({ balStyle: 'glass-posts', postsOverride: 3 }), 'gpost')?.qty === 3)
t('post and glass: a negative number of posts is refused', (() => { try { run({ balStyle: 'glass-posts', postsOverride: -1 }); return false } catch { return true } })())

// ── frameless, framed, chrome spindles ──
const fr = run({ balStyle: 'glass-channel' })
t('frameless: glass, channel and a chrome handrail', keys(fr) === 'fglass,channel,mrail,mfit' && near(cost(fr, 'fglass'), RAKE * 210) && near(cost(fr, 'channel'), RAKE * 130), keys(fr))
t('frameless: the structure warning', warns(fr, 'relies on its channel'))
const bare = run({ balStyle: 'glass-channel', railFinish: 'none' })
t('frameless with no handrail: none priced, and warned', keys(bare) === 'fglass,channel' && warns(bare, 'has no handrail on it'), bare.warnings)
t('frameless with a wall handrail instead: no handrail warning', !warns(run({ balStyle: 'glass-channel', railFinish: 'none', wallHandrail: true }), 'no handrail'))
const gr = run({ balStyle: 'glass-rail', railFinish: 'oak' })
t('glass in oak rails', keys(gr) === 'gpanel,handrail,baserail,gseal,newel' && line(gr, 'handrail')?.unitCost === 28 && line(gr, 'baserail')?.unitCost === 22 && line(gr, 'newel')?.unitCost === 85, gr.lines)
t('glass in timber rails matches the stair', line(run({ balStyle: 'glass-rail' }), 'handrail')?.unitCost === 9)
const cs = run({ balStyle: 'chrome-spindles' })
t('chrome spindles: 29 of them, timber rails and newels', line(cs, 'cspindle')?.qty === 29 && line(cs, 'cspindle')?.unitCost === 6.5 && keys(cs) === 'cspindle,handrail,baserail,newel', keys(cs))
t('chrome spindles: no glass helper or glass warning', hours(cs, 'balhelp') === undefined && !warns(cs, 'toughened'))
const csm = run({ balStyle: 'chrome-spindles', railFinish: 'chrome' })
t('chrome spindles with a chrome handrail', keys(csm) === 'cspindle,mrail,mfit,baserail,newel', keys(csm))

// ── the wall handrail ──
const wall = run({ balSides: 0, wallHandrail: true, wallRailFinish: 'chrome' })
t('chrome wall handrail and chrome brackets', near(cost(wall, 'wallrail'), RAKE * 1.1 * 32) && line(wall, 'bracket')?.unitCost === 9 && part(wall) === 'a handrail on the wall side in polished chrome', wall.lines)
t('a timber wall handrail is as before', line(run({ balSides: 0, wallHandrail: true }), 'wallrail')?.unitCost === 9 && part(run({ balSides: 0, wallHandrail: true })) === 'a handrail on the wall side')

// ── who supplies what ──
t('blank supply follows the older single tick', balSupply(stair({ balClientSupplies: true })).rails === 'client' && balSupply(stair({ balClientSupplies: true, railSupply: 'us' })).rails === 'us' && balSupply(stair()).infill === 'us')
const theirGlass = run({ balStyle: 'glass-posts', infillSupply: 'client' })
t('client glass: our posts, clamps and handrail only', keys(theirGlass) === 'gpost,clamp,mrail,mfit', keys(theirGlass))
t('client glass: the fitting time is unchanged', hours(theirGlass, 'bal') === hours(gp, 'bal'))
t('client glass: said in the words, and two suppliers warned', part(theirGlass).endsWith('(the client supplies the glass panels)') && warns(theirGlass, 'different suppliers'), part(theirGlass))
const theirRails = run({ balStyle: 'glass-posts', railSupply: 'client' })
t('client posts and handrail: our glass only', keys(theirRails) === 'gpanel' && part(theirRails).endsWith('(the client supplies the posts and clamps and handrail)'), [keys(theirRails), part(theirRails)])
const theirs = run({ balStyle: 'glass-posts', balClientSupplies: true })
t('client everything: no balustrade materials, supplied by the client', keys(theirs) === '' && part(theirs).endsWith('(supplied by the client)'), part(theirs))
const mixedOld = run({ infillSupply: 'client' })
t('timber spindles bought by the client', keys(mixedOld) === 'handrail,baserail,newel' && part(mixedOld) === 'timber spindle balustrade along one side of the stair (the client supplies the spindles)', part(mixedOld))
const wallTheirs = run({ wallHandrail: true, wallRailSupply: 'client' })
t('only the wall handrail is the client\'s', !line(wallTheirs, 'wallrail') && !!line(wallTheirs, 'spindle') && part(wallTheirs).indexOf('client') < 0 && wallTheirs.stairs[0].parts[2] === 'a handrail on the wall side (supplied by the client)')
t('a supply left on a part the stair does not have is not a client supply', !anyClientSupply(stair({ balSides: 0, infillSupply: 'client' })) && !anyClientSupply(stair({ balStyle: 'glass', railSupply: 'client' })) && !anyClientSupply(stair({ wallRailSupply: 'client' })) && anyClientSupply(stair({ infillSupply: 'client' })))

// ── the words ──
const words = (p: Partial<Staircase>, off: string[] = [], labour = false) => {
  const r = run(p)
  const i: StairsDescriptionInput = { stairs: [{ id: 's1', ref: 'S1', location: '', parts: r.stairs[0].parts, bal: r.stairs[0].bal }], anyClientSupplied: anyClientSupply(stair(p)), occupied: false }
  if (off.length) { const ids = off.map(k => `${k}|s1`); i.cut = { ids: r.lines.map(l => l.id), off: new Set(ids), supply: new Set(labour ? ids : []) } }
  return { short: describeStairsShort(i), full: describeStairs(i) }
}
const notOf = (s: string) => s.split('\n').find(l => l.startsWith('Not included')) ?? ''
const promised = (s: string) => s.split('\n').filter(l => !l.startsWith('Not included')).join('\n')
const w = words({ balStyle: 'glass-posts' })
t('words: post and glass', w.short === 'Staircase and balustrade: S1.' && w.full.includes('post and glass balustrade along one side of the stair, with toughened glass panels, polished chrome posts and glass clamps and a polished chrome handrail'), w.full)
t('words: frameless', words({ balStyle: 'glass-channel' }).full.includes('frameless glass balustrade along one side of the stair, with frameless laminated glass panels, a base channel and a polished chrome handrail'), words({ balStyle: 'glass-channel' }).full)
t('words: glass in oak rails', words({ balStyle: 'glass-rail', railFinish: 'oak' }).full.includes('framed glass balustrade along one side of the stair, with toughened glass panels, a solid oak handrail, a base rail and newel posts'), words({ balStyle: 'glass-rail', railFinish: 'oak' }).full)
t('words: chrome spindles', words({ balStyle: 'chrome-spindles' }).full.includes('chrome spindle balustrade along one side of the stair, with chrome spindles, a softwood handrail, a base rail and newel posts'), words({ balStyle: 'chrome-spindles' }).full)
const cg = words({ balStyle: 'glass-posts', infillSupply: 'client' })
t('words: client glass is "fit only what the client supplies"', cg.full.includes('(fit only what the client supplies)') && cg.full.includes('(the client supplies the glass panels)') && cg.full.includes('we fit it only'), cg.full)
const ca = words({ balStyle: 'glass-posts', clientSupplies: true, balClientSupplies: true })
t('words: all by the client is never our supply', ca.full.startsWith('Fit the staircase and balustrade below, supplied by the client') && !/Supply and fit/.test(ca.full), ca.full)
const noGlassSupply = words({ balStyle: 'glass-posts' }, ['gpanel'], true)
t('words: glass unticked with labour: we still fit it', noGlassSupply.full.includes('post and glass balustrade') && notOf(noGlassSupply.full).includes('the supply of the toughened glass panels (we fit them)') && noGlassSupply.short.includes('supply of the toughened glass panels not included'), noGlassSupply)
const noGlass = words({ balStyle: 'glass-posts' }, ['gpanel'])
t('words: glass unticked: no glass balustrade claimed', !/glass panels|post and glass balustrade/.test(promised(noGlass.full)) && noGlass.full.includes('polished chrome posts and glass clamps and a polished chrome handrail along one side of the stair') && notOf(noGlass.full).includes('the toughened glass panels'), noGlass.full)
const noRail = words({ balStyle: 'glass-posts' }, ['mrail', 'mfit'])
t('words: handrail unticked is dropped', !promised(noRail.full).includes('chrome handrail') && notOf(noRail.full).includes('the metal handrail') && notOf(noRail.full).includes('the handrail fittings'), noRail.full)
const nothing = words({ balStyle: 'glass-posts' }, ['gpanel', 'gpost', 'clamp', 'mrail', 'mfit'])
t('words: all unticked: no balustrade at all', nothing.short === 'Staircase: S1.' && !/balustrade|chrome|glass/i.test(promised(nothing.full)), nothing)
for (const c of BAL_CHOICES) for (const p of [{}, { infillSupply: 'client' as const }, { railSupply: 'client' as const }, { balClientSupplies: true }, { balSides: 2 as const, landingBalLm: 2, wallHandrail: true, wallRailFinish: 'black' as const }]) {
  const r = run({ balStyle: c.id, ...p })
  const all = words({ balStyle: c.id, ...p })
  t(`every style reads tidily: ${c.id} ${JSON.stringify(p)}`, !/undefined|NaN|\[object|,\s*[,.]|\(\)| {2}|\.\./.test(all.short + all.full) && all.full.includes('balustrade'), all)
  // untick each line on its own: it must be listed, and never crash
  // (the screws and fixings have no words of their own, as before)
  for (const l of r.lines.filter(x => !x.id.startsWith('sundries'))) for (const labour of [false, true]) {
    const key = l.id.split('|')[0]
    const x = words({ balStyle: c.id, ...p }, [key], labour)
    t(`${c.id}: unticked ${key} is listed`, notOf(x.full).length > 0 && x.full !== all.full && !/undefined|,\s*[,.]| {2}/.test(x.short + x.full), x.full)
  }
}

// ── the screen, as a quote reopens it ──
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
function screen(p: Partial<Staircase>) {
  const state = JSON.parse(JSON.stringify({ stairs: [stair(p)] }))
  const quiet = console.error
  console.error = () => {}
  let html = ''
  try { html = renderToStaticMarkup(React.createElement(CalcScope as any, { assemblyId: 'x', initial: { id: 'x', values: { AssemblyStairsDemo: state } }, children: () => React.createElement(Stairs as any, {}) })) } finally { console.error = quiet }
  const boxes = [...html.matchAll(/<textarea[^>]*>([\s\S]*?)<\/textarea>/g)].map(m => decode(m[1]))
  return { html: decode(html), full: boxes[1] ?? '' }
}
const sc = screen({ balStyle: 'glass-posts', infillSupply: 'client', wallHandrail: true })
t('screen: the finish and the three supply choices', ['Glass panels with metal posts, clamps and a handrail', 'Posts, clamps and handrail finish', 'Posts (blank = worked out)', 'Glass panels: supply', 'Posts, clamps and handrail: supply', 'Wall handrail finish', 'Wall handrail and brackets: supply'].every(x => sc.html.includes(x)), sc.full)
t('screen: the words follow the choices', sc.full.includes('(the client supplies the glass panels)'), sc.full)
const plain = screen({})
t('screen: timber spindles show no finish choice', !plain.html.includes('Handrail finish') && plain.html.includes('Spindles: supply') && !plain.html.includes('Wall handrail finish'))

// ── stairs that are there already: the balustrade and handrail on their own ──
const ex = run({ existing: true })
t('existing stairs: no staircase materials at all', keys(ex) === 'handrail,baserail,spindle,newel' && !line(ex, 'kit') && !line(ex, 'sundries'), ex.lines)
t('existing stairs: no staircase labour or lifting', hours(ex, 'stair') === undefined && hours(ex, 'helper') === undefined && hours(ex, 'bal')! > 0 && ex.totalRisers === 0, ex.labour)
t('existing stairs: the same balustrade price as on a new stair', cost(ex, 'spindle') === cost(run(), 'spindle') && cost(ex, 'handrail') === cost(run(), 'handrail'))
t('existing stairs: no Part K stair warnings, no stairwell; old balustrade warned', !warns(run({ existing: true, goingMm: 150 }), 'going is') && !warns(ex, 'stairwell opening') && warns(ex, 'Taking out the old balustrade is not in this price'))
t('existing spiral kind is priced like any stair', !!line(run({ existing: true, kind: 'spiral' }), 'spindle'))
const measured = run({ existing: true, balStyle: 'glass-posts', rakeOverrideM: 5, wallHandrail: true })
t('existing stairs: the measured length is used', near(cost(measured, 'gpanel'), 600) && near(line(measured, 'wallrail')?.qty, 5.5) && line(measured, 'gpost')?.qty === 6, measured.lines)
t('a measured length on a NEW stair is ignored', near(cost(run({ balStyle: 'glass-posts', rakeOverrideM: 5 }), 'gpanel'), RAKE * 120))
t('existing stairs: a length of nothing is refused', (() => { try { run({ existing: true, rakeOverrideM: 0 }); return false } catch { return true } })())
const keep = run({ existing: true, newelsOverride: 0 })
t('old posts kept: none priced, less time, and said', !line(keep, 'newel') && hours(keep, 'bal')! < hours(ex, 'bal')! && keep.stairs[0].parts.includes('the existing newel posts kept'), keep.stairs[0].parts)
t('new posts can be typed', line(run({ existing: true, newelsOverride: 4 }), 'newel')?.qty === 4)
t('posts typed on a new stair are ignored', line(run({ newelsOverride: 0 }), 'newel')?.qty === 2)
t('rods with old posts: no rails of the client to supply', !anyClientSupply(stair({ existing: true, balStyle: 'rods', newelsOverride: 0, railSupply: 'client' })))
t('a client-supplies-the-staircase tick left behind does nothing', !anyClientSupply(stair({ existing: true, clientSupplies: true })))
t('nothing chosen is warned', warns(run({ existing: true, balSides: 0 }), 'nothing is priced for these stairs'))

const there = (p: Partial<Staircase>, off: string[] = [], labour = false) => {
  const r = run({ existing: true, ...p })
  const i: StairsDescriptionInput = { stairs: [{ id: 's1', ref: 'S1', location: '', parts: r.stairs[0].parts, bal: r.stairs[0].bal, existing: true }], anyClientSupplied: anyClientSupply(stair({ existing: true, ...p })), occupied: false }
  if (off.length) { const ids = off.map(k => `${k}|s1`); i.cut = { ids: r.lines.map(l => l.id), off: new Set(ids), supply: new Set(labour ? ids : []) } }
  return { short: describeStairsShort(i), full: describeStairs(i) }
}
const e = there({ balStyle: 'glass-posts' })
t('words: existing stairs', e.short === 'Balustrade to the existing stairs: S1.' && e.full.startsWith('Supply and fit the balustrade below to the existing stairs, measured on site and fixed to the stairs and the structure.') && e.full.includes('S1: post and glass balustrade along one side of the stair'), e)
t('words: existing stairs claim no staircase', !/straight flight|risers|staircase|stairwell|floor-to-floor/i.test(e.full) && notOf(e.full).includes('taking out any old balustrade or handrail, repairs or alterations to the existing stairs') && e.full.includes('The new guarding and handrails are set out to Part K'), e.full)
const ec = there({ balClientSupplies: true })
t('words: client everything on existing stairs', ec.full.startsWith('Fit the balustrade below to the existing stairs, supplied by the client') && ec.full.includes('Where the client supplies the balustrade or handrail'), ec.full)
t('words: a wall handrail only', there({ balSides: 0, wallHandrail: true }).short === 'Handrail to the existing stairs: S1.')
const kw = there({ newelsOverride: 0 })
t('words: old posts kept', kw.full.includes('timber spindle balustrade along one side of the stair; the existing newel posts kept.') && kw.full.startsWith('Supply and fit'), kw.full)
t('words: old posts kept, client everything', there({ newelsOverride: 0, balClientSupplies: true }).full.startsWith('Fit the balustrade below to the existing stairs, supplied by the client'))
const kOff = there({ newelsOverride: 0 }, ['spindle'])
t('words: no new posts claimed when kept and the spindles are unticked', !kOff.full.replace('the existing newel posts kept', '').includes('newel posts') && kOff.full.includes('handrail and base rail along one side'), kOff.full)
const allOff = there({ newelsOverride: 0 }, ['spindle', 'handrail', 'baserail'])
t('words: everything unticked says nothing is kept or fitted', !allOff.full.includes('newel posts kept') && !/balustrade along/.test(allOff.full), allOff.full)
{
  const a = stair(), b = { ...stair({ existing: true, balStyle: 'chrome-spindles' }), id: 's2', ref: 'S2' }
  const r = calculateStairs({ stairs: [a, b], jobSituationId: 'empty', situations: DEFAULT_STAIR_SITUATIONS, rates: {} })
  const i: StairsDescriptionInput = { stairs: [a, b].map(s => { const x = r.stairs.find(y => y.stairId === s.id)!; return { id: s.id, ref: s.ref, location: s.location, parts: x.parts, bal: x.bal, existing: !!s.existing } }), anyClientSupplied: false, occupied: false }
  const short = describeStairsShort(i), full = describeStairs(i)
  t('words: a new stair and an existing one together', short === 'Staircase and balustrade: S1 and S2.' && full.includes('S2, existing stairs: chrome spindle balustrade') && full.includes('taking out the old staircase or any old balustrade') && r.warnings.some(x => x.includes('stairwell')), full)
}
for (const c of BAL_CHOICES) for (const p of [{}, { newelsOverride: 0 }, { balClientSupplies: true }]) {
  const r = run({ existing: true, balStyle: c.id, ...p })
  const all = there({ balStyle: c.id, ...p })
  t(`existing, reads tidily: ${c.id} ${JSON.stringify(p)}`, !/undefined|NaN|,\s*[,.]|\(\)| {2}|\.\./.test(all.short + all.full) && !/staircase/i.test(all.full), all)
  for (const l of r.lines) for (const labour of [false, true]) {
    const x = there({ balStyle: c.id, ...p }, [l.id.split('|')[0]], labour)
    t(`existing ${c.id}: unticked ${l.id} is listed`, x.full !== all.full && !/undefined|,\s*[,.]| {2}/.test(x.short + x.full), x.full)
  }
}
const exScreen = screen({ existing: true })
t('screen: existing stairs hide the staircase choices', exScreen.html.includes('+ Balustrade only (existing stairs)') && exScreen.html.includes('Length up the stair (m)') && exScreen.html.includes('New newel posts') && !exScreen.html.includes('Supplied and made') && !exScreen.html.includes('The client supplies the staircase') && !exScreen.html.includes('Risers — blank'), exScreen.full)
t('screen: existing stairs words', exScreen.full.startsWith('Supply and fit the balustrade below to the existing stairs'), exScreen.full)
const exAi = joineryFromScope('join-stairs-calc', { stairs: [{ existingStairs: true, balStyle: 'glass-posts', balustradeLengthM: 4.2, newNewelPosts: 0 }] })!
const ea = (exAi.values.AssemblyStairsDemo.stairs as Staircase[])[0]
t('AI: existing stairs with a measured length', ea.existing === true && ea.rakeOverrideM === 4.2 && ea.newelsOverride === 0 && exAi.assumed.length === 0, [ea, exAi.assumed])
const noLen = joineryFromScope('join-stairs-calc', { stairs: [{ existingStairs: true }] })!
t('AI: no length is said', noLen.assumed.length === 1 && noLen.assumed[0].includes('measure it'), noLen.assumed)

// ── the AI quote ──
const ai = joineryFromScope('join-stairs-calc', { stairs: [{ balStyle: 'glass-posts', handrailFinish: 'stainless', balClientSupplies: true, wallHandrail: true }] })
const st = (ai?.values.AssemblyStairsDemo.stairs as Staircase[])?.[0]
t('AI: style, finish and client supply are read', st?.balStyle === 'glass-posts' && st.railFinish === 'stainless' && st.wallRailFinish === 'stainless' && st.balClientSupplies === true, st)
const junk = (joineryFromScope('join-stairs-calc', { stairs: [{ balStyle: 'gold', handrailFinish: 'none', balClientSupplies: 'yes' }] })?.values.AssemblyStairsDemo.stairs as Staircase[])[0]
t('AI: nonsense is ignored', junk.balStyle === 'spindles' && junk.railFinish === undefined && junk.balClientSupplies === false, junk)
t('AI: told the new words', ['glass-posts', 'glass-channel', 'glass-rail', 'chrome-spindles', 'handrailFinish', 'balClientSupplies'].every(x => joineryPromptGuide().includes(x)))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
