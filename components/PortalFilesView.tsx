'use client'

// The client portal's "Photos & documents" page, as a plain display component. Used by BOTH the real client portal (app/(portal)/portal/(dash)/files/page.tsx) and the builder's "preview what the client
// sees" page (app/(app)/portal-preview/page.tsx), so the two can never drift apart. It lists the files the builder has ticked, job by job: pictures as thumbnails, everything else as a row to open.

import type { FileGroup, PortalFile } from '@/lib/portal-files'

const SECTIONS: [string, string][] = [['photo', '📷 Photos'], ['plan', '📐 Plans & drawings'], ['document', '📄 Documents']]
const size = (n: number) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB')
const isPicture = (f: PortalFile) => f.mimeType.startsWith('image/') && !/hei[cf]|tiff/.test(f.mimeType)   // a browser cannot draw HEIC or TIFF: those are rows

export default function PortalFilesView({ groups, loading, companyName }: { groups: FileGroup[]; loading?: boolean; companyName?: string }) {
  return (
    <>
      <div className="portal-page-hd">
        <h1>Photos &amp; documents</h1>
        <p>The photographs, plans and documents {companyName || 'your builder'} has shared with you.</p>
      </div>

      {loading && <div className="portal-loading"><div style={{ fontSize: 32, marginBottom: 12 }}>⏳</div>Loading…</div>}

      {!loading && groups.length === 0 && (
        <div className="portal-notice">
          <div style={{ fontSize: 40, marginBottom: 12 }}>📁</div>
          <h2 style={{ marginBottom: 6 }}>Nothing here yet</h2>
          <p style={{ color: 'var(--muted)' }}>When {companyName || 'your builder'} shares photos, plans or documents with you, they will be here.</p>
        </div>
      )}

      {!loading && groups.length > 0 && (
        <div className="portal-section">
          {groups.map(g => (
            <div key={g.key} className="portal-card" data-testid="portal-file-group">
              <div style={{ fontWeight: 700, fontSize: 16 }}>{g.title}</div>
              {g.subtitle && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{g.subtitle}</div>}
              {SECTIONS.map(([cat, heading]) => {
                const files = g.files.filter(f => (f.category === 'photo' || f.category === 'plan' ? f.category : 'document') === cat)
                if (!files.length) return null
                const pictures = files.filter(f => f.url && isPicture(f))
                const others = files.filter(f => !(f.url && isPicture(f)))
                return (
                  <div key={cat} style={{ marginTop: 14 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.7px', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 8 }}>{heading}</div>
                    {pictures.length > 0 && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 10, marginBottom: others.length ? 10 : 0 }}>
                        {pictures.map(f => (
                          <a key={f.id} href={f.url!} target="_blank" rel="noopener noreferrer" title={f.label || f.fileName} style={{ minWidth: 0, textDecoration: 'none', color: 'inherit' }}>
                            <img src={f.url!} alt={f.label || f.fileName} loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)', display: 'block' }} />
                            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.label || f.fileName}</div>
                          </a>
                        ))}
                      </div>
                    )}
                    {others.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {others.map(f => (
                          <div key={f.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '9px 12px', background: 'var(--warm, #f8f8f4)', borderRadius: 7, flexWrap: 'wrap' }}>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 13, fontWeight: 600, overflowWrap: 'anywhere' }}>{f.label || f.fileName}</div>
                              <div style={{ fontSize: 11, color: 'var(--muted)', overflowWrap: 'anywhere' }}>{f.label && f.label !== f.fileName ? f.fileName + ' · ' : ''}{size(f.fileSize)}</div>
                            </div>
                            {f.url
                              ? <a className="btn-sm btn-outline" href={f.url} target="_blank" rel="noopener noreferrer">Open</a>
                              : <span style={{ fontSize: 11, color: 'var(--muted)' }}>Not available right now</span>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </>
  )
}
