import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getValidConnection, xeroFetch } from '@/lib/xero'
import { billsFromXero } from '@/lib/account-picker'

// Which accounts recent bills in Xero went to, so the account chooser can put the usual ones at the top. READS ONLY.
// Xero gives a bill's lines only when the list is asked for a page at a time (100 bills a page).
const PAGES = 2

export async function GET() {
  try {
    const sb = await createClient()
    const { data: { user } } = await sb.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

    const conn = await getValidConnection(sb, user.id)
    if (!conn) return NextResponse.json({ error: 'Xero not connected' }, { status: 400 })

    const invoices: Parameters<typeof billsFromXero>[0] = []
    for (let page = 1; page <= PAGES; page++) {
      const res = await xeroFetch(conn, `/Invoices?where=${encodeURIComponent('Type=="ACCPAY"')}&Statuses=DRAFT,SUBMITTED,AUTHORISED,PAID&order=${encodeURIComponent('Date DESC')}&page=${page}`)
      if (!res.ok) {
        if (page === 1) return NextResponse.json({ error: `Xero error (${res.status})` }, { status: res.status })
        break
      }
      const data = await res.json() as { Invoices?: Parameters<typeof billsFromXero>[0] }
      const got = data.Invoices ?? []
      invoices.push(...got)
      if (got.length < 100) break
    }

    return NextResponse.json({ bills: billsFromXero(invoices) })
  } catch (err) {
    return NextResponse.json({ error: `Server error: ${err instanceof Error ? err.message : String(err)}` }, { status: 500 })
  }
}
