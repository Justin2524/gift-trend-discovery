# Contributing

Fork the repository, create a branch, make a focused change, run `npm ci`,
`npm run typecheck`, `npm test`, `npm run build` and `npm run example`, then open
a pull request explaining the behavior and verification.

Use fictional fixtures and keep runtime data out of Git. Do not add application
catalog datasets, recommendation engines, credentials or platform transcripts.

Every new data-source adapter must declare its acquisition mode, respect source
terms, avoid authentication circumvention and CAPTCHA bypass, and collect no
unnecessary personal data. Manual sources must remain network-free. An automatic
source needs documented permission, strict host/path bounds, robots checks,
request budgets, cooldowns and tests demonstrating fail-closed behavior.

Keep scoring deterministic and transparent. Preserve source independence,
product-local statistics, fad rejection and the separation between trend
confidence and recipient recommendations.
