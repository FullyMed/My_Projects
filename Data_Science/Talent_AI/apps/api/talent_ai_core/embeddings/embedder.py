"""Sentence Transformers wrapper: local, free, reproducible embeddings.

Vendored from the original Talent_AI project
(src/talent_ai/embeddings/embedder.py). Two changes: EMBEDDING_MODEL_NAME is a
local constant instead of coming from the old project's config.py (which
assumed a shared filesystem/.env setup that doesn't apply here), and since
2026-12-23 `embed_text` reads the whole text. The model stops at 256 tokens
without saying so, so until then a resume was ranked on its first half page.

Kept separate from the (Phase 2, OpenAI-based) generative LLM tasks on purpose:
this keeps the core matching pipeline runnable with zero API keys/cost.
"""

from __future__ import annotations

import threading

import numpy as np
from sentence_transformers import SentenceTransformer

EMBEDDING_MODEL_NAME = "all-MiniLM-L6-v2"
"""384-dim, L2-normalized output. Must match the pgvector column dimension
(supabase/migrations/0003_candidates_jobs_matches.sql: `vector(384)`)."""

_MODEL: SentenceTransformer | None = None
_MODEL_LOCK = threading.Lock()


def get_model() -> SentenceTransformer:
    global _MODEL
    # Requests run in a thread pool, so two early ones could each load a copy.
    with _MODEL_LOCK:
        if _MODEL is None:
            _MODEL = SentenceTransformer(EMBEDDING_MODEL_NAME)
    return _MODEL


def _chunks(model: SentenceTransformer, text: str) -> tuple[list[str], list[int]]:
    """The text cut into pieces the model can read to the end, and how many
    tokens each piece has."""
    size = model.max_seq_length - 2  # it adds a start and an end token
    offsets = model.tokenizer(
        text, add_special_tokens=False, return_offsets_mapping=True, truncation=False, verbose=False
    )["offset_mapping"]
    pieces = [offsets[i : i + size] for i in range(0, len(offsets), size)]
    return [text[p[0][0] : p[-1][1]] for p in pieces], [len(p) for p in pieces]


def embed_texts(texts: list[str]) -> np.ndarray:
    model = get_model()
    embeddings = model.encode(texts, normalize_embeddings=True, show_progress_bar=False)
    return np.asarray(embeddings, dtype="float32")


def embed_text(text: str) -> np.ndarray:
    """One vector for the whole text: the average of its chunks, weighted by
    length. A text of 256 tokens or less gets the same vector as always."""
    chunks, lengths = _chunks(get_model(), text)
    if len(chunks) < 2:
        return embed_texts([text])[0]
    average = np.average(embed_texts(chunks), axis=0, weights=lengths)
    return (average / np.linalg.norm(average)).astype("float32")
