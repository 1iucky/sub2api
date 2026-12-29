package service

import "strings"

// ModelCatalogRequestPricing exposes only the matched model's unit prices, before
// the public multiplier. A group's full pricing configuration stays private.
type ModelCatalogRequestPricing struct {
	RateMultiplier  float64                   `json:"rate_multiplier"`
	PerRequestPrice *float64                  `json:"per_request_price"`
	Intervals       []ModelCatalogRequestTier `json:"intervals"`
}

type ModelCatalogRequestTier struct {
	TierLabel       string   `json:"tier_label"`
	PerRequestPrice *float64 `json:"per_request_price"`
}

func (e *ModelCatalogPricingEntry) UsesRequestPricing() bool {
	mode := BillingMode(e.BillingMode)
	return mode == BillingModeImage || mode == BillingModePerRequest
}

// SetCatalogGroups projects the channel's public groups onto this pricing entry.
func (e *ModelCatalogPricingEntry) SetCatalogGroups(model string, groups []*Group) {
	e.Groups = make([]ModelCatalogPricingGroupSummary, 0, len(groups))
	for _, g := range groups {
		summary := ModelCatalogPricingGroupSummary{
			ID: g.ID, Name: g.Name, Platform: g.Platform, RateMultiplier: g.RateMultiplier,
		}
		if e.UsesRequestPricing() {
			if g.Platform != e.Platform && !(g.Platform == PlatformComposite && isConcreteRequestPlatform(e.Platform)) {
				continue
			}
			summary.RequestPricing = e.requestPricing(model, g)
			if summary.RequestPricing == nil {
				continue
			}
		}
		e.Groups = append(e.Groups, summary)
	}
}

func (e *ModelCatalogPricingEntry) requestPricing(model string, g *Group) *ModelCatalogRequestPricing {
	override := matchGroupModelPricing(g, model)
	if override != nil && override.BillingMode != BillingModeImage && override.BillingMode != BillingModePerRequest {
		return nil
	}
	image := BillingMode(e.BillingMode) == BillingModeImage || (override != nil && override.BillingMode == BillingModeImage)
	if image && !g.AllowImageGeneration {
		return nil
	}
	quote := &ModelCatalogRequestPricing{
		RateMultiplier:  g.RateMultiplier,
		PerRequestPrice: e.PerRequestPrice,
		Intervals:       []ModelCatalogRequestTier{},
	}
	if image {
		quote.RateMultiplier = resolveImageRateMultiplier(&APIKey{Group: g}, g.RateMultiplier)
	}
	// A matching model-level rule replaces both channel prices and group size defaults.
	if override != nil {
		quote.PerRequestPrice = override.PerRequestPrice
		for _, tier := range override.Intervals {
			quote.addTier(tier.TierLabel, tier.PerRequestPrice)
		}
		return quote
	}
	for _, tier := range e.Intervals {
		quote.addTier(tier.TierLabel, tier.PerRequestPrice)
	}
	if image {
		for _, label := range []string{"1K", "2K", "4K"} {
			if price := g.GetImagePrice(label); price != nil {
				quote.overrideImageTier(label, price)
			}
		}
	}
	return quote
}

func (q *ModelCatalogRequestPricing) addTier(label string, price *float64) {
	// Unset and zero channel/model tiers use the per-call fallback, unlike an
	// explicit group image size override which may itself be free.
	if price == nil || *price == 0 {
		price = q.PerRequestPrice
	}
	q.Intervals = append(q.Intervals, ModelCatalogRequestTier{TierLabel: label, PerRequestPrice: price})
}

func (q *ModelCatalogRequestPricing) overrideImageTier(label string, price *float64) {
	for i := range q.Intervals {
		if strings.EqualFold(q.Intervals[i].TierLabel, label) {
			q.Intervals[i].PerRequestPrice = price
			return
		}
	}
	q.Intervals = append(q.Intervals, ModelCatalogRequestTier{TierLabel: label, PerRequestPrice: price})
}
