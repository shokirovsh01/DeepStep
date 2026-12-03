from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.checks.models import StudyWork
from apps.skills.models import SkillCategory
from apps.tasks.models import Challenge, QuizAttempt


class LearningToolsTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username="learner")
        self.other = get_user_model().objects.create_user(username="other")
        self.client.force_authenticate(self.user)

    def test_bookmarks_support_labels_and_enforce_ownership(self):
        url = "/api/v1/bookmarks/"
        task = Challenge.objects.create(title="Saved exercise", slug="saved-exercise")
        review = StudyWork.objects.create(user=self.other, subject="physics", feedback={"verdict": "correct"})
        self.assertEqual(self.client.post(url, {"kind": "review", "target": str(review.id)}).status_code, 404)
        data = {"kind": "challenge", "target": task.slug}
        saved = self.client.post(url, data).json()
        self.assertEqual(saved["label"], task.title)
        self.assertEqual(self.client.post(url, data).json()["id"], saved["id"])
        detail = f"{url}{saved['id']}/"
        self.assertEqual(self.client.patch(detail, {"label": "Read again"}).json()["label"], "Read again")
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(url).json(), [])
        self.assertEqual(self.client.delete(detail).status_code, 404)
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.delete(detail).status_code, 204)
        self.assertEqual(self.client.get(url).json(), [])

    def test_goal_tracks_activity_after_start_and_only_selected_subject(self):
        url = "/api/v1/learning-goal/"
        physics = SkillCategory.objects.get(slug="physics")
        algebra = SkillCategory.objects.get(slug="algebra")
        old = QuizAttempt.objects.create(user=self.user, category=physics, round_key="old", feedback=[])
        QuizAttempt.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=1))
        start = timezone.now() - timedelta(hours=1)
        with patch("django.utils.timezone.now", return_value=start):
            created = self.client.put(url, {"target": 4, "slug": physics.slug})
        self.assertEqual(created.status_code, 200, created.content)
        self.assertEqual(created.json()["progress"], 0)
        QuizAttempt.objects.create(user=self.user, category=physics, round_key="new", feedback=[])
        QuizAttempt.objects.create(user=self.user, category=algebra, round_key="unrelated", feedback=[])
        StudyWork.objects.create(user=self.user, subject="physics", feedback={"verdict": "correct"})
        StudyWork.objects.create(user=self.other, subject="physics", feedback={"verdict": "correct"})
        self.assertEqual(self.client.get(url).json()["progress"], 2)
        self.assertEqual(self.client.put(url, {"target": 5, "slug": physics.slug}).json()["progress"], 2)
        reset_at = QuizAttempt.objects.get(round_key="unrelated").created_at
        with patch("apps.accounts.learning_tools.timezone.now", return_value=reset_at):
            self.assertEqual(self.client.put(url, {"target": 5, "slug": algebra.slug}).json()["progress"], 0)
