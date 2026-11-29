/**
 * Wording, batch 3: the calculator SCREENS (walls, foundations, roofs and floors). No saved words or line names claim something is priced elsewhere, and the small omissions and edges:
 * sheathing and membrane, a dwarf wall's render, one face of a partition, movement joints and bed reinforcement, the Victorian and strip short lines, a drawn garage door,
 * the header line names, walls with no openings, blinding with no hardcore, the eaves tray and the flat roof's fascia board.
 *
 * The screens are run with a small hook harness (state and effects only; nothing is drawn, no browser needed).
 *
 * Run with:   npx tsx __tests__/batch3-structure-screens.test.ts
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
import Flat from '../components/AssemblyFlatRoofDemo'
import Mono from '../components/AssemblyMonoPitchRoofDemo'
import Gable from '../components/AssemblyGableRoofDemo'
import Hip from '../components/AssemblyHipRoofDemo'
import Covering from '../components/AssemblyPitchedRoofCoveringDemo'
import Rooflights from '../components/AssemblyRooflightsDemo'
import Fascia from '../components/AssemblyFasciaSoffitDemo'
import Screed from '../components/AssemblyScreedFloorDemo'
import Overlay from '../components/AssemblyFloorOverlayDemo'
import Slab from '../components/AssemblyConcreteSlabFloorDemo'
import BlockBeam from '../components/AssemblyBlockBeamFloorDemo'
import Timber from '../components/AssemblySuspendedTimberFloorDemo'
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

const trade = (id: string, name: string) => ({ id, user_id: 'u', name, day_rate: 200, half_day_rate_override: null, markup_pct: 0, active: true, display_order: 1 })
const trades = [trade('t1', 'Bricklayer'), trade('t2', 'Labourer'), trade('t3', 'Renderer'), trade('t4', 'Carpenter'), trade('t5', 'Roofer'), trade('t6', 'Window and door fitter')]
const hours = (h: number) => { const lines = [{ id: 'l1', tradeId: 't1', task: 'Build', hours: h }]; return { labourLines: lines, labourOverride: lines } }
const ELSEWHERE = /priced separately|priced under|priced with|priced in\b|priced elsewhere|priced by|supplied and fitted separately|supplied separately|fitted separately|fitted with the roof drainage|go with the roof|belong to the roof/i
const light = [{ id: 'op1', kind: 'dome', widthMm: 900, depthMm: 900, offsetMm: 600, offsetSpanMm: 800 }]

// ── 1. what each screen saves to the quote (the words and the line names) claims nothing is priced elsewhere ──
const all: [string, any, any, Record<string, Record<string, unknown>>?][] = [
  ['stud', Stud, {}], ['metal stud', Stud, { system: 'metal' }], ['block partition', Masonry, {}], ['100mm external', Masonry, { context: 'external-wall' }], ['cavity', Cavity, {}], ['215 block', SolidBlock, {}],
  ['Victorian', SolidBrick, {}], ['single skin', SingleSkin, {}], ['frame and brick', FrameBrick, {}], ['garden room', Garden, {}], ['dwarf', Dwarf, {}], ['sleeper', Sleeper, {}],
  ['parapet', Parapet, {}, { AssemblyParapetWallDemo: { outlets: 2 } }], ['strip', Strip, {}], ['raft', Raft, {}], ['pad', Pad, {}], ['piled', Piled, {}], ['underpinning', Under, {}],
  ['flat structure', Flat, { part: 'structure' }, { AssemblyFlatRoofDemo: { includeFitting: true, openings: light } }],
  ['flat covering', Flat, { part: 'covering' }, { AssemblyFlatRoofDemo: { buildUp: 'cold' } }], ['flat gutters', Flat, { part: 'gutters' }], ['flat complete', Flat, { part: 'complete' }],
  ['mono', Mono, {}, { AssemblyMonoPitchRoofDemo: { includeFitting: true, ceiling: 'vaulted', openings: light } }],
  ['gable', Gable, {}, { AssemblyGableRoofDemo: { endA: 'roof-valley', endB: 'gable', ceiling: 'vaulted' } }], ['hip', Hip, {}, { AssemblyHipRoofDemo: { endA: 'gable', endB: 'roof-abut', ceiling: 'vaulted' } }],
  ['pitched covering', Covering, {}], ['rooflights', Rooflights, {}, { AssemblyRooflightsDemo: { items: [{ id: 'r1', kind: 'roof-window', widthMm: 780, depthMm: 980, qty: 1, veluxPreset: 'mk04', opening: 'manual' }] } }], ['fascia', Fascia, {}],
  ['screed', Screed, {}], ['overlay', Overlay, {}], ['slab', Slab, {}], ['block and beam', BlockBeam, {}], ['suspended', Timber, {}],
]
for (const [name, C, props, saved] of all) {
  for (const labourTrades of [trades, []]) {
    const sent = mount(C, { ...props, labourTrades }, saved).save()
    const words = [sent?.description, sent?.detail, ...(sent?.lines ?? []).map((l: any) => l.name)].join('\n')
    t(`${name}: nothing saved to the quote claims it is priced elsewhere`, !!sent?.description && !ELSEWHERE.test(words), words.split('\n').filter(l => ELSEWHERE.test(l)))
  }
}
for (const [C, ns, id] of [[Flat, 'AssemblyFlatRoofDemo', 'suggested-fit-rooflights'], [Mono, 'AssemblyMonoPitchRoofDemo', 'suggested-mono-fit-rooflights']] as [any, string, string][]) {
  const s = mount(C, { part: 'structure', labourTrades: trades }, { [ns]: { includeFitting: true, openings: light } })
  const line = s.save().lines.find((l: any) => l.layerId === id)
  t(`${ns}: the rooflight fitting line keeps its id and names only the fitting`, !!line && line.name.endsWith('Fit the rooflights') && s.texts()[1].includes('We fit the rooflight; its supply is not included.'), line?.name)
}

// ── 2. timber stud: sheathing and breather membrane ──
const S = 'AssemblyWallDemo'
{
  const s = mount(Stud)
  t('stud: one face and membrane said', s.words().includes('OSB3 sheathing one face, breather membrane, plasterboard both faces'), s.words())
  t('stud: as priced', ['sheathing', 'membrane'].every(id => s.save().lines.some((l: any) => l.layerId === id)))
  s.toggle('sheathing', 'membrane')
  t('stud: unticked, not claimed and named', !/sheathing one face|, breather membrane/.test(s.words()) && s.words().endsWith(' Excluding the sheathing and the breather membrane.'), s.words())
  const lab = mount(Stud, { labourTrades: trades }, { [S]: hours(8) })
  lab.toggle('sheathing', 'membrane')
  t('stud: unticked with labour, we fix them', lab.words().includes('OSB3 sheathing one face, breather membrane') && lab.words().endsWith(' Excluding the supply of the sheathing (we fix it) and the supply of the breather membrane (we fix it).'), lab.words())
  const two = mount(Stud, {}, { [S]: { layerSides: { sheathing: 2 } } })
  t('stud: both faces as before', two.words().includes('sheathed both faces, breather membrane') && !two.words().includes('sheathing one face'), two.words())
  const metal = mount(Stud, { system: 'metal' })
  t('metal stud has neither', !/sheath|membrane/.test(metal.words()), metal.words())
}
// ── 3. dwarf wall: the outside finish ──
const D = 'AssemblyDwarfWallDemo'
{
  for (const type of ['solid-block', 'cavity-block-block']) {
    const s = mount(Dwarf, {}, { [D]: { type } })
    t(`dwarf ${type}: render said`, s.words().includes(', two-coat render outside, ') && s.save().lines.some((l: any) => l.layerId === 'render_ext'), s.words())
    s.toggle('render_ext')
    t(`dwarf ${type}: render unticked`, !s.words().includes('render outside') && s.words().endsWith(' Excluding external render.'), s.words())
    const lab = mount(Dwarf, { labourTrades: trades }, { [D]: { ...hours(8), type } })
    lab.toggle('render_ext')
    t(`dwarf ${type}: render unticked with labour`, lab.words().includes('two-coat render outside') && lab.words().endsWith(' Excluding the supply of external render (we apply it).'), lab.words())
    const bare = mount(Dwarf, {}, { [D]: { type, externalFinish: 'none' } })
    t(`dwarf ${type}: no finish chosen, none said`, !/render|finish/.test(bare.words()), bare.words())
  }
  t('dwarf brick outside: no render', !/render/.test(mount(Dwarf).words()))
}
// ── 4. block partition: one face or both ──
{
  t('partition: one face', mount(Masonry).words().includes('finished with dot & dab + plasterboard, one face.'))
  const both = mount(Masonry, {}, { AssemblyMasonryWallDemo: { layerSides: { lining: 2 } } })
  t('partition: both faces', both.words().includes('finished with dot & dab + plasterboard, both faces.') && !both.words().includes('one face'), both.words())
  t('partition: bare block, no faces', !/\bfaces?\b/.test(mount(Masonry, {}, { AssemblyMasonryWallDemo: { finishType: 'none' } }).words()))
  t('external wall: no faces', !/one face|both faces/.test(mount(Masonry, { context: 'external-wall' }).words()))
}
// ── 5. 215mm block: movement joints and bed reinforcement ──
const B = 'AssemblySolidBlockWallDemo'
{
  const values = { lengthMm: 13000, movementJointSpacingMm: 6000, reinforceEveryNCourses: 3 }
  const s = mount(SolidBlock, {}, { [B]: values })
  t('215: both said', s.words().includes('movement joints at up to 6.00m centres, bed-joint reinforcement every 3 courses.'), s.words())
  t('215: as priced', ['movement_joints', 'bed_reinforcement'].every(id => s.save().lines.some((l: any) => l.layerId === id)))
  s.toggle('movement_joints', 'bed_reinforcement')
  t('215: unticked', !/6\.00m centres, bed|every 3 courses/.test(s.words()) && s.words().endsWith(' Excluding the movement joints and the bed-joint reinforcement.'), s.words())
  const lab = mount(SolidBlock, { labourTrades: trades }, { [B]: { ...hours(8), ...values } })
  lab.toggle('movement_joints', 'bed_reinforcement')
  t('215: unticked with labour', lab.words().includes('movement joints at up to 6.00m centres') && lab.words().endsWith(' Excluding the supply of the movement joint materials (we form the joints) and the supply of the bed-joint reinforcement (we lay it).'), lab.words())
  t('215: every course', mount(SolidBlock, {}, { [B]: { reinforceEveryNCourses: 1 } }).words().includes('bed-joint reinforcement in every course'))
  const short = mount(SolidBlock, {}, { [B]: { movementJointSpacingMm: 6000 } })
  t('215: a wall too short for a joint says none', !/movement/.test(short.words()), short.words())
  t('215: none set, none said', !/movement|reinforcement/.test(mount(SolidBlock).words()))
}
// ── 6. Victorian and strip short lines ──
{
  const s = mount(SolidBrick, {}, { AssemblySolidBrickWallDemo: { externalFinish: 'render' } })
  t('Victorian: render on the short line', s.texts()[0].endsWith(', with two-coat render outside.'), s.texts()[0])
  s.toggle('render_ext')
  t('Victorian: render unticked', s.texts()[0].endsWith(' Excluding the external render.') && !s.texts()[0].includes('two-coat'), s.texts()[0])
  const lab = mount(SolidBrick, { labourTrades: trades }, { AssemblySolidBrickWallDemo: { ...hours(8), externalFinish: 'render' } })
  lab.toggle('render_ext')
  t('Victorian: render unticked with labour', lab.texts()[0].includes('with two-coat render outside. Supply of the external render not included.'), lab.texts()[0])
  const st = mount(Strip)
  t('strip: facing bricks on the short line', st.texts()[0].includes('the outer leaf finished in 3 courses of facing brick.'), st.texts()[0])
  st.toggle('bricks')
  t('strip: bricks unticked', !st.texts()[0].includes('courses of facing') && st.texts()[0].includes('Excluding the facing bricks.'), st.texts()[0])
}
// ── 7. a garage door drawn on the wall ──
const garage = { id: 'po-g', ref: 'D1', kind: 'custom', widthMm: 2400, heightMm: 2100, offsetMm: 1000 }
const structural = { id: 'po-s', ref: 'SO1', kind: 'custom', widthMm: 1500, heightMm: 2100, offsetMm: 3600 }
for (const [name, C, ns] of [['stud', Stud, S], ['block partition', Masonry, 'AssemblyMasonryWallDemo'], ['215 block', SolidBlock, B], ['garden room', Garden, 'AssemblyTimberFrameWallDemo'], ['cavity', Cavity, 'AssemblyCavityWallDemo']] as [string, any, string][]) {
  const s = mount(C, { planOpenings: [garage, structural], noSampleOpenings: true })
  t(`${name}: the garage door is called one`, s.words().includes('garage door (2400×2100mm') && !s.words().includes('custom (2400') && s.words().includes('custom (1500×2100mm'), s.words())
  t(`${name}: and saved so`, s.save().description === s.words())
  s.setProps({ planOpenings: [] })
  t(`${name}: and goes when deleted`, !/garage/.test(s.words()), s.words())
  // reopened on the quote (no drawing handed over), the saved opening keeps its name
  const openings = [{ id: 'po-po-g', kind: 'custom', widthMm: 2400, heightMm: 2100, offsetMm: 1000, sillHeightMm: 0, lintelType: 'steel-cavity', planId: 'po-g', planName: 'garage door' }]
  const again = mount(C, {}, { [ns]: { openings } })
  t(`${name}: reopened without the drawing, still a garage door`, again.words().includes('garage door (2400×2100mm'), again.words())
  // saved before this change (no name kept): the drawing names it when the calculator is opened from it, and its untouched words follow
  const older = [{ ...openings[0], planName: undefined, fromPlan: 'custom|2400|2100|1000|D1' }]
  const plain = mount(C, {}, { [ns]: { openings: older } }).words()
  const opened = mount(C, { planOpenings: [garage], noSampleOpenings: true }, { [ns]: { openings: older, description: plain } })
  t(`${name}: an opening saved before is named from the drawing`, plain.includes('custom (2400') && opened.words().includes('garage door (2400×2100mm'), opened.words())
  const mine = mount(C, { planOpenings: [garage], noSampleOpenings: true }, { [ns]: { openings: older, description: 'My own words' } })
  t(`${name}: typed words are kept`, mine.words() === 'My own words', mine.words())
  const typed = mount(C, { noSampleOpenings: true }, { [ns]: { openings: [{ id: 'c', kind: 'custom', widthMm: 900, heightMm: 900, offsetMm: 500, sillHeightMm: 900, lintelType: 'steel-cavity' }] } })
  t(`${name}: a custom opening typed in is as before`, typed.words().includes('custom (900×900mm'), typed.words())
}
{
  const s = mount(Cavity, { planOpenings: [{ ...garage, ref: 'D1 + 1 side panel' }] })
  t('cavity: a garage door with a side panel', s.words().includes('garage door (2400×2100mm'), s.words())
}
// ── 8. timber frame and brick: header line names ──
const FB = 'AssemblyTimberFrameBrickWallDemo'
{
  const s = mount(FrameBrick, { planOpenings: [{ id: 'po-1', ref: 'W1', kind: 'window', widthMm: 1200, heightMm: 1200, offsetMm: 500 }, { ...garage, offsetMm: 2500 }] })
  const heads = s.save().lines.filter((l: any) => l.layerId.startsWith('header_'))
  t('headers: named in words', heads.length === 2 && heads[0].name.includes('over opening 1, 1.20m window (timber)') && heads[1].name.includes('over opening 2, 2.40m garage door (timber)') && !heads.some((l: any) => /po-|op-|"/.test(l.name)), heads.map((l: any) => l.name))
  t('headers: the line ids are as they were', heads.every((l: any) => l.layerId === 'header_po-po-1' || l.layerId === 'header_po-po-g'), heads.map((l: any) => l.layerId))
  const typed = mount(FrameBrick, {}, { [FB]: { openings: [{ id: 'a', kind: 'custom', widthMm: 3000, heightMm: 2100, offsetMm: 1000, sillHeightMm: 0 }] } }).save().lines.find((l: any) => l.layerId === 'header_a')
  t('headers: a typed custom opening', typed.name.includes('over opening 1, 3.00m wide (laminated, the designer sizes it)'), typed.name)
}
// ── 9. no openings ──
{
  const f = mount(FrameBrick).texts()[1]
  t('frame and brick: no openings, none mentioned', !/header|lintel|trimmed|each opening/i.test(f) && f.includes('with a double top plate and noggins.'), f)
  const SK = 'AssemblySingleSkinBrickWallDemo'
  const s = mount(SingleSkin).texts()[1]
  t('single skin: no openings, none mentioned', !/beside the wide|lintels over/.test(s), s)
  const narrow = mount(SingleSkin, {}, { [SK]: { openings: [{ id: 'a', kind: 'window', widthMm: 900, heightMm: 900, offsetMm: 1000, sillHeightMm: 900 }] } }).texts()[1]
  t('single skin: a narrow window has no pier beside it', !/beside the wide/.test(narrow), narrow)
  const wide = mount(SingleSkin, {}, { [SK]: { openings: [{ id: 'a', kind: 'door', widthMm: 2440, heightMm: 2135, offsetMm: 1500, sillHeightMm: 0 }] } }).texts()[1]
  t('single skin: a garage door has', /beside the wide openings/.test(wide), wide)
}
// ── 10. floors and roofs on the screens ──
{
  const bb = mount(BlockBeam, {}, { AssemblyBlockBeamFloorDemo: { hardcoreMm: 0 } })
  const sent = bb.save()
  t('block and beam: blinding with no hardcore, priced and said', bb.texts()[1].includes('Blind the ground under the floor with 50mm of sand.') && sent.lines.some((l: any) => l.layerId === 'blinding') && !sent.lines.some((l: any) => l.layerId === 'hardcore'), bb.texts()[1])
  const c = mount(Covering)
  t('covering: the eaves tray priced and named', /[\d.]+m of eaves support tray/.test(c.texts()[1]) && c.save().lines.some((l: any) => l.layerId === 'eaves'), c.texts()[1])
  c.toggle('eaves')
  t('covering: tray unticked', !/m of eaves support tray/.test(c.texts()[1]) && c.texts()[1].includes('the eaves support trays'), c.texts()[1])
  const g = mount(Flat, { part: 'gutters' }, { AssemblyFlatRoofDemo: { fascia: true } })
  t('gutters: the fascia board on the short line', g.texts()[0].includes(', plus a uPVC fascia board.') && g.save().lines.some((l: any) => l.layerId === 'fascia'), g.texts()[0])
  g.toggle('fascia')
  t('gutters: fascia unticked', !g.texts()[0].includes('plus a uPVC') && g.texts()[0].includes('(fascia board not included)'), g.texts()[0])
}

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
