from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import APIException
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema

from .models import ServicePause

SERVICES = {
    "live": "Создание живых викторин",
    "assistant": "Новые сообщения ИИ-помощнику",
    "sandbox": "Проверка и запуск через API песочницы",
}


class Paused(APIException):
    status_code = 423
    default_code = "maintenance"


def require_available(service):
    state = ServicePause.objects.filter(service=service).first()
    if not state:
        return
    if not state.enabled:
        raise Paused({"code": "disabled", "service": service,
                      "detail": SERVICES[service] + " — отключено администратором."})
    until = state.until
    if until and until > timezone.now():
        raise Paused({"code": "maintenance", "service": service, "until": until.isoformat(),
                      "detail": "Технические работы до " + until.strftime("%H:%M UTC") + ". Временно недоступно — " + SERVICES[service]})


class PauseInput(serializers.Serializer):
    service = serializers.ChoiceField(choices=list(SERVICES))
    minutes = serializers.ChoiceField(choices=[0, 15, 60, 240], required=False)
    enabled = serializers.BooleanField(required=False)

    def validate(self, attrs):
        if ("minutes" in self.initial_data) == ("enabled" in self.initial_data):
            raise serializers.ValidationError("Выбери одно действие — переключение или паузу.")
        return attrs


class OperationsView(GenericAPIView):
    serializer_class = PauseInput
    permission_classes = [IsAdminUser]

    @extend_schema(responses={200: {"type": "object"}})
    def get(self, request):
        states = ServicePause.objects.in_bulk()
        now = timezone.now()
        return Response({"services": [{"key": key, "label": label,
                                       "enabled": key not in states or states[key].enabled,
                                       "until": until if until and until > now else None}
                                      for key, label in SERVICES.items()
                                      for until in [getattr(states.get(key), "until", None)]]}, headers={"Cache-Control": "no-store"})

    @extend_schema(responses={200: {"type": "object"}})
    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        if "minutes" in data:
            minutes = data["minutes"]
            changes = {"until": timezone.now() + timedelta(minutes=minutes) if minutes else None}
        else:
            changes = {"enabled": data["enabled"]}
        ServicePause.objects.update_or_create(service=data["service"], defaults=changes)
        return self.get(request)
