'use client'

import { showHtmlDocument } from '@/lib/open-document'
import NumInput from '@/components/NumInput'
import { useState, useEffect, useRef } from 'react'
import { useApp } from '@/contexts/AppContext'
import { ContactPicker } from '@/components/ContactPicker'
import { clientAddressBlock } from '@/components/NewClientModal'
import { fmt, fmtK, calcPhaseSell, jobDisplayTitle, quoteDiscountPerPhase } from '@/lib/utils'
import { buildInvoiceHtml } from '@/lib/invoiceHtml'
import type { Invoice, InvoiceLineItem, PaymentMilestone } from '@/lib/types'
import { planToMilestones } from '@/lib/payment-plan'
import { changedForXero, xeroWhere } from '@/lib/xero-invoice'
import { clientPhaseName, builderMarksOff } from '@/lib/client-items'
import { useDraggableModal } from '@/components/useDraggableModal'
import ModalResizeHandle from '@/components/ModalResizeHandle'
import ModalMaximizeButton from '@/components/ModalMaximizeButton'

let lineCounter = 0
let milestoneCounter = 0

const BLANK_LINE = (): InvoiceLineItem => ({ id: ++lineCounter, desc: '', qty: 1, unitPrice: 0, total: 0, percentage: 100 })
const BLANK_MILESTONE = (): PaymentMilestone => ({
  id: ++milestoneCounter, description: '', amount: 0, dueDate: '', paid: false, paidDate: '',
})

const INV_BADGE: Record<string, string> = {
  draft: 'b-complete', sent: 'b-sent', paid: 'b-accepted', overdue: 'b-onhold',
}
const INV_LABEL: Record<string, string> = {
  draft: 'Draft', sent: 'Sent', paid: 'Paid', overdue: 'Overdue',
}

function todayStr() { return new Date().toISOString().split('T')[0] }
function due30Str() {
  const d = new Date(); d.setDate(d.getDate() + 30)
  return d.toISOString().split('T')[0]
}

export default function InvoicesPage() {
  const { invoices, jobs, quotes, clients, settings, jobPayments, variations, addInvoice, updateInvoice, deleteInvoice, updateVariation, loading } = useApp()
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Invoice | null>(null)
  const { boxRef, draggableStyle, onHeaderMouseDown, onResizeMouseDown, onOverlayClick, isMaximized, toggleMaximize } = useDraggableModal()

  // Form state
  const [clientName, setClientName] = useState('')
  const [clientAddress, setClientAddress] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([BLANK_LINE()])
  const [vatOn, setVatOn] = useState(true)
  const [issueDate, setIssueDate] = useState(todayStr())
  const [dueDate, setDueDate] = useState(due30Str())
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState<Invoice['status']>('draft')
  const [fromJobId, setFromJobId] = useState('')
  const [saving, setSaving] = useState(false)
  // Phone/tablet only (chips are hidden on desktop by CSS)
  const [invFilter, setInvFilter] = useState<'all' | 'draft' | 'sent' | 'paid' | 'overdue'>('all')
  const [openInvId, setOpenInvId] = useState<string | null>(null)

  // Payment plan state
  const [payPlanOn, setPayPlanOn] = useState(false)
  const [milestones, setMilestones] = useState<PaymentMilestone[]>([])
  const [selectedMilestoneIds, setSelectedMilestoneIds] = useState<Set<number>>(new Set())

  // Xero sync state
  const [syncToXero, setSyncToXero] = useState(false)
  const [xeroInvoiceId, setXeroInvoiceId] = useState('')
  const [xeroConnected, setXeroConnected] = useState(false)
  const [xeroTenantName, setXeroTenantName] = useState('')
  const [xeroError, setXeroError] = useState<string | null>(null)
  const [xeroPushing, setXeroPushing] = useState(false)
  const [xeroUnsent, setXeroUnsent] = useState(false) // the last send failed, so the next save tries again
  const [xeroNotice, setXeroNotice] = useState('')
  const [xeroPulling, setXeroPulling] = useState<string | null>(null) // invoice id being pulled
  const [xeroAutoSyncing, setXeroAutoSyncing] = useState(false)
  const hasAutoSynced = useRef(false)

  useEffect(() => {
    fetch('/api/xero/status')
      .then(r => r.json())
      .then((d: { connected?: boolean; tenantName?: string }) => {
        setXeroConnected(d.connected ?? false)
        setXeroTenantName(d.tenantName ?? '')
      })
      .catch(() => {})
  }, [])

  // Auto-pull all Xero-linked invoices once on page load
  useEffect(() => {
    if (!xeroConnected || loading || hasAutoSynced.current) return
    const linked = invoices.filter(i => !!i.xeroInvoiceId)
    if (!linked.length) return
    hasAutoSynced.current = true
    setXeroAutoSyncing(true)
    Promise.allSettled(
      linked.map(inv =>
        fetch('/api/xero/pull-invoice', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ xeroInvoiceId: inv.xeroInvoiceId, invoiceId: inv.id }),
        })
          .then(r => r.json() as Promise<{ status?: string }>)
          .then(result => { if (result.status) return updateInvoice({ ...inv, status: result.status as Invoice['status'] }) })
          .catch(() => {})
      )
    ).finally(() => setXeroAutoSyncing(false))
  }, [xeroConnected, loading, invoices, updateInvoice])

  if (loading) return <div style={{ padding: 40, color: 'var(--muted)' }}>Loading…</div>

  // Stats
  const paid = invoices.filter(i => i.status === 'paid').reduce((s, i) => s + i.total, 0)
  const outstanding = invoices.filter(i => i.status === 'sent').reduce((s, i) => s + i.total, 0)
  const overdue = invoices.filter(i => i.status === 'overdue').reduce((s, i) => s + i.total, 0)
  const totalInvoiced = invoices.reduce((s, i) => s + i.total, 0)

  function openNew() {
    const days = settings.invoicePaymentDays ?? 30
    const dueDefault = new Date()
    dueDefault.setDate(dueDefault.getDate() + days)
    const dueStr = dueDefault.toISOString().slice(0, 10)

    setEditing(null)
    setClientName(''); setClientAddress(''); setClientEmail('')
    setLineItems([BLANK_LINE()])
    setVatOn(settings.invoiceVatDefault ?? true)
    setIssueDate(todayStr())
    setDueDate(dueStr)
    setNotes(settings.invoiceDefaultNotes ?? '')
    setStatus('draft'); setFromJobId('')
    setPayPlanOn(false); setMilestones([]); setSelectedMilestoneIds(new Set())
    setSyncToXero(false); setXeroInvoiceId(''); setXeroError(null); setXeroUnsent(false); setXeroNotice('')
    setShowModal(true)
  }

  function openEdit(inv: Invoice) {
    setEditing(inv)
    setClientName(inv.clientName); setClientAddress(inv.clientAddress); setClientEmail(inv.clientEmail)
    setLineItems(inv.lineItems.map(l => ({ ...l, id: ++lineCounter })))
    setVatOn(inv.vatIncluded); setIssueDate(inv.issueDate); setDueDate(inv.dueDate)
    setNotes(inv.notes); setStatus(inv.status); setFromJobId(inv.jobId || '')
    const pp = inv.paymentPlan || []
    setPayPlanOn(pp.length > 0)
    setMilestones(pp.map(m => ({ ...m, id: ++milestoneCounter })))
    setSelectedMilestoneIds(new Set())
    // one already in Xero is ticked, however it got there (the card's Xero Push never set the tick), so an edit reaches it
    setSyncToXero(!!inv.syncToXero || !!inv.xeroInvoiceId); setXeroInvoiceId(inv.xeroInvoiceId ?? ''); setXeroError(null); setXeroUnsent(false); setXeroNotice('')
    setShowModal(true)
  }

  function loadFromJob(jobId: string) {
    const job = jobs.find(j => j.id === jobId)
    if (!job) return
    setClientName(job.client)
    setClientAddress(job.address)
    const linked = quotes.find(q => q.id === job.quoteId) ||
      quotes.find(q => {
        const qn = (q.customer.name || '').toLowerCase()
        const jn = (job.client || '').toLowerCase()
        return qn === jn || qn.includes(jn) || jn.includes(qn)
      })
    // Phases already billed on a previous invoice for this job shouldn't be proposed
    // again — matched by description, same as the "already invoiced" check below.
    const alreadyInvoicedDescs = new Set(
      invoices.filter(i => i.jobId === jobId).flatMap(i => i.lineItems.map(li => li.desc))
    )
    // an invoice line may carry the builder's own name, today's client name, or the client name as it used to be written
    const alreadyInvoiced = (name: string) => [name, clientPhaseName(name), builderMarksOff(name)].some(n => alreadyInvoicedDescs.has(n))

    if (linked) {
      setClientEmail(linked.customer.email || '')
      const items: InvoiceLineItem[] = linked.phases
        .filter(p => !alreadyInvoiced(p.phase))
        .map(p => {
          const sell = calcPhaseSell(p, linked.markup)
          return { id: ++lineCounter, desc: clientPhaseName(p.phase), qty: 1, unitPrice: Math.round(sell * 100) / 100, total: Math.round(sell * 100) / 100 }
        })
      // the customer discount the quote's payment plan gives on the phases billed here, as its own visible negative line (before VAT, like the other lines)
      const perPhase = quoteDiscountPerPhase(linked)
      const discIncVat = linked.phases.reduce((s, p, i) => s + (alreadyInvoiced(p.phase) ? 0 : perPhase[i]), 0)
      if (items.length && discIncVat > 0.004) {
        const exVat = Math.round((linked.vatIncluded ? discIncVat / 1.2 : discIncVat) * 100) / 100
        items.push({ id: ++lineCounter, desc: 'Customer discount', qty: 1, unitPrice: -exVat, total: -exVat })
      }
      setLineItems(items.length ? items : [BLANK_LINE()])
    } else {
      setLineItems([{ id: ++lineCounter, desc: jobDisplayTitle(job) + ' works', qty: 1, unitPrice: job.value, total: job.value }])
    }
    setFromJobId(jobId)
  }

  // The payment plan made on the job's quote (when the quote has one): its deposit, stages and retention become this invoice's payment milestones
  function planOfJobQuote() {
    const job = jobs.find(j => j.id === fromJobId)
    if (!job) return null
    const q = quotes.find(x => x.id === job.quoteId) || quotes.find(x => {
      const qn = (x.customer.name || '').toLowerCase(), jn = (job.client || '').toLowerCase()
      return !!qn && !!jn && (qn === jn || qn.includes(jn) || jn.includes(qn))
    })
    return q?.paymentPlan && q.paymentPlan.rows.length > 0 ? { plan: q.paymentPlan, ref: q.ref } : null
  }
  function loadMilestonesFromQuotePlan() {
    const found = planOfJobQuote()
    if (!found) return
    if (milestones.some(m => m.description || m.amount) && !confirm('This replaces the milestones already here with the payment plan from quote ' + found.ref + '. Carry on?')) return
    setMilestones(planToMilestones(found.plan).map(m => ({ id: ++milestoneCounter, description: m.description, amount: m.amount, dueDate: m.dueDate, paid: false, paidDate: '' })))
    // the customer discount is its own visible line on the invoice (ex VAT here, as the other lines are), so the total matches what the plan asks for
    const disc = found.plan.discountTotal
    if (disc > 0 && !lineItems.some(l => l.desc === 'Customer discount')) {
      const exVat = Math.round((vatOn ? disc / 1.2 : disc) * 100) / 100
      setLineItems(prev => [...prev.filter(l => l.desc || l.total), { id: ++lineCounter, desc: 'Customer discount', qty: 1, unitPrice: -exVat, total: -exVat }])
    }
  }

  function loadMilestonesFromPhases() {
    // Line items (quote phases) as the milestone basis…
    const newMilestones: PaymentMilestone[] = lineItems
      .filter(l => l.total > 0)
      .map(l => ({
        id: ++milestoneCounter,
        description: l.desc || 'Payment milestone',
        amount: l.total,
        dueDate: '',
        paid: false,
        paidDate: '',
      }))

    // …plus approved, not-yet-invoiced variations on the linked job, on the same VAT
    // basis as the rest of this invoice.
    if (fromJobId) {
      const vatMult = vatOn ? 1.2 : 1
      for (const v of variations.filter(x => x.jobId === fromJobId && x.status === 'approved')) {
        const netAmount = v.vatIncluded ? v.total / 1.2 : v.total
        newMilestones.push({
          id: ++milestoneCounter,
          description: `Variation — ${v.title}`,
          amount: Math.round(netAmount * vatMult * 100) / 100,
          dueDate: '',
          paid: false,
          paidDate: '',
          variationId: v.id,
        })
      }
    }

    setMilestones(newMilestones.length ? newMilestones : [BLANK_MILESTONE()])
  }

  function updateLine(id: number, key: keyof InvoiceLineItem, val: string | number) {
    setLineItems(prev => prev.map(l => {
      if (l.id !== id) return l
      const updated = { ...l, [key]: val }
      updated.total = Math.round(updated.qty * updated.unitPrice * (updated.percentage ?? 100)) / 100
      return updated
    }))
  }

  function updateMilestone(id: number, key: keyof PaymentMilestone, val: string | number | boolean) {
    setMilestones(prev => prev.map(m => m.id === id ? { ...m, [key]: val } : m))
  }

  const subtotal = lineItems.reduce((s, l) => s + (l.total || 0), 0)
  const vatAmount = vatOn ? Math.round(subtotal * 0.2 * 100) / 100 : 0
  const total = subtotal + vatAmount
  const milestonesTotal = milestones.reduce((s, m) => s + (m.amount || 0), 0)
  const milestoneDiff = Math.round((total - milestonesTotal) * 100) / 100

  // an invoice already in Xero is updated there when saved, if something Xero holds has changed (or the last try failed)
  const xeroUpdateDue = !!editing && !!xeroInvoiceId && syncToXero && xeroConnected && (
    xeroUnsent || (payPlanOn && selectedMilestoneIds.size > 0)
    || changedForXero(editing, { ...editing, clientName, issueDate, dueDate, lineItems, vatIncluded: vatOn, status })
  )

  async function handleSave(resend = false) {
    setSaving(true)
    setXeroError(null)
    try {
      // Ticking specific milestone rows (e.g. just one variation, out of an item + a
      // variation) means "bill only these" — the invoice is scoped down to just the
      // ticked items rather than the full Line Items total. With nothing ticked, it's
      // a normal invoice, and any payment plan is just a schedule for that same total.
      const selected = payPlanOn && selectedMilestoneIds.size > 0
        ? milestones.filter(m => selectedMilestoneIds.has(m.id))
        : null

      let invLineItems = lineItems
      let invSubtotal = subtotal
      let invVatAmount = vatAmount
      let invTotal = total
      let invDue = dueDate

      if (selected) {
        // Milestone amounts include VAT when vatOn — strip it back out so the invoice
        // displays net + VAT the same way as everywhere else in the app.
        invLineItems = selected.map(m => {
          const unitP = vatOn ? Math.round((m.amount / 1.2) * 100) / 100 : m.amount
          return { id: ++lineCounter, desc: m.description || 'Payment milestone', qty: 1, unitPrice: unitP, total: unitP }
        })
        invSubtotal = Math.round(invLineItems.reduce((s, l) => s + l.total, 0) * 100) / 100
        invVatAmount = vatOn ? Math.round(invSubtotal * 0.2 * 100) / 100 : 0
        invTotal = Math.round((invSubtotal + invVatAmount) * 100) / 100
        const dueDates = selected.map(m => m.dueDate).filter(Boolean).sort()
        invDue = dueDates[0] || dueDate
      }

      const paymentPlan = !selected && payPlanOn && milestones.length > 0 ? milestones : null
      const invData = {
        jobId: fromJobId, quoteId: '', clientName, clientAddress, clientEmail,
        lineItems: invLineItems, subtotal: invSubtotal, vatIncluded: vatOn, vatAmount: invVatAmount, total: invTotal,
        status, issueDate, dueDate: invDue, notes, paymentPlan,
        syncToXero, xeroInvoiceId: xeroInvoiceId || undefined,
      }

      let savedInv: Invoice
      if (editing) {
        const merged: Invoice = { ...editing, ...invData }
        await updateInvoice(merged)
        savedInv = merged
      } else {
        savedInv = await addInvoice(invData)
      }

      // Any ticked milestones pulled in from approved variations are now invoiced —
      // move them out of 'approved' so they don't get offered again next time.
      if (selected) {
        const invoicedVariationIds = selected.map(m => m.variationId).filter((id): id is string => !!id)
        for (const vId of invoicedVariationIds) {
          const v = variations.find(x => x.id === vId)
          if (v) await updateVariation({ ...v, status: 'invoiced' })
        }
      }

      // Send to Xero if the toggle is on: a new one there, or an update of the same one when it has changed (or Re-send was pressed)
      if (syncToXero && xeroConnected && (!xeroInvoiceId || resend || xeroUpdateDue)) {
        const updating = !!xeroInvoiceId
        // on a failure the window stays open on the SAVED invoice, so pressing save again retries it and does not make a second one
        const failed = (why: string) => {
          setEditing(savedInv); setXeroUnsent(true)
          setXeroError(`Saved here, but Xero was not ${updating ? 'updated' : 'sent it'}. ${why}`)
          setXeroPushing(false); setSaving(false)
        }
        setXeroPushing(true)
        setXeroError(null)
        try {
          const res = await fetch('/api/xero/push-invoice', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ invoice: { ...savedInv, xeroInvoiceId: xeroInvoiceId || undefined } }),
          })
          const result = await res.json() as { xeroInvoiceId?: string; xeroStatus?: string; error?: string }
          if (!result.xeroInvoiceId) return failed(result.error ?? 'Press save to try again.')
          setXeroInvoiceId(result.xeroInvoiceId)
          await updateInvoice({ ...savedInv, xeroInvoiceId: result.xeroInvoiceId })
          setXeroNotice(`${savedInv.ref} ${updating ? 'updated in' : 'sent to'} Xero ${xeroWhere(result.xeroStatus)}`.trim() + '. Xero can take a moment to show it.')
        } catch {
          return failed('Could not reach Xero. Press save to try again.')
        }
        setXeroPushing(false)
      }

      setShowModal(false)
    } finally {
      setSaving(false)
    }
  }

  async function handleXeroPush(inv: Invoice) {
    setXeroError(null)
    setXeroPushing(true)
    try {
      const res = await fetch('/api/xero/push-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoice: inv }),
      })
      const result = await res.json() as { xeroInvoiceId?: string; error?: string }
      if (result.xeroInvoiceId) {
        await updateInvoice({ ...inv, syncToXero: true, xeroInvoiceId: result.xeroInvoiceId })
      } else {
        alert(result.error ?? 'Xero push failed')
      }
    } catch {
      alert('Could not reach Xero')
    } finally {
      setXeroPushing(false)
    }
  }

  async function handleXeroPull(inv: Invoice) {
    if (!inv.xeroInvoiceId) return
    setXeroPulling(inv.id)
    try {
      const res = await fetch('/api/xero/pull-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ xeroInvoiceId: inv.xeroInvoiceId, invoiceId: inv.id }),
      })
      const result = await res.json() as { status?: string; xeroStatus?: string; error?: string }
      if (result.status) {
        await updateInvoice({ ...inv, status: result.status as Invoice['status'] })
      } else {
        alert(result.error ?? 'Could not fetch status from Xero')
      }
    } catch {
      alert('Could not reach Xero')
    } finally {
      setXeroPulling(null)
    }
  }

  function withPriorTotals(inv: Invoice): Invoice {
    if (!inv.jobId) return inv
    const priorInvs = invoices.filter(i => i.jobId === inv.jobId && i.id !== inv.id)
    const cashPaid = jobPayments.filter(p => p.jobId === inv.jobId).reduce((s, p) => s + (p.amount || 0), 0)
    if (!priorInvs.length && cashPaid === 0) return inv
    return {
      ...inv,
      priorInvoicedTotal: priorInvs.reduce((s, i) => s + (i.total || 0), 0),
      priorPaidTotal: priorInvs.filter(i => i.status === 'paid').reduce((s, i) => s + (i.total || 0), 0) + cashPaid,
    }
  }

  function handlePrint(inv: Invoice) {
    const html = buildInvoiceHtml(withPriorTotals(inv), settings)
    if (showHtmlDocument(html, { title: `Invoice ${inv.ref}` })) return
    const w = window.open('', '_blank')
    if (!w) { alert('Pop-up blocked — please allow pop-ups.'); return }
    w.document.write(html)
    w.document.close()
    setTimeout(() => w.print(), 500)
  }

  function handleDownload(inv: Invoice) {
    const html = buildInvoiceHtml(withPriorTotals(inv), settings)
    const blob = new Blob([html], { type: 'text/html' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `Invoice-${inv.ref}-${inv.clientName.replace(/[^a-z0-9]/gi, '_')}.html`
    a.click()
  }

  async function handleDelete(inv: Invoice) {
    if (!confirm(`Delete invoice ${inv.ref}? This cannot be undone.`)) return
    await deleteInvoice(inv.id)
  }

  return (
    <>
      {xeroAutoSyncing && (
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>
          ⟳ Syncing invoice statuses with Xero…
        </div>
      )}
      {xeroNotice && (
        <div role="status" style={{ display: 'flex', justifyContent: 'space-between', gap: 10, background: '#e8f5e9', color: '#1b5e20', border: '1px solid #a5d6a7', borderRadius: 6, padding: '8px 12px', marginBottom: 12, fontSize: 13 }}>
          <span>{xeroNotice}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setXeroNotice('')} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'inherit', fontSize: 16, lineHeight: 1 }}>×</button>
        </div>
      )}
      {/* Phone/tablet header + status chips (hidden on desktop by CSS) */}
      <div className="tp-head">
        <div>
          <div className="tp-kicker">Money</div>
          <h1 className="tp-title">Invoices</h1>
        </div>
        <button className="tp-btn" onClick={openNew}>+ New invoice</button>
      </div>
      <div className="tp-chips">
        {(['all', 'draft', 'sent', 'paid', 'overdue'] as const).map(k => (
          <button key={k} className={`tp-chip${invFilter === k ? ' on' : ''}`} onClick={() => setInvFilter(k)}>
            {k === 'all' ? 'All' : INV_LABEL[k] || k} {k === 'all' ? invoices.length : invoices.filter(i => i.status === k).length}
          </button>
        ))}
      </div>

      {/* Stats */}
      <div className="stats-grid" style={{ marginBottom: 20 }}>
        <div className="stat green">
          <div className="stat-label">Total Invoiced</div>
          <div className="stat-val">{fmtK(totalInvoiced)}</div>
          <div className="stat-sub">{invoices.length} invoice{invoices.length !== 1 ? 's' : ''}</div>
        </div>
        <div className="stat gold">
          <div className="stat-label">Paid</div>
          <div className="stat-val">{fmtK(paid)}</div>
          <div className="stat-sub">{invoices.filter(i => i.status === 'paid').length} invoices</div>
        </div>
        <div className="stat sky">
          <div className="stat-label">Outstanding</div>
          <div className="stat-val">{fmtK(outstanding)}</div>
          <div className="stat-sub">Awaiting payment</div>
        </div>
        <div className="stat terra">
          <div className="stat-label">Overdue</div>
          <div className="stat-val">{fmtK(overdue)}</div>
          <div className="stat-sub">{invoices.filter(i => i.status === 'overdue').length} overdue</div>
        </div>
      </div>

      <div className="tp-hide" style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
        <button className="btn btn-primary" onClick={openNew}>+ New Invoice</button>
      </div>

      {!invoices.length
        ? <div className="empty-dashed">
            <div style={{ fontSize: 14, marginBottom: 6 }}>No invoices yet</div>
            <div style={{ fontSize: 12, marginBottom: 14 }}>Create your first invoice from a job or from scratch.</div>
            <button className="btn btn-primary" onClick={openNew}>+ New Invoice</button>
          </div>
        : invoices.filter(i => invFilter === 'all' || i.status === invFilter).map(inv => (
            <div key={inv.id} className={`sq-card${openInvId === inv.id ? ' open' : ''}`} onClick={() => setOpenInvId(id => id === inv.id ? null : inv.id)} style={
              inv.status === 'paid' ? { borderLeft: '3px solid #7ab533' } :
              inv.status === 'overdue' ? { borderLeft: '3px solid #c0392b' } : {}
            }>
              <div className="sq-ref" style={{ fontFamily: 'DM Mono, monospace', fontSize: 11, color: 'var(--muted)', minWidth: 72 }}>{inv.ref}</div>
              <div className="sq-info">
                <div className="sq-title">{inv.clientName || '—'}</div>
                <div className="sq-sub">
                  Issued {inv.issueDate ? new Date(inv.issueDate).toLocaleDateString('en-GB') : '—'}
                  {' · '}Due {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString('en-GB') : '—'}
                  {inv.paymentPlan && inv.paymentPlan.length > 0 && (
                    <span style={{ marginLeft: 6, color: 'var(--sky)', fontWeight: 600 }}>
                      · {inv.paymentPlan.filter(m => m.paid).length}/{inv.paymentPlan.length} milestones paid
                    </span>
                  )}
                </div>
              </div>
              <div className="sq-val">{fmt(inv.total)}</div>
              <div className="sq-side" style={{ textAlign: 'center', minWidth: 220 }}>
                <div className="sq-badge" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span className={`badge ${INV_BADGE[inv.status] || 'b-complete'}`}>{INV_LABEL[inv.status] || inv.status}</span>
                  {inv.syncToXero && (
                    inv.xeroInvoiceId
                      ? <button
                          onClick={() => handleXeroPull(inv)}
                          disabled={xeroPulling === inv.id}
                          title="Refresh status from Xero"
                          style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 10, background: '#e8f5e9', color: '#2e7d32', border: '1px solid #a5d6a7', cursor: 'pointer' }}
                        >
                          {xeroPulling === inv.id ? '⟳' : '🔗 Xero ↻'}
                        </button>
                      : <button
                          onClick={() => handleXeroPush(inv)}
                          disabled={xeroPushing}
                          style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 10, background: '#fff8e1', color: '#795548', border: '1px solid #ffe082', cursor: 'pointer' }}
                        >
                          {xeroPushing ? '⟳' : '⟳ Xero Push'}
                        </button>
                  )}
                </div>
                <div className="sq-actions" onClick={e => e.stopPropagation()} style={{ marginTop: 6 }}>
                  <button className="btn-sm btn-primary" onClick={() => openEdit(inv)}>✎ Edit</button>
                  <button className="btn-sm btn-outline" onClick={() => handlePrint(inv)}>🖨 Print</button>
                  <button className="btn-sm btn-outline" onClick={() => handleDownload(inv)}>⬇ PDF</button>
                  <select value={inv.status} onChange={e => updateInvoice({ ...inv, status: e.target.value as Invoice['status'] })}
                    style={{ padding: '4px 6px', fontSize: 11, width: 'auto' }}>
                    <option value="draft">Draft</option>
                    <option value="sent">Sent</option>
                    <option value="paid">Paid</option>
                    <option value="overdue">Overdue</option>
                  </select>
                  <button className="btn-sm btn-danger" onClick={() => handleDelete(inv)}>✕</button>
                </div>
              </div>
            </div>
          ))
      }

      {/* Invoice modal */}
      {showModal && (
        <div className="modal-overlay" onClick={e => onOverlayClick(e, () => setShowModal(false))}>
          <div ref={boxRef} className="form-modal" style={{ width: 'min(700px, 96vw)', maxHeight: '90vh', overflowY: 'auto', ...draggableStyle }}>
            <div className="form-modal-hd" onMouseDown={onHeaderMouseDown}>
              <div style={{ fontWeight: 700, fontSize: 17 }}>{editing ? 'Edit Invoice ' + editing.ref : 'New Invoice'}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <ModalMaximizeButton isMaximized={isMaximized} onClick={toggleMaximize} />
                <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
              </div>
            </div>
            <div className="form-modal-bd">

              {/* From job picker */}
              {!editing && (
                <div className="fg">
                  <label>Fill from Job (optional)</label>
                  <select value={fromJobId} onChange={e => { setFromJobId(e.target.value); if (e.target.value) loadFromJob(e.target.value) }}>
                    <option value="">— Select a job —</option>
                    {jobs.filter(j => !j.archived).map(j => <option key={j.id} value={j.id}>{jobDisplayTitle(j)} — {j.client}</option>)}
                  </select>
                </div>
              )}

              {/* Previously invoiced summary */}
              {fromJobId && (() => {
                const job = jobs.find(j => j.id === fromJobId)
                const priorInvs = invoices.filter(i => i.jobId === fromJobId && i.id !== editing?.id)
                // The job's true contract value: the base value plus any variations that have been
                // approved (or gone on to be invoiced/paid) — matches VariationModal's "Effective Total".
                const approvedVariations = variations
                  .filter(v => v.jobId === fromJobId && (v.status === 'approved' || v.status === 'invoiced' || v.status === 'paid'))
                  .reduce((s, v) => s + (v.total || 0), 0)
                const jobTotal = (job?.value || 0) + approvedVariations
                // Paid to date across the whole job: invoices marked paid, plus any cash/cheque/bank
                // payments recorded directly against the job (CashPaymentModal) — the same two sources
                // withPriorTotals() combines for the printed invoice's "paid to date" line.
                const cashPaid = jobPayments.filter(p => p.jobId === fromJobId).reduce((s, p) => s + (p.amount || 0), 0)
                const paidToDate = priorInvs.filter(i => i.status === 'paid').reduce((s, i) => s + (i.total || 0), 0) + cashPaid
                const balanceDue = Math.max(0, jobTotal - paidToDate)
                if (priorInvs.length === 0 && !job) return null
                const priorTotal = priorInvs.reduce((s, i) => s + (i.total || 0), 0)
                const priorUnpaid = priorTotal - (priorInvs.filter(i => i.status === 'paid').reduce((s, i) => s + (i.total || 0), 0))
                // Item-level breakdown — which specific phases/variations were already
                // billed, on which invoice, and whether that invoice's been paid yet.
                const priorItems = priorInvs.flatMap(i => i.lineItems.map(li => ({ ...li, invRef: i.ref, invStatus: i.status })))
                return (
                  <div style={{ padding: '10px 14px', borderRadius: 6, background: '#f8f5f0', border: '1px solid var(--border)', fontSize: 12, marginBottom: 4 }}>
                    <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 6, color: 'var(--ink)' }}>{priorInvs.length > 0 ? 'Previously invoiced on this job' : 'This job'}</div>
                    <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginBottom: priorItems.length ? 8 : 0 }}>
                      {job && <span style={{ color: 'var(--muted)' }}>Job total: <strong style={{ color: 'var(--ink)', fontFamily: 'DM Mono, monospace' }}>{fmt(jobTotal)}</strong></span>}
                      <span style={{ color: 'var(--muted)' }}>Invoiced to date: <strong style={{ color: 'var(--ink)', fontFamily: 'DM Mono, monospace' }}>{fmt(priorTotal)}</strong></span>
                      <span style={{ color: 'var(--muted)' }}>Paid: <strong style={{ color: '#7ab533', fontFamily: 'DM Mono, monospace' }}>{fmt(paidToDate)}</strong></span>
                      {priorUnpaid > 0 && <span style={{ color: 'var(--muted)' }}>Outstanding on invoices: <strong style={{ color: '#d97706', fontFamily: 'DM Mono, monospace' }}>{fmt(priorUnpaid)}</strong></span>}
                      {job && (
                        <span style={{ color: 'var(--muted)' }}>
                          Balance due on the job — total:{' '}
                          <strong style={{ color: balanceDue > 0 ? '#c0392b' : '#7ab533', fontFamily: 'DM Mono, monospace' }}>{fmt(balanceDue)}</strong>
                        </span>
                      )}
                    </div>
                    {priorItems.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, borderTop: '1px solid var(--border)', paddingTop: 6 }}>
                        {priorItems.map((li, idx) => (
                          <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                            <span style={{ color: 'var(--ink)' }}>{li.desc || '—'} <span style={{ color: 'var(--muted)' }}>({li.invRef})</span></span>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span style={{ fontFamily: 'DM Mono, monospace', color: 'var(--muted)' }}>{fmt(li.total)}</span>
                              <span className={`badge ${INV_BADGE[li.invStatus] || 'b-complete'}`} style={{ fontSize: 9 }}>{INV_LABEL[li.invStatus] || li.invStatus}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })()}

              <div className="row2">
                <div className="fg">
                  <label>Customer</label>
                  <ContactPicker
                    value={clients.find(c => c.name.trim().toLowerCase() === clientName.trim().toLowerCase())?.id ?? ''}
                    onChange={id => {
                      const c = clients.find(cl => cl.id === id)
                      if (c) {
                        setClientName(c.name)
                        if (c.email) setClientEmail(c.email)
                        if (c.address) setClientAddress(c.address)
                      } else {
                        setClientName('')
                      }
                    }}
                    contacts={clients.map(c => ({ id: c.id, name: c.name }))}
                    placeholder="Search customer…"
                    addNew={{ addedFrom: 'invoice', onCreated: c => {
                      setClientName(c.name)
                      if (c.email) setClientEmail(c.email)
                      const addr = clientAddressBlock(c)
                      if (addr) setClientAddress(addr)
                    } }}
                  />
                  {!clients.some(c => c.name.trim().toLowerCase() === clientName.trim().toLowerCase()) && (
                    <input
                      style={{ marginTop: 6 }}
                      value={clientName}
                      onChange={e => setClientName(e.target.value)}
                      placeholder="Or type a name (won't link to a contact)"
                    />
                  )}
                </div>
                <div className="fg">
                  <label>Client Email</label>
                  <input type="email" value={clientEmail} onChange={e => setClientEmail(e.target.value)} placeholder="client@email.com" />
                </div>
              </div>
              <div className="fg">
                <label>Client Address</label>
                <textarea value={clientAddress} onChange={e => setClientAddress(e.target.value)} rows={2} />
              </div>

              <div className="row2">
                <div className="fg">
                  <label>Issue Date</label>
                  <input type="date" value={issueDate} onChange={e => setIssueDate(e.target.value)} />
                </div>
                <div className="fg">
                  <label>Due Date</label>
                  <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} />
                </div>
              </div>

              {/* Line items */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 700, letterSpacing: '0.8px', textTransform: 'uppercase', color: 'var(--muted)' }}>Line Items</label>
                  <button className="btn-sm btn-outline" onClick={() => setLineItems(p => [...p, BLANK_LINE()])}>+ Add Line</button>
                </div>
                <div style={{ border: '1.5px solid var(--border)', borderRadius: 6, overflow: 'hidden' }}>
                  <div className="inv-li-head" style={{ display: 'grid', gridTemplateColumns: '1fr 50px 80px 70px 90px 28px', gap: 8, background: '#f0f2f4', padding: '6px 10px', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--muted)' }}>
                    <span>Description</span><span style={{ textAlign: 'center' }}>Qty</span><span style={{ textAlign: 'right' }}>Unit Price</span><span style={{ textAlign: 'center' }}>%</span><span style={{ textAlign: 'right' }}>Total</span><span />
                  </div>
                  {lineItems.map(l => (
                    <div key={l.id} className="inv-li-row" style={{ display: 'grid', gridTemplateColumns: '1fr 50px 80px 70px 90px 28px', gap: 8, borderTop: '1px solid var(--border)', padding: '4px 6px', alignItems: 'center' }}>
                      <input value={l.desc} onChange={e => updateLine(l.id, 'desc', e.target.value)} placeholder="Description" style={{ border: 'none', outline: 'none', fontSize: 13, padding: '4px 4px' }} />
                      <label className="inv-li-f"><span className="inv-li-cap">Qty</span><NumInput type="number" placeholder="Qty" value={l.qty} onChange={e => updateLine(l.id, 'qty', Number(e.target.value))} style={{ border: 'none', outline: 'none', fontSize: 13, textAlign: 'center', padding: '4px 2px' }} /></label>
                      <label className="inv-li-f"><span className="inv-li-cap">Unit price</span><NumInput type="number" placeholder="Unit price" value={l.unitPrice} onChange={e => updateLine(l.id, 'unitPrice', Number(e.target.value))} style={{ border: 'none', outline: 'none', fontSize: 13, textAlign: 'right', padding: '4px 4px' }} /></label>
                      <label className="inv-li-f"><span className="inv-li-cap">%</span><NumInput type="number" placeholder="%" value={l.percentage ?? 100} onChange={e => updateLine(l.id, 'percentage', Math.min(100, Math.max(0, Number(e.target.value))))} min="0" max="100" style={{ border: 'none', outline: 'none', fontSize: 13, textAlign: 'center', padding: '4px 2px' }} /></label>
                      <span style={{ fontSize: 13, textAlign: 'right', fontFamily: 'DM Mono, monospace', padding: '0 4px' }}>{fmt(l.total)}</span>
                      <button className="rm-btn" onClick={() => setLineItems(p => p.filter(x => x.id !== l.id))}>×</button>
                    </div>
                  ))}
                  <div style={{ borderTop: '1.5px solid var(--border)', padding: '10px 14px', background: '#f8f9fa' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 24, fontSize: 13, marginBottom: 4 }}>
                      <span style={{ color: 'var(--muted)' }}>Subtotal</span>
                      <span style={{ fontFamily: 'DM Mono, monospace', minWidth: 80, textAlign: 'right' }}>{fmt(subtotal)}</span>
                    </div>
                    {vatOn && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 24, fontSize: 13, marginBottom: 4 }}>
                        <span style={{ color: 'var(--muted)' }}>VAT (20%)</span>
                        <span style={{ fontFamily: 'DM Mono, monospace', minWidth: 80, textAlign: 'right' }}>{fmt(vatAmount)}</span>
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 24, fontSize: 15, fontWeight: 700 }}>
                      <span>Total</span>
                      <span style={{ fontFamily: 'DM Mono, monospace', minWidth: 80, textAlign: 'right', color: '#7ab533' }}>{fmt(total)}</span>
                    </div>
                  </div>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, marginTop: 8 }}>
                  <input type="checkbox" checked={vatOn} onChange={e => setVatOn(e.target.checked)} style={{ width: 'auto' }} />
                  Include VAT (20%)
                </label>
              </div>

              {/* ── Payment Plan ── */}
              <div style={{ borderTop: '2px solid var(--border)', paddingTop: 16, marginBottom: 16 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginBottom: payPlanOn ? 14 : 0 }}>
                  <input
                    type="checkbox"
                    checked={payPlanOn}
                    onChange={e => {
                      setPayPlanOn(e.target.checked)
                      if (e.target.checked && milestones.length === 0) setMilestones([BLANK_MILESTONE()])
                    }}
                    style={{ width: 'auto' }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>Payment Plan</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>Split this invoice into milestone payments — or tick specific rows below to bill only those</div>
                  </div>
                </label>

                {payPlanOn && (
                  <div>
                    <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                      <button className="btn-sm btn-sky" onClick={loadMilestonesFromPhases} title="Line items, plus any approved variations on the linked job">
                        ↓ Load from line items
                      </button>
                      {planOfJobQuote() && (
                        <button className="btn-sm btn-primary" onClick={loadMilestonesFromQuotePlan} title="The deposit, stages and retention agreed in the quote's payment plan">
                          💳 Use the quote's payment plan
                        </button>
                      )}
                      <button className="btn-sm btn-outline" onClick={() => setMilestones(p => [...p, BLANK_MILESTONE()])}>
                        + Add milestone
                      </button>
                    </div>

                    {selectedMilestoneIds.size > 0 && (
                      <div style={{ marginBottom: 10, padding: '8px 12px', background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 6, fontSize: 12, color: '#3730a3', fontWeight: 600 }}>
                        ✓ {selectedMilestoneIds.size} row{selectedMilestoneIds.size > 1 ? 's' : ''} ticked — {editing ? 'Update Invoice' : 'Create Invoice'} below will bill only {selectedMilestoneIds.size > 1 ? 'these' : 'this'}, not the full Line Items total.
                      </div>
                    )}

                    {/* Milestones table */}
                    <div style={{ border: '1.5px solid var(--border)', borderRadius: 6, overflow: 'hidden', marginBottom: 8 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '28px 1fr 100px 110px 80px 28px', gap: 0, background: '#f0f2f4', padding: '6px 10px', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--muted)' }}>
                        <input
                          type="checkbox"
                          style={{ width: 'auto', cursor: 'pointer' }}
                          checked={milestones.length > 0 && milestones.every(m => selectedMilestoneIds.has(m.id))}
                          onChange={e => setSelectedMilestoneIds(e.target.checked ? new Set(milestones.map(m => m.id)) : new Set())}
                        />
                        <span>Description</span><span style={{ textAlign: 'right' }}>Amount</span><span style={{ textAlign: 'center' }}>Due Date</span><span style={{ textAlign: 'center' }}>Paid</span><span />
                      </div>
                      {/* Read-only rows for prior invoices on the same job */}
                      {fromJobId && invoices
                        .filter(i => i.jobId === fromJobId && i.id !== editing?.id)
                        .map(i => (
                          <div key={i.id} style={{ display: 'grid', gridTemplateColumns: '28px 1fr 100px 110px 80px 28px', gap: 0, borderTop: '1px solid var(--border)', padding: '4px 6px', alignItems: 'center', background: i.status === 'paid' ? '#f0f7e6' : '#fffbf0', opacity: 0.85 }}>
                            <span />
                            <span style={{ fontSize: 12, color: 'var(--muted)', fontStyle: 'italic' }}>
                              {i.ref} — {i.status.charAt(0).toUpperCase() + i.status.slice(1)}
                            </span>
                            <span style={{ textAlign: 'right', fontSize: 12, fontFamily: 'DM Mono, monospace', color: 'var(--muted)', paddingRight: 4 }}>{fmt(i.total)}</span>
                            <span style={{ textAlign: 'center', fontSize: 11, color: 'var(--muted)' }}>{i.dueDate || '—'}</span>
                            <span style={{ textAlign: 'center', fontSize: 13 }}>{i.status === 'paid' ? <span style={{ color: '#7ab533', fontWeight: 700 }}>✓</span> : '—'}</span>
                            <span />
                          </div>
                        ))
                      }
                      {milestones.map(m => (
                        <div key={m.id} style={{ display: 'grid', gridTemplateColumns: '28px 1fr 100px 110px 80px 28px', gap: 0, borderTop: '1px solid var(--border)', padding: '4px 6px', alignItems: 'center', background: selectedMilestoneIds.has(m.id) ? '#f0f7e6' : undefined }}>
                          <input
                            type="checkbox"
                            checked={selectedMilestoneIds.has(m.id)}
                            onChange={e => setSelectedMilestoneIds(prev => {
                              const next = new Set(prev)
                              e.target.checked ? next.add(m.id) : next.delete(m.id)
                              return next
                            })}
                            style={{ width: 'auto', cursor: 'pointer' }}
                          />
                          <input
                            value={m.description}
                            onChange={e => updateMilestone(m.id, 'description', e.target.value)}
                            placeholder="e.g. Site Establishment — Materials"
                            style={{ border: 'none', outline: 'none', fontSize: 13, padding: '4px 4px' }}
                          />
                          <NumInput
                            type="number"
                            value={m.amount || ''}
                            onChange={e => updateMilestone(m.id, 'amount', Number(e.target.value))}
                            placeholder="0.00"
                            style={{ border: 'none', outline: 'none', fontSize: 13, textAlign: 'right', padding: '4px 4px', fontFamily: 'DM Mono, monospace' }}
                          />
                          <input
                            type="date"
                            value={m.dueDate}
                            onChange={e => updateMilestone(m.id, 'dueDate', e.target.value)}
                            style={{ border: 'none', outline: 'none', fontSize: 12, padding: '4px 4px' }}
                          />
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                            <input
                              type="checkbox"
                              checked={m.paid}
                              onChange={e => {
                                updateMilestone(m.id, 'paid', e.target.checked)
                                if (e.target.checked) updateMilestone(m.id, 'paidDate', new Date().toISOString().split('T')[0])
                                else updateMilestone(m.id, 'paidDate', '')
                              }}
                              style={{ width: 'auto', cursor: 'pointer' }}
                            />
                            {m.paid && <span style={{ fontSize: 11, color: '#7ab533', fontWeight: 700 }}>✓</span>}
                          </div>
                          <button className="rm-btn" onClick={() => setMilestones(p => p.filter(x => x.id !== m.id))}>×</button>
                        </div>
                      ))}
                    </div>

                    {/* Running total check — only meaningful when nothing's ticked, i.e. this
                        payment plan is meant to be a schedule for the full invoice total.
                        With rows ticked, the green banner above already says what's billed. */}
                    {selectedMilestoneIds.size === 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '6px 10px', borderRadius: 6, background: Math.abs(milestoneDiff) > 0.01 ? '#fff3cd' : '#f0f7e6' }}>
                        <span style={{ color: 'var(--muted)' }}>
                          Milestones total: <strong style={{ fontFamily: 'DM Mono, monospace' }}>{fmt(milestonesTotal)}</strong>
                          {' · '}Invoice total: <strong style={{ fontFamily: 'DM Mono, monospace' }}>{fmt(total)}</strong>
                        </span>
                        {Math.abs(milestoneDiff) > 0.01
                          ? <span style={{ color: '#856404', fontWeight: 600 }}>⚠ {fmt(Math.abs(milestoneDiff))} {milestoneDiff > 0 ? 'under' : 'over'}</span>
                          : <span style={{ color: '#7ab533', fontWeight: 600 }}>✓ Balanced</span>
                        }
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* ── Xero Sync ── */}
              <div style={{ borderTop: '2px solid var(--border)', paddingTop: 16, marginBottom: 16 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', marginBottom: syncToXero ? 12 : 0 }}>
                  <input
                    type="checkbox"
                    checked={syncToXero}
                    onChange={e => { setSyncToXero(e.target.checked); setXeroError(null) }}
                    style={{ width: 'auto' }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>🔗 Sync to Xero Accounting</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>Push this invoice to Xero as a sales invoice — cost is always tracked here regardless</div>
                  </div>
                </label>

                {syncToXero && (
                  <div style={{ padding: '10px 14px', borderRadius: 6, background: '#f8f9fa', border: '1px solid var(--border)', fontSize: 13 }}>
                    {xeroConnected ? (
                      xeroInvoiceId ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                          <span style={{ color: '#2e7d32', fontWeight: 600 }}>✓ Synced to Xero</span>
                          <span style={{ color: 'var(--muted)', fontSize: 11, fontFamily: 'DM Mono, monospace' }}>{xeroInvoiceId.slice(0, 8)}…</span>
                          <button
                            type="button"
                            onClick={() => handleSave(true)}
                            disabled={xeroPushing || saving}
                            style={{ fontSize: 11, padding: '3px 10px', borderRadius: 5, border: '1px solid #a5d6a7', background: '#e8f5e9', color: '#2e7d32', cursor: 'pointer' }}
                          >{xeroPushing ? 'Sending…' : '↻ Save & re-send'}</button>
                          <span style={{ flexBasis: '100%', color: 'var(--muted)', fontSize: 12 }}>
                            Saving a change to the lines, name, dates or VAT updates this invoice in Xero{xeroTenantName ? ` (${xeroTenantName})` : ''}. Lines edited directly in Xero are replaced. Notes, email and address are not sent.
                          </span>
                        </div>
                      ) : (
                        <div style={{ color: 'var(--muted)' }}>
                          Connected: <strong>{xeroTenantName}</strong>
                          <span style={{ marginLeft: 8, fontSize: 12 }}>— invoice will be pushed to Xero when saved</span>
                        </div>
                      )
                    ) : (
                      <div style={{ color: '#856404', background: '#fff3cd', borderRadius: 4, padding: '8px 10px', fontSize: 12 }}>
                        ⚠ Xero not connected. Go to <strong>Settings → Integrations</strong> to connect your Xero account.
                      </div>
                    )}
                    {xeroError && (
                      <div style={{ marginTop: 8, color: '#c0392b', fontSize: 12, background: '#fdf2f2', borderRadius: 4, padding: '6px 10px' }}>
                        ⚠ {xeroError}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="fg">
                <label>Notes</label>
                <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} placeholder="Payment details, bank info, etc." />
              </div>

              <div className="fg">
                <label>Status</label>
                <select value={status} onChange={e => setStatus(e.target.value as Invoice['status'])}>
                  <option value="draft">Draft</option>
                  <option value="sent">Sent</option>
                  <option value="paid">Paid</option>
                  <option value="overdue">Overdue</option>
                </select>
              </div>
            </div>
            <div className="form-modal-ft">
              <button className="btn btn-outline" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={() => handleSave()} disabled={saving || xeroPushing}>
                {xeroPushing ? '🔗 Syncing to Xero…' : saving ? 'Saving…' : payPlanOn && selectedMilestoneIds.size > 0
                  ? `📄 Invoice ${selectedMilestoneIds.size} selected`
                  : editing ? (xeroUpdateDue ? 'Update Invoice & Xero' : 'Update Invoice') : 'Create Invoice'}
              </button>
            </div>
            {!isMaximized && <ModalResizeHandle onMouseDown={onResizeMouseDown} />}
          </div>
        </div>
      )}
    </>
  )
}
