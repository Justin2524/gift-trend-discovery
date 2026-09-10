# Architecture

The standalone boundary is Node.js plus public npm dependencies: `htmlparser2`
for the permission-gated parsing framework, and TypeScript/Node types for development.
No application code, production gift dataset, private packages or recommendation
engine is required. All imports resolve within `src/`, Node built-ins or these packages.

## Flow

Manual CLI → strict input validation → concept normalization → local evidence store
→ shared provenance clustering and scoring → Markdown review and structured export.

- `src/manual/`: providers, prompts, validation, cycle state, CLI and persistence.
- `src/catalog/`: small research lexicon, optional local catalog and matching.
- `src/trend/`: independent groups, reliability and review thresholds.
- `src/review/`: Markdown output.
- `src/fetch/`, `src/extract/`, `src/config/`: permission-gated framework; empty registry.
- `src/scheduler/`: due checks and optional macOS job.
- `tests/`: synthetic offline regressions; `examples/`: fictional public samples.

## Input and catalog boundaries

Manual JSON envelope: `schemaVersion: "gift-trend-discovery.manual-intelligence.v1"`,
`synthetic: boolean`, `evidence: [...]`. See `examples/sample-input.json` for working
records. Each record requires provider, matching sourceType, sourceLabel,
observedAt, region (`CN`), claimType and one rawGiftLabel. AI additionally requires
a known queryTemplateId. Articles/rankings require a public sourceUrl, publisher
and publishedAt. Community observations require sourceUrl. Search trends require
period (`14d`, `30d`, `90d`). Notes are limited to 180 characters; labels to 80.
Only known keys are accepted. No raw-response, article-body or transcript fields.

Optional fields include trendDirection, trendNature, occasion, interests,
priceBand, sourceBasis, rank, quantitative, reportName and originUrl. Dates are
ISO days or full UTC timestamps and cannot be future observations. Quantitative
claims use metric sales/orders/transactions/demand, exact changePercent and
period 14d/30d/90d/yearOnYear/monthOnMonth. Do not invent numbers.

Imports allow 1–200 rows and 256 KiB; the manual store is bounded to 2,000 records
and 4 MiB. Exports are complete structured summaries, not a guaranteed single-batch
backup import once those import limits are exceeded. Split larger exports deliberately.

`GTD_CATALOG_FILE` selects an optional local JSON file (at most 1 MiB / 2,000 items).
Without it the catalog is empty. Envelope: schemaVersion 1, synthetic boolean,
gifts array. A gift has id, family, name, nameZh, aliases, category, interests,
purposes, minPrice and maxPrice; extra keys, duplicate IDs and invalid values fail.
See `examples/catalog.synthetic.json`: its two entries were authored solely as
fictional examples. `synthetic` is a catalog declaration; evidence isolation is
controlled separately by `--synthetic`. Never use the example catalog as a real inventory.

The starter research tags are music, tech-gadgets, collectibles, games (prefixed
`tag-interest-`) and practical-support, celebrate, comfort (prefixed `tag-purpose-`).
The five starter concepts and estimated CNY price bands are a research vocabulary,
not inventory or live prices. Additional catalog families can extend normalization;
review changes to vocabulary deliberately. The catalog is read-only.

## Local data

Default: `~/.local/share/gift-trend-discovery/`, independent of any other application.
Override with `GTD_DATA_DIR`. Relative environment paths resolve against the current
directory. Manual state is `manual/state.json`; synthetic commands use the separate
`manual/synthetic-workspace/` subtree. Exports/reviews remain beneath that root.
New data files/directories request private permissions (0600/0700). Atomic JSON
replacement and a shared process lock prevent overlapping writes. A stale lock
fails closed and requires inspection; do not blindly reset state.

## Scheduler

Optional user-level macOS LaunchAgent with a project-specific label. It runs the
compiled CLI at 09:00 local time and login, with a success-anchored 14-day cadence.
Failed/empty runs do not advance success. The empty registry makes no network calls.
Manual cycle buckets are separate fixed 14-day UTC intervals anchored September 7,
2026; pending/completed/skipped are optional workflow hints.

The scheduler pins the currently running Node executable and project location.
Run `npm run schedule:disable` and then `npm run schedule:enable` after moving
the project or changing Node installation or data location. An already loaded
job is not rewritten by enable alone. Never use a
transient directory. The job carries the chosen data root but does not inherit
optional catalog configuration; use the default empty catalog for scheduled runs
in this release. The scheduler is not installed or exercised against live services
by the synthetic workflow or tests.
