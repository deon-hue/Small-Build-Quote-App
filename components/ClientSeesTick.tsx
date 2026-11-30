'use client'

// The "Client can see" tick on a job or quote file. Ticked files show in the client's portal (lib/portal-files.ts for the rule).

import { isShownToClient, type ShareableFile } from '@/lib/portal-files'

export default function ClientSeesTick({ file, onChange, style }: { file: ShareableFile; onChange: (shown: boolean) => void; style?: React.CSSProperties }) {
  const missing = file.showToClient === undefined   // supabase/portal-file-visibility.sql has not been run
  const on = isShownToClient(file)
  return (
    <label
      onClick={e => e.stopPropagation()}
      title={missing ? 'To choose what your client sees, run supabase/portal-file-visibility.sql once' : on ? 'Your client can see this in their portal. Untick to hide it.' : 'Hidden from your client. Tick to show it in their portal.'}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, margin: 0, textTransform: 'none', letterSpacing: 0, cursor: missing ? 'not-allowed' : 'pointer', color: on ? '#3f6212' : 'var(--muted)', ...style }}
    >
      <input type="checkbox" checked={on} disabled={missing} onChange={e => onChange(e.target.checked)} style={{ width: 15, height: 15, minHeight: 0, margin: 0, accentColor: '#7ab533', flexShrink: 0 }} />
      Client can see
    </label>
  )
}
