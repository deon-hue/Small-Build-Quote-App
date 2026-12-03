'use client'

/**
 * Quick Quote
 *
 * Streamlined quote creation:
 *   1. Customer details (name required; address, email, phone optional)
 *   2. Job type
 *   3. Brief notes → AI writes scope of works
 *   4. Add one or more items, each with its own cost + markup %
 *   5. Save → single "Project Works / Lump Sum" phase quote
 *
 * No phase breakdown is generated. Cost tracking works via the lump phase's
 * own `miscItems` (QuoteMiscItem[]) — each item's sell is derived as
 * cost × (1+markupPct/100); calcPhaseSell/calcPhase sum them generically.
 */

import { useState } from 'react'
import { useApp } from '@/contexts/AppContext'
import { JOB_TYPES, fmt, uid } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { linkOpenLeadForCustomer } from '@/lib/leads-db'
import ScopeChat from '@/components/ScopeChat'
import QuoteAttachments from '@/components/QuoteAttachments'
import QuickQuoteItemsEditor, { quickItemsTotals } from '@/components/QuickQuoteItemsEditor'
import { reassignQuoteDocuments, reassignDraftDocuments } from '@/lib/quote-documents'
import type { QuoteDocument, QuoteMiscItem } from '@/lib/types'
import ScopeEditor from '@/components/ScopeEditor'
import ScopeContradictionWarning from '@/components/ScopeContradictionWarning'
import { NewClientModal, clientAddressBlock } from '@/components/NewClientModal'
import { useLeadOptions } from '@/components/useLeadOptions'
import LeadPickRows from '@/components/LeadPickRows'
import { filterLeadOptions, type LeadOption } from '@/lib/lead-options'
import type { Client } from '@/lib/types'

let itemId = 1000

export default function QuickQuotePage() {
  const { clients, addQuote, upsertClientFromQuote, loading } = useApp()
  const router = useRouter()
  const [attachments, setAttachments] = useState<QuoteDocument[]>([])
  // Per-session key so a brand-new, not-yet-saved quote's attachments never collide with
  // a different abandoned draft's — see lib/quote-documents.ts.
  const [draftKey] = useState(() => 'draft-' + uid())

  // ── Customer ──────────────────────────────────────────────────────────────
  const [custName,  setCustName]  = useState('')
  const [custAddr,  setCustAddr]  = useState('')
  const [custEmail, setCustEmail] = useState('')
  const [custPhone, setCustPhone] = useState('')
  const [clientSearch, setClientSearch] = useState('')
  const leadOpts = useLeadOptions(clients)   // the leads, offered below the clients
  const [clientDrop,   setClientDrop]   = useState(false)
  const [newClientOpen, setNewClientOpen] = useState(false)   // the 'Add a new client' pop-up
  const [contactSaved, setContactSaved] = useState(false)

  // ── Job ───────────────────────────────────────────────────────────────────
  const [jobType, setJobType] = useState('Rear Extension')
  const [jobTitle, setJobTitle] = useState('')
  const [notes,   setNotes]   = useState('')   // user's brief description (optional)

  // ── AI scope ──────────────────────────────────────────────────────────────
  const [scope,           setScope]           = useState('')
  const [generatingScope, setGeneratingScope] = useState(false)
  const [scopeGenerated,  setScopeGenerated]  = useState(false)

  // ── Pricing ───────────────────────────────────────────────────────────────
  const [items, setItems] = useState<QuoteMiscItem[]>([])
  const [vatOn, setVatOn] = useState(true)

  // ── UI state ──────────────────────────────────────────────────────────────
  const [saving,   setSaving]   = useState(false)
  const [error,    setError]    = useState('')
  const [showChat, setShowChat] = useState(false)

  // ── Derived numbers ───────────────────────────────────────────────────────
  const { totalCost: costNum, totalSell: sellNum } = quickItemsTotals(items)

  const canSave = !!(custName.trim() && scope.trim() && items.length > 0 && sellNum !== 0)

  // ── Client autocomplete ───────────────────────────────────────────────────
  const customers = clients
    .filter(c => !c.clientType || c.clientType === 'client')
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))

  const filteredClients = clientSearch.trim()
    ? customers.filter(c => {
        const q = clientSearch.toLowerCase()
        return (c.name || '').toLowerCase().includes(q)
          || (c.email || '').toLowerCase().includes(q)
      })
    : customers

  const filteredLeads = filterLeadOptions(leadOpts, clientSearch)
  function selectLead(l: LeadOption) {
    setCustName(l.name); setCustEmail(l.email); setCustPhone(l.phone); setCustAddr(l.address)
    setClientDrop(false); setClientSearch('')
  }
  function selectClient(cid: string) {
    const c = clients.find(x => x.id === cid)
    if (!c) return
    setCustName(c.name || '')
    setCustEmail(c.email || '')
    setCustPhone(c.phone || '')
    setCustAddr(c.address || '')
    setClientDrop(false)
    setClientSearch('')
  }

  // a client who is not in the list is added in the pop-up (what is typed so far is filled in) and then fills these boxes
  function clientAdded(c: Client) {
    setCustName(c.name || ''); setCustEmail(c.email || ''); setCustPhone(c.phone || '')
    setCustAddr(clientAddressBlock(c) || custAddr)
    setNewClientOpen(false); setClientDrop(false); setClientSearch('')
    setContactSaved(true)
    setTimeout(() => setContactSaved(false), 3000)
  }

  const clientNameIsNew = custName.trim().length > 0 &&
    !clients.some(c => (c.name || '').toLowerCase() === custName.trim().toLowerCase())

  // ── Generate scope ────────────────────────────────────────────────────────
  async function generateScope() {
    setGeneratingScope(true)
    setError('')
    try {
      const res = await fetch('/api/generate-scope', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          jobType,
          address: custAddr,
          phases:  notes ? [notes] : [],
        }),
      })
      const data = await res.json()
      if (data.scope) {
        setScope(data.scope)
        setScopeGenerated(true)
      } else {
        setError('Could not generate scope — check your API key in Company Setup.')
      }
    } catch {
      setError('Failed to generate scope. Check your connection.')
    } finally {
      setGeneratingScope(false)
    }
  }

  // ── Save ──────────────────────────────────────────────────────────────────
  async function handleSave() {
    if (!canSave) return
    if (sellNum > 0 && costNum >= sellNum) {
      const ok = confirm(
        `Your estimated cost (${fmt(costNum)}) is ≥ your sell price (${fmt(sellNum)}) — no profit margin.\n\nContinue anyway?`
      )
      if (!ok) return
    }
    setSaving(true)
    setError('')
    try {
      const customer = { name: custName.trim(), address: custAddr.trim(), email: custEmail.trim(), phone: custPhone.trim() }

      const lumpPhase = {
        id: ++itemId,
        phase: 'Lump Sum',
        parentPhase: 'Project Works',
        items: [],
        miscItems: items,
        estimatorItems: [],
        useEstimator:   false as const,
      }

      const newQuote = await addQuote({
        status:         'pending',
        jobType,
        title:          jobTitle,
        markup:         0,
        vatIncluded:    vatOn,
        scope,
        photo:          '',
        convertedToJob: false,
        lastEdited:     '',
        customer,
        phases:         [lumpPhase],
        quoteSource:    'quick',
      })
      await upsertClientFromQuote(customer, newQuote.id)
      await linkOpenLeadForCustomer(createClient(), customer, newQuote.id)
      if (attachments.length) await reassignQuoteDocuments(createClient(), attachments.map(a => a.id), newQuote.id)
      await reassignDraftDocuments(createClient(), draftKey, newQuote.id)
      alert(`Quick quote saved! Reference: ${newQuote.ref}`)
      router.push('/quotes')
    } catch (err) {
      // Supabase errors are plain objects (PostgrestError), not Error instances —
      // `err instanceof Error` misses them and hides the real reason. Pull `.message`
      // off anything error-shaped before falling back to the generic text.
      const msg = err instanceof Error ? err.message
        : (err && typeof err === 'object' && 'message' in err) ? String((err as { message: unknown }).message)
        : 'Failed to save quote.'
      setError(msg)
      console.error('Quick quote save failed:', err)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div style={{ padding: 40, color: 'var(--muted)' }}>Loading…</div>

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: '8px 0 48px' }}>

      {/* ── Page header ── */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <span style={{ fontSize: 22 }}>⚡</span>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--ink)' }}>Quick Quote</h1>
          <span style={{ fontSize: 11, background: '#f0f4f8', color: '#64748b', border: '1px solid #e2e8f0', borderRadius: 20, padding: '2px 10px', fontWeight: 600 }}>
            Lump Sum
          </span>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', lineHeight: 1.6 }}>
          AI writes the scope of works — you enter one sell price and estimated cost. No phase breakdown needed.
        </p>
      </div>

      {/* ── Section 1: Customer ── */}
      <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 10, padding: '20px 24px', marginBottom: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8', marginBottom: 14 }}>
          Customer Details
        </div>

        {/* Client picker */}
        <div style={{ marginBottom: 12, position: 'relative' }}>
          <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }}>
            Search existing clients
          </label>
          <input
            value={clientSearch}
            onChange={e => { setClientSearch(e.target.value); setClientDrop(true) }}
            onFocus={() => setClientDrop(true)}
            placeholder="Type a name or email…"
            style={{ width: '100%', padding: '8px 10px', fontSize: 13, boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 6, fontFamily: 'inherit' }}
          />
          {clientDrop && (
            <div style={{ position: 'absolute', zIndex: 100, top: '100%', left: 0, right: 0, background: '#fff', border: '1px solid var(--border)', borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,0.1)', maxHeight: 220, overflowY: 'auto', marginTop: 2 }}>
              {filteredClients.map(c => (
                <div
                  key={c.id}
                  onClick={() => selectClient(c.id)}
                  style={{ padding: '9px 14px', cursor: 'pointer', fontSize: 13, borderBottom: '1px solid #f0f0f0' }}
                  onMouseEnter={e => (e.currentTarget.style.background = '#f8faf2')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                  <span style={{ fontWeight: 600 }}>{c.name}</span>
                  {c.email && <span style={{ color: 'var(--muted)', marginLeft: 8, fontSize: 12 }}>{c.email}</span>}
                </div>
              ))}
              <LeadPickRows leads={filteredLeads} onPick={selectLead} />
              <div
                onClick={() => { setClientDrop(false); setNewClientOpen(true) }}
                style={{ padding: '9px 14px', fontSize: 13, fontWeight: 600, color: '#16a34a', background: '#f0fdf4', cursor: 'pointer', borderTop: '1px solid #bbf7d0' }}
              >
                ＋ Add {clientSearch.trim() ? <>&ldquo;{clientSearch.trim()}&rdquo; as a </> : 'a '}new client
              </div>
              <div
                onClick={() => setClientDrop(false)}
                style={{ padding: '7px 14px', fontSize: 11, color: 'var(--muted)', cursor: 'pointer', textAlign: 'center', borderTop: '1px solid #f0f0f0' }}
              >
                Close
              </div>
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }}>
              Client Name <span style={{ color: '#e74c3c' }}>*</span>
            </label>
            <input
              value={custName}
              onChange={e => setCustName(e.target.value)}
              placeholder="Full name"
              style={{ width: '100%', padding: '8px 10px', fontSize: 13, boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 6, fontFamily: 'inherit' }}
            />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }}>Email</label>
            <input
              type="email"
              value={custEmail}
              onChange={e => setCustEmail(e.target.value)}
              placeholder="client@email.com"
              style={{ width: '100%', padding: '8px 10px', fontSize: 13, boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 6, fontFamily: 'inherit' }}
            />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }}>Site Address</label>
            <input
              value={custAddr}
              onChange={e => setCustAddr(e.target.value)}
              placeholder="123 Main Street…"
              style={{ width: '100%', padding: '8px 10px', fontSize: 13, boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 6, fontFamily: 'inherit' }}
            />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }}>Phone</label>
            <input
              value={custPhone}
              onChange={e => setCustPhone(e.target.value)}
              placeholder="07…"
              style={{ width: '100%', padding: '8px 10px', fontSize: 13, boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 6, fontFamily: 'inherit' }}
            />
          </div>
        </div>
        {contactSaved && (
          <div style={{ marginTop: 10, fontSize: 12, color: '#16a34a', fontWeight: 600 }}>✓ Contact saved</div>
        )}
        {clientNameIsNew && !contactSaved && (
          <button type="button" onClick={() => setNewClientOpen(true)}
            style={{ marginTop: 10, padding: '6px 14px', fontSize: 12, fontWeight: 600, color: '#16a34a', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 6, cursor: 'pointer' }}>
            ＋ Add &ldquo;{custName}&rdquo; as a new client
          </button>
        )}
        {newClientOpen && (
          <NewClientModal
            prefill={{ name: clientSearch.trim() || custName, email: custEmail, phone: custPhone, address: custAddr }}
            addedFrom="quote"
            onClose={() => setNewClientOpen(false)}
            onCreated={clientAdded}
          />
        )}
      </div>

      {/* ── Section 2: Job ── */}
      <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 10, padding: '20px 24px', marginBottom: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8', marginBottom: 14 }}>
          Job Details
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }}>Job Title</label>
          <input
            value={jobTitle}
            onChange={e => setJobTitle(e.target.value)}
            placeholder="Give the job a name — carries over to the job once converted"
            style={{ width: '100%', padding: '8px 10px', fontSize: 13, boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 6, fontFamily: 'inherit' }}
          />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }}>Job Type</label>
            <select
              value={jobType}
              onChange={e => setJobType(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 6, outline: 'none', fontFamily: 'inherit' }}
            >
              {JOB_TYPES.map(t => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 5 }}>
              Brief Description <span style={{ fontWeight: 400, color: 'var(--muted)' }}>(optional — helps AI)</span>
            </label>
            <input
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. single-storey rear extension, open plan kitchen-diner…"
              style={{ width: '100%', padding: '8px 10px', fontSize: 13, boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 6, fontFamily: 'inherit' }}
            />
          </div>
        </div>
      </div>

      {/* ── Section 3: Scope ── */}
      <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 10, padding: '20px 24px', marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8' }}>
            Scope of Works <span style={{ color: '#e74c3c' }}>*</span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => setShowChat(true)}
              style={{
                padding: '6px 14px', fontSize: 12, fontWeight: 600, borderRadius: 6, border: 'none',
                background: '#2b3a2b', color: '#fff',
                cursor: 'pointer', fontFamily: 'inherit',
                display: 'flex', alignItems: 'center', gap: 6,
              }}
            >
              💬 Chat with AI
            </button>
            <button
              onClick={generateScope}
              disabled={generatingScope}
              style={{
                padding: '6px 14px', fontSize: 12, fontWeight: 600, borderRadius: 6,
                border: '1.5px solid #7c3aed', background: 'transparent', color: '#7c3aed',
                cursor: generatingScope ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
                display: 'flex', alignItems: 'center', gap: 6,
                opacity: generatingScope ? 0.6 : 1,
              }}
            >
              {generatingScope ? '⏳ Writing…' : '✦ Quick Generate'}
            </button>
          </div>
        </div>

        {!scope && !generatingScope && (
          <div style={{ color: 'var(--muted)', fontSize: 12, marginBottom: 10, fontStyle: 'italic' }}>
            <strong style={{ color: '#2b3a2b' }}>💬 Chat with AI</strong> — have a conversation to build the perfect scope. Supports voice &amp; plan uploads.
            <br />
            <strong style={{ color: '#7c3aed' }}>✦ Quick Generate</strong> — instant one-shot scope from your job type and description above.
          </div>
        )}

        {scopeGenerated && scope && (
          <div style={{ background: '#f5f0ff', border: '1px solid #ddd6fe', borderRadius: 6, padding: '8px 12px', fontSize: 11, color: '#6d28d9', marginBottom: 10, fontWeight: 600 }}>
            ✦ AI-generated — review and edit below if needed
          </div>
        )}

        <ScopeEditor
          value={scope}
          onChange={v => { setScope(v); setScopeGenerated(false) }}
          minHeight={88}
          placeholder="Describe the scope of works for this project…"
        />
        <ScopeContradictionWarning scope={scope} />
      </div>

      {/* ── Section 3b: Attachments ── */}
      <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 10, padding: '20px 24px', marginBottom: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8', marginBottom: 14 }}>
          Attachments
        </div>
        <QuoteAttachments quoteId={draftKey} attachments={attachments} onAttachmentsChange={setAttachments} customer={{ name: custName, email: custEmail, phone: custPhone }} />
      </div>

      {/* ── Section 4: Pricing ── */}
      <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 10, padding: '20px 24px', marginBottom: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#94a3b8', marginBottom: 14 }}>
          Pricing
        </div>

        <QuickQuoteItemsEditor items={items} onChange={setItems} vatOn={vatOn} />

        {/* VAT toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, fontWeight: 500 }}>
            <input
              type="checkbox"
              checked={vatOn}
              onChange={e => setVatOn(e.target.checked)}
              style={{ width: 16, height: 16, cursor: 'pointer' }}
            />
            Add VAT (20%) to the quote total
          </label>
        </div>
      </div>

      {/* ── Error ── */}
      {error && (
        <div style={{ background: '#fff0f0', border: '1px solid #ffb0b0', borderRadius: 8, padding: '12px 16px', fontSize: 13, color: '#c00', marginBottom: 16 }}>
          ⚠ {error}
        </div>
      )}

      {/* ── Validation hint ── */}
      {!canSave && (
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12 }}>
          Required:
          {!custName.trim() && <span style={{ marginLeft: 8 }}>✗ client name</span>}
          {!scope.trim() && <span style={{ marginLeft: 8 }}>✗ scope of works</span>}
          {items.length === 0 && <span style={{ marginLeft: 8 }}>✗ at least one item</span>}
          {items.length > 0 && sellNum === 0 && <span style={{ marginLeft: 8 }}>✗ sell price</span>}
        </div>
      )}

      {/* ── Actions ── */}
      <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
        <button
          className="btn-sm btn-outline"
          onClick={() => router.push('/quotes')}
          disabled={saving}
          style={{ padding: '10px 20px', fontSize: 13 }}
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          disabled={!canSave || saving}
          style={{
            padding: '10px 28px', fontSize: 13, fontWeight: 700, borderRadius: 6, border: 'none',
            background: canSave && !saving ? '#2b3a2b' : '#aaa',
            color: '#fff',
            cursor: canSave && !saving ? 'pointer' : 'not-allowed',
            fontFamily: 'inherit',
            display: 'flex', alignItems: 'center', gap: 7,
            opacity: canSave && !saving ? 1 : 0.7,
          }}
        >
          {saving ? '⏳ Saving…' : '⚡ Save Quick Quote'}
        </button>
      </div>

      {/* ── AI Scope Chat modal ── */}
      {showChat && (
        <ScopeChat
          quoteId={draftKey}
          customer={{ name: custName, email: custEmail, phone: custPhone }}
          onFilesChanged={docs => setAttachments(prev => { const have = new Set(prev.map(a => a.id)); const add = docs.filter(d => !have.has(d.id)); return add.length ? [...prev, ...add] : prev })}
          jobType={jobType}
          address={custAddr}
          phases={[]}
          liveScope={scope}
          onInsert={text => {
            setScope(text)
            setScopeGenerated(true)
          }}
          onClose={() => setShowChat(false)}
          // No onBuildEstimate — Quick Quote doesn't generate phases
        />
      )}
    </div>
  )
}
