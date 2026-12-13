import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getValidConnection, xeroFetch, type XeroConn } from '@/lib/xero'

// Bills already in Xero that could be this document (by invoice number, and by date). It only READS from Xero.
// The app's own documents, bills and job costs are compared in the browser; the matching rule for all of them is lib/duplicate-docs.ts.

interface XeroBill { InvoiceID: string; InvoiceNumber?: string; Contact?: { Name?: string }; DateString?: string; Total?: number; Status?: string; Type?: string }

async function bills(conn: XeroConn, query: string): Promise<XeroBill[]> {
  const res = await xeroFetch(conn, `/Invoices?${query}`)
  if (!res.ok) throw new Error(`Xero ${res.status}`)
  return ((await res.json()) as { Invoices?: XeroBill[] }).Invoices ?? []
}

export async function GET(req: NextRequest) {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ state: 'failed', records: [] }, { status: 401 })

  const p = new URL(req.url).searchParams
  const number = (p.get('number') || '').trim()
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p.get('date') || '')

  try {
    const conn = await getValidConnection(sb, user.id)
    if (!conn) return NextResponse.json({ state: 'not-connected', records: [] })

    const where = (extra: string) => `where=${encodeURIComponent(`Type=="ACCPAY"${extra}`)}`
    const asks: Promise<XeroBill[]>[] = []
    if (number) asks.push(bills(conn, `InvoiceNumbers=${encodeURIComponent(number)}&${where('')}`))
    if (date) asks.push(bills(conn, where(` AND Date==DateTime(${date[1]},${Number(date[2])},${Number(date[3])})`)))
    const found = (await Promise.all(asks)).flat()

    const seen = new Set<string>()
    const records = found
      .filter(b => b.Type === 'ACCPAY' && b.Status !== 'VOIDED' && b.Status !== 'DELETED')
      .filter(b => !seen.has(b.InvoiceID) && !!seen.add(b.InvoiceID))
      .map(b => ({
        id: b.InvoiceID, supplier: b.Contact?.Name ?? '', number: b.InvoiceNumber ?? '',
        date: (b.DateString ?? '').slice(0, 10), gross: Number(b.Total) || 0, status: b.Status ?? '',
      }))
    return NextResponse.json({ state: 'ok', records })
  } catch (err) {
    console.warn('check-duplicate: Xero could not be checked', err)
    return NextResponse.json({ state: 'failed', records: [] })
  }
}
