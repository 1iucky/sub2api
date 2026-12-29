# Model Marketplace Quotes

## Scope

Public group comparisons for image and per-request pricing on /models. Not the
separate model plaza, personal discounts, or invoice calculation.

## Signatures

`GET /api/v1/public/models` returns `related_pricing.entries[]` per model.
`ModelCatalogPricingEntry.SetCatalogGroups(model, groups)` builds the public
view of active, non-exclusive groups for that channel.

## Contract

Only an entry's own groups may contain `request_pricing`:

```json
{"rate_multiplier":0.8,"per_request_price":null,"intervals":[{"tier_label":"2K","per_request_price":0.2}]}
```

Prices are pre-multiplier USD per call. Match the group model rule first;
otherwise apply image size overrides to channel tiers. An independent image
rate replaces the generic rate. Never expose raw group configuration or copy
entry quotes into the union of groups.

## Validation and Errors

| Input | Display |
| --- | --- |
| No quote object on an older API | Same entry's channel tiers and generic group rate |
| Missing tier price | Applicable default, or unavailable if absent |
| Explicit zero rate | Zero price for a known unit price |
| No eligible public group | Base price only |

## Cases

Normal: 2K at $0.20 times 0.8 is $0.16. Flat: a channel default still
applies when a group adds a 4K price. Invalid: two equally priced labels
must not collapse into one token range.

## Tests

Run the Go service and repository `TestModelCatalog` tests for filtering,
precedence and response scope. Run `ModelMarketplaceView.spec.ts` for
minimums, effective rates, free filtering and mixed token/per-call models.

## Wrong vs Correct

Wrong: multiply the lowest channel price by the lowest union group rate.
Correct: compute unit price times effective rate within each eligible group
and tier, then take the minimum of those complete quotes.
