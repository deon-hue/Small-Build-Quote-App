'use client'

/**
 * The "Xero account" chooser on a document: type to find an account by name or number, with the ones you usually use at the top
 * (this supplier's, your starred favourites, then the most used on recent bills: lib/account-picker.ts). The list is drawn into the
 * page body so the scrolling window it sits in never cuts it off.
 */

import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { pickerSections, type BillUse, type PickAccount } from '@/lib/account-picker'

const STARS = 'sbc_xero_fav_accounts'
const KEEP_MS = 10 * 60 * 1000

// what Xero said about recent bills, kept for a few minutes so going through a pile of documents does not ask each time
let cache: { at: number; bills: BillUse[] } | null = null
let asking: Promise<BillUse[]> | null = null

function loadBills(): Promise<BillUse[]> {
  if (cache && Date.now() - cache.at < KEEP_MS) return Promise.resolve(cache.bills)
  asking ??= fetch('/api/xero/account-usage')
    .then(r => (r.ok ? r.json() : null))
    .then((d: { bills?: BillUse[] } | null) => {
      if (!d?.bills) return []
      cache = { at: Date.now(), bills: d.bills }
      return d.bills
    })
    .catch(() => [])
    .finally(() => { asking = null })
  return asking
}

/** A bill just published counts straight away, without waiting for Xero to be asked again. */
export function noteAccountUsed(supplier: string, code: string) {
  if (cache && code) cache = { at: cache.at, bills: [{ supplier, codes: [code] }, ...cache.bills] }
}

function readStars(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(STARS) || '[]')
    return Array.isArray(v) ? v.filter((x: unknown): x is string => typeof x === 'string') : []
  } catch { return [] }
}

interface Props {
  accounts: PickAccount[]
  /** the account code chosen, '' = use the category defaults */
  value: string
  onChange: (code: string) => void
  supplier: string
  style?: React.CSSProperties
}

const NONE = '— use category defaults —'

export default function XeroAccountPicker({ accounts, value, onChange, supplier, style }: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [hi, setHi] = useState(0)
  const [bills, setBills] = useState<BillUse[]>(() => cache?.bills ?? [])
  const [stars, setStars] = useState<string[]>([])
  const [rect, setRect] = useState<{ left: number; top: number; bottom: number; width: number; maxH: number; flip: boolean } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    loadBills().then(b => { if (live) setBills(b) })
    return () => { live = false }
  }, [])

  const chosen = accounts.find(a => a.code === value)
  const sections = open ? pickerSections(accounts, { query, favourites: stars, bills, supplier }) : []
  // "use category defaults" is the first choice unless something is being searched for
  const flat: string[] = [...(query.trim() ? [] : ['']), ...sections.flatMap(s => s.rows.map(a => a.code))]

  function openList() {
    const r = btnRef.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.min(Math.max(r.width, 360), window.innerWidth - 16)
    const below = window.innerHeight - r.bottom - 12, above = r.top - 12
    const flip = below < 300 && above > below
    setRect({ left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), top: r.bottom + 2, bottom: window.innerHeight - r.top + 2, width, maxH: Math.max(180, Math.min(440, flip ? above : below)), flip })
    setStars(readStars())
    setQuery('')
    setHi(0)
    setOpen(true)
  }
  function pick(code: string) { onChange(code); setOpen(false); btnRef.current?.focus() }
  function star(code: string) {
    const next = stars.includes(code) ? stars.filter(c => c !== code) : [...stars, code]
    setStars(next)
    try { localStorage.setItem(STARS, JSON.stringify(next)) } catch { /* storage can be blocked: the stars just do not last */ }
  }

  // close on a press elsewhere, or when the window behind the list moves
  useEffect(() => {
    if (!open) return
    const inside = (t: EventTarget | null) => t instanceof Node && (boxRef.current?.contains(t) || btnRef.current?.contains(t))
    const onDown = (e: Event) => { if (!inside(e.target)) setOpen(false) }
    const onScroll = (e: Event) => { if (!inside(e.target)) setOpen(false) }
    const shut = () => setOpen(false)
    document.addEventListener('mousedown', onDown, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', shut)
    return () => { document.removeEventListener('mousedown', onDown, true); window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', shut) }
  }, [open])

  // keep the highlighted row in view when moving with the arrow keys
  useEffect(() => {
    if (open) listRef.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [hi, open])

  function keys(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(flat.length - 1, h + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (flat[hi] !== undefined) pick(flat[hi]) }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); btnRef.current?.focus() }
    else if (e.key === 'Tab') setOpen(false)
  }

  let n = query.trim() ? -1 : 0
  return (
    <>
      <button ref={btnRef} type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => (open ? setOpen(false) : openList())}
        style={{ ...style, display: 'flex', alignItems: 'center', gap: 6, background: '#fff', color: '#1e293b', cursor: 'pointer', textAlign: 'left' }}>
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{chosen ? `${chosen.code} — ${chosen.name}` : NONE}</span>
        <span aria-hidden style={{ fontSize: 9, color: '#64748b' }}>▾</span>
      </button>
      {open && rect && typeof document !== 'undefined' && createPortal(
        <div ref={boxRef} style={{ position: 'fixed', left: rect.left, width: rect.width, maxHeight: rect.maxH, top: rect.flip ? undefined : rect.top, bottom: rect.flip ? rect.bottom : undefined, zIndex: 99999, display: 'flex', flexDirection: 'column', background: '#fff', color: '#1e293b', border: '1px solid #cbd5e1', borderRadius: 8, boxShadow: '0 8px 28px rgba(0,0,0,0.25)', fontSize: 12.5 }}>
          <input autoFocus value={query} onChange={e => { setQuery(e.target.value); setHi(0) }} onKeyDown={keys} placeholder="Type a name or number…" aria-label="Search accounts"
            style={{ margin: 8, width: 'calc(100% - 16px)', boxSizing: 'border-box', padding: '7px 9px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 13 }} />
          <div ref={listRef} role="listbox" style={{ overflowY: 'auto', overscrollBehavior: 'contain', paddingBottom: 4 }}>
            {!query.trim() && (
              <div data-i={0} role="option" aria-selected={!value} onClick={() => pick('')} onMouseEnter={() => setHi(0)}
                style={{ padding: '6px 12px', cursor: 'pointer', background: hi === 0 ? '#e0f2fe' : 'transparent', color: '#475569' }}>{NONE}</div>
            )}
            {sections.map(s => (
              <div key={s.title}>
                <div style={{ position: 'sticky', top: 0, background: '#f1f5f9', padding: '4px 12px', fontSize: 10, fontWeight: 700, letterSpacing: 0.5, textTransform: 'uppercase', color: '#475569', borderTop: '1px solid #e2e8f0', borderBottom: '1px solid #e2e8f0' }}>{s.title}</div>
                {s.rows.map(a => {
                  const i = ++n
                  const starred = stars.includes(a.code)
                  return (
                    <div key={a.code} data-i={i} role="option" aria-selected={a.code === value} onClick={() => pick(a.code)} onMouseEnter={() => setHi(i)}
                      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 6px 3px 12px', cursor: 'pointer', background: i === hi ? '#e0f2fe' : 'transparent', fontWeight: a.code === value ? 700 : 400 }}>
                      <span style={{ flex: 1 }}>{a.code} — {a.name}</span>
                      <button type="button" onClick={e => { e.stopPropagation(); star(a.code) }} aria-pressed={starred} aria-label={`${starred ? 'Remove' : 'Add'} ${a.name} ${starred ? 'from' : 'to'} favourites`} title={starred ? 'Remove from favourites' : 'Add to favourites'}
                        style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: 15, lineHeight: 1, padding: '3px 6px', color: starred ? '#d97706' : '#cbd5e1' }}>{starred ? '★' : '☆'}</button>
                    </div>
                  )
                })}
              </div>
            ))}
            {sections.length === 0 && <div style={{ padding: '8px 12px', color: '#64748b' }}>No account matches that.</div>}
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
