from datetime import timedelta
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.checks.models import StudyMistake, StudyTraining, StudyTrainingStep, StudyWork
from apps.skills.models import SkillCategory
from apps.tasks.models import LearningReward, QuizAttempt

from .models import TitleUnlock, UserProfile


class StatisticsTests(APITestCase):
    def setUp(self):
        user_model = get_user_model()
        self.learner = user_model.objects.create(username="learner-example", email="member@example.test")
        self.admin = user_model.objects.create(username="stats-admin", is_staff=True)
        old = timezone.now() - timedelta(days=20)
        self.other = user_model.objects.create(username="older-member", date_joined=old)
        profile = UserProfile.objects.create(user=self.learner, xp=13)
        TitleUnlock.objects.create(profile=profile, code="curious", request_id=uuid4())
        category = SkillCategory.objects.get(slug="physics")
        LearningReward.objects.create(user=self.learner, category=category, source="quiz", object_id=1, points=1)
        QuizAttempt.objects.create(
            user=self.learner, category=category, round_key="new-round",
            feedback=[{"is_correct": True}, {"is_correct": False}],
        )
        old_quiz = QuizAttempt.objects.create(user=self.other, category=category, round_key="older-round", feedback=[])
        QuizAttempt.objects.filter(pk=old_quiz.pk).update(created_at=old)
        problem = StudyWork.objects.create(
            user=self.learner, subject="physics", task="A private worksheet", feedback={"verdict": "incorrect"},
        )
        fixed = StudyWork.objects.create(user=self.learner, subject="physics", feedback={"verdict": "correct"})
        mistake = StudyMistake.objects.create(work=problem, issue_index=0, message="Private remark", fixed_by=fixed)
        training = StudyTraining.objects.create(user=self.learner, finished_at=timezone.now())
        StudyTrainingStep.objects.create(training=training, mistake=mistake, position=1, answer=fixed)

    def test_personal_statistics_summarizes_only_requested_account(self):
        self.client.force_authenticate(self.learner)
        response = self.client.get("/api/v1/statistics/me/")
        self.assertEqual(response.status_code, 200, response.content)
        data = response.json()
        self.assertEqual(data["member"]["xp"], 13)
        self.assertEqual(data["totals"]["quiz_correct"], 1)
        self.assertEqual(data["totals"]["quiz_questions"], 2)
        self.assertEqual(data["totals"]["study_reviews"], 2)
        self.assertEqual(data["totals"]["fixed"], 1)
        self.assertEqual(data["totals"]["trainings"], 1)
        self.assertEqual(data["subjects"][0]["xp"], 1)
        self.assertEqual(data["subjects"][0]["fixed"], 1)
        self.assertEqual({title["code"] for title in data["titles"]}, {"curious", "first_fix"})
        training = next(item for item in data["results"] if item["kind"] == "training")
        self.assertEqual((training["score"], training["total"]), (1, 1))
        dates = [item["date"] for item in data["results"]]
        self.assertEqual(dates, sorted(dates, reverse=True))
        self.assertNotIn("A private worksheet", response.content.decode())

    def test_admin_permissions_periods_and_search(self):
        url = "/api/v1/statistics/admin/"
        users = url + "users/"
        details = f"{users}{self.learner.pk}/"
        self.client.force_authenticate(self.learner)
        for route in (url, users, details):
            self.assertEqual(self.client.get(route).status_code, 403)

        self.client.force_authenticate(self.admin)
        week = self.client.get(url, {"period": "7"})
        self.assertEqual(week.status_code, 200, week.content)
        self.assertEqual(week.json()["totals"]["users"], 3)
        self.assertEqual(week.json()["totals"]["registrations"], 2)
        self.assertEqual(week.json()["totals"]["active"], 1)
        self.assertEqual(week.json()["subjects"][0]["count"], 3)
        month = self.client.get(url, {"period": "30"}).json()
        self.assertEqual(month["totals"]["active"], 2)
        self.assertEqual(month["totals"]["quiz_runs"], 2)
        self.assertEqual(self.client.get(url, {"period": "unexpected"}).status_code, 400)
        self.assertEqual(self.client.get(users, {"q": "EXAMPLE"}).json(), [
            {"id": self.learner.pk, "username": "learner-example"},
        ])
        selected = self.client.get(details)
        self.assertEqual(selected.status_code, 200, selected.content)
        self.assertEqual(selected.json()["member"]["username"], "learner-example")
        for private in ("member@example.test", "Private remark", "A private worksheet"):
            self.assertNotIn(private, selected.content.decode())
