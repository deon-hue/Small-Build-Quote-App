// The words for chimney breast removal on the quote: a short line and a full part-by-part description. They promise only what is priced: an unticked material that we still have labour for reads
// "fit ... (supply not included)", with no labour it is not included at all, and skips, fees, scaffold and other people's work are simply not included. Only type imports, so it can be hand-tested.

import type { ChimneyItem } from './chimney-removal-units'

export interface ChimneyDescriptionInput {
  items: ChimneyItem[]
  engineer: boolean
  buildingControl: boolean
  dust: boolean
  skips: number
  /** cost line ids unticked in the breakdown ('beam|<item id>', 'skips', 'engineer' ...) */
  off?: ReadonlySet<string>
  /** is any labour priced? Not given = priced */
  labourPriced?: boolean
}

const floorsOf = (x: ChimneyItem) => [x.ground && 'ground floor', x.first && 'first floor', x.second && 'second floor', x.loft && 'loft space'].filter(Boolean) as string[]
const holds = (x: ChimneyItem) => (x.above === 'beam' || x.above === 'brackets') && floorsOf(x).length > 0
const list = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words[0] ?? '')
const onFloors = (x: ChimneyItem) => {
  const rooms = floorsOf(x).filter(f => f !== 'loft space')
  const parts = [rooms.length ? `on the ${list(rooms.map(f => f.replace(' floor', '')))} floor${rooms.length > 1 ? 's' : ''}` : '', x.loft ? 'in the loft space' : ''].filter(Boolean)
  return parts.join(' and ')
}

/** what is claimed for one chimney, given what is unticked and whether there is labour */
function claims(x: ChimneyItem, i: ChimneyDescriptionInput) {
  const off = i.off ?? new Set<string>()
  const labour = i.labourPriced !== false
  const gone = (key: string) => off.has(`${key}|${x.id}`)
  const material = (on: boolean, key: string) => on && (!gone(key) || labour)
  const floors = floorsOf(x), rooms = [x.ground, x.first, x.second].filter(Boolean).length
  return {
    gone, labour,
    support: holds(x) && (!gone(x.above === 'beam' ? 'beam' : 'brackets') || labour),
    props: holds(x) && x.propWeeks > 0 && !gone('props'),
    vent: holds(x) && material(true, 'vent'),
    brickwork: material(x.brickwork && floors.length > 0, 'brickwork'),
    plaster: material(x.plaster && rooms > 0, 'plaster'),
    floor: material(x.floorPatch && rooms > 0, 'floor'),
    ceiling: material(x.ceilingPatch && rooms > 0, 'ceiling'),
    roof: x.above === 'stack' && material(true, 'roof'),
    scaffold: x.above === 'stack' && x.scaffold && !gone('scaffold'),
    gas: x.gas && !gone('gas'),
    fireplace: x.fireplace && labour,
  }
}

export function describeChimneyRemovalShort(i: ChimneyDescriptionInput): string {
  if (i.items.length === 0) return ''
  const off = i.off ?? new Set<string>()
  const all = i.items.map(x => ({ x, c: claims(x, i), n: Math.max(1, Math.round(x.count)) }))
  const breasts = all.filter(a => floorsOf(a.x).length > 0)
  const count = breasts.reduce((s, a) => s + a.n, 0)
  const stacks = all.filter(a => a.x.above === 'stack').reduce((s, a) => s + a.n, 0)
  let head: string
  if (count === 0) head = `Take down ${stacks > 1 ? `${stacks} chimney stacks` : 'the chimney stack'}`
  else {
    head = `Remove ${count > 1 ? `${count} chimney breasts` : 'the chimney breast'}`
    if (breasts.length === 1) head += ` ${onFloors(breasts[0].x)}`
    if (stacks > 0) head += `, take down ${stacks > 1 ? 'the stacks' : 'the stack'}`
  }
  const held = all.filter(a => a.c.support)
  if (held.length > 0) {
    const kinds = Array.from(new Set(held.map(a => (a.x.above === 'beam' ? 'a steel beam' : 'gallows brackets'))))
    head += `, support the chimney above on ${list(kinds)}`
  }
  const good = all.some(a => a.c.brickwork || a.c.plaster || a.c.floor || a.c.ceiling || a.c.roof)
  const done = [good ? 'make good' : '', i.skips > 0 && !off.has('skips') ? 'clear the rubble' : ''].filter(Boolean).join(' and ')
  return `${head}${done ? `, ${done}` : ''}.`
}

export function describeChimneyRemoval(i: ChimneyDescriptionInput): string {
  if (i.items.length === 0) return ''
  const off = i.off ?? new Set<string>()
  const labour = i.labourPriced !== false
  const lines: string[] = []
  const missing = new Set<string>()
  const miss = (supplyOnly: string, whole: string, fitted: boolean) => missing.add(fitted ? supplyOnly : whole)
  if (i.dust && (!off.has('dust') || labour)) lines.push(`Protect the floors and doorways with dust sheets and seal off the work area${off.has('dust') ? ' (supply of the sheets not included)' : ''}.`)

  for (const x of i.items) {
    const c = claims(x, i)
    const n = Math.max(1, Math.round(x.count))
    const floors = floorsOf(x)
    const name = x.where.trim() || x.ref.trim() || 'Chimney'
    const many = n > 1 ? `${n} × ` : ''
    const parts: string[] = []
    if (floors.length > 0) parts.push(`take out the chimney breast ${onFloors(x)} (about ${x.widthM.toFixed(1)}m wide and ${x.depthMm}mm deep)${c.fireplace ? ', including the fireplace surround and hearth' : ''}`)
    if (holds(x)) {
      if (c.props) parts.push('prop the chimney above while the work is done')
      const what = x.above === 'beam' ? `a steel beam${!c.gone('pads') || labour ? ' on padstones' : ''}` : 'a pair of gallows brackets'
      const supplyOff = c.gone(x.above === 'beam' ? 'beam' : 'brackets')
      if (c.support) parts.push(`${supplyOff ? 'fit' : 'supply and fit'} ${what} to hold the chimney left above${supplyOff ? ` (supply of the ${x.above === 'beam' ? 'beam' : 'brackets'} not included)` : ''}`)
      if (c.vent) parts.push('vent the flue that is left')
      if (supplyOff) miss(`the supply of the ${x.above === 'beam' ? 'steel beam' : 'gallows brackets'} (we fit ${x.above === 'beam' ? 'it' : 'them'})`, x.above === 'beam' ? 'the steel beam and fitting it' : 'gallows brackets and fitting them', labour)
      if (x.above === 'beam' && c.gone('pads')) miss('the supply of the padstones (we set them)', 'padstones', labour)
      if (c.gone('vent')) miss('the supply of the flue vent (we fit it)', 'venting the flue', labour)
      if (!c.props) missing.add('temporary props to hold the chimney above')
    }
    if (x.above === 'stack') {
      const from = `take the stack down from above the roof${c.scaffold ? ', working from a scaffold round it' : ''}`
      parts.push(c.roof
        ? `${from}, and make the roof good with matching materials${c.gone('roof') ? ' (supply of the roofing materials not included)' : ''}`
        : from)
      if (!c.roof) missing.add('making good the roof')
      else if (c.gone('roof')) missing.add('the supply of roofing materials (we make good)')
      if (!c.scaffold) missing.add('scaffolding')
    }
    const good = [c.brickwork ? 'the brickwork' : '', c.plaster ? 'plaster' : '', c.floor ? 'floor' : '', c.ceiling ? 'ceiling' : ''].filter(Boolean)
    const noSupply = [c.brickwork && c.gone('brickwork') ? 'brickwork' : '', c.plaster && c.gone('plaster') ? 'plaster' : '', c.floor && c.gone('floor') ? 'floor' : '', c.ceiling && c.gone('ceiling') ? 'ceiling' : ''].filter(Boolean)
    if (good.length) parts.push(`make good ${list(good)} where it stood, ready for decoration${noSupply.length ? ` (supply of the ${list(noSupply)} materials not included)` : ''}`)
    if (c.gas) parts.push('a Gas Safe engineer disconnects and caps the gas fire (a provisional sum)')
    const rooms = [x.ground, x.first, x.second].some(Boolean)
    if (floors.length > 0 && !c.brickwork) missing.add('making good the brickwork')
    if (rooms && !c.plaster) missing.add('making good the plaster')
    if (rooms && !c.floor) missing.add('patching the floors')
    if (rooms && !c.ceiling) missing.add('patching the ceilings')
    if (x.gas && !c.gas) missing.add('disconnecting the gas fire')
    const sentence = parts.join('; ')
    lines.push(`${name}: ${many}${sentence}.`)
  }

  if (i.skips > 0 && !off.has('skips')) lines.push(`Clear the rubble to ${i.skips} skip${i.skips === 1 ? '' : 's'}.`)
  else if (i.skips > 0) missing.add('skip hire and taking the rubble away')
  const engineer = i.engineer && !off.has('engineer')
  if (engineer) lines.push('The structural engineer\'s inspection, design and calculations are included.')
  else missing.add('the structural engineer\'s design and calculations')
  if (i.buildingControl && !off.has('building-control')) lines.push('Building Control are notified and inspect the work (a provisional sum).')
  else missing.add('the Building Control notice and inspection')
  if (i.dust && off.has('dust') && !labour) missing.add('dust sheets and protection')
  missing.add('decoration')
  missing.add('new floor finishes and skirting')
  missing.add('any Party Wall agreement')
  lines.push(`Not included: ${Array.from(missing).join(', ')}, or any asbestos found.`)
  return lines.join('\n')
}
