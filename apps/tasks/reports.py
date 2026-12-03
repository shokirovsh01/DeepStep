from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.response import Response

from apps.skills.models import SkillCategory

from .generated_quiz import QuestionSerializer
from .models import QuestionReport, QuizQuestion
from .practice import bank_question, visible_set


class ReportInput(serializers.Serializer):
    question_id = serializers.IntegerField(min_value=1, max_value=2**63 - 1, required=False)
    practice_id = serializers.UUIDField(required=False)
    position = serializers.IntegerField(min_value=0, max_value=19, required=False)
    comment = serializers.CharField(min_length=3, max_length=1200)


class QuestionReportView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ReportInput

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        if "practice_id" in data and "position" in data:
            practice = visible_set(request.user, data["practice_id"])
            position = data["position"]
            if position >= len(practice.questions):
                return Response(status=status.HTTP_404_NOT_FOUND)
            question = practice.questions[position]
            key = f"{practice.pk}:{position}"
            item = QuizQuestion.objects.filter(pk=question.get("bank_id")).first()
        elif "question_id" in data:
            item = get_object_or_404(
                QuizQuestion.objects.select_related("category"), pk=data["question_id"], is_published=True,
            )
            question = bank_question(item)
            key = f"bank:{item.pk}"
        else:
            raise serializers.ValidationError({"detail": "Choose a question."})
        report, created = QuestionReport.objects.get_or_create(
            user=request.user, source_key=key,
            defaults={"bank_question": item, "question": question, "comment": data["comment"]},
        )
        return Response({"id": report.pk}, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class ReportResolution(serializers.Serializer):
    resolution = serializers.CharField(min_length=3, max_length=1200)
    correction = QuestionSerializer(required=False)
    publish_category = serializers.SlugField(required=False)


class QuestionReportAdminView(GenericAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = ReportResolution

    def get(self, request):
        rows = QuestionReport.objects.select_related("user", "bank_question", "bank_question__category")[:100]
        return Response([
            {
                "id": row.pk, "username": row.user.username, "comment": row.comment, "resolved": row.resolved,
                "resolution": row.resolution, "question": row.question,
                "bank": bank_question(row.bank_question) if row.bank_question else None,
            }
            for row in rows
        ])

    def patch(self, request, pk):
        report = get_object_or_404(QuestionReport, pk=pk)
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        correction = data.get("correction")
        category_slug = data.get("publish_category")
        if category_slug and (report.bank_question_id or not correction):
            raise serializers.ValidationError({"detail": "Choose an unlisted question and review its content."})
        try:
            with transaction.atomic():
                if correction:
                    if len(correction["prompt"]) > 950 or any(len(value) > 200 for value in correction["options"]):
                        raise serializers.ValidationError({"detail": "This correction is too long for the bank."})
                    fields = {
                        "prompt": correction["prompt"], "correct_index": correction["correct_index"],
                        "explanation": correction["explanation"], "verified_by": request.user,
                        **dict(zip(("option_a", "option_b", "option_c", "option_d"), correction["options"])),
                    }
                    if category_slug:
                        category = get_object_or_404(SkillCategory, slug=category_slug)
                        report.bank_question = QuizQuestion.objects.create(category=category, **fields)
                    elif report.bank_question_id:
                        QuizQuestion.objects.filter(pk=report.bank_question_id).update(**fields)
                    else:
                        raise serializers.ValidationError({"detail": "Select a category for a new bank question."})
                report.resolution = data["resolution"]
                report.resolved = True
                report.save(update_fields=["resolution", "resolved", "bank_question"])
        except IntegrityError:
            raise serializers.ValidationError({"detail": "The corrected question duplicates another question."})
        return Response(status=status.HTTP_204_NO_CONTENT)
