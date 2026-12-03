from io import BytesIO
from unittest.mock import patch
from uuid import uuid4
from zipfile import ZipFile

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject
from rest_framework.test import APITestCase

from .chat_files import read_chat_attachment
from .test_study_api import page_photo


@override_settings(CACHES={"default": {
    "BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "assistant-chat-tests",
}})
class AssistantTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create(username="assistant-student")
        self.client.force_authenticate(self.user)
        self.root = "/api/v1/assistant/"

    @patch("apps.checks.chat.demo_mode", return_value=False)
    @patch("apps.checks.chat.request_mentor", return_value="The answer.")
    def test_chat_keeps_file_and_conversation_context_private(self, mentor, _demo):
        response = self.client.post(self.root)
        chat_id = response.json()["id"]
        self.assertEqual(self.client.post(self.root).json()["id"], chat_id)
        detail = f"{self.root}{chat_id}/"
        messages = detail + "messages/"
        payload = {"turn_count": 0, "request_id": str(uuid4()), "question": "Discuss the file"}
        first = self.client.post(messages, {
            **payload, "attachment": SimpleUploadedFile("notes.txt", b"Gravity is important.", content_type="text/plain"),
        }, format="multipart")
        self.assertEqual(first.status_code, 200, first.content)
        self.assertEqual(first.json()["attachment_name"], "notes.txt")
        self.assertIn("Gravity is important.", mentor.call_args.args[1])
        self.assertEqual(self.client.post(messages, payload, format="json").json(), first.json())
        self.assertEqual(mentor.call_count, 1)

        second = self.client.post(messages, {
            "request_id": str(uuid4()), "turn_count": 1, "question": "And this image?",
            "attachment": page_photo(),
        }, format="multipart")
        self.assertEqual(second.status_code, 200, second.content)
        self.assertIn("Gravity is important.", mentor.call_args.kwargs["history"][0][0])
        self.assertEqual(mentor.call_args.kwargs["history"][0][1], "The answer.")
        self.assertTrue(mentor.call_args.kwargs["images"][0][1].startswith(b"\xff\xd8"))

        invalid = self.client.post(messages, {
            "request_id": str(uuid4()), "turn_count": 2, "attachment": SimpleUploadedFile("archive.exe", b"unsupported"),
        }, format="multipart")
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(mentor.call_count, 2)

        saved = self.client.get(detail).json()
        self.assertEqual(saved["turn_count"], 2)
        self.assertEqual(saved["turns"][0], first.json())
        self.assertNotIn("attachment_text", saved["turns"][0])
        outsider = get_user_model().objects.create(username="another-assistant-student")
        self.client.force_authenticate(outsider)
        self.assertEqual(self.client.get(detail).status_code, 404)
        self.assertEqual(self.client.post(messages, payload, format="json").status_code, 404)
        self.assertEqual(self.client.get(self.root).json(), [])

    def test_document_attachments_extract_pdf_and_docx_text(self):
        document = BytesIO()
        with ZipFile(document, "w") as archive:
            archive.writestr("word/document.xml", (
                '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
                '<w:body><w:p><w:r><w:t>Study notes</w:t></w:r></w:p></w:body></w:document>'
            ))
        self.assertEqual(read_chat_attachment(SimpleUploadedFile("notes.docx", document.getvalue()))["attachment_text"], "Study notes")

        pdf = PdfWriter()
        page = pdf.add_blank_page(width=200, height=200)
        font = DictionaryObject({
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
        })
        page[NameObject("/Resources")] = DictionaryObject({
            NameObject("/Font"): DictionaryObject({NameObject("/F1"): font}),
        })
        content = DecodedStreamObject()
        content.set_data(b"BT /F1 12 Tf 20 100 Td (Study notes) Tj ET")
        page.replace_contents(content)
        buffer = BytesIO()
        pdf.write(buffer)
        self.assertIn("Study notes", read_chat_attachment(SimpleUploadedFile("notes.pdf", buffer.getvalue()))["attachment_text"])
