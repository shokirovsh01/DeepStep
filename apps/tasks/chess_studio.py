from datetime import timedelta
from secrets import randbelow

import chess
from django.db import transaction
from django.db.models import F
from django.db.models.functions import Abs
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import ChessClub, ChessMatch, ChessPlayer


class Command(serializers.Serializer):
    action = serializers.ChoiceField(choices=["find", "cancel", "create", "join", "leave", "share"])
    title = serializers.CharField(max_length=48, required=False)
    club = serializers.UUIDField(required=False)
    version = serializers.IntegerField(min_value=0, required=False)
    moves = serializers.ListField(child=serializers.RegexField(r"^[a-h][1-8][a-h][1-8][qrbn]?$"), max_length=400, default=list)
    arrows = serializers.ListField(child=serializers.RegexField(r"^[a-h][1-8][a-h][1-8]$"), max_length=16, default=list)
    note = serializers.CharField(max_length=300, allow_blank=True, default="")


def settle(match, result):
    players = {p.pk:p for p in ChessPlayer.objects.select_for_update().filter(ranked=match).order_by("pk")}
    if match.host_id not in players or match.guest_id not in players:
        return
    white, black = players[match.host_id], players[match.guest_id]
    expected = 1 / (1 + 10 ** ((black.rating - white.rating) / 400))
    delta = round(32 * ({"w":1, "draw":0.5, "b":0}[result] - expected))
    for player, diff in ((white, delta), (black, -delta)):
        player.rating += diff
        player.games += 1
        player.ranked = None
        player.save(update_fields=["rating","games","ranked"])


def snapshot(user):
    p = ChessPlayer.objects.select_related("club").get(user=user)
    club = p.club
    return Response(dict(rating=p.rating, games=p.games, match=p.ranked_id,
        waiting=bool(p.queued and p.queued > timezone.now()-timedelta(seconds=20)),
        club=None if not club else dict(id=club.pk, title=club.title, version=club.version,
            study=club.study, members=list(club.chessplayer_set.order_by("-rating").values_list("user__username","rating")[:100]))))


class Studio(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = Command

    def get(self, request):
        ChessPlayer.objects.get_or_create(user=request.user)
        return snapshot(request.user)

    @transaction.atomic
    def post(self, request):
        form = Command(data=request.data)
        form.is_valid(raise_exception=True)
        d = form.validated_data
        action = d["action"]
        user = request.user
        ChessPlayer.objects.get_or_create(user=user)
        players = ChessPlayer.objects
        if action == "find":
            now = timezone.now()
            if players.filter(user=user, ranked=None).update(queued=now):
                p = players.get(user=user)
                other = (players.select_for_update(skip_locked=True)
                    .filter(queued__gt=now-timedelta(seconds=20), ranked=None).exclude(pk=p.pk)
                    .order_by(Abs(F("rating")-p.rating),"queued").first())
                if other:
                    a,b = (p,other) if randbelow(2) else (other,p)
                    game = ChessMatch.objects.create(host_id=a.pk,guest_id=b.pk,time_control=300,
                        white_ms=300000,black_ms=300000,turn_started_at=now)
                    players.filter(pk__in=[a.pk,b.pk]).update(queued=None,ranked=game)
        elif action == "cancel":
            players.filter(user=user).update(queued=None)
        else:
            p = players.select_for_update().get(user=user)
            if action in ("create","join"):
                if p.club_id:
                    raise serializers.ValidationError("Сначала выйди из клуба.")
                if action=="create":
                    if not d.get("title"):
                        raise serializers.ValidationError("Укажи название.")
                    p.club = ChessClub.objects.create(title=d["title"])
                else:
                    p.club = get_object_or_404(ChessClub.objects.select_for_update(),pk=d.get("club"))
                p.save(update_fields=["club"])
            elif action=="leave":
                if p.club_id:
                    club=ChessClub.objects.select_for_update().get(pk=p.club_id)
                    players.filter(pk=p.pk).update(club=None)
                    if not club.chessplayer_set.exists():
                        club.delete()
            elif action=="share":
                if not p.club_id or p.club_id!=d.get("club"):
                    return Response(status=403)
                board=chess.Board()
                try:
                    for move in d["moves"]:
                        board.push_uci(move)
                except ValueError:
                    raise serializers.ValidationError("Недопустимый ход.")
                study=dict(moves=d["moves"],arrows=d["arrows"],note=d["note"],author=user.username)
                if not ChessClub.objects.filter(pk=p.club_id,version=d.get("version")).update(study=study,version=F("version")+1):
                    return Response({"detail":"Позиция уже изменена."},status=409)
        return snapshot(user)
