from django.conf import settings
from django.db import models
from django.utils import timezone


class TelegramConnection(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    telegram_id = models.PositiveBigIntegerField(unique=True)
    state = models.JSONField(default=dict)


class TelegramLinkCode(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    digest = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()


class TelegramBotCursor(models.Model):
    bot_id = models.PositiveBigIntegerField(primary_key=True)
    username = models.CharField(max_length=32)
    offset = models.PositiveBigIntegerField(default=0)


class TelegramNotification(models.Model):
    PENDING, SENT, FAILED = "pending", "sent", "failed"

    notification = models.OneToOneField("accounts.Notification", on_delete=models.CASCADE)
    connection = models.ForeignKey(TelegramConnection, on_delete=models.CASCADE)
    state = models.CharField(max_length=7, default=PENDING)
    due_at = models.DateTimeField(default=timezone.now)
    attempts = models.PositiveSmallIntegerField(default=0)

    class Meta:
        indexes = [models.Index(fields=("state", "due_at"), name="telegram_notice_due_idx")]
