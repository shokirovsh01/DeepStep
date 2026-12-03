import json
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from apps.accounts.models import UserProfile
from apps.checks.models import StudyMistake, StudyTraining, StudyTrainingStep, StudyWork
from apps.tasks.models import PracticeAttempt, PracticeSet, QuizAttempt, QuizQuestion

from .bot import TelegramBot
from .clients import BackendError
from .linking import bind_account, digest
from .models import TelegramBotCursor, TelegramConnection, TelegramLinkCode

LINK = "/api/v1/users/me/telegram/"


class Transport:
    def __init__(self):
        self.messages = []

    def send(self, chat_id, text, keyboard=None):
        self.messages.append((chat_id, text, keyboard))

    def call(self, method, data):
        pass


class SiteApi:
    def __init__(self, connection):
        self.client = APIClient()
        self.client.force_authenticate(connection.user)

    def request(self, method, path, data=None, params=None):
        url = "/api/v1" + path
        response = self.client.get(url, params or {}) if method == "GET" else self.client.post(url, data, format="json")
        if not 200 <= response.status_code < 300:
            raise BackendError(response.status_code, response.json().get("code", ""))
        return response.json()


@override_settings(TELEGRAM_BOT_TOKEN="12345:" + "a" * 28)
class TelegramBotTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username="telegram-learner")
        UserProfile.objects.get_or_create(user=self.user)
        self.client.force_authenticate(self.user)
        self.transport = Transport()
        self.bot = TelegramBot(self.transport, SiteApi)
        self.telegram_id = 9001

    def text(self, text, chat_type="private"):
        self.bot.handle({"message": {
            "chat": {"id": self.telegram_id, "type": chat_type}, "from": {"id": self.telegram_id}, "text": text,
        }})

    def click(self, data):
        self.bot.handle({"callback_query": {
            "id": "test", "from": {"id": self.telegram_id}, "data": data,
            "message": {"chat": {"id": self.telegram_id, "type": "private"}},
        }})

    def link(self):
        code = self.client.post(LINK, {}, format="json").json()["code"]
        self.text("/start " + code)

    def answer(self, index):
        action = self.transport.messages[-1][2][0][index]["callback_data"]
        self.click(action)
        return action

    def correct_answer(self, index):
        state = TelegramConnection.objects.get(user=self.user).state
        return QuizQuestion.objects.get(pk=state["questions"][index]["id"]).correct_index

    def test_pairing_token_is_private_one_time_and_revocable(self):
        self.assertEqual(APIClient().post(LINK, {}).status_code, 401)
        TelegramBotCursor.objects.create(bot_id=12345, username="DeepStepTestingBot")
        first = self.client.post(LINK, {}, format="json").json()["code"]
        second = self.client.post(LINK, {}, format="json").json()
        code = second["code"]
        self.assertIn("?start=" + code, second["bot_url"])
        self.assertEqual(TelegramLinkCode.objects.get(user=self.user).digest, digest(code))
        self.assertEqual(bind_account(first, self.telegram_id), "invalid")
        self.text("/start " + code, chat_type="group")
        self.assertFalse(TelegramConnection.objects.exists())
        self.text("/start " + code)
        self.assertTrue(self.client.get(LINK).json()["linked"])
        self.assertEqual(bind_account(code, self.telegram_id + 1), "invalid")
        self.assertEqual(self.client.delete(LINK).status_code, 204)
        self.assertFalse(self.client.get(LINK).json()["linked"])
        new_code = self.client.post(LINK, {}, format="json").json()["code"]
        TelegramLinkCode.objects.filter(user=self.user).update(expires_at=timezone.now())
        self.assertEqual(bind_account(new_code, self.telegram_id), "invalid")

    def test_daily_is_visible_on_site_and_old_buttons_do_not_duplicate_xp(self):
        self.link()
        self.text("/today")
        self.click("d:algebra")
        for index in range(3):
            prior = self.answer(self.correct_answer(index))
            if index == 0:
                self.click(prior)
                self.assertIn("уже пройден", self.transport.messages[-1][1])
                self.text("/continue")
        self.click(prior)
        self.text("/today")
        result = self.client.get("/api/v1/challenges/quiz/daily/").json()["result"]
        self.assertEqual((result["score"], result["xp_earned"]), (3, 2))
        self.assertEqual(QuizAttempt.objects.filter(user=self.user).count(), 1)
        self.assertEqual(UserProfile.objects.get(user=self.user).xp, 2)
        self.text("/progress")
        self.assertIn("2 XP", self.transport.messages[-1][1])

    @patch("apps.tasks.generated_quiz.request_mentor")
    def test_topic_quiz_uses_site_attempt_history(self, mentor):
        cache.clear()
        self.link()
        mentor.return_value = json.dumps({"questions": [{
            "prompt": f"What is {index} + 1?", "options": ["A", "B", "C", "D"],
            "correct_index": 0, "explanation": "Add one.",
        } for index in range(5)]})
        self.text("/quiz")
        self.text("Проверка сложения")
        self.assertEqual(mentor.call_count, 2, self.transport.messages[-1][1])
        practice = PracticeSet.objects.get(owner=self.user, kind=PracticeSet.AI)
        for _ in range(5):
            self.answer(0)
        result = self.client.get(f"/api/v1/practice/{practice.pk}/").json()["result"]
        self.assertEqual(result["score"], 5)
        self.assertEqual(PracticeAttempt.objects.filter(user=self.user, practice=practice).count(), 1)

    @patch("apps.checks.training.review_study")
    def test_bot_resumes_website_training_and_fixes_same_mistake(self, review):
        self.link()
        review.return_value = {"verdict": "correct", "summary": "Correct", "steps": ["2 + 2 = 4."],
                               "improvements": [], "changes": []}
        work = StudyWork.objects.create(user=self.user, subject="algebra", feedback={"verdict": "incorrect"})
        mistake = StudyMistake.objects.create(work=work, issue_index=0, message="Recheck the sum.")
        training = StudyTraining.objects.create(user=self.user)
        step = StudyTrainingStep.objects.create(training=training, mistake=mistake, position=1, task="2 + 2")
        self.text("/mistakes")
        self.assertIn("2 + 2", self.transport.messages[-1][1])
        self.text("2 + 2 = 4")
        self.click("t:next")
        self.assertIn("Исправлено ошибок: 1", self.transport.messages[-1][1])
        self.assertEqual(self.client.get(f"/api/v1/study/trainings/{training.pk}/").json()["summary"]["correct"], 1)
        step.refresh_from_db()
        mistake.refresh_from_db()
        self.assertEqual(mistake.fixed_by_id, step.answer_id)

    def test_retry_uses_mistakes_from_website_quizzes(self):
        self.link()
        daily = self.client.get("/api/v1/challenges/quiz/daily/", {"category": "algebra"}).json()
        wrong = [(QuizQuestion.objects.get(pk=q["id"]).correct_index + 1) % 4 for q in daily["questions"]]
        self.client.post("/api/v1/challenges/quiz/daily/", {"token": daily["token"], "answers": wrong}, format="json")
        self.text("/retry")
        for index in range(3):
            self.answer(self.correct_answer(index))
        self.assertIn("Верных ответов 3 из 3", self.transport.messages[-1][1])
        self.assertEqual(QuizAttempt.objects.filter(user=self.user).count(), 2)
