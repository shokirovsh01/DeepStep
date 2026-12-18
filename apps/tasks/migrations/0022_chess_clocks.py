from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("tasks", "0021_chess_match")]

    operations = [
        migrations.AddField(model_name="chessmatch", name="time_control", field=models.PositiveIntegerField(default=0)),
        migrations.AddField(model_name="chessmatch", name="white_ms", field=models.PositiveIntegerField(default=0)),
        migrations.AddField(model_name="chessmatch", name="black_ms", field=models.PositiveIntegerField(default=0)),
        migrations.AddField(model_name="chessmatch", name="turn_started_at",
                            field=models.DateTimeField(blank=True, null=True)),
    ]
