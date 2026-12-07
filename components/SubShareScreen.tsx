'use client'

// "Share our details": a big QR code for someone to scan with their phone camera, and the same link to send by text or WhatsApp.

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import type { SubShare } from './useSubShare'
import { shareLink } from '@/lib/sub-share'
import { bonusMoney, bonusTotals, bonusWords, type Brought } from '@/lib/referrals'

export default function SubShareScreen({ share, logo }: { share: SubShare | null | undefined; logo?: string }) {
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  const link = share && share.slug ? shareLink(window.location.origin, share.slug, share.subName, share.ref) : ''

  useEffect(() => {
    if (!link) return
    let live = true
    QRCode.toDataURL(link, { width: 720, margin: 2, errorCorrectionLevel: 'M' }).then(u => { if (live) setQr(u) }).catch(() => { if (live) setQr('') })
    return () => { live = false }
  }, [link])

  if (share === undefined) return <div style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>Loading…</div>
  if (!share) return <div style={{ textAlign: 'center', padding: 40, color: '#64748b', fontSize: 16 }}>There is nothing to share at the moment.</div>

  async function send() {
    const data = { title: share!.companyName, text: `Get in touch with ${share!.companyName || 'us'} here:`, url: link }
    try {
      if (navigator.share) { await navigator.share(data); return }
      await navigator.clipboard.writeText(link); setCopied(true)
    } catch { /* they closed the share sheet */ }
  }

  return (
    <div style={{ maxWidth: 440, margin: '0 auto', padding: 16, textAlign: 'center' }}>
      {share.slug && <>
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 18, padding: '20px 16px' }}>
        {logo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={logo} alt="" style={{ maxHeight: 54, maxWidth: 200, objectFit: 'contain' }} />}
        <div style={{ fontSize: 20, fontWeight: 800, color: '#0f172a', marginTop: 6 }}>{share.companyName}</div>
        {qr
          ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={qr} alt="QR code for our enquiry form" style={{ width: '100%', maxWidth: 320, height: 'auto', display: 'block', margin: '8px auto' }} />
          : <div style={{ padding: 60, color: '#94a3b8' }}>Making the code…</div>}
        <div style={{ fontSize: 17, color: '#0f172a', fontWeight: 700 }}>Point your phone camera here</div>
        <div style={{ fontSize: 14, color: '#64748b', marginTop: 4 }}>to send us your job and see our details</div>
      </div>
      <button type="button" onClick={send} style={{ marginTop: 14, width: '100%', padding: 15, border: 'none', borderRadius: 12, background: '#7ab533', color: '#fff', fontSize: 17, fontWeight: 800, cursor: 'pointer' }}>
        {copied ? '✓ Link copied' : 'Send them the link instead'}
      </button>
      </>}
      <BroughtIn list={share.brought} />
    </div>
  )
}

/** The people who came through them, and their bonus as the office has put it */
function BroughtIn({ list }: { list: Brought[] }) {
  if (!list.length) return null
  const t = bonusTotals(list)
  return (
    <div style={{ marginTop: 22, textAlign: 'left' }}>
      <div style={{ fontSize: 17, fontWeight: 800, color: '#0f172a' }}>People you have brought in ({list.length})</div>
      {(t.toCome > 0 || t.paid > 0) && (
        <div style={{ fontSize: 14, color: '#475569', marginTop: 3 }}>
          {t.toCome > 0 && <strong style={{ color: '#15803d' }}>{bonusMoney(t.toCome)} bonus to come</strong>}
          {t.toCome > 0 && t.paid > 0 ? ' · ' : ''}{t.paid > 0 && `${bonusMoney(t.paid)} paid`}
        </div>
      )}
      {list.map((p, i) => (
        <div key={i} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '11px 13px', marginTop: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <strong style={{ fontSize: 16, color: '#0f172a' }}>{p.name}</strong>
            <span style={{ fontSize: 13, color: '#64748b', whiteSpace: 'nowrap' }}>{p.when}</span>
          </div>
          <div style={{ fontSize: 14, color: '#475569', marginTop: 2 }}>{p.stage}</div>
          {bonusWords(p.bonus, p.paidOn) && <div style={{ fontSize: 14, fontWeight: 700, color: p.paidOn ? '#64748b' : '#15803d', marginTop: 2 }}>{p.paidOn ? bonusWords(p.bonus, p.paidOn) : bonusWords(p.bonus, p.paidOn).replace('to pay', 'to come')}</div>}
        </div>
      ))}
    </div>
  )
}
