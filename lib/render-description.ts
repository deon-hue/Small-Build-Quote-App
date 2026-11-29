// The words for external rendering on the quote: a short line (printed on the quote) and a full wall-by-wall description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine: the screen passes in each wall already worded (its `parts`).
// A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is listed under "Not included" (`cut`).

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
export interface RenderCut { ids: readonly string[]; off: ReadonlySet<string> }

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
  const walls = i.walls.filter(w => w.parts.length > 0)
  const base = { walls, rendered: walls, areaM2: i.totalAreaM2, notIncluded: [] as string[], renderOff: false, beadsOff: false, protectOff: false, scaffold: i.scaffold }
  const c = i.cut
  if (!c || !c.ids.some(id => c.off.has(id))) return base
  const linesOf = (...keys: string[]) => c.ids.filter(id => keys.includes(id.split('|')[0]))
  const allOff = (ids: string[]) => ids.length > 0 && ids.every(id => c.off.has(id))
  const gone = (w: RenderDescriptionWall) => (key: string) => !!w.id && c.ids.includes(`${key}|${w.id}`) && c.off.has(`${key}|${w.id}`)
  const kept = walls.map(w => ({ ...w, parts: w.parts.flatMap(p => keepPart(p, gone(w))) })).filter(w => w.parts.length > 0)
  const rendered = kept.filter(w => !allOff(COATS.map(k => `${k}|${w.id}`).filter(id => c.ids.includes(id))))
  const areaM2 = rendered.length === walls.length ? i.totalAreaM2 : rendered.reduce((s, w) => s + (w.areaM2 ?? 0), 0)
  const notIncluded: string[] = []
  for (const [key, words] of NOT_INCLUDED) {
    const have = i.walls.filter(w => w.id && c.ids.includes(`${key}|${w.id}`))
    const off = have.filter(w => gone(w)(key))
    if (off.length) notIncluded.push(off.length === have.length ? words : `${words} (${off.map(w => w.name).join(', ')})`)
  }
  return {
    walls: kept, rendered, areaM2, notIncluded,
    renderOff: allOff(linesOf(...COATS)), beadsOff: linesOf('bead').some(id => c.off.has(id)), protectOff: allOff(linesOf('protect')),
    scaffold: i.scaffold && !allOff(linesOf('scaffold')),
  }
}

export function describeRenderShort(i: RenderDescriptionInput): string {
  const p = priced(i)
  if (p.rendered.length > 0) return `Render the outside walls: ${list(p.rendered.map(w => w.name))}, ${Math.round(p.areaM2 * 10) / 10}m².`
  if (p.walls.length > 0) return `External render work: ${list(p.walls.map(w => w.name))}.`
  return p.notIncluded.length ? 'External work: see what is not included.' : 'External rendering.'
}

export function describeRender(i: RenderDescriptionInput): string {
  const p = priced(i)
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}${i.scaffold ? '' : 'scaffold (priced separately), '}external wall insulation, repairs to the brickwork or damp-proof course, painting (unless stated), or changes to roof or rainwater details.`
  if (p.walls.length === 0) return p.notIncluded.length ? notIncluded : 'External rendering.'
  const lines: string[] = [`${p.renderOff ? 'Work to' : 'Render'} the outside walls below${p.beadsOff ? '' : ', with beads fixed to the corners, reveals and base'}.`]
  for (const w of p.walls) lines.push(`${w.name}: ${list(w.parts)}.`)
  if (!p.protectOff) lines.push('Windows, doors and the ground are masked up and protected while we work.')
  if (p.scaffold) lines.push('Scaffold is included for the rendering.')
  if (!p.renderOff) lines.push('The colour and texture are agreed from a sample before we start. Render must be kept dry while it sets: allow for the weather in the programme.')
  lines.push(notIncluded)
  return lines.join('\n')
}
