---
title: "Half an Hour From When? The Debounce That Kept SeerFlow Rebuilding All Day"
seoTitle: "Debouncing Long Background Jobs: Count From the End | Hitarth Desai"
description: "SeerFlow waited 30 minutes before rebuilding a store's profit reports, and still spent 83% of the time rebuilding them. The wait was counted from the wrong moment. How we moved it, what still runs at once, and what the fix costs."
excerpt: "We made new orders wait 30 minutes before a rebuild. For the largest store, the reports were still being rebuilt 83% of the time. The wait was long enough. It started at the wrong moment."
slug: wait-after-the-work-debounce-seerflow
date: 2026-12-29
tags:
  - SeerFlow
  - background jobs
  - debounce
  - scheduling
  - PostgreSQL
  - Python
  - architecture
canonical: https://hitarthdesai.com/blog/wait-after-the-work-debounce-seerflow/
---

[SeerFlow](https://seerflow.in) keeps profit reports for each D2C brand that uses it. A new order or refund changes them, so it asks for a rebuild.

A busy store gets orders all day, and rebuilding for each one would be a waste. So orders wait a while, and one rebuild covers everything that arrived in the meantime. This is usually called a debounce.

On 27 December we made that wait longer. A day later, the largest store's reports were still being rebuilt 83% of the time.

## Two minutes was too short

The wait used to be two minutes. For a large store a rebuild took ten minutes or more, and an order came in every couple of minutes. By the time one rebuild ended, more orders had already waited long enough, and the next began. The store was being rebuilt all day, and that kept the whole database busy.

So we changed two minutes to thirty. It was a one-line change, and it looked like plenty.

## Where the half hour started

The wait was counted from the first order in the queue. There's a good reason for that. If every new order restarted the clock, a store that never stops selling would never get a rebuild at all.

But look at when that first order arrives. A rebuild takes the orders waiting at the moment it starts. In a busy store the next one turns up a minute or so later, while the rebuild is still running. For the largest store, a rebuild takes 22 minutes:

```text
 0 min   rebuild starts and takes every waiting order
 1 min   a new order arrives, and its half hour begins
22 min   rebuild ends
31 min   the half hour is up, and the next rebuild starts
```

Most of the wait was spent while we were already rebuilding. The gap we thought was 30 minutes was about nine.

On that timeline the store is being rebuilt a little over 70% of the time. The figure we measured was 83%. I haven't traced the difference. Orders aren't the only thing that asks for a rebuild, so that's where I'd look first.

## The wait has to follow the work

If a steady stream of orders is waiting, the share of time spent rebuilding depends on where the wait starts. With a 30-minute wait:

| A rebuild takes | Counted from the first order | Counted from the end of the last rebuild |
| --- | --- | --- |
| 5 min | 17% | 14% |
| 10 min | 33% | 25% |
| 22 min | 73% | 42% |
| 30 min | **100%** | 50% |
| 45 min | **100%** | 60% |

These are worked out, not measured, and they assume the next order arrives as soon as a rebuild starts.

For short jobs the two columns are close, which is why the mistake is easy to miss. Once a job takes as long as the wait, the first column reaches 100% and the wait does nothing. In the second there's always a real half hour of rest.

## The fix

SeerFlow now asks for both. The first order must have waited half an hour, and half an hour must have passed since the last rebuild ended.

We needed somewhere to keep that second time. Each store already has a lease: a database row saying which worker is rebuilding it and when that claim runs out. Once a rebuild ended, the row was cleared. Now the finishing worker leaves the time in it.

Simplified, the check is:

```python
def may_start(job, lease, now):
    if lease.owner and lease.expires_at > now:
        return False          # someone is rebuilding this store
    if job.is_order_batch and lease.expires_at:
        return now - lease.expires_at >= HALF_HOUR   # rest first
    return True
```

With an owner, `expires_at` is when the claim runs out. Without one, it's when the last rebuild finished. That saved adding a column. It also gives one field two meanings, so there's a comment in the code where it's written.

The check happens twice: when the scheduler lists the jobs that are ready, and again when a worker claims one. A job can sit in the queue between the two, and by then the answer may have changed.

## What doesn't wait

The rest applies only to orders and refunds arriving by themselves. Three other requests still ask at once:

- a person opening a report
- a stock reading from a sync
- a cost someone has changed

Someone who has just corrected a product's cost is waiting to see the profit move. Half an hour would look like it hadn't saved.

Two cases needed care. A long rebuild can stop at its time limit and carry on in another run. That pause isn't an ending, so it leaves no time behind and the next run doesn't rest. And a report for a past month doesn't touch the current ones, so finishing it doesn't start the wait again.

## The test

The test sets the clock by hand and replays the timeline above. An order arrives one minute into a 22-minute rebuild. At 32 minutes, when the old rule would have started again, nothing may start. At 53 minutes it must. The changed cost, the past month and the paused run are all checked in the same test.

## What it still doesn't handle

**Reports can be older.** An order that arrives just after a rebuild starts now waits for that one to end, then half an hour, then the next 22 minutes. That's up to about 75 minutes before it shows in a stored report, where it used to be a little over 50. Opening the page can ask for it sooner.

**A rebuild still does everything.** One new order rebuilds the full 30-day and 90-day reports. Resting between rebuilds makes that bearable. Updating only what the order changed would be the real saving, and it's a much bigger job.

**Half an hour is the same for every store.** A small store's rebuild is short and doesn't need that much rest. A wait based on how long the last rebuild took would suit both.

**We don't have the new number yet.** The change is a day old. The table says 42% for this store at the most, from orders alone. I'd want to measure it before believing it.

## What I'd take from it

1. **Ask what a wait is counted from, not only how long it is.** We changed the number first, and the number wasn't the problem.
2. **If the job can take as long as the wait, count from the end of the job.** Otherwise the wait can disappear completely.
3. **Keep the limit on waiting too.** Counting from the first order is what stops a busy store from waiting forever. We needed both rules.
4. **Let people skip the queue.** The rest is for work nobody is watching.
5. **Measure again after the fix.** The one-line change looked right. The 83% is what told us it wasn't enough.
