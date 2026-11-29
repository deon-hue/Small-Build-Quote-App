// The words for a screeded floor on the quote: a short line (printed on the quote) and a full part-by-part description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine.

export interface ScreedFloorDescriptionInput {
  areaM2: number
  /** 'sand-cement' or 'liquid' */
  screedType: 'sand-cement' | 'liquid'
  thicknessMm: number
  insulationMm: number
  dpm: boolean
  edgeStrip: boolean
  mesh: boolean
  /** What is unticked in the cost breakdown, so the words do not promise it. Left out, the words are as they always were. */
  off?: ScreedFloorOff
  /** True when labour is priced: an unticked material is then still laid or fitted by us, and only its supply is left out. */
  labourPriced?: boolean
}

/** Each true means that cost line is unticked. */
export interface ScreedFloorOff { screed?: boolean; insulation?: boolean; dpm?: boolean; edgeStrip?: boolean; mesh?: boolean }

const listOf = (items: (string | false | undefined)[]) => {
  const x = items.filter((s): s is string => !!s)
  return x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}

const kind = (t: ScreedFloorDescriptionInput['screedType']) => (t === 'liquid' ? 'liquid (calcium sulphate) screed' : 'sand:cement screed')

export function describeScreedFloorShort(i: ScreedFloorDescriptionInput): string {
  // with labour priced our materials are still laid: the line claims them and notes whose supply is left out (the screed is the firm's work either way)
  const un = i.off ?? {}
  const off: ScreedFloorOff = i.labourPriced ? { screed: un.screed } : un
  const supply = (items: (string | false | undefined)[]) => { const l = i.labourPriced ? listOf(items) : ''; return l ? `supply of ${l}` : '' }
  const insulation = i.insulationMm > 0 && !off.insulation && `${i.insulationMm}mm insulation`
  const dpm = i.dpm && !off.dpm && 'a membrane'
  if (off.screed) {
    const ours = listOf([insulation, dpm, i.edgeStrip && !off.edgeStrip && 'edge strip', i.mesh && !off.mesh && 'reinforcing mesh'])
    const left = listOf(['screed', supply([i.insulationMm > 0 && un.insulation && 'insulation', i.dpm && un.dpm && 'membrane', i.edgeStrip && un.edgeStrip && 'edge strip', i.mesh && un.mesh && 'reinforcing mesh'])])
    return `Floor preparation, ${i.areaM2.toFixed(1)}m²${ours ? `: ${ours}` : ''} (${left} not included).`
  }
  const under = listOf([insulation, dpm])
  const left = supply([i.insulationMm > 0 && un.insulation && 'insulation', i.dpm && un.dpm && 'membrane'])
  return `${i.thicknessMm}mm ${kind(i.screedType)}, ${i.areaM2.toFixed(1)}m², laid by a specialist screeding firm${under ? ` over ${under}` : ''}${left ? ` (${left} not included)` : ''}.`
}

export function describeScreedFloor(i: ScreedFloorDescriptionInput): string {
  const un = i.off ?? {}
  const off: ScreedFloorOff = i.labourPriced ? { screed: un.screed } : un
  const lines: string[] = []
  lines.push(off.screed ? 'Clear and prepare the floor so it is clean and dry.' : 'Clear and prepare the floor so it is clean, dry and ready for the screed.')
  if (i.dpm && !off.dpm) lines.push('Lay a damp-proof or separating membrane over the whole floor, lapped and taped at the joints.')
  if (i.insulationMm > 0 && !off.insulation) lines.push(`Lay ${i.insulationMm}mm rigid insulation boards over the floor, tightly butted.`)
  if (i.edgeStrip && !off.edgeStrip) lines.push(`Fit 10mm edge insulation strip round the edge of the floor${off.screed ? '' : ', so the screed can move without cracking against the walls'}.`)
  if (i.mesh && !off.mesh) lines.push(off.screed ? `${i.labourPriced && un.mesh ? 'Fit' : 'Supply'} reinforcing mesh for the screed.` : 'Lay reinforcing mesh in the screed.')
  if (!off.screed) lines.push(`A specialist screeding firm supplies and lays ${i.thicknessMm}mm of ${kind(i.screedType)} over ${i.areaM2.toFixed(1)}m², by pump, with all their materials and equipment, levelled and finished ready for the floor covering.`)
  const materials = [un.insulation && 'the insulation boards', un.dpm && 'the membrane', un.edgeStrip && 'the edge insulation strip', un.mesh && 'the reinforcing mesh']
  const ours = listOf(materials)
  const missing = listOf([un.screed && 'the screed itself', ...(i.labourPriced ? [ours && `the supply of ${ours} (we fit it)`] : materials)])
  lines.push(`Not included: the floor covering, any levelling compound needed after the screed has dried, or drying time before a floor covering is laid (a screed needs time to dry out: about a day for each mm up to 40mm and longer for each mm above that).${missing ? ` Also not included: ${missing}.` : ''}`)
  return lines.join('\n')
}
