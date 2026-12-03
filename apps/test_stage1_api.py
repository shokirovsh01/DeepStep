import json
import tempfile
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from apps.skills.models import NewsArticle, Skill, SkillCategory, StaticPage
from apps.tasks.models import Challenge, EvaluationCriterion

TEST_MEDIA_ROOT = tempfile.mkdtemp()


def make_png(name="avatar.png", color="blue"):
    buf = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
    Image.new("RGB", (8, 8), color=color).save(buf, format="PNG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/png")


@override_settings(MEDIA_ROOT=TEST_MEDIA_ROOT)
class Stage1ApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        r = self.client.post(
            "/api/v1/auth/register/",
            {"username": "stage1", "email": "stage1@example.com", "password": "secret123"},
            format="json",
        )
        self.assertEqual(r.status_code, 201, r.content)
        r = self.client.post(
            "/api/v1/auth/token/",
            {"username": "stage1", "password": "secret123"},
            format="json",
        )
        self.assertEqual(r.status_code, 200, r.content)
        self.token = r.json()["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.token}")

        self.category = SkillCategory.objects.create(name="Cat", slug="cat-s")
        self.skill = Skill.objects.create(
            category=self.category, title="Skill", slug="skill-s"
        )
        self.challenge = Challenge.objects.create(
            title="Ch", slug="ch-s", description="d", difficulty="easy"
        )
        self.challenge.skills.add(self.skill)
        EvaluationCriterion.objects.create(
            challenge=self.challenge, title="crit", max_score=10
        )
        NewsArticle.objects.create(title="N", slug="n-s", content="nc")
        StaticPage.objects.create(page_type="about", title="About", content="ac")
        StaticPage.objects.create(page_type="faq", title="FAQ", content="fc")

    def test_me_get_and_patch(self):
        r = self.client.get("/api/v1/users/me/")
        self.assertEqual(r.status_code, 200)
        r = self.client.patch(
            "/api/v1/users/me/", {"bio": "hi", "theme": "dark"}, format="json"
        )
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["bio"], "hi")

    def test_avatar_upload_and_media_served(self):
        r = self.client.patch(
            "/api/v1/users/me/", {"avatar": make_png()}, format="multipart"
        )
        self.assertEqual(r.status_code, 200, r.content)
        avatar = r.json()["avatar"]
        self.assertTrue(avatar.startswith("/media/avatars/"), avatar)
        from apps.accounts.models import UserProfile

        profile = UserProfile.objects.get(user__username="stage1")
        self.assertTrue(profile.avatar.storage.exists(profile.avatar.name))

    def test_notes_crud(self):
        r = self.client.post(
            "/api/v1/notes/", {"title": "t1", "content": "c1"}, format="json"
        )
        self.assertEqual(r.status_code, 201)
        note_id = r.json()["id"]

        r = self.client.get("/api/v1/notes/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.json()), 1)

        r = self.client.get(f"/api/v1/notes/{note_id}/")
        self.assertEqual(r.status_code, 200)

        r = self.client.patch(
            f"/api/v1/notes/{note_id}/", {"title": "t2"}, format="json"
        )
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["title"], "t2")

        r = self.client.delete(f"/api/v1/notes/{note_id}/")
        self.assertEqual(r.status_code, 204)
        self.assertEqual(self.client.get("/api/v1/notes/").json(), [])

    def test_skills_challenges_news_pages(self):
        r = self.client.get("/api/v1/skills/")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json()[0]["skills"])

        r = self.client.get("/api/v1/challenges/")
        self.assertEqual(r.status_code, 200)
        self.assertIn(self.challenge.slug, {item["slug"] for item in r.json()})

        r = self.client.get("/api/v1/challenges/?difficulty=easy&skill=skill-s")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.json()), 1)

        r = self.client.get("/api/v1/challenges/?difficulty=hard")
        self.assertEqual(r.json(), [])

        r = self.client.get("/api/v1/challenges/ch-s/")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json()["criteria"])

        r = self.client.get("/api/v1/news/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.json()), 1)

        r = self.client.get("/api/v1/pages/about/")
        self.assertEqual(r.status_code, 200)
        r = self.client.get("/api/v1/pages/faq/")
        self.assertEqual(r.status_code, 200)
        r = self.client.get("/api/v1/pages/nope/")
        self.assertEqual(r.status_code, 404)

    def test_branch_versions_review_flow(self):
        r = self.client.post(
            "/api/v1/challenges/ch-s/branches/",
            {"title": "b1", "approach_summary": "a"},
            format="json",
        )
        self.assertEqual(r.status_code, 201, r.content)
        branch_id = r.json()["id"]

        r = self.client.get("/api/v1/challenges/ch-s/branches/")
        self.assertEqual(len(r.json()), 1)

        r = self.client.post(
            f"/api/v1/branches/{branch_id}/versions/",
            {"code_or_answer": "print(1)", "notes": "n", "status": "submitted"},
            format="json",
        )
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["version_number"], 1)

        r = self.client.post(
            f"/api/v1/branches/{branch_id}/versions/",
            {"code_or_answer": "print(2)", "status": "submitted"},
            format="json",
        )
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["version_number"], 2)
        version_id = r.json()["id"]

        from apps.accounts.models import UserProfile
        from apps.checks.models import AIReview
        from apps.submissions.models import SubmissionVersion

        url = f"/api/v1/versions/{version_id}/review/"
        profile = UserProfile.objects.get(user__username="stage1")
        with patch("apps.checks.views.demo_mode", return_value=True):
            r = self.client.post(url, {}, format="json")
        self.assertEqual(r.json(), {"status": "demo", "score": None})
        self.assertFalse(AIReview.objects.filter(submission_id=version_id).exists())

        with patch("apps.checks.views.demo_mode", return_value=False):
            with patch("apps.checks.services.request_mentor", return_value=None):
                r = self.client.post(url, {}, format="json")
            self.assertEqual(r.status_code, 503)
            self.assertEqual(SubmissionVersion.objects.get(pk=version_id).status, "submitted")
            profile.refresh_from_db()
            self.assertEqual(profile.xp, 0)

            feedback = json.dumps({
                "summary": "Good solution",
                "score": 8,
                "criteria": [{
                    "criterion_id": self.challenge.criteria.get().pk,
                    "passed": True,
                    "comment": "Result is correct.",
                }],
            })
            with patch("apps.checks.services.request_mentor", return_value=feedback) as mentor:
                first = self.client.post(url, {}, format="json")
                repeated = self.client.post(url, {}, format="json")
            self.assertEqual(first.status_code, 201, first.content)
            self.assertEqual(repeated.status_code, 200)
            self.assertEqual(first.json()["id"], repeated.json()["id"])
            mentor.assert_called_once()

        profile.refresh_from_db()
        self.assertEqual(profile.xp, 4)
        self.assertEqual(self.client.get(url).json()["id"], first.json()["id"])

    def test_auth_required(self):
        self.client.credentials()
        r = self.client.get("/api/v1/users/me/")
        self.assertEqual(r.status_code, 401)

    def test_health_and_schema(self):
        r = self.client.get("/api/v1/health/")
        self.assertEqual(r.status_code, 200)
        r = self.client.get("/api/schema/")
        self.assertEqual(r.status_code, 200)
