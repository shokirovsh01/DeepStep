import chess
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView, ListAPIView
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import User
from apps.accounts.notification_events import notify

from .chess_realtime import notify_chess_players
from .chess_studio import settle
from .models import ChessMatch


def remaining_ms(match, turn, now):
    times = {"w": match.white_ms, "b": match.black_ms}
    if match.turn_started_at and not match.result:
        elapsed = max(0, int((now - match.turn_started_at).total_seconds() * 1000))
        times[turn] = max(0, times[turn] - elapsed)
    return times


class ChessMatchSummarySerializer(serializers.ModelSerializer):
    white_name = serializers.CharField(source="host.username")
    black_name = serializers.CharField(source="guest.username", allow_null=True)
    side = serializers.SerializerMethodField()
    turn = serializers.SerializerMethodField()

    def get_side(self, match) -> str:
        player = self.context["request"].user.pk
        if player == match.host_id:
            return "w"
        return "b" if player == match.guest_id else ""

    def get_turn(self, match) -> str:
        return match.fen.split()[1]

    class Meta:
        model = ChessMatch
        fields = ("id", "white_name", "black_name", "side", "turn", "revision", "result", "time_control", "updated_at")


class ChessMoveSerializer(serializers.Serializer):
    uci = serializers.CharField()
    san = serializers.CharField()


class ChessMatchSerializer(ChessMatchSummarySerializer):
    moves = ChessMoveSerializer(many=True)
    clocks = serializers.SerializerMethodField()
    rematch_id = serializers.UUIDField(read_only=True, allow_null=True)

    def get_clocks(self, match) -> dict | None:
        if not match.time_control:
            return None
        return remaining_ms(match, self.get_turn(match), timezone.now())

    class Meta(ChessMatchSummarySerializer.Meta):
        fields = ChessMatchSummarySerializer.Meta.fields + ("fen", "moves", "reason", "can_claim_draw", "clocks",
                                                            "rematch_id", "rematch_requested")


class ChessCreateSerializer(serializers.Serializer):
    time_control = serializers.ChoiceField(choices=(0, 60, 180, 300, 600, 900), default=0)
    opponent = serializers.CharField(max_length=150, allow_blank=True, required=False)


class ChessActionSerializer(serializers.Serializer):
    revision = serializers.IntegerField(min_value=0)
    action = serializers.ChoiceField(choices=("move", "resign", "claim_draw", "flag"))
    move = serializers.RegexField(r"^[a-h][1-8][a-h][1-8][qrbn]?\Z", max_length=5, required=False)

    def validate(self, attrs):
        if attrs["action"] == "move" and "move" not in attrs:
            raise serializers.ValidationError({"move": "A chess move is required."})
        return attrs


class ChessMatchListView(GenericAPIView):
    serializer_class = ChessMatchSummarySerializer
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=ChessMatchSummarySerializer(many=True))
    def get(self, request):
        matches = ChessMatch.objects.filter(Q(host=request.user) | Q(guest=request.user) | Q(invited_user=request.user))
        matches = matches.select_related("host", "guest").defer("moves").order_by("-updated_at")[:30]
        return Response(self.get_serializer(matches, many=True).data, headers={"Cache-Control": "no-store"})

    @extend_schema(request=ChessCreateSerializer, responses={201: ChessMatchSerializer})
    @transaction.atomic
    def post(self, request):
        form = ChessCreateSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        control = form.validated_data["time_control"]
        name = form.validated_data.get("opponent")
        invitee = None
        if name:
            invitee = User.objects.filter(username=name, is_active=True).exclude(pk=request.user.pk).first()
            if not invitee:
                raise serializers.ValidationError({"opponent": "Недоступный соперник."})
        match = ChessMatch.objects.create(host=request.user, invited_user=invitee, time_control=control,
                                          white_ms=1000 * control, black_ms=1000 * control)
        if invitee:
            notify([invitee.pk], "Вызов на шахматы", f"{request.user.username} приглашает тебя сыграть.",
                   f"/games/chess/{match.pk}")
        return Response(ChessMatchSerializer(match, context=self.get_serializer_context()).data,
                        status=status.HTTP_201_CREATED)


class ChessHistoryPagination(PageNumberPagination):
    page_size = 20


class ChessMatchHistoryView(ListAPIView):
    serializer_class = ChessMatchSummarySerializer
    permission_classes = [IsAuthenticated]
    pagination_class = ChessHistoryPagination

    def get_queryset(self):
        return (ChessMatch.objects.filter(Q(host=self.request.user) | Q(guest=self.request.user))
                .exclude(result="").select_related("host", "guest").defer("moves")
                .order_by("-updated_at", "-pk"))

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response


class ChessMatchDetailView(GenericAPIView):
    serializer_class = ChessMatchSerializer
    permission_classes = [IsAuthenticated]
    queryset = ChessMatch.objects.select_related("host", "guest")

    def visible_match(self, match_id):
        viewer = self.request.user
        allowed = Q(host=viewer) | Q(guest=viewer) | Q(guest__isnull=True, invited_user=viewer) | Q(guest__isnull=True, invited_user__isnull=True)
        return get_object_or_404(self.get_queryset().filter(allowed), pk=match_id)

    def snapshot(self, match, status_code=status.HTTP_200_OK):
        return Response(self.get_serializer(match).data, status=status_code, headers={"Cache-Control": "no-store"})

    def get(self, request, match_id):
        return self.snapshot(self.visible_match(match_id))

    @extend_schema(operation_id="chess_join", request=None, responses=ChessMatchSerializer)
    @transaction.atomic
    def post(self, request, match_id):
        match = self.visible_match(match_id)
        if request.user.pk not in (match.host_id, match.guest_id):
            now = timezone.now()
            joined = ChessMatch.objects.filter(pk=match.pk, guest__isnull=True, revision=match.revision).update(
                guest=request.user, revision=match.revision + 1, updated_at=now,
                turn_started_at=now if match.time_control else None,
            )
            if joined:
                notify([match.host_id], "Шахматы", f"{request.user.username} присоединился к партии.", f"/games/chess/{match.pk}")
                notify_chess_players(match.pk, match.revision + 1)
            match = self.visible_match(match_id)
        return self.snapshot(match)


class ChessRematchView(ChessMatchDetailView):
    http_method_names = ["post", "options"]

    @extend_schema(request=None, responses=ChessMatchSerializer)
    def post(self, request, match_id):
        participants = self.get_queryset().filter(Q(host=request.user) | Q(guest=request.user))
        for _ in range(3):
            match = get_object_or_404(participants, pk=match_id)
            if not match.result or not match.guest_id:
                return self.snapshot(match, status.HTTP_409_CONFLICT)

            side = "w" if match.host_id == request.user.pk else "b"
            if match.rematch_id or match.rematch_requested == side:
                return self.snapshot(match)

            # A compare-and-set reserves the new revision before creating a game.
            # The reservation and child game are committed together.
            revision = match.revision + 1
            with transaction.atomic():
                changed = participants.filter(pk=match.pk, revision=match.revision).update(
                    revision=revision, rematch_requested=side,
                )
                if not changed:
                    continue

                if match.rematch_requested:
                    clock = match.time_control * 1000
                    rematch = ChessMatch.objects.create(
                        host_id=match.guest_id, guest_id=match.host_id, time_control=match.time_control,
                        white_ms=clock, black_ms=clock,
                        turn_started_at=timezone.now() if clock else None,
                    )
                    participants.filter(pk=match.pk).update(rematch=rematch, rematch_requested="")
                    path = f"/games/chess/{rematch.pk}"
                    message = f"{request.user.username} принял предложение о реванше."
                else:
                    path = f"/games/chess/{match.pk}"
                    message = f"{request.user.username} предлагает реванш."
                opponent_id = match.guest_id if side == "w" else match.host_id
                notify([opponent_id], "Шахматы", message, path)
                notify_chess_players(match.pk, revision)
            return self.snapshot(get_object_or_404(participants, pk=match_id))

        return self.snapshot(get_object_or_404(participants, pk=match_id), status.HTTP_409_CONFLICT)


class ChessMatchActionView(ChessMatchDetailView):
    http_method_names = ["post", "options"]

    @extend_schema(request=ChessActionSerializer, responses=ChessMatchSerializer)
    def post(self, request, match_id):
        participants = self.get_queryset().filter(Q(host=request.user) | Q(guest=request.user))
        match = get_object_or_404(participants, pk=match_id)
        form = ChessActionSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        args = form.validated_data
        if not match.guest_id or match.result or args["revision"] != match.revision:
            return self.snapshot(match, status.HTTP_409_CONFLICT)

        side = chess.WHITE if match.host_id == request.user.pk else chess.BLACK
        board = chess.Board(match.fen)
        action = args["action"]
        now = timezone.now()
        turn = "w" if board.turn == chess.WHITE else "b"
        clocks = remaining_ms(match, turn, now)
        if match.time_control and clocks[turn] == 0:
            winner = not board.turn
            winner_code = "w" if winner == chess.WHITE else "b"
            result = "draw" if board.has_insufficient_material(winner) else winner_code
            changes = {"result": result, "reason": "timeout", "can_claim_draw": False}
        elif action == "flag":
            return self.snapshot(match, status.HTTP_409_CONFLICT)
        elif action == "resign":
            winner = not side
            winner_code = "w" if winner == chess.WHITE else "b"
            result = "draw" if board.has_insufficient_material(winner) else winner_code
            changes = {"result": result, "reason": "resignation", "can_claim_draw": False}
        elif side != board.turn:
            return self.snapshot(match, status.HTTP_409_CONFLICT)
        elif action == "claim_draw":
            if not match.can_claim_draw:
                return self.snapshot(match, status.HTTP_409_CONFLICT)
            changes = {"result": "draw", "reason": "draw_claim", "can_claim_draw": False}
        else:
            try:
                move = board.parse_uci(args["move"])
            except ValueError:
                return Response({"code": "illegal_move", "detail": "This move is not legal."},
                                status=status.HTTP_400_BAD_REQUEST)

            # Rebuild the history for repetition rules. A FEN alone cannot tell
            # whether the same position occurred earlier in the game.
            history = chess.Board()
            for previous in match.moves:
                history.push_uci(previous["uci"])
            san = history.san(move)
            history.push(move)
            outcome = history.outcome()
            result = ""
            if outcome is not None:
                result = {chess.WHITE: "w", chess.BLACK: "b", None: "draw"}[outcome.winner]
            changes = {
                "fen": history.fen(),
                "moves": [*match.moves, {"uci": move.uci(), "san": san}],
                "result": result,
                "reason": outcome.termination.name.lower() if outcome else "",
                "can_claim_draw": outcome is None and history.can_claim_draw(),
            }

        if match.time_control:
            changes.update(white_ms=clocks["w"], black_ms=clocks["b"],
                           turn_started_at=None if changes.get("result") else now)
        with transaction.atomic():
            changed = ChessMatch.objects.filter(pk=match.pk, revision=match.revision, result="").update(
                **changes, revision=match.revision + 1, updated_at=now,
            )
            if changed and changes.get("result"):
                settle(match, changes["result"])
        if changed:
            notify_chess_players(match.pk, match.revision + 1)
        return self.snapshot(get_object_or_404(participants, pk=match_id),
                             status.HTTP_200_OK if changed else status.HTTP_409_CONFLICT)
