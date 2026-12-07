'use client'

// A QR code to show someone who asks about the company.
import { useSubPortal } from '@/contexts/SubPortalContext'
import { useSubShare } from '@/components/useSubShare'
import SubShareScreen from '@/components/SubShareScreen'

export default function Page() {
  const { settings } = useSubPortal()
  const share = useSubShare()
  return <SubShareScreen share={share} logo={settings.logo} />
}
