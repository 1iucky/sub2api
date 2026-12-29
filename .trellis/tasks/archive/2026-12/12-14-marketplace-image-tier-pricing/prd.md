# 模型集市图片按次分级与关联分组价格展示

## Goal

Let users compare image prices in the custom model marketplace (/models) without manually calculating each public group's cost.

## Background

The drawer renders token ranges for all intervals (frontend/src/views/user/ModelMarketplaceView.vue:354) and only the multiplier for each related group (:394). The public catalog already pairs channels and groups but only queries generic multipliers (backend/internal/repository/model_catalog_repo.go:389).

## Requirements

- R1. Show the minimum applicable per-call group price on each relevant model card. Use an identified base price when no group quote exists.
- R2. Show configured image/per-call tier names in order, base prices and corresponding public group rates and prices in details. Distinguish defaults, absent prices and free quotes.
- R3. Use the effective public group rate and applicable unit price for this entry. Honor image rate independence and model/size overrides, without stacking rates or mixing channels.
- R4. Keep token pricing intact, including on mixed models. Support both site languages and narrow screens.

## Acceptance Criteria

- [ ] R1/R3: The minimum is a real detail price, even when the lowest rate and lowest base come from different channels.
- [ ] R2: Same-priced tiers with distinct labels remain distinct. A flat per-call price does not display as a token rate.
- [ ] R2/R3: $0.20 at 0.8 displays $0.16; an independent zero rate yields $0; a group override replaces the applicable base.
- [ ] R4: A token-only model retains its original pricing. A mixed model separates token and per-call units; desktop and mobile layouts remain usable.

## Out of scope

Actual billing, personal discounts, the separate model plaza, admin editing, video pricing, database migrations and changes to the set of public models.
