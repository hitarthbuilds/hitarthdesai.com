---
title: "Same Name, Older Rule: What Happens to Saved Reports When the Formula Changes"
seoTitle: "Versioning Saved Reports When a Formula Changes | Hitarth Desai"
description: "SeerFlow changed what its profit report counts as revenue. Every saved report still held the old figure under the same name. How a version on each result keeps them off the screen, and why some old figures are still safe to use."
excerpt: "We changed what counts as revenue. Every report saved before that still had a field called net revenue, holding a different number. The code noticed, asked for a rebuild, and would have shown the old one while it waited."
slug: same-name-older-rule-calculation-version-seerflow
date: 2026-12-30
tags:
  - SeerFlow
  - caching
  - versioning
  - data modelling
  - releases
  - Python
  - architecture
canonical: https://hitarthdesai.com/blog/same-name-older-rule-calculation-version-seerflow/
---

[SeerFlow](https://seerflow.in) works out profit reports for D2C brands and saves them, because a large store's report takes too long to build while someone waits for the page.

On 23 December we changed what the report counts as revenue. The code was new. The saved reports weren't.

## One name, two meanings

The report used to count revenue only from orders that had been fully delivered. Now it counts every order that wasn't cancelled, less refunds and returns, which is the rule our Key numbers page already used.

Take a made-up store with 100 orders of ₹1,000 each, before tax:

| Orders | How many | Old rule | New rule |
| --- | --- | --- | --- |
| Delivered | 60 | ₹60,000 | ₹60,000 |
| Still on the way | 20 | – | ₹20,000 |
| Came back | 10 | – | – |
| Cancelled | 10 | – | – |
| **Net revenue** | | **₹60,000** | **₹80,000** |

Both answers are correct for their own rule. The trouble is that both are saved in a field called `netRevenueMinor`. Nothing about ₹60,000 tells the new page it's answering a different question.

This isn't the usual kind of out-of-date. The orders haven't changed. The question has.

## We had a version, and it wasn't enough

Every saved report carries the version of the rule that made it. When the rule changes, we change one line:

```python
CALCULATION_VERSION = "operating-economics-audit-v8"
```

The code that opens a report already compared the two. If the saved one was older, it asked for a rebuild. That part was right.

Then it returned the old report anyway, marked as waiting to be recalculated.

For new orders, that's what you want. Yesterday's profit is a good stand-in for today's while the new figure is on its way. But it's a stand-in only if both measure the same thing. ₹60,000 beside a note saying "updating" looks like a store that's about to grow by a third.

There was a second way in. A 30-day report moves on every midnight, so until the new day's is ready we show the most recent earlier one. That search didn't check the version either.

## Check it where you look it up

The fix, on 26 December, moved the check into the search itself:

```python
select(Report).where(
    Report.brand_id == brand_id,
    Report.days == days,
    Report.calculation_version == CALCULATION_VERSION,
)
```

Both searches have that line now. A report made by an older rule isn't found, so no later step can decide to show it. The page says the report is being worked out, and every figure on it is empty rather than wrong.

I like that more than a warning label. A label depends on every page showing it and every reader noticing it.

## Half-finished work has a version too

A long rebuild can stop at its time limit and carry on in another run. It keeps a list of the reports it has already finished, so it doesn't do them twice.

If a release lands in the middle, that list is wrong. Those reports were finished by the old rule, and no page will show them. The job kept skipping them all the same.

So the job now records its version as well. If it was paused by an earlier release, it starts again from the beginning.

That exposed another problem. Paused jobs for the same store wait for each other, so that one can finish what it started. A store with three jobs paused by the older release had each of them waiting for the other two, and it got no new report at all. Now only jobs paused by the current release are worth waiting for.

## Not everything old is wrong

Throwing away everything on each change would be simple, and for daily history it would be wasteful. A saved day holds several figures: orders, returns, product cost, fees. A new rule rarely touches them all.

So history keeps two things: the current version, and a list of versions whose costs still hold.

```python
CALCULATION_VERSION = "shared-daily-v3"
COST_VERSIONS = ("shared-daily-v1", "shared-daily-v2", CALCULATION_VERSION)
```

Version 2 changed how returns are counted. Version 3 added net sales before tax. Neither touched product cost, so a day saved by version 1 can still give its cost while its net sales stay unknown until the rebuild.

One version number says a row is old. It takes the list to say which parts of it are still good.

## The test

The test pretends to be the older release. It changes the version, saves a report, changes it back and opens the page. It must find no report, every figure must be empty, and a rebuild must be waiting. It runs once with a report for the current window and once with the day before's, because those were the two ways in.

## What it costs

**Pages are empty after a release.** Until a store's rebuild lands, its report shows nothing. We now release a rule change shortly before one of the two daily syncs, which rebuild the reports anyway. Before the release, a rehearsal on a copy of the database times how long each store will take.

**Someone has to change the line.** If a developer edits the rule and forgets the version, old and new figures mix silently, just as before. Reviewers have to look for it.

**The list of safe versions is a judgement.** We decided that costs hold across all three. If that's wrong for one of them, the mistake will look like an ordinary number.

## What I'd take from it

1. **Save the rule's version with the result.** A name and a date don't say what was counted.
2. **Out of date and out of definition are different.** The first can be shown while you rebuild. The second can't.
3. **Put the check in the query.** If old results are never found, no page has to remember to refuse them.
4. **Version the work in progress as well.** A paused job carries its old rule into the new release.
5. **Say which figures survived.** A change to one rule doesn't have to empty the whole row.
