import re
from datetime import timedelta
from hashlib import sha256
from secrets import token_urlsafe

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from .models import TelegramBotCursor, TelegramConnection, TelegramLinkCode

TOKEN_PATTERN = re.compile(r"[0-9]+:[A-Za-z0-9_-]{20,128}")
CODE_PATTERN = re.compile(r"[A-Za-z0-9_-]{32}")
USERNAME_PATTERN = re.compile(r"[A-Za-z][A-Za-z0-9_]{4,31}")
LINK_AGE = timedelta(minutes=10)


def digest(code):
    return sha256(code.encode("ascii")).hexdigest()


def issue_code(user):
    code = token_urlsafe(24)
    expires_at = timezone.now() + LINK_AGE
    TelegramLinkCode.objects.update_or_create(
        user=user, defaults={"digest": digest(code), "expires_at": expires_at},
    )
    return code, expires_at


def running_bot_username():
    token = settings.TELEGRAM_BOT_TOKEN
    if not TOKEN_PATTERN.fullmatch(token):
        return ""
    bot_id = int(token.split(":", 1)[0])
    return TelegramBotCursor.objects.filter(bot_id=bot_id).values_list("username", flat=True).first() or ""


def bind_account(code, telegram_id):
    if not CODE_PATTERN.fullmatch(code):
        return "invalid"

    try:
        with transaction.atomic():
            code_hash = digest(code)
            record = TelegramLinkCode.objects.filter(
                digest=code_hash, expires_at__gt=timezone.now(), user__is_active=True,
            ).first()
            if record is None:
                return "invalid"
            if TelegramConnection.objects.filter(telegram_id=telegram_id).exists():
                return "already_linked"
            if TelegramConnection.objects.filter(user_id=record.user_id).exists():
                return "account_busy"
            consumed, _ = TelegramLinkCode.objects.filter(pk=record.pk, digest=code_hash).delete()
            if not consumed:
                return "invalid"
            TelegramConnection.objects.create(user_id=record.user_id, telegram_id=telegram_id)
            return "linked"
    except IntegrityError:
        return "account_busy"
