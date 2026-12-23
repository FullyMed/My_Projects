"""Skill / education / experience extraction from resume text.

Vendored from the original Talent_AI project
(src/talent_ai/extraction/nlp_extractor.py). Changed since (2026-12-17): skills
that wrap over two lines are found, "Experienced sales manager" no longer
counts as the Experience heading, and a section ends at the next heading of
any kind. On 2026-12-23: skills separated by "|" or "/" with no spaces
("Java|Python", "C#/.NET") are found, and only the name finder is loaded.

Skill extraction uses a spaCy PhraseMatcher against a curated taxonomy rather than
generic NER, since off-the-shelf spaCy models have no "SKILL" entity type (this
mirrors how existing open-source resume parsers, e.g. pyresparser, approach it).
Education/experience use section-header heuristics, which is simple but works well
enough on the structured, single-column resumes in the target dataset.
"""

from __future__ import annotations

import re
import threading

import spacy
from spacy.matcher import PhraseMatcher

from .skills_taxonomy import ALL_SKILLS

_NLP: spacy.language.Language | None = None
_SKILL_MATCHER: PhraseMatcher | None = None
_LOAD_LOCK = threading.RLock()

# anonymize.py needs entity names and skill matching needs only the tokenizer.
# Leaving the rest out gives the same entities in under half the time.
_UNUSED_PIPES = ["tok2vec", "tagger", "parser", "attribute_ruler", "lemmatizer"]

SECTION_HEADERS = {
    "education": ["education", "academic background", "academic qualifications", "qualifications"],
    "experience": ["experience", "work experience", "employment history", "professional experience"],
}
_ALL_HEADER_KEYWORDS = [kw for kws in SECTION_HEADERS.values() for kw in kws]
# Headings that end a section without being one we extract. These have to match
# the whole line, since most are ordinary words inside a sentence.
_OTHER_HEADERS = {
    "skills", "technical skills", "key skills", "core skills", "skills and tools",
    "certifications", "certificates", "licenses", "projects", "personal projects",
    "languages", "interests", "hobbies", "awards", "honors", "publications",
    "references", "summary", "profile", "objective", "contact",
    "volunteer experience", "volunteering", "activities", "extracurricular activities",
}
# A keyword followed by one of these is a sentence ("Experience with CRM
# tools"), not a heading ("Experience (5 years)").
_PROSE_WORDS = {
    "with", "in", "of", "as", "at", "for", "from", "on", "to", "using", "working",
    "managing", "leading", "is", "has", "includes", "required",
}
_MAX_HEADER_LINE_LEN = 40


def get_nlp() -> spacy.language.Language:
    global _NLP
    # Requests run in a thread pool, so two early ones could each load a copy.
    with _LOAD_LOCK:
        if _NLP is None:
            _NLP = spacy.load("en_core_web_sm", exclude=_UNUSED_PIPES)
    return _NLP


def _get_skill_matcher() -> PhraseMatcher:
    global _SKILL_MATCHER
    with _LOAD_LOCK:
        if _SKILL_MATCHER is None:
            nlp = get_nlp()
            matcher = PhraseMatcher(nlp.vocab, attr="LOWER")
            matcher.add("SKILL", [nlp.make_doc(skill) for skill in ALL_SKILLS])
            _SKILL_MATCHER = matcher
    return _SKILL_MATCHER


def extract_skills(text: str) -> list[str]:
    nlp = get_nlp()
    matcher = _get_skill_matcher()
    # A line break is a token of its own, so "project\nmanagement" wouldn't match,
    # and spaCy reads "Java|Python" as one word.
    text = " ".join(re.sub(r"[|•·▪;]", r" \g<0> ", text).split())
    found = set()
    # Once as written, for "CI/CD", and once with slashes apart, for "C#/.NET".
    for version in (text, text.replace("/", " / ")):
        doc = nlp.make_doc(version)
        found |= {doc[start:end].text.lower() for _, start, end in matcher(doc)}
    return sorted(found)


def _is_header_line(line: str, keywords: list[str]) -> bool:
    normalized = line.lower().strip(" :\t-")
    if len(normalized) > _MAX_HEADER_LINE_LEN:
        return False
    for keyword in keywords:
        match = re.match(rf"{keyword}\b\W*(\w*)", normalized)
        if match and match.group(1) not in _PROSE_WORDS:
            return True
    return False


def _ends_section(line: str) -> bool:
    return line.lower().strip(" :\t-") in _OTHER_HEADERS or _is_header_line(line, _ALL_HEADER_KEYWORDS)


def _extract_section(text: str, header_keywords: list[str]) -> list[str]:
    lines = [line.strip() for line in text.splitlines()]

    start_idx = next(
        (i + 1 for i, line in enumerate(lines) if _is_header_line(line, header_keywords)),
        None,
    )
    if start_idx is None:
        return []

    section_lines: list[str] = []
    for line in lines[start_idx:]:
        if _ends_section(line):
            break
        if line:
            section_lines.append(line)
    return section_lines


def extract_education(text: str) -> list[str]:
    return _extract_section(text, SECTION_HEADERS["education"])


def extract_experience(text: str) -> list[str]:
    return _extract_section(text, SECTION_HEADERS["experience"])


def extract_all(text: str) -> dict[str, list[str]]:
    return {
        "skills": extract_skills(text),
        "education": extract_education(text),
        "experience": extract_experience(text),
    }
