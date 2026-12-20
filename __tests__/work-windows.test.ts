/**
 * A window you work in (a calculator, a form) never closes because the dark area around it was clicked, and can be dragged (Deon, 2026-12-07).
 * Run with:   npx tsx __tests__/work-windows.test.ts
 */
import fs from 'fs'
import { clampDrag, KEEP_ACROSS, KEEP_DOWN } from '../lib/drag-window'
let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

// every one of these holds work that would be lost. A new window like them belongs on this list.
const WORK_WINDOWS = [
  'components/QuoteWorkspace.tsx', 'app/(app)/takeoff/components/AssemblyWindow.tsx', 'app/(app)/back-office/components/SectionAssemblies.tsx',
  'components/WallSteelModal.tsx', 'components/PaymentPlanModal.tsx', 'components/NewClientModal.tsx', 'components/RoofCutListModal.tsx', 'components/PhaseReviewModal.tsx',
  'components/PlumbProductPicker.tsx', 'app/(app)/takeoff/components/ClientProjectModal.tsx', 'app/(app)/takeoff/components/ConstructionLayerModal.tsx',
  'components/FollowUpModal.tsx', 'components/JobWhatsAppModal.tsx',
]
for (const file of WORK_WINDOWS) {
  const src = fs.readFileSync(file, 'utf8')
  t(`${file}: uses the movable box`, src.includes('<MovableBox') && src.includes('data-drag-handle'))
  t(`${file}: the dark area does not close it`, !/e\.target === e\.currentTarget/.test(src))
}

// a dragged window stays within reach
const home = { left: 40, top: 30, width: 1200 }, screen = { width: 1280, height: 800 }
const at = (x: number, y: number) => clampDrag({ x, y }, home, screen)
t('a small move is as asked', at(100, 50).x === 100 && at(100, 50).y === 50)
t('the top bar cannot go above the screen', at(0, -500).y === -30)
t('nor below it', at(0, 5000).y === screen.height - KEEP_DOWN - home.top)
t('part of it stays on the right', home.left + at(5000, 0).x === screen.width - KEEP_ACROSS)
t('and on the left', home.left + at(-5000, 0).x + home.width === KEEP_ACROSS)
t('a window taller than a tiny screen does not jump', clampDrag({ x: 0, y: 0 }, { left: 0, top: 0, width: 300 }, { width: 200, height: 40 }).y === 0)

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
