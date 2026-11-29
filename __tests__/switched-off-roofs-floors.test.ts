/**
 * Switched-off wording, roofs and floors: a cost line unticked in a calculator's breakdown is not promised on the quote, and is listed as not included.
 * (That the words are unchanged with nothing unticked is in switched-off-roofs-floors-unchanged.test.ts.)
 *
 * Run with:   npx tsx __tests__/switched-off-roofs-floors.test.ts
 */
import { describeFlatRoof, describeFlatRoofShort, type FlatRoofDescriptionInput, type FlatRoofOff } from '../lib/flat-roof-description'
import { describeMonoPitchRoof, describeMonoPitchRoofShort, type MonoPitchDescriptionInput } from '../lib/mono-pitch-roof-description'
import { describeGableRoof, describeGableRoofShort, type GableRoofDescriptionInput } from '../lib/gable-roof-description'
import { describeHipRoof, describeHipRoofShort, type HipRoofDescriptionInput } from '../lib/hip-roof-description'
import { describePitchedRoofCovering, describePitchedRoofCoveringShort, type PitchedRoofCoveringDescriptionInput } from '../lib/pitched-roof-covering-description'
import { describeRooflights, describeRooflightsShort } from '../lib/rooflight-description'
import { describeFasciaSoffit, describeFasciaSoffitShort, type FasciaSoffitDescriptionInput } from '../lib/fascia-soffit-description'
import { calculateRoofJoin, describeRoofJoin, roofJoinLeftOut } from '../lib/roof-extras'
import { describeScreedFloor, describeScreedFloorShort, type ScreedFloorDescriptionInput } from '../lib/screed-floor-description'
import { describeFloorOverlay, describeFloorOverlayShort, type FloorOverlayDescriptionInput } from '../lib/floor-overlay-description'
import { describeConcreteSlabFloor, describeConcreteSlabFloorShort, type ConcreteSlabDescriptionInput } from '../lib/concrete-slab-floor-description'
import { describeBlockBeamFloor, describeBlockBeamFloorShort, type BlockBeamDescriptionInput } from '../lib/block-beam-floor-description'
import { describeSuspendedTimberFloor, describeSuspendedTimberFloorShort, type SuspendedTimberDescriptionInput } from '../lib/suspended-timber-floor-description'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
/** the text before its 'Also not included' sentence: what is still claimed */
const claims = (s: string) => s.replace(/ Also not included: [^\n]*/g, '')
const also = (s: string) => /Also not included: ([^\n]*)/.exec(s)?.[1] ?? ''
/** a claim has gone from the words, and the item is listed as not included */
const gone = (name: string, full: string, claim: RegExp, listed: string) => {
  t(`${name}: no claim`, !claim.test(claims(full)), claims(full))
  t(`${name}: listed`, also(full).includes(listed), also(full))
}

// ── flat roof ──
const flat: FlatRoofDescriptionInput = {
  buildUp: 'warm', lengthMm: 5000, widthMm: 3200, fallRatio: 80, joistSystem: 'c24', joistDepth: 175, centresMm: 400, deckLabel: '18mm WBP plywood', strutting: true, insulationMm: 120, covering: 'grp', fascia: true, downpipes: 1,
  edges: { high: 'abutment', low: 'gutter', left: 'free', right: 'parapet' }, ledgerEnds: 1, wallPlateEnds: 1, endStraps: false, sideStrapped: true, abutmentLm: 5, edgeTrimLm: 8.2, gutterLm: 5, brand: 'Cure It', extraJoists: 1,
  parapet: { lm: 3.2, heightMm: 450, type: 'cavity-brick-block', rainwaterOutlets: 1, overflowOutlets: 1 }, openings: [{ kind: 'lantern', widthMm: 1500, depthMm: 1000, trimmers: 3 }],
}
const fr = (off: FlatRoofOff, part: 'complete' | 'structure' | 'covering' | 'gutters' = 'complete', patch: Partial<FlatRoofDescriptionInput> = {}) =>
  ({ short: describeFlatRoofShort({ ...flat, ...patch, off }, part), full: describeFlatRoof({ ...flat, ...patch, off }, part) })

let w = fr({ joists: true })
gone('flat joists', w.full, /solid timber joists|extra joist is added|first joist|joists are hung|Supply and construct/, 'the joists')
t('flat joists short', w.short.includes('(joists not included)'), w.short)
gone('flat deck', fr({ deck: true }).full, /WBP plywood deck/, 'the deck')
w = fr({ firrings: true })
gone('flat firrings', w.full, /firrings(?! that)|falling 1 in/, 'the firrings that form the fall')
gone('flat strutting', fr({ strutting: true }).full, /strutting/, 'the strutting')
gone('flat hangers', fr({ hangers: true }).full, /joist hangers/, 'the joist hangers')
gone('flat ledger', fr({ ledger: true }).full, /ledger plate/, 'the ledger plate')
gone('flat bolts', fr({ ledgerBolts: true }).full, /bolt/, 'the ledger anchor bolts')
gone('flat wall plate', fr({ wallPlate: true }).full, /wall plate/, 'the wall plates')
gone('flat straps', fr({ straps: true }).full, /strapped/, 'the restraint straps')
w = fr({ insulation: true })
gone('flat insulation', w.full, /PIR|warm (flat )?roof/, 'the insulation')
t('flat insulation short', w.short.startsWith('Flat roof,') && w.short.includes('(insulation not included)'), w.short)
gone('flat vcl', fr({ vcl: true }).full, /vapour/, 'the vapour control layer')
gone('flat insulation fix', fr({ insulationFix: true }).full, /bonded above/, 'the insulation adhesive and fixings')
gone('flat vents', fr({ eavesVents: true }, 'complete', { buildUp: 'cold' }).full, /ventilat/, 'the eaves ventilation strips')
w = fr({ grpMat: true, grpResin: true, grpTopcoat: true, edgeTrim: true }, 'covering')
gone('flat GRP covering', w.full, /fibreglass \(GRP\) roof|waterproof surface|Roof covering:|covering is turned up|GRP edge trim|and waterproof covering/, 'the GRP fibreglass covering')
t('flat covering short', !/GRP|edge trims/.test(w.short) && w.short.includes('(waterproof covering not included)'), w.short)
t('flat covering off keeps the priced flashing', w.full.includes('Code 4 lead flashing is included'), w.full)
w = fr({ membrane: true }, 'covering', { covering: 'epdm' })
gone('flat EPDM', w.full, /membrane(,| 1)|EPDM rubber membrane/, 'the EPDM rubber membrane')
gone('flat adhesive', fr({ adhesive: true }, 'covering', { covering: 'epdm' }).full, /with adhesive/, 'the bonding adhesive')
gone('flat seams', fr({ seams: true }, 'covering', { covering: 'epdm' }).full, /seams taped|waterproof surface/, 'the seam tape and corner patches')
gone('flat topcoat', fr({ grpTopcoat: true }, 'covering').full, /with a topcoat|seamless/, 'the topcoat')
gone('flat flashing', fr({ flashing: true }, 'covering').full, /lead flashing\./, 'the flashing to the existing wall')
w = fr({ edgeTrim: true }, 'covering')
gone('flat edge trim', w.full, /edge trim/, 'the edge trims')
t('flat edge trim short', !w.short.includes('edge trims'), w.short)
gone('flat fascia', fr({ fascia: true }).full, /fascia board(?!,)/, 'the uPVC fascia board')
w = fr({ gutter: true }, 'gutters')
gone('flat gutter', w.full, /gutter is fixed/, 'the gutter')
t('flat gutter short', w.short === 'Rainwater downpipes — 1 downpipe, uPVC half-round, plus a uPVC fascia board (gutter not included).', w.short)
w = fr({ downpipes: true }, 'gutters')
gone('flat downpipes', w.full, /with 1 downpipe|downpipe is fixed/, 'the downpipes')
t('flat downpipes short', w.short.includes('(downpipes not included)') && !w.short.includes('with 1'), w.short)
w = fr({ gutter: true, downpipes: true, fascia: true, rainwater: true }, 'gutters')
t('flat no rainwater at all', !/Supply and fix|is fixed/.test(w.full) && w.full.startsWith('No rainwater goods are included'), w.full)
w = fr({ parapetBricks: true, parapetBlocks: true })
gone('flat parapet', w.full, /built in brick/, 'the parapet masonry')
t('flat parapet short', !/, parapet wall|and parapet wall/.test(w.short), w.short)
gone('flat coping', fr({ parapetCoping: true }).full, /coping over/, 'the parapet coping')
gone('flat tray', fr({ parapetTray: true }).full, /cavity tray at its base/, 'the DPC and cavity tray')
gone('flat outlets', fr({ parapetOutlets: true }).full, /rainwater leaves/, 'the rainwater outlets through the parapet')
gone('flat overflow', fr({ overflowOutlets: true }).full, /overflow outlet(s)? (set|is|are)/, 'the overflow outlets')
gone('flat kerbs', fr({ kerbTimber: true, kerbCladding: true }).full, /clad timber kerb|dressed up the kerb/, 'the kerb')
gone('flat trimmers', fr({ trimmers: true }).full, /trimmers\)|extra joists and headers/, 'the trimmers and headers')
w = fr({ insulation: true }, 'structure', { garage: true, insulationWithStructure: true, buildUp: 'cold' })
t('garage structure insulation', !w.short.includes('with 120mm') && !w.full.includes('mineral wool') && w.short.includes('(insulation not included)'), w)
t('other words are listed', also(fr({ other: ['the gutter brackets'] }).full) === 'the gutter brackets.', fr({ other: ['the gutter brackets'] }).full)

// ── mono-pitch, gable, hip ──
const mono: MonoPitchDescriptionInput = { lengthM: 5, spanM: 3, pitchDeg: 15, rafterCount: 14, rafterSectionLabel: '47×150 C24', highWallConnection: 'ledger', slopeAreaM2: 17.1, openings: [{ kind: 'dome', widthMm: 900, depthMm: 900, trimmers: 2 }] }
gone('mono rafters', describeMonoPitchRoof({ ...mono, off: { rafters: true } }), /14 ×|rafters hang|rafters are strapped/, 'the rafters')
t('mono rafters short', !describeMonoPitchRoofShort({ ...mono, off: { rafters: true } }).includes('14 47') && describeMonoPitchRoofShort({ ...mono, off: { rafters: true } }).includes('(rafters not included)'))
gone('mono ledger', describeMonoPitchRoof({ ...mono, off: { ledger: true } }), /ledger plate is/, 'the ledger plate')
t('mono ledger short', !describeMonoPitchRoofShort({ ...mono, off: { ledger: true } }).includes('ledgered'))
gone('mono hangers', describeMonoPitchRoof({ ...mono, off: { hangers: true } }), /joist hangers/, 'the joist hangers')
gone('mono kerb', describeMonoPitchRoof({ ...mono, off: { kerbTimber: true, kerbCladding: true } }), /timber kerb/, 'the kerb')

const gable: GableRoofDescriptionInput = { lengthM: 8, spanM: 6, pitchDeg: 35, endA: 'existing-wall', endB: 'gable', rafterCount: 42, rafterSectionLabel: '47×150 C24', ridgeLm: 8, ceilingJoistCount: 21, slopeAreaM2: 64.5 }
gone('gable rafters', describeGableRoof({ ...gable, off: { rafters: true } }), /42 ×/, 'the rafters')
gone('gable ridge', describeGableRoof({ ...gable, off: { ridge: true } }), /ridge board/, 'the ridge board')
gone('gable ceiling joists', describeGableRoof({ ...gable, off: { ceilingJoists: true } }), /Ceiling joists:/, 'the ceiling joists')
gone('gable straps', describeGableRoof({ ...gable, off: { straps: true } }), /strap/, 'the restraint straps')
gone('gable plates', describeGableRoof({ ...gable, off: { wallPlate: true } }), /wall plate is fixed/, 'the wall plates')
t('gable joists short', !describeGableRoofShort({ ...gable, off: { ceilingJoists: true } }).includes('21 ceiling joists'))
gone('gable ridge beam', describeGableRoof({ ...gable, ceiling: 'vaulted', off: { ridge: true } }), /The ridge is a beam|ridge beam —/, 'the ridge beam')

const hip: HipRoofDescriptionInput = { lengthM: 10, spanM: 6, pitchDeg: 30, endA: 'hip', endB: 'hip', isPyramid: false, ridgeLm: 4, rafterSectionLabel: '47×150 C24', commonRafterCount: 22, hipRafterCount: 4, jackRafterCount: 28, ceilingJoistCount: 26, slopeAreaM2: 80.8 }
gone('hip common', describeHipRoof({ ...hip, off: { commonRafters: true } }), /22 common/, 'the common rafters')
gone('hip hips', describeHipRoof({ ...hip, off: { hipRafters: true } }), /4 hip rafters/, 'the hip rafters')
gone('hip jacks', describeHipRoof({ ...hip, off: { jackRafters: true } }), /28 jack/, 'the jack rafters')
gone('hip ridge', describeHipRoof({ ...hip, off: { ridge: true } }), /ridge board/, 'the ridge board')
t('hip jacks short', describeHipRoofShort({ ...hip, off: { jackRafters: true } }).includes('22 common and 4 hip') && describeHipRoofShort({ ...hip, off: { jackRafters: true } }).includes('(jack rafters not included)'))
gone('pyramid jacks', describeHipRoof({ ...hip, isPyramid: true, ridgeLm: 0, off: { jackRafters: true } }), /28 jack/, 'the jack rafters')

for (const [kind, claim] of [['roof-abut', /bearer is fixed/], ['roof-over', /tied to the existing/]] as const) {
  const g = calculateRoofJoin({ kind, joinMm: 6000, spanMm: 6000, pitchDeg: 35, rafterCentresMm: 400 })
  t(`join ${kind}`, !claim.test(describeRoofJoin(g, { bearer: true, fixings: true })), describeRoofJoin(g, { bearer: true, fixings: true }))
}
const valley = calculateRoofJoin({ kind: 'roof-valley', joinMm: 6000, spanMm: 6000, pitchDeg: 35, rafterCentresMm: 400 })
t('join valley rafters', !describeRoofJoin(valley, { valley: true }).includes('valley rafters are fitted'))
t('join trimmers', !describeRoofJoin(valley, { trimmers: true }).includes('trimmed'))
t('join left out', roofJoinLeftOut([{ valley: true }, { valley: true, protect: true }]).join('|') === 'the valley rafters|temporary weather protection over the opened-up roof')

// ── pitched covering ──
const cov: PitchedRoofCoveringDescriptionInput = { material: 'concrete-tile', slopeAreaM2: 61, battenGaugeMm: 345, ridgeLm: 8, hipLm: 2, vergeLm: 7.6, abutmentLm: 7.6, soakerCount: 23, valleyLm: 4, joinAbutmentLm: 1.5, makeGoodM2: 3 }
gone('tiles', describePitchedRoofCovering({ ...cov, off: { covering: true } }), /Covering: concrete/, 'the concrete interlocking tiles')
t('tiles short', !describePitchedRoofCoveringShort({ ...cov, off: { covering: true } }).startsWith('Pitched roof covering: concrete'))
gone('battens', describePitchedRoofCovering({ ...cov, off: { battens: true } }), /battens at/, 'the battens')
gone('membrane', describePitchedRoofCovering({ ...cov, off: { membrane: true } }), /breather membrane/, 'the roofing membrane')
gone('ridge', describePitchedRoofCovering({ ...cov, off: { ridge: true } }), /ridge capping/, 'the ridge capping')
gone('hip cap', describePitchedRoofCovering({ ...cov, off: { hipCap: true } }), /hip capping/, 'the hip capping')
gone('verge', describePitchedRoofCovering({ ...cov, off: { verge: true } }), /of verge/, 'the verge trim')
gone('flashing', describePitchedRoofCovering({ ...cov, off: { flashing: true } }), /lead flashing/, 'the flashing')
gone('soakers', describePitchedRoofCovering({ ...cov, off: { soakers: true } }), /23 soakers/, 'the lead soakers')
gone('chase', describePitchedRoofCovering({ ...cov, off: { chase: true } }), /chased into/, 'chase')
gone('valleys', describePitchedRoofCovering({ ...cov, off: { valley: true } }), /lead-lined valleys/, 'the valley linings')
gone('make good', describePitchedRoofCovering({ ...cov, off: { makeGood: true } }), /lifted and relaid/, 'making good')

// ── fascias ──
const fs: FasciaSoffitDescriptionInput = { eavesLm: 12, vergeLm: 6.4, fasciaMaterial: 'upvc', fasciaDepthMm: 175, soffitMaterial: 'upvc', soffitVented: true, soffitWidthMm: 300, bargeMaterial: 'upvc' }
gone('fascia board', describeFasciaSoffit({ ...fs, off: { fascia: true } }), /fascia board/, 'the fascia board')
gone('soffit', describeFasciaSoffit({ ...fs, off: { soffit: true } }), /soffit board/, 'the soffit board')
gone('vent', describeFasciaSoffit({ ...fs, off: { vent: true } }), /vent strip/, 'the soffit vent strip')
gone('barge', describeFasciaSoffit({ ...fs, off: { barge: true } }), /barge board/, 'the barge board')
gone('corners', describeFasciaSoffit({ ...fs, off: { corners: true } }), /Corner trims/i, 'the corner trims')
t('no trims at all', !describeFasciaSoffit({ ...fs, off: { corners: true, stopEnds: true, joints: true } }).includes('where the runs meet'))
t('fascia short', describeFasciaSoffitShort({ ...fs, off: { fascia: true, barge: true } }) === 'uPVC vented soffit, 12.0m (fascia and barge board not included).', describeFasciaSoffitShort({ ...fs, off: { fascia: true, barge: true } }))

// ── rooflights ──
const lights = [{ id: '1', kind: 'roof-window' as const, widthMm: 780, depthMm: 980, qty: 2, veluxPreset: 'mk04' as const, opening: 'electric' as const }, { id: '2', kind: 'hatch' as const, widthMm: 600, depthMm: 600, qty: 1 }]
let full = describeRooflights(lights, [{ unit: true }, {}])
t('window unit off', !full.includes('electrically operated') && full.includes('flashing kit and electric opening kit only') && also(full).includes('the supply of 2 × MK04'), full)
t('window unit off short', describeRooflightsShort(lights, [{ unit: true }, {}]) === 'Rooflights — 1 × 600 × 600mm access hatch (supply of 2 × MK04 (78 × 98cm) roof windows not included).', describeRooflightsShort(lights, [{ unit: true }, {}]))
full = describeRooflights(lights, [{ unit: true }, { unit: true }])
t('every unit off: nothing supplied', !full.includes('Supply and fit') && full.startsWith('The rooflights themselves are not included.'), full)
gone('rooflight flashing', describeRooflights(lights, [{}, { flashing: true }]), /insulated, with its flashing kit/, 'the flashing kit for the access hatch')
gone('rooflight electric', describeRooflights(lights, [{ electric: true }, {}]), /electrically/, 'the electric opening kit')
// two identical rows with different ticks are not merged into one claim
const twins = [lights[1], { ...lights[1], id: '3' }]
t('same rooflight, different ticks', describeRooflights(twins, [{}, { unit: true }]).includes('Access hatch (1)'), describeRooflights(twins, [{}, { unit: true }]))

// ── floors ──
const screed: ScreedFloorDescriptionInput = { areaM2: 20, screedType: 'sand-cement', thicknessMm: 65, insulationMm: 75, dpm: true, edgeStrip: true, mesh: true }
gone('screed', describeScreedFloor({ ...screed, off: { screed: true } }), /supplies and lays|ready for the screed|Lay reinforcing/, 'the screed itself')
t('screed short', describeScreedFloorShort({ ...screed, off: { screed: true } }).endsWith('(screed not included).') && !describeScreedFloorShort({ ...screed, off: { screed: true } }).includes('screeding firm'))
gone('screed insulation', describeScreedFloor({ ...screed, off: { insulation: true } }), /insulation boards/, 'the insulation boards')
gone('screed dpm', describeScreedFloor({ ...screed, off: { dpm: true } }), /membrane/, 'the membrane')
gone('screed mesh', describeScreedFloor({ ...screed, off: { mesh: true } }), /mesh/, 'the reinforcing mesh')

const slc: FloorOverlayDescriptionInput = { areaM2: 20, kind: 'self-levelling', thicknessMm: 5, primer: true, edgeStrip: true }
gone('compound', describeFloorOverlay({ ...slc, off: { compound: true } }), /Pour and spread|floor level rises/, 'the self-levelling compound')
t('compound short', describeFloorOverlayShort({ ...slc, off: { compound: true } }) === 'Existing floor preparation, 20.0m² (self-levelling compound not included).')
gone('primer', describeFloorOverlay({ ...slc, off: { primer: true } }), /Prime the floor/, 'the primer')
gone('ply', describeFloorOverlay({ ...slc, kind: 'plywood', thicknessMm: 18, off: { ply: true } }), /Fix 18mm/, 'the plywood sheets')
gone('ply fixings', describeFloorOverlay({ ...slc, kind: 'plywood', thicknessMm: 18, off: { fixings: true } }), /screwed/, 'the screws and fixings')

const slab: ConcreteSlabDescriptionInput = { areaM2: 30, digDepthMm: 300, hardcoreMm: 150, blindingMm: 50, dpm: true, insulationMm: 100, slabMm: 150, mix: 'C25', meshLayers: 1, edgeStrip: true, powerFloat: true, placing: 'pump', insulated: true }
gone('slab dig', describeConcreteSlabFloor({ ...slab, off: { excavator: true } }), /Excavate/, 'digging out the floor')
gone('slab spoil', describeConcreteSlabFloor({ ...slab, off: { spoil: true } }), /soil away/, 'taking the soil away')
gone('slab hardcore', describeConcreteSlabFloor({ ...slab, off: { hardcore: true } }), /Lay and compact/, 'the hardcore')
gone('slab insulation', describeConcreteSlabFloor({ ...slab, off: { insulation: true } }), /insulation board/, 'the insulation board')
t('slab insulation short', describeConcreteSlabFloorShort({ ...slab, off: { insulation: true } }).startsWith('Concrete floor slab,'))
gone('slab concrete', describeConcreteSlabFloor({ ...slab, off: { concrete: true } }), /Pour/, 'the concrete')
t('slab concrete short', !describeConcreteSlabFloorShort({ ...slab, off: { concrete: true } }).includes('C25'))
gone('slab pump', describeConcreteSlabFloor({ ...slab, off: { pump: true } }), /by pump/, 'the concrete pump')
gone('slab float', describeConcreteSlabFloor({ ...slab, off: { powerFloat: true } }), /power-float/, 'power-floating')

const bb: BlockBeamDescriptionInput = { areaM2: 30, spanM: 4.2, beamCount: 12, extraBeams: 1, centresMm: 520, digDepthMm: 300, hardcoreMm: 200, blindingMm: 50, insulationMm: 100, dpm: true, edgeStrip: true, dpcAtBearings: true, crane: true }
gone('beams', describeBlockBeamFloor({ ...bb, off: { beams: true } }), /Supply and lay/, 'the beams')
t('beams short', !describeBlockBeamFloorShort({ ...bb, off: { beams: true } }).includes('precast'))
gone('blocks', describeBlockBeamFloor({ ...bb, off: { blocks: true } }), /Lay dense concrete/, 'the infill blocks')
gone('crane', describeBlockBeamFloor({ ...bb, off: { crane: true } }), /crane/, 'the crane')
gone('grout', describeBlockBeamFloor({ ...bb, off: { grout: true } }), /grout/, 'the grout')

const timber: SuspendedTimberDescriptionInput = { kind: 'ground', areaM2: 30, spanM: 5, centresMm: 400, joistDepthMm: 200, grade: 'C16', carry: 'plates', extraJoists: 2, sleeperRows: 1, strutting: true, insulationMm: 200, vcl: true, deck: 'chipboard-22', groundCover: 'gravel' }
gone('joists', describeSuspendedTimberFloor({ ...timber, off: { joists: true } }), /Fit 47/, 'the joists')
t('joists short', !describeSuspendedTimberFloorShort({ ...timber, off: { joists: true } }).includes('47 ×'))
gone('deck', describeSuspendedTimberFloor({ ...timber, off: { deck: true } }), /chipboard/, 'the decking')
gone('plates', describeSuspendedTimberFloor({ ...timber, off: { plates: true } }), /wall plates/, 'the wall plates')
gone('hangers', describeSuspendedTimberFloor({ ...timber, kind: 'upper', carry: 'hangers', off: { hangers: true } }), /hung in joist hangers/, 'the joist hangers')
gone('gravel', describeSuspendedTimberFloor({ ...timber, off: { cover: true } }), /gravel/, 'the gravel')
gone('timber insulation', describeSuspendedTimberFloor({ ...timber, off: { insulation: true } }), /mineral wool/, 'the insulation')
gone('timber vcl', describeSuspendedTimberFloor({ ...timber, off: { vcl: true } }), /vapour/, 'the vapour control layer')

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
