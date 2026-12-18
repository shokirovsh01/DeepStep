from uuid import uuid4

from django.conf import settings
from django.db import models

from apps.skills.models import Skill, SkillCategory


class Challenge(models.Model):
    DIFFICULTY_CHOICES = [
        ("easy", "Easy"),
        ("medium", "Medium"),
        ("hard", "Hard"),
    ]

    title = models.CharField(max_length=200)
    slug = models.SlugField(unique=True)
    description = models.TextField()
    difficulty = models.CharField(
        max_length=6, choices=DIFFICULTY_CHOICES, default="easy"
    )
    skills = models.ManyToManyField(Skill, related_name="challenges", blank=True)
    is_published = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.title


class EvaluationCriterion(models.Model):
    challenge = models.ForeignKey(
        Challenge, on_delete=models.CASCADE, related_name="criteria"
    )
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    max_score = models.PositiveSmallIntegerField(default=10)

    def __str__(self):
        return f"{self.challenge.title}: {self.title}"


class QuizQuestion(models.Model):
    category = models.ForeignKey(
        SkillCategory, on_delete=models.CASCADE, related_name="quiz_questions"
    )
    prompt = models.CharField(max_length=950)
    option_a = models.CharField(max_length=200)
    option_b = models.CharField(max_length=200)
    option_c = models.CharField(max_length=200)
    option_d = models.CharField(max_length=200)
    correct_index = models.PositiveSmallIntegerField(choices=list(enumerate("ABCD")))
    explanation = models.TextField()
    is_published = models.BooleanField(default=True)
    difficulty = models.PositiveSmallIntegerField(default=2, choices=[(1, "Basic"), (2, "Standard"), (3, "Advanced")])
    verified_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)

    @property
    def verified(self):
        return self.verified_by_id is not None

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["category", "prompt"], name="unique_quiz_prompt_in_category"
            ),
            models.CheckConstraint(
                condition=models.Q(correct_index__in=[0, 1, 2, 3]),
                name="quiz_correct_index_in_options",
            ),
        ]

    @property
    def options(self):
        return [self.option_a, self.option_b, self.option_c, self.option_d]

    def __str__(self):
        return self.prompt


class QuizAttempt(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    category = models.ForeignKey(SkillCategory, on_delete=models.CASCADE)
    round_key = models.CharField(max_length=64)
    feedback = models.JSONField()
    xp_earned = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        constraints = [
            models.UniqueConstraint(fields=["user", "round_key"], name="unique_user_quiz_round")
        ]


class LearningReward(models.Model):
    QUIZ = "quiz"
    WRITTEN = "written"
    DAILY = "daily"
    SOURCES = [(QUIZ, "Quiz question"), (WRITTEN, "Written challenge"), (DAILY, "Daily quiz")]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="learning_rewards")
    category = models.ForeignKey(SkillCategory, on_delete=models.SET_NULL, null=True, blank=True)
    source = models.CharField(max_length=7, choices=SOURCES)
    object_id = models.PositiveBigIntegerField()
    points = models.PositiveSmallIntegerField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "source", "object_id"], name="unique_learning_reward")
        ]


class GameDuel(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    host = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="hosted_duels")
    guest = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="joined_duels", null=True, blank=True,
    )
    board = models.CharField(max_length=9, default=".........")
    updated_at = models.DateTimeField(auto_now=True)



class ChessMatch(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    host = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="hosted_chess_matches")
    guest = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="joined_chess_matches", null=True, blank=True,
    )
    invited_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
                                     related_name="chess_invites", null=True, blank=True)
    fen = models.CharField(max_length=120, default="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")
    moves = models.JSONField(default=list, blank=True)
    revision = models.PositiveIntegerField(default=0)
    result = models.CharField(max_length=4, blank=True, default="")
    reason = models.CharField(max_length=32, blank=True, default="")
    can_claim_draw = models.BooleanField(default=False)
    time_control = models.PositiveIntegerField(default=0)
    white_ms = models.PositiveIntegerField(default=0)
    black_ms = models.PositiveIntegerField(default=0)
    turn_started_at = models.DateTimeField(null=True, blank=True)
    rematch_requested = models.CharField(max_length=1, blank=True, default="", db_default="")
    rematch = models.OneToOneField("self", on_delete=models.SET_NULL, null=True, blank=True,
                                 related_name="previous_match")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(guest__isnull=True) | ~models.Q(host=models.F("guest")),
                name="chess_match_distinct_players",
            ),
        ]


class PracticeSet(models.Model):
    AI = "ai"
    EXAM = "exam"
    SHARED = "shared"
    SPRINT = "sprint"
    ASSESSMENT = "assess"
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    kind = models.CharField(max_length=6, choices=[(AI, "AI quiz"), (EXAM, "Exam"), (SHARED, "Shared quiz"), (SPRINT, "Study sprint"), (ASSESSMENT, "Assessment")])
    title = models.CharField(max_length=300)
    questions = models.JSONField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class PracticeAttempt(models.Model):
    practice = models.ForeignKey(PracticeSet, on_delete=models.CASCADE, related_name="attempts")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    answers = models.JSONField(default=list)
    revision = models.PositiveIntegerField(default=0)
    deadline = models.DateTimeField(null=True)
    finished_at = models.DateTimeField(null=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["practice", "user"], name="unique_practice_attempt")
        ]


class QuestionReport(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    bank_question = models.ForeignKey(QuizQuestion, null=True, on_delete=models.SET_NULL)
    source_key = models.CharField(max_length=60)
    question = models.JSONField()
    comment = models.TextField()
    resolution = models.TextField(blank=True)
    resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["resolved", "-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "source_key"], name="unique_question_report")
        ]


class RecallCard(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    source = models.CharField(max_length=64, null=True, blank=True)
    topic = models.CharField(max_length=120)
    prompt = models.CharField(max_length=500)
    answer = models.TextField()
    due_on = models.DateField()
    level = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["due_on", "pk"]
        constraints = [
            models.UniqueConstraint(fields=["user", "source"], name="unique_recall_card_source")
        ]


class RecallReview(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    card_id = models.PositiveBigIntegerField()
    day = models.DateField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "day", "card_id"], name="unique_recall_review_day"),
        ]


class StudyGroup(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="owned_study_groups")
    title = models.CharField(max_length=120)
    members = models.ManyToManyField(settings.AUTH_USER_MODEL, related_name="joined_study_groups", blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class GroupMessage(models.Model):
    voice_pcm = models.BinaryField(null=True)
    voice_seconds = models.PositiveSmallIntegerField(default=0)
    reply_to = models.ForeignKey("self", null=True, on_delete=models.SET_NULL, related_name="+")
    reactions = models.JSONField(default=dict, blank=True)
    pinned = models.BooleanField(default=False)
    interaction_at = models.DateTimeField(null=True, db_index=True)
    group = models.ForeignKey(StudyGroup, on_delete=models.CASCADE, related_name="chat_messages")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    body = models.TextField(max_length=2000)
    request_id = models.UUIDField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=("group", "author", "request_id"),
                                               name="unique_group_message_request")]


class Assessment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    group = models.ForeignKey(StudyGroup, on_delete=models.CASCADE, related_name="assessments")
    title = models.CharField(max_length=120)
    variant_a = models.OneToOneField(PracticeSet, on_delete=models.CASCADE, related_name="assessment_a")
    variant_b = models.OneToOneField(PracticeSet, on_delete=models.CASCADE, related_name="assessment_b")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at", "-pk")


class BoardItem(models.Model):
    group = models.ForeignKey(StudyGroup, on_delete=models.CASCADE, related_name="board_items")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    request_id = models.UUIDField()
    points = models.JSONField(default=list)
    message = models.CharField(max_length=500, blank=True)
    on_stroke = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True)

    class Meta:
        ordering = ("id",)
        constraints = [models.UniqueConstraint(fields=["group", "author", "request_id"], name="unique_group_board_item")]


class GroupAssignment(models.Model):
    group = models.ForeignKey(StudyGroup, related_name="assignments", on_delete=models.CASCADE)
    practice = models.ForeignKey(PracticeSet, on_delete=models.CASCADE)
    assigned_at = models.DateTimeField(auto_now_add=True)
    deadline = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-assigned_at"]
        constraints = [
            models.UniqueConstraint(fields=["group", "practice"], name="unique_group_assignment")
        ]


class HomeworkItem(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="homework")
    title = models.CharField(max_length=140)
    subject = models.CharField(max_length=80)
    due_on = models.DateField()
    done = models.BooleanField(default=False)
    draft = models.TextField(blank=True)
    destination = models.CharField(max_length=160, blank=True)

    class Meta:
        ordering = ("due_on", "pk")
        indexes = [models.Index(fields=["user", "due_on"], name="homework_user_due")]


class StudyPlan(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    subject = models.CharField(max_length=120)
    exam_date = models.DateField()
    topics = models.JSONField()
    completed = models.JSONField(default=list)


class WorksheetState(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    revision = models.PositiveIntegerField(default=0)
    data = models.JSONField(default=dict)


class PracticeDraft(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    target = models.SlugField(max_length=100)
    text = models.TextField(blank=True)
    strokes = models.JSONField(default=list)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "target"], name="unique_user_practice_draft")
        ]


class AssignmentFeedback(models.Model):
    assignment = models.ForeignKey(GroupAssignment, on_delete=models.CASCADE, related_name="comments")
    learner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    message = models.TextField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["assignment", "learner"], name="unique_group_assignment_feedback")
        ]


class PeerRequest(models.Model):
    branch = models.ForeignKey("submissions.SolutionBranch", on_delete=models.CASCADE, related_name="peer_requests")
    step = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)


class PeerResponse(models.Model):
    request = models.ForeignKey(PeerRequest, on_delete=models.CASCADE, related_name="replies")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)


def live_code():
    return uuid4().hex[:8].upper()


class LiveQuiz(models.Model):
    group = models.ForeignKey(StudyGroup, on_delete=models.CASCADE)
    practice = models.ForeignKey(PracticeSet, on_delete=models.CASCADE)
    code = models.CharField(max_length=8, unique=True, default=live_code)
    phase = models.CharField(max_length=8, default="waiting")
    team_roster = models.JSONField(default=dict, blank=True)
    position = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)


class QuickLobby(models.Model):
    quiz = models.OneToOneField(LiveQuiz, on_delete=models.CASCADE, related_name="lobby")
    players = models.ManyToManyField(settings.AUTH_USER_MODEL, related_name="quick_lobbies")


class LiveAnswer(models.Model):
    quiz = models.ForeignKey(LiveQuiz, on_delete=models.CASCADE, related_name="answers")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    position = models.PositiveSmallIntegerField()
    choice = models.PositiveSmallIntegerField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["quiz", "user", "position"], name="unique_live_quiz_answer")
        ]






class GroupCourse(models.Model):
    group = models.ForeignKey(StudyGroup, related_name="courses", on_delete=models.CASCADE)
    title = models.CharField(max_length=120)
    lessons = models.JSONField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["group", "title"], name="unique_course_in_group")]


class CourseCertificate(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    course = models.ForeignKey(GroupCourse, on_delete=models.CASCADE)
    learner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    issued_at = models.DateTimeField(auto_now_add=True)
    recipient = models.CharField(max_length=150)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["course", "learner"], name="unique_course_certificate")]

class ClassDesk(models.Model):
    group = models.OneToOneField(StudyGroup, on_delete=models.CASCADE)
    settings_school = models.JSONField(default=dict, blank=True)
    center = models.CharField(max_length=100, blank=True)
    lesson = models.CharField(max_length=120, blank=True)
    started = models.DateTimeField(null=True)


class ClassTask(models.Model):
    assigned = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True, related_name="+")
    group = models.ForeignKey(StudyGroup, on_delete=models.CASCADE)
    title = models.CharField(max_length=120)
    instructions = models.TextField(max_length=2000)
    created = models.DateTimeField(auto_now_add=True)


class ClassAnswer(models.Model):
    task = models.ForeignKey(ClassTask, on_delete=models.CASCADE)
    learner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    text = models.TextField(max_length=5000)
    mark = models.PositiveSmallIntegerField(null=True)
    feedback = models.TextField(max_length=1200, blank=True)
    revision = models.PositiveIntegerField(default=1)

    class Meta:
        unique_together = ("task", "learner")


class FamilyAccess(models.Model):
    group = models.ForeignKey(StudyGroup, on_delete=models.CASCADE)
    learner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    guardian = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    approved = models.BooleanField(default=False)

    class Meta:
        unique_together = ("group", "learner", "guardian")

class ArenaMatch(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    host = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    guest = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+", null=True)
    mode = models.CharField(max_length=12)
    pace = models.PositiveSmallIntegerField(default=0)
    topic = models.CharField(max_length=100, blank=True)
    content = models.JSONField(default=list)
    events = models.JSONField(default=list)
    start = models.DateTimeField(null=True)
    created = models.DateTimeField(auto_now_add=True)
    version = models.PositiveIntegerField(default=0)

class WorldLog(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL,on_delete=models.CASCADE)
    data = models.JSONField(default=dict)
    energy = models.PositiveIntegerField(default=0)
    pilot = models.UUIDField(default=uuid4,unique=True)
    seen = models.DateTimeField(null=True)
    x = models.IntegerField(default=0)
    z = models.IntegerField(default=0)


class SchoolDiploma(models.Model):
    code = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    group = models.ForeignKey(StudyGroup, on_delete=models.CASCADE)
    learner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    issuer = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="+", on_delete=models.CASCADE)
    center = models.CharField(max_length=100)
    title = models.CharField(max_length=120)
    issued = models.DateTimeField(auto_now_add=True)
    revoked = models.BooleanField(default=False)


class SchoolCup(models.Model):
    code = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    host = models.ForeignKey(StudyGroup, related_name="+", on_delete=models.CASCADE)
    teams = models.ManyToManyField(StudyGroup)
    title = models.CharField(max_length=120)
    questions = models.JSONField()
    closed = models.BooleanField(default=False)


class CupScore(models.Model):
    cup = models.ForeignKey(SchoolCup, on_delete=models.CASCADE)
    team = models.ForeignKey(StudyGroup, on_delete=models.CASCADE)
    learner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    points = models.PositiveIntegerField()

    class Meta:
        unique_together = ("cup","learner")


class ChessClub(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    title = models.CharField(max_length=48)
    version = models.PositiveIntegerField(default=0)
    study = models.JSONField(default=dict)


class ChessPlayer(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, primary_key=True)
    rating = models.IntegerField(default=1200)
    games = models.PositiveIntegerField(default=0)
    club = models.ForeignKey(ChessClub, on_delete=models.SET_NULL, null=True)
    queued = models.DateTimeField(null=True, db_index=True)
    ranked = models.ForeignKey(ChessMatch, on_delete=models.SET_NULL, null=True)


class CommunityEntry(models.Model):
    group = models.ForeignKey(StudyGroup, on_delete=models.CASCADE)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    kind = models.CharField(max_length=12)
    title = models.CharField(max_length=120)
    text = models.TextField(blank=True)
    link = models.URLField(blank=True, max_length=500)
    starts = models.DateTimeField(null=True)
    target = models.PositiveIntegerField(default=1)
    people = models.ManyToManyField(settings.AUTH_USER_MODEL, related_name="+")
    stars = models.ManyToManyField(settings.AUTH_USER_MODEL, related_name="+")
    parent = models.ForeignKey("self", null=True, on_delete=models.CASCADE)
    closed = models.BooleanField(default=False)
    deadline = models.DateTimeField(null=True)
    remaining = models.PositiveIntegerField(default=0)
    revision = models.PositiveIntegerField(default=0)


class CommunityProfile(models.Model):
    group = models.ForeignKey(StudyGroup, on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    status = models.CharField(max_length=80, blank=True)
    thanks = models.ManyToManyField(settings.AUTH_USER_MODEL, related_name="+")
    saved = models.ManyToManyField(GroupMessage, related_name="+")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["group","user"], name="unique_community_profile")]
