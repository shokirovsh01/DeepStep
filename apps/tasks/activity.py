from collections import Counter
from datetime import datetime, time, timedelta
from random import shuffle

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, Exists, OuterRef
from django.db.models.functions import TruncDate
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.checks.models import StudyWork

from .daily import STUDY_ZONE, today
from .models import PracticeAttempt, PracticeSet, QuizAttempt, QuizQuestion, RecallReview
from .practice import bank_question

JOURNAL_DAYS = 35
SPRINT_SIZE = 5


class JournalDaySerializer(serializers.Serializer):
    date = serializers.DateField()
    quizzes = serializers.IntegerField()
    practices = serializers.IntegerField()
    works = serializers.IntegerField()
    cards = serializers.IntegerField()


class SprintSummarySerializer(serializers.Serializer):
    id = serializers.UUIDField()
    created_at = serializers.DateTimeField()
    finished = serializers.BooleanField()


class JournalSerializer(serializers.Serializer):
    days = JournalDaySerializer(many=True)
    streak = serializers.IntegerField()
    due = serializers.IntegerField()
    sprints = SprintSummarySerializer(many=True)


def daily_counts(query, field):
    return dict(query.order_by().annotate(day=TruncDate(field, tzinfo=STUDY_ZONE))
                .values("day").annotate(total=Count("pk")).values_list("day", "total"))


class StudyJournalView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = JournalSerializer

    def get(self, request):
        user = request.user
        day = today()
        first = day - timedelta(days=JOURNAL_DAYS - 1)
        start = timezone.make_aware(datetime.combine(first, time.min), STUDY_ZONE)
        quizzes = daily_counts(QuizAttempt.objects.filter(user=user, created_at__gte=start), "created_at")
        practices = daily_counts(PracticeAttempt.objects.filter(user=user, finished_at__gte=start), "finished_at")
        work = daily_counts(StudyWork.objects.filter(user=user, created_at__gte=start), "created_at")
        cards = dict(RecallReview.objects.filter(user=user, day__range=(first, day))
                     .values("day").annotate(total=Count("pk")).values_list("day", "total"))
        days = []
        for offset in range(JOURNAL_DAYS):
            date = first + timedelta(days=offset)
            days.append({"date": date, "quizzes": quizzes.get(date, 0), "practices": practices.get(date, 0),
                         "works": work.get(date, 0), "cards": cards.get(date, 0)})
        active = [any(row[key] for key in ("quizzes", "practices", "works", "cards")) for row in days]
        streak = 0
        for completed in reversed(active if active[-1] else active[:-1]):
            if not completed:
                break
            streak += 1
        sprints = PracticeSet.objects.filter(owner=user, kind=PracticeSet.SPRINT).annotate(
            finished=Exists(PracticeAttempt.objects.filter(practice=OuterRef("pk"), user=user, finished_at__isnull=False))
        )[:8]
        return Response(self.get_serializer({
            "days": days, "streak": streak,
            "due": user.recallcard_set.filter(due_on__lte=day).count(), "sprints": sprints,
        }).data, headers={"Cache-Control": "no-store"})


def recent_bank_answers(user):
    history = [
        (row.created_at, [(item.get("question_id"), item.get("is_correct", False)) for item in row.feedback])
        for row in QuizAttempt.objects.filter(user=user)[:40]
    ]
    attempts = PracticeAttempt.objects.filter(user=user, finished_at__isnull=False).select_related("practice")
    for row in attempts.order_by("-finished_at", "-pk")[:40]:
        answers = [
            (item.get("bank_id"), answer == item.get("correct_index"))
            for item, answer in zip(row.practice.questions, row.answers) if answer is not None
        ]
        history.append((row.finished_at, answers))
    latest = {}
    for _, answers in sorted(history, key=lambda row: row[0], reverse=True):
        for pk, correct in answers:
            if pk:
                latest.setdefault(pk, correct)
    return latest


def sprint_questions(user):
    latest = recent_bank_answers(user)
    wrong = [pk for pk, correct in latest.items() if not correct][:120]
    bank = QuizQuestion.objects.filter(is_published=True).select_related("category")
    retry = bank.in_bulk(wrong)
    chosen = []
    subjects = Counter()

    def take(items, limit):
        for question in items:
            if len(chosen) >= limit:
                break
            if question.pk not in chosen and subjects[question.category_id] < 2:
                chosen.append(question.pk)
                subjects[question.category_id] += 1

    take((retry[pk] for pk in wrong if pk in retry), 3)
    fresh = list(bank.exclude(pk__in=list(latest)).order_by("?")[:100])
    take(fresh, SPRINT_SIZE)
    if len(chosen) < SPRINT_SIZE:
        extras = list(bank.exclude(pk__in=chosen).order_by("?")[:100])
        take(extras, SPRINT_SIZE)
        if len(chosen) < SPRINT_SIZE:
            chosen.extend(item.pk for item in extras if item.pk not in chosen)
    chosen = chosen[:SPRINT_SIZE]
    if len(chosen) != SPRINT_SIZE:
        raise serializers.ValidationError({"detail": "Not enough published questions."})
    items = bank.in_bulk(chosen)
    shuffle(chosen)
    return [bank_question(items[pk]) for pk in chosen if pk in items]


class StudySprintView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = SprintSummarySerializer

    @transaction.atomic
    def post(self, request):
        user = get_user_model().objects.select_for_update().get(pk=request.user.pk)
        finished = PracticeAttempt.objects.filter(practice=OuterRef("pk"), user=user, finished_at__isnull=False)
        practice = PracticeSet.objects.filter(owner=user, kind=PracticeSet.SPRINT).filter(~Exists(finished)).first()
        if practice:
            return Response({"id": practice.pk})
        practice = PracticeSet.objects.create(
            owner=user, kind=PracticeSet.SPRINT, title="Учебный спринт", questions=sprint_questions(user),
        )
        PracticeAttempt.objects.create(practice=practice, user=user)
        return Response({"id": practice.pk}, status=status.HTTP_201_CREATED)
