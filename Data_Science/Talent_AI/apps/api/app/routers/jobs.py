from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from talent_ai_core.embeddings.embedder import embed_text
from talent_ai_core.extraction.nlp_extractor import extract_skills

from ..deps import CurrentUser, get_current_user, get_scoped_client
from ..messages import JOB_NOT_FOUND
from ..rate_limit import HEAVY
from ..services.db_utils import fetch_one
from ..services.ranking_service import (
    get_latest_ranking,
    rank_candidates_for_job,
    rank_candidates_tfidf,
    skill_gap_for_job,
)
from ..services.usage_service import ensure_can_add_job

router = APIRouter()


MAX_TITLE_CHARS = 200
MAX_JOB_TEXT_CHARS = 20_000  # several times a long job ad; the AI review sends all of it
MAX_SKILLS = 100
MAX_SKILL_CHARS = 100


class JobCreateRequest(BaseModel):
    title: str
    raw_text: str
    required_skills: list[str] = Field(default_factory=list)


def _clean_job(payload: JobCreateRequest) -> tuple[str, str, set[str]]:
    """Title, text and typed skills, tidied up and checked. Raises ValueError
    with a sentence for the user. (Pydantic's own limits would answer with a
    list of errors, which the frontend can only show as "Something went wrong".)"""
    # NUL can't be stored in Postgres. split() also drops line breaks, which
    # aren't allowed in the weekly email's subject line.
    title = " ".join(payload.title.replace("\x00", "").split())
    raw_text = payload.raw_text.replace("\x00", "").strip()
    # Lower case, because that's how resume skills are stored.
    skills = {" ".join(s.replace("\x00", "").lower().split()) for s in payload.required_skills} - {""}

    if not title:
        raise ValueError("Give the job a title.")
    if len(title) > MAX_TITLE_CHARS:
        raise ValueError(f"Keep the job title under {MAX_TITLE_CHARS} characters.")
    if not raw_text:
        raise ValueError("Paste the job description.")
    if len(raw_text) > MAX_JOB_TEXT_CHARS:
        raise ValueError(f"Keep the job description under {MAX_JOB_TEXT_CHARS:,} characters.")
    if len(payload.required_skills) > MAX_SKILLS or any(len(s) > MAX_SKILL_CHARS for s in skills):
        raise ValueError(f"Add up to {MAX_SKILLS} skills, each under {MAX_SKILL_CHARS} characters.")
    return title, raw_text, skills


@router.post("")
def create_job(
    payload: JobCreateRequest, user: CurrentUser = Depends(get_current_user)
) -> dict:
    HEAVY.check(user.user_id)
    try:
        title, raw_text, typed_skills = _clean_job(payload)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    client = get_scoped_client(user.token)
    try:
        ensure_can_add_job(client=client, user=user)
    except PermissionError as exc:
        # Trial plan's job-count cap reached.
        raise HTTPException(status_code=402, detail=str(exc)) from exc

    embedding = embed_text(raw_text)

    # Auto-detect required skills from the JD text (as the original Streamlit
    # app did) and union them with anything the user typed by hand -- the
    # extractor covers the common cases, the manual field catches the rest.
    required_skills = sorted(typed_skills | set(extract_skills(raw_text)))

    row = {
        "tenant_id": user.tenant_id,
        "title": title,
        "raw_text": raw_text,
        "required_skills": required_skills,
        "embedding": embedding.tolist(),
    }
    result = client.table("job_descriptions").insert(row).execute()
    return {key: value for key, value in result.data[0].items() if key != "embedding"}


@router.get("")
def list_jobs(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: CurrentUser = Depends(get_current_user),
) -> list[dict]:
    client = get_scoped_client(user.token)
    result = (
        client.table("job_descriptions")
        .select("id, title, raw_text, required_skills, created_at")
        .order("created_at", desc=True)
        .range(offset, offset + limit - 1)
        .execute()
    )
    return result.data


@router.get("/{job_id}")
def get_job(job_id: str, user: CurrentUser = Depends(get_current_user)) -> dict:
    client = get_scoped_client(user.token)
    job = fetch_one(
        client.table("job_descriptions")
        .select("id, title, raw_text, required_skills, created_at, email_reports_enabled")
        .eq("id", job_id)
    )
    if not job:
        raise HTTPException(status_code=404, detail=JOB_NOT_FOUND)
    return job


@router.delete("/{job_id}", status_code=204)
def delete_job(job_id: str, user: CurrentUser = Depends(get_current_user)) -> None:
    client = get_scoped_client(user.token)
    # Its saved rankings and AI reviews go with it (foreign keys, on delete
    # cascade). Candidates stay.
    result = client.table("job_descriptions").delete().eq("id", job_id).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail=JOB_NOT_FOUND)


class EmailReportsRequest(BaseModel):
    enabled: bool


@router.post("/{job_id}/email-reports")
def set_email_reports(
    job_id: str, payload: EmailReportsRequest, user: CurrentUser = Depends(get_current_user)
) -> dict:
    client = get_scoped_client(user.token)
    result = (
        client.table("job_descriptions")
        .update({"email_reports_enabled": payload.enabled})
        .eq("id", job_id)
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail=JOB_NOT_FOUND)
    return {key: value for key, value in result.data[0].items() if key != "embedding"}


@router.get("/{job_id}/results")
def get_job_results(
    job_id: str, user: CurrentUser = Depends(get_current_user)
) -> list[dict]:
    client = get_scoped_client(user.token)
    try:
        return get_latest_ranking(client=client, user=user, job_id=job_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/{job_id}/skill-gap")
def get_job_skill_gap(
    job_id: str, user: CurrentUser = Depends(get_current_user)
) -> list[dict]:
    client = get_scoped_client(user.token)
    try:
        return skill_gap_for_job(client=client, user=user, job_id=job_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/{job_id}/rank")
def rank_job(
    job_id: str,
    top_k: int = Query(10, ge=1, le=100),
    method: str = "semantic",
    user: CurrentUser = Depends(get_current_user),
) -> list[dict]:
    HEAVY.check(user.user_id)
    if method not in ("semantic", "tfidf"):
        raise HTTPException(status_code=400, detail="method must be 'semantic' or 'tfidf'")
    client = get_scoped_client(user.token)
    rank = rank_candidates_for_job if method == "semantic" else rank_candidates_tfidf
    try:
        return rank(client=client, user=user, job_id=job_id, top_k=top_k)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
