from django.db.models import Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import Notification

from .models import AssignmentFeedback, GroupAssignment, PracticeAttempt, PracticeSet, StudyGroup
from .practice import grade


class CreateGroupSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=120)


class AssignPracticeSerializer(serializers.Serializer):
    practice_id = serializers.UUIDField()
    deadline = serializers.DateTimeField(required=False, allow_null=True)


def summary(group, user):
    return {
        "id": group.pk, "title": group.title, "owner": group.owner_id == user.pk,
        "owner_name": group.owner.username,
    }


class StudyGroupsView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = CreateGroupSerializer

    @extend_schema(operation_id="study_groups_list")
    def get(self, request):
        groups = (
            StudyGroup.objects.filter(Q(owner=request.user) | Q(members=request.user))
            .select_related("owner").distinct().order_by("-created_at")[:50]
        )
        return Response([summary(group, request.user) for group in groups])

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        group = StudyGroup.objects.create(owner=request.user, title=form.validated_data["title"])
        return Response(summary(group, request.user), status=status.HTTP_201_CREATED)


class StudyGroupDetailView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = CreateGroupSerializer

    @extend_schema(operation_id="study_group_detail")
    def get(self, request, pk):
        group = get_object_or_404(StudyGroup.objects.select_related("owner"), pk=pk)
        data = summary(group, request.user)
        data["joined"] = data["owner"] or group.members.filter(pk=request.user.pk).exists()
        if data["joined"]:
            assignments = list(group.assignments.select_related("practice").prefetch_related("comments__learner")[:50])
            members = list(group.members.order_by("username").values_list("username", flat=True)) if data["owner"] else []
            attempts = PracticeAttempt.objects.filter(
                practice_id__in=[item.practice_id for item in assignments], finished_at__isnull=False,
            ).select_related("user")
            attempts = attempts.filter(user__joined_study_groups=group) if data["owner"] else attempts.filter(user=request.user)
            scores = {}
            for result in attempts:
                scores.setdefault(result.practice_id, []).append(result)
            data["assignments"] = [
                {
                    "id": item.practice_id, "title": item.practice.title, "total": len(item.practice.questions),
                    "deadline": item.deadline,
                    "pending": sorted(set(members) - {row.user.username for row in scores.get(item.practice_id, [])}),
                    "feedback": [{"learner": note.learner.username, "message": note.message} for note in item.comments.all()
                                 if data["owner"] or note.learner_id == request.user.pk],
                    "results": [
                        {"username": row.user.username, "score": grade(item.practice.questions, row.answers)["score"]}
                        for row in scores.get(item.practice_id, [])
                    ],
                }
                for item in assignments
            ]
            if data["owner"]:
                data["members"] = members
        return Response(data, headers={"Cache-Control": "no-store"})

    @extend_schema(operation_id="study_group_join", request=None)
    def post(self, request, pk):
        group = get_object_or_404(StudyGroup, pk=pk)
        if group.owner_id != request.user.pk:
            group.members.add(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class StudyGroupAssignView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = AssignPracticeSerializer

    @extend_schema(operation_id="study_group_assign_practice")
    def post(self, request, pk):
        group = get_object_or_404(StudyGroup, pk=pk, owner=request.user)
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        practice = get_object_or_404(
            PracticeSet, pk=form.validated_data["practice_id"], owner=request.user, kind=PracticeSet.SHARED,
        )
        if "deadline" in form.validated_data:
            _, created = GroupAssignment.objects.update_or_create(
                group=group, practice=practice, defaults={"deadline": form.validated_data["deadline"]},
            )
        else:
            _, created = GroupAssignment.objects.get_or_create(group=group, practice=practice)
        if created:
            Notification.objects.bulk_create([
                Notification(user_id=pk, title=group.title, message=practice.title)
                for pk in group.members.values_list("pk", flat=True)
            ])
        return Response(status=status.HTTP_204_NO_CONTENT)


class AssignmentFeedbackSerializer(serializers.Serializer):
    practice_id = serializers.UUIDField()
    learner = serializers.CharField(max_length=150)
    message = serializers.CharField(max_length=1800)


class StudyGroupFeedbackView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = AssignmentFeedbackSerializer

    def post(self, request, pk):
        group = get_object_or_404(StudyGroup, pk=pk, owner=request.user)
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        learner = get_object_or_404(group.members, username=data["learner"])
        assignment = get_object_or_404(group.assignments, practice_id=data["practice_id"])
        AssignmentFeedback.objects.update_or_create(
            assignment=assignment, learner=learner, defaults={"message": data["message"]},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)

