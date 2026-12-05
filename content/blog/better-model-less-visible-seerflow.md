---
title: "Better Model, Less Visible: Stale Prediction Contamination in SeerFlow"
seoTitle: "Better Model, Less Visible — Fixing Stale ML Predictions in Production | Hitarth Desai"
description: "How a new RTO model in SeerFlow was hidden by its retired predecessors: append-only prediction rows, read paths that ignored model_version, a cash forecast that double-counted risk, and the version-pinned reads and rescore-on-deploy job that fixed it."
excerpt: "We shipped a better-calibrated RTO model and it vanished from the dashboard. The old models' rows were still there, still being read, and still scoring higher. Here's how append-only predictions leaked into every surface, including the cash forecast, and what we changed."
slug: better-model-less-visible-seerflow
date: 2026-12-05
tags:
  - SeerFlow
  - MLOps
  - production AI
  - system architecture
  - data integrity
  - fintech
canonical: https://hitarthdesai.com/blog/better-model-less-visible-seerflow/
---

This series has one rule running through it: in [SeerFlow](https://seerflow.in), [AI explains and the backend computes](/blog/ai-explains-backend-computes-seerflow/). The backend [must not turn unknown into zero](/blog/unknown-is-not-zero-seerflow/), and the problem router [must not present a guess as a verdict](/blog/diagnosis-is-a-hypothesis-seerflow/).

This post is about a bug that broke the rule from an unexpected direction. Nothing invented a number. Every row was real. The problem was that the system read too many of them.

## The setup: RTO predictions

RTO (return to origin) is the cost Indian D2C brands feel most: a cash-on-delivery parcel goes out, the customer refuses it, and the brand pays shipping both ways and gets no money. SeerFlow scores each open shipment with an RTO probability and an expected loss. Those scores feed three things:

1. a **work queue** of the riskiest shipments to call or cancel,
2. a **pincode heatmap** and calibration backtest,
3. the **cash forecast**, as a risk adjustment on expected COD inflows.

Predictions live in one table keyed on `(tenant, brand, shipment, model_version)`. When a new model ships, it **inserts** its rows. Old rows stay. That's deliberate: keeping every version's output is what lets you backtest one model against another on the same shipments.

## What went wrong

Four read paths never filtered on `model_version`. They aggregated every model that had ever run.

When I measured it, the table held predictions from three models, and the one currently active accounted for only about a fifth of the rows. Roughly 79% of what every dashboard showed came from retired models.

### Impact 1: the better model couldn't reach the top of the queue

The work queue sorts by probability, highest first, with no version filter. The top eight cards all came from the oldest model, with scores dated days earlier.

The new model was **better calibrated**, so it was less extreme. Its highest score was well below the retired model's highest. As long as stale rows existed, the active model could not reach the top eight.

**Improving the model made it less visible.** You will not catch this with offline evaluation. The model was fine; the read path was wrong.

### Impact 2: the cash forecast double-counted risk

This one wasn't in the first audit. It turned up only when I traced every `select` against the predictions table instead of just the dashboard paths.

The forecast snapshot service sums `expected_loss` across predictions to build its RTO risk adjustment, and it read the same unfiltered set. Any shipment scored by two model versions was counted twice. Compared with a deduplicated read, the forecast **overstated RTO risk by about 21%**.

That matters more than a wrong card in a queue. The cash forecast is the number a founder uses to decide whether payroll clears next week. Every input to it was a real prediction, and the total was still wrong.

## The fix, part 1: reads pin a version

Each production read now filters on the **active** model version from the model registry:

| Call site | Before | Consumer |
| --- | --- | --- |
| work-queue listing | unfiltered | RTO work queue |
| hotspot aggregation | unfiltered | heatmap, hotspot table |
| backtest query | unfiltered | calibration backtest |
| forecast risk rows | unfiltered | **cash-forecast risk adjustment** |
| upsert lookup | filtered | write path (already correct) |
| registry count | filtered | per-version stats (already correct) |

The two correct call sites are telling. Both were written by someone who was thinking about versions at that moment. The four broken ones were written by someone thinking about the feature. So the fix also needs a test that fails when a new read path forgets the filter, not just patches to these four.

### Why "latest row wins" isn't enough

The obvious alternative is to dedupe to the newest prediction per shipment. It's tempting, but it mixes two different problems:

- **Superseded rows:** old-model predictions for shipments the new model has since scored. No production surface should ever read these.
- **Unrescored shipments:** shipments the new model hasn't reached yet. Under "latest row wins" they quietly fall back to the retired model's score.

Filtering on the active version removes the first problem and **exposes** the second. That's the right outcome: a view with fewer rows you can trust beats a full view padded with a retired model's output. It's the same idea as *unknown is not zero*, applied to models: a shipment the active model hasn't scored has no score yet, not the old model's score.

## The fix, part 2: rescore on deploy

Exposing the gap is only acceptable if the gap is short. Previously, shipments the new model hadn't reached kept old scores until the nightly full pass, so the exposure window lasted up to a day.

A small Celery task now runs twice an hour and drains the backlog:

- **Backlog is answered with counts.** "How many shipments has the active model never scored?" is two `COUNT` queries. When a brand has caught up, the task costs almost nothing and does no work.
- **Writes are idempotent.** Prediction writes upsert on the full key including `model_version`, so a retry overwrites instead of duplicating. That's what makes Celery's retry-with-backoff safe here. An integration test guards it.
- **One brand can't stall the fleet.** A brand that fails rolls back and is skipped, and each run processes a bounded number of brands.
- **Completeness is visible.** A read-only endpoint returns the same backlog counts, so the question "is what I'm looking at complete?" can be answered without database access.

Rolling out a new model now takes minutes to become fully visible instead of up to a day.

## What I'd tell anyone running append-only ML outputs

1. **Append-only writes need version-aware reads.** Keeping history is right. Letting every reader see all of it by default is not. Make the active-version filter the default query and require a deliberate opt-out for backtests.
2. **Calibration changes the ranking.** A better-calibrated model often produces less extreme scores. Any surface that sorts by raw probability across versions will favour the overconfident one.
3. **Trace consumers, not dashboards.** The worst instance of this bug wasn't on any ML screen. It was in a financial snapshot that happened to read the same table.
4. **Show the gap; don't fill it.** When the active model hasn't scored something, say so and close the gap quickly. Filling it with a retired model's answer hides the problem.

| Layer | What it must not do | What it does instead |
| --- | --- | --- |
| AI (Mimir) | invent a number | explain numbers the backend computed |
| Metrics backend | turn "unknown" into 0 | return `null` and say why |
| Problem router | present a guess as a verdict | rank hypotheses and name the evidence |
| ML predictions | let a retired model speak | pin reads to the active version and rescore the backlog |

*I'm building SeerFlow in public: cash-flow intelligence for Indian D2C brands, where every number on screen has to hold up when someone asks where it came from. If COD and RTO are eating your cash cycle, [take a look](https://seerflow.in).*
