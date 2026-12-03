import json
import os
from base64 import b64decode
from io import BytesIO, StringIO
from unittest.mock import Mock, patch

import requests
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import SimpleTestCase, override_settings
from PIL import Image
from rest_framework.test import APITestCase

from apps.accounts.models import UserProfile
from apps.skills.models import Skill
from apps.submissions.models import SolutionBranch, SubmissionVersion
from apps.tasks.models import Challenge, LearningReward

from .models import StudyMistake, StudyWork
from .services import request_mentor
from .study_cases import WORKS


def page_photo():
    buffer = BytesIO()
    Image.new("RGB", (200, 100), "white").save(buffer, "PNG")
    return SimpleUploadedFile("work.png", buffer.getvalue(), content_type="image/png")


class StudyVerificationTests(SimpleTestCase):
    @patch.dict(os.environ, {"AI_PROVIDER": "gemini", "GEMINI_API_KEY": "placeholder"})
    @patch("apps.checks.services.sleep")
    @patch("apps.checks.services.requests.post")
    def test_gemini_retries_one_timeout_and_stops_after_a_second(self, post, sleep):
        success = Mock(status_code=200)
        success.json.return_value = {"choices": [{"message": {"content": "Valid answer."}}]}
        post.side_effect = [requests.ReadTimeout, success]

        self.assertEqual(request_mentor("Review.", "Task."), "Valid answer.")
        self.assertEqual(post.call_count, 2)
        sleep.assert_called_once_with(1)

        post.reset_mock()
        sleep.reset_mock()
        post.side_effect = [requests.ReadTimeout, requests.ReadTimeout]
        self.assertIsNone(request_mentor("Review.", "Task."))
        self.assertEqual(post.call_count, 2)
        sleep.assert_called_once_with(1)

    @patch.dict(os.environ, {"AI_PROVIDER": "openai", "AI_API_KEY": "offline-placeholder", "AI_DEMO_MODE": "false", "AI_API_BASE": ""})
    @patch("apps.checks.services.requests.post")
    def test_command_runs_nine_worksheets_through_the_image_request_and_feedback_parser(self, post):
        mock_feedback = (
            {"verdict": "correct", "summary": "Correct work.", "steps": ["Check the calculation."], "improvements": []},
            {"verdict": "partial", "summary": "There is a mistake.", "steps": ["The first line is valid."], "improvements": ["Fix the next line."]},
            {"verdict": "unclear", "summary": "The answer is blurred.", "steps": [], "improvements": ["Retake the photo in focus."]},
        )
        replies = []
        for _subject in WORKS:
            for feedback in mock_feedback:
                reply = Mock()
                reply.json.return_value = {"choices": [{"message": {"content": json.dumps(feedback)}}]}
                replies.append(reply)
        post.side_effect = replies
        output = StringIO()

        call_command("verify_study_ai", locale="en", stdout=output)

        self.assertEqual(post.call_count, 9)
        for subject in WORKS:
            for label, verdict in (("correct", "correct"), ("mistake", "partial"), ("unreadable", "unclear")):
                self.assertIn(f"{subject}/{label}: {verdict}", output.getvalue())
        for call in post.call_args_list:
            payload = call.kwargs["json"]
            self.assertEqual(payload["response_format"], {"type": "json_object"})
            parts = payload["messages"][1]["content"]
            photos = [part["image_url"]["url"] for part in parts if part["type"] == "image_url"]
            self.assertEqual(len(photos), 2)
            self.assertTrue(all(photo.startswith("data:image/jpeg;base64,") for photo in photos))


@override_settings(CACHES={"default": {
    "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
    "LOCATION": "study-api-tests",
}})
class StudyApiTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create(username="study-learner")
        self.client.force_authenticate(self.user)

    @patch.dict(os.environ, {"AI_PROVIDER": "openai", "AI_API_KEY": "offline-placeholder", "AI_VISION_MODEL": "vision-model"})
    @patch("apps.checks.services.requests.post")
    def test_mentor_sends_a_supported_image_payload(self, post):
        post.return_value.json.return_value = {"choices": [{"message": {"content": '{"verdict":"correct"}'}}]}
        photo = b"\xff\xd8\xff"
        self.assertEqual(request_mentor("Review.", "Task.", images=[("Solution", photo)]), '{"verdict":"correct"}')
        payload = post.call_args.kwargs["json"]
        self.assertEqual(payload["model"], "vision-model")
        image = payload["messages"][1]["content"][-1]
        self.assertEqual(image["type"], "image_url")
        prefix, encoded = image["image_url"]["url"].split(",")
        self.assertEqual(prefix, "data:image/jpeg;base64")
        self.assertEqual(b64decode(encoded), photo)

    @patch.dict(os.environ, {
        "AI_PROVIDER": "gemini",
        "GEMINI_API_KEY": "test-google-key",
        "GEMINI_MODEL": "",
        "AI_API_KEY": "test-openai-key",
        "AI_API_BASE": "https://example.invalid",
        "AI_VISION_MODEL": "openai-vision-model",
        "AI_DEMO_MODE": "false",
    })
    @patch("apps.checks.services.sleep")
    @patch("apps.checks.services.requests.post")
    def test_gemini_retries_a_temporary_failure_and_explains_a_task_photo(self, post, sleep):
        feedback = {
            "verdict": "explained", "summary": "x = 3", "steps": ["2x = 6"], "improvements": [],
        }
        unavailable = Mock(status_code=503, headers={})
        unavailable.raise_for_status.side_effect = requests.HTTPError(response=unavailable)
        success = Mock(status_code=200)
        success.json.return_value = {"choices": [{"message": {"content": json.dumps(feedback)}}]}
        post.side_effect = [unavailable, success]
        response = self.client.post(
            "/api/v1/study/review/", {"subject": "algebra", "task_photo": page_photo()}, format="multipart",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["verdict"], "explained")
        self.assertEqual(post.call_count, 2)
        self.assertEqual(post.call_args_list[0].kwargs["json"], post.call_args_list[1].kwargs["json"])
        sleep.assert_called_once_with(1)

        url = post.call_args.args[0]
        self.assertEqual(url, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions")
        self.assertEqual(post.call_args.kwargs["headers"]["Authorization"], "Bearer test-google-key")
        payload = post.call_args.kwargs["json"]
        self.assertEqual(payload["model"], "gemini-3.1-flash-lite")
        parts = payload["messages"][1]["content"]
        self.assertIn("Review mode: Explain the problem.", parts[0]["text"])
        self.assertNotIn("Learner solution text:", parts[0]["text"])
        self.assertEqual(parts[-2]["text"], "Problem photo")
        self.assertTrue(parts[-1]["image_url"]["url"].startswith("data:image/jpeg;base64,"))

    @patch("apps.checks.study.demo_mode", return_value=False)
    @patch("apps.checks.study.request_mentor")
    def test_study_sends_both_photos_and_returns_structured_feedback(self, mentor, _demo):
        mentor.return_value = json.dumps({
            "verdict": "partial",
            "summary": "The first step is correct.",
            "steps": ["Subtract four from both sides."],
            "improvements": ["Divide by the coefficient."],
        })
        reply = self.client.post(
            "/api/v1/study/review/",
            {"subject": "algebra", "task_photo": page_photo(), "solution_photo": page_photo()},
            format="multipart",
        )
        self.assertEqual(reply.status_code, 200, reply.content)
        self.assertEqual(reply.json()["verdict"], "partial")
        self.assertIn("Review mode: Check the learner's solution.", mentor.call_args.args[1])
        images = mentor.call_args.kwargs["images"]
        self.assertEqual([label for label, _ in images], ["Problem photo", "Learner solution photo"])
        self.assertTrue(all(photo.startswith(b"\xff\xd8") for _, photo in images))
        self.assertFalse(LearningReward.objects.filter(user=self.user).exists())

        invalid = SimpleUploadedFile("work.png", b"not an image", content_type="image/png")
        reply = self.client.post(
            "/api/v1/study/review/", {"subject": "algebra", "task_photo": invalid}, format="multipart"
        )
        self.assertEqual(reply.status_code, 400)
        mentor.assert_called_once()

    @patch.dict(os.environ, {"AI_PROVIDER": "openai", "AI_API_KEY": "", "AI_DEMO_MODE": "false"})
    @patch("apps.checks.services.requests.post")
    def test_study_reports_missing_key_without_sending_a_request(self, post):
        reply = self.client.post("/api/v1/study/review/", {"subject": "physics", "task": "Find the speed."})
        self.assertEqual(reply.status_code, 503)
        self.assertEqual(reply.json()["code"], "study_not_configured")
        post.assert_not_called()

    @patch.dict(os.environ, {"AI_PROVIDER": "openai", "AI_API_KEY": "offline-placeholder", "AI_DEMO_MODE": "false"})
    @patch("apps.checks.services.requests.post")
    def test_study_reports_outage_when_the_provider_rejects_the_request(self, post):
        post.return_value.raise_for_status.side_effect = requests.HTTPError(
            response=Mock(status_code=401)
        )
        with self.assertLogs("apps.checks.services", level="WARNING") as logs:
            reply = self.client.post("/api/v1/study/review/", {"subject": "physics", "task": "Find the speed."})
        self.assertEqual(reply.status_code, 503)
        self.assertEqual(reply.json()["code"], "study_unavailable")
        self.assertIn("HTTP 401", logs.output[0])

    @patch("apps.checks.study.demo_mode", return_value=False)
    @patch("apps.checks.study.request_mentor")
    def test_unreadable_work_needs_a_reshoot_hint_and_no_guessed_steps(self, mentor, _demo):
        feedback = {
            "verdict": "unclear",
            "summary": "The last line cannot be read.",
            "steps": [],
            "improvements": ["Retake the photo so the last line is in focus."],
        }
        mentor.return_value = json.dumps(feedback)
        data = {"subject": "physics", "solution_photo": page_photo()}
        clear_instruction = self.client.post("/api/v1/study/review/", data, format="multipart")
        self.assertEqual(clear_instruction.status_code, 200, clear_instruction.content)
        self.assertEqual(clear_instruction.json()["steps"], [])

        feedback["steps"] = ["The answer is 24 km/h."]
        mentor.return_value = json.dumps(feedback)
        data["solution_photo"] = page_photo()
        contradictory = self.client.post("/api/v1/study/review/", data, format="multipart")
        self.assertEqual(contradictory.status_code, 503)

    @patch("apps.checks.study.demo_mode", return_value=False)
    @patch("apps.checks.study.request_mentor")
    def test_photo_solution_skipped_by_the_model_is_left_unverified(self, mentor, _demo):
        mentor.return_value = json.dumps({
            "verdict": "explained", "summary": "The answer is 6.",
            "steps": ["Solve the equation."], "improvements": [],
        })
        response = self.client.post("/api/v1/study/review/", {
            "subject": "algebra", "task": "Solve 3(x - 2) = 12.",
            "solution_photo": page_photo(), "locale": "en",
        }, format="multipart")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["verdict"], "unclear")
        self.assertEqual(response.json()["steps"], [])
        self.assertIn("clearer photo", response.json()["improvements"][0])

    @patch("apps.checks.study.demo_mode", return_value=False)
    @patch("apps.checks.study.request_mentor")
    def test_revised_study_checks_each_previous_issue(self, mentor, _demo):
        previous_issues = ["Add two to both sides.", "Check the answer by substitution."]
        feedback = {
            "verdict": "partial",
            "summary": "The equation is solved. A check is still missing.",
            "steps": ["The current second line yields x = 6."],
            "improvements": ["Show the substitution."],
            "changes": [
                {"issue_index": 0, "status": "fixed", "explanation": "The revised line adds two."},
                {"issue_index": 1, "status": "open", "explanation": "There is no check."},
            ],
        }
        mentor.return_value = json.dumps(feedback)
        data = {
            "subject": "algebra",
            "task": "Solve 3(x - 2) = 12.",
            "solution": "x - 2 = 4, therefore x = 6.",
            "previous_solution": "x - 2 = 4, therefore x = 2.",
            "previous_solution_photo": page_photo(),
            "previous_issues": json.dumps(previous_issues),
        }
        response = self.client.post("/api/v1/study/review/", data, format="multipart")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["changes"], feedback["changes"])
        self.assertIn("0: " + previous_issues[0], mentor.call_args.args[1])
        self.assertIn(data["previous_solution"], mentor.call_args.args[1])
        self.assertEqual(mentor.call_args.kwargs["images"][0][0], "Previous learner solution photo")

        feedback["changes"][1]["issue_index"] = 0
        mentor.return_value = json.dumps(feedback)
        data["previous_solution_photo"] = page_photo()
        malformed = self.client.post("/api/v1/study/review/", data, format="multipart")
        self.assertEqual(malformed.status_code, 503)

    @patch("apps.checks.study.demo_mode", return_value=False)
    @patch("apps.checks.study.request_mentor")
    def test_saved_study_work_can_be_filtered_reopened_and_revised(self, mentor, _demo):
        mentor.return_value = json.dumps({
            "verdict": "incorrect",
            "summary": "The final value is wrong.",
            "steps": ["Subtract four."],
            "improvements": ["Divide by two."],
        })
        first = self.client.post("/api/v1/study/review/", {
            "subject": "algebra", "task": "Solve 2x + 4 = 10.", "solution": "x = 6",
            "task_photo": page_photo(), "solution_photo": page_photo(),
        }, format="multipart")
        self.assertEqual(first.status_code, 200, first.content)
        first_url = f"/api/v1/study/works/{first.json()['id']}/"
        original = self.client.get(first_url).json()
        self.assertEqual(original["solution"], "x = 6")
        self.assertTrue(original["has_task_photo"])
        self.assertTrue(original["has_solution_photo"])
        self.assertEqual(original["feedback"]["improvements"], ["Divide by two."])
        photo_reply = self.client.get(first_url + "photos/solution/")
        self.assertEqual(photo_reply.status_code, 200)
        self.assertTrue(photo_reply.content.startswith(b"\xff\xd8"))
        self.assertEqual(photo_reply["Cache-Control"], "private, no-store")

        mentor.return_value = json.dumps({
            "verdict": "correct",
            "summary": "Correct.",
            "steps": ["2x = 6, so x = 3."],
            "improvements": [],
            "changes": [{"issue_index": 0, "status": "fixed", "explanation": "Divided by two."}],
        })
        revised = self.client.post("/api/v1/study/review/", {
            "subject": "algebra", "revised_from": original["id"], "task": "Changed task",
            "solution": "x = 3", "keep_solution_photo": True,
        }, format="multipart")
        self.assertEqual(revised.status_code, 200, revised.content)
        saved = self.client.get(f"/api/v1/study/works/{revised.json()['id']}/").json()
        self.assertEqual(saved["previous"], {key: value for key, value in original.items() if key != "previous"})
        self.assertEqual(saved["task"], original["task"])
        self.assertTrue(saved["has_solution_photo"])
        self.assertEqual(saved["feedback"]["changes"][0]["status"], "fixed")
        fixed = self.client.get("/api/v1/study/mistakes/?subject=algebra&progress=fixed").json()
        self.assertEqual(fixed["count"], 1)
        self.assertEqual(fixed["results"][0]["work"], original["id"])
        self.assertEqual(fixed["results"][0]["fixed_by"], saved["id"])
        self.assertEqual(self.client.get("/api/v1/study/mistakes/?progress=open").json()["count"], 0)
        self.assertEqual(
            [label for label, _ in mentor.call_args.kwargs["images"]],
            ["Problem photo", "Learner solution photo", "Previous learner solution photo"],
        )

        StudyWork.objects.create(user=self.user, subject="physics", task="Find the speed.", feedback={
            "verdict": "explained", "summary": "Divide distance by time.", "steps": ["v = s/t"],
            "improvements": [],
        })
        partial = StudyWork.objects.create(user=self.user, subject="physics", feedback={"verdict": "correct"})
        physics = self.client.get("/api/v1/study/works/?subject=physics")
        self.assertEqual(physics.status_code, 200)
        self.assertEqual(physics.json()["results"][0]["id"], partial.pk)
        self.assertEqual(physics.json()["results"][0]["title"], "")
        history = self.client.get("/api/v1/study/works/?subject=algebra").json()
        self.assertEqual([item["id"] for item in history["results"]], [saved["id"], original["id"]])
        self.assertEqual(self.client.get("/api/v1/study/works/?subject=chemistry").json()["count"], 0)

        other = get_user_model().objects.create(username="other-study-learner")
        self.client.force_authenticate(other)
        self.assertEqual(self.client.get("/api/v1/study/works/").json()["count"], 0)
        self.assertEqual(self.client.get(first_url).status_code, 404)
        self.assertEqual(self.client.get(first_url + "photos/solution/").status_code, 404)
        foreign_revision = self.client.post("/api/v1/study/review/", {
            "subject": "algebra", "revised_from": original["id"], "solution": "x = 3",
        }, format="json")
        self.assertEqual(foreign_revision.status_code, 400)
        self.assertEqual(mentor.call_count, 2)

    @patch("apps.checks.study.demo_mode", return_value=False)
    @patch("apps.checks.study.mentor_api_key", return_value="offline-placeholder")
    @patch("apps.checks.study.request_mentor")
    def test_similar_problem_uses_the_owners_saved_review_and_task_photo(self, mentor, _key, _demo):
        work = StudyWork.objects.create(
            user=self.user, subject="algebra", task="Solve 2x + 4 = 10.", solution="x = 6",
            task_photo=b"\xff\xd8\xff", solution_photo=b"\xff\xd8\x00",
            feedback={"verdict": "incorrect", "summary": "Divide by two.", "steps": ["2x = 6."]},
        )
        url = f"/api/v1/study/works/{work.pk}/similar/"
        mentor.return_value = '{"task": "Реши уравнение 3x - 5 = 16."}'

        reply = self.client.post(url, {"locale": "ru"}, format="json")
        self.assertEqual(reply.status_code, 200, reply.content)
        self.assertEqual(reply.json(), {"subject": "algebra", "task": "Реши уравнение 3x - 5 = 16."})
        system, source = mentor.call_args.args
        self.assertIn("Do not include the solution", system)
        self.assertIn("Reply language: ru", source)
        self.assertIn("Divide by two.", source)
        self.assertEqual(mentor.call_args.kwargs["images"], [("Source problem photo", work.task_photo)])
        self.assertEqual(StudyWork.objects.count(), 1)

        mentor.return_value = '{"task": "  Solve  2x + 4 = 10. "}'
        self.assertEqual(self.client.post(url, {}, format="json").status_code, 503)
        mentor.return_value = '{"task": null}'
        unclear = self.client.post(url, {}, format="json")
        self.assertEqual(unclear.status_code, 422)
        self.assertEqual(unclear.json()["code"], "study_similar_no_topic")

        other = get_user_model().objects.create(username="other-similar-learner")
        self.client.force_authenticate(other)
        self.assertEqual(self.client.post(url, {}, format="json").status_code, 404)
        self.assertEqual(mentor.call_count, 3)

    @patch("apps.checks.study.demo_mode", return_value=False)
    @patch("apps.checks.study.mentor_api_key", return_value="offline-placeholder")
    @patch("apps.checks.study.request_mentor")
    def test_targeted_practice_marks_only_its_mistake_fixed_after_a_verified_solution(self, mentor, _key, _demo):
        source = StudyWork.objects.create(
            user=self.user, subject="algebra", task="Solve 2x + 4 = 10.",
            feedback={"verdict": "incorrect", "summary": "There were two issues.", "steps": []},
        )
        mistake = StudyMistake.objects.create(work=source, issue_index=0, message="Divide by the coefficient.")
        another = StudyMistake.objects.create(work=source, issue_index=1, message="Check by substitution.")
        mentor.return_value = '{"task":"Solve 3x - 5 = 16."}'
        url = f"/api/v1/study/works/{source.pk}/similar/"
        exercise = self.client.post(url, {"mistake_id": mistake.pk}, format="json")
        self.assertEqual(exercise.status_code, 200, exercise.content)
        self.assertIn(mistake.message, mentor.call_args.args[1])
        token = exercise.json()["practice_token"]
        answer = {"subject": "algebra", "task": "A substituted problem", "solution": "x = 7", "practice_token": token}

        other = get_user_model().objects.create(username="other-mistake-learner")
        self.client.force_authenticate(other)
        self.assertEqual(self.client.get("/api/v1/study/mistakes/").json()["count"], 0)
        self.assertEqual(self.client.post("/api/v1/study/review/", answer, format="json").status_code, 400)
        self.assertEqual(self.client.post(url, {"mistake_id": mistake.pk}, format="json").status_code, 404)
        self.client.force_authenticate(self.user)
        invalid = {**answer, "practice_token": token + "x"}
        self.assertEqual(self.client.post("/api/v1/study/review/", invalid, format="json").status_code, 400)
        self.assertEqual(mentor.call_count, 1)

        mentor.return_value = json.dumps({
            "verdict": "partial", "summary": "Show the last step.", "steps": ["3x = 21."],
            "improvements": ["Divide both sides by three."],
        })
        first = self.client.post("/api/v1/study/review/", answer, format="json")
        self.assertEqual(first.status_code, 200, first.content)
        attempt = StudyWork.objects.get(pk=first.json()["id"])
        self.assertEqual(attempt.task, exercise.json()["task"])
        mistake.refresh_from_db()
        self.assertIsNone(mistake.fixed_by_id)

        mentor.return_value = json.dumps({
            "verdict": "correct", "summary": "Correct.", "steps": ["3x = 21, so x = 7."],
            "improvements": [],
            "changes": [{"issue_index": 0, "status": "fixed", "explanation": "Divided by three."}],
        })
        fixed = self.client.post("/api/v1/study/review/", {
            "subject": "algebra", "solution": "3x = 21; x = 7.", "revised_from": attempt.pk,
        }, format="json")
        self.assertEqual(fixed.status_code, 200, fixed.content)
        mistake.refresh_from_db()
        self.assertEqual(mistake.fixed_by_id, fixed.json()["id"])
        self.assertEqual(
            [item["id"] for item in self.client.get("/api/v1/study/mistakes/?progress=open").json()["results"]],
            [another.pk],
        )
        self.assertEqual(self.client.get("/api/v1/study/mistakes/?subject=physics").json()["count"], 0)

    def test_subject_progress_counts_only_own_mistakes_and_prioritizes_repeat_practice(self):
        def work_for(user, subject):
            return StudyWork.objects.create(user=user, subject=subject, feedback={"verdict": "correct"})

        def add(work, message, fixed_by=None):
            return StudyMistake.objects.create(work=work, issue_index=0, message=message, fixed_by=fixed_by)

        algebra_fix = work_for(self.user, "algebra")
        add(work_for(self.user, "algebra"), "Check by substitution.")
        first = add(work_for(self.user, "algebra"), "Divide both sides.")
        add(work_for(self.user, "algebra"), "Divide both sides.")
        add(work_for(self.user, "algebra"), "Expand the brackets.", fixed_by=algebra_fix)
        physics = add(work_for(self.user, "physics"), "Convert the units.")
        add(work_for(self.user, "physics"), "Show the formula.")

        other = get_user_model().objects.create(username="other-progress-learner")
        add(work_for(other, "chemistry"), "Count oxygen atoms.")
        add(work_for(other, "algebra"), "Divide both sides.")

        url = "/api/v1/study/progress/"
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200, response.content)
        data = response.json()
        self.assertEqual(data["next_mistake"]["id"], first.pk)
        self.assertEqual(data["subjects"], [
            {"subject": "algebra", "fixed": 1, "open": 3, "topics": [
                {"message": "Divide both sides.", "count": 2},
                {"message": "Check by substitution.", "count": 1},
            ]},
            {"subject": "physics", "fixed": 0, "open": 2, "topics": [
                {"message": "Convert the units.", "count": 1},
                {"message": "Show the formula.", "count": 1},
            ]},
            {"subject": "chemistry", "fixed": 0, "open": 0, "topics": []},
        ])

        own_mistakes = StudyMistake.objects.filter(work__user=self.user, fixed_by__isnull=True)
        own_mistakes.filter(work__subject="algebra").update(fixed_by=algebra_fix)
        updated = self.client.get(url).json()
        self.assertEqual(updated["subjects"][0], {"subject": "algebra", "fixed": 4, "open": 0, "topics": []})
        self.assertEqual(updated["next_mistake"]["id"], physics.pk)

        own_mistakes.filter(work__subject="physics").update(fixed_by=work_for(self.user, "physics"))
        self.assertIsNone(self.client.get(url).json()["next_mistake"])
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get(url).status_code, 401)

    def test_written_revision_reuses_owner_photo_and_rejects_another_branch(self):
        task = Challenge.objects.get(slug="solve-linear-equation")
        branch = SolutionBranch.objects.create(user=self.user, challenge=task, title="My answer")
        first = SubmissionVersion.objects.create(
            branch=branch, version_number=1, code_or_answer="x = 2", solution_photo=b"\xff\xd8\xff"
        )
        data = {"revised_from": first.pk, "code_or_answer": "x = 6", "keep_previous_photo": True}
        response = self.client.post(f"/api/v1/branches/{branch.pk}/versions/", data, format="json")
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()["revised_from"], first.pk)
        self.assertEqual(response.json()["version_number"], 2)
        photo_url = f"/api/v1/versions/{response.json()['id']}/photo/"
        owner_file = self.client.get(photo_url)
        self.assertEqual(owner_file.content, first.solution_photo)
        self.assertEqual(owner_file["Content-Type"], "image/jpeg")

        other_branch = SolutionBranch.objects.create(user=self.user, challenge=task, title="Another draft")
        response = self.client.post(f"/api/v1/branches/{other_branch.pk}/versions/", data, format="json")
        self.assertEqual(response.status_code, 400)
        other = get_user_model().objects.create(username="revision-photo-viewer")
        self.client.force_authenticate(other)
        self.assertEqual(self.client.get(photo_url).status_code, 404)

    @patch("apps.checks.views.demo_mode", return_value=False)
    @patch("apps.checks.services.request_mentor")
    def test_written_photo_is_private_and_new_versions_cannot_repeat_xp(self, mentor, _demo):
        task = Challenge.objects.get(slug="solve-linear-equation")
        skill = Skill.objects.get(slug="practice-algebra")
        branch = SolutionBranch.objects.create(user=self.user, challenge=task, title="My answer")
        url = f"/api/v1/branches/{branch.pk}/versions/"
        first = self.client.post(url, {"solution_photo": page_photo()}, format="multipart")
        self.assertEqual(first.status_code, 201, first.content)
        self.assertTrue(first.json()["has_solution_photo"])
        self.assertNotIn("solution_photo", first.json())
        self.assertTrue(SubmissionVersion.objects.get(pk=first.json()["id"]).solution_photo)

        mentor.return_value = json.dumps({
            "summary": "Correct.",
            "score": 10,
            "criteria": [
                {"criterion_id": criterion.pk, "passed": True, "comment": "Correct."}
                for criterion in task.criteria.all()
            ],
        })
        review_url = f"/api/v1/versions/{first.json()['id']}/review/"
        first_review = self.client.post(review_url, {}, format="json")
        self.assertEqual(first_review.status_code, 201, first_review.content)
        self.assertEqual(first_review.json()["xp_earned"], 5)
        self.assertEqual(first_review.json()["verdict"], "correct")
        self.assertEqual(len(mentor.call_args.kwargs["images"]), 1)

        other_branch = SolutionBranch.objects.create(user=self.user, challenge=task, title="Another approach")
        latest = self.client.post(
            f"/api/v1/branches/{other_branch.pk}/versions/",
            {"code_or_answer": "A second approach."}, format="json",
        )
        duplicate = self.client.post(f"/api/v1/versions/{latest.json()['id']}/review/", {}, format="json")
        self.assertEqual(duplicate.status_code, 201, duplicate.content)
        self.assertEqual(duplicate.json()["xp_earned"], 0)
        self.assertEqual(UserProfile.objects.get(user=self.user).xp, 5)
        self.assertEqual(LearningReward.objects.get(user=self.user).category_id, skill.category_id)

        other = get_user_model().objects.create(username="photo-viewer")
        self.client.force_authenticate(other)
        self.assertEqual(self.client.get(review_url).status_code, 404)
