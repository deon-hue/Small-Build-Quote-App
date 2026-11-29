// The words for a wall removal on the quote: a short line (printed on the quote) and a full part-by-part description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

export interface WallRemovalDescriptionInput {
  /** e.g. "solid brick wall" */
  wallWords: string
  lengthM: number
  heightM: number
  thicknessMm: number
  structural: boolean
  propWeeks: number
  engineer: boolean
  buildingControl: boolean
  boxInSteel: boolean
  makeGoodPlaster: boolean
  makeGoodFloor: boolean
  dustProtection: boolean
  skips: number
  services: number
  /** e.g. "178 × 102 UB 19", when the wall is load-bearing */
  beamLabel: string
  /** cost lines unticked in the breakdown: true = what that line prices is not claimed */
  off?: {
    props?: boolean
    beam?: boolean
    padstones?: boolean
    encase?: boolean
    engineer?: boolean
    buildingControl?: boolean
    skip?: boolean
    dust?: boolean
    services?: boolean
    plaster?: boolean
    floor?: boolean
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function describeWallRemovalShort(i: WallRemovalDescriptionInput): string {
  const off = i.off ?? {}
  // "made good" goes only when every making-good line there is has been unticked
  const noMakeGood = !!(off.plaster || off.floor) && (!i.makeGoodPlaster || !!off.plaster) && (!i.makeGoodFloor || !!off.floor)
  const done = [off.skip ? '' : 'rubble cleared', noMakeGood ? '' : 'made good'].filter(Boolean).join(' and ')
  const beam = i.structural ? ` and fit a steel beam${off.beam ? ' (beam supply not included)' : ''}` : ''
  return `${i.structural ? 'Knock through' : 'Remove'} ${i.lengthM.toFixed(1)}m of ${i.wallWords}${beam}${done ? `, ${done}` : ''}.`
}

export function describeWallRemoval(i: WallRemovalDescriptionInput): string {
  const off = i.off ?? {}
  const engineer = i.engineer && !off.engineer
  const lines: string[] = []
  if (i.dustProtection && !off.dust) lines.push('Protect the floors and doorways with dust sheets and seal off the work area.')
  if (i.services > 0 && !off.services) lines.push(`Move or cap off ${plural(i.services, 'service', 'services')} found in the wall (a provisional sum for each).`)
  if (i.structural && !off.props) {
    lines.push(`Support the structure above with needles and acrow props${i.propWeeks > 0 ? ` for ${plural(i.propWeeks, 'week', 'weeks')}` : ''}, to the engineer's design${engineer ? '' : ' (not included)'}.`)
  }
  lines.push(`Carefully take out ${i.lengthM.toFixed(1)}m of the ${i.wallWords} (${i.heightM.toFixed(1)}m high, ${i.thicknessMm}mm thick)${off.skip ? '' : ` and clear the rubble to ${plural(i.skips, 'skip', 'skips')}`}.`)
  if (i.structural) {
    const rest = `a steel beam (about ${i.beamLabel}, to the engineer's final design)${off.padstones ? '' : ' on padstones'}${i.boxInSteel && !off.encase ? ', and box in the steel with fire board and skim' : ''}`
    lines.push(off.beam ? `Install ${rest} (supply of the beam not included).` : `Supply and install ${rest}.`)
    if (engineer) lines.push('The structural engineer\'s design and calculations are included.')
    if (i.buildingControl && !off.buildingControl) lines.push('Building Control are notified and inspect the work (a provisional sum).')
  }
  if (i.makeGoodPlaster && !off.plaster) lines.push('Make good the plaster to the ends of the opening, the ceiling line and the new reveals, ready for decoration.')
  if (i.makeGoodFloor && !off.floor) lines.push('Patch the floor where the wall stood.')
  const missing = ([
    [off.props, 'temporary needles and props to hold up the structure above'],
    [off.beam, 'the supply of the steel beam'],
    [off.padstones, 'padstones under the beam ends'],
    [off.encase, 'boxing in the steel'],
    [off.engineer, 'the structural engineer\'s design and calculations'],
    [off.buildingControl, 'the Building Control notice and inspection'],
    [off.skip, 'skip hire and taking the rubble away'],
    [off.dust, 'dust sheets and protection'],
    [off.services, 'moving or capping off the services in the wall'],
    [off.plaster, 'making good the plaster'],
    [off.floor, 'patching the floor'],
  ] as [boolean | undefined, string][]).filter(([on]) => on).map(([, words]) => `${words}, `).join('')
  lines.push(`Not included: ${missing}decoration, new floor finishes${off.floor ? '' : ' beyond the patch'}, moving radiators or services beyond those listed, or any asbestos found.`)
  return lines.join('\n')
}
