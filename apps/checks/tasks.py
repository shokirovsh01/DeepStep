import logging
from datetime import timedelta
from math import ceil

from django.db.models import Q
from django.utils import timezone

from apps.submissions.models import SubmissionVersion
from server.celery import app

from .models import WrittenReviewJob
from .review_queue import COMPLETE, FAILED, LEASE_SECONDS, QUEUED, RUNNING, is_active
from .services import evaluate_submission

logger = logging.getLogger(__name__)


@app.task(
    bind=True, ignore_result=True, acks_late=True, reject_on_worker_lost=True,
    soft_time_limit=100, time_limit=115, max_retries=3,
)
def review_written_version(self, submission_id, attempt):
    now = timezone.now()
    jobs = WrittenReviewJob.objects.filter(pk=submission_id, attempt=attempt)
    lease = now + timedelta(seconds=LEASE_SECONDS)
    claimed = jobs.filter(deadline__gt=now).filter(
        Q(status=QUEUED) | Q(status=RUNNING, lease_until__lte=now)
    ).update(status=RUNNING, lease_until=lease)
    if not claimed:
        current = jobs.first()
        if is_active(current) and current.status == RUNNING and current.lease_until > now:
            wait = ceil((current.lease_until - now).total_seconds()) + 1
            if now + timedelta(seconds=wait) < current.deadline:
                raise self.retry(countdown=wait)
        return

    try:
        submission = SubmissionVersion.objects.select_related("branch__challenge").get(pk=submission_id)
        review, _ = evaluate_submission(submission)
    except Exception:
        logger.exception("Written review %s failed", submission_id)
        review = None

    jobs.filter(status=RUNNING, lease_until=lease).update(
        status=COMPLETE if review is not None else FAILED, lease_until=None,
    )
