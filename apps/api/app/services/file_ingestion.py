from dataclasses import dataclass
from io import BytesIO
from pathlib import Path

from docx import Document
from fastapi import HTTPException, UploadFile, status
from pypdf import PdfReader


@dataclass
class ExtractedInput:
    text: str
    filename: str


async def extract_text_from_upload(file: UploadFile) -> ExtractedInput:
    filename = file.filename or "upload"
    extension = Path(filename).suffix.lower()
    content = await file.read()

    if extension in {".txt", ".md"}:
        return ExtractedInput(text=content.decode("utf-8"), filename=filename)

    if extension == ".pdf":
        reader = PdfReader(BytesIO(content))
        text = "\n".join((page.extract_text() or "") for page in reader.pages)
        return ExtractedInput(text=text.strip(), filename=filename)

    if extension == ".docx":
        document = Document(BytesIO(content))
        text = "\n".join(paragraph.text for paragraph in document.paragraphs)
        return ExtractedInput(text=text.strip(), filename=filename)

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Unsupported file type. Upload PDF, DOCX, TXT, or Markdown.",
    )
