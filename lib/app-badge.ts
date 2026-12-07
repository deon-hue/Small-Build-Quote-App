// The number on the app's icon on the home screen. iPhones show it for an app added to the home screen with notifications allowed; Android shows its own dot while a
// notification is waiting. Where a device cannot do it, nothing happens.

interface BadgeNavigator { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }

export function showAppBadge(count: number, nav: BadgeNavigator | undefined = typeof navigator === 'undefined' ? undefined : (navigator as unknown as BadgeNavigator)): void {
  try {
    const done = count > 0 ? nav?.setAppBadge?.(count) : nav?.clearAppBadge?.()
    done?.catch(() => { /* not allowed on this device */ })
  } catch { /* never worth an error */ }
}
