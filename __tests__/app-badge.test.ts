/**
 * A message from the office shows a phone notification and a number on the app's icon.
 * Run with:   npx tsx __tests__/app-badge.test.ts
 */
import fs from 'fs'
import { showAppBadge } from '../lib/app-badge'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const log: string[] = []
const nav = { setAppBadge: async (n?: number) => { log.push(`set ${n}`) }, clearAppBadge: async () => { log.push('clear') } }

async function main() {
  showAppBadge(2, nav); showAppBadge(0, nav)
  t('a number, then taken off', log.join() === 'set 2,clear', log)
  showAppBadge(1, {}); showAppBadge(1, undefined)
  showAppBadge(1, { setAppBadge: () => Promise.reject(new Error('no')) })
  t('a device that cannot is no trouble', true)

  // the service worker itself, with a stand-in phone
  const handlers: Record<string, (e: unknown) => void> = {}
  const shown: { title: string; body: string }[] = []
  log.length = 0
  const self = {
    addEventListener: (n: string, f: (e: unknown) => void) => { handlers[n] = f },
    registration: { showNotification: async (title: string, o: { body: string }) => { shown.push({ title, body: o.body }) } },
    navigator: nav, skipWaiting() {}, clients: {},
  }
  new Function('self', 'caches', fs.readFileSync('public/sw.js', 'utf8'))(self, {})
  const push = async (d: unknown) => { let wait: Promise<unknown> = Promise.resolve(); handlers.push({ data: { json: () => d }, waitUntil: (p: Promise<unknown>) => { wait = p } }); await wait }

  await push({ title: 'Question about your time', body: 'Did you start at 8?', url: '/sub-portal/messages', count: 3 })
  t('shows the notification', shown[0]?.title === 'Question about your time' && shown[0].body === 'Did you start at 8?')
  t('and the number on the icon', log.join() === 'set 3', log)
  log.length = 0
  await push({ title: 'A supplier replied', body: 'x' })
  t('an alert with no number leaves the icon alone', shown.length === 2 && log.length === 0)
  self.navigator = {} as typeof nav
  await push({ title: 'T', body: 'b', count: 1 })
  t('a phone with no badges still gets the notification', shown.length === 3)

  console.log(`${ok} passed, ${bad} failed`)
  if (bad) process.exit(1)
}
void main()
