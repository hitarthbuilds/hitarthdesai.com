---
title: "Delivered on One Feed, Returned on Another: Which Cash on Delivery Does SeerFlow Count?"
seoTitle: "Cash on Delivery Tracking: Counting What Couriers Owe | Hitarth Desai"
description: "One tracking feed said delivered, another said returned, and SeerFlow still counted the parcel's cash as owed. How it now places every cash-on-delivery parcel, and why unknown money is shown beside the total."
excerpt: "One feed said the parcel was delivered. Another said it came back. We were still counting its cash as money the courier owed. Other parcels had the opposite problem: their cash was in no figure at all."
slug: delivered-is-not-paid-cod-seerflow
date: 2026-12-26
tags:
  - SeerFlow
  - cash on delivery
  - couriers
  - data modelling
  - e-commerce
  - Python
  - architecture
canonical: https://hitarthdesai.com/blog/delivered-is-not-paid-cod-seerflow/
---

With cash on delivery, the courier collects the buyer's money and pays the seller days later. In between, the seller has shipped the goods and has nothing in the bank to show for it.

[SeerFlow](https://seerflow.in) shows Indian D2C brands how much money is in that gap. Last week we fixed two mistakes in the figure. One counted cash that nobody was going to pay. The other left cash out without saying so.

## Mistake one: a parcel with two stories

A brand's parcels can reach SeerFlow through more than one feed. A shipping aggregator reports a parcel, and the courier that carried it can report the same one. That gives two rows for one box, and the rows don't always agree.

The usual disagreement is about timing. The aggregator still says *delivered*, while the courier says the parcel went back to the seller.

Our return rates already had a rule for this: a return on any row wins. The cash figure didn't use it. It looked for delivered rows, found one, and counted the cash. So the same parcel was a return on one page and money on its way on another.

The fix gives the cash figure the same rule:

```python
returned = {
    parcel_key_of(*row) for row in self.session.execute(
        select(Shipment.order_id, Shipment.awb, Shipment.id)
        .where(*scope_shipments, returned_row()))
}

for row in rows:  # delivered rows with cash to collect
    key = parcel_key_of(row.order_id, row.awb, row.id)
    if key in returned:
        continue
```

`returned_row()` and `parcel_key_of()` are shared with the return rates. The key is the order plus the tracking number, trimmed and upper-cased, because two feeds can write one number two ways. The test gives one feed `awbback` and the other ` AWBBACK`, with a space in front, and expects one parcel.

## Mistake two: cash that was nowhere

The second mistake was quieter. Some parcels have no usable status. Either tracking ran out before the parcel reached an end, or the courier sent a word SeerFlow doesn't recognise.

We had been right to stop calling those *in transit*. But the cash query listed only the statuses it knew what to do with, and these weren't on the list. Their cash wasn't owed, wasn't on its way and wasn't flagged. It was missing, and nothing on the page said so.

SeerFlow already had a place for parcels that had stopped moving: *outcome unknown*. The parcels with no usable status now go there too.

## Where a parcel's cash can be

Put together, a cash-on-delivery parcel that has shipped is usually in one of these places:

| What we know | Where its cash is shown |
| --- | --- |
| Still moving | In transit, beside the total |
| Stopped moving, or no usable status | Outcome unknown, beside the total |
| Delivered, no payment matched yet | **Owed, in the total** |
| Delivered a while ago, and no courier reports payments | Untracked, beside the total |
| Matched to a payment | Received, so no longer owed |
| Returned, on any feed | Nothing to collect |

Only one row adds to the total. The others are displayed next to it, because each means something different to the person reading.

*In transit* isn't owed yet, since the buyer can still refuse the parcel.

*Untracked* needs the most explaining. Some brands have no source that tells SeerFlow when a courier pays. For them, we count cash from parcels delivered in the last seven days, and stop there. Calling the older cash overdue would accuse a courier of not paying, when all we know is that we can't see the payment.

## An example

Here's a made-up brand with 100 parcels out, each worth ₹1,000, and no courier payment data:

| Parcels | Before | Now |
| --- | --- | --- |
| 40 moving | in transit | in transit |
| 5 with no usable status | *nowhere* | outcome unknown |
| 28 delivered this week | owed | owed |
| 2 delivered this week, returned on another feed | **owed** | nothing to collect |
| 25 delivered earlier | untracked | untracked |
| **Owed** | **₹30,000** | **₹28,000** |

The total moves by ₹2,000. The ₹5,000 that appeared doesn't change the total at all, and I think it's the more useful half. Five parcels that nobody can place are five questions for the courier, and before this the brand had no reason to ask them.

## The forecast has to agree

The cash forecast needs the same money, but with dates: which day should each courier payment land?

It would be easy to write that as a second query. Instead, the total and the forecast's dated rows both start from one function that lists the delivered, unpaid parcels. One adds them up and the other puts each on a day. When the returned parcel left the first, it left the second in the same change, and the test checks both.

## What it still doesn't handle

**A return always wins, even a wrong one.** If a feed marks a parcel returned by mistake, its cash disappears from the total. I prefer that direction, because a brand that plans around too little money is safer than one that plans around too much. It's still a guess about which feed to believe.

**Lost parcels aren't in this list.** When a courier declares a parcel lost, there's no cash to collect from the buyer, so it's in none of these figures. The brand may be due compensation instead, and this figure doesn't show that.

**Seven days is an assumption.** When a courier gives a payment date, we use it. When it doesn't, we assume a week after delivery, and the forecast marks that date as an estimate.

## What I'd take from it

1. **Delivered is a parcel's status, not a payment's.** Getting from one to the other takes evidence.
2. **When sources disagree, settle it once.** If two pages each pick a winner, they'll eventually pick different ones.
3. **Check that the groups add up to everything.** A query that lists the statuses it wants will silently drop the next one you add.
4. **Show unknown money, but don't add it in.** Beside the total, it's a question to ask. Inside the total, it's a false promise.
5. **Say "we can't see" when that's the truth.** It's a different sentence from "they haven't paid".
