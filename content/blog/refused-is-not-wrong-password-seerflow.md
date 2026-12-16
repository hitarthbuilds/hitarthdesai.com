---
title: "Refused Is Not a Wrong Password: How SeerFlow Tells a Bad Login From a Login That Can't See"
seoTitle: "401 vs 403 in API Integrations: Telling a Bad Login From Missing Access, and Stopping Refused Lookups | Hitarth Desai"
description: "Two integration bugs in SeerFlow with the same root: treating every refusal as bad credentials. A Uniware 403 reported as a wrong password, and a courier login refused for every parcel that kept making thousands of lookups a day. How SeerFlow now separates authentication from authorisation, stops a run that can see nothing, and judges that on the whole run, not the first page."
excerpt: "A warehouse API answered 403 and SeerFlow told the brand their password was wrong. It wasn't, and they disconnected. A courier login was refused for every parcel and SeerFlow kept asking, thousands of times a day, for weeks. Both came from one mistake: treating every refusal as a bad login."
slug: refused-is-not-wrong-password-seerflow
date: 2026-12-16
tags:
  - SeerFlow
  - integrations
  - API design
  - error handling
  - D2C ecommerce
  - Python
  - architecture
canonical: https://hitarthdesai.com/blog/refused-is-not-wrong-password-seerflow/
---

[SeerFlow](https://seerflow.in) connects to the systems an Indian D2C brand already runs: payment gateways, couriers, marketplaces, warehouse software. Every one of those connections can be refused. The question that matters for the merchant is not *whether* it was refused but *why*, because the why decides what they should do next.

For a while SeerFlow had one answer to every refusal: your login is wrong. Two bugs this month came from that, and they look different until you notice they're the same bug.

## Bug one: a 403 that said "wrong password"

Uniware (Unicommerce's warehouse platform) signs a user in with a token, then checks, per API call, whether that user may do it. If the user isn't an Admin, or isn't mapped to the warehouse (Uniware calls it a facility) being asked about, the call gets a 403.

SeerFlow's client folded both codes together:

```python
if response.status_code in {401, 403}:
    raise UniwareError("authentication_required", ...)
```

and the screen turned `authentication_required` into "Uniware rejected the saved username or password."

So a brand connected Uniware, the token was granted, the first `facility/search` came back 403, and SeerFlow told them their password was wrong. The password was right. They had nothing to fix where we pointed them, and they disconnected sixteen minutes later.

The fix is one line of logic and a lot of copy:

```python
# 401 = the login/token is bad. 403 = Uniware signed the user in but
# won't let it call this API (not an Admin, or not mapped to the facility).
if response.status_code in {401, 403}:
    code = "authentication_required" if response.status_code == 401 else "access_denied"
    raise UniwareError(code, http_status=response.status_code, operation=path.rsplit("/", 1)[-1])
```

Both codes still get exactly one retry with a fresh token, because an expired token can surface as either. A 403 that survives a fresh token is real, and now it says so: on connect it's a 422 (not a 401) with "Uniware accepted the login, but this user is not allowed to read warehouses. Make the user an Admin with access to the selected facilities", and the connection card shows the same advice with steps that point at Users and facility mapping, not the password field.

The test pins both halves: a 403 is `access_denied` after exactly two calls to the same endpoint, and a 401 is still `authentication_required`.

## Bug two: a courier that said no 4,700 times a day

Couriers like DTDC are *lookup* sources: SeerFlow asks about each tracking number (AWB) it knows and the courier answers with its status. DTDC answers "Not Authorized to view the information" for any AWB the connected login didn't book.

One brand had connected a DTDC login that could see none of their parcels. Every lookup was refused. The run counted the refusals, recorded a warning, and the lookup chain walked on to the next page. When the run's budget ran out, the hourly schedule started it again. About 4,700 refused lookups a day, for three weeks, and the only sign was a line of text on a connector card.

Nothing here was wrong with the password either. The login worked; it was the wrong *account*. But the system had no way to say "this login can see nothing", so it kept asking.

The fix splits refusals by cause. The DTDC adapter now counts refusals of the login itself separately from refusals of a particular parcel:

```python
not_authorised = sum(
    n for reason, n in refused.items() if _NOT_AUTHORISED in reason.lower()
)
if not_authorised:
    details["refusedNotAuthorised"] = not_authorised
```

and the engine has one predicate for "this login is useless here":

```python
@staticmethod
def _every_lookup_refused(*, attempted, unresolved, refused, refused_not_authorised) -> bool:
    return bool(
        attempted
        and refused_not_authorised
        and refused_not_authorised == refused
        and attempted - unresolved <= 0
    )
```

All four conditions matter. Something was attempted; there were login refusals; *every* refusal was a login refusal (not, say, a parcel the courier has never heard of); and no parcel at all was found.

When that's true, three things happen:

- the run reports `moreAvailable: false`, so no follow-up run is chained;
- the connection is marked disconnected with `reauthorizationRequired`, which takes it out of the scheduled syncs and their hourly probes (those only poll active and degraded accounts);
- the merchant reads one sentence, as both the message and the card's next action: *"The DTDC account connected cannot see these parcels; connect the account that booked them."*

Connecting new credentials clears every one of those marks, and the integration test checks that round trip as well as the stop.

## The fix to the fix: judge the whole run

The first version of the stop checked after every page. DTDC's lookup page is eight AWBs. So a brand whose first eight parcels were booked under an older DTDC account had their run stopped, and their connection disconnected, by a login that could see every parcel after those eight.

The decision the code is making is "every lookup in a run was refused". A page is not a run. The in-loop break came out the same afternoon; the run now walks its normal page budget and the check happens once, after the loop. A login that's refused for everything still stops at the end of that run and is never chained again, which is a few dozen wasted lookups instead of thousands. A login that sees *anything* keeps its connection.

The regression test is exactly that case: a first page of eight refusals, a second page of delivered parcels, and the connection must still be connected at the end.

## One distinction, three states

Put together, a provider connection can be refused in three ways that need three different actions from the merchant:

| What happened | What it means | What the merchant does |
| --- | --- | --- |
| Login refused (401, bad token, wrong password) | The credentials are wrong or expired | Re-enter the password or key |
| Call refused after a good login (403) | The user exists but lacks a role or scope | Change the user's role or facility access in the provider |
| Every record refused for a working login | It's the wrong account for this data | Connect the account that owns the data |

Only the first one is about the password. Collapsing all three into it sends the merchant to the one setting that is already correct.

## What I'd take from this

1. **Authentication and authorisation are different errors with different fixes.** Keep 401 and 403 apart all the way from the HTTP client to the sentence on screen.
2. **Retry once with fresh credentials, then believe the answer.** One retry covers token expiry; a refusal that survives it is the provider telling you something true.
3. **Count refusals by cause.** "Refused" is a sum; the useful number is how much of it is about the login and how much about the record.
4. **A source that can see nothing should stop asking.** Turn "every request refused" into a state that ends the chain and leaves the schedule, not a warning that repeats hourly.
5. **Decide on the whole unit you mean.** If the rule is "every lookup in a run", don't check it per page.
6. **Write the error for the person who has to act.** The best error message names the setting to change, and it should never be a setting that's already right.

Earlier in this series: [one set of facts for every provider](/blog/provider-ingestion-normalized-facts-seerflow/), [absence isn't evidence when reconciling payouts](/blog/reconciliation-exceptions-seerflow/), and [counting parcels instead of rows](/blog/count-parcels-not-rows-metric-registry-seerflow/).
