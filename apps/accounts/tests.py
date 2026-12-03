import tempfile
import uuid

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from PIL import Image
from rest_framework.test import APIClient

from .models import User, UserProfile

TEST_MEDIA_ROOT = tempfile.mkdtemp()


def make_image_file(name="avatar.png"):
    buf = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
    Image.new("RGB", (8, 8), color="red").save(buf, format="PNG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/png")


@override_settings(MEDIA_ROOT=TEST_MEDIA_ROOT)
class MeAvatarUploadTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username="tester", email="tester@example.com", password="secret123"
        )
        self.profile, _ = UserProfile.objects.get_or_create(user=self.user)
        self.client.force_authenticate(user=self.user)
        self.url = reverse("me")

    def test_patch_avatar_multipart(self):
        response = self.client.patch(
            self.url,
            {"avatar": make_image_file(), "bio": "hello"},
            format="multipart",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.bio, "hello")
        self.assertTrue(self.profile.avatar)
        self.assertIn("avatar.png", self.profile.avatar.name)
        self.assertEqual(response.data["bio"], "hello")
        self.assertTrue(response.data["avatar"].startswith("/media/avatars/"))

    def test_patch_without_avatar_json(self):
        response = self.client.patch(self.url, {"theme": "dark"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.theme, "dark")
        self.assertFalse(self.profile.avatar)

    def test_patch_avatar_only(self):
        response = self.client.patch(
            self.url, {"avatar": make_image_file(f"new-{uuid.uuid4().hex}.png")},
            format="multipart",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.profile.refresh_from_db()
        self.assertTrue(self.profile.avatar)
        self.assertEqual(self.profile.bio, "")
