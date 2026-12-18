import logging
from concurrent.futures import ThreadPoolExecutor
from threading import BoundedSemaphore

from django.conf import settings
from django.contrib.auth.forms import PasswordResetForm
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import caches
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.db import connections
from django.utils.crypto import salted_hmac
from django.views.decorators.debug import sensitive_post_parameters
from django.utils.decorators import method_decorator
from rest_framework import serializers
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import User

log = logging.getLogger(__name__)
pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="recovery")
slots = BoundedSemaphore(16)


def limited(scope, value, maximum, seconds):
    cache = caches["recovery" if "recovery" in settings.CACHES else "default"]
    key = "reset:" + scope + ":" + salted_hmac("recovery", str(value)).hexdigest()
    if cache.add(key, 1, seconds):
        return False
    return cache.incr(key) > maximum


def deliver(email):
    try:
        # One mailbox may be associated with more than one username.
        links = []
        for user in PasswordResetForm().get_users(email):
            token = default_token_generator.make_token(user)
            link = f"{settings.RESET_ORIGIN}/reset-password#{user.pk}/{token}"
            links.append(f"{user.username}\n{link}")
        if links:
            send_mail("DeepStep — восстановление пароля",
                      "Для смены пароля открой ссылку своего аккаунта в течение 30 минут.\n\n"
                      + "\n\n".join(links)
                      + "\n\nЕсли ты не запрашивал смену пароля, проигнорируй письмо. Никому не пересылай ссылку.",
                      settings.DEFAULT_FROM_EMAIL, [email])
    except Exception as exc:
        log.error("Recovery delivery failed (%s)", type(exc).__name__)
    finally:
        connections.close_all()


def enqueue(email):
    if not slots.acquire(blocking=False):
        return False
    try:
        pool.submit(deliver, email).add_done_callback(lambda _: slots.release())
    except RuntimeError:
        slots.release()
        return False
    return True


class MailInput(serializers.Serializer):
    email = serializers.EmailField(max_length=254)


class ResetInput(serializers.Serializer):
    uid = serializers.IntegerField(min_value=1, max_value=2**63-1)
    token = serializers.CharField(max_length=100)
    password = serializers.CharField(max_length=256, trim_whitespace=False)


class PublicReset(GenericAPIView):
    authentication_classes = ()
    permission_classes = (AllowAny,)

    def post(self, request):
        if not settings.RESET_ENABLED:
            return Response({"detail": "Почтовая служба пока не настроена."}, status=503)
        data = self.get_serializer(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            blocked = limited(self.__class__.__name__, request.META.get("REMOTE_ADDR"), 30, 600)
        except Exception:
            return Response(status=503)
        if blocked:
            return Response(status=429)
        return self.process(**data.validated_data)


class RequestReset(PublicReset):
    serializer_class = MailInput

    def process(self, email):
        try:
            if limited("mailbox", email.casefold(), 3, 900):
                return Response(status=202)
        except Exception:
            return Response(status=503)
        return Response(status=202 if enqueue(email) else 503)


@method_decorator(sensitive_post_parameters("password", "token"), name="dispatch")
class ConfirmReset(PublicReset):
    serializer_class = ResetInput

    def process(self, uid, token, password):
        invalid = Response({"detail": "Ссылка недействительна или истекла. Запроси новую."}, status=400)
        user = User.objects.filter(pk=uid, is_active=True).first()
        if not user or not user.has_usable_password() or not default_token_generator.check_token(user, token):
            return invalid
        try:
            validate_password(password, user)
        except ValidationError as exc:
            return Response({"detail": " ".join(exc.messages)}, status=400)
        if user.check_password(password):
            return Response({"detail": "Выбери пароль, отличный от прежнего."}, status=400)
        old = user.password
        user.set_password(password)
        # Compare and swap also protects SQLite from concurrent reuse.
        changed = User.objects.filter(pk=uid, is_active=True, password=old, email=user.email,
                                      last_login=user.last_login).update(password=user.password)
        if changed:
            from .models import DeviceLogin
            DeviceLogin.objects.filter(user=user).update(revoked=True)
        return Response(status=204) if changed else invalid
