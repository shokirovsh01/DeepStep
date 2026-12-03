from random import Random
from zoneinfo import ZoneInfo

from django.core import signing
from django.db import IntegrityError, transaction
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import LearningReward, QuizAttempt, QuizQuestion
from .quiz import QuizFeedbackSerializer, QuizQuestionSerializer, QuizTopicSerializer
from .rewards import grant_xp

SIZE = 3
BONUS_XP = 2
SALT = "deepstep.daily"
STUDY_ZONE = ZoneInfo("Asia/Yekaterinburg")


def today():
    return timezone.localdate(timezone=STUDY_ZONE)


class DailyAnswersSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=1024)
    practice = serializers.BooleanField(default=False)
    answers = serializers.ListField(
        child=serializers.IntegerField(min_value=0, max_value=3),
        min_length=SIZE,
        max_length=SIZE,
    )


class DailyResultSerializer(serializers.Serializer):
    attempt_id = serializers.IntegerField(required=False)
    score = serializers.IntegerField()
    total = serializers.IntegerField()
    xp_earned = serializers.IntegerField()
    feedback = QuizFeedbackSerializer(many=True)
    answers = serializers.ListField(child=serializers.IntegerField())


def result_data(feedback, xp, attempt_id=None):
    return DailyResultSerializer({
        **({"attempt_id": attempt_id} if attempt_id is not None else {}),
        "score": sum(item["is_correct"] for item in feedback),
        "total": len(feedback),
        "xp_earned": xp,
        "feedback": feedback,
        "answers": [item["answer"] for item in feedback],
    }).data


def round_data(user_id, day, category, questions, result=None):
    return {
        "day": day.isoformat(),
        "category": QuizTopicSerializer(category).data,
        "questions": questions,
        "token": signing.dumps([user_id, day.isoformat(), category.pk, [item["id"] for item in questions]], salt=SALT),
        "result": result,
    }


def saved_round(user_id, day, attempt):
    questions = [item["question"] for item in attempt.feedback]
    return round_data(user_id, day, attempt.category, questions, result_data(attempt.feedback, attempt.xp_earned, attempt.pk))


class DailyRoundSerializer(serializers.Serializer):
    day = serializers.DateField()
    category = QuizTopicSerializer(required=False)
    questions = QuizQuestionSerializer(many=True, required=False)
    token = serializers.CharField(required=False)
    result = DailyResultSerializer(allow_null=True)


class DailyQuizView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = DailyAnswersSerializer

    @extend_schema(parameters=[OpenApiParameter("category", str)], responses=DailyRoundSerializer)
    def get(self, request):
        day = today()
        lookup = {"user": request.user, "round_key": f"daily:{day}"}
        attempt = QuizAttempt.objects.filter(**lookup).select_related("category").first()
        if attempt:
            return Response(saved_round(request.user.pk, day, attempt), headers={"Cache-Control": "no-store"})

        slug = request.query_params.get("category")
        if not slug:
            return Response({"day": day, "result": None}, headers={"Cache-Control": "no-store"})

        pool = list(QuizQuestion.objects.filter(category__slug=slug, is_published=True).select_related("category").order_by("pk"))
        if len(pool) < SIZE:
            return Response({"detail": "Not enough questions."}, status=status.HTTP_404_NOT_FOUND)
        Random(slug).shuffle(pool)
        offset = (day.toordinal() * SIZE) % len(pool)
        questions = (pool + pool)[offset:offset + SIZE]
        return Response(round_data(
            request.user.pk, day, questions[0].category, QuizQuestionSerializer(questions, many=True).data,
        ), headers={"Cache-Control": "no-store"})

    @extend_schema(responses=DailyRoundSerializer)
    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        day = today()
        try:
            owner, token_day, category_id, ids = signing.loads(data["token"], salt=SALT, max_age=172800)
        except signing.BadSignature:
            return Response({"detail": "Invalid daily round."}, status=status.HTTP_400_BAD_REQUEST)
        if owner != request.user.pk or token_day != day.isoformat():
            return Response({"detail": "Daily round expired."}, status=status.HTTP_409_CONFLICT)

        lookup = {"user": request.user, "round_key": f"daily:{day}"}
        attempt = QuizAttempt.objects.filter(**lookup).select_related("category").first()
        if data["practice"]:
            if not attempt or attempt.category_id != category_id or ids != [item["question_id"] for item in attempt.feedback]:
                return Response({"detail": "Finish the daily round first."}, status=status.HTTP_409_CONFLICT)
            feedback = [
                {**item, "answer": answer, "is_correct": answer == item["correct_index"]}
                for item, answer in zip(attempt.feedback, data["answers"])
            ]
            return Response(saved_round(request.user.pk, day, attempt) | {"result": result_data(feedback, 0)})
        if attempt:
            return Response(saved_round(request.user.pk, day, attempt))

        questions = QuizQuestion.objects.filter(pk__in=ids, category_id=category_id, is_published=True).in_bulk()
        if len(questions) != SIZE:
            return Response({"detail": "Daily questions changed."}, status=status.HTTP_409_CONFLICT)
        feedback = []
        for question_id, answer in zip(ids, data["answers"]):
            question = questions[question_id]
            feedback.append({
                "question_id": question_id, "correct_index": question.correct_index,
                "is_correct": answer == question.correct_index, "explanation": question.explanation,
                "answer": answer, "question": QuizQuestionSerializer(question).data,
            })
        try:
            with transaction.atomic():
                attempt = QuizAttempt.objects.create(**lookup, category_id=category_id, feedback=feedback)
                if sum(item["is_correct"] for item in feedback) >= 2:
                    attempt.xp_earned = grant_xp(request.user.pk, category_id, LearningReward.DAILY, [day.toordinal()], BONUS_XP)
                    attempt.save(update_fields=["xp_earned"])
        except IntegrityError:
            attempt = QuizAttempt.objects.filter(**lookup).first()
            if attempt is None:
                raise
        return Response(saved_round(request.user.pk, day, attempt))
