"""PDF text extraction with an OCR fallback for scanned/image-based resumes.

Vendored from the original Talent_AI project
(src/talent_ai/parsing/resume_parser.py). Changed for the SaaS: a PDF that
can't be opened raises a ValueError the user can read, OCR stops after
MAX_OCR_PAGES, and characters Postgres can't store are dropped.
"""

from __future__ import annotations

import logging
import threading
from pathlib import Path

import pymupdf

logger = logging.getLogger(__name__)

MIN_TEXT_CHARS = 50
"""Below this many extracted characters, treat the PDF as likely scanned and try OCR."""

MAX_OCR_PAGES = 10
"""OCR renders every page to an image, so a long scan could use up the server's memory."""


# PyMuPDF's docs say it doesn't support threads, and requests run in several.
_PYMUPDF_LOCK = threading.Lock()


def extract_text(pdf_path: Path) -> str:
    """Extract text from a resume PDF, falling back to OCR if native extraction
    fails. Raises ValueError, with a sentence for the user, if the PDF can't be
    opened at all."""
    text = _storable(_extract_native_text(pdf_path))
    if len(text.strip()) >= MIN_TEXT_CHARS:
        return text

    ocr_text = _storable(_extract_via_ocr(pdf_path))
    return ocr_text if len(ocr_text.strip()) > len(text.strip()) else text


def _storable(text: str) -> str:
    """Drop NUL and lone surrogates: some PDFs extract with them, and Postgres
    text columns refuse both."""
    return text.replace("\x00", "").encode("utf-8", "ignore").decode("utf-8")


def _extract_native_text(pdf_path: Path) -> str:
    try:
        with _PYMUPDF_LOCK, pymupdf.open(pdf_path) as doc:
            if doc.needs_pass:
                raise ValueError(
                    "That PDF is password-protected. Remove the password and upload it again."
                )
            return "\n".join(page.get_text() for page in doc)
    except RuntimeError as exc:  # PyMuPDF's own errors (FileDataError and so on)
        logger.warning("Could not open a PDF: %s", exc)
        raise ValueError(
            "We couldn't open that PDF. It may be damaged, so try saving it again."
        ) from exc


def _extract_via_ocr(pdf_path: Path) -> str:
    try:
        import pytesseract
        from pdf2image import convert_from_path
    except ImportError:
        logger.warning("OCR dependencies not installed; skipping OCR for %s", pdf_path)
        return ""

    try:
        images = convert_from_path(str(pdf_path), last_page=MAX_OCR_PAGES)
        return "\n".join(pytesseract.image_to_string(image) for image in images)
    except Exception as exc:  # Tesseract binary or poppler missing, corrupt PDF, etc.
        logger.warning("OCR failed for %s (%s). Is Tesseract/poppler installed?", pdf_path, exc)
        return ""
