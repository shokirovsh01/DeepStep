from django.contrib.auth.models import AbstractUser
from django.db import models
from django.conf import settings


class User(AbstractUser):
    pass


class PortfolioEntry(models.Model):
    work = models.OneToOneField("checks.StudyWork", on_delete=models.CASCADE, related_name="portfolio_entry")
    title = models.CharField(max_length=120)
    caption = models.CharField(max_length=500, blank=True)
    include_previous = models.BooleanField(default=False)
    published_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-published_at", "-pk")


class UserProfile(models.Model):
    LANGUAGE_CHOICES = [
        ("ru", "Russian"),
        ("en", "English"),
        ("tg", "TG"),
    ]

    THEME_CHOICES = [
        ("light", "Light"),
        ("dark", "Dark"),
        ("system", "System"),
    ]

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="profile")
    bio = models.TextField(blank=True)
    show_bio = models.BooleanField(default=False)
    avatar = models.ImageField(upload_to="avatars/", blank=True, null=True)
    xp = models.PositiveIntegerField(default=0)
    case_points_spent = models.PositiveIntegerField(default=0)
    case_xp_spent = models.PositiveIntegerField(default=0)
    active_title = models.CharField(max_length=30, blank=True)
    active_badge = models.CharField(max_length=30, blank=True)
    language = models.CharField(max_length=2, choices=LANGUAGE_CHOICES, default="ru")
    theme = models.CharField(max_length=6, choices=THEME_CHOICES, default="system")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Profile of {self.user.username}"


class TitleUnlock(models.Model):
    profile = models.ForeignKey(UserProfile, on_delete=models.CASCADE, related_name="titles")
    code = models.CharField(max_length=30)
    request_id = models.UUIDField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["profile", "code"], name="unique_profile_title"),
            models.UniqueConstraint(fields=["profile", "request_id"], name="unique_title_case_request"),
        ]


class TitleCaseOpening(models.Model):
    profile = models.ForeignKey(UserProfile, on_delete=models.CASCADE, related_name="case_openings")
    request_id = models.UUIDField()
    code = models.CharField(max_length=30)
    duplicate = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["profile", "request_id"], name="unique_title_case_opening"),
        ]


class Note(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notes"
    )
    title = models.CharField(max_length=200)
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return f"{self.user.username}: {self.title}"


class Notification(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications"
    )
    title = models.CharField(max_length=200)
    message = models.TextField()
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Notification for {self.user.username}: {self.title}"


class LearningBookmark(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    kind = models.CharField(max_length=9, choices=[("challenge", "Challenge"), ("review", "Study review")])
    target = models.CharField(max_length=200)
    label = models.CharField(max_length=140, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        constraints = [
            models.UniqueConstraint(fields=["user", "kind", "target"], name="unique_learning_bookmark")
        ]


class LearningGoal(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    category = models.ForeignKey("skills.SkillCategory", on_delete=models.CASCADE)
    target = models.PositiveSmallIntegerField(default=5)
    started_at = models.DateTimeField(auto_now_add=True)


