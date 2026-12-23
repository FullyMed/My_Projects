"""Unit tests for ranking_service with a mocked Supabase client.

What's covered: the semantic path calls the `match_candidates` RPC (not a
full-table candidate fetch) and records the result as tenant-scoped
`match_results` rows, replacing any prior ones; the TF-IDF path returns a
ranking but never writes `match_results`; skill-gap aggregates a job's saved
shortlist. Not covered: the actual nearest-neighbour math (that's Postgres /
pgvector) or TfidfRanker's math (vendored from the original project).
"""

from __future__ import annotations

from unittest.mock import MagicMock

from app.deps import CurrentUser
from app.services.ranking_service import (
    get_latest_ranking,
    rank_candidates_for_job,
    rank_candidates_tfidf,
    skill_gap_for_job,
)

USER = CurrentUser(user_id="user-1", tenant_id="tenant-1", token="fake-token")


def _resp(data, count=None):
    response = MagicMock()
    response.data = data
    response.count = count
    return response


def _tfidf_client(*, job: dict, candidates: list[dict], server_max_rows: int = 1000):
    """A client whose candidate query behaves like PostgREST: no response holds
    more than `server_max_rows` rows, `.range(a, b)` starts at row `a`, and
    count="exact" reports the full total however many rows came back."""
    client = MagicMock()
    select = client.table.return_value.select.return_value
    select.eq.return_value.maybe_single.return_value.execute.return_value = _resp(job)
    select.execute.return_value = _resp(candidates[:server_max_rows])

    def _range(start, end):
        page = MagicMock()
        stop = min(end + 1, start + server_max_rows)
        page.execute.return_value = _resp(candidates[start:stop], count=len(candidates))
        return page

    select.order.return_value.range.side_effect = _range
    return client


def _candidate(candidate_id: str, text: str) -> dict:
    return {
        "id": candidate_id,
        "source_path": f"tenant-1/{candidate_id}.pdf",
        "category": None,
        "skills": [],
        "anonymized_text": text,
    }


def test_rank_candidates_for_job_uses_rpc_and_records_tenant_scoped_matches():
    job_row = {
        "id": "job-1",
        "title": "Backend Engineer",
        "raw_text": "Looking for a Python backend engineer",
        "required_skills": ["python"],
        "embedding": "[" + ",".join(["0.1"] * 384) + "]",  # pgvector's text form
    }
    rpc_rows = [
        {
            "id": "cand-1",
            "source_path": "tenant-1/cand-1.pdf",
            "category": "ENGINEERING",
            "skills": ["python"],
            "score": 0.82,
        },
        {
            "id": "cand-2",
            "source_path": "tenant-1/cand-2.pdf",
            "category": "FINANCE",
            "skills": ["excel"],
            "score": 0.41,
        },
    ]

    client = MagicMock()
    client.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value = _resp(
        job_row
    )
    client.rpc.return_value.execute.return_value = _resp(rpc_rows)

    results = rank_candidates_for_job(client=client, user=USER, job_id="job-1", top_k=5)

    # The stored job embedding is reused -- the RPC is called with a vector
    # literal and the requested top_k, and no full candidate table scan happens.
    rpc_name, rpc_args = client.rpc.call_args.args
    assert rpc_name == "match_candidates"
    assert rpc_args["match_count"] == 5
    assert rpc_args["query_embedding"].startswith("[") and rpc_args["query_embedding"].endswith("]")

    assert [r["candidate_id"] for r in results] == ["cand-1", "cand-2"]
    assert [r["rank"] for r in results] == [1, 2]
    assert results[0]["category"] == "ENGINEERING"

    insert_call = client.table.return_value.insert.call_args.args[0]
    assert insert_call[0]["tenant_id"] == "tenant-1"
    assert insert_call[0]["job_description_id"] == "job-1"
    assert insert_call[0]["candidate_id"] == "cand-1"

    # Re-rank must clear this job's prior matches before inserting fresh ones.
    delete_call = client.table.return_value.delete.return_value.eq.call_args
    assert delete_call.args == ("job_description_id", "job-1")


def test_rank_candidates_for_job_raises_when_job_missing():
    client = MagicMock()
    client.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value = _resp(
        None
    )

    try:
        rank_candidates_for_job(client=client, user=USER, job_id="missing", top_k=5)
        raise AssertionError("expected ValueError for missing job")
    except ValueError:
        pass


def test_rank_candidates_tfidf_returns_ranking_without_persisting():
    job_row = {"id": "job-1", "raw_text": "python backend engineer", "required_skills": ["python"]}
    candidate_rows = [
        {
            "id": "cand-1",
            "source_path": "tenant-1/cand-1.pdf",
            "category": "ENGINEERING",
            "skills": ["python"],
            "anonymized_text": "senior python backend engineer flask postgres",
        },
        {
            "id": "cand-2",
            "source_path": "tenant-1/cand-2.pdf",
            "category": "FINANCE",
            "skills": ["excel"],
            "anonymized_text": "accountant excel ledgers audit tax",
        },
    ]

    client = _tfidf_client(job=job_row, candidates=candidate_rows)

    results = rank_candidates_tfidf(client=client, user=USER, job_id="job-1", top_k=5)

    assert {r["candidate_id"] for r in results} == {"cand-1", "cand-2"}
    assert results[0]["candidate_id"] == "cand-1"  # keyword overlap with the JD
    assert [r["rank"] for r in results] == [1, 2]

    # Comparison view only -- the saved ranking stays semantic.
    client.table.return_value.insert.assert_not_called()
    client.table.return_value.delete.assert_not_called()
    client.rpc.assert_not_called()


def test_rank_candidates_tfidf_empty_when_no_usable_text():
    # sklearn raises "empty vocabulary" when every document is stop words --
    # that must come back as an empty ranking, not a ValueError (which the
    # router would report as "job not found").
    client = _tfidf_client(
        job={"id": "job-1", "raw_text": "python engineer", "required_skills": []},
        candidates=[_candidate("cand-1", "the and of")],
    )

    assert rank_candidates_tfidf(client=client, user=USER, job_id="job-1") == []


TFIDF_JOB = {"id": "job-1", "raw_text": "python backend engineer", "required_skills": ["python"]}


def test_rank_candidates_tfidf_reads_past_the_1000_row_response_cap():
    # The only match sits at row 1,200. One plain select stops at row 1,000
    # and never sees it.
    rows = [_candidate(f"cand-{i}", "accountant ledgers audit") for i in range(1500)]
    rows[1199] = _candidate("the-match", "senior python backend engineer")

    results = rank_candidates_tfidf(
        client=_tfidf_client(job=TFIDF_JOB, candidates=rows), user=USER, job_id="job-1", top_k=5
    )

    assert results[0]["candidate_id"] == "the-match"


def test_rank_candidates_tfidf_is_complete_even_if_the_server_cap_is_below_the_page_size():
    rows = [_candidate(f"cand-{i}", "accountant ledgers audit") for i in range(700)]
    rows[-1] = _candidate("the-match", "senior python backend engineer")

    results = rank_candidates_tfidf(
        client=_tfidf_client(job=TFIDF_JOB, candidates=rows, server_max_rows=300),
        user=USER,
        job_id="job-1",
        top_k=5,
    )

    assert results[0]["candidate_id"] == "the-match"


def test_rank_candidates_tfidf_lists_a_candidate_once_if_it_comes_back_on_two_pages():
    # An upload finishing between two page requests shifts the rows after it,
    # so the last row of one page can come back as the first of the next.
    match = _candidate("the-match", "senior python backend engineer")
    rows = [match, match, _candidate("cand-2", "accountant ledgers audit")]

    results = rank_candidates_tfidf(
        client=_tfidf_client(job=TFIDF_JOB, candidates=rows), user=USER, job_id="job-1", top_k=5
    )

    assert [r["candidate_id"] for r in results] == ["the-match", "cand-2"]


def test_skill_gap_for_job_ranks_most_commonly_missing_first():
    client = MagicMock()
    client.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value = _resp(
        {"id": "job-1", "required_skills": ["python", "aws", "docker"]}
    )
    client.table.return_value.select.return_value.eq.return_value.order.return_value.execute.return_value = _resp(
        [{"candidate_id": cid, "created_at": "2026-12-01T00:00:00+00:00"} for cid in ("c1", "c2")]
    )
    client.table.return_value.select.return_value.in_.return_value.execute.return_value = _resp(
        [{"id": "c1", "skills": ["python"]}, {"id": "c2", "skills": ["python", "aws"]}]
    )

    gaps = skill_gap_for_job(client=client, user=USER, job_id="job-1")

    assert gaps == [
        {"skill": "docker", "missing_fraction": 1.0},
        {"skill": "aws", "missing_fraction": 0.5},
        {"skill": "python", "missing_fraction": 0.0},
    ]


def test_skill_gap_for_job_empty_when_no_required_skills():
    client = MagicMock()
    client.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value = _resp(
        {"id": "job-1", "required_skills": []}
    )

    assert skill_gap_for_job(client=client, user=USER, job_id="job-1") == []


def test_skill_gap_for_job_empty_when_never_ranked():
    client = MagicMock()
    client.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value = _resp(
        {"id": "job-1", "required_skills": ["python"]}
    )
    client.table.return_value.select.return_value.eq.return_value.order.return_value.execute.return_value = _resp([])

    assert skill_gap_for_job(client=client, user=USER, job_id="job-1") == []


def test_get_latest_ranking_returns_saved_matches_without_recomputing():
    client = MagicMock()
    client.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value = _resp(
        {"id": "job-1"}
    )
    client.table.return_value.select.return_value.eq.return_value.order.return_value.execute.return_value = _resp(
        [{"candidate_id": "cand-1", "score": 0.9, "rank": 1, "created_at": "2026-12-01T00:00:00+00:00"}]
    )
    client.table.return_value.select.return_value.in_.return_value.execute.return_value = _resp(
        [{"id": "cand-1", "source_path": "tenant-1/cand-1.pdf", "category": "ENGINEERING", "skills": ["python"]}]
    )

    results = get_latest_ranking(client=client, user=USER, job_id="job-1")

    assert results == [
        {
            "candidate_id": "cand-1",
            "score": 0.9,
            "rank": 1,
            "source_path": "tenant-1/cand-1.pdf",
            "category": "ENGINEERING",
            "skills": ["python"],
        }
    ]


def test_get_latest_ranking_raises_when_job_missing():
    client = MagicMock()
    client.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value = _resp(
        None
    )

    try:
        get_latest_ranking(client=client, user=USER, job_id="missing")
        raise AssertionError("expected ValueError for missing job")
    except ValueError:
        pass


def test_get_latest_ranking_returns_empty_list_when_never_ranked():
    client = MagicMock()
    client.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value = _resp(
        {"id": "job-1"}
    )
    client.table.return_value.select.return_value.eq.return_value.order.return_value.execute.return_value = _resp(
        []
    )

    assert get_latest_ranking(client=client, user=USER, job_id="job-1") == []


def _typed_skill_client(texts: dict[str, str], skills: dict[str, list[str]] | None = None) -> MagicMock:
    """A job that requires "python" plus two typed-in skills the resume
    extractor doesn't know, and one saved match per candidate in `texts`."""
    rows = [
        {"id": cid, "source_path": f"tenant-1/{cid}.pdf", "category": None, "skills": (skills or {}).get(cid, []), "raw_text": text}
        for cid, text in texts.items()
    ]
    matches = [{"candidate_id": row["id"], "score": 0.5, "rank": i + 1, "created_at": "2026-12-01T00:00:00+00:00"} for i, row in enumerate(rows)]
    client = MagicMock()
    select = client.table.return_value.select.return_value
    select.eq.return_value.maybe_single.return_value.execute.return_value = _resp(
        {"id": "job-1", "raw_text": "text", "required_skills": ["kotlin", "python", "ruby on rails"], "embedding": "[0.1]"}
    )
    select.eq.return_value.order.return_value.execute.return_value = _resp(matches)
    select.in_.side_effect = lambda _column, ids: MagicMock(
        execute=lambda: _resp([row for row in rows if row["id"] in ids])
    )
    client.rpc.return_value.execute.return_value = _resp([{**row, "score": 0.5} for row in rows])
    return client


def test_skill_gap_finds_typed_in_skills_in_the_resume_text():
    # The job form invites people to add skills "we might miss", but resumes
    # only store skills from a fixed list, so every added one read "100% missing".
    client = _typed_skill_client(
        {"c1": "Built apps in Kotlin and Ruby\non Rails", "c2": "Kotlinesque prose"}, {"c1": ["python"]}
    )
    gaps = {g["skill"]: g["missing_fraction"] for g in skill_gap_for_job(client=client, user=USER, job_id="job-1")}
    assert gaps == {"kotlin": 0.5, "python": 0.5, "ruby on rails": 0.5}


def test_rankings_show_typed_in_skills_a_resume_mentions():
    texts = {"c1": "Kotlin developer", "c2": "Baker"}
    for rank in (get_latest_ranking, rank_candidates_for_job):
        client = _typed_skill_client(texts, {"c1": ["python"]})
        rows = rank(client=client, user=USER, job_id="job-1")
        assert [row["skills"] for row in rows] == [["kotlin", "python"], []]


def test_only_the_newest_of_two_rankings_saved_at_once_is_read():
    # Two re-ranks at the same moment both delete, then both insert.
    client = _typed_skill_client({"c1": "Kotlin", "c2": "Baker"})
    old, new = "2026-12-01T00:00:00.1+00:00", "2026-12-01T00:00:00.2+00:00"
    client.table.return_value.select.return_value.eq.return_value.order.return_value.execute.return_value = _resp(
        [
            {"candidate_id": "c1", "score": 0.5, "rank": 1, "created_at": new},
            {"candidate_id": "c1", "score": 0.5, "rank": 1, "created_at": old},
            {"candidate_id": "c2", "score": 0.4, "rank": 2, "created_at": old},
        ]
    )
    assert [r["candidate_id"] for r in get_latest_ranking(client=client, user=USER, job_id="job-1")] == ["c1"]
    gaps = {g["skill"]: g["missing_fraction"] for g in skill_gap_for_job(client=client, user=USER, job_id="job-1")}
    assert gaps == {"kotlin": 0.0, "python": 1.0, "ruby on rails": 1.0}


def test_latest_ranking_skips_a_candidate_deleted_mid_request():
    client = _typed_skill_client({"c1": "a", "c2": "b"})
    found = client.table.return_value.select.return_value.in_
    all_rows = found.side_effect
    found.side_effect = lambda column, ids: all_rows(column, [i for i in ids if i != "c1"])
    assert [r["candidate_id"] for r in get_latest_ranking(client=client, user=USER, job_id="job-1")] == ["c2"]
