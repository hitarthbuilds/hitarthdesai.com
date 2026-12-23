---
title: "Back on the Shelf: Why a Returned Item Was Costing SeerFlow's Merchants Twice"
seoTitle: "Product Cost After a Partial Return and Restock | Hitarth Desai"
description: "A part-returned order lost its refund from sales but kept the full product cost, so profit paid for the same item twice. How SeerFlow now uses the restock record, not the refund, to decide whose cost comes out."
excerpt: "A customer keeps one item and sends one back. The refund left sales, but both items' cost stayed in. The fix isn't to reverse the cost on every refund, because a refund says where the money went, and only a restock says where the item went."
slug: returned-item-cost-back-on-shelf-seerflow
date: 2026-12-23
tags:
  - SeerFlow
  - unit economics
  - returns
  - inventory
  - data modelling
  - Python
  - architecture
canonical: https://hitarthdesai.com/blog/returned-item-cost-back-on-shelf-seerflow/
---

[SeerFlow](https://seerflow.in) tells Indian D2C brands what they really earn. Gross profit is the simplest figure on the page: sales, less what the products cost. A partial return was enough to get it wrong.

## One order, two items, one sent back

This is one of SeerFlow's golden scenarios, the small cases with answers worked out by hand. A customer buys two of the same product at ₹590 each, including GST. That's ₹500 each before tax. Each one cost the brand ₹200. The customer keeps one and returns the other, and the store puts it back in stock.

| | Before | By hand |
| --- | --- | --- |
| Sales, before tax | ₹500 | ₹500 |
| Product cost | ₹400 | ₹200 |
| Gross profit | ₹100 | ₹300 |

The refund had come out of sales, correctly. The cost of the returned item hadn't come out of anything. The merchant gave the money back and was still charged for a product sitting in the warehouse, ready to sell again.

Whole-order returns were already right. An order that's fully refunded, or that goes back to the seller undelivered, stops counting as a sale, and its cost goes with it. That rule works on *orders*, so an order that was only partly returned stayed in, with every unit it shipped.

## A refund doesn't say where the item is

The tempting fix is to take the cost out whenever money is refunded. That's wrong too, in the other direction.

Refunds happen for damaged items, lost parcels and goodwill. The customer gets the money, and the product is gone. The brand paid for it and can't sell it again, so its cost is real and has to stay.

These are two separate facts:

- **The refund** is about money. It lowers sales.
- **The restock** is about stock. It lowers product cost.

SeerFlow already recorded both. When Shopify reports a refund line as a return that was restocked, the sync writes a stock movement of kind `sellable_return`. The inventory pages used those movements. The profit calculation didn't. So the fix needed no new data, only a second reader for data already there.

## The newest version of an event wins

Stock movements are never edited. If a source corrects an event, SeerFlow stores a new revision beside the old one, and a revision of kind `void` cancels it.

So the query can't just add up every `sellable_return`. It has to skip any row that has a newer revision of the same event, *whatever kind the newer one is*:

```python
superseded = exists(
    select(newer.id).where(
        newer.source_event_id == InventoryMovement.source_event_id,
        # ...same tenant, brand, source and account
        or_(
            newer.observed_at > InventoryMovement.observed_at,
            and_(newer.observed_at == InventoryMovement.observed_at,
                 newer.id > InventoryMovement.id),
        ),
    )
)
```

If you filter to `sellable_return` first and pick the newest afterwards, a cancelled return comes back to life, because the `void` that cancelled it was filtered out. One of the tests covers exactly this.

## It leaves at the price it came in

A product's cost can come from more than one place: the cost saved when the order was placed, or the current one if nothing was saved. If the returned item were priced by a different rule from the sale, a return could leave a small profit or loss behind from nothing.

So the function doesn't choose a cost. The caller passes in the same expression it used to price the sale:

```python
came_back = returned_items(
    session, tenant_id=tenant_id, brand_id=brand_id,
    orders=(*scope, *kept_window),
    unit_cost=effective_unit_cost,   # the one the sale was priced with
)
matched_cogs -= sum(item.cost_paise for item in came_back)
```

The order filter is passed in as well. A returned item is only subtracted if the order it belongs to was counted in the first place. Without that, a fully refunded order that was also restocked would have its cost removed twice, which is the original bug with the sign flipped.

## When the data is unclear, leave the cost in

Three rules keep the subtraction from going too far:

- **Never return more than was sold.** Each line gives back at most its own quantity. If a source reports three units returned on a line that sold one, one unit's cost comes out.
- **Don't guess which item it was.** Older order lines were saved without a variant id. If the order has a single line, the returned item must be that one. If it has several, SeerFlow can't tell, so nothing is subtracted.
- **An unknown cost stays unknown.** A returned item whose cost was never recorded doesn't take anything off.

When it can't be sure, the result is the old behaviour, which understates profit. For a number people spend against, I'd rather be low than high.

## The days still have to add up

The dashboard shows a headline and a chart by day, and they're separate queries. Fixing only the headline would have made the two disagree.

Both now call the same function, and the returned cost comes off the day the *order was placed*, which is where the cost went in. The test helper checks the sum every time it's used:

```python
days = service.daily_series(**scope)["series"]
assert sum(day["cogsPaise"] or 0 for day in days) == costs["cogsPaise"]
```

Since the assertion lives in the helper, every return scenario tests it, including ones added later. It's the [one calculation, many screens](/blog/one-calculation-many-screens-seerflow/) rule again.

Average cost per unit changed too. The returned units had to leave the bottom of that division as well as the top, or the average would have dropped for no reason.

## This time the known issue could go

SeerFlow keeps a list of golden scenarios it's known to get wrong, each with a reason. [Yesterday](/blog/ask-the-last-payout-money-owed-seerflow/) I wrote about an entry that stayed on the list, because the fix was only an estimate. This one had two entries, for product cost and for gross profit, and both were deleted. The scenario now has to match the hand-worked answer.

The one next to it is still there. When a customer exchanges an item, the replacement goes out as a new order, and SeerFlow counts both the order and the cost twice. That's a different problem: the two orders have to be recognised as one sale first.

## What I'd take from it

1. **Money and goods move separately.** Record them as separate events, and let each one change only its own side of the profit.
2. **Look for the fact before you infer it.** The restock record already existed. Guessing from the refund would have been easier to write, and wrong for every damaged item.
3. **Pick the newest revision before you filter by kind.** Otherwise a cancellation can't cancel anything.
4. **Reverse a cost with the rule that added it.** Pass the rule in; don't write it again.
5. **Test the partial case.** Full returns and no returns both worked. The bug lived in between.
