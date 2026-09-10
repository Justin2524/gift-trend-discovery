# Evidence model

Evidence records identify provider, acquisition mode, observation/publication date,
canonical gift concept, provenance, direction and derived quality. Raw labels are
replaced with the generic concept; at most three authored brand examples remain.
Prompt variations on one AI platform are one source family.

## Manual quality

| Basis | Tier | Weight | Strength |
| --- | ---: | ---: | --- |
| Official sales ranking / exact quantified data | 1 | 1.0 | strong |
| Major media / industry research | 2 | 0.8 | medium |
| Recent independent AI consensus | 3 | 0.6 per AI family | weak, supporting only |
| Single AI / public article / qualitative search trend | 4 | 0.4 | weak |
| Community / personal observation / unknown / personal blog | 5 | 0.2 | weak |

Source basis is a human assertion, never verified by the tool. Strong ranking claims
require a ranked position; quantified authority requires exact supplied numbers.
AI and community rows cannot upgrade themselves with an official source basis.
No numbers are inferred from qualitative search trends.

## Independence and time

Groups merge transitively by platform, publisher, hostname (when manual evidence
is present), report, origin URL and statistics. Empty publishers are not fabricated.
Equivalent Chinese/English statistics merge conservatively by concept, metric,
period and value in mixed reviews. Coincidental identical statistics may undercount
sources; this is not perfect syndication detection. Quality and conflicting growth
are evaluated only for the candidate's own concept.

Evidence must have a date within 90 days. Recent AI consensus uses a 30-day window.
Manual persistence requires the same provider in consecutive 14-day cycle buckets,
observations 14–28 days apart and consistent rising/stable direction. Re-entering
an old publication is insufficient: fresh distinct articles/reports/statistics
are required. Opposing rising/falling claims block validation.

## Review thresholds with manual evidence

- discovered: a single weak observation.
- observed: at least two independent families or qualifying persistence.
- validated: one strong family plus independent corroboration; or three independent
  medium-or-strong families; or persistence plus two families and non-AI hard evidence.
- catalogCandidate: validated, new rather than existing/near duplicate, a meaningful
  mapped gift type with interests, purposes, estimated price range and gift context.
- rejected: fad, near duplicate, stale evidence or missing gift/model relevance.

AI alone never validates, including across many cycles. Fad rejection takes
precedence over seasonal labels. Existing gifts retain trends without being added.

Mixed/manual confidence is capped at 100: recency 10, summed family reliability 20,
independence 20, strongest evidence 15, persistence 15, source-type diversity 10,
gift relevance 10. Reliability is ten times summed maximum family weights capped
at 20; independence is 5 per group capped at 20. Strength contributes 15/8/2 for
strong/medium/weak; type diversity contributes 5 per additional type capped at 10.
Recency is 10 within 30 days, 5 within 90. Persistence and gift relevance are binary.
The score explains evidence support, not a calibrated probability.

The retained automatic-only framework uses a separate legacy score (20 recency,
30 independence, 10 frequency, 15 quantified growth, 15 persistence, 10 relevance)
and thresholds: three sources, or authority growth plus corroboration, or two fresh
successful biweekly observations. There are no configured automatic sources in
this release; automatic test records are synthetic. Enabling future sources requires
reviewing both permission and the appropriateness of these thresholds.
