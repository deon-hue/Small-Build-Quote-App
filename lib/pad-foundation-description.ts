// The words for pad foundations on the quote: a short line (printed on the quote) and a full part-by-part description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

import type { PlacingMethod } from './concrete-placing'

export interface PadDescriptionGroup { count: number; lengthMm: number; widthMm: number; depthMm: number }

export interface PadDescriptionInput {
  groups: PadDescriptionGroup[]
  blindingMm: number
  /** e.g. "C30" */
  concreteMix: string
  formwork: boolean
  rebar: boolean
  starters: boolean
  /** how the concrete gets to the pads when the lorry cannot reach them (default: it reaches, nothing to say) */
  placing?: PlacingMethod
  /** the cost lines unticked in the breakdown: the words claim none of them (left out: everything is in the price) */
  off?: PadOff
  /** labour is in the price: an unticked material is still fixed, set or poured, and only its supply is left out (plant and carting away stay not included) */
  labour?: boolean
}

export interface PadOff {
  excavator?: boolean
  spoil?: boolean
  blinding?: boolean
  formwork?: boolean
  rebar?: boolean
  starters?: boolean
  concrete?: boolean
  compaction?: boolean
  pump?: boolean
  barrows?: boolean
}

const listWords = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

const sizeOf = (g: PadDescriptionGroup) => `${g.lengthMm} × ${g.widthMm} × ${g.depthMm}mm`

function listSizes(groups: PadDescriptionGroup[]): string {
  const used = groups.filter(g => g.count > 0)
  if (used.length === 1) return `${used[0].count} pad${used[0].count === 1 ? '' : 's'}, each ${sizeOf(used[0])}`
  return used.map(g => `${g.count} at ${sizeOf(g)}`).join(', ')
}

/** What the words may no longer claim: everything unticked, or with labour priced only what is not a material (the materials are still fixed, set or poured). */
const claimOff = (i: PadDescriptionInput): PadOff => {
  const off = i.off ?? {}
  return i.labour ? { excavator: off.excavator, spoil: off.spoil, compaction: off.compaction, pump: off.pump, barrows: off.barrows } : off
}

export function describePadFoundationShort(i: PadDescriptionInput): string {
  const off = i.off ?? {}
  const claim = claimOff(i)
  const blinding = claim.blinding || i.blindingMm <= 0 ? '' : `${i.blindingMm}mm of blinding`
  const made = claim.concrete ? blinding
    : `${i.concreteMix} ${i.rebar && !claim.rebar ? 'reinforced ' : ''}concrete${blinding ? ` on ${blinding}` : ''}`
  const left = [claim.excavator ? 'machine excavation' : '', claim.concrete ? 'the concrete' : ''].filter(Boolean)
  const supply = !i.labour ? [] : [off.concrete ? 'the concrete' : '', off.rebar && i.rebar ? 'the reinforcement' : '', off.blinding && i.blindingMm > 0 ? 'the blinding' : ''].filter(Boolean)
  return `Pad foundations — ${listSizes(i.groups)}${made ? `: ${made}` : ''}.${left.length ? ` Excluding ${listWords(left)}.` : ''}${supply.length ? ` Supply of ${listWords(supply)} not included.` : ''}`
}

export function describePadFoundation(i: PadDescriptionInput): string {
  const off = i.off ?? {}
  const claim = claimOff(i)
  const lines: string[] = []
  if (!claim.excavator) lines.push(`Excavate a pit for each pad (${listSizes(i.groups)}) by machine${claim.spoil ? '' : ', taking the surplus soil away from site'}.`)
  else {
    // the sizes are still said
    lines.push(`Pad foundations: ${listSizes(i.groups)}.`)
    if (!claim.spoil) lines.push('The surplus soil is taken away from site.')
  }
  // (a thickness of 0 means no blinding)
  if (!claim.blinding && i.blindingMm > 0) lines.push(`Lay ${i.blindingMm}mm of blinding concrete in the bottom of each pit.`)
  const formwork = i.formwork && !claim.formwork
  if (formwork) lines.push('Fix formwork to the sides of each pad.')
  if (i.rebar && !claim.rebar) lines.push('Fix the reinforcement to each pad, to the engineer\'s design.')
  if (i.starters && !claim.starters) lines.push('Set holding-down bolts or column starter bars in each pad.')
  if (!claim.concrete) lines.push(`Pour ${i.concreteMix} ready-mixed concrete to each pad and level it.`)
  if (i.placing === 'pump' && !claim.pump) lines.push('The concrete is placed by pump, as the concrete lorry cannot get up to the pads.')
  else if (i.placing === 'barrow' && !claim.barrows) lines.push('The concrete is carried to the pads by wheelbarrow, as the concrete lorry cannot get up to them.')
  if (formwork) lines.push(`Strike the formwork once the concrete has gone off, and backfill${claim.compaction ? '' : ' and compact'} round each pad.`)
  const supply = (what: string, weStill: string) => (i.labour ? `the supply of ${what} (we ${weStill})` : what)
  const left = [
    off.excavator ? 'excavating the pits by machine' : '',
    off.spoil ? 'taking the soil away from site' : '',
    off.blinding ? supply('the blinding concrete', 'lay it') : '',
    off.formwork ? supply('the formwork', 'fix it') : '',
    off.rebar ? supply('the reinforcement', 'fix it') : '',
    off.starters ? supply('the holding-down bolts or starter bars', 'set them') : '',
    off.concrete ? supply('the ready-mixed concrete', 'pour it') : '',
    off.compaction ? 'mechanical compaction of the backfill' : '',
    off.pump ? 'pumping the concrete' : '',
    off.barrows ? 'wheelbarrow hire' : '',
  ].filter(Boolean)
  lines.push(`Not included: ${left.map(x => `${x}, `).join('')}the engineer\'s design, any reinforcement or sizes they require beyond what is shown, ground beams linking the pads, or the columns and steelwork on top of them.`)
  return lines.join('\n')
}
