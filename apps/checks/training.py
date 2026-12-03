from django.db import IntegrityError, transaction
from django.db.models import F, Min, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.achievements import unlock_study_achievements

from .images import PhotoField
from .models import StudyMistake, StudyTraining, StudyTrainingStep
from .study import (
    LOCALES, SavedStudyReviewSerializer, StudyMistakeSerializer, StudySimilarThrottle,
    StudyThrottle, generate_study_exercise, review_study, save_study_work, study_unavailable_response,
)


class TrainingStartSerializer(serializers.Serializer):
    size = serializers.ChoiceField(choices=(3, 5))


class TrainingLocaleSerializer(serializers.Serializer):
    locale = serializers.ChoiceField(choices=LOCALES, default="ru")


class TrainingAnswerSerializer(TrainingLocaleSerializer):
    solution = serializers.CharField(max_length=8000, required=False, allow_blank=True)
    solution_photo = PhotoField(required=False)

    def validate(self, data):
        if not (data.get("solution") or data.get("solution_photo")):
            raise serializers.ValidationError({"solution": "Provide a solution to review."})
        return data


class TrainingEntrySerializer(serializers.Serializer):
    active_id = serializers.IntegerField(allow_null=True)
    can_start = serializers.BooleanField()


class TrainingStartedSerializer(serializers.Serializer):
    id = serializers.IntegerField()


class TrainingStepSerializer(serializers.ModelSerializer):
    subject = serializers.CharField(source="mistake.work.subject")
    topic = serializers.CharField(source="mistake.message")

    class Meta:
        model = StudyTrainingStep
        fields = ("id", "position", "subject", "topic", "task")


class TrainingSummarySerializer(serializers.Serializer):
    correct = serializers.IntegerField()
    answered = serializers.IntegerField()
    skipped = serializers.IntegerField()
    fixed = StudyMistakeSerializer(many=True)
    remaining = StudyMistakeSerializer(many=True)


class TrainingStateSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    total = serializers.IntegerField()
    done = serializers.IntegerField()
    current = TrainingStepSerializer(allow_null=True)
    summary = TrainingSummarySerializer(allow_null=True)


def training_state(training):
    steps = list(training.steps.select_related("mistake__work", "answer").defer(
        "mistake__work__task_photo", "mistake__work__solution_photo", "answer__task_photo", "answer__solution_photo",
    ))
    pending = [step for step in steps if not step.answer_id and not step.skipped]
    summary = None
    if not pending:
        answers = [step.answer for step in steps if step.answer_id]
        answer_ids = [answer.pk for answer in answers]
        selected_ids = {step.mistake_id for step in steps}
        mistakes = StudyMistake.objects.filter(work__user_id=training.user_id).select_related("work").defer(
            "work__task_photo", "work__solution_photo",
        ).order_by("pk")
        fixed = mistakes.filter(pk__in=selected_ids, fixed_by_id__in=answer_ids)
        remaining = mistakes.filter(Q(pk__in=selected_ids) | Q(work_id__in=answer_ids))
        still_open = Q(fixed_by__isnull=True)
        if training.finished_at:
            still_open |= Q(fixed_by__created_at__gt=training.finished_at)
        summary = {
            "correct": sum(answer.feedback["verdict"] == "correct" for answer in answers),
            "answered": len(answers),
            "skipped": sum(step.skipped for step in steps),
            "fixed": fixed,
            "remaining": remaining.filter(still_open),
        }
    return TrainingStateSerializer({
        "id": training.pk,
        "total": len(steps),
        "done": len(steps) - len(pending),
        "current": pending[0] if pending else None,
        "summary": summary,
    }).data


def open_mistakes(user):
    return StudyMistake.objects.filter(work__user_id=user.pk, fixed_by__isnull=True)


def queue_for(mistakes, size):
    # Start with distinct topics, then use other open remarks before repeating any.
    selected = list(mistakes.values("work__subject", "message")
                    .annotate(first=Min("pk")).order_by("first").values_list("first", flat=True)[:size])
    if len(selected) < size:
        selected.extend(mistakes.exclude(pk__in=selected).order_by("pk").values_list("pk", flat=True)[:size - len(selected)])
    return [selected[index % len(selected)] for index in range(size)] if selected else []


class TrainingListView(GenericAPIView):
    serializer_class = TrainingStartSerializer
    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="v1_study_trainings_entry", responses=TrainingEntrySerializer)
    def get(self, request):
        active = StudyTraining.objects.filter(user=request.user, finished_at__isnull=True).first()
        return Response({"active_id": active.pk if active else None, "can_start": open_mistakes(request.user).exists()})

    @extend_schema(responses={200: TrainingStartedSerializer, 201: TrainingStartedSerializer})
    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        active_runs = StudyTraining.objects.filter(user=request.user, finished_at__isnull=True)
        active = active_runs.first()
        if active:
            return Response({"id": active.pk})
        selected = queue_for(open_mistakes(request.user), form.validated_data["size"])
        if not selected:
            return Response({"code": "training_no_mistakes"}, status=status.HTTP_409_CONFLICT)
        try:
            with transaction.atomic():
                training = StudyTraining.objects.create(user=request.user)
                StudyTrainingStep.objects.bulk_create([
                    StudyTrainingStep(training=training, mistake_id=mistake_id, position=index)
                    for index, mistake_id in enumerate(selected, start=1)
                ])
        except IntegrityError:
            active = active_runs.first()
            if not active:
                raise
            return Response({"id": active.pk})
        return Response({"id": training.pk}, status=status.HTTP_201_CREATED)


class TrainingDetailView(GenericAPIView):
    serializer_class = TrainingStateSerializer
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        training = get_object_or_404(StudyTraining, pk=pk, user=request.user)
        return Response(training_state(training))


def pending_steps(training_id):
    return StudyTrainingStep.objects.filter(training_id=training_id, answer__isnull=True, skipped=False)


def finish_if_done(training_id, user_id):
    if pending_steps(training_id).exists():
        return
    finished = StudyTraining.objects.filter(pk=training_id, finished_at__isnull=True).update(finished_at=timezone.now())
    if finished:
        unlock_study_achievements(user_id)


def step_changed():
    return Response({"code": "training_step_changed"}, status=status.HTTP_409_CONFLICT)


class TrainingStepView(GenericAPIView):
    permission_classes = [IsAuthenticated]

    def get_step(self, pk, step_id):
        return get_object_or_404(
            StudyTrainingStep.objects.select_related("mistake__work").defer("mistake__work__solution_photo"),
            pk=step_id, training_id=pk, training__user_id=self.request.user.pk,
        )

    def is_current(self, step):
        if step.skipped or step.answer_id:
            return False
        return not pending_steps(step.training_id).filter(position__lt=step.position).exists()

    def state_response(self, pk):
        return Response(training_state(StudyTraining.objects.get(pk=pk, user=self.request.user)))


class TrainingExerciseView(TrainingStepView):
    serializer_class = TrainingLocaleSerializer
    throttle_classes = [StudySimilarThrottle]

    @extend_schema(responses=TrainingStateSerializer)
    def post(self, request, pk, step_id):
        step = self.get_step(pk, step_id)
        if not self.is_current(step):
            return step_changed()
        if step.task:
            return self.state_response(pk)
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        previous = list(step.training.steps.filter(position__lt=step.position).exclude(task="")
                        .values_list("task", flat=True))
        reply = generate_study_exercise(
            step.mistake.work, form.validated_data["locale"], step.mistake, previous_tasks=previous,
        )
        if reply.status_code != status.HTTP_200_OK:
            return reply
        pending_steps(pk).filter(pk=step.pk, task="").update(task=reply.data["task"])
        return self.state_response(pk)


class TrainingAnswerView(TrainingStepView):
    serializer_class = TrainingAnswerSerializer
    throttle_classes = [StudyThrottle]

    @extend_schema(responses=SavedStudyReviewSerializer)
    def post(self, request, pk, step_id):
        step = self.get_step(pk, step_id)
        if step.answer_id:
            return Response({**step.answer.feedback, "id": step.answer_id})
        if not step.task or not self.is_current(step):
            return step_changed()
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = {
            **form.validated_data,
            "subject": step.mistake.work.subject, "task": step.task, "practice_mistake_id": step.mistake_id,
        }
        feedback = review_study(data)
        if feedback is None:
            return study_unavailable_response()

        with transaction.atomic():
            # Take the write lock before creating the work so repeated submissions save only one answer.
            claimed = pending_steps(pk).filter(pk=step.pk).update(task=F("task"))
            if claimed:
                answer = save_study_work(data, feedback, request.user)
                StudyTrainingStep.objects.filter(pk=step.pk).update(answer=answer)
                finish_if_done(pk, request.user.pk)
                return Response({**feedback, "id": answer.pk})

        step.refresh_from_db(fields=["answer"])
        if step.answer_id:
            return Response({**step.answer.feedback, "id": step.answer_id})
        return step_changed()


class TrainingSkipView(TrainingStepView):
    @extend_schema(request=None, responses=TrainingStateSerializer)
    def post(self, request, pk, step_id):
        step = self.get_step(pk, step_id)
        if step.skipped:
            return self.state_response(pk)
        if not self.is_current(step):
            return step_changed()
        with transaction.atomic():
            skipped = pending_steps(pk).filter(pk=step.pk).update(skipped=True)
            if not skipped:
                return step_changed()
            finish_if_done(pk, request.user.pk)
        return self.state_response(pk)
