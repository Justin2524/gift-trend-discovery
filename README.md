# Gift Trend Discovery

A privacy-conscious, evidence-based, human-in-the-loop gift trend research toolkit.

简体中文：人工整理礼物趋势证据，归一化、去重并复核；不会自动操作第三方平台。

## What it is

A standalone Node.js/TypeScript tool that turns small, structured observations
into a local Markdown review queue. It is not a general-purpose scraper,
private API client, login automation tool, anti-bot bypass tool, or autonomous
social platform crawler. An experimental permission-gated public-page acquisition
framework is included, with **no enabled or approved automatic sources**.

## Why

Signals are scattered across AI assistants, public rankings, social discussions
and trend indicators. This tool supports the workflow:

Raw observations → minimized evidence → normalized concepts → scored evidence → reviewed trends.

Trend confidence is not a recommendation score for a particular recipient.
Nothing is automatically imported into a catalog.

## Supported manual sources

- Taobao AI
- Xiaohongshu AI
- WeChat public articles
- Public ranking pages
- Tieba
- Bilibili
- Baidu Index

All these source adapters use `acquisitionMode: manual`. You read the source,
select a useful generic gift concept, and enter a brief factual summary.
The tool does not log in, open apps, invoke their AI assistants or fetch manual URLs.
Generic public article, community and personal observation providers are also available.

## Evidence lifecycle

`discovered → observed → validated`, with separate `rejected` and `catalogCandidate` review outcomes.

- A single AI observation is at most discovered; repeated observations across qualifying cycles can become observed.
- Multiple independent AI platforms can support observed, never validation by AI alone.
- Validation requires independent hard evidence or qualifying persistence with cross-source hard corroboration.
- Duplicate prompts, reposts and shared origins are not independent evidence.
- Fad signals are rejected, including when another source calls the same concept seasonal.
- Existing gifts can receive trend status without becoming new catalog candidates.

## Scoring

Confidence combines reliability, evidence strength, source independence, recency,
cross-cycle persistence, cross-source type diversity and gift relevance.
Weights are deterministic; source-quality claims entered by a human are not
independently verified. See [the evidence model](docs/evidence-model.md).

## Installation

Requires Node.js 22 or newer and npm. From this project directory:

```sh
npm ci
npm run typecheck
npm test
npm run build
```

`npm install` also works for development; `npm ci` reproduces the lockfile.
The CLI uses compiled JavaScript from `dist/`. Rebuild after changing TypeScript.

## Quick Start

Run the complete isolated **synthetic** workflow:

```sh
npm run example
```

It exercises import, list, review and export using a temporary directory and a
fictional two-item catalog, then deletes only that temporary directory. It shifts
fixture dates to the current day so results stay reproducible over time.

To inspect saved outputs, these POSIX-shell commands use an ignored local workspace:

```sh
export GTD_DATA_DIR="$PWD/workspace"
export GTD_CATALOG_FILE="$PWD/examples/catalog.synthetic.json"
npm run manual:import -- examples/sample-input.json --synthetic
npm run manual:list -- --synthetic
npm run manual:review -- --synthetic
npm run manual:export -- --synthetic
```

The checked-in input is dated September 2026. It intentionally becomes stale
outside the evidence window; use `npm run example` for an always-current demo.
The review/export commands print the local output location. Never commit those files.
The example catalog is fictional and is used only because you explicitly selected it.

For interactive input, run `npm run manual:add -- --synthetic` in a terminal and
enter fictional observations. The CLI shows normalization and catalog matching,
then requires `yes` before saving. See [input schema](docs/architecture.md#input-and-catalog-boundaries).

For real manual research, use a separate data directory, unset the example catalog
(or provide your own local catalog), and omit `--synthetic`. Do not relabel fixtures
as real data. With no catalog selected, existing-gift matching uses an empty catalog.

## Fixed Prompts

Run `npm run manual:prompts` or read [the versioned prompt set](prompts/README.md).
Copy a prompt into an assistant yourself, read the result, and enter only a
useful generic concept plus a short summary. Never archive the full answer.
The eight v1 prompts focus on mainland China, with budget and audience variants.
The input schema currently accepts region `CN`; this is not a worldwide trend database.

## Privacy & responsible sourcing

Collect minimum necessary evidence. No personal information, login automation,
CAPTCHA bypass, private APIs, proxy circumvention, full article storage, or full
AI-response archival by default. Full-response fields are rejected. Respect
source terms and applicable law. Manual URL provenance is not permission to crawl.

Pattern-based PII checks cannot guarantee detection of every identifier: review
inputs and exports yourself. Keep local data private. See
[privacy and sourcing](docs/privacy-and-sourcing.md) and [SECURITY.md](SECURITY.md).

## Synthetic Example

10 inputs → 7 normalized evidence items → 3 duplicate rejections.

| Concept | Independent sources | Confidence | Result with fictional catalog |
| --- | ---: | ---: | --- |
| 收藏卡牌 / Collectible cards | 3 | 75 | New catalog candidate |
| 降噪耳机 / Noise-cancelling headphones | 3 | 75 | Existing gift, validated |
| 机械键盘 / Mechanical keyboards | 1 | 29 | Existing gift, discovered |

**This example does not represent real-world platform trend data.**

[Input](examples/sample-input.json) · [Path-free output](examples/sample-output.json).
Brand aliases illustrate normalization only; they do not imply affiliation,
endorsement, current price or real trend popularity. The starter lexicon has five
concepts. Unknown or ambiguous labels are rejected; expand the lexicon deliberately.

## Scheduler and automatic-source boundary

`npm run scheduled -- --dry-run` checks the automatic cadence without writes or
network access. The macOS scheduler framework checks daily at 09:00 local time,
with a 14-day cadence after a successful automatic run. Manual actions never move
that clock. Reports include optional manual-cycle reminders; no platform is opened.

Nothing is installed automatically. Explicit `npm run schedule:enable` installs a
user-level macOS LaunchAgent; `schedule:status` and `schedule:disable` inspect/disable
it. Build first, use a persistent project/Node location, and use the default data
location for scheduling. See [architecture](docs/architecture.md#scheduler).
On other operating systems the manual CLI works; LaunchAgent commands are unsupported.

## Project status

**Early-stage / v0.1.0.** Manual Intelligence Ingestion is available.
Automatic platform acquisition is intentionally not included unless explicitly
permitted; this distribution's automated registry is empty. No GDELT or open-data
adapter is included. No recommendation engine or production catalog is bundled.
No hosted service, dashboard, telemetry or platform credentials are required.

## License

[MIT](LICENSE), Copyright (c) 2026 Justin Lin.
