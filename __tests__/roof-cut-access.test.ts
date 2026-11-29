// npx tsx __tests__/roof-cut-access.test.ts
import { canUseRoofCuts, checkCutSave, isUuid, jobOpenToSubs } from '../lib/roof-cut-access'
import { portalCutListStore } from '../lib/roof-cut-store'
import { DEFAULT_FORM } from '../lib/roof-cut-form'

let ok = 0, bad = 0
const t = (name: string, pass: boolean, got?: unknown) => { if (pass) ok++; else { bad++; console.log('FAIL', name, got ?? '') } }
const J = '11111111-2222-3333-4444-555555555555', L = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'

t('off unless ticked: missing, false, a string, null', !canUseRoofCuts(undefined) && !canUseRoofCuts(null) && !canUseRoofCuts({}) && !canUseRoofCuts({ roofCutLists: false }) && !canUseRoofCuts({ roofCutLists: 'true' }) && !canUseRoofCuts('x'))
t('on only for a real true, whatever else is set', canUseRoofCuts({ roofCutLists: true, showCompanyCalendar: false }))
t('ids', isUuid(J) && !isUuid('abc') && !isUuid(5) && !isUuid(J + "' or 1=1"))
t('jobs on site only', jobOpenToSubs({ stage: 'active' }) && jobOpenToSubs({ stage: 'active', archived: false }) && !jobOpenToSubs({ stage: 'active', archived: true }) && !jobOpenToSubs({ stage: 'complete' }) && !jobOpenToSubs({ stage: 'planning' }) && !jobOpenToSubs(null))

const good = checkCutSave({ jobId: J, name: '  Main roof  ', form: { ...DEFAULT_FORM, picked: true, lengthMm: 4000 } })
t('a save is tidied', typeof good !== 'string' && good.jobId === J && good.id === undefined && good.name === 'Main roof' && good.form.lengthMm === 4000, good)
const upd = checkCutSave({ jobId: J, id: L, name: '', form: {} })
t('a save over a list keeps its id, and an empty name is Roof', typeof upd !== 'string' && upd.id === L && upd.name === 'Roof')
t('no job, a bad list id, no form and an array are refused', [checkCutSave({ form: {} }), checkCutSave({ jobId: 'x', form: {} }), checkCutSave({ jobId: J, id: 'nope', form: {} }), checkCutSave({ jobId: J }), checkCutSave({ jobId: J, form: [] }), checkCutSave(null)].every(x => typeof x === 'string'))
const hostile = checkCutSave({ jobId: J, name: 'x'.repeat(500), form: { lengthMm: -5, rafterW: 'DROP', roofType: '<script>', stock: 7, pitchDeg: 999, user_id: 'someone' } })
t('rubbish in the form is made safe and a long name cut', typeof hostile !== 'string' && hostile.name.length === 120 && hostile.form.lengthMm === DEFAULT_FORM.lengthMm && hostile.form.rafterW === DEFAULT_FORM.rafterW && hostile.form.roofType === 'gable' && hostile.form.pitchDeg === DEFAULT_FORM.pitchDeg && !('user_id' in hostile.form), hostile)
t('a huge form is refused', typeof checkCutSave({ jobId: J, form: { stock: 'x'.repeat(30000) } }) === 'string')

// the portal's store, against a stand-in server
;(async () => {
  const calls: { url: string; init?: RequestInit }[] = []
  const row = { id: L, name: 'Main roof', form: { ...DEFAULT_FORM, picked: true }, updatedAt: '2026-11-29T10:00:00Z', updatedBy: 'Sam Carpenter' }
  const server = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init })
    if (String(url).includes('job=bad')) return new Response(JSON.stringify({ error: 'That job is not open to you.' }), { status: 404 })
    return new Response(JSON.stringify(init?.method === 'POST' ? { row } : { allowed: true, rows: [row] }), { status: 200 })
  }) as unknown as typeof fetch
  const store = portalCutListStore(J, server)
  const listed = await store.list()
  t('lists come back with who saved them', listed.rows.length === 1 && listed.rows[0].id === L && listed.rows[0].updatedBy === 'Sam Carpenter' && listed.rows[0].form.picked === true && calls[0].url.endsWith('job=' + J), listed)
  const saved = await store.save({ id: L, name: 'Main roof', form: row.form })
  const sent = JSON.parse(String(calls[1].init?.body))
  t('a save sends the job, the list and the form, and nothing about who', saved.id === L && sent.jobId === J && sent.id === L && sent.name === 'Main roof' && !('user_id' in sent) && !('updated_by' in sent), sent)
  let msg = ''; try { await portalCutListStore('bad', server).list() } catch (e) { msg = (e as Error).message }
  t('a refusal is said in the server\'s words', msg === 'That job is not open to you.', msg)
  let del = ''; try { await store.remove(L) } catch (e) { del = (e as Error).message }
  t('a subcontractor cannot delete, and no request is made', del.includes('office') && calls.length === 3, calls.length)
  console.log(`${ok} passed, ${bad} failed`)
  if (bad) process.exit(1)
})()
