'use client'

// Questions from the office about their times, and their replies.
import { useSubPortal } from '@/contexts/SubPortalContext'
import SubMessagesScreen from '@/components/SubMessagesScreen'

export default function Page() {
  const { settings, reload } = useSubPortal()
  return <SubMessagesScreen office={settings.name || 'The office'} onChanged={reload} />
}
