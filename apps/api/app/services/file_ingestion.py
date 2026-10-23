from dataclasses import dataclass
from io import BytesIO
from pathlib import Path

from docx import Document
from fastapi import HTTPException, UploadFile, status
from pypdf import PdfReader

from app.core.config import settings


@dataclass
class ExtractedInput:
    text: str
    filename: str


async def extract_text_from_upload(file: UploadFile) -> ExtractedInput:
    filename = file.filename or "upload"
    extension = Path(filename).suffix.lower()
    content = await file.read()

    # Enforce file size and extension allow-list
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"File exceeds {settings.max_upload_mb} MB limit.",
        )
    allowed = {ext.lower() for ext in settings.allowed_upload_extensions}
    if not extension or extension not in allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{extension or 'unknown'}'. Allowed: {sorted(allowed)}",
        )
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if extension in {".txt", ".md"}:
        try:
            return ExtractedInput(text=content.decode("utf-8-sig"), filename=filename)
        except UnicodeDecodeError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Text uploads must be UTF-8 encoded.",
            ) from exc

    if extension == ".pdf":
        if not content.startswith(b"%PDF-"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File does not look like a PDF document.",
            )
        try:
            reader = PdfReader(BytesIO(content))
            text = "\n".join((page.extract_text() or "") for page in reader.pages)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Could not read the uploaded PDF.",
            ) from exc
        return ExtractedInput(text=text.strip(), filename=filename)

    if extension == ".docx":
        if not content.startswith(b"PK\x03\x04"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File does not look like a DOCX document.",
            )
        try:
            document = Document(BytesIO(content))
            text = "\n".join(paragraph.text for paragraph in document.paragraphs)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Could not read the uploaded DOCX document.",
            ) from exc
        return ExtractedInput(text=text.strip(), filename=filename)

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Unsupported file type. Upload PDF, DOCX, TXT, or Markdown.",
    )
