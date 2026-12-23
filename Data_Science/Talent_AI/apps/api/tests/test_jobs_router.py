"""Router-level test for job creation's auto-skill-extraction (Phase E parity
gap: the original Streamlit app detected required skills from the JD text
rather than making the user type them all)."""

from __future__ import annotations

from unittest.mock import MagicMock, patch

import numpy as np
import pytest
from starlette.testclient import TestClient

from app.deps import CurrentUser, get_current_user
from app.main import app

FAKE_USER = CurrentUser(user_id="user-1", tenant_id="tenant-1", token="fake-token")


def test_create_job_merges_extracted_skills_with_typed_ones():
    app.dependency_overrides[get_current_user] = lambda: FAKE_USER
    try:
        inserted = {}

        scoped = MagicMock()
        scoped.table.return_value.insert.side_effect = lambda row: (
            inserted.update(row) or MagicMock(execute=lambda: MagicMock(data=[row]))
        )
        # ensure_can_add_job: plan lookup + candidate/job count -- let both pass.
        scoped.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value.data = {
            "plan": "pro"
        }

        with patch("app.routers.jobs.get_scoped_client", return_value=scoped), patch(
            "app.routers.jobs.embed_text", return_value=np.zeros(384, dtype="float32")
        ), patch(
            "app.routers.jobs.extract_skills", return_value=["python", "aws"]
        ):
            resp = TestClient(app).post(
                "/jobs",
                json={"title": "Backend Eng", "raw_text": "we use python and kubernetes", "required_skills": ["kubernetes"]},
            )

        assert resp.status_code == 200
        assert inserted["required_skills"] == ["aws", "kubernetes", "python"]  # union, sorted
    finally:
        app.dependency_overrides.clear()


def _create(payload: dict):
    """POST /jobs with the database and models mocked; returns (response, row)."""
    inserted: dict = {}
    scoped = MagicMock()
    scoped.table.return_value.insert.side_effect = lambda row: (
        inserted.update(row) or MagicMock(execute=lambda: MagicMock(data=[row]))
    )
    scoped.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value.data = {
        "plan": "pro"
    }
    app.dependency_overrides[get_current_user] = lambda: FAKE_USER
    try:
        with patch("app.routers.jobs.get_scoped_client", return_value=scoped), patch(
            "app.routers.jobs.embed_text", return_value=np.zeros(384, dtype="float32")
        ), patch("app.routers.jobs.extract_skills", return_value=["python"]):
            return TestClient(app).post("/jobs", json=payload), inserted
    finally:
        app.dependency_overrides.clear()


def test_typed_skills_are_matched_without_case_or_spaces():
    # Resume skills are stored in lower case, so "Python" next to the
    # extracted "python" counted as a second skill that everyone is missing.
    _, row = _create({"title": "Dev", "raw_text": "text", "required_skills": [" Python ", "Power  BI", "", " "]})
    assert row["required_skills"] == ["power bi", "python"]


def test_title_and_text_are_cleaned_up():
    # Postgres can't store NUL, and a line break in the title makes the weekly
    # email's subject line invalid.
    _, row = _create({"title": " Backend\nEngineer\x00 ", "raw_text": " We use\x00 Go \n\nand SQL "})
    assert row["title"] == "Backend Engineer"
    assert row["raw_text"] == "We use Go \n\nand SQL"


@pytest.mark.parametrize(
    "payload, message",
    [
        ({"title": "   ", "raw_text": "text"}, "Give the job a title."),
        ({"title": "x" * 201, "raw_text": "text"}, "Keep the job title under 200 characters."),
        ({"title": "Dev", "raw_text": " \n "}, "Paste the job description."),
        ({"title": "Dev", "raw_text": "x" * 20_001}, "Keep the job description under 20,000 characters."),
        ({"title": "Dev", "raw_text": "text", "required_skills": ["x"] * 101}, "Add up to 100 skills, each under 100 characters."),
        ({"title": "Dev", "raw_text": "text", "required_skills": ["x" * 101]}, "Add up to 100 skills, each under 100 characters."),
    ],
)
def test_blank_or_oversized_jobs_are_refused_with_a_sentence(payload, message):
    response, row = _create(payload)
    assert response.status_code == 422
    assert response.json()["detail"] == message
    assert row == {}


def test_response_leaves_out_the_embedding():
    response, _ = _create({"title": "Dev", "raw_text": "text"})
    assert response.json()["title"] == "Dev"
    assert "embedding" not in response.json()


def test_delete_job():
    scoped = MagicMock()
    deleted = scoped.table.return_value.delete.return_value.eq
    app.dependency_overrides[get_current_user] = lambda: FAKE_USER
    try:
        with patch("app.routers.jobs.get_scoped_client", return_value=scoped):
            deleted.return_value.execute.return_value.data = [{"id": "job-1"}]
            assert TestClient(app).delete("/jobs/job-1").status_code == 204
            deleted.assert_called_once_with("id", "job-1")
            # Nothing deleted: it's gone already, or it's another company's.
            deleted.return_value.execute.return_value.data = []
            response = TestClient(app).delete("/jobs/job-2")
    finally:
        app.dependency_overrides.clear()
    assert (response.status_code, response.json()["detail"]) == (404, "We couldn't find that job.")
