---
title: "A Payout Is Its UTR: Grouping Gateway Transactions Into the Money That Actually Hit the Bank"
seoTitle: "Settlement Reconciliation by UTR: Grouping PayU and PhonePe Transactions Into Bank Payouts | Hitarth Desai"
description: "Why SeerFlow stopped storing each PayU and PhonePe settlement row as its own payout: rows are customer transactions, the bank sees one credit per UTR, so payouts are now grouped by bank reference with every transaction as a signed line, totals summed from the lines, an identity check that quarantines figures that don't add up, and PayU's fee debits read as fees instead of refunds."
excerpt: "PayU's settlement API returns customer transactions, not payouts. SeerFlow used to store each one as a payout of its own, which no bank statement would ever match. Now a payout is keyed on its UTR, every transaction is a line on it, and a fee debit that looked like a refund is counted as the fee it is."
slug: one-payout-per-utr-seerflow
date: 2026-12-14
tags:
  - SeerFlow
  - payment reconciliation
  - settlements
  - fintech
  - data engineering
  - Python
  - architecture
canonical: https://hitarthdesai.com/blog/one-payout-per-utr-seerflow/
---

[SeerFlow](https://seerflow.in) tells Indian D2C brands when their money will arrive and whether all of it did. Both questions end at the bank statement. And on a bank statement, a payment gateway's payout is one line: one credit, one amount, one UTR (the Unique Transaction Reference the banking network stamps on the transfer).

PayU's settlement API doesn't return that line. It returns the customer transactions that went into it, each carrying the UTR of the payout that paid it. PhonePe's reconciliation report does the same. For a while SeerFlow stored every one of those rows as a payout of its own.

## Why per-transaction payouts were wrong

Nothing crashed. The amounts were right, row by row. But a "payout" of ₹188 that never appears on any bank statement isn't a payout, and everything downstream that reasons about payouts quietly inherited the error:

- **Bank matching** compares a bank credit to a payout. A ₹4.2 lakh credit has nothing to match against when the store holds three hundred ₹1,400 "payouts".
- **Anything that measures sale-to-cash timing** ends up measuring transactions rather than the transfers that actually move money.
- **Fees** are charged on the transfer as well as on transactions. A model with no transfer has nowhere to put them.

So the register finding (F-13-04) was short: a payout is its UTR.

## Grouping by bank reference

The PayU adapter now normalizes each row into three things: the UTR it was paid under, its settlement date, and the transaction itself as a payout *line*. Then it groups:

```python
lines: dict[str, list[NormalizedSettlementLineItem]] = defaultdict(list)
dates: dict[str, date] = {}
for item in rows:
    try:
        utr, settled_on, line = self._normalize_transaction(item, fallback_date=fallback_date)
    except (ProviderValidationError, ValidationError):
        refused += 1
        continue
    lines[utr].append(line)
    dates[utr] = max(dates.get(utr, settled_on), settled_on)

payouts = [
    payout_from_lines(provider=self.provider, bank_reference=utr,
                      settlement_date=dates[utr], lines=utr_lines,
                      payload={"transactionCount": len(utr_lines)})
    for utr, utr_lines in lines.items()
]
```

A few decisions are buried in there:

- **No UTR, no payout.** A settled row without `mer_utr` (or one of its aliases) is refused and counted, not filed under an empty key. If we can't say which transfer paid it, we can't say it was paid.
- **The line is keyed by PayU's own id.** `payuid` wins over the merchant's `txnid`, because the gateway's id is the one that's unique on the gateway's side.
- **The date is the latest of its rows.** A transfer can't land before the last transaction in it settled.
- **The payout's figures are never read from the provider's summary.** They're summed from the lines, so the header and the detail can't disagree.

PhonePe got the same treatment: the documented example that used to be a payout keyed `674d8fc7d63ec5d848fc2b6b` is now payout `241202161543`, its UTR, with that transaction as its one line.

## Signs mean something

Lines carry their sign by what they do to the payout. Money paid in is positive; money taken out (a refund, a chargeback, a fee) is negative. The model enforces it, so a mislabelled line fails at the boundary instead of somewhere in a forecast:

```python
if self.line_type in OUTGOING_LINE_TYPES and (
    self.gross_amount_paise > 0 or self.net_amount_paise > 0
):
    raise ValueError(f"a {self.line_type} line takes money out: its amounts are negative")
```

The one exception is `fee_amount_paise`, the charge *on* a line, which is always positive. And it can be `None`. If the provider didn't report a line's fee, the payout's fee is unknown too, and it's stored empty with `feeSource: "absent"`, never as a confident zero.

Totals come from one function that every adapter shares:

```python
for line in lines:
    kind = line.line_type or "payment"
    net += line.net_amount_paise
    if kind in ("refund", "chargeback"):
        deductions -= line.net_amount_paise
    elif kind == "fee":
        fee = None if fee is None else fee - line.net_amount_paise
    else:
        gross += line.gross_amount_paise or 0
        fee = None if fee is None or line.fee_amount_paise is None else fee + line.fee_amount_paise
```

## Figures that don't add up aren't stored

Grouping gives us something we didn't have per transaction: an identity to check. For every payout, gross minus fee minus deductions must equal net. At ingestion, a payout that misses by more than ₹1 (100 paise, to absorb the gateway's own rounding) isn't stored as received. It goes to the ingestion quarantine with the reason and the raw row (F-13-05):

```python
gap = normalized.identity_gap_paise()
if gap is not None and abs(gap) > IDENTITY_TOLERANCE_PAISE:
    result.hold(summary=PAYOUT_SUM_MISMATCH, reason=_payout_sum_reason(normalized, gap), ...)
    continue
```

That matters more than it sounds. A cash forecast built on a payout whose parts don't sum to its whole is wrong in a way no one will notice until the bank balance disagrees.

## The fee debit that looked like a refund

The contract tests replay the examples from each provider's own documentation through the adapter (F-14-01). They were written when each row was its own payout, so grouping broke them. Fixing them turned up a real bug.

PayU's documented response has two rows on the same UTR. One is an ordinary ₹188 payment. The other has mode `Adjustmentdebit`, id `ADJ_821142`, and an amount of −₹23,868.77, which is exactly its `mer_service_fee` plus `mer_service_tax`.

The adapter's generic rule for a row that states no type is simple: money in is a payment; money out is a refund. So PayU taking its fees was being recorded as a customer refund of ₹23,868.77, with a *negative* charge on it. The payout still balanced, because the money was simply in the wrong column: deductions instead of fees. A brand would have seen a huge refund it never issued and a month of payments that apparently cost nothing to process.

The fix is narrow on purpose:

```python
line_type = line_type_for(gross, net)
line_fee = fee_total if fee_reported else None
if fee_reported and gross < 0 and fee_total == gross:
    # A debit made up wholly of PayU's service fee and the GST on it is PayU
    # taking its fees, not a customer refund: a fee line, so the payout counts
    # it in its fee and the line's charge stays positive.
    line_type, line_fee = "fee", -fee_total
```

Only a debit that is *entirely* reported fee and tax becomes a fee line. A real refund, which carries a customer amount, still goes through the old path unchanged. The documented payout now reads gross ₹188.00, fee ₹23,868.77, net −₹23,680.77, and the identity holds.

## What I'd take from this

1. **Model the thing the bank sees.** If your unit of money doesn't exist on a bank statement, every reconciliation built on it is a translation layer waiting to drift.
2. **Derive totals from lines, never alongside them.** Two sources for one number is one bug you haven't found yet.
3. **Give signs a meaning and enforce it at the boundary.** A validator that rejects a positive refund is cheaper than a forecast that believes one.
4. **Unknown is not zero.** An unreported fee stays empty, and it makes the payout's fee empty too.
5. **Check the arithmetic before you store it.** An identity that must hold is the cheapest data-quality test there is.
6. **Replay the provider's own documented examples.** They're the closest thing to a spec a gateway publishes, and this time they were the only place the fee-debit row appeared.
7. **Make heuristics narrow.** "Wholly fee plus tax" is a rule you can defend. "Negative and from PayU" would have eaten real refunds.

Earlier in this series: [one set of facts for every provider](/blog/provider-ingestion-normalized-facts-seerflow/), [how SeerFlow reconciles payouts against orders](/blog/reconciliation-exceptions-seerflow/), and [why unknown is not zero in a cash forecast](/blog/unknown-is-not-zero-cash-forecast-seerflow/).
