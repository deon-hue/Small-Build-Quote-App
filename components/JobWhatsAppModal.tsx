'use client'

/**
 * A job's WhatsApp group chat, added from the phone's "Export chat": the messages in date order with their photos, a search, and a spreadsheet of them.
 * For the office only. It reads and writes files in the job's own storage folder (lib/whatsapp-import.ts); nothing here reaches the client portal.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import MovableBox from './MovableBox'
import { showUrlDocument } from '@/lib/open-document'
import { loadChat, importExport, removeChat, type ChatStore, type ImportPreview, type JobChat } from '@/lib/whatsapp-import'
import { supabaseChatStore } from '@/lib/whatsapp-store'
import { chatCsv, extOf, MIME, type ChatMessage } from '@/lib/whatsapp-chat'

const SHOW = 200
const COLOURS = ['#0f766e', '#1d4ed8', '#9333ea', '#b45309', '#be123c', '#15803d', '#0369a1', '#7c2d12']

const dayWords = (at: string) => new Date(at.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const shortDay = (at: string) => new Date(at.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const isPicture = (name: string) => (MIME[extOf(name)] ?? '').startsWith('image/') && extOf(name) !== 'heic'

interface Props {
  jobId: string
  title: string
  onClose: () => void
  /** where the chat is kept; only a test gives its own */
  store?: ChatStore
}

export default function JobWhatsAppModal({ jobId, title, onClose, store: given }: Props) {
  const store = useMemo(() => given ?? supabaseChatStore(createClient(), jobId), [given, jobId])
  const fileRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [chat, setChat] = useState<JobChat | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [done, setDone] = useState('')
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(SHOW)
  const [help, setHelp] = useState(false)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e))

  useEffect(() => {
    let live = true
    loadChat(store).then(c => { if (live) setChat(c) }).catch(e => { if (live) fail(e) })
    return () => { live = false }
  }, [store])

  const all = useMemo(() => chat?.messages ?? [], [chat])
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = words.length ? all.filter(m => { const s = `${m.who} ${m.text} ${m.media?.name ?? ''}`.toLowerCase(); return words.every(w => s.includes(w)) }) : all
  const visible = found.slice(Math.max(0, found.length - shown))
  const people = useMemo(() => [...new Set(all.filter(m => !m.system).map(m => m.who))], [all])

  // links for the pictures on screen only
  const need = visible.flatMap(m => (m.media?.path && isPicture(m.media.name) && !urls[m.media.path] ? [m.media.path] : []))
  const needKey = need.join('|')
  useEffect(() => {
    if (!need.length) return
    let live = true
    store.urls(need).then(u => { if (live && Object.keys(u).length) setUrls(prev => ({ ...prev, ...u })) }).catch(() => {})
    return () => { live = false }
  }, [needKey, store]) // eslint-disable-line react-hooks/exhaustive-deps

  // open at the newest message, and stay there while pictures load and grow the list, unless the person has scrolled up
  const stick = useRef(true)
  const toEnd = () => { const el = listRef.current; if (el && stick.current) el.scrollTop = el.scrollHeight }
  useEffect(() => { stick.current = true; toEnd() }, [chat])

  function ask(p: ImportPreview): boolean {
    const who = p.people.slice(0, 6).join(', ') + (p.people.length > 6 ? ` and ${p.people.length - 6} more` : '')
    const lines = [
      `${p.from}`,
      `${p.total} messages, ${shortDay(p.first)} to ${shortDay(p.last)}`,
      who ? `From: ${who}` : '',
      '',
      p.unrelated ? 'WARNING: none of these are in the chat already on this job. Is this the right group for this job?' : '',
      p.added ? `Add ${p.added} new message${p.added === 1 ? '' : 's'} to “${title}”?` : `No new messages. Check for any missing photos and save to “${title}”?`,
    ]
    return window.confirm(lines.filter((l, i) => l || i === 3).join('\n'))
  }

  async function add(files: File[]) {
    if (!files.length || busy) return
    setError(''); setDone('')
    try {
      const r = await importExport(store, files, ask, setBusy)
      if (r.cancelled) return
      setBusy('Loading…')
      setChat(await loadChat(store))
      setShown(SHOW); setQuery('')
      setDone([
        `${r.added} new message${r.added === 1 ? '' : 's'} added`,
        `${r.saved} ${r.saved === 1 ? 'photo or file' : 'photos or files'} saved`,
        r.missing ? `${r.missing} not in the export (export again with media to add them)` : '',
        r.tooBig ? `${r.tooBig} too big to keep (over 50 MB)` : '',
        r.failed ? `${r.failed} did not upload: add the same export again` : '',
      ].filter(Boolean).join(' · '))
    } catch (e) { fail(e) } finally { setBusy('') }
  }

  async function open(path: string, name: string) {
    setError('')
    try {
      const data = await store.get(path)
      const mime = MIME[extOf(name)] ?? 'application/octet-stream'
      const url = URL.createObjectURL(new Blob([data], { type: mime }))
      if (mime.startsWith('image/') || mime === 'application/pdf') { if (showUrlDocument(url, { title: name, mime })) return }
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (e) { fail(e) }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([chatCsv(all)], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `WhatsApp - ${title.replace(/[\\/:*?"<>|]+/g, ' ')}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }

  async function removeAll() {
    if (!window.confirm(`Remove the whole WhatsApp chat (${all.length} messages and its photos) from “${title}”? This cannot be undone. Your phone's chat is not touched.`)) return
    setError(''); setDone(''); setBusy('Removing…')
    try { await removeChat(store); setChat(await loadChat(store)); setDone('The chat was removed from this job.') } catch (e) { fail(e) } finally { setBusy('') }
  }

  function media(m: ChatMessage) {
    if (m.omitted) return <div style={{ fontStyle: 'italic', color: '#94a3b8' }}>Photo or file not included in the export</div>
    if (!m.media) return null
    const { name, path } = m.media
    if (!path) return <div style={{ fontStyle: 'italic', color: '#94a3b8' }}>📎 {name} (not saved)</div>
    if (isPicture(name) && urls[path]) {
      return (
        <button type="button" onClick={() => open(path, name)} title={name} style={{ display: 'block', border: 'none', background: 'none', padding: 0, cursor: 'zoom-in', margin: '4px 0' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={urls[path]} alt={name} onLoad={toEnd} style={{ display: 'block', maxWidth: 220, maxHeight: 220, borderRadius: 6 }} />
        </button>
      )
    }
    return <button type="button" onClick={() => open(path, name)} style={{ ...btn, marginTop: 4 }}>📎 {name}</button>
  }

  let day = ''
  return (
    <div style={overlay}>
      <MovableBox resizable style={panel}>
        <div data-drag-handle style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '12px 16px', borderBottom: '1px solid #e2e8f0', cursor: 'move' }}>
          <div style={{ fontWeight: 700, fontSize: 15, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>💬 WhatsApp · {title}</div>
          <button type="button" onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#94a3b8' }}>×</button>
        </div>

        <div style={{ padding: '10px 16px', borderBottom: '1px solid #e2e8f0', display: 'grid', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input ref={fileRef} type="file" multiple style={{ display: 'none' }} onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void add(f) }} />
            <button type="button" disabled={!!busy || !chat} onClick={() => fileRef.current?.click()} style={{ ...btn, background: '#15803d', color: '#fff', border: 'none', opacity: busy || !chat ? 0.6 : 1 }}>＋ Add chat export</button>
            <button type="button" onClick={() => setHelp(h => !h)} style={{ ...btn, border: 'none', color: '#2a7090' }}>How do I export?</button>
            <span style={{ fontSize: 11, color: '#64748b', marginLeft: 'auto' }}>Office only. Your client cannot see this.</span>
          </div>
          {help && (
            <div style={{ fontSize: 12, color: '#334155', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 6, padding: '8px 10px', lineHeight: 1.6 }}>
              <b>iPhone:</b> open the group, tap its name, Export Chat, Attach Media, Save to Files. Then add that zip file here.<br />
              <b>Android:</b> open the group, ⋮, More, Export chat, Include media, and save the files. Then add them all here at once.<br />
              Do it every week or so: only the new messages are added, and very long chats are cut short by WhatsApp. A group with Advanced chat privacy switched on cannot be exported.
            </div>
          )}
          {busy && <div role="status" style={{ fontSize: 12, color: '#0369a1' }}>{busy} Keep this window open.</div>}
          {done && <div role="status" style={{ fontSize: 12, color: '#15803d' }}>✓ {done}</div>}
          {error && <div role="alert" style={{ fontSize: 12, color: '#b91c1c' }}>⚠ {error}</div>}
          {all.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input value={query} onChange={e => { setQuery(e.target.value); setShown(SHOW) }} placeholder="Search the chat…" aria-label="Search the chat"
                style={{ flex: '1 1 160px', minWidth: 0, padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 13 }} />
              <button type="button" onClick={download} style={btn}>⬇ Spreadsheet</button>
              <button type="button" onClick={removeAll} disabled={!!busy} style={{ ...btn, color: '#b91c1c' }}>Remove chat</button>
              <div style={{ flexBasis: '100%', fontSize: 11, color: '#64748b' }}>
                {words.length ? `${found.length} of ${all.length} messages match` : `${all.length} messages, ${shortDay(all[0].at)} to ${shortDay(all[all.length - 1].at)} · ${people.length} ${people.length === 1 ? 'person' : 'people'}`}
                {chat?.imports.length ? ` · last added ${shortDay(chat.imports[chat.imports.length - 1].at)}` : ''}
              </div>
            </div>
          )}
        </div>

        <div ref={listRef} onScroll={e => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60 }} style={{ flex: 1, overflowY: 'auto', padding: '8px 16px 16px', background: '#f6f3ee' }}>
          {!chat && !error && <div style={empty}>Loading…</div>}
          {chat && all.length === 0 && <div style={empty}>No chat on this job yet. Export the group from your phone, then press “Add chat export”.</div>}
          {found.length > visible.length && (
            <div style={{ textAlign: 'center', margin: 6 }}>
              <button type="button" onClick={() => setShown(n => n + SHOW)} style={btn}>Show earlier messages ({found.length - visible.length})</button>
            </div>
          )}
          {visible.map((m, i) => {
            const newDay = m.at.slice(0, 10) !== day
            day = m.at.slice(0, 10)
            return (
              <React.Fragment key={found.length - visible.length + i}>
                {newDay && <div style={{ textAlign: 'center', margin: '12px 0 6px', fontSize: 11, fontWeight: 700, color: '#64748b' }}>{dayWords(m.at)}</div>}
                {m.system ? (
                  <div style={{ textAlign: 'center', fontSize: 11, color: '#94a3b8', margin: '4px 0' }}>{m.text}</div>
                ) : (
                  <div style={{ background: '#fff', borderRadius: 8, padding: '6px 10px', margin: '4px 0', maxWidth: 520, boxShadow: '0 1px 1px rgba(0,0,0,0.08)', fontSize: 13 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                      <b style={{ color: COLOURS[Math.max(0, people.indexOf(m.who)) % COLOURS.length], fontSize: 12 }}>{m.who}</b>
                      <span style={{ marginLeft: 'auto', fontSize: 10, color: '#94a3b8' }}>{m.at.slice(11, 16)}</span>
                    </div>
                    {media(m)}
                    {m.text && <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.text}</div>}
                  </div>
                )}
              </React.Fragment>
            )
          })}
        </div>
      </MovableBox>
    </div>
  )
}

const overlay: React.CSSProperties = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }
const panel: React.CSSProperties = { background: '#fff', color: '#1e293b', borderRadius: 12, width: '100%', maxWidth: 720, height: '88vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.3)', overflow: 'hidden' }
const btn: React.CSSProperties = { padding: '6px 12px', border: '1px solid #d1d5db', borderRadius: 7, background: '#fff', color: '#374151', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }
const empty: React.CSSProperties = { textAlign: 'center', color: '#94a3b8', fontSize: 13, padding: '40px 20px' }
