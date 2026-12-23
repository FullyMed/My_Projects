"""The per-user limits on the routes that cost real CPU time or OpenAI money."""

from __future__ import annotations

from unittest.mock import patch

import pytest
from fastapi import HTTPException
from starlette.testclient import TestClient

from app import rate_limit
from app.deps import CurrentUser, get_current_user
from app.main import app
from app.rate_limit import RateLimiter


def test_blocks_past_the_limit_then_lets_the_user_back_in():
    now = 100.0
    limiter = RateLimiter(limit=2, seconds=60, clock=lambda: now)
    limiter.check("a")
    limiter.check("a")
    with pytest.raises(HTTPException) as caught:
        limiter.check("a")
    assert caught.value.status_code == 429
    assert caught.value.headers == {"Retry-After": "60"}
    limiter.check("b")  # someone else isn't affected
    now += 60
    limiter.check("a")


def test_a_batch_bigger_than_the_limit_still_goes_through_once():
    limiter = RateLimiter(limit=5, seconds=60, clock=lambda: 0.0)
    limiter.check("a", cost=8)
    with pytest.raises(HTTPException):
        limiter.check("a")


def test_forgets_users_who_left():
    now = 0.0
    limiter = RateLimiter(limit=5, seconds=60, clock=lambda: now)
    for i in range(50):
        limiter.check(f"user-{i}")
    now = 61.0
    limiter.check("one-more")
    assert len(limiter) == 1


@pytest.mark.parametrize(
    "limiter, method, path, kwargs",
    [
        ("UPLOADS", "POST", "/candidates/upload", {"files": {"file": ("a.pdf", b"%PDF-", "application/pdf")}}),
        ("UPLOADS", "POST", "/candidates/upload/bulk", {"files": [("files", ("a.pdf", b"%PDF-", "application/pdf"))]}),
        ("HEAVY", "POST", "/candidates/c1/insights?job_id=j1", {}),
        ("HEAVY", "POST", "/jobs", {"json": {"title": "a", "raw_text": "b"}}),
        ("HEAVY", "POST", "/jobs/j1/rank", {}),
    ],
)
def test_expensive_routes_are_limited(limiter, method, path, kwargs):
    app.dependency_overrides[get_current_user] = lambda: CurrentUser("user-1", "tenant-1", "t")
    try:
        with patch.object(getattr(rate_limit, limiter), "limit", 0):
            response = TestClient(app).request(method, path, headers={"Origin": "http://localhost:3000"}, **kwargs)
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 429
    assert response.json()["detail"] == rate_limit.TOO_MANY
    assert response.headers["access-control-allow-origin"]
