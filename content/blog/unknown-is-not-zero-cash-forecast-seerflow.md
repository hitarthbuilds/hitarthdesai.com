---
title: "Unknown Is Not Zero: How SeerFlow's Cash Forecast Handles What It Hasn't Measured"
seoTitle: "Cash Flow Forecasting with Missing Data: Measured-or-Excluded Estimates in SeerFlow | Hitarth Desai"
description: "Inside SeerFlow's cash forecast: why every deduction from projected sales (returns, gateway fees, COD timing, team cost) is either measured from the brand's own records or left out with a reason, how a failing estimate drops itself instead of the forecast, and why sales aren't projected at all without 56 unbroken known days."
excerpt: "The most dangerous number in a cash forecast is a zero that means 'we didn't know'. SeerFlow's forecast treats every figure as measured or excluded, and every exclusion carries its reason to the screen."
slug: unknown-is-not-zero-cash-forecast-seerflow
date: 2026-12-11
tags:
  - SeerFlow
  - system architecture
  - forecasting
  - fintech
  - data quality
  - Python
  - AI systems engineering
canonical: https://hitarthdesai.com/blog/unknown-is-not-zero-cash-forecast-seerflow/
---

Yesterday's post on [settlement lag](/blog/settlement-lag-quantiles-seerflow/) ended by promising to show how those lag estimates flow into [SeerFlow](https://seerflow.in)'s cash forecast, and how an "unknown" provider is kept from becoming a zero in the runway number.

The first half has a short answer: **they don't, yet.** The forecast files a projected prepaid sale's cash two days after the sale, the same T+2 schedule the money-owed view uses. The measured delay sits beside the forecast, not inside it. I'd rather say that plainly than draw an arrow that isn't in the code.

The second half is the more interesting one, because "unknown must not become zero" isn't a rule for one input. It's how the whole forecast is assembled.

## Why a zero is the worst default

A cash forecast is a long subtraction. Start with the cash in the bank, add the money that will come in, take off the money that will go out. Each deduction from projected sales (returns, gateway fees, packaging, shipping, team pay) is a number someone has to produce.

When one of those numbers can't be produced, there are three things a system can do:

1. **Substitute a default.** "Assume 15% returns." Now the forecast carries an industry average as if it were this brand's.
2. **Silently use zero.** The returns line just isn't there. The runway looks better than it is, and nothing on the screen says why.
3. **Leave it out and say so.** The forecast is missing a deduction, and the page names the missing deduction and the reason.

Only the third is honest, and it's the one SeerFlow is built around. The module that produces these figures opens with it:

```python
"""...
Nothing here is invented. A figure that cannot be measured is reported as not
measured, with the reason, and the forecast leaves it out instead of guessing.
"""
```

## Every estimate is measured or excluded

Each deduction comes from the brand's own records, and each has a minimum below which it isn't measured at all:

| Estimate | Measured from | Not measured below |
| --- | --- | --- |
| Returns share | value of orders that came back ÷ value of orders whose parcels finished, orders placed 30–120 days ago | 200 finished orders |
| Gateway fees | the fee rate the brand's own gateway payouts show, last 90 days | 10 settlements |
| COD timing | median days from order to COD remittance, from delivered COD parcels | 30 parcels |
| Packaging and shipping | the last 28 days of orders priced at today's cost-card rates | rates not entered (or no recent orders) |

Two details in that table do more work than they look like they do.

**The returns window ends 30 days ago.** A parcel shipped last week may still be on its way back. Counting it as delivered would make returns look rarer than they are, so recent orders are left out of the measurement until a return has had time to arrive.

**Fees are charged on what's kept, on prepaid only.** A gateway takes its cut of prepaid money, not COD, and a refunded order's fee isn't part of the cash picture. So the fee rate is applied to the prepaid part of each sale *after* expected returns come off. If the forecast can't tell what share of sales is prepaid, the fee is reported as not measured with the reason `prepaid_share_unknown`, rather than applied to the whole sale.

Each estimate reports itself the same way:

```python
out["returns"] = returns.as_meta() if returns else {
    "measured": False,
    "reason": "failed" if sales_days else "no_sales_projection",
}
```

`measured: False` plus a reason (`too_few_finished_orders`, `too_few_delivered_cod_parcels`, `failed`; packaging and shipping report `not_entered` or `partly_entered`) is what the page reads to say "returns aren't included: fewer than 200 finished orders so far." The founder sees the gap, and what will close it.

## An estimate that fails drops itself, not the forecast

These estimates read a lot of data, and any of them can fail: a malformed row, a new courier status, a migration in flight. A forecast that crashes because the packaging estimate couldn't parse one order is worse than a forecast without packaging.

So each estimate runs inside its own guard:

```python
def _guarded(self, name: str, compute: Callable[[], object]) -> object | None:
    """Run one estimate; a failure leaves that estimate out, not the forecast."""
    try:
        with self.session.begin_nested():
            return compute()
    except Exception:
        logger.exception("forecast cash estimate %s failed", name)
        return None
```

The savepoint matters as much as the `try`. A failed query inside a PostgreSQL transaction poisons the transaction for everything after it. Running each estimate in a nested transaction means a failure rolls back only that estimate's work, and the rest of the forecast carries on in a clean session.

And a `None` from the guard doesn't become a zero further down. It becomes `"measured": False, "reason": "failed"`, so the exclusion shows up on the page like any other.

## COD cash that can't be timed isn't counted

Cash on delivery is where a silent default does the most damage in Indian D2C. A COD sale today becomes cash only after the parcel is delivered, the courier collects, and the courier remits. That can take a week or more, and it varies by courier and region.

SeerFlow splits each projected sale by the brand's own payment mix (read from the last 56 days of orders) into a prepaid part and a COD part:

- The **prepaid** part lands on the gateway schedule.
- The **COD** part lands on the brand's *measured* COD lag: the median days from order to remittance across at least 30 delivered COD parcels.

If there aren't 30 such parcels, the COD part has no date. And money with no date isn't counted as cash:

```python
cod_date = sale_date + timedelta(days=cod_lag) if cod_lag is not None else None
counted = cod > 0 and cod_date is not None and cod_date <= end_date
if counted:
    inflows[cod_date] = inflows.get(cod_date, 0) + cod
```

Each day's detail still carries the COD amount, its lag and `codCounted: false`. The forecast is conservative, and it says exactly how conservative.

The same rule covers COD that would land after the forecast's last day. It isn't moved earlier to stay in the window.

## No sales projection without 56 known days

All of the above takes a sales projection as its starting point, so the projection has its own floor.

The model needs every day of its history to be *known*: a day with sales, or a day provably without them. A day the store's sync didn't cover isn't a zero-sales day; it's an unknown day. So the forecast walks back from yesterday and stops at the first unknown day:

```python
known = []
for observation in reversed(series):
    if not observation.countable:
        break
    if coverage_start is not None and observation.day < coverage_start:
        break
    known.append(observation)
```

The second check catches a subtler case. Before a store's sync coverage begins, a day might still hold a few orders (an uploaded CSV, an old order edited later), but those are strays, not a day read in full. They don't count as known.

If the unbroken run is shorter than **56 days**, SeerFlow doesn't project sales at all. The forecast shows only scheduled cash (payouts already announced, bills with due dates) and says it's missing a sales projection and why. Eight weeks is also what the forecast's own error range needs: below it, there aren't enough of the brand's own days to say how wrong a projection might be, and a projection without a range is the kind of number founders over-trust.

## What's left out on purpose

Some spend is excluded even when it could be estimated, and the forecast lists it every time:

```python
EXCLUDED_SPEND = (
    "Stock purchases",
    "Ad spend",
    "Bills without a due date",
)
```

The cost card says how much these cost, not *when* they're paid, and a cash forecast is about when. Rather than spread ad spend evenly across the month, which is wrong for every brand that front-loads a campaign, the forecast leaves it out and names it.

Team pay follows the same logic in reverse. If payroll bills are already recorded, the monthly team estimate is left out so salaries aren't counted twice, and the reason says `payroll_bills_recorded`.

## Where settlement delay fits

Back to the first question. The settlement-delay estimate from yesterday's post answers "when will *this* payout probably land, and how late could it be?" for payouts that already exist. It's shown per payout, with its median and P80 dates, and when a payout passes its P80 date it's flagged.

The forecast answers a different question: what will the bank balance look like if sales continue as measured? It projects prepaid sales onto the scheduled T+2 date, and that assumption is written into every projected day's detail as `settlementLagDays: 2`. Nothing about it is hidden, but it's still a schedule, not a measurement. When the measured delay does flow into the forecast, it'll need the same treatment as everything else here: the provider's measured lag where it's known, and an explicit, visible fallback where it isn't, never a quiet substitution.

## What I'd take from this

If you're building any forecast that people make money decisions with:

1. Make "not measured" a first-class value with a reason, not a `None` that becomes 0 three functions later.
2. Set a minimum sample for every estimate, and show what's needed to reach it.
3. Measure from the user's own data, with a window that excludes outcomes still in flight.
4. Wrap each estimate in its own savepoint, so one failure removes one line rather than the forecast.
5. Don't count money that has no date. Show it beside the forecast instead.
6. Treat an unsynced day as unknown, not as zero sales.
7. List what's excluded on purpose, every time.
8. Write every scheduling assumption into the output, so it can be checked and later replaced by a measurement.

A forecast with three lines marked "not measured yet" looks less finished than one with every line filled in. It's also the only one of the two a founder can safely plan payroll around.

Next in the series: the forecast's error band, and why a sum of daily 80% ranges is not an 80% range for the month.
