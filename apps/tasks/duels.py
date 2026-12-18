from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.notification_events import notify

from .models import GameDuel

LINES = ((0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6), (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6))


def outcome(board):
    for a, b, c in LINES:
        if board[a] != "." and board[a] == board[b] == board[c]:
            return board[a]
    return "draw" if "." not in board else ""


class DuelSerializer(serializers.ModelSerializer):
    host_name = serializers.CharField(source="host.username")
    guest_name = serializers.CharField(source="guest.username", allow_null=True)
    mark = serializers.SerializerMethodField()
    turn = serializers.SerializerMethodField()
    outcome = serializers.SerializerMethodField()

    def get_mark(self, match) -> str:
        user_id = self.context["request"].user.pk
        if user_id == match.host_id:
            return "X"
        return "O" if user_id == match.guest_id else ""

    def get_turn(self, match) -> str:
        return "X" if match.board.count("X") == match.board.count("O") else "O"

    def get_outcome(self, match) -> str:
        return outcome(match.board)

    class Meta:
        model = GameDuel
        fields = ("id", "host_name", "guest_name", "mark", "turn", "board", "outcome")


class DuelMoveSerializer(serializers.Serializer):
    cell = serializers.IntegerField(min_value=0, max_value=8)
    revision = serializers.IntegerField(min_value=0, max_value=8)


class DuelListView(GenericAPIView):
    serializer_class = DuelSerializer
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=DuelSerializer(many=True))
    def get(self, request):
        matches = GameDuel.objects.filter(Q(host=request.user) | Q(guest=request.user)).select_related("host", "guest")
        return Response(self.get_serializer(matches.order_by("-updated_at")[:20], many=True).data)

    @extend_schema(operation_id="duels_create_match", request=None, responses={201: DuelSerializer})
    def post(self, request):
        match = GameDuel.objects.create(host=request.user)
        return Response(self.get_serializer(match).data, status=status.HTTP_201_CREATED)


class DuelDetailView(GenericAPIView):
    serializer_class = DuelSerializer
    permission_classes = [IsAuthenticated]
    queryset = GameDuel.objects.select_related("host", "guest")
    lookup_url_kwarg = "duel_id"

    def visible_match(self):
        viewer = self.request.user
        return get_object_or_404(
            self.get_queryset().filter(Q(host=viewer) | Q(guest=viewer) | Q(guest__isnull=True)),
            pk=self.kwargs["duel_id"],
        )

    def get(self, request, duel_id):
        return Response(self.get_serializer(self.visible_match()).data, headers={"Cache-Control": "no-store"})

    @extend_schema(operation_id="duels_join_match", request=None, responses=DuelSerializer)
    @transaction.atomic
    def post(self, request, duel_id):
        match = self.visible_match()
        if request.user.pk not in (match.host_id, match.guest_id):
            if GameDuel.objects.filter(pk=match.pk, guest__isnull=True).update(guest=request.user, updated_at=timezone.now()):
                notify([match.host_id], "Вызов на дуэль", f"{request.user.username} присоединился к игре.",
                       f"/games/duel/{match.pk}")
        return Response(self.get_serializer(self.visible_match()).data)


class DuelMoveView(DuelDetailView):
    serializer_class = DuelSerializer
    http_method_names = ["post", "options"]

    @extend_schema(request=DuelMoveSerializer, responses=DuelSerializer)
    def post(self, request, duel_id):
        form = DuelMoveSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        match = get_object_or_404(
            self.get_queryset().filter(Q(host=request.user) | Q(guest=request.user)), pk=duel_id,
        )
        cell = form.validated_data["cell"]
        board = match.board
        mark = "X" if match.host_id == request.user.pk else "O"
        if (
            not match.guest_id or outcome(board) or board[cell] != "." or
            form.validated_data["revision"] != 9 - board.count(".") or
            (mark == "X") != (board.count("X") == board.count("O"))
        ):
            return Response(self.get_serializer(match).data, status=status.HTTP_409_CONFLICT)
        new_board = board[:cell] + mark + board[cell + 1:]
        changed = GameDuel.objects.filter(pk=match.pk, board=board).update(board=new_board, updated_at=timezone.now())
        match.refresh_from_db()
        return Response(self.get_serializer(match).data, status=status.HTTP_200_OK if changed else status.HTTP_409_CONFLICT)
