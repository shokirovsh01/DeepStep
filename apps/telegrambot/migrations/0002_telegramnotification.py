import django.db.models.deletion
import django.utils.timezone
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0011_notification_events"), ("telegrambot", "0001_initial")]

    operations = [
        migrations.CreateModel(
            name="TelegramNotification",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("state", models.CharField(default="pending", max_length=7)),
                ("due_at", models.DateTimeField(default=django.utils.timezone.now)),
                ("attempts", models.PositiveSmallIntegerField(default=0)),
                ("connection", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to="telegrambot.telegramconnection")),
                ("notification", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, to="accounts.notification")),
            ],
            options={"indexes": [models.Index(fields=["state", "due_at"], name="telegram_notice_due_idx")]},
        ),
    ]

