import logging
import shutil
import time
from django.conf import settings

log = logging.getLogger(__name__)
next_check = 0
sent = {}


def alert(key, message):
    now = time.monotonic()
    if now < sent.get(key, 0):
        return
    sent[key] = now + 300
    try:
        from .models import User, Notification
        from .notification_events import notify
        from django.utils import timezone
        from datetime import timedelta
        title = "DeepStep · " + key
        recent = Notification.objects.filter(title=title, created_at__gte=timezone.now()-timedelta(hours=6))
        admins = User.objects.filter(is_active=True, is_staff=True).exclude(pk__in=recent.values("user_id"))
        ids = list(admins.values_list("pk", flat=True))
        if ids:
            notify(ids, title, message, "/statistics")
    except Exception:
        log.exception("DeepStep admin alert failed")


class HealthAlerts:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        global next_check
        response = self.get_response(request)
        if response.status_code >= 500:
            alert("Сбой API", f"HTTP {response.status_code}. Проверь журнал веб-сервиса.")
        if time.monotonic() >= next_check:
            next_check = time.monotonic() + 300
            try:
                free = shutil.disk_usage(settings.STATE_DIR).free // (1024**2)
                if free < 1024:
                    alert("Мало места", f"Свободно {free} МБ на диске данных. Свяжись с администратором сервера.")
            except OSError:
                log.warning("Cannot check data volume")
        return response
