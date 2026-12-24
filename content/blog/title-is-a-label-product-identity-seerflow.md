---
title: "A Title Is a Label: How SeerFlow Tells Which Product Is Which"
seoTitle: "Product Identity in E-commerce Analytics: Variants, SKUs and Renames | Hitarth Desai"
description: "Rename a product and a report grouped by title splits it in two. How SeerFlow identifies a product line by variant, then SKU, then the line itself, uses the store's catalogue to add sizes together, and always shows today's name."
excerpt: "Rename a product and its returns split across two rows, each half as bad as the truth. Grouping by title is the easiest query to write, and it goes wrong in two opposite ways."
slug: title-is-a-label-product-identity-seerflow
date: 2026-12-24
tags:
  - SeerFlow
  - data modelling
  - product analytics
  - e-commerce
  - SQL
  - Python
  - architecture
canonical: https://hitarthdesai.com/blog/title-is-a-label-product-identity-seerflow/
---

One of the pages in [SeerFlow](https://seerflow.in) shows an Indian D2C brand which products come back most. It grouped returned parcels by the title on the order line. Then a merchant renames "Kurta" to "Cotton Kurta", and one product becomes two rows, each with part of its returns.

Nothing looks broken. Both rows are real sales and real returns. But the worst product in the shop can now sit halfway down the list, because its returns were shared between two names.

## Titles fail in both directions

A title is text the merchant can edit whenever they like. As a key, it goes wrong two ways:

- **It splits one product.** After a rename, a week-on-week comparison shows the old name falling to zero and the new one appearing from nowhere. Neither happened.
- **It merges different products.** Two items called "Gift card" become one row, though they're separate things at separate prices.

The second is worse, because you can't spot it from the report. A split product at least leaves two similar names to wonder about.

## An identity with three steps

An order line can carry better evidence than its title, but not always the same evidence. So SeerFlow takes the best it has:

```python
def sku_identity(item=OrderItem, order=Order):
    return cast(order.provider, String) + literal(":") + case(
        (item.source_variant_id.is_not(None),
            literal("variant:") + item.source_variant_id),
        (item.sku.is_not(None),
            literal("sku:") + item.sku),
        else_=literal("line:") + cast(item.id, String))
```

1. **The variant id**, given by the store's platform. It survives a rename.
2. **The SKU**, if there's no variant id. The merchant types it, so it's weaker, but it's meant to be an identifier.
3. **The line itself**, if there's neither. That line becomes a group of one.

The last step matters most. The tempting fallback is the title, and it's the one this function refuses. An unidentified line on its own is untidy, but it's honest. Joined by title, it would be a guess that looks like a fact.

The key also says where it came from. `SHOPIFY:variant:9` and `SHOPIFY:sku:9` can't collide, and neither can the same number from two platforms.

## A variant isn't what people mean by a product

Fixing identity caused the next problem. A variant is one size or colour, so grouping by it gave the comparison page a row per size. A merchant could read "Kurta +80%" directly above "Kurta −60%".

Both were correct, and together they were useless. People were buying a different size of the same kurta.

So there's a second lookup. SeerFlow keeps a copy of the store's catalogue, which knows the product each variant belongs to. `catalog_lines` takes the identity keys and returns that product, its current title and the options, such as "M / Blue". The comparison page then adds up the variants of each product.

One of the tests shows the difference, with every unit priced at ₹1,000:

| Linen kurta | Last week | This week |
| --- | --- | --- |
| Size S | 5 | 1 |
| Size M | 1 | 6 |
| **The product** | **6** | **7** |

By size, that's a collapse and a hit. By product, it's one more sale.

The same test has a second product that's also called "Linen kurta", and a line whose variant isn't in the catalogue. The right answer is three rows with the same name. It looks like a bug, and it's the point: the names match, the products don't.

## Different questions need different levels

Not every page should add the sizes up. The timeline keeps one row per variant, because "is this still selling?" can have a different answer for each size. It shows the size or colour next to the name, so the rows can be told apart.

| Page | One row is | Why |
| --- | --- | --- |
| Timeline | a variant | one size can fade while another grows |
| Compare | a product | the swing should be the product's, not a size's |
| Returns by product | a product | the parcels should be counted together |

All three start from the same identity. They only differ in how far they roll it up.

## Store the key, look up the name

A rename raises one more question: which name do you show for last year's sales?

SeerFlow's daily sales rows save the title as it was that day. Reading it straight back meant the timeline kept a product's oldest name, and the downloaded file listed one product under two. Now the saved title is only a fallback. The name comes from the catalogue, or, if the product isn't there, from the newest row saved under the same key.

The download also has the SKU and variant id in their own columns. Anyone joining it to another spreadsheet has something better than the name to join on.

Identity can improve too. A store may first send a line with only a SKU, and send it again later with its variant id. The key changes, so rebuilding the daily rows has to *delete* the row under the old key. Setting it to zero would leave a ghost product in the history.

## Where a title is still used

The returns page keeps one exception. If the catalogue doesn't know a line, that page groups it under the title it was sold with, and not on its own.

It's a trade. A products-by-returns list made of single parcels tells a merchant nothing, so for those lines a title is better than no grouping. It means a product the catalogue has never seen can still be split by a rename. Where the catalogue does know the product, the title is never used as the key.

The comparison page makes the other choice, and leaves an unknown variant as its own row. I'd like the two to agree one day. The better fix is a more complete catalogue, so that neither needs its fallback.

## What I'd take from it

1. **Never group by something a person can edit.** If a rename changes your totals, the key is wrong.
2. **Rank your evidence, and stop before guessing.** Variant, then SKU, then the line alone.
3. **Keep identity and level apart.** Decide what a line *is* once, then let each page choose how far to add it up.
4. **Save keys, look up names.** History should show what a product is called today.
5. **Test two things with one name.** Everyone tests the rename. The wrong merge is the one nobody notices.
