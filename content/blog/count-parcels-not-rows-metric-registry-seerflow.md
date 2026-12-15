---
title: "Count Parcels, Not Rows: One Metric Registry for Every Return Rate in SeerFlow"
seoTitle: "RTO Rate Metrics Done Right: A Metric Registry, Parcel Deduplication and Named Variants | Hitarth Desai"
description: "How SeerFlow stopped showing three different return-to-origin (RTO) rates under one label: a metric registry with one definition and one implementation per measure, parcels counted by order and tracking number instead of shipment rows, pending parcels kept out of every denominator, named rate variants served beside every figure, and a guard test that fails on any new private calculation."
excerpt: "A parcel reported by both a courier feed and a tracking lookup was counted twice, a parcel still in transit counted as not returned, and each screen worked out 'returned' its own way. SeerFlow now has one registry of measures, counts parcels instead of rows, and has a test that fails the build if anyone writes a second calculation."
slug: count-parcels-not-rows-metric-registry-seerflow
date: 2026-12-15
tags:
  - SeerFlow
  - metrics
  - RTO
  - D2C ecommerce
  - data engineering
  - Python
  - SQLAlchemy
  - architecture
canonical: https://hitarthdesai.com/blog/count-parcels-not-rows-metric-registry-seerflow/
---

[SeerFlow](https://seerflow.in) helps Indian D2C brands see where their cash goes. For a brand that ships cash-on-delivery, one of the biggest leaks is RTO: return to origin, the parcel that goes out, isn't accepted, and comes back with the shipping paid twice and no money collected.

So the RTO rate is one of the first numbers a brand looks at. For a while SeerFlow could show it three ways on three screens, all labelled "RTO rate", none of them wrong by its own logic and none of them agreeing.

## Three ways to get one number wrong

The audit (findings F-01-03, F-02-01 and F-04L-07) traced the disagreement to three separate mistakes.

**Rows are not parcels.** A shipment can be reported by more than one source. The courier's feed reports it; a tracking lookup reports it again; a re-sync can write it under a new row. Every rate was built on `count(Shipment.id)`, so a parcel mirrored by two sources counted twice, once in each status its rows happened to hold.

**Still out is not "not returned".** Some screens divided returns by every parcel shipped. A parcel shipped yesterday hasn't been delivered or returned; it has no outcome yet. Counting it as a success pulls the rate down while the returns are still on their way back. A recent cohort always looks better than it will end. The module docstring still records the symptom that started this: a screen showing 22% where the resolved rate was 27.2%.

**Each service decided what "returned" meant.** The alert rules, the brand score, the cash-leak view and the courier table each had their own query. They differed in which statuses counted, whether cancelled orders were in, and whether a parcel that showed both "delivered" and "RTO" on different rows was one or the other.

## One registry, one implementation per measure

The fix starts with a rule written at the top of `backend/metrics/registry.py`: every business quantity a merchant sees has exactly one entry, and a second private calculation of the same quantity is a defect.

An entry is a frozen dataclass that says everything a reader would need to reproduce the number:

```python
@dataclass(frozen=True)
class Measure:
    id: str
    name: str            # the one name every screen uses for this quantity
    unit: str            # "minor", "bps" or "count"
    numerator: str
    population: str
    period: str
    timezone: str
    implementation: str  # the function that computes it
    denominator: str | None = None
    basis: str | None = None
    version: str = "1"
    retired_names: tuple[str, ...] = ()
```

`implementation` is a dotted path to the one function that computes it, and a unit test imports every one of them, so a registry entry can't point at code that no longer exists. The `/metrics/definitions` endpoint is generated from the same tuple, so the docs a merchant reads and the code that runs can't drift apart.

There's also a `FORMULA_VERSION`, bumped whenever a registered formula changes, so caches and stored figures built on the old formula are invalidated instead of quietly mixed with the new one.

## Rates that differ get different names

The registry didn't collapse the three RTO rates into one. Some of the difference was real: a parcel rate and an order rate answer different questions, and a rate grouped by when the outcome happened is not the same as one grouped by when the order was placed. The rule is that quantities that differ for a real reason are separate measures with separate names, never one name with two meanings.

So there are now named variants:

| Measure | Counts | Divided by |
| --- | --- | --- |
| RTO rate (parcels) | parcels that came back | parcels delivered or returned |
| Failed COD deliveries (order rate) | COD orders with a returned parcel | COD orders whose outcome is known |
| Failed prepaid deliveries (order rate) | the same, prepaid | the same, prepaid |
| RTO rate (parcels, by outcome date) | returns dated in the period | outcomes dated in the period |
| RTO rate by courier | parcels that came back | parcels delivered or returned, orders 14+ days old |

Every rate an endpoint returns carries its definition beside it, and the screen labels the figure from that instead of from a string in the frontend:

```python
def rate_variant(measure_id: str) -> dict[str, str | None]:
    definition = measure(measure_id)
    return {"measureId": definition.id, "name": definition.name,
            "denominator": definition.denominator, "population": definition.population,
            "period": definition.period}
```

When two screens show different numbers now, they show different names too, and the denominator is one hover away.

## A parcel is an order and a tracking number

The core of `backend/metrics/rto.py` is a definition of identity. One parcel is one `(order, tracking number)` pair, with the AWB trimmed and upper-cased so `"dl123 "` and `"DL123"` are the same parcel, and the row id as a fallback when there is no AWB:

```python
def parcel_key() -> ColumnElement:
    awb = func.nullif(func.upper(func.trim(Shipment.awb)), "")
    return func.coalesce(awb, cast(Shipment.id, String))


def parcel_count(*conditions: ColumnElement[bool]) -> ColumnElement:
    identity = parcel_identity()  # order id + ":" + parcel_key()
    if conditions:
        identity = case((and_(*conditions), identity))
    return func.count(func.distinct(identity))
```

`parcel_count` replaces every `count(Shipment.id)`. Passing conditions counts only the parcels that have a row matching them, which is how `returned_parcels()` and `resolved_parcels()` are built. It stays in SQL, so it composes with whatever filters a query already has.

When rows disagree about one parcel, there is one rule for which wins: a return seen on any row beats a delivery on another, and a delivery beats nothing.

```python
def parcel_outcome(statuses) -> str | None:
    statuses = set(statuses)
    if RETURNED in statuses:
        return "returned"
    if ShipmentStatus.DELIVERED in statuses:
        return "delivered"
    return None
```

The SQL version does the same with `max(case(...))` over a subquery grouped by parcel, so the Python path and the SQL path give one answer.

## No denominator, no rate

Only two outcomes enter a return rate: delivered and returned to origin. In transit, lost, cancelled and customer returns are outside it. The counts come back as a small value object that refuses to invent a rate:

```python
@dataclass(frozen=True)
class OutcomeCounts:
    returned: int = 0
    resolved: int = 0
    pending: int = 0

    @property
    def rate_bps(self) -> int | None:
        # No resolved record means no rate, never 0%.
        return ratio_bps(self.returned, self.resolved)
```

`ratio_bps` returns `None` for an empty denominator. A brand with ten parcels all still in transit sees "no rate yet", not a reassuring 0%. Pending parcels are still counted and shown; they just don't vote.

## Coverage numbers that add up

The same audit found that the coverage figures beside the rates disagreed too (F-04L-17). The banner counted a failing courier's parcels one way, the key numbers dropped all of that courier's rows (including returns it had recorded before its tracking broke), and the courier table counted recent rows instead of parcels.

Now one function places every parcel in the window in exactly one bucket:

```python
@dataclass(frozen=True)
class ParcelPopulation:
    tracked: int
    untracked_by_courier: dict[str, int]
    excluded_by_age: int
    unknown_courier: int

    @property
    def total(self) -> int:
        return self.tracked + self.untracked + self.excluded_by_age + self.unknown_courier
```

Tracked parcels are the ones the rates count. Untracked means only failing couriers report it *and* it has no outcome, so a return the courier recorded before failing still counts. Too-recent orders are excluded by age, and parcels with no courier name are listed apart. The screen renders it as one plain sentence whose parts sum to its total, which is a property a test can check.

## A test that keeps it that way

A registry only helps if nobody routes around it. `tests/unit/test_metric_registry.py` scans the backend source and fails the build on:

- any `func.count(Shipment.id)` anywhere: count parcels with `parcel_count`;
- any module that sums order value outside `backend/metrics`: the allow-list for that is now empty;
- any module that reads RTO outcomes directly, except a short allow-list where each entry gives its reason (model features, training labels, status mapping on import: things that aren't rates a screen shows).

The allow-lists may only shrink. If a module stops needing its exception, the test fails until the entry is removed, so a stale exception can't sit there waiting for someone to reuse it.

It is a regex check, which is crude. It is also the cheapest code review there is, and it runs on every commit.

## What I'd take from this

1. **Decide what one thing is before you count it.** "One parcel is one order and one normalised tracking number" fixed more bugs than any query rewrite.
2. **Rows are a storage detail.** When more than one source can report the same real-world thing, `count(id)` is almost never the metric.
3. **Pending is not a negative outcome.** Keep unresolved records out of the denominator, or a young cohort will always look healthy.
4. **An empty denominator is "no rate", not 0%.** Return `None` and make the screen say so.
5. **One name, one meaning.** If two numbers differ for a good reason, give them different names and serve the definition with the figure.
6. **Parts should sum to the whole.** If a coverage breakdown doesn't add up, one of its pieces is defined twice.
7. **Enforce the registry with a test.** A shrink-only allow-list turns "please use the shared function" into something the build checks.

Earlier in this series: [one set of facts for every provider](/blog/provider-ingestion-normalized-facts-seerflow/), [why unknown is not zero in a cash forecast](/blog/unknown-is-not-zero-cash-forecast-seerflow/), and [grouping gateway transactions into one payout per UTR](/blog/one-payout-per-utr-seerflow/).
