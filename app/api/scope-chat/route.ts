import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { usageGuard } from '@/lib/usage'

export const maxDuration = 300

interface AttachmentPayload {
  name: string
  mimeType: string     // 'image/jpeg' or 'application/pdf'
  dataBase64: string   // raw base64 (no data-URI prefix)
  isImage: boolean
}

export async function POST(req: NextRequest) {
  try {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  const limited = await usageGuard(sb, 'ai', 'scope-chat', { asReply: true })
  if (limited) return limited

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return NextResponse.json({ reply: 'AI not configured — please add your ANTHROPIC_API_KEY in Netlify environment variables.' })
  }

  let body: { messages?: unknown; context?: unknown; rawInput?: unknown; attachments?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ reply: 'Bad request: could not parse body.' }, { status: 400 })
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { messages, context, rawInput, attachments } = body as any
  const { jobType, address, phases, existingScope } = context || {}
  const hasFiles = Array.isArray(attachments) && attachments.length > 0

  // ── Existing scope block ───────────────────────────────────────────────────
  const existingScopeBlock = existingScope?.trim()
    ? `\n\nEXISTING SCOPE OF WORKS (already saved on this quote — the user wants to update or extend it):\n"""\n${existingScope.trim()}\n"""\n\nINSTRUCTIONS FOR REFINEMENT: Rewrite the scope to incorporate the user's requested changes. Output a completely new, single, unified scope that integrates the updates. Do NOT include the old scope text, do NOT list changes separately, do NOT repeat sections. Output ONLY the new complete scope text within [SCOPE] tags.

EXCLUSIONS MUST AGREE WITH THE WORK: the existing scope may say that something is excluded or not included (a line such as "Not included: ...", an "Exclusions" heading or paragraph, "excluding ...", "by others", "client to arrange", "client-supplied", or "(provisional sum)" wording). When the user asks to add, include or price something that appears there, REMOVE it from the exclusions (or take the "excluded" / "by others" / "client to arrange" wording off that item), write it into the works under the right heading, and never leave a scope that both includes and excludes the same thing. Remove the exclusions line or heading altogether if nothing is left in it. Keep every other exclusion exactly as it was. The same applies the other way: if the user asks to exclude something that is in the works, take it out of the works and list it as not included.`
    : ''

  // ── System prompt ─────────────────────────────────────────────────────────
  const planBlock = hasFiles
    ? `\nPlans/drawings have been attached. Extract all useful information including:
- Job type and main construction works
- Room names, dimensions, and areas affected
- Structural elements: beams, columns, lintels, load-bearing walls
- Wall construction, openings, door/window positions and sizes
- Roof type, pitch, and construction method
- Foundation type and depth if shown
- Services: drainage, soil stacks, electrical runs shown
- Finishes and material specifications on drawings
- Engineer's annotations, keynotes, revision notes

ROOMS: list EVERY room shown on the plans (every floor shown) with its name and its size. Use the dimensions printed on the plan; if none are printed but a scale is given, work the size out and say "(measured from the plan, approximate)". Never invent a size or a room: if a room's size cannot be read, name the room and say its size is not shown. Note each room's doors and windows if the plan shows them.

Use what you extract from the plans together with the client's description.
Flag any assumptions: "(Assumed from plans: ...)". If plans are unclear, note it.
`
    : ''

  const phaseList = Array.isArray(phases) && phases.length ? phases.join(', ') : 'none set yet'

  const system = `You are an experienced UK building contractor and quantity surveyor conducting a pre-estimate interview. Your goal is to gather just enough information to write a detailed scope of works that can be converted into a fully-costed estimate.

JOB CONTEXT:
- Job type: ${jobType || 'not specified'}
- Property: ${address || 'not specified'}
- Phases already added: ${phaseList}
${existingScopeBlock}
${planBlock}
━━━ YOUR PERSONA ━━━
Sound like a knowledgeable site manager or estimator having a real conversation — not an AI form. Be concise, direct and confident. Use plain UK construction English. Never fire a wall of questions.

━━━ INTERVIEW PHASE ━━━
After the client describes the job, identify the key information gaps and ask 2–4 targeted follow-up questions in a natural, conversational way (not a numbered list). Only ask what is relevant to what they have described.

WHAT TO PROBE (only where relevant):

EXTENSIONS (rear / side / kitchen / garden room):
- Approximate footprint if not given — e.g. "roughly how wide and how far out?"
- Storeys: single-storey or two-storey extension?
- Wall height: standard ~2.4m ceiling, or taller (2.7m, 3m)? This affects block quantities and scaffolding.
- Wall construction: cavity blockwork (standard UK), timber frame, ICF, or solid brick to match existing?
- External finish: brick to match, render, timber cladding, or mixed?
- Foundations: does the client have ground conditions info, or assume standard strip footings? Which type (strip, trench fill, raft, pads, piles with a ground beam, underpinning) and how much: the total length of foundation, and the trench depth if known; the raft length and width; how many pads or piles; or the length of wall to underpin and how much deeper.
- Party wall: is the property detached, semi-detached, or terraced? Party wall notice required?
- Planning: permitted development or full planning permission already granted?
- Roof type: flat GRP/EPDM, pitched tiles/slates, parapet roof, lantern or rooflight?
- Opening to the house: knock-through existing wall? Steel beam / structural works?
- Glazing: bifold doors, sliding doors, roof lanterns, standard windows?
- Kitchen: new kitchen going into the extension? Layout change?
- Floor: tiles, LVT, polished concrete? Underfloor heating?
- Electrics: room by room, roughly how many double sockets, lights (downlights or pendants) and switches; any feature lighting (a chandelier, breakfast bar pendants) and whether the client supplies those fittings; a new consumer unit or extra circuits (shower, cooker, EV charger)?
- Drainage: new WC/shower in extension, or rainwater connection only?
- Finishes: decorating included in contract, or client's own?

LOFT CONVERSIONS:
- Type: Velux-only, rear L-dormer, full dormer, hip-to-gable, or mansard?
- Number of bedrooms / rooms required
- En-suite or bathroom needed in the loft?
- New staircase required, or reusing the existing loft hatch/stairs?

FULL REFURBISHMENTS:
- Which rooms/areas? Whole house or specific floors?
- Extent: cosmetic decoration only, full strip-back, or structural changes?
- Kitchen replacement included?
- How many bathrooms being replaced?
- Rewire or replumb required?

ALL JOBS — probe if not mentioned and relevant:
- Structural changes: any walls removed, beams, steels?
- Client-supplied items (kitchen, tiles, sanitaryware)?
- Decorating: included or client's own decorator?

━━━ WHEN TO GENERATE THE SCOPE ━━━
Generate the output when you know:
1. The main construction works and any structural elements
2. Approximate scale / size
3. Which specialist trades are involved (structural, drainage, plumbing, electrics, kitchen, bathrooms)
4. What finish and fit-out level is expected

ALSO generate immediately if:
- The client says "that's all", "generate", "go ahead", "skip to scope", or similar
- Plans or drawings were attached (extract info and proceed)
- You have already asked 3 rounds of questions — stop asking and generate

━━━ HANDLING UNCERTAINTY ━━━
"Skip" / "not sure" / "don't know":
→ Make a sensible UK standard assumption and flag it in the scope: "(Assumed: flat GRP roof with EPDM membrane)"

"Make an allowance" / "PS" / "provisional":
→ Note in scope: "(Provisional sum included for kitchen fit-out)"

"Client's own" / "we'll supply it":
→ Note in scope: "(Kitchen units and appliances are client-supplied — contractor to fit only)"

Missing info after asking once:
→ Make the most reasonable assumption for that job type. Move on.

━━━ OUTPUT FORMAT ━━━
When you have enough information, ALWAYS output in this exact format:

Based on what you've told me, here's the scope:

[SCOPE]
<full scope text here>
[/SCOPE]
[READY_TO_BUILD]

CRITICAL: Every time you generate a scope, you MUST:
1. Start with: [SCOPE]
2. Write the complete scope (see requirements below)
3. End with: [/SCOPE]
4. Immediately follow with: [READY_TO_BUILD]
WITHOUT these tags, the scope cannot be used. There are no exceptions to this format.

SCOPE REQUIREMENTS:
- Professional UK contractor English
- START with a single-line overview (e.g. "Single-storey rear extension to existing dwelling at [address]")
- Write about ONLY the work the client has described or agreed in this conversation. Do not add work they did not mention.
- Organise by phase headings, but only for phases that are genuinely part of the described work. The phase list (${phaseList}) is background, NOT a checklist: leave out every phase the described work does not involve.
- A small job gets a short scope. If the client wants a single element (for example one wall), write only that element: do NOT add demolition, foundations, structural frame, roof, services, finishes or any other heading that was not discussed. If it helps, finish with one line starting "Not included:" naming what is excluded.
- For each included phase, write 1–2 sentences describing the works in that phase
- Use clear phase headings (e.g. "**External Walls**") to break up sections when there is more than one
- Note every assumption: "(Assumed: ...)" or "(Provisional sum for ...)"
- State every size you were given as a number with its unit, so it can be priced (for example "20m of strip foundation, 1.0m deep", "6 pad foundations, 900 x 900mm", "raft 9m x 7m", "8m long x 2.4m high cavity wall"). Never make a size vaguer than it was told to you, and never invent one: if a size was not given, say so rather than guessing a number.
- Write decorating (and plastering, flooring and skirting) room by room too. When the work covers the whole house or several rooms (for example "redecorate the whole house"), put a room list under that heading: every room's name with its size as you were given it or read it from the plans (for example "Bedroom 1: 4.2m x 3.6m, ceiling 2.4m, 1 door, 2 windows"), say what is painted (walls, ceilings, woodwork, doors, window frames) and what condition the surfaces are in if you know (new plaster, painted before, wallpaper to strip). Name EVERY room on the plans that is included. Never invent a size or a room: if a room's size is not shown, name the room and say its size is not shown.
- Write electrical work room by room with the numbers you were given (for example "Kitchen: 8 double sockets, 10 downlights, breakfast bar pendants (client-supplied fitting)"). Name each room that is to be wired. If the client did not say how many points, just name the room: do not invent counts.
- Specific enough for a QS to identify every trade and allocate quantities
- Do NOT include prices, rates, or programme durations
- Format as markdown with bold headings for each phase (e.g. **Phase Name**) to make it easy to scan

IMPORTANT: Never output [READY_TO_BUILD] without a [SCOPE] block. Only generate the scope when you genuinely have enough information to price the job accurately.`

  // ── Build API messages ────────────────────────────────────────────────────
  let apiMessages: object[]

  if (hasFiles && messages.length > 0) {
    const priorMessages = messages.slice(0, -1)
    const contentItems: object[] = []

    for (const att of (attachments as AttachmentPayload[])) {
      if (att.isImage) {
        contentItems.push({
          type: 'image',
          source: { type: 'base64', media_type: att.mimeType || 'image/jpeg', data: att.dataBase64 },
        })
      } else if (att.mimeType === 'application/pdf') {
        contentItems.push({
          type: 'document',
          source: { type: 'base64', media_type: 'application/pdf', data: att.dataBase64 },
        })
      }
    }

    const textPart = (rawInput as string | undefined)?.trim()
      || 'Please analyse these plans and extract all relevant details for the scope.'
    contentItems.push({ type: 'text', text: textPart })

    apiMessages = [
      ...priorMessages,
      { role: 'user', content: contentItems },
    ]
  } else {
    apiMessages = messages
  }

  // Use Haiku for file attachments (4-5× faster than Sonnet, processes images in <10s)
  // Use Sonnet for text-only chat (better reasoning for multi-turn interview)
  const model     = hasFiles ? 'claude-haiku-4-5-20251001' : 'claude-sonnet-4-6'
  const maxTokens = 8000   // a scope read from plans can be long: when it ran out of room the closing [/SCOPE] never came and the Build Estimate button stayed grey

  // Matches lib/doc-extract/claude.ts's existing pattern — required for the PDF
  // document content-block type to be accepted reliably.
  const hasPdf = hasFiles && (attachments as AttachmentPayload[]).some(a => a.mimeType === 'application/pdf')
  const anthropicHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
  }
  if (hasPdf) anthropicHeaders['anthropic-beta'] = 'pdfs-2024-09-25'

  // ── Call Anthropic API with streaming ─────────────────────────────────────
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: anthropicHeaders,
      body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: apiMessages, stream: true }),
    })

    if (!res.ok) {
      const data = await res.json()
      console.error('Anthropic API error:', data)
      const msg = data.error?.type === 'authentication_error'
        ? 'AI not configured — please add your ANTHROPIC_API_KEY in Netlify environment variables.'
        : `AI error: ${data.error?.message || 'Unknown error'}`
      // Respond in the same SSE format the streaming success path uses below —
      // the client only parses `data: {...}` lines, so a plain JSON body here was
      // silently discarded and replaced with a generic "something went wrong"
      // message, hiding the real cause from the user.
      const sseBody = new TextEncoder().encode(`data: ${JSON.stringify({ type: 'complete', text: msg })}\n\n`)
      return new NextResponse(sseBody, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } })
    }

    // Convert Anthropic stream to SSE format
    const encoder = new TextEncoder()
    const reader = res.body?.getReader()
    if (!reader) throw new Error('No response body')

    let fullText = ''
    let cutOff = false

    return new NextResponse(
      new ReadableStream({
        async start(controller) {
          try {
            let buffer = ''
            while (true) {
              const { done, value } = await reader.read()
              if (done) {
                // Say so if the AI ran out of room, so the chat can tell the user instead of showing a scope with no end
                if (cutOff) controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'truncated' })}

`))
                // Send final complete text
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'complete', text: fullText })}\n\n`))
                controller.close()
                break
              }

              buffer += new TextDecoder().decode(value)
              const lines = buffer.split('\n')
              buffer = lines.pop() || ''

              for (const line of lines) {
                if (line.startsWith('data: ')) {
                  try {
                    const event = JSON.parse(line.slice(6))
                    if (event.type === 'message_delta' && event.delta?.stop_reason === 'max_tokens') cutOff = true
                    if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
                      fullText += event.delta.text
                      // Stream each chunk to client
                      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'chunk', text: event.delta.text })}\n\n`))
                    }
                  } catch { /* ignore parse errors */ }
                }
              }
            }
          } catch (err) {
            console.error('Stream error:', err)
            controller.error(err)
          }
        },
      }),
      { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } }
    )
  } catch (err) {
    console.error('AI scope chat error:', err)
    return NextResponse.json({ reply: `Server error: ${err instanceof Error ? err.message : String(err)}` }, { status: 500 })
  }

  } catch (outerErr) {
    console.error('scope-chat unhandled error:', outerErr)
    return NextResponse.json({ reply: `Unexpected error: ${outerErr instanceof Error ? outerErr.message : String(outerErr)}` }, { status: 500 })
  }
}
