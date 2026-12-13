'use client'

import { showUrlDocument } from '@/lib/open-document'
import NumInput from '@/components/NumInput'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { SupabaseClient } from '@supabase/supabase-js'
import { signedDocUrl, allocateDocument } from '@/lib/job-costs'
import { useApp } from '@/contexts/AppContext'
import type { InboxDocument, JobCostCategory, PaymentStatus, BillLineItem, VariationLineItem } from '@/lib/types'
import type { ExtractedCostLine } from '@/lib/doc-extract/types'
import { useRouter } from 'next/navigation'
import DocumentPreviewPane from './DocumentPreviewPane'
import { findDuplicates, thingsFromXero, type DupThing, type DupMatch } from '@/lib/duplicate-docs'
import { fmtDate } from '@/lib/utils'
import { NewClientModal } from './NewClientModal'

interface JobOption { id: string; label: string }
interface Props {
  doc: InboxDocument; jobs: JobOption[]; userId: string; onClose: () => void; onSaved: () => void
  /** every document, bill and job cost, to spot a double-up (lib/duplicate-docs.ts) */
  things: DupThing[]
  /** a key: "that one is not the same as this"; null: forget what was said for this document */
  onNotDuplicate: (key: string | null) => void
}
type XeroLook = { state: 'ok' | 'not-connected' | 'failed' | 'looking'; records: Parameters<typeof thingsFromXero>[0] }

async function lookInXero(number: string, date: string): Promise<XeroLook> {
  if (!number && !date) return { state: 'ok', records: [] }
  try {
    const r = await fetch(`/api/check-duplicate?${new URLSearchParams({ number, date })}`)
    const d = await r.json() as Partial<XeroLook>
    return { state: d.state ?? 'failed', records: d.records ?? [] }
  } catch { return { state: 'failed', records: [] } }
}

const CATS: { value: JobCostCategory; label: string; emoji: string }[] = [
  { value: 'labour', label: 'Labour', emoji: '🔨' },
  { value: 'materials', label: 'Materials', emoji: '📦' },
  { value: 'plant', label: 'Plant', emoji: '🚜' },
  { value: 'subcontractors', label: 'Subcontractors', emoji: '👷' },
  { value: 'other', label: 'Other', emoji: '📋' },
]
const PAYMENTS: PaymentStatus[] = ['unknown', 'unpaid', 'partial', 'paid']
const fmt = (n: number) => `£${(n || 0).toFixed(2)}`

function initialLines(ex: Record<string, unknown> | null | undefined): ExtractedCostLine[] {
  const raw = ex as Record<string, unknown> | null
  const arr = raw && Array.isArray(raw.lines) ? raw.lines as Record<string, unknown>[] : []
  if (arr.length) {
    return arr.map(l => ({
      description: String(l.description ?? ''),
      costCategory: (CATS.some(c => c.value === l.costCategory) ? l.costCategory : 'materials') as JobCostCategory,
      netAmount: Number(l.netAmount) || 0,
      vatAmount: Number(l.vatAmount) || 0,
      grossAmount: Number(l.grossAmount) || 0,
    }))
  }
  const gross = Number(raw?.grossAmount) || 0
  const vat = Number(raw?.vatAmount) || 0
  const net = Number(raw?.netAmount) || (gross ? +(gross - vat).toFixed(2) : 0)
  return [{ description: String(raw?.description ?? ''), costCategory: (raw?.costCategory as JobCostCategory) || 'materials', netAmount: net, vatAmount: vat, grossAmount: gross }]
}

export default function DocumentReviewModal({ doc, jobs, userId, onClose: onCloseProp, onSaved, things, onNotDuplicate }: Props) {
  const sb = createClient()
  const { addBill, updateBill, bills, clients, addVariation } = useApp()
  const ex = doc.extraction ?? {}
  const [url, setUrl] = useState<string | null>(null)
  const extractedSupplier = String((ex as Record<string, unknown>).supplier ?? '')
  const [supplierId, setSupplierId] = useState(() => {
    if (!extractedSupplier) return ''
    const match = clients.find(c => c.name.toLowerCase() === extractedSupplier.toLowerCase())
    return match?.id ?? ''
  })
  const [supplier, setSupplier] = useState(extractedSupplier)
  const [docDate, setDocDate] = useState(String((ex as Record<string, unknown>).docDate ?? ''))
  const [docNumber, setDocNumber] = useState(String((ex as Record<string, unknown>).docNumber ?? ''))
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(((ex as Record<string, unknown>).paymentStatus as PaymentStatus) || 'unknown')
  const [dueDate, setDueDate] = useState(String((ex as Record<string, unknown>).dueDate ?? ''))
  const [lines, setLines] = useState<ExtractedCostLine[]>(() => initialLines(ex))
  const [jobId, setJobId] = useState(doc.jobId ?? '')
  const [busy, setBusy] = useState(false)
  const [xeroBusy, setXeroBusy] = useState(false)
  const [xeroError, setXeroError] = useState<string | null>(null)
  const [xeroStatusLocked, setXeroStatusLocked] = useState(false)
  const [billCreated, setBillCreated] = useState(() => bills.some(b => b.documentId === doc.id))

  const [xeroAccounts, setXeroAccounts] = useState<Array<{ code: string; name: string; type: string }>>([])
  const [xeroAccount, setXeroAccount] = useState('')
  const [subContracts, setSubContracts] = useState<Array<{ id: string; contactName: string; description: string; jobLabel: string }>>([])
  const [linkSubId, setLinkSubId] = useState('')
  const [linkedSub, setLinkedSub] = useState<{ id: string; contactName: string } | null>(null)
  const [linkBusy, setLinkBusy] = useState(false)

  // "Save as subcontractor fixed quote": makes the fixed quote (under that subcontractor, with this document attached) and files the document,
  // with no bill or job cost, because a quote is not money owed. The payment stages are then added on the Subcontractors page.
  const router = useRouter()
  const [fqOpen, setFqOpen] = useState(false)
  const [fqContactId, setFqContactId] = useState('')
  const [fqDesc, setFqDesc] = useState('')
  const [fqAmount, setFqAmount] = useState('')
  const [fqBusy, setFqBusy] = useState(false)
  const [fqError, setFqError] = useState('')
  const [fqDone, setFqDone] = useState<{ contactName: string; amount: number } | null>(null)
  // once a fixed quote has been made the document is filed, so closing the window must refresh the inbox like Save does
  const onClose = () => (fqDone ? onSaved() : onCloseProp())

  // Link to existing bill
  const [linkBillId, setLinkBillId] = useState('')
  const [linkBillBusy, setLinkBillBusy] = useState(false)
  const linkedBill = bills.find(b => b.documentId === doc.id) ?? null
  const linkableBills = bills.filter(b => !b.documentId && b.status !== 'paid')

  const isAllocated = doc.status === 'allocated'
  const isPdf = doc.mimeType === 'application/pdf'

  useEffect(() => {
    signedDocUrl(sb, doc.storagePath).then(setUrl)

    // Load Xero chart of accounts silently
    fetch('/api/xero/accounts')
      .then(r => r.ok ? r.json() : null)
      .then((d: { accounts?: Array<{ code: string; name: string; type: string }> } | null) => {
        if (d?.accounts?.length) setXeroAccounts(d.accounts)
      })
      .catch(() => {})

  }, [doc.storagePath]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    async function loadSubContracts() {
      const { data: scs } = await sb.from('sub_contracts')
        .select('id, contact_id, description, job_id, quote_document_id')
        .eq('user_id', userId)
        .eq('status', 'active')
      if (!scs) return
      setSubContracts(scs.map(c => ({
        id: c.id as string,
        contactName: clients.find(cl => cl.id === c.contact_id)?.name ?? '—',
        description: (c.description as string) ?? '',
        jobLabel: jobs.find(j => j.id === c.job_id)?.label ?? '',
      })))
      const already = scs.find(c => c.quote_document_id === doc.id)
      if (already) setLinkedSub({ id: already.id as string, contactName: clients.find(cl => cl.id === already.contact_id)?.name ?? '—' })
    }
    loadSubContracts()
  }, [doc.id, userId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function linkToSubContract() {
    if (!linkSubId) return
    setLinkBusy(true)
    await sb.from('sub_contracts').update({ quote_document_id: doc.id }).eq('id', linkSubId)
    const c = subContracts.find(c => c.id === linkSubId)
    if (c) setLinkedSub({ id: c.id, contactName: c.contactName })
    setLinkSubId('')
    setLinkBusy(false)
  }

  async function unlinkSubContract() {
    if (!linkedSub) return
    setLinkBusy(true)
    await sb.from('sub_contracts').update({ quote_document_id: null }).eq('id', linkedSub.id)
    setLinkedSub(null)
    setLinkBusy(false)
  }

  function openFixedQuote() {
    const net = lines.reduce((a, l) => a + (Number(l.netAmount) || 0), 0)
    const gross = lines.reduce((a, l) => a + (Number(l.grossAmount) || 0), 0)
    const byName = clients.find(c => (c.clientType === 'subcontractor' || c.clientType === 'supplier') && c.name.trim().toLowerCase() === supplier.trim().toLowerCase())
    setFqContactId(supplierId && clients.some(c => c.id === supplierId) ? supplierId : (byName?.id ?? ''))
    setFqDesc((lines[0]?.description || '').trim() || String((ex as Record<string, unknown>).description ?? '').trim() || '')
    setFqAmount(String(+(net || gross).toFixed(2) || ''))
    setFqError(''); setFqOpen(true)
  }

  async function createFixedQuote() {
    if (!fqContactId) { setFqError('Choose the subcontractor.'); return }
    if (!fqDesc.trim()) { setFqError('Add a short description of the work.'); return }
    const amount = Number(fqAmount)
    if (!(amount > 0)) { setFqError('Enter the quoted amount.'); return }
    setFqBusy(true); setFqError('')
    const { data, error } = await sb.from('sub_contracts').insert({
      user_id: userId, contact_id: fqContactId, job_id: jobId || null, type: 'fixed',
      description: fqDesc.trim(), rate_type: null, rate_amount: null, quoted_amount: amount,
      notes: 'From an emailed quote' + (docNumber ? ' (ref ' + docNumber + ')' : ''), status: 'active', quote_document_id: doc.id,
    }).select('id').single()
    if (error || !data) { setFqBusy(false); setFqError('Could not save the fixed quote: ' + (error?.message ?? 'unknown error')); return }
    // file the document under the job (when chosen) and take it out of the inbox: no bill, no job cost
    await sb.from('job_documents').update({ job_id: jobId || null, status: 'archived', updated_at: new Date().toISOString() }).eq('id', doc.id)
    const name = clients.find(c => c.id === fqContactId)?.name ?? 'the subcontractor'
    setLinkedSub({ id: data.id as string, contactName: name })
    setFqDone({ contactName: name, amount })
    setFqOpen(false); setFqBusy(false)
  }

  async function linkToBill() {
    if (!linkBillId) return
    const bill = bills.find(b => b.id === linkBillId)
    if (!bill) return
    setLinkBillBusy(true)
    try {
      await updateBill({ ...bill, documentId: doc.id })
      await sb.from('job_documents').update({ status: 'allocated' }).eq('id', doc.id)
      onSaved()
    } finally {
      setLinkBillBusy(false)
    }
  }

  async function unlinkFromBill() {
    if (!linkedBill) return
    setLinkBillBusy(true)
    try {
      await updateBill({ ...linkedBill, documentId: undefined })
      await sb.from('job_documents').update({ status: 'unallocated' }).eq('id', doc.id)
      onSaved()
    } finally {
      setLinkBillBusy(false)
    }
  }

  // a supplier added from this form (the name read off the document, or typed, is filled in): saved in Contacts, then chosen
  const [addingSupplier, setAddingSupplier] = useState(false)

  function handleContactChange(id: string) {
    setSupplierId(id)
    if (id) {
      const c = clients.find(ct => ct.id === id)
      if (c) setSupplier(c.name)
    }
  }

  function updateLine(i: number, patch: Partial<ExtractedCostLine>) {
    setLines(prev => prev.map((l, idx) => {
      if (idx !== i) return l
      const ln = { ...l, ...patch }
      if (patch.netAmount !== undefined || patch.vatAmount !== undefined) ln.grossAmount = +(ln.netAmount + ln.vatAmount).toFixed(2)
      else if (patch.grossAmount !== undefined && ln.netAmount === 0 && ln.vatAmount === 0) {
        ln.vatAmount = +(ln.grossAmount - ln.grossAmount / 1.2).toFixed(2)
        ln.netAmount = +(ln.grossAmount - ln.vatAmount).toFixed(2)
      }
      return ln
    }))
  }
  const addLine = () => setLines(p => [...p, { description: '', costCategory: 'materials', netAmount: 0, vatAmount: 0, grossAmount: 0, chargeToClient: false }])
  const removeLine = (i: number) => setLines(p => p.filter((_, idx) => idx !== i))
  const total = lines.reduce((s, l) => s + l.grossAmount, 0)

  async function buildAndAddBill(xeroBillId?: string) {
    const catMap: Record<JobCostCategory, BillLineItem['category']> = {
      labour: 'labour', materials: 'materials', plant: 'plant',
      subcontractors: 'labour', other: 'other',
    }
    let lineCounter = 0
    const billLines: BillLineItem[] = lines.map(ln => ({
      id: ++lineCounter,
      desc: ln.description || supplier || 'Subcontractor work',
      category: catMap[ln.costCategory] ?? 'labour',
      amount: ln.grossAmount,
    }))
    const labour    = billLines.filter(l => l.category === 'labour').reduce((s, l) => s + l.amount, 0)
    const materials = billLines.filter(l => l.category === 'materials').reduce((s, l) => s + l.amount, 0)
    const plant     = billLines.filter(l => l.category === 'plant').reduce((s, l) => s + l.amount, 0)
    const other     = billLines.filter(l => l.category === 'other').reduce((s, l) => s + l.amount, 0)
    const subtotal  = labour + materials + plant + other
    await addBill({
      supplierId: supplierId || '', supplierName: supplier || doc.fileName,
      jobId: jobId || '',
      billDate: docDate || new Date().toISOString().split('T')[0],
      dueDate: dueDate || '',
      description: docNumber ? `Invoice ${docNumber}` : supplier || 'Subcontractor invoice',
      lineItems: billLines,
      labourAmount: labour, materialsAmount: materials, plantAmount: plant, otherAmount: other,
      subtotal, cisRate: 0, cisDeduction: 0, totalPayable: subtotal,
      status: xeroBillId ? 'approved' : 'draft',
      notes: docNumber ? `Receipt / invoice #${docNumber}` : '',
      syncToXero: !!xeroBillId,
      xeroBillId,
      documentId: doc.id,
    })
    setBillCreated(true)
  }

// Allocation is valid when every line can resolve to a job
  const allLinesHaveJob = lines.every(l => l.jobId || jobId)

  // ── Is this already in? Checked against what is on screen, so a corrected number or amount is checked again ──
  const own = things.find(t => t.docId === doc.id)
  const target: DupThing = {
    key: `doc:${doc.id}`, docId: doc.id, where: [],
    facts: [{ supplier, number: docNumber.trim(), date: docDate, gross: +total.toFixed(2) }],
    fileName: doc.fileName, fileSize: doc.fileSize,
    xeroIds: own?.xeroIds ?? [], notDuplicate: own?.notDuplicate ?? [],
  }
  const matchesWith = (x: XeroLook): DupMatch[] => findDuplicates(target, [...things, ...thingsFromXero(x.records, things)])
  const [xero, setXero] = useState<XeroLook>({ state: 'looking', records: [] })
  useEffect(() => {
    let live = true
    const t = setTimeout(() => { lookInXero(docNumber.trim(), docDate).then(x => { if (live) setXero(x) }) }, 600)
    return () => { live = false; clearTimeout(t) }
  }, [docNumber, docDate])
  const matches = matchesWith(xero)
  const ignored = target.notDuplicate.length

  async function allocate(publishToXero = false, forceNew = false) {
    if (!publishToXero && !allLinesHaveJob) return
    // ask before anything is saved or sent ("Push as new bill" has been through this already)
    if (publishToXero && !forceNew) {
      setBusy(true)
      const found = matchesWith(await lookInXero(docNumber.trim(), docDate))
      setBusy(false)
      if (found.length) {
        const list = found.slice(0, 4).map(x => `• ${x.reason}: ${[x.facts.supplier, x.facts.number && '#' + x.facts.number, x.facts.gross ? fmt(x.facts.gross) : ''].filter(Boolean).join(' ')} (${x.thing.where.join(', ')})`).join('\n')
        if (!confirm(`This may already be entered:\n\n${list}\n\nSend it to Xero anyway?`)) return
      }
    }
    setBusy(true)
    setXeroError(null)
    setXeroStatusLocked(false)
    try {
      if (allLinesHaveJob) {
        await allocateDocument(sb, userId, doc, jobId, { supplier, docDate, docNumber, paymentStatus }, lines)
      }

      // Create a draft variation for each job that has expense (EXP) lines
      const expenseLines = lines.filter(l => l.chargeToClient && (l.jobId || jobId))
      if (expenseLines.length > 0) {
        const byJob = new Map<string, typeof expenseLines>()
        for (const ln of expenseLines) {
          const j = ln.jobId || jobId
          if (!byJob.has(j)) byJob.set(j, [])
          byJob.get(j)!.push(ln)
        }
        let itemId = 0
        for (const [varJobId, varLines] of byJob) {
          const items: VariationLineItem[] = varLines.map(ln => ({
            id: ++itemId,
            itemType: ln.costCategory as VariationLineItem['itemType'],
            desc: ln.description || supplier || 'Expense',
            qty: 1, unit: 'item', rate: ln.grossAmount, notes: '',
          }))
          const total = items.reduce((s, i) => s + i.rate, 0)
          await addVariation(varJobId, {
            title: `Expense: ${supplier || docNumber || doc.fileName}`,
            description: docNumber ? `Invoice ${docNumber}${docDate ? ` dated ${docDate}` : ''}` : '',
            status: 'draft', items, markup: 0, vatIncluded: false, total,
            notes: '', locked: false,
            clientApprovedAt: null, clientApprovedBy: null,
            clientRejectedAt: null, clientRejectionReason: null, sentAt: null,
          })
        }
      }

      if (!publishToXero) { onSaved(); return }

      setXeroBusy(true)
      try {
        const res = await fetch('/api/xero/push-doc-bill', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            documentId: doc.id, supplier, supplierId: supplierId || undefined,
            docDate, docNumber, lines,
            fileName: doc.fileName, storagePath: doc.storagePath, mimeType: doc.mimeType,
            xeroAccountCode: xeroAccount || undefined,
            forceNew: forceNew || undefined,
          }),
        })
        const d = await res.json() as { xeroBillId?: string; error?: string; statusLocked?: boolean }
        if (!res.ok || d.error) {
          setXeroError(d.error || 'Failed to publish to Xero')
          if (d.statusLocked) setXeroStatusLocked(true)
        } else {
          if (!billCreated && d.xeroBillId) await buildAndAddBill(d.xeroBillId)
          await sb.from('job_documents').update({ status: 'archived' }).eq('id', doc.id)
          onSaved()
        }
      } finally { setXeroBusy(false) }
    } finally { setBusy(false) }
  }

  async function archive() {
    setBusy(true)
    try {
      await sb.from('job_documents').update({ status: 'archived' }).eq('id', doc.id)
      onSaved()
    } finally { setBusy(false) }
  }

  const isBusy = busy || xeroBusy

  return (
    <div style={overlay} onClick={onClose}>
      <div style={panel} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 18px', borderBottom: '1px solid #e2e8f0' }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>
            Review document{isAllocated ? ' (allocated)' : ''}
            {doc.xeroBillId && <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 99, background: '#dcfce7', color: '#166534' }}>✓ Xero</span>}
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#94a3b8' }}>×</button>
        </div>

        <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
          {/* Preview — multi-page, zoom & grab-to-pan */}
          <DocumentPreviewPane url={url} isPdf={isPdf} fileName={doc.fileName} />

          {/* Details */}
          <div style={{ flex: '1 1 55%', padding: 16, overflowY: 'auto', borderLeft: '1px solid #e2e8f0' }}>
            {url && <a href={url} target="_blank" rel="noreferrer" style={{ fontSize: 11, color: '#2a7090' }}>↗ Open original in new tab</a>}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, margin: '10px 0' }}>
              <Field label="Contact / Supplier">
                <select style={inp} value={supplierId} onChange={e => handleContactChange(e.target.value)}>
                  <option value="">— Select contact —</option>
                  {[...clients].sort((a, b) => a.name.localeCompare(b.name)).map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                {!supplierId && (
                  <input style={{ ...inp, marginTop: 4 }} placeholder="Or type name" value={supplier} onChange={e => setSupplier(e.target.value)} />
                )}
                <button type="button" onClick={() => setAddingSupplier(true)} style={{ background: 'none', border: 'none', padding: 0, marginTop: 4, color: '#15803d', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>＋ Add {!supplierId && supplier.trim() ? `“${supplier.trim()}” as ` : ''}a new supplier</button>
                {addingSupplier && <NewClientModal clientType="supplier" addedFrom="document" prefill={{ name: supplierId ? '' : supplier }} onClose={() => setAddingSupplier(false)} onCreated={c => { setSupplierId(c.id); setSupplier(c.name); setAddingSupplier(false) }} />}
              </Field>
              <Field label="Date"><input type="date" style={inp} value={docDate} onChange={e => setDocDate(e.target.value)} /></Field>
              <Field label="Invoice / receipt #"><input style={inp} value={docNumber} onChange={e => setDocNumber(e.target.value)} /></Field>
              <Field label="Payment">
                <select style={inp} value={paymentStatus} onChange={e => setPaymentStatus(e.target.value as PaymentStatus)}>
                  {PAYMENTS.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
                {(paymentStatus === 'unpaid' || paymentStatus === 'partial') && (
                  <div style={{ marginTop: 4 }}>
                    <label style={{ display: 'block', fontSize: 10, fontWeight: 600, color: '#64748b', marginBottom: 3 }}>Due date</label>
                    <input type="date" style={inp} value={dueDate} onChange={e => setDueDate(e.target.value)} />
                  </div>
                )}
              </Field>
            </div>

            {(matches.length > 0 || ignored > 0 || xero.state === 'failed') && (
              <div style={{ margin: '8px 0 12px', padding: '10px 12px', background: matches.some(x => x.confidence === 'high') ? '#fef2f2' : '#fffbeb', border: `1px solid ${matches.some(x => x.confidence === 'high') ? '#fca5a5' : '#fbbf24'}`, borderRadius: 8 }}>
                {matches.length > 0 && <div style={{ fontWeight: 700, fontSize: 13, color: '#92400e', marginBottom: 6 }}>⚠ {matches.some(x => x.confidence === 'high') ? 'This looks like a duplicate' : 'Possible duplicate: please check'}</div>}
                {matches.map(x => (
                  <div key={x.thing.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
                    <div style={{ fontSize: 12, color: '#78350f', flex: 1 }}>
                      <b>{x.confidence === 'high' ? '🔴' : '🟡'} {x.reason}</b>
                      <span style={{ display: 'block' }}>{[x.facts.supplier || x.thing.fileName, x.facts.number && `#${x.facts.number}`, x.facts.date && fmtDate(x.facts.date), x.facts.gross ? fmt(x.facts.gross) : ''].filter(Boolean).join(' · ')}</span>
                      <span style={{ display: 'block', fontSize: 11 }}>{x.thing.where.join(' · ')}{x.thing.jobId && jobs.find(j => j.id === x.thing.jobId) ? ` · ${jobs.find(j => j.id === x.thing.jobId)!.label}` : ''}</span>
                    </div>
                    {x.thing.storagePath && <ViewDupButton sb={sb} storagePath={x.thing.storagePath} mimeType={x.thing.mimeType} />}
                    <button type="button" onClick={() => onNotDuplicate(x.thing.key)} style={dupBtn}>Not a duplicate</button>
                  </div>
                ))}
                {ignored > 0 && (
                  <div style={{ fontSize: 11, color: '#92400e' }}>{ignored} marked as not a duplicate. <button type="button" onClick={() => onNotDuplicate(null)} style={{ border: 'none', background: 'none', padding: 0, color: '#2a7090', cursor: 'pointer', fontSize: 11, textDecoration: 'underline' }}>Check again</button></div>
                )}
                {xero.state === 'failed' && <div style={{ fontSize: 11, color: '#92400e' }}>Xero itself could not be checked just now (only what is in this app was).</div>}
              </div>
            )}

            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8', marginBottom: 6 }}>Cost lines</div>
            <div style={{ display: 'grid', gap: 8 }}>
              {lines.map((ln, i) => (
                <div key={i} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px', background: ln.jobId ? '#f0f9ff' : '#fafbfc' }}>
                  {/* Description — full width for readability */}
                  <div>
                    <label style={miniLabel}>Description</label>
                    <textarea
                      style={{ ...inp, fontSize: 13, padding: '8px 10px', resize: 'vertical', minHeight: 38, lineHeight: 1.4, fontFamily: 'inherit' }}
                      rows={1}
                      placeholder="Description of cost"
                      value={ln.description}
                      onChange={e => updateLine(i, { description: e.target.value })}
                    />
                  </div>
                  {/* Category + amounts */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 80px 80px auto 20px', gap: 6, alignItems: 'end', marginTop: 8 }}>
                    <div>
                      <label style={miniLabel}>Category</label>
                      <select style={inp} value={ln.costCategory} onChange={e => updateLine(i, { costCategory: e.target.value as JobCostCategory })}>
                        {CATS.map(c => <option key={c.value} value={c.value}>{c.emoji} {c.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={miniLabel}>Net £</label>
                      <NumInput type="number" min={0} step="0.01" style={{ ...inp, textAlign: 'right', fontFamily: 'monospace' }} value={ln.netAmount} onChange={e => updateLine(i, { netAmount: Math.max(0, +e.target.value) })} title="Net" />
                    </div>
                    <div>
                      <label style={miniLabel}>VAT £</label>
                      <NumInput type="number" min={0} step="0.01" style={{ ...inp, textAlign: 'right', fontFamily: 'monospace' }} value={ln.vatAmount} onChange={e => updateLine(i, { vatAmount: Math.max(0, +e.target.value) })} title="VAT" />
                    </div>
                    <div>
                      <label style={miniLabel}>Gross £</label>
                      <NumInput type="number" min={0} step="0.01" style={{ ...inp, textAlign: 'right', fontFamily: 'monospace', fontWeight: 600 }} value={ln.grossAmount} onChange={e => updateLine(i, { grossAmount: Math.max(0, +e.target.value) })} title="Gross" />
                    </div>
                    <label
                      title="Charge to client as an expense"
                      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer', gap: 1, paddingBottom: 4 }}
                    >
                      <input
                        type="checkbox"
                        checked={!!ln.chargeToClient}
                        onChange={e => updateLine(i, { chargeToClient: e.target.checked })}
                        style={{ cursor: 'pointer', accentColor: '#d97706', width: 14, height: 14 }}
                      />
                      <span style={{ fontSize: 8, fontWeight: 700, color: ln.chargeToClient ? '#d97706' : '#cbd5e1', letterSpacing: '0.02em' }}>EXP</span>
                    </label>
                    <button onClick={() => removeLine(i)} style={{ border: 'none', background: 'none', color: '#dc2626', cursor: 'pointer', fontSize: 15, paddingBottom: 4 }}>×</button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                    <span style={{ fontSize: 10, color: '#94a3b8', whiteSpace: 'nowrap', fontWeight: 600 }}>→ Job</span>
                    <select
                      style={{ ...inp, fontSize: 11, padding: '3px 6px', color: ln.jobId ? '#0369a1' : '#94a3b8' }}
                      value={ln.jobId ?? ''}
                      onChange={e => updateLine(i, { jobId: e.target.value || undefined })}
                    >
                      <option value="">— use default job —</option>
                      {jobs.map(j => <option key={j.id} value={j.id}>{j.label}</option>)}
                    </select>
                  </div>
                </div>
              ))}
            </div>
            <button onClick={addLine} style={{ ...btn, marginTop: 6, fontSize: 11, padding: '4px 10px' }}>＋ Add line</button>

            <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <Field label="Default job (for lines without an override)">
                  <select style={inp} value={jobId} onChange={e => setJobId(e.target.value)}>
                    <option value="">— select a job —</option>
                    {jobs.map(j => <option key={j.id} value={j.id}>{j.label}</option>)}
                  </select>
                </Field>
                {xeroAccounts.length > 0 && (
                  <Field label="Xero account">
                    <select style={inp} value={xeroAccount} onChange={e => setXeroAccount(e.target.value)}>
                      <option value="">— use category defaults —</option>
                      {xeroAccounts.map(a => (
                        <option key={a.code} value={a.code}>{a.code} — {a.name}</option>
                      ))}
                    </select>
                  </Field>
                )}
              </div>

              {xeroError && (
                <div style={{ marginTop: 8, padding: '8px 10px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 6, fontSize: 12, color: '#b91c1c' }}>
                  <div>⚠ {xeroError}</div>
                  {xeroStatusLocked && (
                    <button
                      onClick={() => allocate(true, true)}
                      disabled={isBusy}
                      style={{ marginTop: 8, padding: '5px 12px', background: '#7c3aed', color: '#fff', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                    >
                      📤 Push as new bill
                    </button>
                  )}
                </div>
              )}

              {/* Link to Sub Contract */}
              <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#7c3aed', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>🔧 Sub Contract Quote</div>
                {fqDone ? (
                  <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 12px', fontSize: 12, color: '#166534', marginBottom: 8 }}>
                    <div style={{ fontWeight: 700 }}>✓ Fixed quote created for {fqDone.contactName} — {fmt(fqDone.amount)}</div>
                    <div style={{ marginTop: 2 }}>This document is attached to it and filed (no bill or job cost was made). Next, add the payment stages.</div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <button onClick={() => { onSaved(); router.push('/subcontractors') }} style={{ padding: '6px 12px', background: '#7c3aed', color: '#fff', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Add payment stages →</button>
                      <button onClick={onSaved} style={{ padding: '6px 12px', background: '#fff', color: '#334155', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, cursor: 'pointer' }}>Done</button>
                    </div>
                  </div>
                ) : !linkedSub && !isAllocated && (
                  fqOpen ? (
                    <div style={{ background: '#faf5ff', border: '1px solid #e9d5ff', borderRadius: 8, padding: '10px 12px', marginBottom: 8, fontSize: 12 }}>
                      <div style={{ fontWeight: 700, color: '#6b21a8', marginBottom: 8 }}>Save as subcontractor fixed quote</div>
                      <div style={{ display: 'grid', gap: 8 }}>
                        <select value={fqContactId} onChange={e => setFqContactId(e.target.value)} style={{ padding: '6px 8px', border: '1px solid #e2e8f0', borderRadius: 5, fontSize: 12 }}>
                          <option value="">Which subcontractor?…</option>
                          {[...clients.filter(c => c.clientType === 'subcontractor'), ...clients.filter(c => c.clientType === 'supplier')].map(c => (
                            <option key={c.id} value={c.id}>{c.name}{c.clientType === 'supplier' ? ' (supplier)' : ''}</option>
                          ))}
                        </select>
                        <select value={jobId} onChange={e => setJobId(e.target.value)} style={{ padding: '6px 8px', border: '1px solid #e2e8f0', borderRadius: 5, fontSize: 12 }}>
                          <option value="">Which job? (optional)…</option>
                          {jobs.map(j => <option key={j.id} value={j.id}>{j.label}</option>)}
                        </select>
                        <input value={fqDesc} onChange={e => setFqDesc(e.target.value)} placeholder="Description of the work, e.g. Roofing - rear extension" style={{ padding: '6px 8px', border: '1px solid #e2e8f0', borderRadius: 5, fontSize: 12 }} />
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ color: '#64748b' }}>Quoted amount (£)</span>
                          <NumInput type="number" min={0} step="0.01" value={fqAmount} onChange={e => setFqAmount(e.target.value)} style={{ width: 120, padding: '6px 8px', border: '1px solid #e2e8f0', borderRadius: 5, fontSize: 12, fontFamily: 'monospace' }} />
                          <span style={{ color: '#94a3b8', fontSize: 11 }}>from the document: {fmt(lines.reduce((a, l) => a + (Number(l.netAmount) || 0), 0))} ex VAT, {fmt(lines.reduce((a, l) => a + (Number(l.grossAmount) || 0), 0))} inc VAT</span>
                        </div>
                      </div>
                      {fqError && <div style={{ color: '#dc2626', marginTop: 6 }}>⚠ {fqError}</div>}
                      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                        <button onClick={createFixedQuote} disabled={fqBusy} style={{ padding: '6px 14px', background: '#7c3aed', color: '#fff', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer', opacity: fqBusy ? 0.6 : 1 }}>{fqBusy ? 'Saving…' : 'Create fixed quote and file this document'}</button>
                        <button onClick={() => setFqOpen(false)} disabled={fqBusy} style={{ padding: '6px 12px', background: '#fff', color: '#334155', border: '1px solid #cbd5e1', borderRadius: 6, fontSize: 12, cursor: 'pointer' }}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <button onClick={openFixedQuote} style={{ width: '100%', marginBottom: 8, padding: '8px 12px', background: '#7c3aed', color: '#fff', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                      ➕ Save as subcontractor fixed quote
                    </button>
                  )
                )}
                {linkedSub ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                    <span style={{ color: '#16a34a', fontWeight: 600 }}>✓ Linked to {linkedSub.contactName}</span>
                    <button onClick={unlinkSubContract} disabled={linkBusy} style={{ fontSize: 11, color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer', padding: 0, opacity: linkBusy ? 0.5 : 1 }}>Unlink</button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <select value={linkSubId} onChange={e => setLinkSubId(e.target.value)}
                      style={{ flex: 1, padding: '5px 8px', border: '1px solid #e2e8f0', borderRadius: 5, fontSize: 12 }}>
                      <option value="">Attach to sub contract…</option>
                      {subContracts.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.contactName}{c.description ? ` — ${c.description}` : ''}{c.jobLabel ? ` (${c.jobLabel})` : ''}
                        </option>
                      ))}
                    </select>
                    <button onClick={linkToSubContract} disabled={!linkSubId || linkBusy}
                      style={{ padding: '5px 12px', background: '#7c3aed', color: '#fff', border: 'none', borderRadius: 5, fontSize: 12, cursor: 'pointer', opacity: (!linkSubId || linkBusy) ? 0.5 : 1 }}>
                      {linkBusy ? '…' : 'Link'}
                    </button>
                  </div>
                )}
              </div>

              {/* Link to Bill */}
              <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#0369a1', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>📋 Link to Bill</div>
                {linkedBill ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                    <span style={{ color: '#16a34a', fontWeight: 600 }}>✓ Linked to {linkedBill.ref}{linkedBill.supplierName ? ` — ${linkedBill.supplierName}` : ''}</span>
                    <button onClick={unlinkFromBill} disabled={linkBillBusy}
                      style={{ fontSize: 11, color: '#dc2626', background: 'none', border: 'none', cursor: 'pointer', padding: 0, opacity: linkBillBusy ? 0.5 : 1 }}>
                      Unlink
                    </button>
                  </div>
                ) : linkableBills.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>No unlinked bills available — create one on the Bills page first.</div>
                ) : (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <select value={linkBillId} onChange={e => setLinkBillId(e.target.value)}
                      style={{ flex: 1, padding: '5px 8px', border: '1px solid #e2e8f0', borderRadius: 5, fontSize: 12 }}>
                      <option value="">Attach to bill…</option>
                      {linkableBills.map(b => (
                        <option key={b.id} value={b.id}>
                          {b.ref}{b.supplierName ? ` — ${b.supplierName}` : ''}{b.description ? ` (${b.description})` : ''}
                        </option>
                      ))}
                    </select>
                    <button onClick={linkToBill} disabled={!linkBillId || linkBillBusy}
                      style={{ padding: '5px 12px', background: '#0369a1', color: '#fff', border: 'none', borderRadius: 5, fontSize: 12, cursor: 'pointer', opacity: (!linkBillId || linkBillBusy) ? 0.5 : 1 }}>
                      {linkBillBusy ? '…' : 'Link'}
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, flexWrap: 'wrap', gap: 8 }}>
                <span style={{ fontSize: 13 }}>Total gross: <strong style={{ fontFamily: 'monospace' }}>{fmt(total)}</strong></span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button onClick={onClose} style={btn} disabled={isBusy}>Cancel</button>
                  <button
                    onClick={archive}
                    disabled={isBusy}
                    style={{ ...btn, color: '#64748b' }}
                    title="Mark as filed — no job cost entry"
                  >
                    {busy && !xeroBusy && !jobId ? 'Archiving…' : '🗄 Archive'}
                  </button>
                  <button
                    onClick={() => allocate(true)}
                    disabled={isBusy}
                    style={{ ...btn, background: '#0d6b3b', color: '#fff', border: 'none', opacity: isBusy ? 0.7 : 1 }}
                  >
                    {xeroBusy ? '📤 Publishing…' : jobId ? (isAllocated ? '📤 Update & Publish to Xero' : '📤 Save & Publish to Xero') : '📤 Publish to Xero'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><label style={{ display: 'block', fontSize: 10, fontWeight: 600, color: '#64748b', marginBottom: 3 }}>{label}</label>{children}</div>
}

function ViewDupButton({ sb, storagePath, mimeType }: { sb: SupabaseClient; storagePath: string; mimeType?: string }) {
  const [loading, setLoading] = useState(false)
  async function open() {
    setLoading(true)
    try {
      const url = await signedDocUrl(sb, storagePath)
      if (url && !showUrlDocument(url, { title: 'Document', mime: mimeType })) window.open(url, '_blank', 'noopener,noreferrer')
    } finally { setLoading(false) }
  }
  const isPdf = (mimeType ?? '').includes('pdf')
  return (
    <button
      onClick={open}
      disabled={loading}
      style={{ flexShrink: 0, fontSize: 11, padding: '2px 8px', border: '1px solid #d97706', borderRadius: 5, background: '#fffbeb', color: '#92400e', cursor: 'pointer', fontWeight: 600 }}
    >
      {loading ? '…' : isPdf ? '📄 View' : '🖼 View'}
    </button>
  )
}
const dupBtn: React.CSSProperties = { flexShrink: 0, fontSize: 11, padding: '2px 8px', border: '1px solid #cbd5e1', borderRadius: 5, background: '#fff', color: '#475569', cursor: 'pointer', fontWeight: 600 }
const overlay: React.CSSProperties = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }
const panel: React.CSSProperties = { background: '#fff', borderRadius: 12, width: '100%', maxWidth: 1000, height: '88vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,0.3)', overflow: 'hidden' }
const btn: React.CSSProperties = { padding: '7px 14px', border: '1px solid #d1d5db', borderRadius: 7, background: '#fff', color: '#374151', fontSize: 13, fontWeight: 600, cursor: 'pointer' }
const inp: React.CSSProperties = { width: '100%', padding: '6px 8px', border: '1px solid #e2e8f0', borderRadius: 5, fontSize: 12, boxSizing: 'border-box' }
const miniLabel: React.CSSProperties = { display: 'block', fontSize: 9, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: 2 }
