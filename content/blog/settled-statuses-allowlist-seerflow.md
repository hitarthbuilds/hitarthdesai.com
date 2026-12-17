---
title: "Paid Out Means Said So: Why SeerFlow Switched Payout Statuses From a Denylist to an Allowlist"
seoTitle: "Denylist vs Allowlist for Payment Gateway Statuses: Counting Only Settled Payouts as Cash Received | Hitarth Desai"
description: "SeerFlow counted any payment-gateway payout as cash in the bank unless its status was on a short list of failed or pending words, so an on-hold or unfamiliar Cashfree status read as money received. How we turned that into an allowlist of statuses that mean paid out, kept the raw status, let a later read clear it, and fixed the allowlist itself when it first shipped too tight."
excerpt: "For months, a Cashfree payout counted as cash in the bank unless its status was one of six words meaning failed or pending. Anything else, including ON_HOLD, counted as received. The fix was to flip the list around. The first version of the flipped list was too strict, and the follow-up was about what 'conservative' actually means for money."
slug: settled-statuses-allowlist-seerflow
date: 2026-12-17
tags:
  - SeerFlow
  - payments
  - data correctness
  - integrations
  - D2C ecommerce
  - Python
  - architecture
canonical: https://hitarthdesai.com/blog/settled-statuses-allowlist-seerflow/
---

[SeerFlow](https://seerflow.in) tells an Indian D2C brand how much cash it has, how much is on the way, and when it lands. A lot of that rests on one small question it asks thousands of times a day: *has this payout reached the bank?*

The answer comes from the payment gateway. Each payout carries a status, and every money figure in SeerFlow (cash received, settlement lag, reconciliation, the cash forecast) reads one SQL predicate, `payout_received()`, to decide which payouts count. Last week's data audit found that predicate asking the question backwards.

## The denylist

Here is the status check as it stood:

```python
status = func.lower(func.coalesce(Settlement.payload["status"].as_string(), ""))
return and_(
    status.not_in(("failed", "created", "pending", "processing", "cancelled", "reversed")),
    ...
)
```

Read it carefully: a payout counts as received **unless** its status is one of six words that mean it didn't. That's a denylist, and it has the usual flaw of denylists. It's only as good as your knowledge of every way the answer can be "no".

Cashfree, one of the gateways SeerFlow connects to, has more ways of saying "not yet" than those six. A settlement can be on hold. It can be initiated and still in progress. And there's always the status nobody has seen before, because a provider added it or spells it differently on one endpoint. Every one of those fell through the list and counted as cash already in the bank.

For a cash product, that's the expensive direction to be wrong in. Overstating received cash makes the brand's balance look healthier than it is, makes in-transit money vanish (it's already "received", after all), and can quietly settle a reconciliation exception that should still be open. Understating it is annoying; overstating it is the kind of number someone makes a payroll decision on.

## Flip the question

The fix was to ask the adapter, not the predicate. The Cashfree adapter is the one piece of code that knows Cashfree's vocabulary, so it now holds the list of statuses that *mean paid out*:

```python
#: Cashfree settlement statuses known to mean the money was paid out.
SETTLED_STATUSES = frozenset({"completed", "success"})

def _unconfirmed_status(raw: Any) -> str | None:
    """The status, lower-cased, when it is not one known to mean paid out."""
    status = str(raw or "").strip().lower()
    return None if not status or status in SETTLED_STATUSES else status
```

`completed` and `success` came from the one source we could point at: the documented settlement entity for Cashfree's `x-api-version 2023-08-01`, which the repo already records as a contract fixture (`status: "completed"`, `event_status: "SUCCESS"`).

When the adapter normalises a payout, it now writes one extra key into the stored payload:

```python
payload={
    "status": item.get("status"),
    RECEIPT_UNCONFIRMED: _unconfirmed_status(item.get("status")),
    ...
}
```

and `payout_received()` grows one condition: `receiptUnconfirmed` must be empty.

A few decisions in there are worth spelling out, because each one was a choice between two reasonable options.

**Store it, don't drop it.** A payout with an unfamiliar status isn't thrown away or quarantined. It's stored with its real status, gross, fees and net, so it shows up in history and in-transit views; it just doesn't count as *received*. Losing the row would trade one wrong number for another.

**The key is always written, even as `None`.** That's what lets a later read fix it. A payout that arrives as `ON_HOLD` is stored with `receiptUnconfirmed: "on_hold"`. When the next sync reads the same settlement as `completed`, the upsert writes `receiptUnconfirmed: None` over it, and from that moment it counts. If we only wrote the key when it was set, the marker would stick forever.

**The decision lives at the edge, the rule lives in the middle.** The predicate doesn't know Cashfree's words, and it shouldn't. Each adapter decides "is this confirmed?" in its own vocabulary and writes a provider-neutral flag; the shared query only reads the flag. Adding the same guard for another gateway is an adapter change, not a change to every money query.

**Blank still counts.** Older rows, and some Cashfree responses, carry no status at all. Treating those as unconfirmed would have silently removed months of real payouts from every figure the moment the change deployed. So a blank status behaves exactly as before, and there's no migration over stored rows. That was a deliberate scope limit: fix the door, don't rewrite the history behind it.

The integration test walks the whole lifecycle: an older payout with no status counts; a new one read as `ON_HOLD` is stored with its status and its ₹976.40 net but doesn't count; the same settlement read again as `completed` does.

## The allowlist was too tight

The first version shipped with exactly two words, and the commit message said so on purpose:

> Assumed, conservatively: Cashfree statuses not in the repo's documented example, such as "PAID" or "SETTLED", are not taken to mean paid out until someone confirms them against Cashfree's docs.

The test even pinned it: `PAID` sat in the list of statuses expected to come out *unconfirmed*.

Within the hour that was reversed, and I think the reasoning is the most useful part of this whole change.

"Conservative" sounds like a direction, but it depends on what you're protecting. The audit finding was *don't count money that hasn't arrived*. Excluding `PAID` doesn't serve that: `PAID` and `SETTLED` can only mean paid out, and both counted as received under the old denylist. Leaving them off the allowlist wouldn't make SeerFlow more careful. It would make any real payout worded that way vanish from cash received, from settlement lag, and from reconciliation, which turns a cash-overstatement fix into a cash-understatement bug.

So the list became:

```python
SETTLED_STATUSES = frozenset({"completed", "success", "paid", "settled"})
```

and the test changed with it: `PAID` and `Settled` moved into the expected-to-count set, and `PROCESSING` took `PAID`'s old place among the unconfirmed ones. `ON_HOLD`, `INITIATED` and anything never seen before still stay out.

The rule I took from it: when you move from a denylist to an allowlist, the allowlist's first job is to **not change the answer for anything that was already right**. Seed it with everything the old code correctly accepted, then let it start refusing the things the old code wrongly accepted. Making it as short as your best documentation is a different change, with different risks, and shouldn't ride along under the word "conservative".

## Why this pattern keeps coming up

This is the third post this month where the bug was a system confidently filling in an answer it didn't have. [An unknown cash amount was being read as zero](/blog/unknown-is-not-zero-cash-forecast-seerflow/). [A refused login was being read as a wrong password](/blog/refused-is-not-wrong-password-seerflow/). Here, a status SeerFlow didn't recognise was being read as "paid".

The shape of the fix is the same each time:

1. **Name the third state.** Not "received" or "not received", but "we hold this payout and can't yet say it arrived."
2. **Decide it where the knowledge is.** The adapter knows Cashfree's words; the money queries don't need to.
3. **Make it recoverable.** The next read can clear the flag; nothing has to be repaired by hand.
4. **Don't move the floor under existing data.** Blank statuses and stored rows behave as before.

Denylists are tempting because they're short and the happy path works on day one. But for anything that turns into a rupee figure on a merchant's screen, "count it unless we know it's bad" is the wrong default. "Count it when the provider says so" costs four words in a frozenset, and it means a status we've never seen shows up as *in transit*, not as cash in the bank.
