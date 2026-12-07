// Keeps a dragged window within reach: its top bar can never go above the screen or below it, and enough of it stays on screen sideways to grab again. Pure, tested.

/** how much of the window must stay on screen sideways, and the height of top bar that must stay above the bottom */
export const KEEP_ACROSS = 120
export const KEEP_DOWN = 48

export interface Offset { x: number; y: number }

/** `home` is where the window sits before it has been moved. */
export function clampDrag(want: Offset, home: { left: number; top: number; width: number }, screen: { width: number; height: number }): Offset {
  const within = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max))
  return {
    x: within(want.x, KEEP_ACROSS - home.width - home.left, screen.width - KEEP_ACROSS - home.left),
    y: within(want.y, -home.top, screen.height - KEEP_DOWN - home.top),
  }
}
