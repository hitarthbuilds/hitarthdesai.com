---
title: "Immutable Forecast Snapshots: How SeerFlow Makes Every Cash Forecast Replayable"
seoTitle: "Immutable Forecast Snapshots & Data Lineage in SeerFlow | Hitarth Desai"
description: "Inside SeerFlow's forecast pipeline: why cash forecasts never read live provider tables, how an immutable, checksummed input snapshot with source lineage makes every run replayable, and how freshness and coverage become an explicit confidence score."
excerpt: "A cash forecast is only as trustworthy as the data it was computed from — and that data changes every minute. SeerFlow freezes it first: every forecast run points at an immutable, checksummed snapshot that records exactly which records it used, how fresh they were, and where the opening cash came from."
slug: immutable-forecast-snapshots-seerflow
date: 2026-12-06
tags:
  - SeerFlow
  - system architecture
  - data lineage
  - fintech
  - forecasting
  - reproducibility
  - AI systems engineering
canonical: https://hitarthdesai.com/blog/immutable-forecast-snapshots-seerflow/
---

In an [earlier post](/blog/ai-explains-backend-computes-seerflow/) I described the rule at the centre of [SeerFlow](https://seerflow.in), the cash-flow intelligence platform I'm building for Indian D2C brands: **AI explains, the backend computes.** No model ever originates a financial number.

That rule raises an obvious next question. If deterministic services own the numbers, what makes *those* numbers trustworthy? Determinism alone isn't enough. A perfectly deterministic forecast computed from data that changed halfway through, or that nobody can reconstruct a week later, is still unauditable.

This post is about the piece of SeerFlow that answers that question: the **immutable forecast input snapshot**.

## The problem: live data is a moving target

A D2C brand's cash position is assembled from a dozen sources that never sit still. Payment gateways post settlements. Couriers remit cash-on-delivery in batches, days late. Marketplaces pay out on their own schedules. GST, supplier payables and ad commitments land as obligations. Webhooks arrive out of order, polling syncs catch up hours later, and someone uploads a CSV on Tuesday that backfills last month.

If the forecast engine reads those live tables directly, three things go wrong:

1. **Runs aren't reproducible.** Re-running "last Monday's forecast" gives a different answer, because last Monday's inputs no longer exist.
2. **Explanations drift.** The AI layer explains a forecast using the numbers it can see *now*, which may not be the numbers the forecast used.
3. **Debugging is guesswork.** When a founder asks "why did you say I'd be short on the 14th?", there's no artefact to point at.

So one of SeerFlow's hard architectural invariants is simple to state: **forecasts never read directly from live provider tables.** Every forecast run must reference an immutable `forecast_input_snapshot`.

## The pipeline

Forecasting is a strict, one-directional pipeline:

1. **Ingest.** Provider data enters through signed webhooks, polling syncs or CSV imports.
2. **Normalise.** Provider adapters turn raw payloads into internal order, shipment and settlement facts. Business logic never sees a provider's raw shape.
3. **Derive.** Financial truth services (ledger, bank balances, payout ageing, obligations) compute money facts from the normalised entities.
4. **Freeze.** A snapshot service collects everything a forecast needs and persists it as one immutable row.
5. **Assemble.** An input assembler, the *only* allowed path into the forecast service, converts the snapshot into dated inflow, outflow and risk maps.
6. **Project.** The forecast service runs a deterministic projection and persists a `forecast_run` that points back at the snapshot.

The important property is the narrow waist at step 5. There is exactly one door into the forecast engine, and it only accepts snapshots. You can't accidentally build a forecast feature that peeks at live data, because the type signature doesn't allow it.

## What goes into a snapshot

A snapshot is not just "the numbers". It's the numbers plus enough metadata to defend them:

- **Money inputs**: opening cash, bank balances, COD exposure, expected marketplace payouts, supplier and GST liabilities, ad commitments, risk adjustments, and daily historical inflows and outflows. Every amount is stored as integer paise. No floats ever touch money.
- **Source lineage**: the IDs of every record that contributed: bank balance snapshots, shipments, marketplace payouts, obligations, payables, GST records, ad commitments, the shipments that carried a risk adjustment, and the provider sync statuses consulted.
- **Provider freshness**: for every bank account and provider connection, when it last synced successfully and how old that data was at snapshot time.
- **Assumptions and model version**: what the projection assumed, and which forecasting model consumed it.
- **A checksum**: a SHA-256 over the canonically serialised payload and lineage (sorted keys, so the hash is stable).

The checksum matters more than it looks. It turns "we think nothing changed" into a cheap equality check. Two runs with the same checksum had byte-identical inputs. If a run's output ever looks wrong, the first question (*was it the data or the model?*) is answered immediately.

## Freshness is a number, not a vibe

Stale data is the most common silent failure in a financial dashboard. A gateway token expires, syncs quietly stop, and the forecast keeps rendering confidently from week-old settlements.

SeerFlow makes staleness explicit. Every source gets a freshness score on a 0–10,000 integer scale (basis points), stepped by age: full marks under an hour, then decaying through six hours, a day, three days and a week. The snapshot records the **worst** age across sources (the honest headline) and the **mean** score.

That freshness score then feeds a **confidence score**, weighted 60% freshness and 40% coverage. Coverage asks whether the snapshot actually has a bank balance, transaction history, known obligations and payout data. A forecast built from fresh gateway data but with no obligations on file will say so, in its own confidence number, before anyone reads the chart.

This is the same idea I keep returning to in [confidence scores for LLM extraction](/blog/confidence-scores-llm-extraction/): a system should report how much it knows, not only what it computed.

## "Unknown" is not "zero"

The subtlest decision in the snapshot is where **opening cash** comes from, and it's recorded in the lineage.

The gold standard is a verified bank balance: an available-balance snapshot that is recent, has sane timestamps and comes from distinct accounts. But most early-stage D2C brands never connect a bank. Their working cash is effectively whatever their payment gateways and couriers have settled to them recently.

So SeerFlow supports two provenances, and the lineage says which one a run used:

- **Bank-backed** opening cash, from verified balance snapshots. Only these runs can trigger cash-gap alerts or be used for bank backtests.
- **Gateway-backed** opening cash: net payouts settled over the trailing 30 days. Useful for modelling and safe to show, but never presented as cash currently in the account.

And there's a guard that's easy to skip and painful to get wrong. A gateway-backed run needs **at least one recorded payout**. With none, opening cash is *unknown*, not a confirmed ₹0. A forecast that silently treats missing data as zero will cheerfully tell a founder they're broke, or worse, that they're fine. Older runs that can't prove their payout count stay hidden until the nightly rerun regenerates them.

These checks are pure functions over the lineage. Whether a forecast may be shown, whether it may alert, and whether it may be backtested are decided from the snapshot's recorded provenance, not by re-querying live state.

## Reconciliation follows the same discipline

The reconciliation layer that flags money problems is built the same way: small, pure, deterministic functions that return an exception candidate with an integer paise delta and the evidence behind it. A few examples:

- **Settlement net mismatch**: gross minus fees minus deductions doesn't equal the net that landed. The delta is the exact discrepancy.
- **Duplicate settlement**: the same external reference appears more than once. The delta is the overpaid amount.
- **Late COD remittance**: a delivered shipment's cash hasn't arrived by the expected remittance date.
- **Refund not credited**: an order is refunded, but the money movement never shows up.

No model decides whether ₹4,312.50 went missing. Arithmetic does, and the result carries the IDs needed to prove it. The anomaly-detection models I mentioned last time sit *alongside* this layer, catching patterns that rules can't express. They add signals; they don't overrule the arithmetic.

## Why this is worth the ceremony

Snapshotting every forecast costs storage and a bit of latency. In return:

- **Every forecast is replayable.** Load the snapshot and re-run the projection, and you get the same answer, bit for bit.
- **AI explanations are grounded in a fixed artefact.** The guardrail from the last post checks the model's prose against the snapshot the forecast actually used, not against whatever the database says now.
- **Model changes are testable.** A new forecasting model can be shadow-run against historical snapshots and compared run-for-run, with the inputs held constant.
- **Trust is inspectable.** "Why did you say that?" has a concrete answer: these records, this fresh, this opening-cash source, this confidence.

The general lesson goes well beyond fintech. **If users will act on a computed result, freeze its inputs first.** Give the freeze an identity (a checksum), a memory (lineage) and an honesty signal (freshness and confidence). Then make it the only door into the computation. Reproducibility is something you design into the architecture. Testing after the fact won't give it to you.

Next in this series: the provider-ingestion layer, and how SeerFlow normalises a dozen gateways, couriers and marketplaces into one set of facts without letting any provider's quirks leak into business logic.
