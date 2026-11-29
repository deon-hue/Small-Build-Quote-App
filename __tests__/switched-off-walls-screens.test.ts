/**
 * The wall and foundation calculator SCREENS: a cost line unticked in the breakdown is not claimed in the quote's words, the words are exactly as they
 * were with nothing unticked, and they follow the settings until they are typed over.
 *
 * The screens are run with a small hook harness (state and effects only; nothing is drawn, no browser needed).
 *
 * Run with:   npx tsx __tests__/switched-off-walls-screens.test.ts
 */
import Stud from '../components/AssemblyWallDemo'
import Masonry from '../components/AssemblyMasonryWallDemo'
import Cavity from '../components/AssemblyCavityWallDemo'
import SolidBlock from '../components/AssemblySolidBlockWallDemo'
import SolidBrick from '../components/AssemblySolidBrickWallDemo'
import SingleSkin from '../components/AssemblySingleSkinBrickWallDemo'
import FrameBrick from '../components/AssemblyTimberFrameBrickWallDemo'
import Garden from '../components/AssemblyTimberFrameWallDemo'
import Dwarf from '../components/AssemblyDwarfWallDemo'
import Sleeper from '../components/AssemblySleeperWallDemo'
import Parapet from '../components/AssemblyParapetWallDemo'
import Strip from '../components/AssemblyStripFoundationDemo'
import Raft from '../components/AssemblyRaftFoundationDemo'
import Pad from '../components/AssemblyPadFoundationDemo'
import Piled from '../components/AssemblyPiledFoundationDemo'
import Under from '../components/AssemblyUnderpinningDemo'
import { CalcScope } from '../components/calc-state'

const React = require('react')
const internals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

// ── the harness ──
function run(Comp: any, props: any, ctxMap: Map<any, any> = new Map()) {
  const hooks: any[] = []
  let idx = 0, dirty = false, effects: (() => void)[] = [], tree: any = null, current = props
  const changed = (a?: any[], b?: any[]) => !a || !b || a.length !== b.length || a.some((d, k) => !Object.is(d, b[k]))
  const d: any = {
    useState(init: any) {
      const i = idx++
      if (!(i in hooks)) {
        const h: any = { v: typeof init === 'function' ? init() : init }
        h.set = (x: any) => { const n = typeof x === 'function' ? x(h.v) : x; if (!Object.is(n, h.v)) { h.v = n; dirty = true } }
        hooks[i] = h
      }
      return [hooks[i].v, hooks[i].set]
    },
    useRef(init: any) { const i = idx++; if (!(i in hooks)) hooks[i] = { current: init }; return hooks[i] },
    useMemo(fn: any, deps: any[]) { const i = idx++; if (!(i in hooks) || changed(hooks[i].deps, deps)) hooks[i] = { v: fn(), deps }; return hooks[i].v },
    useCallback(fn: any, deps: any[]) { return d.useMemo(() => fn, deps) },
    useEffect(fn: any, deps: any[]) { const i = idx++; if (!(i in hooks) || changed(hooks[i].deps, deps)) { effects.push(fn); hooks[i] = { deps } } },
    useContext(c: any) { return ctxMap.has(c) ? ctxMap.get(c) : c._currentValue },
  }
  d.useLayoutEffect = d.useEffect
  function render() {
    let n = 0
    do {
      if (++n > 60) throw new Error('render loop')
      dirty = false; idx = 0; effects = []
      const prev = internals.ReactCurrentDispatcher.current
      internals.ReactCurrentDispatcher.current = d
      try { tree = Comp(current) } finally { internals.ReactCurrentDispatcher.current = prev }
      for (const e of effects) e()
    } while (dirty)
  }
  render()
  const all = (pred: (e: any) => boolean) => {
    const found: any[] = []
    const walk = (e: any) => {
      if (Array.isArray(e)) { e.forEach(walk); return }
      if (!e || typeof e !== 'object' || !e.props) return
      if (pred(e)) found.push(e)
      walk(e.props.children)
    }
    walk(tree)
    return found
  }
  const act = (fn: () => void) => { fn(); render() }
  const textOf = (e: any): string => (Array.isArray(e) ? e.map(textOf).join('') : typeof e === 'string' || typeof e === 'number' ? String(e) : e?.props ? textOf(e.props.children) : '')
  return {
    tree: () => tree,
    texts: (): string[] => all(e => e.type === 'textarea').map(e => e.props.value as string),
    words: (): string => all(e => e.type === 'textarea')[0].props.value,
    toggle: (...ids: string[]) => ids.forEach(id => act(() => all(e => typeof e.props.onToggleLayer === 'function')[0].props.onToggleLayer(id))),
    type: (i: number, v: string) => act(() => all(e => e.type === 'textarea')[i].props.onChange({ target: { value: v } })),
    press: (label: RegExp) => act(() => all(e => e.type === 'button' && label.test(textOf(e)))[0].props.onClick()),
    setProps: (p: any) => { current = { ...current, ...p }; render() },
  }
}

/** a calculator inside its CalcScope, optionally with saved values (keyed by the screen's namespace); `save()` presses Save & Price */
function mount(Comp: any, props: any = {}, saved?: Record<string, Record<string, unknown>>) {
  let result: any = null, wrapped: any = null
  const scope = run((p: any) => CalcScope(p), { assemblyId: 'x', initial: saved ? { id: 'x', values: saved } : undefined, onSave: (r: any) => { result = r }, children: (s: any) => { wrapped = s; return null } })
  const provider = scope.tree()
  const api = run(Comp, { ...props, onSave: wrapped }, new Map([[provider.type._context, provider.props.value]]))
  return { ...api, save: () => { api.press(/Save/); return result } }
}
const off = (...ids: string[]) => ({ __set: ids })

// ── 1. nothing unticked: the words are exactly what they were before ──
const NOT_BRICK = 'Not included: '
const before: [string, any, any, string[]][] = [
  ['timber stud', Stud, { system: 'timber' }, ['5.00m long × 2.40m high timber stud partition, studs at 400mm centres, plasterboard both faces, 50mm acoustic mineral wool between the studs. Includes 1 opening: window (1200×1200mm).']],
  ['metal stud', Stud, { system: 'metal' }, ['5.00m long × 2.40m high metal stud partition, studs at 400mm centres, plasterboard both faces, 50mm acoustic mineral wool between the studs. Includes 1 opening: window (1200×1200mm).']],
  ['block partition', Masonry, {}, ['5.00m long × 2.40m high masonry block partition, dense concrete block 100mm, finished with dot & dab + plasterboard. Includes 1 opening: door (826×2040mm).']],
  ['100mm external', Masonry, { context: 'external-wall' }, ['5.00m long × 2.40m high external blockwork wall, dense concrete block 100mm, two-coat render outside, dot & dab + plasterboard inside. Includes 1 opening: window (1200×1200mm).']],
  ['cavity', Cavity, {}, ['5.00m long × 2.40m high external cavity wall, DPC to wall plate, facing brick outer leaf, 125mm cavity, 75mm rigid board (partial fill), 100mm thermal lightweight block inner leaf, dot & dab + plasterboard inside. Includes 1 opening: window (1200×1200mm, steel cavity lintel), with cavity closers and plastered or boarded reveals.']],
  ['215 block', SolidBlock, {}, ['5.00m long × 2.40m high external solid blockwork wall, 215mm thick, dense concrete block 100mm laid flat, two-coat render outside, no inside finish. Piers 440×215mm at up to 3.00m centres, including the ends, outside face.']],
  ['garden room', Garden, {}, ['4.00m long × 2.40m high timber frame wall, 50×100 PSE (4×2) studs at 400mm centres, OSB3 11mm sheathing and breather membrane, 100mm Rigid PIR board between the studs, vapour control layer, Plasterboard 12.5mm lining, Siberian larch shiplap cladding, boards running horizontally, on battens. Includes 1 opening: window (1200×1200mm).']],
  ['dwarf', Dwarf, {}, ['5.00m long × 0.60m high above DPC cavity dwarf wall, facing brick outside and 100mm block inside, 100mm cavity, 450mm wide strip foundation, 200mm concrete, 0.75m deep, blockwork up to a DPC 150mm above ground.']],
  ['sleeper', Sleeper, {}, ['5.00m long single-skin sleeper wall supporting block and beam flooring, 100mm dense concrete blocks laid on their side (100mm thick), built up 550mm from a 450mm wide strip foundation, 200mm concrete, 0.45m deep, to the underside of the beams 300mm above ground. 4 × 100mm pipe sleeve ventilation holes through the wall at up to 1.50m centres.']],
  ['Victorian', SolidBrick, {}, [
    '5.00m long × 2.70m high solid brick wall, one and a half bricks (about 330mm, 13 inch) thick, English bond, new London stock style facing bricks with common bricks behind, in lime mortar (NHL 3.5).',
    'Solid brick wall, 5.00m long × 2.70m high, one and a half bricks (about 330mm, 13 inch) thick with no cavity, built in English bond.\n\nBricks: new London stock style facing bricks to the outer face with common bricks built into the thickness behind.\n\nMortar: lime mortar (natural hydraulic lime NHL 3.5 and sharp sand), as suits an old-fashioned solid wall, which needs to breathe.\n\nDamp-proof course the full thickness of the wall at its base.\n\n' + NOT_BRICK + 'foundations, scaffolding, insulation (a solid brick wall needs insulation inside or outside to meet the Building Regulations), internal plastering unless listed above.']],
  ['single skin', SingleSkin, {}, [
    'Single skin brick wall 6.00m long x 2.40m high in machine-made facing bricks, with 3 brick piers.',
    'Build a single skin (half-brick, 102mm) wall 6.00m long and 2.40m high in machine-made facing bricks, laid in stretcher bond in cement and sand mortar.\n3 brick piers 327mm wide and 215mm overall on the inside face, built up with the wall, at about 3.00m centres and at the ends and beside the wide openings, on a DPC.\nDPC under the wall and the piers.\nA single skin wall is not insulated or weathertight enough for a heated or lived-in room: it is for a garage, store or outbuilding.\nNot included: the foundation, the wall plate, the roof, the door or window units, and plastering or painting inside, unless priced separately. The pier size and spacing, the lintels over wide openings and the ties to the roof are to be confirmed by the designer.']],
  ['frame and brick', FrameBrick, {}, [
    'Timber frame wall 6.00m long x 2.40m high, 140mm studs, with a brick outer leaf in machine-made facing bricks.',
    'Build an external timber frame wall 6.00m long and 2.40m high: 38 × 140 C16 (6 × 2) studs at 400mm centres on a sole plate over a DPC, with a double top plate and noggins, and a doubled timber header and trimmed studs round each opening.\n11mm OSB3 sheathing to the outside, covered with a breather membrane.\nMineral wool 140mm thick between the studs.\nInside: a vapour control layer and 12.5mm plasterboard, taped and jointed.\nA half-brick (102mm) outer leaf in machine-made facing bricks, laid in stretcher bond in cement and sand mortar, with a 50mm clear cavity, stainless steel ties back to the frame, cavity barriers and weep vents.\nNot included: the foundation and the blockwork up to the DPC, the floors, the roof, the door and window units, skim plaster and painting inside, or scaffold, unless priced separately. The studs, headers, bracing and brick ties are to be confirmed by the designer.']],
  ['parapet', Parapet, {}, [
    'Parapet wall, 8.2m long, 450mm above the roof — cavity build with concrete coping stones.',
    'Supply and build 8.2m of parapet wall in brick and block cavity construction, standing 450mm above the finished roof.\nDamp proofing: a DPC and cavity tray at the base of the wall where the roof covering is dressed up its inner face.\nCapping: the wall is finished with concrete coping stones, bedded on a DPC and pointed, with a drip so that water is thrown clear of the face.\nNot included: the roof structure, covering and drainage, which are priced separately.']],
  ['strip', Strip, {}, [
    'Strip foundation, 10.0m long: 600mm wide trench, 1,000mm deep, 250mm of C25 concrete, with 300mm cavity blockwork filled with concrete up to DPC.',
    'Excavate a trench 10.0m long, 600mm wide and 1,000mm deep by machine, trimming the bottom by hand to a level formation.\nPour 250mm of C25 ready-mixed concrete in the bottom of the trench, levelled to depth pegs.\nBuild the wall up from the concrete as two 100mm dense concrete block leaves with a 100mm cavity, tied together, the cavity filled with concrete, to a DPC 150mm above finished ground level, with the DPC laid across both leaves. The outer leaf is finished in 3 courses of facing brick (splash courses) on 3 courses of block; the inner leaf is block to the DPC.\nBackfill round the finished wall in layers and compact it.\nThe surplus soil (what the concrete and the wall displace) is taken away from site; the rest is used as backfill.\nNot included: the ground floor, any reinforcement or trench support, drainage running through the foundation, or a structural engineer\'s design — the trench size and concrete are to the designer\'s or building control\'s requirements.']],
  ['raft', Raft, {}, [
    'Raft foundation, 10.0m × 8.0m (80 m²): 200mm C30 reinforced slab, on 150mm of compacted hardcore.',
    'Strip the topsoil and excavate the 10.0m × 8.0m area by machine to formation level, taking the soil away from site.\nLay and compact 150mm of hardcore, then 50mm of sand blinding, and lay a damp-proof membrane over it, lapped and taped.\nFix edge insulation board round the perimeter.\nForm the edges and fix two layers of A393 mesh (top and bottom) on chairs, lapped.\nPour the 200mm C30 ready-mixed concrete slab, level it and power-float the surface.\nNot included: the engineer\'s design, any changes to the mesh or thickness they require, services passing through the slab, or the walls and floor finishes on top of it.']],
  ['pad', Pad, {}, [
    'Pad foundations — 4 pads, each 900 × 900 × 600mm: C30 concrete on 75mm of blinding.',
    'Excavate a pit for each pad (4 pads, each 900 × 900 × 600mm) by machine, taking the surplus soil away from site.\nLay 75mm of blinding concrete in the bottom of each pit.\nPour C30 ready-mixed concrete to each pad and level it.\nNot included: the engineer\'s design, any reinforcement or sizes they require beyond what is shown, ground beams linking the pads, or the columns and steelwork on top of them.']],
  ['piled', Piled, {}, [
    'Piled foundation, 10.0m: 5 piles (300mm × 8.0m) with a 450 × 450mm reinforced C30 ground beam.',
    'Install 5 piles, 300mm in diameter and 8.0m deep, along the line of the wall by a specialist piling contractor, including bringing the rig to site and removing it, and taking the soil from the piling away.\nExcavate a shallow trench along the piles for the beam and cut the piles down to level.\nLay 50mm of blinding concrete in the bottom of the trench.\nFix the shuttering to both faces of a 450 × 450mm ground beam and fit the reinforcement cage, tied to the pile heads.\nPour the C30 ready-mixed concrete ground beam over the piles, level it, strike the shuttering and backfill round the beam.\nNot included: the engineer\'s design of the piles and beam, pile testing, any change to their size or number the engineer requires, or the walls built on the beam.']],
  ['underpinning', Under, {}, [
    'Underpinning, 8.0m of wall in 8 pins: 1.2m deeper, C25 mass concrete.',
    'Underpin 8.0m of existing wall in 8 sections (pins) about 1.0m long, worked in a set sequence so that no two neighbouring sections are open at once.\nHand-dig each pin 600mm wide to 1.2m below the underside of the existing footing, and cart the soil away from site.\nShutter the open face of each pin and fill with C25 mass concrete to 75mm below the old footing.\nPack the 75mm gap tight with dry sand and cement mortar, leave the pin to go off, then move to the next.\nNot included: the engineer\'s design and sequence, building control and party wall costs, or making good the floors, walls and finishes disturbed by the work.']],
]
for (const [name, C, props, want] of before) {
  const got = mount(C, props).texts()
  t(`${name}: nothing unticked reads as before`, JSON.stringify(got) === JSON.stringify(want), got)
}

// ── 2. unticking a line takes its claim out; ticking it again puts the words back; Save & Price sends the same words ──
/** [screen, props, lines to untick, must no longer say, must say] — checked over all the screen's text boxes (the second box is the full text) */
const cases: [string, any, any, string[], RegExp[], RegExp[]][] = [
  ['stud: no insulation, no boards', Stud, {}, ['insulation', 'lining'], [/mineral wool/, /plasterboard both/], [/Excluding plasterboard\./]],
  ['stud: no studs', Stud, { system: 'metal' }, ['studs', 'plates', 'headers'], [/studs at/], [/Excluding the metal studs, the head and sole track and the boxed head track over the openings\./]],
  ['block partition: no blocks, lintel', Masonry, {}, ['blocks', 'lintel'], [/dense concrete block/], [/Excluding the blocks and the lintels over the openings\./]],
  ['block partition: no board', Masonry, {}, ['lining'], [/finished with/], [/Excluding plasterboard\./]],
  ['external: no render, no DPC', Masonry, { context: 'external-wall' }, ['render_ext', 'dpc'], [/render outside/], [/Excluding the damp-proof course and external render\./]],
  ['cavity: no insulation, closers, reveals, lintel', Cavity, {}, ['insulation', 'closers', 'reveal_board', 'lintel_steel'], [/rigid board/, /with cavity closers/, /boarded reveals/, /steel cavity lintel\)/], [/Excluding the cavity insulation, the steel cavity lintels, the cavity closers and finishing the opening reveals\./]],
  ['cavity: no wall plate or bricks', Cavity, {}, ['wall_plate', 'outer_bricks'], [/DPC to wall plate/, /facing brick outer leaf/], [/the facing bricks of the outer leaf and the timber wall plate\./]],
  ['215 block: no blocks, no piers', SolidBlock, {}, ['blocks'], [/Piers /, /laid flat/], [/Excluding the blocks \(the piers included\)\./]],
  ['garden room: no cladding, insulation', Garden, {}, ['cladding', 'insulation'], [/larch/i, /PIR board/], [/Excluding the insulation between the studs and the cladding\./]],
  ['dwarf: no concrete, dpc', Dwarf, {}, ['concrete', 'dpc'], [/200mm concrete/, /a DPC 150mm/], [/Excluding the foundation concrete and the damp-proof course\./]],
  ['sleeper: no blocks, sleeves', Sleeper, {}, ['blocks', 'vent_pipes'], [/built up/, /laid on/, /pipe sleeve ventilation/], [/Excluding the blocks and the 100mm pipe sleeves\./]],
  ['Victorian: no dpc, mortar', SolidBrick, {}, ['dpc', 'mortar_binder', 'mortar_sand'], [/Damp-proof course the full/, /Mortar:/, /in lime mortar/], [/Not included: the mortar materials, the damp-proof course, foundations/]],
  ['single skin: no piers', SingleSkin, {}, ['pier_bricks', 'dpc_piers'], [/3 brick piers/, /and the piers/], [/Excluding the brick piers\./, /Not included: the brick piers, the DPC under the piers, the foundation/]],
  ['frame and brick: no insulation, board', FrameBrick, {}, ['stud_insulation', 'plasterboard', 'board_jointing'], [/Mineral wool/, /taped and jointed/], [/Not included: the insulation between the studs, the plasterboard, taping and jointing, the foundation/]],
  ['parapet: no coping', Parapet, {}, ['coping'], [/Capping:/, /with concrete coping/], [/Not included: the coping; nor the roof/]],
  ['strip: no digger, spoil', Strip, {}, ['excavator', 'spoil'], [/by machine, trimming/, /surplus soil/], [/Excluding machine excavation\./, /Not included: excavating the trench by machine, taking the soil away from site, the ground floor/]],
  ['raft: no mesh', Raft, {}, ['mesh', 'chairs'], [/reinforced slab/, /A393/], [/Not included: the reinforcement mesh, the mesh chairs and spacers, the engineer/]],
  ['pad: no concrete', Pad, {}, ['concrete'], [/ready-mixed concrete to each/, /C30 concrete/], [/Excluding the concrete\./]],
  ['piled: no piles', Piled, {}, ['piles'], [/Install 5 piles/, /5 piles \(/], [/Excluding the piles\./]],
  ['underpinning: no skips', Under, {}, ['skips'], [/cart the soil/], [/Not included: skips and carting the soil away/]],
]
for (const [name, C, props, ids, gone, said] of cases) {
  const s = mount(C, props)
  const was = s.texts()
  s.toggle(...ids)
  const now = s.texts().join('\n')
  for (const g of gone) t(`${name}: no longer says ${g}`, !g.test(now), now)
  for (const w of said) t(`${name}: says ${w}`, w.test(now), now)
  const sent = s.save()
  t(`${name}: Save & Price sends the same words`, sent?.description === s.texts()[0] && (sent.detail === undefined || sent.detail === s.texts()[1]), sent?.description)
  t(`${name}: the unticked lines are not priced`, !sent.lines.some((l: any) => ids.includes(l.layerId)))
  s.toggle(...ids)
  t(`${name}: ticked again, the words are back`, JSON.stringify(s.texts()) === JSON.stringify(was), s.texts())
}

// ── 3. cavity wall with the steel calculators' steel: only the priced steel is described ──
{
  const member = { id: 'm1', kind: 'beam', section: 'auto', lengthMm: null, qty: 1, finish: 'cased', ends: 'masonry', padstones: null, pad: false, padLengthMm: 600, padWidthMm: 600, padDepthMm: 300, by: 'us', propped: false, plate: null, processes: [] }
  const saved = { AssemblyCavityWallDemo: { openings: [{ id: 'op1', kind: 'bifold', widthMm: 3000, heightMm: 2100, offsetMm: 500, sillHeightMm: 0, lintelType: 'steel-beam', steelSpec: { members: [member], loadAbove: 'floor', hiab: true, connections: [{ kind: 'end-plate', qty: 2 }] } }] } }
  const s = mount(Cavity, {}, saved)
  const was = s.words()
  t('steel: beam, casing, end plates and Hiab all said', /steel beam over/.test(was) && /fire-resisting/.test(was) && /2 end plates/.test(was) && /Hiab/.test(was), was)
  s.toggle('ws_case_board_op1_m1', 'ws_hiab_job', 'ws_conn_end_plate_op1')
  t('steel: unticked casing, Hiab and plates go', !/cased in/.test(s.words()) && !/lifted in/.test(s.words()) && !/2 end plates/.test(s.words()) && /steel beam over/.test(s.words()), s.words())
  t('steel: and are named', /the fire casing to the steel at the 3000mm bi-fold door, some of the steel connections at the 3000mm bi-fold door and the Hiab lift/.test(s.words()), s.words())
  s.toggle('ws_case_board_op1_m1', 'ws_hiab_job', 'ws_conn_end_plate_op1', 'ws_steel_op1_m1')
  t('steel: no beam priced, no beam claimed', !/steel beams? over/.test(s.words()) && /the steel beam at the 3000mm bi-fold door/.test(s.words()), s.words())
}

// ── 4. the words follow the settings until typed over (the screens that kept a one-off snapshot) ──
const followers: [string, any, string, string, string][] = [
  // screen, component, namespace, a line to untick, what it then says
  ['stud', Stud, 'AssemblyWallDemo', 'lining', 'Excluding plasterboard.'],
  ['215 block', SolidBlock, 'AssemblySolidBlockWallDemo', 'dpc', 'Excluding the damp-proof course.'],
  ['garden room', Garden, 'AssemblyTimberFrameWallDemo', 'vcl', 'Excluding the vapour control layer.'],
  ['dwarf', Dwarf, 'AssemblyDwarfWallDemo', 'concrete', 'Excluding the foundation concrete.'],
  ['sleeper', Sleeper, 'AssemblySleeperWallDemo', 'concrete', 'Excluding the foundation concrete.'],
  ['block partition', Masonry, 'AssemblyMasonryWallDemo', 'blocks', 'Excluding the blocks.'],
  ['cavity', Cavity, 'AssemblyCavityWallDemo', 'dpc', 'Excluding the damp-proof course.'],
]
for (const [name, C, ns, line, says] of followers) {
  const s = mount(C)
  const plain = s.words()
  s.setProps({ externalLengthMm: 8000 })
  t(`${name}: a longer wall rewrites the words`, s.words().startsWith('8.00m long'), s.words())
  t(`${name}: Save & Price sends the new words`, s.save().description === s.words())
  s.type(0, 'My own words')
  s.setProps({ externalLengthMm: 9000 }); s.toggle(line)
  t(`${name}: typed words are never overwritten`, s.words() === 'My own words', s.words())
  s.press(/Regenerate/)
  t(`${name}: Regenerate writes them again`, s.words().startsWith('9.00m long') && s.words().endsWith(says), s.words())
  s.setProps({ externalLengthMm: 7000 })
  t(`${name}: and they follow again`, s.words().startsWith('7.00m long') && s.words().endsWith(says), s.words())

  // saved calculators
  const typed = mount(C, {}, { [ns]: { description: 'Typed last week', disabledLayerIds: off(line) } })
  typed.setProps({ externalLengthMm: 8000 })
  t(`${name}: a saved typed description is kept`, typed.words() === 'Typed last week', typed.words())
  const old = mount(C, {}, { [ns]: { description: plain, disabledLayerIds: off(line) } })
  t(`${name}: saved with a line off and the old generated words: they drop the claim`, old.words().endsWith(says) && old.words() !== plain, old.words())
  old.toggle(line)
  t(`${name}: and follow after that`, old.words() === plain, old.words())
  const stale = mount(C, {}, { [ns]: { description: plain, lengthMm: 6500 } })
  t(`${name}: a saved out-of-date snapshot is left alone`, stale.words() === plain, stale.words())
  stale.press(/Regenerate/)
  t(`${name}: until Regenerate`, stale.words().startsWith('6.50m long'), stale.words())
  const current = mount(C, {}, { [ns]: { description: plain } })
  current.setProps({ externalLengthMm: 8000 })
  t(`${name}: a saved untouched description keeps following`, current.words().startsWith('8.00m long'), current.words())
}

// ── 5. doors and windows arriving from the Take-off drawing are listed ──
for (const [name, C] of [['stud', Stud], ['215 block', SolidBlock], ['garden room', Garden], ['block partition', Masonry], ['cavity', Cavity]] as [string, any][]) {
  const s = mount(C, { planOpenings: [], noSampleOpenings: true })
  t(`${name}: none drawn, none listed`, !/Includes/.test(s.words()), s.words())
  s.setProps({ planOpenings: [{ id: 'po-1', ref: 'D1', kind: 'door', widthMm: 926, heightMm: 2040, offsetMm: 1000 }] })
  t(`${name}: a door drawn later is listed`, /Includes 1 opening: door \(926×2040mm/.test(s.words()), s.words())
  s.setProps({ planOpenings: [] })
  t(`${name}: and goes when it is deleted`, !/Includes/.test(s.words()), s.words())
}

// ── 6. the screens whose words follow until edited: an edit stays when a line is unticked ──
for (const [name, C, line] of [['Victorian', SolidBrick, 'dpc'], ['single skin', SingleSkin, 'dpc'], ['frame and brick', FrameBrick, 'vcl'], ['parapet', Parapet, 'coping'], ['strip', Strip, 'spoil'], ['raft', Raft, 'mesh'], ['pad', Pad, 'concrete'], ['piled', Piled, 'piles'], ['underpinning', Under, 'skips']] as [string, any, string][]) {
  const s = mount(C)
  s.type(0, 'My line'); s.type(1, 'My full text'); s.toggle(line)
  t(`${name}: typed words stay`, s.texts()[0] === 'My line' && s.texts()[1] === 'My full text', s.texts())
}

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
