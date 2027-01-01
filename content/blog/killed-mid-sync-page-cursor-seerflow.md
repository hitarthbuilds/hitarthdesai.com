---
title: "Killed Mid-Sync: How SeerFlow Picks Up an Import Without Losing or Repeating an Order"
seoTitle: "Resuming a Killed Background Sync Without Data Loss | Hitarth Desai"
description: "A killed worker can't record that it failed. How SeerFlow saves each page of an import together with its bookmark, finds jobs nobody finished, and tests the kill, plus two bugs those tests turned out to miss."
excerpt: "When a worker is killed, no error handler runs and the job says \"running\" forever. Recovery has to come from what was already saved. Here's how SeerFlow does it, and what I found when I broke it on purpose."
slug: killed-mid-sync-page-cursor-seerflow
date: 2027-01-01
tags:
  - SeerFlow
  - reliability
  - background jobs
  - data engineering
  - PostgreSQL
  - testing
  - architecture
canonical: https://hitarthdesai.com/blog/killed-mid-sync-page-cursor-seerflow/
---

Yesterday's note was about [a check that kept killing SeerFlow's worker](/blog/handful-of-fields-whole-rows-memory-seerflow). This one is about the other jobs on that worker. What happens to an import that was halfway through a store's orders when the process died?

Running out of memory is only one way to get there. A release replaces the workers, and a job that runs past 25 minutes is stopped by force. In each case the code gets no chance to react. No `except` block runs, and nothing writes down that the job failed.

## The job that says it's running

[SeerFlow](https://seerflow.in) keeps a row for every sync, with a status. A sync that raises an error is marked failed, and a retry picks it up later.

A killed sync never gets that far. Its row says "running", and the retry only looks for "failed", so nobody comes back for it. When we first looked, 274 of these had piled up over 17 days. Each was an import that had quietly stopped.

So recovery needs two things: a safe place to continue from, and something that notices the job is dead.

## Save the page and the bookmark together

An import reads a store's orders a page at a time. After each page we know where the next one starts. We call that the cursor, and it works like a bookmark.

The orders on a page and the new bookmark are saved in one database transaction. Simplified, the loop is:

```python
while True:
    page = adapter.fetch(cursor)
    save_orders(page.records)
    job.cursor = page.next_cursor
    session.commit()          # the orders and the bookmark, or neither
    if page.done:
        break
    cursor = page.next_cursor
```

If the process dies before the commit, the database drops both, and the next attempt reads that page again. If it dies after, both are there, and the next attempt starts on the following page.

Saving once at the end would be simpler, but a long import that keeps getting killed would start from page one every time and might never finish. It would also hold database locks during every slow call to the provider.

There's a second guard. Each order is unique by store, provider and the provider's own order ID, so reading a page twice updates the same rows instead of adding new ones.

## Notice the silence

Every 15 minutes, a small job looks for syncs that started more than 30 minutes ago and still say "running". The limit for any job is 25 minutes, so anything older can't still be working. It marks them failed.

One minute later the normal retry runs, finds them, and continues from the saved bookmark.

Two details matter here:

- **A message can arrive twice.** A worker claims a job with a single update that only succeeds if the job is still waiting. The second worker changes no rows and stops.
- **Old work isn't always worth finishing.** A sync abandoned for more than six hours is retired instead, because newer syncs have usually covered the same ground.

## Killing it on purpose

The tests run a real sync against a pretend provider and kill it at a chosen request. The kill is its own kind of exception:

```python
class Killed(BaseException):
    """Not an Exception: no handler in SeerFlow may tidy up after a kill."""
```

Most error handling in Python catches `Exception`. `BaseException` goes straight past it, which is the closest a test gets to a dead process without starting a real one.

Each test kills the sync, moves the clock on, and lets the two recovery jobs do their work. Then it compares the result with what an unbroken sync gives: 90 orders and the right sales total. Shopify orders, Shiprocket parcels and Razorpay payouts are each killed at several points, both before and after the provider answers. That makes 20 cases, and all of them pass.

## Then I broke the code

For this note I wanted to know what those 20 tests would catch. I took copies of the code and broke each in a different way.

**Copy one saved the bookmark before the orders.** That's the classic mistake: die between the two, and the page is skipped for good. All 20 tests still passed.

They only kill the sync at a request to the provider. By the time the next request goes out, the previous page is fully saved, in either order. The dangerous moment is between two saves, and no test died there.

So I wrote one that did, killing the sync as it starts to save a page:

| Version | Killed while saving the third page |
| --- | --- |
| SeerFlow as it is | 90 of 90 orders |
| Bookmark saved first | 65 of 90 orders |

The real code was right. The tests just couldn't have told us if it weren't.

**Copy two didn't save after each page.** All 20 passed again, and so did my new test. The final answer is still correct, because the retry reads everything from the start. Only the amount of work gives it away. An unbroken sync of that test store saves five pages. Killed at the fourth request and resumed, the real code also saves five in total. The broken copy saves eight.

On a 90-order store nobody would notice. On a large one, that's the import that never finishes.

## What it still doesn't handle

**Those two checks aren't in our test suite yet.** I ran them on copies, to write this. They belong next to the other 20.

**Recovery is slow.** The wait is counted from when the sync started, so a job killed in its first minute sits for at least half an hour. A worker that regularly reported it was alive would let us notice sooner, at the cost of more writes.

**A raised exception isn't a dead process.** The tests roll the database back by hand, as the server would when a connection drops. They don't prove that it does.

## What I'd take from it

1. **A killed process can't report its own death.** Something else has to look for work that went quiet.
2. **Save the data and the bookmark in one transaction.** If they can be saved apart, one day they will be.
3. **Make reading twice harmless.** Then, when in doubt, you can always read again.
4. **Break the code and see whether the tests notice.** A passing test only tells you about the failures it can see.
5. **Check the work done as well as the answer.** Starting over gives the right result, right up to the store that's too big for it.
