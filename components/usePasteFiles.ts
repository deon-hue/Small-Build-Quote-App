'use client'

// Ctrl+V and a "Paste a picture" button for a box that holds files (a quote's Attachments, a job's Files). What each pasted file is called and tagged is lib/quote-paste.ts.

import { useEffect, useRef, type RefObject } from 'react'
import { filesFromTransfer } from '@/lib/lead-files'

/** Is a Ctrl+V meant for this box? Not when the box is not on screen, not when it was typed into a floating window that does not hold the box (the popped-out AI writer, a pop-up),
 *  and not while some other full-screen window (a calculator, the preview, an enlarged photo) is open over the page. */
export function pasteIsForBox(box: HTMLElement | null, target: EventTarget | null): boolean {
  if (!box || box.getClientRects().length === 0) return false
  const floatingOver = (from: Element | null, test: (el: Element) => boolean) => {
    for (let el = from; el && el !== document.body; el = el.parentElement) {
      if (getComputedStyle(el).position === 'fixed' && !el.contains(box) && test(el)) return true
    }
    return false
  }
  if (floatingOver(target instanceof Element ? target : null, () => true)) return false
  return !floatingOver(document.elementFromPoint(2, 2), el => { const r = el.getBoundingClientRect(); return r.width >= window.innerWidth * 0.9 && r.height >= window.innerHeight * 0.9 })
}

/** Ctrl+V anywhere on the screen takes a copied picture or file for the box. Pasted WORDS are left alone, so typing boxes paste as they always did. */
export function usePasteFiles(boxRef: RefObject<HTMLElement | null>, onFiles: (files: File[]) => void) {
  const latest = useRef(onFiles)
  latest.current = onFiles
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      // something else already took this paste (the scope box only keeps words, so a picture pasted there is still ours)
      if (e.defaultPrevented && !(e.target instanceof Element && e.target.closest('.scope-editor'))) return
      const files = filesFromTransfer(e.clipboardData)
      if (!files.length || !pasteIsForBox(boxRef.current, e.target)) return
      e.preventDefault()
      latest.current(files)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [boxRef])
}

/** For the button: reads the pictures off the clipboard itself (the browser may ask permission). Handy on a tablet, which has no Ctrl+V. */
export async function readClipboardPictures(): Promise<{ files: File[]; error: string }> {
  const files: File[] = []
  try {
    for (const entry of await navigator.clipboard.read()) {
      const type = entry.types.find(t => t.startsWith('image/'))
      if (type) files.push(new File([await entry.getType(type)], `image.${type.split('/')[1] || 'png'}`, { type }))
    }
  } catch {
    return { files: [], error: 'This browser would not let the button read what you copied. Press Ctrl+V instead.' }
  }
  return { files, error: files.length ? '' : 'There is no picture copied. Copy one first (or take a screenshot), then press Paste.' }
}
