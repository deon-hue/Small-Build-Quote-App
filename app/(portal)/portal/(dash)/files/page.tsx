'use client'

// The client's "Photos & documents" tab: the files on their jobs and quotes that the builder has ticked. The screen is components/PortalFilesView.tsx (shared with the builder's "preview what the client
// sees" page); the files are fetched once for the whole portal in contexts/PortalFilesContext.tsx.

import { usePortal } from '@/contexts/PortalContext'
import { usePortalFiles } from '@/contexts/PortalFilesContext'
import PortalFilesView from '@/components/PortalFilesView'

export default function PortalFilesPage() {
  const { settings, loading: portalLoading } = usePortal()
  const { groups, loading } = usePortalFiles()
  return <PortalFilesView groups={groups} loading={portalLoading || loading} companyName={settings.name || undefined} />
}
