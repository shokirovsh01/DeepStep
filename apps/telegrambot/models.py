from django.conf import settings
from django.db import models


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
