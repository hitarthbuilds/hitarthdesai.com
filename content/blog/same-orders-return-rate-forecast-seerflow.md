---
title: "The Same Return, Subtracted Twice: Why SeerFlow's Forecast Needs Its Own Return Rate"
seoTitle: "Return Rates in Cash Forecasts: Avoiding a Double Deduction | Hitarth Desai"
description: "SeerFlow made every page count returns one way, and its cash forecast started taking some of them off twice. Why a rate has to be measured on the same orders it's multiplied by, and when two return rates are both right."
excerpt: "We gave every page one definition of a return, which was right. We gave it to the cash forecast too, which wasn't. A rate only works on the orders it was measured from."
slug: same-orders-return-rate-forecast-seerflow
date: 2026-12-25
tags:
  - SeerFlow
  - forecasting
  - returns
  - unit economics
  - data modelling
  - Python
  - architecture
canonical: https://hitarthdesai.com/blog/same-orders-return-rate-forecast-seerflow/
---

I've written before about [getting SeerFlow down to one return rate](/blog/count-parcels-not-rows-metric-registry-seerflow/), after different pages showed different figures under one label. Last week we finished moving the remaining pages over, and the cash forecast went with them.

About an hour later, we moved part of the forecast back. The shared rule was right for every page that *shows* a return rate. The forecast *multiplies* by one, and that needs something stricter.

## What happens to an order that comes back

In India, a lot of cash-on-delivery parcels are refused at the door and travel back to the seller. When one arrives, some stores mark the order as cancelled. Others leave its status alone.

That habit shouldn't change a return rate. If cancelled orders were left out, a store that cancels them would hide most of its returns. So [SeerFlow](https://seerflow.in)'s shared rule counts every parcel of every order placed in the period, whatever the order's status became later.

Sales work the other way. A cancelled order isn't a sale, so it's in no sales figure, and the forecast projects future sales from that history.

Both rules are right. The trouble starts when you multiply one by the other.

## Taking the same return off twice

Here's a made-up store. It takes 100 orders of ₹1,000 each, and 30 come back. It cancels 20 of those and leaves the other 10 as they are. It keeps ₹70,000.

The sales history has already dropped the 20 cancelled orders, so it says ₹80,000. The forecast then takes off expected returns:

| | Return rate | Sales after returns |
| --- | --- | --- |
| Measured on every order | 30 of 100 = 30% | ₹56,000 |
| Measured on the orders in the sales figure | 10 of 80 = 12.5% | ₹70,000 |

The first row is ₹14,000 short. The 20 cancelled orders came off once when they left the sales figure, and again inside the 30%.

Nothing on the page would look wrong. A 30% return rate is true of this store. It just isn't true of the ₹80,000.

The size of the error also depends on how a store does its admin. One that never cancels a returned order would see no difference. One that always does would have every return counted twice.

## The fix is one condition

The forecast's query now leaves out cancelled orders, as projected sales do:

```python
scope = _order_scope(
    tenant_id, brand_id, window,
    (Order.currency_code == _currency(session, brand_id), not_cancelled()))
```

`not_cancelled()` is the same function the sales figures use. It also drops orders still waiting for payment, which aren't sales yet. Sharing the function matters more than the condition itself: if the meaning of "a sale" changes, both sides change together.

One test has a cancelled ₹5,000 order whose parcel came back, among a handful of ordinary ones. With it counted, ₹6,500 of ₹12,500 had come back, which is 52%. Without it, it's ₹1,500 of ₹7,500, or 20%. One order, and the forecast would have held back more than twice as much.

## The rates differ in other ways too

Cancelled orders are one difference. The forecast's rate was already a separate measure, because it answers a separate question:

| | The rate on screen | The forecast's rate |
| --- | --- | --- |
| Asks | How many parcels come back? | How much of our projected sales won't be kept? |
| Counts | parcels | order value |
| Cancelled orders | in | out |
| Currency | all | the brand's own |
| A split order, one parcel delivered | one delivered, one returned | delivered |

Value matters because expensive orders may come back more or less often than cheap ones. And the forecast works in money, so it can't add up two currencies.

SeerFlow keeps a registry of its measures, and this one has its own name there: *Expected back undelivered*, not "return rate". If two numbers can both be right and still differ, they shouldn't share a label.

## What it still doesn't handle

Orders get cancelled when the parcel comes back, and that takes time. The newest days of sales history can include orders that will be cancelled later, while the return rate comes from orders at least 30 days old, where most of that has already happened. For a store that cancels its returns, the forecast can therefore lean slightly high.

That's a smaller error than the one we removed, and it runs the other way. I'd still like to measure it instead of assuming it's small.

## What I'd take from it

1. **Measure a rate on what you'll multiply it by.** Before `total × rate`, check that both came from the same rows.
2. **One definition per question, not per word.** "Returns" was one word covering two questions.
3. **Share the condition, don't copy it.** Two filters that match today will drift apart.
4. **Ask what a status change does to each side.** Here, one click on "cancel" moved an order out of sales and left it in returns.
5. **Be most careful when tidying up.** This bug came from removing duplication. The two queries looked alike, and the difference between them was the point.
