'use client'

// The "Photos & files" strip near the top of a quote, and the window it opens. The window holds the same Attachments box as the quote's left-hand column (components/QuoteAttachments.tsx), on the same
// list, so what is added or ticked in one shows in the other. The strip is there because the box sits low in a column that scrolls on its own and is easy to miss.

import { useState } from 'react'
import QuoteAttachments from '@/components/QuoteAttachments'
import { isShownToClient } from '@/lib/portal-files'
import type { QuoteDocument } from '@/lib/types'

interface Props {
  quoteId: string
  attachments: QuoteDocument[]
  onAttachmentsChange: (docs: QuoteDocument[]) => void
  customer?: { name?: string; email?: string; phone?: string }
  leadId?: string | null
}

/** "3 files · 2 ticked for your client" (the tick count is left out until the database has the tick) */
export function fileCountWords(attachments: QuoteDocument[]): string {
  if (!attachments.length) return 'none added yet'
  const words = `${attachments.length} file${attachments.length === 1 ? '' : 's'}`
  if (attachments.some(a => a.showToClient === undefined)) return words
  return `${words} · ${attachments.filter(isShownToClient).length} ticked for your client`
}

export default function QuotePhotosFiles(props: Props) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: 'var(--cream)', border: '1.5px solid var(--border)', borderRadius: 8, padding: '10px 18px', marginBottom: 16 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>📎 Photos &amp; files</span>
        {/* on a narrow screen the button drops underneath rather than squeezing these words to one word a line */}
        <span style={{ fontSize: 12, color: 'var(--muted)', flex: '1 1 160px', minWidth: 0 }}>{fileCountWords(props.attachments)}</span>
        <button type="button" className="btn-sm btn-primary" style={{ fontSize: 12, whiteSpace: 'nowrap' }} onClick={() => setOpen(true)}>＋ Add or choose files</button>
      </div>

      {open && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setOpen(false) }}>
          <div className="modal-box" role="dialog" aria-label="Photos and files" style={{ width: 'min(520px,96vw)' }}>
            <div className="modal-hd" style={{ cursor: 'default' }}>
              <div style={{ fontWeight: 700 }}>📎 Photos &amp; files</div>
              <button type="button" className="modal-close" onClick={() => setOpen(false)} aria-label="Close">×</button>
            </div>
            <div style={{ padding: '16px 22px', overflowY: 'auto', minHeight: 0, flex: 1 }}>
              <QuoteAttachments {...props} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '12px 22px', borderTop: '1px solid var(--border)', flexShrink: 0 }}>
              <button type="button" className="btn-sm btn-primary" style={{ padding: '8px 24px', fontSize: 13 }} onClick={() => setOpen(false)}>Done</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
