from hashlib import sha256
from random import shuffle
from uuid import uuid4

from django.core import signing
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from apps.skills.models import SkillCategory

from .models import Challenge, LearningReward, QuizAttempt, QuizQuestion
from .rewards import grant_xp

ROUND_SIZE = 4
ROUND_SALT = "deepstep.quiz"
RETRY_SALT = "deepstep.quiz.retry"
TOKEN_AGE = 7200


class QuizTopicSerializer(serializers.Serializer):
    slug = serializers.SlugField()
    name = serializers.CharField()


class QuizCategorySerializer(QuizTopicSerializer):
    question_count = serializers.IntegerField()
    quiz_group = serializers.CharField()


class QuizQuestionSerializer(serializers.Serializer):
    verified = serializers.BooleanField(required=False)
    id = serializers.IntegerField()
    prompt = serializers.CharField()
    options = serializers.ListField(child=serializers.CharField())

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if not data.get("verified"):
            data.pop("verified", None)
        return data


class QuizRoundSerializer(serializers.Serializer):
    round_token = serializers.CharField()
    questions = QuizQuestionSerializer(many=True)
    reset_seen = serializers.BooleanField()


class QuizAnswersSerializer(serializers.Serializer):
    round_token = serializers.CharField(max_length=1024)
    answers = serializers.ListField(
        child=serializers.IntegerField(min_value=0, max_value=3),
        min_length=1,
        max_length=ROUND_SIZE,
    )


class QuizFeedbackSerializer(serializers.Serializer):
    question_id = serializers.IntegerField()
    correct_index = serializers.IntegerField()
    is_correct = serializers.BooleanField()
    explanation = serializers.CharField()


class QuizRecommendationSerializer(serializers.Serializer):
    slug = serializers.SlugField()
    title = serializers.CharField()


class QuizResultSerializer(serializers.Serializer):
    score = serializers.IntegerField()
    total = serializers.IntegerField()
    retry_token = serializers.CharField(allow_null=True)
    xp_earned = serializers.IntegerField()


class QuizScoreSerializer(QuizResultSerializer):
    attempt_id = serializers.IntegerField(required=False)
    feedback = QuizFeedbackSerializer(many=True)
    recommendation = QuizRecommendationSerializer(allow_null=True)


class QuizHistorySerializer(QuizResultSerializer):
    id = serializers.IntegerField()
    category = QuizTopicSerializer()
    created_at = serializers.DateTimeField()


def parse_question_ids(values):
    return {
        int(value) for value in values
        if value.isascii() and value.isdigit() and len(value) <= 18
    }


def result_summary(category_id, feedback, xp_earned):
    missed = [item["question_id"] for item in feedback if not item["is_correct"]]
    return {
        "score": len(feedback) - len(missed),
        "total": len(feedback),
        "xp_earned": xp_earned,
        "retry_token": signing.dumps([category_id, missed], salt=RETRY_SALT) if missed else None,
    }


def scored_round(category_id, feedback, xp_earned=0, attempt_id=None):
    related = (
        Challenge.objects.filter(is_published=True, skills__category_id=category_id)
        .order_by("-pk")
        .values("slug", "title")
    )
    recommendation = related.filter(difficulty="easy").first() or related.first()
    return Response(QuizScoreSerializer({
        **result_summary(category_id, feedback, xp_earned),
        "feedback": feedback,
        "recommendation": recommendation,
        **({"attempt_id": attempt_id} if attempt_id is not None else {}),
    }).data)


def invalid_round(response_status=status.HTTP_400_BAD_REQUEST):
    return Response({"detail": "Load a new round."}, status=response_status)


class QuizCategoriesView(GenericAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = QuizCategorySerializer

    @extend_schema(responses=QuizCategorySerializer(many=True))
    def get(self, request):
        categories = (
            SkillCategory.objects.annotate(
                question_count=Count("quiz_questions", filter=Q(quiz_questions__is_published=True))
            )
            .filter(question_count__gt=0)
            .order_by("name", "slug")
        )
        return Response(self.get_serializer(categories, many=True).data)


class QuizHistoryView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = QuizHistorySerializer

    @extend_schema(responses=QuizHistorySerializer(many=True))
    def get(self, request):
        attempts = QuizAttempt.objects.filter(user=request.user).select_related("category")[:20]
        rows = [
            {
                "id": attempt.pk,
                "category": attempt.category,
                "created_at": attempt.created_at,
                **result_summary(attempt.category_id, attempt.feedback, attempt.xp_earned),
            }
            for attempt in attempts
        ]
        return Response(self.get_serializer(rows, many=True).data, headers={"Cache-Control": "no-store"})


class QuizRoundView(GenericAPIView):
    permission_classes = [AllowAny]
    serializer_class = QuizAnswersSerializer

    @extend_schema(responses=QuizRoundSerializer)
    def get(self, request, slug):
        category = get_object_or_404(SkillCategory, slug=slug)
        pool = category.quiz_questions.filter(is_published=True)
        retry = request.query_params.get("retry")
        reset_seen = False
        if retry:
            if len(retry) > 1024:
                return invalid_round()
            try:
                category_id, question_ids = signing.loads(retry, salt=RETRY_SALT, max_age=TOKEN_AGE)
            except signing.BadSignature:
                return invalid_round()
            if category_id != category.pk:
                return invalid_round()
            items = pool.in_bulk(question_ids)
            questions = [items[question_id] for question_id in question_ids if question_id in items]
        else:
            previous = request.query_params.getlist("previous")[:ROUND_SIZE]
            seen = request.query_params.get("seen", "")[:12000].split(",")
            previous_ids = parse_question_ids(previous)
            seen_ids = parse_question_ids(seen) | previous_ids
            questions = list(pool.exclude(pk__in=seen_ids).order_by("?")[:ROUND_SIZE])
            if not questions:
                reset_seen = True
                questions = list(pool.exclude(pk__in=previous_ids).order_by("?")[:ROUND_SIZE])
                remaining = ROUND_SIZE - len(questions)
                if remaining:
                    questions.extend(pool.filter(pk__in=previous_ids).order_by("?")[:remaining])
                    shuffle(questions)

        if not questions:
            return Response({"detail": "No questions in this category."}, status=status.HTTP_404_NOT_FOUND)

        token = signing.dumps(
            [category.pk, [question.pk for question in questions], uuid4().hex], salt=ROUND_SALT
        )
        data = QuizRoundSerializer({"round_token": token, "questions": questions, "reset_seen": reset_seen}).data
        return Response(data, headers={"Cache-Control": "no-store"})

    @extend_schema(responses=QuizScoreSerializer)
    def post(self, request, slug):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        answers = serializer.validated_data["answers"]
        token = serializer.validated_data["round_token"]
        try:
            category_id, question_ids, *_ = signing.loads(token, salt=ROUND_SALT, max_age=TOKEN_AGE)
        except signing.BadSignature:
            return invalid_round()

        if len(answers) != len(question_ids):
            return Response({"detail": "Answer every question."}, status=status.HTTP_400_BAD_REQUEST)

        lookup = None
        if request.user.is_authenticated:
            lookup = {"user": request.user, "round_key": sha256(token.encode()).hexdigest()}
            saved = QuizAttempt.objects.filter(**lookup, category__slug=slug).first()
            if saved is not None:
                return scored_round(saved.category_id, saved.feedback, saved.xp_earned, saved.pk)

        questions = QuizQuestion.objects.filter(
            pk__in=question_ids, category_id=category_id, category__slug=slug, is_published=True
        ).in_bulk()
        if len(questions) != len(question_ids):
            return invalid_round(status.HTTP_409_CONFLICT)

        feedback = [
            {
                "question_id": question_id,
                "correct_index": questions[question_id].correct_index,
                "is_correct": answer == questions[question_id].correct_index,
                "explanation": questions[question_id].explanation,
            }
            for question_id, answer in zip(question_ids, answers)
        ]
        if lookup is None:
            return scored_round(category_id, feedback)

        try:
            with transaction.atomic():
                saved = QuizAttempt.objects.create(**lookup, category_id=category_id, feedback=feedback)
                correct = [item["question_id"] for item in feedback if item["is_correct"]]
                saved.xp_earned = grant_xp(request.user.pk, category_id, LearningReward.QUIZ, correct, 1)
                saved.save(update_fields=["xp_earned"])
        except IntegrityError:
            saved = QuizAttempt.objects.filter(**lookup, category_id=category_id).first()
            if saved is None:
                raise
        return scored_round(saved.category_id, saved.feedback, saved.xp_earned, saved.pk)
