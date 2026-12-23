"""Orchestrates one resume upload: parse -> anonymize -> extract -> embed
(reusing talent_ai_core as-is) -> store the PDF in Supabase Storage -> insert
one row into public.candidates. Everything here runs through the caller's
own RLS-scoped Supabase client (see app/deps.py) -- this function trusts
Postgres to enforce tenant_id correctness, not just app code.
"""

from __future__ import annotations

import logging
import tempfile
import threading
import uuid
from pathlib import Path

import httpx
from supabase import Client

from talent_ai_core.embeddings.embedder import embed_text
from talent_ai_core.extraction.anonymize import anonymize_text
from talent_ai_core.extraction.nlp_extractor import extract_all
from talent_ai_core.parsing.resume_parser import extract_text
from talent_ai_core.schemas import CandidateProfile

from ..config import settings
from ..deps import CurrentUser
from ..messages import CANDIDATE_NOT_FOUND
from .db_utils import fetch_one
from .usage_service import ensure_can_add_candidate

logger = logging.getLogger(__name__)

# About 30 full pages. spaCy needs roughly 1 GB of memory per 100,000
# characters, and raises an error of its own past 1,000,000.
MAX_RESUME_CHARS = 100_000
MAX_CATEGORY_CHARS = 100

# Resumes read at the same time. FastAPI would run up to 40, and a long one can
# need several hundred MB, on an instance that has 2 GB.
_PROCESSING = threading.BoundedSemaphore(2)

# Columns the caller never needs back: the unredacted text and the embedding.
_PRIVATE_COLUMNS = {"raw_text", "embedding"}


def process_and_store_resume(
    *,
    client: Client,
    user: CurrentUser,
    filename: str,
    file_bytes: bytes,
    category: str | None,
) -> dict:
    # Checked first, before the (comparatively expensive) parse/embed work,
    # so a blocked upload fails fast.
    ensure_can_add_candidate(client=client, user=user)

    candidate_id = str(uuid.uuid4())
    category = (category or "").replace("\x00", "").strip()[:MAX_CATEGORY_CHARS] or None

    # extract_text() needs a real filesystem path (PyMuPDF/pdf2image both take
    # a path, not bytes), so the uploaded bytes are written to a temp file
    # that's cleaned up as soon as the text is processed. delete=False + an
    # explicit close before extract_text() runs -- NOT delete=True's "with"
    # pattern -- because on Windows a second handle (PyMuPDF's own file open)
    # can't read a file that this process still holds open for writing.
    tmp = tempfile.NamedTemporaryFile(suffix=".pdf", delete=False)
    try:
        tmp.write(file_bytes)
        tmp.close()
        with _PROCESSING:
            raw_text = extract_text(Path(tmp.name))
            if not raw_text.strip():
                raise ValueError("We couldn't read any text in this PDF.")
            if len(raw_text) > MAX_RESUME_CHARS:
                raise ValueError("That PDF has too much text to be one resume. Upload each resume as its own file.")

            anonymized_text = anonymize_text(raw_text)
            extracted = extract_all(raw_text)
            embedding = embed_text(anonymized_text)
    finally:
        Path(tmp.name).unlink(missing_ok=True)

    # Always ".pdf", never the uploaded name's own ending: "cv.pdf?x" or
    # "履歷.final版" would give a key Storage refuses or can't open again.
    storage_path = f"{user.tenant_id}/{candidate_id}.pdf"
    _upload_to_storage(token=user.token, path=storage_path, file_bytes=file_bytes)

    profile = CandidateProfile(
        candidate_id=candidate_id,
        source_path=storage_path,
        category=category,
        raw_text=raw_text,
        anonymized_text=anonymized_text,
        skills=extracted["skills"],
        education=extracted["education"],
        experience=extracted["experience"],
        embedding=embedding.tolist(),
    )

    row = {
        "id": profile.candidate_id,
        "tenant_id": user.tenant_id,
        "source_path": profile.source_path,
        "category": profile.category,
        "raw_text": profile.raw_text,
        "anonymized_text": profile.anonymized_text,
        "skills": profile.skills,
        "education": profile.education,
        "experience": profile.experience,
        "embedding": profile.embedding,
    }
    try:
        result = client.table("candidates").insert(row).execute()
    except Exception:
        # Without its row nobody could see or delete the file, so take it back
        # out rather than keep someone's resume around.
        try:
            _delete_from_storage(token=user.token, path=storage_path)
        except Exception:
            logger.exception("Could not remove %s after a failed insert", storage_path)
        raise
    return {key: value for key, value in result.data[0].items() if key not in _PRIVATE_COLUMNS}


def _upload_to_storage(*, token: str, path: str, file_bytes: bytes) -> None:
    # Plain HTTP call (rather than supabase-py's storage client) so the
    # request unambiguously carries the caller's own JWT -- Storage RLS then
    # enforces that it can only land under this tenant's folder.
    url = f"{settings.supabase_url}/storage/v1/object/resumes/{path}"
    response = httpx.post(
        url,
        content=file_bytes,
        headers={
            "Authorization": f"Bearer {token}",
            "apikey": settings.supabase_anon_key,
            "Content-Type": "application/pdf",
        },
        timeout=30.0,
    )
    response.raise_for_status()


def delete_candidate(*, client: Client, user: CurrentUser, candidate_id: str) -> None:
    row = fetch_one(client.table("candidates").select("source_path").eq("id", candidate_id))
    if not row:
        raise ValueError(CANDIDATE_NOT_FOUND)

    # Storage first, then the DB row: if the Storage delete fails for any
    # reason other than "already gone," the row is left intact so the user
    # can retry, rather than leaving a DB row pointing at a deleted file or
    # silently orphaning the file. match_results rows referencing this
    # candidate cascade-delete automatically (existing FK) -- no manual
    # cleanup needed here.
    _delete_from_storage(token=user.token, path=row["source_path"])
    client.table("candidates").delete().eq("id", candidate_id).execute()


def _file_is_missing(response: httpx.Response) -> bool:
    """Storage answers HTTP 400 for a file that doesn't exist, with the real
    status only in the body: {"statusCode": "404", "error": "not_found", ...}."""
    if response.status_code == 404:
        return True
    try:
        return response.status_code == 400 and str(response.json().get("statusCode")) == "404"
    except (ValueError, AttributeError):  # not JSON, or not an object
        return False


def _delete_from_storage(*, token: str, path: str) -> None:
    url = f"{settings.supabase_url}/storage/v1/object/resumes/{path}"
    response = httpx.delete(
        url,
        headers={"Authorization": f"Bearer {token}", "apikey": settings.supabase_anon_key},
        timeout=30.0,
    )
    # Already gone (e.g. a retried delete) -- treat as success rather than
    # failing the whole operation.
    if not _file_is_missing(response):
        response.raise_for_status()


def get_resume_signed_url(*, token: str, path: str, expires_in: int = 3600) -> str:
    url = f"{settings.supabase_url}/storage/v1/object/sign/resumes/{path}"
    response = httpx.post(
        url,
        json={"expiresIn": expires_in},
        headers={"Authorization": f"Bearer {token}", "apikey": settings.supabase_anon_key},
        timeout=30.0,
    )
    if _file_is_missing(response):
        raise FileNotFoundError("This candidate no longer has a PDF. Upload the resume again to view it.")
    response.raise_for_status()
    # Storage's sign endpoint returns a path relative to /storage/v1, e.g.
    # {"signedURL": "/object/sign/resumes/<tenant>/<id>.pdf?token=..."}, not
    # a full URL.
    signed_path = response.json()["signedURL"]
    return f"{settings.supabase_url}/storage/v1{signed_path}"
