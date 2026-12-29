# Research: image tier and group pricing

- Query: Which public group rates and per-call prices can the custom model marketplace quote?
- Scope: internal static inspection, no changes to billing
- Date: 2026-12-14

## Findings

Backend anchors are relative to `backend/internal/`.

- `repository/model_catalog_repo.go:270-347,350-408`: related pricing entries already pair ordered tier labels and unit prices with their own active non-exclusive channel groups. The union of groups is not a cross-product. Only the generic multiplier is fetched. A card minimum should be the minimum of valid entry/tier/group combinations, not independent minima.
- `service/channel.go:327-358`: image and per_request tiers are labeled, not token ranges. `service/image_billing_size.go:28-68` normalizes actual image sizes to 1K/2K/4K (unknown defaults to 2K); the display can preserve configured labels without claiming all labels are routable.
- `service/openai_gateway_usage.go:766-820`: for an image, prefer group model-specific image/per_request pricing, then a configured group size price, then channel image/per_request pricing, then image fallback. `service/model_pricing_resolver.go:147-168` matches group model entries by exact normalized name before a prefix wildcard. Do not publish raw group model-pricing configs, other models or private groups.
- `service/billing_service.go:2016-2049`, `service/model_pricing_resolver.go:387-404`, `service/channel.go:185-196`: for a channel or group model rate, an absent or zero matching label price falls through to context pricing (no match for 0 tokens in an image call), then the default per-call price. A zero multiplier is different: keep it. Unit cost is multiplied by count, then rate; quote one unit, not a multi-image request total.
- `service/openai_gateway_usage.go:200-215`, `service/group.go:397`, `service/image_billing_multiplier.go:3-11`: normal user/group rate can be replaced by a user override. An independent image multiplier instead replaces that whole rate (including zero); never stack both. No token peak surcharge. For public group comparisons use the public group rate when image independence is off, not user-specific final settlement. Generic non-image per_request should not inherit image-only rates.
- `service/model_plaza_service.go:234-258,303-348`: reusable same-package precedent for resolving a matching group model price first, else image group size overrides merged with channel tiers/default. The helper synthesizes only standard sizes when group overrides exist; keep custom channel tiers separately if required. `handler/model_plaza_handler.go:86-94,226-235` separates user and public group rates. `frontend/src/components/modelPlaza/PlazaModelPricingTable.vue:195-210,395,445-458,549` shows labels, flat fallback and independent image rates using null-aware checks. Reuse semantics without coupling the custom endpoint to the separate plaza page.

## Caveats / Not Found

- Keep missing values distinct from explicit zero. A zero configured channel tier with a nonzero default is not automatically free. Do not infer image price from token fields.
- Independent image rates apply to real image calls; `per_request` alone is not proof of image output. Quotes are group-level reference prices, not a guarantee for personal discounts, request parameters or different billing routes.
- Related specs: `.trellis/spec/guides/cross-layer-thinking-guide.md`, `.trellis/spec/guides/code-reuse-thinking-guide.md`. External references: none; billing rules are repository-local.
