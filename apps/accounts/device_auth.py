from datetime import timedelta
from django.utils import timezone
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed

from .models import DeviceLogin


def active(user, token):
    now = timezone.now()
    row = DeviceLogin.objects.filter(user=user, pk=token.get("sid"), revoked=False,
                                     success=True, expires__gt=now).first()
    if not row:
        raise AuthenticationFailed("Session ended")
    if row.seen < now - timedelta(minutes=2):
        DeviceLogin.objects.filter(pk=row.pk).update(seen=now)


class DeviceAuthentication(JWTAuthentication):
    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        active(user, validated_token)
        return user
