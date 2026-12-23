"""Rank a tenant's candidates against one of their job descriptions.

Two rankers, both reused as-is from talent_ai_core:

- **semantic** (`rank_candidates_for_job`) is the canonical one. It runs
  entirely in Postgres via the `match_candidates` RPC
  (supabase/migrations/0009), which does an HNSW nearest-neighbour search
  over `candidates.embedding`. Neither this service nor the RPC knows about
  tenancy -- the RPC is SECURITY INVOKER, so the caller's RLS on
  `candidates` is what scopes the search to their own rows. Only this path
  writes `match_results`.
- **tfidf** (`rank_candidates_tfidf`) is a keyword-matching baseline shown
  next to the semantic ranking in the UI so the difference is visible. It
  is computed on demand and never persisted.

`skill_gap_for_job` is an aggregate view over a job's saved shortlist: for
each required skill, the fraction of ranked candidates missing it.
"""

from __future__ import annotations

from supabase import Client

from talent_ai_core.analytics import skill_gap_analysis
from talent_ai_core.embeddings.embedder import embed_text
from talent_ai_core.matching.baseline import TfidfRanker
from talent_ai_core.schemas import CandidateProfile, JobDescription

from .db_utils import fetch_one, format_embedding, iter_pages, parse_embedding
from .skill_match import add_typed_skills
from ..deps import CurrentUser
from ..messages import JOB_NOT_FOUND


def _require_job(client: Client, job_id: str, columns: str = "*") -> dict:
    row = fetch_one(client.table("job_descriptions").select(columns).eq("id", job_id))
    if not row:
        raise ValueError(JOB_NOT_FOUND)
    return row


def _enrich(result_row: dict, candidate: dict) -> dict:
    return {
        "candidate_id": candidate["id"],
        "score": result_row["score"],
        "rank": result_row["rank"],
        "source_path": candidate["source_path"],
        "category": candidate["category"],
        "skills": candidate["skills"],
    }


def _saved_matches(client: Client, job_id: str) -> list[dict]:
    """A job's saved ranking, best first. Two re-ranks at the same moment both
    delete the old rows and then both insert, which leaves every candidate in
    twice. One ranking is one insert, so its rows share a `created_at`: keep the
    newest. (PostgREST's timestamps sort correctly as text.)"""
    rows = (
        client.table("match_results")
        .select("candidate_id, score, rank, created_at")
        .eq("job_description_id", job_id)
        .order("rank")
        .execute()
        .data
    ) or []
    newest = max((row["created_at"] for row in rows), default=None)
    return [row for row in rows if row["created_at"] == newest]


def rank_candidates_for_job(
    *, client: Client, user: CurrentUser, job_id: str, top_k: int = 10
) -> list[dict]:
    job = _require_job(client, job_id)

    # Every job created since Phase A is embedded at creation time with the
    # same embed_text() used here, so the stored vector is exactly what a
    # re-embed would produce -- reuse it and keep the model off this path.
    # The fallback only matters for a hypothetical job row with a null
    # embedding.
    job_embedding = parse_embedding(job.get("embedding"))
    if job_embedding is None:
        job_embedding = embed_text(job["raw_text"])

    rpc_rows = (
        client.rpc(
            "match_candidates",
            {"query_embedding": format_embedding(job_embedding), "match_count": top_k},
        )
        .execute()
        .data
    ) or []

    ranked = [
        {"id": row["id"], "score": float(row["score"]), "rank": index + 1}
        for index, row in enumerate(rpc_rows)
    ]

    match_rows = [
        {
            "tenant_id": user.tenant_id,
            "job_description_id": job_id,
            "candidate_id": row["id"],
            "score": row["score"],
            "rank": row["rank"],
        }
        for row in ranked
    ]

    # Replace, not accumulate: without this, re-ranking the same job appends
    # duplicate (job_id, candidate_id) rows every call, and a shrinking top_k
    # between calls would leave stale rows behind that a naive upsert
    # wouldn't remove either. This is two separate PostgREST calls, not one
    # transaction -- a crash between them briefly leaves this job with zero
    # saved matches until the next successful rank, not stale/wrong data.
    client.table("match_results").delete().eq("job_description_id", job_id).execute()
    if match_rows:
        client.table("match_results").insert(match_rows).execute()

    rpc_rows = add_typed_skills(client, rpc_rows, job.get("required_skills") or [])
    by_id = {row["id"]: row for row in rpc_rows}
    return [_enrich(row, by_id[row["id"]]) for row in ranked]


def rank_candidates_tfidf(
    *, client: Client, user: CurrentUser, job_id: str, top_k: int = 10
) -> list[dict]:
    """Keyword-matching baseline. Computed on demand for the UI's
    Semantic/Keyword comparison; deliberately not written to match_results,
    so the saved ranking a job carries is always the semantic one."""
    job = _require_job(client, job_id, "id, raw_text, required_skills")

    # Paged, because one plain select stops at row 1000 without an error, and
    # this ranker has to read every candidate. Keyed by id, so a row that comes
    # back on two pages is ranked once.
    pages = iter_pages(
        lambda: client.table("candidates")
        .select("id, source_path, category, skills, anonymized_text", count="exact")
        .order("id")
    )
    by_id = {row["id"]: row for rows in pages for row in rows}
    if not by_id:
        return []

    candidates = [
        CandidateProfile(
            candidate_id=row["id"],
            source_path=row["source_path"],
            category=row.get("category"),
            raw_text=row["anonymized_text"],
            anonymized_text=row["anonymized_text"],
            skills=row["skills"] or [],
        )
        for row in by_id.values()
    ]

    ranker = TfidfRanker()
    try:
        ranker.fit(candidates)
    except ValueError:
        # sklearn's "empty vocabulary": every candidate's text is empty or
        # stop words only, so there's nothing to keyword-match. Must not
        # escape as ValueError -- the router maps that to "job not found".
        return []
    results = ranker.rank(
        JobDescription(
            title="",
            raw_text=job["raw_text"],
            required_skills=job.get("required_skills") or [],
        ),
        top_k=top_k,
    )

    rows = add_typed_skills(
        client, [by_id[result.candidate_id] for result in results], job.get("required_skills") or []
    )
    return [
        _enrich({"score": result.score, "rank": result.rank}, row)
        for result, row in zip(results, rows, strict=True)
    ]


def get_latest_ranking(*, client: Client, user: CurrentUser, job_id: str) -> list[dict]:
    """Read back a job's already-computed ranking without recomputing it --
    used by the job detail page so revisiting a job doesn't re-run the
    embedding model on every page load."""
    job = _require_job(client, job_id, "id, required_skills")

    match_rows = _saved_matches(client, job_id)
    if not match_rows:
        return []

    candidate_ids = [row["candidate_id"] for row in match_rows]
    candidate_rows = (
        client.table("candidates")
        .select("id, source_path, category, skills")
        .in_("id", candidate_ids)
        .execute()
        .data
    )
    candidate_rows = add_typed_skills(client, candidate_rows, job.get("required_skills") or [])
    candidates_by_id = {row["id"]: row for row in candidate_rows}

    # A candidate deleted between the two reads has a match but no row.
    return [
        _enrich(row, candidates_by_id[row["candidate_id"]])
        for row in match_rows
        if row["candidate_id"] in candidates_by_id
    ]


def skill_gap_for_job(*, client: Client, user: CurrentUser, job_id: str) -> list[dict]:
    """For each of the job's required skills, the fraction of its saved
    ranked shortlist that lacks it -- most commonly missing first. Empty if
    the job has no required skills or has never been ranked."""
    job = _require_job(client, job_id, "id, required_skills")
    required_skills = job.get("required_skills") or []
    if not required_skills:
        return []

    match_rows = _saved_matches(client, job_id)
    if not match_rows:
        return []

    candidate_ids = [row["candidate_id"] for row in match_rows]
    candidate_rows = (
        client.table("candidates")
        .select("id, skills")
        .in_("id", candidate_ids)
        .execute()
        .data
    )
    candidate_rows = add_typed_skills(client, candidate_rows, required_skills)

    shortlist = [
        CandidateProfile(
            candidate_id=row["id"],
            source_path="",
            raw_text="",
            anonymized_text="",
            skills=row["skills"] or [],
        )
        for row in candidate_rows
    ]

    return [
        {"skill": skill, "missing_fraction": fraction}
        for skill, fraction in skill_gap_analysis(shortlist, required_skills)
    ]
