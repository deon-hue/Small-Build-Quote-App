// The words for a soakaway and rainwater fittings on the quote: a short line (printed on the quote) and a full description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

export interface SoakawayDescriptionInput {
  /** how many soakaways, 0 if none */
  count: number
  /** e.g. "soakaway crates", "a stone-filled soakaway pit", "a concrete ring soakaway" */
  kindWords: string
  kind: 'crates' | 'stone' | 'rings'
  roofAreaM2: number
  pavedAreaM2: number
  storageM3: number
  channelLightLm: number
  channelHeavyLm: number
  gullies: number
  downpipeConnections: number
  waterButts: number
  /** cost lines unticked in the breakdown: true = what that line prices is not claimed */
  off?: {
    digger?: boolean
    /** the crates, the stone or the rings the soakaway is built from */
    body?: boolean
    coverSlab?: boolean
    /** the stone round concrete rings */
    surround?: boolean
    wrap?: boolean
    silt?: boolean
    spoil?: boolean
    channelLight?: boolean
    haunchLight?: boolean
    channelHeavy?: boolean
    haunchHeavy?: boolean
    outlet?: boolean
    gullies?: boolean
    downpipes?: boolean
    butts?: boolean
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const BODY_WORDS: Record<SoakawayDescriptionInput['kind'], string> = { crates: 'crates', stone: 'stone', rings: 'concrete rings' }

export function describeSoakawayShort(i: SoakawayDescriptionInput): string {
  const off = i.off ?? {}
  const parts: string[] = []
  if (i.count > 0 && i.storageM3 > 0) parts.push(`${plural(i.count, 'soakaway', 'soakaways')} holding ${i.storageM3.toFixed(1)}m³${off.body ? ' (materials not included)' : ''}`)
  const channel = i.channelLightLm + i.channelHeavyLm
  const channelUnsupplied = (i.channelLightLm <= 0 || off.channelLight) && (i.channelHeavyLm <= 0 || off.channelHeavy)
  if (channel > 0) parts.push(`${channel}m of channel drain${channelUnsupplied ? ' (supply not included)' : ''}`)
  if (i.gullies > 0) parts.push(`${plural(i.gullies, 'gully', 'gullies')}${off.gullies ? ' (supply not included)' : ''}`)
  if (i.downpipeConnections > 0) parts.push(`${plural(i.downpipeConnections, 'downpipe connection', 'downpipe connections')}${off.downpipes ? ' (fittings not included)' : ''}`)
  if (i.waterButts > 0) parts.push(`${plural(i.waterButts, 'water butt', 'water butts')}${off.butts ? ' (supply not included)' : ''}`)
  return parts.length === 0 ? 'Soakaway and rainwater drainage.' : `Rainwater drainage: ${parts.join(', ')}.`
}

export function describeSoakaway(i: SoakawayDescriptionInput): string {
  const off = i.off ?? {}
  const lines: string[] = []
  const soakaway = i.count > 0 && i.storageM3 > 0
  if (soakaway) {
    const area = [i.roofAreaM2 > 0 ? `${i.roofAreaM2.toFixed(0)}m² of roof` : '', i.pavedAreaM2 > 0 ? `${i.pavedAreaM2.toFixed(0)}m² of paving` : ''].filter(Boolean).join(' and ')
    const wrap = off.wrap ? '' : `, wrapped in geotextile${i.kind === 'rings' && !off.surround ? ' round the stone surround' : ''}`
    lines.push(`${off.digger ? 'Build' : 'Excavate and build'} ${plural(i.count, 'soakaway', 'soakaways')} from ${i.kindWords}, holding ${i.storageM3.toFixed(1)}m³ in all${area ? ` for ${area}` : ''}${wrap}${off.silt ? '' : ', with a silt chamber at each inlet'}, ${off.spoil ? 'backfilled' : 'backfilled and the surplus soil taken away'}${off.body ? ` (supply of the ${BODY_WORDS[i.kind]} not included)` : ''}.`)
  }
  const channelLine = (lm: number, duty: string, noChannel?: boolean, noHaunch?: boolean) =>
    `Lay ${lm}m of ${duty} channel drain${noHaunch ? '' : ' on a concrete bed and haunching'}${off.outlet ? '' : `${noHaunch ? ',' : ','} with end caps and outlets`}${noChannel ? ' (supply of the channel not included)' : ''}.`
  if (i.channelLightLm > 0) lines.push(channelLine(i.channelLightLm, 'light-duty', off.channelLight, off.haunchLight))
  if (i.channelHeavyLm > 0) lines.push(channelLine(i.channelHeavyLm, 'heavy-duty', off.channelHeavy, off.haunchHeavy))
  if (i.gullies > 0) lines.push(`Fit ${plural(i.gullies, 'yard or rainwater gully', 'yard or rainwater gullies')}${off.gullies ? ` (supply of the ${i.gullies === 1 ? 'gully and its grating' : 'gullies and their gratings'} not included)` : ' with gratings'}.`)
  if (i.downpipeConnections > 0) lines.push(`Connect ${plural(i.downpipeConnections, 'downpipe', 'downpipes')} to the drain${off.downpipes ? ' (connection fittings not included)' : ''}.`)
  if (i.waterButts > 0) lines.push(off.butts ? `Fit ${plural(i.waterButts, 'water butt', 'water butts')} (supply of the ${i.waterButts === 1 ? 'butt and its diverter kit' : 'butts and diverter kits'} not included).` : `Supply and fit ${plural(i.waterButts, 'water butt', 'water butts')} with diverter kits.`)
  const missing = ([
    [off.digger, 'digging the soakaway (the mini excavator and operator)'],
    [off.body, `the supply of the ${i.kind === 'crates' ? 'soakaway crates' : BODY_WORDS[i.kind]}`],
    [off.coverSlab, 'the cover slab'],
    [off.surround, 'the stone surround to the rings'],
    [off.wrap, 'the geotextile wrap'],
    [off.silt, 'silt chambers at the inlets'],
    [off.spoil, 'taking surplus soil away'],
    [off.channelLight, 'the supply of the light-duty channel drain'],
    [off.haunchLight, 'the concrete bed and haunching to the light-duty channel'],
    [off.channelHeavy, 'the supply of the heavy-duty channel drain'],
    [off.haunchHeavy, 'the concrete bed and haunching to the heavy-duty channel'],
    [off.outlet, 'channel end caps and outlets'],
    [off.gullies, 'the supply of the gullies and their gratings'],
    [off.downpipes, 'the downpipe connection fittings'],
    [off.butts, 'the supply of the water butts and diverter kits'],
  ] as [boolean | undefined, string][]).filter(([on]) => on).map(([, words]) => `${words}, `).join('')
  lines.push(`Not included: ${missing}the drain pipes between the downpipes and the soakaway (priced as drainage runs), the infiltration test and the designer\'s calculations, or the roof gutters and downpipes.`)
  return lines.join('\n')
}
