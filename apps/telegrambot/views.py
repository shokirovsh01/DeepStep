from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .linking import issue_code, running_bot_username
from .models import TelegramConnection, TelegramLinkCode

PRIVATE_HEADERS = {"Cache-Control": "no-store"}


class BotStatusSerializer(serializers.Serializer):
    linked = serializers.BooleanField()
    bot_username = serializers.CharField(allow_blank=True)


class LinkCodeSerializer(serializers.Serializer):
    code = serializers.CharField()
    expires_at = serializers.DateTimeField()
    bot_url = serializers.URLField(allow_blank=True)


class TelegramConnectionView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=BotStatusSerializer)
    def get(self, request):
        return Response({
            "linked": TelegramConnection.objects.filter(user=request.user).exists(),
            "bot_username": running_bot_username(),
        }, headers=PRIVATE_HEADERS)

    @extend_schema(request=None, responses={201: LinkCodeSerializer})
    def post(self, request):
        if TelegramConnection.objects.filter(user=request.user).exists():
            return Response({"code": "telegram_already_linked"}, status=status.HTTP_409_CONFLICT, headers=PRIVATE_HEADERS)
        code, expires_at = issue_code(request.user)
        username = running_bot_username()
        return Response({
            "code": code,
            "expires_at": expires_at,
            "bot_url": f"https://t.me/{username}?start={code}" if username else "",
        }, status=status.HTTP_201_CREATED, headers=PRIVATE_HEADERS)

    @extend_schema(responses={204: None})
    def delete(self, request):
        with transaction.atomic():
            TelegramLinkCode.objects.filter(user=request.user).delete()
            TelegramConnection.objects.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT, headers=PRIVATE_HEADERS)
