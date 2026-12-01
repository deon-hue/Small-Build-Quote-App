// Selecting several things on the Take-off plan at once: the drawings, the doors and windows, the symbols and the placed points (electrical, plumbing, drainage, kitchen). Each has a key "kind:id".
// This works out what a box takes in and which walls are joined, and moves, deletes, copies and marks the selection. Pure (plan pixels), so it can be tested.

import type { TakeoffProject, TakeoffItem, DrawnElement } from './takeoff-types'

export type SelKind = 'el' | 'op' | 'sym' | 'elec' | 'plumb' | 'pipe' | 'drain' | 'krun' | 'kpt'
type Pt = { x: number; y: number }

/** Something on the showing plan that can be selected: the points that show where it is */
export interface Selectable {
  key: string
  kind: SelKind
  id: string
  points: Pt[]
  /** its outline joins back to the start */
  closed?: boolean
  phase: string
  /** what "all of the same type" matches on */
  type: string
}

export const selKey = (kind: SelKind, id: string) => kind + ':' + id
const idsOf = (keys: Iterable<string>, kind: SelKind) => {
  const out = new Set<string>()
  for (const k of keys) if (k.startsWith(kind + ':')) out.add(k.slice(kind.length + 1))
  return out
}

export const isWallPhase = (phase: string) => phase === 'External Walls' || phase === 'Internal Walls & Partitions'

/** Everything wholly inside the box drawn from one corner to the other */
export function inBox(things: Selectable[], a: Pt, b: Pt): string[] {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y)
  return things.filter(t => t.points.length > 0 && t.points.every(p => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1)).map(t => t.key)
}

const toSide = (p: Pt, a: Pt, b: Pt) => {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** The walls joined to one wall, itself included: a wall of the same phase whose end meets it (a corner, or a T against its side), and so on along the chain */
export function connectedWalls(walls: { id: string; points: Pt[]; closed: boolean; phase: string }[], startId: string, tolPx: number): string[] {
  const start = walls.find(w => w.id === startId)
  if (!start) return []
  const same = walls.filter(w => w.phase === start.phase && w.points.length >= 2)
  const corners = (w: { points: Pt[]; closed: boolean }) => (w.closed ? w.points : [w.points[0], w.points[w.points.length - 1]])
  const sides = (w: { points: Pt[]; closed: boolean }) => w.points.slice(0, w.closed ? w.points.length : -1).map((p, i) => [p, w.points[(i + 1) % w.points.length]] as const)
  const touches = (a: typeof same[number], b: typeof same[number]) => corners(a).some(p => sides(b).some(([s, e]) => toSide(p, s, e) <= tolPx)) || corners(b).some(p => sides(a).some(([s, e]) => toSide(p, s, e) <= tolPx))
  const found = new Set([startId])
  const queue = [start]
  while (queue.length) {
    const w = queue.pop()!
    for (const o of same) if (!found.has(o.id) && touches(w, o)) { found.add(o.id); queue.push(o) }
  }
  return Array.from(found)
}

/** The placed things on the summary items, with each list's items put through `f` for the kind it holds */
type Placed = { id: string; x?: number; y?: number; points?: Pt[]; sheetId?: string; levelId?: string }
const LISTS: { field: 'planSymbols' | 'electricPoints' | 'plumbPoints' | 'plumbPipes' | 'drainPoints' | 'kitchenRuns' | 'kitchenPoints'; kind: SelKind }[] = [
  { field: 'planSymbols', kind: 'sym' }, { field: 'electricPoints', kind: 'elec' }, { field: 'plumbPoints', kind: 'plumb' }, { field: 'plumbPipes', kind: 'pipe' },
  { field: 'drainPoints', kind: 'drain' }, { field: 'kitchenRuns', kind: 'krun' }, { field: 'kitchenPoints', kind: 'kpt' },
]
function mapPlaced(item: TakeoffItem, f: (list: Placed[], kind: SelKind) => Placed[]): TakeoffItem {
  let out = item
  for (const { field, kind } of LISTS) {
    const list = item[field] as Placed[] | undefined
    if (!list || list.length === 0) continue
    const next = f(list, kind)
    if (next !== list) out = { ...out, [field]: next }
  }
  return out
}
const shift = (p: Pt, dx: number, dy: number) => ({ ...p, x: p.x + dx, y: p.y + dy })

/** The selection moved by (dx, dy). Doors and windows ride on their walls, so a selected one moves only with its wall. */
export function moveSelection(p: TakeoffProject, keys: Set<string>, dx: number, dy: number): TakeoffProject {
  if (keys.size === 0 || (!dx && !dy)) return p
  const els = idsOf(keys, 'el')
  return {
    ...p,
    elements: els.size ? p.elements.map(e => (els.has(e.id) ? { ...e, points: e.points.map(q => shift(q, dx, dy)) } : e)) : p.elements,
    items: p.items.map(it => mapPlaced(it, (list, kind) => {
      const mine = idsOf(keys, kind)
      if (!list.some(q => mine.has(q.id))) return list
      return list.map(q => !mine.has(q.id) ? q : q.points ? { ...q, points: q.points.map(r => shift(r, dx, dy)) } : { ...q, x: (q.x ?? 0) + dx, y: (q.y ?? 0) + dy })
    })),
  }
}

/** The selection taken off the plan: a drawing goes with its priced item; a door or window comes out of its wall. (A door or window on a deleted wall is hidden with it and returns if the delete is undone.) */
export function deleteSelection(p: TakeoffProject, keys: Set<string>): TakeoffProject {
  const els = idsOf(keys, 'el'), ops = idsOf(keys, 'op')
  return {
    ...p,
    elements: p.elements.filter(e => !els.has(e.id)),
    items: p.items.filter(it => !(it.elementId && els.has(it.elementId))).map(it => {
      let out = mapPlaced(it, (list, kind) => { const mine = idsOf(keys, kind); return list.some(q => mine.has(q.id)) ? list.filter(q => !mine.has(q.id)) : list })
      if (ops.size && out.placedOpenings?.some(o => ops.has(o.id))) out = { ...out, placedOpenings: out.placedOpenings.filter(o => !ops.has(o.id)) }
      return out
    }),
  }
}

/** A copy of the selection, moved by (dx, dy): drawings with their items, the doors and windows ON the copied walls (each with a new reference), symbols and placed points. Returns the keys of the copies. */
export function copySelection(p: TakeoffProject, keys: Set<string>, dx: number, dy: number, newId: () => string, nextRef: (existing: NonNullable<TakeoffItem['placedOpenings']>, kind: NonNullable<TakeoffItem['placedOpenings']>[number]['kind']) => string): { project: TakeoffProject; keys: string[] } {
  const els = idsOf(keys, 'el')
  const made: string[] = []
  const idMap = new Map<string, string>()
  const elements: DrawnElement[] = p.elements.filter(e => els.has(e.id)).map(e => {
    const id = newId(); idMap.set(e.id, id); made.push(selKey('el', id))
    return { ...e, id, points: e.points.map(q => shift(q, dx, dy)), tagDx: undefined, tagDy: undefined }
  })
  const copies: TakeoffItem[] = p.items.filter(it => it.elementId && idMap.has(it.elementId) && !it.placedOpenings && !LISTS.some(l => it[l.field]))
    .map(it => ({ ...it, id: newId(), elementId: idMap.get(it.elementId!)!, drawnOpenings: undefined }))
  const items = p.items.map(it => {
    let out = mapPlaced(it, (list, kind) => {
      const mine = idsOf(keys, kind)
      if (!list.some(q => mine.has(q.id))) return list
      return [...list, ...list.filter(q => mine.has(q.id)).map(q => {
        const id = newId(); made.push(selKey(kind, id))
        return q.points ? { ...q, id, points: q.points.map(r => shift(r, dx, dy)) } : { ...q, id, x: (q.x ?? 0) + dx, y: (q.y ?? 0) + dy }
      })]
    })
    if (out.placedOpenings?.some(o => idMap.has(o.wallId))) {
      let all = out.placedOpenings
      for (const o of out.placedOpenings.filter(o => idMap.has(o.wallId))) {
        const id = newId(); made.push(selKey('op', id))
        all = [...all, { ...o, id, wallId: idMap.get(o.wallId)!, ref: nextRef(all, o.kind) }]
      }
      out = { ...out, placedOpenings: all }
    }
    return out
  })
  return { project: { ...p, elements: [...p.elements, ...elements], items: [...items, ...copies] }, keys: made }
}

/** The selection switched to estimated, or to a drawing only: drawings and doors and windows by their tick, symbols by "include in the price" (only those that can be priced, as `canPrice` says). Returns how many changed. */
export function setEstimatedSelection(p: TakeoffProject, keys: Set<string>, estimated: boolean, canPrice: (typeId: string) => boolean): { project: TakeoffProject; changed: number } {
  const els = idsOf(keys, 'el'), ops = idsOf(keys, 'op'), syms = idsOf(keys, 'sym')
  let changed = 0
  const items = p.items.map(it => {
    let out = it
    if (it.elementId && els.has(it.elementId) && !!it.notEstimated === estimated) { out = { ...out, notEstimated: estimated ? undefined : true }; changed++ }
    if (out.placedOpenings?.some(o => ops.has(o.id) && !!o.notEstimated === estimated)) {
      out = { ...out, placedOpenings: out.placedOpenings.map(o => { if (!ops.has(o.id) || !!o.notEstimated !== estimated) return o; changed++; return { ...o, notEstimated: estimated ? undefined : true } }) }
    }
    if (out.planSymbols?.some(s => syms.has(s.id) && canPrice(s.typeId) && !!s.priced !== estimated)) {
      out = { ...out, planSymbols: out.planSymbols.map(s => { if (!syms.has(s.id) || !canPrice(s.typeId) || !!s.priced === estimated) return s; changed++; return { ...s, priced: estimated || undefined } }) }
    }
    return out
  })
  return { project: changed ? { ...p, items } : p, changed }
}

const WORDS: Record<SelKind, [string, string]> = {
  el: ['drawing', 'drawings'], op: ['door or window', 'doors and windows'], sym: ['symbol', 'symbols'], elec: ['electrical point', 'electrical points'],
  plumb: ['plumbing fitting', 'plumbing fittings'], pipe: ['pipe run', 'pipe runs'], drain: ['drainage item', 'drainage items'], krun: ['kitchen run', 'kitchen runs'], kpt: ['kitchen item', 'kitchen items'],
}
/** "4 walls, 1 drawing, 2 symbols" */
export function describeSelection(things: Selectable[]): string {
  const walls = things.filter(t => t.kind === 'el' && isWallPhase(t.phase)).length
  const parts: string[] = walls ? [`${walls} wall${walls === 1 ? '' : 's'}`] : []
  for (const kind of Object.keys(WORDS) as SelKind[]) {
    const n = things.filter(t => t.kind === kind && !(kind === 'el' && isWallPhase(t.phase))).length
    if (n) parts.push(`${n} ${WORDS[kind][n === 1 ? 0 : 1]}`)
  }
  return parts.join(', ')
}

/** When every wall given has moved by exactly the same amount (the whole building dragged or nudged together): that amount, else null. Used to carry the room names along. */
export function sameShift(before: { id: string; points: Pt[] }[], after: { id: string; points: Pt[] }[]): Pt | null {
  if (before.length === 0 || before.length !== after.length) return null
  const now = new Map(after.map(w => [w.id, w]))
  let d: Pt | null = null
  for (const w of before) {
    const v = now.get(w.id)
    if (!v || v.points.length !== w.points.length) return null
    for (let i = 0; i < w.points.length; i++) {
      const s = { x: v.points[i].x - w.points[i].x, y: v.points[i].y - w.points[i].y }
      if (!d) d = s
      else if (Math.abs(s.x - d.x) > 1e-6 || Math.abs(s.y - d.y) > 1e-6) return null
    }
  }
  return d && (Math.abs(d.x) > 1e-6 || Math.abs(d.y) > 1e-6) ? d : null
}
