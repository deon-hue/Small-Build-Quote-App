'use client'

import { useEffect, useState } from 'react'
import NumInput from '@/components/NumInput'
import TalkButton from '@/components/TalkButton'
import { useDictatedText } from '@/components/useDictatedText'
import Link from 'next/link'
import { useSubPortal } from '@/contexts/SubPortalContext'
import type { SubTimeEntry } from '@/contexts/SubPortalContext'
import { buildDayBodies, type DayType } from '@/lib/sub-day-type'
import SubWeekEarnings from '@/components/SubWeekEarnings'
import { paidHours, payForHours, contractPay, hourlyFigure, hasRate, hoursWords, portalMoney, portalHours, weekEarnings, FULL_DAY_HOURS } from '@/lib/sub-pay'

const gbp = (n: number) => `£${n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fmtDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const fmtDay  = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const todayISO = () => new Date().toISOString().slice(0, 10)

function getWeekStart(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00')
  const day = d.getDay()
  d.setDate(d.getDate() - (day === 0 ? 6 : day - 1))
  return d.toISOString().slice(0, 10)
}

function rateLabel(e: SubTimeEntry): string {
  // a day the office has priced says how; a day still waiting shows its hours (its money is worked out from them)
  if (e.source !== 'admin') return ''
  if (e.rate_type === 'custom') return 'Agreed amount'
  const typeStr = e.rate_type === 'day' ? 'Day rate' : e.rate_type === 'half_day' ? 'Half day' : e.rate_type === 'hourly' ? 'Hourly' : e.rate_type ?? ''
  const amtStr  = e.rate_amount ? ` · £${Number(e.rate_amount).toFixed(2)}${e.rate_type === 'hourly' ? '/hr' : ''}` : ''
  return typeStr + amtStr
}

function weekStatusPriority(status: string): number {
  return { paid: 4, approved: 3, submitted: 2, queried: 1, rejected: 1, pending: 0 }[status] ?? 0
}

function effectiveStatus(e: SubTimeEntry): string {
  if (e.status === 'paid') return 'paid'
  if (e.payment_method != null) return 'paid'
  return e.status
}

const STATUS_STYLE: Record<string, { bg: string; text: string }> = {
  approved:  { bg: '#dcfce7', text: '#166534' },
  submitted: { bg: '#fef9c3', text: '#854d0e' },
  queried:   { bg: '#ffedd5', text: '#9a3412' },
  rejected:  { bg: '#fee2e2', text: '#991b1b' },
  paid:      { bg: '#dbeafe', text: '#1e40af' },
  pending:   { bg: '#f1f5f9', text: '#64748b' },
}

const BLANK_ENTRY: ParsedEntry = { date: '', startTime: null, finishTime: null, breakMins: 30, totalHours: 0, description: '', contractId: null, jobId: null }

interface ParsedEntry {
  date: string
  startTime: string | null
  finishTime: string | null
  breakMins: number
  totalHours: number
  description: string
  contractId: string | null
  jobId: string | null
}

export default function SubTimesheetsScreen({ mode }: { mode: 'add' | 'history' }) {
  const { timeEntries, contracts, jobs, subRates, loading, reload } = useSubPortal()

  const [aiText, setAiText] = useState('')
  const [parsing, setParsing] = useState(false)
  const [parseError, setParseError] = useState('')
  // The simple form is what opens; the describe-your-day box is an optional shortcut (parsed = null shows it)
  const [parsed, setParsed] = useState<ParsedEntry | null>(BLANK_ENTRY)

  // Form fields (pre-filled by AI, editable by sub)
  const [formDate, setFormDate] = useState(todayISO())
  const [formStart, setFormStart] = useState('')
  const [formFinish, setFormFinish] = useState('')
  const [formBreak, setFormBreak] = useState('30')
  const [formDesc, setFormDesc] = useState('')
  // Primary: job-based
  const [formJobId, setFormJobId] = useState('')
  // Secondary: specific contract (optional)
  const [formContractId, setFormContractId] = useState('')

  // one job, or a split day (morning at one job, afternoon at another); see lib/sub-day-type.ts
  const [dayType, setDayType] = useState<DayType>('one')
  const [formBreak2, setFormBreak2] = useState('0')
  const [formJobId2, setFormJobId2] = useState('')
  const [formDesc2, setFormDesc2] = useState('')
  const [formStart2, setFormStart2] = useState('')
  const [formFinish2, setFormFinish2] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitted, setSubmitted] = useState(false)

  // Find contracts matching the selected job
  const jobContracts = formJobId ? contracts.filter(c => c.job_id === formJobId) : []

  const contractById = Object.fromEntries(contracts.map(c => [c.id, c]))

  async function parseWithAI() {
    if (!aiText.trim()) return
    setParsing(true); setParseError('')
    try {
      const res = await fetch('/api/sub-portal/parse-timesheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: aiText,
          today: todayISO(),
          contracts: contracts.map(c => ({
            id: c.id,
            description: c.description,
            job_type: c.job_type,
            job_address: c.job_address,
            type: c.type,
            rate_type: c.rate_type,
          })),
          jobs: jobs.map(j => ({ id: j.id, client: j.client, type: j.type, address: j.address })),
        }),
      })
      const data = await res.json() as { parsed?: ParsedEntry; error?: string }
      if (!res.ok || data.error) { setParseError(data.error || 'Parse failed'); return }
      const p = data.parsed!
      setParsed(p)
      setFormDate(p.date || todayISO())
      setFormStart(p.startTime ?? '')
      setFormFinish(p.finishTime ?? '')
      setFormBreak(String(p.breakMins ?? 0))
      setFormDesc(p.description ?? '')
      if (p.jobId) setFormJobId(p.jobId)
      if (p.contractId) setFormContractId(p.contractId)
    } catch {
      setParseError('Network error — please try again.')
    } finally {
      setParsing(false)
    }
  }

  // Talk instead of typing, for the "Describe your day" box and the "What did you work on?" line
  const aiDict = useDictatedText(aiText, setAiText)
  const descDict = useDictatedText(formDesc, setFormDesc)
  // switching between the two views turns the microphone off
  useEffect(() => { aiDict.stop(); descDict.stop() }, [parsed === null]) // eslint-disable-line react-hooks/exhaustive-deps

  function clearForm() {
    aiDict.stop(); descDict.stop(); aiDict.reset(); descDict.reset()
    setParsed(BLANK_ENTRY); setAiText('')
    setFormDate(todayISO()); setFormStart(''); setFormFinish(''); setFormBreak2('0')
    setFormBreak('30'); setFormDesc(''); setFormJobId(''); setFormContractId('')
    setDayType('one'); setFormJobId2(''); setFormDesc2(''); setFormStart2(''); setFormFinish2('')
    setSubmitError(''); setSubmitted(false)
  }

  async function submitTimesheet() {
    if (!formDate) { setSubmitError('Please fill in the date.'); return }
    if (!formJobId && !formContractId) { setSubmitError('Please select a project or job.'); return }

    // a contract has its own rate, so the day choices only apply to a plain job
    const bodies: object[] = []
    if (formContractId) {
      const hours = paidHours(formStart, formFinish, Number(formBreak) || 0)
      if (hours === null) { setSubmitError('Please put in the start and finish times (the finish after the start). You are paid for the time you work.'); return }
      bodies.push({ date: formDate, units: hours, description: formDesc, startTime: formStart, finishTime: formFinish, breakMins: Number(formBreak) || 0, contractId: formContractId })
    } else {
      try {
        bodies.push(...buildDayBodies({
          dayType, date: formDate, rates: subRates, jobId: formJobId, description: formDesc,
          startTime: formStart, finishTime: formFinish, breakMins: Number(formBreak) || 0, secondJobId: formJobId2, secondDescription: formDesc2, secondStartTime: formStart2, secondFinishTime: formFinish2, secondBreakMins: Number(formBreak2) || 0,
        }))
      } catch (e) { setSubmitError(e instanceof Error ? e.message : 'Please check the form.'); return }
    }

    setSubmitting(true); setSubmitError('')
    let sent = 0
    try {
      for (let n = 0; n < bodies.length; n++) {
        const res = await fetch('/api/sub-portal/submit-timesheet', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodies[n]),
        })
        const data = await res.json()
        if (!res.ok || data.error) {
          if (n === 1) {
            // the morning job was sent, the afternoon one was not: leave the form ready to send just the second half
            reload()
            setFormJobId(formJobId2); setFormDesc(formDesc2); setFormStart(formStart2); setFormFinish(formFinish2); setFormBreak(formBreak2); setDayType('one'); setFormJobId2(''); setFormDesc2(''); setFormStart2(''); setFormFinish2(''); setFormBreak2('0')
            setSubmitError('Your first job was sent, but the second one failed: ' + (data.error || 'Submit failed') + ' The form now has just the second job, so press Submit again.')
          } else setSubmitError(data.error || 'Submit failed')
          return
        }
        sent++
      }
      setSubmitted(true)
      reload()
      setTimeout(clearForm, 2500)
    } catch {
      if (sent > 0) {
        reload()
        setFormJobId(formJobId2); setFormDesc(formDesc2); setFormStart(formStart2); setFormFinish(formFinish2); setFormBreak(formBreak2); setDayType('one'); setFormJobId2(''); setFormDesc2(''); setFormStart2(''); setFormFinish2(''); setFormBreak2('0')
        setSubmitError('Your first job was sent, but the connection dropped before the second one. The form now has just the second job, so press Submit again.')
      } else setSubmitError('Network error — please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  // Group time entries by week (Monday start)
  const weekMap = new Map<string, SubTimeEntry[]>()
  for (const e of timeEntries) {
    const ws = getWeekStart(e.entry_date)
    if (!weekMap.has(ws)) weekMap.set(ws, [])
    weekMap.get(ws)!.push(e)
  }
  const weeks = Array.from(weekMap.entries()).sort((a, b) => b[0].localeCompare(a[0]))

  const [expandedWeeks, setExpandedWeeks] = useState<Set<string>>(new Set())
  function toggleWeek(ws: string) {
    setExpandedWeeks(prev => {
      const next = new Set(prev)
      next.has(ws) ? next.delete(ws) : next.add(ws)
      return next
    })
  }

  if (loading) return <div className="portal-loading">Loading timesheets…</div>

  const hasJobs = jobs.length > 0
  // a split day (two jobs) is for a plain job: a contract has its own rate
  const canPick = hasJobs && !formContractId
  const dt: DayType = canPick ? dayType : 'one'

  // what the times in the form come to: the hours paid, and the money before the office approves it
  const dayHours = [paidHours(formStart, formFinish, Number(formBreak) || 0), ...(dt === 'split' ? [paidHours(formStart2, formFinish2, Number(formBreak2) || 0)] : [])]
  const formContract = formContractId ? contractById[formContractId] : null
  const hoursSoFar = dayHours.reduce<number>((s, h) => s + (h ?? 0), 0)
  const moneySoFar = dayHours.reduce<number>((s, h) => s + (h === null ? 0 : formContract
    ? contractPay({ units: h }, formContract)?.amount ?? 0
    : payForHours(h, subRates)?.amount ?? 0), 0)
  const dayBtn = (on: boolean): React.CSSProperties => ({ flex: 1, padding: '10px 6px', minHeight: 42, borderRadius: 8, border: '1px solid ' + (on ? '#7ab533' : '#e2e8f0'), background: on ? '#f1f8e6' : '#fff', color: on ? '#3f6212' : '#475569', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' })

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', padding: '24px 16px' }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>{mode === 'add' ? 'Add my time' : 'Timesheets'}</h1>
      <p style={{ fontSize: 14, color: '#64748b', marginBottom: 20 }}>
        {mode === 'add'
          ? 'Add the day you worked: the job, the start and finish times and your lunch. You are paid for that time, rounded up to the half hour, once your office approves it.'
          : 'The days you have recorded, by week, and whether each has been approved or paid.'}
      </p>

      {/* ── Entry form ── */}
      {mode === 'add' && !submitted && (
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 18, marginBottom: 28 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#374151', marginBottom: 10 }}>{parsed ? '🕒 Add your time' : '✨ Describe your day'}</div>

          {!parsed ? (
            <>
              <textarea
                value={aiText}
                onChange={e => { aiDict.stop(); setAiText(e.target.value) }}
                placeholder={'e.g. "On site from 8am to 5:30pm at the Acacia Road job, 30 min break, laying floor screed"\nor "Half day at the Camden extension, plastering internal walls"'}
                rows={3}
                style={{ width: '100%', padding: '10px 12px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 13, resize: 'vertical', boxSizing: 'border-box', fontFamily: 'inherit', lineHeight: 1.5 }}
                onKeyDown={e => { if (e.key === 'Enter' && e.metaKey) parseWithAI() }}
              />
              {parseError && <div style={{ fontSize: 12, color: '#dc2626', marginTop: 6 }}>⚠ {parseError}</div>}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setParsed(BLANK_ENTRY)}
                  style={{ fontSize: 12, color: '#64748b', background: 'none', border: 'none', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
                >
                  Fill in the form instead
                </button>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <TalkButton listening={aiDict.listening} onClick={aiDict.talk} />
                <button
                  onClick={parseWithAI}
                  disabled={parsing || !aiText.trim()}
                  style={{ padding: '9px 20px', background: '#6366f1', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', opacity: (!aiText.trim() || parsing) ? 0.5 : 1 }}
                >
                  {parsing ? 'Parsing…' : '✨ Parse with AI'}
                </button>
                </div>
              </div>
            </>
          ) : (
            <>
              {aiText && (
                <div style={{ fontSize: 12, color: '#16a34a', fontWeight: 600, marginBottom: 12, padding: '7px 10px', background: '#f0fdf4', borderRadius: 7, border: '1px solid #bbf7d0' }}>
                  ✓ AI filled in the details — check everything looks right and submit.
                </div>
              )}

              {!aiText && (
                <div style={{ marginBottom: 10, textAlign: 'right' }}>
                  <button type="button" onClick={() => setParsed(null)} style={{ fontSize: 12, color: '#6366f1', background: 'none', border: 'none', cursor: 'pointer', padding: 0, textDecoration: 'underline' }}>✨ Describe your day instead</button>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>

                {/* Job picker — primary */}
                {hasJobs && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <FieldGroup label="Job / Project *">
                      <select value={formJobId} onChange={e => { setFormJobId(e.target.value); setFormContractId('') }} style={inp}>
                        <option value="">— select job —</option>
                        {jobs.map(j => (
                          <option key={j.id} value={j.id}>
                            {j.client}{j.address ? ` · ${j.address}` : ''}{j.type ? ` (${j.type})` : ''}
                          </option>
                        ))}
                      </select>
                    </FieldGroup>
                  </div>
                )}

                {/* If a job has a specific contract, offer it optionally */}
                {jobContracts.length > 0 && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <FieldGroup label="Under a specific contract (optional)">
                      <select value={formContractId} onChange={e => setFormContractId(e.target.value)} style={inp}>
                        <option value="">— general day rate —</option>
                        {jobContracts.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.description || (c.type === 'rate' ? `${c.rate_type} rate` : 'fixed price')}
                            {c.rate_amount ? ` · £${c.rate_amount}` : ''}
                          </option>
                        ))}
                      </select>
                    </FieldGroup>
                  </div>
                )}

                {/* If sub has contracts but no jobs (older subs), show contract picker */}
                {!hasJobs && contracts.length > 0 && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <FieldGroup label="Contract *">
                      <select value={formContractId} onChange={e => setFormContractId(e.target.value)} style={inp}>
                        <option value="">— select contract —</option>
                        {contracts.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.job_type || c.description}{c.job_address ? ` · ${c.job_address}` : ''}
                          </option>
                        ))}
                      </select>
                    </FieldGroup>
                  </div>
                )}

                {/* How long did you work: a whole day, half a day, or two jobs in one day */}
                {canPick && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <FieldGroup label="Your day">
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button type="button" style={dayBtn(dt === 'one')} onClick={() => setDayType('one')}>One job</button>
                        <button type="button" style={dayBtn(dt === 'split')} onClick={() => setDayType('split')}>Two jobs (split day)</button>
                      </div>
                      {dt === 'split' && <div style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>Two jobs on the same day, for example the morning at one and the afternoon at another. Put in the times for each: each is paid for its own time.</div>}
                    </FieldGroup>
                  </div>
                )}

                {/* Rate display (read-only, from contact record) */}
                {!formContractId && hasRate(subRates) && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <div style={{ fontSize: 12, color: '#64748b', background: '#f1f5f9', borderRadius: 7, padding: '7px 10px', border: '1px solid #e2e8f0' }}>
                      💷 Your rate: <strong>{subRates.dayRate ? `£${subRates.dayRate} a day (${gbp(hourlyFigure(subRates))} an hour, ${FULL_DAY_HOURS} hours is a full day)` : subRates.hourlyRate ? `£${subRates.hourlyRate} an hour` : `£${subRates.halfDayRate} a half day (${gbp(hourlyFigure(subRates))} an hour)`}</strong>. You are paid for the time you work.
                    </div>
                  </div>
                )}

                <FieldGroup label="Date *">
                  <input type="date" style={inp} value={formDate} onChange={e => setFormDate(e.target.value)} />
                </FieldGroup>

                {dt !== 'split' && (<>
                  <div style={{ gridColumn: '1 / -1' }} />

                  <FieldGroup label="Start time *">
                    <input type="time" style={inp} value={formStart} onChange={e => setFormStart(e.target.value)} />
                  </FieldGroup>

                  <FieldGroup label="Finish time *">
                    <input type="time" style={inp} value={formFinish} onChange={e => setFormFinish(e.target.value)} />
                  </FieldGroup>

                  <FieldGroup label="Lunch / break (mins)">
                    <NumInput type="number" inputMode="numeric" min={0} step={5} style={inp} value={formBreak} onChange={e => setFormBreak(e.target.value)} />
                  </FieldGroup>
                </>)}

                <div style={{ gridColumn: '1 / -1' }}>
                  <FieldGroup label={dt === 'split' ? 'What did you do on the first job?' : 'Description of work'}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input style={inp} value={formDesc} onChange={e => { descDict.stop(); setFormDesc(e.target.value) }} placeholder="What did you work on?" />
                      <TalkButton compact listening={descDict.listening} onClick={descDict.talk} />
                    </div>
                  </FieldGroup>
                </div>

                {/* Split day: when each half was, if they want to say */}
                {dt === 'split' && (<>
                  <FieldGroup label="First job: start time *">
                    <input type="time" style={inp} value={formStart} onChange={e => setFormStart(e.target.value)} />
                  </FieldGroup>
                  <FieldGroup label="First job: finish time *">
                    <input type="time" style={inp} value={formFinish} onChange={e => setFormFinish(e.target.value)} />
                  </FieldGroup>
                  <FieldGroup label="First job: lunch / break (mins)">
                    <NumInput type="number" inputMode="numeric" min={0} step={5} style={inp} value={formBreak} onChange={e => setFormBreak(e.target.value)} />
                  </FieldGroup>
                </>)}

                {/* Split day: the second job, the other half of the day */}
                {dt === 'split' && (<>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <FieldGroup label="Second job *">
                      <select value={formJobId2} onChange={e => setFormJobId2(e.target.value)} style={inp}>
                        <option value="">— select the second job —</option>
                        {jobs.filter(j => j.id !== formJobId).map(j => (
                          <option key={j.id} value={j.id}>
                            {j.client}{j.address ? ` · ${j.address}` : ''}{j.type ? ` (${j.type})` : ''}
                          </option>
                        ))}
                      </select>
                    </FieldGroup>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <FieldGroup label="What did you do on the second job?">
                      <input style={inp} value={formDesc2} onChange={e => setFormDesc2(e.target.value)} placeholder="What did you work on?" />
                    </FieldGroup>
                  </div>
                  <FieldGroup label="Second job: start time *">
                    <input type="time" style={inp} value={formStart2} onChange={e => setFormStart2(e.target.value)} />
                  </FieldGroup>
                  <FieldGroup label="Second job: finish time *">
                    <input type="time" style={inp} value={formFinish2} onChange={e => setFormFinish2(e.target.value)} />
                  </FieldGroup>
                  <FieldGroup label="Second job: lunch / break (mins)">
                    <NumInput type="number" inputMode="numeric" min={0} step={5} style={inp} value={formBreak2} onChange={e => setFormBreak2(e.target.value)} />
                  </FieldGroup>
                </>)}

                {/* what the times come to */}
                {hoursSoFar > 0 && (
                  <div style={{ gridColumn: '1 / -1', background: '#f1f8e6', border: '1px solid #cfe6a8', borderRadius: 8, padding: '10px 12px', fontSize: 14, color: '#3f6212' }}>
                    <strong>{hoursWords(hoursSoFar)}{moneySoFar > 0 ? `: ${gbp(moneySoFar)}` : ''}</strong>
                    <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>Your time, less the break, rounded up to the next half hour.{moneySoFar > 0 ? ' Your office approves it.' : ''}{dt === 'split' && dayHours.some(h => h === null) ? ' Add the times for both jobs.' : ''}</div>
                  </div>
                )}
              </div>

              {submitError && <div style={{ fontSize: 12, color: '#dc2626', marginTop: 8 }}>⚠ {submitError}</div>}

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                <button onClick={clearForm} style={{ padding: '8px 16px', border: '1px solid #d1d5db', borderRadius: 8, background: '#fff', fontSize: 13, cursor: 'pointer' }}>
                  ✗ Clear
                </button>
                <button
                  onClick={submitTimesheet}
                  disabled={submitting}
                  style={{ padding: '8px 20px', background: '#10b981', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer', opacity: submitting ? 0.6 : 1 }}
                >
                  {submitting ? 'Submitting…' : '✓ Submit Timesheet'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {mode === 'add' && submitted && (
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '16px 20px', marginBottom: 24, fontSize: 14, color: '#166534', fontWeight: 600, textAlign: 'center' }}>
          ✓ Timesheet submitted — your site manager will review it shortly.
          <div style={{ marginTop: 8, fontWeight: 500 }}><Link href="/sub-portal/timesheets" style={{ color: '#166534' }}>See my timesheets →</Link></div>
        </div>
      )}

      {/* ── History (its own page, opened from the Timesheets tile) ── */}
      {mode === 'history' && (<>
      <Link href="/sub-portal/add-time" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '14px', marginBottom: 18, background: '#7ab533', color: '#fff', borderRadius: 12, fontSize: 17, fontWeight: 700, textDecoration: 'none' }}>＋ Add my time</Link>
      <div style={{ marginBottom: 18 }}><SubWeekEarnings entries={timeEntries} rates={subRates} contracts={contracts} /></div>

      {timeEntries.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8' }}>
          <div style={{ fontSize: 36, marginBottom: 10 }}>📋</div>
          <div style={{ fontSize: 13 }}>No timesheets yet — log your first entry above.</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {weeks.map(([ws, entries]) => {
            const isOpen = expandedWeeks.has(ws)
            const sorted = [...entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date))
            const topStatus = sorted.reduce((best, e) => weekStatusPriority(effectiveStatus(e)) > weekStatusPriority(best) ? effectiveStatus(e) : best, effectiveStatus(sorted[0]))
            const sc = STATUS_STYLE[topStatus] ?? { bg: '#f1f5f9', text: '#64748b' }
            const pay = weekEarnings(entries, subRates, contracts)

            return (
              <div key={ws} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden' }}>
                {/* Week header — click to expand */}
                <button
                  onClick={() => toggleWeek(ws)}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', background: 'none', border: 'none', cursor: 'pointer', gap: 10, textAlign: 'left' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: 1 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>w/c {fmtDate(ws)}</span>
                    <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 99, background: sc.bg, color: sc.text }}>{topStatus}</span>
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>{entries.length} day{entries.length !== 1 ? 's' : ''}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                    <div style={{ textAlign: 'right' }}>
                      {pay.hasMoney && <div style={{ fontSize: 15, fontWeight: 700, fontFamily: 'monospace', color: '#0f172a' }}>{gbp(pay.total)}</div>}
                      {pay.hours > 0 && <div style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>{pay.hours}h</div>}
                      {pay.waiting > 0 && <div style={{ fontSize: 11, color: '#854d0e' }}>{gbp(pay.waiting)} to approve</div>}
                    </div>
                    <span style={{ fontSize: 14, color: '#94a3b8' }}>{isOpen ? '▲' : '▼'}</span>
                  </div>
                </button>

                {/* Expanded day rows */}
                {isOpen && (
                  <div style={{ borderTop: '1px solid #f1f5f9' }}>
                    {sorted.map(e => {
                      const contract = e.sub_contract_id ? contractById[e.sub_contract_id] : null
                      const jobEntry = !e.sub_contract_id && e.job_id ? jobs.find(j => j.id === e.job_id) : null
                      const ds = STATUS_STYLE[effectiveStatus(e)] ?? { bg: '#f1f5f9', text: '#64748b' }
                      const payLabel = rateLabel(e)
                      const money = portalMoney(e, subRates, contracts)
                      const hrs = portalHours(e)
                      return (
                        <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, padding: '12px 16px', borderBottom: '1px solid #f8fafc' }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 3 }}>
                              <span style={{ fontSize: 12, fontWeight: 700, color: '#374151' }}>{fmtDay(e.entry_date)}</span>
                              <span style={{ fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 99, background: ds.bg, color: ds.text }}>{effectiveStatus(e)}</span>
                              {e.source === 'admin' && e.submitted_by !== 'subcontractor' && (
                                <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 99, background: '#f0f9ff', color: '#0369a1', border: '1px solid #bae6fd' }}>office logged</span>
                              )}
                              {payLabel && (
                                <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 99, background: '#f5f3ff', color: '#6d28d9', border: '1px solid #ddd6fe' }}>{payLabel}</span>
                              )}
                            </div>
                            {(contract || jobEntry) && (
                              <div style={{ fontSize: 11, color: '#6366f1', fontWeight: 600 }}>
                                {contract ? (contract.job_type || contract.description) + (contract.job_address ? ` · ${contract.job_address}` : '') : ''}
                                {jobEntry ? jobEntry.client + (jobEntry.address ? ` · ${jobEntry.address}` : '') : ''}
                              </div>
                            )}
                            {e.notes && <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{e.notes}</div>}
                            {e.start_time && e.finish_time && (
                              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 1 }}>
                                {e.start_time.slice(0, 5)} – {e.finish_time.slice(0, 5)}{e.break_mins > 0 ? ` (${e.break_mins}min break)` : ''}
                              </div>
                            )}
                            {(e.status === 'paid' || e.payment_method) && (
                              <div style={{ fontSize: 11, color: '#1e40af', marginTop: 2 }}>
                                ✓ {e.payment_method === 'bill' ? 'Bill payment' : 'Cash'}{e.paid_date ? ` · ${fmtDate(e.paid_date)}` : ''}
                              </div>
                            )}
                            {e.admin_notes && (
                              <div style={{ marginTop: 4, fontSize: 11, padding: '4px 8px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 5, color: '#92400e' }}>
                                💬 {e.admin_notes}
                              </div>
                            )}
                            {e.status === 'queried' && e.source !== 'admin' && (
                              <Link href="/sub-portal/messages" style={{ display: 'inline-block', marginTop: 6, padding: '8px 14px', background: '#ea580c', color: '#fff', borderRadius: 8, fontSize: 14, fontWeight: 700, textDecoration: 'none' }}>Reply or change the times →</Link>
                            )}
                          </div>
                          <div style={{ fontSize: 15, fontWeight: 700, fontFamily: 'monospace', color: '#0f172a', flexShrink: 0, textAlign: 'right' }}>
                            {money ? gbp(money.amount) : `${hrs}h`}
                            {money && <div style={{ fontSize: 11, fontWeight: 600, color: money.waiting ? '#854d0e' : '#64748b', fontFamily: 'inherit' }}>{hrs > 0 ? `${hrs}h` : ''}{money.waiting ? ' · to approve' : ''}</div>}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
      </>)}
    </div>
  )
}

function FieldGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 10, fontWeight: 600, color: '#64748b', marginBottom: 3, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</label>
      {children}
    </div>
  )
}

// 16px text and a taller box so a phone doesn't zoom in on the field and it is easy to tap
const inp: React.CSSProperties = { width: '100%', padding: '10px 10px', minHeight: 42, border: '1px solid #e2e8f0', borderRadius: 7, fontSize: 16, boxSizing: 'border-box' }
