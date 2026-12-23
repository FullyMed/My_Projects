"""Unit tests for candidate_service, with the Supabase client and embedding
model both mocked out -- no network, no ML model load. The real end-to-end
path (real Supabase project, real PDF, real embedding) was verified manually
against the live dev deployment; these tests guard the orchestration logic
(what gets sent to Storage vs. what gets inserted into candidates) against
regressions.
"""

from __future__ import annotations

import re
import threading
import time
from unittest.mock import MagicMock, patch

import httpx
import numpy as np
import pytest

from app.deps import CurrentUser
from app.services.candidate_service import (
    delete_candidate,
    get_resume_signed_url,
    process_and_store_resume,
)

SAMPLE_RAW_TEXT = "Jane Doe\njane@example.com\nPython, SQL, leadership"


def test_process_and_store_resume_inserts_tenant_scoped_row():
    user = CurrentUser(user_id="user-1", tenant_id="tenant-1", token="fake-token")

    mock_client = MagicMock()
    mock_client.table.return_value.insert.return_value.execute.return_value.data = [
        {"id": "candidate-1", "tenant_id": "tenant-1"}
    ]
    # ensure_can_add_candidate's count query: no candidates yet.
    mock_client.table.return_value.select.return_value.execute.return_value.count = 0

    with (
        patch("app.services.candidate_service.extract_text", return_value=SAMPLE_RAW_TEXT),
        patch(
            "app.services.candidate_service.anonymize_text",
            return_value="[NAME]\n[EMAIL]\nPython, SQL, leadership",
        ),
        patch(
            "app.services.candidate_service.extract_all",
            return_value={"skills": ["python", "sql"], "education": [], "experience": []},
        ),
        patch(
            "app.services.candidate_service.embed_text",
            return_value=np.zeros(384, dtype="float32"),
        ),
        patch("app.services.candidate_service._upload_to_storage") as mock_upload,
    ):
        result = process_and_store_resume(
            client=mock_client,
            user=user,
            filename="resume.pdf",
            file_bytes=b"%PDF-1.4 fake",
            category="ENGINEERING",
        )

    assert result == {"id": "candidate-1", "tenant_id": "tenant-1"}

    # Storage upload happened under this tenant's folder specifically.
    mock_upload.assert_called_once()
    assert mock_upload.call_args.kwargs["path"].startswith("tenant-1/")

    # The inserted row carries the caller's tenant_id and the anonymized (not
    # raw) text alongside it -- raw_text is still stored for display, but
    # anonymized_text is what matching/insights are meant to use downstream.
    inserted_row = mock_client.table.return_value.insert.call_args.args[0]
    assert inserted_row["tenant_id"] == "tenant-1"
    assert inserted_row["category"] == "ENGINEERING"
    assert inserted_row["skills"] == ["python", "sql"]
    assert "[NAME]" in inserted_row["anonymized_text"]


def test_process_and_store_resume_rejects_empty_pdf_text():
    user = CurrentUser(user_id="user-1", tenant_id="tenant-1", token="fake-token")
    mock_client = MagicMock()
    # Under the trial candidate-count limit, so ensure_can_add_candidate
    # (which now runs first) doesn't itself block this call.
    mock_client.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value.data = {
        "plan": "trial"
    }
    mock_client.table.return_value.select.return_value.execute.return_value.count = 0

    with patch("app.services.candidate_service.extract_text", return_value="   "):
        try:
            process_and_store_resume(
                client=mock_client,
                user=user,
                filename="blank.pdf",
                file_bytes=b"%PDF-1.4 fake",
                category=None,
            )
            raise AssertionError("expected ValueError for unreadable PDF")
        except ValueError:
            pass

    # The trial-cap check is allowed to touch the DB, but no candidate row or
    # Storage object should ever be written for empty/unparseable text.
    mock_client.table.return_value.insert.assert_not_called()


def _store(client, filename="resume.pdf", category=None, raw_text=SAMPLE_RAW_TEXT):
    """process_and_store_resume with the parse/embed/Storage steps mocked.
    Returns (result, Storage upload mock, Storage delete mock)."""
    user = CurrentUser(user_id="user-1", tenant_id="tenant-1", token="fake-token")
    client.table.return_value.select.return_value.execute.return_value.count = 0
    with (
        patch("app.services.candidate_service.extract_text", return_value=raw_text),
        patch("app.services.candidate_service.anonymize_text", return_value="text"),
        patch(
            "app.services.candidate_service.extract_all",
            return_value={"skills": [], "education": [], "experience": []},
        ),
        patch("app.services.candidate_service.embed_text", return_value=np.zeros(384, dtype="float32")),
        patch("app.services.candidate_service._upload_to_storage") as upload,
        patch("app.services.candidate_service._delete_from_storage") as delete,
    ):
        try:
            result = process_and_store_resume(
                client=client, user=user, filename=filename, file_bytes=b"%PDF-1.4", category=category
            )
        except Exception as exc:
            result = exc
    return result, upload, delete


@pytest.mark.parametrize("filename", ["John.Doe", "cv.pdf?x=1", "cv.pdf#2", "履歷.final版", "resume"])
def test_storage_path_never_depends_on_the_uploaded_filename(filename):
    # The suffix used to come from the filename, and a "?", "#" or non-ASCII
    # one gives a Storage key that's refused or can't be opened again.
    _, upload, _ = _store(MagicMock(), filename=filename)
    assert re.fullmatch(r"tenant-1/[0-9a-f-]{36}\.pdf", upload.call_args.kwargs["path"])


def test_failed_insert_removes_the_uploaded_file():
    client = MagicMock()
    client.table.return_value.insert.return_value.execute.side_effect = RuntimeError("db down")
    result, upload, delete = _store(client)
    assert isinstance(result, RuntimeError)
    delete.assert_called_once_with(token="fake-token", path=upload.call_args.kwargs["path"])


def test_response_leaves_out_the_unredacted_text_and_embedding():
    client = MagicMock()
    client.table.return_value.insert.return_value.execute.return_value.data = [
        {"id": "c1", "raw_text": "Jane Doe", "embedding": "[0]", "skills": []}
    ]
    result, _, _ = _store(client)
    assert result == {"id": "c1", "skills": []}


@pytest.mark.parametrize("typed, stored", [("  Design ", "Design"), ("   ", None), ("", None), (None, None)])
def test_category_is_trimmed_and_blank_means_none(typed, stored):
    # A category of spaces showed as an empty, unclickable link.
    client = MagicMock()
    _store(client, category=typed)
    assert client.table.return_value.insert.call_args.args[0]["category"] == stored


def test_a_pdf_with_far_too_much_text_is_refused():
    # spaCy raises its own developer-style ValueError past 1,000,000
    # characters, and needs gigabytes of memory well before that.
    result, upload, _ = _store(MagicMock(), raw_text="word " * 30_000)
    assert isinstance(result, ValueError) and "too much text" in str(result)
    upload.assert_not_called()


def test_delete_candidate_removes_storage_object_then_db_row():
    user = CurrentUser(user_id="user-1", tenant_id="tenant-1", token="fake-token")
    mock_client = MagicMock()
    mock_client.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value.data = {
        "source_path": "tenant-1/candidate-1.pdf"
    }

    with patch("app.services.candidate_service._delete_from_storage") as mock_delete_storage:
        delete_candidate(client=mock_client, user=user, candidate_id="candidate-1")

    mock_delete_storage.assert_called_once_with(token="fake-token", path="tenant-1/candidate-1.pdf")
    delete_call = mock_client.table.return_value.delete.return_value.eq.call_args
    assert delete_call.args == ("id", "candidate-1")


def test_delete_candidate_raises_when_not_found():
    user = CurrentUser(user_id="user-1", tenant_id="tenant-1", token="fake-token")
    mock_client = MagicMock()
    mock_client.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value.data = None

    with patch("app.services.candidate_service._delete_from_storage") as mock_delete_storage:
        try:
            delete_candidate(client=mock_client, user=user, candidate_id="missing")
            raise AssertionError("expected ValueError for missing candidate")
        except ValueError:
            pass

    mock_delete_storage.assert_not_called()


def test_delete_from_storage_tolerates_already_gone():
    from app.services.candidate_service import _delete_from_storage

    mock_response = MagicMock(status_code=404)
    with patch("app.services.candidate_service.httpx.delete", return_value=mock_response):
        # Should not raise even though the object is already gone.
        _delete_from_storage(token="fake-token", path="tenant-1/gone.pdf")


def test_get_resume_signed_url_prefixes_relative_path():
    mock_response = MagicMock()
    mock_response.json.return_value = {"signedURL": "/object/sign/resumes/tenant-1/cand-1.pdf?token=abc"}
    with patch("app.services.candidate_service.httpx.post", return_value=mock_response):
        url = get_resume_signed_url(token="fake-token", path="tenant-1/cand-1.pdf")

    assert url.endswith("/storage/v1/object/sign/resumes/tenant-1/cand-1.pdf?token=abc")


def _storage_says(status: int, body: dict) -> httpx.Response:
    return httpx.Response(status, json=body, request=httpx.Request("POST", "https://example.supabase.co"))


# What Supabase Storage really answers for a missing file: HTTP 400, with the
# 404 only inside the body.
MISSING_FILE = _storage_says(400, {"statusCode": "404", "error": "not_found", "message": "Object not found"})


@pytest.mark.parametrize("gone", [MISSING_FILE, _storage_says(404, {})])
def test_a_candidate_whose_file_is_already_gone_can_be_deleted(gone):
    client = MagicMock()
    user = CurrentUser(user_id="user-1", tenant_id="tenant-1", token="fake-token")
    with patch("app.services.candidate_service.httpx.delete", return_value=gone):
        delete_candidate(client=client, user=user, candidate_id="c1")
    client.table.return_value.delete.return_value.eq.assert_called_once_with("id", "c1")


def test_another_storage_error_keeps_the_candidate():
    client = MagicMock()
    user = CurrentUser(user_id="user-1", tenant_id="tenant-1", token="fake-token")
    refused = _storage_says(400, {"statusCode": "403", "error": "Unauthorized"})
    with patch("app.services.candidate_service.httpx.delete", return_value=refused):
        with pytest.raises(httpx.HTTPStatusError):
            delete_candidate(client=client, user=user, candidate_id="c1")
    client.table.return_value.delete.assert_not_called()


def test_link_to_a_missing_file_is_a_sentence():
    with patch("app.services.candidate_service.httpx.post", return_value=MISSING_FILE):
        with pytest.raises(FileNotFoundError, match="no longer has a PDF"):
            get_resume_signed_url(token="t", path="tenant-1/c1.pdf")


def test_only_two_resumes_are_processed_at_once():
    # Each one can need several hundred MB, and the instance has 2 GB.
    now, most, lock = 0, 0, threading.Lock()

    def _slow(_path):
        nonlocal now, most
        with lock:
            now += 1
            most = max(most, now)
        time.sleep(0.05)
        with lock:
            now -= 1
        return ""

    def _upload():
        client = MagicMock()
        client.table.return_value.select.return_value.execute.return_value.count = 0
        user = CurrentUser(user_id="user-1", tenant_id="tenant-1", token="fake-token")
        with pytest.raises(ValueError):
            process_and_store_resume(client=client, user=user, filename="a", file_bytes=b"%PDF-", category=None)

    with patch("app.services.candidate_service.extract_text", side_effect=_slow):
        threads = [threading.Thread(target=_upload) for _ in range(6)]
        [t.start() for t in threads]
        [t.join() for t in threads]
    assert most == 2
