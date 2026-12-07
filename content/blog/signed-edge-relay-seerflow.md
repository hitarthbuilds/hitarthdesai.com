---
title: "The Signed Edge Relay: How SeerFlow's Public Site Talks to Its Product API"
seoTitle: "Signed Edge Relays, HMAC Client Identity & Fail-Closed Intake in SeerFlow | Hitarth Desai"
description: "Inside SeerFlow's same-origin relay layer: how a public marketing site forwards leads and diagnosis events to a private product API with allowlisted routes, hard body caps, HMAC-signed client identity, consent-aware forwarding and fail-closed defaults."
excerpt: "A marketing site is the most exposed surface a product has, and it still has to write into the product's database. SeerFlow never lets the browser talk to the API directly. Every write goes through a small, boring, signed relay that decides what is allowed, who the caller is, and what happens when anything is missing."
slug: signed-edge-relay-seerflow
date: 2026-12-07
tags:
  - SeerFlow
  - system architecture
  - API security
  - HMAC
  - Next.js
  - fintech
  - AI systems engineering
canonical: https://hitarthdesai.com/blog/signed-edge-relay-seerflow/
---

The last two posts in this series went deep into [SeerFlow](https://seerflow.in)'s core: [AI explains, the backend computes](/blog/ai-explains-backend-computes-seerflow/), and [immutable forecast snapshots](/blog/immutable-forecast-snapshots-seerflow/) that make every cash forecast replayable. Before getting to provider ingestion, I want to take a short detour to the other end of the system: the public website.

It's the least glamorous part of the architecture and the most exposed. Anyone on the internet can hit it, bots hit it constantly, and yet it has to *write* into the product: diagnosis answers, captured leads, calculator results, acquisition events. This post is about the pattern SeerFlow uses for that boundary, which I call the **signed edge relay**.

## The rule: the browser never talks to the product API

SeerFlow's landing site is a Next.js app. The product API is a separate service. The tempting shortcut is to expose the API publicly, enable CORS for the marketing domain and call it from the browser.

SeerFlow doesn't do that. Every write from the public site goes to a **same-origin route handler** on the site itself, which validates the request and relays it to the API server-to-server. The browser only ever sees `/api/...` on the domain it already trusts.

That one decision buys a lot:

- **No CORS surface** on the product API, and no API base URL baked into client bundles.
- **Secrets stay on the server.** Signing keys and intake credentials live in the relay's environment and nowhere else.
- **A single choke point** where size limits, validation, consent and identity are enforced before anything reaches the database.

## An allowlist, not a proxy

A relay that forwards "whatever path you ask for" is just an open proxy with extra steps. SeerFlow's diagnosis relay is a dynamic route, `/api/diagnosis/[resource]`, but the resource is checked against an explicit set of exactly two values: `leads` and `events`. Anything else is a 404 before a single byte is read.

The same goes for methods. The route accepts `POST` and answers everything else with `405` and an `Allow: POST` header. Content type must be `application/json` or the request is rejected with `415`.

Allowlists are dull. That's the point. Every new capability is a deliberate code change that shows up in review, not an accident of path concatenation.

## Size limits, checked twice

Body limits are enforced in two places:

1. **The declared `Content-Length`.** If the header claims more than 64 KB, the relay returns `413` immediately without reading the body.
2. **The actual bytes read.** Headers lie, and chunked requests don't declare a length at all, so the relay measures the buffered body and rejects it again if it's over the cap.

The lead intake is stricter still: 16 KB, then it must parse as a JSON *object* (not an array, not a scalar), and every field is read through a helper that enforces a type and a maximum length. Attribution data (UTM parameters, click IDs, referrer host, session IDs) is copied through an **allowlist of keys**, each capped at 512 characters. Unknown keys are silently dropped instead of being forwarded into analytics tables.

## Client identity: derived at the edge, signed, timestamped

The API needs to know *who* is calling for rate limiting and abuse control, but it must never trust a caller's claim about who they are.

The relay solves this in three steps:

1. **Trust only the edge's own header.** In production, the client address is read from the header the hosting edge sets and normalises itself, never from a caller-supplied `X-Forwarded-For`. In local development, where there's no public trust boundary, it falls back to the last forwarding hop.
2. **Pseudonymise it.** The address is turned into an opaque client key with an HMAC-SHA256 under a server-side secret. The API can count and throttle per client without the relay sending a reusable raw identifier as the identity.
3. **Sign it with a timestamp.** The relay computes a second HMAC over `timestamp.clientKey` and sends the key, the timestamp and the signature as headers. The API verifies the signature before believing any of it, and the timestamp lets it reject stale replays.

Supporting signals that improve server-side conversion matching, like the user agent (truncated to 512 characters) and the visitor's address, travel alongside the signed identity. The API only reads them *after* the signature verifies, so an unauthenticated caller hitting the API directly can't spoof an identity by setting headers.

## Fail closed, loudly

Every dependency of the relay is checked, and every missing one means *no*:

- No API base URL configured in production → `503`.
- No signing key, or no trusted client address → `503`. The relay refuses to forward an unsigned request instead of degrading to "trust me".
- The upstream call doesn't answer within 12 seconds → aborted, `502`.
- The upstream errors at the network level → `502` with a generic message. Internal hostnames and stack traces never reach the browser.

Every response carries `Cache-Control: no-store`, so no CDN or browser ever caches a lead submission or a diagnosis result.

The lead intake follows the same discipline in the other direction. A customised solution is only unlocked for the visitor **after the outreach engine confirms the lead was captured** and returns a contact ID. A failed save keeps the solution hidden and preserves the visitor's input so they can retry. The UI never pretends a write succeeded.

## Consent and tracing travel with the request

Two pieces of context cross the boundary deliberately, in narrow shapes:

- **Marketing consent.** The relay forwards the consent cookie only if its value is exactly `granted` or `denied`. Anything else is dropped. Downstream, conversion event IDs for ad platforms are only returned when marketing is allowed, and server-side conversions are only measured once a lead has actually been accepted.
- **Trace IDs.** A client trace ID is forwarded if it's at most 128 characters, and the API's trace ID and any `Retry-After` header are passed back. One ID follows a request from the browser through the relay into the API logs, which turns "the form didn't work" into a single query.

## Idempotency and duplicate submissions

People double-click. Networks retry. A visitor who used the calculator earlier comes back through a campaign link and submits again.

The intake is designed so repeat submissions **reuse the accepted capture** instead of creating a second contact. Later touches are recorded as source history, but the contact's *original* source and delivery state are preserved. The relay passes a `duplicate` flag back so the UI can respond sensibly instead of treating a replay as an error.

When the relay needs to persist a delivery receipt after a conversion has been sent, it retries **the receipt** a bounded number of times with a short timeout, and never re-sends the conversion itself. That's the same principle as [retry budgets for LLM services](/blog/backpressure-retry-budgets-llm-services/): know which side effects are safe to repeat, and bound the ones that are.

## Why this matters for an AI-heavy product

None of this is AI. That's deliberate. SeerFlow's AI layer explains cash positions and diagnoses problems, but every number it explains and every lead it touches arrives through boring, deterministic, auditable plumbing. The public site follows the same rule as the forecast engine: **narrow doors, explicit contracts, and no silent fallbacks.**

If you're building something similar, the checklist is short:

1. Keep the product API off the public internet's direct path; relay from the same origin.
2. Allowlist resources, methods, content types and payload keys.
3. Cap body size on the declared length *and* the bytes actually read.
4. Derive client identity from the edge, pseudonymise it, sign it with a timestamp.
5. Fail closed on any missing secret or dependency, and never cache writes.
6. Only show success after the system of record confirms it.

Next in this series, as promised: the provider-ingestion layer, and how SeerFlow normalises gateways, couriers and marketplaces into one set of facts without letting any provider's quirks leak into business logic.
