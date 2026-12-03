from io import BytesIO
from pathlib import PurePath
from xml.etree import ElementTree
from zipfile import BadZipFile, ZipFile

from pypdf import PdfReader
from pypdf.errors import PyPdfError
from rest_framework import serializers

from .images import PhotoField


FILE_LIMIT = 5 * 1024 * 1024
TEXT_LIMIT = 18000
TEXT_TYPES = {".txt", ".md", ".csv", ".json", ".py", ".js", ".ts", ".html", ".css", ".xml", ".log"}
IMAGE_TYPES = {".jpg", ".jpeg", ".png", ".webp"}


def docx_text(content):
    with ZipFile(BytesIO(content)) as document:
        part = document.getinfo("word/document.xml")
        if part.file_size > 1000000:
            raise ValueError("Document is too large.")
        root = ElementTree.fromstring(document.read(part))
    namespace = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    return "\n".join(
        "".join(item.text or "" for item in paragraph.findall(".//w:t", namespace))
        for paragraph in root.findall(".//w:p", namespace)
    )


def pdf_text(content):
    reader = PdfReader(BytesIO(content))
    if reader.is_encrypted:
        raise ValueError("Encrypted PDF.")
    pages = []
    for index, page in enumerate(reader.pages):
        if index >= 12:
            break
        contents = page.get_contents()
        if contents and len(contents.get_data()) > 1000000:
            raise ValueError("PDF page is too large.")
        pages.append(page.extract_text() or "")
        if sum(map(len, pages)) >= TEXT_LIMIT:
            break
    return "\n".join(pages)


def read_chat_attachment(upload):
    if not upload:
        return {}
    if upload.size > FILE_LIMIT:
        raise serializers.ValidationError({"attachment": "Choose a file under 5 MB."})
    suffix = PurePath(upload.name).suffix.lower()
    if suffix in IMAGE_TYPES:
        try:
            image = PhotoField().to_internal_value(upload)
        except serializers.ValidationError as error:
            raise serializers.ValidationError({"attachment": error.detail}) from error
        return {"attachment_name": upload.name, "attachment_image": image}

    if suffix not in TEXT_TYPES | {".docx", ".pdf"}:
        raise serializers.ValidationError({"attachment": "This file type is unsupported."})
    try:
        content = upload.read()
        if suffix == ".docx":
            text = docx_text(content)
        elif suffix == ".pdf":
            text = pdf_text(content)
        else:
            text = content.decode("utf-8-sig")
        text = text.strip()
        if not text or "\x00" in text:
            raise ValueError("The file has no readable text.")
    except (ValueError, OSError, KeyError, RuntimeError, BadZipFile, ElementTree.ParseError, PyPdfError) as error:
        raise serializers.ValidationError({"attachment": "The file contains no readable text or could not be opened."}) from error
    if len(text) > TEXT_LIMIT:
        text = text[:TEXT_LIMIT] + "\n[Excerpt truncated]"
    if suffix == ".pdf":
        text = "[Text extracted from the first 12 PDF pages at most]\n" + text
    return {"attachment_name": upload.name, "attachment_text": text}
