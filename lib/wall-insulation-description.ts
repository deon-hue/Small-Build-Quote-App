// The words for internal wall insulation and backing on the quote: a short line (printed on the quote) and a full wall-by-wall description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine: the screen passes in each wall already worded (its `parts`).
// A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is listed under "Not included" (`cut`). With the labour still priced, an unticked material is only its SUPPLY:
// the work is still said, and the supply is listed as not included (`cut.supply`).

export interface InsulationDescriptionWall {
  /** the wall's id, which ends its cost lines' ids (needed only to leave out what is unticked) */
  id?: string
  name: string
  /** plain phrases from the engine: "50mm PIR insulated plasterboard fixed to the wall, 11.1m²", "a taped vapour control layer" */
  parts: string[]
  /** how much the lining takes off the width of the room, mm (0 when there is no wall lining) */
  depthMm: number
}

/** the calculator's cost lines (ids: 'key|wallId') and the ones unticked in its breakdown */
export interface InsulationCut {
  ids: readonly string[]; off: ReadonlySet<string>
  /** the unticked material lines whose work is still priced: we still do it, only the supply is left out */
  supply?: ReadonlySet<string>
}

export interface InsulationDescriptionInput {
  walls: InsulationDescriptionWall[]
  /** absent = nothing is unticked */
  cut?: InsulationCut
}

const list = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

/** the insulated plasterboard system, where the one board is both the insulation and the lining */
const isPirBoard = (w: InsulationDescriptionWall) => w.parts.some(p => p.includes('PIR insulated plasterboard fixed to the wall'))

/** The words of one part of a wall's work with what is unticked taken out ([] = nothing of it is priced) */
function keepPart(p: string, gone: (key: string) => boolean): string[] {
  const area = p.slice(p.lastIndexOf(', ') + 2)
  const unless = (key: string) => (gone(key) ? [] : [p])
  if (p.includes('PIR insulated plasterboard fixed to the wall')) return unless('pir')
  // PIR between battens, or mineral wool between a stud lining, each with plasterboard over: say only the pieces that are priced
  const framed = /^(\d+mm) (PIR between battens|mineral wool between a stud lining) with plasterboard over, /.exec(p)
  if (framed) {
    const [, mm, what] = framed
    const pir = what.startsWith('PIR')
    const noFill = gone(pir ? 'pir' : 'wool'), noFrame = gone(pir ? 'batten' : 'stud'), noBoard = gone('board')
    if (!noFill && !noFrame && !noBoard) return [p]
    const fill = `${mm} ${pir ? 'PIR insulation' : 'mineral wool'}`
    const frame = pir ? 'timber battens' : 'a stud lining'
    if (!noFill) {
      if (!noFrame) return [`${mm} ${what}, ${area}`]
      return [`${fill}${noBoard ? '' : ' with plasterboard over'}, ${area}`]
    }
    if (!noFrame) return [`${frame}${noBoard ? '' : ' with plasterboard over'}, ${area}`]
    return noBoard ? [] : [`a plasterboard lining, ${area}`]
  }
  if (p === 'a taped vapour control layer') return unless('vcl')
  if (p.startsWith('insulated reveals')) return unless('reveals')
  if (p.endsWith('of expanded metal lath')) return unless('lath')
  if (p.endsWith('of timber backing for heavy fixings')) return unless('backing')
  return [p]
}

const ITEMS: [key: string, words: string, we: string, only?: (w: InsulationDescriptionWall) => boolean][] = [
  ['protect', 'dust sheets and protection', 'we put them down'], ['pir', 'the insulated plasterboard', 'we fix it', isPirBoard], ['pir', 'the PIR insulation', 'we fit it', w => !isPirBoard(w)],
  ['adhesive', 'the board adhesive', 'we use it'], ['tape', 'tape to the joints', 'we fix it'], ['batten', 'the timber battens', 'we fix them'], ['stud', 'the stud lining', 'we fix it'],
  ['wool', 'the mineral wool insulation', 'we fit it'], ['board', 'the plasterboard', 'we fix it'], ['vcl', 'the vapour control layer', 'we fix it'], ['reveals', 'insulating the reveals', 'we fit it'],
  ['lath', 'expanded metal lath', 'we fix it'], ['backing', 'timber backing for heavy fixings', 'we fix it'],
]
/** the materials worth naming on the short line */
const MAIN = ['pir', 'wool', 'board', 'batten', 'stud', 'vcl', 'reveals', 'lath', 'backing']

function priced(i: InsulationDescriptionInput) {
  const c = i.cut
  const supplied = new Set(c ? c.ids.filter(id => c.off.has(id) && c.supply?.has(id)) : [])
  // what is not in the price at all (an unticked material we still use is not "gone")
  const out = new Set(c ? [...c.off].filter(id => !supplied.has(id)) : [])
  const anyGone = !!c && c.ids.some(id => out.has(id))
  const walls = i.walls.filter(w => w.parts.length > 0)
  const has = (w: InsulationDescriptionWall, key: string) => !!c && !!w.id && c.ids.includes(`${key}|${w.id}`)
  const gone = (w: InsulationDescriptionWall, key: string) => has(w, key) && out.has(`${key}|${w.id}`)
  const allOff = (ids: string[]) => ids.length > 0 && ids.every(id => out.has(id))
  const linesOf = (...keys: string[]) => (c ? c.ids.filter(id => keys.includes(id.split('|')[0])) : [])
  const kept = anyGone ? walls.map(w => {
    const noDepth = isPirBoard(w) ? gone(w, 'pir') : gone(w, 'batten') || gone(w, 'stud') || gone(w, 'board')
    return { ...w, parts: w.parts.flatMap(p => keepPart(p, key => gone(w, key))), depthMm: noDepth ? 0 : w.depthMm }
  }).filter(w => w.parts.length > 0) : walls
  // the lining boards: the plasterboard over a frame, or the insulated plasterboard itself
  const lining = walls.flatMap(w => (has(w, isPirBoard(w) ? 'pir' : 'board') ? [`${isPirBoard(w) ? 'pir' : 'board'}|${w.id}`] : []))
  const notIncluded: string[] = [], supplyOnly: string[] = [], mainSupply: string[] = []
  for (const [key, words, we, only] of ITEMS) {
    const have = i.walls.filter(w => has(w, key) && (!only || only(w)))
    const off = have.filter(w => gone(w, key))
    if (off.length) notIncluded.push(off.length === have.length ? words : `${words} (${off.map(w => w.name).join(', ')})`)
    const theirs = have.filter(w => supplied.has(`${key}|${w.id}`))
    if (theirs.length) {
      const thing = key === 'reveals' ? 'the insulated board for the reveals' : words
      supplyOnly.push(`the supply of ${thing}${theirs.length === have.length ? '' : ` to ${list(theirs.map(w => w.name))}`} (${we})`)
      if (MAIN.includes(key)) mainSupply.push(thing)
    }
  }
  // what the work really is, from what is left in the walls' words (metal lath or backing alone neither insulates nor lines a wall)
  const any = (test: RegExp) => kept.some(w => w.parts.some(p => test.test(p)))
  return {
    walls: kept, notIncluded: [...supplyOnly, ...notIncluded], mainSupply,
    insulates: any(/PIR|mineral wool/), lines: any(/plasterboard/), insulation: any(/PIR|mineral wool|^insulated reveals/),
    notReady: lining.some(id => out.has(id)),
    protectOff: allOff(linesOf('protect')),
    vcl: any(/^a taped vapour control layer$/) && !linesOf('vcl').some(id => out.has(id)),
  }
}

const verbOf = (p: { insulates: boolean; lines: boolean }) => (p.insulates && p.lines ? 'Insulate and line' : p.lines ? 'Line' : p.insulates ? 'Insulate' : 'Work to')

export function describeInsulationShort(i: InsulationDescriptionInput): string {
  const p = priced(i)
  if (p.walls.length === 0) return p.notIncluded.length ? 'Internal wall work: see what is not included.' : 'Internal wall insulation.'
  const supply = p.mainSupply.length ? ` (supply of ${p.mainSupply.length > 3 ? 'the materials' : list(p.mainSupply)} not included)` : ''
  return `${verbOf(p)} the walls: ${list(p.walls.map(w => w.name))}${supply}.`
}

export function describeInsulation(i: InsulationDescriptionInput): string {
  const p = priced(i)
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}the skim or decoration over the board, moving radiators, sockets or switches, damp treatment, or external wall insulation.`
  if (p.walls.length === 0) return p.notIncluded.length ? notIncluded : 'Internal wall insulation.'
  const lines: string[] = [`${verbOf(p)} the walls below${p.lines && !p.notReady ? ', ready for plastering or taping and jointing' : ''}.`]
  for (const w of p.walls) lines.push(`${w.name}: ${list(w.parts)}${w.depthMm > 0 ? `. This takes about ${Math.round(w.depthMm)}mm off the width of the room` : ''}.`)
  if (!p.protectOff) lines.push('Floors and fittings are protected with dust sheets while we work.')
  if (p.insulation) lines.push(`Internal wall insulation changes how the wall handles moisture: the walls are checked for damp before we start${p.vcl ? ', and the vapour control layer is kept continuous' : ''}.`)
  lines.push(notIncluded)
  return lines.join('\n')
}
