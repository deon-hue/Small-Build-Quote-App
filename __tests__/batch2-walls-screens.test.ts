/**
 * The wall and foundation calculator SCREENS, second batch of wording rules:
 *  - a material unticked while labour is priced is still built or fitted in the words, and only its supply is named; with no hours or no trade it reads "X not included" as before;
 *  - words typed over are kept, and words saved by the first batch follow;
 *  - the settings that used to be worded but not priced (removed steel, 0mm reveals, bare block reveals, a board wider than its cavity, piers that are not there, props for 0 weeks ...), and the estimator's warnings.
 * The description modules are tested in batch2-walls.test.ts.
 *
 * The screens are run with a small hook harness (state and effects only; nothing is drawn, no browser needed), as in switched-off-walls-screens.test.ts.
 *
 * Run with:   npx tsx __tests__/batch2-walls-screens.test.ts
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
    page: (): string => textOf(tree),
    texts: (): string[] => all(e => e.type === 'textarea').map(e => e.props.value as string),
    words: (): string => all(e => e.type === 'textarea')[0].props.value,
    toggle: (...ids: string[]) => ids.forEach(id => act(() => all(e => typeof e.props.onToggleLayer === 'function')[0].props.onToggleLayer(id))),
    type: (i: number, v: string) => act(() => all(e => e.type === 'textarea')[i].props.onChange({ target: { value: v } })),
    press: (label: RegExp) => act(() => all(e => e.type === 'button' && label.test(textOf(e)))[0].props.onClick()),
    setProps: (p: any) => { current = { ...current, ...p }; render() },
  }
}
function mount(Comp: any, props: any = {}, saved?: Record<string, Record<string, unknown>>) {
  let result: any = null, wrapped: any = null
  const scope = run((p: any) => CalcScope(p), { assemblyId: 'x', initial: saved ? { id: 'x', values: saved } : undefined, onSave: (r: any) => { result = r }, children: (s: any) => { wrapped = s; return null } })
  const provider = scope.tree()
  const api = run(Comp, { ...props, onSave: wrapped }, new Map([[provider.type._context, provider.props.value]]))
  return { ...api, save: () => { api.press(/Save/); return result } }
}
const off = (...ids: string[]) => ({ __set: ids })
const trade = (id: string, name: string) => ({ id, user_id: 'u', name, day_rate: 200, half_day_rate_override: null, markup_pct: 0, active: true, display_order: 1 })
const trades = [trade('t1', 'Bricklayer'), trade('t2', 'Labourer'), trade('t3', 'Renderer'), trade('t4', 'Carpenter')]
// (the cavity wall's labour is suggested from the wall until edited, so its own lines are kept as an override)
const hours = (h: number, tradeId = 't1') => { const lines = [{ id: 'l1', tradeId, task: 'Build', hours: h }]; return { labourLines: lines, labourOverride: lines } }

// ── 1. short-line calculators: a material unticked, with and without labour ──
/** [name, screen, namespace, props, lines to untick, still claimed, the sentence with labour, the sentence without] */
const shorts: [string, any, string, any, string[], RegExp[], string, string][] = [
  ['timber stud', Stud, 'AssemblyWallDemo', { system: 'timber' }, ['studs', 'lining'], [/studs at 400mm centres/, /plasterboard both faces/],
    ' Excluding the supply of the studs (we fit them) and the supply of the plasterboard (we fix it).', ' Excluding the studs and plasterboard.'],
  ['metal stud', Stud, 'AssemblyWallDemo', { system: 'metal' }, ['headers'], [/studs at/], ' Excluding the supply of the boxed head track over the openings (we fit it).', ' Excluding the boxed head track over the openings.'],
  ['block partition', Masonry, 'AssemblyMasonryWallDemo', {}, ['blocks', 'lining'], [/dense concrete block 100mm, finished with dot & dab \+ plasterboard/],
    ' Excluding the supply of the blocks (we lay them) and the supply of plasterboard (we fix it).', ' Excluding the blocks and plasterboard.'],
  ['external', Masonry, 'AssemblyMasonryWallDemo', { context: 'external-wall' }, ['render_ext', 'dpc', 'cement', 'sand'], [/two-coat render outside/],
    ' Excluding the supply of the mortar materials (we mix them), the supply of the damp-proof course (we lay it) and the supply of external render (we apply it).', ' Excluding the mortar materials, the damp-proof course and external render.'],
  ['cavity', Cavity, 'AssemblyCavityWallDemo', {}, ['outer_bricks', 'insulation', 'lintel_steel', 'closers', 'reveal_board', 'dpc'], [/DPC to wall plate/, /facing brick outer leaf/, /75mm rigid board/, /steel cavity lintel\)/, /with cavity closers and plastered or boarded reveals/],
    ' Excluding the supply of the facing bricks of the outer leaf (we lay them), the supply of the cavity insulation (we fit it), the supply of the damp-proof course (we lay it), the supply of the steel cavity lintels (we fit them), the supply of the cavity closers (we fit them) and the supply of the plasterboard to the opening reveals (we fix it).',
    ' Excluding the facing bricks of the outer leaf, the cavity insulation, the damp-proof course, the steel cavity lintels, the cavity closers and finishing the opening reveals.'],
  ['215 block', SolidBlock, 'AssemblySolidBlockWallDemo', {}, ['blocks'], [/laid flat/, /Piers 440×215mm/],
    ' Excluding the supply of the blocks, piers included (we lay them).', ' Excluding the blocks (the piers included).'],
  ['garden room', Garden, 'AssemblyTimberFrameWallDemo', {}, ['cladding', 'insulation'], [/larch shiplap cladding/, /100mm Rigid PIR board/],
    ' Excluding the supply of the insulation between the studs (we fit it) and the supply of the cladding (we fix it).', ' Excluding the insulation between the studs and the cladding.'],
  ['dwarf', Dwarf, 'AssemblyDwarfWallDemo', {}, ['excavation', 'concrete', 'dpc'], [/200mm concrete/, /a DPC 150mm above ground/],
    ' Excluding the excavation, the supply of the foundation concrete (we pour it) and the supply of the damp-proof course (we lay it).', ' Excluding the excavation, the foundation concrete and the damp-proof course.'],
  ['sleeper', Sleeper, 'AssemblySleeperWallDemo', {}, ['spoil', 'blocks', 'vent_pipes'], [/built up 550mm/, /× 100mm pipe sleeve ventilation holes/],
    ' Excluding taking the spoil away, the supply of the blocks (we lay them) and the supply of the 100mm pipe sleeves (we fit them).', ' Excluding taking the spoil away, the blocks and the 100mm pipe sleeves.'],
]
for (const [name, C, ns, props, ids, claims, withLabour, without] of shorts) {
  const s = mount(C, { ...props, labourTrades: trades }, { [ns]: hours(8) })
  const plain = s.words()
  s.toggle(...ids)
  t(`${name}: labour priced: still claimed`, claims.every(c => c.test(s.words())), s.words())
  t(`${name}: labour priced: the supply sentence`, s.words() === plain + withLabour, s.words())
  t(`${name}: labour priced: never "supply and"`, !/supply and/i.test(s.words()))
  const sent = s.save()
  t(`${name}: Save & Price sends those words and not the unticked lines`, sent.description === s.words() && !sent.lines.some((l: any) => ids.includes(l.layerId)) && sent.lines.some((l: any) => l.category === 'labour'))
  s.toggle(...ids)
  t(`${name}: ticked again, back`, s.words() === plain, s.words())
  for (const [why, p, state] of [['0 hours', trades, hours(0)], ['no trade', trades, hours(8, '')], ['no trades set up', [], hours(8)]] as [string, any, any][]) {
    const n = mount(C, { ...props, labourTrades: p }, { [ns]: state })
    n.toggle(...ids)
    t(`${name}: ${why}: not included, as before`, n.words().endsWith(without) && !/we (fit|lay|fix|pour|mix|apply)/.test(n.words()), n.words())
  }
  // words saved by the first batch (no labour wording) follow; typed words are kept
  const batch1 = mount(C, { ...props, labourTrades: [] }, { [ns]: { ...hours(8), disabledLayerIds: off(...ids) } }).words()
  const reopened = mount(C, { ...props, labourTrades: trades }, { [ns]: { ...hours(8), disabledLayerIds: off(...ids), description: batch1 } })
  t(`${name}: first-batch words saved on the calculator follow`, reopened.words() === plain + withLabour, reopened.words())
  const typed = mount(C, { ...props, labourTrades: trades }, { [ns]: { ...hours(8), disabledLayerIds: off(...ids), description: 'My own words' } })
  typed.toggle(...ids); typed.setProps({ externalLengthMm: 9000 })
  t(`${name}: typed words are never overwritten`, typed.words() === 'My own words', typed.words())
}
// the stud's insulation tick is its "None" choice: never claimed as fitted
{
  const s = mount(Stud, { labourTrades: trades }, { AssemblyWallDemo: hours(8) })
  s.toggle('insulation')
  t('stud: insulation switched off is none, labour or not', !/mineral wool|insulation/.test(s.words()), s.words())
}

// ── 2. the calculators with a full text ──
/** [name, screen, namespace or null (suggested labour), lines to untick, still in the full text, the supply words in the full text] */
const twos: [string, any, string | null, string[], RegExp, RegExp][] = [
  ['Victorian', SolidBrick, 'AssemblySolidBrickWallDemo', ['dpc'], /Damp-proof course the full thickness/, /Not included: the supply of the damp-proof course \(we lay it\), foundations/],
  ['single skin', SingleSkin, 'AssemblySingleSkinBrickWallDemo', ['wall_bricks'], /in machine-made facing bricks, laid in stretcher bond/, /Not included: the supply of the bricks for the wall \(we lay them\), the foundation/],
  ['frame and brick', FrameBrick, 'AssemblyTimberFrameBrickWallDemo', ['plasterboard'], /12\.5mm plasterboard, taped and jointed/, /Not included: the supply of the plasterboard \(we fix it\), the foundation/],
  ['parapet', Parapet, null, ['coping'], /Capping: the wall is finished with concrete coping stones/, /Not included: the supply of the coping \(we fit it\); nor the roof/],
  ['strip', Strip, null, ['concrete'], /Pour 250mm of C25 ready-mixed concrete/, /Not included: the supply of the ready-mixed concrete \(we pour it\), the ground floor/],
  ['raft', Raft, null, ['mesh'], /fix two layers of A393 mesh/, /Not included: the supply of the reinforcement mesh \(we fix it\), the engineer/],
  ['pad', Pad, null, ['concrete'], /Pour C30 ready-mixed concrete to each pad/, /Not included: the supply of the ready-mixed concrete \(we pour it\), the engineer/],
  ['piled', Piled, null, ['cage'], /fit the reinforcement cage/, /Not included: the supply of the reinforcement cage \(we fit it\), the engineer/],
  ['underpinning', Under, null, ['concrete'], /fill with C25 mass concrete/, /Not included: the supply of the concrete \(we pour it\), the engineer/],
]
for (const [name, C, ns, ids, claim, supply] of twos) {
  const state = ns ? { [ns]: hours(8) } : undefined
  const s = mount(C, { labourTrades: trades }, state)
  const was = s.texts()
  s.toggle(...ids)
  const [short, full] = s.texts()
  t(`${name}: labour priced: still claimed`, claim.test(full), full)
  t(`${name}: labour priced: the supply is named`, supply.test(full) && (short === was[0] || (short.startsWith(was[0]) && / Supply of .+ not included\.$/.test(short))), short + ' // ' + full)
  t(`${name}: never "supply and"`, !/supply and build/i.test(full + short), full)
  const sent = s.save()
  t(`${name}: Save & Price sends the same words`, sent.description === short && sent.detail === full)
  s.toggle(...ids)
  t(`${name}: ticked again, back`, JSON.stringify(s.texts()) === JSON.stringify(was))
  const n = mount(C, { labourTrades: [] }, state)
  n.toggle(...ids)
  t(`${name}: no labour priced: no supply wording`, !/the supply of|Supply of/.test(n.texts().join('\n')), n.texts())
  const typed = mount(C, { labourTrades: trades }, state)
  typed.type(0, 'My line'); typed.type(1, 'My full text'); typed.toggle(...ids)
  t(`${name}: typed words stay`, typed.texts()[0] === 'My line' && typed.texts()[1] === 'My full text')
}
// unticked plant and skips stay "not included" with labour priced
{
  const s = mount(Strip, { labourTrades: trades })
  s.toggle('excavator', 'spoil')
  t('strip: plant and carting away stay not included', /Not included: excavating the trench by machine, taking the soil away from site, the ground floor/.test(s.texts()[1]) && !/the supply of/.test(s.texts()[1]), s.texts())
  const u = mount(Under, { labourTrades: trades })
  u.toggle('skips')
  t('underpinning: skips stay not included', /Not included: skips and carting the soil away/.test(u.texts()[1]), u.texts())
}

// ── 3. cavity wall faults ──
const NS = 'AssemblyCavityWallDemo'
{
  // every steel member removed
  const spec = (connections: unknown[]) => ({ members: [], loadAbove: 'floor', hiab: true, connections })
  const wall = (connections: unknown[]) => ({ [NS]: { openings: [{ id: 'op1', kind: 'bifold', widthMm: 3000, heightMm: 2100, offsetMm: 500, sillHeightMm: 0, lintelType: 'steel-beam', steelSize: 'UB 178x102x19', steelSpec: spec(connections) }] } })
  const s = mount(Cavity, {}, wall([]))
  t('cavity: no steel members, no beam claimed', !/beams? over/.test(s.words()) && s.words().includes('bi-fold door (3000×2100mm)') && s.words().endsWith(' Excluding the steel beam at the 3000mm bi-fold door.'), s.words())
  t('cavity: and the estimator is warned', /No steel member is set up over the 3\.00m bi-fold door/.test(s.page()))
  t('cavity: nothing steel priced', !s.save().lines.some((l: any) => /^steel_|^ws_/.test(l.layerId)))
  const c = mount(Cavity, {}, wall([{ kind: 'end-plate', qty: 2 }]))
  t('cavity: connections still priced are still said', /steel: 2 end plates/.test(c.words()) && !/beam over/.test(c.words()) && /Excluding the steel beam/.test(c.words()), c.words())
}
{
  const zero = mount(Cavity, {}, { [NS]: { revealDepthMm: 0 } })
  t('cavity: 0mm reveals, no reveals claimed', zero.words().includes('with cavity closers.') && !/reveal/.test(zero.words()), zero.words())
  t('cavity: 0mm reveals warned', /reveal depth is 0/.test(zero.page()))
  t('cavity: 0mm reveals not priced', !zero.save().lines.some((l: any) => l.layerId.startsWith('reveal_')))
  const bare = mount(Cavity, {}, { [NS]: { finishType: 'none' } })
  t('cavity: bare block, no reveal finish claimed', bare.words().includes('with cavity closers.') && !/reveal/.test(bare.words()), bare.words())
  t('cavity: bare block, the priced reveals are warned about', /plasterboard returns and beads to the reveals are still priced/.test(bare.page()))
  t('cavity: bare block, the price is unchanged (the returns are still priced)', bare.save().lines.some((l: any) => l.layerId === 'reveal_board'))
  bare.toggle('reveal_board', 'reveal_bead', 'reveal_stop')
  t('cavity: bare block, unticked: not included and no warning', bare.words().endsWith('Excluding finishing the opening reveals.') && !/still priced/.test(bare.page()), bare.words())
  const usual = mount(Cavity)
  t('cavity: usual settings, no new warning', !/still priced|reveal depth is 0|No steel member/.test(usual.page()) && usual.words().includes('with cavity closers and plastered or boarded reveals'))
  const thick = mount(Cavity, {}, { [NS]: { cavityWidthMm: 75, boardThicknessMm: 100 } })
  t('cavity: a 100mm board in a 75mm cavity is worded 75mm', thick.words().includes('75mm cavity, 75mm rigid board (partial fill)') && !thick.words().includes('100mm rigid'), thick.words())
  t('cavity: as it is priced', thick.save().lines.some((l: any) => l.name === 'Rigid PIR insulation board 75mm'))
  const d = mount(Dwarf, {}, { AssemblyDwarfWallDemo: { insulation: 'pir', cavityWidthMm: 75, insulationThicknessMm: 100 } })
  t('dwarf: a 100mm board in a 75mm cavity is worded 75mm', d.words().includes('with 75mm rigid insulation') && !d.words().includes('with 100mm rigid'), d.words())
  t('dwarf: as it is priced', d.save().lines.some((l: any) => l.name === 'Rigid PIR insulation board 75mm'))
}

// ── 4. the other faults ──
{
  const none = mount(SolidBlock, {}, { AssemblySolidBlockWallDemo: { pierAtEnds: false, pierSpacingMm: 6000 } })
  t('215: no pier fits, none described', !/Piers/.test(none.words()), none.words())
  none.toggle('blocks')
  t('215: and the blocks left out are not "piers included"', none.words().endsWith(' Excluding the blocks.'), none.words())
  const flat = mount(SolidBlock, {}, { AssemblySolidBlockWallDemo: { pierProjectionMm: 0, coping: true } })
  t('215: piers with no size are not described', !/Piers /.test(flat.words()), flat.words())
  t('215: and the caps still priced are warned about', /a cap for each is still priced/.test(flat.page()) && flat.save().lines.some((l: any) => l.layerId === 'pier_caps'))
  t('215: usual piers, no warning', !/no projection/.test(mount(SolidBlock).page()))

  const wide = { AssemblyTimberFrameBrickWallDemo: { openings: [{ id: 'a', kind: 'bifold', widthMm: 3000, heightMm: 2100, offsetMm: 1000, sillHeightMm: 0 }] } }
  const f = mount(FrameBrick, {}, wide)
  t('frame and brick: a wide opening claims the beam and laminated header only', /laminated header/.test(f.texts()[1]) && !/angle|doubled/.test(f.texts()[1]), f.texts()[1])
  const lines = f.save().lines
  t('frame and brick: as priced', lines.some((l: any) => l.layerId === 'lintel_beam') && !lines.some((l: any) => l.layerId === 'lintel_angle') && lines.some((l: any) => /laminated/.test(l.name)))

  const single = mount(SingleSkin, {}, { AssemblySingleSkinBrickWallDemo: { endPiers: 0, piersBesideOpenings: false, internalFinish: 'wet-plaster' } })
  t('single skin: piers placed only as set', /at about 3\.00m centres, on a DPC\./.test(single.texts()[1]) && !/at the ends|beside the wide/.test(single.texts()[1]), single.texts()[1])
  t('single skin: wet plaster inside is not also excluded', /Inside finish: direct \(wet\) plaster\./.test(single.texts()[1]) && !/plastering/.test(single.texts()[1]) && /and painting inside/.test(single.texts()[1]), single.texts()[1])
  single.toggle('plaster')
  t('single skin: plaster unticked, no labour: plastering excluded again', !/Inside finish/.test(single.texts()[1]) && /wet plaster inside, .*plastering or painting inside/.test(single.texts()[1]), single.texts()[1])
  const lab = mount(SingleSkin, { labourTrades: trades }, { AssemblySingleSkinBrickWallDemo: { ...hours(8), internalFinish: 'wet-plaster', externalFinish: 'render' } })
  lab.toggle('plaster', 'render_ext')
  t('single skin: finishes unticked with labour: still applied, supply excluded', /Outside finish: two-coat render\.\nInside finish: direct \(wet\) plaster\./.test(lab.texts()[1]) && /the supply of external render \(we apply it\), the supply of wet plaster inside \(we apply it\)/.test(lab.texts()[1]), lab.texts()[1])
  const vic = mount(SolidBrick, { labourTrades: trades }, { AssemblySolidBrickWallDemo: { ...hours(8), externalFinish: 'painted-block' } })
  vic.toggle('masonry_paint')
  t('Victorian: paint unticked with labour', /Outside finish: fair-faced block, painted\./.test(vic.texts()[1]) && /the supply of masonry paint \(we apply it\)/.test(vic.texts()[1]), vic.texts()[1])

  const u = mount(Under, {}, { AssemblyUnderpinningDemo: { supportOn: true, props: 4, weeks: 0 } })
  t('underpinning: 0 weeks, no props claimed', !/needles and props/.test(u.texts()[1]) && /Not included: propping and needling the wall above/.test(u.texts()[1]), u.texts()[1])
  t('underpinning: 0 weeks warned', /none is priced/.test(u.page()) && !u.save().lines.some((l: any) => l.layerId === 'props'))
  const p0 = mount(Under, {}, { AssemblyUnderpinningDemo: { supportOn: true, props: 0, weeks: 2 } })
  t('underpinning: 0 props, the same', !/needles and props/.test(p0.texts()[1]))
  const held = mount(Under, {}, { AssemblyUnderpinningDemo: { supportOn: true, props: 4, weeks: 2 } })
  t('underpinning: props priced are described', /needles and props/.test(held.texts()[1]) && !/none is priced/.test(held.page()))

  const edge = mount(Parapet, {}, { AssemblyParapetWallDemo: { coping: 'brick-on-edge' } })
  t('parapet: bricks on edge, no drip claimed, and warned', !/drip/.test(edge.texts()[1]) && /no drip or tile creasing course is priced/.test(edge.page()), edge.texts()[1])
  t('parapet: concrete, no warning', !/tile creasing/.test(mount(Parapet).page()))

  const fill = mount(Strip, { variant: 'trench-fill' })
  t('trench fill: the usual settings no longer say "0 courses of block"', !/\b0 courses/.test(fill.texts().join()) && /3 courses of facing brick \(splash courses\); the inner leaf is block to the DPC\./.test(fill.texts()[1]), fill.texts()[1])

  const r = mount(Raft, {}, { AssemblyRaftFoundationDemo: { blindingMm: 0, meshLayers: 0 } })
  t('raft: no blinding or mesh claimed with none', !/blinding|A393|chairs|reinforced/.test(r.texts().join('\n')), r.texts())
  const bare = mount(Raft, {}, { AssemblyRaftFoundationDemo: { hardcoreMm: 0 } })
  t('raft: 0mm hardcore, the plate hire still priced and warned', !/hardcore,|of compacted|0mm/.test(bare.texts()[0]) && /plate hire is still priced/.test(bare.page()) && bare.save().lines.some((l: any) => l.layerId === 'plate'), bare.texts())
  t('raft: usual hardcore, no warning', !/plate hire is still priced/.test(mount(Raft).page()))
  const pad = mount(Pad, {}, { AssemblyPadFoundationDemo: { blindingMm: 0 } })
  t('pad: no blinding claimed with none', !/blinding/.test(pad.texts().join('\n')), pad.texts())
}

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
