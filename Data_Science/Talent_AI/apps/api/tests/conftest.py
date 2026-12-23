"""Settings for the whole test run.

app/config.py reads the environment when it's first imported, and `.env` holds
the real keys. python-dotenv never overwrites a variable that already exists,
so setting every one of them here, before any test imports the app, means no
test can reach the live Supabase, OpenAI, Stripe or mail accounts. It also
lets the tests run where there is no `.env`, such as GitHub Actions.
"""

from __future__ import annotations

import os

import pytest

os.environ.update(
    SUPABASE_URL="https://example.supabase.co",
    SUPABASE_ANON_KEY="test-anon-key",
    CORS_ORIGINS="http://localhost:3000",
    FRONTEND_URL="http://localhost:3000",
    SMTP_PORT="587",
    OPENAI_MODEL="gpt-4o-mini",
    **dict.fromkeys(
        [
            "OPENAI_API_KEY",
            "STRIPE_SECRET_KEY",
            "STRIPE_PRICE_ID",
            "STRIPE_WEBHOOK_SECRET",
            "SUPABASE_SERVICE_ROLE_KEY",
            "REPORT_TRIGGER_SECRET",
            "SMTP_HOST",
            "SMTP_USERNAME",
            "SMTP_PASSWORD",
            "SMTP_FROM",
        ],
        "",
    ),
)


@pytest.fixture(autouse=True)
def _fresh_rate_limits():
    from app import rate_limit

    for limiter in (rate_limit.UPLOADS, rate_limit.HEAVY):
        limiter.clear()
