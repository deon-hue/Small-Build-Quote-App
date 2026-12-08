'use client'

/**
 * Take-off: the Electrics side panel. Pick a kind of point, click the plan to place it (the ⚡ tool), and the points are counted room by room and fed
 * into the electrics calculator, whose counts follow the plan until typed over. Here too: the list of rooms with their counts, editing one selected
 * point (its kind, its room, a special fitting on it), and the calculator's summary card with its full-size window (AssemblyItemPanel).
 * The points themselves live on the "Electrical installation" Take-off item (so they save with the project); this component only shows and edits them.
 */

import React, { useState } from 'react'
import AssemblyItemPanel from './AssemblyWindow'
import CommitInput from './CommitInput'
import LocationInput from '@/components/LocationInput'
import { POINT_TYPES, POINT_BY_ID, GROUP_LABEL, FITTING_TYPES, type PointGroup } from '@/lib/electrics-units'
import { POINT_SHORT, UNNAMED_ROOM, BOARD_POINTS, BOARD_BY_ID, isBoardPoint, type ElectricPoint } from '@/lib/electric-points'
import type { CostedLine } from '@/lib/assembly-calc'

export const POINT_GROUP_COLOUR: Record<PointGroup, string> = { sockets: '#3b82f6', switches: '#8b5cf6', lighting: '#f59e0b', kitchen: '#ec4899', heating: '#b45309', appliances: '#22c55e', safety: '#ef4444', data: '#06b6d4' }
const GROUPS = Object.keys(GROUP_LABEL) as PointGroup[]
const BOARD_COLOUR = '#f97316'
/** The colour and the name of anything clicked on the plan: a room point or a consumer unit. */
export const pointColour = (typeId: string) => { const g = POINT_BY_ID[typeId]?.group; return g ? POINT_GROUP_COLOUR[g] : isBoardPoint(typeId) ? BOARD_COLOUR : '#888' }
export const pointName = (typeId: string) => POINT_BY_ID[typeId]?.name ?? BOARD_BY_ID[typeId]?.name ?? typeId

interface Props {
  points: ElectricPoint[]
  placing: boolean
  onPlacing: (on: boolean) => void
  typeId: string
  onTypeId: (id: string) => void
  roomName: string
  onRoomName: (name: string) => void
  /** room names that could be offered: rooms drawn on the plan and rooms already used */
  roomSuggestions: string[]
  selectedPointId: string | null
  onSelectPoint: (id: string | null) => void
  onUpdatePoint: (id: string, patch: Partial<ElectricPoint>) => void
  onDeletePoint: (id: string) => void
  /** the points placed since the last Done, so they can all be put in a room together */
  justPlaced: ElectricPoint[]
  /** puts these points in a room (a blank room leaves them where they are) */
  onMoveToRoom: (ids: string[], room: string) => void
  /** finished with the points just placed */
  onPlacedDone: (room: string) => void
  /** the calculator's saved result, once Save & Price has been used */
  saved?: { lines: CostedLine[]; location?: string }
  /** the points on the plan have changed since the calculator was last saved */
  stale?: boolean
  calculatorOpen: boolean
  onOpenCalculator: () => void
  onCloseCalculator: () => void
  /** the calculator element (BUILT_ASSEMBLY_CANON_IDS['elec-install'].render(...)) */
  calculator: React.ReactNode
}

const box: React.CSSProperties = { background: 'var(--to-alt)', border: '1px solid var(--to-border)', borderRadius: 8, padding: 10, marginBottom: 10 }
const label: React.CSSProperties = { fontSize: 10, color: 'var(--to-dim, #8aa08a)', textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 700, marginBottom: 5 }
const input: React.CSSProperties = { width: '100%', boxSizing: 'border-box', fontSize: 12, padding: '5px 7px', background: 'var(--to-bg)', color: 'var(--to-text)', border: '1px solid var(--to-border)', borderRadius: 5, fontFamily: 'inherit' }

export default function ElectricalPointsPanel(p: Props) {
  const selected = p.points.find(x => x.id === p.selectedPointId) ?? null
  const rooms = Array.from(
    p.points.reduce((m, pt) => { const k = pt.roomName.trim() || UNNAMED_ROOM; m.set(k, [...(m.get(k) ?? []), pt]); return m }, new Map<string, ElectricPoint[]>()),
  )
  const clickable = POINT_TYPES.filter(t => t.unit === 'nr' && !t.retired)
  // the room for the points just placed: what has been picked, or the room they are all in already
  const [picked, setPicked] = useState<string | null>(null)
  const placedRooms = Array.from(new Set(p.justPlaced.map(q => q.roomName.trim())))
  const batchRoom = picked ?? (placedRooms.length === 1 ? placedRooms[0] : '')
  const [renaming, setRenaming] = useState<{ from: string; to: string } | null>(null)
  const countWords = (pts: ElectricPoint[]) => Array.from(pts.reduce((m, pt) => m.set(pt.typeId, (m.get(pt.typeId) ?? 0) + 1), new Map<string, number>()))
    .map(([tid, n]) => `${n} × ${pointName(tid)}`).join(', ')

  return (
    <div style={{ padding: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--to-textb)', marginBottom: 2 }}>⚡ Electrical points</div>
      <div style={{ fontSize: 11, color: 'var(--to-muted)', marginBottom: 10, lineHeight: 1.45 }}>
        Pick a kind of point, then click where it goes on the plan. They are counted room by room and feed the electrical calculator below.
      </div>

      <button type="button" onClick={() => p.onPlacing(!p.placing)}
        style={{ width: '100%', padding: '8px 10px', marginBottom: 10, borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 700, fontFamily: 'inherit',
          border: `1px solid ${p.placing ? '#16a34a' : 'var(--to-border)'}`, background: p.placing ? '#16a34a' : 'var(--to-alt)', color: p.placing ? '#fff' : 'var(--to-text)' }}>
        {p.placing ? '● Placing — click the plan (press again to stop)' : '⚡ Start placing points'}
      </button>

      {p.justPlaced.length > 0 && (
        <div data-just-placed style={{ ...box, borderColor: '#16a34a', borderWidth: 2 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--to-textb)' }}>{p.justPlaced.length} point{p.justPlaced.length === 1 ? '' : 's'} just placed</div>
          <div style={{ fontSize: 10.5, color: 'var(--to-muted)', lineHeight: 1.5, marginBottom: 7 }}>{countWords(p.justPlaced)}</div>
          <div style={label}>Which room are they in?</div>
          <LocationInput value={batchRoom} onChange={setPicked} extra={p.roomSuggestions} placeholder="Pick or type a room" style={{ ...input, width: '100%' }} />
          <button type="button" onClick={() => { p.onPlacedDone(batchRoom); setPicked(null) }}
            style={{ width: '100%', marginTop: 7, padding: '8px 10px', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 700, fontFamily: 'inherit', border: '1px solid #15803d', background: '#16a34a', color: '#fff' }}>
            {batchRoom.trim() ? `✓ Done: ${p.justPlaced.length === 1 ? 'it is' : `all ${p.justPlaced.length} are`} in ${batchRoom.trim()}` : '✓ Done: leave them with no room'}
          </button>
        </div>
      )}

      <div style={box}>
        <div style={label}>Kind of point</div>
        <div style={{ marginBottom: 6 }}>
          <div style={{ fontSize: 10, color: BOARD_COLOUR, fontWeight: 700, marginBottom: 3 }}>Consumer unit</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {BOARD_POINTS.map(b => {
              const on = p.typeId === b.id
              return (
                <button key={b.id} type="button" onClick={() => { p.onTypeId(b.id); p.onPlacing(true) }} title={`${b.name}: counted under Consumer unit, circuits and fees in the calculator`}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, padding: '3px 7px', borderRadius: 5, cursor: 'pointer', fontFamily: 'inherit',
                    border: `1px solid ${on ? BOARD_COLOUR : 'var(--to-border)'}`, background: on ? BOARD_COLOUR : 'transparent', color: on ? '#fff' : 'var(--to-text)' }}>
                  <span style={{ fontSize: 9, fontWeight: 800, opacity: 0.85 }}>{POINT_SHORT[b.id]}</span>{b.name}
                </button>
              )
            })}
          </div>
        </div>
        {GROUPS.map(g => {
          const types = clickable.filter(t => t.group === g)
          if (types.length === 0) return null
          return (
            <div key={g} style={{ marginBottom: 6 }}>
              <div style={{ fontSize: 10, color: POINT_GROUP_COLOUR[g], fontWeight: 700, marginBottom: 3 }}>{GROUP_LABEL[g]}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {types.map(t => {
                  const on = p.typeId === t.id
                  return (
                    <button key={t.id} type="button" onClick={() => { p.onTypeId(t.id); p.onPlacing(true) }} title={t.hint ? `${t.name}: ${t.hint}` : t.name}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, padding: '3px 7px', borderRadius: 5, cursor: 'pointer', fontFamily: 'inherit',
                        border: `1px solid ${on ? POINT_GROUP_COLOUR[g] : 'var(--to-border)'}`, background: on ? POINT_GROUP_COLOUR[g] : 'transparent', color: on ? '#fff' : 'var(--to-text)' }}>
                      <span style={{ fontSize: 9, fontWeight: 800, opacity: 0.85 }}>{POINT_SHORT[t.id]}</span>{t.name.replace(/ \(.*\)$/, '')}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      <div style={box}>
        <div style={label}>Room for the next points</div>
        <input list="electric-rooms" value={p.roomName} onChange={e => p.onRoomName(e.target.value)} placeholder="e.g. Kitchen" style={input} />
        <datalist id="electric-rooms">{p.roomSuggestions.map(r => <option key={r} value={r} />)}</datalist>
        <div style={{ fontSize: 10.5, color: 'var(--to-muted)', marginTop: 4, lineHeight: 1.4 }}>
          A point placed inside a room you have drawn and named (in Floors) takes that room's name; otherwise it goes in this room.
        </div>
      </div>

      <div style={box}>
        <div style={label}>Placed so far — {p.points.length} point{p.points.length === 1 ? '' : 's'} in {rooms.length} room{rooms.length === 1 ? '' : 's'}</div>
        {rooms.length === 0 && <div style={{ fontSize: 11.5, color: 'var(--to-muted)' }}>None yet.</div>}
        {rooms.map(([name, pts]) => {
          if (renaming?.from === name) {
            return (
              <div key={name} style={{ padding: '6px 0', borderBottom: '1px solid var(--to-blt, var(--to-border))' }}>
                <div style={{ fontSize: 11, color: 'var(--to-muted)', marginBottom: 4 }}>Move all {pts.length} from <strong>{name}</strong> to:</div>
                <LocationInput value={renaming.to} onChange={to => setRenaming({ from: name, to })} extra={p.roomSuggestions} placeholder="Pick or type a room" style={{ ...input, width: '100%' }} />
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  <button type="button" onClick={() => { p.onMoveToRoom(pts.map(q => q.id), renaming.to); setRenaming(null) }}
                    style={{ flex: 1, padding: 6, fontSize: 12, fontWeight: 700, borderRadius: 5, cursor: 'pointer', border: '1px solid #15803d', background: '#16a34a', color: '#fff', fontFamily: 'inherit' }}>Move them</button>
                  <button type="button" onClick={() => setRenaming(null)}
                    style={{ flex: 1, padding: 6, fontSize: 12, borderRadius: 5, cursor: 'pointer', border: '1px solid var(--to-border)', background: 'transparent', color: 'var(--to-text)', fontFamily: 'inherit' }}>Cancel</button>
                </div>
              </div>
            )
          }
          return (
            <div key={name} onClick={() => p.onRoomName(name === UNNAMED_ROOM ? '' : name)} title="Use this room for the next points"
              style={{ padding: '5px 0', borderBottom: '1px solid var(--to-blt, var(--to-border))', cursor: 'pointer' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, color: 'var(--to-textb)' }}>
                <span>{name}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button type="button" title="Move everything in this room to another room, or give it another name"
                    onClick={e => { e.stopPropagation(); setRenaming({ from: name, to: name === UNNAMED_ROOM ? '' : name }) }}
                    style={{ fontSize: 10.5, padding: '1px 7px', borderRadius: 4, cursor: 'pointer', border: '1px solid var(--to-border)', background: 'transparent', color: 'var(--to-text)', fontFamily: 'inherit' }}>Change room</button>
                  <span style={{ fontFamily: 'monospace' }}>{pts.length}</span>
                </span>
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--to-muted)', lineHeight: 1.5 }}>{countWords(pts)}</div>
            </div>
          )
        })}
      </div>

      {selected && (
        <div style={{ ...box, borderColor: '#16a34a' }}>
          <div style={label}>Selected point</div>
          <div style={{ display: 'grid', gap: 6 }}>
            {/* a consumer unit takes no special fitting, so one is dropped if the point is changed into it */}
            <select value={selected.typeId} onChange={e => p.onUpdatePoint(selected.id, { typeId: e.target.value, ...(isBoardPoint(e.target.value) ? { fitting: undefined } : {}) })} style={input}>
              {BOARD_POINTS.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              {clickable.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <CommitInput key={selected.id} list="electric-rooms" value={selected.roomName} onCommit={v => p.onUpdatePoint(selected.id, { roomName: v })} placeholder="Room" style={input} />
            <div style={{ fontSize: 10.5, color: 'var(--to-muted)', marginTop: -2 }}>Moves this one point only. Press Enter when you have typed the room.</div>
            {!isBoardPoint(selected.typeId) && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--to-text)', cursor: 'pointer' }}>
                <input type="checkbox" checked={!!selected.fitting}
                  onChange={e => p.onUpdatePoint(selected.id, { fitting: e.target.checked ? { typeId: 'pendant-cluster', name: '' } : undefined })} />
                ✨ A special fitting goes on this point (chandelier, feature pendants…)
              </label>
            )}
            {selected.fitting && !isBoardPoint(selected.typeId) && (
              <>
                <select value={selected.fitting.typeId} onChange={e => p.onUpdatePoint(selected.id, { fitting: { ...selected.fitting!, typeId: e.target.value } })} style={input}>
                  {FITTING_TYPES.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <input value={selected.fitting.name} onChange={e => p.onUpdatePoint(selected.id, { fitting: { ...selected.fitting!, name: e.target.value } })}
                  placeholder="What it is (optional), e.g. breakfast bar pendants" style={input} />
              </>
            )}
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" onClick={() => p.onSelectPoint(null)} style={{ flex: 1, padding: '6px', fontSize: 12, borderRadius: 5, cursor: 'pointer', border: '1px solid var(--to-border)', background: 'transparent', color: 'var(--to-text)', fontFamily: 'inherit' }}>Done</button>
              <button type="button" onClick={() => p.onDeletePoint(selected.id)} style={{ flex: 1, padding: '6px', fontSize: 12, borderRadius: 5, cursor: 'pointer', border: '1px solid #c0392b', background: '#c0392b', color: '#fff', fontFamily: 'inherit' }}>🗑 Delete point</button>
            </div>
          </div>
        </div>
      )}

      {p.saved && p.stale && (
        <div style={{ fontSize: 11.5, color: '#d97706', background: 'rgba(217,119,6,0.12)', border: '1px solid #d97706', borderRadius: 6, padding: '6px 9px', marginBottom: 8, lineHeight: 1.4 }}>
          ⚠ The points on the plan have changed since this was priced. Open the calculator and press Save &amp; Price again.
        </div>
      )}
      <AssemblyItemPanel
        name="Electrical installation"
        lengthM={0}
        measureLabel="Points on the plan"
        measureText={`${p.points.length} in ${rooms.length} room${rooms.length === 1 ? '' : 's'}`}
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
