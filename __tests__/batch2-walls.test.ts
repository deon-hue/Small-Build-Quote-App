/**
 * Walls and foundations, second batch of wording rules (the description modules):
 *  1. a material unticked while labour is priced: the work is still described (build, fit, lay, pour), only its supply is named as not included, and nothing says "supply and";
 *     with no labour priced it reads as before ("X not included", tested in switched-off-walls.test.ts); plant, subcontract work, skips and fees stay "not included" either way.
 *  2. words that said more than was chosen and priced (piers, plaster, laminated headers, steel angles, courses of block, 0mm of blinding, no mesh, a drip).
 * The screens are tested in batch2-walls-screens.test.ts.
 *
 * Run with:   npx tsx __tests__/batch2-walls.test.ts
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
const BROKEN = /undefined|null|NaN|, ,|,,|\.\.| \.|,\.| {2}|with \.|with ,|: \.|\band and\b|\) \(/
/** the full text without its "Not included" paragraph: what is claimed */
const claimed = (full: string) => full.split('\n').filter(l => !l.startsWith('Not included')).join('\n')
const left = (full: string) => full.split('\n').filter(l => l.startsWith('Not included')).join('\n')

/** `materials` are the lines we build or fit ourselves; `others` are plant, subcontract work, skips and fees */
function module<I extends { off?: object; labour?: boolean }>(name: string, short: (i: I) => string, full: (i: I) => string, input: I, materials: string[], others: string[]) {
  const make = (ks: string[], labour: boolean) => ({ ...input, labour, off: Object.fromEntries(ks.map(k => [k, true])) }) as I
  t(`${name}: labour priced, nothing unticked: the same words`, short(make([], true)) === short(input) && full(make([], true)) === full(input), full(make([], true)))
  t(`${name}: labour priced, every key false: the same words`, full({ ...input, labour: true, off: Object.fromEntries([...materials, ...others].map(k => [k, false])) } as I) === full(input))
  const asBuilt = (s: string) => s.replace(/Supply and build/g, 'Build')
  for (const k of materials) {
    const s = short(make([k], true)), f = full(make([k], true))
    t(`${name}: -${k}, labour priced: the work is still described`, asBuilt(claimed(f)) === asBuilt(claimed(full(input))), claimed(f))
    t(`${name}: -${k}, labour priced: only its supply is named`, /the supply of [^\n]+? \(we [a-z ]+\)/.test(left(f)), left(f))
    t(`${name}: -${k}, labour priced: never "supply and"`, !/supply and/i.test(f) && !/supply and/i.test(s), f)
    const base = short(input)
    t(`${name}: -${k}, labour priced: the short line keeps its claims`, s === base || (s.startsWith(base) && /^ Supply of .+ not included\.$/.test(s.slice(base.length))), s)
  }
  for (const k of others) {
    t(`${name}: -${k} (not a material): the same claims with and without labour`, asBuilt(claimed(full(make([k], true)))) === asBuilt(claimed(full(make([k], false)))) && short(make([k], true)) === short(make([k], false)), full(make([k], true)))
    t(`${name}: -${k} (not a material): stays "not included", not a supply`, !/supply of/i.test(full(make([k], true))) && left(full(make([k], true))) === left(full(make([k], false))), left(full(make([k], true))))
  }
  const keys = [...materials, ...others]
  const sets = [keys, materials, ...keys.map(a => [a]), ...keys.flatMap((a, i) => keys.slice(i + 1).map(b => [a, b])), ...keys.map(a => keys.filter(x => x !== a))]
  let broken = ''
  for (const s of sets) for (const f of [short, full]) { const w = f(make(s, true)); if ((BROKEN.test(w) || /supply and/i.test(w) && !/specialist/.test(w)) && !broken) broken = s.join('+') + ': ' + w }
  t(`${name}: labour priced, no combination breaks a sentence`, !broken, broken)
  return { short: (...ks: string[]) => short(make(ks, true)), full: (...ks: string[]) => full(make(ks, true)) }
}

// ── Victorian solid brick ──
const sbIn: SolidBrickDescriptionInput = { lengthMm: 5000, heightMm: 2700, thickness: 'one-half', bond: 'english', facing: 'machine', backing: 'commons', mortar: 'lime', lintel: 'arch', openingCount: 2, outsideFinish: 'none', insideFinish: 'none', movementJointSpacingMm: 3000 }
const sb = module('solid brick', describeSolidBrickShort, describeSolidBrick, sbIn, ['facingBricks', 'commonBricks', 'mortarBinder', 'mortarSand', 'lintel', 'padstones', 'dpc', 'movementJoints'], ['arch'])
t('solid brick: the short line', sb.short('facingBricks', 'mortarSand') === `${describeSolidBrickShort(sbIn)} Supply of the facing bricks and the mortar materials not included.`, sb.short('facingBricks', 'mortarSand'))
t('solid brick: the full sentence', left(sb.full('facingBricks')).startsWith('Not included: the supply of the facing bricks (we lay them), foundations'), left(sb.full('facingBricks')))
t('solid brick: finishes arrive already worded', describeSolidBrick({ ...sbIn, labour: true, insideFinish: 'direct (wet) plaster', off: { finishes: ['the supply of wet plaster inside (we apply it)'] } }).includes('Inside finish: direct (wet) plaster.'))

// ── single skin brick ──
const ssIn: SingleSkinDescriptionInput = { lengthMm: 6000, heightMm: 2400, brick: 'machine', mortar: 'cement', pierCount: 4, pierWidth: 'one-half', pierDepth: 'one', pierSide: 'inside', pierSpacingMm: 3000, openingCount: 2, wideOpenings: 1, lintel: 'concrete', coping: 'concrete', movementJointSpacingMm: 3000, outsideFinish: 'none', insideFinish: 'none' }
const ss = module('single skin', describeSingleSkinShort, describeSingleSkin, ssIn, ['wallBricks', 'pierBricks', 'mortarBinder', 'mortarSand', 'concreteLintel', 'steelLintel', 'padstones', 'dpc', 'dpcPiers', 'coping', 'movementJoints'], [])
t('single skin: the piers are still built', ss.full('pierBricks').includes('4 brick piers') && ss.full('pierBricks').includes('the supply of the bricks for the piers (we build them)'), ss.full('pierBricks'))

// piers described only where the settings put them
const place = (x: Partial<SingleSkinDescriptionInput>) => describeSingleSkin({ ...ssIn, ...x })
t('piers: as before with the usual settings given', place({ endPiers: 2, piersBesideOpenings: true }) === describeSingleSkin(ssIn))
t('piers: no end piers', place({ endPiers: 0 }).includes('built up with the wall, at about 3.00m centres and beside the wide openings, on a DPC.'), place({ endPiers: 0 }))
t('piers: one end', place({ endPiers: 1 }).includes('at about 3.00m centres and at one end and beside the wide openings'), place({ endPiers: 1 }))
t('piers: none beside openings', place({ piersBesideOpenings: false }).includes('at about 3.00m centres and at the ends, on a DPC.'), place({ piersBesideOpenings: false }))
t('piers: neither', place({ endPiers: 0, piersBesideOpenings: false }).includes('built up with the wall, at about 3.00m centres, on a DPC.'), place({ endPiers: 0, piersBesideOpenings: false }))

// wet plaster chosen inside is not listed as left out
const wet = describeSingleSkin({ ...ssIn, insideFinish: 'direct (wet) plaster' })
t('wet plaster: only painting is left out', wet.includes('the door or window units, and painting inside, unless priced separately.') && !wet.includes('plastering'), wet)
for (const f of ['none', 'dot & dab + plasterboard', 'battened + plasterboard']) t(`${f}: plastering still left out`, describeSingleSkin({ ...ssIn, insideFinish: f }).includes('and plastering or painting inside, unless priced separately.'))

// ── timber frame with brick ──
const tfIn: TimberFrameBrickDescriptionInput = { lengthMm: 6000, heightMm: 2400, brick: 'machine', mortar: 'cement', studLabel: '38 × 140', studDepthMm: 140, studCentresMm: 400, cavityMm: 50, sheathing: 'osb', insulation: 'mineral', outerInsulationMm: 50, vcl: true, lining: 'one', openingCount: 2, wideOpenings: 0, movementJointSpacingMm: 3000 }
const tf = module('frame and brick', describeTimberFrameBrickShort, describeTimberFrameBrick, tfIn, ['frameTimber', 'headers', 'dpcSole', 'sheathing', 'membrane', 'studInsulation', 'outerInsulation', 'vcl', 'plasterboard', 'jointing', 'bricks', 'mortarBinder', 'mortarSand', 'ties', 'barriers', 'weeps', 'angleLintels', 'beamLintels', 'trays', 'movementJoints'], [])
t('frame and brick: short line, headers and lintels', tf.short('headers', 'angleLintels') === `${describeTimberFrameBrickShort(tfIn)} Supply of the headers and lintels over the openings not included.`, tf.short('headers', 'angleLintels'))
t('frame and brick: every header unticked', describeTimberFrameBrick({ ...tfIn, labour: true, off: { headers: true, allHeaders: true } }).includes('the supply of the headers over the openings (we fit them)'))

// openings over 2.4m: a laminated header and a beam, no angle
const allWide = describeTimberFrameBrick({ ...tfIn, wideOpenings: 2 })
t('all wide: laminated header, not a doubled one', allWide.includes("and a laminated header (to the designer's size) and trimmed studs round each opening.") && !/doubled/.test(allWide), allWide)
t('all wide: the beam only, no steel angle', allWide.includes("2 openings with a steel lintel or beam (2 wide openings to the designer's size) carrying the brick, and a cavity tray over each.") && !/angle/.test(allWide), allWide)
const oneWide = describeTimberFrameBrick({ ...tfIn, openingCount: 1, wideOpenings: 1 })
t('one wide opening', oneWide.includes('1 opening with a steel lintel or beam (1 wide opening') && !/angle|doubled/.test(oneWide), oneWide)
const mixed = describeTimberFrameBrick({ ...tfIn, wideOpenings: 1 })
t('mixed: both headers said', mixed.includes("a doubled timber header (a laminated one over a wide opening, to the designer's size) and trimmed studs"), mixed)
t('mixed: beam or angle as before', mixed.includes("a steel lintel or beam (1 wide opening to the designer's size) or a steel angle lintel carrying the brick"), mixed)
t('all wide, no frame timber (no labour): header worded', describeTimberFrameBrick({ ...tfIn, wideOpenings: 2, off: { frameTimber: true } }).includes("A laminated header (to the designer's size) over each opening."))
t('narrow: as before', describeTimberFrameBrick(tfIn).includes('a doubled timber header and trimmed studs round each opening') && describeTimberFrameBrick(tfIn).includes('with a steel angle lintel carrying the brick'))

// ── parapet ──
const pwIn: ParapetDescriptionInput = { lengthM: 8.2, heightAboveRoofMm: 450, build: 'solid-block', coping: 'concrete', outletOpenings: 0 }
const pw = module('parapet', describeParapetWallShort, describeParapetWall, pwIn, ['blocks', 'cement', 'sand', 'render', 'tray', 'coping', 'copingDpc'], [])
module('parapet cavity, lead', describeParapetWallShort, describeParapetWall, { ...pwIn, build: 'cavity-brick-block', coping: 'lead' }, ['bricks', 'blocks', 'ties', 'cement', 'sand', 'tray', 'coping', 'copingBase'], [])
t('parapet: "Build", not "Supply and build"', pw.full('coping').startsWith('Build 8.2m of parapet wall in solid blockwork, rendered, standing 450mm') && pw.full('coping').includes('Capping: the wall is finished with concrete coping stones'), pw.full('coping'))
t('parapet: the supply sentence', left(pw.full('coping')) === 'Not included: the supply of the coping (we fit it); nor the roof structure, covering and drainage, which are priced separately.', left(pw.full('coping')))
t('parapet: the short line', pw.short('blocks', 'render') === `${describeParapetWallShort(pwIn)} Supply of the blocks and the render not included.`, pw.short('blocks', 'render'))
const edge = describeParapetWall({ ...pwIn, coping: 'brick-on-edge' })
t('bricks on edge: no drip claimed', edge.includes('Capping: the wall is finished with a course of bricks laid on edge bedded in mortar over a DPC.\n') && !/drip/.test(edge), edge)
for (const c of ['concrete', 'stone-recon', 'stone-natural', 'aluminium', 'lead'] as const) t(`${c}: the drip stays`, /with a drip so that water is thrown clear of the face\./.test(describeParapetWall({ ...pwIn, coping: c })))

// ── strip and trench fill ──
const stIn: StripFoundationDescriptionInput = { lengthM: 10, widthMm: 600, depthMm: 1000, concreteThicknessMm: 225, dpcAboveGroundMm: 150, wall: 'cavity-filled', concreteMix: 'C25', takeAllSpoilAway: false, courses: { brickCourses: 3, blockCourses: 3 }, placing: 'pump' }
const st = module('strip', describeStripFoundationShort, describeStripFoundation, stIn, ['concrete', 'blocks', 'bricks', 'ties', 'cavityFill', 'cement', 'sand', 'dpc'], ['excavator', 'spoil', 'compaction', 'pump', 'barrows'])
t('strip: the concrete is still poured', st.full('concrete').includes('Pour 225mm of C25 ready-mixed concrete') && st.full('concrete').includes('the supply of the ready-mixed concrete (we pour it), the ground floor'), st.full('concrete'))
t('strip: short line', st.short('concrete', 'blocks') === `${describeStripFoundationShort(stIn)} Supply of the concrete and the blockwork not included.`, st.short('concrete', 'blocks'))
t('strip: digger and concrete', st.short('excavator', 'concrete').endsWith(' Excluding machine excavation. Supply of the concrete not included.'), st.short('excavator', 'concrete'))
const fill = describeStripFoundation({ ...stIn, variant: 'trench-fill', concreteThicknessMm: 850, courses: { brickCourses: 3, blockCourses: 0 } })
t('trench fill: no "0 courses of block"', fill.includes('The outer leaf is finished in 3 courses of facing brick (splash courses); the inner leaf is block to the DPC.') && !/\b0 course/.test(fill), fill)
t('one course of block is still said', describeStripFoundation({ ...stIn, courses: { brickCourses: 3, blockCourses: 1 } }).includes('on 1 course of block'))

// ── raft ──
const rfIn: RaftDescriptionInput = { lengthM: 10, widthM: 8, slabThicknessMm: 200, hardcoreMm: 150, blindingMm: 50, concreteMix: 'C30', meshLayers: 2, edgeBeam: { widthMm: 500, depthMm: 400 }, underSlabInsulationMm: 100, edgeInsulation: true, pumped: true }
const rf = module('raft', describeRaftFoundationShort, describeRaftFoundation, rfIn, ['hardcore', 'blinding', 'dpm', 'underSlabInsulation', 'edgeInsulation', 'formwork', 'mesh', 'chairs', 'concrete'], ['excavator', 'spoil', 'compaction', 'pump'])
t('raft: short line', rf.short('concrete', 'mesh', 'hardcore') === `${describeRaftFoundationShort(rfIn)} Supply of the concrete, the reinforcement mesh and the hardcore not included.`, rf.short('concrete', 'mesh', 'hardcore'))
const noBlind = describeRaftFoundation({ ...rfIn, blindingMm: 0 })
t('raft: no 0mm of blinding', noBlind.includes('Lay and compact 150mm of hardcore, and lay a damp-proof membrane over it') && !/blinding|\b0mm/.test(noBlind), noBlind)
const noMesh = describeRaftFoundation({ ...rfIn, meshLayers: 0 })
t('raft: no mesh claimed with none', noMesh.includes('\nForm the edges.\n') && !/mesh|chairs/.test(noMesh) && noMesh.includes('any reinforcement or change to the thickness they require'), noMesh)
t('raft: not called reinforced with no mesh', !/reinforced/.test(describeRaftFoundationShort({ ...rfIn, meshLayers: 0 })) && describeRaftFoundationShort({ ...rfIn, meshLayers: 0 }).includes('200mm C30 slab'), describeRaftFoundationShort({ ...rfIn, meshLayers: 0 }))
t('raft: no mesh and no formwork', !/mesh/.test(describeRaftFoundation({ ...rfIn, meshLayers: 0, off: { formwork: true } })))
const noCore = { ...rfIn, hardcoreMm: 0, blindingMm: 0 }
t('raft: no 0mm of hardcore', !/\b0mm|hardcore,|compacted/.test(describeRaftFoundationShort(noCore) + claimed(describeRaftFoundation(noCore))) && describeRaftFoundation(noCore).includes('Lay a damp-proof membrane, lapped and taped.'), describeRaftFoundation(noCore))

// ── pad ──
const pdIn: PadDescriptionInput = { groups: [{ count: 4, lengthMm: 900, widthMm: 900, depthMm: 600 }], blindingMm: 75, concreteMix: 'C30', formwork: true, rebar: true, starters: true, placing: 'barrow' }
const pd = module('pad', describePadFoundationShort, describePadFoundation, pdIn, ['blinding', 'formwork', 'rebar', 'starters', 'concrete'], ['excavator', 'spoil', 'compaction', 'pump', 'barrows'])
t('pad: short line', pd.short('concrete', 'rebar') === `${describePadFoundationShort(pdIn)} Supply of the concrete and the reinforcement not included.`, pd.short('concrete', 'rebar'))
const flat = { ...pdIn, blindingMm: 0 }
t('pad: no 0mm of blinding', !/blinding|\b0mm/.test(describePadFoundationShort(flat) + describePadFoundation(flat)) && describePadFoundationShort(flat).endsWith(': C30 reinforced concrete.'), describePadFoundationShort(flat))

// ── piled ──
const plIn: PiledDescriptionInput = { lengthM: 10, pileCount: 5, pileDiameterMm: 300, pileDepthMm: 8000, beamWidthMm: 450, beamDepthMm: 450, concreteMix: 'C30', voidFormer: true, blindingMm: 50 }
const pl = module('piled', describePiledFoundationShort, describePiledFoundation, plIn, ['blinding', 'voidFormer', 'formwork', 'cage', 'concrete'], ['piles', 'rig', 'excavator', 'spoil', 'compaction'])
t('piled: the piles stay not included', pl.short('piles', 'concrete').endsWith(' Excluding the piles. Supply of the concrete for the ground beam not included.'), pl.short('piles', 'concrete'))

// ── underpinning ──
const unIn: UnderpinningDescriptionInput = { lengthM: 8, pinCount: 8, pinLengthMm: 1000, pinWidthMm: 600, depthMm: 1200, dryPackMm: 75, concreteMix: 'C25', rebar: true, support: true }
const un = module('underpinning', describeUnderpinningShort, describeUnderpinning, unIn, ['concrete', 'dryPack', 'formwork', 'rebar'], ['skips', 'props'])
t('underpinning: short line', un.short('concrete') === `${describeUnderpinningShort(unIn)} Supply of the concrete not included.`, un.short('concrete'))
t('underpinning: still poured', un.full('concrete').includes('fill with C25 mass concrete') && un.full('concrete').includes('the supply of the concrete (we pour it)'), un.full('concrete'))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
