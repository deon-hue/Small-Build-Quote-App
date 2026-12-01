// The symbol library of Take-off: kitchen units, appliances, bathroom fittings and furniture placed on a plan at standard sizes, to show what goes where. Each is DRAWING ONLY unless it is
// ticked to be priced (kitchen units and appliances then count in the Kitchen Installation calculator, bathroom fittings in the Plumbing Installation calculator; furniture is never priced).
// Pure, so it can be tested. Sizes are in mm; the shapes are in units of 10mm with the middle at 0,0 and the BACK (the side that goes against a wall) at the top (-y), as the plumbing symbols are.
// `heightMm` and `fromFloorMm` are not used on the plan: they are what a wall view will need.

import type { SymShape, SymRole, PlumbSymbol } from './plumb-symbols'
import type { UnitKey, ApplianceKey } from './kitchen-fit-units'
import type { PlanKitchen } from './kitchen-runs'
import type { PlumbPoint } from './plumb-points'
import { isStair, stairShapes, type StairOpts } from './stair-symbols'

export type SymbolCategory = 'kitchen' | 'appliance' | 'bathroom' | 'living' | 'bedroom' | 'office' | 'stairs'
export const SYMBOL_CATEGORIES: { id: SymbolCategory; label: string }[] = [
  { id: 'kitchen', label: 'Kitchen units' }, { id: 'appliance', label: 'Appliances and utility' }, { id: 'bathroom', label: 'Bathroom' },
  { id: 'living', label: 'Living and dining' }, { id: 'bedroom', label: 'Bedroom' }, { id: 'office', label: 'Study' }, { id: 'stairs', label: 'Stairs' },
]

export interface SymbolSize { w: number; d: number; name?: string }
export type SymbolPrice =
  | { to: 'kitchen'; unit?: UnitKey; appliance?: ApplianceKey; cutout?: boolean; sink?: boolean; worktop?: boolean }
  | { to: 'plumbing'; fitting: string }

export interface LayoutSymbolType {
  id: string
  label: string
  category: SymbolCategory
  sizes: SymbolSize[]
  /** which of the sizes it starts at */
  start?: number
  heightMm: number
  fromFloorMm?: number
  /** fixed above the floor (wall units, a hood): drawn dashed so what is under it shows */
  overhead?: boolean
  /** has a left and a right hand */
  mirror?: boolean
  price?: SymbolPrice
}

const S = (w: number, d: number, name?: string): SymbolSize => ({ w, d, ...(name ? { name } : {}) })
const widths = (d: number, ...ws: number[]) => ws.map(w => S(w, d))
const unit = (u: UnitKey, extra: { appliance?: ApplianceKey; cutout?: boolean; sink?: boolean; worktop?: boolean } = {}): SymbolPrice => ({ to: 'kitchen', unit: u, ...extra })
const appliance = (a: ApplianceKey): SymbolPrice => ({ to: 'kitchen', appliance: a })
const plumbing = (fitting: string): SymbolPrice => ({ to: 'plumbing', fitting })

export const LAYOUT_SYMBOLS: LayoutSymbolType[] = [
  // ── kitchen units ──
  { id: 'k-base', label: 'Base unit', category: 'kitchen', sizes: widths(600, 300, 400, 500, 600, 800, 900, 1000), start: 3, heightMm: 900, price: unit('base', { worktop: true }) },
  { id: 'k-drawers', label: 'Drawer unit', category: 'kitchen', sizes: widths(600, 400, 500, 600, 800, 900), start: 2, heightMm: 900, price: unit('base', { worktop: true }) },
  { id: 'k-sink', label: 'Sink unit', category: 'kitchen', sizes: widths(600, 600, 800, 1000, 1200), start: 1, heightMm: 900, mirror: true, price: unit('base', { worktop: true, cutout: true, sink: true }) },
  { id: 'k-hob', label: 'Hob unit', category: 'kitchen', sizes: widths(600, 600, 800, 900), heightMm: 900, price: unit('base', { worktop: true, cutout: true, appliance: 'hob' }) },
  { id: 'k-corner', label: 'Corner base unit', category: 'kitchen', sizes: [S(900, 900), S(1000, 1000)], heightMm: 900, mirror: true, price: unit('cornerBase', { worktop: true }) },
  { id: 'k-wall', label: 'Wall unit', category: 'kitchen', sizes: widths(350, 300, 400, 500, 600, 800, 1000), start: 3, heightMm: 720, fromFloorMm: 1450, overhead: true, price: unit('wall') },
  { id: 'k-wall-corner', label: 'Corner wall unit', category: 'kitchen', sizes: [S(600, 600), S(650, 650)], heightMm: 720, fromFloorMm: 1450, overhead: true, mirror: true, price: unit('cornerWall') },
  { id: 'k-tall', label: 'Tall unit (larder)', category: 'kitchen', sizes: widths(600, 300, 500, 600), start: 2, heightMm: 2150, price: unit('tall') },
  { id: 'k-oven', label: 'Oven housing', category: 'kitchen', sizes: widths(600, 600), heightMm: 2150, price: unit('tall', { appliance: 'oven' }) },
  { id: 'k-island', label: 'Island', category: 'kitchen', sizes: [S(1200, 900), S(1500, 900), S(1800, 900), S(2400, 1000), S(3000, 1200)], start: 2, heightMm: 900 },
  // ── appliances and utility ──
  { id: 'a-fridge', label: 'Fridge freezer', category: 'appliance', sizes: [S(600, 650), S(700, 700)], heightMm: 1850, price: appliance('fridge') },
  { id: 'a-fridge-us', label: 'American fridge', category: 'appliance', sizes: [S(900, 700), S(920, 750)], heightMm: 1800, price: appliance('fridge') },
  { id: 'a-dishwasher', label: 'Dishwasher', category: 'appliance', sizes: [S(450, 600, 'Slim'), S(600, 600)], start: 1, heightMm: 850, price: appliance('dishwasher') },
  { id: 'a-washer', label: 'Washing machine', category: 'appliance', sizes: [S(600, 600)], heightMm: 850, price: appliance('washer') },
  { id: 'a-dryer', label: 'Tumble dryer', category: 'appliance', sizes: [S(600, 600)], heightMm: 850, price: appliance('other') },
  { id: 'a-range', label: 'Range cooker', category: 'appliance', sizes: [S(900, 600), S(1000, 600), S(1100, 600)], heightMm: 900, price: appliance('other') },
  { id: 'a-hood', label: 'Extractor hood', category: 'appliance', sizes: [S(600, 500), S(900, 500)], heightMm: 400, fromFloorMm: 1550, overhead: true, price: appliance('hood') },
  { id: 'u-sink', label: 'Utility sink', category: 'appliance', sizes: [S(500, 450), S(600, 500)], start: 1, heightMm: 900, price: plumbing('utility-sink') },
  // ── bathroom ──
  { id: 'b-bath', label: 'Bath', category: 'bathroom', sizes: [S(1500, 700), S(1600, 700), S(1700, 700), S(1700, 750), S(1800, 800)], start: 2, heightMm: 550, mirror: true, price: plumbing('bath') },
  { id: 'b-bath-free', label: 'Freestanding bath', category: 'bathroom', sizes: [S(1700, 750), S(1800, 850)], heightMm: 600, price: plumbing('bath') },
  { id: 'b-shower', label: 'Shower tray', category: 'bathroom', sizes: [S(760, 760), S(800, 800), S(900, 760), S(900, 900), S(1000, 800), S(1200, 800), S(1200, 900), S(1400, 900)], start: 3, heightMm: 2100, price: plumbing('shower-tray') },
  { id: 'b-quadrant', label: 'Quadrant shower', category: 'bathroom', sizes: [S(800, 800), S(900, 900), S(1000, 800)], start: 1, heightMm: 2100, mirror: true, price: plumbing('shower-tray') },
  { id: 'b-valve', label: 'Shower valve', category: 'bathroom', sizes: [S(200, 100)], heightMm: 200, fromFloorMm: 1100, price: plumbing('shower-valve') },
  { id: 'b-wc', label: 'Toilet', category: 'bathroom', sizes: [S(360, 530, 'Wall hung'), S(360, 650, 'Close coupled'), S(400, 700, 'Large')], start: 1, heightMm: 800, price: plumbing('wc') },
  { id: 'b-basin', label: 'Basin', category: 'bathroom', sizes: [S(450, 350, 'Cloakroom'), S(550, 450), S(600, 450)], start: 1, heightMm: 200, fromFloorMm: 650, price: plumbing('basin') },
  { id: 'b-vanity', label: 'Vanity unit', category: 'bathroom', sizes: [S(500, 400), S(600, 450), S(800, 450), S(1200, 460, 'Double')], start: 1, heightMm: 850, price: plumbing('basin') },
  { id: 'b-bidet', label: 'Bidet', category: 'bathroom', sizes: [S(360, 560)], heightMm: 400, price: plumbing('bidet') },
  { id: 'b-towel', label: 'Towel rail', category: 'bathroom', sizes: [S(500, 100), S(600, 100)], heightMm: 1200, fromFloorMm: 300, price: plumbing('towel-rail') },
  // ── living and dining ──
  { id: 'f-sofa2', label: '2-seat sofa', category: 'living', sizes: [S(1600, 900), S(1800, 950)], heightMm: 850 },
  { id: 'f-sofa3', label: '3-seat sofa', category: 'living', sizes: [S(2100, 900), S(2400, 950)], heightMm: 850 },
  { id: 'f-corner-sofa', label: 'Corner sofa', category: 'living', sizes: [S(2300, 1700), S(2600, 2100), S(2900, 2300)], start: 1, heightMm: 850, mirror: true },
  { id: 'f-armchair', label: 'Armchair', category: 'living', sizes: [S(850, 850), S(950, 950)], heightMm: 900 },
  { id: 'f-coffee', label: 'Coffee table', category: 'living', sizes: [S(900, 500), S(1100, 600), S(900, 900, 'Square')], start: 1, heightMm: 450 },
  { id: 'f-tv', label: 'TV unit', category: 'living', sizes: [S(1200, 450), S(1500, 450), S(1800, 450)], start: 1, heightMm: 500 },
  { id: 'f-bookcase', label: 'Bookcase', category: 'living', sizes: [S(800, 300), S(1200, 300)], heightMm: 1800 },
  { id: 'f-dining', label: 'Dining table and chairs', category: 'living', sizes: [S(1200, 800, '4 seats'), S(1800, 900, '6 seats'), S(2200, 1000, '8 seats')], heightMm: 750 },
  { id: 'f-round', label: 'Round table and chairs', category: 'living', sizes: [S(900, 900, '2 to 4'), S(1100, 1100, '4'), S(1200, 1200, '4 to 6')], start: 1, heightMm: 750 },
  { id: 'f-chair', label: 'Chair', category: 'living', sizes: [S(450, 500)], heightMm: 900 },
  // ── bedroom ──
  { id: 'f-bed', label: 'Bed', category: 'bedroom', sizes: [S(900, 1900, 'Single'), S(1200, 1900, 'Small double'), S(1350, 1900, 'Double'), S(1500, 2000, 'King'), S(1800, 2000, 'Super king')], start: 2, heightMm: 600 },
  { id: 'f-bedside', label: 'Bedside table', category: 'bedroom', sizes: [S(450, 450)], heightMm: 550 },
  { id: 'f-wardrobe', label: 'Wardrobe', category: 'bedroom', sizes: widths(600, 600, 1000, 1500, 2000, 2500), start: 2, heightMm: 2200 },
  { id: 'f-chest', label: 'Chest of drawers', category: 'bedroom', sizes: [S(800, 450), S(1200, 450)], heightMm: 800 },
  // ── stairs (drawn by lib/stair-symbols.ts; heightMm is the usual floor to floor) ──
  { id: 'st-straight', label: 'Straight stairs', category: 'stairs', sizes: [S(2700, 860), S(2800, 900), S(3000, 1000), S(3400, 1000)], heightMm: 2600, mirror: true },
  { id: 'st-quarter', label: 'Quarter turn, landing', category: 'stairs', sizes: [S(2000, 1800), S(2200, 2000), S(2400, 2100)], start: 1, heightMm: 2600, mirror: true },
  { id: 'st-quarter-winder', label: 'Quarter turn, winders', category: 'stairs', sizes: [S(1900, 1700), S(2000, 1800), S(2300, 1900)], start: 1, heightMm: 2600, mirror: true },
  { id: 'st-half', label: 'Half turn, landing', category: 'stairs', sizes: [S(2200, 1820), S(2400, 2000), S(2600, 2100)], heightMm: 2600, mirror: true },
  { id: 'st-half-winder', label: 'Half turn, winders', category: 'stairs', sizes: [S(1600, 1820), S(1800, 1900), S(2000, 2000)], heightMm: 2600, mirror: true },
  { id: 'st-spiral', label: 'Spiral stairs', category: 'stairs', sizes: [S(1400, 1400), S(1600, 1600), S(1800, 1800), S(2000, 2000)], start: 1, heightMm: 2600, mirror: true },
  // ── study ──
  { id: 'f-desk', label: 'Desk', category: 'office', sizes: [S(1200, 600), S(1400, 700), S(1600, 800)], heightMm: 750 },
  { id: 'f-office-chair', label: 'Desk chair', category: 'office', sizes: [S(600, 600)], heightMm: 1000 },
]
export const LAYOUT_SYMBOL_BY_ID: Record<string, LayoutSymbolType> = Object.fromEntries(LAYOUT_SYMBOLS.map(s => [s.id, s]))
export const startSize = (t: LayoutSymbolType): SymbolSize => t.sizes[t.start ?? 0]
export const sizeLabel = (s: SymbolSize) => (s.name ? s.name + ' · ' : '') + s.w + ' × ' + s.d

export const MIN_SIZE_MM = 100, MAX_SIZE_MM = 6000
export const clampSize = (n: number) => Math.min(MAX_SIZE_MM, Math.max(MIN_SIZE_MM, Math.round(n)))

/** One symbol on the plan */
export interface PlanSymbol {
  id: string
  typeId: string
  /** its middle, plan pixels */
  x: number
  y: number
  widthMm: number
  depthMm: number
  /** degrees clockwise; 0 = its back is to the top of the plan */
  rot: number
  mirrored?: boolean
  /** a staircase's own settings: steps, floor to floor, flight width, handrail (lib/stair-symbols.ts) */
  stair?: Partial<StairOpts>
  /** counted in a calculator; off = a drawing only */
  priced?: boolean
  /** the room it stands in (kept in step with the rooms on the plan) */
  room?: string
  sheetId?: string
  levelId?: string
}

// ── what each looks like ──────────────────────────────────────────────────────────────────────────────────
const rect = (x: number, y: number, w: number, h: number, role: SymRole = 'body', r?: number): SymShape => ({ k: 'rect', x, y, w, h, role, ...(r != null ? { r } : {}) })
const circle = (cx: number, cy: number, r: number, role: SymRole): SymShape => ({ k: 'circle', cx, cy, r, role })
const ellipse = (cx: number, cy: number, rx: number, ry: number, role: SymRole): SymShape => ({ k: 'ellipse', cx, cy, rx, ry, role })
const path = (d: string, role: SymRole): SymShape => ({ k: 'path', d, role })
const n = (v: number) => +v.toFixed(2)

/** The shapes of a symbol at a size, in units of 10mm */
export function layoutShapes(typeId: string, widthMm: number, depthMm: number, stair?: Partial<StairOpts>): PlumbSymbol {
  if (isStair(typeId)) return stairShapes(typeId, widthMm, depthMm, stair)
  const w = widthMm / 10, h = depthMm / 10
  const x = -w / 2, y = -h / 2, m = Math.min(w, h)
  const out = (shapes: SymShape[], bw = w, bh = h): PlumbSymbol => ({ w: bw, h: bh, shapes })
  const box = (r = 2) => rect(x, y, w, h, 'body', r)
  /** the worktop's front edge and a handle */
  const front = () => [path(`M${n(x)} ${n(y + h - 4)}H${n(x + w)}`, 'faint'), path(`M${n(-Math.min(10, w / 5))} ${n(y + h - 2)}H${n(Math.min(10, w / 5))}`, 'line')]
  const cross = () => path(`M${n(x)} ${n(y)}L${n(x + w)} ${n(y + h)}M${n(x + w)} ${n(y)}L${n(x)} ${n(y + h)}`, 'faint')
  const sofa = (arm: number, back: number, seats: number) => {
    const sh: SymShape[] = [rect(x, y, w, h, 'body', 8), rect(x, y, w, back, 'inner', 6), rect(x, y + back, arm, h - back, 'inner', 5), rect(x + w - arm, y + back, arm, h - back, 'inner', 5)]
    for (let i = 1; i < seats; i++) { const sx = x + arm + ((w - 2 * arm) * i) / seats; sh.push(path(`M${n(sx)} ${n(y + back)}V${n(y + h)}`, 'line')) }
    return sh
  }
  const chair = (cx: number, cy: number, backAt: 'top' | 'bottom' | 'left' | 'right'): SymShape[] => {
    const s = 42
    const seat = rect(cx - s / 2, cy - s / 2, s, s, 'inner', 8)
    const back = backAt === 'top' ? rect(cx - s / 2, cy - s / 2 - 4, s, 6, 'body', 2) : backAt === 'bottom' ? rect(cx - s / 2, cy + s / 2 - 2, s, 6, 'body', 2)
      : backAt === 'left' ? rect(cx - s / 2 - 4, cy - s / 2, 6, s, 'body', 2) : rect(cx + s / 2 - 2, cy - s / 2, 6, s, 'body', 2)
    return [seat, back]
  }

  switch (typeId) {
    case 'k-base': return out([box(), ...front()])
    case 'k-drawers': return out([box(), ...front(), path(`M${n(x + 4)} ${n(y + h * 0.3)}H${n(x + w - 4)}M${n(x + 4)} ${n(y + h * 0.58)}H${n(x + w - 4)}`, 'line')])
    case 'k-sink': {
      const bowls = w >= 90 ? 2 : 1, bw = Math.min(36, (w - 12) / (bowls + (w >= 90 ? 0.6 : 0)) - 3)
      const sh: SymShape[] = [box(), ...front()]
      for (let i = 0; i < bowls; i++) { const bx = x + 6 + i * (bw + 4); sh.push(rect(bx, y + 10, bw, h - 22, 'inner', 7), circle(bx + bw / 2, y + 10 + (h - 22) / 2, 2, 'water')) }
      if (w >= 80) { const dx = x + 6 + bowls * (bw + 4) + 2; const dw = x + w - 5 - dx; if (dw > 8) sh.push(path([0, 1, 2, 3, 4].map(i => `M${n(dx)} ${n(y + 13 + i * ((h - 28) / 4))}H${n(dx + dw)}`).join(''), 'faint')) }
      sh.push(circle(x + 6 + bw + 2, y + 6, 2.6, 'waterDot'))
      return out(sh)
    }
    case 'k-hob': {
      const sh: SymShape[] = [box(), ...front(), rect(x + 4, y + 4, w - 8, h - 14, 'inner', 3)]
      const cols = w >= 80 ? [-0.3, 0, 0.3] : [-0.22, 0.22]
      for (const c of cols) for (const r of [-0.18, 0.12]) sh.push(circle(c * w, r * h, Math.min(8, w / (cols.length * 3.2)), 'line'))
      return out(sh)
    }
    case 'k-corner': case 'k-wall-corner': {
      const leg = Math.min(typeId === 'k-corner' ? 60 : 35, w, h)
      const d = `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + leg)}H${n(x + leg)}V${n(y + h)}H${n(x)}Z`
      return out([path(d, 'body'), path(`M${n(x)} ${n(y)}L${n(x + leg)} ${n(y + leg)}`, 'faint')])
    }
    case 'k-wall': return out([box(), path(`M${n(x)} ${n(y + h)}L${n(x + w)} ${n(y)}`, 'faint')])
    case 'k-tall': return out([box(), cross()])
    case 'k-oven': return out([box(), cross(), circle(0, 0, m * 0.28, 'inner'), circle(0, 0, m * 0.14, 'line')])
    case 'k-island': return out([box(4), rect(x + 5, y + 5, w - 10, h - 10, 'inner', 3)])
    case 'a-fridge': return out([box(4), path(`M${n(x)} ${n(y + h - 8)}H${n(x + w)}M${n(x + w - 8)} ${n(y + h - 20)}V${n(y + h - 11)}`, 'line'), circle(0, -4, m * 0.18, 'inner'), path('M-6 -4H6M0 -10V2M-4 -8L4 0M4 -8L-4 0', 'line')])
    case 'a-fridge-us': return out([box(4), path(`M0 ${n(y)}V${n(y + h)}M${n(x)} ${n(y + h - 8)}H${n(x + w)}M-5 ${n(y + h - 26)}V${n(y + h - 12)}M5 ${n(y + h - 26)}V${n(y + h - 12)}`, 'line')])
    case 'a-washer': return out([box(4), circle(0, h * 0.06, m * 0.32, 'inner'), circle(0, h * 0.06, m * 0.2, 'line'), circle(x + 8, y + 7, 2, 'line'), circle(x + 16, y + 7, 2, 'line')])
    case 'a-dryer': return out([box(4), circle(0, h * 0.06, m * 0.32, 'inner'), path(`M${n(-m * 0.18)} ${n(h * 0.06)}q${n(m * 0.09)} -8 ${n(m * 0.18)} 0t${n(m * 0.18)} 0`, 'line'), circle(x + 8, y + 7, 2, 'line')])
    case 'a-dishwasher': return out([box(4), path(`M${n(x)} ${n(y + 10)}H${n(x + w)}` + [0.2, 0.4, 0.6, 0.8].map(f => `M${n(x + w * f)} ${n(y + 18)}V${n(y + h - 6)}`).join(''), 'line')])
    case 'a-range': {
      const sh: SymShape[] = [box(3), path(`M${n(x)} ${n(y + h - 8)}H${n(x + w)}`, 'line')]
      for (const c of [-0.32, -0.11, 0.11, 0.32]) for (const r of [-0.22, 0.1]) sh.push(circle(c * w, r * h, Math.min(8, w / 13), 'inner'))
      return out(sh)
    }
    case 'a-hood': return out([box(3), rect(x + w * 0.3, y, w * 0.4, h * 0.45, 'inner', 2), path(`M${n(x + 4)} ${n(y + h - 4)}L${n(x + w * 0.3)} ${n(y + h * 0.45)}M${n(x + w - 4)} ${n(y + h - 4)}L${n(x + w * 0.7)} ${n(y + h * 0.45)}`, 'faint')])
    case 'u-sink': return out([box(4), rect(x + 5, y + 9, w - 10, h - 14, 'inner', 6), circle(0, y + 5, 2.6, 'waterDot'), circle(0, y + 9 + (h - 14) / 2, 2, 'water')])
    case 'b-bath': return out([box(6), rect(x + 6, y + 6, w - 12, h - 12, 'inner', m * 0.36), circle(x + 15, -8, 2.6, 'waterDot'), circle(x + 15, 8, 2.6, 'waterDot'), circle(x + 29, 0, 3.2, 'water')])
    case 'b-bath-free': return out([rect(x, y, w, h, 'body', m / 2), rect(x + 6, y + 6, w - 12, h - 12, 'inner', (m - 12) / 2), circle(x + w * 0.22, 0, 3.2, 'water'), circle(0, y + 3, 2.6, 'waterDot')])
    case 'b-shower': return out([box(3), rect(x + 6, y + 6, w - 12, h - 12, 'inner', 2), path(`M${n(x + 6)} ${n(y + 6)}L${n(x + w - 6)} ${n(y + h - 6)}M${n(x + w - 6)} ${n(y + 6)}L${n(x + 6)} ${n(y + h - 6)}`, 'faint'), circle(0, 0, 5, 'water'), circle(0, 0, 1.5, 'waterDot')])
    case 'b-quadrant': {
      const d = `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + h * 0.35)}C${n(x + w)} ${n(y + h * 0.75)} ${n(x + w * 0.75)} ${n(y + h)} ${n(x + w * 0.35)} ${n(y + h)}H${n(x)}Z`
      return out([path(d, 'body'), path(`M${n(x + 6)} ${n(y + 6)}L${n(x + w * 0.7)} ${n(y + h * 0.7)}`, 'faint'), circle(x + w * 0.3, y + h * 0.3, 5, 'water'), circle(x + w * 0.3, y + h * 0.3, 1.5, 'waterDot')])
    }
    case 'b-valve': return out([circle(0, 0, m / 2, 'body'), circle(0, 0, m * 0.28, 'inner'), circle(0, 0, 1.8, 'waterDot')])
    case 'b-wc': {
      const c = Math.min(14, h * 0.22), half = w * 0.4, top = y + c + 1, end = y + h
      const pan = (inset: number, role: SymRole) => path(`M${n(-half + inset)} ${n(top + inset)}H${n(half - inset)}V${n(top + (end - top) * 0.55)}C${n(half - inset)} ${n(end - inset - 5)} ${n(half * 0.55)} ${n(end - inset)} 0 ${n(end - inset)}C${n(-half * 0.55)} ${n(end - inset)} ${n(-half + inset)} ${n(end - inset - 5)} ${n(-half + inset)} ${n(top + (end - top) * 0.55)}Z`, role)
      return out([rect(x, y, w, c, 'body', 3), pan(0, 'body'), pan(5, 'inner')])
    }
    case 'b-basin': return out([box(7), ellipse(0, h * 0.07, w * 0.35, h * 0.31, 'inner'), circle(0, y + 6, 2.6, 'waterDot'), circle(0, h * 0.07, 2.2, 'water')])
    case 'b-vanity': {
      const sh: SymShape[] = [box(2)]
      const two = w >= 100
      for (const cx of two ? [-w / 4, w / 4] : [0]) sh.push(ellipse(cx, h * 0.06, Math.min(w * (two ? 0.17 : 0.34), 28), h * 0.3, 'inner'), circle(cx, y + 6, 2.6, 'waterDot'), circle(cx, h * 0.06, 2.2, 'water'))
      return out(sh)
    }
    case 'b-bidet': return out([path(`M${n(x)} ${n(y)}H${n(-x)}V0C${n(-x)} ${n(h * 0.3)} ${n(w * 0.25)} ${n(h / 2)} 0 ${n(h / 2)}C${n(-w * 0.25)} ${n(h / 2)} ${n(x)} ${n(h * 0.3)} ${n(x)} 0Z`, 'body'), ellipse(0, 0, w * 0.3, h * 0.3, 'inner'), circle(0, y + 5, 2.4, 'waterDot')])
    case 'b-towel': return out([rect(x, y, w, h, 'heat', 2), ...[-0.38, -0.19, 0, 0.19, 0.38].map(f => circle(f * w, 0, 1.6, 'heatDot'))])
    case 'f-sofa2': return out(sofa(18, 22, 2))
    case 'f-sofa3': return out(sofa(18, 22, 3))
    case 'f-armchair': return out(sofa(16, 20, 1))
    case 'f-corner-sofa': {
      const seat = Math.min(95, h * 0.55, w * 0.45), back = 22
      const d = `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + seat)}H${n(x + seat)}V${n(y + h)}H${n(x)}Z`
      const sh: SymShape[] = [path(d, 'body'), rect(x, y, w, back, 'inner', 5), rect(x, y + back, back, h - back, 'inner', 5)]
      for (let i = 1; i <= 2; i++) { const sx = x + seat + ((w - seat) * i) / 3; sh.push(path(`M${n(sx)} ${n(y + back)}V${n(y + seat)}`, 'line')) }
      sh.push(path(`M${n(x + seat)} ${n(y + back)}V${n(y + seat)}M${n(x + back)} ${n(y + seat)}H${n(x + seat)}`, 'line'))
      return out(sh)
    }
    case 'f-coffee': return out([box(5), rect(x + 5, y + 5, w - 10, h - 10, 'inner', 3)])
    case 'f-tv': return out([box(2), rect(-w * 0.35, y + 4, w * 0.7, 5, 'inner', 1), path(`M${n(-w / 6)} ${n(y + h * 0.4)}V${n(y + h - 2)}M${n(w / 6)} ${n(y + h * 0.4)}V${n(y + h - 2)}`, 'faint')])
    case 'f-bookcase': return out([box(1), path([0.25, 0.5, 0.75].map(f => `M${n(x + w * f)} ${n(y)}V${n(y + h)}`).join(''), 'line')])
    case 'f-dining': {
      const side = w >= 200 ? 3 : 2   // chairs along each long side: 4, 6 or 8 seats with the ends
      const ends = w >= 170 ? 1 : 0
      const sh: SymShape[] = []
      for (let i = 0; i < side; i++) { const cx = x + (w * (i + 0.5)) / side; sh.push(...chair(cx, y - 14, 'top'), ...chair(cx, y + h + 14, 'bottom')) }
      if (ends) sh.push(...chair(x - 14, 0, 'left'), ...chair(x + w + 14, 0, 'right'))
      sh.push(box(4))
      return out(sh, w + (ends ? 80 : 0), h + 80)
    }
    case 'f-round': {
      const r = m / 2
      const sh: SymShape[] = [...chair(0, -r - 12, 'top'), ...chair(0, r + 12, 'bottom'), ...chair(-r - 12, 0, 'left'), ...chair(r + 12, 0, 'right'), circle(0, 0, r, 'body'), circle(0, 0, r * 0.82, 'inner')]
      return out(sh, w + 80, h + 80)
    }
    case 'f-chair': return out([rect(x, y + 6, w, h - 6, 'inner', 8), rect(x, y, w, 8, 'body', 3)])
    case 'f-office-chair': return out([circle(0, 0, m * 0.42, 'inner'), rect(-w * 0.34, y, w * 0.68, 10, 'body', 5), path(`M${n(-w * 0.42)} -6V10M${n(w * 0.42)} -6V10`, 'line')])
    case 'f-bed': {
      const two = w >= 115, pw = two ? w / 2 - 10 : w - 16
      return out([box(4), rect(x, y, w, 8, 'inner', 2), ...(two ? [rect(x + 6, y + 13, pw, 30, 'inner', 7), rect(x + w - 6 - pw, y + 13, pw, 30, 'inner', 7)] : [rect(x + 8, y + 13, pw, 30, 'inner', 7)]), path(`M${n(x)} ${n(y + 55)}H${n(x + w)}M${n(x)} ${n(y + 55)}L${n(x + w * 0.35)} ${n(y + 78)}`, 'line')])
    }
    case 'f-bedside': return out([box(3), circle(0, 0, m * 0.28, 'inner')])
    case 'f-wardrobe': {
      const doors = Math.max(1, Math.round(w / 55))
      return out([box(1), path(`M${n(x + 4)} 0H${n(x + w - 4)}`, 'line'), path(Array.from({ length: doors - 1 }, (_, i) => `M${n(x + (w * (i + 1)) / doors)} ${n(y)}V${n(y + h)}`).join('') || 'M0 0', 'faint')])
    }
    case 'f-chest': return out([box(2), path(`M${n(x + 4)} ${n(y + h - 6)}H${n(x + w - 4)}M0 ${n(y)}V${n(y + h)}`, 'faint')])
    case 'f-desk': return out([box(3), rect(-w * 0.18, y + 8, w * 0.36, 4, 'inner', 1), rect(-w * 0.16, y + h * 0.42, w * 0.32, h * 0.22, 'inner', 2)])
    default: return out([box()])
  }
}

// ── snapping ──────────────────────────────────────────────────────────────────────────────────────────────
type Pt = { x: number; y: number }
export interface Placement { x: number; y: number; rot: number }
const norm = (deg: number) => ((deg % 360) + 360) % 360
const turnBetween = (a: number, b: number) => Math.min(norm(a - b), norm(b - a))
const axes = (rot: number) => { const r = (rot * Math.PI) / 180; return { u: { x: Math.cos(r), y: Math.sin(r) }, back: { x: Math.sin(r), y: -Math.cos(r) } } }

/**
 * Where a symbol goes when it is put near a wall or beside another: its back flat against the nearest wall face within reach (turned to face away from it), then slid along so a side meets a wall running the
 * other way or the side of a neighbour on the same wall. With nothing in reach it stays where it was put, turned as it was. \`faces\` are wall faces in plan pixels; \`reach\` is in plan pixels.
 */
export function snapSymbol(at: Pt, size: { widthPx: number; depthPx: number }, rot: number, faces: [Pt, Pt][], others: { x: number; y: number; rot: number; widthPx: number; depthPx: number; overhead?: boolean }[], reach: number, overhead = false): Placement {
  let x = at.x, y = at.y, turn = rot
  // 1. back to the nearest wall face
  let best = size.depthPx / 2 + reach, face: { nx: number; ny: number; fx: number; fy: number } | null = null
  for (const [a, b] of faces) {
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy)
    if (len < 1e-6) continue
    const ux = dx / len, uy = dy / len
    const along = (at.x - a.x) * ux + (at.y - a.y) * uy
    if (along < -reach || along > len + reach) continue
    const off = (at.x - a.x) * -uy + (at.y - a.y) * ux
    if (Math.abs(off) < best) {
      const s = off >= 0 ? 1 : -1
      best = Math.abs(off); face = { nx: -uy * s, ny: ux * s, fx: a.x + ux * along, fy: a.y + uy * along }
    }
  }
  if (face) {
    turn = norm(Math.round(((Math.atan2(-face.nx, face.ny) * 180) / Math.PI) * 10) / 10)
    x = face.fx + face.nx * size.depthPx / 2
    y = face.fy + face.ny * size.depthPx / 2
  }
  // 2. slide along its own width so a side meets a wall running the other way, or a neighbour in the same row
  const { u, back } = axes(turn)
  let slide: number | null = null
  const consider = (d: number) => { if (Math.abs(d) <= reach && (slide === null || Math.abs(d) < Math.abs(slide))) slide = d }
  const half = size.widthPx / 2
  for (const [a, b] of faces) {
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy)
    if (len < 1e-6 || Math.abs((dx * u.x + dy * u.y) / len) > 0.2) continue   // only walls across its width
    // the wall has to run alongside the symbol, not somewhere further off
    const s1 = (a.x - x) * back.x + (a.y - y) * back.y, s2 = (b.x - x) * back.x + (b.y - y) * back.y
    if (Math.max(s1, s2) < -size.depthPx / 2 || Math.min(s1, s2) > size.depthPx / 2) continue
    const p = (a.x - x) * u.x + (a.y - y) * u.y
    consider(p > 0 ? p - half : p + half)
  }
  for (const o of others) {
    if (!!o.overhead !== overhead || turnBetween(o.rot, turn) > 2) continue
    const rx = o.x - x, ry = o.y - y
    const alongU = rx * u.x + ry * u.y, alongB = rx * back.x + ry * back.y
    // the same row: their backs in line
    if (Math.abs(alongB + (o.depthPx - size.depthPx) / 2) > reach) continue
    consider(alongU > 0 ? alongU - o.widthPx / 2 - half : alongU + o.widthPx / 2 + half)
    // and line the backs up exactly
    if (!face && Math.abs(alongU) < half + o.widthPx / 2 + reach) { const line = alongB + (o.depthPx - size.depthPx) / 2; x += back.x * line; y += back.y * line }
  }
  if (slide !== null) { x += u.x * slide; y += u.y * slide }
  return { x, y, rot: turn }
}

/** Where a copy goes: beside the original, to its right as you stand in front of it */
export function besideOf(s: { x: number; y: number; rot: number }, widthPx: number): Pt {
  const { u } = axes(s.rot)
  return { x: s.x + u.x * widthPx, y: s.y + u.y * widthPx }
}

// ── what a priced symbol counts as ────────────────────────────────────────────────────────────────────────
export const priceOf = (s: PlanSymbol): SymbolPrice | undefined => (s.priced ? LAYOUT_SYMBOL_BY_ID[s.typeId]?.price : undefined)

/** The priced bathroom fittings, as the plumbing calculator is fed the ones placed with the plumbing tool */
export function symbolPlumbPoints(symbols: PlanSymbol[]): PlumbPoint[] {
  const out: PlumbPoint[] = []
  for (const s of symbols) {
    const p = priceOf(s)
    if (p?.to !== 'plumbing') continue
    out.push({ id: 'sym-' + s.id, typeId: p.fitting, roomName: s.room || (s.typeId === 'u-sink' ? 'Utility room' : 'Bathroom'), x: s.x, y: s.y, ...(s.sheetId ? { sheetId: s.sheetId } : {}), ...(s.levelId ? { levelId: s.levelId } : {}) })
  }
  return out
}

const emptyKitchen = (id: string, name: string): PlanKitchen => ({
  id, name, units: { base: 0, wall: 0, tall: 0, cornerBase: 0, cornerWall: 0 }, worktopLm: 0, worktopJoints: 0, cutouts: 0, plinthLm: null, corniceLm: 0,
  appliances: { fridge: 0, dishwasher: 0, washer: 0, oven: 0, hob: 0, hood: 0, other: 0 }, sinkFit: false,
})
const one = (v: number) => Math.round(v * 10) / 10

/** The priced kitchen units and appliances added to the kitchens drawn on the plan (matched by the room's name); a room with symbols only becomes a kitchen of its own */
export function addSymbolKitchens(drawn: PlanKitchen[], symbols: PlanSymbol[]): PlanKitchen[] {
  const out = drawn.map(k => ({ ...k, units: { ...k.units }, appliances: { ...k.appliances } }))
  for (const s of symbols) {
    const p = priceOf(s)
    if (p?.to !== 'kitchen') continue
    const name = s.room || 'Kitchen'
    let k = out.find(q => q.name.trim().toLowerCase() === name.trim().toLowerCase())
    if (!k) { k = emptyKitchen('sym:' + name.trim().toLowerCase(), name); out.push(k) }
    if (p.unit) k.units[p.unit]++
    if (p.appliance) k.appliances[p.appliance]++
    if (p.cutout) k.cutouts++
    if (p.sink) k.sinkFit = true
    if (p.worktop) {
      // a corner unit's worktop turns the corner: both legs, less the square they share
      const lm = p.unit === 'cornerBase' ? (s.widthMm + s.depthMm - 600) / 1000 : s.widthMm / 1000
      k.worktopLm = one(k.worktopLm + lm)
      if (k.plinthLm !== null) k.plinthLm = one(k.plinthLm + (p.unit === 'cornerBase' ? 0 : s.widthMm / 1000))
      if (p.unit === 'cornerBase') k.worktopJoints++
    }
    if (p.unit === 'wall') k.corniceLm = one(k.corniceLm + s.widthMm / 1000)
  }
  return out
}
