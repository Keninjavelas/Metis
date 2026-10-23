import asyncio
from io import BytesIO

import pytest
from fastapi import HTTPException, UploadFile

from app.core.config import settings
from app.services.file_ingestion import extract_text_from_upload


def _upload(filename: str, content: bytes) -> UploadFile:
    return UploadFile(file=BytesIO(content), filename=filename)


def test_valid_text_upload_is_extracted():
    result = asyncio.run(extract_text_from_upload(_upload("brief.md", b"# Requirements\nBuild it.")))
    assert result.text == "# Requirements\nBuild it."
    assert result.filename == "brief.md"


def test_disallowed_extension_is_rejected():
    with pytest.raises(HTTPException) as exc:
        asyncio.run(extract_text_from_upload(_upload("payload.exe", b"MZ")))
    assert exc.value.status_code == 400
    assert "Unsupported file type" in exc.value.detail


def test_missing_extension_is_rejected():
    with pytest.raises(HTTPException) as exc:
        asyncio.run(extract_text_from_upload(_upload("README", b"text")))
    assert exc.value.status_code == 400


def test_empty_upload_is_rejected():
    with pytest.raises(HTTPException) as exc:
        asyncio.run(extract_text_from_upload(_upload("brief.txt", b"")))
    assert exc.value.status_code == 400
    assert "empty" in exc.value.detail.lower()


def test_invalid_utf8_text_is_rejected():
    with pytest.raises(HTTPException) as exc:
        asyncio.run(extract_text_from_upload(_upload("brief.txt", b"\xff\xfe\x00bad")))
    assert exc.value.status_code == 400
    assert "UTF-8" in exc.value.detail


def test_mislabelled_pdf_is_rejected():
    with pytest.raises(HTTPException) as exc:
        asyncio.run(extract_text_from_upload(_upload("brief.pdf", b"not a real pdf")))
    assert exc.value.status_code == 400
    assert "PDF" in exc.value.detail


def test_mislabelled_docx_is_rejected():
    with pytest.raises(HTTPException) as exc:
        asyncio.run(extract_text_from_upload(_upload("brief.docx", b"not a zip")))
    assert exc.value.status_code == 400
    assert "DOCX" in exc.value.detail


def test_oversized_upload_is_rejected(monkeypatch):
    monkeypatch.setattr(settings, "max_upload_mb", 0)
    with pytest.raises(HTTPException) as exc:
        asyncio.run(extract_text_from_upload(_upload("brief.txt", b"x")))
    assert exc.value.status_code == 413
