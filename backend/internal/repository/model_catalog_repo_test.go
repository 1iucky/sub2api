package repository

import (
	"context"
	"encoding/json"
	"reflect"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/stretchr/testify/require"

	"github.com/Wei-Shaw/sub2api/internal/service"
)

func TestBuildModelCatalogWhereFiltersMultipleVendors(t *testing.T) {
	where, args := buildModelCatalogWhere(service.ModelCatalogListFilters{
		VendorIDs: []int64{42, 7},
	})

	if !reflect.DeepEqual(args, []any{int64(42), int64(7)}) {
		t.Fatalf("args = %v, want [42 7]", args)
	}
	if got, want := where[len(where)-1], "mc.vendor_id IN ($1, $2)"; got != want {
		t.Fatalf("vendor filter = %q, want %q", got, want)
	}
}

func TestModelCatalogPricingGroupsAreScopedToEachEntry(t *testing.T) {
	db, mock, err := sqlmock.New()
	require.NoError(t, err)
	defer db.Close()
	models := []service.ModelCatalog{
		{ID: 1, NormalizedModelID: "draw"},
		{ID: 2, NormalizedModelID: "paint"},
		{ID: 3, NormalizedModelID: "chat"},
	}
	for _, m := range models {
		mode := "image"
		if m.ID == 3 {
			mode = "token"
		}
		mock.ExpectQuery("SELECT cmp.id, cmp.channel_id").WithArgs(m.NormalizedModelID).
			WillReturnRows(sqlmock.NewRows([]string{
				"id", "channel_id", "name", "platform", "models", "billing_mode",
				"input_price", "output_price", "cache_write_price", "cache_read_price", "image_output_price", "per_request_price",
			}).AddRow(m.ID, 7, "public", "openai", `["`+m.NormalizedModelID+`"]`, mode, nil, nil, nil, nil, nil, 0.1))
		mock.ExpectQuery("FROM channel_pricing_intervals").WithArgs(m.ID).
			WillReturnRows(sqlmock.NewRows([]string{"min_tokens"}))
		if m.ID == 2 {
			continue // Reuse the channel group lookup, but not draw's matched quote.
		}
		var rules []byte
		if mode == "image" {
			rules = []byte(`[{"models":["draw","private-model"],"billing_mode":"image","per_request_price":0.25}]`)
		}
		mock.ExpectQuery("g.status = 'active' AND g.is_exclusive = FALSE AND g.deleted_at IS NULL").
			WithArgs(7, mode == "image").
			WillReturnRows(sqlmock.NewRows([]string{
				"id", "name", "platform", "rate_multiplier", "allow_image_generation",
				"image_rate_independent", "image_rate_multiplier", "image_price_1k", "image_price_2k", "image_price_4k", "model_pricing",
			}).AddRow(8, "basic", "openai", 1.5, true, true, 0.8, nil, 0.2, nil, rules))
	}

	assoc, err := NewModelCatalogRepository(db).CountPricingAssociations(context.Background(), models)
	require.NoError(t, err)
	require.NoError(t, mock.ExpectationsWereMet())
	for _, m := range models {
		require.Len(t, assoc[m.ID].Groups, 1)
		require.Nil(t, assoc[m.ID].Groups[0].RequestPricing)
		require.Equal(t, 1.5, assoc[m.ID].Groups[0].RateMultiplier)
	}
	draw := assoc[1].Entries[0].Groups[0].RequestPricing
	paint := assoc[2].Entries[0].Groups[0].RequestPricing
	require.Equal(t, 0.8, draw.RateMultiplier)
	require.Equal(t, 0.25, *draw.PerRequestPrice)
	require.Empty(t, draw.Intervals)
	require.Equal(t, 0.1, *paint.PerRequestPrice)
	require.Equal(t, 0.2, *paint.Intervals[0].PerRequestPrice)
	require.Nil(t, assoc[3].Entries[0].Groups[0].RequestPricing)
	payload, err := json.Marshal(assoc)
	require.NoError(t, err)
	require.NotContains(t, string(payload), "private-model")
	require.NotContains(t, string(payload), "model_pricing")
}
