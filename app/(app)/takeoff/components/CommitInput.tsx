'use client'

/**
 * A text box that hands its value on only when you have FINISHED typing (Enter, leaving the box, or the box going away), not on every letter.
 * For a value other things are built from: a point's room name on the plan makes a room in the calculator, so saving "R", "Re", "Rea"… made a room for each.
 * Key it by what it edits, so moving to another one finishes the first.
 */

import React, { useEffect, useRef, useState } from 'react'

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { value: string; onCommit: (value: string) => void }

export default function CommitInput({ value, onCommit, onBlur, onKeyDown, ...rest }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  const typed = useRef<string | null>(null)
  const latest = useRef({ value, onCommit })
  latest.current = { value, onCommit }

  function finish() {
    const d = typed.current
    typed.current = null
    if (d !== null && d !== latest.current.value) latest.current.onCommit(d)
  }
  // the box going away (another point picked, the panel closed) finishes it too
  useEffect(() => () => finish(), []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <input {...rest} value={draft ?? value}
      onChange={e => { typed.current = e.target.value; setDraft(e.target.value) }}
      onBlur={e => { finish(); setDraft(null); onBlur?.(e) }}
      onKeyDown={e => { if (e.key === 'Enter') { finish(); setDraft(null) } onKeyDown?.(e) }} />
  )
}
