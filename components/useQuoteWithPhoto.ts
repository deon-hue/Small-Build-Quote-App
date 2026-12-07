'use client'

// A quote as it is shown to be read: with its property photo, which is not downloaded when the app opens (lib/quote-photo.ts) and is fetched here the first time.

import { useEffect, useState } from 'react'
import { useApp } from '@/contexts/AppContext'
import type { Quote } from '@/lib/types'

export function useQuoteWithPhoto(quote: Quote): Quote {
  const { loadQuotePhoto } = useApp()
  const [got, setGot] = useState<{ id: string; photo: string } | null>(null)
  const missing = quote.photo === undefined
  useEffect(() => {
    if (!missing) return
    let live = true
    loadQuotePhoto(quote.id).then(photo => { if (live) setGot({ id: quote.id, photo }) }).catch(() => { /* shown without it */ })
    return () => { live = false }
  }, [quote.id, missing, loadQuotePhoto])
  return missing && got?.id === quote.id ? { ...quote, photo: got.photo } : quote
}
