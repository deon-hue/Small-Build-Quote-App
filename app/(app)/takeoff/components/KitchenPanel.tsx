'use client'

/**
 * Take-off: the Joinery & Fixtures side panel for a kitchen drawn on the plan. Draw the base run and the wall run as lines along the walls (the 600mm units are counted from their length, with a corner unit at
 * each bend), then click the tall units, sink, hob and appliances into place. The counts feed the Kitchen Installation calculator below, where any of them can be typed over. The drawing lives on the "Kitchen
 * installation" Take-off item (so it saves with the project); this component only shows and edits it.
 */

import React from 'react'
import AssemblyItemPanel from './AssemblyWindow'
import { KITCHEN_ITEMS, KITCHEN_ITEM_BY_ID, RUN_LABEL, type KitchenItemKind, type KitchenRef, type KitchenRun, type KitchenPoint, type KitchenRunType, type PlanKitchen } from '@/lib/kitchen-runs'
import { totalUnits, UNIT_KINDS, APPLIANCES } from '@/lib/kitchen-fit-units'
import type { CostedLine } from '@/lib/assembly-calc'

interface Props {
  kitchens: KitchenRef[]
  /** the kitchen the next run or item belongs to */
  currentId: string | null
  onCurrent: (id: string) => void
  onAddKitchen: () => void
  onRename: (id: string, name: string) => void
  runs: KitchenRun[]
  points: KitchenPoint[]
  /** the length of each run, m, at its own sheet's scale */
  lengthOf: (r: KitchenRun) => number
  plan: PlanKitchen[]
  drawing: KitchenRunType | false
  onDraw: (type: KitchenRunType | false) => void
  placing: boolean
  onPlacing: (on: boolean) => void
  kind: KitchenItemKind
  onKind: (k: KitchenItemKind) => void
  selectedId: string | null
  onSelect: (id: string | null) => void
  onFlip: (runId: string) => void
  onDelete: (id: string) => void
  saved?: { lines: CostedLine[]; location?: string }
  stale?: boolean
  calculatorOpen: boolean
  onOpenCalculator: () => void
  onCloseCalculator: () => void
  calculator: React.ReactNode
}

const box: React.CSSProperties = { background: 'var(--to-alt)', border: '1px solid var(--to-border)', borderRadius: 8, padding: 10, marginBottom: 10 }
const label: React.CSSProperties = { fontSize: 10, color: 'var(--to-dim, #8aa08a)', textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 700, marginBottom: 5 }
const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', fontSize: 12, padding: '5px 7px', background: 'var(--to-bg)', color: 'var(--to-text)', border: '1px solid var(--to-border)', borderRadius: 5, fontFamily: 'inherit' }
const BASE = '#92400e', WALL = '#6d28d9'
const wide = (on: boolean, colour: string): React.CSSProperties => ({ width: '100%', padding: '8px 10px', marginBottom: 6, borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 700, fontFamily: 'inherit', textAlign: 'left', border: `1px solid ${on ? colour : 'var(--to-border)'}`, background: on ? colour : 'var(--to-bg)', color: on ? '#fff' : 'var(--to-text)' })
const small: React.CSSProperties = { padding: '5px 8px', fontSize: 11.5, borderRadius: 5, cursor: 'pointer', border: '1px solid var(--to-border)', background: 'transparent', color: 'var(--to-text)', fontFamily: 'inherit' }
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function summary(k: PlanKitchen): string {
  const units = totalUnits(k) ? UNIT_KINDS.filter(u => k.units[u.id] > 0).map(u => plural(k.units[u.id], u.word)).join(', ') : 'no units yet'
  const apps = APPLIANCES.filter(a => k.appliances[a.id] > 0).map(a => plural(k.appliances[a.id], a.word)).join(', ')
  return [units, k.worktopLm > 0 ? `${k.worktopLm}m of worktop` : '', k.corniceLm > 0 ? `${k.corniceLm}m of cornice` : '', k.cutouts > 0 ? plural(k.cutouts, 'cut-out') : '', apps].filter(Boolean).join(' · ')
}

export default function KitchenPanel(p: Props) {
  const current = p.kitchens.find(k => k.id === p.currentId) ?? p.kitchens[0]
  const selRun = p.runs.find(r => r.id === p.selectedId)
  const selPoint = p.points.find(q => q.id === p.selectedId)
  const nameOf = (id: string) => p.kitchens.find(k => k.id === id)?.name || 'Kitchen'
  const several = p.kitchens.length > 1

  return (
    <div style={{ padding: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--to-textb)', marginBottom: 2 }}>🍳 Kitchen on the plan</div>
      <div style={{ fontSize: 11, color: 'var(--to-muted)', marginBottom: 10, lineHeight: 1.45 }}>
        Draw the runs along the walls, then click the appliances into place. The units, worktop and cut-outs are counted for you and go into the calculator below, where you can change any of them.
      </div>

      {p.kitchens.length > 0 && current && (
        <div style={box}>
          <div style={label}>Which kitchen</div>
          {several && (
            <select value={current.id} onChange={e => p.onCurrent(e.target.value)} style={{ ...input, marginBottom: 6 }}>
              {p.kitchens.map(k => <option key={k.id} value={k.id}>{k.name || 'Kitchen'}</option>)}
            </select>
          )}
          <div style={{ display: 'flex', gap: 6 }}>
            <input value={current.name} onChange={e => p.onRename(current.id, e.target.value)} placeholder="Kitchen" title="The name of this kitchen" style={input} />
            <button type="button" onClick={p.onAddKitchen} title="Start another kitchen or a utility room" style={{ ...small, whiteSpace: 'nowrap' }}>＋ Another</button>
          </div>
        </div>
      )}

      <div style={box}>
        <div style={label}>1. Draw the runs</div>
        {(['base', 'wall'] as KitchenRunType[]).map(t => (
          <button key={t} type="button" onClick={() => p.onDraw(p.drawing === t ? false : t)} style={wide(p.drawing === t, t === 'base' ? BASE : WALL)}>
            {p.drawing === t ? `● Drawing the ${RUN_LABEL[t].toLowerCase()} (press again to stop)` : t === 'base' ? '▭ Draw a base run (units and worktop)' : '▤ Draw a wall run (wall units and cornice)'}
          </button>
        ))}
        <div style={{ fontSize: 10.5, color: 'var(--to-muted)', lineHeight: 1.45 }}>
          Click along the wall, once at each corner, and double-click to finish. With Snap on it sticks to the inside of the walls. Draw round a corner as one line so a corner unit is counted.
        </div>
      </div>

      <div style={box}>
        <div style={label}>2. Click these into place</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {KITCHEN_ITEMS.map(k => {
            const on = p.placing && p.kind === k.id
            return (
              <button key={k.id} type="button" onClick={() => { if (on) p.onPlacing(false); else { p.onKind(k.id); p.onPlacing(true) } }}
                style={{ fontSize: 11.5, padding: '5px 9px', borderRadius: 5, cursor: 'pointer', fontFamily: 'inherit', border: `1px solid ${on ? '#334155' : 'var(--to-border)'}`, background: on ? '#334155' : 'transparent', color: on ? '#fff' : 'var(--to-text)' }}>
                {k.label}
              </button>
            )
          })}
        </div>
        <div style={{ fontSize: 10.5, color: 'var(--to-muted)', lineHeight: 1.45, marginTop: 5 }}>
          {p.placing ? `Click the plan to place a ${KITCHEN_ITEM_BY_ID[p.kind].label.toLowerCase()}. ` : ''}A tall unit, dishwasher, washing machine or fridge takes the place of a base unit. Put an oven or fridge on top of a tall unit if it goes inside it.
        </div>
      </div>

      {(selRun || selPoint) && (
        <div style={{ ...box, borderColor: '#1565c0' }}>
          <div style={label}>Selected</div>
          <div style={{ fontSize: 12, color: 'var(--to-text)', marginBottom: 6 }}>
            {selRun ? `${RUN_LABEL[selRun.type]}, ${p.lengthOf(selRun).toFixed(2)} m` : KITCHEN_ITEM_BY_ID[selPoint!.kind].label}
            {several ? ` · ${nameOf((selRun ?? selPoint!).kitchenId)}` : ''}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {selRun && <button type="button" onClick={() => p.onFlip(selRun.id)} style={small} title="Draw the units on the other side of the line">⇄ Other side</button>}
            <button type="button" onClick={() => p.onSelect(null)} style={small}>Done</button>
            <button type="button" onClick={() => p.onDelete(p.selectedId!)} style={{ ...small, border: '1px solid #c0392b', background: '#c0392b', color: '#fff' }}>Delete</button>
          </div>
        </div>
      )}

      <div style={box}>
        <div style={label}>Counted from the plan</div>
        {p.plan.length === 0 && <div style={{ fontSize: 11.5, color: 'var(--to-muted)' }}>Nothing drawn yet.</div>}
        {p.plan.map(k => (
          <div key={k.id} style={{ fontSize: 11.5, color: 'var(--to-text)', lineHeight: 1.5, marginBottom: 4 }}>
            <b>{k.name}</b>: {summary(k)}
          </div>
        ))}
        {p.runs.length + p.points.length > 0 && (
          <div style={{ marginTop: 6 }}>
            {p.runs.map(r => (
              <div key={r.id} onClick={() => p.onSelect(r.id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, fontSize: 11.5, padding: '3px 5px', borderRadius: 4, cursor: 'pointer', background: r.id === p.selectedId ? 'rgba(21,101,192,0.18)' : 'transparent', color: 'var(--to-text)' }}>
                <span><b style={{ color: r.type === 'base' ? BASE : WALL }}>{RUN_LABEL[r.type]}</b> {p.lengthOf(r).toFixed(2)} m{several ? ` · ${nameOf(r.kitchenId)}` : ''}</span>
                <button type="button" onClick={e => { e.stopPropagation(); p.onDelete(r.id) }} title="Delete this run" style={{ border: 'none', background: 'transparent', color: '#c0392b', cursor: 'pointer', fontSize: 13 }}>✕</button>
              </div>
            ))}
            {p.points.map(q => (
              <div key={q.id} onClick={() => p.onSelect(q.id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, fontSize: 11.5, padding: '3px 5px', borderRadius: 4, cursor: 'pointer', background: q.id === p.selectedId ? 'rgba(21,101,192,0.18)' : 'transparent', color: 'var(--to-text)' }}>
                <span>{KITCHEN_ITEM_BY_ID[q.kind].label}{several ? ` · ${nameOf(q.kitchenId)}` : ''}</span>
                <button type="button" onClick={e => { e.stopPropagation(); p.onDelete(q.id) }} title="Delete this item" style={{ border: 'none', background: 'transparent', color: '#c0392b', cursor: 'pointer', fontSize: 13 }}>✕</button>
              </div>
            ))}
          </div>
        )}
      </div>

      {p.saved && p.stale && (
        <div style={{ fontSize: 11.5, color: '#d97706', background: 'rgba(217,119,6,0.12)', border: '1px solid #d97706', borderRadius: 6, padding: '6px 9px', marginBottom: 8, lineHeight: 1.4 }}>
          ⚠ The kitchen on the plan has changed since this was priced. Open the calculator and press Save &amp; Price again.
        </div>
      )}
      <AssemblyItemPanel
        name="Kitchen installation"
        lengthM={0}
        measureLabel="On the plan"
        measureText={p.plan.length ? p.plan.map(k => `${k.name}: ${plural(totalUnits(k), 'unit')}`).join(', ') : 'nothing drawn'}
        saved={p.saved}
        open={p.calculatorOpen}
        onOpen={p.onOpenCalculator}
        onClose={p.onCloseCalculator}
      >
        {p.calculator}
      </AssemblyItemPanel>
    </div>
  )
}
