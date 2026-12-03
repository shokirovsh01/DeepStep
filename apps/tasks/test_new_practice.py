from datetime import date
from unittest.mock import patch
from uuid import uuid4
import json

from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework.test import APITestCase

from apps.accounts.models import UserProfile

from .models import LearningReward, QuizAttempt, QuizQuestion


class PracticeAndGameTests(APITestCase):
    def setUp(self):
        users = get_user_model().objects
        self.host = users.create_user(username="daily-host")
        self.guest = users.create_user(username="duel-guest")
        self.other = users.create_user(username="other-player")
        self.client.force_authenticate(self.host)

    @patch("apps.tasks.daily.today")
    def test_daily_has_one_reward_and_one_history_entry_then_rotates(self, today):
        today.return_value = date(2026, 12, 1)
        url = "/api/v1/challenges/quiz/daily/"
        quiz = self.client.get(url, {"category": "physics"}).json()
        self.assertEqual(len(quiz["questions"]), 3)
        self.assertNotIn("correct_index", quiz["questions"][0])
        ids = [question["id"] for question in quiz["questions"]]
        answers = [QuizQuestion.objects.get(pk=pk).correct_index for pk in ids]
        body = {"token": quiz["token"], "answers": answers}
        self.client.force_authenticate(self.guest)
        self.assertEqual(self.client.post(url, body, format="json").status_code, 409)
        self.client.force_authenticate(self.host)
        result = self.client.post(url, body, format="json")
        self.assertEqual(result.status_code, 200, result.content)
        self.assertEqual(result.json()["result"]["xp_earned"], 2)
        self.assertEqual(self.client.post(url, body, format="json").json()["result"]["score"], 3)
        self.assertEqual(self.client.get(url, {"category": "algebra"}).json()["category"]["slug"], "physics")
        replay = self.client.post(url, {**body, "answers": [(answer + 1) % 4 for answer in answers], "practice": True}, format="json").json()
        self.assertEqual((replay["result"]["score"], replay["result"]["xp_earned"]), (0, 0))
        self.assertEqual(self.client.get(url).json()["result"]["score"], 3)
        self.assertEqual(QuizAttempt.objects.filter(user=self.host).count(), 1)
        self.assertEqual(LearningReward.objects.filter(user=self.host, source="daily").count(), 1)
        self.assertEqual(UserProfile.objects.get(user=self.host).xp, 2)
        today.return_value = date(2026, 12, 2)
        next_quiz = self.client.get(url, {"category": "physics"}).json()
        self.assertFalse(set(ids) & {item["id"] for item in next_quiz["questions"]})
        self.assertEqual(self.client.post(url, body, format="json").status_code, 409)

    def test_duel_turns_privacy_and_final_result(self):
        url = "/api/v1/games/duels/"
        created = self.client.post(url)
        self.assertEqual(created.status_code, 201, created.content)
        match = url + created.json()["id"] + "/"
        move = match + "move/"
        self.assertEqual(self.client.post(move, {"cell": 0, "revision": 0}).status_code, 409)
        self.client.force_authenticate(self.guest)
        self.assertEqual(self.client.get(match).json()["mark"], "")
        self.assertEqual(self.client.post(match).json()["mark"], "O")
        self.assertEqual(self.client.post(move, {"cell": 0, "revision": 0}).status_code, 409)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(match).status_code, 404)
        self.assertEqual(self.client.post(move, {"cell": 1, "revision": 0}).status_code, 404)
        for revision, (user, cell) in enumerate([(self.host, 0), (self.guest, 3), (self.host, 1), (self.guest, 4), (self.host, 2)]):
            self.client.force_authenticate(user)
            response = self.client.post(move, {"cell": cell, "revision": revision})
            self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["outcome"], "X")
        self.assertEqual(self.client.post(move, {"cell": 8, "revision": 5}).status_code, 409)
        self.client.force_authenticate(self.guest)
        self.assertEqual(self.client.get(url).json()[0]["outcome"], "X")

    @patch("apps.accounts.cases.SystemRandom")
    def test_badge_case_charges_duplicates_and_equips_independently(self, random):
        profile = UserProfile.objects.create(user=self.host, xp=9, active_title="curious")
        url = "/api/v1/badge-cases/"
        random.return_value.choices.return_value = ["badge_spark"]
        key = str(uuid4())
        self.assertEqual(self.client.post("/api/v1/badges/active/", {"code": "badge_spark"}).status_code, 400)
        first = self.client.post(url, {"request_id": key}, format="json")
        self.assertEqual(first.status_code, 200, first.content)
        self.assertEqual(first.json()["prize"]["symbol"], "✦")
        self.assertEqual(self.client.post(url, {"request_id": key}).json()["xp"], 6)
        self.assertEqual(self.client.post("/api/v1/title-cases/", {"request_id": key}).status_code, 409)
        duplicate = self.client.post(url, {"request_id": str(uuid4())}).json()
        self.assertTrue(duplicate["duplicate"])
        self.assertEqual(duplicate["xp"], 3)
        profile.refresh_from_db()
        self.assertEqual((profile.active_title, profile.active_badge), ("curious", "badge_spark"))
        self.client.force_authenticate(self.guest)
        self.assertEqual(self.client.get(f"/api/v1/profiles/{self.host.username}/").json()["badge"]["code"], "badge_spark")

    @patch("apps.tasks.generated_quiz.request_mentor")
    def test_generated_quiz_is_reviewed_and_malformed_provider_output_is_handled(self, mentor):
        cache.clear()
        items = [
            {"prompt": f"Question {index}", "options": ["A", "B", "C", "D"], "correct_index": 1, "explanation": "Because B."}
            for index in range(5)
        ]
        revised = [{**item, "correct_index": 2, "explanation": "Rechecked as C."} for item in items]
        mentor.side_effect = [json.dumps({"questions": items}), json.dumps({"questions": revised}), None]
        url = "/api/v1/challenges/quiz/generate/"
        self.assertEqual(self.client.post(url, {"topic": "A"}).status_code, 400)
        result = self.client.post(url, {"topic": "Newton's laws", "locale": "en"})
        self.assertEqual(result.status_code, 200, result.content)
        self.assertEqual(result.json()["questions"], revised)
        self.assertEqual(mentor.call_count, 2)
        self.assertEqual(self.client.post(url, {"topic": "Newton's laws"}).status_code, 503)
