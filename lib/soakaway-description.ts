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
  /** is the labour still priced (building the soakaway; fitting the channels, gullies, connections and butts)? Unticked materials are then "supply not included, we fit them". Not given = priced */
  fits?: { build?: boolean; fit?: boolean }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const BODY_WORDS: Record<SoakawayDescriptionInput['kind'], string> = { crates: 'crates', stone: 'stone', rings: 'concrete rings' }

export function describeSoakawayShort(i: SoakawayDescriptionInput): string {
  const off = i.off ?? {}
  const build = i.fits?.build !== false, fit = i.fits?.fit !== false
  const supplyNote = (said: string, priced: boolean) => (priced ? said : ' (not included)')
  const parts: string[] = []
  if (i.count > 0 && i.storageM3 > 0) parts.push(`${plural(i.count, 'soakaway', 'soakaways')} holding ${i.storageM3.toFixed(1)}m³${off.body ? supplyNote(' (materials not included)', build) : ''}`)
  const channel = i.channelLightLm + i.channelHeavyLm
  const channelUnsupplied = (i.channelLightLm <= 0 || off.channelLight) && (i.channelHeavyLm <= 0 || off.channelHeavy)
  if (channel > 0) parts.push(`${channel}m of channel drain${channelUnsupplied ? supplyNote(' (supply not included)', fit) : ''}`)
  if (i.gullies > 0) parts.push(`${plural(i.gullies, 'gully', 'gullies')}${off.gullies ? supplyNote(' (supply not included)', fit) : ''}`)
  if (i.downpipeConnections > 0) parts.push(`${plural(i.downpipeConnections, 'downpipe connection', 'downpipe connections')}${off.downpipes ? supplyNote(' (fittings not included)', fit) : ''}`)
  if (i.waterButts > 0) parts.push(`${plural(i.waterButts, 'water butt', 'water butts')}${off.butts ? supplyNote(' (supply not included)', fit) : ''}`)
  return parts.length === 0 ? 'Soakaway and rainwater drainage.' : `Rainwater drainage: ${parts.join(', ')}.`
}

export function describeSoakaway(i: SoakawayDescriptionInput): string {
  const off = i.off ?? {}
  const lines: string[] = []
  const build = i.fits?.build !== false, fit = i.fits?.fit !== false
  const list = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] ?? '')
  const supplyNot = (a: string[]) => (a.length ? ` (supply of the ${list(a)} not included)` : '')
  const soakaway = i.count > 0 && i.storageM3 > 0
  if (soakaway) {
    const area = [i.roofAreaM2 > 0 ? `${i.roofAreaM2.toFixed(0)}m² of roof` : '', i.pavedAreaM2 > 0 ? `${i.pavedAreaM2.toFixed(0)}m² of paving` : ''].filter(Boolean).join(' and ')
    // crates and stone are wrapped in geotextile; concrete rings have a stone surround instead (no geotextile is priced for them)
    const rings = i.kind === 'rings'
    const wrap = !rings && (!off.wrap || build) ? ', wrapped in geotextile' : ''
    const surround = rings && (!off.surround || build) ? ', with a stone surround' : ''
    const silt = !off.silt || build ? ', with a silt chamber at each inlet' : ''
    /** the soakaway itself is neither supplied nor built */
    const none = !!off.body && !build
    const not = build ? [off.body ? BODY_WORDS[i.kind] : '', rings && off.surround ? 'surround stone' : '', !rings && off.wrap ? 'geotextile' : '', off.silt ? 'silt chambers' : ''].filter(Boolean) : []
    const verb = none ? (off.digger ? 'Allow for' : 'Excavate for') : off.digger ? 'Build' : 'Excavate and build'
    lines.push(`${verb} ${plural(i.count, 'soakaway', 'soakaways')} from ${i.kindWords}, holding ${i.storageM3.toFixed(1)}m³ in all${area ? ` for ${area}` : ''}${wrap}${surround}${silt}, ${off.spoil ? 'backfilled' : 'backfilled and the surplus soil taken away'}${none ? ` (the ${BODY_WORDS[i.kind]} and building the soakaway are not included)` : supplyNot(not)}.`)
  }
  const channelLine = (lm: number, duty: string, noChannel?: boolean, noHaunch?: boolean) => {
    // nothing priced lays it: only the bed or the outlets that are still priced can be said
    if (noChannel && !fit) return
    const not = fit ? [noChannel ? 'channel' : '', noHaunch ? 'concrete' : '', off.outlet ? 'end caps and outlets' : ''].filter(Boolean) : []
    lines.push(`Lay ${lm}m of ${duty} channel drain${noHaunch && !fit ? '' : ' on a concrete bed and haunching'}${off.outlet && !fit ? '' : ', with end caps and outlets'}${supplyNot(not)}.`)
  }
  if (i.channelLightLm > 0) channelLine(i.channelLightLm, 'light-duty', off.channelLight, off.haunchLight)
  if (i.channelHeavyLm > 0) channelLine(i.channelHeavyLm, 'heavy-duty', off.channelHeavy, off.haunchHeavy)
  if (i.gullies > 0 && (!off.gullies || fit)) lines.push(`Fit ${plural(i.gullies, 'yard or rainwater gully', 'yard or rainwater gullies')}${off.gullies ? ` (supply of the ${i.gullies === 1 ? 'gully and its grating' : 'gullies and their gratings'} not included)` : ' with gratings'}.`)
  if (i.downpipeConnections > 0 && (!off.downpipes || fit)) lines.push(`Connect ${plural(i.downpipeConnections, 'downpipe', 'downpipes')} to the drain${off.downpipes ? ' (supply of the connection fittings not included)' : ''}.`)
  if (i.waterButts > 0 && (!off.butts || fit)) lines.push(off.butts ? `Fit ${plural(i.waterButts, 'water butt', 'water butts')} (supply of the ${i.waterButts === 1 ? 'butt and its diverter kit' : 'butts and diverter kits'} not included).` : `Supply and fit ${plural(i.waterButts, 'water butt', 'water butts')} with diverter kits.`)
  /** an unticked material: its supply only where the labour is priced, otherwise the thing itself */
  const part = (priced: boolean, thing: string, how: string, plain: string) => (priced ? `the supply of ${thing} (we ${how})` : plain)
  const body = i.kind === 'crates' ? 'soakaway crates' : BODY_WORDS[i.kind]
  const missing = ([
    [off.digger, 'digging the soakaway (the mini excavator and operator)'],
    [off.body, part(build, `the ${body}`, i.kind === 'stone' ? 'place it' : 'fit them', `the ${body}`)],
    [off.coverSlab, part(build, 'the cover slab', 'fit it', 'the cover slab')],
    [off.surround, part(build, 'the stone surround to the rings', 'place it', 'the stone surround to the rings')],
    [off.wrap, part(build, 'the geotextile wrap', 'fit it', 'the geotextile wrap')],
    [off.silt, part(build, 'the silt chambers', 'fit them', 'silt chambers at the inlets')],
    [off.spoil, 'taking surplus soil away'],
    [off.channelLight, part(fit, 'the light-duty channel drain', 'lay it', 'the light-duty channel drain')],
    [off.haunchLight, part(fit, 'concrete for the bed and haunching to the light-duty channel', 'place it', 'the concrete bed and haunching to the light-duty channel')],
    [off.channelHeavy, part(fit, 'the heavy-duty channel drain', 'lay it', 'the heavy-duty channel drain')],
    [off.haunchHeavy, part(fit, 'concrete for the bed and haunching to the heavy-duty channel', 'place it', 'the concrete bed and haunching to the heavy-duty channel')],
    [off.outlet, part(fit, 'channel end caps and outlets', 'fit them', 'channel end caps and outlets')],
    [off.gullies, part(fit, 'the gullies and their gratings', 'fit them', 'the gullies and their gratings')],
    [off.downpipes, part(fit, 'the downpipe connection fittings', 'make the connections', 'connecting the downpipes')],
    [off.butts, part(fit, 'the water butts and diverter kits', 'fit them', 'the water butts and diverter kits')],
  ] as [boolean | undefined, string][]).filter(([on]) => on).map(([, words]) => `${words}, `).join('')
  lines.push(`Not included: ${missing}the drain pipes between the downpipes and the soakaway (priced as drainage runs), the infiltration test and the designer\'s calculations, or the roof gutters and downpipes.`)
  return lines.join('\n')
}
