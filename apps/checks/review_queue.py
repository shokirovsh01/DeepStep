import logging
from datetime import timedelta
from uuid import uuid4

from django.db import transaction
from django.utils import timezone

from .models import WrittenReviewJob

logger = logging.getLogger(__name__)
QUEUED = "queued"
RUNNING = "running"
FAILED = "failed"
COMPLETE = "complete"
ACTIVE = (QUEUED, RUNNING)
JOB_LIFETIME = timedelta(minutes=6)
LEASE_SECONDS = 125


def is_active(job):
    return bool(job and job.status in ACTIVE and job.deadline > timezone.now())


def publish_review(submission_id, attempt):
    from kombu.exceptions import OperationalError

    from .tasks import review_written_version

    try:
        review_written_version.apply_async(args=(submission_id, str(attempt)), retry=False)
    except OperationalError:
        logger.warning("Could not publish written review %s", submission_id)
        WrittenReviewJob.objects.filter(
            pk=submission_id, attempt=attempt, status=QUEUED,
        ).update(status=FAILED)


def schedule_review(submission_id):
    attempt = uuid4()
    fields = {
        "attempt": attempt, "status": QUEUED,
        "deadline": timezone.now() + JOB_LIFETIME, "lease_until": None,
    }
    job, created = WrittenReviewJob.objects.get_or_create(pk=submission_id, defaults=fields)
    if not created:
        if is_active(job) or job.status == COMPLETE:
            return job
        changed = WrittenReviewJob.objects.filter(
            pk=submission_id, attempt=job.attempt, status=job.status, deadline=job.deadline,
        ).update(**fields)
        if not changed:
            return WrittenReviewJob.objects.get(pk=submission_id)

    transaction.on_commit(lambda: publish_review(submission_id, attempt))
    return WrittenReviewJob.objects.get(pk=submission_id)
