import type { ModelPricingAssociationEntry, ModelPricingGroupSummary } from '@/api/models'
import { formatScaled } from '@/utils/pricing'
import { BILLING_MODE_IMAGE, BILLING_MODE_PER_REQUEST, BILLING_MODE_TOKEN } from '@/utils/billingMode'

type RequestPricing = NonNullable<ModelPricingGroupSummary['request_pricing']>

export function formatRequestPrice(value: number | null) {
  return formatScaled(value, 1, 2)
}

function validAmount(value: number | undefined | null) {
  return value != null && Number.isFinite(value) && value >= 0 ? value : null
}

function tierPrices(pricing: Pick<RequestPricing, 'intervals' | 'per_request_price'>, resolved = false) {
  const fallback = validAmount(pricing.per_request_price)
  const tiers = new Map<string, number | null>()
  for (const interval of pricing.intervals || []) {
    const label = (interval.tier_label || '').trim()
    const price = validAmount(interval.per_request_price)
    // Raw channel tiers fall through on zero; a resolved group override can be free.
    tiers.set(label, !resolved && price === 0 ? fallback : price ?? fallback)
  }
  return { fallback, tiers }
}

function requestTable(entry: ModelPricingAssociationEntry) {
  const base = tierPrices(entry)
  const labels = new Set(base.tiers.keys())
  const groups = (entry.groups || []).map(group => {
    const prices = group.request_pricing ? tierPrices(group.request_pricing, true) : base
    for (const label of prices.tiers.keys()) labels.add(label)
    return {
      id: group.id,
      name: group.name,
      rate: validAmount(group.request_pricing?.rate_multiplier ?? group.rate_multiplier),
      prices,
    }
  })
  // An unconfigured image size still uses the default, even on a tiered model.
  const partialImage = entry.billing_mode === BILLING_MODE_IMAGE &&
    ['1K', '2K', '4K'].some(size => !labels.has(size))
  const includeDefault = partialImage && (base.fallback !== null || groups.some(g => g.prices.fallback !== null))
  const rowLabels = Array.from(labels)
  if (!labels.size || (includeDefault && !labels.has(''))) {
    if (base.tiers.size) rowLabels.push('')
    else rowLabels.unshift('')
  }
  const rows = rowLabels.map(label => {
    const basePrice = base.tiers.get(label) ?? base.fallback
    const quotes = groups.map(({ id, name, rate, prices }) => {
      const unit = prices.tiers.get(label) ?? prices.fallback
      const amount = unit !== null && rate !== null ? validAmount(unit * rate) : null
      return { id, name, rate, unit, amount }
    })
    return { label, basePrice, quotes }
  })
  return { channel: entry.channel_name, groups, rows }
}

export function marketplacePricing(entries: ModelPricingAssociationEntry[] = []) {
  const requests = entries.filter(entry => entry.billing_mode === BILLING_MODE_IMAGE || entry.billing_mode === BILLING_MODE_PER_REQUEST)
    .map(requestTable)
  const tokens = entries.filter(entry => !entry.billing_mode || entry.billing_mode === BILLING_MODE_TOKEN)
  type Offer = { amount: number; label: string; group: string; rate: number | null }
  let minimum: Offer | null = null
  let base: Offer | null = null
  // Only compare complete quotes. A lower rate on a different channel is not applicable.
  for (const table of requests) {
    for (const row of table.rows) {
      if (row.basePrice !== null && (!base || row.basePrice < base.amount)) {
        base = { amount: row.basePrice, label: row.label, group: '', rate: null }
      }
      for (const quote of row.quotes) {
        if (quote.amount !== null && (!minimum || quote.amount < minimum.amount)) {
          minimum = { amount: quote.amount, label: row.label, group: quote.name, rate: quote.rate }
        }
      }
    }
  }
  return { requests, tokens, startingPrice: minimum ?? base, showTokens: !requests.length || tokens.length > 0 }
}
