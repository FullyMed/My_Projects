"""Failures of the services behind this API (Storage, OpenAI, Stripe, Supabase
Auth). An exception nobody catches is answered outside CORSMiddleware, so the
browser hides it and the page blames the user's connection. Each of these has
to come back as JSON, with the CORS header and a sentence for the user.
"""

from __future__ import annotations

from unittest.mock import MagicMock, patch

import httpx
import openai
import pytest
import stripe
from fastapi import HTTPException
from pydantic import BaseModel, ValidationError
from starlette.testclient import TestClient
from supabase_auth.errors import AuthApiError, AuthRetryableError

from app import deps
from app.deps import CurrentUser, get_current_user
from app.main import app
from talent_ai_core.insights import llm_client

FAKE_USER = CurrentUser(user_id="user-1", tenant_id="tenant-1", token="fake-token")
ORIGIN = "http://localhost:3000"
OUR_SIDE = "Something went wrong on our side. Try again in a moment."


@pytest.fixture
def client():
    app.dependency_overrides[get_current_user] = lambda: FAKE_USER
    yield TestClient(app, headers={"Origin": ORIGIN})
    app.dependency_overrides.clear()


@pytest.mark.parametrize("error", [httpx.ReadTimeout("slow"), KeyError("x"), RuntimeError("x")])
def test_unexpected_errors_are_json_with_cors_headers(client, error):
    with patch("app.routers.candidates.get_scoped_client"), patch(
        "app.routers.candidates.process_and_store_resume", side_effect=error
    ):
        resp = client.post("/candidates/upload", files={"file": ("a.pdf", b"%PDF-1.4", "application/pdf")})
    assert resp.status_code == 500
    assert resp.json() == {"detail": OUR_SIDE}
    assert resp.headers["access-control-allow-origin"] == ORIGIN


def test_stripe_being_down_is_json_with_cors_headers(client):
    with patch("app.routers.billing.get_scoped_client"), patch(
        "app.routers.billing.create_checkout_session", side_effect=stripe.APIConnectionError("down")
    ):
        resp = client.post("/billing/checkout")
    assert resp.status_code == 500
    assert resp.json() == {"detail": OUR_SIDE}
    assert resp.headers["access-control-allow-origin"] == ORIGIN


def test_bulk_upload_survives_an_unexpected_error_on_one_file(client):
    # The first file is already saved by then, so failing the whole request
    # made people upload it a second time.
    with patch("app.routers.candidates.get_scoped_client"), patch(
        "app.routers.candidates.process_and_store_resume",
        side_effect=[{"id": "cand-1"}, httpx.ReadTimeout("slow"), {"id": "cand-3"}],
    ):
        resp = client.post(
            "/candidates/upload/bulk",
            files=[("files", (n, b"%PDF-1.4", "application/pdf")) for n in ("a.pdf", "b.pdf", "c.pdf")],
        )
    assert resp.status_code == 200
    assert [r["status"] for r in resp.json()] == ["ok", "error", "ok"]
    assert resp.json()[1]["detail"] == OUR_SIDE


class _Reply(BaseModel):
    summary: str


def _validation_error() -> ValidationError:
    try:
        _Reply.model_validate({})
    except ValidationError as exc:
        return exc
    raise AssertionError


@pytest.mark.parametrize("error", [openai.APIConnectionError(request=MagicMock()), _validation_error()])
def test_openai_failures_become_a_sentence(error):
    # pydantic's ValidationError is a ValueError, so a cut-off reply used to
    # reach the user as a 404 with pydantic's own message in it.
    fake = MagicMock()
    fake.responses.parse.side_effect = error
    with patch.object(llm_client, "get_client", return_value=fake):
        with pytest.raises(RuntimeError, match="The AI service"):
            llm_client.parse_structured("s", "u", _Reply)


def _login_check(error: Exception) -> HTTPException:
    anon = MagicMock()
    anon.auth.get_user.side_effect = error
    with patch.object(deps, "_anon_client", return_value=anon), pytest.raises(HTTPException) as caught:
        get_current_user("Bearer token")
    return caught.value


def test_bad_token_is_401():
    assert _login_check(AuthApiError("bad jwt", 403, "bad_jwt")).status_code == 401


@pytest.mark.parametrize(
    "error", [httpx.ConnectError("down"), AuthRetryableError("down", 503), AuthApiError("down", 500, None)]
)
def test_auth_service_being_down_is_not_called_an_expired_session(error):
    raised = _login_check(error)
    assert raised.status_code == 503
    assert "expired" not in raised.detail


def test_missing_authorization_header_is_401():
    app.dependency_overrides.clear()
    resp = TestClient(app).get("/jobs")
    assert resp.status_code == 401
    assert resp.json()["detail"] == "You need to log in first."
