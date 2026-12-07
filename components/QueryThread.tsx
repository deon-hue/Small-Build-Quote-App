'use client'

// The conversation about a queried timesheet, shown to both sides. `me` is whose screen it is on.

import type { QueryMessage } from '@/lib/sub-query'

export default function QueryThread({ thread, me, otherName, size = 12 }: { thread: QueryMessage[]; me: 'office' | 'sub'; otherName: string; size?: number }) {
  if (thread.length === 0) return null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, margin: '8px 0' }}>
      {thread.map((m, i) => {
        const mine = m.from === me
        const at = new Date(m.at)
        return (
          <div key={i} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '88%', background: mine ? '#eaf2d3' : '#fff7ed', border: `1px solid ${mine ? '#cfe3a0' : '#fed7aa'}`, borderRadius: 10, padding: '7px 10px' }}>
            <div style={{ fontSize: size - 2, color: '#64748b', fontWeight: 600 }}>
              {mine ? 'You' : otherName}{Number.isNaN(at.getTime()) ? '' : ` · ${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`}
            </div>
            {m.text && <div style={{ fontSize: size, color: '#111827', whiteSpace: 'pre-wrap' }}>{m.text}</div>}
            {m.change && <div style={{ fontSize: size - 1, color: '#9a3412', fontWeight: 600 }}>🕒 {m.change}</div>}
          </div>
        )
      })}
    </div>
  )
}
