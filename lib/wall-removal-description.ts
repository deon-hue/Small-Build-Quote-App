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
  /** is the labour for each part still priced? Unticked materials are then "supply not included, we fit them". Not given = priced */
  fits?: { beam?: boolean; padstones?: boolean; encase?: boolean; dust?: boolean; plaster?: boolean; floor?: boolean }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** the making good that is claimed: chosen, and either its materials or its labour priced */
const makingGood = (i: WallRemovalDescriptionInput) => ({
  plaster: i.makeGoodPlaster && (!i.off?.plaster || i.fits?.plaster !== false),
  floor: i.makeGoodFloor && (!i.off?.floor || i.fits?.floor !== false),
})

export function describeWallRemovalShort(i: WallRemovalDescriptionInput): string {
  const off = i.off ?? {}
  const good = makingGood(i)
  const done = [off.skip ? '' : 'rubble cleared', good.plaster || good.floor ? 'made good' : ''].filter(Boolean).join(' and ')
  const beam = !i.structural ? '' : !off.beam ? ' and fit a steel beam' : i.fits?.beam !== false ? ' and fit a steel beam (supply of the beam not included)' : ' (steel beam not included)'
  return `${i.structural ? 'Knock through' : 'Remove'} ${i.lengthM.toFixed(1)}m of ${i.wallWords}${beam}${done ? `, ${done}` : ''}.`
}

export function describeWallRemoval(i: WallRemovalDescriptionInput): string {
  const off = i.off ?? {}
  const engineer = i.engineer && !off.engineer
  const fit = { beam: i.fits?.beam !== false, padstones: i.fits?.padstones !== false, encase: i.fits?.encase !== false, dust: i.fits?.dust !== false, plaster: i.fits?.plaster !== false, floor: i.fits?.floor !== false }
  const good = makingGood(i)
  const lines: string[] = []
  if (i.dustProtection && (!off.dust || fit.dust)) lines.push(`Protect the floors and doorways with dust sheets and seal off the work area${off.dust ? ' (supply of the sheets not included)' : ''}.`)
  if (i.services > 0 && !off.services) lines.push(`Move or cap off ${plural(i.services, 'service', 'services')} found in the wall (a provisional sum for each).`)
  // props for no weeks are not hired at all
  const noProps = !!off.props || (i.structural && !(i.propWeeks > 0))
  if (i.structural && !noProps) {
    lines.push(`Support the structure above with needles and acrow props for ${plural(i.propWeeks, 'week', 'weeks')}, to the engineer's design${engineer ? '' : ' (not included)'}.`)
  }
  lines.push(`Carefully take out ${i.lengthM.toFixed(1)}m of the ${i.wallWords} (${i.heightM.toFixed(1)}m high, ${i.thicknessMm}mm thick)${off.skip ? '' : ` and clear the rubble to ${plural(i.skips, 'skip', 'skips')}`}.`)
  if (i.structural) {
    const pads = !off.padstones || fit.padstones, box = i.boxInSteel && (!off.encase || fit.encase)
    const rest = `a steel beam (about ${i.beamLabel}, to the engineer's final design)${pads ? ' on padstones' : ''}${box ? ', and box in the steel with fire board and skim' : ''}`
    const not = [off.beam ? 'beam' : '', pads && off.padstones ? 'padstones' : '', box && off.encase ? 'boxing materials' : ''].filter(Boolean)
    const note = not.length ? ` (supply of the ${not.length > 1 ? `${not.slice(0, -1).join(', ')} and ${not[not.length - 1]}` : not[0]} not included)` : ''
    if (!off.beam) lines.push(`Supply and install ${rest}${note}.`)
    else if (fit.beam) lines.push(`Install ${rest}${note}.`)
    else {
      // neither the beam nor fitting it is priced: only what is still priced round it is said
      const round = [pads ? 'set the padstones' : '', box ? 'box in the steel with fire board and skim' : ''].filter(Boolean).join(' and ')
      if (round) lines.push(`${round.replace(/^./, c => c.toUpperCase())} (the steel beam and fitting it are not included).`)
    }
    if (engineer) lines.push('The structural engineer\'s design and calculations are included.')
    if (i.buildingControl && !off.buildingControl) lines.push('Building Control are notified and inspect the work (a provisional sum).')
  }
  if (good.plaster) lines.push(`Make good the plaster to the ends of the opening, the ceiling line and the new reveals, ready for decoration${off.plaster ? ' (supply of the plaster not included)' : ''}.`)
  if (good.floor) lines.push(`Patch the floor where the wall stood${off.floor ? ' (supply of the materials not included)' : ''}.`)
  const part = (priced: boolean, supply: string, plain: string) => (priced ? supply : plain)
  const missing = ([
    [noProps, 'temporary needles and props to hold up the structure above'],
    [off.beam, part(fit.beam, 'the supply of the steel beam (we fit it)', 'the steel beam and fitting it')],
    [off.padstones, part(fit.padstones, 'the supply of the padstones (we set them)', 'padstones under the beam ends')],
    [off.encase, part(fit.encase, 'the supply of the boxing materials for the steel (we box it in)', 'boxing in the steel')],
    [off.engineer, 'the structural engineer\'s design and calculations'],
    [off.buildingControl, 'the Building Control notice and inspection'],
    [off.skip, 'skip hire and taking the rubble away'],
    [off.dust, part(fit.dust, 'the supply of dust sheets and protection (we put them up)', 'dust sheets and protection')],
    [off.services, 'moving or capping off the services in the wall'],
    [off.plaster || !i.makeGoodPlaster, part(i.makeGoodPlaster && fit.plaster, 'the supply of plaster for making good (we make good)', 'making good the plaster')],
    [off.floor || !i.makeGoodFloor, part(i.makeGoodFloor && fit.floor, 'the supply of materials for the floor patch (we patch it)', 'patching the floor')],
  ] as [boolean | undefined, string][]).filter(([on]) => on).map(([, words]) => `${words}, `).join('')
  lines.push(`Not included: ${missing}decoration, new floor finishes${good.floor ? ' beyond the patch' : ''}, moving radiators or services beyond those listed, or any asbestos found.`)
  return lines.join('\n')
}
