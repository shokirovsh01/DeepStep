from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0010_user_last_seen_at_supportthread_supportmessage")]

    operations = [
        migrations.AddField(model_name="notification", name="url",
                            field=models.CharField(blank=True, default="", db_default="", max_length=250)),
        migrations.AddField(model_name="notification", name="kind",
                            field=models.CharField(blank=True, default="", db_default="", max_length=20)),
        migrations.AlterModelOptions(name="notification", options={"ordering": ["-created_at", "-pk"]}),
        migrations.AddConstraint(model_name="notification", constraint=models.UniqueConstraint(
            fields=("user", "url", "kind"), condition=models.Q(is_read=False, kind__in=("group_chat", "group_board")),
            name="notification_unread_group_activity",
        )),
    ]

