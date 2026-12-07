'use client'

// For the Jobs list: which jobs came from a lead a subcontractor brought in. A job knows its quote and a lead knows the first quote made for it.

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { referralWords } from '@/lib/referrals'

interface Row { quote_id: string; referred_by: string; referral_bonus: number | null; referral_paid_on: string | null }

export function useJobReferrals(quotes: unknown, clients: { id: string; name: string }[]) {
  const [rows, setRows] = useState<Row[]>([])
  useEffect(() => {
    let live = true
    createClient().from('quote_requests').select('quote_id, referred_by, referral_bonus, referral_paid_on').not('referred_by', 'is', null).not('quote_id', 'is', null)
      .then(({ data, error }) => { if (live && !error) setRows((data ?? []) as Row[]) })   // an error: supabase/sub-referrals.sql has not been run
    return () => { live = false }
  }, [quotes])

  /** The words for a job's quote, or '' (a later version of the quote counts as the same one) */
  return (quote: { id: string; parentQuoteId?: string | null } | null | undefined): string => {
    if (!quote) return ''
    const r = rows.find(x => x.quote_id === quote.id) ?? rows.find(x => x.quote_id === quote.parentQuoteId)
    return r ? referralWords(clients.find(c => c.id === r.referred_by)?.name ?? '', r.referral_bonus, r.referral_paid_on) : ''
  }
}
