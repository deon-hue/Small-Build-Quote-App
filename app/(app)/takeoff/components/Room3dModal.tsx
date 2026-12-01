'use client'

/**
 * Take-off: the 3D view of one room. Pick where you stand on the little plan, drag the picture to look round, set your eye height and how wide the view is, and save or copy the picture (to hand to an image
 * generator, say). The room is built by lib/room-scene.ts from what is on the plan; this paints it with the browser's own 3D graphics (no extra library). It shows the layout and prices nothing.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { buildRoomScene, viewMatrix, partShows, startViews, walk, DEFAULT_CAMERA, type Camera, type Scene } from '@/lib/room-scene'
import { VERTEX } from '@/lib/room-scene-mesh'
import type { Face, FaceOpeningIn, Pt } from '@/lib/wall-elevation'
import type { PlanSymbol } from '@/lib/layout-symbols'

export interface Room3dEntry {
  key: string
  name: string
  /** the room's outline, plan pixels */
  polygon: Pt[]
  faces: Face[]
  /** where there really are walls */
  wallLines: [Pt, Pt][]
  heightMm: number
}

interface Props {
  rooms: Room3dEntry[]
  startKey: string | null
  /** the rooms are still being worked out */
  loading: boolean
  symbols: PlanSymbol[]
  openings: FaceOpeningIn[]
  mpp: number
  onClose: () => void
}

const INK = '#1f2937', DIM = '#475569'
const SAVE_W = 2400, SAVE_H = 1600

interface Painter { upload: (s: Scene) => void; paint: (cam: Camera, ceiling: boolean, outlines: boolean) => void; release: () => void }

/** the graphics: coloured triangles, then outlines, then what is see-through */
function makePainter(canvas: HTMLCanvasElement): Painter | null {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true })
  if (!gl) return null
  const shader = (type: number, source: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, source); gl.compileShader(s); return s }
  const program = gl.createProgram()!
  gl.attachShader(program, shader(gl.VERTEX_SHADER, 'attribute vec3 p; attribute vec4 c; uniform mat4 m; varying vec4 v; void main() { v = c; gl_Position = m * vec4(p, 1.0); }'))
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, 'precision mediump float; varying vec4 v; void main() { gl_FragColor = v; }'))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  const P = gl.getAttribLocation(program, 'p'), C = gl.getAttribLocation(program, 'c'), M = gl.getUniformLocation(program, 'm')
  type Buf = { b: WebGLBuffer; n: number }
  let scene: Scene | null = null
  let buffers: { tri: Buf; glass: Buf; line: Buf }[] = []
  const buffer = (data: number[]): Buf => { const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); return { b, n: data.length / VERTEX } }
  const draw = (buf: Buf, mode: number) => {
    if (!buf.n) return
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.b)
    gl.vertexAttribPointer(P, 3, gl.FLOAT, false, VERTEX * 4, 0)
    gl.vertexAttribPointer(C, 4, gl.FLOAT, false, VERTEX * 4, 12)
    gl.drawArrays(mode, 0, buf.n)
  }
  return {
    release() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
    upload(s) {
      for (const q of buffers) for (const buf of [q.tri, q.glass, q.line]) gl.deleteBuffer(buf.b)
      scene = s
      buffers = s.parts.map(p => ({ tri: buffer(p.part.tri), glass: buffer(p.part.glass), line: buffer(p.part.line) }))
    },
    paint(cam, ceiling, outlines) {
      if (!scene) return
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.clearColor(0.925, 0.918, 0.902, 1)
      gl.depthMask(true)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.useProgram(program)
      gl.enableVertexAttribArray(P); gl.enableVertexAttribArray(C)
      gl.uniformMatrix4fv(M, false, viewMatrix(cam, gl.drawingBufferWidth / gl.drawingBufferHeight))
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL)
      const shows = scene.parts.map(p => partShows(p, cam, ceiling))
      gl.disable(gl.BLEND)
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1)
      buffers.forEach((b, i) => { if (shows[i]) draw(b.tri, gl.TRIANGLES) })
      gl.disable(gl.POLYGON_OFFSET_FILL)
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false)
      if (outlines) buffers.forEach((b, i) => { if (shows[i]) draw(b.line, gl.LINES) })
      buffers.forEach((b, i) => { if (shows[i]) draw(b.glass, gl.TRIANGLES) })
      gl.depthMask(true)
    },
  }
}

const btn: React.CSSProperties = { padding: '7px 11px', fontSize: 12.5, borderRadius: 6, cursor: 'pointer', border: '1px solid #cbd5e1', background: '#fff', color: INK, fontFamily: 'inherit' }
const field: React.CSSProperties = { fontSize: 12.5, padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: INK, fontFamily: 'inherit' }
const lab: React.CSSProperties = { fontSize: 12.5, display: 'flex', gap: 6, alignItems: 'center' }

/** the little plan: press where you want to stand, drag the way you want to look */
function StandPlan({ scene, cam, onStand }: { scene: Scene; cam: Camera; onStand: (at: { x: number; z: number }, toward: { x: number; z: number } | null) => void }) {
  const ref = useRef<SVGSVGElement>(null)
  const from = useRef<{ x: number; z: number } | null>(null)
  const xs = scene.floor.map(p => p.x), zs = scene.floor.map(p => p.z)
  // the plan does not rescale while you walk about, unless you go well outside the room
  const x0 = Math.min(Math.min(...xs) - 1.6, cam.x - 0.3), x1 = Math.max(Math.max(...xs) + 1.6, cam.x + 0.3), z0 = Math.min(Math.min(...zs) - 1.6, cam.z - 0.3), z1 = Math.max(Math.max(...zs) + 1.6, cam.z + 0.3)
  const u = Math.max(x1 - x0, z1 - z0) / 100
  const at = (e: React.PointerEvent) => {
    const m = ref.current?.getScreenCTM()
    if (!m) return null
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    return { x: p.x, z: p.y }
  }
  const half = (cam.fov * Math.PI) / 360, reach = u * 22
  const edge = (a: number) => `${cam.x + Math.cos(a) * reach},${cam.z + Math.sin(a) * reach}`
  return (
    <svg ref={ref} data-testid="stand-plan" viewBox={`${x0} ${z0} ${x1 - x0} ${z1 - z0}`} style={{ width: '100%', aspectRatio: '4 / 3', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 8, cursor: 'crosshair', touchAction: 'none', display: 'block' }}
      aria-label="Where you are standing: press where you want to stand and drag the way you want to look"
      onPointerDown={e => { const p = at(e); if (!p) return; from.current = p; (e.currentTarget as Element).setPointerCapture(e.pointerId) }}
      onPointerUp={e => { const a = from.current, p = at(e); from.current = null; if (a && p) onStand(a, Math.hypot(p.x - a.x, p.z - a.z) > u * 5 ? p : null) }}>
      <polygon points={scene.floor.map(p => p.x + ',' + p.z).join(' ')} fill="#e7d9c2" stroke="#475569" strokeWidth={u * 1.2} />
      {scene.items.map(i => <polygon key={i.id} points={i.points.map(p => p.x + ',' + p.z).join(' ')} fill="#94a3b8" fillOpacity={0.55} stroke="#475569" strokeWidth={u * 0.4} />)}
      <path d={`M${cam.x},${cam.z}L${edge(cam.yaw - half)}A${reach},${reach} 0 0 1 ${edge(cam.yaw + half)}Z`} fill="#f59e0b" fillOpacity={0.28} stroke="#d97706" strokeWidth={u * 0.6} />
      <circle cx={cam.x} cy={cam.z} r={u * 2.6} fill="#d97706" stroke="#fff" strokeWidth={u * 0.7} />
    </svg>
  )
}

export default function Room3dModal({ rooms, startKey, loading, symbols, openings, mpp, onClose }: Props) {
  const [key, setKey] = useState<string | null>(null)
  const [cam, setCam] = useState<Camera | null>(null)
  const [ceiling, setCeiling] = useState(true)
  const [outlines, setOutlines] = useState(true)
  const [said, setSaid] = useState('')
  const [noGraphics, setNoGraphics] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const painter = useRef<{ canvas: HTMLCanvasElement; p: Painter } | null>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const viewAt = useRef(0)
  const entry = rooms.find(r => r.key === key) ?? rooms.find(r => r.key === startKey) ?? rooms[0]
  useEffect(() => { if (entry && key === null && !loading) setKey(entry.key) }, [entry, key, loading])

  // the room is built again only when something in it has changed
  const signature = entry ? JSON.stringify([entry.key, entry.polygon, entry.heightMm, entry.wallLines.length, symbols, openings, mpp]) : ''
  const scene = useMemo(() => (entry ? buildRoomScene({ polygon: entry.polygon, faces: entry.faces, wallLines: entry.wallLines, heightMm: entry.heightMm, symbols, openings, mpp }) : null), [signature]) // eslint-disable-line react-hooks/exhaustive-deps
  const views = useMemo(() => (scene ? startViews(scene) : []), [scene])
  // a different room: stand in its best spot
  useEffect(() => {
    if (!views.length) return
    viewAt.current = 0
    setCam(c => ({ ...(c ?? DEFAULT_CAMERA), ...views[0] }))
  }, [entry?.key, views.length > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  const eye = cam && scene ? Math.min(cam.eye, scene.heightM - 0.05) : 0
  const shown = useMemo(() => (cam ? { ...cam, eye } : null), [cam, eye])

  const render = useCallback((width?: number, height?: number) => {
    const canvas = canvasRef.current
    if (!canvas || !scene || !shown) return
    if (painter.current?.canvas !== canvas) {
      const p = makePainter(canvas)
      if (!p) { setNoGraphics(true); return }
      painter.current = { canvas, p }
      ;(canvas as unknown as { scene?: Scene }).scene = undefined
    }
    const holder = canvas as unknown as { scene?: Scene }
    if (holder.scene !== scene) { painter.current.p.upload(scene); holder.scene = scene }
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const w = width ?? Math.max(300, Math.round(canvas.clientWidth * ratio)), h = height ?? Math.round((w * 2) / 3)
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    painter.current.p.paint(shown, ceiling, outlines)
  }, [scene, shown, ceiling, outlines])

  useEffect(() => {
    render()
    const again = () => render()
    window.addEventListener('resize', again)
    return () => window.removeEventListener('resize', again)
  }, [render])

  // the graphics are handed back when the picture is closed (a browser only allows a few at once)
  useEffect(() => () => { const held = painter.current; if (held) setTimeout(() => { if (!held.canvas.isConnected) held.p.release() }, 0) }, [])

  const step = useCallback((forward: number, side = 0) => { if (scene) setCam(c => (c ? walk(c, scene.floor, forward, side) : c)) }, [scene])
  const turn = (by: number) => setCam(c => (c ? { ...c, yaw: c.yaw + by } : c))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); return }
      if ((e.target as HTMLElement | null)?.closest?.('input, select, textarea')) return
      if (e.key === 'ArrowLeft') { e.preventDefault(); turn(-Math.PI / 18) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); turn(Math.PI / 18) }
      else if (e.key === 'ArrowUp') { e.preventDefault(); step(0.25) }
      else if (e.key === 'ArrowDown') { e.preventDefault(); step(-0.25) }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })
  // the mouse wheel walks, without scrolling the window behind
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const wheel = (e: WheelEvent) => { e.preventDefault(); step(e.deltaY < 0 ? 0.2 : -0.2) }
    canvas.addEventListener('wheel', wheel, { passive: false })
    return () => canvas.removeEventListener('wheel', wheel)
  })

  const fileName = entry ? ('3d view ' + entry.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.png' : '3d-view.png'
  /** the picture at full size, then the screen as it was */
  const picture = () => new Promise<Blob>((ok, bad) => {
    const canvas = canvasRef.current
    if (!canvas || noGraphics) { bad(new Error('there is no picture to save')); return }
    render(SAVE_W, SAVE_H)
    canvas.toBlob(b => { render(); if (b) ok(b); else bad(new Error('the picture could not be made')) }, 'image/png')
  })
  async function save() {
    try {
      const blob = await picture()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = fileName
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
      setSaid('Saved to your downloads as ' + fileName)
    } catch (e) { setSaid('Could not save the picture: ' + (e instanceof Error ? e.message : 'unknown error')) }
  }
  async function copy() {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': picture() })])
      setSaid('Copied. Paste it where you want it (Ctrl+V).')
    } catch { setSaid('This browser would not copy the picture. Use Save picture instead.') }
  }

  const body = (
    <div role="dialog" aria-modal="true" aria-label="3D view" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 100002, background: 'rgba(15,23,42,0.62)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14 }}>
      <div style={{ width: 'min(1240px, 100%)', maxHeight: '96vh', overflow: 'auto', background: '#fff', color: INK, borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,0.4)', padding: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
          <strong style={{ fontSize: 15 }}>3D view</strong>
          {entry && <select aria-label="Which room" value={entry.key} onChange={e => { setKey(e.target.value); setSaid('') }} style={{ ...field, maxWidth: 280 }}>{rooms.map(r => <option key={r.key} value={r.key}>{r.name}</option>)}</select>}
          <button type="button" style={{ ...btn, marginLeft: 'auto' }} onClick={onClose}>Close ✕</button>
        </div>

        {loading ? <div style={{ padding: 40, textAlign: 'center', color: DIM }}>Working out the rooms…</div>
          : !entry || !scene ? <div style={{ padding: 40, textAlign: 'center', color: DIM }}>The 3D view needs a room. Set the scale and draw walls that close a space, or draw a room with the 🏠 Rooms tool, then open it again.</div>
          : (
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <div style={{ flex: '1 1 640px', minWidth: 0 }}>
                {noGraphics ? <div style={{ padding: 40, textAlign: 'center', color: DIM, border: '1px solid #cbd5e1', borderRadius: 8 }}>This browser cannot draw 3D (its graphics are switched off). Try another browser, or use the ▥ Wall view.</div>
                  : <canvas ref={canvasRef} data-testid="room-3d-canvas" style={{ width: '100%', aspectRatio: '3 / 2', display: 'block', borderRadius: 8, border: '1px solid #cbd5e1', cursor: 'grab', touchAction: 'none' }}
                      onPointerDown={e => { drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId) }}
                      onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
                      onPointerMove={e => {
                        const from = drag.current
                        if (!from) return
                        const dx = e.clientX - from.x, dy = e.clientY - from.y
                        const box = e.currentTarget.getBoundingClientRect()
                        drag.current = { x: e.clientX, y: e.clientY }
                        setCam(c => (c ? { ...c, yaw: c.yaw - (dx / box.width) * ((c.fov * Math.PI) / 180), shift: Math.min(1.1, Math.max(-0.9, c.shift - (dy / box.height) * 2)) } : c))
                      }} />}
                <div style={{ fontSize: 11.5, color: DIM, marginTop: 6, lineHeight: 1.5 }}>
                  Drag the picture to look round. Walk with the mouse wheel or the arrow keys. Step outside the room and the wall in your way disappears.
                </div>
              </div>

              <div style={{ flex: '0 1 280px', minWidth: 240, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {shown && (
                  <>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Where you stand</div>
                      <StandPlan scene={scene} cam={shown} onStand={(p, toward) => setCam(c => {
                        if (!c) return c
                        const items = scene.items.length ? scene.items.map(i => i.centre) : scene.floor
                        const aim = toward ?? { x: items.reduce((s, q) => s + q.x, 0) / items.length, z: items.reduce((s, q) => s + q.z, 0) / items.length }
                        return { ...c, x: p.x, z: p.z, yaw: Math.atan2(aim.z - p.z, aim.x - p.x) }
                      })} />
                      <div style={{ fontSize: 11, color: DIM, marginTop: 3 }}>Press where you want to stand, and drag the way you want to look.</div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" style={btn} onClick={() => { if (!views.length) return; viewAt.current = (viewAt.current + 1) % views.length; setCam(c => (c ? { ...c, ...views[viewAt.current], shift: DEFAULT_CAMERA.shift } : c)) }}>⟳ Next viewpoint</button>
                      <button type="button" style={btn} onClick={() => step(0.3)} aria-label="Walk forward">▲</button>
                      <button type="button" style={btn} onClick={() => step(-0.3)} aria-label="Walk back">▼</button>
                    </div>
                    <label style={{ ...lab, flexDirection: 'column', alignItems: 'stretch', gap: 2 }}>
                      <span>Eye height {Math.round(shown.eye * 1000)} mm</span>
                      <input aria-label="Eye height" type="range" min={500} max={Math.round(scene.heightM * 1000) - 50} step={50} value={Math.round(shown.eye * 1000)} onChange={e => setCam(c => (c ? { ...c, eye: +e.target.value / 1000 } : c))} />
                    </label>
                    <label style={{ ...lab, flexDirection: 'column', alignItems: 'stretch', gap: 2 }}>
                      <span>Width of view {Math.round(shown.fov)}°</span>
                      <input aria-label="Width of view" type="range" min={55} max={110} step={1} value={shown.fov} onChange={e => setCam(c => (c ? { ...c, fov: +e.target.value } : c))} />
                    </label>
                    <div style={{ display: 'flex', gap: 14 }}>
                      <label style={{ ...lab, cursor: 'pointer' }}><input type="checkbox" style={{ width: 'auto' }} checked={ceiling} onChange={e => setCeiling(e.target.checked)} /> Ceiling</label>
                      <label style={{ ...lab, cursor: 'pointer' }}><input type="checkbox" style={{ width: 'auto' }} checked={outlines} onChange={e => setOutlines(e.target.checked)} /> Outlines</label>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" disabled={noGraphics} style={{ ...btn, background: '#1565c0', borderColor: '#1565c0', color: '#fff', fontWeight: 700 }} onClick={save}>⬇ Save picture</button>
                      <button type="button" disabled={noGraphics} style={btn} onClick={copy}>📋 Copy picture</button>
                    </div>
                    {said && <div role="status" style={{ fontSize: 12, color: DIM }}>{said}</div>}
                  </>
                )}
                <div style={{ fontSize: 11.5, color: DIM, lineHeight: 1.5 }}>
                  {scene.items.length === 0 ? 'No symbols stand in this room yet: place them with the 🛋 Symbols tool. ' : ''}
                  A simple model to show the layout, not a photo or a working drawing. It shows doors, windows and the 🛋 Symbols; things placed with the kitchen, plumbing or electrics tools are not shown. Wall height {Math.round(scene.heightM * 1000)} mm.
                </div>
              </div>
            </div>
          )}
      </div>
    </div>
  )
  return typeof document === 'undefined' ? null : createPortal(body, document.body)
}
