/**
 * Every room-by-room and item-by-item calculator takes a card off with a labelled Remove button (never a bare ×), and a plumbing room taken off stays off when the plan changes.
 *
 * Run with:   npx tsx __tests__/remove-buttons.test.ts
 */
import * as React from 'react'
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { CalcScope } from '../components/calc-state'
import Plumbing from '../components/AssemblyPlumbingDemo'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const FILES = ['Electrics', 'Plumbing', 'ChimneyRemoval', 'Decoration', 'PlasterRooms', 'StripOut', 'TileFloor', 'TileWall', 'TilePrep', 'TileUfh', 'Trim', 'KitchenFit', 'Stairs', 'Furniture', 'SecondFix', 'WindowsDoors', 'Ufh', 'Render', 'WallInsulation', 'DrainItems', 'StructuralOpenings', 'Steelwork', 'Flooring', 'RenderHackoff', 'Pipework', 'Drainage', 'Services']
for (const f of FILES) {
  const src = readFileSync(`components/Assembly${f}Demo.tsx`, 'utf8')
  t(`${f}: uses the labelled Remove button`, /<RemoveButton /.test(src))
  t(`${f}: no bare × for taking a whole card off`, !/title="Remove this (room|kitchen|staircase|run|item|opening|wall|zone|member|service)"[^<]*?>×</.test(src))
}
const ui = readFileSync('components/assembly-ui.tsx', 'utf8')
t('the shared button says what it does', /export function RemoveButton/.test(ui) && ui.includes('{label}</button>'))

const draw = (values: Record<string, unknown>, placed?: unknown) => {
  const quiet = console.error
  console.error = () => {}
  try { return renderToStaticMarkup(React.createElement(CalcScope as never, { assemblyId: 'x', initial: { id: 'x', values: { AssemblyPlumbingDemo: values } }, children: () => React.createElement(Plumbing as never, { placed }) } as never)) } finally { console.error = quiet }
}
const placed = [{ name: 'Kitchen', items: [], counts: { sink: 1 }, radiators: [], towelRails: [] }]
const html = draw({ rooms: [], droppedRooms: ['kitchen'] }, placed)
// (the effect that makes a room from placed fittings does not run in a static render: the real behaviour was driven in the browser)
t('plumbing: a room taken off is listed with a way back', html.includes('Taken off the calculator') && html.includes('put back') && html.includes('kitchen'))
t('plumbing: nothing is said when no room was taken off', !draw({ rooms: [] }, placed).includes('Taken off the calculator'))

console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
