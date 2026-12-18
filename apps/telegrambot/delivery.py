import re
from datetime import timedelta
from urllib.parse import urlsplit

from django.conf import settings
from django.db.models import F
from django.utils import timezone

from .clients import TelegramError
from .models import TelegramNotification

VALID_PATH = re.compile(r"/[A-Za-z0-9/-]+")


def event_url(path):
    if not VALID_PATH.fullmatch(path or "") or path.startswith("//"):
        return ""
    try:
        site = urlsplit(settings.TELEGRAM_SITE_URL)
        if site.scheme == "https" and site.hostname and not site.username and not site.password:
            return f"https://{site.netloc}{path}"
    except ValueError:
        pass
    return ""


def send_due_notifications(telegram):
    pending = TelegramNotification.objects.filter(state=TelegramNotification.PENDING)
    rows = list(pending.filter(due_at__lte=timezone.now()).order_by("due_at", "pk")[:6])
    for row in rows:
        # Claim one row without holding a DB transaction open during the HTTP request.
        claimed = pending.filter(pk=row.pk, due_at=row.due_at).update(
            attempts=F("attempts") + 1, due_at=timezone.now() + timedelta(minutes=1),
        )
        if not claimed:
            continue
        match = pending.filter(
            pk=row.pk, connection__user_id=F("notification__user_id"), connection__user__is_active=True,
        ).select_related("connection", "notification").first()
        if not match:
            pending.filter(pk=row.pk).update(state=TelegramNotification.FAILED)
            continue

        notice = match.notification
        packet = {"chat_id": match.connection.telegram_id, "text": f"{notice.title}\n\n{notice.message}"[:1500]}
        url = event_url(notice.url)
        if url:
            packet["reply_markup"] = {"inline_keyboard": [[{"text": "Открыть в DeepStep", "url": url}]]}
        try:
            telegram.call("sendMessage", packet, timeout=6)
        except TelegramError as error:
            if error.status == 429:
                after = timezone.now() + timedelta(seconds=max(2, error.retry_after))
                pending.filter(due_at__lt=after).exclude(pk=row.pk).update(due_at=after)
                pending.filter(pk=row.pk).update(due_at=after, attempts=F("attempts") - 1)
                return False
            if match.attempts >= 8 or (400 <= error.status < 500 and error.status != 408):
                pending.filter(pk=row.pk).update(state=TelegramNotification.FAILED)
            else:
                delay = min(1800, 15 * 2 ** (match.attempts - 1))
                pending.filter(pk=row.pk).update(due_at=timezone.now() + timedelta(seconds=delay))
        else:
            pending.filter(pk=row.pk).update(state=TelegramNotification.SENT)
    return pending.filter(due_at__lte=timezone.now()).exists()

