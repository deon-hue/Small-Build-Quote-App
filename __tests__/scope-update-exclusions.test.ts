/**
 * Updating a scope of works: the AI is told to keep exclusions in step with the work, and it refines the text that is in the scope box now.
 * Run with:   npx tsx __tests__/scope-update-exclusions.test.ts
 */
import { readFileSync } from 'node:fs'
let ok = 0, bad = 0
const t = (n: string, c: boolean) => { c ? ok++ : (bad++, console.log('FAIL', n)) }
const route = readFileSync('app/api/scope-chat/route.ts', 'utf8')
t('route: exclusions must agree with the work', route.includes('EXCLUSIONS MUST AGREE WITH THE WORK') && route.includes('REMOVE it from the exclusions'))
t('route: only keeps the other exclusions', route.includes('Keep every other exclusion exactly as it was'))
const chat = readFileSync('components/ScopeChat.tsx', 'utf8')
t('chat: refines the live scope box text', /liveScope !== undefined \? liveScope\.trim\(\)/.test(chat))
for (const f of ['components/AIScopeWorkspace.tsx', 'app/(app)/new-quote/page.tsx', 'app/(app)/quick-quote/page.tsx']) t(`${f} passes liveScope`, /liveScope=\{/.test(readFileSync(f, 'utf8')))
console.log(`${ok} passed, ${bad} failed`)
if (bad) process.exit(1)
