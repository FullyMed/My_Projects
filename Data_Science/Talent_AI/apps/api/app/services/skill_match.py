"""Find skills typed into the job form in a candidate's resume text.

A candidate's stored `skills` only ever holds names from the fixed list in
talent_ai_core/extraction/skills_taxonomy.py. A recruiter can add anything to a
job ("kotlin"), and compared against that list alone such a skill would look
missing for every candidate. So skills outside the list are searched for in the
resume text instead, when a ranking is read. The original text, because the
anonymizer can take a tool for a person's name ("Jenkins"). It stays on the
server: only the skill the recruiter typed is added to the response.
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


def add_typed_skills(client: Client, rows: list[dict], required_skills: list[str]) -> list[dict]:
    """Copies of the candidate rows whose `skills` also have the required
    skills their resumes mention. Costs one extra query, and only when the job
    has a skill outside the fixed list."""
    typed = [skill for skill in required_skills if skill not in _KNOWN_SKILLS]
    if not rows or not typed:
        return rows
    found = (
        client.table("candidates")
        .select("id, raw_text")
        .in_("id", [row["id"] for row in rows])
        .execute()
        .data
    ) or []
    texts = {row["id"]: row["raw_text"] for row in found}
    return [
        {
            **row,
            "skills": sorted(
                set(row.get("skills") or [])
                | {skill for skill in typed if _mentions(texts.get(row["id"]) or "", skill)}
            ),
        }
        for row in rows
    ]
