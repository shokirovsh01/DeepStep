from datetime import timedelta

from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .daily import today
from .models import PracticeAttempt, QuizAttempt, QuizQuestion, RecallCard, RecallReview

INTERVALS = (1, 3, 7, 14, 30)


class RecallCardSerializer(serializers.ModelSerializer):
    class Meta:
        model = RecallCard
        fields = ("id", "topic", "prompt", "answer", "due_on", "source", "level")
        read_only_fields = ("id", "due_on", "source", "level")
        extra_kwargs = {"answer": {"max_length": 1600}}


class RecallGradeSerializer(serializers.Serializer):
    remembered = serializers.BooleanField()
    reviewed_on = serializers.DateField(required=False)

    def validate_reviewed_on(self, day):
        current = today()
        if not current - timedelta(days=60) <= day <= current:
            raise serializers.ValidationError("Review date is out of range.")
        return day


def add_from_results(user):
    seen = set()
    missing = set()
    attempt_history = QuizAttempt.objects.filter(user=user)[:40]
    for attempt in attempt_history:
        for item in attempt.feedback:
            pk = item.get("question_id")
            if pk and pk not in seen:
                seen.add(pk)
                if not item["is_correct"]:
                    missing.add(pk)

    target = today() + timedelta(days=1)
    items = QuizQuestion.objects.filter(pk__in=missing, is_published=True).select_related("category")
    cards = [
        RecallCard(
            user=user, source=f"bank:{item.pk}", topic=item.category.name[:120],
            prompt=item.prompt, answer=(item.options[item.correct_index] + "\n" + item.explanation)[:1600],
            due_on=target,
        )
        for item in items
    ]

    attempts = PracticeAttempt.objects.filter(
        user=user, finished_at__isnull=False,
    ).select_related("practice").order_by("-finished_at")[:30]
    for attempt in attempts:
        for index, question in enumerate(attempt.practice.questions):
            bank_id = question.get("bank_id")
            if bank_id in seen:
                continue
            correct = question["correct_index"]
            if index < len(attempt.answers) and attempt.answers[index] == correct:
                continue
            if bank_id:
                seen.add(bank_id)
            source = f"bank:{bank_id}" if bank_id else f"{attempt.practice_id}:{index}"
            cards.append(RecallCard(
                user=user, source=source, topic=(question.get("subject") or attempt.practice.title)[:120],
                prompt=question["prompt"], answer=(question["options"][correct] + "\n" + question["explanation"])[:1600],
                due_on=target,
            ))
    known = set(RecallCard.objects.filter(user=user, source__isnull=False).values_list("source", flat=True))
    fresh = [card for card in cards if card.source not in known]
    # A browser retry can import concurrently. Unique sources keep one schedule per question.
    RecallCard.objects.bulk_create(fresh, ignore_conflicts=True)


class RecallCardsView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = RecallCardSerializer

    def get(self, request):
        cards = RecallCard.objects.filter(user=request.user)
        return Response({
            "due": cards.filter(due_on__lte=today()).count(),
            "items": self.get_serializer(cards[:100], many=True).data,
            "date": today(),
        })

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        item = form.save(user=request.user, due_on=today())
        return Response(self.get_serializer(item).data, status=status.HTTP_201_CREATED)


class RecallImportView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = RecallCardSerializer

    def post(self, request):
        add_from_results(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class RecallCardView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = RecallGradeSerializer

    @transaction.atomic
    def patch(self, request, pk):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        item = get_object_or_404(RecallCard, pk=pk, user=request.user)
        current = form.validated_data.get("reviewed_on") or today()
        remembered = form.validated_data["remembered"]
        level = min(item.level + 1, len(INTERVALS) - 1) if remembered else 0
        delay = INTERVALS[item.level] if remembered else 1
        changed = RecallCard.objects.filter(pk=pk, user=request.user, due_on__lte=current, level=item.level).update(
            due_on=current + timedelta(days=delay), level=level,
        )
        if changed:
            RecallReview.objects.get_or_create(user=request.user, day=current, card_id=item.pk)
        return Response(status=status.HTTP_204_NO_CONTENT)

    def delete(self, request, pk):
        get_object_or_404(RecallCard, pk=pk, user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class RecallFromResultSerializer(serializers.Serializer):
    practice_id = serializers.UUIDField(required=False)
    attempt_id = serializers.IntegerField(min_value=1, max_value=2**63 - 1, required=False)

    def validate(self, data):
        if len(data) != 1:
            raise serializers.ValidationError("Choose one completed result.")
        return data


class RecallFromResultView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = RecallFromResultSerializer

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        user = request.user
        day = today() + timedelta(days=1)
        data = form.validated_data
        pending = []
        if "practice_id" in data:
            attempt = get_object_or_404(
                PracticeAttempt.objects.select_related("practice"), user=user,
                practice_id=data["practice_id"], finished_at__isnull=False,
            )
            for index, item in enumerate(attempt.practice.questions):
                correct = item["correct_index"]
                if index < len(attempt.answers) and attempt.answers[index] == correct:
                    continue
                bank_id = item.get("bank_id")
                source = f"bank:{bank_id}" if bank_id else f"{attempt.practice_id}:{index}"
                pending.append((source, item.get("subject") or attempt.practice.title, item["prompt"],
                                item["options"][correct] + "\n" + item["explanation"]))
        else:
            attempt = get_object_or_404(QuizAttempt.objects.select_related("category"), user=user, pk=data["attempt_id"])
            missing = [item["question_id"] for item in attempt.feedback if not item["is_correct"] and item.get("question_id")]
            items = QuizQuestion.objects.filter(pk__in=missing).in_bulk()
            for item in attempt.feedback:
                pk = item.get("question_id")
                if pk not in missing:
                    continue
                question = item.get("question")
                if not question and pk in items:
                    question = {"prompt": items[pk].prompt, "options": items[pk].options}
                if question:
                    pending.append((f"bank:{pk}", attempt.category.name, question["prompt"],
                                    question["options"][item["correct_index"]] + "\n" + item["explanation"]))
        cards = [
            RecallCard.objects.get_or_create(user=user, source=source, defaults={
                "topic": topic[:120], "prompt": prompt[:500], "answer": answer[:1600], "due_on": day,
            })[0] for source, topic, prompt, answer in pending
        ]
        return Response(RecallCardSerializer(cards, many=True).data)

