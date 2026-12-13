---
title: "Rolling Back Code Without Rolling Back the Database: A Rollback-Safe Flag for Every Migration"
seoTitle: "Rollback-Safe Alembic Migrations: Letting an Older Image Run on a Newer Schema | Hitarth Desai"
description: "How SeerFlow's release controller decides whether an older Docker image may run against a database that has moved on: every Alembic revision declares rollback_safe, the live API walks the revision graph to find what was applied since, and an AST-based test fails any revision that claims to be additive but drops, alters or rewrites existing schema."
excerpt: "SeerFlow's rollback used to fail with a bare 'Schema mismatch' after any migration at all. Now each migration says whether the previous image can still run on the schema it leaves, a test checks that claim, and a refusal names the revision that blocked it."
slug: rollback-safe-migrations-seerflow
date: 2026-12-13
tags:
  - SeerFlow
  - Alembic
  - database migrations
  - deployment
  - PostgreSQL
  - Python
  - architecture
canonical: https://hitarthdesai.com/blog/rollback-safe-migrations-seerflow/
---

A rollback is only fast if it doesn't have to touch the database. [SeerFlow](https://seerflow.in)'s release controller already knew that: `--rollback` starts a fresh set of containers on the previous image, hands traffic over, drains jobs, and never restores an older database. The problem was the check that ran just before the handover.

## The check that made rollback useless

Before promoting a candidate, the controller ran this inside the candidate's API container:

```python
assert set(MigrationContext.configure(c).get_current_heads()) == \
    set(ScriptDirectory.from_config(Config("alembic.ini")).get_heads()), "Schema mismatch"
```

The candidate image's Alembic heads had to equal the database's heads exactly. For a normal release that's right: migrations run separately, as reviewed expand/contract steps, and the new code should start on exactly the schema it was built for.

For a rollback it meant something else. The previous image is, by definition, older than at least one migration if anything was migrated since. So after any migration at all, `--rollback` failed with `Schema mismatch` and nothing more. It didn't say which revision was in the way, or whether the old image would actually have worked.

Most of the time it would have. Of SeerFlow's migrations, 76 are purely additive: new tables, nullable columns, columns with a server default, non-unique indexes. Code written before those changes simply doesn't know they're there. The exact-match rule treated those the same as a dropped column.

## Each migration says whether the old image survives it

The fix starts in the migration template. Every new revision now carries a declaration, and it starts as `False`:

```python
# Register F-15-02: set True only when the image released before this revision
# still runs on the schema it leaves (new tables, nullable or defaulted columns,
# non-unique indexes). `rollout.py --rollback` refuses to cross a revision that
# is not True; tests/unit/test_migration_hygiene.py checks the claim.
rollback_safe = False
```

The 76 additive revisions were marked `True` by hand. Anything that drops, renames, retypes, constrains or backfills stays `False`, and so does anything nobody has thought about. A forgotten flag costs a refused rollback, not a broken one.

## Asking the right image the question

The interesting part is where the check runs. The candidate (older) image can't answer "what has been applied since me?", because the newer revision files aren't in it. The live image can, because its code holds every revision the database has.

So the controller asks two questions in two containers:

1. In the candidate: what are your heads, and what are the database's? If they match, it's `exact-head-match` and we're done, same as before.
2. Otherwise, in the live API: given the candidate's heads, which revisions were applied after them, and which of those aren't marked `rollback_safe`?

The second question is a walk over Alembic's revision graph. Migrations can branch and merge, so "after" means set difference of ancestries, not a slice of a list:

```python
def ancestry(script, heads):
    seen, stack = set(), list(heads)
    while stack:
        revision = stack.pop()
        if revision not in seen:
            seen.add(revision)
            stack.extend(parents(script, revision))
    return seen


def rollback_check(script, database, image):
    known = {revision.revision for revision in script.walk_revisions()}
    unknown = sorted(set(database) - known)
    if unknown:
        return {"unknownDatabase": unknown}
    applied = ancestry(script, database)
    ahead = sorted(set(image) - applied)
    if ahead:
        return {"notApplied": ahead}
    since = applied - ancestry(script, image)
    blocking = [
        revision for revision in sorted(since)
        if getattr(script.get_revision(revision).module, "rollback_safe", False) is not True
    ]
    return {"since": sorted(since), "blocking": blocking}
```

There are three ways to refuse, and each one now says why:

- **The database is at a revision the live code doesn't know.** Something was migrated from a branch that never shipped. Release code that has it first.
- **The candidate needs a revision the database doesn't have.** This isn't a rollback at all. Run its migrations first.
- **A revision since the candidate isn't rollback-safe.** The message names it: "this image stops at X; the database has since applied Y, not marked rollback_safe, so this image may not run on it."

When nothing blocks, the candidate's schema compatibility is recorded as `rollback-safe-since` followed by the revisions it's running past, so the release record shows exactly what the old code is sitting on top of.

Two details matter here. `getattr(..., False) is not True` means a missing flag, or anything other than the literal `True`, counts as unsafe. And a live image built before the flags existed marks nothing, so it still refuses. The gate only gets more permissive as the code that carries the flags ships.

## The flag is a claim, so a test checks it

A `rollback_safe = True` that's wrong is worse than no flag: the controller would run old code on a schema it can't handle. So the hygiene tests parse every revision marked `True` with Python's `ast` module and fail on anything that isn't additive:

- Alembic operations that change existing schema or data: `drop_column`, `alter_column`, `drop_index`, `rename_table`, `create_unique_constraint`, `bulk_insert` and the rest.
- `add_column` with `nullable=False` and no `server_default`, because the old code's inserts won't set it.
- A unique index or foreign key on a table that already existed, because old code can write rows that violate it.
- Raw SQL containing `UPDATE`, `DELETE`, `DROP`, `ALTER COLUMN`, `ADD CONSTRAINT`, `CREATE UNIQUE`, triggers or functions.
- Row-level security or policies on an existing table.

What happens to a *new* table is allowed. A constraint, trigger, unique index or row policy on a table created in the same revision is part of that table, and old code never touches it. Docstrings are skipped, so a comment that says "DROP" doesn't trip it. `downgrade()` is skipped too. Helpers that `upgrade()` calls are read, because that's where backfills tend to hide.

The test's own fixture shows the line it draws. This is flagged line by line:

```python
def upgrade():
    op.drop_column("orders", "legacy")
    op.alter_column("orders", "total", type_=sa.BigInteger())
    op.add_column("orders", sa.Column("must", sa.Text(), nullable=False))
    op.create_index("ix_orders_key", "orders", ["key"], unique=True)
    op.create_foreign_key("fk_orders", "orders", "brands", ["brand_id"], ["id"])
    _backfill()
```

and a revision that creates a new table with its own unique index, foreign key and row policy, adds a nullable column and a defaulted boolean to `orders`, and builds a concurrent index passes clean.

## The controller on the VM was a different file

The first version of this landed in `infra/gcp/rollout.py`, with tests. Production's rollback still failed the same way.

The production VM runs its own copy of the controller, with a few VM-only edits, and that copy still had the exact-match check. The follow-up commit adds a small patcher that replaces the check in the VM's `prepare()` with `main`'s `check_schema` and the gate code it runs in the live API. Its tests keep the embedded code identical to `main`'s, cover the exact-match path, the rollback-safe path and the refusal, and check that running the patcher twice changes nothing and keeps a single backup.

That's a lesson in itself: if a deploy tool is copied onto a machine, the copy is a second implementation, and a fix to one is not a fix to the other until something checks they agree.

## What I'd take from this

1. **Make the safe case explicit instead of special-casing the dangerous one.** "Every revision says whether the old code survives it" is easier to reason about than a list of forbidden migration types in the deploy script.
2. **Default the flag to unsafe.** A missing or wrong-typed flag should cost a refused rollback, never a broken one.
3. **Ask the newest code about history.** Only the image that knows every revision can say what was applied after an older one.
4. **Walk the graph, not a list.** Alembic histories branch and merge; "applied since" is a difference of ancestries.
5. **Refuse with a name.** "Schema mismatch" sends someone digging. "Revision Y isn't rollback-safe" tells them what to fix or whether to roll forward.
6. **Test the claims people write by hand.** An AST check on every `rollback_safe = True` turns a reviewer's judgement into something CI enforces.
7. **Treat copies of deploy tooling as code that can drift.** Then test that they don't.
