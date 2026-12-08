---
title: "One Set of Facts: How SeerFlow Ingests Gateways, Couriers and Marketplaces"
seoTitle: "Provider Ingestion, Adapters & Normalized Facts in SeerFlow | Hitarth Desai"
description: "Inside SeerFlow's provider-ingestion layer: one adapter contract for nearly twenty payment gateways, couriers, storefronts and ad platforms, integer-paise normalized schemas, row-level validation, deferred Retry-After, ordered courier status classification and alerts for sources that go quiet."
excerpt: "Every payment gateway, courier and marketplace speaks its own dialect, and most of them change it without telling you. SeerFlow's rule is that none of those dialects reach business logic. Adapters translate, validation counts what it drops, and a source that goes quiet is treated as a fault, not a calm day."
slug: provider-ingestion-normalized-facts-seerflow
date: 2026-12-08
tags:
  - SeerFlow
  - system architecture
  - data engineering
  - integrations
  - Python
  - fintech
  - AI systems engineering
canonical: https://hitarthdesai.com/blog/provider-ingestion-normalized-facts-seerflow/
---

This is the post I promised at the end of [the signed edge relay](/blog/signed-edge-relay-seerflow/): how [SeerFlow](https://seerflow.in) takes data from payment gateways, couriers, storefronts, marketplaces and ad platforms and turns it into one set of facts the forecast engine can trust.

It's the layer where most of the real bugs live. Not because the code is hard, but because every provider has its own idea of what an order, a payout or a "delivered" parcel is, and those ideas change without notice.

## Three doors in, one shape out

Data enters SeerFlow three ways:

1. **Signed webhooks** for providers that push events.
2. **Polling syncs** run as background jobs for providers that have to be asked.
3. **CSV and workbook imports** for marketplaces and tools whose settlement data only exists as a downloaded report.

Whatever the door, the data goes through a provider **adapter**, and the adapter's only job is to emit normalized facts: orders and line items, shipments, settlements and their line items, refunds, marketplace payouts and ad spend. Two rules from the architecture doc sit above everything else:

- **Provider payloads are normalized before business logic sees them.**
- **Forecasts never read directly from live provider tables.** Raw payloads are kept as audit evidence, not as financial truth.

That second rule is what makes the [immutable forecast snapshots](/blog/immutable-forecast-snapshots-seerflow/) possible. A snapshot is built from normalized facts, so a replay months later doesn't depend on what some provider's API happens to return today.

## One contract, nearly twenty adapters

Every integration implements the same abstract `ProviderAdapter`: validate credentials, report health, and sync orders, shipments, settlements or ad spend for the resources it supports. A registry maps each provider enum to its adapter, and asking for one that isn't registered is an error, not a silent no-op.

Today the registry covers Shopify and WooCommerce, gateways like Razorpay, Cashfree, PayU, PhonePe and Easebuzz, couriers and aggregators like Shiprocket, Delhivery, DTDC, NimbusPost, iThink, Shipway, Bigship and Shadowfax, Meta and Google ads, and CSV uploads. Marketplace settlement reports come in through workbook importers.

The contract also carries a few flags that exist because of specific failures:

- **`can_poll`.** Some providers are webhook-first and can be connected without API keys. Without this check, the connect flow would schedule polls that are guaranteed to return zero rows and then record them as successful syncs.
- **`cursor_wraps`.** Some feeds walk newest-first and wrap back to page one. Page one of such a feed *always* contains orders whose storefront copy hasn't synced yet, so if the engine ever held that cursor waiting for a dependency, the feed would be pinned to its first page forever.
- **An explicit `done` on every page.** A quiet page that still advances by date and a finished restatement window can look identical. New adapters have to say which one it is instead of leaving the engine to guess from the cursor.

## Normalized schemas: integers, stable keys, and nothing extra

The normalized models are small Pydantic classes with a few non-negotiable choices:

- **Money is an integer number of paise.** Gross, discount, net, fee, deduction, COD amount, refund amount. No floats anywhere near a rupee.
- **Unknown fields are ignored.** Provider payloads grow fields constantly. The normalized model ignores what it doesn't know instead of failing, and the raw payload is kept separately for audit.
- **Every fact has a stable upsert key.** An order is `(provider, external_order_id)`. Ad spend is keyed as `campaign_id:YYYY-MM-DD`, so re-pulling a day restates it instead of double-counting it.
- **Quantities that can't be negative are strict.** Fulfilled and returned-sellable quantities are validated as non-negative integers, with no coercion from strings.

If you've read [schema drift is the silent killer of LLM pipelines](/blog/schema-drift-llm-pipelines/), this is the same idea in a different setting: pin the contract at the boundary so drift becomes a visible rejection, not a quiet wrong number.

## A bad row costs one row, and it gets counted

Providers send malformed rows. A missing amount, a date in the wrong format, a line item with no title. The naive options are both bad: fail the whole page, and one bad row blocks a thousand good ones; skip it silently, and a partial import looks like a complete one.

SeerFlow validates rows **one at a time**. Good rows go through. Every rejection is counted, and the first few distinct reasons are kept, as short as `orders items.0.quantity: field required`. Those counts travel with the page in a `SyncBatch`. If anything was rejected, the batch marks itself `PARTIAL` automatically, so no adapter can forget to.

The reasons are collected across every page of a run, and the Connections screen shows the first one on the "Last run" line. One courier was returning tracking for only about half of the AWBs it was asked about on every run. Before this change, finding that out needed server logs. Now the courier's own error and a sample of the AWBs it ignored are recorded on the run.

## Couriers: order of checks is the whole point

Courier statuses are free text, and this is where I found the most consequential bug in the layer. Couriers send statuses like `RTO DELIVERED` and `UNDELIVERED-2ND ATTEMPT`. Both contain the word "delivered". A naive `"delivered" in status` books a returned parcel and a failed delivery attempt as successful deliveries.

That isn't a cosmetic error. It inflates the delivered rate, hides return-to-origin losses, and, because settled outcomes become training labels for the RTO risk model, it teaches the model that returns are successes.

So there is one shared classifier, and the order of its checks is deliberate:

1. Anything mentioning RTO, RTS or return → **RTO**.
2. Cancelled → **CANCELLED**, but "cancellation requested" isn't final, so it's left alone.
3. Undelivered, undeliverable, not delivered → still **IN_TRANSIT**. A failed attempt hasn't settled yet, and calling it either way would inject a wrong label.
4. Lost or damaged → **LOST**.
5. Only then: delivered → **DELIVERED**.
6. Transit vocabulary (shipped, picked, hub, out for delivery…) → **IN_TRANSIT**.

A status nobody recognises falls back to `CREATED`, but it's logged once per courier and keyword. When a courier invents new vocabulary, it shows up in the logs the first time instead of quietly piling up in the wrong bucket.

## Retries with a budget, and Retry-After belongs to the scheduler

Provider HTTP calls go through one base client: a 20-second timeout, at most three attempts, exponential waits of one and two seconds. Only transport errors, 5xx, 408, 425 and 429 are retried. Everything else fails fast, and a revoked token or uninstalled app raises a separate auth error, so the UI asks the merchant to reconnect instead of retrying forever.

Two details matter more than the numbers:

- **The worst case is a function, not a guess.** The base module exposes the maximum wall time for one logical request, computed from the retry policy itself. Page-level work budgets are checked against that number, not against an assumption of one HTTP call per request.
- **A server-specified `Retry-After` isn't slept on.** If a provider says "come back in ten minutes", the in-process retry stops and the delay goes to the durable job scheduler, capped at a day. Sleeping inside a worker would blow the page budget and hold a worker hostage. Deferring respects the provider and keeps the queue moving.

This is the same discipline as [backpressure and retry budgets for LLM services](/blog/backpressure-retry-budgets-llm-services/): every retry has a ceiling, and the ceiling is known in advance.

## Silence is a fault, not a calm day

The hardest failures to notice are the ones that look like nothing happening. A gateway whose payout webhook was never switched on. A courier integration that has failed every run for two weeks. A marketplace report nobody uploaded this month. Each of these looks like a quiet business, not a broken pipe.

SeerFlow used to alert only on outright disconnects. Now a `provider_not_delivering` rule raises **one incident per account** when any of these is true:

- **Three or more** failed runs in a row.
- A webhook source **silent for seven days**.
- A manual upload **older than fourteen days**.

The incident resolves itself once data flows again. For webhook sources it also says *why* it's silent, using the rejected webhooks the system already stores:

- **Nothing arrived at all** → the webhook URL probably isn't registered in live mode.
- **Calls arrived but failed the signature check** → the signing key is wrong.
- **Only payment events arrived** → the separate payout webhook isn't switched on.

That turns "why is cash in transit empty?" from a log search into a sentence the merchant can act on.

## Partial coverage beats blank screens

When one source fails, the temptation is to blank every metric that depends on it. That's honest, but unhelpful when other sources are healthy.

When one courier stopped tracking while others kept reporting, SeerFlow's return metrics used to go blank for the whole brand. Coverage is now reported as **"covered except untracked"**: rates leave the failing courier out, returns it recorded before failing still count, and its open parcels are named in a note. The number is still correct for what it covers, and it says exactly what it doesn't.

The same rule applies to things that aren't data yet. An order with no tracking number that was never picked up isn't a shipment, so it no longer counts towards parcel analytics.

## The checklist

If you're building an integration layer for financial or operational data, this is what I'd steal:

1. One adapter contract; business logic only ever sees normalized facts.
2. Integer minor units for money, stable upsert keys for every fact, and ignore unknown fields while keeping the raw payload as evidence.
3. Validate row by row, count every rejection, keep the first reasons, and mark the batch partial automatically.
4. Classify free-text statuses with explicit precedence, and log unknown vocabulary once.
5. Bound retries, compute the worst case, and hand `Retry-After` to the durable scheduler.
6. Treat silence as a fault, with thresholds and a reason.
7. Prefer partial, labelled coverage over blank screens.

None of this is AI, and that's deliberate. SeerFlow's AI layer [explains, and the backend computes](/blog/ai-explains-backend-computes-seerflow/). The explanations are only as good as the facts underneath them, and those facts are made here.

Next in the series: reconciliation, and how SeerFlow matches settlements, refunds and payouts back to the orders they belong to.
