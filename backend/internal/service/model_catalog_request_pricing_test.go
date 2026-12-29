package service

import (
	"testing"

	"github.com/stretchr/testify/require"
)

func TestModelCatalogImageGroupPrices(t *testing.T) {
	zero, base, custom, size := 0.0, 0.15, 0.25, 0.35
	entry := ModelCatalogPricingEntry{
		Platform: PlatformOpenAI, BillingMode: "image", PerRequestPrice: &base,
		Intervals: []ModelCatalogPriceRange{
			{TierLabel: "HD", PerRequestPrice: &custom},
			{TierLabel: "1K", PerRequestPrice: &zero},
			{TierLabel: "2K"},
		},
	}
	entry.SetCatalogGroups("draw", []*Group{
		{ID: 1, Platform: PlatformOpenAI, AllowImageGeneration: true, RateMultiplier: 0.8, ImageRateMultiplier: 2},
		{ID: 2, Platform: PlatformComposite, AllowImageGeneration: true, RateMultiplier: 2,
			ImageRateIndependent: true, ImageRateMultiplier: 0, ImagePrice2K: &size, ImagePrice4K: &zero},
		{ID: 3, Platform: PlatformGemini, AllowImageGeneration: true},
		{ID: 4, Platform: PlatformOpenAI, AllowImageGeneration: false},
	})
	require.Len(t, entry.Groups, 2)
	require.Equal(t, &ModelCatalogRequestPricing{
		RateMultiplier: 0.8, PerRequestPrice: &base,
		Intervals: []ModelCatalogRequestTier{{"HD", &custom}, {"1K", &base}, {"2K", &base}},
	}, entry.Groups[0].RequestPricing)
	require.Equal(t, &ModelCatalogRequestPricing{
		RateMultiplier: 0, PerRequestPrice: &base,
		Intervals: []ModelCatalogRequestTier{{"HD", &custom}, {"1K", &base}, {"2K", &size}, {"4K", &zero}},
	}, entry.Groups[1].RequestPricing)
	require.Equal(t, 2.0, entry.Groups[1].RateMultiplier)
	require.Nil(t, entry.Intervals[2].PerRequestPrice)
}

func TestModelCatalogModelOverrideReplacesChannelAndImageDefaults(t *testing.T) {
	channel, size, price, zero := 0.2, 0.3, 0.4, 0.0
	entry := ModelCatalogPricingEntry{
		Platform: PlatformOpenAI, BillingMode: "image", PerRequestPrice: &channel,
		Intervals: []ModelCatalogPriceRange{{TierLabel: "HD", PerRequestPrice: &channel}},
	}
	group := &Group{
		Platform: PlatformOpenAI, AllowImageGeneration: true, RateMultiplier: 3,
		ImageRateIndependent: true, ImageRateMultiplier: 0.5, ImagePrice2K: &size,
		ModelPricing: []ChannelModelPricing{
			{Models: []string{"draw-*"}, BillingMode: BillingModeImage, PerRequestPrice: &zero},
			{Models: []string{"Draw-XL"}, BillingMode: BillingModePerRequest, PerRequestPrice: &price,
				Intervals: []PricingInterval{{TierLabel: "2K", PerRequestPrice: &zero}}},
		},
	}
	entry.SetCatalogGroups("draw-xl", []*Group{group})
	require.Len(t, entry.Groups, 1)
	require.Equal(t, &ModelCatalogRequestPricing{
		RateMultiplier: 0.5, PerRequestPrice: &price, Intervals: []ModelCatalogRequestTier{{"2K", &price}},
	}, entry.Groups[0].RequestPricing)
	entry.SetCatalogGroups("draw-sm", []*Group{group})
	require.Equal(t, &ModelCatalogRequestPricing{
		RateMultiplier: 0.5, PerRequestPrice: &zero, Intervals: []ModelCatalogRequestTier{},
	}, entry.Groups[0].RequestPricing)
}

func TestModelCatalogPerRequestAndTokenGroups(t *testing.T) {
	size := 0.1
	group := &Group{
		Platform: PlatformOpenAI, RateMultiplier: 0.7, ImageRateIndependent: true,
		ImageRateMultiplier: 2, ImagePrice2K: &size,
	}
	entry := ModelCatalogPricingEntry{
		Platform: PlatformOpenAI, BillingMode: "per_request",
		Intervals: []ModelCatalogPriceRange{{TierLabel: "premium"}},
	}
	entry.SetCatalogGroups("model", []*Group{group})
	require.Len(t, entry.Groups, 1)
	require.Equal(t, &ModelCatalogRequestPricing{
		RateMultiplier: 0.7, Intervals: []ModelCatalogRequestTier{{"premium", nil}},
	}, entry.Groups[0].RequestPricing)
	entry.BillingMode = "token"
	entry.SetCatalogGroups("model", []*Group{group})
	require.Len(t, entry.Groups, 1)
	require.Nil(t, entry.Groups[0].RequestPricing)
}
