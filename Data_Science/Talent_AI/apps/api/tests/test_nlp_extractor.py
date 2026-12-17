"""Skill and section extraction on the messy text real PDFs give."""

from __future__ import annotations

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
