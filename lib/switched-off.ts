// A cost line unticked in a calculator's breakdown is not in the price, so the quote's words must not promise it. These two questions are what a calculator asks before writing a claim. Line ids are the calculator's
// own (a plain id such as 'insulation', or 'key|roomId' in the by-room calculators). Pure, no imports: tested in __tests__/assembly-qty.test.ts.

export type LineMatch = string | RegExp | ((id: string) => boolean)

const test = (m: LineMatch) => (id: string): boolean => (typeof m === 'function' ? m(id) : typeof m === 'string' ? id === m || id.startsWith(`${m}|`) : m.test(id))

/** True when there ARE cost lines of this kind and every one of them is unticked: say it is not included, and claim nothing about it. */
export function switchedOff(ids: readonly string[], disabled: ReadonlySet<string>, match: LineMatch): boolean {
  const found = ids.filter(test(match))
  return found.length > 0 && found.every(id => disabled.has(id))
}

/** True when at least one cost line of this kind is in the price (there is one, and it is ticked): the only time a claim that depends on it may be made. */
export function pricedOn(ids: readonly string[], disabled: ReadonlySet<string>, match: LineMatch): boolean {
  return ids.filter(test(match)).some(id => !disabled.has(id))
}
