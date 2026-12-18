import base64
import logging
import re
import time
from urllib.parse import urlsplit

import jwt
import requests
from celery import shared_task
from django.conf import settings
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated

from .conversations import private
from .models import PushDevice, Notification

log = logging.getLogger(__name__)


def keypair():
    path = settings.STATE_DIR / ".env.webpush.pem"
    if not path.is_file():
        return None, ""
    from cryptography.hazmat.primitives import serialization
    key = serialization.load_pem_private_key(path.read_bytes(), password=None)
    raw = key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return key, base64.urlsafe_b64encode(raw).decode().rstrip("=")


def allowed(endpoint):
    return re.fullmatch(
        r"https://(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|"
        r"(?:[a-z0-9-]+\.)*notify\.windows\.com)/[^\s#\\]+", endpoint)


class PushInput(serializers.Serializer):
    endpoint = serializers.CharField(max_length=2000)
    action = serializers.ChoiceField(choices=["enable","disable","status"])

    def validate_endpoint(self, value):
        if not allowed(value):
            raise serializers.ValidationError("Служба уведомлений не поддерживается.")
        return value


class PushView(GenericAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = PushInput

    @extend_schema(responses={200:{"type":"object"}})
    def get(self, request):
        return private({"key":keypair()[1]})

    @extend_schema(responses={200:{"type":"object"}})
    def post(self, request):
        form = self.get_serializer(data=request.data)
        form.is_valid(raise_exception=True)
        action, endpoint = form.validated_data["action"], form.validated_data["endpoint"]
        own = PushDevice.objects.filter(user=request.user, endpoint=endpoint)
        if action == "enable":
            if not keypair()[1]:
                return private({"detail":"Push unavailable"},503)
            PushDevice.objects.update_or_create(endpoint=endpoint, defaults={"user":request.user})
        elif action == "disable":
            own.delete()
        return private({"enabled":own.exists()})


def enqueue(users, path):
    devices = PushDevice.objects.filter(user_id__in=users).values_list("pk","user_id")
    for pk, uid in devices:
        try:
            deliver_push.apply_async(args=[pk,uid,path], expires=600, retry=False)
        except Exception:
            log.warning("Push queue unavailable")
            break


@shared_task(bind=True, max_retries=3, ignore_result=True)
def deliver_push(self, pk, uid, path):
    device = PushDevice.objects.filter(pk=pk,user_id=uid,user__is_active=True).first()
    if not device or not allowed(device.endpoint):
        return
    if not Notification.objects.filter(user_id=uid,url=path,is_read=False).exists():
        return
    key, public = keypair()
    if not public:
        return
    audience = "https://" + urlsplit(device.endpoint).netloc
    token = jwt.encode({"aud":audience,"exp":int(time.time())+3600,
                        "sub":settings.PUSH_CONTACT},key,algorithm="ES256")
    try:
        response = requests.post(device.endpoint, headers={
            "Authorization":f"vapid t={token}, k={public}", "TTL":"600",
        }, allow_redirects=False,timeout=6)
    except requests.RequestException:
        raise self.retry(countdown=60)
    if response.status_code in (404,410):
        PushDevice.objects.filter(pk=pk,user_id=uid).delete()
    elif response.status_code >= 500 or response.status_code == 429:
        raise self.retry(countdown=60)
    elif not 200 <= response.status_code < 300:
        log.warning("Push service returned HTTP %s", response.status_code)
