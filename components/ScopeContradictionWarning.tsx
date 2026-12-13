'use client'
import { useEffect, useId, useMemo, useRef } from 'react'
import { scopeContradictions, stem, type ScopeContradiction } from '@/lib/scope-contradictions'

/** The words of a piece of text, each with where it sits, and whether it is one of the clashing ones */
function marked(text: string, words: string[]) {
  const want = new Set(words)
  return Array.from(text.matchAll(/[A-Za-z0-9]+/g)).filter(m => want.has(stem(m[0]))).map(m => ({ from: m.index, to: m.index + m[0].length }))
}

function Marked({ text, words }: { text: string; words: string[] }) {
  const out: React.ReactNode[] = []
  let at = 0
  for (const m of marked(text, words)) {
    out.push(text.slice(at, m.from), <mark key={m.from} style={{ background: '#fde047', color: '#111827', padding: '0 2px', borderRadius: 2 }}>{text.slice(m.from, m.to)}</mark>)
    at = m.to
  }
  out.push(text.slice(at))
  return <>{out}</>
}

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim()

/** The line of the scope box holding this text (the box sits just above this warning) */
function lineInBox(warning: HTMLElement | null, text: string): HTMLElement | null {
  const box = warning?.parentElement?.querySelector('.scope-editor')
  if (!box) return null
  const lines = Array.from(box.querySelectorAll<HTMLElement>('div, li'))
  return lines.find(l => tidy(l.textContent ?? '') === tidy(text)) ?? lines.find(l => (l.textContent ?? '').includes(text)) ?? null
}

/** Puts the clashing words of a line of the box into ranges, without touching the text itself */
function rangesIn(line: HTMLElement, words: string[]): Range[] {
  const out: Range[] = []
  const walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    for (const m of marked(node.nodeValue ?? '', words)) {
      const r = document.createRange(); r.setStart(node, m.from); r.setEnd(node, m.to); out.push(r)
    }
  }
  return out
}

/** Amber warning under a scope box when the scope excludes something and also describes the same work. It shows both lines, marks the matching
 *  words in them and in the box above, and takes you to them. It changes nothing in the scope. */
export default function ScopeContradictionWarning({ scope }: { scope: string }) {
  const found = useMemo(() => scopeContradictions(scope), [scope])
  const root = useRef<HTMLDivElement>(null)
  const name = 'scope-clash-' + useId().replace(/[^a-zA-Z0-9]/g, '')

  // the same words lit up in the scope box itself (browsers that can do it without altering the text)
  useEffect(() => {
    const Highlight = (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight
    const all = (window.CSS as unknown as { highlights?: Map<string, unknown> } | undefined)?.highlights
    if (!Highlight || !all || !found.length) return
    const ranges = found.flatMap(c => [c.exclusion, c.works].flatMap(t => { const line = lineInBox(root.current, t); return line ? rangesIn(line, c.words) : [] }))
    all.set(name, new Highlight(...ranges))
    return () => { all.delete(name) }
  }, [found, scope, name])

  function show(text: string) {
    const line = lineInBox(root.current, text)
    if (!line) return
    line.scrollIntoView({ block: 'center', behavior: 'smooth' })
    line.style.backgroundColor = '#fef08a'
    setTimeout(() => { line.style.backgroundColor = '' }, 3000)
  }

  if (!found.length) return null
  const row = (label: string, text: string, c: ScopeContradiction) => (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 4 }}>
      <span style={{ flex: '0 0 104px', fontWeight: 700 }}>{label}</span>
      <span style={{ flex: 1, minWidth: 0, color: '#1f2937' }}><Marked text={text} words={c.words} /></span>
      <button type="button" onClick={() => show(text)} style={{ flexShrink: 0, padding: '2px 9px', fontSize: 11.5, fontWeight: 600, borderRadius: 6, border: '1px solid #d97706', background: '#fff', color: '#92400e', cursor: 'pointer', fontFamily: 'inherit' }}>Show me</button>
    </div>
  )
  return (
    <div ref={root} role="alert" style={{ marginTop: 14, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '10px 12px', fontSize: 12, color: '#92400e', lineHeight: 1.5 }}>
      <style>{`::highlight(${name}){background-color:#fde047;color:#111827}`}</style>
      <strong>⚠ Check the scope: {found.length === 1 ? 'two lines may clash' : found.length + ' things may clash'}.</strong> The matching words are highlighted.
      {found.map(c => (
        <div key={c.item} style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid #fde68a' }}>
          <div style={{ fontWeight: 700 }}>Is “{c.item}” in your price or not?</div>
          {row('Not included:', c.exclusion, c)}
          {row('In the works:', c.works, c)}
        </div>
      ))}
      <div style={{ marginTop: 10, fontSize: 11.5 }}>If it is in the price, take it out of the “Not included” line. If it is not, take it out of the works line. If both read fine together, leave them.</div>
    </div>
  )
}
