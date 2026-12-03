from django.conf import settings
from django.db import DatabaseError, connection
from rest_framework import status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.submissions.models import SubmissionVersion

from .models import AIReview, WrittenReviewJob
from .serializers import AIReviewSerializer, HealthCheckSerializer
from .review_queue import COMPLETE, is_active, schedule_review
from .services import demo_mode, evaluate_submission, find_review, mentor_api_key


class HealthCheckView(GenericAPIView):
    serializer_class = HealthCheckSerializer
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
        except DatabaseError:
            return Response({"status": "unavailable", "project": "DeepStep"}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response({"status": "ok", "project": "DeepStep"})


class SubmissionReviewView(GenericAPIView):
    queryset = AIReview.objects.all()
    serializer_class = AIReviewSerializer
    permission_classes = [IsAuthenticated]

    def get_submission(self, version_id):
        try:
            return SubmissionVersion.objects.select_related("branch").get(
                pk=version_id
            )
        except SubmissionVersion.DoesNotExist:
            return None

    def get(self, request, version_id):
        submission = self.get_submission(version_id)
        if submission is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        if submission.branch.user_id != request.user.id and (
            not submission.branch.is_public or submission.solution_photo
        ):
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        review = find_review(submission)
        if review is None:
            if settings.ASYNC_REVIEWS and submission.branch.user_id == request.user.id:
                job = WrittenReviewJob.objects.filter(pk=submission.pk).first()
                if job:
                    return self.job_response(submission, job)
            return Response({"detail": "Review not found."}, status=status.HTTP_404_NOT_FOUND)

        return Response(AIReviewSerializer(review).data)

    def post(self, request, version_id):
        submission = self.get_submission(version_id)
        if submission is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        if submission.branch.user_id != request.user.id:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        if demo_mode():
            existing = find_review(submission)
            if existing is not None:
                return Response(AIReviewSerializer(existing).data)
            return Response({"status": "demo", "score": None})

        if settings.ASYNC_REVIEWS:
            existing = find_review(submission)
            if existing is not None:
                return Response(AIReviewSerializer(existing).data)
            if not mentor_api_key():
                return self.unavailable()
            return self.job_response(submission, schedule_review(submission.pk))

        review, created = evaluate_submission(submission)
        if review is None:
            return self.unavailable()

        return Response(
            AIReviewSerializer(review).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    @staticmethod
    def unavailable():
        return Response(
            {"code": "review_unavailable", "detail": "AI review is unavailable. Try again."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    def job_response(self, submission, job):
        if is_active(job):
            return Response({"status": job.status, "expires_at": job.deadline}, status=status.HTTP_202_ACCEPTED)
        if job.status == COMPLETE:
            existing = find_review(submission)
            if existing:
                return Response(AIReviewSerializer(existing).data)
        return self.unavailable()
