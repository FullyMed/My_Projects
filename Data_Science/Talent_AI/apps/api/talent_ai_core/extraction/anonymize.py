"""Strip PII (names, emails, phone numbers) before text is embedded for matching.

Originally vendored as-is from the original Talent_AI project
(src/talent_ai/extraction/anonymize.py); hardened here after AI insights
(Phase D) started sending `anonymized_text` to OpenAI and a live test showed
real names getting through -- until then this text never left the system, so
the gap was latent.

This is a deliberate fairness measure, not just data hygiene: ranking should be
driven by skills/experience content, not by names or contact details that can
carry demographic signal. It's a best-effort heuristic (regex + spaCy NER +
resume-header positional heuristics), not a guaranteed PII scrubber -- don't
rely on it for real candidate data without review.

Why spaCy's English NER alone isn't enough for the header: it needs sentence
context to recognize a PERSON, and a resume's own name line has none -- it's
often just the name, possibly split across two lines by PDF text extraction,
sometimes given in two scripts at once (e.g. "傅忠明 Maximilliano Felix
Gunawan"), and `en_core_web_sm` has no non-English NER at all. Since almost
every resume opens with the candidate's name, the header heuristic below
plugs that specific, common gap; the full-document spaCy pass still runs
after it and catches PERSON mentions elsewhere (e.g. "References: Jane Doe").
"""

from __future__ import annotations

import re

from .nlp_extractor import get_nlp
from .skills_taxonomy import ALL_SKILLS

EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
PHONE_RE = re.compile(r"(\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}")

# PHONE_RE only knows the 3-3-4 US grouping. This covers the rest: anything
# written with a leading "+", "0" or "(0", in any grouping, such as
# 0912-345-678, +886 912 345 678 or (04) 2339-1234. Other digit runs are left
# alone, because resumes are full of years and amounts.
INTL_PHONE_RE = re.compile(r"(?<![\w.])\(?(?:\+\d|0)[\d \t().\-]{6,}\d(?!\w)")
_MIN_PHONE_DIGITS = 8

# Messaging handles resumes commonly list alongside (or instead of) a phone
# number. spaCy has no entity type for these, but they identify a person just
# as directly as an email would. An app name alone isn't enough: "production
# line supervisor" and "Skype for Business" are ordinary resume text, so
# something has to mark the next word as a handle.
_APP = r"\b(?:LINE|WeChat|WhatsApp|Telegram|Skype|Kakao(?:Talk)?)\b"
_APP_NOT_LINE = r"\b(?:WeChat|WhatsApp|Telegram|Skype|Kakao(?:Talk)?)\b"
_HANDLE = r"[\w.\-]+"
HANDLE_RE = re.compile(
    "|".join(
        [
            rf"{_APP}(?:[ \t]*ID\b)?\s*[:：\-]?\s*@{_HANDLE}",  # Telegram @jane
            rf"{_APP}[ \t]*ID\b\s*[:：\-]?\s*{_HANDLE}",  # LINE ID: jane
            # LINE jane88: letters and digits mixed, so "line 3" is safe.
            rf"{_APP}\s*[:：\-]?\s*(?=[\w.]*[a-z_])(?=[\w.]*\d){_HANDLE}",
            rf"{_APP_NOT_LINE}\s*[:：]\s*{_HANDLE}",  # WeChat: jane
            # "Line: jane", but not "the production line: staffing".
            rf"(?<![a-z] )\bLINE\s*[:：]\s*{_HANDLE}",
            # "WeChat jane" with nothing after it on the line.
            rf"{_APP_NOT_LINE}[ \t]+{_HANDLE}(?=[ \t]*(?:$|[|,;]))",
        ]
    ),
    re.IGNORECASE | re.MULTILINE,
)

# CJK ideographs have no whitespace between characters, so a short standalone
# run of them (e.g. "傅忠明") reads as one "word" once a line is split on
# whitespace -- this is what lets a Chinese name sit inside the same
# name-line check as a Latin one.
_CJK_RUN_RE = re.compile(r"[一-鿿]{2,4}")

# Words that legitimately open a resume without being a name -- checked
# per-word (not as a whole phrase) so "Curriculum Vitae" is excluded the same
# way "Objective" is.
_NON_NAME_HEADER_WORDS = {
    "resume", "cv", "curriculum", "vitae", "profile", "summary", "objective",
    "personal", "information", "about", "bio", "biography", "introduction",
    "portfolio", "contact", "details",
}

# spaCy often takes a tool for a person ("Kotlin", "Docker", "Redis"), and a job
# title under the name looks like a second name line. Both used to be replaced
# with [NAME], so neither the ranking nor the AI review ever saw them. A match
# made only of these words is kept; one with any other word in it is still
# removed whole. Tools that are also common names (Jenkins, Cassandra, Ruby,
# Julia) are left out on purpose: here a lost skill is better than a leaked name.
_TOOL_WORDS = {
    "kotlin", "scala", "golang", "php", "matlab", "sas", "spss", "stata",
    "kafka", "redis", "elasticsearch", "snowflake", "databricks", "looker", "terraform",
    "ansible", "grafana", "prometheus", "splunk", "jira", "confluence", "github",
    "gitlab", "bitbucket", "maven", "gradle", "selenium", "keras", "opencv", "laravel",
    "svelte", "redux", "webpack", "tailwind", "bootstrap", "firebase", "supabase",
    "hubspot", "mailchimp", "canva", "solidworks", "xero", "netsuite", "workday",
    "photoshop", "illustrator",
}
_JOB_TITLE_WORDS = {
    "senior", "junior", "lead", "principal", "staff", "chief", "head", "associate",
    "software", "hardware", "backend", "frontend", "fullstack", "full", "stack", "web",
    "mobile", "cloud", "data", "product", "project", "systems", "network", "security",
    "business", "financial", "finance", "marketing", "operations", "human", "resources",
    "registered", "administrative", "customer", "service", "support", "technical",
    "engineer", "developer", "programmer", "architect", "scientist", "analyst",
    "manager", "director", "supervisor", "coordinator", "administrator", "assistant",
    "specialist", "consultant", "representative", "accountant", "auditor", "nurse",
    "teacher", "designer", "technician", "recruiter", "generalist", "executive",
    "officer", "intern", "student",
}
# Words from skills or titles that are also people's names, such as Bi, To and
# Deep. They only count inside a whole skill ("power bi", "deep learning").
_ALSO_A_NAME = {"bi", "to", "deep", "power", "brand", "spring", "head", "vision", "care", "case"}
_NOT_A_NAME = (
    _TOOL_WORDS
    | _JOB_TITLE_WORDS
    | {word for skill in ALL_SKILLS for word in re.findall(r"[a-z]{2,}", skill)}
) - _ALSO_A_NAME
_SKILL_PHRASE = re.compile(
    r"\b(?:" + "|".join(sorted((re.escape(s) for s in ALL_SKILLS if " " in s), key=len, reverse=True)) + r")\b"
)

# How many of the document's leading non-empty lines count as "the header"
# for the name-line heuristic. Kept small and deliberately conservative: a
# false positive here only costs a section-header word (still redacted, but
# harmless to matching quality), while scanning the whole document would risk
# nuking real resume content that happens to be short and capitalized.
_HEADER_LINE_WINDOW = 2


def _redact_intl_phone(match: re.Match[str]) -> str:
    groups = re.findall(r"\d+", match.group())
    is_date = all(len(g) <= 2 or re.fullmatch(r"(?:19|20)\d\d", g) for g in groups)
    if is_date or sum(map(len, groups)) < _MIN_PHONE_DIGITS:
        return match.group()
    return "[PHONE]"


def _is_tool_or_job_title(text: str) -> bool:
    text = " ".join(text.lower().split())
    if not re.search(r"[^\W\d_]", text):
        return False
    words = re.findall(r"[^\W\d_]+", _SKILL_PHRASE.sub(" ", text))
    return all(word in _NOT_A_NAME for word in words)


def _looks_like_name_line(line: str) -> bool:
    """A short line made only of capitalized Latin words and/or short CJK
    runs, with nothing (digits, '@', '/') suggesting a sentence, date, or
    contact detail -- i.e. what a name line in a resume header looks like."""
    stripped = line.strip()
    if not stripped or len(stripped) > 60:
        return False
    if any(ch.isdigit() for ch in stripped) or "@" in stripped or "/" in stripped:
        return False

    words = stripped.split()
    if not words or len(words) > 5:
        return False
    if {w.lower().strip(":,.") for w in words} & _NON_NAME_HEADER_WORDS:
        return False
    if _is_tool_or_job_title(stripped):
        return False

    return all(_CJK_RUN_RE.fullmatch(w) or (w[:1].isalpha() and w[:1].isupper()) for w in words)


def _redact_header_name(text: str) -> str:
    lines = text.split("\n")
    examined = 0
    for i, line in enumerate(lines):
        if not line.strip():
            continue
        if _looks_like_name_line(line):
            lines[i] = "[NAME]"
        examined += 1
        if examined >= _HEADER_LINE_WINDOW:
            break
    return "\n".join(lines)


def anonymize_text(text: str) -> str:
    text = EMAIL_RE.sub("[EMAIL]", text)
    text = INTL_PHONE_RE.sub(_redact_intl_phone, text)
    text = PHONE_RE.sub("[PHONE]", text)
    text = HANDLE_RE.sub("[HANDLE]", text)
    text = _redact_header_name(text)

    nlp = get_nlp()
    doc = nlp(text)
    person_spans = sorted(
        (ent.start_char, ent.end_char)
        for ent in doc.ents
        if ent.label_ == "PERSON" and not _is_tool_or_job_title(ent.text)
    )

    redacted = text
    for start, end in reversed(person_spans):
        redacted = redacted[:start] + "[NAME]" + redacted[end:]
    return redacted
