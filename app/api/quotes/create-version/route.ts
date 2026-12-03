import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { baseRef, nextVersion } from '@/lib/quote-versions'

export async function POST(req: NextRequest) {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

  const { quoteId } = await req.json()
  if (!quoteId) return NextResponse.json({ error: 'Quote ID required' }, { status: 400 })

  try {
    console.log(`[create-version] quoteId=${quoteId}, user=${user.id}`)

    // Get the quote to version
    const { data: quote, error: fetchError } = await sb
      .from('quotes')
      .select('*')
      .eq('id', quoteId)
      .eq('user_id', user.id)
      .single()

    if (fetchError || !quote) {
      console.error(`[create-version] Quote not found: fetchError=${fetchError?.message}, quote=${!!quote}`)
      return NextResponse.json({ error: `Quote not found${fetchError ? `: ${fetchError.message}` : ''}` }, { status: 404 })
    }

    const rawQuote = quote as any

    // The first quote of the series: walk up the parents (a version made before December 2026 may point at another version)
    let rootId: string = rawQuote.id
    let parentId: string | null = rawQuote.parent_quote_id
    for (let i = 0; parentId && i < 20; i++) {
      rootId = parentId
      const { data: up } = await sb.from('quotes').select('parent_quote_id').eq('id', parentId).eq('user_id', user.id).maybeSingle()
      parentId = up?.parent_quote_id ?? null
    }

    // Every version there is, however it is linked, so the new number is never one already used
    const base = baseRef(rawQuote.ref)
    const [linked, named] = await Promise.all([
      sb.from('quotes').select('ref, version_number').eq('user_id', user.id).or(`id.eq.${rootId},parent_quote_id.eq.${rootId}`),
      sb.from('quotes').select('ref, version_number').eq('user_id', user.id).like('ref', `${base.replace(/[%_\\]/g, '\\$&')}-v%`),
    ])
    const next = nextVersion(rawQuote.ref, [rawQuote, ...(linked.data ?? []), ...(named.data ?? [])])

    // Create new version by duplicating the quote
    // Map camelCase Quote type to snake_case database columns
    // columns added by later database files are copied only where the database has them
    const later = Object.fromEntries(['title', 'payment_plan', 'scope_notes', 'client_view', 'expiry_days', 'client_id'].filter(k => k in rawQuote).map(k => [k, rawQuote[k]]))
    const newQuote = {
      user_id: user.id,
      ref: next.ref,
      saved_date: new Date().toLocaleDateString('en-GB', { timeZone: 'Europe/London' }),   // the same dd/mm/yyyy the quote list shows, not a raw timestamp
      last_edited: new Date().toLocaleDateString('en-GB', { timeZone: 'Europe/London' }),
      status: 'draft',
      job_type: rawQuote.job_type,
      markup: rawQuote.markup,
      vat_included: rawQuote.vat_included,
      scope: rawQuote.scope,
      photo: rawQuote.photo,
      converted_to_job: rawQuote.converted_to_job,
      customer: rawQuote.customer,
      phases: rawQuote.phases,
      ...later,
      version_number: next.number,
      parent_quote_id: rootId,
      created_from_version_id: rawQuote.id,
    }

    // Insert the new version
    const { data: created, error: insertError } = await sb
      .from('quotes')
      .insert([newQuote])
      .select('*')
      .single()

    if (insertError || !created) {
      console.error('Failed to create version:', insertError)
      return NextResponse.json({
        error: insertError?.message || 'Failed to create version',
        details: insertError?.details || insertError?.hint
      }, { status: 500 })
    }

    return NextResponse.json(created)
  } catch (err) {
    console.error('Create version error:', err)
    return NextResponse.json({
      error: err instanceof Error ? err.message : 'Internal server error'
    }, { status: 500 })
  }
}
