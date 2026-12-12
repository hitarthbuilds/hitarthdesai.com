---
title: "The Test Suite That Took Down Its Build Machine: Three Memory Leaks in One Day"
seoTitle: "Debugging pytest Memory Leaks in CI: FastAPI dependency_overrides, SQLite Engines and Sharded Test Runs | Hitarth Desai"
description: "How SeerFlow's release test suite killed an 8 GB Cloud Build machine three times in one day without a trace, and the four changes that fixed it: a faulthandler watchdog that names a hung test, clearing FastAPI's dependency caches, collecting undisposed SQLite engines, and running the suite as ten pytest processes."
excerpt: "On 11 December SeerFlow's release build died three times with INTERNAL_ERROR and no trace of which test was running. The cause wasn't one leak but three, and the first job was making the build say where it died."
slug: test-suite-ran-out-of-memory-seerflow
date: 2026-12-12
tags:
  - SeerFlow
  - testing
  - pytest
  - FastAPI
  - CI/CD
  - Python
  - debugging
canonical: https://hitarthdesai.com/blog/test-suite-ran-out-of-memory-seerflow/
---

Yesterday's post promised the forecast's error band next. That one is still coming. Today I'm writing about something that happened to [SeerFlow](https://seerflow.in)'s build instead, because it took a whole day and most of what I learned from it applies to any Python codebase with a large test suite.

On 11 December 2026 the release build for one batch of changes died three times. Each time it got partway through the integration tests, stopped printing, and about 40 minutes later the Cloud Build machine reported `INTERNAL_ERROR` on every step. There was no failing test, no stack trace, and no clue which test had been running.

## Step one: make the build say where it died

The first guess was a hung test. pytest-timeout was set to fail any test past 15 minutes and print every thread's stack. The next build died the same way, with nothing printed.

That result was useful. pytest-timeout works by sending the process `SIGALRM`, and Python only runs signal handlers between bytecodes. If the handler never runs, the stuck thread is either holding the interpreter lock forever or sitting inside C code. Either way, nothing written in Python is going to get a chance to report it.

`faulthandler` is the exception. Its watchdog runs on a C thread, so it can print every thread's stack and exit even when Python is frozen. The test configuration now arms it around every test:

```python
@pytest.hookimpl(wrapper=True, tryfirst=True)
def pytest_runtest_protocol(item, nextitem):
    _watch["test"], _watch["since"] = item.nodeid, time.monotonic()
    if _HANG_SECONDS:
        faulthandler.dump_traceback_later(_HANG_SECONDS, exit=True, file=_watch["fd"])
    try:
        return (yield)
    finally:
        if _HANG_SECONDS:
            faulthandler.cancel_dump_traceback_later()
```

`_watch["fd"]` is a copy of the real stderr, taken while pytest isn't capturing output, so the stacks reach the build log instead of a capture buffer that dies with the process.

Three other changes went in with it:

- **A heartbeat.** Every two minutes a background thread prints the running test, how long it has run, the process's resident memory (`VmRSS`) and the machine's available memory (`MemAvailable`), read straight from `/proc`.
- **A memory cap on the test container.** At 6 GB, a runaway test process is killed inside its own container instead of starving the whole 8 GB build machine, so the build fails with a log instead of vanishing.
- **Layered timeouts.** pytest-timeout dropped to 8 minutes and the faulthandler limit is 10. A hang Python can reach fails one test and the run continues; one it can't reach still ends the run with stacks.

The heartbeat settled the question. No test was hung. Memory was climbing steadily from the first test, and the machine was running out.

## Leak one: FastAPI remembered every test's database

API tests swap the real database for a test session like this:

```python
app.dependency_overrides[get_db] = lambda: session
```

Each test makes a new lambda. FastAPI 0.162 decides how to treat each dependency callable once and caches the answer in three `lru_cache`s of 4,096 entries each, keyed by the callable itself. The cache holds the lambda, the lambda holds the session, the session holds the engine, and the engine holds a whole in-memory SQLite database. That's about 2 MB per test that never gets freed. A fifth of the way through the suite, the process was at 3.7 GB.

In production this never comes up, because the dependency callables are created once at import and the caches stay tiny. In tests, an autouse fixture now clears them after every test:

```python
@pytest.fixture(autouse=True)
def _forget_fastapi_dependency_callables():
    yield
    from fastapi.dependencies import models as dependency_models

    for value in vars(dependency_models).values():
        if callable(getattr(value, "cache_clear", None)) and getattr(value, "__module__", "") == dependency_models.__name__:
            value.cache_clear()
```

Over the first 700 tests, the number of live engines went from 51 to 0.

## Leak two: engines waiting for a garbage collection that came later and later

The next build still reached 6 GB a fifth of the way through, and this time the new cap killed it cleanly, which at least meant a readable log.

A SQLAlchemy engine that a test never disposes sits in a reference cycle (engine, pool, dialect, event listeners) along with its SQLite connection. Reference counting can't free a cycle. Only CPython's full garbage collection can, and CPython decides when to run one by counting Python objects. As the heap grows, full collections get rarer. SQLite's own memory isn't a Python object, so it never counts towards triggering one. The result is a lot of dead databases waiting for a collection that keeps getting pushed back.

Two changes:

- The shared session fixture now disposes its engine when it's done.
- A full `gc.collect()` runs after every 25th test. At this suite's heap size each one takes about 0.2 seconds, and it sets an upper bound on what the 111 other `create_engine` calls in the tests can leave behind.

## Leak three: the one I didn't find

Even with both fixes, a single pytest process on Linux kept about 3 MB more native memory per test. A diagnostic build reached 3.4 GB by test 913. glibc reported the memory as in use, not as freed-but-unreturned. A full collection every 150 tests didn't change it, and neither did `MALLOC_ARENA_MAX=2`. The same tests on macOS peak at about 830 MB.

I don't know where that memory goes yet. What I do know is that it belongs to the process, so a new process starts from zero. The release suite now runs as ten pytest processes instead of one:

```bash
grep '::' "$work/collected" | sed 's/::.*//' | uniq -c > "$work/files"
total="$(awk '{ s += $1 } END { print s }' "$work/files")"
awk -v shards="$shards" -v total="$total" -v dir="$work" '
  { printf "%s\n", $2 > sprintf("%s/shard-%03d", dir, int(done * shards / total)); done += $1 }
' "$work/files"
```

The script collects the tests once, counts tests per file, and cuts the files, in order, into ten shards with about the same number of tests each. A file never spans two shards, so module-level fixtures behave the same as before. Each shard runs with `--cov-append`, coverage is reported once at the end, and any failing shard fails the build.

Sharding turned up one more bug. A test fixture patched `metrics_cache` by dotted name without importing it first. In one long process some earlier test had always imported it. In a fresh shard that started with a different test, the patch errored at setup. The fixture now imports the module before patching it.

## What I'd take from this

1. **When a build dies silently, fix the silence before the bug.** A watchdog and a heartbeat took one commit, and they turned "the machine died" into "memory is climbing from test one".
2. **Know which timeouts can't fire.** Signal-based timeouts need the interpreter to be running Python. `faulthandler.dump_traceback_later` doesn't.
3. **Cap the test container below the machine.** An out-of-memory kill with a log is a bug report. A dead build machine is a mystery.
4. **Watch for test-only patterns that production never exercises.** A fresh lambda per test in `dependency_overrides` is idiomatic, and FastAPI's caches are a sensible choice for production. Put together, they leaked 2 MB a test.
5. **Dispose what you create, and don't rely on the GC to free memory it can't see.** Native memory held by Python objects in cycles is invisible to CPython's collection heuristics.
6. **When you can't find a leak, contain it.** Process boundaries are the most reliable memory reset there is. Shard by file, keep the order, and merge coverage.
7. **Fresh processes catch hidden ordering.** Any test that only passes because an earlier test imported something will show up the first time it starts a shard.

The third leak is still open, and I'll write it up if I find it. The forecast's error band, and why a sum of daily 80% ranges is not an 80% range for the month, is next.
