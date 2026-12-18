from math import isfinite

from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.conversations import notify_chat
from apps.accounts.notification_events import group_recipients, notify

from .assessment import group_for_member


class BoardItemSerializer(serializers.Serializer):
    request_id = serializers.UUIDField()
    points = serializers.ListField(child=serializers.ListField(
        child=serializers.FloatField(min_value=0, max_value=1), min_length=2, max_length=2),
        min_length=1, max_length=240, required=False)
    message = serializers.CharField(max_length=500, required=False)
    on_stroke = serializers.IntegerField(min_value=1, max_value=2**63 - 1, required=False)

    def validate(self, data):
        points = data.get("points")
        if bool(points) == bool(data.get("message")):
            raise serializers.ValidationError("Send one drawing or comment.")
        if data.get("on_stroke") and points:
            raise serializers.ValidationError("A drawing does not reply to another drawing.")
        if points and any(not isfinite(value) for point in points for value in point):
            raise serializers.ValidationError("Use finite coordinates.")
        return data


def board_data(item):
    return {"id": item.pk, "author": item.author.username, "points": item.points,
            "message": item.message, "on_stroke": item.on_stroke_id}


class GroupBoardView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = BoardItemSerializer

    def get(self, request, pk):
        group = group_for_member(request.user, pk)
        cursor = serializers.IntegerField(min_value=0, max_value=2**63 - 1).run_validation(request.query_params.get("after", "0"))
        return Response({"title": group.title, "items": [
            board_data(item) for item in group.board_items.filter(pk__gt=cursor).select_related("author")
        ]}, headers={"Cache-Control": "no-store"})

    @transaction.atomic
    def post(self, request, pk):
        group = group_for_member(request.user, pk, lock=True)
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        existing = group.board_items.filter(author=request.user, request_id=data["request_id"]).first()
        if existing:
            return Response(board_data(existing))
        if group.board_items.count() >= 350:
            return Response({"detail": "Доска заполнена."}, status=status.HTTP_409_CONFLICT)
        target = None
        if data.get("on_stroke"):
            target = get_object_or_404(group.board_items.filter(message=""), pk=data["on_stroke"])
        item = group.board_items.create(author=request.user, request_id=data["request_id"],
                                        points=data.get("points", []), message=data.get("message", ""), on_stroke=target)
        notify_chat("group", group.pk)
        if item.message:
            notify(group_recipients(group, request.user), group.title, "Новый комментарий на доске группы.",
                   f"/groups/{pk}/board", kind="group_board")
        return Response(board_data(item), status=status.HTTP_201_CREATED)
