import json
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import override_settings
from django.utils import timezone
from kombu.exceptions import OperationalError
from rest_framework.test import APITestCase

from apps.accounts.models import UserProfile
from apps.submissions.models import SolutionBranch, SubmissionVersion
from apps.tasks.models import Challenge

from .models import AIReview, WrittenReviewJob
from .tasks import review_written_version


@override_settings(ASYNC_REVIEWS=True)
@patch("apps.checks.views.demo_mode", return_value=False)
@patch("apps.checks.views.mentor_api_key", return_value="configured")
class WrittenReviewQueueTests(APITestCase):
    def setUp(self):
        users = get_user_model().objects
        self.owner = users.create_user(username="queue-owner")
        self.other = users.create_user(username="queue-other")
        self.client.force_authenticate(self.owner)
        challenge = Challenge.objects.get(slug="solve-linear-equation")
        branch = SolutionBranch.objects.create(
            user=self.owner, challenge=challenge, title="My review", is_public=True,
        )
        self.version = SubmissionVersion.objects.create(
            branch=branch, version_number=1, code_or_answer="x − 2 = 4, therefore x = 6",
        )
        self.url = f"/api/v1/versions/{self.version.pk}/review/"
        criteria = list(challenge.criteria.all())
        self.feedback = json.dumps({
            "summary": "Correct result and calculation.",
            "score": sum(item.max_score for item in criteria),
            "criteria": [
                {"criterion_id": item.pk, "passed": True, "comment": "Correct."}
                for item in criteria
            ],
        })

    @patch("apps.checks.tasks.review_written_version.apply_async")
    @patch("apps.checks.services.request_mentor")
    def test_queue_polling_ownership_and_worker_delivery(self, mentor, publish, _key, _demo):
        with self.captureOnCommitCallbacks(execute=True):
            first = self.client.post(self.url, {}, format="json")
        self.assertEqual(first.status_code, 202)
        self.assertEqual(self.client.get(self.url).json()["status"], "queued")
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.client.post(self.url, {}, format="json").status_code, 202)
        publish.assert_called_once()
        mentor.assert_not_called()

        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(self.url).status_code, 404)
        self.assertEqual(self.client.post(self.url, {}, format="json").status_code, 404)
        self.client.force_authenticate(self.owner)

        args = publish.call_args.kwargs["args"]
        self.assertEqual(args[0], self.version.pk)
        mentor.return_value = self.feedback
        self.assertTrue(review_written_version.apply(args=args, throw=True).successful())
        self.assertTrue(review_written_version.apply(args=args, throw=True).successful())

        result = self.client.get(self.url)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["xp_earned"], 5)
        self.assertEqual(UserProfile.objects.get(user=self.owner).xp, 5)
        self.assertEqual(AIReview.objects.filter(submission=self.version).count(), 1)
        mentor.assert_called_once()

    @patch("apps.checks.tasks.review_written_version.apply_async", side_effect=OperationalError("Broker closed"))
    def test_broker_failure_can_be_retried_with_a_new_attempt(self, publish, _key, _demo):
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.client.post(self.url, {}, format="json").status_code, 202)
        self.assertEqual(self.client.get(self.url).status_code, 503)
        first = WrittenReviewJob.objects.get(pk=self.version.pk)
        self.assertEqual(first.status, "failed")

        publish.side_effect = None
        with self.captureOnCommitCallbacks(execute=True):
            reply = self.client.post(self.url, {}, format="json")
        self.assertEqual(reply.status_code, 202)
        second = WrittenReviewJob.objects.get(pk=self.version.pk)
        self.assertNotEqual(first.attempt, second.attempt)
        with patch("apps.checks.tasks.evaluate_submission") as evaluate:
            review_written_version.apply(args=(self.version.pk, str(first.attempt)), throw=True)
            evaluate.assert_not_called()
        self.assertEqual(self.client.get(self.url).json()["status"], "queued")

    @patch("apps.checks.tasks.review_written_version.apply_async")
    def test_expired_job_can_be_replaced(self, publish, _key, _demo):
        with self.captureOnCommitCallbacks(execute=True):
            self.client.post(self.url, {}, format="json")
        WrittenReviewJob.objects.filter(pk=self.version.pk).update(deadline=timezone.now())
        self.assertEqual(self.client.get(self.url).status_code, 503)
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.client.post(self.url, {}, format="json").status_code, 202)
        self.assertEqual(publish.call_count, 2)
