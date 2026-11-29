/**
 * The wall and foundation wording modules: with nothing unticked the words are the same whether or not the unticked lines are passed in, and every unticked item
 * loses its claim and, where there is a full text, is named under "Not included". The screens that hand them over are tested in switched-off-walls-screens.test.ts.
 *
 * Run with:   npx tsx __tests__/switched-off-walls.test.ts
 */
import { describeSolidBrick, describeSolidBrickShort, type SolidBrickDescriptionInput } from '../lib/solid-brick-description'
import { describeSingleSkin, describeSingleSkinShort, type SingleSkinDescriptionInput } from '../lib/single-skin-brick-description'
import { describeTimberFrameBrick, describeTimberFrameBrickShort, type TimberFrameBrickDescriptionInput } from '../lib/timber-frame-brick-description'
import { describeParapetWall, describeParapetWallShort, type ParapetDescriptionInput } from '../lib/parapet-wall'
import { describeStripFoundation, describeStripFoundationShort, type StripFoundationDescriptionInput } from '../lib/strip-foundation-description'
import { describeRaftFoundation, describeRaftFoundationShort, type RaftDescriptionInput } from '../lib/raft-foundation-description'
import { describePadFoundation, describePadFoundationShort, type PadDescriptionInput } from '../lib/pad-foundation-description'
import { describePiledFoundation, describePiledFoundationShort, type PiledDescriptionInput } from '../lib/piled-foundation-description'
import { describeUnderpinning, describeUnderpinningShort, type UnderpinningDescriptionInput } from '../lib/underpinning-description'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const BROKEN = /undefined|null|NaN|, ,|,,|\.\.| \.|,\.| {2}|with \.|with ,|: \.|\band and\b/

/**
 * Checks one module. `keys` are every item that can be unticked: all false reads as nothing passed; and no single one, pair or all of them breaks a sentence.
 */
function module<I extends { off?: object }>(name: string, short: (i: I) => string, full: (i: I) => string, input: I, keys: string[]) {
  const make = (ks: string[], value: boolean) => ({ ...input, off: Object.fromEntries(ks.map(k => [k, value])) }) as I
  t(`${name}: nothing unticked, the same words`, short(make(keys, false)) === short(input) && full(make(keys, false)) === full(input))
  const sets = [keys, ...keys.map(a => [a]), ...keys.flatMap((a, i) => keys.slice(i + 1).map(b => [a, b])), ...keys.map(a => keys.filter(k => k !== a))]
  let broken = ''
  for (const s of sets) for (const f of [short, full]) { const w = f(make(s, true)); if (BROKEN.test(w) && !broken) broken = s.join('+') + ': ' + w }
  t(`${name}: no combination breaks a sentence`, !broken, broken)
  return { short: (...ks: string[]) => short(make(ks, true)), full: (...ks: string[]) => full(make(ks, true)) }
}
/** the full text without its "Not included" paragraph: what is claimed */
const claimed = (full: string) => full.split('\n').filter(l => !l.startsWith('Not included')).join('\n')
const left = (full: string) => full.split('\n').filter(l => l.startsWith('Not included')).join('\n')
/** unticking `keys`: `gone` is no longer claimed anywhere, `named` is under Not included */
function check(name: string, w: { short: (...k: string[]) => string; full: (...k: string[]) => string }, keys: string[], gone: RegExp, named: RegExp) {
  const full = w.full(...keys), short = w.short(...keys).split(' Excluding ')[0]
  t(`${name}: -${keys} not claimed`, !gone.test(claimed(full)) && !gone.test(short), short + '\n' + claimed(full))
  t(`${name}: -${keys} named as not included`, named.test(left(full)), left(full))
}

// ── Victorian solid brick ──
const sb = module<SolidBrickDescriptionInput>('solid brick', describeSolidBrickShort, describeSolidBrick,
  { lengthMm: 5000, heightMm: 2700, thickness: 'one-half', bond: 'english', facing: 'machine', backing: 'commons', mortar: 'lime', lintel: 'arch', openingCount: 2, outsideFinish: 'none', insideFinish: 'none', movementJointSpacingMm: 3000 },
  ['facingBricks', 'commonBricks', 'mortarBinder', 'mortarSand', 'lintel', 'padstones', 'arch', 'dpc', 'movementJoints'])
check('solid brick', sb, ['facingBricks'], /facing bricks/, /Not included: the facing bricks, foundations/)
check('solid brick', sb, ['commonBricks'], /common bricks/, /the common bricks/)
check('solid brick', sb, ['mortarBinder', 'mortarSand'], /lime mortar/, /the mortar materials/)
check('solid brick', sb, ['mortarSand'], /lime mortar/, /the sand for the mortar/)
check('solid brick', sb, ['arch'], /arches/, /the gauged brick arches/)
check('solid brick', sb, ['arch', 'lintel'], /arches|lintels/, /the concrete lintels, the gauged brick arches/)
check('solid brick', sb, ['dpc'], /Damp-proof course/, /the damp-proof course/)
check('solid brick', sb, ['movementJoints'], /Movement joints/, /movement joints/)
t('solid brick: the short line says the bricks are excluded', sb.short('facingBricks', 'commonBricks').endsWith('Excluding the facing bricks and the common bricks.'), sb.short('facingBricks', 'commonBricks'))
t('solid brick: finishes left out are named', describeSolidBrick({ lengthMm: 1000, heightMm: 1000, thickness: 'one', bond: 'unstated', facing: 'machine', backing: 'commons', mortar: 'cement', lintel: 'concrete', openingCount: 0, outsideFinish: 'none', insideFinish: 'none', movementJointSpacingMm: 0, off: { finishes: ['external render'] } }).includes('Not included: external render, foundations'))

// ── single skin brick ──
const ss = module<SingleSkinDescriptionInput>('single skin', describeSingleSkinShort, describeSingleSkin,
  { lengthMm: 6000, heightMm: 2400, brick: 'machine', mortar: 'cement', pierCount: 4, pierWidth: 'one-half', pierDepth: 'one', pierSide: 'inside', pierSpacingMm: 3000, openingCount: 2, wideOpenings: 1, lintel: 'concrete', coping: 'concrete', movementJointSpacingMm: 3000, outsideFinish: 'none', insideFinish: 'none' },
  ['wallBricks', 'pierBricks', 'mortarBinder', 'mortarSand', 'concreteLintel', 'steelLintel', 'padstones', 'dpc', 'dpcPiers', 'coping', 'movementJoints'])
check('single skin', ss, ['wallBricks'], /facing bricks|laid in/, /the bricks for the wall/)
check('single skin', ss, ['pierBricks'], /brick piers|and the piers/, /the brick piers/)
check('single skin', ss, ['steelLintel'], /steel lintel/, /the steel lintels or beams/)
check('single skin', ss, ['concreteLintel'], /precast concrete lintels/, /the concrete lintels/)
check('single skin', ss, ['padstones'], /padstones/, /the padstones/)
check('single skin', ss, ['dpc', 'dpcPiers'], /DPC/, /the DPC under the wall, the DPC under the piers/)
check('single skin', ss, ['coping'], /coping/i, /the coping/)
t('single skin: no lintels claimed on the short line', !ss.short('concreteLintel').includes('with lintels'), ss.short('concreteLintel'))

// ── timber frame with brick ──
const tf = module<TimberFrameBrickDescriptionInput>('frame and brick', describeTimberFrameBrickShort, describeTimberFrameBrick,
  { lengthMm: 6000, heightMm: 2400, brick: 'machine', mortar: 'cement', studLabel: '38 × 140', studDepthMm: 140, studCentresMm: 400, cavityMm: 50, sheathing: 'osb', insulation: 'mineral', outerInsulationMm: 50, vcl: true, lining: 'one', openingCount: 2, wideOpenings: 1, movementJointSpacingMm: 3000 },
  ['frameTimber', 'headers', 'allHeaders', 'dpcSole', 'sheathing', 'membrane', 'studInsulation', 'outerInsulation', 'vcl', 'plasterboard', 'jointing', 'bricks', 'mortarBinder', 'mortarSand', 'ties', 'barriers', 'weeps', 'angleLintels', 'beamLintels', 'trays', 'movementJoints'])
check('frame and brick', tf, ['frameTimber'], /studs at|140mm studs|noggins/, /the stud framing timber/)
check('frame and brick', tf, ['headers', 'allHeaders'], /timber header/, /the headers over the openings/)
check('frame and brick', tf, ['sheathing'], /OSB3/, /the sheathing/)
check('frame and brick', tf, ['membrane'], /breather membrane/, /the breather membrane/)
check('frame and brick', tf, ['studInsulation', 'outerInsulation'], /Mineral wool|PIR board/, /the insulation between the studs, the PIR board over the sheathing/)
check('frame and brick', tf, ['vcl', 'plasterboard'], /vapour control|plasterboard/, /the vapour control layer, the plasterboard/)
check('frame and brick', tf, ['bricks'], /outer leaf|laid in/, /the bricks for the outer leaf/)
check('frame and brick', tf, ['ties', 'barriers', 'weeps'], /ties back|cavity barriers|weep/, /the frame ties, the cavity barriers, the weep vents/)
check('frame and brick', tf, ['angleLintels', 'beamLintels'], /steel (angle )?lintel/, /the steel angle lintels/)
check('frame and brick', tf, ['trays'], /cavity tray/, /the cavity trays/)

// ── parapet ──
const pw = module<ParapetDescriptionInput>('parapet', describeParapetWallShort, describeParapetWall,
  { lengthM: 8.2, heightAboveRoofMm: 450, build: 'solid-block', coping: 'concrete', outletOpenings: 0 },
  ['bricks', 'blocks', 'ties', 'cement', 'sand', 'render', 'tray', 'coping', 'copingDpc', 'copingBase'])
check('parapet', pw, ['blocks'], /Supply and|blockwork/, /the blocks/)
check('parapet', pw, ['render'], /rendered/, /the render/)
check('parapet', pw, ['tray'], /cavity tray/, /the DPC and cavity tray/)
check('parapet', pw, ['coping'], /coping|Capping/, /the coping/)
check('parapet', pw, ['copingDpc'], /on a DPC/, /the DPC under the coping/)
t('parapet: lead capping without its base', !/ply/.test(describeParapetWallShort({ lengthM: 1, heightAboveRoofMm: 300, build: 'solid-brick', coping: 'lead', outletOpenings: 0, off: { copingBase: true } })))

// ── foundations ──
const st = module<StripFoundationDescriptionInput>('strip', describeStripFoundationShort, describeStripFoundation,
  { lengthM: 10, widthMm: 600, depthMm: 1000, concreteThicknessMm: 225, dpcAboveGroundMm: 150, wall: 'cavity-filled', concreteMix: 'C25', takeAllSpoilAway: false, courses: { brickCourses: 3, blockCourses: 3 }, placing: 'pump' },
  ['excavator', 'spoil', 'concrete', 'blocks', 'bricks', 'ties', 'cavityFill', 'cement', 'sand', 'dpc', 'compaction', 'pump', 'barrows'])
check('strip', st, ['excavator'], /Excavate/, /excavating the trench by machine/)
check('strip', st, ['spoil'], /taken away/, /taking the soil away/)
check('strip', st, ['concrete'], /ready-mixed|C25/, /the ready-mixed concrete/)
check('strip', st, ['blocks'], /blockwork|block leaves/, /the foundation blockwork/)
check('strip', st, ['bricks'], /facing brick/, /the facing bricks/)
check('strip', st, ['ties', 'cavityFill'], /tied together|filled with concrete/, /the wall ties, concrete to fill the cavity/)
check('strip', st, ['dpc'], /a DPC|the DPC laid/, /the DPC/)
check('strip', st, ['compaction'], /compact/, /mechanical compaction/)
check('strip', st, ['pump'], /by pump/, /pumping the concrete/)

const rf = module<RaftDescriptionInput>('raft', describeRaftFoundationShort, describeRaftFoundation,
  { lengthM: 10, widthM: 8, slabThicknessMm: 200, hardcoreMm: 150, blindingMm: 50, concreteMix: 'C30', meshLayers: 2, edgeBeam: { widthMm: 500, depthMm: 400 }, underSlabInsulationMm: 100, edgeInsulation: true, pumped: true },
  ['excavator', 'spoil', 'hardcore', 'compaction', 'blinding', 'dpm', 'underSlabInsulation', 'edgeInsulation', 'formwork', 'mesh', 'chairs', 'concrete', 'pump'])
check('raft', rf, ['excavator'], /excavate the/, /excavating by machine/)
check('raft', rf, ['hardcore'], /of hardcore|compacted hardcore/, /the hardcore/)
check('raft', rf, ['blinding'], /blinding/, /the sand blinding/)
check('raft', rf, ['dpm'], /membrane/, /the damp-proof membrane/)
check('raft', rf, ['underSlabInsulation'], /insulation board over|under the whole slab/, /the insulation under the slab/)
check('raft', rf, ['edgeInsulation'], /edge insulation/, /the edge insulation/)
check('raft', rf, ['mesh'], /mesh|reinforced/, /the reinforcement mesh/)
check('raft', rf, ['concrete'], /concrete slab|edge beam|C30/, /the ready-mixed concrete/)
check('raft', rf, ['pump'], /by pump/, /pumping the concrete/)

const pd = module<PadDescriptionInput>('pad', describePadFoundationShort, describePadFoundation,
  { groups: [{ count: 4, lengthMm: 900, widthMm: 900, depthMm: 600 }], blindingMm: 75, concreteMix: 'C30', formwork: true, rebar: true, starters: true, placing: 'barrow' },
  ['excavator', 'spoil', 'blinding', 'formwork', 'rebar', 'starters', 'concrete', 'compaction', 'pump', 'barrows'])
check('pad', pd, ['excavator'], /Excavate/, /excavating the pits/)
check('pad', pd, ['blinding'], /blinding/, /the blinding concrete/)
check('pad', pd, ['formwork'], /formwork/i, /the formwork/)
check('pad', pd, ['rebar'], /Fix the reinforcement|reinforced/, /the reinforcement/)
check('pad', pd, ['starters'], /starter bars/, /starter bars/)
check('pad', pd, ['concrete'], /ready-mixed concrete|C30/, /the ready-mixed concrete/)
check('pad', pd, ['barrows'], /wheelbarrow/, /wheelbarrow hire/)
t('pad: the sizes are still said with no digger', pd.full('excavator').includes('4 pads, each 900 × 900 × 600mm'))

const pl = module<PiledDescriptionInput>('piled', describePiledFoundationShort, describePiledFoundation,
  { lengthM: 10, pileCount: 5, pileDiameterMm: 300, pileDepthMm: 8000, beamWidthMm: 450, beamDepthMm: 450, concreteMix: 'C30', voidFormer: true, blindingMm: 50 },
  ['piles', 'rig', 'excavator', 'spoil', 'blinding', 'voidFormer', 'formwork', 'cage', 'concrete', 'compaction'])
check('piled', pl, ['piles'], /Install|5 piles/, /the piles/)
check('piled', pl, ['rig'], /rig/, /the piling rig/)
check('piled', pl, ['voidFormer'], /void former/, /the void former/)
check('piled', pl, ['formwork'], /shutter/i, /the shuttering/)
check('piled', pl, ['cage'], /cage|reinforced/, /the reinforcement cage/)
check('piled', pl, ['concrete'], /ready-mixed|C30/, /the ready-mixed concrete/)

const un = module<UnderpinningDescriptionInput>('underpinning', describeUnderpinningShort, describeUnderpinning,
  { lengthM: 8, pinCount: 8, pinLengthMm: 1000, pinWidthMm: 600, depthMm: 1200, dryPackMm: 75, concreteMix: 'C25', rebar: true, support: true },
  ['skips', 'concrete', 'dryPack', 'formwork', 'rebar', 'props'])
check('underpinning', un, ['props'], /needles and props/, /propping and needling/)
check('underpinning', un, ['skips'], /cart the soil/, /skips/)
check('underpinning', un, ['concrete'], /mass concrete/, /the concrete/)
check('underpinning', un, ['formwork'], /shutter/i, /the shuttering/)
check('underpinning', un, ['rebar'], /reinforc/, /the reinforcement/)
check('underpinning', un, ['dryPack'], /dry sand/, /dry-packing/)

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
