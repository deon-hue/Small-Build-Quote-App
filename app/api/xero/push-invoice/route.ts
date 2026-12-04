import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getValidConnection, xeroFetch } from '@/lib/xero'
import type { Invoice, XeroAccountCodes } from '@/lib/types'
import { DEFAULT_XERO_ACCOUNT_CODES } from '@/lib/types'
import { xeroInvoiceBody, newXeroStatus, updateXeroInvoice, numberTaken, type XeroHeld, type XeroNumbered } from '@/lib/xero-invoice'

interface XeroValidationError { Message: string }
interface XeroElement { ValidationErrors?: XeroValidationError[] }
interface XeroErrorResponse { Detail?: string; Elements?: XeroElement[] }
interface XeroInvoiceResponse { InvoiceID?: string; Status?: string }
interface XeroResponse { Invoices?: XeroInvoiceResponse[] }

const RECONNECT = 'Xero connection needs updating — go to Settings → Integrations, disconnect Xero, then reconnect to grant invoice permissions.'

export async function POST(req: NextRequest) {
  try {
    const sb = await createClient()
    const { data: { user } } = await sb.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

    const conn = await getValidConnection(sb, user.id)
    if (!conn) return NextResponse.json({ error: 'Xero not connected — go to Settings → Integrations to connect.' }, { status: 400 })

    // Load chart-of-accounts mapping from settings
    const { data: settingsRow } = await sb.from('settings').select('xero_account_codes').eq('user_id', user.id).maybeSingle()
    const accountCodes: XeroAccountCodes = { ...DEFAULT_XERO_ACCOUNT_CODES, ...((settingsRow?.xero_account_codes as XeroAccountCodes | null) ?? {}) }

    const body = await req.json() as { invoice?: Invoice }
    const invoice = body.invoice
    if (!invoice) return NextResponse.json({ error: 'No invoice provided' }, { status: 400 })

    const xeroPayload: Record<string, unknown> = {
      ...xeroInvoiceBody(invoice, accountCodes.invoiceSales || DEFAULT_XERO_ACCOUNT_CODES.invoiceSales),
      Status: newXeroStatus(invoice.status),
    }

    // Already in Xero: update that same invoice, after asking Xero what state it is in (a paid or voided one cannot be rewritten)
    if (invoice.xeroInvoiceId) {
      const now = await xeroFetch(conn, `/Invoices/${encodeURIComponent(invoice.xeroInvoiceId)}`)
      if (now.status === 404) return NextResponse.json({ error: 'This invoice is no longer in the connected Xero organisation, so it was not updated there.' }, { status: 404 })
      if (!now.ok) return NextResponse.json({ error: now.status === 401 || now.status === 403 ? RECONNECT : `Could not read the invoice from Xero (${now.status}), so it was not updated there.` }, { status: now.status })
      const held = ((await now.json()) as { Invoices?: XeroHeld[] }).Invoices?.[0]
      const may = updateXeroInvoice(invoice.status, held ?? {})
      if ('refuse' in may) return NextResponse.json({ error: may.refuse }, { status: 409 })
      xeroPayload.InvoiceID = invoice.xeroInvoiceId
      xeroPayload.Status = may.status
    } else {
      // A new one: make sure Xero has nothing under this number, because it would be written over
      const same = await xeroFetch(conn, `/Invoices?InvoiceNumbers=${encodeURIComponent(invoice.ref)}`)
      if (!same.ok) return NextResponse.json({ error: same.status === 401 || same.status === 403 ? RECONNECT : `Could not check the invoice number in Xero (${same.status}), so nothing was sent.` }, { status: same.status })
      const taken = numberTaken(((await same.json()) as { Invoices?: XeroNumbered[] }).Invoices ?? [], invoice.ref)
      if (taken) return NextResponse.json({ error: taken }, { status: 409 })
    }

    const res = await xeroFetch(conn, '/Invoices', {
      method: 'POST',
      body: JSON.stringify({ Invoices: [xeroPayload] }),
    })

    if (!res.ok) {
      const errText = await res.text()
      let friendlyMsg = `Xero error (${res.status})`
      try {
        const errJson = JSON.parse(errText) as XeroErrorResponse
        const valErrors = errJson?.Elements?.[0]?.ValidationErrors?.map(e => e.Message).join('; ')
        if (valErrors) friendlyMsg += `: ${valErrors}`
        else if (errJson?.Detail) friendlyMsg += `: ${errJson.Detail}`
        else friendlyMsg += `: ${errText.slice(0, 200)}`
      } catch { friendlyMsg += `: ${errText.slice(0, 200)}` }
      // 401 = token expired or missing scope, 403 = scope not granted
      if (res.status === 401 || res.status === 403) {
        friendlyMsg = RECONNECT
      }
      return NextResponse.json({ error: friendlyMsg }, { status: res.status })
    }

    const data = await res.json() as XeroResponse
    const xeroInvoice = data?.Invoices?.[0]
    if (!xeroInvoice?.InvoiceID) {
      return NextResponse.json({ error: 'Xero did not return an invoice ID' }, { status: 500 })
    }

    // Persist the Xero InvoiceID on our record
    await sb.from('invoices')
      .update({ xero_invoice_id: xeroInvoice.InvoiceID })
      .eq('id', invoice.id)
      .eq('user_id', user.id)

    return NextResponse.json({ xeroInvoiceId: xeroInvoice.InvoiceID, xeroStatus: xeroInvoice.Status ?? xeroPayload.Status })
  } catch (err) {
    console.error('push-invoice error:', err)
    return NextResponse.json({ error: `Server error: ${err instanceof Error ? err.message : String(err)}` }, { status: 500 })
  }
}
