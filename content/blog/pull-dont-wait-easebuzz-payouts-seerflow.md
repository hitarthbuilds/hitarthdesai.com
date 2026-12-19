---
title: "Seven Weeks of Silence: Why SeerFlow Stopped Waiting for Easebuzz Webhooks and Started Asking"
seoTitle: "Webhook vs Polling for Payment Gateway Payouts: Pulling Easebuzz Settlements Day by Day | Hitarth Desai"
description: "Three brands connected Easebuzz to SeerFlow with a webhook address, and in seven weeks not one payout arrived. How we switched to reading payouts with the merchant's key and salt, made the first contact forgiving, and stopped one unreadable day from holding back every day after it."
excerpt: "A webhook integration that never fires looks exactly like a merchant with no payouts. After seven quiet weeks, SeerFlow started asking Easebuzz for payouts one day at a time. The interesting part wasn't the polling. It was deciding what to do with a reply nobody had seen before."
slug: pull-dont-wait-easebuzz-payouts-seerflow
date: 2026-12-19
tags:
  - SeerFlow
  - payments
  - integrations
  - webhooks
  - data correctness
  - D2C ecommerce
  - Python
  - architecture
canonical: https://hitarthdesai.com/blog/pull-dont-wait-easebuzz-payouts-seerflow/
---

[SeerFlow](https://seerflow.in) tells an Indian D2C brand how much cash it has, how much is on the way, and when it lands. To do that it needs every payout the payment gateway sends to the brand's bank.

For Easebuzz, the original design was push: the merchant gave SeerFlow their registered email, pasted a SeerFlow webhook address into Easebuzz, and payouts would arrive as events. Three brands connected that way. In seven weeks, Easebuzz delivered nothing.

That's the worst failure mode a webhook has, because it doesn't look like a failure. A webhook that never fires and a merchant with no payouts produce the same thing: no rows. SeerFlow could raise a "not delivering" alert, but all the alert could do was tell the merchant to go and find a setting in someone else's dashboard.

So we flipped it. SeerFlow now asks Easebuzz for the payouts itself.

## Push to pull

A new Easebuzz connection now asks for three things: the Merchant Key, the Salt, and the registered email. The key and salt are the same values the brand's checkout already uses. An account that's already connected can add or replace them on their own route, which is owner and finance-admin only, rate limited, written to the audit trail, and checked live with Easebuzz before anything is saved. Their webhook address and every payout already stored stay exactly as they were. Webhooks still work if they ever start arriving; they're just not what we depend on any more.

The read itself is a walk over days: **one day per request, two seconds apart**, going back as far as two years. Day-sized requests are slower than a single date range, but they give every request a clear meaning ("the payouts for 3 November") and a clear failure ("we could not read 3 November"). That turned out to matter more than speed.

## The first reply nobody had seen

Here's the uncomfortable fact the second commit opens with: **nobody on the team had seen a real Easebuzz reply.** We had documentation and a contract fixture. We didn't have a merchant's actual response. The first real answer would arrive the moment the first brand pressed Save.

That changes how saving a key has to behave. A strict check ("save only on a clean success") sounds careful, but if Easebuzz words its success slightly differently from the docs, a merchant with perfectly good credentials gets told they're wrong. So saving a key and salt now has four outcomes, not two:

| Easebuzz answers | Saved? | What the merchant reads |
| --- | --- | --- |
| An explicit refusal | No | The key and salt weren't accepted, and where they come from |
| Out of reach (network error, timeout, HTTP 5xx, "try later") | No | Easebuzz couldn't be reached; try again in a few minutes. The values aren't blamed. |
| A success | Yes | Connected |
| Anything else | Yes | Saved; SeerFlow couldn't read Easebuzz's reply yet, and is looking at it |

The fourth row is the interesting one. An answer that isn't a refusal and isn't an outage is treated as *probably fine, not yet understood*. The key is saved, the first read is queued, and an operator gets the reply's **field names** and Easebuzz's sentence, never its values, so we can teach the adapter the real shape without anyone handling merchant data.

The asymmetry is deliberate. When checking a login that's *already stored*, the rule stays strict: an unreadable answer never clears a key Easebuzz explicitly refused. Being forgiving at the door and strict about what's already inside are the same principle (don't destroy information on an answer you can't read), applied to two different starting states.

## Recent days first

A two-year walk is about 730 requests, two seconds apart, plus however long Easebuzz takes to answer each one. A brand that connects at 11am shouldn't have to wait until the afternoon to see last week's payouts.

So the first read takes **the last 30 days and today** before anything older, then walks back in time from there. The cursor splits in two, recent and older, and every later run does the recent days first before it spends any time on history:

```python
# A first read takes this many of the most recent days before any older one.
_RECENT_DAYS = 30
```

The current cash picture fills in within minutes. History fills in behind it.

## One bad day held everything behind it

The first version of the walk had a rule that sounded safe: if a day's reply can't be read, **hold the walk on that day** and try it again next run. Don't skip ahead, don't guess.

Then the obvious thing occurred to us. Easebuzz may well word "no payouts on this day" as something that isn't a success: a Sunday, a bank holiday, a day before the account existed. With the walk held on such a day, the first weekend stopped every day after it. A merchant would get the last 30 days and then almost nothing older, until someone shipped a code change.

The hold was protecting an ordering that didn't exist. Each day is its own request; nothing about 2 November depends on having read 3 November. So the fix was to **pass over an unreadable day and remember it**, instead of stopping on it:

```python
#: Cursor key of the days whose reply could not be read, oldest first. Each is
#: passed over, never read as a day without payouts, and asked for again after
#: the recent days of every read until it reads.
UNREAD_DAYS = "unreadDays"
```

A day counts as unreadable when the reply is neither a success nor a refused login, when it's a "success" with no payout list under any name the adapter knows, or when every row in it fails to parse. The walk goes on to the next day. After its recent days, every scheduled read and every "Sync now" asks again for at most 50 remembered days, newest first. A day that reads is stored and forgotten.

What we were careful *not* to change:

- **A refused login still stops everything.** That's a real answer about the credentials, and it follows the key-refused path.
- **Easebuzz out of reach is still a failed read** that retries. An outage isn't an unreadable day; it's no reply at all.
- **An unreadable day is never a day without payouts.** While any day is still remembered, the read is neither "complete" nor "authoritatively empty", so nobody, operator or merchant, is ever told "no payouts" on the strength of a reply we couldn't read.

And the merchant reads something calm and true next to how far back their payouts reach: *"N days could not be read yet; we are looking at it. There is nothing you need to do."* Remembered days never mark a sync as partial or failed for the merchant, because nothing they could do would fix it.

## The test that caught the shortcut

The pass-over change shipped with one bug, and CI caught it twelve minutes later.

When a day was remembered because every row on it was unreadable, the new code remembered the day but stopped *refusing its rows*. That sounds harmless, since the day will be asked for again anyway. But a row with no payout ID is supposed to be counted as rejected and quarantined for a look, and a separate batch money-guard test pins exactly that rule: "a row with no payout id is counted as rejected, as today." It failed in Cloud Build.

The fix kept both behaviours: the rows are refused and quarantined as before, *and* the day is remembered and asked for again. Two mechanisms, two jobs. Quarantine answers "what did we see that we couldn't use?"; the unread-days list answers "what haven't we finished reading?". Merging them would have made one of those questions unanswerable.

## What I'd take from it

1. **Silence is not data.** A push integration that never fires needs a way to be told apart from "nothing happened". If you can't tell them apart, pull.
2. **Be forgiving where the cost of a wrong "no" is high, and strict where the cost of a wrong "yes" is high.** Saving a new key leans forgiving; clearing a stored one stays strict.
3. **Don't serialise work that isn't ordered.** Holding a walk on one day felt careful, but it turned one weekend into a missing year.
4. **An unread answer gets its own state.** Not success, not empty, not failed: *remembered, and asked again*. The same third state as [unknown is not zero](/blog/unknown-is-not-zero-cash-forecast-seerflow/), [refused is not a wrong password](/blog/refused-is-not-wrong-password-seerflow/), and [paid out means said so](/blog/settled-statuses-allowlist-seerflow/).

The webhook address is still there, and if Easebuzz ever starts calling it, those payouts will be checked and stored like any other. SeerFlow just doesn't wait for them any more.
