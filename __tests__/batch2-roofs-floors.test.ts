/**
 * Wording, batch 2, roofs and floors.
 *  Rule 1: with labour priced, an unticked MATERIAL is still fitted by us and only its supply is left out; plant, subcontract work and services stay "not included"; with no labour the batch 1 words stand.
 *  Rule 2: the faults found by the audit (claims for things not priced, and wrong materials).
 * (The old tests, switched-off-roofs-floors*.test.ts, still hold the words as they were with nothing unticked.)
 *
 * Run with:   npx tsx __tests__/batch2-roofs-floors.test.ts
 */
import { describeFlatRoof, describeFlatRoofShort, type FlatRoofDescriptionInput, type FlatRoofOff } from '../lib/flat-roof-description'
import { describeMonoPitchRoof, describeMonoPitchRoofShort, type MonoPitchDescriptionInput } from '../lib/mono-pitch-roof-description'
import { describeGableRoof, describeGableRoofShort, type GableRoofDescriptionInput } from '../lib/gable-roof-description'
import { describeHipRoof, describeHipRoofShort, type HipRoofDescriptionInput } from '../lib/hip-roof-description'
import { describePitchedRoofCovering, describePitchedRoofCoveringShort, type PitchedRoofCoveringDescriptionInput } from '../lib/pitched-roof-covering-description'
import { describeRooflights, describeRooflightsShort } from '../lib/rooflight-description'
import { describeFasciaSoffit, describeFasciaSoffitShort, type FasciaSoffitDescriptionInput } from '../lib/fascia-soffit-description'
import { calculateRoofJoin, describeRoofJoin } from '../lib/roof-extras'
import { describeScreedFloor, describeScreedFloorShort, type ScreedFloorDescriptionInput } from '../lib/screed-floor-description'
import { describeFloorOverlay, describeFloorOverlayShort, type FloorOverlayDescriptionInput } from '../lib/floor-overlay-description'
import { describeConcreteSlabFloor, describeConcreteSlabFloorShort, type ConcreteSlabDescriptionInput } from '../lib/concrete-slab-floor-description'
import { describeBlockBeamFloor, describeBlockBeamFloorShort, type BlockBeamDescriptionInput } from '../lib/block-beam-floor-description'
import { describeSuspendedTimberFloor, describeSuspendedTimberFloorShort, type SuspendedTimberDescriptionInput } from '../lib/suspended-timber-floor-description'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const also = (s: string) => /Also not included: ([^\n]*)/.exec(s)?.[1] ?? ''
type Words = { short: string; full: string }
/** with labour priced: the claim stays, "supply" is not promised for it, and its supply is listed */
const fitted = (name: string, w: Words, claim: RegExp, listed: string, shortNote?: string) => {
  t(`${name}: still fitted`, claim.test(w.full), w.full)
  t(`${name}: supply listed`, also(w.full).includes('the supply of ') && also(w.full).includes(listed) && also(w.full).includes('(we fit it)'), also(w.full))
  t(`${name}: never "supply and"`, !/Supply and (construct|lay|fix|fit)/.test(w.full), w.full)
  if (shortNote) t(`${name}: short line`, w.short.includes(shortNote), w.short)
}

// ── flat roof ──
const flat: FlatRoofDescriptionInput = {
  buildUp: 'warm', lengthMm: 5000, widthMm: 3200, fallRatio: 80, joistSystem: 'c24', joistDepth: 175, centresMm: 400, deckLabel: '18mm WBP plywood', strutting: true, insulationMm: 120, covering: 'grp', fascia: true, downpipes: 1,
  edges: { high: 'abutment', low: 'gutter', left: 'free', right: 'free' }, ledgerEnds: 1, wallPlateEnds: 1, endStraps: false, sideStrapped: false, abutmentLm: 5, edgeTrimLm: 11.4, gutterLm: 5, brand: 'Cure It', openings: [],
}
type Part = 'complete' | 'structure' | 'covering' | 'gutters'
const fr = (part: Part, patch: Partial<FlatRoofDescriptionInput> = {}): Words => ({ short: describeFlatRoofShort({ ...flat, ...patch }, part), full: describeFlatRoof({ ...flat, ...patch }, part) })
const lab = (off: FlatRoofOff, part: Part, patch: Partial<FlatRoofDescriptionInput> = {}) => fr(part, { ...patch, off, labourPriced: true })

fitted('joists', lab({ joists: true }, 'structure'), /Construct the structure[\s\S]*solid timber joists at 400mm/, 'the joists', '(supply of joists not included)')
fitted('posi joists', lab({ joists: true }, 'structure', { joistSystem: 'posi', joistDepth: 250 }), /250mm deep Posi-joists at/, 'the joists')
t('posi joists not "supplied to length"', !lab({ joists: true }, 'structure', { joistSystem: 'posi' }).full.includes('supplied to length'))
fitted('deck', lab({ deck: true }, 'complete'), /Construct a warm flat roof[\s\S]*WBP plywood deck/, 'the deck', '(supply of deck not included)')
fitted('grp covering', lab({ grpMat: true, grpResin: true }, 'covering'), /Lay the insulation and waterproof covering[\s\S]*fibreglass \(GRP\) roof/, 'the GRP fibreglass covering', '(supply of waterproof covering not included)')
fitted('insulation', lab({ insulation: true }, 'covering'), /120mm rigid PIR insulation/, 'the insulation', '(supply of insulation not included)')
fitted('edge trims', lab({ edgeTrim: true }, 'covering'), /with GRP edge trims/, 'the edge trims', '(supply of edge trims not included)')
fitted('gutter', lab({ gutter: true, rainwater: false }, 'gutters'), /Fix the rainwater goods[\s\S]*gutter is fixed/, 'the gutter', '(supply of gutter not included)')
fitted('all rainwater', lab({ gutter: true, downpipes: true, fascia: true, rainwater: true }, 'gutters'), /Fix the rainwater goods[\s\S]*gutter is fixed/, 'the downpipes', '(supply of gutter and downpipes not included)')
fitted('two things', lab({ joists: true, deck: true }, 'structure'), /joists/, 'the joists and the deck', '(supply of joists and deck not included)')
// no labour priced: as batch 1 had it
let w = fr('structure', { off: { joists: true }, labourPriced: false })
t('no labour: not included, nothing fitted', w.full.startsWith('Works to') && also(w.full) === 'the joists.' && w.short.includes('(joists not included)'), w)
// nothing unticked: labour priced changes nothing
for (const part of ['complete', 'structure', 'covering', 'gutters'] as Part[]) t(`${part}: labour priced, nothing unticked, same words`, JSON.stringify(fr(part, { labourPriced: true, off: {} })) === JSON.stringify(fr(part)))

// downpipes and gutters that are not priced
w = fr('gutters', { downpipes: 0 })
t('no downpipe chosen: none claimed', w.short === 'Gutter — uPVC half-round gutter, 5.0m.' && !/with \d+ downpipe|downpipe is fixed/.test(w.full), w)
w = fr('gutters', { downpipes: 0, gutterLm: 0, rainwaterPriced: false, fascia: false })
t('nothing priced: nothing claimed', w.short === 'Rainwater goods — none included.' && w.full.startsWith('No rainwater goods are included'), w)
w = fr('gutters', { downpipes: 0, gutterLm: 0, rainwaterPriced: false })
t('only the fascia priced', w.short === 'Fascia board to the flat roof.' && w.full.startsWith('Supply and fix the fascia board'), w)
t('complete, no downpipe', !/with \d+ downpipe/.test(fr('complete', { downpipes: 0 }).full))
// the edges that have the gutter
const along = (edges: Partial<FlatRoofDescriptionInput['edges']>, extra: Partial<FlatRoofDescriptionInput> = {}) => fr('gutters', { ...extra, edges: { high: 'free', low: 'free', left: 'free', right: 'free', ...edges } }).full
t('low edge', along({ low: 'gutter' }).includes('fixed along the low edge,'), along({ low: 'gutter' }))
t('high edge', along({ high: 'gutter' }).includes('fixed along the high edge,'))
t('two edges', along({ low: 'gutter', left: 'gutter' }).includes('fixed along the low edge and the left-hand edge,'))
t('across: the right is the low edge', along({ right: 'gutter' }, { fallAcross: true }).includes('fixed along the low edge,'))
t('across: a side edge', along({ low: 'gutter' }, { fallAcross: true }).includes('fixed along a side edge,'))
t('across: both sides', along({ low: 'gutter', high: 'gutter' }, { fallAcross: true }).includes('fixed along both side edges,'))
t('no gutter edge (pipe added by hand)', along({}, {}).includes('fixed to the roof,'))
// parapet outlets and hoppers named on the gutters' line
const parapet: FlatRoofDescriptionInput['parapet'] = { lm: 3.2, heightMm: 450, type: 'cavity-brick-block', rainwaterOutlets: 2, overflowOutlets: 1 }
const drain = { parapet, drainParts: { outlets: 2, overflows: 1, hoppers: 2 }, edges: { high: 'abutment', low: 'gutter', left: 'free', right: 'parapet' } as const }
w = fr('gutters', drain)
t('outlets named, short', w.short === 'Gutters and downpipes — uPVC half-round gutter, 5.0m, with 1 downpipe, 2 rainwater outlets through the parapet, 1 overflow outlet and 2 hopper heads.', w.short)
t('outlets named, full', w.full.includes('2 rainwater outlets through the parapet, 1 overflow outlet and 2 hopper heads are fitted.'), w.full)
t('one item is', fr('gutters', { ...drain, drainParts: { outlets: 0, overflows: 0, hoppers: 1 } }).full.includes('1 hopper head is fitted.'))
w = fr('gutters', { ...drain, off: { parapetOutlets: true, hoppers: true, other: ['the hopper heads'] } })
t('outlets unticked, no labour', !/rainwater outlet|hopper head(s)? (is|are)/.test(w.full.replace(/Also not included[^\n]*/, '')) && also(w.full).includes('the rainwater outlets through the parapet'), w.full)
w = lab({ parapetOutlets: true, hoppers: true, other: ['the hopper heads'] }, 'gutters', drain)
fitted('outlets unticked, labour', w, /2 rainwater outlets through the parapet/, 'the rainwater outlets through the parapet', '(supply of rainwater outlets and hopper heads not included)')
t('no outlet fitting chosen: not claimed in the whole roof', !fr('complete', { ...drain, drainParts: { outlets: 0, overflows: 1, hoppers: 0 } }).full.includes('The rainwater leaves through'))
t('whole roof still names its outlets', fr('complete', drain).full.includes('The rainwater leaves through 2 outlets'))
// a part from another system
w = fr('gutters', { gutterLabel: 'aluminium', downpipeLabel: 'uPVC half-round' })
t('aluminium gutter named', w.short.startsWith('Gutters and downpipes — aluminium gutter') && w.short.includes('1 uPVC half-round downpipe') && w.full.includes('An aluminium gutter is fixed'), w)
w = fr('gutters', { gutterLabel: 'uPVC half-round', downpipeLabel: 'aluminium' })
t('aluminium downpipe named', w.short.includes('with 1 aluminium downpipe') && w.full.includes('with 1 aluminium downpipe to take'), w)
t('two gutter makes', fr('gutters', { gutterLabel: 'uPVC half-round and aluminium' }).full.includes('Gutters in uPVC half-round and aluminium are fixed'))

// every trim set to None
for (const part of ['covering', 'complete'] as Part[]) {
  w = fr(part, { edgeTrims: false, fascia: false })
  t(`${part}: no edge trims claimed`, !/edge trim|drip trim|roof edges are finished/.test(`${w.short} ${w.full}`), w)
}
// a cold roof's eaves strips are on the structure line only
w = fr('covering', { buildUp: 'cold' })
t('cold covering: no eaves strips or ventilated gap claimed', !/with[^.\n]*ventilation strips|a ventilated air gap/.test(w.full) && w.full.includes('The ventilation strips at the eaves are not included in this price'), w.full)
t('cold whole roof still has them', fr('complete', { buildUp: 'cold' }).full.includes('a ventilated air gap above it, ventilation strips at the eaves'))
t('garage structure with cold insulation keeps them', fr('structure', { buildUp: 'cold', garage: true, insulationWithStructure: true }).full.includes('ventilation strips at the eaves'))
// a warm roof with no insulation thickness
for (const part of ['covering', 'complete', 'structure'] as Part[]) {
  w = fr(part, { insulationMm: 0 })
  t(`${part}: 0mm is not insulated`, !/warm|insulation and|roof insulation|^Insulation:|0mm PIR/m.test(`${w.short}\n${w.full.replace(/Not included[^\n]*/g, '')}`), w)
}
t('0mm covering still has the vapour control layer', fr('covering', { insulationMm: 0 }).full.includes('Vapour control: a vapour control layer over the deck.'))
w = fr('structure', { insulationMm: 0, garage: true, insulationWithStructure: true })
t('0mm garage structure', !w.short.includes('insulation') && w.full.includes('Not included: the insulation, the covering'), w)
t('0mm cold covering', !/Insulation:|mineral wool|roof insulation/.test(`${fr('covering', { buildUp: 'cold', insulationMm: 0 }).short}${fr('covering', { buildUp: 'cold', insulationMm: 0 }).full}`))
// fitting the rooflights priced on the structure
const opening = { openings: [{ kind: 'lantern' as const, widthMm: 1500, depthMm: 1000, trimmers: 3 as const }] }
for (const part of ['structure', 'complete'] as Part[]) {
  w = fr(part, { ...opening, fittingRooflights: true })
  t(`${part}: fitting is claimed`, w.full.includes('We fit the rooflight; its supply is not included.') && w.full.includes('Not included: the supply of the rooflights, ') && !/fitted separately|the rooflights themselves/.test(w.full), w.full)
  t(`${part}: not ticked, as before`, fr(part, opening).full.includes('The rooflights themselves are supplied and fitted separately.'))
}

// ── mono, gable, hip ──
const mono: MonoPitchDescriptionInput = { lengthM: 5, spanM: 3, pitchDeg: 15, rafterCount: 14, rafterSectionLabel: '47×150 C24', highWallConnection: 'ledger', slopeAreaM2: 17.1, openings: [{ kind: 'dome', widthMm: 900, depthMm: 900, trimmers: 2 }] }
const mr = (p: Partial<MonoPitchDescriptionInput>): Words => ({ short: describeMonoPitchRoofShort({ ...mono, ...p }), full: describeMonoPitchRoof({ ...mono, ...p }) })
fitted('mono rafters', mr({ labourPriced: true, off: { rafters: true, ledger: true } }), /Rafters: 14 ×[\s\S]*ledger plate is bolted/, 'the rafters and the ledger plate', '(supply of rafters and ledger plate not included)')
w = mr({ fittingRooflights: true })
t('mono: fitting is claimed', w.full.includes('We fit the rooflight; its supply is not included.') && w.full.includes('Not included: the supply of the rooflights, ') && !w.full.includes('fitted separately'), w.full)
t('mono: not ticked, as before', mr({}).full.includes('The rooflights themselves are supplied and fitted separately.'))
t('mono: labour priced, nothing unticked, same words', JSON.stringify(mr({ labourPriced: true, off: {} })) === JSON.stringify(mr({})))
t('mono: no labour as batch 1', mr({ off: { rafters: true } }).short.includes('(rafters not included)') && also(mr({ off: { rafters: true } }).full) === 'the rafters.')

const gable: GableRoofDescriptionInput = { lengthM: 8, spanM: 6, pitchDeg: 35, endA: 'existing-wall', endB: 'gable', rafterCount: 42, rafterSectionLabel: '47×150 C24', ridgeLm: 8, ceilingJoistCount: 21, slopeAreaM2: 64.5 }
const gr = (p: Partial<GableRoofDescriptionInput>): Words => ({ short: describeGableRoofShort({ ...gable, ...p }), full: describeGableRoof({ ...gable, ...p }) })
fitted('gable', gr({ labourPriced: true, off: { rafters: true, ridge: true, ceilingJoists: true } }), /42 ×[\s\S]*ridge board[\s\S]*Ceiling joists:/, 'the rafters, the ridge board and the ceiling joists', '(supply of rafters, ridge board and ceiling joists not included)')
t('gable: labour priced, nothing unticked, same words', JSON.stringify(gr({ labourPriced: true, off: {} })) === JSON.stringify(gr({})))

const hip: HipRoofDescriptionInput = { lengthM: 10, spanM: 6, pitchDeg: 30, endA: 'hip', endB: 'hip', isPyramid: false, ridgeLm: 4, rafterSectionLabel: '47×150 C24', commonRafterCount: 22, hipRafterCount: 4, jackRafterCount: 28, ceilingJoistCount: 26, slopeAreaM2: 80.8 }
const hr = (p: Partial<HipRoofDescriptionInput>): Words => ({ short: describeHipRoofShort({ ...hip, ...p }), full: describeHipRoof({ ...hip, ...p }) })
fitted('hip', hr({ labourPriced: true, off: { jackRafters: true } }), /28 jack/, 'the jack rafters', '(supply of jack rafters not included)')
t('hip: labour priced, nothing unticked, same words', JSON.stringify(hr({ labourPriced: true, off: {} })) === JSON.stringify(hr({})))
const noHips: Partial<HipRoofDescriptionInput> = { endA: 'gable', endB: 'existing-wall', hipRafterCount: 0, jackRafterCount: 0, commonRafterCount: 52, ridgeLm: 10 }
for (const [name, p] of [['all ticked', noHips], ['ridge unticked', { ...noHips, off: { ridge: true } }], ['labour', { ...noHips, off: { ridge: true }, labourPriced: true }]] as const) {
  w = hr(p)
  t(`no hipped ends (${name}): hips not mentioned`, !/\bhips?\b|hipped|jack/i.test(`${w.short}\n${w.full}`) && w.short.startsWith('Pitched roof structure'), w)
}
t('one hipped end keeps the words', hr({ endB: 'gable' }).short.startsWith('Hip roof structure') && hr({ endB: 'gable' }).full.includes('including under any hipped end'))

// joining an existing roof: the leadwork and the making good are the covering's, not the structure's
for (const kind of ['roof-abut', 'roof-valley', 'roof-over'] as const) {
  const words = describeRoofJoin(calculateRoofJoin({ kind, joinMm: 6000, spanMm: 6000, pitchDeg: 35, rafterCentresMm: 400 }))
  const [claimed, rest] = words.split(/(?<=\.) (?=The lead)/)
  t(`${kind}: no leadwork claimed`, !/lead|flashed|made good|making good/i.test(claimed), words)
  t(`${kind}: said to be left to the covering`, !!rest && rest.includes('belong to the roof covering and are not included in this price') && rest.includes('making good the existing tiling'), words)
  t(`${kind}: no claim that it is priced elsewhere`, !/priced/.test(words), words)
}

// ── pitched covering ──
const cov: PitchedRoofCoveringDescriptionInput = { material: 'concrete-tile', slopeAreaM2: 61, battenGaugeMm: 345, ridgeLm: 8, hipLm: 2, vergeLm: 7.6, abutmentLm: 7.6, soakerCount: 23, valleyLm: 4, joinAbutmentLm: 1.5, makeGoodM2: 3 }
const cr = (p: Partial<PitchedRoofCoveringDescriptionInput>): Words => ({ short: describePitchedRoofCoveringShort({ ...cov, ...p }), full: describePitchedRoofCovering({ ...cov, ...p }) })
t('felt is felt', cr({ underlay: 'felt' }).full.includes('and roofing felt, 61.0m²') && !cr({ underlay: 'felt' }).full.includes('breather'))
t('felt unticked', also(cr({ underlay: 'felt', off: { membrane: true } }).full) === 'the roofing felt.')
t('breather as before', cr({ underlay: 'breather' }).full === cr({}).full && cr({}).full.includes('a breather membrane'))
fitted('tiles', cr({ labourPriced: true, off: { covering: true, ridge: true } }), /Covering: concrete interlocking tiles[\s\S]*ridge capping/, 'the concrete interlocking tiles and the ridge capping', '(supply of concrete interlocking tiles and ridge capping not included)')
fitted('make good', cr({ labourPriced: true, off: { makeGood: true } }), /lifted and relaid/, 'the replacement materials to make good the existing roof at the join')
t('covering: labour priced, nothing unticked, same words', JSON.stringify(cr({ labourPriced: true, off: {} })) === JSON.stringify(cr({})))

// ── fascias ──
const fs: FasciaSoffitDescriptionInput = { eavesLm: 12, vergeLm: 6.4, fasciaMaterial: 'timber', fasciaDepthMm: 175, soffitMaterial: 'upvc', soffitVented: true, soffitWidthMm: 300, bargeMaterial: 'timber' }
const fa = (p: Partial<FasciaSoffitDescriptionInput>): Words => ({ short: describeFasciaSoffitShort({ ...fs, ...p }), full: describeFasciaSoffit({ ...fs, ...p }) })
w = fa({})
t('each material named', w.short === 'timber fascia and uPVC vented soffit, 12.0m and timber barge board, 6.4m.', w.short)
t('never painted', !/paint/i.test(`${w.short}${w.full}`) && w.full.includes('12.0m of timber fascia board') && w.full.includes('12.0m of uPVC soffit board'), w)
t('same material once', fa({ soffitMaterial: 'timber' }).short.startsWith('timber fascia and vented soffit, 12.0m'))
fitted('fascia', fa({ labourPriced: true, off: { fascia: true, corners: true } }), /fascia board[\s\S]*are fitted where the runs meet/, 'the fascia board and the corner trims', '(supply of fascia not included)')
t('fascia: labour priced, nothing unticked, same words', JSON.stringify(fa({ labourPriced: true, off: {} })) === JSON.stringify(fa({})))

// ── rooflights ──
const lights = [{ id: '1', kind: 'roof-window' as const, widthMm: 780, depthMm: 980, qty: 2, veluxPreset: 'mk04' as const, opening: 'electric' as const }, { id: '2', kind: 'hatch' as const, widthMm: 600, depthMm: 600, qty: 1 }]
const rl = (offs: Parameters<typeof describeRooflights>[1], labour?: boolean): Words => ({ short: describeRooflightsShort(lights, offs, labour), full: describeRooflights(lights, offs, labour) })
for (const labour of [undefined, true, false]) {
  for (const offs of [[], [{ flashing: true }, {}], [{ unit: true }, {}]]) t(`no lining claimed (${labour}, ${JSON.stringify(offs)})`, !/lining/.test(rl(offs, labour).full), rl(offs, labour).full)
}
t('window with its flashing kit', rl([], true).full.includes('electrically operated, with its flashing kit.'))
t('priced fitting, nothing unticked, same words', JSON.stringify(rl([{}, {}], true)) === JSON.stringify(rl(undefined)))
w = rl([], false)
t('no fitting priced: not claimed', !/Supply and fit|[Ff]it the rooflights below/.test(w.full) && w.full.startsWith('Supply the rooflights below.') && also(w.full) === 'fitting the rooflights.' && w.short.endsWith('(fitting not included).'), w)
w = rl([{ unit: true }, {}], false)
t('no fitting, unit unticked', w.short.endsWith('(supply of 2 × MK04 (78 × 98cm) roof windows and fitting not included).') && also(w.full).includes('the supply of 2 × MK04') && also(w.full).includes('fitting the rooflights'), w)
w = rl([{ unit: true }, { flashing: true }], true)
t('fitted, supply left out: heading', w.full.startsWith('Fit the rooflights below.') && !w.full.includes('Supply and fit'), w.full)
t('fitted, supply left out: rows', w.full.includes('electrically operated, with its flashing kit. Supply of the roof windows not included (we fit them).') && w.full.includes('Access hatch (1): 600 × 600mm, insulated, with its flashing kit.'), w.full)
t('fitted, supply left out: listed', also(w.full) === 'the supply of 2 × MK04 (78 × 98cm) roof windows and the flashing kit for the access hatch (we fit it).', also(w.full))
t('fitted, supply left out: short', w.short === 'Rooflights — 2 × MK04 (78 × 98cm) roof windows (electric opening) and 1 × 600 × 600mm access hatch (supply of 2 × MK04 (78 × 98cm) roof windows not included).', w.short)
t('fitted, electric kit not supplied', rl([{ electric: true }, {}], true).short.includes('(supply of the electric opening kit not included)'))
w = rl([{ unit: true }, { unit: true }], true)
t('fitted, nothing supplied', w.full.includes('The rooflights themselves are not supplied.') && w.full.includes('(we fit it)'), w.full)

// ── floors ──
const screed: ScreedFloorDescriptionInput = { areaM2: 20, screedType: 'sand-cement', thicknessMm: 65, insulationMm: 75, dpm: true, edgeStrip: true, mesh: true }
const sc = (p: Partial<ScreedFloorDescriptionInput>): Words => ({ short: describeScreedFloorShort({ ...screed, ...p }), full: describeScreedFloor({ ...screed, ...p }) })
fitted('screed insulation', sc({ labourPriced: true, off: { insulation: true, mesh: true } }), /Lay 75mm rigid insulation[\s\S]*Lay reinforcing mesh/, 'the insulation boards and the reinforcing mesh', '(supply of insulation not included)')
w = sc({ labourPriced: true, off: { screed: true } })
t('the firm\'s screed stays not included', !/screeding firm supplies/.test(w.full) && also(w.full) === 'the screed itself.' && w.short.includes('(screed not included)'), w)
w = sc({ labourPriced: true, off: { screed: true, mesh: true, dpm: true } })
t('screed off and materials off', w.full.includes('Fit reinforcing mesh for the screed.') && !w.full.includes('Supply reinforcing') && also(w.full).includes('the screed itself and the supply of the membrane and the reinforcing mesh (we fit it)'), w.full)
t('screed: labour priced, nothing unticked, same words', JSON.stringify(sc({ labourPriced: true, off: {} })) === JSON.stringify(sc({})))

const slc: FloorOverlayDescriptionInput = { areaM2: 20, kind: 'self-levelling', thicknessMm: 5, primer: true, edgeStrip: true }
const ov = (p: Partial<FloorOverlayDescriptionInput>): Words => ({ short: describeFloorOverlayShort({ ...slc, ...p }), full: describeFloorOverlay({ ...slc, ...p }) })
fitted('compound', ov({ labourPriced: true, off: { compound: true } }), /Pour and spread[\s\S]*floor level rises/, 'the self-levelling compound', '(supply of self-levelling compound not included)')
fitted('ply', ov({ kind: 'plywood', thicknessMm: 18, labourPriced: true, off: { ply: true, fixings: true } }), /Fix 18mm plywood[\s\S]*screwed down/, 'the plywood sheets and the screws and fixings', '(supply of plywood not included)')
t('overlay: labour priced, nothing unticked, same words', JSON.stringify(ov({ labourPriced: true, off: {} })) === JSON.stringify(ov({})))

const slab: ConcreteSlabDescriptionInput = { areaM2: 30, digDepthMm: 300, hardcoreMm: 150, blindingMm: 50, dpm: true, insulationMm: 100, slabMm: 150, mix: 'C25', meshLayers: 1, edgeStrip: true, powerFloat: true, placing: 'pump', insulated: true }
const sl = (p: Partial<ConcreteSlabDescriptionInput>): Words => ({ short: describeConcreteSlabFloorShort({ ...slab, ...p }), full: describeConcreteSlabFloor({ ...slab, ...p }) })
fitted('concrete', sl({ labourPriced: true, off: { concrete: true, insulation: true } }), /Pour 150mm of C25[\s\S]*/, 'the insulation board and the concrete', '(supply of concrete and insulation not included)')
w = sl({ labourPriced: true, off: { excavator: true, spoil: true, pump: true, powerFloat: true } })
t('slab plant and services stay not included', !/Excavate|by pump|power-float the/.test(w.full) && also(w.full) === 'digging out the floor, taking the soil away, the concrete pump and power-floating the surface.', w.full)
w = sl({ labourPriced: true, off: { excavator: true, concrete: true } })
t('slab both kinds', also(w.full) === 'digging out the floor and the supply of the concrete (we fit it).', also(w.full))
t('slab: labour priced, nothing unticked, same words', JSON.stringify(sl({ labourPriced: true, off: {} })) === JSON.stringify(sl({})))
// an insulated floor with no insulation is not called insulated
w = sl({ insulationMm: 0 })
t('insulated floor with none', w.short.startsWith('Concrete floor slab,') && !/insulat(ed|ion board)/i.test(`${w.short} ${w.full.replace(/Fit edge insulation strip[^\n]*/, '')}`), w)
t('insulated floor with some', sl({}).short.startsWith('Insulated concrete floor,') && sl({ labourPriced: true, off: { insulation: true } }).short.startsWith('Insulated concrete floor,'))

const bb: BlockBeamDescriptionInput = { areaM2: 30, spanM: 4.2, beamCount: 12, extraBeams: 1, centresMm: 520, digDepthMm: 300, hardcoreMm: 200, blindingMm: 50, insulationMm: 100, dpm: true, edgeStrip: true, dpcAtBearings: true, crane: true }
const bl = (p: Partial<BlockBeamDescriptionInput>): Words => ({ short: describeBlockBeamFloorShort({ ...bb, ...p }), full: describeBlockBeamFloor({ ...bb, ...p }) })
fitted('beams', bl({ labourPriced: true, off: { beams: true, blocks: true } }), /Lay 13 precast[\s\S]*Lay dense concrete/, 'the beams and the infill blocks', '(supply of beams and infill blocks not included)')
w = bl({ labourPriced: true, off: { crane: true, spoil: true } })
t('crane and spoil stay not included', !/by crane|soil away from site/.test(w.full) && also(w.full) === 'taking the soil away and the crane to lift the beams.' && w.full.includes('Supply and lay 13'), w.full)
t('block beam: labour priced, nothing unticked, same words', JSON.stringify(bl({ labourPriced: true, off: {} })) === JSON.stringify(bl({})))

const timber: SuspendedTimberDescriptionInput = { kind: 'ground', areaM2: 30, spanM: 5, centresMm: 400, joistDepthMm: 200, grade: 'C16', carry: 'plates', extraJoists: 2, sleeperRows: 1, strutting: true, insulationMm: 200, vcl: true, deck: 'chipboard-22', groundCover: 'gravel' }
const ti = (p: Partial<SuspendedTimberDescriptionInput>): Words => ({ short: describeSuspendedTimberFloorShort({ ...timber, ...p }), full: describeSuspendedTimberFloor({ ...timber, ...p }) })
fitted('timber', ti({ labourPriced: true, off: { joists: true, deck: true, cover: true } }), /gravel[\s\S]*Fit 47[\s\S]*chipboard/, 'the gravel, the joists and the decking', '(supply of joists and decking not included)')
t('timber: labour priced, nothing unticked, same words', JSON.stringify(ti({ labourPriced: true, off: {} })) === JSON.stringify(ti({})))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
