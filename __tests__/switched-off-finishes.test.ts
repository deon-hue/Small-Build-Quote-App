/**
 * Unticked cost lines are not promised by the wording: decoration, plastering, render, wall insulation, tiling, joinery, structural openings, steelwork, and windows and doors.
 * The real engines make the rooms' phrases; the wording modules take the unticked lines out. With nothing unticked the words are the same as when nothing is said about unticked lines at all.
 *
 * Run with:   npx tsx __tests__/switched-off-finishes.test.ts
 */
import { calculateDecoration, newDecoRoom, DEFAULT_DECO_SITUATIONS } from '../lib/decoration-units'
import { describeDecoration, describeDecorationShort } from '../lib/decoration-description'
import { calculatePlaster, newPlasterRoom, DEFAULT_PLASTER_SITUATIONS } from '../lib/plaster-units'
import { describePlaster, describePlasterShort } from '../lib/plaster-description'
import { calculateRender, newRenderWall, DEFAULT_RENDER_SITUATIONS } from '../lib/render-units'
import { describeRender, describeRenderShort } from '../lib/render-description'
import { calculateInsulation, newInsulationWall, DEFAULT_INSULATION_SITUATIONS } from '../lib/wall-insulation-units'
import { describeInsulation, describeInsulationShort } from '../lib/wall-insulation-description'
import { DEFAULT_TILING_SITUATIONS, TILING_ROOM_KIND_BY_ID, zonesFromKind } from '../lib/tiling-common'
import { calculateTileFloor, newTileFloorRoom } from '../lib/tile-floor-units'
import { calculateTileWall, newTileWallRoom } from '../lib/tile-wall-units'
import { calculateTilePrep, newTilePrepRoom, newPrepZone } from '../lib/tile-prep-units'
import { calculateTileUfh, newTileUfhRoom } from '../lib/tile-ufh-units'
import { describeTileFloor, describeTileFloorShort, describeTileWall, describeTileWallShort, describeTilePrep, describeTilePrepShort, describeTileUfh, describeTileUfhShort } from '../lib/tiling-description'
import { calculateTrim, newTrimRoom, TRIM_ROOM_KIND_BY_ID, DEFAULT_TRIM_SITUATIONS } from '../lib/skirting-units'
import { describeTrim, describeTrimShort } from '../lib/skirting-description'
import { calculateStairs, newStaircase, DEFAULT_STAIR_SITUATIONS } from '../lib/stairs-units'
import { describeStairs, describeStairsShort } from '../lib/stairs-description'
import { calculateKitchens, newKitchen, DEFAULT_KITCHEN_SITUATIONS } from '../lib/kitchen-fit-units'
import { describeKitchen, describeKitchenShort } from '../lib/kitchen-fit-description'
import { calculateFurniture, newFurnRun, DEFAULT_FURN_SITUATIONS } from '../lib/fitted-furniture-units'
import { describeFurn, describeFurnShort } from '../lib/fitted-furniture-description'
import { calculateSecondFix, newSecondFixItem, DEFAULT_SECOND_FIX_SITUATIONS } from '../lib/boxing-shelving-units'
import { describeSecondFix, describeSecondFixShort } from '../lib/boxing-shelving-description'
import { beamFor, newStructuralOpening, DEFAULT_STRUCTURAL_SITUATIONS, type StructuralOpening } from '../lib/structural-openings-units'
import { priceOpenings, newFullOpening, changeOpening } from '../lib/structural-openings-steel'
import { describeStructuralOpenings, describeStructuralOpeningsShort, pricedStructural, pricedWallSteel, type StructuralDescriptionInput } from '../lib/structural-openings-description'
import { calculateSteelwork, newMember, KIND_BY_ID, type SteelMember } from '../lib/structural-steel-units'
import { describeSteelwork, describeSteelworkShort, pricedSteelwork, type SteelDescriptionInput } from '../lib/structural-steel-description'
import { cleanWallSteel, newWallSteel, newWallMember } from '../lib/wall-steel'
import { calculateWindowsDoors, newOpening, currentKind, defaultWork, DEFAULT_WD_SITUATIONS, type WdOpening, type OpeningKind } from '../lib/wd-units'
import { describeWd, describeWdShort, pricedWd, type WdDescriptionInput } from '../lib/wd-description'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

interface Words { short: string; full: string }
type Say = (off: ReadonlySet<string> | null) => Words
/** everything promised: the short line and the full text without its "Not included" sentence (nor the windows and doors one saying what the other openings leave out) */
const promised = (w: Words) => `${w.short}\n${w.full.replace(/Not included[^\n]*/g, '').replace(/ for the other openings[^.]*\./g, '')}`
const left = (w: Words) => (w.full.match(/Not included[^\n]*/g) ?? []).join(' ')

/** Unticks every line of these keys (the part of a line id before "|" passes the test) */
const off = (ids: string[], test: string | RegExp) => new Set(ids.filter(id => { const key = id.split('|')[0]; return typeof test === 'string' ? key === test : test.test(key) }))

/**
 * The checks every calculator gets: nothing unticked reads as before; each unticked kind of line is not promised any more (`gone`) and is listed as not included (`listed`);
 * and unticking any single line, or everything, words without breaking.
 */
function check(name: string, ids: string[], say: Say, cases: [key: string | RegExp, gone: RegExp | null, listed: string | null][]) {
  const plain = say(null)
  for (const set of [new Set<string>(), new Set(['not-a-line|x', 'misc-1'])]) {
    const w = say(set)
    t(`${name}: nothing unticked reads as before`, w.short === plain.short && w.full === plain.full, [w, plain])
  }
  for (const [key, gone, listed] of cases) {
    const set = off(ids, key)
    t(`${name} ${key}: there is such a line`, set.size > 0, ids)
    const w = say(set)
    if (gone) {
      t(`${name} ${key}: it is claimed while ticked`, gone.test(promised(plain)), promised(plain))
      t(`${name} ${key}: not promised once unticked`, !gone.test(promised(w)), promised(w))
    }
    if (listed) t(`${name} ${key}: listed as not included`, left(w).includes(listed) && !left(plain).includes(listed), left(w))
  }
  for (const set of [...ids.map(i => new Set([i])), new Set(ids)]) {
    const w = say(set)
    t(`${name}: words stay whole`, w.short.length > 5 && w.full.length > 5 && !/undefined|NaN|\[object|, ,|\.\.|: \.|, \./.test(`${w.short}\n${w.full}`), [[...set], w])
  }
}

// ── internal decoration ──
{
  const room = newDecoRoom('r1', 'Lounge', 'living')
  room.walls = { ...room.walls, condition: 'wallpaper' }; room.woodwork = { ...room.woodwork, paint: true, railsLm: 3 }; room.doorWork.paint = true; room.frames.paint = true
  const r = calculateDecoration({ rooms: [room], jobSituationId: 'empty', situations: DEFAULT_DECO_SITUATIONS, rates: {}, towerWeeks: 0 })
  const d = { rooms: r.rooms, walls: true, ceilings: true, woodwork: true, doors: true, frames: true, stripping: true }
  const ids = r.lines.map(l => l.id)
  const say: Say = o => { const i = o ? { ...d, cut: { ids, off: o } } : d; return { short: describeDecorationShort(i), full: describeDecoration(i) } }
  check('decoration', ids, say, [
    ['protect', /protect/i, null], ['strip', /strip/i, null], ['wall-paint', /walls,|to the walls/, null], ['ceiling-paint', /ceiling/, null], ['sealer', /sealer/, null], ['wood-satin', /skirting|doors?|window frame/, null],
  ])
  t('decoration: filler off leaves the sanding', promised(say(off(ids, 'filler'))).includes('sand down') && !/fill/i.test(promised(say(off(ids, 'filler')))))
  const noPaint = say(off(ids, /paint|satin|gloss|sealer|mist/))
  t('decoration: with no paint at all, nothing is said to be painted', !/paint/i.test(`${noPaint.short}\n${noPaint.full}`), noPaint)
}

// ── internal plastering and boarding ──
{
  const a = newPlasterRoom('r1', 'Kitchen', 'kitchen'), b = newPlasterRoom('r2', 'Study', 'study')
  a.covingLm = 8; a.hatches = 1; b.walls = { system: 'tape-joint', base: 'new-board' }; b.ceiling = { system: 'none', base: 'new-board' }
  const r = calculatePlaster({ rooms: [a, b], jobSituationId: 'empty', situations: DEFAULT_PLASTER_SITUATIONS, rates: {}, towerWeeks: 1 })
  const d = { rooms: r.rooms.map(x => ({ id: x.roomId, name: x.name, parts: x.parts })), occupied: false, towerWeeks: 1 }
  const ids = r.lines.map(l => l.id)
  const say: Say = o => { const i = o ? { ...d, cut: { ids, off: o } } : d; return { short: describePlasterShort(i), full: describePlaster(i) } }
  check('plaster', ids, say, [
    ['protect', /protect|dust sheets/i, 'dust sheets and protection'], ['board', /plasterboard|and board/i, 'the plasterboard'], ['skim', /skim|ready for decoration/i, 'finish (skim) plaster'],
    ['coving', /coving/, 'coving'], ['bead', /bead/, 'beads'], ['hatch', /hatch/, 'access hatches'], ['tower', /tower/, 'access tower hire'], ['adhesive', /dabbed/, 'board adhesive'], ['joint', /jointed/, 'jointing compound'],
  ])
}

// ── external render ──
{
  const a = newRenderWall('w1', 'Front'), b = newRenderWall('w2', 'Rear')
  a.system = 'sand-cement'; a.paint = true; b.system = 'thin-coat'; b.movementJointsLm = 3
  const r = calculateRender({ walls: [a, b], jobSituationId: 'ground', situations: DEFAULT_RENDER_SITUATIONS, rates: {}, scaffold: true })
  const d = { walls: r.walls.map(x => ({ id: x.wallId, name: x.name, parts: x.parts, areaM2: x.areaM2 })), scaffold: true, totalAreaM2: r.totalAreaM2 }
  const ids = r.lines.map(l => l.id)
  const say: Say = o => { const i = o ? { ...d, cut: { ids, off: o } } : d; return { short: describeRenderShort(i), full: describeRender(i) } }
  check('render', ids, say, [
    ['protect', /protected|masked/i, 'masking and protection'], ['scaffold', /scaffold/i, 'scaffold'], ['paint', /masonry paint/, 'masonry paint'], ['bead', /bead/, 'beads'], ['joint', /movement joints/, 'movement joints'],
    ['silicone', /silicone/, 'silicone finish coat'], ['float', /float coat/, 'float coat'],
  ])
  const one = say(new Set(ids.filter(i => /^(basecoat|silicone)\|w2$/.test(i))))
  t('render: a wall with no coats priced is not said to be rendered', one.short.startsWith('Render the outside walls: Front, ') && !one.short.includes('Rear'), one.short)
}

// ── wall insulation ──
{
  const a = { ...newInsulationWall('w1', 'Front'), system: 'stud-wool' as const, thicknessMm: 75, vcl: true, lathM2: 4, backingLm: 2 }
  const r = calculateInsulation({ walls: [a], jobSituationId: 'empty', situations: DEFAULT_INSULATION_SITUATIONS, rates: {} })
  const d = { walls: r.walls.map(x => ({ id: x.wallId, name: x.name, parts: x.parts, depthMm: x.depthMm })) }
  const ids = r.lines.map(l => l.id)
  const say: Say = o => { const i = o ? { ...d, cut: { ids, off: o } } : d; return { short: describeInsulationShort(i), full: describeInsulation(i) } }
  check('insulation', ids, say, [
    ['protect', /protected/i, 'dust sheets and protection'], ['vcl', /vapour/i, 'vapour control layer'], ['wool', /mineral wool|insulate and/i, 'mineral wool'], ['board', /plasterboard|ready for plastering/, 'the plasterboard'],
    ['stud', /stud lining|off the width/, 'the stud lining'], ['reveals', /reveals/, 'insulating the reveals'], ['lath', /lath/, 'expanded metal lath'], ['backing', /backing/, 'timber backing'],
  ])
}

// ── tiling ──
{
  const floor = { ...newTileFloorRoom('r1', 'Hall', 'other', { lengthM: 4, widthM: 3, doors: 1, fixedM2: 0 }, { tileId: 'medium', layoutId: 'straight' }), clientSupplies: false, sealed: true, movementJointLm: 2 }
  const f = calculateTileFloor({ rooms: [floor], jobSituationId: 'empty', situations: DEFAULT_TILING_SITUATIONS, rates: {} })
  const fd = { rooms: f.rooms.map(x => ({ id: x.roomId, name: x.name, parts: x.parts })), occupied: false, clientTiles: false }
  const fids = f.lines.map(l => l.id)
  check('floor tiling', fids, o => { const i = o ? { ...fd, cut: { ids: fids, off: o } } : fd; return { short: describeTileFloorShort(i), full: describeTileFloor(i) } }, [
    ['protect', /protected/i, 'protecting the floors'], ['tile', /allowance/, 'supplying the tiles'], ['grout', /grout/i, 'grout'], ['trim', /trims|movement joints/, 'edge trims'], ['silicone', /sealed to the edges/, 'silicone'], ['sealer', /tiles sealed/, 'sealing the tiles'], ['adhesive', null, 'tile adhesive'],
  ])

  const wall = { ...newTileWallRoom('r1', 'Bathroom', 'bathroom', 2.4, zonesFromKind('bathroom'), { tileId: 'medium', layoutId: 'straight' }), clientSupplies: false, niches: 1, sealed: true }
  const w = calculateTileWall({ rooms: [wall], jobSituationId: 'empty', situations: DEFAULT_TILING_SITUATIONS, rates: {} })
  const wd = { rooms: w.rooms.map(x => ({ id: x.roomId, name: x.name, parts: x.parts })), occupied: true, clientTiles: false }
  const wids = w.lines.map(l => l.id)
  check('wall tiling', wids, o => { const i = o ? { ...wd, cut: { ids: wids, off: o } } : wd; return { short: describeTileWallShort(i), full: describeTileWall(i) } }, [
    ['protect', /covered|protected/i, 'protecting the floor'], ['tile', /allowance/, 'supplying the tiles'], ['grout', /grout/i, 'grout'], ['trim', /trim/i, 'edge and corner trim'], ['niche', /niche/, 'tiled niches'], ['silicone', /silicone/, 'silicone'], ['sealer', /tiles sealed/, 'sealing the tiles'],
  ])

  const k = TILING_ROOM_KIND_BY_ID.shower
  const zones = zonesFromKind('shower').map(newPrepZone).map((z, n) => ({ ...z, base: (n === 0 ? 'masonry' : 'studs') as 'masonry' | 'studs', boardId: 'foam-10' as const }))
  const prep = newTilePrepRoom('r1', 'Shower', 'shower', k, zones)
  prep.floor = { primer: true, levelMm: 5, cover: 'backer', coverBoardId: 'cement-12', tanked: true }; prep.cuffs = 1; prep.ceiling = { kind: 'mr-board', areaOverrideM2: null, boardId: 'foam-10' }
  const p = calculateTilePrep({ rooms: [prep], jobSituationId: 'empty', situations: DEFAULT_TILING_SITUATIONS, rates: {} })
  const pd = { rooms: p.rooms.map(x => ({ id: x.roomId, name: x.name, parts: x.parts, zones: prep.zones.map(z => ({ id: z.id, label: z.label })) })), occupied: false }
  const pids = p.lines.map(l => l.id)
  const psay: Say = o => { const i = o ? { ...pd, cut: { ids: pids, off: o } } : pd; return { short: describeTilePrepShort(i), full: describeTilePrep(i) } }
  check('tiling preparation', pids, psay, [
    ['protect', /protected/i, 'protecting the floors'], ['primer', /primer/, 'priming the floor'], ['level', /levelling|compound/, 'self-levelling compound'], ['tank', /waterproofing/i, 'waterproofing'], ['floor-board', /cement board/, 'backer board to the floor'],
    ['ceil-board', /ceiling/, 'the ceiling board'], ['ceil-fill', /taped|jointed/, 'taping and jointing'], [/^wb-.*-board$/, /foam-core/, 'backer board in Shower'], [/^wb-.*-adh$/, /bonded to the masonry/, 'adhesive to bond the board'], ['tank-cuff', null, 'drain cuffs'],
  ])
  const firstWall = psay(new Set([pids.find(i => /^wb-.*-board\|/.test(i))!]))
  t('tiling preparation: only the unticked wall loses its board', firstWall.full.includes(`to 0.5m² of ${zones[1].label.toLowerCase()}`) && !firstWall.full.includes(`of ${zones[0].label.toLowerCase()} (bonded`), firstWall.full)

  const ufh = { ...newTileUfhRoom('r1', 'Kitchen', 'kitchen', { lengthM: 4, widthM: 3, fixedM2: 1 }, { kit: 'mat150', insulation: '10mm' }), coverMm: 5 }
  const u = calculateTileUfh({ rooms: [ufh, { ...ufh, id: 'r2', name: 'Bathroom' }], jobSituationId: 'empty', situations: DEFAULT_TILING_SITUATIONS, rates: {}, electricianIncluded: true })
  const ud = { rooms: u.rooms.map(x => ({ id: x.roomId, name: x.name, parts: x.parts })), occupied: false, electricianByOthers: false }
  const uids = u.lines.map(l => l.id)
  const usay: Say = o => { const i = o ? { ...ud, cut: { ids: uids, off: o } } : ud; return { short: describeTileUfhShort(i), full: describeTileUfh(i) } }
  check('electric heating', uids, usay, [
    ['kit', /supply and lay|heating mat \(|mat is tested/i, 'the heating mat or cable'], ['thermostat', /thermostat/, 'the thermostat'], ['electrician', /electrician|certificate/i, 'the electrical connection'], ['insulation', /insulation board/, 'the insulation board'], ['cover', /compound over the mat/, 'levelling compound'], ['protect', /floors and fittings/i, 'protecting the floors'],
  ])
  const half = usay(new Set(['electrician|r2']))
  t('electric heating: one room without the electrician', half.full.includes('connects the thermostat in Kitchen to') && !half.full.includes('connects each thermostat') && half.full.includes('the electrical connection, test and certificate (Bathroom)'), half.full)
}

// ── skirtings and trim ──
{
  const room = { ...newTrimRoom('r1', 'Lounge', 'living', TRIM_ROOM_KIND_BY_ID.living), plinthBlocks: 2, doorArchSets: 1, railsLm: { dado: 3, picture: 0, scotia: 0 } }
  const r = calculateTrim({ rooms: [room], jobSituationId: 'empty', situations: DEFAULT_TRIM_SITUATIONS, wastePct: 10, rates: {} })
  const d = { rooms: r.rooms.map(x => ({ id: x.roomId, name: x.name, parts: x.parts })), anyClientSupplied: false, anyUnprimed: false, occupied: false }
  const ids = r.lines.map(l => l.id)
  check('trim', ids, o => { const i = o ? { ...d, cut: { ids, off: o } } : d; return { short: describeTrimShort(i), full: describeTrim(i) } }, [
    ['skirt', /skirting|mitred/i, 'Not included: skirting'], ['arch', /architrave/i, 'architraves'], ['plinth', /plinth/, 'plinth blocks'], ['rail-dado', /dado/, 'dado rail'], ['sundries', /adhesive and pins/, 'adhesive, pins'], [/skirt|arch|rail|plinth/, /supply and fit|primed trim/i, 'Not included: skirting'],
  ])
}

// ── staircases ──
{
  const kit = { ...newStaircase('s1', 'S1'), wallHandrail: true, soffitM2: 3 }
  const r = calculateStairs({ stairs: [kit], jobSituationId: 'empty', situations: DEFAULT_STAIR_SITUATIONS, rates: {} })
  const d = { stairs: [{ id: 's1', ref: 'S1', location: '', parts: r.stairs[0].parts }], anyClientSupplied: false, occupied: false }
  const ids = r.lines.map(l => l.id)
  const say: Say = o => { const i = o ? { ...d, cut: { ids, off: o } } : d; return { short: describeStairsShort(i), full: describeStairs(i) } }
  check('stairs', ids, say, [
    ['kit', /made softwood|supply and fit the staircase|inspects the staircase/i, 'the staircase'], ['spindle', /spindle/, 'the spindles'], ['wallrail', /handrail on the wall/, 'the wall handrail'], ['soffit', /underside boarded/, 'boarding the underside'], ['newel', null, 'the newel posts'],
    [/handrail|baserail|spindle|newel|wallrail|bracket/, /balustrade|handrail/i, 'the spindles'],
  ])
  const site = { ...newStaircase('s2', 'S2'), kind: 'quarter-landing' as const, build: 'site' as const, balStyle: 'glass' as const }
  const s = calculateStairs({ stairs: [site], jobSituationId: 'empty', situations: DEFAULT_STAIR_SITUATIONS, rates: {} })
  const sd = { stairs: [{ id: 's2', ref: 'S2', location: '', parts: s.stairs[0].parts }], anyClientSupplied: false, occupied: false }
  const sids = s.lines.map(l => l.id)
  check('stairs on site', sids, o => { const i = o ? { ...sd, cut: { ids: sids, off: o } } : sd; return { short: describeStairsShort(i), full: describeStairs(i) } }, [
    ['riser', /closed risers/, 'the risers'], ['landing', /with a landing/, 'the landing frame'], ['glass', /glass/, 'the glass balustrade'], [/string|tread/, /built on site/, 'the treads'],
  ])
}

// ── kitchens ──
{
  const k = { ...newKitchen('k1', 'Kitchen'), unitSupply: 'we' as const, worktopClientSupplies: false, worktopJoints: 1, upstandLm: 3, corniceLm: 3, endPanels: 2, weSupplyHandles: true }
  const s = { ...newKitchen('k2', 'Annexe'), worktopMaterial: 'stone' as const, worktopClientSupplies: false, unitSupply: 'pc' as const }
  const r = calculateKitchens({ kitchens: [k, s], jobSituationId: 'empty', situations: DEFAULT_KITCHEN_SITUATIONS, rates: {} })
  const d = { kitchens: r.kitchens.map(x => ({ id: x.kitchenId, name: x.name, parts: x.parts, units: x.units, worktopLm: x.worktopLm })), anyClientUnits: false, anyStone: true, occupied: false }
  const ids = r.lines.map(l => l.id)
  const say: Say = o => { const i = o ? { ...d, cut: { ids, off: o } } : d; return { short: describeKitchenShort(i), full: describeKitchen(i) } }
  check('kitchen', ids, say, [
    ['worktop', /worktop(?! (joint|cut))|specialist/i, 'the worktop'], ['upstand', /upstand/, 'the upstand'], ['plinth', /plinth/, 'the plinth'], [/cornice|endpanel/, /finishing trims|cornice|end panels/, 'end panels'], ['handles', /handles fitted \(supplied by us\)/, 'handles'], ['jointkit', /with 1 joint/, 'jointing kits'],
    [/^unit/, /base units|the units set out|provisional sum/, 'the kitchen units'], ['skip', null, 'disposal of the packaging'],
  ])
  const w = say(new Set(['unit-base|k1']))
  t('kitchen: an unticked kind of unit leaves the count', w.short.includes('Kitchen (9 units') && /\nKitchen: 5 wall units/.test(w.full), w)
}

// ── fitted furniture ──
{
  const a = { ...newFurnRun('f1', 'F1'), drawers: 3 }, b = { ...newFurnRun('f2', 'F2', 'wardrobe-sliding'), build: 'kit' as const }
  const r = calculateFurniture({ runs: [a, b], jobSituationId: 'empty', situations: DEFAULT_FURN_SITUATIONS, rates: {} })
  const d = { runs: [a, b].map(x => ({ id: x.id, ref: x.ref, location: '', name: 'Fitted furniture', parts: r.runs.find(s => s.runId === x.id)!.parts })), anyClientSupplied: false, anySite: true, occupied: false }
  const ids = r.lines.map(l => l.id)
  check('furniture', ids, o => { const i = o ? { ...d, cut: { ids, off: o } } : d; return { short: describeFurnShort(i), full: describeFurn(i) } }, [
    ['board', /melamine|shelves to a bay|supply and fit/i, 'the carcass board'], ['doors', /hinged doors|supplied ready for painting/, 'the doors'], ['drawer', /drawers/, 'the drawers'], ['rail', /hanging rail/, 'the hanging rails'], ['kit', /kit system/, 'the kit system'], ['plinth', null, 'the plinth'], ['filler', null, 'the ceiling filler'],
  ])
}

// ── boxing, shelving and second fix ──
{
  const items = (['box-pipe', 'box-steel', 'shelf', 'bath-panel', 'radiator-cover', 'loft-hatch', 'ironmongery', 'day'] as const).map((kind, n) => ({ ...newSecondFixItem('i' + n, 'SF' + (n + 1), kind), ladder: true, materialsAllowance: 30 }))
  const r = calculateSecondFix({ items, jobSituationId: 'empty', situations: DEFAULT_SECOND_FIX_SITUATIONS, rates: {} })
  const d = { items: items.map(x => ({ id: x.id, ref: x.ref, location: '', name: 'Second fix', parts: r.items.find(s => s.itemId === x.id)!.parts })), anyClientSupplied: false, occupied: false }
  const ids = r.lines.map(l => l.id)
  check('second fix', ids, o => { const i = o ? { ...d, cut: { ids, off: o } } : d; return { short: describeSecondFixShort(i), full: describeSecondFix(i) } }, [
    ['board', /fire-resisting|cased|moisture-resistant|supply and fit/i, 'the fire-resisting casing'], ['battens', /timber frame/, 'the timber frame'], ['access', /access panel/, 'access panels'], ['shelf', /shelves/, 'the shelf boards'], ['bracket', /on brackets/, 'the shelf brackets'],
    ['panel', /bath panel/, 'the bath panel'], ['cover', /radiator cover/, 'the radiator cover'], ['hatch', /hatch/, 'the loft hatch'], ['ladder', /ladder/, 'the loft ladder'], ['iron', /ironmongery/, 'the ironmongery'], ['allowance', /materials allowance/, 'a materials allowance'],
  ])
}

// ── structural openings ──
const openingTools = {
  cleanSteel: cleanWallSteel,
  sectionFor: (spanM: number, load: StructuralOpening['loadAbove']) => beamFor(spanM, load).section.label,
  words: (o: StructuralOpening) => priceOpenings({ openings: [o], jobSituationId: 'clear', situations: DEFAULT_STRUCTURAL_SITUATIONS, buildingControl: false, dustProtection: false, rates: {} }).openings[0]?.parts[0] ?? '',
}
function openingsSay(list: StructuralOpening[]) {
  const r = priceOpenings({ openings: list, jobSituationId: 'occupied', situations: DEFAULT_STRUCTURAL_SITUATIONS, buildingControl: true, dustProtection: true, rates: {} })
  const parts = (id: string) => r.openings.find(s => s.openingId === id)?.parts ?? []
  const from = (listed: StructuralOpening[], partsOf: (id: string) => string[]): StructuralDescriptionInput => ({
    openings: listed.map(x => ({ ref: x.ref, location: x.location, name: 'Structural opening', parts: partsOf(x.id) })),
    anyCut: listed.some(x => x.formed === 'cut-existing'), anyLoadBearing: listed.some(x => x.loadBearing), anySteelContractor: false,
    anySteel: listed.some(x => (x.over === undefined ? x.beams > 0 || x.posts > 0 : x.over === 'steel' && cleanWallSteel(x.steelSpec).members.length > 0)),
    buildingControl: true, occupied: true,
  })
  const ids = r.lines.map(l => l.id)
  const say: Say = o => {
    let d = from(list, parts)
    if (o) {
      const p = pricedStructural(list, ids, o, openingTools)
      d = { ...from(p.views, id => p.parts[id] ?? parts(id)), nothingOver: p.nothingOver, propsOff: p.propsOff, engineerOff: p.engineerOff, dustOff: p.dustOff, notIncluded: p.notIncluded }
      if (p.buildingControlOff) d.buildingControl = false
    }
    return { short: describeStructuralOpeningsShort(d), full: describeStructuralOpenings(d) }
  }
  return { ids, say }
}
{
  // the older beam and post fields
  const old: StructuralOpening = { ...newStructuralOpening('so1', 'SO1'), posts: 2, postRole: 'mid', hiab: true }
  const a = openingsSay([old])
  check('structural openings (older fields)', a.ids, a.say, [
    ['beam', /steel beam/, 'the steel beam'], ['post', /steel posts? /, 'the steel posts'], ['pad-concrete', /concrete pad/, 'the concrete pads'], ['padstone', /padstone/, 'padstones'], ['case-board', /cased/, 'fire protection'], ['props', /needles|temporary support/i, 'needles and props'],
    ['engineer', /engineer/i, "structural engineer's calculations"], ['rubble', /rubble/, 'taking the rubble away'], ['makegood', /jambs made good/, 'making good the jambs'], ['buildingcontrol', /Building Control/, 'Building Control'], ['dust', /dust is kept down/, 'dust sheets'],
    [/^(beam|post)$/, /steelwork|steel beam/i, 'the steel beam'],
  ])
  const beamOff = a.say(off(a.ids, 'post'))
  const section = /two|a /.test(a.say(null).full) ? /(\d+ × \d+ UB \d+)/.exec(a.say(null).full)![1] : ''
  t('structural openings: taking the posts out does not change the beam that is named', section !== '' && beamOff.full.includes(section), beamOff.full)

  // the steel calculators' options and a lintel
  const steel = newFullOpening('so2', 'SO2')
  const spec = newWallSteel(); spec.members.push(newWallMember('column')); spec.members[0] = { ...spec.members[0], finish: 'cased', plate: { position: 'bottom', thicknessMm: 10, widthMm: null, lengthMm: null } }; spec.hiab = true; spec.connections = [{ kind: 'end-plate', qty: 4 }]
  const full: StructuralOpening = { ...steel, steelSpec: spec }
  const lintel = { ...changeOpening(newFullOpening('so3', 'SO3'), { wall: 'cavity', thicknessMm: 300, widthMm: 1200 }), over: 'concrete' as const, cavityWork: true, extras: [{ name: 'a new threshold', qty: 1, unitCost: 40, category: 'materials' as const }] }
  const b = openingsSay([full, lintel])
  check('structural openings (steel options and a lintel)', b.ids, b.say, [
    [/^st-steel-.*~/, /UB \d+ steel beam/, 'the steel beam'], [/^st-plate/, /steel plate/, 'the welded plate'], [/^st-case-board/, /cased/, 'fire protection'], [/^st-hiab/, /Hiab/, 'the Hiab'], [/^st-conn-/, /end plates/, 'connections'], [/^st-pad-concrete/, /concrete pads/, 'the concrete pads'],
    ['lintel', /precast concrete lintel/, 'the lintel'], ['tray', /cavity tray/, 'the cavity tray'], ['closers', /cavity closers/, 'cavity closers'], ['extra0', /threshold/, 'a new threshold'], [/^(st-steel.*|lintel)$/, /steelwork|lintels/i, 'the lintel'],
  ])
}

// ── steel beams, columns and posts ──
{
  const beam: SteelMember = { ...newMember('m1', 'B1'), finish: 'cased', plate: { position: 'bottom', thicknessMm: 10, widthMm: null, lengthMm: null }, propped: true, processes: [{ id: 'p', kind: 'holes', count: 4, diaMm: 22, where: 'web' }] }
  const column: SteelMember = { ...newMember('m2', 'P1', 'column'), finish: 'galvanised' }
  const bolted: SteelMember = { ...newMember('m3', 'B2'), ends: 'steel', finish: 'intumescent' }
  const list = [beam, column, bolted]
  const input = { members: list, jobSituationId: 'clear', situations: DEFAULT_STRUCTURAL_SITUATIONS, engineer: true, buildingControl: true, hiabVisits: 1, rates: {} }
  const r = calculateSteelwork(input)
  const parts = (id: string) => r.members.find(s => s.memberId === id)?.parts ?? []
  const from = (listed: SteelMember[], partsOf: (id: string) => string[]): SteelDescriptionInput => ({
    members: listed.map(x => ({ ref: x.ref, location: x.location, name: KIND_BY_ID[x.kind].word, parts: partsOf(x.id) })), anySteelContractor: false, engineer: true, buildingControl: true, hiabVisits: 1, occupied: false,
  })
  const ids = r.lines.map(l => l.id)
  const say: Say = o => {
    let d = from(list, parts)
    if (o) {
      const p = pricedSteelwork(list, ids, o, m => calculateSteelwork({ ...input, members: [m], engineer: false, buildingControl: false, hiabVisits: 0 }).members[0]?.parts ?? [])
      d = { ...from(p.views, id => p.parts[id] ?? parts(id)), engineerOff: p.engineerOff, notIncluded: p.notIncluded }
      if (p.engineerOff) d.engineer = false
      if (p.buildingControlOff) d.buildingControl = false
      if (p.hiabOff) d.hiabVisits = 0
    }
    return { short: describeSteelworkShort(d), full: describeSteelwork(d) }
  }
  check('steelwork', ids, say, [
    ['steel', /UB|UC/, 'the steel beam'], ['padstone', /padstones/, 'padstones'], ['plate', /steel plate/, 'the welded plate'], ['case-board', /cased/, 'fire protection'], ['proc-holes', /holes drilled/, 'fabrication of the steel'], ['plates', /base plates/, 'base plates'],
    ['pad-concrete', /concrete pads/, 'the concrete pads'], ['galv', /galvanised/, 'galvanising'], ['endplates', /end plates/, 'end plates'], ['intumescent', /intumescent/, 'the intumescent coating'], ['hiab', /Hiab/, 'the Hiab'], ['engineer', /engineer/, "structural engineer's calculations"], ['buildingcontrol', /Building Control/, 'Building Control'],
  ])
}

// ── windows and doors ──
{
  const win: WdOpening = { ...newOpening('o1', 'W1', 'win-casement'), cill: 'both', work: { ...defaultWork('win-casement', 1200, 'cut-existing'), lintel: 'concrete' } }
  const door: WdOpening = newOpening('o2', 'ID1', 'door-int-single')
  const beam: WdOpening = { ...newOpening('o3', 'D1', 'door-bifold'), work: { ...defaultWork('door-bifold', 3000, 'cut-existing') } }
  const stud: WdOpening = { ...newOpening('o4', 'ID2', 'door-int-single'), work: defaultWork('door-int-single', 826, 'cut-existing') }
  const list = [win, door, beam, stud]
  const r = calculateWindowsDoors({ openings: list, jobSituationId: 'ground', situations: DEFAULT_WD_SITUATIONS, rates: {} })
  const parts = (id: string) => r.openings.find(x => x.openingId === id)?.parts ?? []
  const from = (listed: WdOpening[], partsOf: (id: string) => string[], unitOff: ReadonlySet<string>, unsealed: ReadonlySet<string> = new Set()): WdDescriptionInput => {
    const worded = listed.map(o => ({ o, parts: partsOf(o.id) })).filter(x => x.parts.length > 0 || unitOff.has(x.o.id))
    return {
      openings: worded.filter(x => x.parts.length > 0).map(({ o, parts }) => ({ ref: o.ref, location: o.location, parts })),
      units: worded.map(({ o }) => ({ kind: currentKind(o.kind) as OpeningKind, qty: o.qty, client: o.supply === 'client', lining: o.lining, architrave: o.architrave, ironmongery: o.ironmongery, existingFrame: o.existingFrame, work: o.work?.formed, ...(unitOff.has(o.id) ? { unitOff: true } : {}), ...(unsealed.has(o.id) ? { unsealed: true } : {}) })),
      anyProvisional: false, scope: 'all',
    }
  }
  const ids = r.lines.map(l => l.id)
  const say: Say = o => {
    let d = from(list, parts, new Set())
    if (o) {
      const p = pricedWd(list, ids, o, {
        parts: x => calculateWindowsDoors({ openings: [x], jobSituationId: 'ground', situations: DEFAULT_WD_SITUATIONS, rates: {} }).openings[0]?.parts ?? [],
        steel: (spec, id) => pricedWallSteel(cleanWallSteel(spec), id, ids, o),
      })
      d = { ...from(p.views, id => p.parts[id] ?? parts(id), p.unitOff, p.unsealed), notIncluded: p.notIncluded, engineerOff: p.engineerOff }
    }
    return { short: describeWdShort(d), full: describeWd(d) }
  }
  check('windows and doors', ids, say, [
    ['unit', /casement|Supply and hang|bi-fold/, 'the casement window W1'], ['board', /window board/, 'the window board'], ['cill', /external cill/, 'the external cill'], ['lining', /lining/, 'the door lining'], ['architrave', /architrave/, 'architraves'], ['ironmongery', /ironmongery/, 'door handles'],
    ['lintel', /precast concrete lintel/, 'the lintel,'], ['closers', /cavity closers/, 'cavity closers'], ['props', /needles and props/, 'needles and props'], ['makegood', null, 'making good the jambs'], ['engineer', null, "structural engineer's calculations"], ['header', /timber header/, 'the timber header'], ['studs', /trimmed/, 'new studs'], ['sundries', /set and sealed/, 'foam, sealant'],
    [/^st-steel-.*~/, /steel beam/, 'the steel beam'], [/^st-padstone/, /padstone/, 'padstones'], [/^st-case-board/, /cased/, 'fire protection'],
  ])
  const w = say(new Set(['unit|o1']))
  t('windows and doors: an unticked unit is not counted, the rest of its opening stays', !/window/.test(w.short.split('Includes')[0]) && w.full.includes('W1: window board inside') && w.full.includes('the casement window W1'), w)
  const props = say(new Set(['props|o1']))
  t('windows and doors: with no props the wall is still said to carry load', props.full.includes('cut in the existing cavity wall (load-bearing)') && !/W1:[^\n]*needles/.test(props.full), props.full)
}

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
