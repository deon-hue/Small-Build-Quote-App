'use client'

// The company's share link for this subcontractor, and who they have brought in. The link is kept on the phone once fetched, so the QR code still shows where the signal is poor;
// the people are not kept.

import { useEffect, useState } from 'react'
import type { Brought } from '@/lib/referrals'

export interface SubShare { slug: string; companyName: string; subName: string; ref: string; brought: Brought[] }

const KEY = 'sub_share_link'

/** undefined while finding out, null when there is nothing to show (no enquiry form switched on and nobody brought in) */
export function useSubShare(): SubShare | null | undefined {
  const [share, setShare] = useState<SubShare | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    try { const kept = localStorage.getItem(KEY); if (kept) setShare({ ...JSON.parse(kept), brought: [] }) } catch { /* no saved copy */ }
    fetch('/api/sub-portal/share', { cache: 'no-store' })
      .then(async r => (r.ok ? r.json() : Promise.reject(new Error('not reached'))))
      .then(d => {
        if (!live) return
        const brought: Brought[] = Array.isArray(d.brought) ? d.brought : []
        const link = { slug: d.slug || '', companyName: d.companyName || '', subName: d.subName || '', ref: d.ref || '' }
        setShare(link.slug || brought.length ? { ...link, brought } : null)
        try { if (link.slug) localStorage.setItem(KEY, JSON.stringify(link)); else localStorage.removeItem(KEY) } catch { /* nothing to keep it in */ }
      })
      .catch(() => { if (live) setShare(s => (s === undefined ? null : s)) })
    return () => { live = false }
  }, [])
  return share
}
