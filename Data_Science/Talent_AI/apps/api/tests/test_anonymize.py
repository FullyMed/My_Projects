"""Regression tests for the anonymizer, added after a live AI-insights test
showed real candidate names reaching OpenAI. Covers the two concrete failure
modes seen in production: a name split across two PDF-extraction lines, and
a name given in two scripts on one line -- plus the pre-existing email/phone
redaction and a false-positive guard for legitimate section headers.
"""

from __future__ import annotations

import pytest

from talent_ai_core.extraction.anonymize import anonymize_text


def test_email_and_phone_still_redacted():
    text = "Contact me at jane.doe@example.com or 415-555-0134."
    result = anonymize_text(text)
    assert "jane.doe@example.com" not in result
    assert "415-555-0134" not in result
    assert "[EMAIL]" in result and "[PHONE]" in result


def test_messaging_handle_redacted():
    result = anonymize_text("Reach me on LINE: @zhongm1ng for questions.")
    assert "zhongm1ng" not in result
    assert "[HANDLE]" in result


def test_handle_regex_does_not_match_inside_ordinary_words():
    # Regression: an early version matched "line" inside "offline" (missing
    # word boundaries), mangling unrelated resume text.
    result = anonymize_text("Designed API-ready architecture with offline fallback.")
    assert "offline fallback" in result
    assert "[HANDLE]" not in result


def test_name_split_across_two_lines_is_redacted():
    # Real failure case: a PDF text extraction put the candidate's first and
    # last name on separate lines with no space, which spaCy's NER missed.
    text = "Maximilliano\nFelixGunawan\nComputer Science student\nTaipei, Taiwan"
    result = anonymize_text(text)
    assert "Maximilliano" not in result
    assert "FelixGunawan" not in result
    assert result.count("[NAME]") >= 2
    assert "Computer Science student" in result  # body text untouched


def test_bilingual_header_name_is_redacted():
    # Real failure case: Chinese + romanized name on the same header line --
    # en_core_web_sm has no Chinese NER at all, and the Latin half is split
    # from normal sentence context, so spaCy alone catches neither.
    text = "傅忠明 Maximilliano Felix Gunawan \n學生 \n台中，台灣"
    result = anonymize_text(text)
    assert "傅忠明" not in result
    assert "Maximilliano" not in result
    assert "[NAME]" in result
    assert "台中，台灣" in result  # unrelated CJK content elsewhere is untouched


def test_legitimate_section_header_is_not_redacted():
    text = "Objective\nSeeking a backend engineering role.\njohn@x.com"
    result = anonymize_text(text)
    assert "Objective" in result


def test_header_window_does_not_touch_body_text():
    # Only the first couple of lines are eligible for the header heuristic --
    # a short capitalized line further down (e.g. a job title) is left alone.
    text = "Alex Rivera\nSummary line here.\nSenior Backend Engineer\nBuilt APIs."
    result = anonymize_text(text)
    assert "Senior Backend Engineer" in result


def _body(line: str) -> str:
    """Anonymize `line` below a header, so only the body rules apply to it."""
    return anonymize_text(f"Objective\nSeeking work.\n{line}").split("\n", 2)[2]


@pytest.mark.parametrize(
    "number",
    [
        "0912-345-678",  # Taiwan mobile
        "0912 345 678",
        "+886 912 345 678",
        "+886-912-345-678",
        "(04) 2339-1234",  # Taiwan landline
        "02-2012-3456",
        "+62 812-3456-7890",  # Indonesia
        "0812 3456 7890",
        "+44 20 7946 0958",  # UK
        "415-555-0134",  # US
        "(415) 555-0134",
    ],
)
def test_phone_numbers_outside_the_us_format_are_redacted(number):
    result = _body(f"Call {number} please")
    assert "[PHONE]" in result
    assert not any(ch.isdigit() for ch in result)


@pytest.mark.parametrize(
    "line",
    [
        "2019-2021 Acme",
        "2018.05 - 2021.06 Acme",
        "01.05.2019 - 30.06.2021 Acme",
        "05-2019 - 06-2021 Acme",
        "Grew revenue to 1,200,000",
    ],
)
def test_dates_and_amounts_are_not_phone_numbers(line):
    assert "[PHONE]" not in _body(line)


@pytest.mark.parametrize(
    "line",
    [
        "Production line supervisor",
        "PRODUCTION LINE SUPERVISOR",
        "Worked as a line cook",
        "Built command line tools",
        "Ran assembly line 3",
        "Managed the production line: staffing and safety",
        "Skype for Business admin",
        "WhatsApp Business integration",
    ],
)
def test_ordinary_uses_of_an_app_name_are_kept(line):
    # "line" plus the next word used to be replaced everywhere, which deleted
    # real job titles from the text candidates are ranked on.
    assert "[HANDLE]" not in _body(line)


@pytest.mark.parametrize(
    "line",
    [
        "LINE ID: secretjane",
        "Line: secretjane",
        "Line ID secretjane",
        "Find me on LINE secretjane88",
        "Telegram @secretjane",
        "WeChat: secretjane",
        "wechat secretjane",
        "Skype secretjane | Taipei",
    ],
)
def test_messaging_handles_are_redacted_in_every_common_layout(line):
    result = _body(line)
    assert "secretjane" not in result
    assert "[HANDLE]" in result


@pytest.mark.parametrize(
    "skill",
    ["Java", "Docker", "Kotlin", "Scala", "Django", "Jira", "Kafka", "Redis", "Pandas", "Keras", "Grafana",
     "Prometheus", "Salesforce", "Matlab", "Terraform", "Git", "Linux", "Photoshop"],
)
def test_tools_are_not_mistaken_for_people(skill):
    # Each of these came back as [NAME] in at least one of these sentences, so
    # neither the ranking nor the AI review ever saw the skill.
    for line in (f"Skills: {skill}", f"Worked with {skill} daily.", f"{skill}, Python, SQL", f"Used {skill} and Excel"):
        text = anonymize_text(f"Jane Doe\njane@example.com\n\n{line}\n")
        assert skill in text, text
        assert "Jane" not in text and "Doe" not in text


def test_a_job_title_under_the_name_stays():
    text = anonymize_text("Maria Garcia\nSenior Software Engineer\nmaria@example.com\n")
    assert "Senior Software Engineer" in text
    assert "Maria" not in text and "Garcia" not in text


@pytest.mark.parametrize("name", ["Ruby Jenkins", "Julia Flask", "Cassandra Swift"])
def test_people_named_like_a_tool_are_still_removed(name):
    text = anonymize_text(f"{name}\n{name.split()[0].lower()}@example.com\n\nPython developer\n")
    assert name not in text


@pytest.mark.parametrize("name", ["Deep Bi", "Spring Power", "Kelly To", "Brand Head"])
def test_name_made_of_skill_words_is_still_a_name(name):
    text = anonymize_text(f"{name}\nsomeone@example.com\n\nPython developer\n")
    assert name not in text and "Python developer" in text


def test_skill_phrases_with_such_words_stay():
    for line in ("Power BI", "Deep Learning", "Power BI Developer"):
        assert line in anonymize_text(f"Jane Doe\n{line}\njane@example.com\n")
