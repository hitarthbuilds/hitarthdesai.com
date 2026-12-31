---
title: "Seven Fields, 1.4 GB: The Check That Kept Killing SeerFlow's Worker"
seoTitle: "Loading Whole ORM Rows and Running Out of Memory | Hitarth Desai"
description: "A SeerFlow payout check loaded 80,000 whole orders to read a few fields from each. One run took 1.4 GB, and two at once killed the worker. How we fixed it, and how the release check now measures memory and names the page at fault."
excerpt: "The check needed an order's status, date and amount. It loaded everything we had ever been told about that order, 80,000 times. One run fitted in memory. Two didn't."
slug: handful-of-fields-whole-rows-memory-seerflow
date: 2026-12-31
tags:
  - SeerFlow
  - performance
  - SQLAlchemy
  - Python
  - background jobs
  - release engineering
  - architecture
canonical: https://hitarthdesai.com/blog/handful-of-fields-whole-rows-memory-seerflow/
---

After every sync, [SeerFlow](https://seerflow.in) compares a store's orders with the payouts it has received. If a refund doesn't show up in the payouts, or a payout came up short, this is the check that notices.

Between 21 and 24 December it took down the background worker nine times.

## What a row weighs

An order in our database has a few small columns: a status, a date, an amount, an ID. It also has one large one. We keep the store's full reply for each order, because sooner or later someone asks a question the small columns can't answer. That reply is about 3 KB.

The check asked for orders the usual way:

```python
orders = list(session.scalars(
    select(Order).where(Order.brand_id == brand_id, Order.ordered_at >= start)
))
```

`select(Order)` means every column. So for each order it fetched the reply, parsed the JSON into Python dictionaries, and then read the status and the date.

For a large store that's about 80,000 orders. On disk, 80,000 replies of 3 KB are around 240 MB. In Python they took 1.4 GB, because every string and small dictionary in the parsed reply is an object with its own overhead.

## Why it wasn't every time

All our background queues share one container with 3 GB. One run at 1.4 GB fits. Two at once need 2.8 GB before anything else has had a byte, and the system kills the process.

So the check passed whenever it ran alone, and died when it overlapped with another run like it. A second job, which checks our prediction models, read orders in the same way. By 26 December there had been 228 of these runs in under a week, so there were plenty of chances to collide.

A process that's killed for memory doesn't raise an exception. There's no traceback pointing at the query, only a worker that stopped.

## Ask for what you read

The fix names the columns:

```python
ORDER_COLUMNS = (
    Order.id, Order.provider, Order.status,
    Order.ordered_at, Order.external_order_id, Order.net_amount_paise,
    func.coalesce(
        func.nullif(Order.metadata_json["orderNumber"].as_string(), ""),
        Order.external_order_id,
    ).label("ref"),
)

orders = list(session.execute(select(*ORDER_COLUMNS).where(...)))
```

Six are plain columns. The seventh is the order number the shop knows, which exists only inside the reply. The database now takes that one value out and sends it, and the rest of the reply stays where it is.

The rows that come back still answer to `order.status` and `order.ordered_at`, so the code below the query hardly changed.

To see the size of the difference, I made 80,000 orders with a 2.3 KB reply each and read them both ways:

| Query | Extra memory at peak | Time |
| --- | --- | --- |
| Whole orders | 1,283 MB | 8.0 s |
| Named columns | 46 MB | 0.6 s |

That's a small script using SQLite and invented orders, not SeerFlow's servers. The gap is the point, not the exact figures.

## Finding the next one

Fixing one query doesn't tell you where the others are. Before a release we already open every page for every brand on a temporary copy of the production database, first with the live version and then with the new one. That rehearsal had two gaps.

**If a page killed the process, we lost the evidence.** Answers were written out once, at the end. A killed process never reaches the end, so we knew that something had died but not what.

Now it writes one line before it asks and another when it gets the answer (made-up values here):

```json
{"ask": "brand-1 /payouts/differences"}
{"answer": "brand-1 /payouts/differences", "status": 200, "ms": 412, "mb": 310}
```

A question with no answer after it is the page that did it. The rehearsal then starts a new process, skips what has already been asked, and carries on. One bad page no longer hides the ones after it.

**It timed pages but never weighed them.** Linux records the most memory a process has ever used, as `VmHWM` in `/proc/self/status`. That's a high-water mark, so one heavy page would make every later page look heavy too. Writing `5` to `/proc/self/clear_refs` resets it, and we do that before each request:

```python
Path("/proc/self/clear_refs").write_text("5")
reply = client.get(url)
peak_kb = re.search(r"VmHWM:\s+(\d+)", Path("/proc/self/status").read_text())[1]
```

Any page that goes over 1,000 MB now fails the release. The live API has 2 GB for everyone together, so a page that needs half of it is already a problem, even if it answers quickly and correctly.

## What it still doesn't handle

**The peak includes what was there before.** Resetting the mark brings it down to what the process holds now, not to zero. If an earlier page left something behind, the next one is charged for it.

**It weighs pages one at a time.** The original failure needed two jobs at once. The limit leaves room for that, but nothing in the rehearsal proves two heavy things can run together.

**It weighs pages, not jobs.** The payout check that started this isn't a page, so this measurement wouldn't have caught it.

**Memory still grows with the store.** Naming the columns made each order far smaller, but the check still holds a whole window of them at once. A store many times larger would need them read in batches.

## What I'd take from it

1. **Know your widest column.** One stored API reply can outweigh all the other columns in the row put together.
2. **Loading a whole object is a decision.** ORMs make it the default, which is fine for one order and expensive for 80,000.
3. **Size on disk isn't size in memory.** Parsed JSON can take several times the space of its text.
4. **Write down the question before you ask it.** If the process dies, the unanswered line tells you where.
5. **Give memory a limit in the release check, as you would for errors.** A page can be right and fast, and still take the server down.
