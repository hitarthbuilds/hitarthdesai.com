---
title: "Unknown Is Not Zero: How SeerFlow Refuses to Fake a Number"
seoTitle: "Unknown Is Not Zero — Honest Metrics in SeerFlow's Financial Architecture | Hitarth Desai"
description: "Why SeerFlow, a cash-flow intelligence platform for Indian D2C brands, returns null instead of 0, gates period comparisons on proven order history, computes in merchant-local dates, and bounds every AI evidence read with a time budget."
excerpt: "A zero and an unknown look identical on a dashboard and mean opposite things to a founder. This week in SeerFlow I went through every place a missing value could quietly become a 0 — and made the system say \"we don't know yet\" instead."
slug: unknown-is-not-zero-seerflow
date: 2026-12-03
tags:
  - SeerFlow
  - AI systems engineering
  - fintech
  - data integrity
  - LLM guardrails
  - production AI
  - backend architecture
canonical: https://hitarthdesai.com/blog/unknown-is-not-zero-seerflow/
---

In [SeerFlow](https://seerflow.in) the rule I keep coming back to is the one from my [guardrail architecture post](/blog/ai-explains-backend-computes-seerflow/): **AI explains, the backend computes.** The AI layer, Mimir, never invents a figure. Every number comes from a deterministic service that can be replayed and tested.

That rule has a quieter corollary that took a full audit pass to enforce: **the backend must not invent a figure either.** And the easiest way for a backend to invent a figure is to write `else 0`.

## The `else 0` problem

Here is a pattern that shows up in almost every metrics codebase:

```python
ltv = lifetime_revenue / lifetime_customers if lifetime_customers else 0
aov = net_revenue / order_count if order_count else 0
```

It looks defensive. It is actually a lie. A brand whose Shopify store doesn't identify customers (guest checkout, COD-heavy flows) doesn't have an LTV of ₹0 — it has an LTV we **cannot measure**. A week with no orders doesn't have an average order value of ₹0 — the average is undefined.

On a dashboard, ₹0 says "your customers are worthless." For a founder deciding whether to spend on retention, that is a confidently wrong signal. And it gets worse once an LLM is in the loop: Mimir would happily explain *why* LTV is zero, building a plausible narrative on top of a number that was never measured.

So the fix is boring and strict. Undefined stays undefined, end to end:

```python
ltv = round(lifetime_revenue / lifetime_customers) if lifetime_customers else None
```

```ts
type UnitEconomics = {
  ltvPaise: number | null;           // null = not measurable, never 0
  purchaseFrequencyX100: number | null;
};
```

The type change is the important part. Once the API contract says `number | null`, the frontend is forced to render an explicit "not enough data" state, and the AI layer receives an absence rather than a value it might explain away.

## Comparisons need proven history, not just two windows

"Revenue is up 40% week over week" is one of the most persuasive sentences a dashboard can show. It is also one of the easiest to get wrong.

A brand that connected its store four days ago has a partial current window and an empty previous one. Naively, the previous week aggregates to zero orders, and the comparison shows either a division-by-zero guard or an absurd jump. Neither is true. "No orders happened" and "we haven't ingested that period yet" are different facts that both aggregate to `0`.

SeerFlow now tracks **order-history coverage per merchant day** — which local dates have a proven, complete read from the source. A period comparison is only eligible when every day in *both* windows is covered:

```python
comparable = current_covered == days and previous_covered == days

deltas = {k: (v if comparable else None) for k, v in raw_deltas.items()}
movers = sku_movers(...) if comparable else []
```

The response carries its own explanation:

```json
"comparisonCoverage": {
  "eligible": false,
  "currentCoveredDays": 7,
  "priorCoveredDays": 3,
  "requiredDaysPerWindow": 7,
  "reason": "incomplete_order_history"
}
```

No deltas, no "top movers", no auto-generated insights until the history is proven. The UI can say *exactly* why, and so can Mimir.

## Whose "today"?

A subtle one. Servers run in UTC. Indian D2C founders live in IST, five and a half hours ahead. Between midnight and 05:30 IST, the server's `date.today()` is still *yesterday* for the merchant.

That sounds harmless until it touches money: a GST obligation "due today" gets an effective date a day off, a scenario projection starts from the wrong day, and Mimir describes "yesterday's" sales using a UTC boundary that splits the merchant's real day in two.

Every date that a merchant would recognise is now derived from the brand's own timezone — forecast inputs, obligation effective dates, scenario planning, comparison windows and the evidence handed to Mimir:

```python
def today_for(brand) -> date:
    zone = ZoneInfo(brand.timezone or "Asia/Kolkata")
    return datetime.now(UTC).astimezone(zone).date()
```

Window boundaries are computed at local midnight and only then converted to UTC for querying. The database stays in UTC; the *meaning* of a day belongs to the merchant.

## Don't mix currencies into a rupee total

Same principle, different axis. A handful of cross-border orders in USD or AED were being summed into a rupee receivables estimate. The total was "close enough" — which in finance means wrong. Foreign-currency orders are now kept out of rupee estimates entirely rather than converted at some implicit rate, and when a Shopify callback omits the currency field, the last known currency for that order is preserved instead of defaulting to INR.

## Bounding what the AI is allowed to wait for

The last piece is about Mimir's evidence reads. When a founder asks a question, Mimir gathers measured evidence from several deterministic sources — metrics, payouts, obligations, history — before generating an answer. One slow source (say, a cold metrics read on a large brand) used to be able to consume the entire time budget, leaving every later source starved and the answer built on partial evidence.

Now there are two nested budgets:

- an **overall read budget** for the whole question, and
- a **per-source deadline** so a single slow reader can't eat everyone else's allowance.

On PostgreSQL, each statement gets a `statement_timeout` set *locally to the transaction* to whichever is smaller: the per-statement ceiling, or the time remaining in the tightest active deadline. Savepoint and rollback statements are exempt so cleanup always succeeds after a timeout, and the previous setting is restored afterwards so the helper never leaks configuration into other requests.

```python
remaining = min(overall_deadline, source_deadline) - time.monotonic()
if remaining <= 0:
    raise TimeoutError("evidence read budget exhausted")
timeout_ms = max(1, min(statement_ceiling_ms, int(remaining * 1000)))
cursor.execute("SELECT set_config('statement_timeout', %s, true)", (f"{timeout_ms}ms",))
```

The crucial part is what happens when a source times out: Mimir is told that source is **unavailable**, not that it returned nothing. Measured financial evidence that *did* arrive is also protected when the prompt has to be trimmed to fit a token budget — it is the last thing to go, not the first. Unknown is not zero, even inside a prompt.

## The pattern underneath

All of these changes are the same idea applied in different places:

1. **Make absence representable.** `null` in the type, an explicit state in the UI, a labelled gap in the AI's context.
2. **Prove coverage before you compare.** A delta is a claim about two periods; you need evidence for both.
3. **Let the merchant own the calendar.** Store in UTC, reason in local time.
4. **Never blend units silently.** Currencies, dates and partial windows are all units.
5. **Budget the AI's patience, and report timeouts as gaps.** A fast answer on partial evidence must *say* it is partial.

None of this is glamorous. It doesn't show up in a demo. But a cash-flow product is only useful if a founder can trust that every number on the screen was actually measured — and that when it wasn't, the product says so.

*SeerFlow is in active development. If you run an Indian D2C brand and fight COD delays, RTO and settlement confusion, [take a look](https://seerflow.in) — or reach out on [LinkedIn](https://www.linkedin.com/in/hitarth-desai10/) or [X](https://x.com/hitarthbuilds).*
