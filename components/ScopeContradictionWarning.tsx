'use client'
import { useMemo } from 'react'
import { scopeContradictions } from '@/lib/scope-contradictions'

/** Amber warning under a scope box when the scope excludes something and also describes the same work. Changes nothing. */
export default function ScopeContradictionWarning({ scope }: { scope: string }) {
  const found = useMemo(() => scopeContradictions(scope), [scope])
  if (!found.length) return null
  return (
    <div role="alert" style={{ marginTop: 8, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '8px 12px', fontSize: 12, color: '#92400e', lineHeight: 1.5 }}>
      <strong>⚠ The scope contradicts itself.</strong> Remove the item from the exclusions, or take the work out, so the client reads one thing:
      <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
        {found.map(c => (
          <li key={c.item}>
            “{c.item}” is listed as not included, but the works say: <em>{c.line}</em>
          </li>
        ))}
      </ul>
    </div>
  )
}
