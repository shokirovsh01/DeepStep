from django.conf import settings
from django.db import models

from apps.submissions.models import SubmissionVersion
from apps.tasks.models import EvaluationCriterion


class AIReview(models.Model):
    submission = models.ForeignKey(
        SubmissionVersion, on_delete=models.CASCADE, related_name="reviews"
    )
    is_final = models.BooleanField(default=False)
    summary = models.TextField()
    verdict = models.CharField(max_length=12, blank=True)
    strengths = models.TextField(blank=True)
    improvements = models.TextField(blank=True)
    next_step_hint = models.TextField(blank=True)
    score = models.PositiveSmallIntegerField(null=True, blank=True)
    xp_earned = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["submission"],
                condition=models.Q(is_final=True),
                name="unique_final_review_per_submission",
            )
        ]

    def __str__(self):
        return f"Review of {self.submission} (score={self.score})"


class WrittenReviewJob(models.Model):
    submission = models.OneToOneField(SubmissionVersion, on_delete=models.CASCADE, primary_key=True)
    attempt = models.UUIDField()
    status = models.CharField(max_length=8)
    deadline = models.DateTimeField()
    lease_until = models.DateTimeField(null=True)


class CriterionFeedback(models.Model):
    review = models.ForeignKey(
        AIReview, on_delete=models.CASCADE, related_name="criterion_feedbacks"
    )
    criterion = models.ForeignKey(
        EvaluationCriterion, on_delete=models.CASCADE, related_name="feedbacks"
    )
    passed = models.BooleanField(default=False)
    comment = models.TextField(blank=True)

    def __str__(self):
        return f"{self.criterion.title}: {'passed' if self.passed else 'failed'}"


class StudyWork(models.Model):
    SUBJECTS = ("algebra", "physics", "chemistry")

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    subject = models.CharField(max_length=12, choices=[(value, value) for value in SUBJECTS])
    task = models.TextField(blank=True)
    solution = models.TextField(blank=True)
    task_photo = models.BinaryField(blank=True, null=True)
    solution_photo = models.BinaryField(blank=True, null=True)
    feedback = models.JSONField()
    revised_from = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True)
    practice_mistake = models.ForeignKey("StudyMistake", on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at", "-pk")
        indexes = [models.Index(fields=["user", "-created_at"], name="study_work_user_recent")]


class StudyMistake(models.Model):
    work = models.ForeignKey(StudyWork, on_delete=models.CASCADE, related_name="mistakes")
    issue_index = models.PositiveSmallIntegerField()
    message = models.CharField(max_length=2000)
    fixed_by = models.ForeignKey(
        StudyWork, on_delete=models.SET_NULL, null=True, blank=True, related_name="resolved_mistakes",
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["work", "issue_index"], name="unique_study_work_mistake"),
        ]


class StudyTraining(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user"], condition=models.Q(finished_at__isnull=True), name="one_active_study_training",
            ),
        ]


class StudyTrainingStep(models.Model):
    training = models.ForeignKey(StudyTraining, on_delete=models.CASCADE, related_name="steps")
    mistake = models.ForeignKey(StudyMistake, on_delete=models.CASCADE)
    position = models.PositiveSmallIntegerField()
    task = models.TextField(blank=True)
    answer = models.ForeignKey(StudyWork, on_delete=models.SET_NULL, null=True, blank=True)
    skipped = models.BooleanField(default=False)

    class Meta:
        ordering = ("position",)
        constraints = [
            models.UniqueConstraint(fields=["training", "position"], name="unique_study_training_position"),
        ]


class AssistantThread(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    title = models.CharField(max_length=100, blank=True)
    turn_count = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-updated_at", "-pk")
        constraints = [
            models.UniqueConstraint(fields=["user"], condition=models.Q(turn_count=0), name="one_empty_assistant_thread"),
        ]


class AssistantTurn(models.Model):
    thread = models.ForeignKey(AssistantThread, on_delete=models.CASCADE, related_name="turns")
    request_id = models.UUIDField()
    question = models.TextField()
    answer = models.TextField()
    attachment_name = models.CharField(max_length=255, blank=True)
    attachment_text = models.TextField(blank=True)
    attachment_image = models.BinaryField(null=True, blank=True)

    class Meta:
        ordering = ("pk",)
        constraints = [
            models.UniqueConstraint(fields=["thread", "request_id"], name="unique_assistant_turn_request"),
        ]
