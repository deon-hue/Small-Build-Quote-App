// /api/scope-to-quote
// Analyses a written scope of works and returns a structured list of phases and
// tasks drawn from the Back Office task library (bo_tasks / bo_phases).
// Falls back to ESTIMATOR_PHASE_DEFAULTS if the user has no Back Office data yet.

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { usageGuard } from '@/lib/usage'
import { JOB_TEMPLATES } from '@/lib/utils'
import { BUILT_ASSEMBLY_CANONICAL_IDS } from '@/lib/built-assembly-ids'
import { hintForAi } from '@/lib/sub-phase-hints'
import { BASICS_NEEDS } from '@/lib/assembly-basics'
import { electricsPromptGuide } from '@/lib/electrics-ai'
import { plumbingPromptGuide } from '@/lib/plumbing-ai'
import { drainagePromptGuide } from '@/lib/drainage-ai'
import { demolitionPromptGuide } from '@/lib/demolition-ai'
import { plasterPromptGuide } from '@/lib/plaster-ai'
import { tilingPromptGuide } from '@/lib/tiling-ai'
import { decorationPromptGuide } from '@/lib/decoration-ai'
import { solidBrickPromptGuide } from '@/lib/solid-brick-ai'
import { floorRoofPromptGuide } from '@/lib/floor-roof-ai'
import { joineryPromptGuide } from '@/lib/joinery-ai'
import { structuralPromptGuide } from '@/lib/structural-ai'
import { sitePromptGuide } from '@/lib/site-setup-ai'
import { oldPhasesToHide, redirectOldPhases } from '@/lib/ai-calc-first'
import { isRetiredSubPhase } from '@/lib/retired-subphases'

export const maxDuration = 300

// the plumbing, drainage and demolition calculators the AI can price from the scope (lib/plumbing-ai.ts, lib/drainage-ai.ts, lib/demolition-ai.ts): each is told to give a "calc" object
const CALC_OBJECT_ASK_IDS = new Set([
  'plumb-install', 'plumb-heating-plant', 'plumb-ufh', 'plumb-pipework',
  'drain-runs', 'drain-chambers-gullies', 'drain-soakaway', 'drain-services',
  'demo-wall-removal-calc', 'demo-strip-out-calc', 'demo-waste-skips-calc', 'demo-external-calc', 'demo-outbuildings-calc', 'demo-external-works-calc', 'demo-render-hackoff-calc', 'demo-chimney-calc',
  'plaster-rooms', 'plaster-render', 'plaster-render-hackoff', 'plaster-insul-wall',
  'tile-floor-rooms', 'tile-wall-rooms', 'tile-prep-rooms', 'tile-ufh-electric',
  'deco-internal-walls',
  'ew-solid-brick-victorian',
  'fs-screeded-floor', 'fs-floor-overlay', 'fs-concrete-slab', 'fs-insulated-concrete', 'fs-block-beam', 'fs-suspended-timber',
  'roof-structure', 'roof-covering', 'roof-rainwater', 'roof-fascia-soffit', 'roof-flat',
  'join-skirting-rooms', 'join-flooring-rooms', 'join-stairs-calc', 'join-kitchen-fit', 'join-furniture-calc', 'join-secondfix-calc', 'wd-windows', 'wd-doors',
  'ew-timber-frame-brick', 'sf-openings-calc',
  'site-scaffold-calc', 'site-setup-calc',
])
import { ESTIMATOR_PHASE_DEFAULTS } from '@/lib/estimatorDefaults'

// ── Back Office library builder────────────────────────────────────────────────

interface TaskLibEntry {
  id: string
  name: string
  description: string
  unit: string
  labour_cost: number
  materials_cost: number
  plant_cost: number
  subcontract_cost: number
  other_cost: number
  waste_cost: number
  markup_pct: number
  phaseName: string
  parentPhaseName: string
}

async function buildLibraryFromDB(userId: string): Promise<{
  entries: TaskLibEntry[]
  phaseTaskMap: Record<string, string[]>
  parentPhaseMap: Record<string, string>
  rateMap: Record<string, TaskLibEntry>
  /** Sub-phases priced by an assembly calculator, listed even when they have no tasks. `ask` is set for the ones the AI quote can price itself from sizes in the scope (see BASICS_NEEDS), and says which sizes to look for. */
  calcPhases: { name: string; parent: string; ask: string; hint: string }[]
  /** "What this covers" for each sub-phase, by name: the company's own wording, otherwise the built-in suggestion */
  hintByName: Record<string, string>
  /** old task-based sub-phases (by name) that a calculator the company has now prices, with the calculator's name: never shown to the AI (lib/ai-calc-first.ts) */
  oldToCalc: Map<string, string>
} | null> {
  const sb = await createClient()

  // Fetch phases
  const { data: phases } = await sb
    .from('bo_phases')
    .select('id, name, display_order')
    .eq('user_id', userId)
    .eq('active', true)
    .order('display_order')

  if (!phases || phases.length === 0) return null

  // Fetch sub-phases
  const { data: subPhases } = await sb
    .from('bo_sub_phases')
    .select('id, name, phase_id, display_order, canonical_id')
    .eq('user_id', userId)
    .eq('active', true)
    .order('display_order')

  // Fetch tasks
  const { data: tasks } = await sb
    .from('bo_tasks')
    .select('id, name, description, unit, labour_cost, materials_cost, plant_cost, subcontract_cost, other_cost, waste_cost, markup_pct, phase_id, sub_phase_id, display_order')
    .eq('user_id', userId)
    .eq('active', true)
    .order('display_order')

  if (!tasks || tasks.length === 0) return null

  const phaseById = Object.fromEntries((phases ?? []).map(p => [p.id, p.name]))
  const ownHint: Record<string, string> = {}
  try {
    const { data: hintRows, error: hintErr } = await sb.from('bo_sub_phases').select('id, ai_hint').eq('user_id', userId)
    if (!hintErr) for (const r of hintRows ?? []) if (r.ai_hint) ownHint[r.id as string] = r.ai_hint as string
  } catch { /* the ai_hint column is not there yet: the built-in suggestions are used */ }
  const hintByName: Record<string, string> = {}
  for (const sp of subPhases ?? []) {
    const h = hintForAi(ownHint[sp.id as string], sp.canonical_id as string | null, sp.name as string)
    if (h && !hintByName[sp.name as string]) hintByName[sp.name as string] = h
  }
  const calcPhases = (subPhases ?? [])
    .filter(sp => sp.canonical_id && BUILT_ASSEMBLY_CANONICAL_IDS.has(sp.canonical_id) && !isRetiredSubPhase(sp.canonical_id) && phaseById[sp.phase_id])
    .map(sp => ({ name: sp.name as string, parent: phaseById[sp.phase_id] as string, ask: BASICS_NEEDS[sp.canonical_id as string]?.ask ?? (sp.canonical_id === 'elec-install' ? 'an "electrics" object describing the rooms and points, as set out in the rules' : CALC_OBJECT_ASK_IDS.has(sp.canonical_id as string) ? 'a "calc" object describing what the scope states for it, as set out in the rules' : ''), hint: hintByName[sp.name as string] ?? '' }))
  const subPhaseById = Object.fromEntries((subPhases ?? []).map(sp => [sp.id, { name: sp.name, phaseId: sp.phase_id }]))

  const phaseTaskMap: Record<string, string[]> = {}
  const parentPhaseMap: Record<string, string> = {}
  const rateMap: Record<string, TaskLibEntry> = {}
  const entries: TaskLibEntry[] = []

  for (const t of tasks) {
    // Determine the phase/sub-phase name hierarchy
    let phaseName = ''
    let parentPhaseName = ''

    if (t.sub_phase_id && subPhaseById[t.sub_phase_id]) {
      const sp = subPhaseById[t.sub_phase_id]
      phaseName = sp.name
      parentPhaseName = phaseById[sp.phaseId] ?? 'Other'
    } else if (t.phase_id && phaseById[t.phase_id]) {
      phaseName = phaseById[t.phase_id]
      parentPhaseName = phaseById[t.phase_id]
    } else {
      continue // orphaned task — skip
    }

    const entry: TaskLibEntry = {
      id: t.id,
      name: t.name,
      description: t.description,
      unit: t.unit,
      labour_cost: t.labour_cost,
      materials_cost: t.materials_cost,
      plant_cost: t.plant_cost,
      subcontract_cost: t.subcontract_cost,
      other_cost: t.other_cost,
      waste_cost: t.waste_cost,
      markup_pct: t.markup_pct,
      phaseName,
      parentPhaseName,
    }

    entries.push(entry)
    rateMap[t.name] = entry

    if (!phaseTaskMap[phaseName]) {
      phaseTaskMap[phaseName] = []
      parentPhaseMap[phaseName] = parentPhaseName
    }
    phaseTaskMap[phaseName].push(t.name)
  }

  const oldToCalc = oldPhasesToHide((subPhases ?? []).map(sp => ({ name: sp.name as string, canonical_id: sp.canonical_id as string | null, parent: phaseById[sp.phase_id] as string | undefined })))
  return entries.length > 0 ? { entries, phaseTaskMap, parentPhaseMap, rateMap, calcPhases, hintByName, oldToCalc } : null
}

// ── Static fallback library builder ───────────────────────────────────────────

function buildLibraryFromStatic(jobType: string): {
  phaseTaskMap: Record<string, string[]>
  parentPhaseMap: Record<string, string>
  rateMap: Record<string, Partial<TaskLibEntry>>
} {
  const phaseTaskMap: Record<string, string[]> = {}
  const parentPhaseMap: Record<string, string> = {}
  const rateMap: Record<string, Partial<TaskLibEntry>> = {}

  const template = JOB_TEMPLATES[jobType] ?? JOB_TEMPLATES['Rear Extension'] ?? []

  for (const tp of template) {
    const tasks = ESTIMATOR_PHASE_DEFAULTS[tp.phase]
    if (tasks && !phaseTaskMap[tp.phase]) {
      phaseTaskMap[tp.phase] = tasks.map(t => t.name)
      parentPhaseMap[tp.phase] = tp.parentPhase
      for (const t of tasks) {
        rateMap[t.name] = {
          name: t.name,
          description: t.description,
          unit: t.unit,
          labour_cost: t.labourRate,
          materials_cost: t.materialsRate,
          plant_cost: t.plantRate,
          subcontract_cost: t.subRate,
          other_cost: t.otherRate,
        }
      }
    }
  }

  for (const [phaseName, items] of Object.entries(ESTIMATOR_PHASE_DEFAULTS)) {
    if (!phaseTaskMap[phaseName]) {
      phaseTaskMap[phaseName] = items.map(t => t.name)
      parentPhaseMap[phaseName] = 'Additional Works'
      for (const t of items) {
        rateMap[t.name] = {
          name: t.name,
          description: t.description,
          unit: t.unit,
          labour_cost: t.labourRate,
          materials_cost: t.materialsRate,
          plant_cost: t.plantRate,
          subcontract_cost: t.subRate,
          other_cost: t.otherRate,
        }
      }
    }
  }

  return { phaseTaskMap, parentPhaseMap, rateMap }
}

// ── Route ──────────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  const limited = await usageGuard(sb, 'ai', 'scope-to-quote')
  if (limited) return limited

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return NextResponse.json({ error: 'API key not configured' }, { status: 500 })

  const { scope, jobType } = await req.json()
  if (!scope?.trim()) return NextResponse.json({ error: 'No scope provided' }, { status: 400 })

  // (the signed-in user was checked at the top, so their Back Office data can be queried below)
  let phaseTaskMap: Record<string, string[]>
  let parentPhaseMap: Record<string, string>
  let rateMap: Record<string, Partial<TaskLibEntry>>
  let usingDB = false
  let calcPhases: { name: string; parent: string; ask: string; hint: string }[] = []
  let hintByName: Record<string, string> = {}
  let oldToCalc = new Map<string, string>()

  if (user) {
    const dbLib = await buildLibraryFromDB(user.id)
    if (dbLib) {
      phaseTaskMap = dbLib.phaseTaskMap
      parentPhaseMap = dbLib.parentPhaseMap
      rateMap = dbLib.rateMap
      calcPhases = dbLib.calcPhases
      hintByName = dbLib.hintByName
      oldToCalc = dbLib.oldToCalc
      usingDB = true
    } else {
      // User exists but Back Office not set up yet — use static defaults
      const fallback = buildLibraryFromStatic(jobType || 'Rear Extension')
      phaseTaskMap = fallback.phaseTaskMap
      parentPhaseMap = fallback.parentPhaseMap
      rateMap = fallback.rateMap
    }
  } else {
    const fallback = buildLibraryFromStatic(jobType || 'Rear Extension')
    phaseTaskMap = fallback.phaseTaskMap
    parentPhaseMap = fallback.parentPhaseMap
    rateMap = fallback.rateMap
  }

  // Compact library text — "Phase name": task1 | task2 | task3
  const calcByName = new Map(calcPhases.map(c => [c.name, c]))
  // the old task-based sub-phases a calculator replaces are not offered at all: the quote always uses the new calculators unless a sub-phase has none
  const libraryLines = Object.entries(phaseTaskMap).filter(([phase]) => !calcByName.has(phase) && !oldToCalc.has(phase)).map(([phase, tasks]) =>
    `"${phase}"${hintByName[phase] ? ` (covers: ${hintByName[phase]})` : ''}: ${tasks.join(' | ')}`
  )
  // Calculator sub-phases are priced by their calculator, not from tasks, so they are listed on their own (even with no tasks)
  for (const c of calcPhases) {
    libraryLines.push(`"${c.name}": [PRICED BY CALCULATOR \u2014 ${c.hint ? 'covers: ' + c.hint + '; ' : ''}select no tasks${c.ask ? '; if the scope states them, give ' + c.ask : ''}]`)
    parentPhaseMap[c.name] = c.parent
  }
  const libraryText = libraryLines.join('\n')

  const parentMapText = Object.entries(parentPhaseMap)
    .map(([phase, parent]) => `"${phase}" → "${parent}"`)
    .join('\n')

  // Build a compact rate reference block (for cost grounding)
  const rateLines = Object.values(rateMap)
    .filter(t => t.name)
    .map(t => {
      const parts = []
      if ((t.labour_cost ?? 0) > 0) parts.push(`labour £${t.labour_cost}/unit`)
      if ((t.materials_cost ?? 0) > 0) parts.push(`mats £${t.materials_cost}/unit`)
      if ((t.plant_cost ?? 0) > 0) parts.push(`plant £${t.plant_cost}/unit`)
      if ((t.subcontract_cost ?? 0) > 0) parts.push(`sub £${t.subcontract_cost}/unit`)
      if ((t.other_cost ?? 0) > 0) parts.push(`other £${t.other_cost}/unit`)
      return parts.length ? `  "${t.name}" (${t.unit ?? 'item'}): ${parts.join(', ')}` : null
    })
    .filter(Boolean)
    .slice(0, 60) // cap to avoid token overflow
    .join('\n')

  const system = `You are an expert UK quantity surveyor. Analyse a scope of works and select the appropriate construction phases and tasks from the provided task library.

${usingDB ? 'IMPORTANT: The task library and rates below are the contractor\'s own Back Office defaults. Always select from these tasks. The rates shown are the agreed contractor defaults per unit.' : 'Use UK industry-standard phases and task names.'}

Return ONLY valid JSON — no markdown, no code blocks, no explanation:
{
  "phases": [
    {
      "parentPhase": "Phase 1 – Site Setup & Preparation",
      "phase": "Preliminaries",
      "selectedTasks": ["Site hoarding / compound setup", "Scaffold erect & dismantle", "Building Control application"],
      "extraTasks": []
    }
  ]
}

Rules:
- "phase" must EXACTLY match a key in the task library (case-sensitive)
- "selectedTasks" items must EXACTLY match task names listed under that phase in the library
- "parentPhase" should match the parent phase grouping shown in the parent map; use your judgement for extra phases
- Only include phases genuinely required by the scope — do not include phases with nothing to do
- Always include Preliminaries for any construction project
- VAULTED CEILINGS: if the scope has a vaulted ceiling (a ceiling that follows the roof slope, exposed or lined rafters, a cathedral ceiling, no flat ceiling under the roof), ALSO select the "Vaulted ceiling" tasks (insulation between and under the rafters, plasterboard to the rafters, skim) from the Plastering & Boarding phase: they are not part of the roof structure, so they are never in the roof calculator
- Include Completion & Handover for all projects
- ALWAYS use the calculator lines. Where a library line marked [PRICED BY CALCULATOR] covers the work (read what it "covers"), you MUST choose it and never a task-based phase for the same work, even when the scope gives few details for it (choose the calculator line anyway and give only the sizes the scope states). Use a task-based phase only for work that no calculator line covers. For example, for a new external cavity wall choose the cavity wall calculator line, not a general "Masonry & Blockwork" phase.
- A library line marked [PRICED BY CALCULATOR] is priced by a calculator, so give it an empty "selectedTasks". For those that say what to give, add a "measurements" object using ONLY the sizes the scope actually states for that element, in metres ("count" is a whole number): lengthM, widthM, heightM, depthM, count as that line asks. Include a size only if the scope states it; if the scope does not state the sizes a line needs, leave "measurements" out for it. Never guess or invent a size. If the scope gives several separate runs, walls or foundations of the same kind, add them up for a foundation length, but for a wall use the one stated wall.
  - ${electricsPromptGuide()}
  - ${plumbingPromptGuide()}
  - ${drainagePromptGuide()}
  - ${demolitionPromptGuide()}
  - ${plasterPromptGuide()}
  - ${tilingPromptGuide()}
  - ${decorationPromptGuide()}
  - ${solidBrickPromptGuide()}
  - ${floorRoofPromptGuide()}
  - ${joineryPromptGuide()}
  - ${structuralPromptGuide()}
  - ${sitePromptGuide()}
- "extraTasks" should ONLY be used for work genuinely outside the standard library; include all fields:
  { "name": "...", "description": "...", "measurementType": "quantity|area|linear|volume", "unit": "...", "labourRate": 0, "materialsRate": 0, "plantRate": 0, "subRate": 0, "otherRate": 0, "wastePercent": 0 }
- Select enough tasks to fully represent each phase — don't under-select
- Keep phases in logical construction sequence
- Do not hallucinate task names; use only exact names from the library`

  const userMessage = `Job type: ${jobType || 'general building works'}

Scope of works:
${scope}

Task library ("phase" (what it covers): task1 | task2 | …) — use the "covers" note to decide which phase a piece of work belongs to, and which it does not:
${libraryText}

Parent phase groupings for reference:
${parentMapText}

${rateLines ? `\nBack Office default rates (for reference only — do not include in JSON response):\n${rateLines}\n` : ''}
Analyse the scope and select appropriate phases and tasks from the library.`

  try {
    const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 8192,
        stream: true,
        system,
        messages: [
          { role: 'user', content: userMessage },
        ],
      }),
    })

    if (!anthropicRes.ok) {
      const errText = await anthropicRes.text()
      console.error('Anthropic API error:', anthropicRes.status, errText.slice(0, 200))
      let msg = `AI service error (${anthropicRes.status})`
      try { const j = JSON.parse(errText); msg = j?.error?.message || msg } catch { /* ignore */ }
      return NextResponse.json({ error: msg }, { status: 500 })
    }

    // Collect full response from stream
    if (!anthropicRes.body) {
      return NextResponse.json({ error: 'No response body from AI service' }, { status: 500 })
    }

    const reader = anthropicRes.body.getReader()
    const decoder = new TextDecoder()
    let rawText = ''
    let sseBuffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      sseBuffer += decoder.decode(value, { stream: true })
      const lines = sseBuffer.split('\n')
      sseBuffer = lines.pop() || ''

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue
        const chunk = line.slice(6).trim()
        if (chunk === '[DONE]') continue
        try {
          const event = JSON.parse(chunk)
          if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
            rawText += event.delta.text
          }
        } catch { /* ignore malformed SSE lines */ }
      }
    }

    // Extract from markdown fences if present
    let jsonStr = rawText
    const fenceMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (fenceMatch) jsonStr = fenceMatch[1].trim()

    // Find JSON object boundaries
    const openBrace = jsonStr.indexOf('{')
    const closeBrace = jsonStr.lastIndexOf('}')
    if (openBrace !== -1 && closeBrace !== -1 && closeBrace > openBrace) {
      jsonStr = jsonStr.slice(openBrace, closeBrace + 1)
    }

    let parsed
    try {
      parsed = JSON.parse(jsonStr)
    } catch (parseErr) {
      console.error('Failed to parse AI JSON. Raw response:', rawText.slice(0, 500))
      console.error('Extracted JSON attempt:', jsonStr.slice(0, 300))
      console.error('Parse error:', parseErr instanceof Error ? parseErr.message : String(parseErr))
      return NextResponse.json({ error: 'AI returned invalid JSON' }, { status: 500 })
    }

    if (!Array.isArray(parsed.phases)) {
      return NextResponse.json({ error: 'Unexpected AI response structure' }, { status: 500 })
    }

    const phases = parsed.phases.filter(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (p: any) => typeof p.phase === 'string' && p.phase.trim()
    )
    // A phase that is in the library belongs to the main phase Phases & Tasks puts it under, whatever main phase the AI wrote for it
    // (it had put "Masonry & Blockwork", which lives under Structural Frame, under External Walls).
    for (const p of phases) {
      const real = parentPhaseMap[p.phase]
      if (real) p.parentPhase = real
    }
    // If the AI still named an old task-based sub-phase that a calculator now prices, swap it for the calculator line (see lib/ai-calc-first.ts)
    const redirected = redirectOldPhases(phases, oldToCalc, parentPhaseMap)
    phases.splice(0, phases.length, ...redirected.phases)
    if (redirected.swapped.length) console.warn('scope-to-quote: swapped old task-based phases for their calculators:', JSON.stringify(redirected.swapped))

    // Build a taskRates map so the client can hydrate estimator items with Back Office rates
    // without needing to call getPhaseEstimatorDefaults (which only knows the static library)
    const taskRates: Record<string, {
      description: string; unit: string;
      labourRate: number; materialsRate: number; plantRate: number;
      subRate: number; otherRate: number; wastePercent: number;
      measurementType: string;
    }> = {}

    for (const [name, r] of Object.entries(rateMap)) {
      taskRates[name] = {
        description: r.description ?? '',
        unit: r.unit ?? 'item',
        labourRate: r.labour_cost ?? 0,
        materialsRate: r.materials_cost ?? 0,
        plantRate: r.plant_cost ?? 0,
        subRate: r.subcontract_cost ?? 0,
        otherRate: r.other_cost ?? 0,
        wastePercent: 0,
        measurementType: 'quantity',
      }
    }

    return NextResponse.json({ phases, taskRates, usingDB })
  } catch (err) {
    console.error('scope-to-quote error:', err)
    return NextResponse.json({ error: 'Failed to analyse scope' }, { status: 500 })
  }
}
