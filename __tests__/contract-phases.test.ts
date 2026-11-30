// The contract's phase descriptions schedule and the one line a take-off starts a scope with. Run with: npx tsx __tests__/contract-phases.test.ts
import fs from 'fs'
import path from 'path'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { phaseSchedule, PHASE_SCHEDULE, PHASE_SCHEDULE_OFF } from '../lib/contract-phases'
import { appendScopeSchedule, scopeFitsBox, SCOPE_BOX_POINTER, BOTH_BOX_POINTER, WORKS_BOX_POINTER } from '../lib/contract-scope-page'
import { fillContractPdf } from '../lib/fmb-contract'
import { takeoffScopeLine } from '../lib/takeoff-scope'
import type { QuotePhase } from '../lib/types'

let passed = 0, failed = 0
const check = (name: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++
  else { failed++; console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want)) }
}
const ph = (id: number, phase: string, over: Partial<QuotePhase> = {}): QuotePhase => ({ id, phase, items: [], ...over } as QuotePhase)

// ── the one line a take-off starts a scope with ──
check('what and where', takeoffScopeLine({ jobType: 'Rear Extension', address: '5 Oak Road,\nChalfont, SL2 3SU' }), 'Rear Extension at 5 Oak Road, Chalfont, SL2 3SU.')
check('"Other" is not a name for a job', takeoffScopeLine({ jobType: 'Other', address: '5 Oak Road' }), 'Building works at 5 Oak Road.')
check('the job alone', takeoffScopeLine({ jobType: 'Loft Conversion' }), 'Loft Conversion.')
check('nothing known, nothing written', takeoffScopeLine({}), '')

// ── the schedule text ──
const phases = [
  ph(1, 'External Cavity Wall', { parentPhase: 'External Walls', taskName: '8.00m long cavity wall.', scopeDetail: 'Build the outer leaf in brick.\nNot included: scaffold.' }),
  ph(2, 'Electrical Installation (by room)', { parentPhase: 'Electrics', roomLabel: 'Kitchen', taskName: 'Electrical installation: 1 room, 14 points.' }),
  ph(3, 'Site Clearance', { parentPhase: 'External Walls' }),
]
phases[0].items = [{ id: 1, desc: 'Bricks', qty: 500, unit: 'nr', labour: 0, materials: 4321, plantHire: 0, notes: '' } as never]
const text = phaseSchedule(phases)
check('main phase, sub-phase, descriptions, in the order the client sees', text,
  '**1. External Walls**\n**1.1 External Cavity Wall**\n8.00m long cavity wall.\nBuild the outer leaf in brick.\nNot included: scaffold.\n\n**1.2 Site Clearance**\n\n**2. Electrics**\n**Kitchen**\n**2.1 Electrical Installation (by room)**\nElectrical installation: 1 room, 14 points.')
check('no prices or cost lines', /4321|£|Bricks/.test(text), false)
check('the short line is not repeated when the full one says it', phaseSchedule([ph(1, 'Roof', { taskName: 'Flat roof 5 x 3m', scopeDetail: 'Flat roof 5 x 3m, with firrings.' })]), '**1 Roof**\nFlat roof 5 x 3m, with firrings.')
check('a name used as the description is not printed twice, and nothing described gives no schedule', phaseSchedule([ph(1, 'Roof', { taskName: 'Roof' })]), '')
check('no phases', phaseSchedule([]), '')

// ── the pages ──
async function pageText(bytes: Uint8Array): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true }).promise
  const out: string[] = []
  for (let i = 1; i <= doc.numPages; i++) out.push((await (await doc.getPage(i)).getTextContent()).items.map((x: any) => x.str).join(' ').replace(/\s+/g, ' '))
  return out
}
async function schedules(scope: string, changes: string, works: string) {
  const pdf = await PDFDocument.create(); pdf.addPage([595, 842])
  const added = await appendScopeSchedule(pdf, scope, { clientName: 'A Client', site: '5 Oak Road', builderName: 'A Builder' }, changes, works)
  return { added, pages: (await pageText(await pdf.save())).slice(1) }
}

async function main() {
  const both = await schedules('My overview.', '', text)
  check('two schedules, each on its own page', [both.added, both.pages[0].includes('Schedule 1 - Scope of Works'), both.pages[1].includes('Schedule 2 - Description of Works')], [2, true, true])
  check('the scope points on to schedule 2', both.pages[0].includes('The works are described phase by phase in Schedule 2.'), true)
  check('the headings print without their stars', [both.pages[1].includes('1.1 External Cavity Wall'), both.pages[1].includes('**')], [true, false])
  const only = await schedules('', '', text)
  check('with no scope the descriptions are Schedule 1', [only.added, only.pages[0].includes('Schedule 1 - Description of Works'), only.pages[0].includes('Scope of Works')], [1, true, false])
  const asBefore = await schedules('My overview.', '', '')
  check('with no descriptions, as before', [asBefore.added, asBefore.pages[0].includes('Schedule 2')], [1, false])
  const changed = await schedules('My overview.', '12 Oct: omit the bay.', text)
  check('agreed changes apply over the descriptions', changed.pages.some(p => p.includes('those changes apply')), true)
  const long = Array.from({ length: 60 }, (_, i) => `**${i + 1} Sub phase ${i + 1}**\nA long description of the works to this sub-phase, with enough words to wrap onto a second line of the page.`).join('\n\n')
  const many = await schedules('', '', long)
  check('a long schedule runs over pages and keeps everything', [many.added > 2, many.pages[1].includes('Description of Works (continued)'), many.pages.join(' ').includes('60 Sub phase 60')], [true, true, true])

  const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica)
  check('every pointer fits the one-line box', [SCOPE_BOX_POINTER, BOTH_BOX_POINTER, WORKS_BOX_POINTER].map(s => scopeFitsBox(s, font)), [true, true, true])

  // the real FMB template
  const template = fs.readFileSync(path.join(process.cwd(), 'lib', 'contract-templates', 'fmb-dom1e.pdf'))
  const run = async (fields: Record<string, string | boolean>) => {
    const bytes = await fillContractPdf(template, fields, 'simple', [])
    const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true })
    return { pages: pdf.getPageCount(), box: pdf.getForm().getTextField('Works provided 2').getText(), text: (await pageText(bytes)).join(' | ') }
  }
  const base = (await PDFDocument.load(template, { ignoreEncryption: true })).getPageCount()
  const plain = await run({ 'Works provided 2': 'Rear extension.' })
  check('a short scope alone still goes in the box', [plain.pages - base, plain.box], [0, 'Rear extension.'])
  const full = await run({ 'Works provided 2': 'Rear extension.', [PHASE_SCHEDULE]: text })
  check('with descriptions both schedules are added and the box points to them', [full.pages - base, full.box, full.text.includes('Description of Works'), full.text.includes('4321')], [2, BOTH_BOX_POINTER, true, false])
  const off = await run({ 'Works provided 2': 'Rear extension.', [PHASE_SCHEDULE]: text, [PHASE_SCHEDULE_OFF]: true })
  check('left off, the contract is as before', [off.pages - base, off.box], [0, 'Rear extension.'])
  const noScope = await run({ [PHASE_SCHEDULE]: text })
  check('descriptions with no scope', [noScope.pages - base, noScope.box], [1, WORKS_BOX_POINTER])

  console.log(`${passed} passed, ${failed} failed`)
  process.exit(failed ? 1 : 0)
}
main()
