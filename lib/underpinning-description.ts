// The words for underpinning on the quote: a short line (printed on the quote) and a full part-by-part description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

export interface UnderpinningDescriptionInput {
  lengthM: number
  pinCount: number
  pinLengthMm: number
  pinWidthMm: number
  depthMm: number
  dryPackMm: number
  /** e.g. "C25" */
  concreteMix: string
  rebar: boolean
  support: boolean
  /** the cost lines unticked in the breakdown: the words claim none of them (left out: everything is in the price) */
  off?: UnderpinningOff
}

export interface UnderpinningOff {
  skips?: boolean
  concrete?: boolean
  dryPack?: boolean
  formwork?: boolean
  rebar?: boolean
  props?: boolean
}

const listWords = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

export function describeUnderpinningShort(i: UnderpinningDescriptionInput): string {
  const off = i.off ?? {}
  return `Underpinning, ${i.lengthM.toFixed(1)}m of wall in ${i.pinCount} pin${i.pinCount === 1 ? '' : 's'}: ${(i.depthMm / 1000).toFixed(1)}m deeper${off.concrete ? '' : `, ${i.concreteMix} mass concrete`}${i.rebar && !off.rebar ? ', reinforced' : ''}.${off.concrete ? ' Excluding the concrete.' : ''}`
}

export function describeUnderpinning(i: UnderpinningDescriptionInput): string {
  const off = i.off ?? {}
  const lines: string[] = []
  lines.push(`Underpin ${i.lengthM.toFixed(1)}m of existing wall in ${i.pinCount} section${i.pinCount === 1 ? '' : 's'} (pins) about ${(i.pinLengthMm / 1000).toFixed(1)}m long, worked in a set sequence so that no two neighbouring sections are open at once.`)
  if (i.support && !off.props) lines.push('Support the wall above with needles and props while each pin is dug.')
  lines.push(`Hand-dig each pin ${i.pinWidthMm}mm wide to ${(i.depthMm / 1000).toFixed(1)}m below the underside of the existing footing${off.skips ? '' : ', and cart the soil away from site'}.`)
  const steps = [
    off.formwork ? '' : 'shutter the open face of each pin',
    i.rebar && !off.rebar ? 'fix the reinforcement' : '',
    off.concrete ? '' : `fill with ${i.concreteMix} mass concrete to ${i.dryPackMm}mm below the old footing`,
  ].filter(Boolean)
  if (steps.length) { const s = listWords(steps); lines.push(`${s.charAt(0).toUpperCase() + s.slice(1)}.`) }
  lines.push(off.dryPack ? 'Leave each pin to go off, then move to the next.' : `Pack the ${i.dryPackMm}mm gap tight with dry sand and cement mortar, leave the pin to go off, then move to the next.`)
  const left = [
    off.props ? 'propping and needling the wall above' : '',
    off.skips ? 'skips and carting the soil away' : '',
    off.formwork ? 'the shuttering' : '',
    off.rebar ? 'the reinforcement' : '',
    off.concrete ? 'the concrete' : '',
    off.dryPack ? 'dry-packing the gap under the old footing' : '',
  ].filter(Boolean)
  lines.push(`Not included: ${left.map(x => `${x}, `).join('')}the engineer\'s design and sequence, building control and party wall costs, or making good the floors, walls and finishes disturbed by the work.`)
  return lines.join('\n')
}
