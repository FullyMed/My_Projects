"""Per-user limits on the routes that cost real CPU time or OpenAI money, so
one account (or a script with its token) can't slow the service down for
everyone else.

The counts live in this process's memory. With several Cloud Run instances
each one counts for itself, so the real ceiling is the limit times the number
of instances. That's enough to stop a runaway script. The AI allowance that
protects the OpenAI bill is separate and is kept in the database (see
services/usage_service.py).
"""

from __future__ import annotations

import math
import threading
import time
from collections.abc import Callable

from fastapi import HTTPException

TOO_MANY = "That's a lot of requests in a short time. Wait a minute and try again."


class RateLimiter:
    def __init__(self, limit: int, seconds: float = 60, clock: Callable[[], float] = time.monotonic) -> None:
        self.limit = limit
        self.seconds = seconds
        self._clock = clock
        self._lock = threading.Lock()  # routes run in a thread pool
        self._used: dict[str, list[tuple[float, int]]] = {}

    def __len__(self) -> int:
        return len(self._used)

    def clear(self) -> None:
        with self._lock:
            self._used.clear()

    def check(self, key: str, cost: int = 1) -> None:
        """Count `cost` for `key`, or raise a 429 if it has used up its limit.
        The last request may go over, so one big batch is never refused for
        good."""
        now = self._clock()
        with self._lock:
            for k in list(self._used):
                recent = [(at, n) for at, n in self._used[k] if now - at < self.seconds]
                if recent:
                    self._used[k] = recent
                else:
                    del self._used[k]
            mine = self._used.get(key, [])
            if sum(n for _, n in mine) >= self.limit:
                wait = self.seconds - (now - mine[0][0]) if mine else self.seconds
                raise HTTPException(
                    status_code=429, detail=TOO_MANY, headers={"Retry-After": str(math.ceil(wait))}
                )
            self._used.setdefault(key, []).append((now, cost))


# Resumes per minute. Reading and saving one takes about half a second or more,
# so a person uploading a big folder doesn't reach this.
UPLOADS = RateLimiter(limit=300)
# Creating jobs, ranking and AI reviews, together.
HEAVY = RateLimiter(limit=40)
