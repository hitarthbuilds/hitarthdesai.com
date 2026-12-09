---
title: "Absence Isn't Evidence: How SeerFlow Reconciles Payouts Against Orders"
seoTitle: "Payment Reconciliation, Settlement Mismatch Detection & Exception Lifecycles in SeerFlow | Hitarth Desai"
description: "Inside SeerFlow's reconciliation engine: deterministic exception rules for settlement math, double credits and missing refunds, provider-scoped reference matching, run leases with stale-run reaping, evidence-gated resolution and content-addressed alerts for Indian D2C payouts."
excerpt: "Reconciliation is where a cash-flow product either earns trust or burns it. A false 'money missing' alert sends a founder chasing a gateway for nothing; a false 'all clear' hides a real leak. SeerFlow's reconciliation engine is built around one rule: never call money reconciled, or missing, from an absence of data."
slug: reconciliation-exceptions-seerflow
date: 2026-12-09
tags:
  - SeerFlow
  - system architecture
  - payment reconciliation
  - fintech
  - data engineering
  - Python
  - AI systems engineering
canonical: https://hitarthdesai.com/blog/reconciliation-exceptions-seerflow/
---

Yesterday's post on [provider ingestion](/blog/provider-ingestion-normalized-facts-seerflow/) ended with a promise: reconciliation, and how [SeerFlow](https://seerflow.in) matches settlements, refunds and payouts back to the orders they belong to.

This is the part of the product that tells an Indian D2C founder "a gateway owes you ₹38,400" or "this refund never went back to the customer". Get it wrong in one direction and they spend an afternoon on a support ticket for money that already arrived. Get it wrong in the other and a real leak stays hidden for a quarter. Both mistakes cost trust, and trust is the product.

So the engine is deliberately boring: deterministic rules, integer paise, and one principle that shows up in almost every branch of the code.

> Never call money reconciled, or missing, from an absence of data.

## The rules are pure functions

The rules live in a tiny module with no database access at all. Each one takes plain values and returns an `ExceptionCandidate`: an exception type, the entity it's about, a signed delta in paise, and a details dict with the evidence.

Four rules are managed today:

1. **`settlement_net_mismatch`.** A payout should satisfy `net = gross − fee − deductions`. If it doesn't, the delta is the difference, and the details carry both the expected and the actual net.
2. **`duplicate_settlement`.** The same reference credited in more than one settlement. The delta is the amount times the extra occurrences.
3. **`refund_not_credited`.** An order in a return or refund state with no matching payout evidence.
4. **`late_cod_remittance`.** Cash-on-delivery money a courier should have remitted by now. More on why this one is switched off below.

Keeping the rules pure means they can be unit tested with a handful of integers, and the service around them owns everything messy: scoping, persistence, lifecycle and alerts.

## Only count money that actually arrived

Before any rule runs, settlements are filtered through one shared scope, `received_settlement()`. A payout row only counts if its status isn't failed, created, pending, processing, cancelled or reversed, and if it's actually a payout rather than a per-customer transaction row or a raw report import that's tracked elsewhere.

That one helper is reused by every service that reads settlements, so reconciliation, forecasting and the dashboard can't disagree about what "received" means. A late-arriving `pending` event also never undoes a payout already stored as received; only a final `failed`, `cancelled` or `reversed` can.

And if a provider simply didn't report a fee, the net-mismatch rule **skips the settlement instead of assuming the fee was zero**. A missing fee is a data-health problem, counted and surfaced there. Treating it as zero would turn every such payout into a fake mismatch.

## References are scoped, not global

Double-credit detection groups settlement line items by reference. The obvious implementation groups by the reference string. The correct one groups by the tuple:

```
(provider, reference_type, reference_id)
```

Two gateways can and do issue the same-looking ID for completely unrelated transactions. A Razorpay ID and a Cashfree ID that happen to match aren't a duplicate; they're a coincidence.

Two details matter when a real duplicate is found:

- **The exception's identity is a SHA-256 of that scoped tuple**, not a settlement UUID. One pair of settlements can duplicate many order references, and each duplicated reference deserves its own row that can open and close independently.
- **If the duplicated occurrences carry different amounts, the delta is zero.** The duplicate is structurally proven, but the source data doesn't establish which amount was the right one. The exception is kept with `amountEvidenceState: inconsistent_amounts` instead of inventing a rupee figure the founder might act on.

## Matching refunds needs a compatible key

The refund rule is the one most likely to be wrong, so it has the most guards.

Payment gateways put *their* transaction or settlement IDs on line items. Those are not order IDs, and comparing them to orders would flag every refunded order as uncredited. So the engine keeps an allowlist of reference types that are explicitly a merchant order ID. Today that's only `marketplace_order`, which Amazon's settlement workbook supplies.

For each order in a return or refund state:

- If the order's provider has **no compatible order references in the window**, the rule doesn't run at all. No evidence means no claim either way.
- If it does, and the order's external ID isn't among the credited references, a `refund_not_credited` candidate is staged with expected and received amounts.

Coverage is narrow on purpose. As more providers ship typed order references through the [adapter layer](/blog/provider-ingestion-normalized-facts-seerflow/), they get added to the allowlist, and the rule starts covering them with no other change.

## The rule I turned off

Late COD remittance is the most valuable check for a COD-heavy brand, and it's currently disabled in code with a comment explaining exactly why.

The first version matched courier remittance line items against the internal shipment UUID. Line items actually carry gateway settlement or transaction IDs, never an internal UUID, so the comparison could never match and **every delivered COD parcel was flagged as late**. The run still counts eligible COD shipments, so the coverage is visible, but no candidates are created until a typed AWB or shipment reference is normalized end to end. Every old late-COD row was retired by the next run.

A check that fires on everything is worse than no check. It trains people to ignore the alert, and that habit outlives the bug.

## Resolution needs evidence too

Exceptions have a lifecycle: open, reviewing, resolved. The tricky question is when the engine is allowed to resolve one on its own.

Each run builds two sets:

- **`candidate_by_key`**: every exception the rules produced, keyed by `(type, entity_type, entity_id)`.
- **`evaluated_keys`**: every key the run actually had enough data to judge, whether or not it produced an exception.

Then it converges against what's already stored:

- **In candidates and already stored**: refresh the delta and evidence. If it had been resolved, reopen it.
- **In candidates, not stored**: create it.
- **Stored, not in candidates, but in `evaluated_keys`**: the engine looked and the problem is gone. Resolve it.
- **Stored, not in candidates, not evaluated**: leave it alone.

That last branch is the whole principle in four lines. If a provider's payout data drops out of the window, or a sync is late, the engine can't see the evidence that once proved the problem. Disappearing evidence is not the same as the money arriving, so the exception stays open.

## Runs are leased, not trusted

A reconciliation run is a row with a lifecycle of its own.

1. **A `running` marker is committed first**, before any rule runs. If the worker dies, the UI shows an interrupted check rather than mistaking zero rows for a clean result.
2. **A partial unique index allows one running marker per brand.** A concurrent API request, a scheduler tick or a Celery retry hits the constraint and joins the in-flight run instead of writing the same exceptions twice.
3. **Runs older than 30 minutes are reaped** to `failed` with an honest error message. Reaping is scoped to one brand and runs from both the runner and the summary read path, so one dead worker can't leave a dashboard saying "in progress" forever.
4. **Completion is a compare-and-set:** `UPDATE … WHERE id = run AND status = 'running'`. If a reaper already expired the lease, the update touches zero rows, the run raises, and every staged exception rolls back. An expired worker can't race its replacement.

Each completed run also stores its coverage counts: settlements, line items, compatible order references, eligible COD shipments, refund orders, candidates, created and resolved. "No exceptions" means something different when the run saw 400 settlements than when it saw none, and the UI can say which.

## One alert per mismatch set

Exceptions are detail. What a founder actually sees is an alert, and later a WhatsApp signal, so the alert layer has its own rules:

- **The alert is keyed by a content-addressed `mismatchSetId`** built from the exact verified open exceptions. A rerun with identical evidence updates the same alert instead of raising a new one.
- **A material change in the set resolves the old alert and opens a new one.** The number on the screen always describes the current set.
- **Totals are only netted when every component moves the same way.** Otherwise the alert keeps the per-exception records instead of showing a misleading net figure.
- **A user's dismissal stands** until a genuinely different mismatch set appears.
- **Old alerts that still contain unverified exceptions aren't auto-resolved**, for the same reason as above.
- **Evidence fails closed.** An exception without integer expected and received amounts and a non-zero mismatch is never turned into a quantified claim.

The alert's copy ends with "Review the exact reconciliation records before acting." The AI layer can explain these alerts in plain language, but the numbers it quotes come from these records and nowhere else. That's the [AI explains, backend computes](/blog/ai-explains-backend-computes-seerflow/) rule doing its job.

## What I'd take from this

If you're building reconciliation for payments, payouts or any ledger fed by third parties:

1. Write rules as pure functions over integers and keep persistence out of them.
2. Define "received" once, in one shared query scope, and reuse it everywhere.
3. Scope external references by provider and reference type. Never match bare strings across sources.
4. Only match on keys that are explicitly the same kind of identifier, and allowlist them.
5. Track which entities a run could actually evaluate, and only auto-resolve those.
6. Lease runs, reap stale ones, and finish with a compare-and-set.
7. Turn a rule off rather than let it fire on everything.
8. Content-address alerts, so the same evidence never raises twice and new evidence never hides behind an old alert.

Most of these rules exist because an earlier version got it wrong. The common thread is restraint: the engine says less than it could, and everything it does say can be traced to a specific settlement, line item or order.

Next in the series: how SeerFlow predicts when a settlement will actually land, and why the lag model is allowed to say "I don't know yet."
