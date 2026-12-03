from collections import Counter
from random import shuffle
from hashlib import sha256

from django.db import transaction
from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import Notification

from .models import Assessment, PracticeAttempt, PracticeSet, QuizQuestion, StudyGroup
from .practice import bank_question, grade, public_questions


def assessment_variant(item, user):
    digest = sha256(f"{item.pk}:{user.pk}".encode()).digest()
    return item.variant_b_id if digest[0] % 2 else item.variant_a_id


def group_for_member(user, pk, lock=False):
    groups = StudyGroup.objects.select_for_update() if lock else StudyGroup.objects.all()
    group = get_object_or_404(groups, pk=pk)
    if group.owner_id != user.pk and not group.members.filter(pk=user.pk).exists():
        raise Http404
    return group


class AssessmentInput(serializers.Serializer):
    title = serializers.CharField(max_length=120)
    categories = serializers.ListField(child=serializers.SlugField(max_length=80), min_length=1, max_length=6)
    difficulty = serializers.IntegerField(min_value=1, max_value=3)
    per_subject = serializers.IntegerField(min_value=1, max_value=3)

    def validate_categories(self, categories):
        return list(dict.fromkeys(categories))


class GroupAssessmentsView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = AssessmentInput

    def get(self, request, pk):
        group = group_for_member(request.user, pk)
        return Response({"owner": group.owner_id == request.user.pk, "items": [
            {"id": item.pk, "title": item.title, "created_at": item.created_at}
            for item in group.assessments.all()[:30]
        ]})

    @transaction.atomic
    def post(self, request, pk):
        group = get_object_or_404(StudyGroup.objects.select_for_update(), pk=pk, owner=request.user)
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        left, right = [], []
        for category in data["categories"]:
            matched = list(QuizQuestion.objects.filter(is_published=True, difficulty=data["difficulty"],
                           category__slug=category).select_related("category").order_by("?")[:data["per_subject"] * 2])
            if len(matched) < data["per_subject"] * 2:
                raise serializers.ValidationError({"detail": "Для этого уровня недостаточно вопросов по теме " + category + "."})
            left.extend(bank_question(question) for question in matched[::2])
            right.extend(bank_question(question) for question in matched[1::2])
        order = list(range(len(left)))
        shuffle(order)
        packs = [
            PracticeSet.objects.create(owner=request.user, kind=PracticeSet.ASSESSMENT,
                                       title=data["title"] + " · " + label, questions=[questions[i] for i in order])
            for label, questions in (("А", left), ("Б", right))
        ]
        item = Assessment.objects.create(group=group, title=data["title"], variant_a=packs[0], variant_b=packs[1])
        Notification.objects.bulk_create([
            Notification(user_id=member, title=group.title, message=data["title"])
            for member in group.members.values_list("pk", flat=True)
        ])
        return Response({"id": item.pk}, status=status.HTTP_201_CREATED)


class AssessmentDetailView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = AssessmentInput

    def get(self, request, pk):
        item = get_object_or_404(Assessment.objects.select_related("group", "variant_a", "variant_b"), pk=pk)
        group = group_for_member(request.user, item.group_id)
        data = {"id": item.pk, "title": item.title, "group": item.group_id}
        if group.owner_id != request.user.pk:
            data["practice_id"] = assessment_variant(item, request.user)
            return Response(data, headers={"Cache-Control": "no-store"})

        variants = {item.variant_a_id: item.variant_a, item.variant_b_id: item.variant_b}
        attempts = PracticeAttempt.objects.filter(practice_id__in=variants, finished_at__isnull=False,
                                                   user__joined_study_groups=group).select_related("user").order_by("user__username")
        counts, errors = Counter(), Counter()
        scores = []
        for attempt in attempts:
            pack = variants[attempt.practice_id]
            if assessment_variant(item, attempt.user) != pack.pk:
                continue
            result = grade(pack.questions, attempt.answers)
            scores.append({"username": attempt.user.username, "variant": "А" if pack.pk == item.variant_a_id else "Б",
                           "score": result["score"], "total": len(pack.questions)})
            for question, row in zip(pack.questions, result["feedback"]):
                question_id = question["bank_id"]
                counts[question_id] += 1
                errors[question_id] += not row["is_correct"]
        worst = sorted([
            {"id": q["bank_id"], "prompt": q["prompt"], "subject": q["subject"],
             "wrong": errors[q["bank_id"]], "total": counts[q["bank_id"]]}
            for pack in variants.values() for q in pack.questions if errors[q["bank_id"]]
        ], key=lambda row: (-row["wrong"] / row["total"], -row["wrong"], row["id"]))
        data.update({"variants": [{"id": pack.pk, "questions": public_questions(pack.questions)}
                                  for pack in variants.values()], "scores": scores,
                     "hardest": worst, "participants": group.members.count()})
        return Response(data, headers={"Cache-Control": "no-store"})
