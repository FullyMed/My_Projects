from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile

from ..deps import CurrentUser, get_current_user, get_scoped_client
from ..messages import CANDIDATE_NOT_FOUND, SERVER_ERROR
from ..rate_limit import HEAVY, UPLOADS
from ..services.candidate_service import (
    delete_candidate,
    get_resume_signed_url,
    process_and_store_resume,
)
from ..services.db_utils import fetch_one
from ..services.insight_service import generate_insight, get_insight

logger = logging.getLogger(__name__)

router = APIRouter()

MAX_RESUME_BYTES = 10 * 1024 * 1024  # 10MB -- generous for a resume PDF


def _looks_like_pdf(file_bytes: bytes) -> bool:
    # PDF readers accept the header anywhere in the first 1024 bytes, and some
    # exporters write a byte order mark or a blank line before it.
    return b"%PDF-" in file_bytes[:1024]


@router.post("/upload")
def upload_candidate(
    file: UploadFile = File(...),
    category: str | None = Form(None),
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    UPLOADS.check(user.user_id)
    if file.content_type not in ("application/pdf", "application/octet-stream"):
        raise HTTPException(status_code=400, detail="Only PDF files can be uploaded.")

    # A sync read of the spooled upload: this route is a plain `def` (see
    # main.py), so it already runs in the thread pool. One byte past the limit
    # is enough to know the file is too big without loading all of it.
    file_bytes = file.file.read(MAX_RESUME_BYTES + 1)

    if len(file_bytes) > MAX_RESUME_BYTES:
        raise HTTPException(status_code=413, detail="That file is over the 10 MB limit.")
    # Content-Type is client-supplied and trivially spoofed -- the magic
    # bytes are what actually gets handed to the PDF parser, so check those
    # too rather than trusting the header alone.
    if not _looks_like_pdf(file_bytes):
        raise HTTPException(status_code=422, detail="That file isn't a valid PDF.")

    client = get_scoped_client(user.token)

    try:
        candidate = process_and_store_resume(
            client=client,
            user=user,
            filename=file.filename or "resume.pdf",
            file_bytes=file_bytes,
            category=category,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except PermissionError as exc:
        # Trial plan's candidate-count cap reached.
        raise HTTPException(status_code=402, detail=str(exc)) from exc

    return candidate


@router.post("/upload/bulk")
def upload_candidates_bulk(
    files: list[UploadFile] = File(...),
    category: str | None = Form(None),
    user: CurrentUser = Depends(get_current_user),
) -> list[dict]:
    """Process several resume PDFs in one request. Always returns 200 with a
    per-file result -- one bad file doesn't fail the batch. The trial
    candidate-count cap is enforced per file, so a batch that crosses the
    limit stops cleanly with the remaining files marked as errors."""
    UPLOADS.check(user.user_id, cost=len(files))
    client = get_scoped_client(user.token)
    results: list[dict] = []

    for file in files:
        name = file.filename or "resume.pdf"
        try:
            file_bytes = file.file.read(MAX_RESUME_BYTES + 1)
            if len(file_bytes) > MAX_RESUME_BYTES:
                raise ValueError("That file is over the 10 MB limit.")
            if not _looks_like_pdf(file_bytes):
                raise ValueError("That file isn't a valid PDF.")
            candidate = process_and_store_resume(
                client=client,
                user=user,
                filename=name,
                file_bytes=file_bytes,
                category=category,
            )
            results.append({"filename": name, "status": "ok", "candidate_id": candidate["id"]})
        except (PermissionError, ValueError) as exc:
            results.append({"filename": name, "status": "error", "detail": str(exc)})
        except Exception:
            # Storage or the database failed on this one file. The files before
            # it are saved already, so the caller still needs their results.
            logger.exception("Bulk upload: one file failed")
            results.append({"filename": name, "status": "error", "detail": SERVER_ERROR})

    return results


@router.get("")
def list_candidates(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: CurrentUser = Depends(get_current_user),
) -> list[dict]:
    client = get_scoped_client(user.token)
    result = (
        client.table("candidates")
        .select("id, source_path, category, skills, education, experience, created_at")
        .order("created_at", desc=True)
        .range(offset, offset + limit - 1)
        .execute()
    )
    return result.data


@router.get("/{candidate_id}")
def get_candidate(
    candidate_id: str, user: CurrentUser = Depends(get_current_user)
) -> dict:
    client = get_scoped_client(user.token)
    # Not `*`: raw_text (the unredacted resume, PII included) and the
    # 384-float embedding are never shown by the UI, so they don't leave the
    # server. The original PDF is still reachable via /resume-url.
    candidate = fetch_one(
        client.table("candidates")
        .select("id, source_path, category, anonymized_text, skills, education, experience, created_at")
        .eq("id", candidate_id)
    )
    if not candidate:
        raise HTTPException(status_code=404, detail=CANDIDATE_NOT_FOUND)
    return candidate


@router.get("/{candidate_id}/resume-url")
def get_candidate_resume_url(
    candidate_id: str, user: CurrentUser = Depends(get_current_user)
) -> dict:
    client = get_scoped_client(user.token)
    row = fetch_one(client.table("candidates").select("source_path").eq("id", candidate_id))
    if not row:
        raise HTTPException(status_code=404, detail=CANDIDATE_NOT_FOUND)
    try:
        url = get_resume_signed_url(token=user.token, path=row["source_path"])
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"url": url, "expires_in": 3600}


@router.delete("/{candidate_id}", status_code=204)
def remove_candidate(
    candidate_id: str, user: CurrentUser = Depends(get_current_user)
) -> None:
    client = get_scoped_client(user.token)
    try:
        delete_candidate(client=client, user=user, candidate_id=candidate_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/{candidate_id}/insights")
def read_candidate_insight(
    candidate_id: str,
    job_id: str = Query(...),
    user: CurrentUser = Depends(get_current_user),
) -> dict | None:
    client = get_scoped_client(user.token)
    return get_insight(client=client, user=user, candidate_id=candidate_id, job_id=job_id)


@router.post("/{candidate_id}/insights")
def create_candidate_insight(
    candidate_id: str,
    job_id: str = Query(...),
    refresh: bool = Query(False),
    user: CurrentUser = Depends(get_current_user),
) -> dict:
    HEAVY.check(user.user_id)
    client = get_scoped_client(user.token)
    try:
        return generate_insight(
            client=client,
            user=user,
            candidate_id=candidate_id,
            job_id=job_id,
            refresh=refresh,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        # Monthly OpenAI usage cap reached for this tenant.
        raise HTTPException(status_code=402, detail=str(exc)) from exc
    except RuntimeError as exc:
        # OPENAI_API_KEY not configured on the service, or the model returned
        # nothing usable (see insight_service.generate_insight).
        raise HTTPException(status_code=503, detail=str(exc)) from exc
