'use client'

// The Roof cutting list in the subcontractor portal: pick one of the jobs on site, then the same cutting list screen the office uses (the measured sizes typed
// on the pictures, the list, the pictures of each piece, print). Only for a subcontractor the office has switched it on for; lists the office saved on the job
// are here too, and a list saved here is seen by the office. A subcontractor cannot delete a list.

import { useEffect, useMemo, useState } from 'react'
import { useSubPortal } from '@/contexts/SubPortalContext'
import RoofCutListModal from '@/components/RoofCutListModal'
import { portalCutListStore } from '@/lib/roof-cut-store'

export default function SubRoofCutsPage() {
  const { jobs, subName, loading } = useSubPortal()
  const [allowed, setAllowed] = useState<boolean | null>(null)
  const [jobId, setJobId] = useState('')

  useEffect(() => {
    let live = true
    fetch('/api/sub-portal/roof-cuts').then(r => r.json()).then(j => { if (live) setAllowed(j?.allowed === true) }).catch(() => { if (live) setAllowed(false) })
    return () => { live = false }
  }, [])

  const job = jobs.find(j => j.id === jobId)
  const store = useMemo(() => (jobId ? portalCutListStore(jobId) : null), [jobId])

  if (loading || allowed === null) return <div className="portal-loading">Loading…</div>
  if (!allowed) return (
    <div className="portal-notice">
      <div style={{ fontSize: 40, marginBottom: 16 }}>📐</div>
      <h2>Not switched on</h2>
      <p>The roof cutting list is not switched on for you. Ask the office if you need it.</p>
    </div>
  )
  return (
    <div style={{ maxWidth: 620, margin: '0 auto', padding: '20px 16px' }}>
      <p style={{ fontSize: 17, fontWeight: 700, color: '#0f172a', margin: '0 0 4px' }}>Which job is the roof on?</p>
      <p style={{ fontSize: 14, color: '#64748b', margin: '0 0 14px' }}>Measure once the wall plates are on. Cutting lists the office has saved for a job are here too.</p>
      {jobs.length === 0 && <p style={{ fontSize: 15 }}>There are no jobs on site at the moment.</p>}
      <div style={{ display: 'grid', gap: 10 }}>
        {jobs.map(j => (
          <button key={j.id} type="button" onClick={() => setJobId(j.id)}
            style={{ textAlign: 'left', padding: '14px 16px', borderRadius: 14, border: '1px solid #e2e8f0', background: '#fff', color: '#0f172a', cursor: 'pointer', fontFamily: 'inherit' }}>
            <span style={{ display: 'block', fontSize: 17, fontWeight: 700 }}>{j.address || j.type || 'Job'}</span>
            {j.address && j.type && <span style={{ display: 'block', fontSize: 14, color: '#64748b', marginTop: 2 }}>{j.type}</span>}
          </button>
        ))}
      </div>
      {job && store && (
        <RoofCutListModal jobLabel={job.address || job.type || 'Job'} address={job.address} store={store} by={subName} canDelete={false} onClose={() => setJobId('')} />
      )}
    </div>
  )
}
