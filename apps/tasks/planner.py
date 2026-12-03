from datetime import timedelta
from math import isfinite

from django.db.models import Count
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import LearningBookmark, Note
from apps.checks.models import StudyWork

from .activity import recent_bank_answers
from .daily import today
from .models import PracticeDraft, PracticeSet, QuizAttempt, QuizQuestion, RecallCard, StudyPlan


class TodaySerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=("cards", "plan", "daily", "mistakes", "lesson"))
    count = serializers.IntegerField(required=False)
    topic = serializers.CharField(required=False)


class TodayView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = TodaySerializer

    def get(self, request):
        user = request.user
        day = today()
        cards = RecallCard.objects.filter(user=user, due_on__lte=day)
        count = cards.count()
        if count:
            topic = cards.values("topic").annotate(total=Count("id")).order_by("-total", "topic").first()["topic"]
            return Response({"action": "cards", "count": count, "topic": topic})
        plan = StudyPlan.objects.filter(user=user, exam_date__gte=day).first()
        if plan:
            entries = scheduled_topics(plan, day)
            if entries and entries[0]["day"] == day:
                return Response({"action": "plan", "topic": entries[0]["topic"]})
        if not QuizAttempt.objects.filter(user=user, round_key=f"daily:{day}").exists():
            return Response({"action": "daily"})
        missed_ids = [pk for pk, correct in recent_bank_answers(user).items() if not correct]
        topic = (QuizQuestion.objects.filter(pk__in=missed_ids, is_published=True)
                 .values("category__name").annotate(total=Count("pk")).order_by("-total", "category__name").first())
        if topic:
            return Response({"action": "mistakes", "count": topic["total"], "topic": topic["category__name"]})
        return Response({"action": "lesson"})


class StudyPlanSerializer(serializers.Serializer):
    subject = serializers.CharField(max_length=120)
    exam_date = serializers.DateField()
    topics = serializers.ListField(child=serializers.CharField(max_length=150), min_length=1, max_length=30)

    def validate_exam_date(self, value):
        current = today()
        if not current <= value <= current + timedelta(days=180):
            raise serializers.ValidationError("Use an exam date within the next 180 days.")
        return value


class PlanCompleteSerializer(serializers.Serializer):
    index = serializers.IntegerField(min_value=0, max_value=29)
    done = serializers.BooleanField()


def scheduled_topics(plan, start):
    upcoming = [(index, topic) for index, topic in enumerate(plan.topics) if index not in plan.completed]
    days = max((plan.exam_date - start).days, 1)
    size = len(upcoming) or 1
    return [
        {"index": index, "topic": topic, "day": start + timedelta(days=position * min(days, size) // size)}
        for position, (index, topic) in enumerate(upcoming)
    ]


def plan_data(plan):
    return {
        "subject": plan.subject, "exam_date": plan.exam_date, "topics": plan.topics,
        "completed": plan.completed, "schedule": scheduled_topics(plan, today()),
    }


class StudyPlanView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = StudyPlanSerializer

    def get(self, request):
        plan = StudyPlan.objects.filter(user=request.user).first()
        return Response(plan_data(plan) if plan else None)

    def put(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        plan, _ = StudyPlan.objects.get_or_create(user=request.user, defaults=data)
        if plan.subject != data["subject"] or plan.topics != data["topics"]:
            plan.completed = []
        for key, value in data.items():
            setattr(plan, key, value)
        plan.save()
        return Response(plan_data(plan))

    def patch(self, request):
        form = PlanCompleteSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        index = form.validated_data["index"]
        plan = get_object_or_404(StudyPlan, user=request.user)
        if index >= len(plan.topics):
            return Response(status=status.HTTP_400_BAD_REQUEST)
        values = set(plan.completed)
        if form.validated_data["done"]:
            values.add(index)
        else:
            values.discard(index)
        plan.completed = sorted(values)
        plan.save(update_fields=["completed"])
        return Response(plan_data(plan))


class SearchSerializer(serializers.Serializer):
    q = serializers.CharField(min_length=2, max_length=120)


class PersonalSearchView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = SearchSerializer

    def get(self, request):
        form = self.get_serializer(data=request.query_params)
        form.is_valid(raise_exception=True)
        query = form.validated_data["q"].casefold()
        user = request.user
        sources = [
            ("review", StudyWork.objects.filter(user=user).order_by("-created_at").values_list("pk", "subject", "task")[:150]),
            ("bookmark", LearningBookmark.objects.filter(user=user).values_list("pk", "label", "target")[:150]),
            ("card", RecallCard.objects.filter(user=user).values_list("pk", "topic", "prompt")[:100]),
            ("quiz", PracticeSet.objects.filter(owner=user).values_list("pk", "title", "kind")[:150]),
            ("note", Note.objects.filter(user=user).values_list("pk", "title", "content")[:150]),
        ]
        return Response([
            {"kind": kind, "id": pk, "title": label or str(pk), "excerpt": second[:180]}
            for kind, rows in sources
            for pk, label, second in rows
            if query in (label + " " + second).casefold()
        ][:50])


class DraftSerializer(serializers.Serializer):
    text = serializers.CharField(max_length=12000, allow_blank=True, trim_whitespace=False)
    strokes = serializers.ListField(child=serializers.ListField(child=serializers.ListField(
        child=serializers.FloatField(min_value=0, max_value=1), min_length=2, max_length=2,
    ), min_length=1, max_length=250), max_length=40)

    def validate_strokes(self, strokes):
        if any(not isfinite(value) for stroke in strokes for point in stroke for value in point):
            raise serializers.ValidationError("Use finite coordinates.")
        return strokes


class PracticeDraftView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = DraftSerializer

    @extend_schema(operation_id="practice_draft_read")
    def get(self, request, target):
        if len(target) > 100:
            raise serializers.ValidationError("Invalid draft key.")
        item = PracticeDraft.objects.filter(user=request.user, target=target).first()
        return Response(self.get_serializer(item).data if item else {"text": "", "strokes": []})

    @extend_schema(operation_id="practice_draft_save")
    def put(self, request, target):
        if len(target) > 100:
            raise serializers.ValidationError("Invalid draft key.")
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        item, _ = PracticeDraft.objects.update_or_create(user=request.user, target=target, defaults=form.validated_data)
        return Response(self.get_serializer(item).data)
