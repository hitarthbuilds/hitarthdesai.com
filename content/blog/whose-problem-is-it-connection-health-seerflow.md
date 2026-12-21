---
title: "Whose Problem Is It? Making SeerFlow's Connection Status Tell the Truth"
seoTitle: "Integration Health Status That Blames the Right Party: Fleet-Wide Failure Detection, First-Sync Grace and Visible Rejected Records | Hitarth Desai"
description: "How SeerFlow stopped telling merchants to reconnect when the fault was ours: detecting when Shopify refuses most stores at once, keeping webhooks and uploads from overwriting a login's real state, giving new connections a grace period, dropping a cursor that keeps failing, and listing every record it could not save with the reason."
excerpt: "A wrong app secret on our side would have told every Shopify merchant to reconnect their store. A webhook could flip a refused login back to connected. A store connected five minutes ago showed up as a problem. Each was a status message blaming the wrong party, and each one is now decided by asking who actually failed."
slug: whose-problem-is-it-connection-health-seerflow
date: 2026-12-21
tags:
  - SeerFlow
  - integrations
  - reliability
  - observability
  - error handling
  - Shopify
  - Python
  - architecture
canonical: https://hitarthdesai.com/blog/whose-problem-is-it-connection-health-seerflow/
---

[SeerFlow](https://seerflow.in) reads an Indian D2C brand's store, couriers, payment gateways, marketplaces and ad accounts, then tells the brand what its cash and margins really are. Every one of those sources is a *connection*, and every connection has a status on the Connections page: connected, needs attention, waiting, disconnected.

A status message is an instruction. "Reconnect your store" asks the merchant to do something. When the message is wrong, the merchant does useless work and stops trusting the page. The worst case is when it's wrong because the fault is ours.

In the last couple of days a batch of fixes landed that all answer one question before setting a status: **whose problem is this?**

## When everyone is refused, it's probably us

Shopify access tokens expire and get renewed. If Shopify refuses a store's renewal, the honest reading is usually "this merchant uninstalled the app or revoked access", so SeerFlow marks the store disconnected and asks the owner to reconnect.

That reading breaks when the cause is on our side. A rotated app secret, or a Shopify outage that answers 401 to everyone, looks exactly the same from inside a single store's sync. The nightly sweep already checked for this, but ordinary syncs didn't. One bad deploy of a secret would have marked every store disconnected on its second refusal and told every owner to reconnect.

The fix is to stop judging a refusal in isolation. Each store now records Shopify's last answer to its renewal (`renewed`, `refused` or `unanswered`) with a timestamp. Before a refusal disconnects a store, the sync looks at what Shopify said to the *other* stores in the last 24 hours:

```python
def _refused_at_once(refused: int, renewed: int) -> bool:
    """Whether Shopify is turning down most stores, not one store. That points
    at SeerFlow's side (a rotated app secret, an outage answering 401), so no
    store is asked to reconnect for it."""
    return refused >= 3 and refused >= renewed
```

`renewed` only counts renewals since the *first* refusal in the window, so a healthy morning doesn't outvote a broken afternoon. When the check fires, the store isn't touched. The merchant sees *"Shopify is not renewing SeerFlow's access right now. SeerFlow is looking into it. You do not need to reconnect your store."*, and we get an error log.

A smaller case sits next to it. Shopify's refresh tokens are single-use. If the network drops the reply, Shopify may already have swapped the token, and the next attempt gets refused even though nothing is wrong with the merchant's access. A lost reply is now recorded as `unanswered`, and a refusal that follows one keeps a note of it, so the refusal is explained instead of treated as a revoked store.

This is the same lesson as [telling a bad login from a login that can't see](/blog/refused-is-not-wrong-password-seerflow/), one level up. There it was "a 403 isn't a bad password". Here it's "a refusal isn't the merchant's fault if everyone is getting one".

## Only the login decides the login

Data reaches SeerFlow by three routes: a sync that logs in and reads, a signed webhook the source pushes, and a file the merchant uploads. All three wrote to the same connection status.

So a webhook arriving for a connection whose login had been refused would flip it back to *connected*. Rows arrived, so things must be fine. They weren't: the sync still couldn't log in, and nothing it was supposed to read was being read. In the other direction, one failed webhook delivery marked a courier that syncs on its own as having a problem, even though its next sync would read the same parcels anyway.

The fix captures the connection's state before a webhook is processed, as a closure that can put it back:

```python
def _connection_state(account, status_row) -> Callable[[], None]:
    """The connection's state now, as a call that puts it back: rows that came
    by another way than the login (a webhook, an upload) are not always the
    ones to change it."""
    status, held = account.status, {name: getattr(status_row, name) for name in _CONNECTION_STATE}

    def put_back() -> None:
        account.status = status
        for name, value in held.items():
            setattr(status_row, name, value)

    return put_back
```

After the rows are saved, `put_back()` runs if the login was refused, or if the delivery failed on a connection that syncs on its own. A failed webhook only degrades a connection when that webhook is the *only* way the connection gets data. Otherwise the delivery is retried and the next sync reads the rows, so nothing needs the merchant.

The rule, stated plainly: a status says what the route that owns it last found. Rows arriving by a side door don't prove the front door works.

## A new connection is not a broken one

Connect a store and the first read can take a while: a year of orders, paged. During that time the connection's health was `unknown`, and the summary counted `unknown` with the connections that need attention. A merchant who had just finished setup was told something was wrong.

The change is one line in the frontend's health summary. `unknown` now counts as *waiting* alongside `awaiting_webhook`, for up to three days, and the message says so: *"1 connection is set up and waiting for its first update. No reconnect is needed."* After three days, waiting turns into needs attention, because by then it really does.

A related bug was sneakier. SeerFlow decided whether a connection had delivered data by checking whether the brand had any rows from that *provider*. Rows name their provider, not their connection. A brand that had connected a courier before, disconnected, and connected a new account would see the new one as already delivering, because of the old one's rows. A connection now only answers from its own record when the brand has had another one of the same kind.

## A cursor that keeps failing is dropped, and that's said out loud

Shopify's changed-orders scan pages through a cursor. Sometimes one page fails, and a page that fails because of a stored cursor Shopify no longer accepts will fail forever. Earlier fixes stopped that from blocking new orders. The page was marked and the sync moved on. But the scan for *changes* (refunds, cancellations, deliveries) stayed stuck on that page.

Now a page that fails three syncs in a row has its place dropped, and the scan starts again from the beginning of its window. A history catch-up page that keeps failing after three restarts is tried weekly instead of every 30 minutes. Both outcomes put a message on the Connections card:

> Shopify keeps failing to send some recent changes to your orders, so a few refunds, cancellations or deliveries may be missing. New orders still come in, and SeerFlow asks for the changes again at every sync.

That message is careful about scope. It doesn't say "Shopify is broken" or "reconnect". It says what's missing, what still works, and what SeerFlow is doing about it. Nobody is asked to act, because there's nothing for them to do.

## Every record not saved, with its reason

The Connections page used to show one number: *records rejected*. It was accurate and useless. A merchant couldn't tell which order was missing or why, so couldn't tell whether to care.

The rejected rows were already being kept in a quarantine table (the same idea as the [dead-letter queues](/blog/dead-letter-queues-llm-extraction-pipelines/) I've written about for extraction pipelines). No page listed them. Now there's an endpoint and a card, *Records SeerFlow could not save*, which lists the newest 50 with the source, the record's own number at that source, the reason, and when it was last seen:

```python
still_refused = (
    IngestionQuarantine.tenant_id == tenant_id,
    IngestionQuarantine.brand_id == brand_id,
    IngestionQuarantine.stage != WAITING,
    IngestionQuarantine.resolved_at.is_(None),
)
```

Two details matter. First, a parcel waiting for its order is excluded. It isn't a failure; it links by itself when the order arrives, so listing it would be noise. The same reasoning took waiting parcels out of the webhook's failure count, so a courier that sends a parcel before the store sends its order no longer looks like a failed delivery.

Second, the "and N more" line under the list is counted by the server, as `not_listed`, not by the card adding up what it was given. That's the rule from [yesterday's post](/blog/one-calculation-many-screens-seerflow/) applied immediately: the first version of the card had a `.reduce(` to work out the remainder, and the next commit moved it to the API.

## Uploads that say what they didn't tell us

File uploads got the same treatment:

- **Missing amounts are named.** A courier report with cash-on-delivery parcels but no readable amount used to read those amounts as zero, in silence. They're now counted and named, so a short COD total comes with its explanation. This is [unknown is not zero](/blog/unknown-is-not-zero-cash-forecast-seerflow/) again.
- **The same file twice says so.** Re-uploading identical bytes is allowed, because every row is saved by its own number and a parcel might link this time. But the import now notes when the file was first uploaded, so an unchanged total isn't a surprise.
- **Our bugs aren't the merchant's file.** A `KeyError` used to be caught with corrupt-zip errors and reported as *"This file could not be opened. Upload the report exactly as downloaded."* If the `KeyError` was raised in our own parser, it now propagates as our error. Telling a merchant to re-download a perfectly good file hides a bug and wastes their afternoon.
- **Long order numbers link.** Parcels waiting for an order were parked under a key capped at 64 characters. A longer order number was saved as nothing, so its parcel never linked. The key is now the last 64 digits, used only to find candidates, and the full number still has to match.

## What I'd take from it

1. **Every status is a claim about who failed.** Write down whose fault each state implies before deciding when to set it.
2. **Correlate before you blame.** One store refused is probably that store. Most stores refused at once is probably you. The check is cheap and it prevents the most embarrassing kind of outage email.
3. **Let the route that owns a state be the only one to change it.** Data arriving by a webhook or an upload says nothing about whether the login works.
4. **Give new things a grace period with a deadline.** "Waiting" for three days is honest. "Needs attention" on minute five isn't, and "waiting" forever isn't either.
5. **A count of failures is not a report of failures.** Show the record, the reason, and when it was seen, and leave out anything that will fix itself.
6. **When nothing is needed from the user, say exactly that.** "You do not need to reconnect" is one of the most useful sentences on the page.

None of this made SeerFlow read more data. It made the Connections page stop asking merchants to fix things that weren't broken, and start showing them the things that were.
