---
title: "A Diagnosis Is a Hypothesis: Keeping SeerFlow's Problem Router Honest"
seoTitle: "A Diagnosis Is a Hypothesis — SeerFlow's Problem Router Architecture | Hitarth Desai"
description: "How SeerFlow's public problem router keeps scoring on the backend, returns ranked hypotheses instead of verdicts, attaches the data needed to verify each one, and keys everything on stable IDs that outlive product names."
excerpt: "A five-question quiz cannot tell a founder what is wrong with their business. It can tell them what to check first. This post covers how SeerFlow's problem router is built so it never claims more than that."
slug: diagnosis-is-a-hypothesis-seerflow
date: 2026-12-04
tags:
  - SeerFlow
  - system architecture
  - product engineering
  - fintech
  - AI systems engineering
  - data integrity
canonical: https://hitarthdesai.com/blog/diagnosis-is-a-hypothesis-seerflow/
---

The rule at the centre of [SeerFlow](https://seerflow.in) is the one from my [guardrail architecture post](/blog/ai-explains-backend-computes-seerflow/): **AI explains, the backend computes.** Yesterday I wrote about its quieter corollary, [unknown is not zero](/blog/unknown-is-not-zero-seerflow/): the backend must not invent a number either.

This post covers the same discipline one step earlier, before a brand has connected any data. On the public site, a founder can say which problem hurts most (cash, RTO, true profit, settlements, team time or forecasting), or answer five diagnostic questions if they aren't sure. At that point we know almost nothing about their business. The architecture question is how to give them something useful without pretending to know more than we do.

## 1. The browser gets labels, not logic

The problem router on the landing site holds names, copy and stable identifiers, and nothing else. The comment at the top of the module states the rule:

```ts
/**
 * The public UI intentionally contains labels and stable identifiers only.
 * Scoring weights and ranking logic live on the diagnosis backend so a browser
 * can never become an alternate source of scoring truth.
 */
```

Answers are posted as plain option IDs (`q1_major_bottleneck: ["stuck_settlements"]`), and the backend returns a ranking. There are three reasons to do it this way:

- **One scorer.** Every entry point that asks for a diagnosis goes through the same backend ranking. If the weights also lived in a JavaScript bundle, there would be two scorers sooner or later, and they would drift apart.
- **No client-side tuning.** Weights shipped to the browser can be read, copied and adjusted in DevTools to see what each answer does. That isn't a security hole, but it turns a diagnostic into a game, and the answers stop meaning anything.
- **Changing the model doesn't need a site deploy.** Retuning which answers point to which problem is a backend change, separate from a marketing release.

This is the same split as "AI explains, the backend computes", applied to a quiz: the front end presents the result and the backend decides it.

## 2. The output is a ranked list of hypotheses

Five answers cannot establish a cash position, an RTO rate or a settlement gap. So the router never returns a single answer. It returns problems in **ranked order**, and the product copy calls them hypotheses.

The result copy has a field for this. Each problem's result carries a `requiresData` line that says what would confirm it:

```ts
type DiagnosisResultCopy = {
  title: string;
  result: string;
  help: string;
  requiresData: string; // what connected data would verify this
};
```

```ts
requiresData:
  "Shipment and order history is needed to verify which orders and patterns create the actual RTO impact.",
```

That line is required, not optional. Each hypothesis comes with the check that would confirm or rule it out, so a ranking turns into a short list of things to test once the data is connected.

## 3. "First signal" copy says what data *can* show

Each problem also has a `firstSignal` line. It describes the first thing connected data can reveal, not a claim about the visitor's business:

> First signal: connected settlement records can identify the oldest expected amount that still lacks a matching payout.

It names a specific query SeerFlow will run and the sources it needs, and it is worded as a capability, never a finding. We can't yet say "you have ₹3.2 lakh stuck in settlements", and the copy doesn't imply we can.

## 4. Every product page says what it can't tell you

The same rule applies to the product pages. Each one has a section on its limits, written as part of the product definition:

> An expected inflow is not a bank balance. Cash visibility depends on the sources and obligations you connect.

The supporting choices in the recent site redesign follow the same principle:

- Evidence chains on product pages are marked **illustrative**.
- Product visuals are coded mockups, labelled as mockups and not passed off as screenshots of real accounts.
- The integrations section shows only connectors that exist and are live, and there are no customer logos.
- Each published statistic names its source.

None of this is clever engineering. It is a set of constraints, written down where the copy is defined, so that a future redesign can't quietly drop them.

## 5. Stable IDs outlive product names

One of the six problems used to be called "One Source of Truth". It is now presented as **Team Time**, because founders recognise "my team spends hours matching orders, payouts and returns" more readily than an abstract promise. The identifier did not change:

```ts
{
  // The stable ID (and the `source_of_truth` key below) predate the Team
  // time framing; the backend, ad pixels and saved scenarios all key on it.
  id: "P05_ONE_SOURCE_OF_TRUTH",
  name: "Team Time",
  // ...
}
```

Renaming the ID would have broken the backend scorer, historical ad-conversion data and saved scenarios, all for a copy change. The rule is to **treat IDs as storage keys, not labels**: names can follow the marketing, and IDs stay fixed for the life of the data. The comment beside the ID is there so the next person doesn't "fix" the mismatch.

## 6. Attribution travels with the hypothesis

A diagnosis is only useful if it reaches the product with its context. The router carries a fixed allow-list of attribution keys (`entry`, the UTM fields, `fbclid` and the ad's own ID) to the app's sign-up flow. When the founder connects data, SeerFlow therefore knows which hypothesis brought them in and can check it first. The allow-list is deliberately short: these keys describe the campaign, not the person, so they can travel the way a UTM does. Contact details go through a signed same-origin relay and are never put in a URL.

## The pattern

Across this series the rule has been the same at each layer:

| Layer | What it must not do | What it does instead |
| --- | --- | --- |
| AI (Mimir) | invent a number | explain numbers the backend computed |
| Metrics backend | turn "unknown" into 0 | return `null` and say why |
| Problem router | present a guess as a verdict | rank hypotheses and name the data that verifies each one |

A founder deciding where to spend the next ₹10 lakh needs to know how confident each statement is: whether it was measured, estimated or merely suspected. Putting that distinction into types, IDs and required copy fields is cheaper than adding it to a finished product later.

*I'm building SeerFlow in public. If you run a D2C brand in India and the "which problem is it, really?" question sounds familiar, [try the diagnosis](https://seerflow.in/?entry=gobeyondsheets).*
