from django.db import transaction
from django.db.models import Count, F, Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.submissions.models import SolutionBranch

from .models import GroupAssignment, LiveAnswer, LiveQuiz, PeerRequest, PeerResponse, StudyGroup
from .practice import public_questions


class PeerInput(serializers.Serializer):
    branch_id = serializers.IntegerField(min_value=1, max_value=2**63 - 1)
    step = serializers.CharField(min_length=3, max_length=1800)


class PeerReplyInput(serializers.Serializer):
    message = serializers.CharField(min_length=3, max_length=1800)


class PeerRequestsView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = PeerInput

    @extend_schema(operation_id="peer_requests_list")
    def get(self, request):
        rows = PeerRequest.objects.filter(branch__is_public=True, branch__is_active=True).select_related(
            "branch__user", "branch__challenge",
        ).annotate(reply_count=Count("replies")).order_by("-created_at")[:50]
        return Response([
            {"id": row.pk, "branch_id": row.branch_id, "title": row.branch.title,
             "challenge": row.branch.challenge.title, "author": row.branch.user.username, "step": row.step,
             "reply_count": row.reply_count}
            for row in rows
        ])

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        branch = get_object_or_404(
            SolutionBranch, pk=form.validated_data["branch_id"], user=request.user, is_public=True, is_active=True,
        )
        row = PeerRequest.objects.create(branch=branch, step=form.validated_data["step"])
        return Response({"id": row.pk}, status=status.HTTP_201_CREATED)


class PeerDetailView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = PeerReplyInput

    def visible(self, pk):
        return get_object_or_404(PeerRequest.objects.select_related("branch__user"), pk=pk,
                                 branch__is_active=True, branch__is_public=True)

    def get(self, request, pk):
        row = self.visible(pk)
        return Response({
            "id": row.pk, "branch_id": row.branch_id, "title": row.branch.title, "author": row.branch.user.username,
            "step": row.step, "approach": row.branch.approach_summary,
            "replies": list(row.replies.order_by("-created_at").values("id", "user__username", "message")[:50])[::-1],
        })

    @extend_schema(operation_id="peer_request_reply")
    def post(self, request, pk):
        row = self.visible(pk)
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        PeerResponse.objects.create(request=row, user=request.user, message=form.validated_data["message"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class LiveCreate(serializers.Serializer):
    group_id = serializers.UUIDField()
    practice_id = serializers.UUIDField()
    teams = serializers.BooleanField(default=False)


class LiveAnswerInput(serializers.Serializer):
    position = serializers.IntegerField(min_value=0, max_value=19)
    choice = serializers.IntegerField(min_value=0, max_value=3)


def live_session(code, user):
    sessions = LiveQuiz.objects.filter(Q(group__owner=user) | Q(group__members=user)).select_related(
        "group", "practice",
    ).distinct()
    return get_object_or_404(sessions, code=code.upper())


class LiveCreateView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = LiveCreate

    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        group = get_object_or_404(StudyGroup, pk=form.validated_data["group_id"], owner=request.user)
        assignment = get_object_or_404(GroupAssignment, group=group, practice_id=form.validated_data["practice_id"])
        roster = {}
        if form.validated_data["teams"]:
            members = list(group.members.exclude(pk=request.user.pk).order_by("pk").values_list("pk", flat=True))
            if len(members) < 2:
                raise serializers.ValidationError({"detail": "Для командной игры нужны хотя бы два участника группы."})
            roster = {"blue": members[::2], "orange": members[1::2]}
        room = LiveQuiz.objects.create(group=group, practice=assignment.practice, team_roster=roster)
        return Response({"code": room.code}, status=status.HTTP_201_CREATED)


class LiveDetailView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = LiveAnswerInput

    def get(self, request, code):
        quiz = live_session(code, request.user)
        questions = quiz.practice.questions
        question = questions[quiz.position]
        votes = list(quiz.answers.filter(position=quiz.position).values("choice").annotate(count=Count("id")))
        data = {
            "title": quiz.practice.title, "host": quiz.group.owner_id == request.user.pk,
            "phase": quiz.phase, "position": quiz.position, "total": len(questions),
            "question": public_questions([question])[0] if quiz.phase in ("question", "review") else None,
        }
        if quiz.team_roster:
            data["my_team"] = next((key for key, members in quiz.team_roster.items() if request.user.pk in members), None)
            data["teams"] = [{"id": key, "members": len(members)} for key, members in quiz.team_roster.items()]
        if quiz.phase == "question":
            data["my_answer"] = quiz.answers.filter(user=request.user, position=quiz.position).values_list("choice", flat=True).first()
        if quiz.phase == "review":
            data.update(votes=votes, correct_index=question["correct_index"], explanation=question["explanation"])
        if quiz.phase == "done":
            points = sum(row.choice == questions[row.position]["correct_index"] for row in quiz.answers.filter(user=request.user))
            data["score"] = points
        if quiz.team_roster and quiz.phase in ("review", "done"):
            data["teams"], hardest = team_summary(quiz, questions)
            if quiz.phase == "done":
                data["hardest"] = hardest
        return Response(data, headers={"Cache-Control": "no-store"})

    @extend_schema(operation_id="live_quiz_submit_answer")
    @transaction.atomic
    def post(self, request, code):
        quiz = live_session(code, request.user)
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        if quiz.group.owner_id == request.user.pk or (quiz.team_roster and not any(
            request.user.pk in members for members in quiz.team_roster.values()
        )):
            return Response(status=status.HTTP_403_FORBIDDEN)
        valid = LiveQuiz.objects.filter(pk=quiz.pk, phase="question", position=data["position"]).update(phase=F("phase"))
        if not valid:
            return Response(status=status.HTTP_409_CONFLICT)
        LiveAnswer.objects.get_or_create(
            quiz=quiz, user=request.user, position=data["position"], defaults={"choice": data["choice"]},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


def team_summary(quiz, questions):
    last = quiz.position
    answers = list(quiz.answers.filter(position__lte=last).values_list("user_id", "position", "choice"))
    scores = []
    for key, members in quiz.team_roster.items():
        team = frozenset(members)
        score = sum(user in team and choice == questions[pos]["correct_index"] for user, pos, choice in answers)
        scores.append({"id": key, "members": len(team), "score": score, "possible": len(team) * (last + 1)})
    hardest = []
    for pos, question in enumerate(questions[:last + 1]):
        submitted = [choice for _, index, choice in answers if index == pos]
        wrong = sum(choice != question["correct_index"] for choice in submitted)
        if wrong:
            hardest.append({"position": pos, "prompt": question["prompt"], "wrong": wrong, "total": len(submitted),
                            "answer": question["options"][question["correct_index"]], "explanation": question["explanation"]})
    return scores, sorted(hardest, key=lambda row: (-row["wrong"], row["position"]))[:5]


class LiveAdvance(serializers.Serializer):
    phase = serializers.ChoiceField(choices=("waiting", "question", "review"))
    position = serializers.IntegerField(min_value=0, max_value=19)


class LiveAdvanceView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = LiveAdvance

    @extend_schema(operation_id="live_quiz_advance")
    def post(self, request, code):
        quiz = live_session(code, request.user)
        if quiz.group.owner_id != request.user.pk:
            return Response(status=status.HTTP_403_FORBIDDEN)
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        phase = data["phase"]
        position = data["position"]
        if phase == "waiting":
            next_phase, next_position = "question", position
        elif phase == "question":
            next_phase, next_position = "review", position
        elif position + 1 < len(quiz.practice.questions):
            next_phase, next_position = "question", position + 1
        else:
            next_phase, next_position = "done", position
        changed = LiveQuiz.objects.filter(pk=quiz.pk, phase=phase, position=position).update(phase=next_phase, position=next_position)
        return Response(status=status.HTTP_204_NO_CONTENT if changed else status.HTTP_409_CONFLICT)
