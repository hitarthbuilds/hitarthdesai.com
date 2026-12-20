---
title: "One Calculation, Many Screens: Why SeerFlow's Pages Stopped Doing Arithmetic"
seoTitle: "Server-Side Metrics for Dashboards: One Calculation per Number and a Test That Blocks Frontend Math | Hitarth Desai"
description: "How SeerFlow moved every figure a merchant reads to one calculation on the server: product sales shared to the paisa after discounts, bank cash added up once, days that add up to the headline, and a frontend test that blocks a release when a page starts summing rows or dividing figures itself, with an allowlist that may only shrink."
excerpt: "The company page counted a brand's orders one way and Key numbers another. Products added up to more than the sales. The home page added up bank balances in the browser, old ones included. SeerFlow now works each number out once, on the server, and a test blocks any page that starts working one out again."
slug: one-calculation-many-screens-seerflow
date: 2026-12-20
tags:
  - SeerFlow
  - architecture
  - metrics
  - data correctness
  - frontend
  - TypeScript
  - Python
  - D2C ecommerce
canonical: https://hitarthdesai.com/blog/one-calculation-many-screens-seerflow/
---

[SeerFlow](https://seerflow.in) shows an Indian D2C brand its sales, returns, fees, cash and forecast across a couple of dozen screens, a phone app, and an assistant called Mimir that answers questions in plain words. For a while, the same number could show up on three of those surfaces with three different values.

None of the values came from a bug in the usual sense. Each one was a reasonable calculation. There were just too many of them.

## How one number becomes three

Here's what the audit turned up:

- **Product sales.** Key numbers split each order's sales, after discounts, across its products. Timeline, Compare, Mimir and Capital allocation multiplied units by list price. One product showed two figures, and the products added up to more than the brand's sales.
- **Bank cash.** The home page and the phone app added up every bank balance in the browser, stale balances included. The forecast and the brand score each had their own loop on the server. That's four totals for "how much cash is in the bank".
- **Orders.** The company overview counted a brand's orders one way and Key numbers counted them another.
- **Daily views.** Clicking a figure opened a daily breakdown that summed whatever each day held. That works for orders. It doesn't work for repeat rates, average order values or distinct customers, and the view called the day with the most returns the "best day".
- **Windows.** Marketing didn't end on the brand's yesterday, the way Key numbers does. Fees & taxes, Quarterly and Demand by region each picked their own 90 days.

Each of these is a small fix. The pattern behind them isn't, and fixing the instances one at a time would just mean the next screen brings a sixth. So on 19 December the rule became explicit: **each number is worked out once, on the server, and every page reads it.**

## The server owns the arithmetic

The move is mostly deletion. A page that used to compute a figure now gets that figure from the API and prints it.

Product sales show what that looks like. There's now one function, `product_lines`, and every screen that talks about products reads it. A product's sales are its share of what the order *sold for after discounts*, split by each line's list value:

```python
# Shared by running total, so rounding never loses or adds a paisa.
upto = func.sum(listed).over(partition_by=OrderItem.order_id, order_by=OrderItem.id)
sold = case((order_sales_expr() > 0, order_sales_expr()), else_=0)
share = cast(sold * upto // whole, BigInteger) - cast(sold * (upto - listed) // whole, BigInteger)
```

The running-total trick matters. If you split ₹1,000 across three equal lines by rounding each share separately, you get ₹333.33 three times and lose a paisa. If each line's share is instead the difference between two rounded running totals, the lines of an order always add up to the order, exactly. Products then add up to the sales every other screen shows, because they're cut from the same number.

List price didn't disappear. It's still what a product's cost is judged against, because that question is "what is a unit priced at?", not "what did it earn?". Two questions, two numbers, and each gets its own name.

Bank cash went the same way. There's one cash position on the server, which feeds the home page, the phone app, the forecast and the brand score. The browser's loop was removed, and so was its test.

## Days that add up to the headline

One case needed more than moving code: daily margins.

Fees and ad spend are known for a *whole window* or not at all. A payout covers many days of orders, and an ad platform reports spend for a range. The old daily view only had a margin after fees on the day a payout actually landed. Timeline blanked a whole month because of one day without a payout. And a stored day kept an *unknown* fee as 0.

The fix treats "fees known" as a property of the window, not of each day. When the window's fees are known, a day with no payout or no spend really did have none, so it gets a margin. When they aren't known, no day pretends they're zero. A new integration test, `test_days_add_up_to_the_headline.py`, holds the rule: add up the days and you get the headline. This is the same principle as [unknown is not zero](/blog/unknown-is-not-zero-cash-forecast-seerflow/), applied to a breakdown instead of a forecast.

The daily drill-down got a related fix. A figure that isn't additive, like a rate, an average or a distinct count, now repeats the figure instead of summing percentages. A daily view should explain the number, not produce a new one.

## A test that blocks the next one

Moving every calculation to the server fixes today. Keeping it that way needs something that fails when a page starts doing arithmetic again. That something is a frontend test, `one-calculation.test.ts`, and it blocks a release.

It looks for the two ways a page works out a number. One is **adding up rows**, a `.reduce(` with a `+`. The other is **making a rate**, dividing two figures and multiplying by 100 or 10,000:

```ts
const SUM = /\.reduce\([^\n]*\+/;
const RATE = /[\w)\]] ?\/ ?[^\n/*]+\* ?(100|10_?000)\b/;
```

Not every division is a second answer, though. The width of a bar is `part / whole * 100`, and no one reads a bar's width as a figure. So lines that size or place a drawn shape pass:

```ts
expect(sums("const total = orders.reduce((sum, o) => sum + o.netPaise, 0);")).toHaveLength(1);
expect(sums("const rate = Math.round((returned / delivered) * 10_000);")).toHaveLength(1);
expect(sums("style={{ width: `${(part / whole) * 100}%` }}")).toEqual([]);
```

A regex is a blunt tool, and that's fine here. The test doesn't have to understand the code. It has to make a new calculation *visible*, so someone has to decide about it on purpose.

## An allowlist that may only shrink

Some pages still do legitimate arithmetic. A merchant typing team costs into a form sees a running total before anything is saved. A list of rounded shares gets nudged so it adds up to 100%. The Reconciliation screen counts the rows it has loaded so it can ask for the next page.

Each of these is listed with a count and a reason, written as *why it isn't a second answer*:

```ts
"components/intelligence/operating-costs-panel.tsx": [2, "the teams the merchant is typing in, before saving"],
"lib/shares.ts": [2, "makes rounded shares add up to 100%"],
"screens/reconciliation-screen.tsx": [1, "rows already loaded, to ask for the next page"],
```

The test compares exact counts per file, in both directions. A new calculation anywhere fails it. So does adding a second one to a file that's already listed, or quietly removing one without updating the list.

The header comment says it plainly: *the list may only shrink: take the figure from the API instead of adding a line.* The next commit did exactly that. Return rates moved into one helper, `lib/return-rate.ts`, so a state's or city's rate comes from its PIN codes' parcels added together, not from an average of their rates. Timeline stopped averaging the rates of its periods and shows one rate from its totals. The pincode table went from five entries to four, Timeline from two to one, and a whole file dropped off the list.

## Readers other than screens

Screens aren't the only things that read numbers. Mimir, the weekly brief, alert rules and the operator dashboard all state figures too, and several of them had their own versions:

- Mimir now states the GST and TDS owed that Fees & taxes states, and the Reconciliation page's own mismatch total.
- Every reader of a forecast totals the days *still ahead*. The Forecast page already did that, but Mimir and the plain-words summary next to it were still quoting the night's totals, including days that were already over.
- The operator's health check compares the shared return figure with a fresh count. It skips daily rows and weekly briefs that were counted under the old rule and will rebuild themselves, so a change of rule doesn't get reported as wrong numbers.

The server-side guard (see the [metric registry post](/blog/count-parcels-not-rows-metric-registry-seerflow/)) now also reads the background workers and the assistant, not just the services behind the pages. An LLM that does its own arithmetic is just another screen with its own answer, and it's arguably the worst kind, because it sounds sure of itself. Mimir reads the same numbers as the pages, and [the AI explains while the backend computes](/blog/ai-explains-backend-computes-seerflow/).

## What I'd take from it

1. **Inconsistency is a design bug, not a set of bugs.** Five screens disagreeing usually means five places allowed to calculate.
2. **Give the server the arithmetic and the frontend the drawing.** The line between "a number someone reads" and "a shape on screen" is sharp enough to test.
3. **Make exceptions say why.** An allowlist with counts and reasons turns a lint rule into a decision record, and an allowlist that can only shrink turns it into a direction.
4. **Exact to the paisa is a property you design for.** Splitting by running totals means the parts add up to the whole by construction, not by luck.
5. **Breakdowns must add up to headlines, or say why not.** A daily view that sums rates, or treats an unknown fee as zero, is a second calculation pretending to be an explanation.

There's an obvious objection: the frontend can no longer do much on its own. That's the point. It prints the number. The server is where the number gets argued about, tested and fixed once.
