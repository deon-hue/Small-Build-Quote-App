/**
 * Tests for the steel over a wall opening, priced by the Steel Beams, Columns & Posts engine (lib/wall-steel.ts)
 *
 * Run with:   npx tsx __tests__/wall-steel.test.ts
 */
import { newWallSteel, newWallMember, cleanWallSteel, priceWallSteel, type WallSteel, type WallMember } from '../lib/wall-steel'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }
const price = (steel: WallSteel, widthMm = 2700) => priceWallSteel([{ id: 'o1', ref: 'Door 2.70m', widthMm, heightMm: 2100, steel }], 300)
const line = (r: ReturnType<typeof price>, key: string) => r.lines.find(l => l.id.startsWith(key + '|'))
const near = (a: number, b: number) => Math.abs(a - b) < 0.011
const withMembers = (...members: WallMember[]): WallSteel => ({ ...newWallSteel(), members })
const beam = (patch: Partial<WallMember> = {}): WallMember => ({ ...newWallMember('beam'), ...patch })
const mem = (kind: Parameters<typeof newWallMember>[0], patch: Partial<WallMember> = {}): WallMember => ({ ...newWallMember(kind), ...patch })

// ---- a beam over the opening
const d = price(newWallSteel())
t('default: one steel beam picked from the span (2.7m, a floor above: 203 x 133 UB 25), 3.0m with bearings at weight x 2.40 a metre', (() => { const b = line(d, 'steel'); return !!b && b.name.includes('203 × 133 UB 25') && near(b.qty, 3) && near(b.unitCost, 60) })(), d.lines.map(l => l.id + l.name))
t('default: two padstones, sundries, nothing else (no plate, casing, posts)', near(line(d, 'padstone')?.qty ?? 0, 2) && !!line(d, 'sundries') && !line(d, 'plate') && !line(d, 'case-board') && !line(d, 'pad-concrete') && d.lines.length === 3, d.lines.map(l => l.id))
t('default: 75kg of steel, the section named', d.totalSteelKg === 75 && d.byOpening.o1.steelKg === 75 && d.byOpening.o1.beamLabel === '203 × 133 UB 25')
t('default: the hours are for setting the steel by the bricklayer and a labourer', d.hours.bricklayer > 0 && d.hours.labourer > 0 && d.hours.carpenter === 0, d.hours)
t('default: the engineer note stays, the note about Structural Openings does not', d.warnings.some(w => w.includes('engineer')) && !d.warnings.some(w => w.includes('priced with the opening in Structural Openings')), d.warnings)
t('default: the words', d.byOpening.o1.words === 'one 203 × 133 UB 25 steel beam over, on two padstones', d.byOpening.o1.words)

const big = price(withMembers(beam({ section: '406 × 178 UB 54' })))
t('a chosen section is priced by its weight: 54kg/m x 2.40 = 129.60 a metre', near(line(big, 'steel')!.unitCost, 129.6) && big.byOpening.o1.beamLabel === '406 × 178 UB 54')
t('a span beyond the table picks the largest section (the engineer specifies the real one)', price(newWallSteel(), 12000).byOpening.o1.beamLabel === '305 × 165 UB 54')
t('a different load above picks another section', price({ ...newWallSteel(), loadAbove: 'heavy' }, 2700).byOpening.o1.beamLabel !== d.byOpening.o1.beamLabel)
t('a typed length is used instead of the opening', near(line(price(withMembers(beam({ lengthMm: 4000 }))), 'steel')!.qty, 4))

const pair = price(withMembers(beam({ qty: 2 })))
t('a pair of beams (number 2) doubles the steel and the padstones', near(line(pair, 'steel')!.qty, 6) && near(line(pair, 'padstone')!.qty, 4) && pair.totalSteelKg === 150, pair.lines.map(l => l.id + l.qty))

const pl = price(withMembers(beam({ plate: { position: 'bottom', thicknessMm: 10, widthMm: null, lengthMm: null } })))
t('a welded plate is as wide as the wall unless typed, with its welding as a subcontract line', (() => { const p = line(pl, 'plate'); const w = line(pl, 'plate-weld'); return !!p && !!w && w.category === 'subcontractors' && p.name.includes('300mm') && pl.totalSteelKg > 75 })(), pl.lines.map(l => l.id + l.name))
t('a typed plate width is kept', line(price(withMembers(beam({ plate: { position: 'top', thicknessMm: 8, widthMm: 215, lengthMm: null } }))), 'plate')!.name.includes('215mm'))
t('a plate carries the engineer note', pl.warnings.some(w => w.includes('welded plate')))

const ep = price(withMembers(beam({ ends: 'steel' })))
t('bolted ends: end plates and no padstones', near(line(ep, 'endplates')!.qty, 2) && !line(ep, 'padstone'))
t('padstones typed over', near(line(price(withMembers(beam({ padstones: 6 }))), 'padstone')!.qty, 6) && !line(price(withMembers(beam({ padstones: 0 }))), 'padstone'))
t('props are a plant line', line(price(withMembers(beam({ propped: true }))), 'props')?.category === 'plant')

// ---- columns, box sections, timber
const col = price(withMembers(beam(), mem('column', { qty: 2 })))
t('a steel column: as tall as the opening by default, a base plate set, a concrete pad and soil away each', (() => { const c = line(col, 'plates'); const pc = line(col, 'pad-concrete'); const st = col.lines.filter(l => l.id.startsWith('steel|')).find(l => l.name.includes('UC')); return !!c && near(c.qty, 2) && !!pc && !!line(col, 'pad-spoil') && !!st && st.name.includes('2.10m') })(), col.lines.map(l => l.name))
const box = price(withMembers(mem('hollow', { section: '100 × 100 × 5 SHS', lengthMm: 2400 })))
t('a box section (square hollow) post is priced by its weight: 14.7kg/m x 2.40', (() => { const b = line(box, 'steel'); return !!b && b.name.includes('100 × 100 × 5 SHS') && near(b.unitCost, 35.28) && near(b.qty, 2.4) })(), box.lines.map(l => l.name + l.unitCost))
t('a column on no pad has no pad lines and a note', !line(price(withMembers(mem('column', { pad: false }))), 'pad-concrete') && price(withMembers(mem('column', { pad: false }))).warnings.some(w => w.includes('no pad')))
const lvl = price(withMembers(mem('lvl', { lengthMm: 3200 })))
t('an engineered timber beam is a per-metre timber line with fixings, no steel kilos', !!line(lvl, 'timber') && !!line(lvl, 'fixings') && lvl.totalSteelKg === 0 && lvl.hours.carpenter > 0, lvl.lines.map(l => l.id))
t('a timber post', !!line(price(withMembers(mem('timber-post'))), 'timber'))

// ---- who supplies it, finishes, Hiab
const sub = price(withMembers(beam({ by: 'sub' })))
t('a steelwork contractor: one per-kilo subcontract line, no steel line, fewer setting hours', !!line(sub, 'steel-sub') && !line(sub, 'steel') && line(sub, 'steel-sub')!.category === 'subcontractors' && sub.hours.bricklayer < d.hours.bricklayer, sub.lines.map(l => l.id))
t('galvanised adds the galvanising per kilo', near(line(price(withMembers(beam({ finish: 'galvanised' }))), 'galv')!.qty, 75))
const cased = price(withMembers(beam({ finish: 'cased' })))
t('casing in fire board adds battens and board and carpenter hours', !!line(cased, 'case-board') && !!line(cased, 'case-batten') && cased.hours.carpenter > 0)
t('intumescent is a subcontract line', line(price(withMembers(beam({ finish: 'intumescent' }))), 'intumescent')?.category === 'subcontractors')
t('a Hiab is one plant line for the job', line(price({ ...newWallSteel(), hiab: true }), 'hiab')?.category === 'plant')
t('no members: no lines', price(withMembers()).lines.length === 0 && priceWallSteel([], 300).lines.length === 0)

// ---- connections (an extra on the opening)
const cn = price({ ...newWallSteel(), connections: [{ kind: 'end-plate', qty: 2 }, { kind: 'fabrication', qty: 3 }] })
t('connections: end plates as materials, fabrication hours as a subcontract line, with a sample-prices note', near(line(cn, 'conn-end-plate')!.qty, 2) && line(cn, 'conn-end-plate')!.category === 'materials' && line(cn, 'conn-fabrication')!.category === 'subcontractors' && near(line(cn, 'conn-fabrication')!.qty, 3) && cn.warnings.some(w => w.includes('Connections and fabrications')), cn.lines.map(l => l.id))
t('connections add bricklayer time for fitting', cn.hours.bricklayer > d.hours.bricklayer)

// ---- two openings, separate
const two = priceWallSteel([{ id: 'a', ref: 'Door 2.70m', widthMm: 2700, heightMm: 2100, steel: newWallSteel() }, { id: 'b', ref: 'Bi-fold 4.00m', widthMm: 4000, heightMm: 2100, steel: newWallSteel() }], 300)
t('two openings are priced separately, each with its own lines', two.lines.filter(l => l.id.startsWith('steel|')).length === 2 && !!two.byOpening.a && !!two.byOpening.b && two.byOpening.b.steelKg > two.byOpening.a.steelKg)

// ---- words
const full = price({ ...withMembers(beam({ section: '406 × 178 UB 54', qty: 2, finish: 'cased', by: 'sub', plate: { position: 'bottom', thicknessMm: 10, widthMm: null, lengthMm: null } }), mem('column', { qty: 2 })), connections: [{ kind: 'end-plate', qty: 4 }, { kind: 'fabrication', qty: 3 }], hiab: true }).byOpening.o1.words
t('words: a pair, padstones, the plate (as wide as the wall), connections, columns on pads, casing, contractor and Hiab', full.startsWith('two 406 × 178 UB 54 steel beams over, on four padstones, with a 10mm x 300mm steel plate welded to the underside of each beam to spread the load over the wall,') && full.includes('4 end plates and 3 hours of fabrication') && full.includes('two 152 × 152 UC 23 steel columns on concrete pads') && full.includes('the steel cased in two layers of fire-resisting board') && full.includes('supplied and fixed by a steelwork contractor') && full.includes('lifted in by Hiab'), full)
t('words: a box section post and a timber beam', price(withMembers(beam(), mem('hollow', { section: '100 × 100 × 5 SHS' }))).byOpening.o1.words.includes('one 100 × 100 × 5 SHS steel post on concrete pads') && price(withMembers(mem('lvl'))).byOpening.o1.words.startsWith('one LVL 2 × 45 × 200 (doubled) engineered timber beam over'))
t('words: no members say nothing', price(withMembers()).byOpening.o1.words === '')
t('words: posts only', price(withMembers(mem('column'))).byOpening.o1.words.startsWith('steel: one 152 × 152 UC 23 steel column on concrete pads'))

// ---- what was saved is made safe
const old = cleanWallSteel({ section: '203 × 133 UB 25', beams: 2, loadAbove: 'floor', posts: 2, postSection: '152 × 152 UC 23', postRole: 'ends', postHeightMm: 2400, steelBy: 'sub', finish: 'board', hiab: true, connections: [{ kind: 'cleat', qty: 2 }], plate: { position: 'bottom', thicknessMm: 10, widthMm: null, lengthMm: null }, padstones: null })
t('the first version is read as members: a pair of beams (padstones made explicit, less one for each post), the posts as columns', old.members.length === 2 && old.members[0].kind === 'beam' && old.members[0].qty === 2 && old.members[0].padstones === 2 && old.members[0].finish === 'cased' && old.members[0].by === 'sub' && old.members[0].plate?.thicknessMm === 10 && old.members[1].kind === 'column' && old.members[1].qty === 2 && old.members[1].lengthMm === 2400 && old.hiab === true && old.connections.length === 1, old)
t('the first version with one beam and nothing else still prices the same beam line', (() => { const o = cleanWallSteel({ section: '406 × 178 UB 54', beams: 1, posts: 0, steelBy: 'us', finish: 'none', padstones: null }); const r = price(o); return near(line(r, 'steel')!.unitCost, 129.6) && near(line(r, 'padstone')!.qty, 2) })())
const junk = cleanWallSteel({ members: [{ kind: 'bogus', section: 'nonsense', qty: 999, finish: 'x', ends: 'y', plate: { position: 'sideways', thicknessMm: 10, widthMm: null, lengthMm: null }, padstones: 'many' }, null, 5], loadAbove: 'x', hiab: 'yes', connections: [{ kind: 'bogus', qty: 3 }, { kind: 'cleat', qty: 2 }, { kind: 'splice', qty: -1 }] })
t('rubbish reads as the start', junk.members.length === 3 && junk.members[0].kind === 'beam' && junk.members[0].section === 'auto' && junk.members[0].qty === 1 && junk.members[0].finish === 'primed' && junk.members[0].ends === 'masonry' && junk.members[0].plate === null && junk.members[0].padstones === null && junk.loadAbove === 'floor' && junk.hiab === false, junk)
t('only real connections survive', junk.connections.length === 1 && junk.connections[0].kind === 'cleat')
t('a section from the wrong kind is replaced by the kind\'s usual one', cleanWallSteel({ members: [{ kind: 'column', section: '203 × 133 UB 25' }] }).members[0].section === '152 × 152 UC 23')
t('a missing value is the start (one beam)', (() => { const a = cleanWallSteel(undefined); return a.members.length === 1 && a.members[0].kind === 'beam' && a.members[0].section === 'auto' })())
t('a saved good one is kept as it is', (() => { const g = withMembers(beam({ section: '406 × 178 UB 54', qty: 2, plate: { position: 'both', thicknessMm: 12, widthMm: 300, lengthMm: null } }), mem('hollow', { section: '150 × 150 × 6.3 SHS', lengthMm: 2100 })); return JSON.stringify(cleanWallSteel(g)) === JSON.stringify(g) })())

// ---- a plate welded to a column or box section post (a base plate at the foot, a cap plate at the head)
const colPlate = (patch: Partial<NonNullable<WallMember['plate']>> = {}, extra: Partial<WallMember> = {}) => price(withMembers(mem('column', { plate: { position: 'bottom', thicknessMm: 15, widthMm: null, lengthMm: null }, ...extra } as Partial<WallMember>), ...[]), 2700)
const cp = colPlate()
t('a column with a welded base plate: the plate is steel by weight (15mm x 300 x 300 = 10.6kg), welded, and the plate set then pays for the cap plate, bolts and grout', (() => {
  const p = line(cp, 'plate'); const w = line(cp, 'plate-weld'); const pl = line(cp, 'plates')
  return !!p && near(p.qty, 10.6) && p.name.includes('15mm x 300mm x 300mm') && p.name.includes('to the foot') && !!w && w.category === 'subcontractors' && near(w.qty, 0.68) && !!pl && pl.name.includes('cap plate, holding-down bolts and grout (the welded base plate is priced separately)') && near(pl.unitCost, 40)
})(), cp.lines.map(l => l.id + ' ' + l.name + ' ' + l.qty + ' ' + l.unitCost))
t('without a plate the standard base and cap plate set is as before', (() => { const r = price(withMembers(mem('column'))); const pl = line(r, 'plates'); return !!pl && pl.name.includes('base plate, cap plate') && near(pl.unitCost, 55) && !line(r, 'plate') })())
t('the plate steel counts in the kilos', cp.totalSteelKg > price(withMembers(mem('column'))).totalSteelKg)
const both = price(withMembers(mem('column', { qty: 2, plate: { position: 'both', thicknessMm: 12, widthMm: 250, lengthMm: 250 } })))
t('a plate on the foot and the head of two columns is four plates', near(line(both, 'plate')!.qty, 4 * 12 * 7.85 * 0.25 * 0.25) && line(both, 'plate')!.name.includes('(4 plates') && line(both, 'plate')!.name.includes('to the foot and the head'), line(both, 'plate')?.name)
t('a plate on a cap only reads as a cap plate in the words', price(withMembers(mem('column', { plate: { position: 'top', thicknessMm: 10, widthMm: null, lengthMm: null } }))).byOpening.o1.words.includes('welded to the head of the steel column (a base plate)') === false && price(withMembers(mem('column', { plate: { position: 'top', thicknessMm: 10, widthMm: null, lengthMm: null } }))).byOpening.o1.words.includes('to the head of the steel column (a cap plate)'))
t('a welded cap plate: the plate set pays for the base plate, bolts and grout', (() => { const pl = line(price(withMembers(mem('column', { plate: { position: 'top', thicknessMm: 10, widthMm: null, lengthMm: null } }))), 'plates'); return !!pl && pl.name.includes('base plate, holding-down bolts and grout (the welded cap plate is priced separately)') && near(pl.unitCost, 40) })())
t('plates welded both ends: only the bolts and grout', (() => { const pl = line(price(withMembers(mem('column', { plate: { position: 'both', thicknessMm: 10, widthMm: null, lengthMm: null } }))), 'plates'); return !!pl && pl.name.includes('holding-down bolts and grout (the welded plates are priced separately)') && near(pl.unitCost, 25) })())
t('the plate on a box section post', (() => { const r = price(withMembers(mem('hollow', { section: '100 × 100 × 5 SHS', plate: { position: 'bottom', thicknessMm: 10, widthMm: null, lengthMm: null } }))); return !!line(r, 'plate') && r.byOpening.o1.words.includes('steel post') && r.byOpening.o1.words.includes('mm steel plate welded to the foot of the steel post') })())
t('a contractor supplies the plate steel by the kilo', (() => { const r = price(withMembers(mem('column', { by: 'sub', plate: { position: 'bottom', thicknessMm: 10, widthMm: null, lengthMm: null } }))); return !!line(r, 'plate-sub') && !line(r, 'plate') && !!line(r, 'plate-weld') })())
t('the plate on a column carries the engineer note', cp.warnings.some(w => w.includes('welded plate')))
t('a plate on a beam is as before (as wide as the wall, the length of the beam)', (() => { const r = price(withMembers(beam({ plate: { position: 'bottom', thicknessMm: 10, widthMm: null, lengthMm: null } }))); return line(r, 'plate')!.name.includes('300mm') })())
t('a column keeps its plate when saved and read back, a timber post does not', (() => { const c = cleanWallSteel({ members: [{ kind: 'column', plate: { position: 'top', thicknessMm: 12, widthMm: null, lengthMm: null } }, { kind: 'timber-post', plate: { position: 'top', thicknessMm: 12, widthMm: null, lengthMm: null } }] }); return c.members[0].plate?.thicknessMm === 12 && c.members[1].plate === null })())

// ---- buying the steel in whole stock bars (the merchant's wastage charge), sharing bars across the openings
const STOCK = { barsMm: [6100, 9100, 12200], offcutPct: 100 }
const priceStock = (items: { id: string; steel: WallSteel; w?: number }[], stock = STOCK) => priceWallSteel(items.map(i => ({ id: i.id, ref: 'Door ' + i.id, widthMm: i.w ?? 2700, heightMm: 2100, steel: i.steel })), 300, stock)
const off = (r: ReturnType<typeof priceWallSteel>) => r.lines.filter(l => l.id.startsWith('offcut|'))
const s1 = priceStock([{ id: 'a', steel: newWallSteel() }])
t('stock: a 3.0m beam bought as a 6.1m bar leaves 3.1m, charged at the steel rate (£60 a metre = £186)', off(s1).length === 1 && near(off(s1)[0].qty, 3.1) && near(off(s1)[0].unitCost, 60) && s1.cutting.length === 1 && s1.cutting[0].bars.length === 1 && s1.cutting[0].bars[0].lengthMm === 6100 && s1.cutting[0].offcutMm === 3100 && near(s1.cutting[0].offcutCost, 186), [off(s1), s1.cutting])
t('stock: the member line is still the cut length (the offcut is an extra line)', near(line(s1, 'steel')!.qty, 3) && s1.lines.length === d.lines.length + 1)
t('stock: a share of the offcut can be charged (50%) and the line says so', (() => { const r = priceStock([{ id: 'a', steel: newWallSteel() }], { ...STOCK, offcutPct: 50 }); return near(off(r)[0].unitCost, 30) && off(r)[0].name.includes('50% charged') })())
t('stock: with 0% the offcut is kept and not charged (no line) but the cutting list is still there', (() => { const r = priceStock([{ id: 'a', steel: newWallSteel() }], { ...STOCK, offcutPct: 0 }); return off(r).length === 0 && r.cutting.length === 1 })())
const sh = priceStock([{ id: 'a', steel: newWallSteel() }, { id: 'b', steel: newWallSteel() }])
t('stock: two openings with the same beam share ONE 6.1m bar (3.0m + 3.0m + a saw cut), 0.095m left', sh.cutting.length === 1 && sh.cutting[0].bars.length === 1 && sh.cutting[0].bars[0].cuts.length === 2 && near(off(sh)[0].qty, 0.095), [sh.cutting[0].bars, off(sh)])
t('stock: three share ONE 9.1m bar (9.0m and two saw cuts) rather than buying two 6.1m', (() => { const r = priceStock([{ id: 'a', steel: newWallSteel() }, { id: 'b', steel: newWallSteel() }, { id: 'c', steel: newWallSteel() }]); return r.cutting[0].bars.length === 1 && r.cutting[0].bars[0].lengthMm === 9100 && r.cutting[0].bars[0].cuts.length === 3 })())
t('stock: different sections are separate groups with their own offcut lines', (() => { const r = priceStock([{ id: 'a', steel: newWallSteel() }, { id: 'b', steel: withMembers(beam({ section: '406 × 178 UB 54' })) }]); return r.cutting.length === 2 && off(r).length === 2 })())
t('stock: steel a contractor supplies is not planned in bars (they price their own)', priceStock([{ id: 'a', steel: withMembers(beam({ by: 'sub' })) }]).cutting.length === 0)
t('stock: timber is not planned in bars', priceStock([{ id: 'a', steel: withMembers(mem('lvl')) }]).cutting.length === 0)
t('stock: a column is cut from a bar too (2.1m tall from a 6.1m bar of UC)', (() => { const r = priceStock([{ id: 'a', steel: withMembers(mem('column', { qty: 2 })) }]); return r.cutting.length === 1 && r.cutting[0].bars.length === 1 && r.cutting[0].bars[0].cuts.length === 2 })())
t('stock: a piece longer than the longest bar is priced by its cut length and warned', (() => { const r = priceStock([{ id: 'a', steel: withMembers(beam({ lengthMm: 13000 })) }]); return r.cutting[0].tooLong.length === 1 && off(r).length === 0 && r.warnings.some(w => w.includes('longer than the longest bar')) })())
t('stock: custom bar lengths (4m and 8m)', priceStock([{ id: 'a', steel: newWallSteel() }], { barsMm: [4000, 8000], offcutPct: 100 }).cutting[0].bars[0].lengthMm === 4000)
t('stock: off (not given) is exactly as before: no offcut lines, no cutting list', (() => { const r = price(newWallSteel()); return off(r).length === 0 && r.cutting.length === 0 })())
t('stock: the engineer and the per-opening lines are not affected', s1.byOpening.a.steelKg === 75 && s1.hours.bricklayer === d.hours.bricklayer)
t('the old note about Structural Openings is gone from a wall (the new one is filtered too)', !d.warnings.some(w => w.includes('Structural Openings') && w.includes('so it is not counted twice')))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
