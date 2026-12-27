---
title: "The Report That Never Finished: A Hidden Quadratic Loop in SeerFlow"
seoTitle: "A Hidden Quadratic Loop in a Python Report Job | Hitarth Desai"
description: "SeerFlow's 90-day profit report worked for small stores and never finished for the largest one. The cause was a list scan whose result was thrown away, once per order. How we fixed it, tested it and changed what we rehearse before a release."
excerpt: "The report worked for small stores and never finished for the largest one. The cause was four lines that read every order, built an answer, and then threw it away. Once per order."
slug: report-that-never-finished-quadratic-seerflow
date: 2026-12-27
tags:
  - SeerFlow
  - performance
  - Python
  - background jobs
  - testing
  - release engineering
  - architecture
canonical: https://hitarthdesai.com/blog/report-that-never-finished-quadratic-seerflow/
---

[SeerFlow](https://seerflow.in) builds a 90-day profit report for each D2C brand that uses it. It takes sales, removes product cost, shipping, fees and returns, and then shares out costs that belong to no single order, such as salaries.

For most stores the report was fine. For the largest one, with tens of thousands of orders in the window, it never finished.

## What the job does

The report runs in a background worker. A run may last 870 seconds before the worker stops it. That's a known limit, so the job is built to pause: it works through orders in pages, saves each page, and picks up from the last saved page on the next run.

Sharing out team costs comes after the pages. It happens in memory, in one go, and nothing is saved partway through. For the largest store that step alone took 404 seconds of an 870-second run. A run that was stopped there had to do the whole step again next time.

## The loop

A team cost arrives with its shares already worked out. Each share has a key, which is either an order's ID or a sales channel. A channel's share still has to be split across that channel's orders, in proportion to their sales. An order's share needs nothing more: it belongs to that order.

Simplified, the code said this:

```python
for key, amount in shares.items():
    weights = {o["id"]: o["sales"] for o in orders if o["channel"] == key}
    if key in orders_by_id:
        weights = {key: 1}
    split(amount, weights)
```

Every line is correct, and so is the output. But look at the order of the two assignments. The first reads every order in the store to find the ones in a channel called `key`. When `key` is an order's ID, no channel has that name, so the scan finds nothing. Then the second assignment replaces the empty result.

When a cost is shared per order, there's one share for each order. So every order triggers a full read of all the orders.

The dictionary that makes the scan unnecessary, `orders_by_id`, was already there. It was just asked second.

## The fix

Ask it first:

```python
for key, amount in shares.items():
    if key in orders_by_id:
        weights = {key: 1}
    else:
        weights = {o["id"]: o["sales"] for o in orders if o["channel"] == key}
    split(amount, weights)
```

The scan now runs only for a channel, and a store has a handful of those.

To see the shape of it, I timed those two versions on made-up orders, leaving out the split itself:

| Orders | Order reads, before | Before | After |
| --- | --- | --- | --- |
| 1,000 | 1 million | 0.016 s | 0.1 ms |
| 4,000 | 16 million | 0.24 s | 0.5 ms |
| 16,000 | 256 million | 4.1 s | 2.8 ms |

Four times the orders takes about sixteen times as long. At 1,000 orders you'd never notice. These are timings from a small script, not from SeerFlow's servers, where the rows are bigger and there are several costs to share.

## A test that doesn't use a clock

The obvious test is to build a big store and check that the job takes less than some number of seconds. Those tests are slow, and they fail when the build machine is having a bad day.

What we wanted to say was simpler: *an order's own share must not read the list of orders.* So the test passes in a list that refuses to be read:

```python
class NeverScanned(list):
    def __iter__(self):
        raise AssertionError("every order was read again for one order's own share")
```

Two orders are enough. If someone brings the scan back, the test fails at once and the message says why.

## Why nothing caught it

The code was right, so the tests that check figures passed. They use small stores, so they were quick too.

We also rehearse releases on a temporary copy of the production database. The rehearsal opened every page for every brand and rebuilt every brand's stored history. It never ran this report, because the report isn't a page. It's a job that a page asks for.

The rehearsal now makes the 90-day report for every brand, using the live worker's own job and its 870-second limit. A large store may pause and carry on, up to four runs. If it needs more, the rehearsal fails.

That step drops any report jobs already waiting, so they don't get measured too. You'd never want that on the real database, so it checks the database address first and refuses to run on anything but the copy.

## What it still doesn't handle

**The step still can't pause.** It's now short enough not to need to. If it grows again, it will have the same weakness: work that isn't saved gets repeated.

**The test guards one loop.** `NeverScanned` protects this function. A similar scan somewhere else would have to be caught by the rehearsal, which is later and slower.

**The rehearsal only knows today's stores.** It proves the report finishes for the largest brand we have now. It says nothing about one three times the size.

## What I'd take from it

1. **Look for work that's thrown away.** An assignment that's overwritten two lines later is easy to read past, and it can be the most expensive line in the job.
2. **A pausable job is only as pausable as its longest unsaved step.** Saving pages didn't help when the slow part came after them.
3. **Test the rule, not the time.** "Doesn't read the list" is exact. "Under two seconds" depends on the machine.
4. **Rehearse the jobs, not just the pages.** Use the real time limit and the largest real customer, because small data hides this kind of bug completely.
