from uuid import uuid4

import uuid
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.conf import settings


class User(AbstractUser):
    last_seen_at = models.DateTimeField(null=True, blank=True)


class CareerProgress(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    routes = models.JSONField(default=dict)
    awards = models.JSONField(default=list)


class CareerProject(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE)
    title = models.CharField(max_length=100)
    summary = models.TextField(max_length=1200)
    language = models.CharField(max_length=32, blank=True)
    source = models.TextField(max_length=16000, blank=True)
    url = models.URLField(max_length=400, blank=True)
    published = models.BooleanField(default=False)
    updated = models.DateTimeField(auto_now=True)


class MentorPreferences(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    mentor = models.CharField(max_length=12, default="lumi")
    memory_enabled = models.BooleanField(default=False)
    goal = models.CharField(max_length=160, blank=True)
    note = models.CharField(max_length=500, blank=True)


class PartnerCard(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    learn = models.CharField(max_length=160)
    teach = models.CharField(max_length=160, blank=True)
    visible = models.BooleanField(default=False)


class LoginIdentity(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="login_identities")
    provider = models.CharField(max_length=16)
    subject = models.CharField(max_length=255)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["provider", "subject"], name="unique_provider_subject"),
            models.UniqueConstraint(fields=["user", "provider"], name="unique_login_provider"),
        ]


class PushDevice(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    endpoint = models.CharField(max_length=2000, unique=True)


class SupportThread(models.Model):
    screenshot = models.BinaryField(null=True, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="support_threads")
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    subject = models.CharField(max_length=120)
    closed = models.BooleanField(default=False, db_default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)


class SupportMessage(models.Model):
    voice_pcm = models.BinaryField(null=True)
    voice_seconds = models.PositiveSmallIntegerField(default=0)
    reply_to = models.ForeignKey("self", null=True, on_delete=models.SET_NULL, related_name="+")
    reactions = models.JSONField(default=dict, blank=True)
    pinned = models.BooleanField(default=False)
    interaction_at = models.DateTimeField(null=True, db_index=True)
    thread = models.ForeignKey(SupportThread, on_delete=models.CASCADE, related_name="messages")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    body = models.TextField(max_length=2000)
    request_id = models.UUIDField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=("thread", "author", "request_id"),
                                               name="unique_support_message_request")]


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
    url = models.CharField(max_length=250, blank=True, default="", db_default="")
    kind = models.CharField(max_length=20, blank=True, default="", db_default="")
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        constraints = [models.UniqueConstraint(
            fields=("user", "url", "kind"), condition=models.Q(is_read=False, kind__in=("group_chat", "group_board")),
            name="notification_unread_group_activity",
        )]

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



class Orbit(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    state = models.JSONField(default=dict)
    version = models.PositiveIntegerField(default=0)


class Friendship(models.Model):
    workspace = models.JSONField(default=dict, blank=True)
    low_read = models.PositiveBigIntegerField(default=0)
    high_read = models.PositiveBigIntegerField(default=0)
    low = models.ForeignKey(User, on_delete=models.CASCADE, related_name="+")
    high = models.ForeignKey(User, on_delete=models.CASCADE, related_name="+")
    from_low = models.BooleanField()
    status = models.CharField(max_length=10, default="pending")
    changed = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["low", "high"], name="unique_friend_pair"),
            models.CheckConstraint(condition=models.Q(low__lt=models.F("high")), name="ordered_friend_pair"),
        ]



class DirectMessage(models.Model):
    voice_pcm = models.BinaryField(null=True)
    voice_seconds = models.PositiveSmallIntegerField(default=0)
    reply_to = models.ForeignKey("self", null=True, on_delete=models.SET_NULL, related_name="+")
    reactions = models.JSONField(default=dict, blank=True)
    pinned = models.BooleanField(default=False)
    interaction_at = models.DateTimeField(null=True, db_index=True)
    thread = models.ForeignKey(Friendship, on_delete=models.CASCADE, related_name="messages")
    author = models.ForeignKey(User, on_delete=models.CASCADE)
    body = models.TextField(max_length=2000)
    request_id = models.UUIDField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=("thread", "author", "request_id"),
                                               name="unique_direct_message_request")]


class Clan(models.Model):
    title = models.CharField(max_length=40, unique=True)
    emblem = models.CharField(max_length=12)
    owner = models.ForeignKey(User, on_delete=models.CASCADE)
    invites = models.ManyToManyField(User, related_name="clan_invites")


class AllianceBase(models.Model):
    clan = models.OneToOneField(Clan, on_delete=models.CASCADE)
    version = models.PositiveIntegerField(default=0)
    state = models.JSONField(default=dict)


class StationVisit(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    sector = models.PositiveSmallIntegerField()
    deck = models.CharField(max_length=16)
    theme = models.CharField(max_length=16, default="aurora")
    signal = models.CharField(max_length=16, default="")
    seen = models.PositiveBigIntegerField()


class Campaign(models.Model):
    week = models.PositiveBigIntegerField(primary_key=True)
    state = models.JSONField(default=dict)
    version = models.PositiveIntegerField(default=0)


class Influence(models.Model):
    attempt = models.OneToOneField("tasks.QuizAttempt", on_delete=models.CASCADE)
    clan = models.ForeignKey("Clan", on_delete=models.CASCADE)
    sector = models.PositiveSmallIntegerField()
    week = models.PositiveBigIntegerField(db_index=True)
    points = models.PositiveIntegerField()


class ColonyEvent(models.Model):
    clan = models.ForeignKey(Clan, on_delete=models.CASCADE)
    player = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    day = models.DateField()
    slot = models.PositiveSmallIntegerField()
    ore = models.IntegerField()
    points = models.PositiveIntegerField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["player", "day", "slot"], condition=models.Q(slot__lt=3), name="unique_daily_trip"),
            models.UniqueConstraint(fields=["clan", "day", "slot"], condition=models.Q(slot__gte=3), name="unique_weekly_build"),
        ]


class ClanSeat(models.Model):
    clan = models.ForeignKey(Clan, related_name="seats", on_delete=models.CASCADE)
    user = models.OneToOneField(User, related_name="clan_seat", on_delete=models.CASCADE)
    baseline = models.PositiveIntegerField()


class SocialTopic(models.Model):
    author = models.ForeignKey(User, on_delete=models.CASCADE)
    group = models.ForeignKey("tasks.StudyGroup", null=True, on_delete=models.CASCADE)
    kind = models.CharField(max_length=16)
    title = models.CharField(max_length=100)
    text = models.TextField(max_length=2000)
    options = models.JSONField(default=list)
    starts = models.DateTimeField(null=True)
    participants = models.ManyToManyField(User, related_name="social_topics")
    playing = models.BooleanField(default=False)
    position = models.FloatField(default=0)
    changed = models.DateTimeField(auto_now=True)
    created = models.DateTimeField(auto_now_add=True)


class SocialReply(models.Model):
    topic = models.ForeignKey(SocialTopic, on_delete=models.CASCADE, related_name="replies")
    author = models.ForeignKey(User, on_delete=models.CASCADE)
    text = models.TextField(max_length=1000)
    created = models.DateTimeField(auto_now_add=True)


class SocialVote(models.Model):
    topic = models.ForeignKey(SocialTopic, on_delete=models.CASCADE, related_name="votes")
    voter = models.ForeignKey(User, on_delete=models.CASCADE)
    choice = models.PositiveSmallIntegerField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["topic","voter"], name="social_single_vote")]


class SocialFollow(models.Model):
    follower = models.ForeignKey(User, on_delete=models.CASCADE, related_name="social_follows")
    target = models.ForeignKey(User, on_delete=models.CASCADE, related_name="social_followers")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["follower","target"], name="unique_social_follow")]


class Championship(models.Model):
    month = models.DateField(unique=True)
    seats = models.PositiveIntegerField(default=0)


class Contestant(models.Model):
    season = models.ForeignKey(Championship, on_delete=models.CASCADE)
    player = models.ForeignKey(User, on_delete=models.CASCADE)
    division = models.PositiveSmallIntegerField(default=0)
    school = models.CharField(max_length=80, blank=True)
    city = models.CharField(max_length=60, blank=True)
    region = models.CharField(max_length=60, blank=True)
    seat = models.PositiveIntegerField(null=True)
    exam = models.PositiveSmallIntegerField(null=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["season", "player"], name="one_championship_entry"),
            models.UniqueConstraint(fields=["season", "seat"], name="one_championship_seat"),
        ]


class LeagueEntry(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="league_entries")
    week = models.DateField()
    team = models.ForeignKey(Clan, null=True, on_delete=models.SET_NULL)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "week"], name="one_league_per_week")]


class StudyChannel(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="owned_channels")
    title = models.CharField(max_length=80)
    description = models.CharField(max_length=400, blank=True)
    subscribers = models.ManyToManyField(User, related_name="channel_subscriptions", blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["owner","title"], name="channel_owner_title")]


class ChannelPost(models.Model):
    channel = models.ForeignKey(StudyChannel, on_delete=models.CASCADE, related_name="posts")
    body = models.TextField(max_length=4000)
    created_at = models.DateTimeField(auto_now_add=True)
    request_id = models.UUIDField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["channel","request_id"], name="channel_post_request")]


class ApiFailure(models.Model):
    day = models.DateField(db_index=True)
    method = models.CharField(max_length=8)
    route = models.CharField(max_length=255)
    status = models.PositiveSmallIntegerField()
    hits = models.PositiveBigIntegerField(default=1)
    last_seen = models.DateTimeField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["day", "method", "route", "status"], name="ds_failure_bucket")
        ]


class ServicePause(models.Model):
    enabled = models.BooleanField(default=True)
    service = models.CharField(primary_key=True, max_length=20)
    until = models.DateTimeField(null=True)
    changed_at = models.DateTimeField(auto_now=True)


class MicroCourse(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE)
    code = models.UUIDField(default=uuid.uuid4, unique=True)
    title = models.CharField(max_length=100)
    lessons = models.JSONField()
    published = models.BooleanField(default=False)


class CourseSeat(models.Model):
    course = models.ForeignKey(MicroCourse, on_delete=models.CASCADE)
    learner = models.ForeignKey(User, on_delete=models.CASCADE)
    completed = models.PositiveIntegerField(default=0)

    class Meta:
        unique_together = ("course", "learner")

class TrialPlan(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    tier = models.CharField(max_length=8)
    ends = models.DateTimeField()
    grant = models.UUIDField(unique=True)


class TrialEvent(models.Model):
    key = models.UUIDField(primary_key=True)
    actor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="+")
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    operation = models.JSONField()
    created = models.DateTimeField(auto_now_add=True)


class CloudProject(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE)
    title = models.CharField(max_length=80)
    revision = models.PositiveIntegerField(default=0)


class CloudSnapshot(models.Model):
    project = models.ForeignKey(CloudProject, on_delete=models.CASCADE, related_name="versions")
    number = models.PositiveIntegerField()
    text = models.TextField()
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("project", "number")


class SecondFactor(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    secret = models.TextField(blank=True)
    backups = models.JSONField(default=list)
    counter = models.BigIntegerField(default=0)
    revision = models.PositiveIntegerField(default=0)


class DeviceLogin(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4)
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    created = models.DateTimeField(auto_now_add=True)
    seen = models.DateTimeField(auto_now_add=True)
    expires = models.DateTimeField()
    agent = models.CharField(max_length=256)
    method = models.CharField(max_length=30)
    revoked = models.BooleanField(default=False)
    success = models.BooleanField(default=True)


class InterviewAttempt(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    key = models.UUIDField()
    created = models.DateTimeField(auto_now_add=True)
    route = models.CharField(max_length=12)
    level = models.PositiveSmallIntegerField()
    answers = models.JSONField()
    source = models.TextField()
    checks = models.JSONField()
    elapsed = models.PositiveIntegerField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user","key"], name="interview_user_key")]


class CompanySprint(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4)
    owner = models.ForeignKey(User, on_delete=models.CASCADE)
    team = models.ForeignKey("tasks.StudyGroup", null=True, on_delete=models.CASCADE)
    name = models.CharField(max_length=90)
    created = models.DateTimeField(auto_now_add=True)
    deadline = models.DateTimeField()
    closed = models.DateTimeField(null=True)
    tickets = models.JSONField(default=list)
    revision = models.PositiveIntegerField(default=1)


class HostedSite(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    owner = models.ForeignKey(User, on_delete=models.CASCADE)
    title = models.CharField(max_length=80)
    files = models.JSONField()
    previous = models.JSONField(null=True)
    published = models.BooleanField(default=True)
    revision = models.PositiveIntegerField(default=1)
    updated = models.DateTimeField(auto_now=True)


class Voyage(models.Model):
    room = models.OneToOneField(Friendship, on_delete=models.CASCADE)
    version = models.PositiveIntegerField(default=0)
    state = models.JSONField(default=dict)
    history = models.JSONField(default=list)
    updated = models.DateTimeField(auto_now=True)
