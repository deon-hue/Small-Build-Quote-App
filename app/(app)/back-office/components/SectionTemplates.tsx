'use client'

// Back Office > Job Templates (the new, linked kind): loads Phases & Tasks and the saved templates, and saves changes. The screen itself is
// components/LinkedTemplatesView.tsx; what a template stores is described in lib/quote-templates.ts.

import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { fetchPhases, fetchSubPhases, fetchTasks } from '@/lib/back-office-queries'
import { createQuoteTemplate, deleteQuoteTemplate, fetchQuoteTemplates, missingStandardNames, saveQuoteTemplate, type QuoteTemplate } from '@/lib/quote-templates'
import { JOB_TYPES } from '@/lib/utils'
import LinkedTemplatesView, { type TplPhase, type TplSubPhase } from '@/components/LinkedTemplatesView'
import { isRetiredSubPhase } from '@/lib/retired-subphases'
import { replacedSubPhaseIds } from '@/lib/ai-calc-first'
import { BUILT_ASSEMBLY_CANONICAL_IDS } from '@/lib/built-assembly-ids'

export default function SectionTemplates({ userId }: { userId: string }) {
  const [loading, setLoading] = useState(true)
  const [phases, setPhases] = useState<TplPhase[]>([])
  const [subPhases, setSubPhases] = useState<TplSubPhase[]>([])
  const [taskCounts, setTaskCounts] = useState<Record<string, number>>({})
  const [templates, setTemplates] = useState<QuoteTemplate[]>([])
  const [missingTable, setMissingTable] = useState(false)
  const seeding = useRef(false)

  const load = useCallback(async () => {
    const sb = createClient()
    const [ph, sp, tk, tp] = await Promise.all([fetchPhases(sb, userId), fetchSubPhases(sb, userId), fetchTasks(sb, userId), fetchQuoteTemplates(sb)])
    const activePhases = ph.filter(p => p.active)
    const ok = new Set(activePhases.map(p => p.id))
    setPhases(activePhases.map(p => ({ id: p.id, name: p.name })))
    // a retired sub-phase, or an old price list a calculator now prices, is not offered unless a saved template already has it
    const inTemplate = new Set(tp.templates.flatMap(t => t.subPhaseIds))
    const replaced = replacedSubPhaseIds(sp)
    setSubPhases(sp.filter(s => s.active && ok.has(s.phase_id) && ((!isRetiredSubPhase(s.canonical_id) && !replaced.has(s.id)) || inTemplate.has(s.id))).map(s => ({ id: s.id, name: s.name, phase_id: s.phase_id,
      kind: replaced.has(s.id) ? 'old' as const : s.canonical_id && BUILT_ASSEMBLY_CANONICAL_IDS.has(s.canonical_id) ? 'calculator' as const : undefined })))
    const counts: Record<string, number> = {}
    for (const t of tk) if (t.active && t.sub_phase_id) counts[t.sub_phase_id] = (counts[t.sub_phase_id] ?? 0) + 1
    setTaskCounts(counts)
    let list = tp.templates
    // the standard job types (Rear Extension, Loft Conversion ...) are templates too: create any that are missing, empty to start with
    if (!tp.missingTable && !seeding.current) {
      seeding.current = true
      for (const name of missingStandardNames(list, JOB_TYPES)) {
        const { template } = await createQuoteTemplate(sb, userId, { name, baseJobType: name, subPhaseIds: [] })
        if (template) list = [...list, template]
      }
    }
    setTemplates([...list].sort((a, b) => a.name.localeCompare(b.name))); setMissingTable(tp.missingTable)
    setLoading(false)
  }, [userId])
  useEffect(() => { load() }, [load])

  if (loading) return <div className="card" style={{ textAlign: 'center', color: '#64748b', padding: 48 }}>Loading templates…</div>

  return (
    <LinkedTemplatesView
      phases={phases} subPhases={subPhases} taskCounts={taskCounts} templates={templates} jobTypes={JOB_TYPES} standardNames={JOB_TYPES.filter(j => j !== 'Other')} missingTable={missingTable}
      onCreate={async t => {
        const { template } = await createQuoteTemplate(createClient(), userId, t)
        if (template) setTemplates(prev => [...prev, template].sort((a, b) => a.name.localeCompare(b.name)))
        return template
      }}
      onSave={async t => {
        // shown at once, so that going to another template and back never shows the old list while it saves
        setTemplates(prev => prev.map(x => x.id === t.id ? t : x).sort((a, b) => a.name.localeCompare(b.name)))
        return saveQuoteTemplate(createClient(), t)
      }}
      onDelete={async id => {
        const err = await deleteQuoteTemplate(createClient(), id)
        if (!err) setTemplates(prev => prev.filter(x => x.id !== id))
        return err
      }}
    />
  )
}
