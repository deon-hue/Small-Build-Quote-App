// Who may use the Roof cutting list from the subcontractor portal, and what a save from there must look like. Pure, so it is tested without a server.
// The builder ticks 'Can use the roof cutting list' on a subcontractor's contact card (portal_settings.roofCutLists); it is OFF unless ticked.

import { cleanForm, type RoofCutForm } from './roof-cut-form'

/** only a real `true` allows it: a missing setting, or anything else, is off */
export function canUseRoofCuts(portalSettings: unknown): boolean {
  return !!portalSettings && typeof portalSettings === 'object' && (portalSettings as Record<string, unknown>).roofCutLists === true
}

export const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

/** a job a subcontractor is offered in the portal: on site (stage 'active') and not archived, the same rule as their job notes */
export function jobOpenToSubs(job: unknown): boolean {
  const j = (job && typeof job === 'object' ? job : {}) as Record<string, unknown>
  return j.stage === 'active' && j.archived !== true
}

export interface CutSave { jobId: string; id?: string; name: string; form: RoofCutForm }
/** what the portal sent to be saved, made safe; a string is the reason it was refused */
export function checkCutSave(body: unknown): CutSave | string {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  if (!isUuid(b.jobId)) return 'Choose the job first.'
  if (b.id !== undefined && b.id !== null && !isUuid(b.id)) return 'That cutting list could not be found.'
  if (!b.form || typeof b.form !== 'object' || Array.isArray(b.form)) return 'There is nothing to save yet.'
  if (JSON.stringify(b.form).length > 20000) return 'That is too much to save.'
  const name = (typeof b.name === 'string' ? b.name : '').trim().slice(0, 120)
  return { jobId: b.jobId, id: isUuid(b.id) ? b.id : undefined, name: name || 'Roof', form: cleanForm(b.form) }
}
