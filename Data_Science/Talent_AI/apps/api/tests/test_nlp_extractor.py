"""Skill and section extraction on the messy text real PDFs give."""

from __future__ import annotations

import threading
import time
from unittest.mock import patch

import pytest

from talent_ai_core.extraction.nlp_extractor import (
    extract_education,
    extract_experience,
    extract_skills,
)

RESUME = """Jane Doe
Experienced sales manager
Experience
Acme, 2019 to 2024
Experienced with CRM tools
Experience with large accounts
Skills
Python
Education
NTU, BSc
Certifications
PMP"""


def test_skill_split_over_two_lines_is_found():
    text = "Strong project\nmanagement and machine \n learning."
    assert extract_skills(text) == ["machine learning", "project management"]


def test_a_sentence_starting_with_experienced_is_not_the_section_header():
    assert extract_experience(RESUME) == [
        "Acme, 2019 to 2024",
        "Experienced with CRM tools",
        "Experience with large accounts",
    ]


def test_a_section_ends_at_the_next_heading():
    assert extract_education(RESUME) == ["NTU, BSc"]


def test_longer_section_headings_still_count():
    assert extract_education("Education & Training\nNTU") == ["NTU"]
    assert extract_education("EDUCATION BACKGROUND:\nNTU") == ["NTU"]
    assert extract_experience("Work Experience (5 years)\nAcme") == ["Acme"]


@pytest.mark.parametrize(
    "text, expected",
    [
        ("Java|Python|Docker", {"java", "python", "docker"}),
        ("Python/Django/AWS", {"python", "django", "aws"}),
        ("C#/.NET developer", {"c#", ".net"}),
        ("Python;SQL•Excel", {"python", "sql", "excel"}),
        ("CI/CD and A/B testing", {"ci/cd", "a/b testing"}),
    ],
)
def test_skills_with_no_space_between_them_are_found(text, expected):
    assert expected <= set(extract_skills(text))


def test_models_load_once_when_requests_arrive_together():
    # The first requests after a cold start each loaded their own copy.
    from talent_ai_core.extraction import nlp_extractor

    loads = []

    def _load(*args, **kwargs):
        loads.append(args)
        time.sleep(0.05)
        return object()

    with patch.object(nlp_extractor, "_NLP", None), patch.object(nlp_extractor.spacy, "load", side_effect=_load):
        threads = [threading.Thread(target=nlp_extractor.get_nlp) for _ in range(4)]
        [t.start() for t in threads]
        [t.join() for t in threads]
    assert len(loads) == 1
