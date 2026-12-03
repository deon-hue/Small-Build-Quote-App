/**
 * The files on a person's leads show on their contact card, and nobody else's do.
 *
 * Run with:   npx tsx __tests__/lead-files-on-contact.test.ts
 */
import { leadsForClient } from '../lib/client-match'
import { fetchClientFileGroups, leadFileGroups } from '../lib/client-file-groups'

let ok = 0, bad = 0
const t = (n: string, c: boolean, x?: unknown) => { c ? ok++ : (bad++, console.log('FAIL', n, x ?? '')) }

const john = { id: 'c1', name: 'John Smith', first: 'John', last: 'Smith', email: 'john@example.com', phone: '07700 900123' }
const lead = (id: string, name: string, email: string, phone: string, files: unknown = []) => ({ id, client_name: name, client_email: email, client_phone: phone, project_type: 'Rear Extension', created_at: '2026-11-01T10:00:00Z', client_files: files })
const mine = '11111111-1111-1111-1111-111111111111/leads/abc/garden.jpg'
const leads = [
  lead('byEmail', 'J', 'JOHN@example.com', '', [{ name: 'garden.jpg', url: '', isImage: true, path: mine }]),
  lead('byPhone', 'Johnny', '', '+44 7700 900123', [{ name: 'plan.pdf', url: 'https://files.example.com/plan.pdf', isImage: false }]),
  lead('byName', 'john  smith', '', '', [{ name: 'a.jpg', url: 'javascript:alert(1)', isImage: true }]),
  lead('namesake', 'John Smith', 'other.john@example.com', '07700 900999', [{ name: 'x.jpg', url: 'https://files.example.com/x.jpg', isImage: true }]),
  lead('surname', 'Jane Smith', '', '', [{ name: 'y.jpg', url: 'https://files.example.com/y.jpg', isImage: true }]),
]
t('their leads: their email, their phone, or their name with nothing against it', leadsForClient(john, leads).map(l => l.id).join() === 'byEmail,byPhone,byName', leadsForClient(john, leads).map(l => l.id))
t('a blank contact matches no lead', leadsForClient({ name: '' }, leads).length === 0)

const groups = leadFileGroups(john, leads)
t('a folder for each of their leads with files that can be opened', groups.map(g => g.id).join() === 'l-byEmail,l-byPhone', groups.map(g => g.id))
t('a file of ours is read from its private path, one that arrived is read from its address', groups[0].files[0].path === mine && !groups[0].files[0].url && groups[1].files[0].url === 'https://files.example.com/plan.pdf' && groups[1].files[0].mime === 'application/pdf')
t('the folder says it is a lead, what for and when', groups[0].title === 'Lead — Rear Extension — 1 Nov 2026', groups[0].title)

// the card asks for the lead files; the file pickers (which have their own lead choice) do not
const asked: string[] = []
const fake = (fail = false) => ({
  from: (table: string) => {
    asked.push(table)
    const result = table === 'quote_requests' ? (fail ? { data: null, error: { message: 'nope' } } : { data: leads, error: null }) : { data: [], error: null }
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'in', 'order', 'limit']) q[m] = () => q
    q.then = (res: (v: unknown) => unknown) => Promise.resolve(result).then(res)
    return q
  },
}) as never

async function main() {
  const card = await fetchClientFileGroups(fake(), john, [], [], john)
  t('on the contact card their lead folders are listed', card.groups.filter(g => g.kind === 'lead').length === 2)
  asked.length = 0
  const picker = await fetchClientFileGroups(fake(), john, [], [])
  t('without asking, leads are not read', !asked.includes('quote_requests') && picker.groups.every(g => g.kind !== 'lead'))
  const failed = await fetchClientFileGroups(fake(true), john, [], [], john)
  t('if the leads cannot be read it says so and still shows the rest', /leads could not be read/.test(failed.readError) && failed.groups[0].kind === 'customer')
  console.log(`${ok} passed, ${bad} failed`)
  if (bad) process.exit(1)
}
main()
