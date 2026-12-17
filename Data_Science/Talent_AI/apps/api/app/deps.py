"""Auth dependency for FastAPI routes.

The critical property this module provides: every Supabase client handed to a
route carries the *caller's own* access token (never a service_role key), so
every subsequent table()/storage call goes through PostgREST/Storage under
Row-Level Security. Tenant isolation is enforced by Postgres itself, not by
app code remembering to filter by tenant_id -- a bug here can't leak another
tenant's rows, because the database refuses them regardless of what this
service asks for.
"""

from __future__ import annotations

from dataclasses import dataclass

import httpx
from fastapi import Header, HTTPException
from supabase import Client, create_client
from supabase_auth.errors import AuthApiError, AuthRetryableError

from .config import settings
from .services.db_utils import fetch_one


SESSION_EXPIRED = "Your session has expired. Log in again."
LOGIN_CHECK_DOWN = "We couldn't check your login just now. Try again in a moment."


@dataclass
class CurrentUser:
    user_id: str
    tenant_id: str
    token: str


def _anon_client() -> Client:
    return create_client(settings.supabase_url, settings.supabase_anon_key)


def get_scoped_client(token: str) -> Client:
    client = _anon_client()
    client.postgrest.auth(token)
    return client


# A plain `def` so FastAPI runs it in the thread pool: both Supabase calls
# below block, and every authenticated request goes through here.
def get_current_user(authorization: str = Header(default="")) -> CurrentUser:
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="You need to log in first.")
    token = authorization.removeprefix("Bearer ").strip()

    try:
        auth_response = _anon_client().auth.get_user(token)
    except Exception as exc:
        # Logging in again doesn't help when Supabase Auth itself is down.
        if isinstance(exc, (httpx.HTTPError, AuthRetryableError)) or (
            isinstance(exc, AuthApiError) and exc.status >= 500
        ):
            raise HTTPException(status_code=503, detail=LOGIN_CHECK_DOWN) from exc
        raise HTTPException(status_code=401, detail=SESSION_EXPIRED) from exc
    if auth_response is None or auth_response.user is None:
        raise HTTPException(status_code=401, detail=SESSION_EXPIRED)
    user_id = auth_response.user.id

    scoped_client = get_scoped_client(token)
    profile = fetch_one(scoped_client.table("profiles").select("tenant_id").eq("id", user_id))
    if not profile:
        # Shouldn't happen -- the handle_new_user trigger creates this row at signup.
        raise HTTPException(
            status_code=403,
            detail="We couldn't find the company account for this login. Contact support.",
        )

    return CurrentUser(user_id=user_id, tenant_id=profile["tenant_id"], token=token)
