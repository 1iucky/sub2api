# Execution

- [x] Trace catalog, public group availability, price overrides and multiplier rules. Review the agreed card, detail and billing boundaries.
- [x] Add scoped backend group quotes and repository/service tests. Verify no raw group configs or unrelated models reach the response.
- [x] Implement shared price rows, token separation, localized card and drawer views. Test tiers, flat pricing, zero/missing values, group overrides, multiple channels and mixed models.
- [x] Focused Go service, repository and handler tests and go vet passed. Marketplace, monitor and i18n Vitest (17 tests), vue-tsc --noEmit and scoped ESLint passed via local binaries.
- [x] Checked /models on 1440px and 375px in Chromium with mocked API data, reviewed the diff and ran git diff --check. The backend on 8080 was unavailable; no live PostgreSQL or billing verification.
