"""Thin wrapper around the OpenAI client.

Vendored from the original Talent_AI project
(src/talent_ai/insights/llm_client.py). Two changes for the SaaS:

1. The API key and model come from the environment directly
   (`OPENAI_API_KEY`, `OPENAI_MODEL`) instead of the old project's
   `config.py`, which assumed a single shared `.env`.
2. `parse_structured` also returns token usage, so the caller can record
   per-tenant cost in `candidate_insights` and meter it.

Isolating the actual API call here means the rest of the codebase depends on
a one-function interface, not OpenAI's SDK surface -- easy to mock in tests
(no real API calls in CI).
"""

from __future__ import annotations

import logging
import os
from dataclasses import dataclass
from typing import TypeVar

from openai import OpenAI, OpenAIError
from pydantic import BaseModel, ValidationError

logger = logging.getLogger(__name__)

DEFAULT_MODEL = "gpt-4o-mini"

# The SDK waits 10 minutes by default and retries twice, which is longer than
# Cloud Run lets a request run.
REQUEST_TIMEOUT_SECONDS = 60.0

_CLIENT: OpenAI | None = None

T = TypeVar("T", bound=BaseModel)


@dataclass(frozen=True)
class LLMUsage:
    model: str
    input_tokens: int
    output_tokens: int


def get_model() -> str:
    return os.getenv("OPENAI_MODEL") or DEFAULT_MODEL


def get_client() -> OpenAI:
    global _CLIENT
    if _CLIENT is None:
        api_key = os.getenv("OPENAI_API_KEY")
        if not api_key:
            # The router passes this message to the user as a 503, so it's
            # written for them. The fix on our side: set OPENAI_API_KEY on
            # the API service.
            raise RuntimeError("AI insights aren't set up yet. Try again later.")
        _CLIENT = OpenAI(api_key=api_key, timeout=REQUEST_TIMEOUT_SECONDS)
    return _CLIENT


def parse_structured(
    system_prompt: str,
    user_prompt: str,
    response_model: type[T],
    model: str | None = None,
) -> tuple[T, LLMUsage]:
    model = model or get_model()
    client = get_client()
    try:
        response = client.responses.parse(
            model=model,
            input=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            text_format=response_model,
        )
    except (OpenAIError, ValidationError) as exc:
        # A timeout, a rate limit, a bad key, or a reply cut off halfway
        # through its JSON. The router shows this message as a 503.
        logger.exception("OpenAI request failed")
        raise RuntimeError("The AI service didn't answer. Try again in a moment.") from exc
    usage = getattr(response, "usage", None)
    return response.output_parsed, LLMUsage(
        model=model,
        input_tokens=getattr(usage, "input_tokens", 0) or 0,
        output_tokens=getattr(usage, "output_tokens", 0) or 0,
    )
