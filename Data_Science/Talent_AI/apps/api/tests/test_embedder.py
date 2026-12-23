"""embed_text has to read a whole resume. The model stops at 256 tokens without
saying so, so everything after about half a page used to be ignored."""

from __future__ import annotations

import threading
import time
from unittest.mock import patch

import numpy as np
import pytest

from talent_ai_core.embeddings import embedder

JOB = "Backend engineer. Python, Django, PostgreSQL, AWS, Docker, REST APIs."
BACKEND = "Built REST APIs in Python and Django on AWS with Docker and PostgreSQL. " * 12
OTHER = "Baked bread, decorated cakes and served customers in a busy family bakery. " * 40


@pytest.fixture(scope="module")
def job() -> np.ndarray:
    return embedder.embed_text(JOB)


def test_experience_far_down_the_resume_counts(job):
    without = float(embedder.embed_text(OTHER) @ job)
    with_it = float(embedder.embed_text(OTHER + BACKEND) @ job)
    assert with_it > without + 0.1


def test_order_hardly_matters(job):
    first = float(embedder.embed_text(BACKEND + OTHER) @ job)
    last = float(embedder.embed_text(OTHER + BACKEND) @ job)
    assert first == pytest.approx(last, abs=0.1)


def test_short_text_keeps_its_vector():
    # Vectors saved before the change stay comparable with new ones.
    np.testing.assert_array_equal(embedder.embed_text(JOB), embedder.embed_texts([JOB])[0])


@pytest.mark.parametrize("text", ["", " ", JOB, OTHER])
def test_always_one_unit_vector(text):
    vector = embedder.embed_text(text)
    assert vector.shape == (384,) and vector.dtype == np.float32
    assert np.linalg.norm(vector) == pytest.approx(1, abs=1e-5)


def test_every_chunk_fits_in_the_model():
    model = embedder.get_model()
    text = "résumé 履歷 C++ " * 700
    chunks, _ = embedder._chunks(model, text)
    assert len(chunks) > 5
    assert all(len(model.tokenizer(c, truncation=False)["input_ids"]) <= model.max_seq_length + 5 for c in chunks)


def test_model_loads_once_when_requests_arrive_together():
    loads = []

    def _load(name):
        loads.append(name)
        time.sleep(0.05)
        return object()

    with patch.object(embedder, "_MODEL", None), patch.object(embedder, "SentenceTransformer", side_effect=_load):
        threads = [threading.Thread(target=embedder.get_model) for _ in range(4)]
        [t.start() for t in threads]
        [t.join() for t in threads]
    assert len(loads) == 1
