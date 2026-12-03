from urllib.parse import urlsplit

import requests
from django.conf import settings
from rest_framework_simplejwt.tokens import AccessToken

from .models import TelegramConnection


class TelegramError(Exception):
    def __init__(self, status=0, retry_after=0):
        self.status = status
        self.retry_after = retry_after


class BackendError(Exception):
    def __init__(self, status=0, code=""):
        self.status = status
        self.code = code


class TelegramClient:
    def __init__(self, token):
        self.url = f"https://api.telegram.org/bot{token}/"
        self.session = requests.Session()

    def call(self, method, data=None, *, timeout=10):
        try:
            response = self.session.post(
                self.url + method, json=data or {}, timeout=(5, timeout), allow_redirects=False,
            )
            body = response.json()
            if not isinstance(body, dict):
                raise TelegramError(response.status_code)
        except (requests.RequestException, ValueError):
            raise TelegramError() from None
        if not response.ok or not body.get("ok"):
            details = body.get("parameters") or {}
            delay = details.get("retry_after", 0)
            raise TelegramError(response.status_code, delay if isinstance(delay, int) else 0)
        return body.get("result")

    def send(self, chat_id, text, keyboard=None):
        chunks = [text[start:start + 1800] for start in range(0, len(text), 1800)]
        for index, chunk in enumerate(chunks):
            packet = {"chat_id": chat_id, "text": chunk}
            if keyboard and index == len(chunks) - 1:
                packet["reply_markup"] = {"inline_keyboard": keyboard}
            self.call("sendMessage", packet)


class DeepStepClient:
    def __init__(self, connection):
        self.connection = connection
        self.session = requests.Session()
        self.session.trust_env = False

    def request(self, method, path, data=None, params=None):
        if not self.connection.user.is_active or not TelegramConnection.objects.filter(
            pk=self.connection.pk, user_id=self.connection.user_id, telegram_id=self.connection.telegram_id,
        ).exists():
            raise BackendError(403, "telegram_unlinked")
        base = settings.TELEGRAM_BACKEND_URL.rstrip("/")
        headers = {"Authorization": f"Bearer {AccessToken.for_user(self.connection.user)}"}
        if urlsplit(base).hostname == "web":
            headers["Host"] = "localhost"
        try:
            response = self.session.request(
                method, base + path, json=data, params=params, headers=headers, timeout=(4, 175), allow_redirects=False,
            )
            result = response.json() if response.content else {}
        except (requests.RequestException, ValueError):
            raise BackendError() from None
        if not 200 <= response.status_code < 300:
            raise BackendError(response.status_code, result.get("code", "") if isinstance(result, dict) else "")
        return result
