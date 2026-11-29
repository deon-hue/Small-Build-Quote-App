// The words for external rendering on the quote: a short line (printed on the quote) and a full wall-by-wall description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine: the screen passes in each wall already worded (its `parts`).
// A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is listed under "Not included" (`cut`). With the labour still priced, an unticked material is only its SUPPLY:
// the work is still said, and the supply is listed as not included (`cut.supply`).

export interface RenderDescriptionWall {
  /** the wall's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  name: string
  /** plain phrases from the engine: "monocouche render on a scratch coat, 20.3m²", "18m of beads" */
  parts: string[]
  /** this wall's area rendered, m² (used when another wall's render is unticked) */
  areaM2?: number
}

/** the calculator's cost lines (ids: 'key|wallId') and the ones unticked in its breakdown */
export interface RenderCut {
  ids: readonly string[]; off: ReadonlySet<string>
  /** the unticked material lines whose work is still priced: we still do it, only the supply is left out */
  supply?: ReadonlySet<string>
}

export interface RenderDescriptionInput {
  walls: RenderDescriptionWall[]
  /** the scaffold is priced in with this */
  scaffold: boolean
  /** total area rendered, m² */
  totalAreaM2: number
  /** absent = nothing is unticked */
  cut?: RenderCut
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

/** the coats of render themselves: with all of a wall's unticked, that wall is not rendered */
const COATS = ['scratch', 'float', 'mono', 'basecoat', 'silicone']

const NOT_INCLUDED: [string, string][] = [
  ['protect', 'masking and protection'], ['clean', 'cleaning and keying the existing render'], ['bond', 'the bonding coat'], ['scratch', 'the scratch coat'], ['float', 'the float coat'],
  ['paint', 'masonry paint'], ['mono', 'the monocouche render'], ['basecoat', 'the base coat'], ['mesh', 'the reinforcing mesh'], ['primer', 'the key coat or primer'],
  ['silicone', 'the silicone finish coat'], ['bead', 'beads'], ['joint', 'movement joints'], ['scaffold', 'scaffold'],
]
/** a material someone else supplies: what it is called, and what we still do with it */
const SUPPLY: Record<string, [thing: string | null, we: string]> = {
  protect: ['the masking and sheeting', 'we put it up'], clean: ['the cleaning materials for the existing render', 'we clean and key it'], bond: [null, 'we apply it'], scratch: [null, 'we apply it'],
  float: [null, 'we apply it'], paint: [null, 'we apply it'], mono: [null, 'we apply it'], basecoat: [null, 'we apply it'], mesh: [null, 'we fix it'], primer: [null, 'we apply it'],
  silicone: [null, 'we apply it'], bead: [null, 'we fix them'], joint: [null, 'we fix them'],
}
/** the materials worth naming on the short line */
const MAIN = ['scratch', 'float', 'mono', 'basecoat', 'mesh', 'silicone', 'paint']

/** The words of one part of a wall's work with what is unticked taken out ([] = nothing of it is priced) */
function keepPart(p: string, gone: (key: string) => boolean): string[] {
  const area = p.slice(p.lastIndexOf(', ') + 2)
  const unless = (key: string) => (gone(key) ? [] : [p])
  if (p === 'the existing render cleaned and keyed') return unless('clean')
  if (p === 'a bonding coat to the painted masonry') return unless('bond')
  if (p.endsWith('of masonry paint')) return unless('paint')
  if (p.endsWith('of beads')) return unless('bead')
  if (p.endsWith('of movement joints')) return unless('joint')
  if (p.startsWith('sand and cement render')) {
    const scratch = gone('scratch'), float = gone('float')
    if (scratch && float) return []
    if (scratch) return [`sand and cement render, float coat, ${area}`]
    if (float) return [`sand and cement render, scratch coat, ${area}`]
    return [p]
  }
  if (p.startsWith('monocouche render')) {
    const scratch = gone('scratch'), mono = gone('mono')
    if (scratch && mono) return []
    if (mono) return [`a sand and cement scratch coat, ${area}`]
    if (scratch) return [`monocouche render, ${area}`]
    return [p]
  }
  if (p.startsWith('thin-coat silicone render')) {
    const base = gone('basecoat'), mesh = gone('mesh'), finish = gone('silicone')
    if (finish) {
      if (base) return mesh ? [] : [`glass-fibre mesh, ${area}`]
      return [`${mesh ? 'a base coat' : 'a mesh-reinforced base coat'}, ${area}`]
    }
    if (base) return [`thin-coat silicone render, ${area}`]
    if (mesh) return [`thin-coat silicone render on a base coat, ${area}`]
    return [p]
  }
  return [p]
}

function priced(i: RenderDescriptionInput) {
  const c = i.cut
  const supplied = new Set(c ? c.ids.filter(id => c.off.has(id) && c.supply?.has(id)) : [])
  // what is not in the price at all (an unticked material we still use is not "gone")
  const out = new Set(c ? [...c.off].filter(id => !supplied.has(id)) : [])
  const anyGone = !!c && c.ids.some(id => out.has(id))
  const walls = i.walls.filter(w => w.parts.length > 0)
  const linesOf = (...keys: string[]) => (c ? c.ids.filter(id => keys.includes(id.split('|')[0])) : [])
  const allOff = (ids: string[]) => ids.length > 0 && ids.every(id => out.has(id))
  const gone = (w: RenderDescriptionWall) => (key: string) => !!c && !!w.id && c.ids.includes(`${key}|${w.id}`) && out.has(`${key}|${w.id}`)
  const kept = anyGone ? walls.map(w => ({ ...w, parts: w.parts.flatMap(p => keepPart(p, gone(w))) })).filter(w => w.parts.length > 0) : walls
  const rendered = anyGone ? kept.filter(w => !allOff(COATS.map(k => `${k}|${w.id}`).filter(id => c!.ids.includes(id)))) : kept
  const areaM2 = rendered.length === walls.length ? i.totalAreaM2 : rendered.reduce((s, w) => s + (w.areaM2 ?? 0), 0)
  const notIncluded: string[] = [], supplyOnly: string[] = [], mainSupply: string[] = []
  for (const [key, words] of NOT_INCLUDED) {
    const have = i.walls.filter(w => w.id && c?.ids.includes(`${key}|${w.id}`))
    const off = have.filter(w => gone(w)(key))
    if (off.length) notIncluded.push(off.length === have.length ? words : `${words} (${off.map(w => w.name).join(', ')})`)
    const theirs = have.filter(w => supplied.has(`${key}|${w.id}`))
    const s = SUPPLY[key]
    if (theirs.length && s) {
      supplyOnly.push(`the supply of ${s[0] ?? words}${theirs.length === have.length ? '' : ` to ${list(theirs.map(w => w.name))}`} (${s[1]})`)
      if (MAIN.includes(key)) mainSupply.push(words)
    }
  }
  return {
    walls: kept, rendered, areaM2, notIncluded: [...supplyOnly, ...notIncluded], mainSupply,
    renderOff: allOff(linesOf(...COATS)),
    // beads are claimed only when a wall has some and none of the bead lines is unticked
    beads: kept.some(w => w.parts.some(p => p.endsWith('of beads'))) && !linesOf('bead').some(id => out.has(id)),
    protectOff: allOff(linesOf('protect')),
    scaffold: i.scaffold && !allOff(linesOf('scaffold')),
  }
}

export function describeRenderShort(i: RenderDescriptionInput): string {
  const p = priced(i)
  const supply = p.mainSupply.length ? ` (supply of ${p.mainSupply.length > 3 ? 'the render materials' : list(p.mainSupply)} not included)` : ''
  if (p.rendered.length > 0) return `Render the outside walls: ${list(p.rendered.map(w => w.name))}, ${Math.round(p.areaM2 * 10) / 10}m²${supply}.`
  if (p.walls.length > 0) return `External render work: ${list(p.walls.map(w => w.name))}${supply}.`
  return p.notIncluded.length ? 'External work: see what is not included.' : 'External rendering.'
}

export function describeRender(i: RenderDescriptionInput): string {
  const p = priced(i)
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}${i.scaffold ? '' : 'scaffold (priced separately), '}external wall insulation, repairs to the brickwork or damp-proof course, painting (unless stated), or changes to roof or rainwater details.`
  if (p.walls.length === 0) return p.notIncluded.length ? notIncluded : 'External rendering.'
  const lines: string[] = [`${p.renderOff ? 'Work to' : 'Render'} the outside walls below${p.beads ? ', with beads fixed to the corners, reveals and base' : ''}.`]
  for (const w of p.walls) lines.push(`${w.name}: ${list(w.parts)}.`)
  if (!p.protectOff) lines.push('Windows, doors and the ground are masked up and protected while we work.')
  if (p.scaffold) lines.push('Scaffold is included for the rendering.')
  if (!p.renderOff) lines.push('The colour and texture are agreed from a sample before we start. Render must be kept dry while it sets: allow for the weather in the programme.')
  lines.push(notIncluded)
  return lines.join('\n')
}
