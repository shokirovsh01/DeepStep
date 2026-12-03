from django.conf import settings
from django.db import models

from apps.tasks.models import Challenge


class SolutionBranch(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="branches"
    )
    challenge = models.ForeignKey(
        Challenge, on_delete=models.CASCADE, related_name="branches"
    )
    title = models.CharField(max_length=200)
    approach_summary = models.TextField(blank=True)
    is_public = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.user.username} / {self.challenge.title} / {self.title}"


class SubmissionVersion(models.Model):
    STATUS_CHOICES = [
        ("draft", "Draft"),
        ("submitted", "Submitted"),
        ("reviewed", "Reviewed"),
    ]

    branch = models.ForeignKey(
        SolutionBranch, on_delete=models.CASCADE, related_name="versions"
    )
    revised_from = models.ForeignKey(
        "self", on_delete=models.SET_NULL, related_name="revisions", null=True, blank=True
    )
    version_number = models.PositiveIntegerField()
    code_or_answer = models.TextField(blank=True)
    solution_photo = models.BinaryField(blank=True, null=True, editable=False)
    notes = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default="submitted")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["branch", "version_number"],
                name="unique_branch_version_number",
            )
        ]

class BranchComment(models.Model):
    branch = models.ForeignKey(
        SolutionBranch, on_delete=models.CASCADE, related_name="comments"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="branch_comments"
    )
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Comment by {self.user.username} on {self.branch.title}"


class BranchLike(models.Model):
    branch = models.ForeignKey(
        SolutionBranch, on_delete=models.CASCADE, related_name="likes"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="branch_likes"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["branch", "user"], name="unique_branch_like"
            )
        ]

    def __str__(self):
        return f"Like by {self.user.username} on {self.branch.title}"

