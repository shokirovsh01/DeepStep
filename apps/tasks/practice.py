from collections import defaultdict
from datetime import timedelta
from random import shuffle

from django.db import transaction
from django.db.models import Exists, OuterRef, Q
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .generated_quiz import QuestionSerializer
from .models import Assessment, PracticeAttempt, PracticeSet, QuizQuestion

CODING_SUBJECTS = ("python", "javascript", "web")
EXAM_MINUTES = 20


def visible_set(user, pk):
    practice = get_object_or_404(PracticeSet, pk=pk)
    if practice.owner_id == user.pk or practice.kind == PracticeSet.SHARED:
        return practice
    if practice.kind == PracticeSet.ASSESSMENT:
        from .assessment import assessment_variant
        item = Assessment.objects.filter(Q(variant_a=practice) | Q(variant_b=practice), group__members=user).first()
        if item and assessment_variant(item, user) == practice.pk:
            return practice
    raise Http404


def bank_question(item):
    return {
        "bank_id": item.pk, "prompt": item.prompt, "options": item.options,
        "correct_index": item.correct_index, "explanation": item.explanation,
        "subject": item.category.name, "verified": item.verified,
    }


def public_questions(questions):
    return [{key: item[key] for key in ("prompt", "options", "subject", "bank_id", "verified") if key in item} for item in questions]


def grade(questions, answers):
    feedback = [
        {"correct_index": q["correct_index"], "is_correct": answer == q["correct_index"], "explanation": q["explanation"],
         **({"source_quote": q["source_quote"]} if q.get("source_quote") else {})}
        for q, answer in zip(questions, answers)
    ]
    topics = {}
    for question, item in zip(questions, feedback):
        if subject := question.get("subject"):
            row = topics.setdefault(subject, {"name": subject, "score": 0, "total": 0})
            row["score"] += item["is_correct"]
            row["total"] += 1
    return {
        "answers": answers, "feedback": feedback, "score": sum(item["is_correct"] for item in feedback),
        "topics": sorted(topics.values(), key=lambda row: (row["score"] / row["total"], row["name"])),
    }


def complete_answers(practice, attempt):
    return attempt.answers or [None] * len(practice.questions)


def attempt_state(practice, user):
    attempt = PracticeAttempt.objects.filter(practice=practice, user=user).first()
    now = timezone.now()
    if attempt and not attempt.finished_at and attempt.deadline and attempt.deadline <= now:
        PracticeAttempt.objects.filter(pk=attempt.pk, finished_at__isnull=True).update(finished_at=now)
        attempt.refresh_from_db()
    return attempt


def practice_data(practice, user):
    attempt = attempt_state(practice, user)
    result = grade(practice.questions, complete_answers(practice, attempt)) if attempt and attempt.finished_at else None
    data = {
        "id": practice.pk, "title": practice.title, "kind": practice.kind, "owner": practice.owner_id == user.pk,
        "questions": public_questions(practice.questions), "result": result, "server_time": timezone.now(),
        "deadline": attempt.deadline if attempt else None, "revision": attempt.revision if attempt else 0,
        "draft": attempt.answers if attempt and not result else [],
    }
    if practice.kind == PracticeSet.ASSESSMENT:
        assessment = Assessment.objects.filter(Q(variant_a=practice) | Q(variant_b=practice)).values_list("pk", flat=True).first()
        data["assessment"] = assessment
    if practice.kind == PracticeSet.SHARED and data["owner"]:
        data["participants"] = [
            {"username": row.user.username, "score": grade(practice.questions, row.answers)["score"]}
            for row in practice.attempts.filter(finished_at__isnull=False).select_related("user").order_by("finished_at")[:100]
        ]
    return data


class CreatePracticeSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=(PracticeSet.EXAM, PracticeSet.SHARED))
    group = serializers.ChoiceField(choices=("mixed", "school", "coding"), default="mixed")
    title = serializers.CharField(max_length=120, required=False)
    bank_ids = serializers.ListField(child=serializers.IntegerField(min_value=1, max_value=2**63 - 1), max_length=20, default=list)
    questions = QuestionSerializer(many=True, max_length=20, default=list)


def exam_questions(group):
    items = QuizQuestion.objects.filter(is_published=True).select_related("category")
    if group == "school":
        items = items.exclude(category__slug__in=CODING_SUBJECTS)
    elif group == "coding":
        items = items.filter(category__slug__in=CODING_SUBJECTS)
    subjects = defaultdict(list)
    for question in items.order_by("?")[:600]:
        subjects[question.category_id].append(question)
    stacks = list(subjects.values())
    shuffle(stacks)
    chosen = []
    while stacks and len(chosen) < 18:
        for stack in stacks:
            chosen.append(bank_question(stack.pop()))
            if len(chosen) == 18:
                break
        stacks = [stack for stack in stacks if stack]
    if len(chosen) < 15:
        raise serializers.ValidationError({"detail": "Not enough exam questions."})
    return chosen


class PracticeListView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = CreatePracticeSerializer

    @extend_schema(operation_id="practice_sets_list")
    def get(self, request):
        if request.query_params.get("kind") == PracticeSet.EXAM:
            PracticeAttempt.objects.filter(user=request.user, deadline__lte=timezone.now(), finished_at__isnull=True).update(finished_at=timezone.now())
        packs = PracticeSet.objects.filter(owner=request.user).annotate(finished=Exists(PracticeAttempt.objects.filter(
            practice=OuterRef("pk"), user=request.user, finished_at__isnull=False,
        )))
        kind = request.query_params.get("kind")
        if kind in (PracticeSet.AI, PracticeSet.EXAM, PracticeSet.SHARED):
            packs = packs.filter(kind=kind)
        return Response([
            {"id": pack.pk, "title": pack.title, "kind": pack.kind, "created_at": pack.created_at,
             "finished": pack.finished}
            for pack in packs[:30]
        ])

    @extend_schema(operation_id="practice_set_create")
    @transaction.atomic
    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        if data["kind"] == PracticeSet.EXAM:
            questions = exam_questions(data["group"])
            practice = PracticeSet.objects.create(
                owner=request.user, kind=PracticeSet.EXAM, title=data["group"], questions=questions,
            )
            PracticeAttempt.objects.create(
                practice=practice, user=request.user, deadline=timezone.now() + timedelta(minutes=EXAM_MINUTES),
            )
        else:
            ids = list(dict.fromkeys(data["bank_ids"]))
            items = QuizQuestion.objects.filter(is_published=True).select_related("category").in_bulk(ids)
            if len(items) != len(ids) or not data.get("title"):
                raise serializers.ValidationError({"detail": "Use a title and available bank questions."})
            questions = [bank_question(items[pk]) for pk in ids] + data["questions"]
            if not 1 <= len(questions) <= 20:
                raise serializers.ValidationError({"detail": "Select between 1 and 20 questions."})
            if len({item["prompt"].casefold() for item in questions}) != len(questions):
                raise serializers.ValidationError({"detail": "Questions must be distinct."})
            practice = PracticeSet.objects.create(
                owner=request.user, kind=PracticeSet.SHARED, title=data["title"], questions=questions,
            )
        return Response({"id": practice.pk}, status=status.HTTP_201_CREATED)


class PracticeAnswersSerializer(serializers.Serializer):
    answers = serializers.ListField(
        child=serializers.IntegerField(min_value=0, max_value=3, allow_null=True),
        min_length=1, max_length=20,
    )
    revision = serializers.IntegerField(min_value=0, max_value=2**31 - 1, default=0)
    retry = serializers.BooleanField(default=False)


class PracticeDetailView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = PracticeAnswersSerializer

    @extend_schema(operation_id="practice_set_detail")
    def get(self, request, pk):
        practice = visible_set(request.user, pk)
        return Response(practice_data(practice, request.user), headers={"Cache-Control": "no-store"})

    def answer_data(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        return form.validated_data

    @staticmethod
    def check_count(data, size, *, partial):
        values = data["answers"]
        if len(values) != size or (not partial and None in values):
            raise serializers.ValidationError({"answers": "Answer the requested questions."})

    def patch(self, request, pk):
        practice = visible_set(request.user, pk)
        if practice.kind not in (PracticeSet.EXAM, PracticeSet.SPRINT, PracticeSet.ASSESSMENT):
            return Response(status=status.HTTP_405_METHOD_NOT_ALLOWED)
        data = self.answer_data(request)
        self.check_count(data, len(practice.questions), partial=True)
        if practice.kind == PracticeSet.ASSESSMENT:
            PracticeAttempt.objects.get_or_create(practice=practice, user=request.user)
        draft = PracticeAttempt.objects.filter(
            practice=practice, user=request.user, finished_at__isnull=True, revision__lt=data["revision"],
        )
        if practice.kind == PracticeSet.EXAM:
            draft = draft.filter(deadline__gt=timezone.now())
        draft.update(answers=data["answers"], revision=data["revision"])
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(operation_id="practice_set_submit")
    def post(self, request, pk):
        practice = visible_set(request.user, pk)
        attempt = attempt_state(practice, request.user)
        data = self.answer_data(request)
        if data["retry"]:
            if practice.kind != PracticeSet.AI or not attempt or not attempt.finished_at:
                return Response(status=status.HTTP_409_CONFLICT)
            mistakes = [q for q, answer in zip(practice.questions, attempt.answers) if answer != q["correct_index"]]
            self.check_count(data, len(mistakes), partial=False)
            return Response({"result": grade(mistakes, data["answers"])})
        if attempt and attempt.finished_at:
            return Response(practice_data(practice, request.user))

        exam = practice.kind == PracticeSet.EXAM
        self.check_count(data, len(practice.questions), partial=exam)
        now = timezone.now()
        if practice.kind == PracticeSet.ASSESSMENT:
            PracticeAttempt.objects.get_or_create(practice=practice, user=request.user)
        if exam or practice.kind in (PracticeSet.SPRINT, PracticeSet.ASSESSMENT):
            draft = PracticeAttempt.objects.filter(
                practice=practice, user=request.user, finished_at__isnull=True, revision__lte=data["revision"],
            )
            if exam:
                draft = draft.filter(deadline__gt=now)
            draft.update(answers=data["answers"], revision=data["revision"], finished_at=now)
        else:
            PracticeAttempt.objects.get_or_create(
                practice=practice, user=request.user, defaults={"answers": data["answers"], "finished_at": now},
            )
        return Response(practice_data(practice, request.user))


class BankQuestionsView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = QuestionSerializer

    def get(self, request):
        category = request.query_params.get("category", "")
        items = QuizQuestion.objects.filter(category__slug=category, is_published=True).order_by("pk")[:100]
        return Response([{"id": item.pk, "prompt": item.prompt} for item in items])
