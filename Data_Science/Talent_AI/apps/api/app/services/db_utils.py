"""Small helpers for PostgREST round-trips.

`fetch_one` is the single-row read used everywhere in the app; `iter_pages`
reads a whole table past PostgREST's response cap. pgvector helpers:
PostgREST has no native JSON mapping for Postgres's `vector` type, so it comes
back over the wire as its text representation ("[0.01,0.02,...]")
rather than a JSON array. Inserts go the other way fine -- PostgREST
serializes a Python list to JSON, which happens to match pgvector's literal
input syntax.
"""

from __future__ import annotations

from collections.abc import Callable, Iterator

# Rows asked for per request. PostgREST caps every response at the project's
# max-rows setting (1000 on Supabase by default) without saying so.
PAGE_SIZE = 1000


def fetch_one(query) -> dict | None:
    """Run a filtered select expected to match at most one row; None if it
    matches none.

    Use this instead of `.single()`: supabase-py's `.single()` doesn't return
    empty data on zero rows, it *raises* (PostgREST answers 406), so an
    `if not result.data: 404` after it never runs and a missing -- or
    another tenant's, which RLS makes look identical -- id surfaces as an
    unhandled 500. `.maybe_single()` returns None instead of a response in
    that case.
    """
    response = query.maybe_single().execute()
    return response.data if response is not None else None


def iter_pages(build_query: Callable[[], object]) -> Iterator[list[dict]]:
    """Yield every row a select matches, one page (list of rows) at a time.

    `build_query` returns a fresh query each call, which must use
    `count="exact"` and a stable `.order()`. The count says how many rows there
    are, so this doesn't depend on knowing the server's max-rows cap: it keeps
    asking from where the last page ended until it has them all.

    The pages are separate requests, so a row inserted between two of them can
    make one row come back twice. Drop duplicates where that matters.
    """
    total_rows: int | None = None
    fetched = 0
    while total_rows is None or fetched < total_rows:
        response = build_query().range(fetched, fetched + PAGE_SIZE - 1).execute()
        rows = response.data or []
        if total_rows is None:
            total_rows = response.count or 0
        if not rows:
            break  # rows deleted mid-read; there's nothing more to read
        yield rows
        fetched += len(rows)


def parse_embedding(value: object) -> list[float] | None:
    if value is None:
        return None
    if isinstance(value, list):
        return [float(v) for v in value]
    if isinstance(value, str):
        stripped = value.strip("[]")
        return [float(v) for v in stripped.split(",") if v]
    raise TypeError(f"Unexpected embedding value type: {type(value)!r}")


def format_embedding(values: object) -> str:
    """pgvector's text input literal ("[0.01,0.02,...]") for a sequence of
    floats. Used when passing a query vector to the `match_candidates` RPC:
    the arg is typed `vector(384)`, and a text literal coerces to it
    unambiguously, sidestepping any JSON-array-to-vector question at the
    PostgREST boundary."""
    if values is None:
        raise TypeError("Cannot format a null embedding")
    return "[" + ",".join(str(float(v)) for v in values) + "]"
