// What is typed on the Roof cutting list screen, and how it becomes the engine's input (lib/roof-cutting-list.ts). Pure, so the builder's job screen and the
// subcontractor portal use the same rules. Everything is in millimetres. A saved list is this form as JSON, so `cleanForm` makes whatever was stored safe.

import type { GableCutInput } from './roof-cutting-list'
import type { HipCutInput } from './roof-cutting-hip'
import { TIMBER_STOCK_MM } from './roof-cutting-list'

export interface RoofCutForm {
  /** the kind of roof has been chosen (a new roof asks first). A list saved before this reads as chosen */
  picked: boolean
  /** which card was chosen (lib/roof-cutting-list-html.ts ROOF_TYPES) */
  roofType: string
  /** two sides to a ridge, or one side (a lean-to) */
  sides: 2 | 1
  /** 'height': the ridge is in and its height is measured. 'pitch': the pitch is known and the span is measured */
  setBy: 'height' | 'pitch'
  lengthMm: number
  /** setBy height: outside of plate to the centre of the ridge. Side 1 at end A and end B (0 = the same as A) */
  run1A: number; run1B: number
  /** side 2: 0 = the same as side 1 */
  run2A: number; run2B: number
  ridgeHeightMm: number
  /** setBy pitch: outside of plate to outside of plate (for one side: plate to the centre of the ridge), at end A and end B (0 = the same) */
  spanA: number; spanB: number
  pitchDeg: number
  rafterW: number; rafterD: number
  centresMm: number
  overhangMm: number
  ridgeThicknessMm: number
  plateWidthMm: number
  /** 0 = worked out */
  seatMm: number
  trimMm: number
  /** the ridge board is already in, so it is not on the list */
  ridgeIn: boolean
  ridgeDepthMm: number
  ceilingJoists: boolean
  joistW: number; joistD: number
  /** a hipped roof: outside of the END plate to the end of the ridge, at end A and end B (0 = the same pitch as the sides) */
  endRunA: number; endRunB: number
  hipW: number; hipD: number
  /** the timber lengths sold, as typed ('2.4 3.0 3.6' or '2400, 3000') */
  stock: string
}

/** the hipped kinds: hipped at both ends, or at end A with a wall or a gable at end B */
export const isHipType = (t: unknown): boolean => t === 'hip' || t === 'hip-wall' || t === 'hip-gable'

export const DEFAULT_FORM: RoofCutForm = {
  picked: false, roofType: 'gable', sides: 2, setBy: 'height', lengthMm: 4000, run1A: 0, run1B: 0, run2A: 0, run2B: 0, ridgeHeightMm: 0, spanA: 0, spanB: 0, pitchDeg: 35,
  rafterW: 47, rafterD: 150, centresMm: 400, overhangMm: 300, ridgeThicknessMm: 38, plateWidthMm: 100, seatMm: 0, trimMm: 50,
  ridgeIn: true, ridgeDepthMm: 200, ceilingJoists: false, joistW: 47, joistD: 100, endRunA: 0, endRunB: 0, hipW: 47, hipD: 200, stock: TIMBER_STOCK_MM.map(n => (n / 1000).toFixed(1)).join(', '),
}

const num = (v: unknown, lo: number, hi: number, d: number): number => { const n = typeof v === 'number' ? v : Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : d }

/** anything read from the database, made a safe form */
export function cleanForm(raw: unknown): RoofCutForm {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const d = DEFAULT_FORM
  const mm = (k: keyof RoofCutForm, hi = 60000) => num(r[k], 0, hi, d[k] as number)
  return {
    picked: r.picked !== false, roofType: isHipType(r.roofType) ? (r.roofType as string) : r.roofType === 'lean-to' || r.sides === 1 ? 'lean-to' : 'gable',
    sides: r.sides === 1 && !isHipType(r.roofType) ? 1 : 2, setBy: r.setBy === 'pitch' ? 'pitch' : 'height',
    lengthMm: mm('lengthMm'), run1A: mm('run1A'), run1B: mm('run1B'), run2A: mm('run2A'), run2B: mm('run2B'), ridgeHeightMm: mm('ridgeHeightMm'),
    spanA: mm('spanA'), spanB: mm('spanB'), pitchDeg: num(r.pitchDeg, 0, 80, d.pitchDeg),
    rafterW: mm('rafterW', 400), rafterD: mm('rafterD', 600), centresMm: mm('centresMm', 3000), overhangMm: mm('overhangMm', 3000),
    ridgeThicknessMm: mm('ridgeThicknessMm', 400), plateWidthMm: mm('plateWidthMm', 400), seatMm: mm('seatMm', 400), trimMm: mm('trimMm', 1000),
    ridgeIn: r.ridgeIn !== false, ridgeDepthMm: mm('ridgeDepthMm', 600), ceilingJoists: r.ceilingJoists === true, joistW: mm('joistW', 400), joistD: mm('joistD', 600),
    endRunA: mm('endRunA'), endRunB: mm('endRunB'), hipW: mm('hipW', 400), hipD: mm('hipD', 600),
    stock: typeof r.stock === 'string' ? r.stock.slice(0, 200) : d.stock,
  }
}

/** the stock lengths typed, in mm: a number under 100 is metres */
export function stockFrom(text: string): number[] {
  const list = (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).map(n => (n > 0 && n < 100 ? n * 1000 : n)).filter(n => n >= 600 && n <= 15000).map(Math.round)
  const uniq = Array.from(new Set(list)).sort((a, b) => a - b)
  return uniq.length ? uniq : TIMBER_STOCK_MM.slice()
}

/** what is still missing before a list can be made, in plain words; empty = ready */
export function formMissing(f: RoofCutForm): string[] {
  const out: string[] = []
  if (!(f.lengthMm > 0)) out.push(isHipType(f.roofType) ? 'the length of the roof' : 'the length along the ridge')
  if (isHipType(f.roofType) && !(f.hipW > 0 && f.hipD > 0)) out.push('the hip rafter size')
  if (f.setBy === 'height') {
    if (!(f.run1A > 0)) out.push('the distance from the outside of the wall plate to the centre of the ridge')
    if (!(f.ridgeHeightMm > 0)) out.push('the height of the ridge above the wall plate')
  } else {
    if (!(f.spanA > 0)) out.push(f.sides === 2 ? 'the span, outside of plate to outside of plate' : 'the distance from the outside of the wall plate to the centre of the ridge')
    if (!(f.pitchDeg > 0)) out.push('the pitch')
  }
  return out
}

export function toEngineInput(f: RoofCutForm): GableCutInput {
  const two = f.sides === 2
  const byPitch = f.setBy === 'pitch'
  const half = (s: number) => (two ? s / 2 : s)
  return {
    lengthMm: f.lengthMm,
    run1AMm: byPitch ? half(f.spanA) : f.run1A,
    run1BMm: byPitch ? (f.spanB > 0 ? half(f.spanB) : undefined) : (f.run1B > 0 ? f.run1B : undefined),
    run2AMm: !two ? 0 : byPitch ? undefined : (f.run2A > 0 ? f.run2A : undefined),
    run2BMm: !two || byPitch ? undefined : (f.run2B > 0 ? f.run2B : undefined),
    ridgeHeightMm: byPitch ? undefined : f.ridgeHeightMm,
    pitchDeg: byPitch ? f.pitchDeg : undefined,
    rafter: { widthMm: f.rafterW, depthMm: f.rafterD },
    centresMm: f.centresMm, overhangMm: f.overhangMm, ridgeThicknessMm: f.ridgeThicknessMm, plateWidthMm: f.plateWidthMm,
    seatMm: f.seatMm > 0 ? f.seatMm : undefined, trimMm: f.trimMm,
    ridge: f.ridgeIn ? null : { widthMm: f.ridgeThicknessMm, depthMm: f.ridgeDepthMm },
    ceilingJoist: f.ceilingJoists ? { widthMm: f.joistW, depthMm: f.joistD } : null,
    stockMm: stockFrom(f.stock),
  }
}

/**
 * A starting form from the quote's saved Roof Structure calculator (its gable or mono-pitch values), so the timber sizes, centres and overhang are not retyped.
 * The MEASURED sizes (runs, ridge height) are left empty on purpose: they come from site. Returns null when the quote has no such calculator.
 */
export function formFromCalcState(calcState: unknown): RoofCutForm | null {
  const s = (calcState && typeof calcState === 'object' ? calcState : {}) as Record<string, Record<string, unknown> | undefined>
  const g = s.AssemblyGableRoofDemo, m = s.AssemblyMonoPitchRoofDemo
  const src = g && typeof g === 'object' ? g : m && typeof m === 'object' ? m : null
  if (!src) return null
  const d = DEFAULT_FORM
  return {
    ...d, sides: src === g ? 2 : 1, roofType: src === g ? 'gable' : 'lean-to',
    lengthMm: num(src.lengthMm, 1, 60000, d.lengthMm), pitchDeg: num(src.pitchDeg, 1, 80, d.pitchDeg),
    rafterD: num(src.rafterDepthMm, 50, 600, d.rafterD), centresMm: num(src.rafterCentresMm, 100, 3000, d.centresMm),
    overhangMm: num(src.eavesOverhangMm, 0, 3000, d.overhangMm), joistD: num(src.ceilingJoistDepthMm, 50, 600, d.joistD),
  }
}

/** the hipped roof's input: the sides are the same (ridge midway, plates parallel), so only side 1's distance at end A is used */
export function toHipInput(f: RoofCutForm): HipCutInput {
  const byPitch = f.setBy === 'pitch'
  return {
    lengthMm: f.lengthMm, runMm: byPitch ? f.spanA / 2 : f.run1A,
    ridgeHeightMm: byPitch ? undefined : f.ridgeHeightMm, pitchDeg: byPitch ? f.pitchDeg : undefined,
    hipB: f.roofType === 'hip', endRunAMm: f.endRunA > 0 ? f.endRunA : undefined, endRunBMm: f.roofType === 'hip' && f.endRunB > 0 ? f.endRunB : undefined,
    rafter: { widthMm: f.rafterW, depthMm: f.rafterD }, hip: { widthMm: f.hipW, depthMm: f.hipD },
    centresMm: f.centresMm, overhangMm: f.overhangMm, ridgeThicknessMm: f.ridgeThicknessMm, plateWidthMm: f.plateWidthMm,
    seatMm: f.seatMm > 0 ? f.seatMm : undefined, trimMm: f.trimMm,
    ridge: f.ridgeIn ? null : { widthMm: f.ridgeThicknessMm, depthMm: f.ridgeDepthMm },
    ceilingJoist: f.ceilingJoists ? { widthMm: f.joistW, depthMm: f.joistD } : null,
    stockMm: stockFrom(f.stock),
  }
}
