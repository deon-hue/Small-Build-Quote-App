// Pricing the two Site Setup calculators from what the AI quote heard in the scope (see lib/site-setup-ai.ts for the checking). Each is opened out of sight on what the scope stated, with the calculator's standard
// for everything else, and priced by the calculator itself (components/ai-headless-pricing.ts), so the quote line, the wording, the saved state, the labour and the profit are exactly what the calculator gives
// when opened. Called from components/ai-floor-roof-pricing.ts, which the quote page already asks for all of a scope's calculator lines together.

import type { BOLabourTrade } from '@/lib/back-office-types'
import type { CalcStateSnapshot } from '@/lib/calc-snapshot'
import { siteFromScope, SITE_AI_SET } from '@/lib/site-setup-ai'
import { priceCalculatorHeadless } from '@/components/ai-headless-pricing'
import type { PricedCalc } from '@/components/ai-drainage-pricing'

export { SITE_AI_SET }

export async function priceSiteOne(canonicalId: string, spec: unknown, labourTrades: BOLabourTrade[]): Promise<PricedCalc | null> {
  const s = siteFromScope(canonicalId, spec)
  if (!s) return null
  const calcState: CalcStateSnapshot = { id: canonicalId, values: s.values }
  const r = await priceCalculatorHeadless({ canonicalId, calcState, labourTrades })
  if (!r) return null
  const note = `Priced by its calculator for ${s.what}, with the calculator's standard settings and sample rates.${s.assumed.length > 0 ? ` The scope did not say ${s.assumed.join('; ')}: the calculator's standard was used.` : ''} Check it, and open the calculator to adjust.`
  return { name: r.name, qty: r.qty, location: r.location ?? '', description: r.description, detail: r.detail, lines: r.lines, calcState: r.calcState ?? calcState, note }
}
