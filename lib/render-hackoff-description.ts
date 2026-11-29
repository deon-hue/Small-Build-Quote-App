// The words for hacking off existing render on the quote: a short line (printed on the quote) and a full wall-by-wall description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine: the screen passes in each wall already worded (its `parts`).

export interface RenderHackoffDescriptionWall {
  name: string
  /** plain phrases from the engine: "hack off the sand and cement render, 24.6m²", "the bare masonry brushed down and washed" */
  parts: string[]
  /** cost lines of this wall unticked in the breakdown */
  off?: { protect?: boolean; wash?: boolean; repoint?: boolean; scaffold?: boolean }
  /** is the labour for this wall's work still priced? Unticked materials are then "supply not included, we do it" */
  fits?: { protect?: boolean; wash?: boolean; repoint?: boolean }
}

export interface RenderHackoffDescriptionInput {
  walls: RenderHackoffDescriptionWall[]
  /** the scaffold is priced in with this */
  scaffold: boolean
  /** total area hacked off, m² */
  totalAreaM2: number
  skips: number
  grabLoads: number
  /** samples of old coatings sent for an asbestos test */
  asbestosTests: number
  /** whole-job cost lines unticked in the breakdown (leave their skips, loads and samples out of the figures above) */
  off?: { rubble?: boolean; asbestos?: boolean }
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function describeRenderHackoffShort(i: RenderHackoffDescriptionInput): string {
  const walls = i.walls.filter(w => w.parts.length > 0)
  if (walls.length === 0) return 'Hack off existing external render.'
  return `Hack off the existing render: ${list(walls.map(w => w.name))}, ${Math.round(i.totalAreaM2 * 10) / 10}m².`
}

export function describeRenderHackoff(i: RenderHackoffDescriptionInput): string {
  const walls = i.walls.filter(w => w.parts.length > 0)
  if (walls.length === 0) return 'Hack off existing external render.'
  const off = i.off ?? {}
  const lines: string[] = [off.rubble ? 'Hack off the existing render from the outside walls below.' : 'Hack off the existing render from the outside walls below and take the rubble away from site.']
  // a phrase whose materials line is unticked is cut back to what is still priced
  /** an unticked material that is still used: its labour is priced */
  const unsupplied = (w: RenderHackoffDescriptionWall, k: 'protect' | 'wash' | 'repoint') => !!w.off?.[k] && !!w.fits?.[k]
  const dropped = (w: RenderHackoffDescriptionWall, k: 'protect' | 'wash' | 'repoint') => !!w.off?.[k] && !w.fits?.[k]
  for (const w of walls) lines.push(`${w.name}: ${list(w.parts.flatMap(p => {
    if (p === 'the bare masonry brushed down and washed') return [dropped(w, 'wash') ? 'the bare masonry brushed down' : unsupplied(w, 'wash') ? `${p} (supply of the fungicide wash not included)` : p]
    if (p.endsWith('of the brickwork repointed')) return dropped(w, 'repoint') ? [] : [unsupplied(w, 'repoint') ? `${p} (mortar and materials not included)` : p]
    return [p]
  }))}.`)
  // "dust sheeting to Front wall", or without the names when it is every wall
  const to = (some: RenderHackoffDescriptionWall[]) => (some.length === walls.length ? '' : ` to ${list(some.map(w => w.name))}`)
  if (!walls.every(w => dropped(w, 'protect'))) {
    const own = walls.filter(w => unsupplied(w, 'protect'))
    lines.push(`Windows, doors and the ground are masked up and sheeted to keep the dust and stones off them while we work${own.length ? ` (supply of the sheeting and masking${to(own)} not included)` : ''}.`)
  }
  if (i.asbestosTests > 0) lines.push(`${plural(i.asbestosTests, 'sample', 'samples')} of the old coating ${i.asbestosTests === 1 ? 'is' : 'are'} tested for asbestos before it is hacked off.`)
  const away = [i.skips > 0 ? plural(i.skips, 'skip', 'skips') : '', i.grabLoads > 0 ? plural(i.grabLoads, 'grab lorry load', 'grab lorry loads') : ''].filter(Boolean).join(' and ')
  if (away) lines.push(`The rubble is cleared to ${away} and taken away by a licensed carrier.`)
  const noScaffold = walls.filter(w => w.off?.scaffold)
  if (i.scaffold && noScaffold.length < walls.length) lines.push(`Scaffold is included for the work${noScaffold.length > 0 ? `, except to ${list(noScaffold.map(w => w.name))}` : ''}.`)
  const missing: string[] = []
  const each = (k: 'protect' | 'wash' | 'repoint', own: (where: string) => string, none: (where: string) => string) => {
    const supply = walls.filter(w => unsupplied(w, k)), gone = walls.filter(w => dropped(w, k))
    if (supply.length) missing.push(own(to(supply)))
    if (gone.length) missing.push(none(to(gone)))
  }
  each('protect', w => `the supply of dust sheeting and masking${w} (we put it up)`, w => `dust sheeting and masking${w}`)
  each('wash', w => `the supply of the fungicide wash${w} (we apply it)`, w => `a fungicide wash${w}`)
  each('repoint', w => `the supply of mortar and materials for the repointing${w} (we do the repointing)`, w => `repointing${w}`)
  if (i.scaffold && noScaffold.length) missing.push(`scaffold${to(noScaffold)}`)
  if (off.rubble) missing.push('skips or a grab lorry and taking the rubble away')
  if (off.asbestos) missing.push('testing the old coating for asbestos')
  lines.push(`Not included: ${missing.map(m => `${m}, `).join('')}${i.scaffold ? '' : 'scaffold (priced separately), '}new render or painting, repairs to the brickwork or damp-proof course behind (unless stated), taking off any insulation boards, or any asbestos removal.`)
  return lines.join('\n')
}
