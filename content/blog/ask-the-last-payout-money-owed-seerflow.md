---
title: "Ask the Last Payout: How SeerFlow Works Out What a Gateway Still Owes You"
seoTitle: "Estimating Unsettled Gateway Money From the Last Payout | Hitarth Desai"
description: "SeerFlow estimated prepaid money owed as the last two business days of orders. That counted orders already paid out and lost orders a late gateway still held. The newest payout now sets the cut-off, and old or unread payouts don't count as evidence."
excerpt: "A T+2 rule says the last two business days of prepaid orders are still with the gateway. It's wrong on the morning a payout lands, and it's wrong when the gateway is late, which is when the merchant most needs the number. The newest payout is better evidence than the calendar, as long as you know when to stop believing it."
slug: ask-the-last-payout-money-owed-seerflow
date: 2026-12-22
tags:
  - SeerFlow
  - payments
  - settlements
  - cash flow
  - data modelling
  - Python
  - architecture
canonical: https://hitarthdesai.com/blog/ask-the-last-payout-money-owed-seerflow/
---

[SeerFlow](https://seerflow.in) doesn't connect to a merchant's bank account, so it can't show a bank balance. It can show the money in the pipe between a sale and the bank. One part of that is prepaid orders: the customer has paid, the payment gateway has the money, and the brand doesn't have it yet.

The obvious way to estimate that is the settlement cycle. Indian gateways commonly settle on T+2 business days, so the last two business days of prepaid orders should still be with the gateway. SeerFlow did exactly that, and it was wrong in both directions.

## Two ways a calendar gets it wrong

Take a brand with one prepaid order a day. It's Wednesday 28 October. Two business days back is Monday, so the rule counts Monday, Tuesday and Wednesday as owed.

**The payout already landed.** This morning's payout covered Monday's order. The money is on its way into the bank, and SeerFlow still lists it as owed.

**The payout is late.** The last payout was a week ago, on Wednesday the 21st. Every order since the 20th is unpaid, nine days of them. The rule still counts three. The older orders drop off the total as they age, as if they'd been paid.

The second case is the worse one. The longer a gateway holds your money, the more of it the page forgets.

## Why not match each order to its payout?

That would be the right answer, and the data doesn't allow it. The orders SeerFlow receives carry no payment id that a payout could be matched to, so nothing joins an order to the payout that paid for it.

What it does have is the date of each payout, and that date says a lot. If a gateway pays two business days after the order, a payout on the 28th pays for orders up to the 26th. Everything from the 27th on is still out, *however late the next payout is*.

So the cut-off moved from today to the last payout:

```python
last = newest_received_payout_date(brand)          # on or before today
if last is None:
    return usual, None                             # usual = two business days back from today

since = business_days_back(last, 2) + timedelta(days=1)
```

That's a simplified version of the real query, which only looks at payment gateways, at rupee payouts, and at payouts that [count as received](/blog/settled-statuses-allowlist-seerflow/).

Run the two cases again:

| Situation on Wed 28 Oct | Old rule | From the last payout |
| --- | --- | --- |
| No payout on record | 3 orders | 3 orders |
| Payout this morning | 3 orders | 2 orders, since 27 Oct |
| Last payout Wed 21 Oct | 3 orders | 9 orders, since 20 Oct |

Those numbers come straight from the integration tests.

## When to stop believing the last payout

An old payout has two possible meanings. Either the gateway is late, or SeerFlow is missing something. Treating the second as the first would be a nasty bug: a brand that switched gateways in March would see every order since then as money owed.

So an old payout only extends the window if two things hold:

```python
late = (
    read_at is not None
    and now - read_at <= timedelta(days=2)   # we have looked recently
    and (today - last).days <= 14            # the gateway is still in use
)
return (since, last) if late else (usual, None)
```

- **We've looked recently.** Payouts are read with every sync, twice a day. If the last successful sync is more than two days old, the gateway may well have paid without SeerFlow knowing. "No payout" and "no payout that we've seen" are different claims.
- **The gateway is still in use.** After 14 days without a payout, the likelier story is that the brand stopped using it.

If either fails, the estimate goes back to the plain two-day rule. That isn't a better number, but it's a bounded one, and it doesn't claim evidence it doesn't have.

There's an asymmetry here. A *recent* payout, one that moves the cut-off forward, needs no freshness check. If we've seen the payout, it happened, and a stale sync can't undo it. Only the *absence* of a payout depends on having looked. It's the same idea as in [how reconciliation treats missing records](/blog/reconciliation-exceptions-seerflow/): absence is only evidence if you were watching.

## The label has to change with the number

The line under the total used to say one thing in every case:

> ₹2,40,530 prepaid orders, last 2 business days

When a payout sets the cut-off, it now says so:

> ₹2,40,530 prepaid orders, since 27 Oct, not in a payout yet

The API returns the payout date and the first unpaid day, or nulls when only the calendar was used. The page picks its wording from those fields, so the merchant can tell which kind of estimate they're looking at. "Since 20 Oct" also does something "last 2 business days" never could: it shows that the gateway is late.

The line still ends with "est.", because it still is one.

## One cut-off, two readers

Two parts of the backend need this figure. One returns the total, and the other returns the individual rows with expected dates. If each worked out its own cut-off, they'd disagree the first time somebody edited one of them.

Both call the same function, and the tests check them against each other in every scenario:

```python
assert sum(row.amount_paise for row in rows) == owed.prepaid_unsettled_paise
assert len(rows) == owed.prepaid_unsettled_orders
```

That's the [one calculation, many screens](/blog/one-calculation-many-screens-seerflow/) rule applied inside the server.

## The known-defects list got more honest

SeerFlow has a set of golden scenarios with hand-worked answers, and a list of the ones it's known to get wrong, each with a reason. This one used to read: *ignores payouts: settled shows owed, overdue disappears*.

It would have been easy to delete the entry. But an estimate by date can still differ from the exact order-by-order answer, so the entry stayed, with a new reason: it goes by the date of the last payout, *because no store or gateway sends an id that joins an order to a payout*.

The entry used to describe a bug. Now it describes a limit in the data, and what would have to change to remove it.

## What I'd take from it

1. **Prefer an event to a schedule.** A settlement cycle says what should happen. A payout says what did.
2. **Check how your estimate behaves when things go wrong.** A rolling window looks fine on a normal day and quietly forgets money on a late one.
3. **Seeing something and not seeing it need different proof.** A payout you've read is a fact. A missing payout is only a fact if you looked.
4. **Bound every inference from old data.** Decide in advance when an old record stops meaning "late" and starts meaning "gone".
5. **Say which method produced the number.** If the calculation can fall back, the label should too.
6. **When a fix is partial, rewrite the known issue instead of closing it.** The new reason tells the next person where the limit is.
