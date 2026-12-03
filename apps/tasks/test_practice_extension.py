import json
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from .daily import today
from .models import PracticeAttempt, QuizAttempt, QuizQuestion


def question(index=0):
    return {
        "prompt": f"Question {index}", "options": ["First", "Second", "Third", "Fourth"],
        "correct_index": 1, "explanation": "The second answer is correct.",
    }


class PracticeExtensionTests(APITestCase):
    def setUp(self):
        self.client.default_format = "json"
        users = get_user_model().objects
        self.owner = users.create_user(username="quiz-owner")
        self.friend = users.create_user(username="quiz-friend")
        self.staff = users.create_user(username="quiz-staff", is_staff=True)
        self.client.force_authenticate(self.owner)
        self.url = "/api/v1/practice/"

    @patch("apps.tasks.generated_quiz.request_mentor")
    def test_ai_history_is_private_and_retry_does_not_replace_result(self, mentor):
        mentor.return_value = json.dumps({"questions": [question(index) for index in range(5)]})
        response = self.client.post("/api/v1/challenges/quiz/generate/", {"topic": "AI test history", "save": True})
        self.assertEqual(response.status_code, 200, response.content)
        path = self.url + response.json()["id"] + "/"
        self.assertNotIn("correct_index", self.client.get(path).json()["questions"][0])
        result = self.client.post(path, {"answers": [1, 0, 1, 0, 1]}).json()["result"]
        self.assertEqual(result["score"], 3)
        self.assertEqual(self.client.post(path, {"answers": [1, 1], "retry": True}).json()["result"]["score"], 2)
        self.assertEqual(self.client.get(path).json()["result"]["score"], 3)
        self.assertTrue(self.client.get(self.url, {"kind": "ai"}).json()[0]["finished"])
        self.client.force_authenticate(self.friend)
        self.assertEqual(self.client.get(path).status_code, 404)

    def test_exam_expiry_grades_saved_draft_and_keeps_topic_breakdown(self):
        response = self.client.post(self.url, {"kind": "exam", "group": "school"})
        self.assertEqual(response.status_code, 201, response.content)
        path = self.url + response.json()["id"] + "/"
        loaded = self.client.get(path).json()
        self.assertEqual(len(loaded["questions"]), 18)
        self.assertTrue(loaded["deadline"])
        first = QuizQuestion.objects.get(pk=loaded["questions"][0]["bank_id"])
        answers = [first.correct_index] + [None] * 17
        self.assertEqual(self.client.patch(path, {"answers": answers, "revision": 2}).status_code, 204)
        self.client.patch(path, {"answers": [None] * 18, "revision": 1})
        self.assertEqual(self.client.get(path).json()["draft"], answers)
        PracticeAttempt.objects.filter(practice_id=loaded["id"]).update(deadline=timezone.now() - timedelta(seconds=1))
        result = self.client.post(path, {"answers": [0] * 18, "revision": 3}).json()["result"]
        self.assertEqual(result["answers"], answers)
        self.assertEqual(result["score"], 1)
        self.assertEqual(sum(row["total"] for row in result["topics"]), 18)

    def test_quiz_and_group_results_require_appropriate_membership(self):
        first = QuizQuestion.objects.filter(is_published=True).first()
        response = self.client.post(self.url, {
            "kind": "shared", "title": "Friends", "bank_ids": [first.pk], "questions": [question()],
        })
        self.assertEqual(response.status_code, 201, response.content)
        practice = response.json()["id"]
        path = self.url + practice + "/"
        groups = self.url + "groups/"
        group = groups + self.client.post(groups, {"title": "Physics"}).json()["id"] + "/"
        self.assertEqual(self.client.post(group + "assign/", {"practice_id": practice}).status_code, 204)
        self.client.force_authenticate(self.friend)
        self.assertNotIn("assignments", self.client.get(group).json())
        self.assertEqual(self.client.post(group + "assign/", {"practice_id": practice}).status_code, 404)
        self.assertEqual(self.client.post(group).status_code, 204)
        self.assertEqual(self.client.get(group).json()["assignments"][0]["id"], practice)
        loaded = self.client.get(path).json()
        self.assertNotIn("participants", loaded)
        self.assertNotIn("correct_index", loaded["questions"][0])
        self.assertEqual(self.client.post(path, {"answers": [first.correct_index, 1]}).json()["result"]["score"], 2)
        self.client.force_authenticate(self.owner)
        expected = [{"username": self.friend.username, "score": 2}]
        self.assertEqual(self.client.get(path).json()["participants"], expected)
        self.assertEqual(self.client.get(group).json()["assignments"][0]["results"], expected)

    def test_reports_are_staff_only_and_admin_can_fix_bank_question(self):
        item = QuizQuestion.objects.filter(is_published=True).first()
        response = self.client.post(self.url + "reports/", {"question_id": item.pk, "comment": "Check this answer."})
        self.assertEqual(response.status_code, 201, response.content)
        admin = self.url + "reports/admin/"
        path = admin + str(response.json()["id"]) + "/"
        correction = question(555)
        self.assertEqual(self.client.get(admin).status_code, 403)
        self.assertEqual(self.client.patch(path, {"resolution": "Fixed", "correction": correction}).status_code, 403)
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.get(admin).json()[0]["question"]["prompt"], item.prompt)
        resolved = self.client.patch(path, {"resolution": "Corrected the prompt.", "correction": correction})
        self.assertEqual(resolved.status_code, 204, resolved.content)
        item.refresh_from_db()
        self.assertEqual(item.prompt, correction["prompt"])
        self.assertTrue(self.client.get(admin).json()[0]["resolved"])

    def test_recall_import_and_review_schedule_are_idempotent(self):
        item = QuizQuestion.objects.filter(is_published=True).first()
        QuizAttempt.objects.create(user=self.owner, category=item.category, round_key="recall-fixture",
                                   feedback=[{"question_id": item.pk, "is_correct": False}])
        url = self.url + "review-cards/"
        for _ in range(2):
            self.assertEqual(self.client.post(url + "import/").status_code, 204)
        loaded = self.client.get(url).json()
        self.assertEqual(loaded["due"], 0)
        self.assertEqual(len(loaded["items"]), 1)
        self.assertEqual(loaded["items"][0]["due_on"], (today() + timedelta(days=1)).isoformat())
        response = self.client.post(url, {"topic": "Physics", "prompt": "What is a newton?", "answer": "kg·m/s²."})
        self.assertEqual(response.status_code, 201, response.content)
        path = url + str(response.json()["id"]) + "/"
        self.assertEqual(self.client.patch(path, {"remembered": True}).status_code, 204)
        self.assertEqual(self.client.patch(path, {"remembered": True}).status_code, 204)
        self.assertEqual(self.client.get(url).json()["due"], 0)
        self.client.force_authenticate(self.friend)
        self.assertEqual(self.client.delete(path).status_code, 404)
