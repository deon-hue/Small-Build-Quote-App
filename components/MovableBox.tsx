'use client'

/**
 * The box of a window you WORK in (a calculator, a form): drag it by whatever carries `data-drag-handle`, and resize it from the corner when `resizable`.
 * Mouse only, as the other windows (useDraggableModal). The window around it must NOT close when the dark area is clicked: a drag that ends outside the box
 * counts as such a click, and everything typed was lost (Deon, 2026-12-07). Close it with its own button.
 * It is moved with left/top, not a transform, so a pop-up opened from inside it still covers the whole screen.
 */

import React from 'react'
import { useDraggableModal } from './useDraggableModal'
import ModalResizeHandle from './ModalResizeHandle'

type Props = React.HTMLAttributes<HTMLDivElement> & { resizable?: boolean }

export default function MovableBox({ resizable, style, onMouseDown, children, ...rest }: Props) {
  const win = useDraggableModal({ keepFixedInside: true })
  return (
    <div
      {...rest}
      ref={win.boxRef}
      style={{ position: 'relative', ...style, ...win.draggableStyle }}
      onMouseDown={e => {
        onMouseDown?.(e)
        const target = e.target as HTMLElement
        // a window opened from this one passes its events up through React: only a handle that is really inside this box moves it
        if (e.button !== 0 || !e.currentTarget.contains(target) || !target.closest('[data-drag-handle]')) return
        win.onHeaderMouseDown(e)
        e.stopPropagation()
      }}
    >
      {children}
      {resizable && <ModalResizeHandle onMouseDown={win.onResizeMouseDown} />}
    </div>
  )
}
