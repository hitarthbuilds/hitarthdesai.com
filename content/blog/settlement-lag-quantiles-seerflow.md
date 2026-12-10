---
title: "Allowed to Say 'I Don't Know Yet': How SeerFlow Predicts When a Payout Lands"
seoTitle: "Settlement Delay Prediction with Empirical Lag Quantiles & a Scored Prediction Ledger in SeerFlow | Hitarth Desai"
description: "Inside SeerFlow's settlement-delay model: why a trained regressor was retired for per-provider empirical lag quantiles (median and P80), a minimum-history rule that shows 'unknown' instead of a guess, a rolling 60-payout window, and an immutable ledger that scores every prediction when the money actually arrives."
excerpt: "A D2C founder doesn't need a gradient-boosted model of payout delay. They need to know when the money will land, how late it could be, and whether that estimate has ever been right. SeerFlow's settlement-delay model is two quantiles, a minimum-history rule and a ledger that grades itself."
slug: settlement-lag-quantiles-seerflow
date: 2026-12-10
tags:
  - SeerFlow
  - system architecture
  - forecasting
  - fintech
  - machine learning
  - Python
  - PostgreSQL
  - AI systems engineering
canonical: https://hitarthdesai.com/blog/settlement-lag-quantiles-seerflow/
---

Yesterday's post on [reconciliation](/blog/reconciliation-exceptions-seerflow/) ended with a promise: how [SeerFlow](https://seerflow.in) predicts when a settlement will actually land, and why the model is allowed to say "I don't know yet."

For an Indian D2C brand, "when does the money arrive" is most of the cash-flow question. Razorpay says T+2, a marketplace says weekly, and the real date drifts with holidays, reserves, bank cut-offs and whatever the provider is doing that month. A founder deciding whether to pay a supplier on Friday needs two dates: when the payout will *probably* arrive, and how late it *could* be.

This post is about how SeerFlow produces those two dates, and about the more sophisticated model it replaced.

## The model I retired

The first version of settlement-delay prediction had all the trappings of machine learning: a trained histogram gradient-boosting regressor, a feature pipeline, a model registry, metrics on a validation set.

It had one problem. With no real payout history to train on at the time, it had been trained on a public parcel-delivery dataset as a stand-in for payout delay. The metrics were real; they just measured how well it predicted something else. Before it, a hand-weighted scorecard had a different flaw: one of its terms was SeerFlow's own reconciliation backlog, so payouts *we* hadn't matched yet showed up as days of *provider* delay.

Both are gone. The trained artifact still sits on disk, and the model registry has an explicit deny-list so it can never be registered or served, whatever its metadata claims:

```python
#: Models whose trained artifact must never be served, whatever its
#: metadata claims.
_ARTIFACT_NEVER_SERVED = frozenset({"settlement_delay"})
```

Deleting the file would have been tidier. A guard in code is harder to undo by accident, and the comment beside it explains why to whoever reads it next.

## Lag is one subtraction

The replacement starts with a definition, not a model:

```
lag = (brand-local day the payout reached the merchant)
      − (day the provider said it would)
```

Negative means early. Whole days, computed in the brand's own time zone, because a payout that lands at 00:30 IST on Tuesday is a Tuesday payout to the founder even though it's Monday in UTC.

Two choices in that definition matter more than they look:

- **Arrival is the only thing that counts.** A payout contributes the moment it has an arrival timestamp, whatever status the matcher left on it. SeerFlow's own reconciliation state has no way into the number any more.
- **"Pending" is defined once.** A payout is pending only if it has no arrival date *and* isn't in a closed state (paid, settled, failed, reversed and so on). A payout marked paid but missing its date isn't "still on its way"; it's a data-health problem, handled elsewhere.

## The estimate is two quantiles

For each provider, the estimate is just the empirical distribution of those lags:

- **Median** → the expected date. Half of this provider's payouts arrived within this many days of their promised date.
- **P80** → the "could be as late as" date. Four in five arrived within this.

Quantiles are nearest-rank, so they are always a lag that actually happened:

```python
def nearest_rank(ordered: list[int], quantile: float) -> int:
    """The smallest value at least `quantile` of `ordered` (sorted) are within."""
    rank = max(math.ceil(quantile * len(ordered)), 1)
    return ordered[rank - 1]
```

No interpolation, no weights, no features. Every number on the screen can be explained in one sentence, and the API returns that sentence alongside the number: "Half of this provider's payouts arrived within 2 days after their date", "4 in 5 arrived within 4", "measured on 37 paid-out payouts".

That explanation isn't decoration. It's what the AI assistant reads when a founder asks "when is my Flipkart money coming?" The assistant explains; the backend computes. Same [guardrail](/blog/ai-explains-backend-computes-seerflow/) as everywhere else in the product.

## Ten payouts or no date

Below `MINIMUM_MATCHED_PAYOUTS = 10` arrived payouts, a provider's delay is **unknown**, and SeerFlow shows no date at all.

The number isn't arbitrary. With nearest-rank quantiles:

- With **5 or fewer** payouts, the P80 is simply the largest lag ever seen.
- With **6 to 9**, it rests on one or two payouts.
- With **10**, the P80 is the 8th lag, so two later payouts sit above it, and a single unusually late payout can't set "could be as late as" on its own.

An unknown provider still appears in the response, with how many payouts it has and how many it needs. "Cashfree: 6 of 10 payouts measured" is more useful than a confident date built on six data points, and it tells the founder exactly what will change the answer.

The same rule applies to which providers get rows at all. An earlier version filled in Amazon and Flipkart as placeholders for brands that had connected neither, and produced risk for money that was never coming. Now a provider only appears if the brand has payouts from it or has connected it.

## A rolling window, not all of history

Only a provider's latest **60** arrived payouts count. Settlement cycles change: a gateway moves a merchant from T+3 to T+1, a marketplace changes its payout day. With all of history in the window, the old cycle would dominate the estimate for months. With 60, a change shows within weeks.

Sixty is about two months of a daily gateway's payouts, or a year of a weekly marketplace's. One constant gives each kind of provider a sensible memory without a per-provider setting.

## Every prediction gets graded

A prediction service that never checks itself is asserting accuracy, not measuring it. So every distinct call goes into an append-only `settlement_delay_ledger`:

- **One row per distinct call.** The unique key *is* the call: payout, method version, promised date, predicted date, latest date. A rerun that predicts the same thing writes nothing. New history that moves the date adds a row.
- **Recorded predictions are immutable.** An ORM guard blocks changes in Python, and a PostgreSQL `BEFORE UPDATE` trigger blocks them in the database, so a bug or a hand-written `UPDATE` can't rewrite what was predicted.
- **Scoring happens exactly once.** When the payout arrives, the row gets `actual_settled_date`, `error_days` and `within_latest`. After that, the trigger refuses any further change: a scored prediction is final.
- **Concurrent runs are expected.** Two workers can make the same call at once. The insert runs in a savepoint, the unique constraint decides the winner, and the loser's `IntegrityError` doesn't poison the rest of its run.
- **No foreign keys.** A payout that's deleted or re-imported later leaves its record behind, and the record never blocks a tenant's data erasure.
- **Demo data never counts.** Calls on synthetic payouts are tagged as such and excluded from every quality figure.

Each run **scores before it predicts**, so a payout that landed since the last run closes its open calls before any new estimate is made.

## Confidence is measured, not ramped

Quality is computed per provider from each payout's **first** call, the one made furthest ahead. A payout re-predicted ten times as it approached counts once, at its hardest.

From those first calls, SeerFlow reports the median and mean absolute error in days, and the share of payouts that arrived by their P80 date. That last figure *is* the confidence score shown to the user. If the "could be as late as" date held for 84% of a provider's payouts, confidence is 84.

Until a provider has at least ten scored predictions, confidence is **zero**, labelled "not yet scored". Not a ramp that climbs with sample size, and not a default 70 that looks reassuring. Zero, and a reason.

## The current view stays small

Next to the ledger sits `settlement_delay_predictions`, the current view: one row per pending payout, rewritten every run, which the dashboard and the assistant read.

At the end of each run, rows for payouts that have arrived, or whose provider has dropped back to unknown, are deleted. The view shows a date only while it has one to show. If a payout is still missing after its P80 date, its row carries `pastLatestDate: true`, and that's the point at which a founder should start asking the provider questions.

## What I'd take from this

If you're predicting arrival times for money, parcels or anything else people plan around:

1. Check what your model was actually trained on before you check its metrics.
2. Keep your own pipeline's state out of the thing you're predicting.
3. Start with empirical quantiles. Median and P80 are explainable, robust and hard to beat on small data.
4. Set a minimum history and show "unknown" below it, along with what would make it known.
5. Use a recent window so a changed cycle shows quickly.
6. Write every prediction to an immutable ledger and score it when the truth arrives.
7. Grade each target on its earliest prediction, not its last.
8. Derive confidence from measured coverage, and show zero until you've measured it.

The retired regressor was the more impressive piece of engineering. The quantiles are the more honest one, and they get more accurate every time a payout lands.

Next in the series: how these lag estimates flow into the cash forecast, and how SeerFlow keeps an "unknown" provider from quietly becoming a zero in the runway number.
