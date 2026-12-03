from datetime import datetime, time, timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.checks.models import StudyWork

from .daily import STUDY_ZONE, today
from .models import PracticeSet, QuizAttempt, QuizQuestion, RecallCard, RecallReview


class StudyJournalTests(APITestCase):
    def setUp(self):
        self.client.default_format = "json"
        self.owner = get_user_model().objects.create_user(username="journal-owner")
        self.other = get_user_model().objects.create_user(username="journal-other")
        self.client.force_authenticate(self.owner)
        self.base = "/api/v1/practice/"

    def test_history_uses_local_days_and_counts_only_applied_reviews(self):
        day = today()
        yesterday = day - timedelta(days=1)
        late = timezone.make_aware(datetime.combine(yesterday, time(23, 50)), STUDY_ZONE)
        work = StudyWork.objects.create(user=self.owner, subject="physics", task="Check my answer", feedback={"verdict": "correct"})
        StudyWork.objects.filter(pk=work.pk).update(created_at=late)
        StudyWork.objects.create(user=self.other, subject="algebra", task="Private", feedback={"verdict": "correct"})
        card = RecallCard.objects.create(user=self.owner, topic="Physics", prompt="Power?", answer="P=UI", due_on=day)
        path = self.base + f"review-cards/{card.pk}/"
        for _ in range(2):
            self.assertEqual(self.client.patch(path, {"remembered": True}).status_code, 204)
        self.assertEqual(RecallReview.objects.filter(card_id=card.pk).count(), 1)
        self.client.delete(path)
        data = self.client.get(self.base + "journal/").json()
        self.assertEqual(len(data["days"]), 35)
        self.assertEqual(data["days"][-2]["works"], 1)
        self.assertEqual(data["days"][-1]["works"], 0)
        self.assertEqual(data["days"][-1]["cards"], 1)
        self.assertEqual(data["streak"], 2)
        self.assertEqual(data["due"], 0)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.base + "journal/").status_code, 401)

    def test_sprint_revisits_wrong_answers_stays_private_and_can_resume(self):
        question = QuizQuestion.objects.filter(is_published=True, category__slug="physics").first()
        QuizAttempt.objects.create(user=self.owner, category=question.category, round_key="new-mistake",
                                   feedback=[{"question_id": question.pk, "is_correct": False}])
        QuizAttempt.objects.create(user=self.owner, category=question.category,
                                   round_key=f"daily:{today()}", feedback=[])
        self.assertEqual(self.client.get(self.base + "today/").json()["action"], "mistakes")
        url = self.base + "sprint/"
        result = self.client.post(url)
        self.assertEqual(result.status_code, 201, result.content)
        pk = result.json()["id"]
        self.assertEqual(self.client.post(url).json()["id"], pk)
        practice = PracticeSet.objects.get(pk=pk)
        self.assertEqual(len(practice.questions), 5)
        self.assertIn(question.pk, {item["bank_id"] for item in practice.questions})
        self.assertGreaterEqual(len({item["subject"] for item in practice.questions}), 3)
        path = self.base + f"{pk}/"
        public = self.client.get(path).json()
        self.assertNotIn("correct_index", public["questions"][0])
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(path).status_code, 404)
        self.assertFalse(self.client.get(self.base + "journal/").json()["sprints"])
        self.client.force_authenticate(self.owner)
        answers = [item["correct_index"] for item in practice.questions]
        draft = [answers[0], None, None, None, None]
        self.assertEqual(self.client.patch(path, {"answers": draft, "revision": 1}).status_code, 204)
        self.assertEqual(self.client.get(path).json()["draft"], draft)
        self.assertEqual(self.client.post(path, {"answers": answers, "revision": 2}).json()["result"]["score"], 5)
        self.assertEqual(self.client.get(self.base + "journal/").json()["days"][-1]["practices"], 1)
        self.assertTrue(self.client.get(self.base + "journal/").json()["sprints"][0]["finished"])
        self.assertEqual(self.client.get(self.base + "today/").json()["action"], "lesson")
        self.assertNotEqual(self.client.post(url).json()["id"], pk)
