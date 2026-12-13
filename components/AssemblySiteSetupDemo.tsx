'use client'

/**
 * Assembly Calculator — Site setup for one job (Site Setup → Site Setup (by job)): hoarding and security, welfare, temporary services, protection, access and parking, and the first clear-up.
 * Everything starts off; the weeks of the job drive the weekly hire. Skips are Waste & Skips, scaffold is its own calculator.
 * The engine is lib/site-setup-units.ts, the words lib/site-words.ts; the body shared with the other calculators is components/TilingCalcFrame.tsx.
 */

import React, { useMemo } from 'react'
import { useCalcState } from '@/components/calc-state'
import type { CostedLine } from '@/lib/assembly-calc'
import { calculateSiteSetup, NO_SITE_CHOICES, SITE_SECTIONS, type SiteChoices, type SiteResult, type SiteSection } from '@/lib/site-setup-units'
import { saidWords } from '@/lib/site-words'
import type { LabourSuggestion } from '@/lib/flat-roof-labour'
import type { BOLabourTrade } from '@/lib/back-office-types'
import { PropRow, CollapsibleSection } from '@/components/assembly-ui'
import TilingCalcFrame, { TilingNumInput, TilingCheck } from '@/components/TilingCalcFrame'

interface Props {
  onClose?: () => void
  onSave?: (result: { name: string; qty: number; location: string; description: string; detail?: string; lines: CostedLine[] }) => void
  labourTrades?: BOLabourTrade[]
}

type Field = { key: keyof SiteChoices; label: string; tick?: boolean; step?: number }
const FIELDS: Record<SiteSection, Field[]> = {
  hoarding: [
    { key: 'herasM', label: 'Mesh fencing, hired (m)' }, { key: 'hoardingM', label: 'Timber hoarding (m)' }, { key: 'herasGates', label: 'Fence gates' }, { key: 'hoardingGates', label: 'Hoarding gates' },
    { key: 'signs', label: 'Signs' }, { key: 'alarm', label: 'Alarm or camera hire', tick: true },
  ],
  welfare: [
    { key: 'toilet', label: 'Site toilet, serviced', tick: true }, { key: 'cabin', label: 'Welfare cabin', tick: true }, { key: 'container', label: 'Storage container', tick: true },
    { key: 'clientFacilities', label: "Using the client's toilet and water (no charge)", tick: true },
  ],
  services: [
    { key: 'power', label: 'Temporary power supply', tick: true }, { key: 'powerBoard', label: '110V transformers or boards, hired (nr)' }, { key: 'lighting', label: 'Temporary lighting', tick: true },
    { key: 'water', label: 'Temporary water point', tick: true }, { key: 'connectionFees', label: 'Utility connection fees (£)', step: 50 },
  ],
  protection: [
    { key: 'floorM2', label: 'Floor protection (m²)' }, { key: 'dustScreens', label: 'Dust screens' }, { key: 'tempDoors', label: 'Temporary doors' }, { key: 'sheetingM2', label: 'Weather sheeting (m²)' },
  ],
  access: [
    { key: 'trackMats', label: 'Track mats, hired (nr)' }, { key: 'accessRoadM2', label: 'Temporary access road (m²)' }, { key: 'suspensionDays', label: 'Parking bay suspension (days)' }, { key: 'permits', label: 'Parking permits (nr)' },
  ],
  clearance: [{ key: 'clearanceDays', label: 'Labourer days clearing before work starts', step: 0.5 }],
}
const WEEKLY = ['heras', 'alarm', 'toilet', 'cabin', 'container', 'board', 'mats', 'permit']

export default function AssemblySiteSetupDemo({ onClose, onSave, labourTrades = [] }: Props) {
  const ID = 'AssemblySiteSetupDemo'
  const [weeks, setWeeks] = useCalcState(ID, 'weeks', 8)
  const [choices, setChoices] = useCalcState<SiteChoices>(ID, 'choices', NO_SITE_CHOICES)
  const set = (key: keyof SiteChoices, v: number) => setChoices(p => ({ ...p, [key]: v }))

  const result = useMemo((): { ok: true; r: SiteResult } | { ok: false; error: string } => {
    try { return { ok: true, r: calculateSiteSetup({ weeks, choices, rates: {} }) } }
    catch (e: any) { return { ok: false, error: e.message as string } }
  }, [weeks, choices])
  const r = result.ok ? result.r : null
  const anything = !!r && (r.lines.length + r.labour.length + r.extras.length > 0)

  const words = (off: ReadonlySet<string>, labourPriced: boolean) => {
    const lines = r?.lines ?? []
    const weekly = lines.some(l => WEEKLY.includes(l.id.split('|')[0]) && !off.has(l.id))
    return saidWords({ what: 'Site setup', lines, extras: r?.extras ?? [], labourExtras: r?.labourExtras ?? [], off, labourPriced, tail: weekly ? `Weekly hire is allowed for ${Math.ceil(weeks)} weeks; longer may be charged extra.` : '' })
  }
  const none = new Set<string>()

  return (
    <TilingCalcFrame
      id={ID} defaultName="Site setup" subject="site setup" lines={r?.lines ?? []} labourTasks={r?.labour ?? []} suggestLabour={t => t as LabourSuggestion[]}
      error={result.ok ? null : result.error} warnings={r?.warnings ?? []}
      descShort={anything ? words(none, true).short : ''} descFull={anything ? words(none, true).full : ''}
      describe={anything ? (off, { labourPriced }) => words(off, labourPriced) : undefined}
      hasResult={anything} onClose={onClose} onSave={onSave} labourTrades={labourTrades}
    >
      {({ partCost }) => ({
        main: (
          <>
            <div style={{ maxWidth: 220, marginBottom: 10 }}>
              <PropRow label="Weeks the job runs"><TilingNumInput v={weeks} set={setWeeks} /></PropRow>
            </div>
            <div style={{ fontSize: 11.5, color: '#64748b', marginBottom: 8 }}>Open a heading and fill in only what this job needs. Everything starts off.</div>
            {SITE_SECTIONS.map(s => {
              const chosen = FIELDS[s.id].filter(f => (choices[f.key] ?? 0) > 0).length
              const cost = partCost(s.id, () => true)
              return (
                <div key={s.id} style={{ background: '#fff', border: '1px solid #bae6fd', borderRadius: 8, padding: '0 10px 8px', marginBottom: 8 }}>
                  <CollapsibleSection title={`${s.label}${chosen ? ` · ${chosen} chosen` : ''}${cost > 0 ? ` · £${cost.toFixed(2)}` : ''}`} borderColor="transparent">
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 8, marginTop: 6 }}>
                      {FIELDS[s.id].filter(f => !f.tick).map(f => (
                        <PropRow key={f.key} label={f.label}><TilingNumInput v={choices[f.key] ?? 0} set={n => set(f.key, n)} step={f.step ?? 1} /></PropRow>
                      ))}
                    </div>
                    <div style={{ marginTop: 6 }}>
                      {FIELDS[s.id].filter(f => f.tick).map(f => <TilingCheck key={f.key} label={f.label} on={(choices[f.key] ?? 0) > 0} set={b => set(f.key, b ? 1 : 0)} />)}
                    </div>
                  </CollapsibleSection>
                </div>
              )
            })}
          </>
        ),
        side: (
          <div style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.5 }}>
            Weekly hire follows the number of weeks above. Scaffold has its own calculator, and skips are priced in Waste &amp; Skips, so neither is here.
          </div>
        ),
      })}
    </TilingCalcFrame>
  )
}
