from django.db import transaction
from django.db.models import Q

from apps.telegrambot.models import TelegramConnection, TelegramNotification

from .models import Notification, User


def group_recipients(group, sender, *, include_owner=True):
    audience = Q(joined_study_groups=group)
    if include_owner:
        audience |= Q(pk=group.owner_id)
    return User.objects.filter(audience, is_active=True).exclude(pk=sender.pk).distinct().values_list("pk", flat=True)


@transaction.atomic
def notify(recipients, title, message, path, kind=""):
    recipients = set(recipients)
    if not recipients:
        return
    telegram_events = ("/groups/", "/assessment/", "/live-quiz/", "/games/chess/", "/games/duel/")
    links = dict(TelegramConnection.objects.filter(
        user_id__in=recipients, user__is_active=True,
    ).values_list("user_id", "pk")) if path.startswith(telegram_events) or (path=="/school" and kind=="school_grade") else {}
    merge = kind in ("group_chat", "group_board")
    Notification.objects.bulk_create([
        Notification(user_id=user_id, title=title, message=message, url=path, kind=kind)
        for user_id in recipients - links.keys()
    ], ignore_conflicts=merge)

    deliveries = []
    for user_id, connection_id in links.items():
        if merge:
            notification, created = Notification.objects.get_or_create(
                user_id=user_id, url=path, kind=kind, is_read=False,
                defaults={"title": title, "message": message},
            )
            if not created:
                continue
        else:
            notification = Notification.objects.create(user_id=user_id, title=title, message=message, url=path, kind=kind)
        deliveries.append(TelegramNotification(notification=notification, connection_id=connection_id))
    TelegramNotification.objects.bulk_create(deliveries)
    from .push import enqueue
    transaction.on_commit(lambda: enqueue(recipients, path), robust=True)

