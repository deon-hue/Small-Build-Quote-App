'use client'

// The "Electrical schedule" button: asks whether to show the extra prices and VAT, then opens the sheet to print or save as PDF.
// Who it is for comes from the props, or from the ScheduleHeaderProvider round the quote (safe with neither).

import React, { createContext, useContext, useState } from 'react'
import { createPortal } from 'react-dom'
import { buildElectricalSchedule, electricalScheduleHtml, type ScheduleHeader, type ScheduleSource } from '@/lib/electrics-schedule'
import { showHtmlDocument } from '@/lib/open-document'

type Header = ScheduleHeader & { vat?: boolean }

const HeaderContext = createContext<Header>({})
export const ScheduleHeaderProvider = HeaderContext.Provider

function open(html: string) {
  if (showHtmlDocument(html, { title: 'Electrical schedule' })) return
  const win = window.open('', '_blank')
  if (!win) { alert('Please allow pop-ups for this site to print the electrical schedule.'); return }
  win.document.write(html)
  win.document.close()
  win.focus()
  win.print()
}

export default function ElectricalScheduleButton({ sources, header, className, style }: {
  sources: ScheduleSource[]
  header?: Header
  className?: string
  style?: React.CSSProperties
}) {
  const around = useContext(HeaderContext)
  const h = header ?? around
  const [asking, setAsking] = useState(false)
  const [prices, setPrices] = useState(true)
  const [vat, setVat] = useState<boolean | null>(null)
  const withVat = vat ?? h.vat ?? true
  if (sources.length === 0) return null

  function print() {
    const schedule = buildElectricalSchedule(sources, withVat)
    setAsking(false)
    open(electricalScheduleHtml(schedule, h, { showPrices: prices, vat: withVat, date: new Date().toLocaleDateString('en-GB') }))
  }

  // the app's global input style stretches a tick box across the row
  const box: React.CSSProperties = { width: 16, height: 16, flex: '0 0 auto', margin: '2px 0 0' }
  const tick: React.CSSProperties = { display: 'flex', gap: 8, alignItems: 'flex-start', marginBottom: 10, cursor: 'pointer' }
  return (
    <>
      <button type="button" className={className} style={style} onClick={() => setAsking(true)}
        title="Print the electrics room by room, to give the electrician and agree extras with the client">
        ⚡ Electrical schedule
      </button>
      {asking && createPortal(
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 100002, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div role="dialog" aria-label="Electrical schedule" style={{ background: '#fff', color: '#1e293b', borderRadius: 10, padding: 18, maxWidth: 380, width: '100%', fontSize: 13, lineHeight: 1.45 }}>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>Electrical schedule</div>
            <p style={{ margin: '0 0 12px', color: '#64748b' }}>Every room with what the quote includes, space to write what was fitted, and signatures. Your cost prices are not on it.</p>
            <label style={tick}>
              <input type="checkbox" style={box} checked={prices} onChange={e => setPrices(e.target.checked)} />
              <span>Show the client&apos;s price for each extra</span>
            </label>
            <label style={{ ...tick, opacity: prices ? 1 : 0.5 }}>
              <input type="checkbox" style={box} checked={withVat} disabled={!prices} onChange={e => setVat(e.target.checked)} />
              <span>Prices include VAT</span>
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setAsking(false)} style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: 6, padding: '7px 14px', cursor: 'pointer', color: '#1e293b' }}>Cancel</button>
              <button type="button" onClick={print} style={{ background: '#16a34a', border: 'none', borderRadius: 6, padding: '7px 14px', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Print / Save PDF</button>
            </div>
          </div>
        </div>, document.body)}
    </>
  )
}
