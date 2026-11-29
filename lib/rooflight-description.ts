// The customer-facing description of a set of roof lanterns and rooflights (Roof → Rooflights & Dormers) —
// what's supplied and fitted, part by part. The roof structure has already formed and trimmed the opening
// and built the kerb (Roof Structure), and the covering has already dressed up to it (Roof Coverings); this
// only describes the glazed unit (or the hatch) that goes in. Kept as its own pure function so its wording
// can be tested, and so the calculator's own screen stays about the calculator.

import type { RooflightItem, RooflightKind, VeluxPreset } from './rooflight-units'

// Its own copy of the labels — every `lib/*-description.ts` module here only takes *type* imports from the
// engine it describes (see `lib/flat-roof-description.ts`'s own `KIND_PHRASE`), so it can be run and tested
// on its own with `node --experimental-strip-types`, which can't resolve this repo's extension-less relative
// imports across files at runtime. Keep in step with `ROOFLIGHT_KIND_LABEL` / `VELUX_PRESET` in `rooflight-units.ts`.
const KIND_LABEL: Record<RooflightKind, string> = {
  lantern: 'Roof lantern',
  'roof-window': 'Roof window',
  'flat-rooflight': 'Fixed flat rooflight',
  dome: 'Dome rooflight',
  hatch: 'Access hatch',
}
const VELUX_LABEL: Record<Exclude<VeluxPreset, 'bespoke'>, string> = {
  mk04: 'MK04 (78 × 98cm)',
  mk06: 'MK06 (78 × 118cm)',
  sk06: 'SK06 (114 × 118cm)',
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)
const listOf = (items: (string | false | undefined)[]) => {
  const x = items.filter((s): s is string => !!s)
  return x.length < 2 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`
}

/** What is unticked in the breakdown for one rooflight. `unit` is the rooflight itself (for a lantern: all of its hardware, bars and glass). */
export interface RooflightOff { unit?: boolean; flashing?: boolean; electric?: boolean; hardware?: boolean; bar?: boolean; glass?: boolean }

/** Two list rows for the same kind, size and options are one thing on the quote, not two — group them and
 * sum their quantities before describing anything (a click of "+ Roof window" twice reads the same as one
 * row with qty 2). */
function groupItems(items: RooflightItem[], offs: (RooflightOff | undefined)[] = []): { item: RooflightItem; off: RooflightOff }[] {
  const byKey = new Map<string, { item: RooflightItem; off: RooflightOff }>()
  items.forEach((item, n) => {
    if (item.qty <= 0) return
    const off = offs[n] ?? {}
    const key = [item.kind, item.widthMm, item.depthMm, item.veluxPreset, item.opening, item.glazing, item.walkOn, item.skin, off.unit, off.flashing, off.electric, off.hardware, off.bar, off.glass].join(':')
    const existing = byKey.get(key)
    if (existing) existing.item.qty += item.qty
    else byKey.set(key, { item: { ...item }, off })
  })
  return [...byKey.values()]
}

function itemPhrase(item: RooflightItem, off: RooflightOff = {}): string {
  const size = `${item.widthMm} × ${item.depthMm}mm`
  if (item.kind === 'roof-window') {
    const preset = item.veluxPreset && item.veluxPreset !== 'bespoke' ? VELUX_LABEL[item.veluxPreset] : null
    const name = preset ?? `bespoke, ${size}`
    const opening = item.opening === 'electric' && off.electric ? '' : ` (${item.opening === 'electric' ? 'electric' : 'manual'} opening)`
    return `${item.qty} × ${name} roof window${item.qty === 1 ? '' : 's'}${opening}`
  }
  if (item.kind === 'lantern') return `${item.qty} × ${size} roof lantern${item.qty === 1 ? '' : 's'}${off.glass ? '' : ` (${item.glazing === 'triple' ? 'triple' : 'double'} glazed)`}`
  if (item.kind === 'flat-rooflight') return `${item.qty} × ${size} fixed flat rooflight${item.qty === 1 ? '' : 's'}${item.walkOn ? ', walk-on' : ''}`
  if (item.kind === 'dome') return `${item.qty} × ${size} ${item.skin ?? 'twin'}-skin dome rooflight${item.qty === 1 ? '' : 's'}`
  return `${item.qty} × ${size} access hatch${item.qty === 1 ? '' : 'es'}`
}

// the rooflight named without its options, for saying it is not supplied
const itemName = (item: RooflightItem) => itemPhrase(item, { electric: true, glass: true }).replace(' (manual opening)', '')

// What is unticked, in plain words (every cost line here is a unit or a kit). `unit` words an unticked rooflight itself.
function untickedParts(used: { item: RooflightItem; off: RooflightOff }[], unit: (name: string) => string): string[] {
  const out: string[] = []
  const add = (s: string) => { if (!out.includes(s)) out.push(s) }
  for (const { item, off } of used) {
    const kind = KIND_LABEL[item.kind].toLowerCase()
    if (off.unit) add(unit(itemName(item)))
    if (item.kind !== 'lantern' && off.flashing) add(`the flashing kit for the ${kind}`)
    if (off.electric && item.opening === 'electric') add('the electric opening kit')
    if (item.kind === 'lantern' && !off.unit) {
      if (off.glass) add('the glazed panels for the roof lantern')
      if (off.bar) add('the roof lantern\'s aluminium bars')
      if (off.hardware) add('the roof lantern\'s hardware kit (ridge, corner posts and jacking legs)')
    }
  }
  return out
}

/** The one-line version for the quote's phase line, e.g. "Rooflights — 1 roof lantern (2.00 × 1.50m) and
 * 2 MK04 roof windows." `offs` says, item by item, what is unticked in the breakdown. `labourPriced` says whether the fitting is in the price: when it is, an unticked part is only not
 * supplied; when it is not (false), nothing is said about fitting. Left out, the words are as they always were. */
export function describeRooflightsShort(items: RooflightItem[], offs?: (RooflightOff | undefined)[], labourPriced?: boolean): string {
  const used = groupItems(items, offs)
  if (used.length === 0) return 'Rooflights — none yet.'
  const list = used.filter(u => labourPriced || !u.off.unit).map(u => itemPhrase(u.item, labourPriced ? {} : u.off))
  const joined = list.length <= 1 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`
  if (labourPriced) {
    const supply = listOf([
      ...used.filter(u => u.off.unit).map(u => itemName(u.item)),
      used.some(u => u.item.kind === 'roof-window' && u.item.opening === 'electric' && u.off.electric) && 'the electric opening kit',
      used.some(u => u.item.kind === 'lantern' && !u.off.unit && u.off.glass) && 'the glazed panels for the roof lantern',
    ])
    return `Rooflights — ${joined}${supply ? ` (supply of ${supply} not included)` : ''}.`
  }
  const gone = listOf(used.filter(u => u.off.unit).map(u => itemName(u.item)))
  const noFit = labourPriced === false
  if (!gone) return `Rooflights — ${joined}${noFit ? ' (fitting not included)' : ''}.`
  return joined ? `Rooflights — ${joined} (supply of ${gone}${noFit ? ' and fitting' : ''} not included).` : `Rooflights — supply of ${gone} not included.`
}

export function describeRooflights(items: RooflightItem[], offs?: (RooflightOff | undefined)[], labourPriced?: boolean): string {
  const used = groupItems(items, offs)
  if (used.length === 0) return 'No rooflights are included yet.'
  const lines: string[] = []
  const supply = labourPriced ? untickedParts(used, name => name) : []
  const anyUnit = used.some(u => !u.off.unit)
  const flashed = used.filter(u => u.item.kind !== 'lantern')
  const noFlashing = flashed.length > 0 && flashed.every(u => u.off.flashing)
  const opening = 'The opening, its trimmers and its kerb are formed under Roof Structure, and the roof covering is dressed up to the kerb under Roof Coverings'
  if (supply.length) lines.push(`Fit the rooflights below. ${opening}. ${anyUnit ? 'Their supply is included except where listed as not included.' : 'The rooflights themselves are not supplied.'}`)
  else lines.push(anyUnit
    ? `${labourPriced === false ? 'Supply' : 'Supply and fit'} the rooflights below. ${opening} — this covers the unit itself${noFlashing ? '' : ' and its flashing kit'}.`
    : `The rooflights themselves are not included. ${opening}.`)
  for (const { item, off: unticked } of used) {
    // with the fitting priced every part is still fitted, so the row describes it all
    const off: RooflightOff = labourPriced ? {} : unticked
    const notOurs = labourPriced && unticked.unit ? ` Supply of the ${KIND_LABEL[item.kind].toLowerCase()}${item.qty === 1 ? '' : item.kind === 'hatch' ? 'es' : 's'} not included (we fit ${item.qty === 1 ? 'it' : 'them'}).` : ''
    const label = KIND_LABEL[item.kind]
    const head = `${label}${item.qty === 1 ? '' : 's'} (${item.qty}):`
    const size = `${item.widthMm} × ${item.depthMm}mm`
    const preset = item.kind === 'roof-window' && item.veluxPreset && item.veluxPreset !== 'bespoke' ? VELUX_LABEL[item.veluxPreset] : null
    const flashing = off.flashing ? '' : ', with its flashing kit'
    if (off.unit) {
      // the rooflight itself is unticked: name only the kits still priced for it
      const kits = listOf([item.kind !== 'lantern' && !off.flashing && 'flashing kit', item.kind === 'roof-window' && item.opening === 'electric' && !off.electric && 'electric opening kit'])
      if (kits) lines.push(`${head} ${preset ?? size}, ${kits} only.`)
    } else if (item.kind === 'roof-window') {
      const how = item.opening === 'electric' ? (off.electric ? '' : ', electrically operated') : ', manually operated'
      lines.push(`${head} ${preset ?? `bespoke, ${size}`}${how}${flashing}.`)
    } else if (item.kind === 'lantern') {
      const glass = off.glass ? '' : ` with ${item.glazing === 'triple' ? 'triple' : 'double'}-glazed self-cleaning, solar-control panels`
      lines.push(`${head} ${size}, ${off.bar ? 'a lantern' : 'an aluminium-framed lantern'}${glass}${off.hardware ? '' : ', on jacking legs to the kerb'}.`)
    } else if (item.kind === 'flat-rooflight') {
      lines.push(`${head} ${size}, ${item.glazing === 'triple' ? 'triple' : 'double'}-glazed${item.walkOn ? ', rated for foot traffic' : ''}${flashing}.`)
    } else if (item.kind === 'dome') {
      lines.push(`${head} ${size}, ${item.skin ?? 'twin'}-skin polycarbonate${flashing}.`)
    } else {
      lines.push(`${head} ${size}, insulated${flashing}.`)
    }
    if (notOurs) lines[lines.length - 1] += notOurs
  }
  const totalQty = used.reduce((s, u) => s + u.item.qty, 0)
  const also = supply.length ? `the supply of ${listOf(supply)} (we fit it)`
    : labourPriced ? '' : listOf([...untickedParts(used, name => `the supply of ${name}`), labourPriced === false && 'fitting the rooflights'])
  lines.push(`Not included: ${plural(totalQty, 'the opening, kerb and covering, which are', 'the openings, kerbs and covering, which are')} priced under Roof Structure and Roof Coverings.${also ? ` Also not included: ${also}.` : ''}`)
  return lines.join('\n')
}
