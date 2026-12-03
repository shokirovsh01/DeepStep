import json
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APITestCase

from .models import StudyMistake, StudyTraining, StudyWork
from .test_study_api import page_photo


@override_settings(CACHES={"default": {
    "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
    "LOCATION": "study-training-tests",
}})
class StudyTrainingTests(APITestCase):
    url = "/api/v1/study/trainings/"

    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create(username="training-student")
        self.client.force_authenticate(self.user)

    def mistake(self, subject, task, message):
        work = StudyWork.objects.create(
            user=self.user, subject=subject, task=task,
            feedback={"verdict": "incorrect", "summary": message, "steps": []},
        )
        return StudyMistake.objects.create(work=work, issue_index=0, message=message)

    @patch("apps.checks.study.demo_mode", return_value=False)
    @patch("apps.checks.study.mentor_api_key", return_value="offline-key")
    @patch("apps.checks.study.request_mentor")
    def test_training_resumes_and_summarizes_only_confirmed_fixes(self, mentor, _key, _demo):
        first = self.mistake("algebra", "Solve 2x + 4 = 10.", "Divide both sides.")
        second = self.mistake("physics", "A body travels 40 m in 5 s.", "Include units.")
        start = self.client.post(self.url, {"size": 3}, format="json")
        self.assertEqual(start.status_code, 201, start.content)
        training_id = start.json()["id"]
        url = f"{self.url}{training_id}/"
        steps = list(StudyTraining.objects.get(pk=training_id).steps.all())
        self.assertEqual([step.mistake_id for step in steps], [first.pk, second.pk, first.pk])
        self.assertEqual(self.client.get(self.url).json()["active_id"], training_id)
        self.assertEqual(self.client.post(self.url, {"size": 5}, format="json").json(), {"id": training_id})

        def step_url(step, action):
            return f"{url}steps/{step.pk}/{action}/"

        self.assertEqual(self.client.post(step_url(steps[1], "exercise"), {}, format="json").status_code, 409)
        self.assertEqual(self.client.post(step_url(steps[0], "answer"), {"solution": "x = 7"}).status_code, 409)

        mentor.return_value = '{"task":"Solve 3x - 5 = 16."}'
        ready = self.client.post(step_url(steps[0], "exercise"), {}, format="json")
        self.assertEqual(ready.status_code, 200, ready.content)
        self.assertEqual(self.client.get(url).json()["current"]["task"], "Solve 3x - 5 = 16.")
        self.assertEqual(self.client.post(step_url(steps[0], "exercise"), {}, format="json").json(), ready.json())
        self.assertEqual(mentor.call_count, 1)

        mentor.return_value = json.dumps({
            "verdict": "correct", "summary": "Correct.", "steps": ["x = 7."], "improvements": [],
        })
        checked = self.client.post(step_url(steps[0], "answer"), {
            "task": "An easier substitute", "solution": "x = 7",
        }, format="json")
        self.assertEqual(checked.status_code, 200, checked.content)
        self.assertEqual(StudyWork.objects.get(pk=checked.json()["id"]).task, "Solve 3x - 5 = 16.")
        duplicate = self.client.post(step_url(steps[0], "answer"), {"solution": "x = 99"}, format="json")
        self.assertEqual(duplicate.json(), checked.json())
        self.assertEqual(mentor.call_count, 2)

        mentor.return_value = '{"task":"Find the speed in m/s for 90 m in 15 s."}'
        self.assertEqual(self.client.post(step_url(steps[1], "exercise"), {}, format="json").status_code, 200)
        self.assertIn("Solve 3x - 5 = 16.", mentor.call_args.args[1])
        mentor.return_value = json.dumps({
            "verdict": "partial", "summary": "Units are missing.", "steps": ["90 / 15 = 6."],
            "improvements": ["Write the result in m/s."],
        })
        checked_photo = self.client.post(step_url(steps[1], "answer"), {"solution_photo": page_photo()}, format="multipart")
        self.assertEqual(checked_photo.status_code, 200, checked_photo.content)
        self.assertTrue(StudyWork.objects.get(pk=checked_photo.json()["id"]).solution_photo)

        mentor.return_value = '{"task":"  Solve   3x - 5 = 16. "}'
        repeated = self.client.post(step_url(steps[2], "exercise"), {}, format="json")
        self.assertEqual(repeated.status_code, 503)
        self.assertEqual(self.client.get(url).json()["current"]["task"], "")

        finish = self.client.post(step_url(steps[2], "skip"))
        self.assertEqual(finish.status_code, 200, finish.content)
        self.assertEqual(finish.json(), self.client.get(url).json())
        summary = finish.json()["summary"]
        self.assertEqual((summary["answered"], summary["correct"], summary["skipped"]), (2, 1, 1))
        self.assertEqual([item["id"] for item in summary["fixed"]], [first.pk])
        self.assertEqual([item["message"] for item in summary["remaining"]], [second.message, "Write the result in m/s."])
        self.assertIsNone(self.client.get(self.url).json()["active_id"])

        new = self.client.post(self.url, {"size": 5}, format="json")
        self.assertEqual(new.status_code, 201)
        self.assertEqual(self.client.get(f"{self.url}{new.json()['id']}/").json()["total"], 5)

        other = get_user_model().objects.create(username="other-training-student")
        self.client.force_authenticate(other)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.client.post(step_url(steps[0], "answer"), {}).status_code, 404)
        self.assertEqual(self.client.get(self.url).json(), {"active_id": None, "can_start": False})
        self.assertEqual(self.client.post(self.url, {"size": 3}, format="json").status_code, 409)
        self.assertEqual(self.client.post(self.url, {"size": 4}, format="json").status_code, 400)
