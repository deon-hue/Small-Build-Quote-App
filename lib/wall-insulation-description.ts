// The words for internal wall insulation and backing on the quote: a short line (printed on the quote) and a full wall-by-wall description (the "What's included" text).
// Pure and tested, so they follow the calculator's inputs until they are edited by hand. No imports needed from the engine: the screen passes in each wall already worded (its `parts`).
// A cost line unticked in the breakdown is not in the price, so nothing here promises it and it is listed under "Not included" (`cut`).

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
export interface InsulationCut { ids: readonly string[]; off: ReadonlySet<string> }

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

function priced(i: InsulationDescriptionInput) {
  const walls = i.walls.filter(w => w.parts.length > 0)
  const base = { walls, notIncluded: [] as string[], insulOff: false, liningOff: false, notReady: false, protectOff: false, vclOff: false }
  const c = i.cut
  if (!c || !c.ids.some(id => c.off.has(id))) return base
  const has = (w: InsulationDescriptionWall, key: string) => !!w.id && c.ids.includes(`${key}|${w.id}`)
  const gone = (w: InsulationDescriptionWall, key: string) => has(w, key) && c.off.has(`${key}|${w.id}`)
  const allOff = (ids: string[]) => ids.length > 0 && ids.every(id => c.off.has(id))
  const linesOf = (...keys: string[]) => c.ids.filter(id => keys.includes(id.split('|')[0]))
  const kept = walls.map(w => {
    const noDepth = isPirBoard(w) ? gone(w, 'pir') : gone(w, 'batten') || gone(w, 'stud') || gone(w, 'board')
    return { ...w, parts: w.parts.flatMap(p => keepPart(p, key => gone(w, key))), depthMm: noDepth ? 0 : w.depthMm }
  }).filter(w => w.parts.length > 0)
  // the lining boards: the plasterboard over a frame, or the insulated plasterboard itself
  const lining = walls.flatMap(w => (has(w, isPirBoard(w) ? 'pir' : 'board') ? [`${isPirBoard(w) ? 'pir' : 'board'}|${w.id}`] : []))
  const notIncluded: string[] = []
  const items: [string, string, ((w: InsulationDescriptionWall) => boolean)?][] = [
    ['protect', 'dust sheets and protection'], ['pir', 'the insulated plasterboard', isPirBoard], ['pir', 'the PIR insulation', w => !isPirBoard(w)], ['adhesive', 'the board adhesive'], ['tape', 'tape to the joints'],
    ['batten', 'the timber battens'], ['stud', 'the stud lining'], ['wool', 'the mineral wool insulation'], ['board', 'the plasterboard'], ['vcl', 'the vapour control layer'], ['reveals', 'insulating the reveals'],
    ['lath', 'expanded metal lath'], ['backing', 'timber backing for heavy fixings'],
  ]
  for (const [key, words, only] of items) {
    const have = i.walls.filter(w => has(w, key) && (!only || only(w)))
    const off = have.filter(w => gone(w, key))
    if (off.length) notIncluded.push(off.length === have.length ? words : `${words} (${off.map(w => w.name).join(', ')})`)
  }
  return {
    walls: kept, notIncluded,
    insulOff: allOff(linesOf('pir', 'wool')), liningOff: allOff(lining), notReady: lining.some(id => c.off.has(id)),
    protectOff: allOff(linesOf('protect')), vclOff: linesOf('vcl').some(id => c.off.has(id)),
  }
}

const verbOf = (p: { insulOff: boolean; liningOff: boolean }) => (p.insulOff && p.liningOff ? 'Work to' : p.insulOff ? 'Line' : p.liningOff ? 'Insulate' : 'Insulate and line')

export function describeInsulationShort(i: InsulationDescriptionInput): string {
  const p = priced(i)
  if (p.walls.length === 0) return p.notIncluded.length ? 'Internal wall work: see what is not included.' : 'Internal wall insulation.'
  return `${verbOf(p)} the walls: ${list(p.walls.map(w => w.name))}.`
}

export function describeInsulation(i: InsulationDescriptionInput): string {
  const p = priced(i)
  const notIncluded = `Not included: ${p.notIncluded.map(x => `${x}, `).join('')}the skim or decoration over the board, moving radiators, sockets or switches, damp treatment, or external wall insulation.`
  if (p.walls.length === 0) return p.notIncluded.length ? notIncluded : 'Internal wall insulation.'
  const lines: string[] = [`${verbOf(p)} the walls below${p.notReady ? '' : ', ready for plastering or taping and jointing'}.`]
  for (const w of p.walls) lines.push(`${w.name}: ${list(w.parts)}${w.depthMm > 0 ? `. This takes about ${Math.round(w.depthMm)}mm off the width of the room` : ''}.`)
  if (!p.protectOff) lines.push('Floors and fittings are protected with dust sheets while we work.')
  lines.push(`Internal wall insulation changes how the wall handles moisture: the walls are checked for damp before we start${p.vclOff ? '' : ', and the vapour control layer is kept continuous'}.`)
  lines.push(notIncluded)
  return lines.join('\n')
}
