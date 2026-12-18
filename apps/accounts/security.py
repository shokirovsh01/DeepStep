import base64
import hmac
import secrets
import time
from datetime import datetime, timezone
from urllib.parse import quote

from cryptography.fernet import Fernet
from django import forms
from django.contrib.admin.forms import AdminAuthenticationForm
from django.core import signing
from django.db import transaction
from django.utils.crypto import salted_hmac
from django.utils.timezone import now
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed, ValidationError, Throttled
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.serializers import TokenObtainSerializer, TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

from .models import User, DeviceLogin, SecondFactor
from .device_auth import active
from .recovery import limited


def cipher(user):
    return Fernet(base64.urlsafe_b64encode(salted_hmac("ds.totp", str(user.pk), algorithm="sha256").digest()))


def otp(secret, step):
    digest = hmac.digest(base64.b32decode(secret), step.to_bytes(8, "big"), "sha1")
    i = digest[-1] & 15
    return f"{(int.from_bytes(digest[i:i+4], 'big') & 0x7fffffff) % 1000000:06d}"


def hashed(code):
    return salted_hmac("ds.backup", code, algorithm="sha256").hexdigest()


def verify(factor, code, setup=False):
    code = str(code).strip().lower()
    if not setup and hashed(code) in factor.backups:
        factor.backups.remove(hashed(code))
        factor.save(update_fields=["backups"])
        return True
    if not (factor.secret and code.isascii() and len(code) == 6):
        return False
    key = cipher(factor.user).decrypt(factor.secret.encode())
    step = int(time.time()) // 30
    for t in (step, step-1, step+1):
        if t > factor.counter and hmac.compare_digest(otp(key, t), code):
            return bool(SecondFactor.objects.filter(pk=factor.pk, counter__lt=t).update(counter=t))
    return False


def record(request, user, method, expiry=None):
    return DeviceLogin.objects.create(user=user, method=method, expires=expiry or now(),
        success=expiry is not None, agent=request.META.get("HTTP_USER_AGENT", "")[:256])


def issue(request, user, method):
    token = RefreshToken.for_user(user)
    row = record(request, user, method, datetime.fromtimestamp(token["exp"], timezone.utc))
    token["sid"] = str(row.pk)
    return {"refresh": str(token), "access": str(token.access_token)}


@transaction.atomic
def begin(request, user, method):
    user = User.objects.select_for_update().filter(pk=user.pk, password=user.password, is_active=True).first()
    if not user:
        raise AuthenticationFailed()
    factor = SecondFactor.objects.filter(user=user, counter__gt=0).first()
    if factor:
        return {"challenge": signing.dumps([user.pk, user.get_session_auth_hash(), factor.revision, method],
                                            salt="ds.login")}
    return issue(request, user, method)


class Pair(TokenObtainSerializer):
    token_class = RefreshToken


from drf_spectacular.contrib.rest_framework_simplejwt import SimpleJWTScheme


class DeviceScheme(SimpleJWTScheme):
    target_class = "apps.accounts.device_auth.DeviceAuthentication"


class FactorInput(serializers.Serializer):
    challenge = serializers.CharField()
    code = serializers.CharField(write_only=True)


class DeviceInput(serializers.Serializer):
    action = serializers.ChoiceField(choices=["setup","enable","disable","rotate","logout","others","revoke"])
    id = serializers.UUIDField(required=False)
    code = serializers.CharField(required=False, write_only=True)
    password = serializers.CharField(required=False, write_only=True)


class Login(APIView):
    serializer_class = Pair
    def get_authenticate_header(self, request):
        return "Bearer"

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        if not isinstance(request.data, dict):
            raise ValidationError()
        form = Pair(data=request.data, context={"request": request})
        try:
            form.is_valid(raise_exception=True)
        except AuthenticationFailed:
            user = User.objects.filter(username=form.initial_data.get("username")).first()
            if user and not limited("failure", user.pk, 10, 600):
                record(request, user, "password")
            raise
        return Response(begin(request, form.user, "password"))


class Refresh(TokenRefreshSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        token = RefreshToken(attrs["refresh"])
        active(token["user_id"], token)
        return data


class Renew(TokenRefreshView):
    serializer_class = Refresh


def throttle(user):
    if limited("factor", user.pk, 8, 300):
        raise Throttled(wait=300)


class Complete(Login):
    serializer_class = FactorInput
    @transaction.atomic
    def post(self, request):
        if not isinstance(request.data,dict):
            raise ValidationError()
        try:
            pk, stamp, revision, method = signing.loads(str(request.data.get("challenge")), salt="ds.login", max_age=300)
            user = User.objects.select_for_update().get(pk=pk, is_active=True)
            factor = SecondFactor.objects.select_for_update().get(user=user, revision=revision, counter__gt=0)
        except (signing.BadSignature, User.DoesNotExist, SecondFactor.DoesNotExist):
            raise ValidationError({"detail": "Начни вход заново."})
        throttle(user)
        if stamp != user.get_session_auth_hash() or not verify(factor, request.data.get("code")):
            record(request, user, "2FA")
            return Response({"detail": "Неверный или уже использованный код."}, status=400)
        return Response(issue(request, user, method+" + 2FA"))


class Security(APIView):
    serializer_class = DeviceInput
    permission_classes = [IsAuthenticated]

    def get(self, request):
        rows = DeviceLogin.objects.filter(user=request.user)
        factor = SecondFactor.objects.filter(user=request.user).first()
        fields = ("id", "created", "seen", "agent", "method", "success", "revoked", "expires")
        return Response({"enabled": bool(factor and factor.counter), "remaining": len(factor.backups) if factor else 0,
            "current": request.auth["sid"], "password": request.user.has_usable_password(),
            "devices": list(rows.filter(success=True, revoked=False, expires__gt=now()).order_by("-seen").values(*fields)),
            "history": list(rows.order_by("-created").values(*fields)[:30])}, headers={"Cache-Control":"no-store"})

    @transaction.atomic
    def post(self, request):
        user = User.objects.select_for_update().get(pk=request.user.pk)
        active(user, request.auth)
        rows = DeviceLogin.objects.filter(user=user, success=True, revoked=False)
        others = rows.exclude(pk=request.auth["sid"])
        if not isinstance(request.data,dict):
            raise ValidationError()
        action = request.data.get("action")
        if action == "logout":
            rows.filter(pk=request.auth["sid"]).update(revoked=True)
        elif action == "others":
            others.update(revoked=True)
        elif action == "revoke":
            key = serializers.UUIDField().run_validation(request.data.get("id"))
            others.filter(pk=key).update(revoked=True)
        else:
            throttle(user)
            factor, _ = SecondFactor.objects.select_for_update().get_or_create(user=user)
            if action == "setup" and not factor.counter:
                if not user.check_password(str(request.data.get("password", ""))):
                    raise ValidationError({"detail": "Проверь текущий пароль."})
                secret = base64.b32encode(secrets.token_bytes(20))
                factor.secret = cipher(user).encrypt(secret).decode()
                factor.save()
                return Response({"secret":secret.decode(), "label":quote(user.username, safe="")}, headers={"Cache-Control":"no-store"})
            if action not in ("enable","disable","rotate") or (action=="enable") == bool(factor.counter):
                raise ValidationError({"detail":"Обнови страницу."})
            if not verify(factor, request.data.get("code"), action=="enable"):
                raise ValidationError({"detail":"Проверь код или дождись следующего."})
            factor.refresh_from_db()
            factor.revision += 1
            others.update(revoked=True)
            if action=="disable":
                factor.secret, factor.counter, factor.backups = "", 0, []
            else:
                codes = [secrets.token_hex(6) for _ in range(8)]
                factor.backups = list(map(hashed, codes))
                factor.save()
                return Response({"codes":codes}, headers={"Cache-Control":"no-store"})
            factor.save()
        return Response({"ok":True})


class PasswordAndCode(forms.PasswordInput):
    def render(self, name, value, attrs=None, renderer=None):
        from django.utils.html import format_html
        return format_html('{}<label for="id_code">Код 2FA</label><input id="id_code" type="text" name="code" autocomplete="one-time-code">', super().render(name, value, attrs, renderer))


class AdminLogin(AdminAuthenticationForm):
    password = forms.CharField(strip=False, widget=PasswordAndCode)
    code = forms.CharField(required=False, label="Код 2FA", widget=forms.PasswordInput)

    @transaction.atomic
    def clean(self):
        data = super().clean()
        factor = SecondFactor.objects.select_for_update().filter(user=self.get_user(), counter__gt=0).first()
        if factor and (limited("factor", factor.user_id, 8, 300) or not verify(factor, data.get("code"))):
            raise forms.ValidationError("Проверь код 2FA.")
        return data
