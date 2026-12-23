"""Weekly shortlist email digest -- the SaaS-shaped replacement for the
original Talent_AI project's local scheduler.py + notifier.py.

Runs with the service_role client (`admin_client.get_admin_client`), one of
two places that key is used in this codebase (see that module's docstring):
like the Stripe webhook, this path is triggered by a scheduler (see
routers/internal.py), not a browser request, so there is no user JWT to
scope an RLS client with.
Access control here is the caller-supplied token checked in the router, not
RLS -- this module only ever reads `job_descriptions` rows that opted in
(`email_reports_enabled = true`) and writes nothing.

Deliberately never imports or calls anything in talent_ai_core.insights /
OpenAI -- ranking here is semantic-only (talent_ai_core has no notion of
"free" vs "billable" calls, so keeping this module's imports OpenAI-free is
what actually enforces "automation must never silently rack up LLM cost on
a timer," the same principle the original scheduler.py stated).
"""

from __future__ import annotations

import logging

from talent_ai_core.analytics import skill_gap_analysis
from talent_ai_core.schemas import CandidateProfile

from . import email_service
from .admin_client import get_admin_client
from .db_utils import format_embedding, iter_pages, parse_embedding
from .skill_match import add_typed_skills

logger = logging.getLogger(__name__)


def _build_digest(job: dict, ranked: list[dict]) -> str:
    required_skills = job.get("required_skills") or []
    lines = [
        f"Here's this week's shortlist for {job['title']}.",
        "",
        f"Required skills: {', '.join(required_skills) or 'none found in the job description'}",
        "",
    ]

    shortlist = []
    for row in ranked:
        skills = row.get("skills") or []
        matched = sorted(set(skills) & set(required_skills))
        lines.append(
            f"{row['rank']}. {row.get('category') or 'Uncategorized'}, "
            f"{row['score'] * 100:.1f}% match. "
            f"Matching skills: {', '.join(matched) or 'none'}"
        )
        shortlist.append(
            CandidateProfile(
                candidate_id=row["id"], source_path="", raw_text="", anonymized_text="", skills=skills
            )
        )

    if not ranked:
        lines.append(
            "You don't have any candidates to rank yet. Upload resumes in Talent AI "
            "and they'll show up here next week."
        )

    gaps = skill_gap_analysis(shortlist, required_skills)
    if gaps:
        lines += ["", "Skills this shortlist is missing:"]
        lines += [
            f"- {skill}: missing for {fraction * 100:.0f}% of these candidates"
            for skill, fraction in gaps
        ]

    lines += [
        "",
        "You're getting this because weekly emails are on for this job. "
        "To stop them, untick the weekly email box on the job's page in Talent AI.",
    ]
    return "\n".join(lines)


def _owner_email(admin, tenant_id: str) -> str | None:
    rows = (
        admin.table("profiles")
        .select("email, role")
        .eq("tenant_id", tenant_id)
        .execute()
        .data
    )
    if not rows:
        return None
    owner = next((r for r in rows if r.get("role") == "owner"), rows[0])
    return owner.get("email")


def _report_for_job(admin, job: dict) -> dict:
    to = _owner_email(admin, job["tenant_id"])
    if not to:
        return {"job_id": job["id"], "status": "skipped", "detail": "no recipient email on this tenant"}

    job_embedding = parse_embedding(job.get("embedding"))
    if job_embedding is None:
        return {"job_id": job["id"], "status": "skipped", "detail": "job has no embedding"}

    ranked = (
        admin.rpc(
            "match_candidates_for_tenant",
            {
                "query_embedding": format_embedding(job_embedding),
                "p_tenant_id": job["tenant_id"],
                "match_count": 10,
            },
        )
        .execute()
        .data
    ) or []
    ranked = add_typed_skills(admin, ranked, job.get("required_skills") or [])
    ranked_with_rank = [{**row, "rank": i + 1} for i, row in enumerate(ranked)]

    digest = _build_digest(job, ranked_with_rank)
    sent = email_service.send_email(
        to=to, subject=f"Your weekly shortlist for {job['title']}", body=digest
    )
    return {"job_id": job["id"], "status": "sent" if sent else "not_sent"}


def run_weekly_reports() -> dict:
    admin = get_admin_client()
    # Paged, because one plain select stops at row 1000 without an error. Keyed
    # by id, so a job that comes back on two pages is emailed once.
    pages = iter_pages(
        lambda: admin.table("job_descriptions")
        .select("id, tenant_id, title, required_skills, embedding", count="exact")
        .eq("email_reports_enabled", True)
        .order("id")
    )
    jobs = list({job["id"]: job for rows in pages for job in rows}.values())

    results = []
    for job in jobs:
        try:
            results.append(_report_for_job(admin, job))
        except Exception as exc:  # keep going -- one bad job shouldn't sink the run
            logger.exception("Weekly report failed for job %s", job["id"])
            results.append({"job_id": job["id"], "status": "error", "detail": str(exc)})

    return {"jobs_processed": len(jobs), "results": results}
