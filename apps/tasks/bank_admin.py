import hashlib
import json
from collections import defaultdict

from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response

from .generated_quiz import QuestionSerializer
from .models import QuizQuestion
from .practice import bank_question


def normalized(text):
    return " ".join(text.casefold().split())


def answer_key(text):
    # Capitalization may mark stress or distinguish code identifiers.
    return " ".join(text.split())


def revision(row):
    fields = [row.prompt, row.options, row.correct_index, row.explanation, row.verified_by_id, row.category_id]
    return hashlib.sha256(json.dumps(fields).encode()).hexdigest()


class BankQuery(serializers.Serializer):
    q = serializers.CharField(max_length=150, default="", allow_blank=True)
    category = serializers.IntegerField(min_value=1, required=False)
    page = serializers.IntegerField(min_value=1, default=1)
    issue = serializers.ChoiceField(choices=["all", "duplicate", "answers", "explanation", "unchecked"], default="all")


class BankEdit(QuestionSerializer):
    options = serializers.ListField(child=serializers.CharField(max_length=200), min_length=4, max_length=4)
    prompt = serializers.CharField(max_length=950)
    explanation = serializers.CharField(max_length=10000)
    revision = serializers.CharField(max_length=64)

    def validate_options(self, options):
        if len(options) != 4 or len(set(map(answer_key, options))) != 4:
            raise serializers.ValidationError("Нужны четыре разных варианта ответа.")
        return options


def audit(category=None):
    rows = QuizQuestion.objects.select_related("category").order_by("category_id", "pk")
    if category:
        rows = rows.filter(category_id=category)
    groups = defaultdict(list)
    for row in rows:
        groups[row.category_id, normalized(row.prompt)].append(row)
    for group in groups.values():
        for row in group:
            flags = []
            if len(group) > 1:
                flags.append("duplicate")
            if len(set(map(answer_key, row.options))) < 4 or any(not x.strip() for x in row.options):
                flags.append("answers")
            if not row.explanation.strip():
                flags.append("explanation")
            if not row.verified:
                flags.append("unchecked")
            yield row, flags, group


class BankList(GenericAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = BankQuery

    @extend_schema(parameters=[BankQuery], responses={200: {"type": "object"}})
    def get(self, request):
        query = BankQuery(data=request.query_params)
        query.is_valid(raise_exception=True)
        args = query.validated_data
        term = normalized(args["q"])
        counts = dict.fromkeys(["all", "duplicate", "answers", "explanation", "unchecked"], 0)
        categories = QuizQuestion.objects.order_by("category__name").values_list("category_id", "category__name").distinct()
        matches = []
        for row, flags, group in audit(args.get("category")):
            if term and term != f"#{row.pk}" and term not in normalized(row.prompt):
                continue
            for key in ["all", *flags]:
                counts[key] += 1
            if args["issue"] == "all" or args["issue"] in flags:
                matches.append((row, flags, group))
        page = min(args["page"], max(1, (len(matches)+9)//10))
        items = [
            dict(bank_question(row), revision=revision(row), published=row.is_published, flags=flags,
                 related=[other.pk for other in group if other.pk != row.pk][:10])
            for row, flags, group in matches[(page-1)*10:page*10]
        ]
        return Response(dict(counts=counts, categories=list(categories), page=page, items=items),
                        headers={"Cache-Control": "private, no-store"})


class BankDetail(GenericAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = BankEdit

    @extend_schema(responses={204: None})
    def patch(self, request, pk):
        form = BankEdit(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        try:
            with transaction.atomic():
                row = get_object_or_404(QuizQuestion.objects.select_for_update(), pk=pk)
                if data["revision"] != revision(row):
                    return Response({"detail": "Вопрос уже изменён. Обнови список."}, status=409)
                if normalized(data["prompt"]) != normalized(row.prompt):
                    prompts = QuizQuestion.objects.filter(category_id=row.category_id).exclude(pk=pk)
                    if any(normalized(x) == normalized(data["prompt"]) for x in prompts.values_list("prompt", flat=True)):
                        raise serializers.ValidationError({"detail": "Такая формулировка уже есть в предмете."})
                row.prompt = data["prompt"]
                row.option_a, row.option_b, row.option_c, row.option_d = data["options"]
                row.correct_index = data["correct_index"]
                row.explanation = data["explanation"]
                row.verified_by = request.user
                row.save()
        except IntegrityError:
            raise serializers.ValidationError({"detail": "Проверь формулировку и варианты ответа."})
        return Response(status=204)
