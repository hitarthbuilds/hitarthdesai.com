---
title: "\"Order Code\" Contains COD: How SeerFlow Reads a Courier File It Has Never Seen"
seoTitle: "Matching CSV Column Names Without False Matches | Hitarth Desai"
description: "SeerFlow looked for a cash-on-delivery column by the letters c-o-d, and found them in Order Code. How we fixed the column matching, why the file is no longer refused, and what a loose match still gets wrong."
excerpt: "We looked for the cash-on-delivery column by its three letters. The first heading that had them was Order Code. The file was read without an error, which was the problem."
slug: order-code-is-not-cash-column-matching-seerflow
date: 2026-12-28
tags:
  - SeerFlow
  - CSV import
  - data quality
  - cash on delivery
  - Python
  - testing
  - architecture
canonical: https://hitarthdesai.com/blog/order-code-is-not-cash-column-matching-seerflow/
---

Not every shipping tool has an API a small brand can use. Sometimes the only way to get the data out is to download a spreadsheet, so [SeerFlow](https://seerflow.in) lets a brand upload one.

The trouble is the first row. We couldn't find a public description of one courier platform's export, so SeerFlow had to work out what each column meant from its heading. Last week we compared that guesswork with the headings of a real export. It had picked the wrong column for the cash and the wrong column for the delivery date.

## How the matching works

Each heading is first reduced to lower-case letters and digits, so `COD Amount` becomes `codamount`. Then SeerFlow tries a list of names it knows. If none fits, it falls back to a looser rule. For the cash to collect on delivery, that rule was roughly:

```python
"cod" in h or ("collect" in h and "amount" in h)
```

The first heading that passes wins.

## What it matched

Here are some of the headings, in the order they appear:

```text
AWB | Order Code | Status | COD Collection Amount | Shipment Delivered at | Estimated Delivery Date
```

`Order Code` becomes `ordercode`, which contains the letters c-o-d. It comes before `COD Collection Amount`, so it won. If a store's order codes are plain numbers, order 10482 becomes a parcel with ₹10,482 to collect.

The delivery date went wrong in the same way. The loose rule wanted a heading with both *deliver* and *date* in it. `Shipment Delivered at` has no *date*. `Estimated Delivery Date` does. So the day a parcel was expected was read as the day it arrived.

Neither mistake raises an error. An order code can look like an amount, and an estimated date is a perfectly good date.

## Saying what a column is not

The fix keeps the loose rule and adds what it must not match:

```python
NOT_CASH = ("charge", "fee", "cost", "tax", "gst", "date", "status",
            "remit", "mode", "type", "prepaid")

def is_cash(h):
    looks_right = "cod" in h.replace("code", "") or ("collect" in h and "amount" in h)
    return looks_right and not any(word in h for word in NOT_CASH)
```

Taking out `code` before looking for `cod` deals with a whole family of headings:

| Heading | Before | Now |
| --- | --- | --- |
| COD Collection Amount | cash | cash |
| Order Code | **cash** | no |
| Pincode | **cash** | no |
| SKU Code | **cash** | no |
| COD Charges | **cash** | no |

`COD Charges` is a different kind of mistake from the others. It really is about cash on delivery, but it's what the courier bills the seller, not what the buyer hands over.

The delivery date got the same treatment. A heading that mentions *expected*, *estimated*, *promised*, *scheduled*, *attempt* or *return* can't be the day a parcel arrived. And `Shipment Delivered at` is now on the list of known names.

## We had been refusing the file

There was a second problem. In November we made SeerFlow reject any file from this platform that had no courier column. The platform hands parcels to several couriers, and we didn't want return rates by courier built on parcels with no courier.

The real export has no such column. It has `Shipper Name`, which may well be the sender. So a rule meant to protect one comparison was throwing away every status, date and amount in the file.

SeerFlow now reads the file, saves the courier as unknown, and records that the file names none. Those parcels stay out of courier comparisons and count everywhere else.

Relaxing that check opened a gap within minutes. A payment gateway's export also has an order number and a status, and without the courier check it was read as a list of parcels. So a file with neither a courier column nor a tracking number is refused, with a message that says why.

## Which order does a parcel belong to?

`Order Code` had one more trap. We don't know whether it's the shop's own order number or the platform's. If it's the platform's, code 2 could match the shop's order 2, which is someone else's parcel.

The tracking number doesn't have that problem, because the shop records it on the order too. For this platform it's now checked first, and the order code is used only when the tracking number finds nothing.

## Testing with the real headings

Our earlier tests passed because we wrote the files ourselves. We called the column `COD Amount`, and SeerFlow knew that name.

The new test uses the full heading row from the real export, and made-up parcels underneath. One parcel's order code is deliberately another order's number. The test checks the cash, the dates, and which order each parcel joined.

It then sets the saved parcels back to the kind of wrong values the old code left, uploads the same file again, and expects everything to be right. That matters to a brand that has already uploaded one: the repair is to upload it again.

## What it still doesn't handle

**The loose rule can still miss.** Spaces are removed before matching, so `COD Expected Amount` becomes `codexpectedamount`. That contains `code`, which gets taken out, and the cash column isn't found. I noticed this while writing this post. Matching whole words, before the spaces are removed, would fix it.

**We have the headings, not the rows.** SeerFlow's upload log keeps a file's column names and not its contents. So we still don't know, for example, how this platform writes its dates. SeerFlow accepts several formats, but that's preparation, not proof.

**A renamed column can break it again.** The headings of every upload are kept, so we can see what changed without asking the brand for the file. Someone still has to look.

## What I'd take from it

1. **A loose match needs a list of what it isn't.** Three letters will turn up in places you didn't think of.
2. **The dangerous misread is the one that looks valid.** Text in a number column gets noticed. An order number in a cash column doesn't.
3. **Test with headings you didn't write.** Files you make up will agree with the code you wrote.
4. **Don't refuse a whole file over one missing column.** Leave that one thing unknown, and say so.
5. **When you relax a check, ask what else it was stopping.** Ours was also keeping out another company's files.
