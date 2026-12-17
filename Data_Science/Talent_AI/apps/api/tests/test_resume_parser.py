"""Reading real PDF bytes: a file PyMuPDF can't open has to come back as a
ValueError with a sentence for the user. The router turns ValueError into a
422; anything else used to escape as a 500 and fail a whole bulk upload.
"""

from __future__ import annotations

import pymupdf
import pytest

from talent_ai_core.parsing import resume_parser
from talent_ai_core.parsing.resume_parser import extract_text

TEXT = "Jane Doe\nPython developer with ten years of experience in data work at Acme"


def _pdf(**save_options) -> bytes:
    doc = pymupdf.open()
    doc.new_page().insert_text((50, 50), TEXT)
    return doc.tobytes(**save_options)


def test_reads_a_normal_pdf(tmp_path):
    path = tmp_path / "ok.pdf"
    path.write_bytes(_pdf())
    assert "Python developer" in extract_text(path)


def test_damaged_pdf_says_it_could_not_be_opened(tmp_path):
    path = tmp_path / "bad.pdf"
    path.write_bytes(b"%PDF-1.4 garbage")
    with pytest.raises(ValueError, match="couldn't open that PDF"):
        extract_text(path)


def test_password_protected_pdf_says_so(tmp_path):
    path = tmp_path / "locked.pdf"
    path.write_bytes(_pdf(encryption=pymupdf.PDF_ENCRYPT_AES_256, user_pw="x", owner_pw="y"))
    with pytest.raises(ValueError, match="password-protected"):
        extract_text(path)


def test_characters_postgres_refuses_are_removed(tmp_path, monkeypatch):
    # Some PDFs extract with NUL characters in them, and Postgres can't store
    # those in a text column (22P05), so the upload used to fail at the end.
    path = tmp_path / "nul.pdf"
    path.write_bytes(_pdf())
    monkeypatch.setattr(
        resume_parser, "_extract_native_text", lambda _: "Jane\x00 Doe \ud800" + "x" * 60
    )
    text = extract_text(path)
    assert "\x00" not in text
    text.encode("utf-8")  # no lone surrogates left
    assert text.startswith("Jane Doe")
