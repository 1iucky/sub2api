# Marketplace image quotes

Extend the existing catalog read path only. Keep each channel entry intact. For image/per_request entries, resolve public group quotes from existing group columns in the current group lookup; avoid adding per-tier/group queries. Only eligible, non-exclusive active groups on a matching platform or composite platform contribute. Do not serialize raw model pricing or settings. Reuse billing lookups for model overrides, image size prices and independent rate precedence. No user-specific modifiers.

Attach an optional request_pricing to each eligible entry.groups[]: {rate_multiplier, per_request_price, intervals: [{tier_label, per_request_price}]}. These are effective pre-multiplier USD prices, not amounts already multiplied. Keep the top-level group union generic. No token API changes. An older API without this object can use entry-level prices and the same entry's generic group rate. Keep custom tiers and sort order; distinguish a missing price from a zero multiplier.

Derive card and drawer data from one set of rows. Separate token entries before token aggregation. Show base and group columns by tier, using the group-specific base and multiplier exactly once. If a group overrides a base, make the effective base inspectable. Keep the minimum tied to a real column, not a product of unrelated minima. Use a localized flat/default row for non-tiered rates. Confine horizontal overflow to the comparison table on mobile.

Risk: public group prices are not individualized invoices. Do not expose private groups or unrelated group rules. Deployment is additive; revert the UI and optional quote field independently, with no data changes.
