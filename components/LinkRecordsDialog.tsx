'use client'

// "Link records" on the Contacts page: older leads that should be contacts, then older quotes and jobs to link to their contact (lib/contact-backfill.ts).
// Certain ones arrive ticked; nothing changes until a button is pressed, and what was just linked can be undone while the window is open.

import { useEffect, useMemo, useState } from 'react'
import { useApp } from '@/contexts/AppContext'
import { createClient } from '@/lib/supabase/client'
import { linkRows, leadContactRows, hiddenFrom, type LinkRow, type TidyLead } from '@/lib/contact-backfill'
import { contactFromLead, shouldMakeContact } from '@/lib/contacts-from-leads'
import type { Client } from '@/lib/types'

const box: React.CSSProperties = { border: '1px solid #dde1e5', borderRadius: 8, overflow: 'hidden', marginBottom: 12 }
const row: React.CSSProperties = { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '8px 12px', borderBottom: '1px solid #eef0f2', fontSize: 12.5 }
// the app's form styles make every input and label full width and upper case: not wanted for a tick beside a line
const tick: React.CSSProperties = { width: 16, height: 16, flex: '0 0 16px', margin: 0, padding: 0 }
const btn = (on: boolean): React.CSSProperties => ({ padding: '8px 16px', borderRadius: 6, border: 'none', fontWeight: 700, fontSize: 13, cursor: on ? 'pointer' : 'default', background: on ? '#1f2937' : '#cbd5e1', color: '#fff' })

export default function LinkRecordsDialog({ onClose }: { onClose: () => void }) {
  const { quotes, jobs, clients, addClient, setContactLink } = useApp()
  const [leads, setLeads] = useState<TidyLead[] | null>(null)
  const [leadError, setLeadError] = useState('')
  const [leadTicks, setLeadTicks] = useState<Record<string, boolean>>({})
  const [choice, setChoice] = useState<Record<string, string>>({})
  const [ticks, setTicks] = useState<Record<string, boolean>>({})
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [done, setDone] = useState<LinkRow[]>([])

  useEffect(() => {
    let live = true
    createClient().from('quote_requests').select('*').order('created_at', { ascending: false }).limit(1000).then(({ data, error }) => {
      if (!live) return
      if (error) setLeadError(`The leads could not be read: ${error.message}`)
      setLeads((data ?? []) as TidyLead[])
    })
    return () => { live = false }
  }, [])

  const leadList = useMemo(() => (leads ? leadContactRows(leads, clients) : []), [leads, clients])
  const rows = useMemo(() => linkRows(quotes, jobs, clients), [quotes, jobs, clients])
  const sorted = useMemo(() => [...rows].sort((a, b) => Number(b.certain) - Number(a.certain) || a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind)), [rows])
  const customers = useMemo(() => clients.filter(c => (c.clientType || 'client') === 'client').sort((a, b) => a.name.localeCompare(b.name)), [clients])

  const key = (r: LinkRow) => `${r.kind}:${r.id}`
  const chosenFor = (r: LinkRow) => choice[key(r)] ?? r.suggested
  const tickedRow = (r: LinkRow) => !!chosenFor(r) && (ticks[key(r)] ?? r.certain)
  const leadTicked = (id: string, worked: boolean, blocked: string) => !blocked && (leadTicks[id] ?? worked)
  const toAdd = leadList.filter(l => leadTicked(l.id, l.worked, l.blocked))
  const toLink = rows.filter(tickedRow)
  // two leads from the same person make one contact, so the button counts people rather than ticks
  const people = toAdd.reduce<Client[]>((have, l) => (shouldMakeContact(l.lead, have) ? [...have, { ...contactFromLead(l.lead), id: l.id } as Client] : have), clients).length - clients.length
  const label = (c: Client) => `${c.name}${c.email ? ` (${c.email})` : ' (no email)'}`

  async function addContacts() {
    setBusy('leads'); setMsg('')
    const have: Client[] = [...clients]
    let added = 0, failed = 0
    for (const l of toAdd) {
      if (!shouldMakeContact(l.lead, have)) continue   // two leads from the same person make one contact
      try { have.push(await addClient(contactFromLead(l.lead))); added++ } catch { failed++ }
    }
    setBusy('')
    setMsg(`${added} contact${added === 1 ? '' : 's'} added.${failed ? ` ${failed} could not be added.` : ''}`)
  }

  async function link() {
    setBusy('link'); setMsg('')
    const made: LinkRow[] = []
    let failed = 0
    for (const r of toLink) {
      if (await setContactLink(r.kind, r.id, chosenFor(r))) made.push(r); else failed++
    }
    setDone(prev => [...prev, ...made])
    setBusy('')
    setMsg(`${made.length} record${made.length === 1 ? '' : 's'} linked.${failed ? ` ${failed} could not be saved (has supabase/contact-link.sql been run?).` : ''}`)
  }

  async function undo() {
    setBusy('undo'); setMsg('')
    const left: LinkRow[] = []
    for (const r of done) if (!(await setContactLink(r.kind, r.id, null))) left.push(r)
    // what was undone comes back to the list unticked, so it is not linked again by accident
    setTicks(prev => ({ ...prev, ...Object.fromEntries(done.map(r => [key(r), false])) }))
    setDone(left)
    setBusy('')
    setMsg(left.length ? `${left.length} could not be undone.` : 'Undone.')
  }

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget && !busy) onClose() }}>
      <div role="dialog" aria-label="Link records" style={{ background: '#fff', color: '#1f2937', borderRadius: 10, width: 'min(860px, 96vw)', maxHeight: '92vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.25)' }}>
        <div className="form-modal-hd">
          <div>
            <div style={{ fontWeight: 700, fontSize: 17 }}>Link records</div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Nothing changes until you press a button. Nothing is renamed or deleted.</div>
          </div>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose} disabled={!!busy}>×</button>
        </div>
        <div style={{ padding: 16, overflowY: 'auto', flex: 1 }}>
          {msg && <div role="status" style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 6, padding: '8px 12px', marginBottom: 12, fontSize: 13 }}>{msg}</div>}
          {leadError && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 6, padding: '8px 12px', marginBottom: 12, fontSize: 13 }}>{leadError}</div>}

          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>1. Older leads that are not contacts yet</div>
          <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>Ones you have worked on are ticked. Leave spam unticked.</div>
          {!leads ? <div style={{ fontSize: 13, marginBottom: 12 }}>Looking…</div> : leadList.length === 0 ? <div style={{ fontSize: 13, marginBottom: 12 }}>None.</div> : (
            <>
              <div style={box} data-testid="tidy-leads">
                {leadList.map(l => (
                  <label key={l.id} style={{ ...row, cursor: l.blocked ? 'default' : 'pointer', textTransform: 'none', letterSpacing: 0, fontWeight: 400, color: '#1f2937', margin: 0 }}>
                    <input type="checkbox" style={tick} checked={leadTicked(l.id, l.worked, l.blocked)} disabled={!!l.blocked || !!busy} onChange={e => setLeadTicks(p => ({ ...p, [l.id]: e.target.checked }))} />
                    <strong>{l.lead.client_name}</strong>
                    <span style={{ color: '#64748b' }}>{l.lead.client_email || l.lead.client_phone}</span>
                    {l.blocked && <span style={{ color: '#92400e' }}>{l.blocked}</span>}
                  </label>
                ))}
              </div>
              <button type="button" style={btn(toAdd.length > 0 && !busy)} disabled={!toAdd.length || !!busy} onClick={addContacts}>{busy === 'leads' ? 'Adding…' : `Add ${people} contact${people === 1 ? '' : 's'}`}</button>
            </>
          )}

          <div style={{ fontWeight: 700, fontSize: 14, margin: '20px 0 4px' }}>2. Quotes and jobs not linked to a contact</div>
          <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>Certain ones are ticked. For the others, choose the contact if you know who it is, or leave them.</div>
          {sorted.length === 0 ? <div style={{ fontSize: 13 }}>Everything is linked.</div> : (
            <div style={box} data-testid="tidy-records">
              {sorted.map(r => {
                const chosen = clients.find(c => c.id === chosenFor(r))
                const likely = r.likely.map(id => customers.find(c => c.id === id)).filter((c): c is Client => !!c)
                const note = choice[key(r)] === undefined ? r.note : ''
                const hides = hiddenFrom(r, chosen)
                return (
                  <div key={key(r)} style={row}>
                    <input type="checkbox" style={tick} aria-label={`Link ${r.kind} for ${r.name}`} checked={tickedRow(r)} disabled={!chosenFor(r) || !!busy} onChange={e => setTicks(p => ({ ...p, [key(r)]: e.target.checked }))} />
                    <span style={{ minWidth: 0, flex: '1 1 240px' }}>
                      <span style={{ color: '#64748b' }}>{r.kind === 'quote' ? 'Quote' : 'Job'}</span> <strong>{r.name || '(no name)'}</strong>
                      <span style={{ display: 'block', color: '#64748b', fontSize: 11.5 }}>{[r.title, r.email].filter(Boolean).join(' · ')}</span>
                      {note && <span style={{ display: 'block', color: '#92400e', fontSize: 11.5 }}>{note}</span>}
                      {hides && <span style={{ display: 'block', color: '#b91c1c', fontSize: 11.5, fontWeight: 600 }}>{hides}</span>}
                      {r.kind === 'job' && chosen && !chosen.email && <span style={{ display: 'block', color: '#92400e', fontSize: 11.5 }}>That contact has no email, so the job will not show in a portal</span>}
                    </span>
                    <select aria-label={`Contact for ${r.name}`} value={chosenFor(r)} disabled={!!busy} style={{ flex: '1 1 220px', maxWidth: 340, padding: '5px 6px', fontSize: 12.5 }}
                      onChange={e => {
                        const id = e.target.value
                        setChoice(p => ({ ...p, [key(r)]: id }))
                        // picking a contact ticks the row, unless it would take the job out of someone's portal: that one has to be ticked by hand
                        setTicks(p => ({ ...p, [key(r)]: !!id && !hiddenFrom(r, clients.find(c => c.id === id)) }))
                      }}>
                      <option value="">Leave unlinked</option>
                      {likely.length > 0 && <optgroup label="Likely">{likely.map(c => <option key={c.id} value={c.id}>{label(c)}</option>)}</optgroup>}
                      <optgroup label="All contacts">{customers.filter(c => !r.likely.includes(c.id)).map(c => <option key={c.id} value={c.id}>{label(c)}</option>)}</optgroup>
                    </select>
                  </div>
                )
              })}
            </div>
          )}
        </div>
        <div className="form-modal-ft" style={{ gap: 8, flexWrap: 'wrap' }}>
          {done.length > 0 && <button type="button" className="btn-sm btn-outline" disabled={!!busy} onClick={undo}>{busy === 'undo' ? 'Undoing…' : `Undo the ${done.length} just linked`}</button>}
          <div style={{ flex: 1 }} />
          <button type="button" className="btn-sm btn-outline" disabled={!!busy} onClick={onClose}>Close</button>
          <button type="button" style={btn(toLink.length > 0 && !busy)} disabled={!toLink.length || !!busy} onClick={link}>{busy === 'link' ? 'Linking…' : `Link ${toLink.length} record${toLink.length === 1 ? '' : 's'}`}</button>
        </div>
      </div>
    </div>
  )
}
