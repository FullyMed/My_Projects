"""Find skills typed into the job form in a candidate's resume text.

A candidate's stored `skills` only ever holds names from the fixed list in
talent_ai_core/extraction/skills_taxonomy.py. A recruiter can add anything to a
job ("kotlin"), and compared against that list alone such a skill would look
missing for every candidate. So skills outside the list are searched for in the
resume text instead, when a ranking is read.
"""

from __future__ import annotations

import re

from supabase import Client

from talent_ai_core.extraction.skills_taxonomy import ALL_SKILLS

_KNOWN_SKILLS = set(ALL_SKILLS)


def _mentions(text: str, skill: str) -> bool:
    # Whole words only ("go" isn't in "google"), and any whitespace between
    # the words, because PDF text wraps lines anywhere.
    words = r"\s+".join(re.escape(word) for word in skill.split())
    return bool(words) and re.search(rf"(?<!\w){words}(?!\w)", text, re.IGNORECASE) is not None


def with_typed_skills(row: dict, required_skills: list[str]) -> dict:
    """A copy of a candidate row (with `anonymized_text`) whose `skills` also
    has the required skills its text mentions."""
    text = row.get("anonymized_text") or ""
    found = {s for s in required_skills if s not in _KNOWN_SKILLS and _mentions(text, s)}
    return {**row, "skills": sorted(set(row.get("skills") or []) | found)}


def add_typed_skills(client: Client, rows: list[dict], required_skills: list[str]) -> list[dict]:
    """`with_typed_skills` for rows that came without their text. Costs one
    extra query, and only when the job has a skill outside the fixed list."""
    if not rows or all(skill in _KNOWN_SKILLS for skill in required_skills):
        return rows
    found = (
        client.table("candidates")
        .select("id, anonymized_text")
        .in_("id", [row["id"] for row in rows])
        .execute()
        .data
    ) or []
    texts = {row["id"]: row["anonymized_text"] for row in found}
    return [
        with_typed_skills({**row, "anonymized_text": texts.get(row["id"])}, required_skills)
        for row in rows
    ]
