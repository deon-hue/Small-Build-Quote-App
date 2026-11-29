/**
 * Wording, batch 3, walls, foundations, roofs and floors: no words claim that something is priced somewhere else (it may not be priced anywhere), and the small omissions and edges.
 * The description modules only; the screens are in batch3-structure-screens.test.ts.
 *
 * Run with:   npx tsx __tests__/batch3-structure.test.ts
 */
import { describeFlatRoof, describeFlatRoofShort, type FlatRoofDescriptionInput } from '../lib/flat-roof-description'
import { describeMonoPitchRoof, describeMonoPitchRoofShort, type MonoPitchDescriptionInput } from '../lib/mono-pitch-roof-description'
import { describeGableRoof, describeGableRoofShort, type GableRoofDescriptionInput } from '../lib/gable-roof-description'
import { describeHipRoof, describeHipRoofShort, type HipRoofDescriptionInput } from '../lib/hip-roof-description'
import { describeRoofJoin, calculateRoofJoin, roofJoinLeftOut } from '../lib/roof-extras'
import { describePitchedRoofCovering, describePitchedRoofCoveringShort, type PitchedRoofCoveringDescriptionInput } from '../lib/pitched-roof-covering-description'
import { describeRooflights, describeRooflightsShort } from '../lib/rooflight-description'
import type { RooflightItem } from '../lib/rooflight-units'
import { describeFasciaSoffit, describeFasciaSoffitShort, type FasciaSoffitDescriptionInput } from '../lib/fascia-soffit-description'
import { describeParapetWall, describeParapetWallShort, type ParapetDescriptionInput } from '../lib/parapet-wall'
import { describeBlockBeamFloor, describeBlockBeamFloorShort, type BlockBeamDescriptionInput } from '../lib/block-beam-floor-description'
import { describeConcreteSlabFloor, describeConcreteSlabFloorShort, type ConcreteSlabDescriptionInput } from '../lib/concrete-slab-floor-description'
import { describeSuspendedTimberFloor, describeSuspendedTimberFloorShort, type SuspendedTimberDescriptionInput } from '../lib/suspended-timber-floor-description'
import { describeScreedFloor, describeScreedFloorShort, type ScreedFloorDescriptionInput } from '../lib/screed-floor-description'
import { describeFloorOverlay, describeFloorOverlayShort, type FloorOverlayDescriptionInput } from '../lib/floor-overlay-description'
import { describeSingleSkin, describeSingleSkinShort, type SingleSkinDescriptionInput } from '../lib/single-skin-brick-description'
import { describeTimberFrameBrick, describeTimberFrameBrickShort, type TimberFrameBrickDescriptionInput } from '../lib/timber-frame-brick-description'
import { describeSolidBrick, describeSolidBrickShort, type SolidBrickDescriptionInput } from '../lib/solid-brick-description'
import { describeStripFoundation, describeStripFoundationShort, type StripFoundationDescriptionInput } from '../lib/strip-foundation-description'
import { describeRaftFoundation, describeRaftFoundationShort, type RaftDescriptionInput } from '../lib/raft-foundation-description'
import { describePadFoundation, describePadFoundationShort, type PadDescriptionInput } from '../lib/pad-foundation-description'
import { describePiledFoundation, describePiledFoundationShort, type PiledDescriptionInput } from '../lib/piled-foundation-description'
import { describeUnderpinning, describeUnderpinningShort, type UnderpinningDescriptionInput } from '../lib/underpinning-description'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const ELSEWHERE = /priced separately|priced under|priced with|priced in\b|priced elsewhere|priced by|supplied and fitted separately|supplied separately|fitted separately|fitted with the roof drainage|go with the roof|belong to the roof|under (Roof|External Walls|Plastering)/i

// ── 1. every module, every setting that changes the words, with nothing, everything and each thing unticked, with and without labour ──
/** every flag true (the lists a module takes as words are left empty) */
const allOff = new Proxy({}, { get: (_t, k) => (k === 'other' || k === 'finishes' ? [] : true) })
let scanned = 0
const offs = (keys: string[]) => [undefined, allOff, ...keys.map(k => ({ [k]: true }))]
function scan(name: string, fns: ((i: any) => string)[], bases: object[], keys: string[]) {
  const found: string[] = []
  for (const b of bases) for (const off of offs(keys)) for (const labour of [false, true]) {
    const input = { ...b, off, labour, labourPriced: labour }
    for (const f of fns) {
      const words = f(input)
      scanned++
      if (ELSEWHERE.test(words) || words.includes('  ') || / [.,]/.test(words)) found.push(words)
    }
  }
  t(`${name}: nothing claims to be priced elsewhere`, found.length === 0, found[0])
}

const flat: FlatRoofDescriptionInput = {
  buildUp: 'warm', lengthMm: 5000, widthMm: 3200, fallRatio: 80, joistSystem: 'c24', joistDepth: 175, centresMm: 400, deckLabel: '18mm WBP plywood', strutting: true, insulationMm: 120, covering: 'grp', fascia: true,
  downpipes: 1, edges: { high: 'abutment', low: 'gutter', left: 'free', right: 'parapet' }, ledgerEnds: 1, wallPlateEnds: 1, endStraps: false, sideStrapped: true, abutmentLm: 5, edgeTrimLm: 8, gutterLm: 5,
  parapet: { lm: 3.2, heightMm: 450, type: 'cavity-brick-block', rainwaterOutlets: 1, overflowOutlets: 1 }, openings: [{ kind: 'dome', widthMm: 900, depthMm: 900, trimmers: 2 }],
}
const flats = [flat, { ...flat, buildUp: 'cold' as const, covering: 'epdm' as const }, { ...flat, insulated: false, garage: true }, { ...flat, garage: true, insulationWithStructure: true, buildUp: 'cold' as const }, { ...flat, fittingRooflights: true, openings: [] }, { ...flat, fittingRooflights: true }]
for (const part of ['complete', 'structure', 'covering', 'gutters'] as const) scan(`flat ${part}`, [i => describeFlatRoof(i, part), i => describeFlatRoofShort(i, part)], flats, ['joists', 'deck', 'insulation', 'membrane', 'eavesVents', 'gutter', 'downpipes', 'fascia'])

const mono: MonoPitchDescriptionInput = { lengthM: 5, spanM: 3, pitchDeg: 15, rafterCount: 14, rafterSectionLabel: '47×150 C24', highWallConnection: 'ledger', slopeAreaM2: 17.1, openings: [{ kind: 'dome', widthMm: 900, depthMm: 900, trimmers: 2 }] }
scan('mono', [describeMonoPitchRoof, describeMonoPitchRoofShort], [mono, { ...mono, ceiling: 'vaulted' }, { ...mono, fittingRooflights: true }, { ...mono, openings: [] }], ['rafters', 'ledger', 'trimmers'])
const gable: GableRoofDescriptionInput = { lengthM: 8, spanM: 6, pitchDeg: 35, endA: 'gable', endB: 'gable', rafterCount: 42, rafterSectionLabel: '47×150 C24', ridgeLm: 8, ceilingJoistCount: 21, slopeAreaM2: 64.5 }
scan('gable', [describeGableRoof, describeGableRoofShort], [gable, { ...gable, endA: 'existing-wall' }, { ...gable, ceiling: 'vaulted' }, { ...gable, endA: 'roof-valley' }], ['rafters', 'ridge', 'ceilingJoists'])
const hip: HipRoofDescriptionInput = { lengthM: 10, spanM: 6, pitchDeg: 30, endA: 'hip', endB: 'hip', isPyramid: false, ridgeLm: 4, rafterSectionLabel: '47×150 C24', commonRafterCount: 22, hipRafterCount: 4, jackRafterCount: 28, ceilingJoistCount: 26, slopeAreaM2: 80.8 }
scan('hip', [describeHipRoof, describeHipRoofShort], [hip, { ...hip, endB: 'gable' }, { ...hip, endA: 'gable', endB: 'gable' }, { ...hip, ceiling: 'vaulted' }, { ...hip, endA: 'roof-abut' }], ['jackRafters', 'ridge', 'wallPlate'])
const joins = (['roof-abut', 'roof-valley', 'roof-over'] as const).map(kind => calculateRoofJoin({ kind, joinMm: 6000, spanMm: 6000, pitchDeg: 35, rafterCentresMm: 400 }))
for (const g of joins) {
  const words = describeRoofJoin(g)
  t(`${g.kind}: the lead and the making good are not in this price`, words.endsWith(' and making good the existing tiling are not included in this price.') && !ELSEWHERE.test(words), words)
}
t('join left-out words', !ELSEWHERE.test(roofJoinLeftOut([{ bearer: true, fixings: true, valley: true, trimmers: true, protect: true }]).join()))
const cov: PitchedRoofCoveringDescriptionInput = { material: 'concrete-tile', slopeAreaM2: 61, battenGaugeMm: 345, ridgeLm: 8, hipLm: 2, vergeLm: 7.6, abutmentLm: 7.6, soakerCount: 23, valleyLm: 4, joinAbutmentLm: 1.5, makeGoodM2: 3, eavesLm: 16 }
scan('pitched covering', [describePitchedRoofCovering, describePitchedRoofCoveringShort], [cov, { ...cov, underlay: 'felt' }], ['covering', 'battens', 'eaves', 'flashing'])
const fascia: FasciaSoffitDescriptionInput = { eavesLm: 12, vergeLm: 6.4, fasciaMaterial: 'upvc', fasciaDepthMm: 175, soffitMaterial: 'upvc', soffitVented: true, soffitWidthMm: 300, bargeMaterial: 'timber' }
scan('fascia', [describeFasciaSoffit, describeFasciaSoffitShort], [fascia, { ...fascia, eavesLm: 0 }], ['fascia', 'soffit', 'barge'])
const lights = [{ id: '1', kind: 'lantern', widthMm: 2000, depthMm: 1500, qty: 1, glazing: 'double' }, { id: '2', kind: 'roof-window', widthMm: 780, depthMm: 980, qty: 2, veluxPreset: 'mk04', opening: 'electric' }] as RooflightItem[]
{
  const found: string[] = []
  for (const items of [lights, [lights[0]], [lights[1]]]) for (const off of [undefined, { unit: true }, { flashing: true, electric: true }]) for (const labour of [undefined, true, false]) {
    for (const f of [describeRooflights, describeRooflightsShort]) { const words = f(items, items.map(() => off), labour); scanned++; if (ELSEWHERE.test(words) || words.includes('  ')) found.push(words) }
  }
  t('rooflights: nothing claims to be priced elsewhere', found.length === 0, found[0])
}
const parapet: ParapetDescriptionInput = { lengthM: 8.2, heightAboveRoofMm: 450, build: 'cavity-brick-block', coping: 'concrete', outletOpenings: 2 }
scan('parapet', [describeParapetWall, describeParapetWallShort], [parapet, { ...parapet, outletOpenings: 0 }, { ...parapet, build: 'solid-block', coping: 'lead' }], ['bricks', 'blocks', 'coping', 'tray'])
const beam: BlockBeamDescriptionInput = { areaM2: 30, spanM: 4.2, beamCount: 12, extraBeams: 1, centresMm: 520, digDepthMm: 300, hardcoreMm: 200, blindingMm: 50, insulationMm: 100, dpm: true, edgeStrip: true, dpcAtBearings: true, crane: true }
scan('block and beam', [describeBlockBeamFloor, describeBlockBeamFloorShort], [beam, { ...beam, hardcoreMm: 0 }], ['beams', 'blocks', 'blinding', 'insulation'])
const slab: ConcreteSlabDescriptionInput = { areaM2: 30, digDepthMm: 300, hardcoreMm: 150, blindingMm: 50, dpm: true, insulationMm: 100, slabMm: 150, mix: 'C25', meshLayers: 1, edgeStrip: true, powerFloat: true, placing: 'pump' }
scan('slab', [describeConcreteSlabFloor, describeConcreteSlabFloorShort], [slab, { ...slab, insulated: true }], ['concrete', 'insulation', 'mesh'])
const timber: SuspendedTimberDescriptionInput = { kind: 'ground', areaM2: 30, spanM: 5, centresMm: 400, joistDepthMm: 200, grade: 'C16', carry: 'plates', extraJoists: 2, sleeperRows: 1, strutting: true, insulationMm: 200, vcl: true, deck: 'chipboard-22', groundCover: 'concrete' }
scan('suspended timber', [describeSuspendedTimberFloor, describeSuspendedTimberFloorShort], (['ground', 'upper', 'loft', 'loft-storage'] as const).map(kind => ({ ...timber, kind })), ['joists', 'deck', 'insulation', 'plates'])
const screed: ScreedFloorDescriptionInput = { areaM2: 20, screedType: 'liquid', thicknessMm: 50, insulationMm: 75, dpm: true, edgeStrip: true, mesh: true }
scan('screed', [describeScreedFloor, describeScreedFloorShort], [screed], ['screed', 'insulation', 'mesh'])
const overlay: FloorOverlayDescriptionInput = { areaM2: 20, kind: 'self-levelling', thicknessMm: 5, primer: true, edgeStrip: true }
scan('overlay', [describeFloorOverlay, describeFloorOverlayShort], [overlay, { ...overlay, kind: 'plywood' }], ['compound', 'ply'])
const skin: SingleSkinDescriptionInput = { lengthMm: 6000, heightMm: 2400, brick: 'machine', mortar: 'cement', pierCount: 3, pierWidth: 'one-half', pierDepth: 'one', pierSide: 'inside', pierSpacingMm: 3000, openingCount: 2, wideOpenings: 1, besideOpeningCount: 1, lintel: 'concrete', coping: 'concrete', movementJointSpacingMm: 3000, outsideFinish: 'none', insideFinish: 'none' }
scan('single skin', [describeSingleSkin, describeSingleSkinShort], [skin, { ...skin, openingCount: 0, wideOpenings: 0, besideOpeningCount: 0 }, { ...skin, pierCount: 0 }], ['wallBricks', 'pierBricks', 'concreteLintel', 'dpc'])
const frame: TimberFrameBrickDescriptionInput = { lengthMm: 6000, heightMm: 2400, brick: 'machine', mortar: 'cement', studLabel: '38 × 140', studDepthMm: 140, studCentresMm: 400, cavityMm: 50, sheathing: 'osb', insulation: 'mineral', outerInsulationMm: 50, vcl: true, lining: 'one', openingCount: 2, wideOpenings: 1, movementJointSpacingMm: 3000 }
scan('frame and brick', [describeTimberFrameBrick, describeTimberFrameBrickShort], [frame, { ...frame, openingCount: 0, wideOpenings: 0 }], ['frameTimber', 'headers', 'bricks', 'sheathing'])
const solid: SolidBrickDescriptionInput = { lengthMm: 5000, heightMm: 2700, thickness: 'one-half', bond: 'english', facing: 'stock-new', backing: 'commons', mortar: 'lime', lintel: 'concrete', openingCount: 1, outsideFinish: 'two-coat render', insideFinish: 'none', movementJointSpacingMm: 0 }
scan('Victorian', [describeSolidBrick, describeSolidBrickShort], [solid, { ...solid, outsideFinish: 'none' }], ['facingBricks', 'dpc', 'lintel'])
const strip: StripFoundationDescriptionInput = { lengthM: 10, widthMm: 600, depthMm: 1000, concreteThicknessMm: 250, dpcAboveGroundMm: 150, wall: 'cavity-filled', concreteMix: 'C25', takeAllSpoilAway: false, courses: { brickCourses: 3, blockCourses: 3 } }
scan('strip', [describeStripFoundation, describeStripFoundationShort], [strip, { ...strip, wall: 'single-skin', courses: undefined }, { ...strip, variant: 'trench-fill' }], ['concrete', 'blocks', 'bricks', 'dpc'])
const raft: RaftDescriptionInput = { lengthM: 10, widthM: 8, slabThicknessMm: 200, hardcoreMm: 150, blindingMm: 50, concreteMix: 'C30', meshLayers: 2, edgeBeam: { widthMm: 450, depthMm: 450 }, underSlabInsulationMm: 100, edgeInsulation: true, pumped: true }
scan('raft', [describeRaftFoundation, describeRaftFoundationShort], [raft], ['concrete', 'mesh', 'hardcore'])
const pad: PadDescriptionInput = { groups: [{ count: 4, lengthMm: 900, widthMm: 900, depthMm: 600 }], blindingMm: 75, concreteMix: 'C30', formwork: true, rebar: true, starters: true, placing: 'pump' }
scan('pad', [describePadFoundation, describePadFoundationShort], [pad], ['concrete', 'rebar'])
const piled: PiledDescriptionInput = { lengthM: 10, pileCount: 5, pileDiameterMm: 300, pileDepthMm: 8000, beamWidthMm: 450, beamDepthMm: 450, concreteMix: 'C30', voidFormer: true, blindingMm: 50 }
scan('piled', [describePiledFoundation, describePiledFoundationShort], [piled], ['piles', 'concrete', 'cage'])
const under: UnderpinningDescriptionInput = { lengthM: 8, pinCount: 8, pinLengthMm: 1000, pinWidthMm: 600, depthMm: 1200, dryPackMm: 75, concreteMix: 'C25', rebar: true, support: true }
scan('underpinning', [describeUnderpinning, describeUnderpinningShort], [under], ['concrete', 'skips', 'props'])
t('plenty of words scanned', scanned > 1500, scanned)

// ── 2. the new sentences ──
const last = (s: string) => s.split('\n').find(l => l.startsWith('Not included')) ?? ''
const noOpen = { ...flat, parapet: undefined, openings: [] }
t('flat structure', last(describeFlatRoof(noOpen, 'structure')) === 'Not included: the insulation, the covering and drainage.', describeFlatRoof(noOpen, 'structure'))
t('flat covering, warm', last(describeFlatRoof(noOpen, 'covering')) === 'Not included: the roof structure, the drainage, and ceiling and internal finishes below the roof.')
const cold = describeFlatRoof({ ...noOpen, buildUp: 'cold' }, 'covering')
t('flat covering, cold: the strips named once', last(cold) === 'Not included: the roof structure, the drainage, the ventilation strips at the eaves, and ceiling and internal finishes below the roof.' && (cold.match(/ventilation strips/g) ?? []).length === 1, cold)
t('flat covering, uninsulated cold: no strips', !describeFlatRoof({ ...noOpen, buildUp: 'cold', insulated: false }, 'covering').includes('ventilation strips at the eaves,'))
const lit = describeFlatRoof(flat, 'structure')
t('flat rooflights named once', (lit.match(/rooflights themselves/g) ?? []).length === 1 && lit.includes('ready for the rooflight to be fitted.\n'), lit)
const m = describeMonoPitchRoof({ ...mono, ceiling: 'vaulted' })
t('mono vaulted', m.includes('Not included: the insulation between the rafters and the plasterboard lining of the vaulted ceiling.\n') && m.includes('ready for the rooflight to be fitted.\n') && m.endsWith('Not included: the rooflights themselves, the roof covering, gutters and downpipes, and any fascia, soffit and barge boards.'), m)
const g = describeGableRoof({ ...gable, endA: 'existing-wall' })
t('gable: the new wall named once', (g.match(/gable end wall/g) ?? []).length === 1 && g.includes('Not included: any new gable end wall, the roof covering'), g)
t('hip: one gable end', describeHipRoof({ ...hip, endB: 'gable' }).endsWith('Not included: the gable end wall, the roof covering, gutters and downpipes, and any fascia, soffit and barge boards.'))
t('hip: two gable ends', describeHipRoof({ ...hip, endA: 'gable', endB: 'gable' }).includes('Not included: the gable end walls, the roof covering'))
t('hip: hipped both ends names no wall', describeHipRoof(hip).includes('Not included: the roof covering') && !describeHipRoof(hip).includes('gable end wall'))
const rl = describeRooflights(lights)
t('rooflights', rl.startsWith('Supply and fit the rooflights below. This covers the unit itself and its flashing kit.\n') && rl.endsWith('Not included: forming the openings, their trimmers and kerbs, or the roof covering and dressing it up to the kerbs.'), rl)
t('one rooflight', describeRooflights([lights[0]]).endsWith('Not included: forming the opening, its trimmers and kerb, or the roof covering and dressing it up to the kerb.'))
const fa = describeFasciaSoffit(fascia)
t('fascia', fa.startsWith('Fascia: 12.0m of uPVC fascia board, 175mm deep, fixed along the eaves.\n') && fa.endsWith('Not included: the roof structure, covering and drainage.'), fa)
const pw = describeParapetWall(parapet)
t('parapet outlets', pw.includes('Outlets: 2 openings are formed through the wall for the rainwater and overflow outlets.\n') && pw.endsWith('Not included: the roof structure, covering and drainage, including the outlets themselves.'), pw)
t('parapet, no outlets', describeParapetWall({ ...parapet, outletOpenings: 0 }).endsWith('Not included: the roof structure, covering and drainage.'))
t('block and beam', describeBlockBeamFloor(beam).includes('Not included: the walls and sleeper walls the beams bear on and the vents through them, the screed or floor covering on top, or the beam supplier'))
t('slab', describeConcreteSlabFloor(slab).includes('Not included: any screed or floor covering on top of the slab, services'))
t('suspended ground', describeSuspendedTimberFloor(timber).includes('Not included: the sleeper walls and the air bricks and vents through the walls, or the floor finish on top.'))
t('suspended upper', describeSuspendedTimberFloor({ ...timber, kind: 'upper' }).includes('Not included: the ceiling under the floor, any steel beams the joists bear on, or the floor finish on top.'))

// ── 3. small omissions and edges ──
// flat roof gutters: the fascia board on the short line
const gut = (p: Partial<FlatRoofDescriptionInput> = {}) => describeFlatRoofShort({ ...noOpen, ...p }, 'gutters')
t('gutters short: fascia', gut() === 'Gutters and downpipes — uPVC half-round gutter, 5.0m, with 1 downpipe, plus a uPVC fascia board.', gut())
t('gutters short: no fascia chosen, as before', gut({ fascia: false }) === 'Gutters and downpipes — uPVC half-round gutter, 5.0m, with 1 downpipe.', gut({ fascia: false }))
t('gutters short: no edge to fix it to', !/fascia/i.test(gut({ edgeTrimLm: 0 })) && !/fascia/i.test(gut({ edgeTrimLm: 0, gutterLm: 0, downpipes: 0 })))
t('gutters short: fascia unticked, no labour', gut({ off: { fascia: true } }) === 'Gutters and downpipes — uPVC half-round gutter, 5.0m, with 1 downpipe (fascia board not included).', gut({ off: { fascia: true } }))
t('gutters short: fascia unticked, labour', gut({ off: { fascia: true }, labourPriced: true }) === 'Gutters and downpipes — uPVC half-round gutter, 5.0m, with 1 downpipe, plus a uPVC fascia board (supply of fascia board not included).', gut({ off: { fascia: true }, labourPriced: true }))
t('gutters short: fascia with only an unticked gutter', gut({ downpipes: 0, off: { gutter: true } }) === 'Fascia board to the flat roof (gutter not included).', gut({ downpipes: 0, off: { gutter: true } }))
t('structure and covering short lines never name it', !/fascia/.test(describeFlatRoofShort(noOpen, 'structure') + describeFlatRoofShort(noOpen, 'covering')))
// block and beam: blinding with no hardcore
const bb = (p: Partial<BlockBeamDescriptionInput>) => describeBlockBeamFloor({ ...beam, ...p })
t('blinding, no hardcore', bb({ hardcoreMm: 0 }).includes('\nBlind the ground under the floor with 50mm of sand.\n') && !/hardcore/i.test(bb({ hardcoreMm: 0 })), bb({ hardcoreMm: 0 }))
t('neither', !/blind|hardcore/i.test(bb({ hardcoreMm: 0, blindingMm: 0 })))
t('blinding unticked, no labour', !/Blind the/.test(bb({ hardcoreMm: 0, off: { blinding: true } })) && bb({ hardcoreMm: 0, off: { blinding: true } }).includes('Also not included: the sand blinding.'))
t('blinding unticked, labour', bb({ hardcoreMm: 0, off: { blinding: true }, labourPriced: true }).includes('Blind the ground under the floor') && bb({ hardcoreMm: 0, off: { blinding: true }, labourPriced: true }).includes('the supply of the sand blinding (we fit it)'))
// pitched covering: the eaves tray
const pc = (p: Partial<PitchedRoofCoveringDescriptionInput>) => describePitchedRoofCovering({ ...cov, ...p })
t('eaves tray named', pc({}).includes('4.0m of lead-lined valleys and 16.0m of eaves support tray.'), pc({}))
t('no eaves, none named', !/eaves support/.test(pc({ eavesLm: 0 })) && !/eaves support/.test(pc({ eavesLm: undefined })))
t('tray unticked, no labour', !pc({ off: { eaves: true } }).includes('of eaves support tray') && pc({ off: { eaves: true } }).includes('Also not included: the eaves support trays.'))
t('tray unticked, labour', pc({ off: { eaves: true }, labourPriced: true }).includes('16.0m of eaves support tray') && pc({ off: { eaves: true }, labourPriced: true }).includes('the supply of the eaves support trays (we fit it)'))
// strip foundation: the facing bricks on the short line
const sf = (p: Partial<StripFoundationDescriptionInput>) => describeStripFoundationShort({ ...strip, ...p })
t('strip short: bricks', sf({}).endsWith('with 300mm cavity blockwork filled with concrete up to DPC, the outer leaf finished in 3 courses of facing brick.'), sf({}))
t('strip short: one course', sf({ courses: { brickCourses: 1, blockCourses: 5 } }).includes('1 course of facing brick.'))
t('strip short: no courses, as before', sf({ courses: { brickCourses: 0, blockCourses: 6 } }).endsWith('up to DPC.') && sf({ courses: undefined }).endsWith('up to DPC.'))
t('strip short: other walls', !/facing brick/.test(sf({ wall: 'solid-flat' }) + sf({ wall: 'single-skin' })))
t('strip short: bricks unticked, no labour', !/courses of facing/.test(sf({ off: { bricks: true } })) && sf({ off: { bricks: true } }).endsWith('Excluding the facing bricks.'), sf({ off: { bricks: true } }))
t('strip short: bricks unticked, labour', sf({ off: { bricks: true }, labour: true }).includes('3 courses of facing brick. Supply of the facing bricks not included.'), sf({ off: { bricks: true }, labour: true }))
t('strip short: blocks unticked, bricks kept', sf({ off: { blocks: true } }).includes(', with 3 courses of facing brick to the outer leaf. Excluding the blockwork.'), sf({ off: { blocks: true } }))
// Victorian: the render on the short line
const sb = (p: Partial<SolidBrickDescriptionInput>) => describeSolidBrickShort({ ...solid, ...p })
t('Victorian short: render', sb({}).endsWith('in lime mortar (NHL 3.5), with two-coat render outside.'), sb({}))
t('Victorian short: none, as before', sb({ outsideFinish: 'none' }).endsWith('in lime mortar (NHL 3.5).'))
t('Victorian short: render unticked, no labour', sb({ outsideFinish: 'none', outsideOff: 'the external render' }).endsWith('in lime mortar (NHL 3.5). Excluding the external render.'))
t('Victorian short: render unticked, labour', sb({ outsideOff: 'the external render', labour: true }).endsWith('with two-coat render outside. Supply of the external render not included.'))
// single skin: no openings, and none wide enough for a pier
const ss = (p: Partial<SingleSkinDescriptionInput>) => describeSingleSkin({ ...skin, ...p })
const none = ss({ openingCount: 0, wideOpenings: 0, besideOpeningCount: 0 })
t('single skin, no openings', !/openings?\b(?! units)|lintel/i.test(none.replace('door or window units', '')) && none.includes('centres and at the ends, on a DPC.') && none.endsWith('The pier size and spacing and the ties to the roof are to be confirmed by the designer.'), none)
t('single skin, narrow openings: no pier beside', !ss({ wideOpenings: 0, besideOpeningCount: 0 }).includes('beside the wide') && ss({ wideOpenings: 0, besideOpeningCount: 0 }).includes('the lintels over wide openings'))
t('single skin, a wide opening', ss({}).includes('and at the ends and beside the wide openings') && ss({}).includes('The pier size and spacing, the lintels over wide openings and the ties to the roof'))
// timber frame and brick: no openings
const tf = (p: Partial<TimberFrameBrickDescriptionInput>) => describeTimberFrameBrick({ ...frame, ...p })
const bare = tf({ openingCount: 0, wideOpenings: 0 })
t('frame and brick, no openings', !/header|opening|lintel|trimmed/i.test(bare) && bare.includes('with a double top plate and noggins.') && bare.endsWith('The studs, bracing and brick ties are to be confirmed by the designer.'), bare)
t('frame and brick, openings as before', tf({}).includes('and a doubled timber header') && tf({}).includes('trimmed studs round each opening.') && tf({}).endsWith('The studs, headers, bracing and brick ties are to be confirmed by the designer.'))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
